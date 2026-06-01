from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any, Literal
from uuid import UUID

import psycopg
from fastapi import Depends, FastAPI, HTTPException, status
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field


DATABASE_URL_ENV = "DATABASE_URL"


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


app = FastAPI(
    title="UnionAgents Orchestrator",
    version="0.1.0",
    description="MVP REST API skeleton for distributed worker coordination.",
)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="orchestrator",
        time=datetime.now(timezone.utc),
    )


@app.post("/agents/register", response_model=AgentRegisterResponse)
def register_agent(
    request: AgentRegisterRequest,
    conn: psycopg.Connection = Depends(db_connection),
) -> AgentRegisterResponse:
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
            "agent_type": request.agent_type,
            "host_id": request.host_id,
            "os": request.os,
            "shell": request.shell,
            "python_version": request.python_version,
            "workspace_root": request.workspace_root,
            "available_commands": Jsonb(request.available_commands),
            "capabilities": Jsonb(request.capabilities),
            "network_capabilities": Jsonb(request.network_capabilities),
            "model_policy": request.model_policy,
            "max_concurrency": request.max_concurrency,
        },
    ).fetchone()
    conn.commit()
    return AgentRegisterResponse(agent_id=row["id"])
