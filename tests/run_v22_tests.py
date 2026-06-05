
import sys
sys.path.insert(0, ".")
from iron_law.intent_packet import IntentPacket, IntentType
from iron_law.ownership import OwnershipRegistry, OwnershipConflictError
from iron_law.hooks import HookBlockError, on_intake, on_dispatch, on_completion

passed = 0
failed = 0

def test(name, fn):
    global passed, failed
    try:
        fn()
        passed += 1
        print("PASS:", name)
    except Exception as e:
        failed += 1
        print("FAIL:", name, "-", e)

def t1():
    p = IntentPacket(task_id="t1", raw_input="fix the login bug", normalized_intent="fix login", target_object="auth/login.py")
    assert p.task_id == "t1"
test("intent_packet_valid", t1)

def t2():
    try:
        IntentPacket(task_id="t1", raw_input="fix", normalized_intent="fix", target_object="")
        assert False, "should have raised"
    except Exception:
        pass
test("intent_packet_empty_target", t2)

def t3():
    p = IntentPacket(task_id="t1", raw_input="do stuff", normalized_intent="do stuff", target_object="mod", ambiguity_points=["a","b","c"])
    assert p.required_confirmation is True
test("intent_packet_ambiguity_forces_confirm", t3)

def t4():
    p = IntentPacket(task_id="t1", raw_input="x", normalized_intent="x", target_object="y", confidence=0.3)
    assert p.required_confirmation is True
test("intent_packet_low_confidence_forces_confirm", t4)

def t5():
    p = IntentPacket(task_id="t1", raw_input="x", normalized_intent="x", target_object="y", asr_noise_suspected=True)
    issues = p.blocking_issues()
    assert any("ASR" in i for i in issues)
test("intent_packet_asr_blocking", t5)

def t6():
    p = IntentPacket(task_id="t1", raw_input="x", normalized_intent="x", target_object="y")
    d = p.to_hook_dict()
    assert isinstance(d, dict) and d["task_id"] == "t1"
test("intent_packet_to_hook_dict", t6)

def t7():
    reg = OwnershipRegistry(persist=False)
    reg.claim("mod_a", "agent1", scope="rw")
    c = reg.check("mod_a")
    assert c is not None and c.owner_agent_id == "agent1"
test("ownership_claim_check", t7)

def t8():
    reg = OwnershipRegistry(persist=False)
    reg.claim("mod_a", "agent1")
    try:
        reg.claim("mod_a", "agent2")
        assert False, "should have raised"
    except OwnershipConflictError:
        pass
test("ownership_conflict", t8)

def t9():
    reg = OwnershipRegistry(persist=False)
    reg.claim("mod_a", "agent1")
    assert reg.release("mod_a", "agent1") is True
    assert reg.check("mod_a") is None
test("ownership_release", t9)

def t10():
    reg = OwnershipRegistry(persist=False)
    reg.claim("mod_a", "agent1")
    assert reg.release("mod_a", "agent2") is False
test("ownership_release_wrong_agent", t10)

def t11():
    reg = OwnershipRegistry(persist=False)
    reg.claim("mod_a", "agent1")
    conflicts = reg.check_conflict(["mod_a", "mod_b"], "agent2")
    assert len(conflicts) == 1 and conflicts[0]["owner"] == "agent1"
test("ownership_check_conflict", t11)

def t12():
    reg = OwnershipRegistry(persist=False)
    reg.claim("mod_a", "agent1")
    reg.claim("mod_b", "agent2")
    reg.release("mod_a", "agent1")
    active = reg.active_claims()
    assert len(active) == 1 and active[0].module_id == "mod_b"
test("ownership_active_claims", t12)

def t13():
    on_intake({"task_id": "t1", "normalized_intent": "fix", "target_object": "auth.py"})
test("hook_intake_pass", t13)

def t14():
    try:
        on_intake({"task_id": "t1", "normalized_intent": "fix", "target_object": ""})
        assert False, "should have raised"
    except HookBlockError as e:
        assert e.gate_id == "ILS-G001"
test("hook_intake_block_target", t14)

def t15():
    try:
        on_intake({"task_id": "t1", "normalized_intent": "x", "target_object": "x", "required_confirmation": True, "confidence": 0.4, "ambiguity_points": ["a","b","c"]})
        assert False
    except HookBlockError:
        pass
test("hook_intake_block_confirm", t15)

def t16():
    on_dispatch("t1", "agent1", {"type": "coding"})
test("hook_dispatch_pass", t16)

def t17():
    try:
        on_dispatch("t1", "agent1", {"type": "coding"}, ownership_conflicts=[{"module_id": "m", "owner": "a2", "scope": "rw"}])
        assert False
    except HookBlockError as e:
        assert e.gate_id == "ILS-G004"
test("hook_dispatch_block", t17)

def t18():
    on_completion("t1", {"diff_evidence": "...", "test_evidence": "..."}, "done")
test("hook_completion_pass", t18)

def t19():
    try:
        on_completion("t1", {"diff_evidence": "..."}, "done")
        assert False
    except HookBlockError as e:
        assert e.gate_id == "ILS-G005"
test("hook_completion_block_missing", t19)

def t20():
    try:
        on_completion("t1", {}, "done")
        assert False
    except HookBlockError:
        pass
test("hook_completion_block_empty", t20)

print()
print("Results: {} passed, {} failed".format(passed, failed))
if failed:
    sys.exit(1)
