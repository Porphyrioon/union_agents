# Protocol Alignment — Go ↔ TS 协议对照

Phase 4.3 产出。对照 Go (`union_agents`) 与 TS (`@omima/protocol`) 两侧的协议定义，标注字段差异与 source of truth。**不改代码**，为后续 monorepo 合并提供依据。

数据来源：直接读两侧源文件。生成日期 2026-06-23。

## 协议模块总览

| 协议 | Go 位置 | TS 位置 | 状态 |
|------|---------|---------|------|
| Asset Ledger (完整) | `internal/protocol/ledger.go` | `@omima/protocol/src/ledger/schema.ts` | ✅ 已对齐（TS 是 source of truth） |
| Asset (精简子集) | `packages/asset-substrate/protocol/asset.go` | （无） | ⚠️ Go 独有，与完整版发散 |
| Memory | `packages/asset-substrate/protocol/memory.go` | （无） | Go 独有 |
| Spark | `packages/asset-substrate/protocol/spark.go` | （无） | Go 独有 |
| Seat | `packages/asset-substrate/protocol/seat.go` | （无） | Go 独有 |
| Collab | `packages/asset-substrate/protocol/collab.go` | （无） | Go 独有 |
| OB | `packages/asset-substrate/protocol/ob.go` | （无） | Go 独有 |

**结论**：TS `@omima/protocol` 目前只实现了 ledger 一个子模块。Go 侧的 6 个协议（asset/memory/spark/seat/collab/ob）在 TS 侧缺失，未来合并时需决定是补 TS 实现还是仅保留 Go。

## 1. Asset Ledger（已对齐）

### Source of truth

**TS 侧**。Go `internal/protocol/ledger.go:12` 已注释 `source-of-truth: D:/OMIMA/packages/protocol/src/ledger/schema.json`。Go 侧 v0.0.1 手写同步，v0.0.2 计划 codegen。

### 字段对照

| 字段 | Go (`internal/protocol/ledger.go`) | TS (`schema.ts`) | 一致 |
|------|-----------------------------------|------------------|------|
| asset_id | `string` | `string` | ✅ |
| asset_type | `string` | `AssetType = KnownAssetType \| string` | ✅ (TS 更严格，有已知枚举) |
| content_hash | `string` | `string` | ✅ |
| owner | `string` | `string` | ✅ |
| privacy_level | `PrivacyLevel` (private/family/public) | `"private" \| "family" \| "public"` | ✅ |
| processing_status | `ProcessingStatus` (raw/staging/derived/archived) | `"raw" \| "staging" \| "derived" \| "archived"` | ✅ |
| provenance | `Provenance` struct | `Provenance` interface | ✅ |
| provenance.source | `string` | `string` | ✅ |
| provenance.ingested_at | `time.Time` | `string` (ISO8601) | ⚠️ 类型差异（Go time ↔ TS string，JSON 序列化后一致） |
| provenance.ingested_by | `string` | `string` | ✅ |
| provenance.derived_from | `[]string` | `string[]?` | ✅ |
| title | `string,omitempty` | `string?` | ✅ |
| tags | `[]string,omitempty` | `string[]?` | ✅ |
| related | `[]string,omitempty` | `string[]?` | ✅ |
| created_at | `time.Time` | `string` | ⚠️ 类型差异（同上） |
| updated_at | `time.Time` | `string` | ⚠️ 类型差异（同上） |

### AssetType 枚举差异

TS `schema.ts` 定义 12 个已知类型：credential, identity, education, policy, tech-credential, service-password, document, note, health-record, finance-record, family-archive, memory-note。

Go `ledger.go` 的 `AssetType` 是裸 `string`（无枚举常量）。Go `asset.go`（精简版）只定义 5 个：credential, identity, policy, document, memory-note。

**发散点**：TS 有 12 个，Go 精简版有 5 个，Go 完整版无枚举。合并时应以 TS 的 12 个为 source of truth，Go 补齐枚举常量。

### Schema 验证

- TS：用 `ajv` 编译 `schema.json`，`isAssetLedgerEntry()` 运行时验证
- Go：用 `gojsonschema`（`xeipuuv/gojsonschema`）验证 `testdata/schema.json`（embed）

两侧都基于 JSON Schema 验证，schema 文件应保持同步（目前手写，v0.0.2 codegen）。

### Bridge（TS 独有）

TS `bridge.ts` 提供 `recordEnvelopeToLedgerEntry()`——将旧版 `LegacyRecordEnvelope` 转为 `AssetLedgerEntry`，含 `LEGACY_RECORD_TYPE_TO_ASSET_TYPE` 映射。Go 侧无对应 bridge 逻辑。这是 TS 侧的迁移辅助工具，Go 侧暂不需要。

## 2. Asset 精简子集（Go 独有，与完整版发散）

`packages/asset-substrate/protocol/asset.go` 定义了第二个 `AssetLedgerEntry`，与 `internal/protocol/ledger.go` 的完整版**字段发散**：

| 字段 | 完整版 (`internal/protocol`) | 精简版 (`packages/.../protocol`) |
|------|----------------------------|----------------------------------|
| asset_id | ✅ | ✅ |
| asset_type | ✅ | ✅ |
| content_hash | ✅ | ✅ |
| owner | ✅ | ✅ |
| title | ✅ | ✅ |
| created_at | ✅ | ✅ |
| updated_at | ✅ | ✅ |
| privacy_level | ✅ | ❌ 缺失 |
| processing_status | ✅ | ❌ 缺失 |
| provenance | ✅ | ❌ 缺失 |
| tags | ✅ | ❌ 缺失 |
| related | ✅ | ❌ 缺失 |

**source of truth**：完整版（`internal/protocol/ledger.go`，与 TS 对齐）。精简版是 asset-substrate keeper agents 用的最小子集，应视为内部实现细节，**不应作为跨语言协议契约**。

**合并建议**：`packages/asset-substrate/protocol/asset.go` 的 `AssetLedgerEntry` 应重命名（如 `AssetSummary`）或直接引用 `internal/protocol` 的完整版，避免两个同名类型发散。

## 3. Memory / Spark / Seat / Collab / OB（Go 独有）

这 5 个协议模块只存在于 Go `packages/asset-substrate/protocol/`，TS 侧无对应。

| 协议 | Go 导出类型 | 用途 |
|------|------------|------|
| Memory | `MemoryEntry`, `MemoryStore` | 记忆条目存储（注：与 Phase 3.1 的 `lifememory` 不同，这是 asset-substrate 内部的简单 k-v） |
| Spark | `Spark`, `SparkFeedback`, `SparkStore` | 火花协议（创意/决策记录） |
| Seat | `Seat`, `Op`, `SeatStore`, `Authorize()` | 席位协议（角色授权） |
| Collab | `CollaborationRequest`, `CollaborationResponse` | 协作请求/响应 |
| OB | `SourceRef`, `OBOutput` | OB 输出协议 |

**合并建议**：这些是 UnionAgents 特有的协议，OMIMA 融合时需决定：
- 若 OMIMA 需要这些能力 → 在 TS `@omima/protocol` 补对应模块
- 若仅 Go 侧使用 → 保留 Go 独有，不强制 TS 镜像

## 合并优先级建议

1. **P0**：统一 `AssetLedgerEntry`——消除 Go 侧两个同名类型的发散（重命名精简版或引用完整版）
2. **P1**：Go 补齐 `AssetType` 12 个枚举常量（对齐 TS）
3. **P2**：schema.json codegen（v0.0.2，消除手写同步漂移）
4. **P3**：决定 5 个 Go 独有协议是否需要 TS 镜像

## 附：import-map 修正

`docs/import-map.md` 称"第三方依赖仅 pgx + gorilla"，遗漏了 `github.com/xeipuuv/gojsonschema`（`internal/protocol/ledger.go` 用于 JSON Schema 验证）。实际第三方依赖为三个：pgx、gorilla/websocket、gojsonschema。
