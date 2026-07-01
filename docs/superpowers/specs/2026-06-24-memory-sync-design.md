# 跨基地 Life-Memory 同步设计（非 Vault）

**日期：** 2026-06-24
**状态：** ✅ v1 已实施（2026-07-01，见下方"实施偏差"）
**审查修正（X1）：** 限定为 life-memory / working memory / agent sediment 同步 v0。**不碰 vault**——密码、凭证、身份、家庭敏感资产不在此同步范围。

## 实施偏差（2026-07-01，相对本 DRAFT 的范围调整）

实施时对照代码现状发现本 DRAFT 的两处假设不成立，v1 据此简化：

1. **§2.2 全局唯一 ID 方案未实施**——`life_memory_nodes.id` 实际是 `uuid DEFAULT gen_random_uuid()`，不是 `mem_<nanoid>`；UUID 已经全局唯一，不需要 `mem_{base_id}_{nanoid}` 前缀方案。
2. **§2.4 Tombstone / 软删除未实施**——评估后认为改动 `Delete` 语义（硬删除→软删除）跨越 `PGStore`/`MemStore`/`Store` 接口的改动面和回归风险，与"删除同步"这个低频场景的价值不成正比。v1 只同步新增/更新，删除不跨基地传播；这是明确的范围裁剪，不是遗漏。
3. **§2.7.3 独立 peer 白名单未实施**——v1 用共享 HMAC secret（`MEMORY_SYNC_AUTH_SECRET`）本身作为信任边界，未叠加 `PEER_ORCHESTRATORS` 反向校验调用方身份。持有 secret 即可拉取，这是有意的 v1 范围裁剪。
4. **§2.7.5 审计日志未实施**——sync 请求目前只有 `slog` 级别的日志，未写入 `events` 表的 `memory.sync` 审计事件。

实际交付：`base_id` 列 + `GET /memory/sync?since=` 拉取端点（HMAC 鉴权）+ `MemorySyncEngine`（LWW 合并），详见 `docs/superpowers/specs/2026-07-01-memory-system-grand-unification.md` §3.3。

---

## §0 目标与范围

### 同步范围

让多个 UnionAgents 基地（各跑独立 PostgreSQL）之间的 **life-memory 节点**可同步，使任意基地的 agent 能查询到其他基地沉淀的工作记忆。

### 明确不同步的内容（X1 审查边界）

| 类型 | 是否同步 | 原因 |
|------|---------|------|
| life-memory（动态沉淀） | ✅ 同步 | 低隐私、高频、工作记忆 |
| working memory（agent 状态） | ✅ 同步 | 跨基地 agent 协作需要 |
| agent sediment（经验积累） | ✅ 同步 | 跨基地复用经验 |
| **vault（凭证/密码）** | ❌ 不同步 | 高隐私、低频、高价值，LWW 不够 |
| **身份资产** | ❌ 不同步 | 不可降级为 LWW 副本 |
| **家庭敏感资产** | ❌ 不同步 | 隐私风险，metadata 本身泄漏行为模式 |

> **X1 审查结论：** vault 是高隐私、低频、高价值；life-memory 是动态沉淀，两者不能混。LWW 对工作记忆能接受，对用户重要生活记忆/凭证/资产事实不够。本 spec 严格限定为非 vault 同步。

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

### §2.7 鉴权与信任边界（X1 审查新增）

**问题：** 跨基地同步在公网传输 memory 内容。即使限定为非 vault，metadata 本身（base_id、更新时间、删除记录、同步频率）也会泄漏行为模式。

**v4.0 方案：**

1. **Peer 鉴权**：`/memory/sync` endpoint 复用现有 Gateway HMAC auth（`AUTH_SECRET`）。每个 peer 持有共享 secret，sync 请求带 HMAC token。未鉴权请求返回 401。

2. **传输加密**：sync 请求走 HTTPS（依赖 §HTTPS spec 的 nginx TLS termination）。明文 HTTP 不允许 sync。

3. **Peer 白名单**：`PEER_ORCHESTRATORS` env var 既是 peer 列表也是信任边界。只有白名单内的 peer 可以拉取 `/memory/sync`。非白名单请求即使带正确 token 也拒绝。

4. **内容过滤**：sync engine 只同步 `base_id != 'local'` 的节点（不回传本地的 vault 相关条目，即使它们错误地落入了 life_memory_nodes 表）。

5. **审计日志**：每次 sync 请求记录 `peer_base_id`、`node_count`、`tombstone_count`、`timestamp`。写入 `events` 表 `event_type='memory.sync'`。

### §2.8 配置

```env
# .env / env-template 新增
BASE_ID=jd-ecs                           # 本基地唯一标识
PEER_ORCHESTRATORS=https://h5:8000,...    # 已有，复用（注意：sync 必须走 HTTPS）
MEMORY_SYNC_INTERVAL=60                  # 同步间隔（秒），默认 60
MEMORY_SYNC_TOMBSTONE_TTL=720h           # tombstone 保留时长，默认 30 天
MEMORY_SYNC_AUTH_SECRET=<shared-hmac>    # 与 peer 共享的 HMAC secret
```

## §3 API 变更

### 新增 endpoint

| Method | Path | 说明 |
|--------|------|------|
| GET | `/memory/sync?since={RFC3339}` | 增量同步：返回 since 之后变更的节点 + tombstone（需 HMAC 鉴权） |

### 现有 endpoint 变更

| Method | Path | 变更 |
|--------|------|------|
| POST | `/memory/nodes` | 自动生成 `mem_{base_id}_{nanoid}` 格式 ID |
| GET | `/memory/nodes` | 新增 `?base_id=xxx` 过滤参数 |
| GET | `/memory/nodes/{id}` | 无变更 |

## §4 文件清单

| 操作 | 文件 | 说明 |
|------|------|------|
| 新建 | `internal/orchestrator/memory_sync.go` | Sync engine（含 peer 鉴权校验） |
| 新建 | `internal/orchestrator/memory_sync_test.go` | Sync engine 测试（含鉴权失败用例） |
| 新建 | `internal/orchestrator/handler_memory_sync.go` | `/memory/sync` endpoint（HMAC auth middleware） |
| 新建 | `internal/orchestrator/handler_memory_sync_test.go` | endpoint 测试（含 401/403 用例） |
| 修改 | `internal/orchestrator/handler_memory.go` | ID 格式改为 `mem_{base_id}_{nanoid}`；新增 base_id 过滤 |
| 修改 | `internal/db/postgres.go` | DDL 加 `base_id` 列 + `deleted_at` 列 + 索引 |
| 修改 | `internal/orchestrator/main.go` | 启动时读 `BASE_ID`，初始化 `MemorySyncEngine` |
| 修改 | `deploy/env-template` | 新增 `BASE_ID`、`MEMORY_SYNC_INTERVAL`、`MEMORY_SYNC_AUTH_SECRET` |

## §5 不做什么（v4.0 范围外）

- **Vault 同步**——密码、凭证、身份、家庭敏感资产永远不在此 spec 范围（X1 硬边界）
- Python RAG case memory 同步（独立系统，v4.1 再考虑连接）
- CRDT 或复杂冲突合并（v4.0 用 LWW，仅适用于工作记忆）
- 实时推送（v4.0 用轮询，v4.1 可考虑 WebSocket push）
- Protocol KV Memory 同步（仅 MemStore，无 PG）
- 跨基地 memory 查询聚合 API（v4.0 各基地独立查询自己的 + 同步来的副本）
- 端到端内容加密（v4.0 依赖 TLS 传输加密；v4.1 可考虑字段级加密）

## §6 验收标准

1. 两个基地部署后，基地 A 写入的 life-memory 节点在 60s 内出现在基地 B
2. 删除操作（tombstone）正确传播到所有 peer
3. 并发写同一 ID 的节点，以 UpdatedAt 较新的为准，不丢数据
4. `BASE_ID` 未设置时降级为单基地模式（不启动 sync loop）
5. `/memory/sync` 无 HMAC token 返回 401；非白名单 peer 返回 403
6. sync 请求走 HTTPS，明文 HTTP 请求被拒绝
7. vault 相关条目（即使误入 life_memory_nodes）不被同步
8. 每次 sync 写入 `memory.sync` 审计事件
9. `go test ./internal/orchestrator/... -count=50 -race` 全绿
10. 现有 memory CRUD API 不回归
