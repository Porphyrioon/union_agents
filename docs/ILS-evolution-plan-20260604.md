# Iron Law System Evolution Plan

Version: 0.1
Date: 2026-06-04
Author: Xiao Kou / Codex
Scope: ILS only. This plan must not expand upward into OMIMA.

## Executive Summary

The Iron Law System must evolve from a high-entropy Chinese working-method document into a low-entropy protocol layer for UAS agents.

Canonical rules SHOULD be written in English. Chinese SHOULD be used only for annotations, rationale, local examples, incident reviews, and user-facing explanations.

The goal is not to build a broader personal assistant or operating system. The goal is to make UAS task intake, intent correction, decomposition, dispatch, execution gating, and completion reporting stable, auditable, and testable.

## Problem Statement

Current ILS expression is too close to natural-language guidance. This creates three operational risks:

1. Rule ambiguity: agents may interpret the same Chinese instruction differently.
2. Scope drift: a high-entropy request can be expanded into unrelated system work.
3. Failure invisibility: when an agent misunderstands intent, the system may only notice after task failure.

The key issue is not that Chinese is bad. The key issue is that Chinese is not suitable as the executable rule substrate for a multi-agent safety protocol.

## External Research Notes

The following GitHub projects were reviewed for mechanisms relevant to ILS. Only mechanisms inside the ILS boundary are considered.

### OpenHuman

Source: https://github.com/tinyhumansai/openhuman

OpenHuman emphasizes local memory, managed services where needed, typed tool integrations, a Memory Tree, and background context gathering.

ILS lesson:

- Borrow structured context trees.
- Borrow typed tool boundaries.
- Reject full personal assistant scope expansion.
- Do not turn ILS into daily-life automation.

### Khoj

Source: https://github.com/khoj-ai/khoj

Khoj positions itself as a self-hostable AI second brain with local or online knowledge, semantic search, custom agents, automations, and research flows.

ILS lesson:

- Borrow semantic retrieval over prior cases.
- Use retrieval for "request -> decomposition -> result" patterns, not for ordinary answer generation.
- Keep ILS as reverse-RAG / case decomposition memory, not a knowledge QA product.

### Letta / MemGPT

Source: https://github.com/letta-ai/letta

Letta focuses on stateful agents with advanced memory, learning, and self-improvement.

ILS lesson:

- Borrow explicit memory blocks and agent-state boundaries.
- Allow agents to write candidate lessons.
- Do not allow agents to directly mutate active rules.

### Open Interpreter

Source: https://github.com/OpenInterpreter/open-interpreter

Open Interpreter provides a natural-language computer interface and includes explicit approval before code execution in normal workflows.

ILS lesson:

- Borrow execution approval gates.
- Use hard gates for high-risk operations.
- Reject unrestricted computer-control behavior inside ILS.

### AutoGPT Classic

Source: https://github.com/Significant-Gravitas/AutoGPT/blob/master/classic/README.md

AutoGPT Classic is useful as a reference for autonomous task loops, but it is marked as an experimental classic line rather than the current production direction.

ILS lesson:

- Borrow goal decomposition and feedback loop concepts.
- Reject open-ended autonomy as the default.
- ILS should prefer bounded DAG execution over free-running agent loops.

### SuperAGI

Source: https://github.com/TransformerOptimus/SuperAGI

SuperAGI is a developer-first autonomous agent framework with agent management, tools, and execution infrastructure.

ILS lesson:

- Borrow role clarity, tool registry concepts, and operational traceability.
- Reject platform expansion. ILS is a protocol and guard layer, not a full agent product.

### OpenManus

Source: https://github.com/FoundationAgents/OpenManus/blob/main/README.md

OpenManus is relevant as an open agentic framework reference for multi-step agent workflows.

ILS lesson:

- Borrow plan-execute-observe patterns.
- Reject broad general-agent ambition.
- Use patterns only where they improve ILS decomposition and verification.

## Target Architecture

ILS should become:

Iron Law System = Intent Compiler + Rule Runtime + Case Memory + Audit Trace

### 1. Intent Compiler

Every user request MUST be normalized before planning or dispatch.

Required output:

```yaml
intent_packet:
  raw_input:
  normalized_intent:
  target_object:
  intent_type:
  scope_boundary:
  non_goals:
  ambiguity_points:
  asr_noise_suspected:
  confidence:
  required_confirmation:
```

Chinese annotation:

用户输入不能直接变成任务。必须先被编译成低熵意图包，尤其要处理语音识别错误、别名、对象漂移和范围上延。

### 2. Rule Runtime

Rules MUST be machine-readable, versioned, and testable.

Example:

```yaml
id: ILS-R001
name: Confirm Target Object
level: mandatory
phase: intake
rule: >
  The agent MUST identify the concrete target object before planning or execution.
comment_zh: >
  Agent 必须先锁定用户到底指的是哪个对象，不能靠语感猜。
failure_mode: target_drift
requires_user_confirmation: conditional
```

### 3. Case Memory

ILS memory MUST store decomposition experience, not static knowledge.

Canonical shape:

```yaml
case_memory_entry:
  intent_pattern: string
  correction_pattern: string
  decomposition_dag: dag_ref
  failure_mode: string
  gate_outcome: map[gate_id, pass|fail]
  rule_candidate_id: string | null
```

Chinese annotation:

这就是 UAS 内部曾称为 reverse-RAG 的成熟形态。它检索的是“类似需求怎么拆”，不是“这个问题答案是什么”。

Case Memory MUST NOT store free-form knowledge answers, new scope proposals, or text that can be mistaken for an active rule.

### 4. Audit Trace

Every ILS lifecycle decision SHOULD leave evidence:

- intake normalization
- ambiguity resolution
- scope boundary lock
- task DAG
- decision gate result
- execution risk class
- completion evidence
- memory update decision

## Mandatory Gates

ILS should stay small. Only a few gates should be hard gates:

1. Target Object Gate

The agent MUST stop if the target object is unclear.

2. Scope Boundary Gate

The agent MUST stop if the requested work expands beyond the locked scope.

3. High Risk Execution Gate

The agent MUST stop before high-risk execution.

Triggers:

```yaml
gate_id: ILS-G003
name: High Risk Execution Gate
triggers:
  - modify credentials or permissions
  - modify production data or service routing
  - modify or delete active rules
  - promote rule_candidate to active_rule
  - demote or ***REMOVED*** active_rule
  - delete rule_candidate with no successor
```

4. Conflict Gate

The agent MUST stop if another agent owns the same active module or task boundary.

5. Completion Evidence Gate

The agent MUST NOT report completion without evidence.

Every Mandatory Gate MUST define:

```yaml
gate_id: string
phase: intake | planning | dispatch | execution | completion
blocking_condition: string
pass_condition: string
failure_code: string
required_evidence: list
override_policy:
  authorized_by: [role list]
  requires: [conditions]
  audit_required: true
```

Chinese annotation:

Gate 数量不是核心问题。五个定义清楚、机器可执行的 gate，比八个模糊 gate 更安全。

## Ownership Registry

Conflict Gate can only work if ownership is registered and visible.

```yaml
ownership_claim:
  module_id: string
  owner_agent_id: string
  claimed_at: timestamp
  lease_duration: seconds | null
  scope: string
```

Chinese annotation:

没有 ownership registry，Conflict Gate 就只能靠 Agent 自觉，无法系统性判断冲突。

## Multi-Agent Role Contract

Leader is not the same as primary code owner.

```yaml
role_contract:
  leader:
    may_assign: true
    may_review: true
    may_integrate_plan: true
    may_touch_primary_code: false unless explicitly assigned
  contributor:
    must_report_evidence: true
    must_not_expand_scope: true
    must_not_modify_active_rules: true
  assignment_authority:
    may_assign_primary_code_access:
      - orchestrator via task assignment
      - human_leader via explicit session instruction
    self_assignment: prohibited
    audit_required: true
```

Chinese annotation:

这条是为了把“带队推进”和“抢主代码席位”分开，避免 Leader 身份造成工作区冲突。

## Evidence Taxonomy

Completion evidence MUST reference typed evidence. Vague prose does not qualify as completion evidence.

| Type | Description |
|------|-------------|
| `log_evidence` | System log entry with timestamp and source |
| `test_evidence` | Test pass record with test ID and run ID |
| `diff_evidence` | Code diff with commit hash |
| `user_confirmation` | Explicit human acknowledgment |
| `runtime_observation` | API response, screenshot, or observable output |

## ASR Noise Detection

The `asr_noise_suspected` field MUST use a documented strategy before v2.2 blocking begins.

Candidate strategies:

| Option | Description |
|--------|-------------|
| LLM judgment | LLM flags suspicious input during normalization |
| Edit-distance rules | Detect known alias pairs, such as Tao Zhazha vs Tao Chacha |
| Confidence threshold | Intent compiler emits low confidence and triggers ASR flag |

## Roadmap

### ILS v2.1: Language Entropy Reduction

- Convert canonical rules to English.
- Keep Chinese only as annotations.
- Assign stable rule IDs.
- Separate rule text from rationale and examples.
- Deploy hook stubs at intake, dispatch, and completion. Logging only, no blocking.

### ILS v2.2: Intent Packet Enforcement

- Require `intent_packet` at task intake.
- Block dispatch when `target_object`, `scope_boundary`, or `non_goals` are missing.
- Add ASR-noise detection for speech-input cases.
- Upgrade intake, dispatch, and completion hook stubs to blocking mode.
- Define ownership claim registry and assignment authority.

### ILS v2.3: Case Memory

- Store successful and failed decomposition cases.
- Add retrieval over similar intent-correction cases.
- Keep candidate lessons separate from active rules.

### ILS v2.4: Runtime Hooks

- Run full ILS checks at intake, planning, dispatch, execution, and completion.
- Emit audit events for each gate.
- Add lightweight CLI or API inspection for ILS traces.

### ILS v2.5: Regression Evaluation

- Build a small test set from real UAS failures.
- Include ASR alias errors such as "Tao Zhazha" vs "Tao Chacha".
- Include API-as-identity confusion cases.
- Include unclear plugin-discovery tasks.
- Run regression checks before active-rule upgrades.

## Non-Goals

ILS MUST NOT:

- become OMIMA;
- become a personal life assistant;
- become a generic RAG product;
- allow agents to freely rewrite active safety rules;
- expand task scope merely because retrieved cases contain adjacent ideas.

## Immediate Implementation Plan

1. Create `iron_law/rules/*.yaml` as the canonical rule registry.
2. Migrate existing Chinese iron-law text into `comment_zh` and `rationale_zh`.
3. Create an `intent_packet` schema and require it at task creation.
4. Add ILS lifecycle hooks to task intake and completion first.
5. Add case memory only after rule IDs and intent packets are stable.
6. Add regression cases from known UAS incidents.

## TCC Cross-Review Placeholder

TCC should review this document and publish a signed opinion covering:

1. Whether the English-rule / Chinese-annotation split is sufficient.
2. Whether the scope is correctly limited to ILS and does not expand into OMIMA.
3. Whether the mandatory gates are too heavy or too light for UAS.
4. Whether the roadmap order is implementable.
5. Any missing failure modes or safety risks.

## Published Cross-Review

TCC / Tao Chacha published an official signed cross-review opinion:

- Official file: `D:\UnionAgents\docs\ILS-evolution-plan-20260604-TCC-v2-official.md`
- Verdict: partially agree, conditionally proceed
- Status: official TCC position, supersedes the proxy review written by Codex under the TCC name.

The archived proxy review remains at:

- Proxy archive: `D:\UnionAgents\docs\ILS-evolution-plan-20260604-TCC-review.md`

The official review recommends field-level gate definitions, extending Gate 3 instead of adding a sixth gate, locking Case Memory schema, deploying v2.1 hook stubs, adding an Evidence Taxonomy, defining an ownership registry, defining role assignment authority, enforcing bilingual encoding validation, and documenting the ASR detection strategy.
