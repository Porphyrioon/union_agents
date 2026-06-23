# Handoff — Phase 3 存储强化 Spec

**发起人**: C1
**接收人**: Z1
**日期**: 2026-06-23
**前置**: Phase 2 任务编排全部完成（2.1-2.6 已审通过）

---

## 总览

Phase 3 目标：让 agent 有持久记忆、让事件有时间轴、让 keeper 有决策能力。

当前存储层现状：
- `packages/asset-substrate/lifememory/` 只有 `MemStore`（内存，测试用），无 PG 后端
- `packages/asset-substrate/protocol/memory.go` 是简单 k-v store，无时间轴
- `internal/protocol/ledger.go` 有 AssetLedgerEntry schema 验证，但无持久化
- events 表已有（tasks FSM 审计用），但无统一查询 API
- keeper LLM 接入完全空白

按顺序做：3.1 → 3.2 → 3.3（依赖 3.1 的 PG store）→ 3.4 → 3.5（3.4/3.5 相互独立）

---

## 3.1 Life Memory PG Store

### 问题
lifememory.Store 只有 MemStore 实现。agent 重启后记忆全丢。

### 目标
实现 PostgreSQL 后端的 lifememory.Store，支持现有全部接口 + 时间轴查询扩展。

### 实现要求

1. **新 struct `PGStore`** 实现 `lifememory.Store` 接口
   - 构造函数 `NewPGStore(pool *pgxpool.Pool) *PGStore`
   - 所有方法带 context 超时（3 秒）

2. **DB schema（auto-migration in postgres.go）**
   ```sql
   CREATE TABLE IF NOT EXISTS life_memory_nodes (
       id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
       title text NOT NULL,
       content text NOT NULL,
       tags text[] DEFAULT '{}',
       created_at timestamptz DEFAULT now() NOT NULL,
       updated_at timestamptz DEFAULT now() NOT NULL
   );
   CREATE INDEX IF NOT EXISTS idx_life_memory_tags ON life_memory_nodes USING GIN (tags);
   CREATE INDEX IF NOT EXISTS idx_life_memory_created ON life_memory_nodes (created_at);
   ```

3. **接口扩展：`TimelineStore`**
   - 在 lifememory.go 中新增接口（不破坏现有 Store）：
   ```go
   type TimelineStore interface {
       Store
       QueryByTimeRange(start, end time.Time) ([]*MemoryNode, error)
       QueryByTagAndTimeRange(tag string, start, end time.Time) ([]*MemoryNode, error)
       Search(keyword string) ([]*MemoryNode, error)  // ILIKE on title+content
   }
   ```
   - PGStore 实现 TimelineStore
   - MemStore 也实现 TimelineStore（测试用，遍历过滤即可）

### 文件
- 修改 `packages/asset-substrate/lifememory/lifememory.go` — 新增 TimelineStore 接口 + MemStore 实现
- 新建 `packages/asset-substrate/lifememory/pgstore.go` — PGStore 实现
- 新建 `packages/asset-substrate/lifememory/pgstore_test.go` — PG 测试（DATABASE_URL 缺时 skip）
- 修改 `internal/db/postgres.go` — life_memory_nodes migration

### 测试
- MemStore 实现 TimelineStore 的单测（纯内存，不依赖 PG）
- PGStore CRUD + 时间范围查询 + tag + search（需 PG，skip if 无）

### 验收标准
- `go test ./packages/asset-substrate/lifememory/... -count=1` 全绿
- 现有 MemStore 测试不变

---

## 3.2 统一事件时间轴 API

### 问题
events 表已经有 FSM 审计事件，但没有查询 API。agent 和 memory 事件散落各处，无法回答"最近 1 小时发生了什么"。

### 目标
提供 `GET /events/timeline` 查询 API，支持按时间范围、event_type、task_id、agent_id 过滤。

### 实现要求

1. **新 handler `EventTimeline`**
   - `GET /events/timeline?from=RFC3339&to=RFC3339&type=task.fsm_transition&agent_id=xxx&limit=100`
   - 所有参数可选。默认 from = 1 小时前，limit = 100，按 created_at DESC
   - 返回 `{ "events": [...], "count": N }`

2. **events 表扩展（可选）**
   - 如果现有 events 表缺 agent_id 列，加上 `agent_id uuid REFERENCES agents(id)`
   - 加索引 `idx_events_created_desc ON events (created_at DESC)`

3. **新 event_type 范围**
   - 现有：`task.fsm_transition`
   - 新增约定：`agent.phase_change`、`memory.created`、`memory.deleted`
   - 不做 enum 约束，event_type 是 free-text，由写入方保证前缀规范

### 文件
- 新建 `internal/orchestrator/handler_events.go` — EventTimeline handler
- 新建 `internal/orchestrator/handler_events_test.go`
- 修改 `internal/db/postgres.go` — events 表可能的列扩展
- 修改 `cmd/orchestrator/main.go` — 注册路由

### 测试
- mock DB 查询返回事件列表
- 时间范围过滤
- 分页 limit

### 验收标准
- `go test ./internal/orchestrator/... -count=1` 全绿
- `go vet ./...` 无新警告

---

## 3.3 协议联动 Hook

### 问题
现有 6 个协议（asset/memory/spark/seat/collab/ob）是独立的。spark 完成后没有自动沉淀到 memory，decision 记录后没有自动关联 memory node。

### 目标
实现协议间的联动 hook，使关键事件自动沉淀为记忆节点。

### 设计约束
- **hook 是 best-effort**：联动失败不阻塞主流程，log warn 即可
- **hook 注册是显式的**：不用反射/magic，一个 hookRegistry map 手动注册
- **本阶段只做两个 hook**：`spark.completed → memory.create` 和 `task.done → memory.create`

### 实现要求

1. **Hook 注册表**
   ```go
   type ProtocolHook func(ctx context.Context, event map[string]interface{}) error

   type HookRegistry struct {
       hooks map[string][]ProtocolHook // event_type → handlers
   }
   ```
   - `Register(eventType string, fn ProtocolHook)`
   - `Fire(ctx context.Context, eventType string, event map[string]interface{})` — 遍历调用，error 只 log

2. **spark.completed hook**
   - 当 spark 协议完成时（event_type = `spark.completed`）
   - 自动创建一个 MemoryNode：title = spark title, content = spark summary, tags = ["spark", spark_id]
   - 写入 lifememory.Store（用 3.1 的 PGStore 或 MemStore）

3. **task.done hook**
   - 当 FSM 转换到 StateDone 时
   - 自动创建一个 MemoryNode：title = task title, content = task summary (从最新 attempt 取), tags = ["task", task_id]
   - 只对有 summary 的 done 任务触发，无 summary 的跳过

4. **集成点**
   - TransitionWithAudit 成功后调用 `hookRegistry.Fire(ctx, "task.fsm_transition", ...)`
   - 或者在 CompleteTask handler 里直接调用——取决于哪个更简洁，Z1 自行决定

### 文件
- 新建 `internal/orchestrator/protocol_hooks.go` — HookRegistry + spark/task hook 实现
- 新建 `internal/orchestrator/protocol_hooks_test.go`
- 修改 CompleteTask 或 TransitionWithAudit — hook 调用点

### 测试
- hook 注册 + fire 基本流
- spark.completed → memory node 创建（mock store）
- task.done 有 summary → 创建；无 summary → 跳过
- hook panic 不崩主流程

### 验收标准
- `go test ./internal/orchestrator/... -count=1` 全绿
- hook 失败不阻塞任务状态转换

---

## 3.4 Keeper LLM 两段式决策

### 问题
keeper 角色目前是纯状态标签，没有决策能力。按决策 D1（6-23），keeper 必须接入 LLM，但采用两段式：LLM 提议 → 确定性规则拍板。

### 目标
实现 keeper 的 LLM 调用框架：多源 fallback chain、提议-拍板两段式、结果审计。

### 设计约束
- **LLM 不做最终决策**。LLM 输出是 proposal，规则引擎（ironlaw）做 accept/reject
- **多源 fallback**：本地小模型 → groq → Nvidia → Gemini 免费 → 付费 API
- **keeper 不可派活**。keeper 是终端执行者，不调用子代理
- **接口抽象**：本阶段只实现接口 + 一个 mock provider，真实 provider 后续补

### 实现要求

1. **LLM Provider 接口**
   ```go
   type LLMProvider interface {
       Name() string
       Chat(ctx context.Context, messages []ChatMessage) (*ChatResponse, error)
       Available() bool  // 健康检查
   }

   type ChatMessage struct {
       Role    string `json:"role"`    // system | user | assistant
       Content string `json:"content"`
   }

   type ChatResponse struct {
       Content    string  `json:"content"`
       Provider   string  `json:"provider"`   // 实际使用的 provider name
       LatencyMs  int64   `json:"latency_ms"`
       TokensUsed int     `json:"tokens_used,omitempty"`
   }
   ```

2. **Fallback Chain**
   ```go
   type FallbackChain struct {
       providers []LLMProvider
   }
   func (fc *FallbackChain) Chat(ctx context.Context, msgs []ChatMessage) (*ChatResponse, error)
   ```
   - 按顺序尝试，第一个 Available() && Chat 成功的返回
   - 全部失败返回 error

3. **两段式 Keeper Decision**
   ```go
   type KeeperDecisionRequest struct {
       Context     string                 `json:"context"`      // 当前状态描述
       Question    string                 `json:"question"`     // 需要决策的问题
       Options     []string               `json:"options"`      // 可选动作
       Constraints map[string]interface{} `json:"constraints"`  // 铁律约束
   }

   type KeeperDecisionResult struct {
       Proposal      string `json:"proposal"`       // LLM 建议
       FinalDecision string `json:"final_decision"` // 规则拍板后的决策
       Accepted      bool   `json:"accepted"`       // 规则是否接受了 LLM 建议
       Reason        string `json:"reason"`          // 接受/拒绝理由
       Provider      string `json:"provider"`        // 使用的 LLM provider
   }
   ```
   - LLM 输出 proposal → 传入 rule checker → 输出 final decision
   - rule checker 本阶段用简单白名单：proposal 在 Options 里则 accept，否则 reject（选第一个 option 作为 default）

4. **Mock Provider**
   - `MockLLMProvider`：可配置返回值，用于测试
   - 不实现真实 HTTP 调用（groq/Nvidia/Gemini），只留接口

5. **审计**
   - 每次 keeper decision 写入 events 表：event_type = `keeper.decision`
   - payload 包含 request + result 全量

### 文件
- 新建 `internal/keeper/llm.go` — LLMProvider 接口, FallbackChain, ChatMessage/ChatResponse
- 新建 `internal/keeper/decision.go` — KeeperDecisionRequest/Result, MakeDecision 函数
- 新建 `internal/keeper/llm_test.go` — mock provider + fallback chain 测试
- 新建 `internal/keeper/decision_test.go` — 两段式决策测试

### 测试
- FallbackChain：第一个 provider 挂 → 自动切第二个
- FallbackChain：全挂 → 返回 error
- MakeDecision：LLM proposal 在 options 里 → accepted
- MakeDecision：LLM proposal 不在 options 里 → rejected, fallback to default
- MakeDecision：LLM 调用失败 → 用 default option

### 验收标准
- `go test ./internal/keeper/... -count=50` 全绿无 race
- 真实 LLM 不可用时系统不崩（graceful degrade）

---

## 3.5 Memory 沉淀 API

### 问题
目前没有 HTTP API 让 agent 主动写入记忆。lifememory.Store 是 Go 接口，外部无法调用。

### 目标
提供 REST API 让 agent 创建/查询/删除记忆节点。

### 实现要求

1. **路由**
   - `POST /memory/nodes` — 创建节点
   - `GET /memory/nodes?tag=xxx&from=RFC3339&to=RFC3339&q=keyword&limit=50` — 查询
   - `GET /memory/nodes/{nodeID}` — 单个节点
   - `DELETE /memory/nodes/{nodeID}` — 删除

2. **与 3.1 PGStore 集成**
   - handler 持有 `lifememory.TimelineStore` 实例
   - 初始化时根据 DB 可用性选择 PGStore 或 MemStore fallback

3. **写入时触发 hook**
   - POST 创建节点后，fire `memory.created` event（3.3 的 HookRegistry）
   - DELETE 后 fire `memory.deleted` event

### 文件
- 新建 `internal/orchestrator/handler_memory.go` — CRUD handlers
- 新建 `internal/orchestrator/handler_memory_test.go`
- 修改 `cmd/orchestrator/main.go` — 注册路由

### 测试
- POST 创建 + GET 查回
- tag 过滤 + 时间范围过滤
- DELETE + 确认已删
- keyword search

### 验收标准
- `go test ./internal/orchestrator/... -count=1` 全绿
- `go vet ./...` 无新警告

---

## 执行顺序

```
3.1 (PG Store) → 3.2 (事件 API, 独立) → 3.3 (hook, 依赖 3.1) → 3.4 (keeper LLM, 独立) → 3.5 (memory API, 依赖 3.1+3.3)
```

建议分两批：
- **批次 A**: 3.1 + 3.2 + 3.4（互相独立，可并行）
- **批次 B**: 3.3 + 3.5（依赖 3.1）

## 通用约束

- 所有新代码 `go vet` 无警告
- 新 handler 注册到 `cmd/orchestrator/main.go`
- migration 放 `internal/db/postgres.go` auto-migration 数组（与 Phase 2 一致）
- 测试用 mock / MemStore，PG 测试需 DATABASE_URL（无则 skip）
- 不动 Phase 1-2 已有代码的行为，只做增量
- `internal/keeper/` 是新 package，不放 orchestrator 下（keeper 是独立角色）

## Z1 自主权

- 如果读代码后发现 3.3 的 hook 集成点放在别处更自然（比如 scanner 而非 intake），自行调整
- 3.4 的 rule checker 如果觉得白名单太简单，可以加正则/关键词过滤，但不做复杂推理
- 每个子任务做完跑 `go test ./... -count=1`，批次 A/B 各做完后告知 C1 审
