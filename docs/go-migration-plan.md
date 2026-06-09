# UnionAgents Go 迁移计划

## 目标

在无影02上由老安(R4)和欧二(O4)双线推进，将 UnionAgents 系统从 Python 重写为 Go。验收通过后废弃 Python。

## 架构

```
***REMOVED***-go/
├── cmd/                    ← 3个独立二进制
│   ├── orchestrator/       ← 老安
│   ├── gateway/            ← 老安
│   └── ils/                ← 欧二
├── internal/
│   ├── db/                 ← 共享 PostgreSQL 层
│   ├── models/             ← 共享数据结构
│   ├── orchestrator/       ← 老安
│   ├── gateway/            ← 老安
│   └── ironlaw/            ← 欧二
├── api-contracts.md        ← 两线对齐基准
└── deploy/
    ├── ua-orchestrator.service
    ├── ua-gateway.service
    └── ua-ils.service
```

## 分工

| 管线 | 负责人 | 模块 | 文件数 | 估时 |
|------|--------|------|--------|------|
| 通信管道 | 老安(R4) | orchestrator + gateway | 9 | ~5天 |
| 铁律智能 | 欧二(O4) | ironlaw 全套 | 6 | ~4天 |
| 共享层 | 老安先建 | db + models + 合约 | 3 | ~1天 |

## 老安（通信管道）

### Phase 1: 共享层（0.5天）
- `internal/models/` — Agent/Task/Event/ILEScore struct
- `internal/db/postgres.go` — 连接池、迁移、基础 CRUD
- `api-contracts.md` — 与欧二对齐所有端点签名

### Phase 2: Orchestrator（3天）
复刻 Python `orchestrator/` 目录：
- `intake.py` → `internal/orchestrator/intake.go` — 任务创建、ILS增强调用、chain dispatch
- `scanner.py` → `internal/orchestrator/scanner.go` — 5步扫描、`poll_task` CTE
- `main.py` → `cmd/orchestrator/main.go` — HTTP路由（chi）、中间件、启动

### Phase 3: Gateway（1.5天）
- `streaming_gateway/main.py` → `internal/gateway/handler.go` — `/agents/{id}/output`、WebSocket
- SSO/认证迁移

## 欧二（铁律智能）

### Phase 1: 核心引擎（2天）
- `iron_law/pre_intake.py` → `internal/ironlaw/pre_intake.go` — 歧义检测、风险评估、案例召回
- `iron_law/validator.py` → `internal/ironlaw/validator.go` — `validate_task_before_dispatch()`

### Phase 2: API + CLI（2天）
- `cmd/ils/main.go` — `POST /iron-law/enrich` 端点
- CLI 工具：`ils check <task-id>`、`ils stats`、`ils case add`

## 技术映射

| Python | Go |
|--------|-----|
| FastAPI + Depends | chi + context |
| Pydantic BaseModel | struct + json tags |
| async/await | goroutine |
| SQLAlchemy async | pgxpool |
| uvicorn | net/http |
| venv/pip | go build |

## 从 Python 代码直接复用的关键资产

| 资产 | 来源文件 | 可复用度 |
|------|----------|----------|
| `poll_task` CTE + FOR UPDATE SKIP LOCKED | scanner.py | 100% |
| Scanner 5步扫描顺序 + 超时逻辑 | scanner.py | 100% |
| Chain dispatch 任务分发 | intake.py | 95% |
| ILS 校验链 + 评分公式 | pre_intake.py | 100% |
| Agent 状态机 | models | 100% |
| 数据模型字段 + 默认值 | models | 100% |

## 开发约束

- **封闭开发**：无影02独立环境，不影响 JD-ECS Python 服务
- **API 兼容**：所有端点签名、响应格式与 Python 版本完全一致
- **单二进制**：每个模块一个 `go build` 产出，systemd 托管
- **omima-cockpit 不动**：Tauri 前端只指向新后端

## 验收标准

1. 所有 Python API 端点在 Go 版本行为一致（回归测试通过）
2. 任务创建→分发→执行→回传 全链路跑通
3. ILS 增强端点 8/8 场景通过
4. 老安+欧二同时 poll 不冲突

## 切换计划

| 步骤 | 操作 |
|------|------|
| 1 | Go 版本部署到无影02，与 Python 并行运行 |
| 2 | Agent 逐步切到 Go 端点 |
| 3 | 观察 3 天无异常 |
| 4 | 停 Python 服务 |
| 5 | 删除 Python 源码（保留 git 历史） |
