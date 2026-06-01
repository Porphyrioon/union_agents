from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    time: datetime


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

