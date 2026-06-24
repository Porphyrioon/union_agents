# 跨基地 Memory 同步设计

**日期：** 2026-06-24
**状态：** DRAFT

---

## §0 目标

让多个 UnionAgents 基地（各跑独立 PostgreSQL）之间的 life-memory 节点可同步，使任意基地的 agent 能查询到其他基地沉淀的记忆。

## §1 现状

### 当前架构

```
基地 A (JD-ECS)                    基地 B (H5/H6/...)
┌──────────────────┐              ┌──────────────────┐
│ Orchestrator:8000│              │ Orchestrator:8000│
│   ↓              │              │   ↓              │
│ PGStore          │              │ PGStore          │
│ life_memory_nodes│              │ life_memory_nodes│
│ (无 base_id)     │              │ (无 base_id)     │
└──────────────────┘              └──────────────────┘
       ↑ 无连接 ↑
```

### 三个独立记忆系统

| 系统 | 位置 | 存储 | 用途 |
|------|------|------|------|
| Life-Memory | Go `lifememory` package | PostgreSQL `life_memory_nodes` | agent 记忆沉淀（主要） |
| Protocol KV Memory | Go `protocol/memory.go` | 仅 MemStore（无 PG） | asset-substrate 内部 KV |
| RAG Case Memory | Python `rag_service/` | PostgreSQL `cases` + pgvector | 铁律案例召回 |

### 已有 peer_sync

`internal/orchestrator/peer_sync.go` 实现了 agent 发现同步：
- 每 30s GET `{peer}/agents?scope=local`
- 结果缓存 5 分钟
- **不涉及 memory 同步**

### 核心缺口

| 缺口 | 说明 |
|------|------|
| 无 base_id | `life_memory_nodes` 表无基地标识，无法区分节点来源 |
| 无 memory sync 协议 | peer_sync 只做 agent 发现 |
| ID 冲突风险 | `mem_<nanoid>` 在不同基地可能重复 |
| 无冲突解决 | 并发写同一逻辑记忆无处理 |
| 两套 memory 互不连接 | Go life-memory 和 Python RAG case memory 无交集 |

## §2 设计方案

### §2.1 Schema 变更：base_id

```sql
ALTER TABLE life_memory_nodes
  ADD COLUMN base_id TEXT NOT NULL DEFAULT 'local';

CREATE INDEX idx_life_memory_nodes_base_id
  ON life_memory_nodes (base_id);
```

- `base_id` 由 orchestrator 启动时从 `BASE_ID` env var 读取
- 默认值 `'local'` 兼容单基地模式
- 现有节点全部标记为 `'local'`，后续由各自基地重新标记

### §2.2 全局唯一 ID

当前 ID 格式：`mem_<base36(nanoid)>`

改为：`mem_{base_id}_{nanoid}`

```
mem_jd-ecs_abc123
mem_h5_xyz789
```

- `base_id` 作为 ID 前缀，保证全局唯一
- `MemStore`（测试用）仍用简单 ID，不受影响
- `PGStore` 的 Insert 方法需感知 base_id

### §2.3 Sync 协议

**模式：Pull-based（拉取）**，沿用 peer_sync 的轮询模式。

新增 endpoint：`GET /memory/sync?since={timestamp}`

返回 `since` 之后所有新增/更新/删除的节点（含 tombstone）。

```json
{
  "nodes": [
    {"id": "mem_h5_abc", "title": "...", "content": "...", "tags": [...],
     "base_id": "h5", "created_at": "...", "updated_at": "..."},
    ...
  ],
  "tombstones": [
    {"id": "mem_jd-ecs_xyz", "deleted_at": "2026-06-24T10:00:00Z"},
    ...
  ],
  "server_time": "2026-06-24T12:00:00Z"
}
```

### §2.4 Tombstone 机制

删除操作不立即物理删除，而是标记为 tombstone：

```sql
ALTER TABLE life_memory_nodes
  ADD COLUMN deleted_at TIMESTAMPTZ;
```

- `deleted_at IS NULL` → 存活节点
- `deleted_at IS NOT NULL` → tombstone（已删除标记）
- Tombstone 保留 30 天后物理清理
- Sync 时 tombstone 也会同步，确保远端删除操作传播

### §2.5 Sync Engine

**新建文件：** `internal/orchestrator/memory_sync.go`

```go
// MemorySyncEngine pulls memory nodes from peer orchestrators
// and merges them into the local store.
type MemorySyncEngine struct {
    localStore  lifememory.TimelineStore
    baseID      string
    peers       []string          // peer orchestrator URLs
    httpClient  *http.Client
    lastSync    map[string]time.Time  // per-peer cursor
}

// RunMemorySyncLoop runs periodically (every 60s).
func (e *MemorySyncEngine) RunMemorySyncLoop(ctx context.Context)
```

**同步流程：**
1. 每 60s 对每个 peer 调用 `GET /memory/sync?since={lastSync[peer]}`
2. 收到节点列表后，按以下规则合并：
   - 本地不存在 → INSERT（保留远端 base_id + ID）
   - 本地存在且 `UpdatedAt` 较新 → 跳过（本地为准）
   - 本地存在且远端较新 → UPDATE
3. 收到 tombstone → 软删除本地对应节点
4. 更新 `lastSync[peer]` 为 `server_time`
5. 冲突解决：**Last-Write-Wins**（按 `UpdatedAt`）

### §2.6 冲突解决策略

v4.0 采用 **Last-Write-Wins (LWW)**：
- 两个基地修改同一 ID 的节点，以 `UpdatedAt` 较新的为准
- 无合并逻辑（tags 不做 union，title/content 不做 merge）
- 这是最简单的策略，适合 v4.0；v4.1 可引入 CRDT 或 tag-based merge

### §2.7 配置

```env
# .env / env-template 新增
BASE_ID=jd-ecs                           # 本基地唯一标识
PEER_ORCHESTRATORS=http://h5:8000,...     # 已有，复用
MEMORY_SYNC_INTERVAL=60                  # 同步间隔（秒），默认 60
MEMORY_SYNC_TOMBSTONE_TTL=720h           # tombstone 保留时长，默认 30 天
```

## §3 API 变更

### 新增 endpoint

| Method | Path | 说明 |
|--------|------|------|
| GET | `/memory/sync?since={RFC3339}` | 增量同步：返回 since 之后变更的节点 + tombstone |

### 现有 endpoint 变更

| Method | Path | 变更 |
|--------|------|------|
| POST | `/memory/nodes` | 自动生成 `mem_{base_id}_{nanoid}` 格式 ID |
| GET | `/memory/nodes` | 新增 `?base_id=xxx` 过滤参数 |
| GET | `/memory/nodes/{id}` | 无变更 |

## §4 文件清单

| 操作 | 文件 | 说明 |
|------|------|------|
| 新建 | `internal/orchestrator/memory_sync.go` | Sync engine |
| 新建 | `internal/orchestrator/memory_sync_test.go` | Sync engine 测试 |
| 新建 | `internal/orchestrator/handler_memory_sync.go` | `/memory/sync` endpoint |
| 新建 | `internal/orchestrator/handler_memory_sync_test.go` | endpoint 测试 |
| 修改 | `internal/orchestrator/handler_memory.go` | ID 格式改为 `mem_{base_id}_{nanoid}`；新增 base_id 过滤 |
| 修改 | `internal/db/postgres.go` | DDL 加 `base_id` 列 + `deleted_at` 列 + 索引 |
| 修改 | `internal/orchestrator/main.go` | 启动时读 `BASE_ID`，初始化 `MemorySyncEngine` |
| 修改 | `deploy/env-template` | 新增 `BASE_ID`、`MEMORY_SYNC_INTERVAL` |

## §5 不做什么（v4.0 范围外）

- Python RAG case memory 同步（独立系统，v4.1 再考虑连接）
- CRDT 或复杂冲突合并（v4.0 用 LWW）
- 实时推送（v4.0 用轮询，v4.1 可考虑 WebSocket push）
- Protocol KV Memory 同步（仅 MemStore，无 PG）
- 跨基地 memory 查询聚合 API（v4.0 各基地独立查询自己的 + 同步来的副本）

## §6 验收标准

1. 两个基地部署后，基地 A 写入的 memory 节点在 60s 内出现在基地 B
2. 删除操作（tombstone）正确传播到所有 peer
3. 并发写同一 ID 的节点，以 UpdatedAt 较新的为准，不丢数据
4. `BASE_ID` 未设置时降级为单基地模式（不启动 sync loop）
5. `go test ./internal/orchestrator/... -count=50 -race` 全绿
6. 现有 memory CRUD API 不回归
