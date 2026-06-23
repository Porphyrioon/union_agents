# Import Map — Go 包路径与依赖关系

Phase 4.2 产出。记录 `union_agents` (module `github.com/konspace/***REMOVED***-go`) 全部 25 个 Go 包的导入路径、可见性、内部依赖。

数据来源：`go list -f '{{.ImportPath}}|{{join .Imports ","}}' ./...`，过滤同 module 内依赖。生成日期 2026-06-23。

## 可见性规则

- **internal/**：Go 语言级 `internal` 约束——只能被 `github.com/konspace/***REMOVED***-go/...` 内的包导入。外部 module 无法导入。
- **packages/**：public API surface，可被外部 module 导入（未来 OMIMA 融合时 TS 侧或其他 Go 服务可引用）。
- **cmd/**：binary 入口，不被其他包导入（只导出 `main`）。

## 依赖图（同 module 内）

下表 "依赖" 列只列同 module 内的包，省略标准库与第三方（pgx/gorilla 等）。

### cmd/ — 7 个 binary 入口

| 包 | 依赖 |
|----|------|
| `cmd/brain` | `internal/uasclient` |
| `cmd/gateway` | `internal/boundary`, `internal/db`, `internal/gateway` |
| `cmd/hermes-bridge` | （无内部依赖） |
| `cmd/ils` | `internal/agent`, `internal/boundary`, `internal/ironlaw`, `internal/uasclient` |
| `cmd/ob` | （无内部依赖） |
| `cmd/orchestrator` | `internal/boundary`, `internal/db`, `internal/orchestrator`, `packages/asset-substrate/lifememory` |
| `cmd/uas` | `internal/agent`, `internal/boundary` |

### internal/ — 11 个内部包

| 包 | 依赖 | 说明 |
|----|------|------|
| `internal/agent` | （无） | agent 运行时 |
| `internal/boundary` | （无） | 边界快照 |
| `internal/db` | （无） | PG 连接 + schema migration |
| `internal/gateway` | （无） | WS 网关服务端 |
| `internal/ironlaw` | （无） | ILS 铁律校验 + 任务分类 |
| `internal/keeper` | （无） | keeper LLM 两段式决策（Phase 3.4） |
| `internal/models` | （无） | 数据模型（Task/Agent 等） |
| `internal/orchestrator` | `internal/ironlaw`, `packages/asset-substrate/lifememory` | 任务调度 + FSM + scanner + hooks |
| `internal/protocol` | （无） | 协议账本（ledger） |
| `internal/uasclient` | （无） | UAS 长连接客户端 |

### packages/asset-substrate/ — 7 个 public 包

| 包 | 依赖 | 说明 |
|----|------|------|
| `packages/asset-substrate` | （无） | 根包 |
| `packages/asset-substrate/agents/anniversary_keeper` | `lifememory`, `protocol` | 纪念日 keeper agent |
| `packages/asset-substrate/agents/memory_keeper` | `lifememory`, `protocol` | 记忆 keeper agent |
| `packages/asset-substrate/decision` | （无） | 决策协议 |
| `packages/asset-substrate/e2e` | （无） | e2e 测试 |
| `packages/asset-substrate/lifememory` | （无） | Life Memory 存储（PGStore/MemStore，Phase 3.1） |
| `packages/asset-substrate/protocol` | `decision` | asset/collab/memory/ob/seat/spark 协议 |
| `packages/asset-substrate/quorum` | （无） | 共识协议 |

## 规范化检查结论

1. **internal 约束遵守**：所有 `internal/` 包只被 `cmd/` 和同级 `internal/` 引用，无外部 module 能导入。✅
2. **packages/ 可外部导入**：`packages/asset-substrate/*` 无 `internal` 前缀，是 public API surface。✅
3. **无循环依赖**：`go list ./...` 成功返回（有环会报错）。最深的链是 `cmd/orchestrator → internal/orchestrator → packages/.../lifememory`，单向。✅
4. **跨层依赖**：`internal/orchestrator` 引用了 `packages/asset-substrate/lifememory`（public 包）。这是合法的（internal 可引用 public），但意味着 `lifememory` 的 API 变更会影响 `internal/orchestrator`。Phase 4 协议对齐（4.3）时应注意此耦合点。

## 第三方依赖（go.mod）

三个非标准库依赖：
- `github.com/jackc/pgx/v5` — PostgreSQL 驱动
- `github.com/gorilla/websocket` — WebSocket
- `github.com/xeipuuv/gojsonschema` — JSON Schema 验证（`internal/protocol/ledger.go`，与 TS `@omima/protocol` 的 ajv 对标）

保持精简，无其他第三方依赖。
