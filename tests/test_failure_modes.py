"""Failure-mode tests for UnionAgents Orchestrator.

These are integration tests that require a running PostgreSQL instance
with DATABASE_URL set.  Run with:

    pytest tests/test_failure_modes.py -v

Requires: psycopg, pytest (pip install psycopg pytest)
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib import error, request
from uuid import UUID

import pytest

try:
    import psycopg
    from psycopg.rows import dict_row
    from psycopg.types.json import Jsonb
    _HAS_PSYCOPG = True
except ImportError:
    _HAS_PSYCOPG = False
    psycopg = None  # type: ignore[assignment]
    dict_row = None  # type: ignore[assignment]
    Jsonb = None  # type: ignore[assignment]

# ── helpers ────────────────────────────────────────────────────────────────

REPO_ROOT = Path(__file__).resolve().parents[1]
ORCH_URL = os.environ.get("ORCHESTRATOR_URL", "http://***REMOVED***:8000")
DB_URL = os.environ.get("DATABASE_URL", "")


def _db():
    """Return a fresh psycopg connection (dict rows)."""
    if not _HAS_PSYCOPG:
        pytest.skip("psycopg not installed")
    return psycopg.connect(DB_URL, row_factory=dict_row)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _post_json(path: str, payload: dict) -> dict:
    url = f"{ORCH_URL.rstrip('/')}{path}"
    data = json.dumps(payload).encode("utf-8")
    req = request.Request(url, data=data, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode("utf-8"))  # type: ignore[no-any-return]
    except error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"POST {url} {exc.code}: {detail}") from exc


def _get_json(path: str) -> dict:
    url = f"{ORCH_URL.rstrip('/')}{path}"
    with request.urlopen(url, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))  # type: ignore[no-any-return]


def _register_worker(name: str) -> UUID:
    resp = _post_json("/agents/register", {
        "name": name,
        "agent_type": "generic",
        "host_id": f"test-{name}",
        "os": "linux",
        "available_commands": ["python"],
        "workspace_root": str(REPO_ROOT),
        "max_concurrency": 1,
        "network_capabilities": ["outbound-http"],
        "capabilities": {},
    })
    return UUID(resp["agent_id"])


def _create_task(agent_id: UUID, task_type: str = "test") -> UUID:
    """Create a task via API and immediately lease it to *agent_id* (simulate poll)."""
    resp = _post_json("/tasks", {
        "title": f"test-{task_type}-{_utcnow().isoformat()}",
        "description": f"Failure mode test for {task_type}.",
        "task_type": task_type,
        "priority": 100,
        "max_attempts": 3,
        "acceptance_check": {"type": "manual"},
    })
    task_id = UUID(resp["id"])

    # Simulate worker poll: advance to leased → running
    poll = _post_json("/tasks/poll", {"agent_id": str(agent_id)})
    assert poll.get("task") is not None, f"Failed to poll task {task_id}"
    _post_json(f"/tasks/{task_id}/heartbeat", {"agent_id": str(agent_id)})
    return task_id


# ── fixtures ───────────────────────────────────────────────────────────────


@pytest.fixture(scope="module")
def agent_id() -> UUID:
    """Register a test worker once per module."""
    if not DB_URL or not _HAS_PSYCOPG:
        pytest.skip("DATABASE_URL not set or psycopg not installed")
    return _register_worker("failure-test-worker")


# ── test: blocked_auth ─────────────────────────────────────────────────────


def test_blocked_auth(agent_id: UUID) -> None:
    """Sending fail with error_type=blocked_auth puts the task in blocked_auth."""
    task_id = _create_task(agent_id, "blocked_auth")

    resp = _post_json(f"/tasks/{task_id}/fail", {
        "agent_id": str(agent_id),
        "error_type": "blocked_auth",
        "error_message": "GitHub token expired — re-auth required.",
    })
    assert resp["status"] == "blocked_auth"

    # Verify task status via DB
    with _db() as conn:
        task = conn.execute("SELECT status FROM tasks WHERE id = %s", (task_id,)).fetchone()
        assert task["status"] == "blocked_auth"

    # Clean up: cancel
    _post_json(f"/tasks/{task_id}/cancel", {})


# ── test: blocked_rate_limit ───────────────────────────────────────────────


def test_blocked_rate_limit(agent_id: UUID) -> None:
    """Sending fail with error_type=blocked_rate_limit sets blocked_until."""
    task_id = _create_task(agent_id, "blocked_rate_limit")
    blocked_until = (_utcnow() + timedelta(seconds=60)).isoformat()

    resp = _post_json(f"/tasks/{task_id}/fail", {
        "agent_id": str(agent_id),
        "error_type": "blocked_rate_limit",
        "error_message": "API rate limit exceeded (429).",
        "blocked_until": blocked_until,
    })
    assert resp["status"] == "blocked_rate_limit"

    with _db() as conn:
        task = conn.execute(
            "SELECT status, blocked_until FROM tasks WHERE id = %s", (task_id,)
        ).fetchone()
        assert task["status"] == "blocked_rate_limit"
        assert task["blocked_until"] is not None

    # Also verify blocked_until < now() + 61s
    assert task["blocked_until"] < _utcnow() + timedelta(seconds=61)

    # Clean up: cancel
    _post_json(f"/tasks/{task_id}/cancel", {})


def test_blocked_rate_limit_requires_blocked_until(agent_id: UUID) -> None:
    """blocked_rate_limit without blocked_until should return 422."""
    task_id = _create_task(agent_id, "blocked_rate_limit_no_until")

    url = f"{ORCH_URL.rstrip('/')}/tasks/{task_id}/fail"
    data = json.dumps({
        "agent_id": str(agent_id),
        "error_type": "blocked_rate_limit",
        "error_message": "Missing blocked_until.",
    }).encode("utf-8")
    req = request.Request(url, data=data, headers={"Content-Type": "application/json"}, method="POST")
    with pytest.raises(error.HTTPError) as exc_info_obj:
        request.urlopen(req, timeout=10)
    assert exc_info_obj.value.code == 422  # type: ignore[union-attr]

    _post_json(f"/tasks/{task_id}/cancel", {})


# ── test: timeout_silent (scanner-driven) ──────────────────────────────────


def test_timeout_silent_scanner(agent_id: UUID) -> None:
    """Force a lease to expire and verify the scanner moves it to timeout_silent."""
    try:
        from orchestrator.scanner import _scan_expired_leases
    except ImportError:
        pytest.skip("psycopg not available for scanner test")

    task_id = _create_task(agent_id, "timeout_silent")

    # Force lease expiry to the past
    with _db() as conn:
        conn.execute(
            """
            UPDATE tasks
            SET lease_expires_at = %(past)s, updated_at = %(past)s
            WHERE id = %(task_id)s
            """,
            {"past": _utcnow() - timedelta(seconds=120), "task_id": task_id},
        )
        conn.execute(
            """
            UPDATE task_attempts
            SET lease_expires_at = %(past)s
            WHERE task_id = %(task_id)s AND status IN ('leased', 'running')
            """,
            {"past": _utcnow() - timedelta(seconds=120), "task_id": task_id},
        )
        conn.commit()

    # Run scanner
    with _db() as conn:
        _scan_expired_leases(conn)
        conn.commit()

    # Verify
    with _db() as conn:
        task = conn.execute("SELECT status FROM tasks WHERE id = %s", (task_id,)).fetchone()
        assert task["status"] == "timeout_silent"

    _post_json(f"/tasks/{task_id}/cancel", {})


def test_reset_timeout_silent_to_queued(agent_id: UUID) -> None:
    """timeout_silent tasks should be recoverable through the management API."""
    try:
        from orchestrator.scanner import _scan_expired_leases
    except ImportError:
        pytest.skip("psycopg not available for scanner test")

    task_id = _create_task(agent_id, "timeout_silent_reset")

    with _db() as conn:
        conn.execute(
            """
            UPDATE tasks
            SET lease_expires_at = %(past)s, updated_at = %(past)s
            WHERE id = %(task_id)s
            """,
            {"past": _utcnow() - timedelta(seconds=120), "task_id": task_id},
        )
        conn.execute(
            """
            UPDATE task_attempts
            SET lease_expires_at = %(past)s
            WHERE task_id = %(task_id)s AND status IN ('leased', 'running')
            """,
            {"past": _utcnow() - timedelta(seconds=120), "task_id": task_id},
        )
        conn.commit()

    with _db() as conn:
        _scan_expired_leases(conn)
        conn.commit()

    resp = _post_json(f"/tasks/{task_id}/reset", {})
    assert resp["status"] == "queued"

    with _db() as conn:
        task = conn.execute(
            "SELECT status, lease_owner, lease_expires_at FROM tasks WHERE id = %s",
            (task_id,),
        ).fetchone()
        assert task["status"] == "queued"
        assert task["lease_owner"] is None
        assert task["lease_expires_at"] is None

    _post_json(f"/tasks/{task_id}/cancel", {})


# ── test: state machine validation ─────────────────────────────────────────


def test_state_machine_rejects_illegal_transitions() -> None:
    """Unit test: the state machine should reject illegal transitions."""
    from orchestrator.state_machine import apply_transition

    # done is terminal
    with pytest.raises(ValueError, match="Illegal state transition"):
        apply_transition("done", "queued")

    # queued → running is not a direct transition (must go through leased)
    with pytest.raises(ValueError, match="Illegal state transition"):
        apply_transition("queued", "running")

    # legal transitions should not raise
    apply_transition("queued", "leased")
    apply_transition("leased", "running")
    apply_transition("running", "done")


# ── test: dag dependency resolution ────────────────────────────────────────


def test_dag_ready_task_ids() -> None:
    """Unit test: only tasks with all dependencies done are ready."""
    from orchestrator.dag import ready_task_ids

    tasks = [
        {"id": "t1", "status": "done",    "dependencies": []},
        {"id": "t2", "status": "done",    "dependencies": []},
        {"id": "t3", "status": "queued",  "dependencies": []},
        {"id": "t4", "status": "queued",  "dependencies": ["t1", "t2"]},
        {"id": "t5", "status": "queued",  "dependencies": ["t1", "t3"]},  # t3 not done
    ]

    ready = ready_task_ids(tasks)
    assert set(ready) == {"t3", "t4"}  # t5 blocked on t3


# ── test: acceptance check types ───────────────────────────────────────────


def test_acceptance_command_pass() -> None:
    from orchestrator.acceptance import run_acceptance_check
    result = run_acceptance_check({
        "type": "command",
        "command": ["python", "-c", "print('ok')"],
    })
    assert result == "pass"


def test_acceptance_command_fail() -> None:
    from orchestrator.acceptance import run_acceptance_check
    result = run_acceptance_check({
        "type": "command",
        "command": ["python", "-c", "import sys; sys.exit(1)"],
    })
    assert result == "fail"


def test_acceptance_manual() -> None:
    from orchestrator.acceptance import run_acceptance_check
    result = run_acceptance_check({"type": "manual"})
    assert result == "needs_review"


def test_acceptance_unknown_type() -> None:
    from orchestrator.acceptance import run_acceptance_check
    result = run_acceptance_check({"type": "nonexistent"})
    assert result == "fail"


# ── test: routing policy ───────────────────────────────────────────────────


def test_routing_policy_opencode_***REMOVED***d_for_core() -> None:
    """Core task types should NOT be routed to opencode."""
    from orchestrator.policy import assign_agent
    agent = assign_agent("core-implementation")
    assert agent == "codewhile"  # falls back because core tasks not in opencode allowlist


def test_routing_policy_opencode_allowed() -> None:
    """opencode's allowed_task_types should be routable to opencode."""
    from orchestrator.policy import assign_agent
    agent = assign_agent("api-routing-design")
    assert agent == "opencode"
