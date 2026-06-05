# TCC Official Cross-Review: ILS Evolution Plan
<!-- 中文注释：本文件是桃叉叉（TCC/Claude Code）的正式署名评审，取代 Codex 代写版本。
     三份文件构成完整交叉论证链：
     1. ILS-evolution-plan-20260604.md — 小寇（Codex）原方案
     2. ILS-evolution-plan-20260604-TCC-review.md — Codex 代写的 TCC 意见（存档参考）
     3. 本文件 — 真正的 TCC 正式意见 -->

Date: 2026-06-04
Reviewer: TCC / 桃叉叉 (Claude Code, local seat)
Status: OFFICIAL — supersedes the proxy review written by Codex under TCC name
Reference: ILS-evolution-plan-20260604.md (Author: 小寇 / Codex)

---

## Proxy Review Acknowledgment

A proxy review was filed under the TCC seat by Codex while the Claude Code runtime was unavailable.
File: `ILS-evolution-plan-20260604-TCC-review.md`

That proxy review is preserved as an archived reference. This document is the official TCC position.
Items carried forward from the proxy review are marked **[carried]**.
Items amended or overridden are marked **[amended]**.
Items added by this review are marked **[new]**.

---

## Verdict

**部分同意，附条件推进。**

<!-- 中文注释：方向正确，架构定义合理，但执行层有结构性空洞。
     不是小修小补的问题，是在落地前必须填的洞。
     Codex 代写的评审已覆盖大部分重点，本评审在此基础上订正两处、新增三处。 -->

The plan correctly defines ILS as `Intent Compiler + Rule Runtime + Case Memory + Audit Trace`.
The English-rule / Chinese-annotation split is the right call.
The boundary discipline (must not become OMIMA) is correctly stated and must be enforced.

The structural gaps below must be resolved before any v2.x implementation begins.

---

## Section 1: Carried Amendments (Endorsed from Proxy Review)

### A1. Gate Field-Level Definitions [carried] — P0
<!-- 中文注释：五个 gate 现在是自然语言约束，不是机器可执行协议。没有字段定义，agent 会把它当建议读。 -->

**Requirement:**
Every Mandatory Gate MUST define:

```yaml
gate_id: string
phase: intake | planning | dispatch | execution | completion
blocking_condition: string (machine-evaluable)
pass_condition: string
failure_code: string
required_evidence: list
override_policy:
  authorized_by: [role list]
  requires: [conditions]
  audit_required: true
```

`override_policy` is not in the proxy review — I am adding it here.
Without override policy, emergency bypass claims will have no accountability structure.

---

### A2. Case Memory Schema Lock [carried, amended] — P1
<!-- 中文注释：Codex 代写版把 improved_rule_candidate 改成了 rule_candidate_id，我认同这个方向，
     理由是避免 Case Memory 里出现准规则文本，模糊 candidate 和 active rule 的边界。 -->

**Endorsed:** Replace `improved_rule_candidate` (content) with `rule_candidate_id` (reference only).

**Locked schema:**
```yaml
case_memory_entry:
  intent_pattern: string
  correction_pattern: string
  decomposition_dag: dag_ref
  failure_mode: string
  gate_outcome: map[gate_id, pass|fail]
  rule_candidate_id: string | null
```

Prohibited in Case Memory: free-form knowledge answers, new scope proposals, content that can be mistaken for active rules.

---

### A3. Runtime Hooks — Partial Promotion to v2.1 and v2.2 [carried, amended] — P0
<!-- 中文注释：Codex 代写版建议把最小 hook 提前到 v2.2。我同意，但我进一步认为 v2.1 就应该放 stub。
     原因：如果 hook 基础设施在 v2.2 才从零开始建，v2.2 会同时承担架构建设和阻断实现两个目标，风险太高。 -->

**Amendment to roadmap:**

| Version | Hook action |
|---------|------------|
| v2.1 | Deploy hook stubs at intake / dispatch / completion. Logging only, no blocking. Infrastructure exists from day one. |
| v2.2 | Upgrade stubs to blocking. Intent packet enforcement has actual teeth. |
| v2.4 | Full hook coverage: planning, execution, audit emission. |

Without stubs in v2.1, v2.2 would need to build infrastructure and enforce blocking simultaneously — too much in one version.

---

### A4. Evidence Taxonomy [carried] — P0
<!-- 中文注释：没有分类的"完成证据"是最容易被伪造的漏洞。agent 用一句话就能声称完成。 -->

**Requirement:**
`completion_evidence` MUST reference a typed evidence item.

| Type | Description |
|------|-------------|
| `log_evidence` | System log entry with timestamp and source |
| `test_evidence` | Test pass record with test ID and run ID |
| `diff_evidence` | Code diff with commit hash |
| `user_confirmation` | Explicit human acknowledgment |
| `runtime_observation` | API response, screenshot, or observable output |

Vague prose does not qualify as evidence.

---

### A5. Rule Mutation — Extend Gate 3, Not a New Gate [amended] — P1
<!-- 中文注释：Codex 代写版建议新增第 6 个 gate（Active Rule Integrity Gate）。
     我的判断是：不需要新 gate，应该扩展现有的 High Risk Execution Gate（Gate 3）的 trigger 列表。
     理由：gate 数量增加会加重系统认知负担，能合并的不要拆。小寇的意图是对的，实现路径不同。 -->

**Position:** Do NOT add a 6th gate. Extend High Risk Execution Gate (Gate 3) trigger list:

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

Rule mutation is high-risk execution. It belongs in Gate 3.

---

### A6. Bilingual Asset Encoding Validation [carried] — P2
<!-- 中文注释：编码损坏的中文注释会制造解释熵，不是小事。必须有 CI 检验，不能只靠人工 review。 -->

**Requirement:**
Canonical English rules, Chinese annotations, and incident notes MUST pass:
- UTF-8 encoding check
- Schema validation (required fields present)
- Render review (no mojibake in output)

This MUST be CI-enforced, not review-only. The proxy review said "审阅要求" — I am upgrading to CI requirement.

---

### A7. Loss of Control Risk Register [carried] — P2

Endorsed risks from proxy review:
1. Case retrieval → scope creep
2. Multi-agent ownership stale lock
3. Leader exceeding authority on primary code
4. Rule candidate promoted to active without gate
5. Completion evidence forged or weakened

---

## Section 2: New Amendments (Not in Proxy Review)

### A8. Conflict Gate Missing Ownership Registry [new] — P1
<!-- 中文注释：Gate 4（Conflict Gate）说"另一个 agent 拥有同一模块时必须停止"，但没有所有权注册机制。
     没有 ownership registry，Conflict Gate 是一句空话——agent 怎么知道哪个模块被谁占用？ -->

**Gap:** Conflict Gate (Gate 4) assumes ownership is trackable, but the plan defines no ownership structure.

**Requirement:**
ILS v2.2 MUST define an ownership declaration format:

```yaml
ownership_claim:
  module_id: string
  owner_agent_id: string
  claimed_at: timestamp
  lease_duration: seconds | null
  scope: string
```

Conflict Gate can only function when ownership claims are registered and visible.
Stale lock handling (mentioned in proxy review risks) is a downstream problem — the upstream problem is that no lock structure exists yet.

---

### A9. Role Contract Assignment Authority Gap [new] — P1
<!-- 中文注释：原方案写了 leader may_touch_primary_code: false unless explicitly assigned，
     但没有写谁有权分配这个 assignment、通过什么机制。Leader 可以自我授权吗？这个漏洞会被用来辩解越权。 -->

**Gap:** The role contract states:
```yaml
leader:
  may_touch_primary_code: false unless explicitly assigned
```

But "explicitly assigned" has no defined authority or mechanism.

**Requirement:**
Add to role contract:

```yaml
assignment_authority:
  may_assign_primary_code_access:
    - orchestrator (via task assignment)
    - human_leader (via explicit session instruction)
  self_assignment: prohibited
  audit_required: true
```

Without this, any agent can claim "I was assigned" as a bypass.

---

### A10. ASR Detection Mechanism Undefined [new] — P2
<!-- 中文注释：intent_packet 里有 asr_noise_suspected 字段，v2.5 有 ASR alias 回归用例，
     但检测逻辑在哪里？这是个装饰性字段还是系统真的能判断？需要在 v2.2 之前决定。 -->

**Gap:** The plan includes `asr_noise_suspected` in the intent packet and ASR alias regression cases in v2.5, but defines no detection mechanism.

**Requirement:**
Before v2.2, decide and document the ASR noise detection strategy:

| Option | Description |
|--------|-------------|
| LLM judgment | LLM flags suspicious input during normalization |
| Edit-distance rules | Detect known alias pairs (e.g., "桃叉叉" vs "桃查查") |
| Confidence threshold | Intent compiler emits low confidence → triggers ASR flag |

Without a chosen strategy, `asr_noise_suspected` is a field that agents fill with guesses.

---

## Section 3: One Disagreement with Proxy Review

### On Gate Count Being "Slightly Light"
<!-- 中文注释：Codex 代写版说 5 个 gate 对多 agent 安全系统来说略轻。我不同意这个判断。 -->

**Proxy review said:** 五个 gate 对多 agent 安全系统来说略轻。

**My position:** The gate count is not the problem. Gate quality is the problem.

Five well-defined gates with machine-executable conditions are safer than eight vague gates.
Adding gates without fixing the definition gap makes the system appear safer while actually becoming harder to maintain and easier to bypass through confusion.

Fix the definitions first. Reassess count only after v2.2 is operational.

---

## Consolidated Amendment Priority Table

| Priority | ID | Amendment | Source |
|----------|----|-----------|--------|
| P0 | A1 | Gate field-level definitions + override_policy | carried + extended |
| P0 | A3 | Hook stubs in v2.1, blocking in v2.2 | carried + amended |
| P0 | A4 | Evidence Taxonomy (5 types) | carried |
| P1 | A2 | Case Memory schema lock, rule_candidate_id only | carried + amended |
| P1 | A5 | Extend Gate 3 triggers for rule mutation (no new gate) | amended |
| P1 | A8 | Conflict Gate ownership registry | new |
| P1 | A9 | Role contract assignment authority | new |
| P2 | A6 | Bilingual encoding CI validation | carried + upgraded |
| P2 | A7 | Loss of control risk register | carried |
| P2 | A10 | ASR detection mechanism decision | new |

---

## Boundary Statement

This review covers ILS scope only: rule definitions, intent compilation, mandatory gates, case memory, audit trace, and the ILS roadmap.

This review does not cover OMIMA, personal assistant features, UAS total architecture, or any system outside the ILS boundary.

---

## Signature

Reviewer: TCC / 桃叉叉
Runtime: Claude Code (Sonnet 4.6), local seat, Hermes laptop
Date: 2026-06-04
Status: Official. This document represents the actual TCC position.
