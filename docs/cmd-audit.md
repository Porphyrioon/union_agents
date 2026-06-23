# cmd/ Audit — Binary 入口审计

Phase 4.4 产出。审计 `cmd/` 下 7 个 binary 入口的用途、部署位置、依赖、活跃度。

## 审计方法

- 每个 cmd 的 main.go 头部注释 + flag 定义确认用途
- `go list` 确认内部依赖（见 [import-map.md](import-map.md)）
- `go build ./cmd/...` + `go vet ./...` 确认无 dead import（Go 编译器强制无未使用 import）

## 审计结果

### cmd/brain — UAS AI 运行时
- **用途**：LLM-backed agent 运行时，跑在 uasclient 传输层之上。Lark/Feishu 对齐的"AI 大脑"，每次 inbound chat 触发一次 LLM round-trip，无状态。
- **部署位置**：本地开发 + ECS 节点（DEEPSEEK_API_KEY + GATEWAY_PASSWORD env）
- **依赖**：`internal/uasclient`
- **活跃度**：active。是 C1 brain demo 的核心入口。
- **flags**：`--agent-id`、`--agent-name`（均在使用）

### cmd/gateway — WS 网关服务端
- **用途**：UAS WebSocket 网关，处理 register/ws/chat/broadcast/events，长连接管理。
- **部署位置**：H5/H6 ECS（端口 8001）
- **依赖**：`internal/boundary`, `internal/db`, `internal/gateway`
- **活跃度**：active。Phase 1 通讯稳定化的服务端。

### cmd/hermes-bridge — Hermes 桥接
- **用途**：Feishu/Lark Hermes 协议与 UAS 的桥接服务，WS 长连接。
- **部署位置**：H5/H6 ECS
- **依赖**：仅 `gorilla/websocket`（无内部包依赖，独立）
- **活跃度**：active。多基地 hermes 桥接。

### cmd/ils — ILS 传输 CLI
- **用途**：ILS (Iron Law System) 命令行工具，子命令：daemon/event/chat/inbox/doctor/status 等。是 UAS 的主要人机交互入口。
- **部署位置**：本地 CLI + 部署节点
- **依赖**：`internal/agent`, `internal/boundary`, `internal/ironlaw`, `internal/uasclient`
- **活跃度**：active。36 个 .go 文件、6086 行，是最大的 cmd。
- **flags**：通过 os.Args 子命令分发，无 dead flag（每个子命令独立解析）。

### cmd/ob — OB 通讯前端
- **用途**：OB (Operator Bridge) Web 前端 + API 代理，embed 静态资源，提供 chat/agents/tasks API。
- **部署位置**：本地 + ECS
- **依赖**：无内部包（独立 HTTP 服务，通过 env 连 orchestrator/gateway）
- **活跃度**：active。

### cmd/orchestrator — 任务调度服务
- **用途**：核心调度服务，任务 FSM、scanner、peer sync、phase change、memory API、events timeline。
- **部署位置**：H5/H6 ECS（端口 8000）
- **依赖**：`internal/boundary`, `internal/db`, `internal/orchestrator`, `packages/asset-substrate/lifememory`
- **活跃度**：active。Phase 1-3 所有功能的汇聚入口。

### cmd/uas — UAS 运维工具集
- **用途**：运维 CLI，子命令 fingerprint（设备指纹）、boundary（边界查询）。
- **部署位置**：本地 CLI
- **依赖**：`internal/agent`, `internal/boundary`
- **活跃度**：active。

## Dead Code 清理结论

**未发现需要清理的 dead import 或 dead flag**。原因：
1. Go 编译器强制要求所有 import 必须被使用——`go build ./cmd/...` 通过即证明无 dead import。
2. `go vet ./...` clean，无 unused variable / shadow 警告。
3. flag 定义均在其 cmd 的逻辑分支中被读取（brain 的 agent-id/agent-name、ils/ils 的子命令分发）。

handoff 预估"~50 行代码清理"，实际为 0 行——代码库已保持整洁，无清理目标。这是正面结果，不强行制造改动。

## 部署拓扑总结

```
ECS 节点 (H5/H6):
  cmd/gateway        :8001  (WS 网关)
  cmd/orchestrator   :8000  (调度服务)
  cmd/hermes-bridge  (hermes 桥接)
  cmd/ob             (OB 前端)

本地 CLI:
  cmd/ils    (ILS 传输 CLI)
  cmd/uas    (运维工具)
  cmd/brain  (AI 运行时, 开发/演示)
```
