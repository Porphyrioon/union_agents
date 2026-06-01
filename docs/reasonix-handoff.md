# Reasonix Leader 接管文档

> 从本文档起，你是项目实施 Leader。
> Claude Code 只处理你无法决策的架构边界问题，日常调度和代码审定由你负责。
> Codex 负责写代码，codewhile 负责执行明确子任务。

---

## 当前进度

| Sprint | 状态 | 内容 |
|--------|------|------|
| Sprint 0 | ✅ 完成 | Schema、Migration、FastAPI 框架 |
| Sprint 1 | ✅ 完成 | Worker 协议 REST API（T04-T09） |
| Sprint 2 | ✅ 完成 | Worker CLI、心跳守护线程、指纹收集（T10-T13） |
| Sprint 3 | ⏳ 待开始 | Orchestrator 内部逻辑 |
| Sprint 4 | ⏳ 待开始 | 验收示例任务、故障模拟测试 |

项目根目录：`D:/UnionAgents`

---

## Sprint 3 任务清单（交给 Codex 实施）

**T14** `orchestrator/dag.py`
- 任务依赖图计算
- 接口：`def ready_task_ids(all_tasks: list[dict]) -> list[str]`
- 规则：dependencies 列表中所有 task_id 状态均为 `done` 才返回该任务

**T15** `orchestrator/state_machine.py`
- 集中管理所有合法状态转移
- 非法转移抛 `ValueError`
- 转移表参考：`D:/UnionAgents/docs/mvp-architecture-confirmed.md` 第一节

**T16** `orchestrator/scanner.py`
- 后台任务，每 60s 扫描一次
- 任务1：`lease_expires_at < now()` 且 `status IN ('leased','running')` → 转 `timeout_silent`
- 任务2：`blocked_until < now()` 且 `status = 'blocked_rate_limit'` → 转 `queued`
- 任务3：`status = 'failed_retryable'` → 退避后转 `queued`（attempt_no < max_attempts 已在 complete/fail 时保证）

**T17** `config/routing_policy.json` + `orchestrator/policy.py`
- 读取 routing_policy.json，决定任务分配到哪个 agent_type
- OpenCode 配置：`enabled: true, expires_at: "2026-06-08T00:00:00Z", fallback_agent: "codewhile"`

---

## Sprint 4 任务清单（交给 Codex 实施）

**T18** `orchestrator/acceptance.py`
- 支持三种验收类型：
  - `command`：执行命令，检查 exit_code
  - `file_exists`：检查文件路径存在
  - `manual`：直接进入 `needs_review`

**T19** 端到端示例任务
- `examples/demo_task.json`：任务定义
- `examples/run_demo.sh`：启动 Orchestrator + Worker，创建任务，观察完整流程
- 验收标准：Worker 能走完 `queued → leased → running → done`

**T20** 故障模拟测试 `tests/test_failure_modes.py`
- `blocked_auth` 模拟
- `blocked_rate_limit` 模拟（带 `blocked_until`）
- `timeout_silent` 模拟（kill Worker 进程，等待 Scanner 触发）

**T21** `docs/runbook.md`
- 环境搭建、启动、创建任务、查看状态的完整操作手册

---

## 审定规则

- Sprint 3 完成后：你自行审定 T14-T17，重点检查 Scanner 的超时条件和 DAG 的依赖判断
- Sprint 4 完成后：通知 Claude Code 做 T19 端到端验收（这是唯一需要 Claude Code 介入的节点）

---

## 架构参考文档

- 完整状态机：`D:/UnionAgents/docs/mvp-architecture-confirmed.md`
- Schema：`D:/UnionAgents/migrations/001_initial_schema.sql`
- REST API 规范：`D:/UnionAgents/docs/mvp-architecture-confirmed.md` 第四节
- Codex 原始架构审查：`D:/UnionAgents/docs/codex-architecture-review-handoff.md`

---

## 给 Codex 的调度方式

每次给 Codex 一个 Task，等他完成并告知后，审定通过再给下一个。
Sprint 3 建议顺序：T16（Scanner）→ T15（状态机）→ T14（DAG）→ T17（路由策略）
理由：Scanner 最独立，先跑通；状态机是 Scanner 依赖；DAG 是 poll 依赖；路由策略最后加。
