#!/usr/bin/env python3
"""
Launcher Daemon — P3-A1
Accepts WebSocket connections from Streaming Gateway, spawns CLI processes,
streams stdout/stderr back.  Protocol: P3-0 §2.

Usage:
    pip install websockets
    python launcher/daemon.py --port 9001 --token <shared-secret>
    python launcher/daemon.py --gateway-url ws://gateway:8001/ws/launchers/wuying-01
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import platform
import signal
import sys
import uuid
from pathlib import Path
from typing import Any

logger = logging.getLogger("launcher")

# Only these executables may be spawned
ALLOWED_COMMANDS: frozenset[str] = frozenset({
    "claude", "codex", "node", "python", "python3", "ua-agent",
})

IS_WINDOWS = platform.system() == "Windows"

# session_id → running asyncio.subprocess.Process
_sessions: dict[str, asyncio.subprocess.Process] = {}

# terminal_id → running PTY subprocess
_pty_sessions: dict[str, asyncio.subprocess.Process] = {}

# CLI command to spawn per agent type (PTY interactive mode)
AGENT_LAUNCH_COMMANDS: dict[str, list[str]] = {
    "reasonix": ["bash"] if not IS_WINDOWS else ["cmd.exe", "/Q"],
    "codex":    ["codex"],
    "claude":   ["claude"],
    "scc":      ["bash"] if not IS_WINDOWS else ["cmd.exe", "/Q"],
    "shell":    ["bash"] if not IS_WINDOWS else ["cmd.exe", "/Q"],
}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _msg_id() -> str:
    return str(uuid.uuid4())


def _validate_command(command: list[str]) -> None:
    if not command:
        raise ValueError("Empty command")
    exe = Path(command[0]).stem.lower()  # strip path + .exe
    if exe not in ALLOWED_COMMANDS:
        raise ValueError(f"Command not in whitelist: {command[0]!r}")


async def _send(ws: Any, obj: dict) -> None:
    """Send JSON; silently ignore closed connection."""
    try:
        await ws.send(json.dumps(obj))
    except Exception:
        pass


async def _send_error(ws: Any, session_id: str, message: str) -> None:
    await _send(ws, {
        "msg_id": _msg_id(),
        "type": "error",
        "session_id": session_id,
        "message": message,
    })


# ---------------------------------------------------------------------------
# Process management
# ---------------------------------------------------------------------------

async def _spawn(
    session_id: str,
    command: list[str],
    env: dict[str, str],
    cwd: str,
) -> asyncio.subprocess.Process:
    merged_env = {**os.environ, **env}
    proc = await asyncio.create_subprocess_exec(
        *command,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        stdin=asyncio.subprocess.DEVNULL,
        env=merged_env,
        cwd=cwd,
    )
    _sessions[session_id] = proc
    return proc


async def _stream_output(
    proc: asyncio.subprocess.Process,
    ws: Any,
    session_id: str,
) -> None:
    async def _read(stream: asyncio.StreamReader, stream_type: str) -> None:
        async for line in stream:
            await _send(ws, {
                "msg_id": _msg_id(),
                "type": stream_type,
                "session_id": session_id,
                "data": line.decode(errors="replace"),
            })

    await asyncio.gather(
        _read(proc.stdout, "stdout"),
        _read(proc.stderr, "stderr"),
    )
    exit_code = await proc.wait()
    _sessions.pop(session_id, None)
    await _send(ws, {
        "msg_id": _msg_id(),
        "type": "exit",
        "session_id": session_id,
        "exit_code": exit_code,
    })


# ---------------------------------------------------------------------------
# PTY handler  (Canvas → Launcher direct connection)
# ---------------------------------------------------------------------------

async def _pty_handler(websocket: Any, agent_id: str, terminal_id: str) -> None:
    """Spawn a CLI process and bridge its stdin/stdout over the WebSocket."""
    cmd = AGENT_LAUNCH_COMMANDS.get(agent_id) or (
        ["bash"] if not IS_WINDOWS else ["cmd.exe", "/Q"]
    )
    logger.info("PTY connect agent=%s terminal=%s cmd=%s", agent_id, terminal_id, cmd)

    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,  # merge stderr → single stream
        )
    except FileNotFoundError:
        await websocket.send(json.dumps({
            "type": "error",
            "data": f"Command not found: {cmd[0]!r}",
        }))
        return

    _pty_sessions[terminal_id] = proc

    async def _read_stdout() -> None:
        assert proc.stdout
        while True:
            chunk = await proc.stdout.read(4096)
            if not chunk:
                break
            try:
                await websocket.send(json.dumps({
                    "type": "stdout",
                    "data": chunk.decode(errors="replace"),
                }))
            except Exception:
                break
        exit_code = await proc.wait()
        _pty_sessions.pop(terminal_id, None)
        try:
            await websocket.send(json.dumps({"type": "exit", "exit_code": exit_code}))
        except Exception:
            pass

    async def _read_ws() -> None:
        try:
            async for raw in websocket:
                try:
                    msg = json.loads(raw)
                except json.JSONDecodeError:
                    continue
                if msg.get("type") == "stdin" and proc.stdin:
                    data = msg.get("data", "")
                    proc.stdin.write(data.encode())
                    await proc.stdin.drain()
                elif msg.get("type") == "signal":
                    if IS_WINDOWS:
                        proc.terminate()
                    else:
                        sig = getattr(signal, msg.get("signal", "SIGINT"), signal.SIGINT)
                        proc.send_signal(sig)
        except Exception:
            pass

    stdout_task = asyncio.create_task(_read_stdout())
    ws_task = asyncio.create_task(_read_ws())
    await asyncio.wait([stdout_task, ws_task], return_when=asyncio.FIRST_COMPLETED)
    stdout_task.cancel()
    ws_task.cancel()

    # Cleanup process
    if proc.returncode is None:
        try:
            proc.terminate()
            await asyncio.wait_for(proc.wait(), timeout=3)
        except Exception:
            proc.kill()
    _pty_sessions.pop(terminal_id, None)
    logger.info("PTY closed agent=%s terminal=%s exit=%s", agent_id, terminal_id, proc.returncode)


def _parse_pty_path(path: str) -> tuple[str, str] | None:
    """Return (agent_id, terminal_id) if path matches /ws/pty/{a}/{t}, else None."""
    parts = [p for p in path.strip("/").split("/") if p]
    if len(parts) == 4 and parts[0] == "ws" and parts[1] == "pty":
        return parts[2], parts[3]
    return None


async def _route_handler(websocket: Any, token: str) -> None:
    """Route incoming WS connections: PTY paths go to _pty_handler, rest to _handler."""
    req = getattr(websocket, "request", None)
    path = req.path if req and hasattr(req, "path") else getattr(websocket, "path", "/")
    pty = _parse_pty_path(path)
    if pty:
        agent_id, terminal_id = pty
        await _pty_handler(websocket, agent_id, terminal_id)
    else:
        await _handler(websocket, token)


# ---------------------------------------------------------------------------
# Connection handler
# ---------------------------------------------------------------------------

async def _handler(websocket: Any, token: str) -> None:
    # Bearer token check
    auth_header = (
        websocket.request_headers.get("Authorization", "")
        if hasattr(websocket, "request_headers") else ""
    )
    if token and auth_header != f"Bearer {token}":
        await websocket.close(1008, "Unauthorized")
        return

    remote = getattr(websocket, "remote_address", "?")
    logger.info("Connection from %s", remote)

    try:
        async for raw in websocket:
            try:
                req = json.loads(raw)
            except json.JSONDecodeError as e:
                await _send_error(websocket, "", f"Invalid JSON: {e}")
                continue

            action = req.get("action", "")
            session_id = req.get("session_id") or str(uuid.uuid4())

            if action == "spawn":
                command = req.get("command", [])
                env = req.get("env", {})
                cwd = req.get("cwd") or str(Path.home())

                try:
                    _validate_command(command)
                except ValueError as e:
                    await _send_error(websocket, session_id, str(e))
                    continue

                try:
                    proc = await _spawn(session_id, command, env, cwd)
                    await _send(websocket, {
                        "msg_id": _msg_id(),
                        "type": "spawned",
                        "session_id": session_id,
                        "pid": proc.pid,
                    })
                    asyncio.create_task(_stream_output(proc, websocket, session_id))
                    logger.info("Spawned %s pid=%s session=%s", command[0], proc.pid, session_id)
                except Exception as e:
                    await _send_error(websocket, session_id, str(e))

            elif action == "signal":
                proc = _sessions.get(session_id)
                if proc is None:
                    await _send_error(websocket, session_id, "Session not found")
                    continue
                sig_name = req.get("signal", "SIGINT")
                if IS_WINDOWS:
                    proc.terminate()
                else:
                    sig = getattr(signal, sig_name, signal.SIGTERM)
                    proc.send_signal(sig)

            elif action == "status":
                proc = _sessions.get(session_id)
                running = proc is not None and proc.returncode is None
                await _send(websocket, {
                    "msg_id": _msg_id(),
                    "type": "status",
                    "session_id": session_id,
                    "running": running,
                    "pid": proc.pid if proc else None,
                })

            else:
                await _send_error(websocket, session_id, f"Unknown action: {action!r}")

    except Exception:
        logger.info("Connection closed from %s", remote)


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def main() -> int:
    import argparse
    parser = argparse.ArgumentParser(description="UnionAgents Launcher Daemon (P3-A1)")
    parser.add_argument("--port", type=int, default=int(os.environ.get("LAUNCHER_PORT", "9001")))
    parser.add_argument("--host", default=os.environ.get("LAUNCHER_HOST", "0.0.0.0"))
    parser.add_argument("--token", default=os.environ.get("LAUNCHER_TOKEN", ""))
    parser.add_argument("--gateway-url", default=os.environ.get("LAUNCHER_GATEWAY_URL", ""))
    parser.add_argument("--log-level", default="INFO")
    args = parser.parse_args()

    logging.basicConfig(
        level=getattr(logging, args.log_level.upper(), logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    try:
        import websockets  # noqa: F401
    except ImportError:
        logger.error("websockets not installed: pip install websockets")
        return 1

    async def _serve() -> None:
        from websockets.server import serve

        async with serve(lambda ws: _route_handler(ws, args.token), args.host, args.port):
            logger.info(
                "Launcher Daemon on ws://%s:%d  token=%s",
                args.host, args.port,
                "set" if args.token else "none (open)",
            )
            await asyncio.Future()  # run forever

    async def _connect_gateway() -> None:
        import websockets

        headers = {}
        if args.token:
            headers["Authorization"] = f"Bearer {args.token}"
        while True:
            try:
                logger.info("Connecting to Streaming Gateway: %s", args.gateway_url)
                async with websockets.connect(args.gateway_url, additional_headers=headers) as ws:
                    logger.info("Connected to Streaming Gateway")
                    await _handler(ws, "")
            except Exception as exc:
                logger.warning("Gateway connection lost: %s", exc)
                await asyncio.sleep(5)

    try:
        if args.gateway_url:
            asyncio.run(_connect_gateway())
        else:
            asyncio.run(_serve())
    except KeyboardInterrupt:
        logger.info("Shutdown")
    return 0


if __name__ == "__main__":
    sys.exit(main())
