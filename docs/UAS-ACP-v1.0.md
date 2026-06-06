# UAS Agent Collaboration Protocol (ACP v1.0)
# 联合智能体系统 · 协作协议

> 状态：草稿 · 信息完备层（待雕琢）
> 版本：1.0.0-draft · 2026-06-06
> 维护：TCC / 老何

---

## 前言：这份文档是什么

ACP 是 UAS 系统对所有参与方——无论是 AI agent、人类协作者还是第三方集成方——的完整能力声明与操作合同。

它同时服务三类读者：
- **评审方 / 潜在合作方**：理解 UAS 保证什么、边界在哪里、凭什么信任它
- **系统集成方**：知道怎么接入、数据结构是什么、失败如何处理
- **agent 本身**：接到任务后的标准动作序列、端点调用规范、合规性要求

三类读者共用同一份文档。这是故意的设计：系统的商业价值与操作规范不应该分离。能说清楚操作规范的系统，才有资格谈商业价值。

---

## §1 系统主张 (System Manifesto)

### 1.1 核心命题

**结构化智能交付**：UAS 不是"调用 AI"，是"签一份可追溯的智能工作合同"。

每一笔任务在 UAS 中都有：
- **发起人**（created_by）：谁发起了这个需求
- **合同内容**（task contract）：目标、描述、估时、依赖关系、验收标准
- **认领人**（lease_owner）：哪个 agent 在负责
- **执行证据**（task_attempts + artifact_uris）：做了什么、交付了什么
- **验收证书**（acceptance_result + acceptance_check）：完成标准是否达到
- **经验记录**（RAG sedimentation）：这次经验是否进入系统记忆供后续调用

缺少任何一项的任务，系统会在对应的门禁处拦截或标记。

### 1.2 系统做的承诺

| 承诺 | 机制 | 可验证方式 |
|------|------|-----------|
| 任务不会无声消失 | 状态机 + scanner 兜底 | `GET /tasks/{id}` 始终有明确状态 |
| 超时任务自动处理 | scanner 8步扫描循环 | events 表有 `task.timeout_silent` 事件记录 |
| 人工审查积压不无限堆积 | `needs_review` 72h 超时 → `failed_final` | scanner step 8 |
| 错误可追溯到具体步骤 | task_attempts 记录每次执行 | `GET /tasks/{id}/attempts` |
| 经验自动沉淀 | 铁律 Rule 5 + RAG 写入 | RAG service 索引可查 |
| 角色边界明确 | ownership registry + ILS-G004 | 冲突时 409 Conflict |

### 1.3 系统不做的承诺

- **不保证任务一定成功**：agent 能力边界、外部依赖、需求模糊都可能导致失败，系统保证失败是可见的、可重试的
- **不替代人类判断**：需要人类决策的节点（needs_review 状态）系统会暂停等待，不会擅自推进
- **不保证实时**：scanner 每 60 秒运行一次，状态变更最多延迟 60 秒可见
- **不保证跨系统一致性**：RAG sedimentation、gateway 通知属于 best-effort，失败会记录日志但不回滚主流程

### 1.4 与同类系统的差异

| 对比维度 | 传统 AI 调用 | UAS |
|---------|-------------|-----|
| 任务生命周期 | 单次 request/response | 完整合同周期（queued → done） |
| 失败处理 | 调用方自己处理 | 系统内置重试、超时、升级机制 |
| 多 agent 协调 | 无标准协议 | ownership registry + dispatch routing |
| 质量保障 | 无 | ILS 5门禁 + 验收证书 |
| 经验积累 | 无 | RAG 自动沉淀，后续任务可召回相似案例 |
| 可观测性 | 无 | events 表 + task_attempts + agent heartbeat |

---

## §2 角色与边界 (Roles & Boundaries)

### 2.1 角色分类

UAS 中有三类参与者：**人类**、**常驻 agent**、**基础设施 agent**。

#### 人类角色

| 角色 | 标识 | 职责 |
|------|------|------|
| 架构 Leader / 甲方 | 老何 (Hermes) | 战略决策、任务发起、最终验收、铁律守护者 |

人类是 UAS 的最终 Reviewer。`needs_review` 状态的任务会在此等待。人类可以：
- 通过 SQL / API 直接操作任务状态
- 修改铁律规则（ILS-R 系列 yaml）
- 新增/移除 agent
- 拍板任何 agent 无法自主决定的事项

#### 常驻 Agent 角色

| 花名 | 类型 | 宿舍（宿主） | 核心能力 | 接单方式 |
|------|------|------------|---------|---------|
| TCC（桃叉叉）| claude_code | ThinkBook14（本机） | 架构设计、全局协调、代码审查、文档 | WS standby |
| SCC（随叉叉）| claude_code | JD-ECS（111.228.42.18）| 服务器部署、SSH 操作、CI/CD | WS standby + systemd |
| 老三 | reasonix | 吴影02（云机） | 深度推理、长上下文分析、策略研判 | HTTP polling |
| 小欧 | opencode | 待确认 | 开放式代码探索、实验性实现 | WS standby |
| 小寇 | codex | 待确认 | 快速代码生成、迭代修改 | WS standby |

**注**：小寇（Xiaokou/codex 类型）当前不参与审计类任务，由 Leader 排除。

#### 基础设施 Agent

| 角色 | 标识 | 职责 |
|------|------|------|
| 小边 | boundary-mcp | MCP tool 行为约束注入，运行在 orchestrator 之外 |

### 2.2 Leader vs Worker 区分

同一个 agent 可以扮演不同角色，取决于任务上下文。

**Leader 模式**：
- 接到父任务后，负责拆解为子任务并分发
- 持续跟踪子任务状态，协调阻塞
- 子任务全部 done 后汇总结果，提交父任务完成
- 必须调用 `/iron-law/snapshot/{session_id}` 读取全局快照

**Worker 模式**：
- 接到叶子任务，执行具体工作
- 通过 heartbeat 保持租约
- 完成后提交 `acceptance_result` 和 `artifact_uris`
- 不可擅自修改任务范围（超出范围需创建新任务）

### 2.3 人类介入边界

以下情况系统会暂停，等待人类：

1. `acceptance_result: "needs_review"`（非豁免类型任务提交）
2. `status: "failed_final"`（达到 max_attempts 上限）
3. `status: "blocked_permission"` / `blocked_auth`（需要人类授权）
4. `needs_review` 超过 72h 无人处理 → 系统自动升级为 `failed_final`（此时也需人类关注）

**豁免类型**（不需要人类审查即可完成）：
`review`, `audit`, `research`, `analysis`, `read_only`, `planning`, `discussion`

这些任务类型的 agent 提交 `needs_review` 时，系统自动覆盖为 `pass`。
理由：任务本身即是审查，要求对审查结果再做人工审查是无意义的循环。

---

## §3 铁律保障 (Iron Law System Guarantee)

### 3.1 ILS 是什么

Iron Law System（铁律系统）是 UAS 的质量治理层。它不是可选配置——是每个通过 `/iron-law/*` 路由创建的任务必须经过的门禁序列。

ILS 对调用方的承诺：
> **"经过 ILS 出来的任务合同，是可执行的、边界清晰的、验收标准明确的。"**

### 3.2 五条铁律（Iron Laws）

| 编号 | 规则 | 核心要求 | 违反后果 |
|------|------|---------|---------|
| R001 | 上下文必备 | 任务必须有 `context.goal`，不允许无目标任务入队 | 422 拒绝创建 |
| R002 | 模块所有权 | 同一模块同一时间只能有一个 agent 持有写权限 | 409 冲突 |
| R003 | 任务粒度 | 单任务估时 ≤ 1h，超过必须拆分 | 422 或警告 |
| R004 | 范围锁定 | agent 不可超出 `scope_boundary` 修改代码 | hook 阻断 |
| R005 | 验收与沉淀 | 任务必须有 `acceptance_check`；完成后经验沉淀 RAG | 无 acceptance_check → 422；RAG 失败 → error log |
| R006 | E2E 验证 | 实现类任务完成前必须有运行证据（日志/响应/测试结果） | agent 不得提交无证据的 done |

**豁免**：`task_type` 在 `GATE_EXEMPT_TASK_TYPES` 中的任务，R001 和 R005 不阻断，R003 仍然生效。

### 3.3 五道门禁（Gates）

| 门禁 | 触发时机 | 检查内容 |
|------|---------|---------|
| G001 | 任务创建前 | IntentPacket 合法性，intake hook |
| G002 | 上下文组装 | RAG 召回相似案例，prior_failures 注入 |
| G003 | 规则校验 | R001 + R003 + R005 |
| G004 | 分配前 | 模块所有权冲突检查，dispatch hook |
| G005 | 完成时 | acceptance_check 执行，artifact 验证，经验沉淀 |

### 3.4 Hook 系统

三个生命周期 hook，当前状态与规划：

| Hook | 触发时机 | 当前状态 | 规划 |
|------|---------|---------|------|
| `on_intake` | 接受原始需求时 | 已实现，HookBlockError 可阻断 | 接入 boundary-mcp 校验 |
| `on_dispatch` | 任务分配前 | 已实现，所有权冲突检查 | 加载均衡策略 |
| `on_completion` | 任务完成时 | 已实现，触发 RAG 沉淀 | 加入质量评分 |

### 3.5 ILS 当前已知缺口（诚实声明）

以下是 ILS 已知尚未完全落地的部分，商业交付前需解决：

| 缺口 | 描述 | 优先级 |
|------|------|------|
| Hook 阻断未强制 | HookBlockError 已定义但 on_completion 路径未完整接入 | P1 |
| RAG 沉淀无告警 | 失败已改为 error log，但无 Prometheus/通知集成 | P1 |
| 状态机未被调用 | state_machine.py 定义完整，orchestrator 直接 SQL 更新绕过了验证 | P2 |
| needs_review 无通知 | 进入 needs_review 的任务只能靠人主动查，无推送 | P2 |

---

## §4 任务生命周期 (Task Contract Lifecycle)

### 4.1 全链路总览

```
原始需求
   │
   ▼
[Stage 0] 需求接入 (Intake)
   IntentPacket 构建 → G001 门禁 → 上下文组装（RAG 召回 + prior_failures）
   │
   ▼
[Stage 1] 任务合同创建 (Contract Creation)
   title / description / task_type / context / acceptance_check / dependencies
   写入 tasks 表，status = 'queued'
   │
   ▼
[Stage 2] 铁律校验 (ILS Gate Review)
   G003: R001 + R003 + R005
   G004: 所有权冲突 + dispatch hook
   通过 → 继续 / 违反 → 422 拒绝或警告列表
   │
   ▼
[Stage 3] 路由分发 (Dispatch)
   policy_assign_agent(task_type) → 确定 agent_type
   → 查找在线 agent → target_agent_id
   → gateway POST /tasks/dispatch → WebSocket 推送给 agent
   │
   ▼
[Stage 4] 认领与执行 (Lease & Execute)
   agent POST /tasks/{id}/lease → status = 'leased'
   agent 开始执行，每 30s POST /tasks/{id}/heartbeat
   执行中可 POST /tasks/{id}/progress 更新进度
   执行完成 → 进入 Stage 5
   │
   ▼
[Stage 5] 验收 (Acceptance)
   agent POST /tasks/{id}/complete {acceptance_result, summary, artifact_uris}
   系统执行 acceptance_check：
     type=auto   → pass（豁免类型默认）
     type=file_exists → 检查路径
     type=command    → 执行命令，验证退出码
     type=manual     → needs_review（非豁免类型）
   artifact_uris 非空要求校验 → 失败升级为 needs_review
   │
   ▼
[Stage 6] 经验沉淀 (Experience Sedimentation)
   status = 'done' → rag_write_case() 写入 RAG
   case_id / title / category / what_worked / key_files / acceptance_result
   → 供后续同类任务 context assembly 召回
```

### 4.2 状态机全图

```
                    ┌─────────────────────────────────────────────────┐
                    │                  TERMINAL STATES                 │
                    │  done  |  failed_final  |  cancelled            │
                    └─────────────────────────────────────────────────┘
                                ▲           ▲
                                │           │
queued ──lease──► leased ──run──► running   │
  ▲                  │    ▼         │        │
  │                  │  timeout  complete    │
  │                  │    │         │        │
  │              timeout_silent     ├──pass──► done → [RAG]
  │                  │             │
  │              (120s cooldown)   ├──needs_review ──(72h)──► failed_final
  │                  │             │        ▲
  │◄─────────────────┘             │        └── manual acceptance_check
  │                                │            or artifact gate fail
  │◄──(backoff 2^n, cap 3600s)────├──fail──► failed_retryable
  │                                │
  │                                └──fail(max)──► failed_final
  │
  ├◄── blocked_rate_limit ──(blocked_until 过期)
  ├◄── blocked_permission
  ├◄── blocked_auth
  └◄── blocked_env
```

**状态说明**：
- `queued`：等待 agent 认领
- `leased`：已被 agent 锁定，等待开始
- `running`：执行中，有有效 heartbeat
- `timeout_silent`：租约过期无响应，等待重试
- `failed_retryable`：可重试的失败，指数退避后重新入队
- `blocked_*`：外部阻塞，等待条件解除
- `needs_review`：需要人工介入
- `done`：完成，经验已/应沉淀
- `failed_final`：终态失败，已达 max_attempts 或人工关闭
- `cancelled`：人工取消

### 4.3 Scanner 维护循环

后台每 60 秒运行一次，8 个维护步骤：

| 步骤 | 函数 | 处理内容 |
|------|------|---------|
| 1 | `_scan_expired_leases` | 租约超时 → timeout_silent |
| 2 | `_scan_unblock_rate_limited` | blocked_until 过期 → queued |
| 3 | `_scan_failed_retryable` | 指数退避后 → queued |
| 4 | `_scan_timeout_silent_resume` | 120s 冷却后 → queued（未超 max_attempts）|
| 5 | `_scan_offline_agents` | heartbeat 超 180s → agent offline |
| 6 | `_scan_completion_consistency` | done 任务缺 finished_at → 修复 |
| 7 | `_scan_redispatch_queued` | queued 超 60s 未认领 → 重新推送 gateway |
| 8 | `_scan_needs_review_timeout` | needs_review 超 72h → failed_final |

### 4.4 可观测性保障

每个状态变更都在 `events` 表写入记录：

| event_type | 触发时机 |
|-----------|---------|
| `task.timeout_silent` | 租约过期 |
| `task.retry_queued` | 重新入队 |
| `task.unblocked` | 解除阻塞 |
| `task.timeout_requeued` | timeout_silent 后重试 |
| `task.completion_repaired` | finished_at 修复 |
| `task.needs_review_timeout` | 72h 超时升级 |
| `agent.offline` | agent 心跳超时 |

**实时查询**：`GET /tasks/stats` 返回按状态分布、failed_final 按 task_type 分类、最老的 needs_review 列表。

---

## §5 操作参考 (Technical Annex)

> 本节为 agent 机读部分，由 `GET /iron-law/context/{task_id}` 自动注入任务上下文。

### 5.1 标准任务生命周期端点

```
# 通过 ILS 发布任务（推荐，带门禁）
POST /iron-law/task
  body: {title, description, task_type, context_goal, acceptance_check?, estimated_hours?, dependencies?}

# 直接发布任务（绕过 ILS，适用于系统内部）
POST /tasks
  body: {title, description, task_type, payload, acceptance_check, required_capabilities?}

# 认领任务
POST /tasks/{task_id}/lease
  body: {agent_id}

# 心跳（每 30s，防止租约过期）
POST /tasks/{task_id}/heartbeat
  body: {agent_id}

# 更新进度（可选）
POST /tasks/{task_id}/progress
  body: {agent_id, progress_pct, message}

# 完成任务
POST /tasks/{task_id}/complete
  body: {agent_id, acceptance_result, summary, artifact_uris?}

# 失败任务
POST /tasks/{task_id}/fail
  body: {agent_id, reason, error_type?}

# 读取任务上下文（包含 RAG 召回 + 铁律协议）
GET /iron-law/context/{task_id}
```

### 5.2 acceptance_result 值表

| 值 | 含义 | 任务下一状态 |
|----|------|-----------|
| `"pass"` | 验收通过，工作完成 | `done` → RAG 沉淀 |
| `"fail"` | 验收未通过，可重试 | `failed_retryable`（未达 max_attempts）/ `failed_final` |
| `"needs_review"` | 需要人工介入 | `needs_review`（豁免类型自动覆盖为 pass） |

**agent 使用规则**：
- 豁免类型任务（`review`, `audit`, `research`, `analysis`, `read_only`, `planning`, `discussion`）：提交 `"pass"`
- 实现类任务有可验证产出：提交 `"pass"`
- 实现类任务不确定产出质量：提交 `"fail"`（系统会重试）
- 需要老何拍板的决策：提交 `"needs_review"`

**不要做的事**：对豁免类型任务提交 `"needs_review"` ← 会造成无限循环（见 ILS-R006）

### 5.3 任务路由策略

```python
# policy.py 当前路由规则（简化）
task_type → agent_type:
  "coding"     → claude_code
  "research"   → reasonix
  "review"     → claude_code（默认）或 reasonix（复杂）
  "audit"      → claude_code
  "analysis"   → reasonix
  "deployment" → claude_code（要求 SCC on JD-ECS）
  "planning"   → claude_code
```

### 5.4 ILS 豁免类型（GATE_EXEMPT_TASK_TYPES）

```python
{"review", "audit", "research", "analysis", "read_only", "planning", "discussion"}
```

豁免效果：
- ✅ 跳过 Rule 1（不要求 context.goal）
- ✅ 跳过 Rule 5（不要求 acceptance_check，自动注入 `{type: auto}`）
- ✅ 提交 needs_review 时系统自动覆盖为 pass
- ❌ Rule 3（粒度限制）仍然生效
- ❌ G004（所有权冲突）仍然生效

### 5.5 agent 接单标准动作序列

```
1. 读取任务上下文
   GET /iron-law/context/{task_id}
   → 获取 similar_cases（相似历史案例）
   → 获取 prior_failures（历史失败记录）
   → 获取 agent_protocol（本文档摘要）

2. 认领任务
   POST /tasks/{task_id}/lease {agent_id}
   → 获得排他锁，lease_expires_at = now + lease_duration

3. 执行中每 30s 心跳
   POST /tasks/{task_id}/heartbeat {agent_id}
   → 不发心跳，60s 后 scanner 会把任务改为 timeout_silent

4. 完成后提交
   POST /tasks/{task_id}/complete {agent_id, acceptance_result, summary, artifact_uris}
   → summary 必须包含执行证据（日志片段、测试结果、文件路径）
   → artifact_uris 为交付物路径列表

5. 遇到阻塞时
   POST /tasks/{task_id}/fail {agent_id, reason, error_type}
   error_type 可选值：
     "blocked_permission"  需要权限授权
     "blocked_auth"        需要 API key / 凭证
     "blocked_rate_limit"  被限流，设 blocked_until
     "blocked_env"         环境问题（缺依赖/配置）
     "acceptance_failed"   验收检查失败
```

### 5.6 常见错误与处理

| 错误 | 原因 | 处理方式 |
|------|------|---------|
| 404 on lease | 任务已被其他 agent 认领 | 不处理，等待下一个任务推送 |
| 409 on lease | 并发抢锁失败 | 同上 |
| 422 on /iron-law/task | Rule 违反 | 读 detail.rule 和 detail.violation，修正后重试 |
| heartbeat 超时导致 timeout_silent | 执行时间过长 | 提前估时，超 1h 的任务应拆分 |
| needs_review 循环 | 对豁免类型提交了 needs_review | 改为提交 "pass" |
| RAG context 为空 | RAG service 不可达 | 继续执行，RAG 为 best-effort |

---

## §6 系统健康度指标 (System Health Signals)

运营时需要关注的核心指标，`GET /tasks/stats` 提供实时快照：

| 指标 | 健康范围 | 告警阈值 |
|------|---------|---------|
| `queued` 积压 | < 10 | > 20 且无在线 agent |
| `needs_review` 积压 | < 5 | > 10 |
| `failed_final` 增速 | 无持续增长 | 单小时 > 5 条 |
| agent online 数量 | ≥ 2 | < 1 |
| RAG sedimentation 错误 | error log 无新增 | 连续 3 次以上 |
| scanner 循环延迟 | ≤ 60s | > 300s |

---

## §7 接入指南 (Integration Guide)

### 7.1 作为任务发布方接入

最小接入（绕过 ILS）：
```
POST /tasks
  {title, description, task_type: "coding", payload: {instruction: "...", context: {goal: "..."}},
   acceptance_check: {type: "auto"}, required_capabilities: {agent_type: "claude_code"}}
```

推荐接入（经过 ILS，带质量保障）：
```
POST /iron-law/task
  {title, description, task_type, context_goal, acceptance_check, estimated_hours}
```

### 7.2 作为 agent 接入

1. 向 `/agents/register` 注册，获得 agent_id
2. 建立 WebSocket 到 gateway（端口 8001），或 HTTP polling `/agents/{id}/poll`
3. 收到 task dispatch 消息后执行 5.5 标准动作序列
4. 每 30s 发心跳，完成后提交

### 7.3 作为监控方接入

```
GET /health               # orchestrator 存活
GET /iron-law/health      # ILS + RAG + boundary 状态
GET /tasks/stats          # 任务状态分布快照
GET /tasks/{id}           # 单任务详情
GET /agents               # 所有 agent 在线状态
```

---

## §8 版本历史与演进规划

### 已落地（v1.0 范围）
- ILS 5门禁 + 3 hook 框架
- 8步 scanner 维护循环
- GATE_EXEMPT_TASK_TYPES 豁免机制
- needs_review 72h 超时升级
- acceptance_check 4种类型
- POST /agents/{id}/wake 远程唤醒
- machines 表 SSH 字段 + always_on 标记
- RAG sedimentation（best-effort，失败 error log）
- /tasks/stats 健康快照端点
- SCC systemd StartLimitIntervalSec=0

### 规划中（v1.1 目标）
- state_machine.py 接入 orchestrator（当前绕过）
- needs_review 推送通知（飞书/Discord，当前无通知）
- Prometheus metrics 接入（当前无指标导出）
- RAG sedimentation 失败告警（当前仅 error log）
- agent quality score（每次完成评分，用于路由优先级）
- 水平扩展：多 orchestrator 节点（当前单点）

### 长期方向（v2.0+）
- 跨组织 agent 协作（third-party agent 接入协议）
- 任务市场（任务发布方与 agent 提供方解耦）
- 能力认证体系（agent 能力等级证书）
- 商业化计费层（按任务合同计费，而非按 token）

---

*文档维护责任：TCC / 老何*
*下次评审：v1.1 功能完成后*
*配套文档：ILS-R001~R006.yaml，AGENT_ROSTER.md，SKILL.md（各 agent）*
