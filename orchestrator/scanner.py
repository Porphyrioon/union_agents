"""Background scanner that periodically checks for expired leases, unblocking
rate-limited tasks, and re-queuing retryable failures.

Runs every SCAN_INTERVAL_SECONDS (default 60s) as an asyncio background task.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

SCAN_INTERVAL_SECONDS = 60
AGENT_OFFLINE_AFTER_SECONDS = 180
AGENT_DEGRADED_AFTER_SECONDS = 60  # heartbeat OK but no poll in 60s → degraded
NEEDS_REVIEW_TIMEOUT_HOURS = 72
REASSIGN_AFTER_AGENT_OFFLINE_SECONDS = 1800  # 30 min
ARCHIVE_TERMINAL_AFTER_HOURS = 24
AUTO_ACCEPT_REVIEW_AFTER_HOURS = 1  # auto-accept needs_review created by review-chain completion

logger = logging.getLogger("***REMOVED***.scanner")


# ── Ordered scan steps (each runs every cycle, individually fault-tolerant) ───

SCAN_STEPS = []  # populated at module bottom


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


async def scan_loop(
    database_url: str,
    interval_seconds: int = SCAN_INTERVAL_SECONDS,
) -> None:
    """Run scan operations in a loop until cancelled.

    Connects once per iteration so that transient DB outages don't kill the loop.
    """
    while True:
        try:
            with psycopg.connect(database_url, row_factory=dict_row) as conn:
                for name, fn in SCAN_STEPS:
                    try:
                        fn(conn)
                    except Exception:
                        logger.exception("scanner step %s failed", name)
                conn.commit()
        except Exception:
            logger.exception("scanner cycle failed")
        await asyncio.sleep(interval_seconds)


# ── scan step 1: expired leases → timeout_silent ──────────────────────────


def _scan_expired_leases(conn: psycopg.Connection) -> None:
    """Move any task whose lease has expired (and is in leased/running) to
    timeout_silent.  Also finalise the matching open attempt."""
    now = _utcnow()
    rows = conn.execute(
        """
        SELECT id
        FROM tasks
        WHERE status IN ('leased', 'running')
          AND lease_expires_at < %(now)s
        FOR UPDATE SKIP LOCKED
        """,
        {"now": now},
    ).fetchall()

    for row in rows:
        task_id = row["id"]
        conn.execute(
            """
            UPDATE tasks
            SET status = 'timeout_silent',
                lease_owner = NULL,
                lease_expires_at = NULL,
                updated_at = %(now)s
            WHERE id = %(task_id)s
            """,
            {"task_id": task_id, "now": now},
        )
        conn.execute(
            """
            UPDATE task_attempts
            SET status = 'timeout_silent',
                finished_at = %(now)s,
                updated_at = %(now)s
            WHERE task_id = %(task_id)s
              AND status IN ('leased', 'running')
            """,
            {"task_id": task_id, "now": now},
        )
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level, payload)
            VALUES (%(task_id)s, 'task.timeout_silent', %(msg)s, 'warn', %(payload)s)
            """,
            {
                "task_id": task_id,
                "msg": "Lease expired without heartbeat — marked timeout_silent.",
                "payload": Jsonb({"scanned_at": now.isoformat()}),
            },
        )
        logger.warning("scanner: task %s → timeout_silent", task_id)


# ── scan step 2: unblock rate-limited tasks ───────────────────────────────


def _scan_unblock_rate_limited(conn: psycopg.Connection) -> None:
    """Re-queue rate-limited tasks whose blocked_until has passed."""
    now = _utcnow()
    rows = conn.execute(
        """
        SELECT id
        FROM tasks
        WHERE status = 'blocked_rate_limit'
          AND blocked_until IS NOT NULL
          AND blocked_until < %(now)s
        FOR UPDATE SKIP LOCKED
        """,
        {"now": now},
    ).fetchall()

    for row in rows:
        task_id = row["id"]
        conn.execute(
            """
            UPDATE tasks
            SET status = 'queued',
                blocked_until = NULL,
                updated_at = %(now)s
            WHERE id = %(task_id)s
            """,
            {"task_id": task_id, "now": now},
        )
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level, payload)
            VALUES (%(task_id)s, 'task.unblocked', %(msg)s, 'info', %(payload)s)
            """,
            {
                "task_id": task_id,
                "msg": "Rate-limit block expired — re-queued.",
                "payload": Jsonb({"scanned_at": now.isoformat()}),
            },
        )
        logger.info("scanner: task %s blocked_rate_limit → queued", task_id)


# ── scan step 3: failed_retryable → queued (exponential backoff) ──────────


def _scan_failed_retryable(conn: psycopg.Connection) -> None:
    """Re-queue failed_retryable tasks after an exponential-backoff delay.

    Backoff window: 2^attempt_no seconds (capped at 3600).
    The task is only re-queued if `updated_at + backoff_seconds < now()`.

    attempt_no < max_attempts is guaranteed because complete/fail already
    enforce that boundary before setting failed_retryable.
    """
    now = _utcnow()
    rows = conn.execute(
        """
        SELECT t.id,
               COALESCE(
                   (SELECT max(ta.attempt_no)
                    FROM task_attempts ta
                    WHERE ta.task_id = t.id),
                   0
               ) AS last_attempt_no,
               t.updated_at
        FROM tasks t
        WHERE t.status = 'failed_retryable'
        FOR UPDATE SKIP LOCKED
        """,
    ).fetchall()

    for row in rows:
        task_id = row["id"]
        attempt_no = row["last_attempt_no"]
        updated_at = row["updated_at"]
        backoff_seconds = min(2 ** attempt_no, 3600)  # 2^n, cap 1 hour
        eligible_at = updated_at + timedelta(seconds=backoff_seconds)
        if eligible_at > now:
            continue  # backoff window hasn't elapsed yet

        conn.execute(
            """
            UPDATE tasks
            SET status = 'queued',
                updated_at = %(now)s
            WHERE id = %(task_id)s
            """,
            {"task_id": task_id, "now": now},
        )
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level, payload)
            VALUES (%(task_id)s, 'task.retry_queued', %(msg)s, 'info', %(payload)s)
            """,
            {
                "task_id": task_id,
                "msg": f"failed_retryable re-queued after {backoff_seconds}s backoff (attempt {attempt_no}).",
                "payload": Jsonb(
                    {
                        "scanned_at": now.isoformat(),
                        "backoff_seconds": backoff_seconds,
                        "attempt_no": attempt_no,
                    }
                ),
            },
        )
        logger.info(
            "scanner: task %s failed_retryable → queued (backoff %ss)",
            task_id,
            backoff_seconds,
        )


# -- scan step 4: stale agent heartbeats -> offline -------------------------

def _scan_offline_agents(conn: psycopg.Connection) -> None:
    """Mark agents offline when their process heartbeat goes stale.

    Standby liveness is deliberately lightweight: an ECS/Agent process that
    heartbeats stays online, regardless of provider API credential state.
    """
    now = _utcnow()
    cutoff = now - timedelta(seconds=AGENT_OFFLINE_AFTER_SECONDS)
    rows = conn.execute(
        """
        UPDATE agents
        SET status = 'offline', updated_at = %(now)s
        WHERE status = 'online'
          AND last_heartbeat_at IS NOT NULL
          AND last_heartbeat_at < %(cutoff)s
        RETURNING id, name, host_id, last_heartbeat_at
        """,
        {"now": now, "cutoff": cutoff},
    ).fetchall()

    for row in rows:
        conn.execute(
            """
            INSERT INTO events (agent_id, event_type, message, level, payload)
            VALUES (%(agent_id)s, 'agent.offline', %(msg)s, 'warn', %(payload)s)
            """,
            {
                "agent_id": row["id"],
                "msg": "Agent heartbeat stale - marked offline.",
                "payload": Jsonb(
                    {
                        "scanned_at": now.isoformat(),
                        "offline_after_seconds": AGENT_OFFLINE_AFTER_SECONDS,
                        "last_heartbeat_at": row["last_heartbeat_at"].isoformat()
                        if row["last_heartbeat_at"]
                        else None,
                        "name": row["name"],
                        "host_id": row["host_id"],
                    }
                ),
            },
        )
        logger.info("scanner: agent %s (%s) -> offline", row["id"], row["name"])


# ── scan step: degraded agents (heartbeat OK, no poll) ─────────────────

def _scan_degraded_agents(conn: psycopg.Connection) -> None:
    """Detect ghost agents: heartbeat process alive, but worker process dead.

    An agent that sends heartbeats but never polls is a zombie — it shows
    'online' but can never actually pick up tasks. Mark these as 'degraded'
    so the system (and humans) can see the problem.
    """
    now = _utcnow()
    cutoff = now - timedelta(seconds=AGENT_DEGRADED_AFTER_SECONDS)

    # Agents that have NEVER polled (last_poll_at is NULL) while heartbeating
    rows_null = conn.execute(
        """
        UPDATE agents
        SET status = 'degraded', updated_at = %(now)s
        WHERE status = 'online'
          AND last_heartbeat_at IS NOT NULL
          AND last_heartbeat_at >= %(heartbeat_cutoff)s
          AND last_poll_at IS NULL
        RETURNING id, name, host_id
        """,
        {
            "now": now,
            "heartbeat_cutoff": now - timedelta(seconds=AGENT_OFFLINE_AFTER_SECONDS),
        },
    ).fetchall()

    for row in rows_null:
        conn.execute(
            """
            INSERT INTO events (agent_id, event_type, message, level, payload)
            VALUES (%(agent_id)s, 'agent.degraded', %(msg)s, 'warn', %(payload)s)
            """,
            {
                "agent_id": row["id"],
                "msg": "Agent has never polled — marking degraded.",
                "payload": Jsonb({
                    "reason": "never_polled",
                    "name": row["name"],
                    "host_id": row["host_id"],
                }),
            },
        )
        logger.warning("scanner: agent %s (%s) -> degraded (never polled)", row["id"], row["name"])

    # Agents that polled but stopped (last_poll_at older than 60s)
    rows_stale = conn.execute(
        """
        UPDATE agents
        SET status = 'degraded', updated_at = %(now)s
        WHERE status = 'online'
          AND last_heartbeat_at IS NOT NULL
          AND last_heartbeat_at >= %(heartbeat_cutoff)s
          AND last_poll_at IS NOT NULL
          AND last_poll_at < %(poll_cutoff)s
        RETURNING id, name, host_id, last_poll_at
        """,
        {
            "now": now,
            "heartbeat_cutoff": now - timedelta(seconds=AGENT_OFFLINE_AFTER_SECONDS),
            "poll_cutoff": cutoff,
        },
    ).fetchall()

    for row in rows_stale:
        conn.execute(
            """
            INSERT INTO events (agent_id, event_type, message, level, payload)
            VALUES (%(agent_id)s, 'agent.degraded', %(msg)s, 'warn', %(payload)s)
            """,
            {
                "agent_id": row["id"],
                "msg": f"Agent poll stale ({AGENT_DEGRADED_AFTER_SECONDS}s) — marking degraded.",
                "payload": Jsonb({
                    "reason": "poll_stale",
                    "name": row["name"],
                    "host_id": row["host_id"],
                    "last_poll_at": row["last_poll_at"].isoformat() if row["last_poll_at"] else None,
                }),
            },
        )
        logger.warning(
            "scanner: agent %s (%s) -> degraded (last poll %s)",
            row["id"], row["name"],
            row["last_poll_at"].isoformat() if row["last_poll_at"] else "never",
        )

    # Recover: agents that were degraded but now polling again
    rows_recover = conn.execute(
        """
        UPDATE agents
        SET status = 'online', updated_at = %(now)s
        WHERE status = 'degraded'
          AND last_poll_at IS NOT NULL
          AND last_poll_at >= %(poll_cutoff)s
        RETURNING id, name
        """,
        {"now": now, "poll_cutoff": cutoff},
    ).fetchall()

    for row in rows_recover:
        conn.execute(
            """
            INSERT INTO events (agent_id, event_type, message, level, payload)
            VALUES (%(agent_id)s, 'agent.recovered', %(msg)s, 'info', %(payload)s)
            """,
            {
                "agent_id": row["id"],
                "msg": "Agent poll recovered — marked online.",
                "payload": Jsonb({"name": row["name"]}),
            },
        )
        logger.info("scanner: agent %s (%s) -> online (poll recovered)", row["id"], row["name"])


# ── scan step 5: re-dispatch stale queued tasks ───────────────────────────

def _scan_completion_consistency(conn: psycopg.Connection) -> None:
    """Repair tasks that reached done without a completion timestamp."""
    now = _utcnow()
    rows = conn.execute(
        """
        SELECT id, updated_at
        FROM tasks
        WHERE status = 'done'
          AND finished_at IS NULL
        LIMIT 50
        FOR UPDATE SKIP LOCKED
        """
    ).fetchall()

    for row in rows:
        finished_at = row["updated_at"] or now
        conn.execute(
            """
            UPDATE tasks
            SET finished_at = %(finished_at)s,
                updated_at = %(now)s
            WHERE id = %(task_id)s
            """,
            {"task_id": row["id"], "finished_at": finished_at, "now": now},
        )
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level, payload)
            VALUES (%(task_id)s, 'task.completion_repaired', %(msg)s, 'info', %(payload)s)
            """,
            {
                "task_id": row["id"],
                "msg": "Done task had missing finished_at; scanner repaired completion timestamp.",
                "payload": Jsonb({
                    "scanned_at": now.isoformat(),
                    "finished_at": finished_at.isoformat(),
                }),
            },
        )
        logger.info("scanner: repaired finished_at for done task %s", row["id"])


TIMEOUT_SILENT_REQUEUE_AFTER_SECONDS = 120


def _scan_timeout_silent_resume(conn: psycopg.Connection) -> None:
    """Re-queue timeout_silent tasks that haven't exceeded max_attempts.

    timeout_silent means the agent took the lease but never reported back.
    After a cooldown window, we give the task another attempt.
    Tasks that have hit max_attempts are left alone (human review needed).
    """
    now = _utcnow()
    cutoff = now - timedelta(seconds=TIMEOUT_SILENT_REQUEUE_AFTER_SECONDS)
    rows = conn.execute(
        """
        SELECT t.id,
               t.max_attempts,
               COALESCE(
                   (SELECT count(*) FROM task_attempts ta WHERE ta.task_id = t.id),
                   0
               ) AS attempt_count,
               t.updated_at
        FROM tasks t
        WHERE t.status = 'timeout_silent'
          AND t.updated_at < %(cutoff)s
        FOR UPDATE SKIP LOCKED
        """,
        {"cutoff": cutoff},
    ).fetchall()

    for row in rows:
        task_id = row["id"]
        if row["attempt_count"] >= row["max_attempts"]:
            continue  # exhausted — leave for human review

        conn.execute(
            """
            UPDATE tasks
            SET status = 'queued',
                lease_owner = NULL,
                lease_expires_at = NULL,
                updated_at = %(now)s
            WHERE id = %(task_id)s
            """,
            {"task_id": task_id, "now": now},
        )
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level, payload)
            VALUES (%(task_id)s, 'task.timeout_requeued', %(msg)s, 'info', %(payload)s)
            """,
            {
                "task_id": task_id,
                "msg": f"timeout_silent re-queued after {TIMEOUT_SILENT_REQUEUE_AFTER_SECONDS}s cooldown.",
                "payload": Jsonb({
                    "scanned_at": now.isoformat(),
                    "attempt_count": row["attempt_count"],
                    "max_attempts": row["max_attempts"],
                }),
            },
        )
        logger.info("scanner: task %s timeout_silent → queued (attempt %s/%s)",
                    task_id, row["attempt_count"], row["max_attempts"])


REDISPATCH_STALE_AFTER_SECONDS = 60



def _resolve_target_for_task(conn: psycopg.Connection, task_type: str) -> str | None:
    """Resolve target_agent_id for a queued task via routing policy + agent lookup.

    Tries the primary agent_type from routing policy first. If no online agent
    of that type is found, falls back to any online agent that has matching
    capabilities (coding, claude_code, reasonix, etc.) to avoid stuck tasks.
    """
    from orchestrator.policy import assign_agent

    agent_type = assign_agent(task_type or "coding")

    # Try exact agent_type match first
    row = conn.execute(
        """
        SELECT id FROM agents
        WHERE agent_type = %s
          AND status IN ('online', 'draining')
        ORDER BY last_heartbeat_at DESC NULLS LAST
        LIMIT 1
        """,
        (agent_type,),
    ).fetchone()
    if row:
        return str(row["id"])

    # Fallback: any online agent with coding capability
    row = conn.execute(
        """
        SELECT id FROM agents
        WHERE status IN ('online', 'draining')
          AND (capabilities->>'coding' = 'true'
               OR capabilities->>'claude_code' = 'true'
               OR capabilities->>'reasonix' = 'true')
        ORDER BY last_heartbeat_at DESC NULLS LAST
        LIMIT 1
        """,
    ).fetchone()
    return str(row["id"]) if row else None


def _scan_redispatch_queued(conn: psycopg.Connection) -> None:
    """Re-notify gateway for queued tasks that haven't been picked up.

    A task may stay queued if the initial gateway dispatch call failed (e.g.,
    auth error) or if no online_idle agent was available at creation time.
    We re-send the dispatch notification every scan cycle for tasks older than
    REDISPATCH_STALE_AFTER_SECONDS so that newly-connected agents can pick them up.

    For tasks without a target_agent_id (legacy or previously unresolvable),
    we resolve one via the routing policy before dispatching.
    """
    from orchestrator.gateway_client import gateway_post

    now = _utcnow()
    cutoff = now - timedelta(seconds=REDISPATCH_STALE_AFTER_SECONDS)
    rows = conn.execute(
        """
        SELECT id, title, description, task_type, priority, payload,
               required_capabilities, target_agent_id
        FROM tasks
        WHERE status = 'queued'
          AND updated_at < %(cutoff)s
        ORDER BY priority DESC, created_at
        LIMIT 20
        """,
        {"cutoff": cutoff},
    ).fetchall()

    for row in rows:
        task_id = row["id"]
        target_agent_id = str(row["target_agent_id"]) if row["target_agent_id"] else None

        # Resolve via policy when no target is set (deterministic routing).
        if not target_agent_id:
            target_agent_id = _resolve_target_for_task(conn, row["task_type"])
            if target_agent_id:
                conn.execute(
                    "UPDATE tasks SET target_agent_id = %s, updated_at = now() WHERE id = %s",
                    (target_agent_id, task_id),
                )
                logger.info(
                    "scanner: resolved target_agent_id=%s for queued task %s via policy",
                    target_agent_id, task_id,
                )

        payload = {
            "task_id": str(task_id),
            "required_capabilities": row["required_capabilities"] or {},
            "target_agent_id": target_agent_id,
            "task": {
                "id": str(task_id),
                "title": row["title"] or "",
                "description": row["description"] or "",
                "task_type": row["task_type"] or "",
                "priority": row["priority"] or 0,
                "payload": row["payload"] or {},
            },
        }
        ok = gateway_post("/tasks/dispatch", payload)
        if ok:
            logger.info("scanner: re-dispatched queued task %s (%s)", task_id, row["title"][:40])


# ── scan step 8: needs_review timeout → failed_final ─────────────────────────


def _scan_needs_review_timeout(conn: psycopg.Connection) -> None:
    """Fail tasks that have been stuck in needs_review for too long.

    needs_review is supposed to be a temporary state for human review. Tasks
    that remain there for more than NEEDS_REVIEW_TIMEOUT_HOURS are silently
    accumulating with no one noticing. After the timeout, move them to
    failed_final so they surface in dashboards and can be restarted explicitly.
    """
    now = _utcnow()
    cutoff = now - timedelta(hours=NEEDS_REVIEW_TIMEOUT_HOURS)
    rows = conn.execute(
        """
        SELECT id, title, updated_at
        FROM tasks
        WHERE status = 'needs_review'
          AND updated_at < %(cutoff)s
        FOR UPDATE SKIP LOCKED
        """,
        {"cutoff": cutoff},
    ).fetchall()

    for row in rows:
        task_id = row["id"]
        hours_stuck = (now - row["updated_at"]).total_seconds() / 3600
        conn.execute(
            """
            UPDATE tasks
            SET status = 'failed_final',
                updated_at = %(now)s,
                finished_at = COALESCE(finished_at, %(now)s)
            WHERE id = %(task_id)s
            """,
            {"task_id": task_id, "now": now},
        )
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level, payload)
            VALUES (%(task_id)s, 'task.needs_review_timeout', %(msg)s, 'error', %(payload)s)
            """,
            {
                "task_id": task_id,
                "msg": f"needs_review timed out after {hours_stuck:.1f}h — moved to failed_final.",
                "payload": Jsonb({
                    "scanned_at": now.isoformat(),
                    "hours_stuck": round(hours_stuck, 1),
                    "timeout_hours": NEEDS_REVIEW_TIMEOUT_HOURS,
                }),
            },
        )
        logger.error(
            "scanner: task %s (%s) needs_review → failed_final after %.1fh",
            task_id, (row["title"] or "")[:40], hours_stuck,
        )


# ── scan step 9: reassign tasks stuck on offline agents ──────────────────

def _scan_reassign_offline_agent_tasks(conn: psycopg.Connection) -> None:
    """Reassign queued/leased tasks whose target agent has been offline for
    longer than REASSIGN_AFTER_AGENT_OFFLINE_SECONDS.

    Prevents tasks from rotting on agents that went down and never came back.
    Clears the stale target_agent_id so the next redispatch can route freely.
    """
    now = _utcnow()
    cutoff = now - timedelta(seconds=REASSIGN_AFTER_AGENT_OFFLINE_SECONDS)

    # Find agents offline longer than the threshold
    offline_agents = conn.execute(
        """
        SELECT id, name
        FROM agents
        WHERE status = 'offline'
          AND updated_at < %(cutoff)s
        """,
        {"cutoff": cutoff},
    ).fetchall()

    if not offline_agents:
        return

    offline_ids = [row["id"] for row in offline_agents]

    # Find queued/leased tasks assigned to these offline agents
    rows = conn.execute(
        """
        SELECT id, title, status, target_agent_id
        FROM tasks
        WHERE target_agent_id = ANY(%(agent_ids)s)
          AND status IN ('queued', 'leased')
        FOR UPDATE SKIP LOCKED
        """,
        {"agent_ids": offline_ids},
    ).fetchall()

    for row in rows:
        task_id = row["id"]
        old_agent = row["target_agent_id"]
        conn.execute(
            """
            UPDATE tasks
            SET target_agent_id = NULL,
                updated_at = %(now)s
            WHERE id = %(task_id)s
            """,
            {"task_id": task_id, "now": now},
        )
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level, payload)
            VALUES (%(task_id)s, 'task.reassigned', %(msg)s, 'warn', %(payload)s)
            """,
            {
                "task_id": task_id,
                "msg": "Reassigned — target agent has been offline >30 min.",
                "payload": Jsonb({
                    "scanned_at": now.isoformat(),
                    "old_target_agent_id": str(old_agent),
                    "reassign_after_seconds": REASSIGN_AFTER_AGENT_OFFLINE_SECONDS,
                }),
            },
        )
        logger.warning(
            "scanner: task %s (%s) reassigned from offline agent %s",
            task_id, (row["title"] or "")[:40], old_agent,
        )


# ── scan step 10: archive terminal tasks ──────────────────────────────────

def _scan_archive_terminal(conn: psycopg.Connection) -> None:
    """Archive terminal-state tasks older than ARCHIVE_TERMINAL_AFTER_HOURS.

    Done / failed_final / cancelled tasks that have sat in their terminal
    state for >24h are moved to 'archived' to keep active views clean.
    """
    now = _utcnow()
    cutoff = now - timedelta(hours=ARCHIVE_TERMINAL_AFTER_HOURS)

    rows = conn.execute(
        """
        SELECT id, title, status, updated_at
        FROM tasks
        WHERE status IN ('done', 'failed_final', 'cancelled')
          AND updated_at < %(cutoff)s
        LIMIT 100
        FOR UPDATE SKIP LOCKED
        """,
        {"cutoff": cutoff},
    ).fetchall()

    for row in rows:
        task_id = row["id"]
        hours_terminal = (now - row["updated_at"]).total_seconds() / 3600
        conn.execute(
            """
            UPDATE tasks
            SET status = 'archived',
                updated_at = %(now)s
            WHERE id = %(task_id)s
            """,
            {"task_id": task_id, "now": now},
        )
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level, payload)
            VALUES (%(task_id)s, 'task.archived', %(msg)s, 'info', %(payload)s)
            """,
            {
                "task_id": task_id,
                "msg": f"Terminal task archived after {hours_terminal:.1f}h.",
                "payload": Jsonb({
                    "scanned_at": now.isoformat(),
                    "previous_status": row["status"],
                    "hours_terminal": round(hours_terminal, 1),
                    "archive_after_hours": ARCHIVE_TERMINAL_AFTER_HOURS,
                }),
            },
        )
        logger.info(
            "scanner: task %s (%s) %s → archived after %.1fh",
            task_id, (row["title"] or "")[:40], row["status"], hours_terminal,
        )


# ── scan step 11: auto-accept review-chain completed reviews ──────────────

def _scan_auto_accept_review(conn: psycopg.Connection) -> None:
    """Auto-accept needs_review tasks where the review chain has completed.

    When a review-chain Worker completes all peer reviews and sets the task
    to needs_review, the human is expected to make a final decision. If they
    don't respond within AUTO_ACCEPT_REVIEW_AFTER_HOURS, auto-accept and
    move to done (treating the review consensus as the final answer).
    """
    now = _utcnow()
    cutoff = now - timedelta(hours=AUTO_ACCEPT_REVIEW_AFTER_HOURS)

    rows = conn.execute(
        """
        SELECT id, title, updated_at
        FROM tasks
        WHERE status = 'needs_review'
          AND updated_at < %(cutoff)s
          AND payload->>'review_chain_completed' = 'true'
        FOR UPDATE SKIP LOCKED
        """,
        {"cutoff": cutoff},
    ).fetchall()

    for row in rows:
        task_id = row["id"]
        hours_waiting = (now - row["updated_at"]).total_seconds() / 3600
        conn.execute(
            """
            UPDATE tasks
            SET status = 'done',
                finished_at = %(now)s,
                updated_at = %(now)s
            WHERE id = %(task_id)s
            """,
            {"task_id": task_id, "now": now},
        )
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level, payload)
            VALUES (%(task_id)s, 'task.auto_accepted', %(msg)s, 'info', %(payload)s)
            """,
            {
                "task_id": task_id,
                "msg": f"Review auto-accepted after {hours_waiting:.1f}h without human response.",
                "payload": Jsonb({
                    "scanned_at": now.isoformat(),
                    "hours_waiting": round(hours_waiting, 1),
                    "auto_accept_after_hours": AUTO_ACCEPT_REVIEW_AFTER_HOURS,
                }),
            },
        )
        logger.info(
            "scanner: task %s (%s) needs_review → done (auto-accepted after %.1fh)",
            task_id, (row["title"] or "")[:40], hours_waiting,
        )


# ── scan step 12: stuck tasks watchdog ────────────────────────────────────

STUCK_QUEUED_ALERT_MINUTES = 30   # queued with no taker 30+ min → warn
EXHAUSTED_GRACE_MINUTES = 5       # attempts exhausted but not terminal → force

def _scan_stuck_tasks(conn: psycopg.Connection) -> None:
    now = _utcnow()

    # Force failed_final for tasks that exhausted attempts but are not yet terminal
    # attempt_no lives in task_attempts, so subquery the max attempt per task
    rows = conn.execute(
        """
        SELECT t.id, t.title, t.max_attempts, t.status,
               COALESCE(ta.max_attempt, 0) AS attempt_no
        FROM tasks t
        LEFT JOIN (
            SELECT task_id, MAX(attempt_no) AS max_attempt
            FROM task_attempts
            GROUP BY task_id
        ) ta ON ta.task_id = t.id
        WHERE t.status NOT IN ('done','failed_final','archived','cancelled','needs_review')
          AND COALESCE(ta.max_attempt, 0) >= t.max_attempts
          AND t.max_attempts > 0
          AND t.updated_at < %(cutoff)s
        FOR UPDATE OF t SKIP LOCKED
        """,
        {"cutoff": now - timedelta(minutes=EXHAUSTED_GRACE_MINUTES)},
    ).fetchall()
    for row in rows:
        task_id = row["id"]
        conn.execute(
            """UPDATE tasks SET status='failed_final', finished_at=%(now)s, updated_at=%(now)s WHERE id=%(id)s""",
            {"id": task_id, "now": now},
        )
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level, payload)
            VALUES (%(id)s, 'task.forced_final', %(msg)s, 'warn', %(p)s)
            """,
            {
                "id": task_id,
                "msg": f"Watchdog: attempt_no={row['attempt_no']}>={row['max_attempts']} forced failed_final",
                "p": Jsonb({"previous_status": row["status"], "scanned_at": now.isoformat()}),
            },
        )
        logger.warning(
            "scanner watchdog: task %s %s->failed_final (attempts exhausted)",
            task_id, row["status"],
        )

    # Warn about long-queued tasks nobody has picked up
    stale_rows = conn.execute(
        """
        SELECT id, title, created_at, target_agent_id
        FROM tasks
        WHERE status = 'queued'
          AND lease_owner IS NULL
          AND created_at < %(cutoff)s
        """,
        {"cutoff": now - timedelta(minutes=STUCK_QUEUED_ALERT_MINUTES)},
    ).fetchall()
    for row in stale_rows:
        age_min = (now - row["created_at"]).total_seconds() / 60
        logger.warning(
            "scanner watchdog: task %s ('%s') queued %.0f min no taker (target=%s)",
            row["id"], (row["title"] or "")[:40], age_min, row["target_agent_id"],
        )


# ── Register ALL scan steps (fixes missing registrations) ────────────────

SCAN_STEPS[:] = [
    ("expired_leases",              _scan_expired_leases),
    ("unblock_rate_limited",        _scan_unblock_rate_limited),
    ("failed_retryable",            _scan_failed_retryable),
    ("offline_agents",              _scan_offline_agents),
    ("degraded_agents",             _scan_degraded_agents),
    ("completion_consistency",      _scan_completion_consistency),
    ("timeout_silent_resume",       _scan_timeout_silent_resume),
    ("redispatch_queued",           _scan_redispatch_queued),
    ("needs_review_timeout",        _scan_needs_review_timeout),
    ("reassign_offline_agent_tasks",_scan_reassign_offline_agent_tasks),
    ("archive_terminal",            _scan_archive_terminal),
    ("auto_accept_review",          _scan_auto_accept_review),
    ("stuck_tasks",                 _scan_stuck_tasks),
]
