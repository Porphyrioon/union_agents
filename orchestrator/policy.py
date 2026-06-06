"""Routing policy — determines which agent_type a task should be assigned to.

Reads `config/routing_policy.json` at import time.  Every agent entry may
declare `enabled`, an `expires_at` cutoff, `allowed_task_types`, and a
`fallback_agent`.

`assign_agent(task_type)` returns the best agent_type for a given task type.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

_DEFAULT_CONFIG_PATH = Path(__file__).resolve().parents[1] / "config" / "routing_policy.json"

logger = logging.getLogger("***REMOVED***.policy")

# ── load policy once ───────────────────────────────────────────────────────


def _load_policy(path: Path = _DEFAULT_CONFIG_PATH) -> dict[str, Any]:
    if not path.exists():
        logger.warning("routing_policy.json not found at %s — using defaults", path)
        return {"agents": {}}
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


_policy = _load_policy()


# ── public API ─────────────────────────────────────────────────────────────


def assign_agent(task_type: str) -> str:
    """Return the agent_type that should handle *task_type*.

    Walk every agent entry; the first whose `allowed_task_types` includes
    *task_type* AND that is currently active wins.

    Falls back to `"claude_code"` for coding/review tasks when no policy matches,
    and `"codewhile"` as the universal fallback for everything else.
    """
    now = datetime.now(timezone.utc)
    agents = _policy.get("agents", {})

    for agent_name, cfg in agents.items():
        if not cfg.get("enabled", False):
            continue

        expires_at = cfg.get("expires_at")
        if expires_at:
            try:
                cutoff = datetime.fromisoformat(expires_at)
                if now >= cutoff:
                    logger.debug(
                        "agent %s expired at %s — skipping", agent_name, expires_at
                    )
                    continue
            except ValueError:
                logger.warning(
                    "agent %s has invalid expires_at %r — skipping",
                    agent_name,
                    expires_at,
                )
                continue

        allowed = cfg.get("allowed_task_types", [])
        if not allowed:
            continue

        if task_type in allowed:
            logger.debug("routing %s → %s", task_type, agent_name)
            return agent_name

    # Smart fallback: coding/review tasks go to claude_code by default
    coding_types = {"coding", "review", "implementation", "fix", "feature"}
    if task_type.lower() in coding_types:
        logger.debug("routing %s → claude_code (default fallback for coding tasks)", task_type)
        return "claude_code"

    # universal fallback
    logger.debug("routing %s → codewhile (fallback)", task_type)
    return "codewhile"


def reload_policy(path: Path | None = None) -> None:
    """Force-reload the routing policy from disk (useful for hot-reload)."""
    global _policy
    _policy = _load_policy(path or _DEFAULT_CONFIG_PATH)
    logger.info("routing policy reloaded")


def get_policy() -> dict[str, Any]:
    """Return the current in-memory policy (read-only snapshot)."""
    return _policy
