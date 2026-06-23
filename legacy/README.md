# legacy/ — 归档与顶层目录状态索引

Phase 4.1 产出。记录 `union_agents/` 顶层每个目录的状态，区分活跃代码、已迁移的旧实现、部署配置、产物目录。

## 活跃 Go 代码（module `github.com/konspace/***REMOVED***-go`）

| 目录 | 状态 | 说明 |
|------|------|------|
| `cmd/` | active | 7 个 binary 入口（brain/gateway/hermes-bridge/ils/ob/orchestrator/uas） |
| `internal/` | active | orchestrator/gateway/keeper/agent/db/ironlaw/protocol/uasclient/boundary/models |
| `packages/` | active | asset-substrate（lifememory/crypto/audit/quorum/decision/protocol/agents） |

## 部署与配置（active，非 Go 代码）

| 目录 | 状态 | 说明 |
|------|------|------|
| `config/` | active | 运行时配置文件 |
| `deploy/` | active | 部署配置（含 canvas-nginx.conf） |
| `scripts/` | active | 部署/运维脚本（含 deploy_canvas.ps1） |
| `docs/` | active | 项目文档 |
| `skills/` | active | agent skill 定义 |
| `migrations/` | active | SQL 迁移（历史 Python 时代 schema，Go 侧 schema 在 internal/db/postgres.go 的 auto-migration 数组） |
| `examples/` | active | demo 样例 |

## 产物目录（gitignore 候选，非源码）

`bin/` `dist/` `output/` `backup/` `backups/` — 构建产物与备份，不应计入源码审计。

## 已迁移的旧 Python 实现（residual，未移动）

以下目录是 UnionAgents 早期 Python 实现，功能已全部迁入 Go 的 `internal/` 或 `packages/`。**保留原位未移动**，因为顶层 `pyproject.toml` + `tests/*.py` 仍引用它们，移动会破坏 Python 构建（不影响 Go 构建）。待 Python 项目正式下线时统一清理。

| 目录 | 内容 | Go 去向 |
|------|------|---------|
| `iron_law/` | ILS 铁律 Python 实现（decomposer/context/rules） | `internal/ironlaw/` |
| `orchestrator/` | Python 调度器（dag/scanner/policy） | `internal/orchestrator/` |
| `launcher/` | Python daemon 启动器 | `cmd/` 各 binary |
| `worker/` | Python cc_worker/executor | `internal/agent/` + `cmd/` |
| `rag_service/` | Python RAG 检索服务 | （未迁入 Go，独立服务） |
| `streaming_gateway/` | Python 流式网关 | `internal/gateway/` + `cmd/gateway/` |
| `tests/` | Python 测试（针对上述旧实现） | Go 测试在各包 `*_test.go` |
| `examples/` | Python demo | （Go demo 见 cmd/） |

## 活跃前端/独立项目（非 Go，非残留）

| 目录 | 状态 | 说明 |
|------|------|------|
| `canvas/` | active | TS 前端项目（有 package.json，deploy/canvas-nginx.conf 引用） |
| `canvas-native/` | active | Rust 原生截图工具 |

## legacy/ 目录本身

存放已确认废弃的探索性原型：
- `brain-python/` — 早期 Python brain 原型，活跃实现已迁入 `cmd/brain/`
- `hermes-uas-plugin/` — 早期 hermes 插件原型

## Phase 4.1 处理记录

- 删除 `plugins/`（空目录，无内容）
- 其余残留目录保留原位，原因见上"已迁移的旧 Python 实现"
- 不移动任何含 .go 文件的目录（经核实，上述残留目录均无 .go 文件）

## 运行时规则

Go-only UAS runtime, OB-only communications, no plaintext secrets in committed docs.
