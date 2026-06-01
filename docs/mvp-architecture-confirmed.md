# Union Multi-Agent System — MVP 架构确认文档

> Claude Code + Codex 联合确认。本文档是进入代码阶段前的最终设计基准。
> 生成时间：2026-06-01

---

## 一、状态机转移表

### 完整状态列表

| 状态 | 含义 |
|------|------|
| `queued` | 已创建，等待被领取 |
| `leased` | Worker 已原子领取，持有租约 |
| `running` | Worker 已开始实际执行 |
| `blocked_permission` | 需要用户授权（删除/部署/覆盖远端等不可逆操作） |
| `blocked_auth` | 外部认证失败（GitHub/AWS/Cloudflare 等） |
| `blocked_rate_limit` | Provider 限流，带 `blocked_until` 时间戳 |
| `blocked_env` | 环境问题（缺依赖、OS 不兼容、workspace 不存在） |
| `timeout_silent` | 租约过期且无心跳，Worker 可能已掉线 |
| `cancelled` | 显式取消 |
| `failed_retryable` | 执行失败，`attempt_no < max_attempts`，可重新排队 |
| `failed_final` | 超出最大重试次数，或不可恢复错误 |
| `needs_review` | 验收结果模糊，需要人工判断 |
| `done` | 验收通过，任务完成 |

### 状态转移规则

```
queued
  → leased          [Worker 原子 poll 成功，写 lease_owner + lease_expires_at]

leased
  → running         [Worker 开始实际执行，写 started_at]
  → timeout_silent  [lease_expires_at 过期且无 heartbeat，Orchestrator 扫描触发]

running
  → done            [acceptance_check 通过]
  → failed_retryable [执行失败，attempt_no < max_attempts]
  → failed_final    [执行失败，attempt_no >= max_attempts 或 unrecoverable=true]
  → blocked_permission [操作需要用户授权]
  → blocked_auth    [外部认证失败]
  → blocked_rate_limit [Provider 限流，写 blocked_until]
  → blocked_env     [环境问题，写 error_message]
  → needs_review    [验收结果不确定]
  → timeout_silent  [heartbeat 丢失超过阈值]

failed_retryable
  → queued          [Orchestrator 退避重新排队，attempt_no + 1]

blocked_permission
  → queued          [用户授权后 Orchestrator 重新排队]
  → cancelled       [用户拒绝]

blocked_auth
  → queued          [密钥更新后重新排队]

blocked_rate_limit
  → queued          [blocked_until 到达后 Orchestrator 自动重新排队]

blocked_env
  → queued          [环境修复后手动或自动重新排队]

timeout_silent
  → queued          [Orchestrator 确认 Worker 已掉线后重新排队]
  → needs_review    [多次 timeout 且无法确认安全重试]

needs_review
  → queued          [人工批准重试]
  → cancelled       [人工取消]

* → cancelled       [任意状态均可被显式取消]
```

### 关键约束

- Worker 领取（`queued → leased`）必须是单条原子 SQL（`UPDATE ... WHERE status='queued' AND ... RETURNING id`），防止两个 Worker 抢同一任务。
- Worker 在 `leased` 和 `running` 期间必须每 `heartbeat_interval`（建议 30s）续租一次。
- `lease_expires_at` 默认 = 领取时间 + 90s，heartbeat 每次延续 90s。
- Orchestrator 扫描器每 60s 检查一次过期租约，触发 `timeout_silent`。
- `done` 和 `failed_final` 和 `cancelled` 是终态，不可再转移。

---

## 二、第一阶段 Todo（12 项）

### Sprint 0 — 基础设施（1-2 天）

**T01** 确认并定稿 PostgreSQL schema（5 张表：agents / tasks / task_attempts / artifacts / events）
- 负责：Claude Code 最终审定 → Codex 实施
- 产物：`migrations/001_initial_schema.sql`

**T02** 实现 Alembic migration 或原生 SQL migration runner
- 负责：Codex
- 产物：`migrations/` 目录 + `apply_migrations.py`

**T03** 搭建 FastAPI Orchestrator 框架（路由注册、DB 连接池、启动/健康检查）
- 负责：Codex
- 产物：`orchestrator/main.py`

---

### Sprint 1 — Worker 协议 REST API（2-3 天）

**T04** `POST /agents/register` — Worker 注册 + 能力指纹写入
- 负责：Codex
- 验收：Worker 启动后 `agents` 表有对应记录

**T05** `POST /tasks/poll` — 原子领取 + 写 lease（PostgreSQL 行锁）
- 负责：Codex
- 验收：两个 Worker 同时 poll 同一任务，只有一个成功

**T06** `POST /tasks/{task_id}/heartbeat` — 续租，更新 `lease_expires_at` 和 `heartbeat_at`
- 负责：Codex
- 验收：heartbeat 超时后 Orchestrator 扫描器将任务转为 `timeout_silent`

**T07** `POST /tasks/{task_id}/complete` — 写 summary + artifact URI + 执行 acceptance_check
- 负责：Codex
- 验收：acceptance_check 失败时任务不进入 `done`

**T08** `POST /tasks/{task_id}/fail` — 按 `error_type` 分类写入，决定重试或终态
- 负责：Codex
- 验收：`blocked_auth` / `blocked_rate_limit` / `failed_retryable` 各走不同路径

**T09** `POST /artifacts` — 写 artifact 元数据（URI / sha256 / type / metadata）
- 负责：Codex
- 产物：`artifacts/` 本地目录 + DB 元数据记录

---

### Sprint 2 — Worker 端 CLI（2 天）

**T10** `worker_cli.py` — Windows 启动路径（`.venv\Scripts\python.exe`）
- 负责：Codex
- 产物：`worker/worker_cli.py` + `worker/start_windows.ps1`

**T11** `worker_cli.py` — Linux 兼容路径（`.venv/bin/python`）
- 负责：Codex
- 产物：`worker/start_linux.sh`

**T12** 能力指纹收集器（OS / shell / python 版本 / 可用命令 / workspace_root）
- 负责：Codex
- 产物：`worker/fingerprint.py`

**T13** 心跳守护线程（每 30s 调用 heartbeat API，失败时记录本地日志）
- 负责：Codex
- 产物：`worker/heartbeat.py`

---

### Sprint 3 — Orchestrator 内部逻辑（2 天）

**T14** 任务依赖图计算（DAG 检测、`queued` 只对依赖全部 `done` 的任务开放）
- 负责：Claude Code 设计接口 → Codex 实施
- 产物：`orchestrator/dag.py`

**T15** 状态转移执行器（集中管理所有合法转移，非法转移抛异常）
- 负责：Claude Code 定义转移表 → Codex 实施
- 产物：`orchestrator/state_machine.py`

**T16** 超时扫描器（后台任务，每 60s 扫描过期租约，触发 `timeout_silent`，退避重新排队）
- 负责：Codex
- 产物：`orchestrator/scanner.py`

**T17** 路由 Policy 加载器（读取 `routing_policy.json`，决定任务分配到哪个 agent_type）
- 负责：Codex
- 产物：`orchestrator/policy.py` + `config/routing_policy.json`

---

### Sprint 4 — 验收与示例任务（1-2 天）

**T18** acceptance_check 执行器（支持 command 验收 / 文件存在验收 / 人工验收）
- 负责：Codex
- 产物：`orchestrator/acceptance.py`

**T19** 示例任务端到端演示：
  1. 创建任务：读取 repo 某文件 → 修改一行 → 运行 `python -m pytest` → 回写结果
  2. Worker 领取 → 执行 → heartbeat → acceptance_check → done
- 负责：Codex 写任务定义 + 执行脚本
- 产物：`examples/demo_task.json` + `examples/run_demo.sh`

**T20** 故障模拟测试（三种场景）：
  - `blocked_auth`：模拟 GitHub token 过期
  - `blocked_rate_limit`：模拟 API 429，写 `blocked_until` = now + 60s
  - `timeout_silent`：Worker 进程 kill 后，等待 Orchestrator 扫描触发
- 负责：Codex
- 产物：`tests/test_failure_modes.py`

**T21** 运行手册（环境搭建、启动 Orchestrator、启动 Worker、创建任务、查看状态）
- 负责：Codex 初稿 → Reasonix 校验
- 产物：`docs/runbook.md`

---

## 三、Agent 任务分配

| Agent | 阶段职责 | 限制 |
|-------|---------|------|
| **Claude Code** | 最终 schema 审定、状态机定义、DAG 接口设计、架构评审、最终验收 | 不做大量机械代码实施 |
| **Codex** | T02-T21 全部代码实施、migration、REST API、worker_cli、测试 | 每个 Task 实施完提交 git commit |
| **Reasonix** | Sprint 3-4 完成后接管 Leader 角色，按 todo 分发任务给 codewhile，回收摘要 | 不直接写代码 |
| **codewhile** | 接受 Reasonix 分发的明确代码子任务，低成本批量执行 | 单任务上下文不超过全仓扫描 |
| **OpenCode** | 仅参与 T17 routing_policy 设计的辅助讨论，不进入核心路径 | `expires_at` 到期后停止使用，回退 codewhile |

### OpenCode 路由策略配置（写入 routing_policy.json）

```json
{
  "agents": {
    "opencode": {
      "enabled": true,
      "expires_at": "2026-06-08T00:00:00Z",
      "allowed_task_types": ["api-routing-design", "non-critical-prototype", "auxiliary-review"],
      "fallback_agent": "codewhile",
      "core_path": false
    }
  }
}
```

---

## 四、MVP REST API 接口草案

### Worker → Orchestrator

```
POST /agents/register
Body: {
  "name": "worker-wuying-01",
  "agent_type": "reasonix|codewhile|opencode|generic",
  "host_id": "hostname-or-uuid",
  "os": "windows|linux",
  "shell": "powershell|bash",
  "python_version": "3.11.x",
  "available_commands": ["git", "python", "npm", "pytest"],
  "workspace_root": "D:/workspace",
  "model_policy": "deepseek-v3",
  "max_concurrency": 2,
  "network_capabilities": ["outbound-http", "github"]
}
Response: { "agent_id": "uuid" }

POST /tasks/poll
Body: { "agent_id": "uuid" }
Response: { "task": { task object } } | { "task": null }
(原子操作：UPDATE tasks SET status='leased', lease_owner=agent_id,
 lease_expires_at=now()+90s WHERE status='queued' AND deps satisfied
 AND required_capabilities ⊆ worker.capabilities LIMIT 1 RETURNING *)

POST /tasks/{task_id}/heartbeat
Body: { "agent_id": "uuid" }
Response: { "lease_expires_at": "ISO timestamp" }

POST /tasks/{task_id}/complete
Body: {
  "agent_id": "uuid",
  "summary": "...",
  "artifact_uris": ["file:///artifacts/xxx.patch"],
  "acceptance_result": "pass|fail|needs_review"
}
Response: { "status": "done|failed_retryable|needs_review" }

POST /tasks/{task_id}/fail
Body: {
  "agent_id": "uuid",
  "error_type": "blocked_auth|blocked_rate_limit|blocked_env|blocked_permission|retryable|unrecoverable",
  "error_message": "...",
  "blocked_until": "ISO timestamp (仅 rate_limit 时填写)"
}
Response: { "status": "new task status" }

POST /artifacts
Body: {
  "task_id": "uuid",
  "attempt_id": "uuid",
  "artifact_type": "patch|log|test_result|screenshot|report",
  "uri": "file:///artifacts/xxx.patch",
  "sha256": "...",
  "metadata": {}
}
Response: { "artifact_id": "uuid" }
```

### Orchestrator 管理接口

```
POST   /tasks                     创建任务（含 acceptance_check 定义）
GET    /tasks                     查询任务列表（支持 status 过滤）
GET    /tasks/{task_id}           查询任务详情（含 attempts / artifacts / events）
POST   /tasks/{task_id}/cancel    取消任务
GET    /agents                    查询已注册 Worker 列表
GET    /agents/{agent_id}         查询单个 Worker 状态
GET    /policy/routing            查询当前路由策略
```

---

## 五、Claude Code vs Codex 分工边界

### Claude Code 负责（设计层，不写大量代码）

- 本文档的最终审定与修订
- `orchestrator/state_machine.py` 的状态转移表定义（数据结构和合法性规则）
- `orchestrator/dag.py` 的接口签名和依赖解析逻辑
- PostgreSQL schema 的最终字段评审（命名、类型、索引、约束）
- 验收节点的分类规则（command / file / behavior / manual）
- 最终验收：T19 示例任务跑通后做端到端确认

### Codex 负责（实施层，落代码）

- 所有 Sprint 0-4 的代码文件
- migration SQL 文件
- FastAPI 路由实现
- worker_cli.py 完整实现
- 心跳守护线程
- 超时扫描器
- 故障模拟测试
- 运行手册初稿

### Reasonix 负责（第二阶段 Leader）

- Sprint 3-4 完成且系统跑通后，接管任务分发
- 读取 todo 清单，拆解为子任务派发给 codewhile
- 回收执行摘要，判断是否达到验收标准
- 向 Claude Code 汇报卡点和风险

### codewhile 负责

- 接受 Reasonix 分发的有明确边界的代码子任务
- 执行后写入 artifact（patch 文件 + 执行日志）

---

## 下一步行动

**立即可以给 Codex 的指令：**

```
codex "读 D:/UnionAgents/docs/mvp-architecture-confirmed.md，
按照 Sprint 0 开始实施：
1. 先输出 PostgreSQL schema SQL（5张表），等 Claude Code 审定后再写 migration。
2. 搭建 FastAPI 项目骨架（orchestrator/main.py）。
3. 每完成一个 Task 提交一个 git commit。"
```

**Claude Code 下一步：**
审定 Codex 输出的 schema SQL，确认字段类型、索引和约束后，批准进入 T02 migration 实施。
