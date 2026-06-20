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
import logging
import os
from typing import Any, Dict, Optional

from gateway.platforms.base import (
    BasePlatformAdapter,
    SendResult,
)
from gateway.config import Platform

logger = logging.getLogger(__name__)


PLATFORM_NAME = "uas"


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

        logger.info(
            "UASAdapter init: agent_id=%s name=%s gateway=%s model=%s",
            self.agent_id,
            self.agent_name,
            self.gateway_url,
            self.llm_model,
        )

    # ------------------------------------------------------------------
    # Lifecycle (M1: no-op; M2 wires consumer loop)
    # ------------------------------------------------------------------

    async def connect(self) -> bool:
        logger.info("UASAdapter.connect() — M1 stub (no-op)")
        self._mark_connected()
        return True

    async def disconnect(self) -> None:
        logger.info("UASAdapter.disconnect() — M1 stub (no-op)")
        self._mark_disconnected()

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
