"""
Phase 6.1 Layer 2 — ILS Intent Packet Schema

Intent packet is the structured representation of user intent,
serving as the input contract for task decomposition and routing.

v2.1: logging only (no blocking). v2.2 upgrade: blocking enforcement.
"""
from __future__ import annotations

from pydantic import BaseModel, Field


class IntentPacket(BaseModel):
    """Structured intent captured at task creation time.

    Each field reduces ambiguity so the decomposition engine can
    produce a valid DAG without guessing the user's real goal.
    """

    target_object: str = Field(
        default="",
        description="What the task is targeting (module, subsystem, document, API endpoint)",
    )
    scope_boundary: list[str] = Field(
        default_factory=list,
        description="Explicit boundaries: what the task MUST cover",
    )
    non_goals: list[str] = Field(
        default_factory=list,
        description="Explicit exclusions: what the task MUST NOT touch",
    )
    ambiguity_points: list[str] = Field(
        default_factory=list,
        description="Things the creator is uncertain about — flags for review",
    )
    asr_noise_suspected: bool = Field(
        default=False,
        description="True if the intent may contain ASR/transcription noise",
    )
    confidence: float = Field(
        default=0.5,
        ge=0.0,
        le=1.0,
        description="Creator confidence in this intent (0-1). Low confidence → needs leader review",
    )


class IntentValidationResult(BaseModel):
    """Result of validating an intent packet against ILS gates."""

    valid: bool
    warnings: list[str] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)
    gate_outcomes: dict[str, bool] = Field(default_factory=dict)


def validate_intent_packet(packet: IntentPacket | None) -> IntentValidationResult:
    """Validate intent packet completeness (ILS-G001 gate).

    Returns warnings for incomplete packets; v2.1 does NOT reject.
    v2.2 will upgrade warnings to errors for blocking enforcement.
    """
    if packet is None or (not packet.target_object and not packet.scope_boundary):
        return IntentValidationResult(
            valid=False,
            errors=["intent_packet missing or empty: target_object and scope_boundary are required for decomposition"],
            gate_outcomes={"ILS-G001": False},
        )

    warnings: list[str] = []
    errors: list[str] = []

    if not packet.target_object:
        warnings.append("ILS-G001: target_object is empty — task may be too vague to decompose")
    if not packet.scope_boundary:
        warnings.append("ILS-G001: scope_boundary is empty — risk of scope creep")
    if not packet.non_goals:
        warnings.append("ILS-G001: non_goals is empty — risk of unintended side effects")
    if packet.ambiguity_points:
        warnings.append(f"ILS-G001: {len(packet.ambiguity_points)} ambiguity points — may need human clarification")
    if packet.asr_noise_suspected:
        warnings.append("ILS-G001: asr_noise_suspected=True — verify intent against source")
    if packet.confidence < 0.3:
        warnings.append(f"ILS-G001: confidence={packet.confidence:.2f} is low — recommend leader review")

    return IntentValidationResult(
        valid=len(errors) == 0,
        warnings=warnings,
        errors=errors,
        gate_outcomes={"ILS-G001": len(errors) == 0},
    )
