#!/usr/bin/env python
"""
UnionAgents Launcher Daemon — WebSocket gateway client.
Keeps wuying-01 online and ready for task dispatch.
"""
from __future__ import annotations

import argparse, asyncio, json, logging, os, platform, signal, socket, sys, time, traceback
from base64 import b64encode
from datetime import datetime, timezone
from typing import Any

try:
    import websockets
    from websockets.exceptions import ConnectionClosed
except ImportError:
    print("Missing dependency: pip install websockets")
    sys.exit(1)

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

class GatewayDaemon:
    def __init__(self, gateway_url, machine_name, machine_display, location,
                 reconnect_base=2.0, reconnect_max=60.0, heartbeat_interval=30.0):
        self.gateway_url = gateway_url
        self.machine_name = machine_name
        self.machine_display = machine_display
        self.location = location
        self.reconnect_base = reconnect_base
        self.reconnect_max = reconnect_max
        self.heartbeat_interval = heartbeat_interval
        self._stop = False
        self._ws = None
        self._logger = logging.getLogger("launcher.daemon")

    async def run(self):
        self._logger.info("daemon starting name=%s display=%s location=%s",
                          self.machine_name, self.machine_display, self.location)
        attempt = 0
        while not self._stop:
            try:
                await self._session()
                attempt = 0
            except asyncio.CancelledError:
                break
            except Exception:
                self._logger.error("session crashed:\n%s", traceback.format_exc())
            if self._stop:
                break
            attempt += 1
            delay = min(self.reconnect_base ** attempt, self.reconnect_max)
            self._logger.info("reconnecting in %.1fs (attempt %d)", delay, attempt)
            await asyncio.sleep(delay)
        self._logger.info("daemon stopped")
        return 0

    def shutdown(self):
        self._stop = True

    async def _login(self) -> str | None:
        """POST /auth/login to get a gateway token. Returns token or None."""
        import urllib.request
        user = os.environ.get("GATEWAY_USERNAME", "")
        password = os.environ.get("GATEWAY_PASSWORD", "")
        if not user or not password:
            return None
        try:
            from urllib.parse import urlparse, urlunparse
            parts = urlparse(self.gateway_url)
            login_url = urlunparse(("http", parts.netloc, "/auth/login", "", "", ""))
            payload = json.dumps({"username": user, "password": password}).encode()
            req = urllib.request.Request(login_url, data=payload,
                headers={"Content-Type": "application/json"}, method="POST")
            with urllib.request.urlopen(req, timeout=10) as r:
                token = json.loads(r.read()).get("token")
                if token:
                    self._logger.info("gateway login ok token=%s...", token[:16])
                    return token
        except Exception:
            self._logger.error("gateway login failed:\n%s", traceback.format_exc())
        return None

    async def _session(self):
        token = await self._login()
        if not token:
            self._logger.error("no gateway token, cannot connect")
            await asyncio.sleep(10)
            return
        ws_url = f"{self.gateway_url}?token={token}"
        self._logger.info("connecting to %s ...", self.gateway_url)
        self._ws = await websockets.connect(
            ws_url,
            ping_interval=20,
            ping_timeout=10,
            close_timeout=5,
        )
        self._logger.info("connected")
        try:
            await self._register()
            await asyncio.gather(self._reader(), self._heartbeat_loop())
        except ConnectionClosed as cc:
            self._logger.warning("connection closed code=%s", cc.code)
        finally:
            if self._ws:
                await self._ws.close()
            self._ws = None

    async def _register(self):
        payload = {"type": "register", "machine_name": self.machine_name,
                   "machine_display": self.machine_display, "location": self.location,
                   "hostname": socket.gethostname(), "os": platform.system().lower(),
                   "python_version": platform.python_version(), "pid": os.getpid(),
                   "timestamp": now_iso()}
        await self._send(payload)
        self._logger.info("register sent display=%s", self.machine_display)

    async def _reader(self):
        assert self._ws is not None
        async for raw in self._ws:
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                self._logger.debug("non-json frame len=%d", len(raw))
                continue
            await self._dispatch(msg)

    async def _dispatch(self, msg):
        msg_type = msg.get("type", "")
        self._logger.debug("rx %s", msg_type)
        if msg_type == "ping":
            await self._send({"type": "pong", "timestamp": now_iso()})
        elif msg_type == "welcome":
            self._logger.info("gateway welcome: %s", msg.get("message", ""))
        elif msg_type == "task":
            self._logger.info("task received id=%s", msg.get("task_id", "?"))
            await self._send({"type": "task_ack", "task_id": msg.get("task_id"), "status": "received", "timestamp": now_iso()})
        elif msg_type == "shutdown":
            self._logger.info("gateway requested shutdown")
            self._stop = True
        elif msg_type == "error":
            self._logger.error("gateway error: %s", msg.get("message", "unknown"))
        else:
            self._logger.debug("unhandled type=%s", msg_type)

    async def _heartbeat_loop(self):
        while not self._stop:
            await asyncio.sleep(self.heartbeat_interval)
            try:
                await self._send({"type": "heartbeat", "machine_name": self.machine_name, "timestamp": now_iso()})
            except Exception:
                break

    async def _send(self, payload):
        if self._ws is None:
            return
        await self._ws.send(json.dumps(payload, ensure_ascii=False))

def build_parser():
    p = argparse.ArgumentParser(description="UnionAgents Launcher Daemon")
    p.add_argument("--gateway-url", required=True)
    p.add_argument("--machine-name", default=socket.gethostname())
    p.add_argument("--machine-display", default=socket.gethostname())
    p.add_argument("--location", default="unknown")
    p.add_argument("--log-path", default="launcher.log")
    p.add_argument("--heartbeat-interval", type=float, default=30.0)
    p.add_argument("--reconnect-max", type=float, default=60.0)
    return p

def setup_logging(log_path):
    logging.basicConfig(level=logging.INFO,
                        format="%(asctime)s [%(name)s] %(levelname)s %(message)s",
                        handlers=[logging.FileHandler(log_path, encoding="utf-8"),
                                  logging.StreamHandler(sys.stdout)])

async def main_async(args):
    daemon = GatewayDaemon(gateway_url=args.gateway_url, machine_name=args.machine_name,
                           machine_display=args.machine_display, location=args.location,
                           heartbeat_interval=args.heartbeat_interval, reconnect_max=args.reconnect_max)
    loop = asyncio.get_running_loop()
    def _sig():
        daemon.shutdown()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, _sig)
        except NotImplementedError:
            pass
    return await daemon.run()

def main():
    parser = build_parser()
    args = parser.parse_args()
    setup_logging(args.log_path)
    try:
        return asyncio.run(main_async(args))
    except KeyboardInterrupt:
        return 0

if __name__ == "__main__":
    raise SystemExit(main())
