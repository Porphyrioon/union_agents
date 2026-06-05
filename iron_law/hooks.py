"""ILS v2.2 - Lifecycle hooks with blocking enforcement.

Upgraded from v2.1 stubs (logging only) to v2.2 blocking hooks that
evaluate gates and raise HookBlockError when conditions fail.
"""
from __future__ import annotations

import json
import logging
import os
from datetime import datetime, timezone
from typing import Any

_log = logging.getLogger("ils.hooks")

AUDIT_ENABLED = os.environ.get("ILS_AUDIT_ENABLED", "1") == "1"


class HookBlockError(Exception):
    """Raised when a lifecycle hook blocks the pipeline."""

    def __init__(self, gate_id: str, failure_code: str, reasons: list[str]):
        self.gate_id = gate_id
        self.failure_code = failure_code
        self.reasons = reasons
        super().__init__(
            "[{}] Gate {} blocked: {}".format(failure_code, gate_id, "; ".join(reasons))
        )


def _audit_emit(event_type: str, payload: dict[str, Any]) -> None:
    """Emit a structured audit event (JSON log line)."""
    if not AUDIT_ENABLED:
        return
    entry = {
        "ts": datetime.now(timezone.utc).isoformat(),
        "event": event_type,
        "ils_version": "2.2",
        **payload,
    }
    _log.info("[ILS-AUDIT] %s", json.dumps(entry, default=str))


def on_intake(intent_packet: dict[str, Any]) -> None:
    """ILS-G001: Target Object Gate -- BLOCKING."""
    _log.info(
        "[ILS-HOOK intake] task_id=%s intent=%s",
        intent_packet.get("task_id"),
        intent_packet.get("normalized_intent"),
    )
    issues: list[str] = []
    target = intent_packet.get("target_object", "")
    if not target or not str(target).strip():
        issues.append("ILS-F001: target_object is missing or ambiguous")
    if intent_packet.get("required_confirmation"):
        conf = intent_packet.get("confidence", 0)
        ambig = len(intent_packet.get("ambiguity_points", []))
        issues.append(
            "ILS-F001: human confirmation required "
            "(confidence={}, ambiguities={})".format(conf, ambig)
        )
    if intent_packet.get("asr_noise_suspected"):
        issues.append("ASR noise suspected -- raw input may contain voice artefacts")
    _audit_emit("intake", {
        "task_id": intent_packet.get("task_id"),
        "target_object": target,
        "confidence": intent_packet.get("confidence"),
        "issues": issues,
        "blocked": bool(issues),
    })
    if issues:
        raise HookBlockError(gate_id="ILS-G001", failure_code="ILS-F001", reasons=issues)


def on_dispatch(
    task_id: str,
    agent_id: str,
    required_caps: dict,
    ownership_conflicts: list[dict[str, Any]] | None = None,
) -> None:
    """ILS-G004: Conflict Gate -- BLOCKING."""
    _log.info(
        "[ILS-HOOK dispatch] task_id=%s agent=%s caps=%s",
        task_id, agent_id, required_caps,
    )
    issues: list[str] = []
    if ownership_conflicts:
        for c in ownership_conflicts:
            issues.append(
                "ILS-F004: module '{}' owned by '{}' (scope={})".format(
                    c.get("module_id"), c.get("owner"), c.get("scope")
                )
            )
    _audit_emit("dispatch", {
        "task_id": task_id,
        "agent_id": agent_id,
        "required_caps": required_caps,
        "ownership_conflicts": ownership_conflicts or [],
        "issues": issues,
        "blocked": bool(issues),
    })
    if issues:
        raise HookBlockError(gate_id="ILS-G004", failure_code="ILS-F004", reasons=issues)


def on_completion(task_id: str, evidence: dict[str, Any], result: str) -> None:
    """ILS-G005: Completion Evidence Gate -- BLOCKING."""
    _log.info(
        "[ILS-HOOK completion] task_id=%s result=%s evidence_types=%s",
        task_id, result, list(evidence.keys()),
    )
    issues: list[str] = []
    required_types = {"diff_evidence", "test_evidence"}
    provided = set(evidence.keys())
    missing = required_types - provided
    if missing:
        issues.append("ILS-F005: missing evidence types: {}".format(sorted(missing)))
    if not evidence:
        issues.append("ILS-F005: completion report has no evidence at all")
    _audit_emit("completion", {
        "task_id": task_id,
        "result": result,
        "evidence_types": list(provided),
        "missing_types": sorted(missing),
        "issues": issues,
        "blocked": bool(issues),
    })
    if issues:
        raise HookBlockError(gate_id="ILS-G005", failure_code="ILS-F005", reasons=issues)

def validate_participants(
    task_id: str,
    participants: list[dict[str, Any]],
    assigner_agent_id: str | None = None,
) -> None:
    """ILS-G004 extension: validate participant assignments at dispatch.

    Checks:
    - At least one participant exists
    - No self-assignment of non-requester roles
    - Assignment authority respected (if assigner specified)
    - No duplicate agent-role pairs
    """
    from iron_law.participants import (
        ParticipantRole, DerivationSource, TaskParticipants,
        ParticipantEntry, validate_assignment,
    )

    issues: list[str] = []

    if not participants:
        issues.append("ILS-F006: no participants specified for task")

    seen: set[tuple[str, str]] = set()
    for p in participants:
        agent_id = p.get("agent_id", "")
        role_str = p.get("role", "")
        derivation = p.get("derivation_source", "explicit")
        assigned_by = p.get("assigned_by")

        if not agent_id or not role_str:
            issues.append("ILS-F006: participant missing agent_id or role")
            continue

        # Duplicate check
        key = (agent_id, role_str)
        if key in seen:
            issues.append(
                "ILS-F006: duplicate participant agent=%s role=%s" % (agent_id, role_str)
            )
        seen.add(key)

        # Self-assignment check (only for explicitly assigned roles)
        if (
            derivation == "explicit"
            and assigned_by is not None
            and assigned_by == agent_id
            and role_str != "requester"
        ):
            issues.append(
                "ILS-F006: self-assignment detected agent=%s role=%s" % (agent_id, role_str)
            )
            _log.warning(
                "[ILS-SECURITY] self-assignment attempt: agent=%s role=%s task=%s",
                agent_id, role_str, task_id,
            )

        # Authority check (if assigner is known)
        if assigner_agent_id and assigned_by == assigner_agent_id and derivation == "explicit":
            try:
                assigner_roles = [
                    p2.get("role", "")
                    for p2 in participants
                    if p2.get("agent_id") == assigner_agent_id
                ]
                if assigner_roles:
                    assigner_role = ParticipantRole(assigner_roles[0])
                    target_role = ParticipantRole(role_str)
                    allowed, reason = validate_assignment(assigner_role, target_role)
                    if not allowed:
                        issues.append("ILS-F006: %s" % reason)
            except (ValueError, IndexError):
                pass  # unknown role, already caught above

    _audit_emit("participants_validation", {
        "task_id": task_id,
        "participant_count": len(participants),
        "issues": issues,
        "blocked": bool(issues),
    })

    if issues:
        raise HookBlockError(
            gate_id="ILS-G004",
            failure_code="ILS-F006",
            reasons=issues,
        )
