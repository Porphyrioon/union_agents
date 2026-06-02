from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from streaming_gateway.main import (  # noqa: E402
    agent_profiles,
    agent_status,
    cost_guard_snapshot,
    select_invite_targets,
)


@pytest.fixture(autouse=True)
def clear_gateway_state():
    agent_profiles.clear()
    agent_status.clear()
    yield
    agent_profiles.clear()
    agent_status.clear()


def add_agent(agent_id: str, name: str, agent_type: str, capabilities: dict, status: str) -> None:
    agent_profiles[agent_id] = {
        "agent_id": agent_id,
        "agent_name": name,
        "agent_type": agent_type,
        "capabilities": capabilities,
    }
    agent_status[agent_id] = status


def test_empty_invite_is_rejected() -> None:
    with pytest.raises(ValueError, match="empty invite"):
        select_invite_targets({}, None)


def test_capability_invite_skips_busy_agents() -> None:
    add_agent("a1", "codex-1", "codex", {"agent": "codex", "coding": True}, "online_idle")
    add_agent("a2", "codex-2", "codex", {"agent": "codex", "coding": True}, "running")

    selected, skipped = select_invite_targets(
        {"capabilities": {"agent": "codex"}, "min_count": 2},
        {"max_active_by_agent_type": {"codex": 2}},
    )

    assert selected == ["a1"]
    assert skipped == [{"agent_id": "a2", "reason": "busy_or_offline"}]


def test_cost_guard_limits_expensive_agent_parallelism() -> None:
    add_agent("a1", "codex-1", "codex", {"agent": "codex", "coding": True}, "online_idle")
    add_agent("a2", "codex-2", "codex", {"agent": "codex", "coding": True}, "online_idle")

    selected, skipped = select_invite_targets(
        {"capabilities": {"agent": "codex"}, "min_count": 2},
        {"max_active_by_agent_type": {"codex": 1}},
    )

    assert selected == ["a1"]
    assert skipped == [{"agent_id": "a2", "reason": "cost_policy_limit", "agent_type": "codex"}]
    assert cost_guard_snapshot({"max_active_by_agent_type": {"codex": 1}})["codex"] == {
        "active": 0,
        "max": 1,
    }


def test_capability_invite_without_min_count_selects_all_matches() -> None:
    add_agent("a1", "reasonix-1", "reasonix", {"agent": "reasonix", "coding": True}, "online_idle")
    add_agent("a2", "reasonix-2", "reasonix", {"agent": "reasonix", "coding": True}, "online_idle")

    selected, skipped = select_invite_targets(
        {"capabilities": {"agent": "reasonix"}},
        {"max_active_by_agent_type": {"reasonix": 2}},
    )

    assert selected == ["a1", "a2"]
    assert skipped == []


def test_explicit_min_count_still_limits_capability_invite() -> None:
    add_agent("a1", "reasonix-1", "reasonix", {"agent": "reasonix", "coding": True}, "online_idle")
    add_agent("a2", "reasonix-2", "reasonix", {"agent": "reasonix", "coding": True}, "online_idle")

    selected, skipped = select_invite_targets(
        {"capabilities": {"agent": "reasonix"}, "min_count": 1},
        {"max_active_by_agent_type": {"reasonix": 2}},
    )

    assert selected == ["a1"]
    assert skipped == []
