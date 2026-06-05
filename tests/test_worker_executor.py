from __future__ import annotations

from worker.executor import CodingExecutor
from worker.worker_cli import task_requires_provider_auth


def test_coding_executor_uses_task_acceptance_check_before_build(tmp_path, monkeypatch):
    executor = CodingExecutor(workspace=str(tmp_path), api_key="test-key")

    monkeypatch.setattr(executor, "_plan", lambda instruction: "{}")
    monkeypatch.setattr(executor, "_edit", lambda state: [])

    def fail_if_build_runs():
        raise AssertionError("build fallback should not run when acceptance_check is set")

    monkeypatch.setattr(executor, "_build", fail_if_build_runs)

    result, summary = executor.execute({
        "id": "task-acceptance-first",
        "title": "acceptance first",
        "description": "do not run default build",
        "payload": {},
        "acceptance_check": {"type": "manual"},
    })

    assert result == "needs_review"
    assert "Acceptance check manual returned needs_review" in summary


def test_worker_detects_provider_auth_requirement():
    assert task_requires_provider_auth({"required_capabilities": {"provider_auth": True}}) is True
    assert task_requires_provider_auth({"required_capabilities": {"provider_auth": False}}) is False
    assert task_requires_provider_auth({}) is False
