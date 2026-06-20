"""ils event consumer with exponential backoff.

Ports the M2 consumer loop from plugins/hermes-uas/adapter.py with the
hermes parent-class coupling removed. Pure asyncio, no external deps.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import random
from typing import Any, Awaitable, Callable, Dict, List, Optional

logger = logging.getLogger(__name__)


class ExponentialBackoff:
    """Backoff with optional full jitter, capped. Reset on success."""

    def __init__(self, *, start: float = 1.0, cap: float = 30.0,
                 factor: float = 2.0, jitter: bool = True):
        self.start = start
        self.cap = cap
        self.factor = factor
        self.jitter = jitter
        self._current = start

    def reset(self) -> None:
        self._current = self.start

    def next(self) -> float:
        delay = min(self._current, self.cap)
        self._current = min(self._current * self.factor, self.cap)
        if self.jitter:
            delay = random.uniform(0.0, delay)
        return delay


EventHandler = Callable[[Dict[str, Any]], Awaitable[None]]


class Consumer:
    """Long-running consumer of `ils event consume chat`."""

    def __init__(
        self,
        *,
        ils_bin: str,
        agent_id: str,
        gateway_url: str,
        gateway_password: str,
        handler: EventHandler,
        backoff: Optional[ExponentialBackoff] = None,
    ):
        self.ils_bin = ils_bin
        self.agent_id = agent_id
        self.gateway_url = gateway_url
        self.gateway_password = gateway_password
        self.handler = handler
        self.backoff = backoff or ExponentialBackoff(start=1.0, cap=30.0)
        self._proc: Optional[asyncio.subprocess.Process] = None
        self._task: Optional[asyncio.Task] = None

    async def start(self) -> None:
        if self._task and not self._task.done():
            return
        self._task = asyncio.create_task(
            self._run(), name=f"brain-consumer-{self.agent_id}"
        )

    async def stop(self) -> None:
        task = self._task
        self._task = None
        if task and not task.done():
            task.cancel()
            try:
                await task
            except (asyncio.CancelledError, Exception):
                pass
        proc = self._proc
        self._proc = None
        if proc is not None and proc.returncode is None:
            try:
                proc.terminate()
                try:
                    await asyncio.wait_for(proc.wait(), timeout=3.0)
                except asyncio.TimeoutError:
                    proc.kill()
                    await proc.wait()
            except ProcessLookupError:
                pass

    async def _run(self) -> None:
        while True:
            try:
                await self._spawn_and_pump()
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("brain consumer crashed")
            delay = self.backoff.next()
            logger.warning("brain consumer respawn in %.2fs", delay)
            try:
                await asyncio.sleep(delay)
            except asyncio.CancelledError:
                raise

    async def _spawn_and_pump(self) -> None:
        env = os.environ.copy()
        if self.gateway_password:
            env["GATEWAY_PASSWORD"] = self.gateway_password
        env["NO_PROXY"] = "*"
        env["HTTP_PROXY"] = ""
        env["HTTPS_PROXY"] = ""

        argv: List[str] = [
            self.ils_bin,
            "event", "consume", "chat",
            "--agent-id", self.agent_id,
            "--max-events", "0",
            "--gateway-url", self.gateway_url,
        ]
        logger.info("brain consumer spawn: %s", " ".join(argv))

        proc = await asyncio.create_subprocess_exec(
            *argv,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            env=env,
        )
        self._proc = proc
        self.backoff.reset()

        assert proc.stdout is not None
        try:
            async for raw in proc.stdout:
                line = raw.decode("utf-8", errors="replace").strip()
                if not line:
                    continue
                try:
                    event = json.loads(line)
                except json.JSONDecodeError:
                    logger.debug("non-JSON skipped: %s", line[:120])
                    continue
                if not isinstance(event, dict):
                    continue
                if event.get("type") != "chat":
                    continue
                asyncio.create_task(self.handler(event))
        finally:
            rc = await proc.wait()
            self._proc = None
            stderr_bytes = b""
            if proc.stderr is not None:
                try:
                    stderr_bytes = await proc.stderr.read()
                except Exception:
                    pass
            logger.warning(
                "ils consumer exited rc=%s stderr=%s",
                rc,
                stderr_bytes.decode("utf-8", errors="replace")[:500],
            )
