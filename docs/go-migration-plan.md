# UnionAgents Go 迁移计划 v1.0

## 总则

**目标：** 22,925 行 Python → Go，Python 版本验收后废弃。
**地点：** 无影02 封闭开发（两线并行）
**人员：** 老安（R4）+ 欧二（O4）
**原则：** API 接口完全对齐，Python 版本持续运行不受影响

---

## 一、项目结构

```
***REMOVED***-go/
├── cmd/
│   ├── orchestrator/     # 老安负责
│   │   └── main.go       # 入口，组装所有模块
│   ├── gateway/          # 老安负责
│   │   └── main.go
│   └── ils/              # 欧二负责
│       └── main.go
│
├── internal/
│   ├── db/               # 共享：PostgreSQL 层
│   │   ├── conn.go       # pgx pool 管理
│   │   ├── agents.go     # agents 表 CRUD
│   │   ├── tasks.go      # tasks 表 CRUD
│   │   ├── events.go     # events 表
│   │   └── migrations.go # 数据库迁移
│   │
│   ├── models/           # 共享：数据类型
│   │   ├── agent.go      # Agent, AgentRegisterRequest
│   │   ├── task.go       # Task, TaskCreateRequest, TaskPollResponse
│   │   └── event.go      # Event
│   │
│   ├── orchestrator/     # 老安：核心调度
│   │   ├── agents.go     # /agents CRUD
│   │   ├── tasks.go      # /tasks CRUD + /tasks/poll
│   │   ├── heartbeat.go  # heartbeat + lease
│   │   ├── scanner.go    # 后台扫描循环
│   │   ├── dispatch.go   # 任务派发逻辑
│   │   └── router.go     # HTTP 路由注册
│   │
│   ├── gateway/          # 老安：消息网关
│   │   ├── ws.go         # WebSocket handler
│   │   ├── sessions.go   # session 管理
│   │   ├── messages.go   # 消息路由
│   │   └── router.go     # HTTP + WS 路由
│   │
│   └── ironlaw/          # 欧二：铁律系统
│       ├── enrich.go     # pre_intake 前置增强
│       ├── intake.go     # /iron-law/intake + /task
│       ├── rules.go      # R001-R007 规则引擎
│       ├── gates.go      # G001-G005 关闸
│       ├── boundary.go   # 边界巡检
│       ├── decomposer.go # 任务分解
│       └── router.go     # /iron-law/* 路由
│
├── migrations/           # SQL 迁移文件
│   └── 001_init.sql
│
├── deploy/
│   ├── systemd/
│   │   ├── uas-orchestrator.service
│   │   ├── uas-gateway.service
│   │   └── uas-ils.service
│   └── config/
│       └── config.example.yaml
│
├── docs/
│   └── api-contracts.md  # API 接口合约（两线对齐基准）
│
├── go.mod
├── go.sum
└── Makefile
```

---

## 二、两线分工

### 老安（R4）— 通信管道线

**模块：** `internal/orchestrator/` + `internal/gateway/`

| 文件 | 对应 Python | 行数估算 | 说明 |
|------|-----------|---------|------|
| `router.go` | main.py 路由注册 | ~80 | chi 路由注册 |
| `agents.go` | main.py register/get agents | ~300 | CRUD + degraded 检测 |
| `tasks.go` | main.py tasks CRUD + poll | ~500 | poll 含 lease+原子锁 |
| `heartbeat.go` | main.py heartbeat/complete/fail | ~300 | 租约管理 |
| `scanner.go` | scanner.py | ~400 | 4 步扫描 + degraded |
| `dispatch.go` | main.py dispatch + policy | ~200 | Agent 匹配 |
| `ws.go` | streaming_gateway WebSocket | ~300 | gorilla/websocket |
| `sessions.go` | streaming_gateway sessions | ~200 | session 生命周期 |
| `messages.go` | streaming_gateway messages | ~150 | 消息路由 |

**合计：~2,430 行 Go ≈ 5,726 行 Python**

### 欧二（O4）— 铁律智能线

**模块：** `internal/ironlaw/`

| 文件 | 对应 Python | 行数估算 | 说明 |
|------|-----------|---------|------|
| `router.go` | intake.py 路由 | ~80 | |
| `enrich.go` | pre_intake.py | ~300 | 歧义检测+RAG召回+风险评估 |
| `intake.go` | intake.py /intake /task | ~250 | 上下文组装+任务创建 |
| `rules.go` | rules.py | ~200 | R001-R007 规则 |
| `gates.go` | hooks.py + YAML gates | ~200 | G001-G005 关闸加载执行 |
| `boundary.go` | boundary/main.py | ~200 | 边界巡检 HTTP 服务 |
| `decomposer.go` | decomposer.py | ~300 | 递归任务分解+模式库 |

**合计：~1,530 行 Go ≈ 3,193 行 Python**

### 共享层（两人协作）

| 文件 | 内容 | 负责人 |
|------|------|--------|
| `internal/db/` | PostgreSQL 连接池 + 表 CRUD | 老安先建，欧二复用 |
| `internal/models/` | 数据结构定义 | 老安先建，欧二补充 |
| `migrations/` | SQL | 老安 |
| `api-contracts.md` | API 接口合约 | 两人对齐签字 |

---

## 三、分阶段执行

### Phase 0 — 环境搭建（1天）

```
1. 无影02 安装 Go 1.22+
2. git clone 共享仓库，创建 ***REMOVED***-go/ 目录
3. go mod init ***REMOVED***-go
4. 安装依赖: chi, pgx, gorilla/websocket, zerolog
5. Makefile: build/run/test 命令
```

### Phase 1 — 共享层 + API 合约（1天）

```
老安:
  1. internal/models/ 所有数据结构
  2. internal/db/ PostgreSQL 连接池 + agents/tasks/events CRUD
  3. cmd/orchestrator/main.go 骨架（能启动监听端口）
  4. 写 api-contracts.md 初稿

欧二:
  1. 阅读 api-contracts.md，反馈补充
  2. cmd/ils/main.go 骨架
  3. internal/ironlaw/router.go 路由注册
```

### Phase 2 — 核心功能（3-4天，两线并行）

```
老安（并行开发）:
  Day 2: agents.go + tasks.go（注册/poll/CRUD）
  Day 3: heartbeat.go + dispatch.go（租约+派发）
  Day 4: scanner.go（后台扫描: 过期回收/限流/退避/degraded）
  Day 5: gateway/（WebSocket + session + 消息路由）

欧二（并行开发）:
  Day 2: enrich.go（歧义检测+RAG+风险）
  Day 3: intake.go + rules.go（上下文组装+规则校验）
  Day 4: gates.go + decomposer.go（关闸执行+任务分解）
  Day 5: boundary.go（巡检服务）
```

### Phase 3 — 集成对接（1-2天）

```
1. 老安 orchestrator 调用欧二 ironlaw enrich 端点
2. 老安 gateway 对接 orchestrator 任务派发
3. 联调: 注册 agent → poll task → complete → RAG 沉淀
4. 全链路测试脚本
```

### Phase 4 — 验收（1天）

```
对照测试（Python vs Go）:
  ✅ POST /agents/register     → 返回相同结构
  ✅ POST /tasks               → 入队成功
  ✅ POST /tasks/poll           → 租约正确
  ✅ POST /tasks/{id}/complete  → 状态流转一致
  ✅ POST /iron-law/enrich     → 增强结果一致
  ✅ scanner degraded 检测      → 僵尸 agent 被标出
  ✅ 入职自动化                 → 自动发手册任务

性能对比:
  - 内存占用对比
  - 并发 poll 压测
  - 启动时间
```

---

## 四、关键技术决策

| 决策 | 选择 | 理由 |
|------|------|------|
| HTTP 路由 | `go-chi/chi` | 轻量，兼容 net/http，中间件友好 |
| PostgreSQL | `jackc/pgx` | 最快 Go PG 驱动，原生类型支持 |
| WebSocket | `gorilla/websocket` | 最成熟 Go WS 库 |
| 日志 | `rs/zerolog` | 零分配，结构化，高性能 |
| 配置 | 环境变量 + `.env` | 对齐 Python 版本，不变更运维 |
| 错误处理 | Go 惯用 `(T, error)` | 不引入 exception 框架 |
| 并发 | goroutine + channel | 替代 asyncio，天然不会僵尸 |

---

## 五、风险与对策

| 风险 | 对策 |
|------|------|
| DB 迁移不兼容 | Phase 0 先对齐 PostgreSQL schema，Go 版本用同一张表 |
| API 行为差异 | api-contracts.md 逐端点定义请求/响应/状态码 |
| WebSocket 兼容 | 用 wscat 做 A/B 对比测试 |
| 两线接口不匹配 | Phase 1 先签 api-contracts.md，老安定义 models/，欧二消费 |
| 无影02 环境问题 | Phase 0 先在 JD-ECS 验证 Go 编译通过 |
| Agent 不 poll（老问题） | 不在本次迁移范围，Cockpit 不受影响 |

---

## 六、Python 废弃时间线

```
Phase 0-3: Python 主力运行，Go 并行开发
Phase 4: Go 通过验收
验收后: systemd 切换到 Go 二进制，Python 进程保留 3 天观察
3天后: Python 代码归档到 archive/python-legacy/，不再启动
```
