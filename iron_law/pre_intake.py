"""
Iron Law — Pre-Intake Enrichment Engine (ILS v3.0)

架构位移：铁律从「任务后置检查」变为「需求前置增强」。

旧： User → Hermes(解释) → Task → ILS Gate → Queue
新： User → ILS Pre-Intake(增强) → Hermes(带着铁律上下文解释) → Task → Queue

核心原则：
- 管道永不断：pre_intake 只增强，不阻断
- 用户原文即向量：RAG 检索用用户原话，不用 Hermes 的翻译
- 歧义不猜测：发现歧义 → 标记 → 让 Hermes 向用户确认
"""
from __future__ import annotations

import json
import logging
import os
import re
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

logger = logging.getLogger("iron_law.pre_intake")

RAG_BASE_URL = os.environ.get("RAG_BASE_URL", "http://***REMOVED***:8010")
DEFAULT_TOP_K = int(os.environ.get("ILS_DEFAULT_TOP_K", "5"))
MIN_SIMILARITY = float(os.environ.get("ILS_MIN_SIMILARITY", "0.3"))

# ── 歧义检测模式 ─────────────────────────────────────────────────────

# 中文指代词：这些词出现时，Hermes 可能猜错目标
_VAGUE_PRONOUNS_ZH = re.compile(
    r"(那个|这个|它|他|她|那里|这里|上次|之前|刚才|前几天|"
    r"那个服务|那个文件|那个端口|那个配置|那个脚本|那个项目)"
)

# 英文指代词
_VAGUE_PRONOUNS_EN = re.compile(
    r"\b(it|that|this|those|these|there|the service|the file|"
    r"the port|the config|the script|last time|before)\b",
    re.IGNORECASE,
)

# 可能引起歧义的模式：缺少明确目标
_NO_TARGET_PATTERNS = [
    (re.compile(r"^(帮我看|帮我查|帮我改|帮我修|帮我弄|帮我搞|帮我把|帮我装|帮我配)"), "缺少操作目标"),
    (re.compile(r"^(看一下|查一下|改一下|修一下|弄一下)"), "缺少操作目标"),
    (re.compile(r"^(怎么样|好不好|行不行|可不可以)$"), "无上下文评价"),
]

# 高风险操作关键词
_HIGH_RISK_KEYWORDS = re.compile(
    r"(删|删除|rm|drop|truncate|format|格式化|"
    r"改端口|换端口|关服务|停服务|kill|重启|"
    r"改密码|重置|清空|wipe|purge|"
    r"改权限|chmod 777|chown)",
    re.IGNORECASE,
)

# 可能需要拆分的复合需求连接词
_COMPOUND_CONNECTORS = re.compile(
    r"(然后|接着|并且|同时|另外|还有|此外|再加上|顺便|以及|完成.*再)",
)


@dataclass
class AmbiguityFlag:
    """一个被检测到的歧义点。"""
    type: str  # "vague_reference" | "missing_target" | "compound_request" | "high_risk"
    span: str  # 匹配到的原文片段
    suggestion: str  # 建议 Hermes 如何向用户澄清


@dataclass
class SimilarCase:
    """从 RAG 召回的相似历史案例。"""
    case_id: str
    title: str
    similarity: float
    outcome: str  # "done" | "failed" | "cancelled"
    key_lesson: str  # 从案例中提取的关键教训


@dataclass
class EnrichmentPacket:
    """ILS 需求前置增强的完整输出。

    这个 packet 会被注入到 Hermes 的系统提示中，
    Hermes 看到它后就知道需要注意什么。
    """
    # 原始输入
    raw_text: str
    user_id: str
    enriched_at: str

    # RAG 召回：用户历史上说过类似的话时，发生了什么
    similar_cases: list[dict[str, Any]] = field(default_factory=list)

    # 历史失败教训
    prior_failures: list[str] = field(default_factory=list)

    # 歧义检测
    ambiguity_flags: list[dict[str, str]] = field(default_factory=list)

    # 风险评估
    risk_level: str = "low"  # "low" | "medium" | "high"
    risk_reasons: list[str] = field(default_factory=list)

    # 复杂度警告
    is_compound: bool = False
    compound_parts: list[str] = field(default_factory=list)

    # 总结：给 Hermes 的自然语言提示
    hermes_guidance: str = ""

    # 元数据
    project: str = "omima"
    processing_ms: float = 0.0


# ── 歧义检测 ─────────────────────────────────────────────────────────

def _detect_ambiguity(raw_text: str) -> list[AmbiguityFlag]:
    """检测原始输入中的潜在歧义点。"""
    flags: list[AmbiguityFlag] = []

    # 1. 指代词检测
    zh_matches = _VAGUE_PRONOUNS_ZH.findall(raw_text)
    if zh_matches:
        flags.append(AmbiguityFlag(
            type="vague_reference",
            span=", ".join(zh_matches),
            suggestion=f"文本中含指代词 '{zh_matches[0]}'，建议确认具体指代对象。"
                       f"可列出候选：最近改过的文件/服务/端口。",
        ))

    en_matches = _VAGUE_PRONOUNS_EN.findall(raw_text)
    if en_matches and not zh_matches:
        flags.append(AmbiguityFlag(
            type="vague_reference",
            span=", ".join(en_matches[:3]),
            suggestion=f"含英文指代词 '{en_matches[0]}'，建议确认具体对象。",
        ))

    # 2. 缺少操作目标
    for pattern, reason in _NO_TARGET_PATTERNS:
        if pattern.match(raw_text.strip()):
            if len(raw_text.strip()) < 15:
                flags.append(AmbiguityFlag(
                    type="missing_target",
                    span=raw_text.strip()[:50],
                    suggestion=f"{reason}。建议询问操作的具体目标（文件/服务/端口/项目）。",
                ))
            break

    # 3. 复合需求检测
    compound_matches = _COMPOUND_CONNECTORS.findall(raw_text)
    if len(compound_matches) >= 2:
        flags.append(AmbiguityFlag(
            type="compound_request",
            span=", ".join(compound_matches),
            suggestion=f"含 {len(compound_matches)} 个串联连接词，可能是多步骤复合需求。"
                       f"建议拆分为独立子任务，逐个确认后执行。",
        ))

    # 4. 高风险操作
    risk_matches = _HIGH_RISK_KEYWORDS.findall(raw_text)
    if risk_matches:
        flags.append(AmbiguityFlag(
            type="high_risk",
            span=", ".join(risk_matches[:5]),
            suggestion=f"含高风险操作词 '{risk_matches[0]}'。"
                       f"建议执行前确认范围、先备份、输出 dry-run 计划。",
        ))

    return flags


# ── RAG 召回 ──────────────────────────────────────────────────────────

def _search_similar_cases(raw_text: str, top_k: int = DEFAULT_TOP_K) -> list[dict[str, Any]]:
    """用用户原文搜索相似案例。关键：用原话，不用翻译。"""
    payload = json.dumps({
        "query": raw_text,
        "top_k": top_k,
        "min_similarity": MIN_SIMILARITY,
    }).encode()
    req = urllib.request.Request(
        f"{RAG_BASE_URL}/cases/search",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read())
            return [
                {
                    "case_id": r["case"].get("case_id", ""),
                    "title": r["case"].get("title", ""),
                    "similarity": round(r.get("similarity", 0), 3),
                    "category": r["case"].get("category", ""),
                    "summary": _extract_lesson(r["case"]),
                }
                for r in data.get("results", [])
            ]
    except Exception as exc:
        logger.warning("Pre-intake RAG search failed: %s", exc)
        return []


def _extract_lesson(case: dict[str, Any]) -> str:
    """从案例中提取关键教训。"""
    content = case.get("content", {})
    parts = []
    if content.get("what_worked"):
        parts.append(f"✓ {str(content['what_worked'])[:120]}")
    acceptance = content.get("acceptance_result", "")
    if acceptance == "fail":
        parts.append("✗ 验收失败")
    goal = content.get("goal", "")
    if goal and len(goal) < 100:
        parts.append(f"目标: {goal}")
    return " | ".join(parts) if parts else case.get("title", "")


# ── 风险评估 ──────────────────────────────────────────────────────────

def _assess_risk(
    raw_text: str,
    similar_cases: list[dict[str, Any]],
    ambiguity_flags: list[AmbiguityFlag],
) -> tuple[str, list[str]]:
    """综合评估风险等级。"""
    reasons: list[str] = []
    score = 0

    # 高风险关键词
    if _HIGH_RISK_KEYWORDS.search(raw_text):
        score += 3
        reasons.append("含高风险操作关键词")

    # 历史失败案例多
    failed_cases = [c for c in similar_cases if "失败" in c.get("summary", "") or "fail" in c.get("summary", "").lower()]
    if len(failed_cases) >= 2:
        score += 2
        reasons.append(f"有 {len(failed_cases)} 个相似案例曾失败")

    # 歧义多
    vague_count = sum(1 for f in ambiguity_flags if f.type == "vague_reference")
    if vague_count >= 1:
        score += 1
        reasons.append(f"存在 {vague_count} 处指代歧义")

    # 复合需求
    compound_count = sum(1 for f in ambiguity_flags if f.type == "compound_request")
    if compound_count >= 1:
        score += 1
        reasons.append("检测到复合需求，可能需要拆分")

    if score >= 4:
        return "high", reasons
    elif score >= 2:
        return "medium", reasons
    return "low", reasons


# ── 生成 Hermes 引导语 ────────────────────────────────────────────────

def _build_guidance(
    raw_text: str,
    similar_cases: list[dict[str, Any]],
    ambiguity_flags: list[AmbiguityFlag],
    risk_level: str,
    risk_reasons: list[str],
    is_compound: bool,
) -> str:
    """生成给 Hermes 的自然语言引导。Hermes 读到后会据此调整行为。"""
    lines = ["[ILS PRE-INTAKE — 铁律前置增强上下文]"]

    # 1. 相似案例
    if similar_cases:
        lines.append("\n📚 相似历史案例（用户原文匹配）：")
        for i, case in enumerate(similar_cases[:5], 1):
            lines.append(
                f"  {i}. [{case.get('category', 'general')}] {case['title']} "
                f"(相似度 {case['similarity']})"
            )
            if case.get("summary"):
                lines.append(f"     {case['summary'][:150]}")

    # 2. 歧义提醒
    if ambiguity_flags:
        lines.append("\n⚠️ 歧义检测：")
        for flag in ambiguity_flags:
            lines.append(f"  • [{flag.type}] {flag.span}")
            lines.append(f"    → {flag.suggestion}")

    # 3. 风险
    if risk_level != "low":
        lines.append(f"\n🔴 风险等级: {risk_level.upper()}")
        for reason in risk_reasons:
            lines.append(f"  • {reason}")

    # 4. 复合需求
    if is_compound:
        lines.append("\n🔗 检测到复合需求，建议拆分确认后逐个执行。")

    # 5. Hermes 行为指令
    lines.append(f"\n💡 Hermes 行为指引：")
    if ambiguity_flags:
        lines.append("  1. 先向用户确认歧义点，不要猜测")
        lines.append("  2. 列出候选目标让用户选择")
    if risk_level == "high":
        lines.append("  3. 高风险操作：先出 dry-run 计划，用户确认后再执行")
        lines.append("  4. 执行前确认备份状态")
    if similar_cases:
        lines.append("  5. 参考相似案例的教训，主动提醒用户可能的风险")
    if not ambiguity_flags and risk_level == "low":
        lines.append("  • 无歧义、低风险，可直接执行, 但注意边界")

    lines.append("\n[/ILS PRE-INTAKE]")
    lines.append(f"\n---\n用户消息:\n{raw_text}")

    return "\n".join(lines)


# ── 主入口 ────────────────────────────────────────────────────────────

def enrich(raw_text: str, user_id: str = "user", project: str = "omima") -> EnrichmentPacket:
    """
    铁律前置增强主函数。

    在 Hermes 解释用户消息之前调用，用原始文本检索历史、检测歧义、
    评估风险，返回一份增强上下文。这份上下文会被注入到 Hermes 的
    系统提示中，让 Hermes 带着铁律的经验来解释用户意图。

    注意：此函数不阻断任何流程。它只返回增强信息。
    管道永远畅通。
    """
    t0 = datetime.now(timezone.utc)

    # 1. 歧义检测
    ambiguity_flags = _detect_ambiguity(raw_text)

    # 2. RAG 召回（用用户原话）
    similar_cases = _search_similar_cases(raw_text)

    # 3. 风险评估
    risk_level, risk_reasons = _assess_risk(raw_text, similar_cases, ambiguity_flags)

    # 4. 复合需求检测
    compound_parts = _COMPOUND_CONNECTORS.findall(raw_text)
    is_compound = len(compound_parts) >= 2

    # 5. 生成 Hermes 引导语
    guidance = _build_guidance(
        raw_text, similar_cases, ambiguity_flags,
        risk_level, risk_reasons, is_compound,
    )

    elapsed = (datetime.now(timezone.utc) - t0).total_seconds() * 1000

    packet = EnrichmentPacket(
        raw_text=raw_text,
        user_id=user_id,
        enriched_at=datetime.now(timezone.utc).isoformat(),
        similar_cases=similar_cases,
        prior_failures=[],
        ambiguity_flags=[
            {"type": f.type, "span": f.span, "suggestion": f.suggestion}
            for f in ambiguity_flags
        ],
        risk_level=risk_level,
        risk_reasons=risk_reasons,
        is_compound=is_compound,
        compound_parts=list(compound_parts),
        hermes_guidance=guidance,
        project=project,
        processing_ms=elapsed,
    )

    logger.info(
        "pre_intake enriched: risk=%s ambiguities=%d similar=%d compound=%s "
        "in %.1fms",
        risk_level, len(ambiguity_flags), len(similar_cases),
        is_compound, elapsed,
    )

    return packet
