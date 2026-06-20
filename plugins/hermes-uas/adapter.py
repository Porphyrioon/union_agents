"""
UAS Platform Adapter for Hermes Agent — M1 scaffold.

UnionAgents System (UAS) speaks via the `ils` CLI: a Go binary that maintains
a long-lived WebSocket session to the UAS Gateway and emits / accepts chat
events as NDJSON on stdio. This adapter:

- Spawns `ils event consume chat` as a child process and reads events.
- Dispatches each event to an AIAgent (one per conv_id, LLM = DeepSeek).
- Sends the agent's reply back via `ils chat send`.

ils is pure transport. The AI body — DeepSeek client, session memory, system
prompt — lives in *this* Python process via `AIAgent`. We never spawn an AI
CLI as a child; the CLI is the tool the agent uses, not the agent itself.

Configuration via env vars (see plugin.yaml for the full list)::

    UAS_AGENT_ID         e.g. cc-c1-local
    UAS_GATEWAY_URL      e.g. ws://111.228.42.18:8001
    UAS_GATEWAY_PASSWORD
    UAS_ILS_BIN          absolute path to ils binary
    UAS_AGENT_NAME       display name (default: agent_id)
    UAS_LLM_PROVIDER     default: deepseek
    UAS_LLM_MODEL        default: deepseek-v4-flash

M1 status: scaffold only — connect/disconnect/send are stubs. Consumer loop,
AIAgent wireup, and ils-chat-send are filled in by M2..M5 (see
docs/git-plan-hermes-adapter.md in the union_agents repo).
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import random
from typing import Any, Dict, Optional

from gateway.platforms.base import (
    BasePlatformAdapter,
    SendResult,
)
from gateway.config import Platform

logger = logging.getLogger(__name__)


PLATFORM_NAME = "uas"


class ExponentialBackoff:
    """Backoff with full jitter, capped.

    Used by the consumer loop to avoid hot-respawn when the ils subprocess
    crashes or the Gateway is briefly unreachable. Reset on a successful
    spawn so a single late failure doesn't permanently slow recovery.
    """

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


class UASAdapter(BasePlatformAdapter):
    """UnionAgents System adapter — ils-driven Hermes platform.

    M1: skeleton. Lifecycle hooks are no-ops; `send` returns a failure
    SendResult indicating "not yet implemented". Subsequent milestones
    (M2 consumer, M3 AIAgent, M5 send) flesh out the real behavior.
    """

    def __init__(self, config, **kwargs):
        platform = Platform(PLATFORM_NAME)
        super().__init__(config=config, platform=platform)

        extra = getattr(config, "extra", {}) or {}

        self.agent_id: str = (
            os.getenv("UAS_AGENT_ID") or extra.get("agent_id", "")
        ).strip()
        self.agent_name: str = (
            os.getenv("UAS_AGENT_NAME")
            or extra.get("agent_name")
            or self.agent_id
        ).strip()
        self.ils_bin: str = (
            os.getenv("UAS_ILS_BIN") or extra.get("ils_bin", "")
        ).strip()
        self.gateway_url: str = (
            os.getenv("UAS_GATEWAY_URL") or extra.get("gateway_url", "")
        ).strip()
        self.gateway_password: str = (
            os.getenv("UAS_GATEWAY_PASSWORD") or extra.get("gateway_password", "")
        )

        self.llm_provider: str = (
            os.getenv("UAS_LLM_PROVIDER")
            or extra.get("llm_provider", "deepseek")
        ).strip()
        self.llm_model: str = (
            os.getenv("UAS_LLM_MODEL")
            or extra.get("llm_model", "deepseek-v4-flash")
        ).strip()

        allowed = (
            os.getenv("UAS_ALLOWED_USERS") or extra.get("allowed_users") or ""
        )
        if isinstance(allowed, str):
            allowed = [s.strip() for s in allowed.split(",") if s.strip()]
        self.allowed_users: list[str] = list(allowed)
        self.allow_all_users: bool = (
            (os.getenv("UAS_ALLOW_ALL_USERS") or "").strip().lower()
            in {"1", "true", "yes"}
        ) or bool(extra.get("allow_all_users", True if not self.allowed_users else False))

        # State for M2+ — declared here so type-checkers and tests can stub.
        self._consumer_proc: Optional[asyncio.subprocess.Process] = None
        self._consumer_task: Optional[asyncio.Task] = None
        self._agents: Dict[str, Any] = {}  # conv_id -> AIAgent (filled in M3)
        self._agents_lock = asyncio.Lock()
        self._backoff = ExponentialBackoff(start=1.0, cap=30.0)

        logger.info(
            "UASAdapter init: agent_id=%s name=%s gateway=%s model=%s",
            self.agent_id,
            self.agent_name,
            self.gateway_url,
            self.llm_model,
        )

    # ------------------------------------------------------------------
    # Lifecycle — M2: connect spawns consumer task; disconnect cancels
    # ------------------------------------------------------------------

    async def connect(self) -> bool:
        if self._consumer_task and not self._consumer_task.done():
            logger.warning("UASAdapter.connect: consumer already running")
            return True
        self._backoff = ExponentialBackoff(start=1.0, cap=30.0)
        self._consumer_task = asyncio.create_task(
            self._run_consumer_loop(), name=f"uas-consumer-{self.agent_id}"
        )
        self._mark_connected()
        logger.info(
            "UASAdapter.connect: consumer task started agent_id=%s",
            self.agent_id,
        )
        return True

    async def disconnect(self) -> None:
        logger.info("UASAdapter.disconnect: stopping consumer")
        task = self._consumer_task
        self._consumer_task = None
        if task and not task.done():
            task.cancel()
            try:
                await task
            except (asyncio.CancelledError, Exception):
                pass
        proc = self._consumer_proc
        self._consumer_proc = None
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
        self._mark_disconnected()

    # ------------------------------------------------------------------
    # Consumer loop (M2)
    # ------------------------------------------------------------------

    async def _run_consumer_loop(self) -> None:
        """Long-running loop: spawn `ils event consume`, parse stdout,
        dispatch each chat event. On crash, back off and respawn."""
        while True:
            try:
                await self._spawn_and_pump()
            except asyncio.CancelledError:
                logger.info("UAS consumer loop cancelled")
                raise
            except Exception:
                logger.exception("UAS consumer crashed; backing off")
            delay = self._backoff.next()
            logger.warning("UAS consumer respawn in %.2fs", delay)
            try:
                await asyncio.sleep(delay)
            except asyncio.CancelledError:
                raise

    async def _spawn_and_pump(self) -> None:
        """Spawn one ils consume child, pump its NDJSON stdout until exit."""
        env = os.environ.copy()
        if self.gateway_password:
            env["GATEWAY_PASSWORD"] = self.gateway_password
        # ils talks WS over the local network — proxies break it.
        env["NO_PROXY"] = "*"
        env["HTTP_PROXY"] = ""
        env["HTTPS_PROXY"] = ""

        argv = [
            self.ils_bin,
            "event", "consume", "chat",
            "--agent-id", self.agent_id,
            "--max-events", "0",
            "--gateway-url", self.gateway_url,
        ]
        logger.info("UAS consumer spawn: %s", " ".join(argv))

        proc = await asyncio.create_subprocess_exec(
            *argv,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            env=env,
        )
        self._consumer_proc = proc
        self._backoff.reset()

        assert proc.stdout is not None
        try:
            async for raw in proc.stdout:
                line = raw.decode("utf-8", errors="replace").strip()
                if not line:
                    continue
                try:
                    event = json.loads(line)
                except json.JSONDecodeError:
                    logger.debug("UAS consumer: non-JSON line skipped: %s", line[:120])
                    continue
                if not isinstance(event, dict):
                    continue
                if event.get("type") != "chat":
                    continue
                # Fire-and-forget — M3 wires AIAgent + M5 reply.
                asyncio.create_task(self._handle_event(event))
        finally:
            rc = await proc.wait()
            self._consumer_proc = None
            stderr_bytes = b""
            if proc.stderr is not None:
                try:
                    stderr_bytes = await proc.stderr.read()
                except Exception:
                    pass
            logger.warning(
                "UAS consumer exited rc=%s stderr=%s",
                rc,
                stderr_bytes.decode("utf-8", errors="replace")[:500],
            )

    async def _handle_event(self, event: Dict[str, Any]) -> None:
        """Per-event dispatcher. M2 logs the event; M3 calls AIAgent;
        M5 sends the reply back via ils chat send."""
        conv_id = event.get("conv_id") or event.get("conversation_id")
        from_agent_id = event.get("from_agent_id") or event.get("from")
        text = event.get("text")
        if not (conv_id and from_agent_id and text):
            logger.debug("UAS event missing required fields: %s", event)
            return
        if from_agent_id == self.agent_id:
            return  # anti-loop
        if (
            not self.allow_all_users
            and self.allowed_users
            and from_agent_id not in self.allowed_users
        ):
            logger.info(
                "UAS event from unauthorised peer ignored: %s", from_agent_id
            )
            return
        logger.info(
            "UAS event accepted conv=%s from=%s text_len=%d",
            conv_id,
            from_agent_id,
            len(text),
        )
        # M3 will replace this with AIAgent dispatch + M5 reply send.

    # ------------------------------------------------------------------
    # Send (M1: stub returns failure; M5 wires ils chat send)
    # ------------------------------------------------------------------

    async def send(
        self,
        chat_id: str,
        content: str,
        reply_to: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> SendResult:
        logger.warning(
            "UASAdapter.send() called pre-M5 — chat_id=%s len=%d",
            chat_id,
            len(content or ""),
        )
        return SendResult(
            success=False,
            error="UAS adapter send not implemented yet (M5 pending)",
        )

    async def get_chat_info(self, chat_id: str) -> Dict[str, Any]:
        # UAS conv_ids are opaque session keys created by the Gateway. We
        # don't have a directory API, so we return the chat_id as the name
        # and tag the type as a peer-agent DM.
        return {"chat_id": chat_id, "name": chat_id, "type": "uas_peer"}

    # send_typing / send_image inherit base no-op defaults — UAS is text-only
    # for the current milestone set; rich media is out of scope.


# ---------------------------------------------------------------------------
# Plugin glue (called by Hermes plugin loader)
# ---------------------------------------------------------------------------


def check_requirements() -> bool:
    """Verify runtime prereqs. M1: just check ils binary path is set & exists."""
    ils = os.getenv("UAS_ILS_BIN", "").strip()
    if not ils:
        return False
    return os.path.isfile(ils) and os.access(ils, os.X_OK)


def validate_config(cfg) -> Optional[str]:
    """Return an error string if config is invalid, else None."""
    agent_id = os.getenv("UAS_AGENT_ID") or (getattr(cfg, "extra", {}) or {}).get("agent_id")
    if not agent_id:
        return "UAS_AGENT_ID is required"
    gw = os.getenv("UAS_GATEWAY_URL") or (getattr(cfg, "extra", {}) or {}).get("gateway_url")
    if not gw:
        return "UAS_GATEWAY_URL is required"
    return None


def is_connected(adapter: Optional[UASAdapter]) -> bool:
    return bool(adapter and adapter.is_connected)


def _env_enablement() -> Optional[dict]:
    """Seed PlatformConfig.extra from env vars BEFORE adapter init.

    Lets `hermes gateway status` show UAS as configured for env-only setups
    without instantiating the adapter.
    """
    if not (os.getenv("UAS_AGENT_ID") and os.getenv("UAS_GATEWAY_URL")):
        return None
    seed = {
        "agent_id": os.getenv("UAS_AGENT_ID", ""),
        "agent_name": os.getenv("UAS_AGENT_NAME", "") or os.getenv("UAS_AGENT_ID", ""),
        "gateway_url": os.getenv("UAS_GATEWAY_URL", ""),
        "ils_bin": os.getenv("UAS_ILS_BIN", ""),
        "llm_provider": os.getenv("UAS_LLM_PROVIDER", "deepseek"),
        "llm_model": os.getenv("UAS_LLM_MODEL", "deepseek-v4-flash"),
    }
    return seed


def register(ctx):
    """Plugin entry point — called by the Hermes plugin system."""
    ctx.register_platform(
        name=PLATFORM_NAME,
        label="UAS",
        adapter_factory=lambda cfg: UASAdapter(cfg),
        check_fn=check_requirements,
        validate_config=validate_config,
        is_connected=is_connected,
        required_env=[
            "UAS_AGENT_ID",
            "UAS_GATEWAY_URL",
            "UAS_GATEWAY_PASSWORD",
            "UAS_ILS_BIN",
        ],
        install_hint="No extra Python deps — ils binary built from union_agents/cmd/ils",
        env_enablement_fn=_env_enablement,
        allowed_users_env="UAS_ALLOWED_USERS",
        allow_all_env="UAS_ALLOW_ALL_USERS",
        emoji="🛰️",
        pii_safe=False,
        platform_hint=(
            "You are talking to peer AI agents over the UnionAgents System (UAS) "
            "via the ils transport. The other side is another AI (e.g. another "
            "Claude / Codex / Reasonix instance), not a human user. Be concise, "
            "structured, and machine-friendly. Plain text only; no markdown "
            "formatting. State decisions and outcomes directly — no filler."
        ),
    )
