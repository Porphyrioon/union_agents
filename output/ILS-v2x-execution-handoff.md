# ILS v2.x 落地执行 Handoff

> **发件人：** 老三（ILS v2.x 落地 Leader）
> **协作方：** TCC / 桃叉叉，老何 / Hermes
> **状态：** 小寇 20:00 前休息，不参与推进
> **日期：** 2026-06-04
> **范围：** 仅限 ILS，不上延到 OMIMA

---

## 一、团队分工

| 角色 | 人员 | 职责 |
|------|------|------|
| **Leader** | 老三 | DAG 编排、风险登记、决策收敛、final handoff |
| **Schema & Gate 设计** | TCC / 桃叉叉 | Gate schema 字段定义、Gate 3 trigger 扩展、Evidence Taxonomy |
| **Ownership & Role** | 老何 / Hermes | Ownership Registry、Role Assignment Authority、Case Memory schema lock |
| **Runtime & 基础设施** | TCC / 桃叉叉 | ASR noise detection 策略调研、Runtime hooks roadmap 实现 |
| **沙箱测试** | TCC / 桃叉叉 | 如需沙箱测试，由 TCC 安排 |

> **分歧处理：** 遇到分歧先由老三组织 TCC、老何收敛，不升级到小寇。

---

## 二、任务 DAG（可执行落地顺序）

```
Phase A: Schema & Foundation (v2.0)
  ┌─────────────────────────────────────────────┐
  │ A1: Gate Schema 字段级定义                   │ ← TCC
  │ A2: Evidence Taxonomy 定义                   │ ← TCC
  │ A3: Case Memory schema lock                  │ ← 老何
  └──────────────────┬──────────────────────────┘
                     │
                     ▼
Phase B: Ownership & Authority (v2.1)
  ┌─────────────────────────────────────────────┐
  │ B1: Ownership Registry 定义                  │ ← 老何
  │ B2: Role Assignment Authority 实现           │ ← 老何
  │ B3: Runtime hooks — logging stubs            │ ← TCC
  └──────────────────┬──────────────────────────┘
                     │
                     ▼
Phase C: Gate Logic & Trigger (v2.2)
  ┌─────────────────────────────────────────────┐
  │ C1: Gate 3 trigger 扩展（rule mutation 并入  │
  │     High Risk Execution Gate，不新增 Gate 6）│ ← TCC
  │ C2: ASR noise detection 策略决策             │ ← TCC (v2.2 blocking 前必须决定)
  │ C3: Runtime hooks — blocking hooks           │ ← TCC
  └──────────────────┬──────────────────────────┘
                     │
                     ▼
Phase D: Full Runtime (v2.4)
  ┌─────────────────────────────────────────────┐
  │ D1: Runtime hooks — full hooks               │ ← TCC
  │ D2: 沙箱测试（如需，由 TCC 安排）             │ ← TCC
  └─────────────────────────────────────────────┘
```

### 依赖关系

```
A1 ──→ B1 ──→ C1 ──→ D1
A2 ──→ B2 ──→ C2 ──→ D2
A3 ──→ B3 ──→ C3
```

- A1/A2/A3 可并行启动
- B1/B2/B3 依赖 A 系列全部完成
- C1/C2/C3 依赖 B 系列全部完成
- D1/D2 依赖 C 系列全部完成

---

## 三、工作包详细定义

### A1: Gate Schema 字段级定义

**负责人：** TCC / 桃叉叉

**目标：** 定义 Gate 的完整 schema，作为所有 Gate 实例的通用结构。

**字段定义：**

```yaml
gate_schema:
  gate_id:
    type: string
    format: "gate_{n}"  # gate_1, gate_2, gate_3, gate_4, gate_5
    description: "唯一标识 Gate 实例"
    required: true

  phase:
    type: string
    enum: ["论证", "决策", "计划", "实施", "验收"]
    description: "Gate 所属阶段"
    required: true

  blocking_condition:
    type: array
    items:
      type: object
      properties:
        condition_id: { type: string }
        description: { type: string }
        severity: { enum: ["blocking", "warning", "info"] }
        evaluator: { type: string, description: "评估该条件的函数/规则引用" }
    description: "触发 Gate 阻塞的条件列表"
    required: true

  pass_condition:
    type: array
    items:
      type: object
      properties:
        condition_id: { type: string }
        description: { type: string }
        evaluator: { type: string }
        required_evidence_ids: { type: array, items: { type: string } }
    description: "通过 Gate 必须满足的条件列表"
    required: true

  failure_code:
    type: string
    enum: ["BLOCKED_BY_CONDITION", "EVIDENCE_MISSING", "OVERRIDE_REJECTED",
           "RULE_MUTATION_DETECTED", "OWNERSHIP_CONFLICT", "TIMEOUT"]
    description: "Gate 未通过时的标准化失败码"
    required: false  # 仅在 Gate 未通过时填充

  required_evidence:
    type: array
    items:
      type: object
      properties:
        evidence_type: { type: string, description: "引用 Evidence Taxonomy 中的类型" }
        min_count: { type: integer, default: 1 }
        acceptance_criteria: { type: string }
    description: "通过 Gate 所需的证据清单"
    required: true

  override_policy:
    type: object
    properties:
      allowed_roles: { type: array, items: { type: string } }
      required_approvals: { type: integer, default: 2 }
      escalation_path: { type: string }
      max_override_attempts: { type: integer, default: 3 }
    description: "Gate 被 override 的策略规则"
    required: true
```

**验收标准：**
- [ ] Schema 被所有 Gate 实例引用，无重复定义
- [ ] 每个字段有明确的类型、格式、描述
- [ ] override_policy 包含 escalation_path

---

### A2: Evidence Taxonomy

**负责人：** TCC / 桃叉叉

**目标：** 定义完成证据类型和验收口径，供 Gate 的 required_evidence 引用。

**证据类型定义：**

```yaml
evidence_taxonomy:
  - type: "test_report"
    description: "自动化测试报告（单元/集成/E2E）"
    acceptance_criteria: "通过率 >= 95%，无 P0/P1 级失败"
    format: "JSON / JUnit XML"
    required_fields: ["test_suite", "pass_rate", "total_tests", "failed_tests", "coverage_pct"]

  - type: "code_review_approval"
    description: "代码审查通过记录"
    acceptance_criteria: "至少 1 名非作者 reviewer 批准，无 unresolved 评论"
    format: "结构化记录"
    required_fields: ["reviewer_id", "approval_status", "review_timestamp", "comments_link"]

  - type: "architecture_decision_record"
    description: "架构决策记录（ADR）"
    acceptance_criteria: "ADR 格式完整，经架构评审签署"
    format: "Markdown / YAML"
    required_fields: ["title", "status", "context", "decision", "consequences", "signatories"]

  - type: "security_scan_result"
    description: "安全扫描结果"
    acceptance_criteria: "无 Critical/High 漏洞，Medium 以下已登记"
    format: "SARIF / JSON"
    required_fields: ["scanner", "scan_date", "vulnerabilities", "severity_summary"]

  - type: "performance_benchmark"
    description: "性能基准测试结果"
    acceptance_criteria: "P50/P99 延迟不超过基线 10%，吞吐不低于基线 90%"
    format: "JSON / CSV"
    required_fields: ["benchmark_name", "p50_latency", "p99_latency", "throughput", "baseline_ref"]

  - type: "deployment_checklist"
    description: "部署检查清单签署"
    acceptance_criteria: "所有检查项已签署，无未解决项"
    format: "Checklist JSON"
    required_fields: ["checklist_version", "signed_by", "items", "sign_off_timestamp"]

  - type: "ownership_claim"
    description: "所有权声明记录"
    acceptance_criteria: "claim 格式正确，无冲突声明"
    format: "参照 Ownership Registry 定义"
    required_fields: ["claimant", "resource_id", "claim_type", "timestamp"]

  - type: "rule_mutation_audit"
    description: "规则变更审计记录"
    acceptance_criteria: "变更已记录，影响范围已评估，审批链完整"
    format: "Audit Log"
    required_fields: ["rule_id", "before_hash", "after_hash", "changed_by", "approved_by"]
```

**验收标准：**
- [ ] 每种证据类型有明确的 acceptance_criteria
- [ ] required_fields 完整，可被 Gate 校验
- [ ] 与 Gate Schema 的 required_evidence 字段可交叉引用

---

### A3: Case Memory Schema Lock

**负责人：** 老何 / Hermes

**目标：** 锁定 Case Memory 的存储 schema，只存结构化字段，不存普通 RAG 答案。

**Schema 定义：**

```yaml
case_memory_schema:
  version: "2.0"
  lock_level: "strict"  # 禁止 schema drift

  allowed_fields:
    - field: "intent_id"
      type: "uuid"
      description: "意图唯一标识"
      required: true

    - field: "decomposition_id"
      type: "uuid"
      description: "任务分解唯一标识"
      required: true

    - field: "failure_id"
      type: "uuid | null"
      description: "失败记录标识（如有）"
      required: false

    - field: "gate_id"
      type: "string | null"
      description: "关联的 Gate 实例 ID"
      required: false

    - field: "gate_result"
      type: "object | null"
      description: "Gate 执行结果快照"
      schema:
        properties:
          gate_id: { type: "string" }
          passed: { type: "boolean" }
          failure_code: { type: "string" }
          evidence_ids: { type: "array", items: { type: "string" } }
          override_used: { type: "boolean" }
      required: false

    - field: "rule_candidate_id"
      type: "uuid | null"
      description: "规则候选标识（如 Gate 3 触发 rule mutation）"
      required: false

    - field: "created_at"
      type: "datetime"
      required: true

    - field: "updated_at"
      type: "datetime"
      required: true

  forbidden_fields:
    - "raw_rag_answer"
    - "full_conversation_log"
    - "unstructured_llm_output"
    - "embedding_vector"  # 向量存向量库，不存 Case Memory

  constraints:
    - "不允许动态添加字段"
    - "不允许存储超过 10KB 的单个字段值"
    - "不允许存储非结构化文本正文"
```

**验收标准：**
- [ ] Schema lock 已实施，运行时拒绝非允许字段写入
- [ ] 所有历史数据已迁移或标记为 deprecated
- [ ] 禁止字段列表已生效，写入 forbidden_fields 返回 422

---

### B1: Ownership Registry

**负责人：** 老何 / Hermes

**目标：** 定义 ownership_claim 结构，用于 Conflict Gate 的冲突检测。

**Ownership Claim 定义：**

```yaml
ownership_registry:
  claim_schema:
    claim_id:
      type: "uuid"
      required: true
      description: "声明唯一标识"

    claimant:
      type: "string"
      required: true
      description: "声明者身份（agent_id / user_id / role）"

    resource_id:
      type: "string"
      required: true
      description: "被声明所有权的资源标识"

    resource_type:
      type: "string"
      enum: ["module", "function", "file", "config", "rule", "gate_override"]
      required: true
      description: "资源类型"

    claim_type:
      type: "string"
      enum: ["exclusive", "shared_read", "shared_write", "temporary"]
      required: true
      description: "声明类型"

    priority:
      type: "integer"
      default: 0
      description: "优先级（数字越大优先级越高），用于冲突裁决"

    ttl:
      type: "integer | null"
      default: 3600
      description: "声明有效期（秒），null 表示永久"

    metadata:
      type: "object"
      properties:
        reason: { type: "string" }
        session_id: { type: "string" }
        gate_id: { type: "string" }
      required: false

    timestamp:
      type: "datetime"
      required: true

  conflict_resolution:
    strategy: "priority_based"
    rules:
      - "exclusive 与 exclusive 冲突 → 高优先级胜出"
      - "exclusive 与 shared_write 冲突 → exclusive 胜出"
      - "shared_write 与 shared_write 冲突 → 共存"
      - "temporary 与任何类型冲突 → temporary 被覆盖"
      - "同优先级冲突 → 先到先得"
    escalation:
      - "无法自动解决 → 触发 Conflict Gate"
      - "Conflict Gate 输出 → 人工裁决或 override"

  api_endpoints:
    - "POST /ownership/claim — 创建声明"
    - "GET /ownership/claims?resource_id=xxx — 查询声明"
    - "DELETE /ownership/claim/{claim_id} — 释放声明"
    - "GET /ownership/conflicts?resource_id=xxx — 查询冲突"
```

**验收标准：**
- [ ] claim 创建时自动检测冲突
- [ ] 冲突时按 priority_based 策略自动裁决
- [ ] 无法裁决时正确触发 Conflict Gate
- [ ] TTL 过期后自动释放声明

---

### B2: Role Assignment Authority

**负责人：** 老何 / Hermes

**目标：** 明确 primary code access 分配权，禁止 self_assignment。

**策略定义：**

```yaml
role_assignment_authority:
  version: "2.1"

  principles:
    - "任何 Agent 不得 self_assign 自己的角色"
    - "primary code access 只能由 Role Assignment Authority 分配"
    - "角色分配必须记录审计日志"
    - "临时角色必须有明确的 TTL"

  authority_hierarchy:
    - level: 0
      role: "system_admin"
      can_assign: ["leader", "reviewer", "implementer", "ops", "observer"]
      source: "系统初始化配置"

    - level: 1
      role: "leader"
      can_assign: ["reviewer", "implementer", "ops", "observer"]
      source: "session 创建时指定或系统管理员委派"

    - level: 2
      role: "reviewer"
      can_assign: []  # 不能分配任何角色
      source: "leader 分配"

    - level: 3
      role: "implementer"
      can_assign: []  # 不能分配任何角色
      source: "leader 分配"

    - level: 4
      role: "ops"
      can_assign: []  # 不能分配任何角色
      source: "leader 分配"

    - level: 5
      role: "observer"
      can_assign: []  # 不能分配任何角色
      source: "leader 或 system_admin 分配"

  assignment_flow:
    "system_admin 或 leader 发起分配请求
     → 检查目标 Agent 当前角色（不能已有冲突角色）
     → 检查分配者权限（authority_hierarchy）
     → 记录审计日志
     → 更新角色状态
     → 通知目标 Agent"

  forbidden_patterns:
    - "Agent A 将自己分配为 leader"
    - "Agent A 将自己分配为 reviewer"
    - "Agent A 将自己分配为 implementer"
    - "Agent A 将自己分配为 ops"
    - "Agent A 将自己分配为 observer"
    - "reviewer 将其他 Agent 分配为任何角色"
    - "implementer 将其他 Agent 分配为任何角色"

  audit_requirements:
    - "每次角色分配记录：assigner, target, role, timestamp, session_id"
    - "每次角色变更记录：old_role, new_role, reason"
    - "self_assignment 尝试记录为安全事件"
```

**验收标准：**
- [ ] self_assignment 请求被拒绝并记录安全事件
- [ ] 只有 leader 和 system_admin 能分配角色
- [ ] 审计日志完整可追溯
- [ ] 角色变更通知正确送达

---

### C1: Gate 3 Trigger 扩展

**负责人：** TCC / 桃叉叉

**目标：** 将 rule mutation 并入 High Risk Execution Gate（Gate 3），不新增第 6 个 Gate。

**设计：**

```yaml
gate_3_trigger_extension:
  gate_id: "gate_3"
  gate_name: "High Risk Execution Gate"
  
  existing_triggers:
    - "高风险操作（删除、批量修改、生产环境变更）"
    - "跨模块边界操作"
    - "涉及外部系统调用"
  
  new_trigger:
    trigger_id: "rule_mutation"
    description: "检测到规则变更（rule candidate 生成或规则覆盖）"
    detection_method: "运行时 diff 对比 rule hash"
    integration:
      - "rule_candidate_id 写入 Case Memory"
      - "触发 Gate 3 评估"
      - "需要 evidence: rule_mutation_audit"
      - "需要 evidence: ownership_claim（如适用）"
  
  gate_3_evaluation:
    when_rule_mutation:
      - "检查 rule_mutation_audit 证据是否完整"
      - "检查 ownership_claim 是否有冲突"
      - "检查变更影响范围"
      - "输出：通过 / 阻塞（failure_code: RULE_MUTATION_DETECTED）"
  
  decision_rationale:
    - "不新增 Gate 6：rule mutation 本质是高风险执行行为"
    - "复用 Gate 3 的 override_policy 和 escalation_path"
    - "除非团队产出新的正式决策，否则保持 5 Gate 结构"
```

**验收标准：**
- [ ] rule mutation 检测正确触发 Gate 3
- [ ] Gate 3 评估包含 rule_mutation_audit 证据检查
- [ ] 不新增 Gate 6
- [ ] 所有现有 Gate 3 触发条件仍然有效

---

### C2: ASR Noise Detection 策略

**负责人：** TCC / 桃叉叉

**目标：** v2.2 blocking 前必须决定 ASR noise detection 策略。

**待决策项：**

```yaml
asr_noise_detection:
  status: "open_decision"
  deadline: "v2.2 blocking 前"
  
  options:
    - option: "pre_filter"
      description: "在 ASR 输出进入 ILS 前进行噪声过滤"
      pros: ["减少下游处理负担", "可复用现有 ASR 后处理"]
      cons: ["可能过滤掉有效信息", "需要额外模型/规则"]
      effort: "中"
    
    - option: "confidence_threshold"
      description: "设置 ASR 置信度阈值，低于阈值触发 Gate 阻塞"
      pros: ["实现简单", "可配置"]
      cons: ["阈值难以确定", "可能过度阻塞"]
      effort: "低"
    
    - option: "gate_level_detection"
      description: "在 Gate 评估中加入噪声检测步骤"
      pros: ["与现有 Gate 机制一致", "可复用 Evidence Taxonomy"]
      cons: ["增加 Gate 评估复杂度", "延迟反馈"]
      effort: "中"
    
    - option: "hybrid"
      description: "pre_filter + confidence_threshold 组合"
      pros: ["多层防护", "可调优"]
      cons: ["实现复杂度高", "维护成本"]
      effort: "高"
  
  recommendation: "待 TCC 完成调研后决策"
  evaluation_criteria:
    - "误报率 < 5%"
    - "漏报率 < 1%"
    - "延迟增加 < 200ms"
    - "不影响正常 ASR 输出质量"
```

**验收标准：**
- [ ] 策略已选定并文档化
- [ ] 实现计划已制定
- [ ] 与 Gate 机制集成方案已明确

---

### B3 / C3 / D1: Runtime Hooks Roadmap

**负责人：** TCC / 桃叉叉

**目标：** 分阶段实现 Runtime hooks。

```yaml
runtime_hooks_roadmap:
  v2.1: "logging stubs"
    description: "实现 logging hooks 桩，记录关键事件日志"
    deliverables:
      - "Hook 注册机制"
      - "LoggingHook: 记录 Gate 评估日志"
      - "LoggingHook: 记录 Ownership 变更日志"
      - "LoggingHook: 记录 Role 分配日志"
      - "日志格式标准化"
    effort: "2-3 天"
    dependencies: ["A1", "A2", "A3"]

  v2.2: "blocking hooks"
    description: "实现 blocking hooks，在关键路径上提供阻塞能力"
    deliverables:
      - "BlockingHook: Gate 阻塞时暂停执行流"
      - "BlockingHook: Ownership 冲突时阻塞操作"
      - "BlockingHook: Role 权限不足时拒绝操作"
      - "Hook 优先级管理"
      - "Hook 超时机制"
    effort: "3-5 天"
    dependencies: ["B1", "B2", "B3", "C2"]

  v2.4: "full hooks"
    description: "实现完整 hooks 体系，支持自定义 hook 注册"
    deliverables:
      - "Hook 生命周期管理（before/after/around）"
      - "自定义 Hook 注册 API"
      - "Hook 链执行引擎"
      - "Hook 指标收集"
      - "Hook 调试/测试工具"
    effort: "5-7 天"
    dependencies: ["C1", "C3"]
```

**验收标准：**
- [ ] v2.1: logging stubs 覆盖所有关键事件
- [ ] v2.2: blocking hooks 在 Gate/Ownership/Role 路径生效
- [ ] v2.4: 完整 hook 链可扩展，支持自定义

---

## 四、Risk Register

| ID | 风险描述 | 概率 | 影响 | 缓解措施 | 负责人 |
|----|---------|------|------|---------|--------|
| R1 | Gate Schema 字段定义与现有系统不兼容 | 中 | 高 | 先做兼容性分析，必要时加 migration 脚本 | TCC |
| R2 | Ownership Registry 冲突裁决过于复杂 | 中 | 中 | 先实现 priority_based 简化版，复杂场景走 Conflict Gate | 老何 |
| R3 | ASR noise detection 策略选择错误导致误报/漏报 | 中 | 高 | 做 A/B 测试，用 evaluation_criteria 量化评估 | TCC |
| R4 | Runtime hooks 与现有执行流耦合过深 | 低 | 高 | 使用 hook 注册模式，不侵入核心逻辑 | TCC |
| R5 | Case Memory schema lock 导致历史数据丢失 | 低 | 中 | 先做数据迁移计划，保留回滚能力 | 老何 |
| R6 | Rule mutation 并入 Gate 3 后评估逻辑过于复杂 | 中 | 中 | 保持 Gate 3 评估逻辑模块化，rule_mutation 作为独立评估单元 | TCC |
| R7 | 团队分歧无法收敛 | 低 | 高 | 老三组织 TCC、老何收敛，小寇 20:00 后介入 | 老三 |

---

## 五、Open Decisions

| ID | 决策项 | 选项 | 截止时间 | 决策者 |
|----|-------|------|---------|--------|
| D1 | ASR noise detection 策略选择 | pre_filter / confidence_threshold / gate_level / hybrid | v2.2 blocking 前 | TCC（调研后推荐） |
| D2 | Ownership Registry TTL 默认值 | 3600s / 7200s / 86400s / null | B1 实现前 | 老何 |
| D3 | Gate override 最大尝试次数 | 3 / 5 / unlimited | A1 实现前 | TCC + 老三 |
| D4 | Evidence Taxonomy 是否支持自定义扩展 | 严格枚举 / 可扩展 | A2 实现前 | TCC |
| D5 | Runtime hooks 是否支持异步 hook | 同步 / 异步 / 两者 | v2.4 实现前 | TCC |

---

## 六、Implementation Sequence（最终执行顺序）

```
Week 1 (v2.0 Foundation):
  Day 1-2:  A1 (Gate Schema) + A2 (Evidence Taxonomy)  ← TCC 并行
  Day 1-2:  A3 (Case Memory Schema Lock)                ← 老何
  Day 3:    A1/A2/A3 集成验证

Week 2 (v2.1 Ownership & Logging):
  Day 1-2:  B1 (Ownership Registry)                     ← 老何
  Day 2-3:  B2 (Role Assignment Authority)              ← 老何
  Day 3-4:  B3 (Runtime Hooks v2.1 — logging stubs)    ← TCC
  Day 5:    B1/B2/B3 集成验证

Week 3 (v2.2 Gate Logic & Blocking):
  Day 1-2:  C1 (Gate 3 Trigger Extension)               ← TCC
  Day 2:    C2 (ASR Noise Detection 决策 + 实现)        ← TCC
  Day 3-4:  C3 (Runtime Hooks v2.2 — blocking hooks)    ← TCC
  Day 5:    C1/C2/C3 集成验证 + v2.2 blocking 检查

Week 4 (v2.4 Full Runtime):
  Day 1-3:  D1 (Runtime Hooks v2.4 — full hooks)        ← TCC
  Day 4-5:  D2 (沙箱测试，如需)                          ← TCC
  Day 5:    v2.4 全链路验收
```

---

## 七、沙箱测试计划（如需）

**触发条件：** C1（Gate 3 trigger 扩展）或 C2（ASR noise detection）涉及高风险变更时。

**测试范围：**
1. Gate Schema 字段校验
2. Ownership Registry 冲突检测
3. Gate 3 rule mutation 触发
4. Runtime hooks 执行链
5. ASR noise detection 准确率

**测试环境：**
- 独立沙箱环境（与生产隔离）
- 模拟 ASR 输入数据
- 模拟 rule mutation 场景

**测试数据：**
- 10 个正常场景
- 5 个边界场景
- 3 个异常场景

**通过标准：**
- 所有正常场景通过
- 边界场景正确处理
- 异常场景有明确错误码和恢复路径

**安排：** 由 TCC 在 v2.2 集成验证前完成沙箱搭建。

---

## 八、Final Handoff Checklist

- [x] 团队分工明确
- [x] 任务 DAG 已编排
- [x] 9 个工作包已详细定义
- [x] Risk Register 已建立（7 项风险）
- [x] Open Decisions 已记录（5 项待决策）
- [x] Implementation Sequence 已排期
- [x] 沙箱测试计划已准备
- [x] 分歧处理机制已明确

---

> **老三 签章**
>
> ILS v2.x 落地计划已转为可执行 DAG。TCC 负责 Schema/Gate/Runtime 侧，老何负责 Ownership/Role/Memory 侧。分歧由我收敛，小寇 20:00 后介入。不碰 git，除非后续明确要求。
>
> 2026-06-04
