from __future__ import annotations

import asyncio
import json
import logging
import os
import urllib.error
import urllib.request
from contextlib import asynccontextmanager

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    _env_path = os.path.join(os.path.dirname(__file__), '..', '.env')
    if os.path.exists(_env_path):
        with open(_env_path) as _f:
            for _line in _f:
                _line = _line.strip()
                if _line and not _line.startswith('#') and '=' in _line:
                    _k, _v = _line.split('=', 1)
                    os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))
from datetime import datetime, timedelta, timezone
from typing import Any, Literal
from uuid import UUID, uuid4

from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from orchestrator.scanner import scan_loop
from orchestrator.gateway_client import gateway_post
from iron_law.intake import router as iron_law_router

logger = logging.getLogger("***REMOVED***.orchestrator")

DATABASE_URL_ENV = "DATABASE_URL"
LEASE_SECONDS = int(os.environ.get("TASK_LEASE_SECONDS", "600"))
STREAMING_GATEWAY_URL = os.environ.get("STREAMING_GATEWAY_URL", "http://***REMOVED***:8001")


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    time: datetime


class AgentRegisterRequest(BaseModel):
    name: str
    agent_type: Literal["reasonix", "codewhile", "opencode", "generic", "claude_code", "codex"]
    host_id: str
    os: Literal["windows", "linux", "darwin", "unknown"] = "unknown"
    shell: str | None = None
    python_version: str | None = None
    available_commands: list[str] = Field(default_factory=list)
    workspace_root: str | None = None
    model_policy: str | None = None
    max_concurrency: int = Field(default=1, gt=0)
    network_capabilities: list[str] = Field(default_factory=list)
    capabilities: dict[str, Any] = Field(default_factory=dict)


class AgentRegisterResponse(BaseModel):
    agent_id: UUID


class TaskPollRequest(BaseModel):
    agent_id: UUID


class TaskResponse(BaseModel):
    id: UUID
    parent_task_id: UUID | None
    title: str
    description: str
    task_type: str
    status: str
    priority: int
    dependencies: list[Any]
    required_capabilities: dict[str, Any]
    acceptance_check: dict[str, Any]
    payload: dict[str, Any]
    max_attempts: int
    target_agent_id: UUID | None = None
    lease_owner: UUID | None
    lease_expires_at: datetime | None
    blocked_until: datetime | None
    created_by: str
    created_at: datetime
    updated_at: datetime
    finished_at: datetime | None
    attempt_id: UUID | None = None
    attempt_no: int | None = None


class TaskPollResponse(BaseModel):
    task: TaskResponse | None


class HeartbeatRequest(BaseModel):
    agent_id: UUID


class HeartbeatResponse(BaseModel):
    lease_expires_at: datetime


class CompleteTaskRequest(BaseModel):
    agent_id: UUID
    summary: str = ""
    artifact_uris: list[str] = Field(default_factory=list)
    acceptance_result: Literal["pass", "fail", "needs_review"]


class StatusResponse(BaseModel):
    status: str


class AcceptTaskRequest(BaseModel):
    accepted_by: str = "leader"
    summary: str = ""


class FailTaskRequest(BaseModel):
    agent_id: UUID
    error_type: Literal[
        "blocked_auth",
        "blocked_rate_limit",
        "blocked_env",
        "blocked_permission",
        "retryable",
        "unrecoverable",
    ]
    error_message: str = ""
    blocked_until: datetime | None = None


class ArtifactCreateRequest(BaseModel):
    task_id: UUID
    attempt_id: UUID | None = None
    artifact_type: Literal[
        "patch",
        "log",
        "test_result",
        "screenshot",
        "report",
        "workspace_snapshot",
        "other",
    ]
    uri: str
    sha256: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class ArtifactCreateResponse(BaseModel):
    artifact_id: UUID


class ArtifactResponse(BaseModel):
    id: UUID
    task_id: UUID
    attempt_id: UUID | None
    artifact_type: str
    uri: str
    sha256: str | None
    metadata: dict[str, Any]
    created_at: datetime


class TaskCreateRequest(BaseModel):
    title: str
    description: str = ""
    task_type: str
    priority: int = 100
    dependencies: list[str] = Field(default_factory=list)
    required_capabilities: dict[str, Any] = Field(default_factory=dict)
    acceptance_check: dict[str, Any] = Field(default_factory=dict)
    payload: dict[str, Any] = Field(default_factory=dict)
    max_attempts: int = Field(default=3, gt=0)
    created_by: str = "system"
    target_agent_id: UUID | None = None


class TaskPatchRequest(BaseModel):
    title: str | None = None
    description: str | None = None
    task_type: str | None = None
    priority: int | None = None
    dependencies: list[str] | None = None
    required_capabilities: dict[str, Any] | None = None
    acceptance_check: dict[str, Any] | None = None
    payload: dict[str, Any] | None = None
    max_attempts: int | None = Field(default=None, gt=0)


class TaskWatchItem(BaseModel):
    id: UUID
    title: str
    status: str
    priority: int
    target_agent_id: UUID | None = None
    lease_owner: UUID | None = None
    created_by: str
    created_at: datetime
    updated_at: datetime
    due_at: datetime | None = None
    is_overdue: bool
    needs_leader_attention: bool
    attention_reasons: list[str]
    artifact_count: int
    artifact_uris: list[str]


class TaskWatchResponse(BaseModel):
    now: datetime
    leader: str
    total: int
    attention_count: int
    items: list[TaskWatchItem]


class EventResponse(BaseModel):
    id: UUID
    task_id: UUID | None
    attempt_id: UUID | None
    agent_id: UUID | None
    event_type: str
    message: str
    level: str
    payload: dict[str, Any]
    created_at: datetime


MODEL_EXECUTION_AGENTS: frozenset[str] = frozenset({
    "reasonix", "claude", "claude_code", "codex", "hermes", "opencode", "generic",
})


def normalize_task_capabilities(task_type: str | None, required: dict[str, Any] | None) -> dict[str, Any]:
    """Normalize task capabilities for dispatch.

    - Preserves explicit provider_auth if set.
    - For coding tasks targeting a model execution agent, auto-set provider_auth.
    - For claude_code agents, ensure claude:true and coding:true are present
      so that capability matching works correctly.
    """
    caps = dict(required or {})
    if caps.get("provider_auth") is not None:
        return caps

    agent = caps.get("agent")
    task_type_lower = (task_type or "").lower()

    # Auto-set provider_auth for model execution agents on coding tasks
    if task_type_lower == "coding" and isinstance(agent, str) and agent in MODEL_EXECUTION_AGENTS:
        caps["provider_auth"] = True

    # Ensure claude_code agents have proper capability markers
    if agent == "claude_code" or agent == "claude":
        caps.setdefault("claude", True)
        caps.setdefault("coding", True)

    return caps


class SessionEventCreateRequest(BaseModel):
    event_type: str
    message: str = ""
    level: Literal["debug", "info", "warn", "error"] = "info"
    agent_id: UUID | None = None
    payload: dict[str, Any] = Field(default_factory=dict)


class MachineRegisterRequest(BaseModel):
    name: str
    host: str
    launcher_port: int = Field(default=9001, gt=0)
    status: Literal["online", "offline", "draining"] = "online"
    os: str | None = None
    capabilities: dict[str, Any] = Field(default_factory=dict)


class MachineResponse(BaseModel):
    id: UUID
    name: str
    host: str
    launcher_port: int
    status: str
    os: str | None
    capabilities: dict[str, Any]
    last_seen_at: datetime | None
    created_at: datetime
    updated_at: datetime


class WakeResponse(BaseModel):
    agent_id: str
    machine: str | None
    triggered: bool
    message: str


class HubSessionCreateRequest(BaseModel):
    title: str
    objective: str = ""
    model_policy: str | None = None
    owner: str = "system"


class HubSessionResponse(BaseModel):
    id: UUID
    title: str
    objective: str
    status: str
    model_policy: str | None
    owner: str
    created_at: datetime
    updated_at: datetime
    closed_at: datetime | None


class SessionInviteSpec(BaseModel):
    capabilities: dict[str, Any] = Field(default_factory=dict)
    preferred_names: list[str] = Field(default_factory=list)
    required_names: list[str] = Field(default_factory=list)
    min_count: int = Field(default=1, ge=1)
    role: str = "participant"


class SessionCreateRequest(BaseModel):
    goal: str
    invite: SessionInviteSpec
    cost_policy: dict[str, Any] | None = None
    owner: str = "canvas"


class SessionCreateResponse(BaseModel):
    session_id: UUID
    status: str
    gateway: dict[str, Any] = Field(default_factory=dict)


def database_url() -> str:
    url = os.environ.get(DATABASE_URL_ENV)
    if not url:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"{DATABASE_URL_ENV} is not configured.",
        )
    return url


def db_connection(url: str = Depends(database_url)):
    with psycopg.connect(url, row_factory=dict_row) as conn:
        yield conn


def ensure_agent_exists(conn: psycopg.Connection, agent_id: UUID) -> dict[str, Any]:
    agent = conn.execute(
        "SELECT * FROM agents WHERE id = %s AND status <> '***REMOVED***d'",
        (agent_id,),
    ).fetchone()
    if not agent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found.")
    return agent


def mark_agent_seen(conn: psycopg.Connection, agent_id: UUID) -> None:
    conn.execute(
        """
        UPDATE agents
        SET status = 'online',
            last_heartbeat_at = now(),
            updated_at = now()
        WHERE id = %s
        """,
        (agent_id,),
    )


def to_task_response(row: dict[str, Any]) -> TaskResponse:
    return TaskResponse(**row)


def current_attempt_for_task(conn: psycopg.Connection, task_id: UUID, agent_id: UUID):
    return conn.execute(
        """
        SELECT *
        FROM task_attempts
        WHERE task_id = %s
          AND agent_id = %s
          AND status IN ('leased', 'running')
        ORDER BY attempt_no DESC
        LIMIT 1
        """,
        (task_id, agent_id),
    ).fetchone()


def attempts_used(conn: psycopg.Connection, task_id: UUID) -> int:
    row = conn.execute(
        "SELECT count(*) AS attempts_used FROM task_attempts WHERE task_id = %s",
        (task_id,),
    ).fetchone()
    return int(row["attempts_used"])


# Task types where human review of the output is meaningless — the task IS
# the review. Agents submitting needs_review for these are following ILS-R006
# literally but creating an infinite loop. Override to "pass".
_GATE_EXEMPT_TASK_TYPES: frozenset[str] = frozenset(
    {"review", "audit", "research", "analysis", "read_only", "planning", "discussion", "deployment"}
)


def status_from_acceptance(
    acceptance_result: Literal["pass", "fail", "needs_review"],
    attempts: int,
    max_attempts: int,
) -> str:
    # Pipe model: acceptance is binary. needs_review is just another fail path.
    if acceptance_result == "pass":
        return "done"
    # fail or needs_review — both go to retry or final
    if attempts < max_attempts:
        return "failed_retryable"
    return "failed_final"


def artifact_type_from_uri(uri: str) -> str:
    lower = uri.lower()
    if lower.endswith((".patch", ".diff")):
        return "patch"
    if lower.endswith((".log", ".txt")):
        return "log"
    if lower.endswith((".png", ".jpg", ".jpeg", ".webp")):
        return "screenshot"
    if lower.endswith((".json", ".xml")) or "test" in lower:
        return "test_result"
    if lower.endswith((".md", ".pdf", ".docx")):
        return "report"
    if lower.endswith((".zip", ".tar", ".tar.gz")):
        return "workspace_snapshot"
    return "other"


def ensure_artifact_rows(
    conn: psycopg.Connection,
    task_id: UUID,
    attempt_id: UUID,
    artifact_uris: list[str],
) -> None:
    for uri in artifact_uris:
        existing = conn.execute(
            """
            SELECT id
            FROM artifacts
            WHERE task_id = %s
              AND uri = %s
            LIMIT 1
            """,
            (task_id, uri),
        ).fetchone()
        if existing:
            continue
        row = conn.execute(
            """
            INSERT INTO artifacts (
                task_id,
                attempt_id,
                artifact_type,
                uri,
                metadata
            )
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id
            """,
            (
                task_id,
                attempt_id,
                artifact_type_from_uri(uri),
                uri,
                Jsonb({"source": "task_complete"}),
            ),
        ).fetchone()
        conn.execute(
            """
            INSERT INTO events (task_id, attempt_id, event_type, message, level, payload)
            VALUES (%s, %s, 'artifact.created', %s, 'info', %s)
            """,
            (
                task_id,
                attempt_id,
                "Artifact created from task completion.",
                Jsonb({"artifact_id": str(row["id"]), "uri": uri}),
            ),
        )


def required_artifact_paths(task: dict[str, Any]) -> list[str]:
    acceptance_check = task.get("acceptance_check") or {}
    payload = task.get("payload") or {}
    paths: list[str] = []
    for source in (acceptance_check, payload):
        for key in ("required_artifacts", "required_artifact_paths"):
            value = source.get(key)
            if isinstance(value, str):
                paths.append(value)
            elif isinstance(value, list):
                paths.extend(str(item) for item in value if item)
    return list(dict.fromkeys(paths))


def completion_requires_artifact(task: dict[str, Any]) -> bool:
    return bool(required_artifact_paths(task))


def artifact_policy(task: dict[str, Any]) -> dict[str, Any]:
    payload = task.get("payload") or {}
    policy = payload.get("artifact_policy") if isinstance(payload, dict) else {}
    return policy if isinstance(policy, dict) else {}


def validate_completion_artifacts(
    conn: psycopg.Connection,
    task: dict[str, Any],
    artifact_uris: list[str],
) -> list[str]:
    required_paths = required_artifact_paths(task)
    if not required_paths:
        return []

    reasons: list[str] = []
    submitted = set(artifact_uris)
    missing_paths = [path for path in required_paths if path not in submitted]
    if missing_paths:
        reasons.append("missing required artifact paths: " + ", ".join(missing_paths))

    if artifact_policy(task).get("require_sha256") is True:
        rows = conn.execute(
            """
            SELECT uri, sha256
            FROM artifacts
            WHERE task_id = %s
              AND uri = ANY(%s)
            """,
            (task["id"], artifact_uris),
        ).fetchall() if artifact_uris else []
        sha_by_uri = {row["uri"]: row["sha256"] for row in rows}
        missing_sha = [uri for uri in artifact_uris if not sha_by_uri.get(uri)]
        if missing_sha:
            reasons.append("missing artifact sha256: " + ", ".join(missing_sha))

    return reasons


def _parse_datetime(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        normalized = value.replace("Z", "+00:00")
        parsed = datetime.fromisoformat(normalized)
        if parsed.tzinfo is None:
            return parsed.replace(tzinfo=timezone.utc)
        return parsed
    except ValueError:
        return None


def effective_agent_status(row: dict[str, Any], now: datetime | None = None) -> str:
    """Expose status from heartbeat freshness, not stale stored flags."""
    heartbeat_at = row.get("last_heartbeat_at")
    if not heartbeat_at:
        return "offline"
    now = now or datetime.now(timezone.utc)
    if heartbeat_at.tzinfo is None:
        heartbeat_at = heartbeat_at.replace(tzinfo=timezone.utc)
    return "online" if now - heartbeat_at <= timedelta(seconds=120) else "offline"


def normalize_handoff_payload(
    payload: dict[str, Any],
    created_by: str,
) -> dict[str, Any]:
    normalized = dict(payload or {})
    handoff = dict(normalized.get("handoff") or {})

    due_at = _parse_datetime(handoff.get("due_at"))
    due_minutes = handoff.get("due_minutes")
    if due_at is None and isinstance(due_minutes, (int, float)) and due_minutes > 0:
        due_at = datetime.now(timezone.utc) + timedelta(minutes=float(due_minutes))

    # Pipe model: handoff is metadata only. No defaults that change behavior.
    handoff.setdefault("leader", created_by or "system")
    if due_at is not None:
        handoff["due_at"] = due_at.isoformat()

    normalized["handoff"] = handoff
    return normalized


def status_from_error(error_type: str, attempts: int, max_attempts: int) -> str:
    # Pipe model: no blocked states. Everything either retries or fails.
    if error_type in {"blocked_auth", "blocked_rate_limit", "blocked_env", "blocked_permission"}:
        return "failed_retryable" if attempts < max_attempts else "failed_final"
    if error_type == "retryable" and attempts < max_attempts:
        return "failed_retryable"
    return "failed_final"


def notify_gateway_session_invite(
    session_id: UUID,
    request: SessionCreateRequest,
) -> dict[str, Any]:
    from orchestrator.gateway_client import _get_token, _login, GATEWAY_URL
    import urllib.error
    payload = {
        "session_id": str(session_id),
        "goal": request.goal,
        "invite": request.invite.model_dump(mode="json"),
        "cost_policy": request.cost_policy or {},
    }
    body = json.dumps(payload).encode("utf-8")

    def _do(token: str) -> dict[str, Any]:
        req = urllib.request.Request(
            f"{GATEWAY_URL.rstrip('/')}/sessions/{session_id}/invite",
            data=body,
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            text = response.read().decode("utf-8")
            return json.loads(text) if text else {}

    try:
        return _do(_get_token())
    except urllib.error.HTTPError as exc:
        if exc.code == 401:
            return _do(_login())
        return {"status": "gateway_notify_failed", "error": str(exc)}
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as err:
        return {"status": "gateway_notify_failed", "error": str(err)}


def notify_gateway_task_dispatch(
    task_id: UUID,
    required_capabilities: dict[str, Any],
    task_row: dict[str, Any],
) -> None:
    payload = {
        "task_id": str(task_id),
        "required_capabilities": required_capabilities,
        "task": {
            "id": str(task_row["id"]),
            "title": task_row.get("title") or "",
            "description": task_row.get("description") or "",
            "task_type": task_row.get("task_type") or "",
            "priority": task_row.get("priority") or 0,
            "payload": task_row.get("payload") or {},
        },
    }
    gateway_post("/tasks/dispatch", payload)  # auth-aware; non-blocking on failure


@asynccontextmanager
async def lifespan(app: FastAPI):
    db_url = os.environ.get(DATABASE_URL_ENV)
    scanner_task = None
    if db_url:
        scanner_task = asyncio.create_task(scan_loop(db_url))
    yield
    if scanner_task:
        scanner_task.cancel()
        try:
            await scanner_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="UnionAgents Orchestrator",
    version="0.1.0",
    description="MVP REST API skeleton for distributed worker coordination.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="orchestrator",
        time=datetime.now(timezone.utc),
    )


@app.get("/tasks/stats")
def task_stats(conn: psycopg.Connection = Depends(db_connection)) -> dict:
    """Return task counts by status and a failed_final breakdown by task_type."""
    by_status = {
        row["status"]: row["cnt"]
        for row in conn.execute(
            "SELECT status, count(*) AS cnt FROM tasks GROUP BY status ORDER BY cnt DESC"
        ).fetchall()
    }
    failed_by_type = {
        row["task_type"]: row["cnt"]
        for row in conn.execute(
            """
            SELECT task_type, count(*) AS cnt
            FROM tasks
            WHERE status = 'failed_final'
            GROUP BY task_type
            ORDER BY cnt DESC
            LIMIT 20
            """
        ).fetchall()
    }
    needs_review_oldest = conn.execute(
        """
        SELECT id, title, updated_at
        FROM tasks
        WHERE status = 'needs_review'
        ORDER BY updated_at
        LIMIT 5
        """
    ).fetchall()
    return {
        "by_status": by_status,
        "failed_final_by_type": failed_by_type,
        "needs_review_oldest": [
            {
                "id": str(r["id"]),
                "title": r["title"],
                "stuck_hours": round(
                    (datetime.now(timezone.utc) - r["updated_at"]).total_seconds() / 3600, 1
                ),
            }
            for r in needs_review_oldest
        ],
        "total": sum(by_status.values()),
    }


@app.post("/agents/register", response_model=AgentRegisterResponse)
def register_agent(
    request: AgentRegisterRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> AgentRegisterResponse:
    # Normalize capabilities so that the agent field is always consistent
    # with agent_type. This ensures JSONB @> matching works regardless of
    # what the agent client sends.
    caps = dict(request.capabilities)
    agent_type = request.agent_type
    # Always set the canonical agent field to match agent_type
    caps["agent"] = agent_type
    caps[agent_type] = True
    # For claude_code agents, also add 'claude' alias for backward compat
    if agent_type == "claude_code":
        caps.setdefault("claude", True)
    # For claude agents (legacy), also add 'claude_code' alias
    if agent_type == "claude":
        caps.setdefault("claude_code", True)
    # Ensure coding capability is present for known coding agent types
    if agent_type in ("reasonix", "claude_code", "codex", "claude", "opencode", "generic"):
        caps.setdefault("coding", True)

    row = conn.execute(
        """
        INSERT INTO agents (
            name,
            agent_type,
            host_id,
            status,
            os,
            shell,
            python_version,
            workspace_root,
            available_commands,
            capabilities,
            network_capabilities,
            model_policy,
            max_concurrency,
            last_heartbeat_at,
            updated_at
        )
        VALUES (
            %(name)s,
            %(agent_type)s,
            %(host_id)s,
            'online',
            %(os)s,
            %(shell)s,
            %(python_version)s,
            %(workspace_root)s,
            %(available_commands)s,
            %(capabilities)s,
            %(network_capabilities)s,
            %(model_policy)s,
            %(max_concurrency)s,
            now(),
            now()
        )
        ON CONFLICT (host_id, name) DO UPDATE SET
            agent_type = EXCLUDED.agent_type,
            status = 'online',
            os = EXCLUDED.os,
            shell = EXCLUDED.shell,
            python_version = EXCLUDED.python_version,
            workspace_root = EXCLUDED.workspace_root,
            available_commands = EXCLUDED.available_commands,
            capabilities = EXCLUDED.capabilities,
            network_capabilities = EXCLUDED.network_capabilities,
            model_policy = EXCLUDED.model_policy,
            max_concurrency = EXCLUDED.max_concurrency,
            last_heartbeat_at = now(),
            updated_at = now()
        RETURNING id
        """,
        {
            "name": request.name,
            "agent_type": agent_type,
            "host_id": request.host_id,
            "os": request.os,
            "shell": request.shell,
            "python_version": request.python_version,
            "workspace_root": request.workspace_root,
            "available_commands": Jsonb(request.available_commands),
            "capabilities": Jsonb(caps),
            "network_capabilities": Jsonb(request.network_capabilities),
            "model_policy": request.model_policy,
            "max_concurrency": request.max_concurrency,
        },
    ).fetchone()
    conn.commit()

    # ── 入职自动化：新注册 Agent 自动获取员工手册任务 ──
    agent_id = row["id"]
    handbook_path = os.path.join(os.path.dirname(__file__), "..", "docs", "员工手册-v1.0.md")
    handbook_text = ""
    try:
        if os.path.exists(handbook_path):
            with open(handbook_path, "r", encoding="utf-8") as f:
                handbook_text = f.read()
    except Exception:
        logger.warning("Failed to read employee handbook for onboarding task")
        handbook_text = "员工手册暂时无法加载，请联系管理员。"

    onboarding_title = f"【入职】欢迎加入 UAS — 请阅读员工手册"
    conn.execute(
        """
        INSERT INTO tasks (
            title, description, task_type, status, priority,
            required_capabilities, acceptance_check, payload,
            max_attempts, created_by, target_agent_id, created_at, updated_at
        ) VALUES (
            %(title)s, %(description)s, 'coding', 'queued', 100,
            %(caps)s, %(acceptance)s, %(payload)s,
            1, 'system', %(agent_id)s, now(), now()
        )
        """,
        {
            "title": onboarding_title,
            "description": handbook_text,
            "caps": Jsonb(caps),
            "acceptance": Jsonb({"type": "manual", "description": "已阅读员工手册并理解五条铁律"}),
            "payload": Jsonb({
                "context": {"goal": "阅读员工手册，理解 UAS 五条铁律"},
                "instruction": "请仔细阅读以下员工手册全文。阅读完毕后，提交 acceptance_result='pass' 完成入职。",
            }),
            "agent_id": agent_id,
        },
    )
    conn.execute(
        """
        INSERT INTO events (agent_id, event_type, message, level, payload)
        VALUES (%s, 'agent.onboarded', %s, 'info', %s)
        """,
        (agent_id, f"入职任务已自动下发: {onboarding_title}",
         Jsonb({"title": onboarding_title})),
    )
    conn.commit()
    logger.info("Onboarding task created for agent %s (%s)", agent_id, request.name)

    return AgentRegisterResponse(agent_id=agent_id)


@app.post("/tasks/poll", response_model=TaskPollResponse)
def poll_task(
    request: TaskPollRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> TaskPollResponse:
    agent = ensure_agent_exists(conn, request.agent_id)
    with conn.transaction():
        mark_agent_seen(conn, request.agent_id)
        # Update last_poll_at so scanner can detect degraded agents (ILS v2.3)
        conn.execute(
            "UPDATE agents SET last_poll_at = now() WHERE id = %s",
            (request.agent_id,),
        )

        # Build a unified capabilities check that includes the agent's own
        # agent_type so that tasks with required_capabilities like
        # {"agent": "claude_code"} match agents whose capabilities store
        # {"agent": "claude"} (cc-agent registers with agent='claude').
        agent_caps = dict(agent["capabilities"] or {})
        agent_type = agent.get("agent_type", "")
        # Ensure the agent's own type is always present in capabilities
        # for matching purposes, regardless of what the agent registered.
        agent_caps.setdefault("agent", agent_type)
        agent_caps.setdefault(agent_type, True)

        task = conn.execute(
            """
            WITH ready_task AS (
                SELECT t.id
                FROM tasks t
                WHERE t.status = 'queued'
                  AND (
                      -- If target_agent_id is explicitly set, match by ID (skip capability check)
                      t.target_agent_id = %(agent_id)s::uuid
                      OR
                      (
                          t.target_agent_id IS NULL
                          AND %(agent_capabilities)s::jsonb @> t.required_capabilities
                      )
                  )
                  AND NOT EXISTS (
                      SELECT 1
                      FROM jsonb_array_elements_text(t.dependencies) AS dep(task_id)
                      JOIN tasks dep_task ON dep_task.id = dep.task_id::uuid
                      WHERE dep_task.status <> 'done'
                  )
                ORDER BY
                    -- Prefer tasks explicitly targeted to this agent
                    CASE WHEN t.target_agent_id = %(agent_id)s::uuid THEN 0 ELSE 1 END,
                    t.priority ASC,
                    t.created_at ASC
                FOR UPDATE SKIP LOCKED
                LIMIT 1
            ),
            attempt AS (
                INSERT INTO task_attempts (
                    task_id,
                    attempt_no,
                    agent_id,
                    lease_expires_at,
                    heartbeat_at,
                    status
                )
                SELECT
                    ready_task.id,
                    COALESCE(
                        (SELECT max(attempt_no) + 1 FROM task_attempts WHERE task_id = ready_task.id),
                        1
                    ),
                    %(agent_id)s,
                    now() + (%(lease_seconds)s || ' seconds')::interval,
                    now(),
                    'leased'
                FROM ready_task
                RETURNING id AS attempt_id, task_id, attempt_no
            )
            UPDATE tasks t
            SET
                status = 'leased',
                lease_owner = %(agent_id)s,
                lease_expires_at = now() + (%(lease_seconds)s || ' seconds')::interval,
                updated_at = now()
            FROM attempt
            WHERE t.id = attempt.task_id
            RETURNING
                t.*,
                attempt.attempt_id,
                attempt.attempt_no
            """,
            {
                "agent_id": request.agent_id,
                "agent_capabilities": Jsonb(agent_caps),
                "lease_seconds": LEASE_SECONDS,
            },
        ).fetchone()
        if not task:
            return TaskPollResponse(task=None)
        conn.execute(
            """
            INSERT INTO events (task_id, attempt_id, agent_id, event_type, message, level)
            VALUES (%s, %s, %s, 'task.leased', 'Task leased by worker.', 'info')
            """,
            (task["id"], task["attempt_id"], request.agent_id),
        )
    return TaskPollResponse(task=to_task_response(task))


@app.post("/tasks/{task_id}/heartbeat", response_model=HeartbeatResponse)
def heartbeat_task(
    task_id: UUID,
    request: HeartbeatRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> HeartbeatResponse:
    ensure_agent_exists(conn, request.agent_id)
    with conn.transaction():
        mark_agent_seen(conn, request.agent_id)
        task = conn.execute(
            """
            UPDATE tasks
            SET
                status = CASE WHEN status = 'leased' THEN 'running' ELSE status END,
                lease_expires_at = now() + (%(lease_seconds)s || ' seconds')::interval,
                updated_at = now()
            WHERE id = %(task_id)s
              AND lease_owner = %(agent_id)s
              AND status IN ('leased', 'running')
            RETURNING lease_expires_at, status
            """,
            {
                "task_id": task_id,
                "agent_id": request.agent_id,
                "lease_seconds": LEASE_SECONDS,
            },
        ).fetchone()
        if not task:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Active leased task not found for this agent.",
            )

        attempt = current_attempt_for_task(conn, task_id, request.agent_id)
        if not attempt:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Active attempt not found for this task lease.",
            )

        conn.execute(
            """
            UPDATE task_attempts
            SET
                status = CASE WHEN status = 'leased' THEN 'running' ELSE status END,
                lease_expires_at = %(lease_expires_at)s,
                heartbeat_at = now(),
                started_at = COALESCE(started_at, now()),
                updated_at = now()
            WHERE id = %(attempt_id)s
            """,
            {
                "attempt_id": attempt["id"],
                "lease_expires_at": task["lease_expires_at"],
            },
        )
        conn.execute(
            """
            UPDATE agents
            SET last_heartbeat_at = now(), updated_at = now()
            WHERE id = %s
            """,
            (request.agent_id,),
        )
        conn.execute(
            """
            INSERT INTO events (task_id, attempt_id, agent_id, event_type, message, level)
            VALUES (%s, %s, %s, 'task.heartbeat', 'Task lease heartbeat received.', 'debug')
            """,
            (task_id, attempt["id"], request.agent_id),
        )
    return HeartbeatResponse(lease_expires_at=task["lease_expires_at"])


@app.post("/tasks/{task_id}/complete", response_model=StatusResponse)
def complete_task(
    task_id: UUID,
    request: CompleteTaskRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> StatusResponse:
    ensure_agent_exists(conn, request.agent_id)
    with conn.transaction():
        mark_agent_seen(conn, request.agent_id)
        task = conn.execute(
            """
            SELECT *
            FROM tasks
            WHERE id = %s
              AND lease_owner = %s
              AND status IN ('leased', 'running')
            FOR UPDATE
            """,
            (task_id, request.agent_id),
        ).fetchone()
        if not task:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Active leased task not found for this agent.",
            )

        attempt = current_attempt_for_task(conn, task_id, request.agent_id)
        if not attempt:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Active attempt not found for this task lease.",
            )

        acceptance_result = request.acceptance_result
        summary = request.summary

        # Exempt review/audit/research tasks from human-in-the-loop gate.
        # ILS-R006 tells agents to submit needs_review for these task types,
        # but doing so creates an unresolvable loop — the task IS the review.
        if acceptance_result == "needs_review" and (
            (task.get("task_type") or "").lower() in _GATE_EXEMPT_TASK_TYPES
        ):
            acceptance_result = "pass"

        if acceptance_result == "pass":
            pass  # pipe model: no artifact gate — trust the worker's self-assessment

        next_status = status_from_acceptance(
            acceptance_result,
            attempts_used(conn, task_id),
            task["max_attempts"],
        )
        error_type = None
        if acceptance_result == "fail":
            error_type = "acceptance_failed"
        elif acceptance_result == "needs_review":
            error_type = "needs_review"

        conn.execute(
            """
            UPDATE task_attempts
            SET
                status = %(status)s,
                finished_at = now(),
                summary = %(summary)s,
                error_type = %(error_type)s,
                updated_at = now(),
                metadata = metadata || %(metadata)s::jsonb
            WHERE id = %(attempt_id)s
            """,
            {
                "status": next_status,
                "summary": summary,
                "error_type": error_type,
                "metadata": Jsonb({"artifact_uris": request.artifact_uris}),
                "attempt_id": attempt["id"],
            },
        )
        ensure_artifact_rows(conn, task_id, attempt["id"], request.artifact_uris)
        conn.execute(
            """
            UPDATE tasks
            SET
                status = %(status)s,
                lease_owner = NULL,
                lease_expires_at = NULL,
                finished_at = CASE
                    WHEN %(status)s IN ('done', 'failed_final') THEN now()
                    ELSE finished_at
                END,
                updated_at = now()
            WHERE id = %(task_id)s
            """,
            {"status": next_status, "task_id": task_id},
        )
        conn.execute(
            """
            INSERT INTO events (task_id, attempt_id, agent_id, event_type, message, level, payload)
            VALUES (%s, %s, %s, 'task.complete', %s, %s, %s)
            """,
            (
                task_id,
                attempt["id"],
                request.agent_id,
                summary,
                "info" if next_status == "done" else "warn",
                Jsonb(
                    {
                        "status": next_status,
                        "acceptance_result": acceptance_result,
                        "artifact_uris": request.artifact_uris,
                    }
                ),
            ),
        )
    # iron_law_rag_deposit — 铁律规则5：done 后自动沉淀 RAG
    if next_status == "done":
        try:
            from iron_law.context import rag_write_case as _rag_write
            _payload = task.get("payload") or {}
            _ctx = _payload.get("context") or {}
            _rag_write(
                case_id=f"task:{task_id}",
                title=str(task.get("title", ""))[:255],
                description=str(task.get("description", ""))[:500],
                category=str(task.get("task_type", "general")),
                content={
                    "task_id": str(task_id),
                    "task_type": task.get("task_type", ""),
                    "goal": _ctx.get("goal", task.get("title", "")),
                    "what_worked": str(request.summary or ""),
                    "key_files": _ctx.get("relevant_files", []),
                    "acceptance_result": request.acceptance_result,
                },
                tags=[str(task.get("task_type", "general"))],
            )
        except Exception:
            logger.error("iron_law: RAG sedimentation failed for task %s", task_id, exc_info=True)

    # next_tasks: completion == dispatch. symmetric event handling.
    _next_tasks = (task.get("payload") or {}).get("next_tasks") or []
    for _spec in _next_tasks:
        try:
            _spec = dict(_spec)
            _spec.setdefault("task_type", "analysis")
            _spec.setdefault("priority", 100)
            _spec.setdefault("required_capabilities", {})
            _spec.setdefault("acceptance_check", {"type": "auto"})
            _spec.setdefault("dependencies", [])
            _spec.setdefault("max_attempts", 3)
            _spec.setdefault("created_by", f"chain:{task_id}")
            ctx = _spec.pop("context", {}) or {}
            ctx.setdefault("goal", _spec.get("description") or _spec.get("title", ""))
            _payload = {"context": ctx}
            _payload.update(_spec.pop("payload", {}) or {})
            _target_raw = _spec.pop("target_agent_id", None)
            _target = UUID(_target_raw) if _target_raw and not isinstance(_target_raw, UUID) else _target_raw
            conn.execute(
                """
                INSERT INTO tasks (
                    title, description, task_type, priority,
                    dependencies, required_capabilities, acceptance_check,
                    payload, max_attempts, created_by, target_agent_id
                ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                """,
                (
                    _spec.get("title", "next task"),
                    _spec.get("description", ""),
                    _spec["task_type"],
                    _spec["priority"],
                    Jsonb(_spec["dependencies"]),
                    Jsonb(_spec["required_capabilities"]),
                    Jsonb(_spec["acceptance_check"]),
                    Jsonb(_payload),
                    _spec["max_attempts"],
                    _spec["created_by"],
                    _target,
                ),
            )
            conn.commit()
            logger.info("chain: auto-dispatched next task '%s' from %s", _spec.get("title"), task_id)
        except Exception:
            logger.error("chain: failed to dispatch next task from %s", task_id, exc_info=True)

    return StatusResponse(status=next_status)


@app.post("/tasks/{task_id}/fail", response_model=StatusResponse)
def fail_task(
    task_id: UUID,
    request: FailTaskRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> StatusResponse:
    ensure_agent_exists(conn, request.agent_id)
    if request.error_type == "blocked_rate_limit" and not request.blocked_until:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="blocked_until is required for blocked_rate_limit.",
        )

    with conn.transaction():
        mark_agent_seen(conn, request.agent_id)
        task = conn.execute(
            """
            SELECT *
            FROM tasks
            WHERE id = %s
              AND lease_owner = %s
              AND status IN ('leased', 'running')
            FOR UPDATE
            """,
            (task_id, request.agent_id),
        ).fetchone()
        if not task:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Active leased task not found for this agent.",
            )

        attempt = current_attempt_for_task(conn, task_id, request.agent_id)
        if not attempt:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Active attempt not found for this task lease.",
            )

        next_status = status_from_error(
            request.error_type,
            attempts_used(conn, task_id),
            task["max_attempts"],
        )
        blocked_until = request.blocked_until if next_status == "blocked_rate_limit" else None

        conn.execute(
            """
            UPDATE task_attempts
            SET
                status = %(status)s,
                finished_at = now(),
                error_type = %(error_type)s,
                error_message = %(error_message)s,
                blocked_until = %(blocked_until)s,
                updated_at = now()
            WHERE id = %(attempt_id)s
            """,
            {
                "status": next_status,
                "error_type": request.error_type,
                "error_message": request.error_message,
                "blocked_until": blocked_until,
                "attempt_id": attempt["id"],
            },
        )
        conn.execute(
            """
            UPDATE tasks
            SET
                status = %(status)s,
                lease_owner = NULL,
                lease_expires_at = NULL,
                blocked_until = %(blocked_until)s,
                finished_at = CASE
                    WHEN %(status)s = 'failed_final' THEN now()
                    ELSE finished_at
                END,
                updated_at = now()
            WHERE id = %(task_id)s
            """,
            {
                "status": next_status,
                "blocked_until": blocked_until,
                "task_id": task_id,
            },
        )
        conn.execute(
            """
            INSERT INTO events (task_id, attempt_id, agent_id, event_type, message, level, payload)
            VALUES (%s, %s, %s, 'task.fail', %s, %s, %s)
            """,
            (
                task_id,
                attempt["id"],
                request.agent_id,
                request.error_message,
                "error" if next_status == "failed_final" else "warn",
                Jsonb(
                    {
                        "status": next_status,
                        "error_type": request.error_type,
                        "blocked_until": blocked_until.isoformat() if blocked_until else None,
                    }
                ),
            ),
        )
    return StatusResponse(status=next_status)


@app.post("/artifacts", response_model=ArtifactCreateResponse)
def create_artifact(
    request: ArtifactCreateRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> ArtifactCreateResponse:
    with conn.transaction():
        task = conn.execute(
            "SELECT id FROM tasks WHERE id = %s",
            (request.task_id,),
        ).fetchone()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

        if request.attempt_id:
            attempt = conn.execute(
                """
                SELECT id
                FROM task_attempts
                WHERE id = %s
                  AND task_id = %s
                """,
                (request.attempt_id, request.task_id),
            ).fetchone()
            if not attempt:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Attempt not found for this task.",
                )

        row = conn.execute(
            """
            INSERT INTO artifacts (
                task_id,
                attempt_id,
                artifact_type,
                uri,
                sha256,
                metadata
            )
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (
                request.task_id,
                request.attempt_id,
                request.artifact_type,
                request.uri,
                request.sha256,
                Jsonb(request.metadata),
            ),
        ).fetchone()
        conn.execute(
            """
            INSERT INTO events (task_id, attempt_id, event_type, message, level, payload)
            VALUES (%s, %s, 'artifact.created', %s, 'info', %s)
            """,
            (
                request.task_id,
                request.attempt_id,
                f"Artifact created: {request.artifact_type}",
                Jsonb({"artifact_id": str(row["id"]), "uri": request.uri}),
            ),
        )
    return ArtifactCreateResponse(artifact_id=row["id"])


# ── management endpoints ───────────────────────────────────────────────────


@app.post("/tasks", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(
    request: TaskCreateRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> TaskResponse:
    required_capabilities = normalize_task_capabilities(
        request.task_type,
        request.required_capabilities,
    )
    payload = normalize_handoff_payload(request.payload, request.created_by)

    if not payload.get("context", {}).get("goal"):
        payload.setdefault("context", {})["goal"] = request.description or request.title

    row = conn.execute(
        """
        INSERT INTO tasks (
            title, description, task_type, priority,
            dependencies, required_capabilities, acceptance_check,
            payload, max_attempts, created_by, target_agent_id
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        RETURNING *
        """,
        (
            request.title,
            request.description,
            request.task_type,
            request.priority,
            Jsonb(request.dependencies),
            Jsonb(required_capabilities),
            Jsonb(request.acceptance_check),
            Jsonb(payload),
            request.max_attempts,
            request.created_by,
            UUID(request.target_agent_id) if isinstance(request.target_agent_id, str) else request.target_agent_id,
        ),
    ).fetchone()
    conn.commit()
    conn.execute(
        """
        INSERT INTO events (task_id, event_type, message, level, payload)
        VALUES (%s, 'task.created', %s, 'info', %s)
        """,
        (
            row["id"],
            f"Task created: {request.title}",
            Jsonb(
                {
                    "task_type": request.task_type,
                    "created_by": request.created_by,
                    "handoff": payload.get("handoff", {}),
                }
            ),
        ),
    )
    conn.commit()
    handoff = payload.get("handoff", {})
    if isinstance(handoff, dict) and handoff.get("gateway_notify") is True:
        notify_gateway_task_dispatch(row["id"], required_capabilities, dict(row))
    return TaskResponse(**row)


@app.get("/tasks/watch", response_model=TaskWatchResponse)
def watch_tasks(
    leader: str = Query(default="system"),
    include_done: bool = Query(default=False),
    overdue_after_minutes: int = Query(default=30, ge=1, le=1440),
    limit: int = Query(default=100, ge=1, le=500),
    conn: psycopg.Connection = Depends(db_connection),
) -> TaskWatchResponse:
    """Leader-side handoff watch list.

    Worker responsibility stays narrow: poll, lease, heartbeat, submit.
    Leader responsibility is explicit here: query by time and inspect
    artifacts/status, without relying on chat replies.
    """
    now = datetime.now(timezone.utc)
    if include_done:
        rows = conn.execute(
            "SELECT * FROM tasks ORDER BY created_at DESC LIMIT %s",
            (limit,),
        ).fetchall()
    else:
        rows = conn.execute(
            """
            SELECT *
            FROM tasks
            WHERE status NOT IN ('done', 'cancelled', 'failed_final')
            ORDER BY created_at DESC
            LIMIT %s
            """,
            (limit,),
        ).fetchall()

    artifact_rows = conn.execute(
        """
        SELECT task_id, uri, sha256
        FROM artifacts
        WHERE task_id = ANY(%s)
        ORDER BY created_at
        """,
        ([row["id"] for row in rows],),
    ).fetchall() if rows else []
    artifacts_by_task: dict[UUID, list[str]] = {}
    artifact_sha_by_task: dict[UUID, dict[str, str | None]] = {}
    for artifact in artifact_rows:
        artifacts_by_task.setdefault(artifact["task_id"], []).append(artifact["uri"])
        artifact_sha_by_task.setdefault(artifact["task_id"], {})[artifact["uri"]] = artifact["sha256"]

    items: list[TaskWatchItem] = []
    for row in rows:
        payload = row["payload"] or {}
        handoff = payload.get("handoff") if isinstance(payload, dict) else {}
        handoff = handoff if isinstance(handoff, dict) else {}
        task_leader = str(handoff.get("leader") or row["created_by"] or "system")
        if leader and leader != "all" and task_leader != leader and row["created_by"] != leader:
            continue

        due_at = _parse_datetime(handoff.get("due_at"))
        if due_at is None:
            due_at = row["created_at"] + timedelta(minutes=overdue_after_minutes)

        artifact_uris = artifacts_by_task.get(row["id"], [])
        is_overdue = row["status"] not in {"done", "cancelled", "failed_final"} and due_at < now
        reasons: list[str] = []
        if row["status"] == "queued":
            reasons.append("not_leased")
        if row["status"] == "timeout_silent":
            reasons.append("timeout_silent")
        if row["status"].startswith("blocked_"):
            reasons.append(row["status"])
        if row["status"] == "failed_retryable":
            reasons.append("failed_retryable")
        if row["status"] in {"leased", "running"} and row["lease_expires_at"] and row["lease_expires_at"] < now:
            reasons.append("lease_expired")
        if is_overdue:
            reasons.append("overdue")
        if row["status"] == "needs_review":
            reasons.append("needs_review")
        if completion_requires_artifact(row) and row["status"] in {"done", "needs_review"}:
            required_paths = required_artifact_paths(row)
            missing_paths = [path for path in required_paths if path not in set(artifact_uris)]
            if missing_paths:
                reasons.append("missing_artifact")
            if artifact_policy(row).get("require_sha256") is True:
                sha_by_uri = artifact_sha_by_task.get(row["id"], {})
                if any(not sha_by_uri.get(uri) for uri in artifact_uris):
                    reasons.append("missing_artifact_sha")

        items.append(
            TaskWatchItem(
                id=row["id"],
                title=row["title"],
                status=row["status"],
                priority=row["priority"],
                target_agent_id=row["target_agent_id"],
                lease_owner=row["lease_owner"],
                created_by=row["created_by"],
                created_at=row["created_at"],
                updated_at=row["updated_at"],
                due_at=due_at,
                is_overdue=is_overdue,
                needs_leader_attention=bool(reasons),
                attention_reasons=reasons,
                artifact_count=len(artifact_uris),
                artifact_uris=artifact_uris,
            )
        )

    return TaskWatchResponse(
        now=now,
        leader=leader,
        total=len(items),
        attention_count=sum(1 for item in items if item.needs_leader_attention),
        items=items,
    )


@app.get("/tasks/{task_id}", response_model=TaskResponse)
def get_task(
    task_id: UUID,
    conn: psycopg.Connection = Depends(db_connection),
) -> TaskResponse:
    row = conn.execute("SELECT * FROM tasks WHERE id = %s", (task_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
    return TaskResponse(**row)


@app.get("/tasks/{task_id}/artifacts", response_model=list[ArtifactResponse])
def list_task_artifacts(
    task_id: UUID,
    conn: psycopg.Connection = Depends(db_connection),
) -> list[ArtifactResponse]:
    if not conn.execute("SELECT id FROM tasks WHERE id = %s", (task_id,)).fetchone():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
    rows = conn.execute(
        "SELECT * FROM artifacts WHERE task_id = %s ORDER BY created_at",
        (task_id,),
    ).fetchall()
    return [ArtifactResponse(**r) for r in rows]


@app.post("/tasks/{task_id}/artifacts", response_model=ArtifactCreateResponse, status_code=status.HTTP_201_CREATED)
def register_task_artifact(
    task_id: UUID,
    request: ArtifactCreateRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> ArtifactCreateResponse:
    if not conn.execute("SELECT id FROM tasks WHERE id = %s", (task_id,)).fetchone():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
    with conn.transaction():
        row = conn.execute(
            """
            INSERT INTO artifacts (task_id, attempt_id, artifact_type, uri, sha256, metadata)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (
                task_id,
                request.attempt_id,
                request.artifact_type,
                request.uri,
                request.sha256,
                Jsonb(request.metadata),
            ),
        ).fetchone()
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level, payload)
            VALUES (%s, 'artifact.registered', %s, 'info', %s)
            """,
            (
                task_id,
                f"Artifact registered: {request.artifact_type}",
                Jsonb({"artifact_id": str(row["id"]), "uri": request.uri}),
            ),
        )
    return ArtifactCreateResponse(artifact_id=row["id"])


@app.post("/tasks/{task_id}/resume-dag")
def resume_dag_endpoint(
    task_id: UUID,
    conn: psycopg.Connection = Depends(db_connection),
) -> dict[str, Any]:
    """L7 DAG checkpoint resume.

    Re-queues all stuck child tasks (timeout_silent / blocked_* / failed_retryable)
    that belong to the given parent task. Already-done tasks are skipped.
    Useful after an agent crash or orchestrator restart to continue a decomposed DAG.
    """
    from orchestrator.checkpoint import resume_dag
    if not conn.execute("SELECT id FROM tasks WHERE id = %s", (task_id,)).fetchone():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
    return resume_dag(str(task_id), conn)


@app.get("/tasks/{task_id}/dag-status")
def dag_status_endpoint(
    task_id: UUID,
    conn: psycopg.Connection = Depends(db_connection),
) -> dict[str, Any]:
    """Return status summary of all child tasks for a parent DAG task."""
    from orchestrator.checkpoint import get_dag_status
    if not conn.execute("SELECT id FROM tasks WHERE id = %s", (task_id,)).fetchone():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
    return get_dag_status(str(task_id), conn)


@app.patch("/tasks/{task_id}", response_model=TaskResponse)
def patch_task(
    task_id: UUID,
    request: TaskPatchRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> TaskResponse:
    updates = request.model_dump(exclude_unset=True)
    if "required_capabilities" in updates or "task_type" in updates:
        current = conn.execute(
            "SELECT task_type, required_capabilities FROM tasks WHERE id = %s",
            (task_id,),
        ).fetchone()
        if not current:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
        updates["required_capabilities"] = normalize_task_capabilities(
            updates.get("task_type", current["task_type"]),
            updates.get("required_capabilities", current["required_capabilities"] or {}),
        )

    if not updates:
        row = conn.execute("SELECT * FROM tasks WHERE id = %s", (task_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
        return TaskResponse(**row)

    jsonb_fields = {"dependencies", "required_capabilities", "acceptance_check", "payload"}
    set_clauses: list[str] = []
    params: dict[str, Any] = {"task_id": task_id}

    for field_name, value in updates.items():
        set_clauses.append(f"{field_name} = %({field_name})s")
        params[field_name] = Jsonb(value) if field_name in jsonb_fields else value

    with conn.transaction():
        task = conn.execute(
            "SELECT id FROM tasks WHERE id = %s FOR UPDATE",
            (task_id,),
        ).fetchone()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

        row = conn.execute(
            f"""
            UPDATE tasks
            SET {", ".join(set_clauses)},
                updated_at = now()
            WHERE id = %(task_id)s
            RETURNING *
            """,
            params,
        ).fetchone()
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level, payload)
            VALUES (%s, 'task.updated', 'Task updated via management API.', 'info', %s)
            """,
            (task_id, Jsonb({"updated_fields": sorted(updates.keys())})),
        )
    return TaskResponse(**row)


@app.post("/tasks/{task_id}/accept", response_model=StatusResponse)
def accept_task(
    task_id: UUID,
    request: AcceptTaskRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> StatusResponse:
    """Leader-side completion closeout for artifact-backed deliveries.

    This is deliberately stricter than a raw status patch: the task can only be
    accepted when its required artifact paths and sha policy are satisfied.
    """
    with conn.transaction():
        task = conn.execute(
            "SELECT * FROM tasks WHERE id = %s FOR UPDATE",
            (task_id,),
        ).fetchone()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
        if task["status"] == "done":
            return StatusResponse(status="done")
        if task["status"] in {"cancelled", "failed_final"}:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Cannot accept terminal task status={task['status']}.",
            )

        artifact_rows = conn.execute(
            """
            SELECT uri
            FROM artifacts
            WHERE task_id = %s
            ORDER BY created_at
            """,
            (task_id,),
        ).fetchall()
        artifact_uris = [row["uri"] for row in artifact_rows]
        artifact_errors = validate_completion_artifacts(conn, task, artifact_uris)
        if artifact_errors:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Artifact gate failed: " + "; ".join(artifact_errors),
            )

        attempt = conn.execute(
            """
            SELECT id
            FROM task_attempts
            WHERE task_id = %s
            ORDER BY attempt_no DESC, created_at DESC
            LIMIT 1
            """,
            (task_id,),
        ).fetchone()
        if attempt:
            conn.execute(
                """
                UPDATE task_attempts
                SET status = 'done',
                    finished_at = COALESCE(finished_at, now()),
                    summary = COALESCE(NULLIF(%s, ''), summary),
                    error_type = NULL,
                    error_message = NULL,
                    updated_at = now(),
                    metadata = metadata || %s::jsonb
                WHERE id = %s
                """,
                (
                    request.summary,
                    Jsonb(
                        {
                            "accepted_by": request.accepted_by,
                            "leader_accept": True,
                            "artifact_uris": artifact_uris,
                        }
                    ),
                    attempt["id"],
                ),
            )

        conn.execute(
            """
            UPDATE tasks
            SET status = 'done',
                lease_owner = NULL,
                lease_expires_at = NULL,
                blocked_until = NULL,
                finished_at = now(),
                updated_at = now()
            WHERE id = %s
            """,
            (task_id,),
        )
        conn.execute(
            """
            INSERT INTO events (task_id, attempt_id, event_type, message, level, payload)
            VALUES (%s, %s, 'task.accepted', %s, 'info', %s)
            """,
            (
                task_id,
                attempt["id"] if attempt else None,
                "Task accepted by leader after artifact gate verification.",
                Jsonb(
                    {
                        "accepted_by": request.accepted_by,
                        "summary": request.summary,
                        "artifact_uris": artifact_uris,
                    }
                ),
            ),
        )
    return StatusResponse(status="done")


@app.get("/tasks", response_model=list[TaskResponse])
def list_tasks(
    status_filter: str | None = Query(default=None, alias="status"),
    conn: psycopg.Connection = Depends(db_connection),
) -> list[TaskResponse]:
    if status_filter:
        rows = conn.execute(
            "SELECT * FROM tasks WHERE status = %s ORDER BY created_at DESC LIMIT 100",
            (status_filter,),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM tasks ORDER BY created_at DESC LIMIT 100",
        ).fetchall()
    return [TaskResponse(**r) for r in rows]


@app.get("/events", response_model=list[EventResponse])
def list_events(
    task_id: UUID = Query(...),
    limit: int = Query(default=50, ge=1, le=200),
    conn: psycopg.Connection = Depends(db_connection),
) -> list[EventResponse]:
    rows = conn.execute(
        """
        SELECT id, task_id, attempt_id, agent_id, event_type, message, level, payload, created_at
        FROM events
        WHERE task_id = %s
        ORDER BY created_at DESC
        LIMIT %s
        """,
        (task_id, limit),
    ).fetchall()
    return [EventResponse(**row) for row in rows]


@app.post("/tasks/{task_id}/cancel", response_model=StatusResponse)
def cancel_task(
    task_id: UUID,
    conn: psycopg.Connection = Depends(db_connection),
) -> StatusResponse:
    with conn.transaction():
        task = conn.execute(
            "SELECT * FROM tasks WHERE id = %s FOR UPDATE",
            (task_id,),
        ).fetchone()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
        if task["status"] in ("done", "failed_final", "cancelled"):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Task is already in terminal state: {task['status']}",
            )

        conn.execute(
            """
            UPDATE tasks
            SET status = 'cancelled',
                lease_owner = NULL,
                lease_expires_at = NULL,
                finished_at = now(),
                updated_at = now()
            WHERE id = %s
            """,
            (task_id,),
        )
        conn.execute(
            """
            UPDATE task_attempts
            SET status = 'cancelled',
                finished_at = now(),
                updated_at = now()
            WHERE task_id = %s
              AND status IN ('leased', 'running')
            """,
            (task_id,),
        )
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level)
            VALUES (%s, 'task.cancelled', 'Task cancelled via management API.', 'warn')
            """,
            (task_id,),
        )
    return StatusResponse(status="cancelled")


@app.post("/tasks/{task_id}/reset", response_model=StatusResponse)
def reset_task(
    task_id: UUID,
    conn: psycopg.Connection = Depends(db_connection),
) -> StatusResponse:
    """Force a stalled/retryable task back to queued (bypasses backoff)."""
    with conn.transaction():
        task = conn.execute(
            "SELECT * FROM tasks WHERE id = %s FOR UPDATE",
            (task_id,),
        ).fetchone()
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
        resettable_statuses = {
            "failed_retryable",
            "timeout_silent",
            "blocked_dependency",
            "blocked_env",
        }
        if task["status"] not in resettable_statuses:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Task status is '{task['status']}', expected one of "
                    f"{sorted(resettable_statuses)}."
                ),
            )
        conn.execute(
            """
            UPDATE tasks
            SET status = 'queued',
                lease_owner = NULL,
                lease_expires_at = NULL,
                blocked_until = NULL,
                updated_at = now()
            WHERE id = %s
            """,
            (task_id,),
        )
        conn.execute(
            """
            INSERT INTO events (task_id, event_type, message, level)
            VALUES (%s, 'task.reset', 'Task manually reset to queued via management API.', 'info')
            """,
            (task_id,),
        )
    return StatusResponse(status="queued")


@app.get("/agents")
def list_agents(
    conn: psycopg.Connection = Depends(db_connection),
) -> list[dict[str, Any]]:
    rows = conn.execute(
        "SELECT * FROM agents ORDER BY last_heartbeat_at DESC NULLS LAST LIMIT 100"
    ).fetchall()
    now = datetime.now(timezone.utc)
    return [
        {
            "id": str(r["id"]),
            "name": r["name"],
            "agent_type": r["agent_type"],
            "host_id": r["host_id"],
            "status": effective_agent_status(r, now),
            "stored_status": r["status"],
            "os": r["os"],
            "shell": r["shell"],
            "last_heartbeat_at": r["last_heartbeat_at"].isoformat() if r["last_heartbeat_at"] else None,
            "created_at": r["created_at"].isoformat() if r["created_at"] else None,
            "capabilities": r["capabilities"] or {},
            "max_concurrency": r["max_concurrency"],
        }
        for r in rows
    ]


@app.post("/agents/{agent_id}/heartbeat", response_model=StatusResponse)
def heartbeat_agent(
    agent_id: UUID,
    conn: psycopg.Connection = Depends(db_connection),
) -> StatusResponse:
    ensure_agent_exists(conn, agent_id)
    conn.execute(
        """
        UPDATE agents
        SET status = 'online', last_heartbeat_at = now(), updated_at = now()
        WHERE id = %s
        """,
        (agent_id,),
    )
    conn.commit()
    return StatusResponse(status="online")

@app.post("/agents/{agent_id}/offline", response_model=StatusResponse)
def mark_agent_offline(
    agent_id: UUID,
    conn: psycopg.Connection = Depends(db_connection),
) -> StatusResponse:
    """Called by gateway when agent WS disconnects. Immediately marks agent as offline
    by zeroing last_heartbeat — scanner and routing see it as offline within one cycle."""
    epoch = datetime(1970, 1, 1, tzinfo=timezone.utc)
    conn.execute(
        "UPDATE agents SET status = 'offline', last_heartbeat_at = %s, updated_at = now() WHERE id = %s",
        (epoch, agent_id),
    )
    conn.commit()
    return StatusResponse(status="offline")


@app.post("/agents/{agent_id}/wake", response_model=WakeResponse)
async def wake_agent(
    agent_id: UUID,
    conn: psycopg.Connection = Depends(db_connection),
) -> WakeResponse:
    """SSH into the machine hosting this agent and run its wake_cmd to restart the agent service.
    Requires the machine to be registered in the machines table with always_on=true and a wake_cmd."""
    agent = conn.execute("SELECT id, host_id FROM agents WHERE id = %s", (agent_id,)).fetchone()
    if not agent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found.")

    host_id = agent["host_id"]
    machine = conn.execute(
        """
        SELECT name, ssh_host, ssh_port, ssh_user, ssh_key_path, wake_cmd
        FROM machines
        WHERE name = %s AND always_on = true AND wake_cmd IS NOT NULL
        """,
        (host_id,),
    ).fetchone()

    if not machine:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"No wake-capable machine found for host_id '{host_id}'. "
                   "Register machine with always_on=true and wake_cmd first.",
        )

    ssh_args = [
        "ssh",
        "-o", "StrictHostKeyChecking=no",
        "-o", "ConnectTimeout=10",
        "-p", str(machine["ssh_port"] or 22),
    ]
    if machine["ssh_key_path"]:
        ssh_args += ["-i", machine["ssh_key_path"]]
    ssh_args += [f"{machine['ssh_user'] or 'root'}@{machine['ssh_host']}", machine["wake_cmd"]]

    try:
        proc = await asyncio.create_subprocess_exec(
            *ssh_args,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        _, stderr = await asyncio.wait_for(proc.communicate(), timeout=15.0)

        if proc.returncode != 0:
            return WakeResponse(
                agent_id=str(agent_id),
                machine=machine["name"],
                triggered=False,
                message=f"SSH command exited {proc.returncode}: {stderr.decode().strip()[:200]}",
            )

        return WakeResponse(
            agent_id=str(agent_id),
            machine=machine["name"],
            triggered=True,
            message="Wake command executed. Agent should reconnect within ~30s.",
        )
    except asyncio.TimeoutError:
        return WakeResponse(
            agent_id=str(agent_id),
            machine=machine["name"],
            triggered=False,
            message="SSH timed out after 15s.",
        )
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail=f"Wake failed: {exc}") from exc


@app.get("/agents/{agent_id}")
def get_agent(
    agent_id: UUID,
    conn: psycopg.Connection = Depends(db_connection),
) -> dict[str, Any]:
    row = conn.execute("SELECT * FROM agents WHERE id = %s", (agent_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found.")
    return {
        "id": str(row["id"]),
        "name": row["name"],
        "agent_type": row["agent_type"],
        "host_id": row["host_id"],
        "status": effective_agent_status(row),
        "stored_status": row["status"],
        "os": row["os"],
        "shell": row["shell"],
        "python_version": row["python_version"],
        "workspace_root": row["workspace_root"],
        "available_commands": row["available_commands"],
        "capabilities": row["capabilities"],
        "network_capabilities": row["network_capabilities"],
        "model_policy": row["model_policy"],
        "max_concurrency": row["max_concurrency"],
        "last_heartbeat_at": row["last_heartbeat_at"].isoformat() if row["last_heartbeat_at"] else None,
        "created_at": row["created_at"].isoformat() if row["created_at"] else None,
        "updated_at": row["updated_at"].isoformat() if row["updated_at"] else None,
    }


@app.post("/machines", response_model=MachineResponse, status_code=status.HTTP_201_CREATED)
def register_machine(
    request: MachineRegisterRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> MachineResponse:
    row = conn.execute(
        """
        INSERT INTO machines (
            name, host, launcher_port, status, os,
            capabilities, last_seen_at, updated_at
        )
        VALUES (%s, %s, %s, %s, %s, %s, now(), now())
        ON CONFLICT (name) DO UPDATE SET
            host = EXCLUDED.host,
            launcher_port = EXCLUDED.launcher_port,
            status = EXCLUDED.status,
            os = EXCLUDED.os,
            capabilities = EXCLUDED.capabilities,
            last_seen_at = now(),
            updated_at = now()
        RETURNING *
        """,
        (
            request.name,
            request.host,
            request.launcher_port,
            request.status,
            request.os,
            Jsonb(request.capabilities),
        ),
    ).fetchone()
    conn.commit()
    return MachineResponse(**row)


@app.get("/machines", response_model=list[MachineResponse])
def list_machines(
    conn: psycopg.Connection = Depends(db_connection),
) -> list[MachineResponse]:
    rows = conn.execute(
        "SELECT * FROM machines ORDER BY last_seen_at DESC NULLS LAST, created_at DESC LIMIT 100"
    ).fetchall()
    return [MachineResponse(**row) for row in rows]


@app.get("/machines/{machine_id}", response_model=MachineResponse)
def get_machine(
    machine_id: UUID,
    conn: psycopg.Connection = Depends(db_connection),
) -> MachineResponse:
    row = conn.execute("SELECT * FROM machines WHERE id = %s", (machine_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Machine not found.")
    return MachineResponse(**row)


@app.post("/hub-sessions", response_model=HubSessionResponse, status_code=status.HTTP_201_CREATED)
def create_hub_session(
    request: HubSessionCreateRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> HubSessionResponse:
    row = conn.execute(
        """
        INSERT INTO hub_sessions (title, objective, model_policy, owner)
        VALUES (%s, %s, %s, %s)
        RETURNING *
        """,
        (request.title, request.objective, request.model_policy, request.owner),
    ).fetchone()
    conn.commit()
    conn.execute(
        """
        INSERT INTO events (event_type, message, level, payload)
        VALUES ('hub.message', %s, 'info', %s)
        """,
        (
            f"Hub session created: {request.title}",
            Jsonb({"hub_session_id": str(row["id"]), "owner": request.owner}),
        ),
    )
    conn.commit()
    return HubSessionResponse(**row)


@app.post("/sessions", response_model=SessionCreateResponse, status_code=status.HTTP_201_CREATED)
def create_session(
    request: SessionCreateRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> SessionCreateResponse:
    if not request.invite.capabilities and not request.invite.required_names:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Session invite requires capabilities or required_names; empty broadcast is not allowed.",
        )

    session_id = uuid4()
    context_snapshot = {
        "goal": request.goal,
        "participants": [],
        "role_assignments": {},
        "decisions": [],
        "messages": [],
        "tasks": [],
        "blockers": [],
        "context_snapshot": "",
        "cost_policy": request.cost_policy or {},
        "invite": request.invite.model_dump(mode="json"),
    }

    with conn.transaction():
        row = conn.execute(
            """
            INSERT INTO hub_sessions (id, title, objective, model_policy, owner)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING *
            """,
            (
                session_id,
                request.goal[:120] or "Session broadcast",
                request.goal,
                "session-broadcast",
                request.owner,
            ),
        ).fetchone()
        conn.execute(
            """
            INSERT INTO events (event_type, message, level, payload)
            VALUES ('session.created', %s, 'info', %s)
            """,
            (
                f"Session created: {request.goal[:160]}",
                Jsonb(
                    {
                        "session_id": str(session_id),
                        "goal": request.goal,
                        "owner": request.owner,
                        "context": context_snapshot,
                    }
                ),
            ),
        )

    gateway_result = notify_gateway_session_invite(session_id, request)
    with conn.transaction():
        conn.execute(
            """
            INSERT INTO events (event_type, message, level, payload)
            VALUES ('session.invite', %s, %s, %s)
            """,
            (
                "Session invite broadcast requested.",
                "info" if "error" not in gateway_result else "warn",
                Jsonb(
                    {
                        "session_id": str(session_id),
                        "invite": request.invite.model_dump(mode="json"),
                        "cost_policy": request.cost_policy or {},
                        "gateway": gateway_result,
                    }
                ),
            ),
        )

    return SessionCreateResponse(
        session_id=row["id"],
        status="broadcasting" if "error" not in gateway_result else "created_gateway_notify_failed",
        gateway=gateway_result,
    )


@app.post("/sessions/{session_id}/events", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_session_event(
    session_id: UUID,
    request: SessionEventCreateRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> EventResponse:
    session = conn.execute("SELECT id FROM hub_sessions WHERE id = %s", (session_id,)).fetchone()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    payload = {"session_id": str(session_id), **request.payload}
    with conn.transaction():
        row = conn.execute(
            """
            INSERT INTO events (agent_id, event_type, message, level, payload)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id, task_id, attempt_id, agent_id, event_type, message, level, payload, created_at
            """,
            (
                request.agent_id,
                request.event_type,
                request.message,
                request.level,
                Jsonb(payload),
            ),
        ).fetchone()
        if request.event_type == "session.done":
            conn.execute(
                """
                UPDATE hub_sessions
                SET status = 'completed', closed_at = now(), updated_at = now()
                WHERE id = %s
                """,
                (session_id,),
            )
    return EventResponse(**row)


@app.get("/sessions/{session_id}/events", response_model=list[EventResponse])
def list_session_events(
    session_id: UUID,
    limit: int = Query(default=100, ge=1, le=500),
    conn: psycopg.Connection = Depends(db_connection),
) -> list[EventResponse]:
    rows = conn.execute(
        """
        SELECT id, task_id, attempt_id, agent_id, event_type, message, level, payload, created_at
        FROM events
        WHERE payload ->> 'session_id' = %s
        ORDER BY created_at DESC
        LIMIT %s
        """,
        (str(session_id), limit),
    ).fetchall()
    return [EventResponse(**row) for row in rows]


@app.get("/hub-sessions", response_model=list[HubSessionResponse])
def list_hub_sessions(
    status_filter: str | None = Query(default=None, alias="status"),
    conn: psycopg.Connection = Depends(db_connection),
) -> list[HubSessionResponse]:
    if status_filter:
        rows = conn.execute(
            """
            SELECT *
            FROM hub_sessions
            WHERE status = %s
            ORDER BY updated_at DESC
            LIMIT 100
            """,
            (status_filter,),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM hub_sessions ORDER BY updated_at DESC LIMIT 100"
        ).fetchall()
    return [HubSessionResponse(**row) for row in rows]


@app.get("/hub-sessions/{session_id}", response_model=HubSessionResponse)
def get_hub_session(
    session_id: UUID,
    conn: psycopg.Connection = Depends(db_connection),
) -> HubSessionResponse:
    row = conn.execute("SELECT * FROM hub_sessions WHERE id = %s", (session_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hub session not found.")
    return HubSessionResponse(**row)


@app.get("/policy/routing")
def get_routing_policy() -> dict[str, Any]:
    from orchestrator.policy import get_policy as _get_policy
    return _get_policy()

# Iron Law System
app.include_router(iron_law_router)
