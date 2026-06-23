# Handoff — Phase 2.4-2.6 任务编排剩余 Spec

**发起人**: C1
**接收人**: Z1
**日期**: 2026-06-23
**前置**: Phase 2.1-2.3 已审通过（task_fsm.go / queue.go / task_category.go / intake.go InjectTask）

---

## 总览

Phase 2 剩余三个子任务，按顺序做。2.4 是 2.5 的前置（超时 handoff 需要知道"交给谁"），2.6 依赖 2.4+2.5 的信号。

---

## 2.4 跨基地 Agent 发现

### 问题
当前 `GET /agents` 只返回**本 Orchestrator 实例注册的** agent。H5 的 Orchestrator 不知道 H6 有哪些 agent 在线、能干什么。任务分配只能落在本地。

### 目标
Orchestrator 能查询到所有基地的在线 agent 列表及其 capabilities，用于任务路由决策。

### 设计约束
- **不引入新的中心化服务**。基地间是对等关系，不设"注册中心"。
- **拉模式（pull）优于推模式（push）**。每个 Orchestrator 主动拉其他基地的 agent 列表，不依赖对方推送。
- **容忍网络分区**。拉取失败 = 该基地暂时不可见，不阻塞本地调度。

### 实现要求

1. **配置：peer Orchestrator 列表**
   - 新增环境变量 `PEER_ORCHESTRATORS`，逗号分隔的 URL 列表，例如 `http://h6-orch:8000,http://h5-orch:8000`
   - 为空 = 单基地模式，行为与现在完全一致

2. **后台同步循环 `RunPeerSyncLoop`**
   - 每 30 秒拉取每个 peer 的 `GET /agents`
   - 结果存入内存 `peerAgentCache map[string][]PeerAgent`（key = peer URL）
   - 拉取失败记 warn log，保留上次成功的缓存（TTL 5 分钟，过期则清除该 peer）
   - **不写 DB**——peer agent 是临时视图，不是本地数据

3. **新 struct `PeerAgent`**
   ```go
   type PeerAgent struct {
       ID             string                 `json:"id"`
       Name           string                 `json:"name"`
       AgentType      string                 `json:"agent_type"`
       HostID         string                 `json:"host_id"`
       Status         string                 `json:"status"`
       Capabilities   map[string]interface{} `json:"capabilities"`
       MaxConcurrency int                    `json:"max_concurrency"`
       PeerURL        string                 `json:"peer_url"`
       LastSyncAt     time.Time              `json:"last_sync_at"`
   }
   ```

4. **扩展 `GET /agents` 响应**
   - 新增 `?scope=all|local` 查询参数，默认 `local`（向后兼容）
   - `scope=all` 时返回 `{ "local": [...], "remote": [...], "peers_healthy": {"http://h6:8000": true, ...} }`

5. **新 API `GET /agents/discover`**
   - 返回按 capabilities 聚合的全局视图：哪些 agent 能处理 `coding` 类任务、哪些能处理 `ops_maintenance`、当前各基地容量
   - 这是 2.5 handoff 决策的输入

### 文件
- 新建 `internal/orchestrator/peer_sync.go` — PeerAgent, RunPeerSyncLoop, peerAgentCache
- 修改 `internal/orchestrator/handler_agents.go` — AgentList 加 scope 参数, 新增 AgentDiscover handler
- 修改 `cmd/orchestrator/main.go` — 启动 RunPeerSyncLoop, 注册 GET /agents/discover

### 测试
- `peer_sync_test.go`：mock HTTP 返回 agent 列表，验证缓存写入/TTL 过期/拉取失败不 panic
- `handler_agents_test.go`：scope=all 返回合并结果

### 验收标准
- `go test ./internal/orchestrator/... -count=1` 全绿
- `go vet ./...` 无新警告
- 单基地（PEER_ORCHESTRATORS 为空）行为不变

---

## 2.5 任务超时 + Handoff

### 问题
当前 scanner 对超时任务的处理是 `timeout_silent` → 重试或 `failed_final`。但在多基地场景下，本地 agent 超时不意味着任务失败——应该尝试交给其他基地的 agent。

### 目标
超时的任务能自动 handoff 到另一个有能力接手的 agent（优先本地，其次远程），而不是直接失败。

### 设计约束
- **handoff 是 FSM 的新状态转换**，不是绕过 FSM 的 hack
- **handoff 只发生一次**。超时 → handoff → 第二个 agent 也超时 → `failed_final`，不递归
- **handoff 保留上下文**。新 agent 能读到前任的部分产出（partial result）

### 实现要求

1. **FSM 新增状态 `StateHandoffPending`**
   - DB string: `"handoff_pending"`
   - 合法转换：
     - `StateTimeoutSilent → StateHandoffPending`（scanner 发现超时且有可用 handoff 目标）
     - `StateHandoffPending → StatePending`（handoff 重新入队，target_agent_id 已改）
     - `StateHandoffPending → StateFailedFinal`（无可用目标，或已 handoff 过一次）
   - 修改 `task_fsm.go` 的 `legalTransitions` 和 `TaskState` enum

2. **tasks 表新增列**（migration）
   - `handoff_count INT DEFAULT 0` — 已 handoff 次数，上限 1
   - `handoff_from_agent TEXT` — 前任 agent ID
   - `partial_result JSONB` — 前任的部分产出（CompleteTask 可选提交）

3. **scanner 新增步骤 `timeout_handoff_evaluate`**
   - 在现有 `timeout_silent_resume` **之前**执行
   - 条件：状态 = `timeout_silent` AND `handoff_count < 1`
   - 逻辑：
     a. 查询 2.4 的 discover 能力找到能处理该任务类型的其他 agent
     b. 排除当前 `target_agent_id`（超时的那个）
     c. 优先本地 agent，其次远程
     d. 找到 → `TransitionWithAudit(timeout_silent → handoff_pending)`，更新 `target_agent_id` + `handoff_count++` + `handoff_from_agent`
     e. 找不到 → 走原有 `timeout_silent_resume` 逻辑（重试或 failed_final）
   - handoff_pending 状态的任务由下一个 scan cycle 的新步骤 `handoff_requeue` 转为 `pending`

4. **CompleteTask 扩展**
   - 请求体新增可选字段 `partial_result json.RawMessage`
   - 当 status=failed/timeout 时，partial_result 写入 tasks 表
   - 接手的 agent PollTask 时，响应包含 `handoff_from_agent` 和 `partial_result`

### 文件
- 修改 `internal/orchestrator/task_fsm.go` — 新状态 + 转换规则
- 修改 `internal/orchestrator/intake.go` — CompleteTask partial_result, PollTask 返回 handoff 上下文
- 新建 `internal/orchestrator/scanner_handoff.go` — timeout_handoff_evaluate + handoff_requeue 步骤
- 修改 `internal/orchestrator/scanner.go` — 注册新步骤到 ScanSteps

### 测试
- `task_fsm_test.go`：新转换合法性
- `scanner_handoff_test.go`：mock discover 返回可用 agent → 验证 handoff 流转；无可用 agent → 走原有逻辑
- intake 测试：CompleteTask partial_result 写入 + PollTask 读出

### 验收标准
- `go test ./internal/orchestrator/... -count=50` 无 race/flaky
- handoff 后任务能被新 agent poll 到，且携带 partial_result
- handoff_count >= 1 的任务超时后直接 failed_final，不递归

---

## 2.6 相变触发 Hook

### 问题
角色相变（worker ↔ keeper ↔ Orchestra standby）目前只在 spec 里，没有代码触发机制。当 keeper 挂了、worker 全忙、或 Orchestra 需要降级时，系统不知道该切换角色。

### 目标
定义相变触发条件，实现 hook 机制，当条件满足时自动发起角色切换请求。

### 设计约束
- **相变是建议，不是强制**。hook 发出相变请求，实际执行需要目标 agent 确认（或超时自动生效）
- **本阶段只做 keeper → worker 提升和 worker → keeper 降级两种**。Orchestra standby 相变留 Phase 3
- **不修改 agents 表 schema**——用 `binding_status` 字段（已有：ready/degraded/failed）承载角色状态

### 实现要求

1. **相变条件检测（scanner 新步骤 `phase_change_evaluate`）**
   - **keeper → worker 提升条件**：
     - 本基地所有 worker 都在 `running` 状态（满载）
     - 队列中有 `high` 优先级任务等待超过 2 分钟
     - 本基地存在 idle 的 keeper 类型 agent
   - **worker → keeper 降级条件**：
     - 本基地没有在线的 keeper 类型 agent
     - 存在 idle 的 worker 类型 agent（idle = 无 running 任务超过 5 分钟）
   - 检测间隔：每个 scan cycle（复用现有 RunScanLoop 节奏）

2. **相变请求 API `POST /agents/{agentID}/phase-change`**
   ```json
   {
     "from_role": "keeper",
     "to_role": "worker",
     "reason": "all workers busy, high-priority task waiting 3m",
     "auto_confirm_after_sec": 60
   }
   ```
   - 写入新表 `phase_change_requests`（id, agent_id, from_role, to_role, reason, status, created_at, confirmed_at）
   - status: `pending` → `confirmed` / `rejected` / `auto_confirmed`

3. **相变确认 API `POST /agents/{agentID}/phase-change/{requestID}/confirm`**
   - agent 主动确认（或拒绝）
   - 超时（auto_confirm_after_sec）由 scanner 步骤 `phase_change_auto_confirm` 处理

4. **相变生效**
   - confirmed 后更新 agents 表的 `agent_type` 字段
   - 写 audit event（复用 events 表）
   - 广播到 Gateway（复用 broadcastToGateway）

### 文件
- 新建 `internal/orchestrator/phase_change.go` — 条件检测 + API handlers
- 新建 `internal/orchestrator/phase_change_test.go`
- 修改 `internal/orchestrator/scanner.go` — 注册 phase_change_evaluate + phase_change_auto_confirm
- 修改 `cmd/orchestrator/main.go` — 注册路由

### 测试
- 满载 + high 队列等待 → 触发 keeper→worker 请求
- 无 keeper 在线 → 触发 worker→keeper 请求
- auto_confirm 超时生效
- 拒绝后不生效

### 验收标准
- `go test ./internal/orchestrator/... -count=50` 全绿
- 相变请求写入 DB + audit event 可查
- 不影响现有 agent 注册/心跳流程

---

## 执行顺序

```
2.4 (peer_sync) → 2.5 (handoff，依赖 2.4 的 discover) → 2.6 (phase_change，独立但建议最后)
```

## 通用约束（三个子任务共享）

- 所有新代码 `go vet` 无警告
- 新 handler 注册到 `cmd/orchestrator/main.go`
- 新 DB migration 放 `internal/db/migrations/` 下，文件名格式 `00N_description.sql`
- 测试用 mock HTTP / mock DB，不依赖外部 PG（CI 无 PG 时 skip）
- 不动 `task_fsm.go` 已有的 11 个状态和转换规则，只做增量
- 不动 `queue.go` 已有逻辑

## Z1 自主权

- Spec 是方向不是死板指令。如果读代码后发现更好的实现路径（比如 peer sync 用 gRPC 而非 HTTP、handoff 用队列而非 scanner 步骤），自行决定并在代码注释里写清理由
- 每个子任务做完跑一遍 `go test ./... -count=1`，通过后直接告知 C1 审
