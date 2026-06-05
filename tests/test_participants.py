"""Tests for P61-L4: Participants schema + dynamic role derivation."""
from __future__ import annotations

import pytest
from iron_law.participants import (
    ParticipantRole,
    DerivationSource,
    ParticipantEntry,
    TaskParticipants,
    derive_roles,
    validate_assignment,
)
from iron_law.hooks import HookBlockError, validate_participants


# ---------------------------------------------------------------------------
# ParticipantRole tests
# ---------------------------------------------------------------------------

class TestParticipantRole:
    def test_all_roles_defined(self):
        expected = {"system_admin", "leader", "reviewer", "implementer", "ops", "observer", "requester"}
        actual = {r.value for r in ParticipantRole}
        assert actual == expected

    def test_role_from_string(self):
        assert ParticipantRole("leader") == ParticipantRole.LEADER
        assert ParticipantRole("implementer") == ParticipantRole.IMPLEMENTER


class TestParticipantEntry:
    def test_valid_entry(self):
        e = ParticipantEntry(agent_id="agent-1", role=ParticipantRole.IMPLEMENTER)
        assert e.agent_id == "agent-1"
        assert e.role == ParticipantRole.IMPLEMENTER
        assert e.derivation_source == DerivationSource.EXPLICIT

    def test_self_assignment_blocked(self):
        with pytest.raises(ValueError, match="ILS-F006"):
            ParticipantEntry(
                agent_id="agent-1",
                role=ParticipantRole.LEADER,
                assigned_by="agent-1",
                derivation_source=DerivationSource.EXPLICIT,
            )

    def test_self_assignment_requester_allowed(self):
        e = ParticipantEntry(
            agent_id="agent-1",
            role=ParticipantRole.REQUESTER,
            assigned_by="agent-1",
            derivation_source=DerivationSource.EXPLICIT,
        )
        assert e.role == ParticipantRole.REQUESTER

    def test_system_derived_no_self_check(self):
        e = ParticipantEntry(
            agent_id="agent-1",
            role=ParticipantRole.IMPLEMENTER,
            derivation_source=DerivationSource.TARGET_AGENT,
        )
        assert e.derivation_source == DerivationSource.TARGET_AGENT

    def test_to_dict(self):
        e = ParticipantEntry(agent_id="a1", role=ParticipantRole.OBSERVER)
        d = e.to_dict()
        assert d["agent_id"] == "a1"
        assert d["role"] == "observer"


class TestTaskParticipants:
    def test_empty_container(self):
        tp = TaskParticipants()
        assert len(tp.entries) == 0

    def test_no_duplicates_allowed(self):
        with pytest.raises(ValueError, match="Dupl"):
            TaskParticipants(entries=[
                ParticipantEntry(agent_id="a1", role=ParticipantRole.IMPLEMENTER),
                ParticipantEntry(agent_id="a1", role=ParticipantRole.IMPLEMENTER),
            ])

    def test_same_agent_different_roles_ok(self):
        tp = TaskParticipants(entries=[
            ParticipantEntry(agent_id="a1", role=ParticipantRole.IMPLEMENTER),
            ParticipantEntry(agent_id="a1", role=ParticipantRole.REVIEWER),
        ])
        assert len(tp.entries) == 2

    def test_get_by_role(self):
        tp = TaskParticipants(entries=[
            ParticipantEntry(agent_id="a1", role=ParticipantRole.IMPLEMENTER),
            ParticipantEntry(agent_id="a2", role=ParticipantRole.REVIEWER),
            ParticipantEntry(agent_id="a3", role=ParticipantRole.IMPLEMENTER),
        ])
        impl = tp.get_by_role(ParticipantRole.IMPLEMENTER)
        assert len(impl) == 2

    def test_has_role(self):
        tp = TaskParticipants(entries=[
            ParticipantEntry(agent_id="a1", role=ParticipantRole.LEADER),
        ])
        assert tp.has_role(ParticipantRole.LEADER) is True
        assert tp.has_role(ParticipantRole.OBSERVER) is False

    def test_agent_roles(self):
        tp = TaskParticipants(entries=[
            ParticipantEntry(agent_id="a1", role=ParticipantRole.IMPLEMENTER),
            ParticipantEntry(agent_id="a1", role=ParticipantRole.REVIEWER),
        ])
        roles = tp.agent_roles("a1")
        assert ParticipantRole.IMPLEMENTER in roles
        assert ParticipantRole.REVIEWER in roles


class TestDeriveRoles:
    def test_basic_derivation(self):
        tp = derive_roles(task_id="t1", created_by="user-1")
        assert len(tp.entries) == 1
        assert tp.entries[0].agent_id == "user-1"
        assert tp.entries[0].role == ParticipantRole.REQUESTER

    def test_target_agent_derives_implementer(self):
        tp = derive_roles(
            task_id="t1", created_by="user-1", target_agent_id="agent-coder",
        )
        assert tp.has_role(ParticipantRole.REQUESTER)
        assert tp.has_role(ParticipantRole.IMPLEMENTER)
        impl = tp.get_by_role(ParticipantRole.IMPLEMENTER)
        assert impl[0].agent_id == "agent-coder"

    def test_review_intent_derives_reviewer(self):
        tp = derive_roles(
            task_id="t1", created_by="user-1",
            target_agent_id="agent-r1", intent_type="review",
        )
        assert tp.has_role(ParticipantRole.REVIEWER)

    def test_non_review_intent_no_auto_reviewer(self):
        tp = derive_roles(
            task_id="t1", created_by="user-1",
            target_agent_id="agent-c1", intent_type="fix",
        )
        assert not tp.has_role(ParticipantRole.REVIEWER)

    def test_project_config_derives_roles(self):
        tp = derive_roles(
            task_id="t1", created_by="user-1",
            project_config={"leader": "leader-agent", "observer": ["obs-1", "obs-2"]},
        )
        assert tp.has_role(ParticipantRole.LEADER)
        assert tp.has_role(ParticipantRole.OBSERVER)

    def test_explicit_participants_override(self):
        tp = derive_roles(
            task_id="t1", created_by="user-1",
            target_agent_id="agent-c1",
            explicit_participants=[{"agent_id": "agent-c1", "role": "reviewer"}],
        )
        assert tp.has_role(ParticipantRole.REVIEWER)
        assert not tp.has_role(ParticipantRole.IMPLEMENTER)

    def test_unknown_role_skipped(self):
        tp = derive_roles(
            task_id="t1", created_by="user-1",
            explicit_participants=[{"agent_id": "a1", "role": "nonexistent"}],
        )
        assert len(tp.entries) == 1


class TestValidateAssignment:
    def test_system_admin_can_assign_leader(self):
        allowed, reason = validate_assignment(
            ParticipantRole.SYSTEM_ADMIN, ParticipantRole.LEADER,
        )
        assert allowed is True

    def test_leader_can_assign_implementer(self):
        allowed, _ = validate_assignment(
            ParticipantRole.LEADER, ParticipantRole.IMPLEMENTER,
        )
        assert allowed is True

    def test_leader_cannot_assign_system_admin(self):
        allowed, reason = validate_assignment(
            ParticipantRole.LEADER, ParticipantRole.SYSTEM_ADMIN,
        )
        assert allowed is False

    def test_reviewer_cannot_assign(self):
        allowed, _ = validate_assignment(
            ParticipantRole.REVIEWER, ParticipantRole.OBSERVER,
        )
        assert allowed is False

    def test_requester_cannot_assign(self):
        allowed, _ = validate_assignment(
            ParticipantRole.REQUESTER, ParticipantRole.OBSERVER,
        )
        assert allowed is False


class TestValidateParticipantsHook:
    def test_valid_participants_pass(self):
        participants = [
            {"agent_id": "user-1", "role": "requester", "derivation_source": "requester"},
            {"agent_id": "agent-1", "role": "implementer", "derivation_source": "target_agent"},
        ]
        validate_participants("t1", participants)

    def test_empty_participants_blocked(self):
        with pytest.raises(HookBlockError) as exc_info:
            validate_participants("t1", [])
        assert exc_info.value.gate_id == "ILS-G004"

    def test_self_assignment_blocked(self):
        participants = [
            {
                "agent_id": "agent-1",
                "role": "leader",
                "derivation_source": "explicit",
                "assigned_by": "agent-1",
            },
        ]
        with pytest.raises(HookBlockError):
            validate_participants("t1", participants)

    def test_duplicate_participants_blocked(self):
        participants = [
            {"agent_id": "a1", "role": "implementer", "derivation_source": "explicit"},
            {"agent_id": "a1", "role": "implementer", "derivation_source": "explicit"},
        ]
        with pytest.raises(HookBlockError):
            validate_participants("t1", participants)
