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

## 已迁移的旧 Python 实现（2026-07-02 归档完成）

以下目录是 UnionAgents 早期 Python 实现，功能已全部迁入 Go 的 `internal/` 或 `packages/`。之前"保留原位未移动"是因为顶层 `pyproject.toml` + `tests/*.py` 仍引用它们；这次逐个核实了引用关系后，**已归档进 `legacy/`**，并同步清理了 `pyproject.toml` 的 `[tool.setuptools.packages.find]`（去掉 `orchestrator*`/`streaming_gateway*`/`worker*`，保留 `iron_law*`）。

核实方式：先用 `curl .../health` 实测确认 H5 上真正跑的是 Go 版本（`"service":"***REMOVED***-go-orchestrator"`/`"***REMOVED***-go-gateway"`），再逐个 grep 每个 Python 模块的调用方，只归档确认无生产依赖、且只被"已随之归档的死代码"引用的部分。

| 目录/文件 | 内容 | Go 去向 | 去处 |
|------|------|---------|------|
| `orchestrator/` | Python 调度器（dag/scanner/policy） | `internal/orchestrator/` | `legacy/orchestrator-python/` |
| `launcher/` | Python daemon 启动器 | `cmd/` 各 binary | `legacy/launcher-python/`（systemd 早已切到 Node `launcher.js`，Python 版更早就没人用了） |
| `worker/` | Python cc_worker/executor | `internal/agent/` + `cmd/` | `legacy/worker-python/` |
| `streaming_gateway/` | Python 流式网关 | `internal/gateway/` + `cmd/gateway/` | `legacy/streaming-gateway-python/` |
| `iron_law/intake.py`、`rules.py`、`decomposer_router.py` | 挂在已死 Python orchestrator 上的任务准入路由（Go 侧对应 `internal/ironlaw/validator.go`、`pre_intake.go`、`task_category.go`，逻辑已完整移植，见 `gateExemptTaskTypes` 等） | `internal/ironlaw/` | `legacy/iron-law-dead-intake/` |
| `deploy/systemd/orchestrator.service`、`gateway.service` | 指向 Python 版的旧 systemd 单元，已被 `deploy/ua-orchestrator.service`/`deploy/ua-gateway.service`（真正跑 Go 二进制）取代但没删 | — | `legacy/deploy-systemd-stale/` |

**`iron_law/` 未整体归档**——`context.py`（RAG 案例召回，调 `rag_service` 做 pgvector 语义检索）+ `hooks.py`/`ownership.py`/`intent_packet.py`/`participants.py`/`prompts.py`/`logging.py`/`decomposer.py`/`boundary/` 仍在原位，**这些不是"没清理干净"，是 Go 侧确实没有等价物**（语义向量检索这块 Go 没做），继续活跃使用，不要碰。`iron_law/__init__.py` 顶层 import 了 `hooks`/`ownership`/`intent_packet`/`participants`，这几个文件即使本身只被已归档的 `intake.py` 直接调用，也不能动——动了 `__init__.py` 会连带炸掉 `context.py` 的可导入性。

**`test_failure_modes.py` 部分函数会开始报错**——这个测试文件混了真实 HTTP 集成测试（打真活着的 Go orchestrator）和几个测试 Python `orchestrator` 内部实现（`scanner`/`state_machine`/`dag`/`acceptance`/`policy`）的单元测试（函数内 lazy import）。归档 `orchestrator/` 后，后者几个测试函数的 `from orchestrator.X import Y` 会 `ImportError`。本仓库没有 CI（无 `.github/` workflow），只有手动跑 `pytest` 才会触发，暂时保留原样未处理——这几个测试本来测的就是已死代码，要不要顺手删掉这几个函数或整体挪档，留给下一轮决定。

保留：
| 目录 | 状态 | 说明 |
|------|------|------|
| `rag_service/` | active | Python RAG 检索服务，被 `iron_law/context.py` 调用，独立服务，无 Go 等价物 |
| `tests/` | active（部分） | 剩余测试仍覆盖 `iron_law` 活跃部分和真实 HTTP 集成路径 |
| `examples/` | active | Python demo |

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
