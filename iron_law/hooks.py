"""ILS lifecycle hooks - v2.1 stubs (logging only, no blocking)."""
import logging
from typing import Any

_log = logging.getLogger("ils.hooks")


def on_intake(intent_packet: dict[str, Any]) -> None:
    """Called when a task enters the ILS intake pipeline."""
    # 接入阶段钩子：记录任务进入 ILS 管道的日志
    _log.info("[ILS-HOOK intake] task_id=%s intent=%s",
              intent_packet.get("task_id"), intent_packet.get("normalized_intent"))


def on_dispatch(task_id: str, agent_id: str, required_caps: dict) -> None:
    """Called when a task is dispatched to an agent."""
    # 派发阶段钩子：记录任务分配给哪个 agent
    _log.info("[ILS-HOOK dispatch] task_id=%s agent=%s caps=%s",
              task_id, agent_id, required_caps)


def on_completion(task_id: str, evidence: dict[str, Any], result: str) -> None:
    """Called when a task reports completion."""
    # 完成阶段钩子：记录任务完成和证据类型
    _log.info("[ILS-HOOK completion] task_id=%s result=%s evidence_types=%s",
              task_id, result, list(evidence.keys()))
