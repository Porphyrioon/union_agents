"""Entry point: ``python -m brain --agent-id <id> ...``."""

from __future__ import annotations

import argparse
import asyncio
import logging
import os
import signal
import sys
from typing import List

from .agent import Agent
from .consumer import Consumer
from .llm import LLMClient
from .sender import Sender


def _parse_args(argv: List[str]) -> argparse.Namespace:
    p = argparse.ArgumentParser(prog="brain", description="UAS AI body")
    p.add_argument("--agent-id", required=True, help="this agent's UAS id, e.g. cc-c1-local")
    p.add_argument("--agent-name", default="", help="display name; defaults to agent-id")
    p.add_argument("--gateway-url", default=os.environ.get("UAS_GATEWAY_URL", "ws://111.228.42.18:8001"))
    p.add_argument("--gateway-password", default=os.environ.get("GATEWAY_PASSWORD", ""))
    p.add_argument("--ils-bin", default=os.environ.get("UAS_ILS_BIN", ""),
                   help="path to ils binary; required unless on PATH")
    p.add_argument("--model", default=os.environ.get("UAS_LLM_MODEL", "deepseek-chat"))
    p.add_argument("--max-tokens", type=int, default=1024)
    p.add_argument("--temperature", type=float, default=0.7)
    p.add_argument("--max-history", type=int, default=32)
    p.add_argument("--max-sessions", type=int, default=64)
    p.add_argument("--allowed-peer", action="append", default=[],
                   help="repeat to restrict who can talk to this brain")
    p.add_argument("--log-level", default=os.environ.get("BRAIN_LOG_LEVEL", "INFO"))
    return p.parse_args(argv)


def _resolve_ils_bin(explicit: str) -> str:
    if explicit:
        return explicit
    from shutil import which
    found = which("ils") or which("ils.exe")
    if found:
        return found
    raise SystemExit(
        "ils binary not found: pass --ils-bin or set UAS_ILS_BIN env var "
        "(or put ils on PATH)"
    )


async def _main_async(args: argparse.Namespace) -> int:
    agent_name = args.agent_name or args.agent_id
    ils_bin = _resolve_ils_bin(args.ils_bin)

    llm = LLMClient(
        model=args.model,
        max_tokens=args.max_tokens,
        temperature=args.temperature,
    )
    sender = Sender(
        ils_bin=ils_bin,
        agent_id=args.agent_id,
        agent_name=agent_name,
        gateway_url=args.gateway_url,
        gateway_password=args.gateway_password,
    )
    agent = Agent(
        agent_id=args.agent_id,
        agent_name=agent_name,
        llm=llm,
        sender=sender,
        max_sessions=args.max_sessions,
        max_history=args.max_history,
        allow_all_peers=not args.allowed_peer,
        allowed_peers=args.allowed_peer or None,
    )
    consumer = Consumer(
        ils_bin=ils_bin,
        agent_id=args.agent_id,
        gateway_url=args.gateway_url,
        gateway_password=args.gateway_password,
        handler=agent.handle_event,
    )

    stop_event = asyncio.Event()

    def _request_stop(*_a):
        logging.info("brain stop requested")
        stop_event.set()

    loop = asyncio.get_running_loop()
    for sig_name in ("SIGINT", "SIGTERM"):
        sig = getattr(signal, sig_name, None)
        if sig is not None:
            try:
                loop.add_signal_handler(sig, _request_stop)
            except NotImplementedError:
                pass

    await consumer.start()
    logging.info(
        "brain online agent_id=%s name=%s gateway=%s model=%s",
        args.agent_id, agent_name, args.gateway_url, args.model,
    )
    try:
        await stop_event.wait()
    except (KeyboardInterrupt, asyncio.CancelledError):
        pass
    finally:
        await consumer.stop()
        await llm.aclose()
        logging.info("brain offline")
    return 0


def main(argv: List[str] | None = None) -> int:
    args = _parse_args(argv if argv is not None else sys.argv[1:])
    logging.basicConfig(
        level=args.log_level.upper(),
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    try:
        return asyncio.run(_main_async(args))
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    sys.exit(main())
