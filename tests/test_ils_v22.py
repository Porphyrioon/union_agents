"""Tests for ILS v2.2: IntentPacket, OwnershipRegistry, blocking hooks."""
from __future__ import annotations

import pytest
from iron_law.intent_packet import IntentPacket, IntentType
from iron_law.ownership import OwnershipRegistry, OwnershipConflictError
from iron_law.hooks import HookBlockError, on_intake, on_dispatch, on_completion


# ---------------------------------------------------------------------------
# IntentPacket tests
# ---------------------------------------------------------------------------

class TestIntentPacket:
    def test_valid_packet(self):
        p = IntentPacket(
            task_id="t1",
            raw_input="fix the login bug",
            normalized_intent="fix login authentication bug",
            target_object="auth/login.py",
        )
        assert p.task_id == "t1"
        assert p.intent_type == IntentType.OTHER
        assert p.confidence == 0.8
        assert p.required_confirmation is False

    def test_target_object_required(self):
        with pytest.raises(Exception):
            IntentPacket(
                task_id="t1",
                raw_input="fix something",
                normalized_intent="fix something",
                target_object="",
            )

    def test_ambiguity_forces_confirmation(self):
        p = IntentPacket(
            task_id="t1",
            raw_input="do stuff",
            normalized_intent="do stuff",
            target_object="module_a",
            ambiguity_points=["what files?", "what scope?", "what tests?"],
        )
        assert p.required_confirmation is True

    def test_low_confidence_forces_confirmation(self):
        p = IntentPacket(
            task_id="t1",
            raw_input="maybe fix the thing",
            normalized_intent="maybe fix the thing",
            target_object="module_b",
            confidence=0.3,
        )
        assert p.required_confirmation is True

    def test_blocking_issues_with_confirmation(self):
        p = IntentPacket(
            task_id="t1",
            raw_input="unclear request",
            normalized_intent="unclear request",
            target_object="x",
            required_confirmation=True,
            confidence=0.4,
        )
        issues = p.blocking_issues()
        assert any("confirmation" in i for i in issues)

    def test_blocking_issues_with_asr_noise(self):
        p = IntentPacket(
            task_id="t1",
            raw_input="um fix the uh login",
            normalized_intent="fix the login",
            target_object="login.py",
            asr_noise_suspected=True,
        )
        issues = p.blocking_issues()
        assert any("ASR" in i for i in issues)

    def test_to_hook_dict(self):
        p = IntentPacket(
            task_id="t1",
            raw_input="test",
            normalized_intent="test",
            target_object="obj",
        )
        d = p.to_hook_dict()
        assert isinstance(d, dict)
        assert d["task_id"] == "t1"
        assert d["target_object"] == "obj"

    def test_intent_types(self):
        for t in IntentType:
            p = IntentPacket(
                task_id="t1",
                raw_input="x",
                normalized_intent="x",
                target_object="y",
                intent_type=t,
            )
            assert p.intent_type == t


# ---------------------------------------------------------------------------
# OwnershipRegistry tests
# ---------------------------------------------------------------------------

class TestOwnershipRegistry:
    def setup_method(self):
        self.reg = OwnershipRegistry(persist=False)

    def test_claim_and_check(self):
        self.reg.claim("mod_a", "agent1", scope="read-write")
        claim = self.reg.check("mod_a")
        assert claim is not None
        assert claim.owner_agent_id == "agent1"
        assert claim.scope == "read-write"

    def test_claim_conflict(self):
        self.reg.claim("mod_a", "agent1")
        with pytest.raises(OwnershipConflictError):
            self.reg.claim("mod_a", "agent2")

    def test_release(self):
        self.reg.claim("mod_a", "agent1")
        assert self.reg.release("mod_a", "agent1") is True
        assert self.reg.check("mod_a") is None

    def test_release_wrong_agent(self):
        self.reg.claim("mod_a", "agent1")
        assert self.reg.release("mod_a", "agent2") is False
        assert self.reg.check("mod_a") is not None

    def test_reclaim_after_release(self):
        self.reg.claim("mod_a", "agent1")
        self.reg.release("mod_a", "agent1")
        self.reg.claim("mod_a", "agent2")
        assert self.reg.check("mod_a").owner_agent_id == "agent2"

    def test_check_conflict(self):
        self.reg.claim("mod_a", "agent1")
        conflicts = self.reg.check_conflict(["mod_a", "mod_b"], "agent2")
        assert len(conflicts) == 1
        assert conflicts[0]["module_id"] == "mod_a"
        assert conflicts[0]["owner"] == "agent1"

    def test_check_conflict_same_agent(self):
        self.reg.claim("mod_a", "agent1")
        conflicts = self.reg.check_conflict(["mod_a"], "agent1")
        assert len(conflicts) == 0

    def test_active_claims(self):
        self.reg.claim("mod_a", "agent1")
        self.reg.claim("mod_b", "agent2")
        self.reg.release("mod_a", "agent1")
        active = self.reg.active_claims()
        assert len(active) == 1
        assert active[0].module_id == "mod_b"


# ---------------------------------------------------------------------------
# Blocking hooks tests
# ---------------------------------------------------------------------------

class TestBlockingHooks:
    def test_on_intake_passes_with_valid_packet(self):
        packet = {
            "task_id": "t1",
            "normalized_intent": "fix bug",
            "target_object": "auth.py",
        }
        on_intake(packet)  # should not raise

    def test_on_intake_blocks_missing_target(self):
        packet = {
            "task_id": "t1",
            "normalized_intent": "fix bug",
            "target_object": "",
        }
        with pytest.raises(HookBlockError) as exc_info:
            on_intake(packet)
        assert exc_info.value.gate_id == "ILS-G001"
        assert "ILS-F001" in exc_info.value.failure_code

    def test_on_intake_blocks_confirmation_required(self):
        packet = {
            "task_id": "t1",
            "normalized_intent": "fix bug",
            "target_object": "x",
            "required_confirmation": True,
            "confidence": 0.4,
            "ambiguity_points": ["a", "b", "c"],
        }
        with pytest.raises(HookBlockError):
            on_intake(packet)

    def test_on_dispatch_passes_without_conflicts(self):
        on_dispatch("t1", "agent1", {"type": "coding"})

    def test_on_dispatch_blocks_on_conflicts(self):
        conflicts = [{"module_id": "mod_a", "owner": "agent2", "scope": "rw"}]
        with pytest.raises(HookBlockError) as exc_info:
            on_dispatch("t1", "agent1", {"type": "coding"}, ownership_conflicts=conflicts)
        assert exc_info.value.gate_id == "ILS-G004"

    def test_on_completion_passes_with_evidence(self):
        evidence = {"diff_evidence": "...", "test_evidence": "..."}
        on_completion("t1", evidence, "done")

    def test_on_completion_blocks_missing_evidence(self):
        evidence = {"diff_evidence": "..."}
        with pytest.raises(HookBlockError) as exc_info:
            on_completion("t1", evidence, "done")
        assert exc_info.value.gate_id == "ILS-G005"
        assert "test_evidence" in str(exc_info.value.reasons)

    def test_on_completion_blocks_empty_evidence(self):
        with pytest.raises(HookBlockError):
            on_completion("t1", {}, "done")
