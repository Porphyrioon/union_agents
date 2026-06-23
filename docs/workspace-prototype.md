# OMIMA go.work 原型 — Phase 4.5

Phase 4.5 产出。在 OMIMA monorepo 根创建 Go workspace，将 union_agents 引入，验证两个项目可共存在一个 workspace 下互不干扰。**不移动任何文件**，这是 monorepo 合并的最小可行验证。

## 变更

新建 `D:/OMIMA/go.work`：

```go
go 1.26.2

use ..\ua-workspaces\union_agents
```

union_agents 仍在 `D:/ua-workspaces/union_agents`，未移动。go.work 只是声明"OMIMA 的 Go 工作区包含这个模块"。

## 验证结果

### union_agents 侧（从 OMIMA go.work 上下文）

```
cd D:/OMIMA
go build github.com/konspace/***REMOVED***-go/cmd/orchestrator   # ✅ 通过
go test github.com/konspace/***REMOVED***-go/internal/orchestrator/  # ✅ ok
```

Go workspace 模式下，union_agents 的 build/test 行为与在自身目录下一致。go.work 不改变 module path 或 import 路径，只是让 OMIMA 上下文能"看见"union_agents。

### OMIMA 侧（TS 工具链）

```
cd D:/OMIMA/packages/protocol
node ../../node_modules/typescript/bin/tsc --noEmit   # ✅ 通过（无错误）
```

`@omima/protocol` 包在 go.work 存在后 typecheck 干净。TS 工具链（tsc/pnpm）不读 go.work 文件，互不干扰。

## 设计说明

- **go.work 放 OMIMA 根目录**（非 ua-workspaces 根）：长期 union_agents 并入 OMIMA，OMIMA 是合并后的 monorepo 根。
- **use 路径用相对路径 `..\ua-workspaces\union_agents`**：go work init 自动生成，跨机器可移植（前提是 OMIMA 与 ua-workspaces 在同一父目录 `D:/` 下）。
- **未加入 OMIMA 自身的 Go 代码**：OMIMA 当前无 Go 代码（纯 TS pnpm monorepo），go.work 只 use union_agents 一个模块。未来 OMIMA 若新增 Go 包，加入 use 列表即可。

## 后续（不在 Phase 4 范围）

- 实际文件合并（移动 union_agents 到 OMIMA 内）
- module path 变更（`github.com/konspace/***REMOVED***-go` → OMIMA 的 module path）
- CI 适配（同时跑 pnpm + go test）

这些是正式合并的工作，Phase 4 只验证共存可行性。
