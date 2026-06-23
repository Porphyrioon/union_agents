# Phase 4: OMIMA + UnionAgents 融合

**Author:** C1 (终审/spec)
**Executor:** Z1
**Date:** 2026-06-23
**Prerequisite:** Phase 1-3 全部完成并审通过

---

## 目标

union_agents (Go) 长期并入 OMIMA monorepo。Phase 4 做第一步对齐：
- Go 侧包结构清理，去掉历史冗余
- 跨语言协议层 (Go `protocol/` ↔ TS `@omima/protocol`) 对齐
- 为后续 monorepo 合并打基础（不在本阶段做实际合并）

## 当前状态

**union_agents (Go):**
- 根 module: `github.com/konspace/***REMOVED***-go`
- `packages/asset-substrate/` — 核心资产层（lifememory, crypto, audit, quorum, decision, protocol/, agents/）
- `internal/` — orchestrator, gateway, keeper, agent, db, ironlaw, protocol, uasclient, boundary, models
- `cmd/` — brain, gateway, hermes-bridge, ils, ob, orchestrator, uas
- 顶层残留目录: agent/, asset-substrate/, cc-agent/, canvas/, canvas-native/, iron_law/, launcher/, orchestrator/, legacy/, plugins/

**OMIMA (TS pnpm monorepo):**
- packages: @omima/bot, @omima/core, @omima/docs, @omima/mcp-server, @omima/protocol, @omima/vault, @omima/web
- `@omima/protocol` 有 ledger/ 子模块，与 Go 侧 `internal/protocol/ledger.go` 对标

---

## 子任务

### 4.1 顶层残留目录归档

**做什么：** 顶层 `agent/`, `asset-substrate/`, `cc-agent/`, `iron_law/`, `orchestrator/`, `canvas/`, `canvas-native/`, `launcher/`, `plugins/` 这些是早期目录，功能已迁入 `packages/` 或 `internal/`。统一移入 `legacy/` 并在 `legacy/README.md` 记录每个目录的来源和迁移去向。

**验证：** `go build ./...` 和 `go test ./...` 不受影响（这些目录不在 Go module 路径里，或已无 .go 文件引用）。如果有引用，修复 import 而不是保留残留。

**行数预估：** ~0 Go 代码改动，~50 行文档

### 4.2 Go 包路径规范化

**做什么：** 检查 `packages/` 下的 Go 包是否都在 `go.mod` 的 module path 下正确导入。当前 `packages/asset-substrate/` 的导入路径是 `github.com/konspace/***REMOVED***-go/packages/asset-substrate/...`。

确认以下一致性：
1. 所有 `internal/` 包只被 `cmd/` 和同级 `internal/` 导入（Go internal 约束）
2. `packages/` 下的包可被外部导入（public API surface）
3. 没有循环依赖

输出一份 `docs/import-map.md`：每个包的导入路径 + 被谁依赖 + public/internal 标记。

**验证：** `go vet ./...` clean + import map 准确

**行数预估：** ~100 行文档

### 4.3 协议层对齐

**做什么：** Go 侧有两个 protocol 位置：
- `internal/protocol/ledger.go` — 内部协议账本
- `packages/asset-substrate/protocol/` — asset.go, collab.go, memory.go, ob.go, seat.go, spark.go

TS 侧 `@omima/protocol` 有 `ledger/` 子模块。

任务：
1. 读两侧协议定义，输出对照表 `docs/protocol-alignment.md`：每个消息类型/事件类型在 Go 和 TS 各自的定义位置 + 字段差异
2. 对于已发散的定义，标注哪一侧是 source of truth
3. 不改代码——只产出对照文档，让下一步（实际合并）有据可依

**验证：** 文档覆盖两侧所有 exported type/const

**行数预估：** ~200 行文档

### 4.4 cmd/ 入口清理

**做什么：** `cmd/` 下有 7 个 binary 入口。检查每个：
1. 是否还有对应的部署/使用场景
2. main.go 是否引用了已废弃的包
3. 有无 dead import 或 dead flag

输出 `docs/cmd-audit.md`：每个 cmd 的用途、部署位置、依赖的 internal/packages 包列表、是否活跃。

对 dead code 做清理（删除未使用的 import/flag，不删整个 cmd）。

**验证：** `go build ./cmd/...` 全部通过

**行数预估：** ~50 行代码清理 + ~80 行文档

### 4.5 OMIMA monorepo Go workspace 原型

**做什么：** 在 OMIMA monorepo 根目录下创建 `go.work` 文件（Go workspace），将 union_agents 作为 `use ../ua-workspaces/union_agents` 引入。验证 OMIMA 的 TS 构建和 union_agents 的 Go 构建互不干扰。

这是 monorepo 合并的最小可行验证——不移动文件，只证明两个项目可以共存在一个 workspace 下。

**验证：**
- OMIMA: `pnpm build` 和 `pnpm test` 通过
- union_agents: 从 go.work 上下文中 `go build ./...` 和 `go test ./...` 通过

**行数预估：** ~10 行 go.work + ~30 行文档

---

## 执行顺序

**Batch A (4.1 + 4.2 + 4.4):** 先清理，产出 import map 和 cmd audit。无代码风险。
**Batch B (4.3 + 4.5):** 依赖 Batch A 的 import map；协议对照 + workspace 原型。

## 设计决策需确认

1. **顶层残留目录**：移入 `legacy/` 还是直接删除？（我倾向移入 legacy，保留历史可追溯）
2. **go.work 位置**：放 OMIMA 根目录还是 ua-workspaces 根目录？（我倾向 OMIMA 根目录，因为长期 union_agents 并入 OMIMA）

## 铁律约束

- 不动 `internal/` 或 `packages/` 下的功能代码
- 不改 go.mod 的 module path（那是破坏性变更，留给正式合并）
- 不动 OMIMA 的 TS 代码
- Phase 4 产出以文档为主，代码改动限于清理
