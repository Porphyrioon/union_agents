"""Acceptance check executor — runs the verification defined in a task's
`acceptance_check` field and returns one of `pass`, `fail`, or `needs_review`.

Four check types are supported:

    auto         Always returns `pass` — agent attestation is trusted.
    command      Execute a shell command; pass if exit_code == 0.
    file_exists  Check that a filesystem path (or glob) exists.
    manual       Always returns `needs_review` (human-in-the-loop).

The acceptance_check JSONB shape expected by each type is documented in the
function docstrings below.

Agent compatibility:
  - reasonix agents run acceptance checks locally via ToolExecutor.
  - claude_code agents submit acceptance_result='pass' by default (trust-based).
  - The orchestrator validates artifacts server-side regardless of agent type.
"""

from __future__ import annotations

import glob as glob_mod
import logging
import subprocess
from pathlib import Path
from typing import Any, Literal

AcceptanceResult = Literal["pass", "fail", "needs_review"]

logger = logging.getLogger("***REMOVED***.acceptance")


def run_acceptance_check(acceptance_check: dict[str, Any]) -> AcceptanceResult:
    """Dispatch to the appropriate checker based on `acceptance_check.type`.

    Returns `"fail"` for unknown types so that bugs are noisy rather than
    silently passing.
    """
    check_type = (acceptance_check.get("type") or "").strip().lower()

    if check_type in {"auto", "none", ""}:
        return "pass"
    if check_type == "command":
        return _check_command(acceptance_check)
    if check_type == "file_exists":
        return _check_file_exists(acceptance_check)
    if check_type == "manual":
        return "needs_review"

    logger.warning("unknown acceptance_check type %r — treating as fail", check_type)
    return "fail"


# ── command checker ────────────────────────────────────────────────────────


def _check_command(cfg: dict[str, Any]) -> AcceptanceResult:
    """Execute `command` (list[str]) and compare exit code against `expected_exit_code`.

    Config shape:
        {
            "type": "command",
            "command": ["pytest", "-q"],
            "expected_exit_code": 0,       // optional, default 0
            "cwd": "/path/to/workspace",   // optional
            "timeout_seconds": 120         // optional, default 120
        }
    """
    cmd = cfg.get("command")
    if not cmd or not isinstance(cmd, list):
        logger.error("command acceptance_check missing `command` list")
        return "fail"

    expected_exit_code = cfg.get("expected_exit_code", 0)
    cwd = cfg.get("cwd") or None
    timeout = cfg.get("timeout_seconds", 120)

    try:
        result = subprocess.run(
            cmd,
            cwd=cwd,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        logger.warning("acceptance command timed out after %ss: %s", timeout, cmd)
        return "fail"
    except FileNotFoundError:
        logger.warning("acceptance command not found: %s", cmd[0])
        return "fail"
    except Exception:
        logger.exception("acceptance command execution failed")
        return "fail"

    if result.returncode != expected_exit_code:
        logger.info(
            "acceptance command exit_code=%s (expected %s) — stderr: %s",
            result.returncode,
            expected_exit_code,
            (result.stderr or "")[:500],
        )
        return "fail"

    return "pass"


# ── file_exists checker ────────────────────────────────────────────────────


def _check_file_exists(cfg: dict[str, Any]) -> AcceptanceResult:
    """Check that one or more file paths exist.

    Config shape:
        {
            "type": "file_exists",
            "paths": ["results/output.json", "artifacts/*.patch"],  // list[str]
            "mode": "all" | "any"                                  // optional, default "all"
        }
    """
    paths = cfg.get("paths")
    if not paths or not isinstance(paths, list):
        logger.error("file_exists acceptance_check missing `paths` list")
        return "fail"

    mode = cfg.get("mode", "all")

    results: list[bool] = []
    for pattern in paths:
        matches = glob_mod.glob(pattern, recursive=True)
        found = len(matches) > 0
        results.append(found)
        if not found:
            logger.info("acceptance file_exists path not found: %s", pattern)

    if mode == "any":
        return "pass" if any(results) else "fail"
    # "all" (default)
    return "pass" if all(results) else "fail"
