"""Centralised state-transition validator for task status.

Every transition runs through `apply_transition(task_status, new_status)`.
Illegal transitions raise `ValueError`.

The transition table is derived from docs/mvp-architecture-confirmed.md §1.
"""

from __future__ import annotations

from typing import Literal

TaskStatus = Literal[
    "queued",
    "leased",
    "running",
    "blocked_permission",
    "blocked_auth",
    "blocked_rate_limit",
    "blocked_env",
    "timeout_silent",
    "cancelled",
    "failed_retryable",
    "failed_final",
    "needs_review",
    "done",
]

# ── legal transitions ─────────────────────────────────────────────────────
#
# Key:
#   queued               → leased, cancelled
#   leased               → running, timeout_silent, cancelled
#   running              → done, failed_retryable, failed_final,
#                           blocked_permission, blocked_auth, blocked_rate_limit,
#                           blocked_env, needs_review, timeout_silent, cancelled
#   failed_retryable     → queued, cancelled
#   blocked_permission   → queued, cancelled
#   blocked_auth         → queued, cancelled
#   blocked_rate_limit   → queued, cancelled
#   blocked_env          → queued, cancelled
#   timeout_silent       → queued, needs_review, cancelled
#   needs_review         → queued, cancelled
#   done | failed_final | cancelled  → (terminal — no outbound transitions)
#
# Agent types: reasonix, claude_code, codewhile, opencode, generic, codex, hermes
# All agent types follow the same state machine. The orchestrator does not
# distinguish between agent types at the state machine level — capability
# matching and routing are handled by policy.py and the poll endpoint.

_TRANSITIONS: dict[TaskStatus, set[TaskStatus]] = {
    "queued":              {"leased", "cancelled"},
    "leased":              {"running", "timeout_silent", "cancelled"},
    "running":             {
        "done",
        "failed_retryable",
        "failed_final",
        "blocked_permission",
        "blocked_auth",
        "blocked_rate_limit",
        "blocked_env",
        "needs_review",
        "timeout_silent",
        "cancelled",
    },
    "failed_retryable":    {"queued", "cancelled"},
    "blocked_permission":  {"queued", "cancelled"},
    "blocked_auth":        {"queued", "cancelled"},
    "blocked_rate_limit":  {"queued", "cancelled"},
    "blocked_env":         {"queued", "cancelled"},
    "timeout_silent":      {"queued", "needs_review", "cancelled"},
    "needs_review":        {"queued", "cancelled"},
    # terminal states — no outbound set means all transitions are illegal
    "done":                set(),
    "failed_final":        set(),
    "cancelled":           set(),
}


def apply_transition(current: TaskStatus, new: TaskStatus) -> None:
    """Validate and record a state transition.

    Raises `ValueError` if `current → new` is not a legal transition.
    """
    allowed = _TRANSITIONS.get(current)
    if allowed is None:
        raise ValueError(f"Unknown task status: {current!r}")
    if new not in allowed:
        raise ValueError(
            f"Illegal state transition: {current!r} → {new!r}. "
            f"Allowed targets: {sorted(allowed)}"
        )


def is_terminal(status: TaskStatus) -> bool:
    """Return True if *status* is a terminal state (no further transitions)."""
    return _TRANSITIONS.get(status, set()) == set()


def allowed_targets(status: TaskStatus) -> set[TaskStatus]:
    """Return the set of legal next states from *status*."""
    return _TRANSITIONS.get(status, set()).copy()
