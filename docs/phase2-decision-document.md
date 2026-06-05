# UnionAgents Phase 2 — 决策文档

> 状态：已裁决，可进入实施  
> Phase 2 Leader：Reasonix  
> 实施：Claude Code（Claude Opus 4.8）+ Codex（GPT 5.5）  
> 测试环境：ECS 实验体（wuying-01 等）  
> 日期：2026-06-01

---

## 目录

1. [Phase 2 总纲](#1-phase-2-总纲)
2. [语言边界决策](#2-语言边界决策)
3. [Phase 2A：Reasonix 真 Executor](#3-phase-2areasonix-真-executor)
4. [Phase 2B：React Flow 控制台](#4-phase-2breact-flow-控制台)
5. [CC 裁决：7 个开放问题](#5-cc-裁决7-个开放问题)
6. [CC 补充：2 个遗漏风险](#6-cc-补充2-个遗漏风险)
7. [实施计划与任务分配](#7-实施计划与任务分配)
8. [启动条件与里程碑](#8-启动条件与里程碑)

---

## 1. Phase 2 总纲

### 1.1 MVP 交付物回顾

Phase 1 已交付：PostgreSQL schema、FastAPI Orchestrator、Worker CLI、Scanner、状态机、DAG、路由策略、验收执行器、端到端 Demo、12 个测试全绿。

### 1.2 Phase 2 目标

Phase 2 的核心不是加节点、加技术栈，而是两件事：

```
真实执行 + 可视化控制
```

| 方向 | 代号 | 核心交付 |
|------|------|---------|
| 真 Agent 执行 | Phase 2A | Reasonix 作为一等 Executor，原生工具集执行编码任务 |
| 可视化控制台 | Phase 2B | React Flow 画布，拖拽编排任务、查看 DAG、监控状态 |

**优先级**：2A → 2B。先让 Reasonix 真正执行任务闭环，再做画布。没有真实执行链路的画布只是空壳。

---

## 2. 语言边界决策

> 裁决方：CC + Codex 共识，Reasonix Leader 终签

### 2.1 各层语言

| 层 | 语言 | 动作 | 判据 |
|---|---|---|---|
| Orchestrator（调度底座） | **Python** | 不动 | DB 瓶颈在 PostgreSQL，不在 Python。FastAPI + psycopg + Pydantic 成熟稳定 |
| Worker CLI（命令型任务） | **Python** | 不动，未来可切 Go | 当前并发需求低，够用。高并发时 Go Worker 替换 |
| Canvas（控制台） | **TypeScript** | 新建 | React Flow 是 JS 生态，Vite + React + TS 唯一解 |
| Reasonix Executor | **TypeScript** | Reasonix CLI 原生扩展 | Reasonix 是 Node 分发（npm），语言已定 |
| Go | **暂不引入** | — | Phase 2 无明显收益 |
| Rust | **暂不引入** | — | 性能过剩，增加复杂度 |

### 2.2 一句话边界

```text
Python = 调度底座
TypeScript = 控制台画布 + Reasonix 执行器
Go / Rust = 暂缓
```

---

## 3. Phase 2A：Reasonix 真 Executor

### 3.1 问题

`worker/worker_cli.py` 是占位符：poll 到任务只跑 acceptance_check 命令就 complete，不执行实际编码工作。需要让 Reasonix 本体成为一等 Executor。

### 3.2 架构

```
ECS Orchestrator (已有, 零改动)
  │
  │  REST: POST /poll  /heartbeat  /complete  /fail
  │
  ▼
Reasonix Executor (每台 Worker)
  │
  │  reasonix code --headless --mode agent \
  │    --orchestrator-url <ECS> --max-concurrency 3
  │
  ├─ Poll Loop (asyncio)
  │     POST /tasks/poll → task ? spawn AgentSession : sleep
  │
  ├─ AgentSession (per task)
  │     ├─ 独立 workspace 目录
  │     ├─ HeartbeatThread (30s)
  │     ├─ Agent Loop (max 30 turns)
  │     │     system_prompt + task.payload.instruction
  │     │     → 工具调用 → 结果回传 → 循环
  │     │     → finish_task / report_block
  │     ├─ acceptance_check 执行
  │     └─ POST /complete 或 /fail
  │
  └─ Sandbox
        workspace_root/{task_id}/workspace/   ← 文件 jail
        路径穿越拒绝、高风险命令确认 gate
```

### 3.3 协议层（零改动）

Reasonix Executor 对 Orchestrator 就是一个标准 Worker。完全复用现有 REST API：

| API | 用途 |
|-----|------|
| `POST /agents/register` | 注册 + 能力指纹（`capabilities.tools` 列出可用工具） |
| `POST /tasks/poll` | 原子领取任务 |
| `POST /tasks/{id}/heartbeat` | 30s 续租 |
| `POST /tasks/{id}/complete` | 验收通过回报 |
| `POST /tasks/{id}/fail` | 阻塞/失败回报 |

### 3.4 两个特殊交互（Prompt 注入）

> CC 裁决：Phase 2a 先用 prompt 注入（方案 B），稳定后升级为结构化 tool 注入。

System Prompt 中约定两个标记：

**finish_task**：
```
When you are done, output exactly:
<<<FINISH>>>
summary: <what was done>
artifacts: <comma-separated paths relative to workspace>
```

AgentSession 解析此标记 → 跳出 agent loop → 执行 acceptance_check → POST /complete。

**report_block**：
```
When blocked by auth/rate-limit/env/permission, output exactly:
<<<BLOCK>>> type: <blocked_auth|blocked_rate_limit|blocked_env|blocked_permission>
message: <human-readable description>
blocked_until: <ISO8601, only for rate_limit>
```

AgentSession 解析此标记 → POST /fail → 结束 session。

### 3.5 错误分类与状态转移

| 场景 | error_type | 目标状态 |
|------|-----------|---------|
| Agent 调用 report_block(blocked_auth) | `blocked_auth` | blocked_auth |
| Agent 调用 report_block(blocked_rate_limit) | `blocked_rate_limit` | blocked_rate_limit |
| Agent 调用 report_block(blocked_env) | `blocked_env` | blocked_env |
| Agent 调用 report_block(blocked_permission) | `blocked_permission` | blocked_permission |
| HTTP 429 自动检测 | `blocked_rate_limit` | blocked_rate_limit |
| HTTP 401/403 自动检测 | `blocked_auth` | blocked_auth |
| 工具执行异常 | `retryable` | failed_retryable |
| 连续 3 轮无工具调用 | `retryable` | failed_retryable |
| 不可恢复错误 | `unrecoverable` | failed_final |

### 3.6 并发模型

单实例 Semaphore(max_concurrency=3)，每个 AgentSession 独立 workspace + 独立 heartbeat + 独立 API connection。多机多实例天然扩展，Orchestrator `FOR UPDATE SKIP LOCKED` 防竞争。

### 3.7 安全边界

| 层面 | 措施 |
|------|------|
| 文件系统 | 路径必须在 `workspace_root/{task_id}/workspace/` 内，穿越拒绝 |
| 命令执行 | 高风险命令（`rm -rf`、`git push --force`）走确认 gate → blocked_permission |
| 环境变量 | AgentSession 不继承宿主机敏感变量（DATABASE_URL 等） |
| 网络 | 按 agent 注册时的 `network_capabilities` 控制 |

### 3.8 workspace 初始化（三级策略）

> CC 裁决：默认 `git-worktree`，保留 `inline` 和 `git-clone`。

| 模式 | 适用场景 | 速度 |
|------|---------|------|
| `inline` | 文件内容在 payload 中 | 即时 |
| `git-clone` | 首次接触的仓库 | 30s+ |
| `git-worktree` | 固定仓库（如 Omima），首次 bare clone 后每任务 <1s | 首次 30s，后续 <1s |

### 3.9 Task Payload Schema

```json
{
  "title": "实现用户认证中间件",
  "task_type": "feature-implementation",
  "priority": 100,
  "max_attempts": 3,
  "required_capabilities": {
    "agent": "reasonix",
    "tools": ["read_file", "write_file", "edit_file", "run_command", "search_content"]
  },
  "acceptance_check": {
    "type": "command",
    "command": ["python", "-m", "pytest", "tests/test_auth.py", "-q"],
    "expected_exit_code": 0,
    "timeout_seconds": 120
  },
  "payload": {
    "instruction": "在 orchestrator/main.py 中添加 FastAPI middleware...",
    "context": {
      "mode": "git-worktree",
      "repo_url": "https://github.com/org/UnionAgents",
      "base_branch": "main"
    },
    "max_turns": 30,
    "model": "deepseek-v4-pro"
  }
}
```

---

## 4. Phase 2B：React Flow 控制台

### 4.1 定位

"大画布"是一个**可视化任务编排 + 状态监控**的控制台，不是 Dify/n8n 式的复杂工作流引擎。

### 4.2 功能范围

| 功能 | 优先级 | 说明 |
|------|--------|------|
| 任务 DAG 可视化 | P0 | 节点 = 任务（颜色 = 状态），边 = 依赖关系 |
| 拖拽创建任务 | P1 | 从面板拖入画布，填表单，POST /tasks |
| 手动连线建立依赖 | P1 | 拖拽边 → PATCH /tasks/{id} dependencies |
| 实时状态刷新 | P1 | 3s polling GET /tasks + GET /agents |
| Agent 状态面板 | P2 | 在线 Worker 列表 + 心跳状态 |
| 事件时间线 | P2 | GET /events?task_id=... 展示执行过程 |
| 任务详情抽屉 | P1 | 点击节点 → 展示 payload / attempts / artifacts |
| SSE 实时推送 | P3 | 后置，不引入协议复杂度 |

### 4.3 技术栈

```
Vite + React 18 + TypeScript
React Flow (@xyflow/react) — DAG 画布
Tailwind CSS — 样式
fetch API — 调 Orchestrator REST
```

### 4.4 数据流

```
┌─ React Flow Canvas ──────────────────────────────────┐
│                                                       │
│  ┌──────┐    ┌──────┐    ┌──────┐                    │
│  │ T01  │───→│ T02  │───→│ T03  │                    │
│  │ done │    │running│   │queued│                    │
│  └──────┘    └──────┘    └──────┘                    │
│                                                       │
│  侧边栏：创建任务 / Agent 列表 / 事件日志              │
└───────────────────────────────────────────────────────┘
         │  GET /tasks (poll 3s)
         │  GET /agents
         │  POST /tasks (创建)
         ▼
   Orchestrator REST API (已有)
```

### 4.5 Orchestrator 需补的最小接口

| 接口 | 状态 | 说明 |
|------|------|------|
| `GET /tasks` | ✅ 已有 | 任务列表（支持 ?status= 过滤） |
| `GET /tasks/{id}` | ✅ 已有 | 单任务详情 |
| `GET /agents` | ✅ 已有 | Worker 列表 |
| `GET /events?task_id=` | ❌ 需补 | 事件日志查询 |
| `PATCH /tasks/{id}` | ❌ 需补 | 更新 dependencies（连线用） |
| CORS middleware | ❌ 需补 | 允许 Canvas 跨域 |

PATCH 和 events 查询是最小增量，不改变现有协议语义。

---

## 5. CC 裁决：7 个开放问题

### Q1：tool 注入方式 → Prompt 注入（方案 B），先跑通再升级

Phase 2a 先用 System Prompt 里的 `<<<FINISH>>>` / `<<<BLOCK>>>` 文本标记，AgentSession 解析。等 headless 模式验证稳定后，升级为 Reasonix 结构化 tool 注入。

**负责方**：Reasonix Leader 确认 Reasonix 是否支持自定义 tool 注入。

### Q2：workspace 初始化 → 三级策略，默认 `git-worktree`

对 Omima 固定仓库：首次 `git clone --bare` 一次（~30s），每个任务 `git worktree add`（<1s）。`inline` 保留给无 Git 的简单文件任务。

### Q3：max_turns → 默认 30，task 级覆盖上限 100

50 偏高。DeepSeek-v4-pro 每个 turn 约 $0.01–0.05，Omima 中等任务 15–25 turns 足够。默认 30，`payload.max_turns` 可覆盖至上限 100。

### Q4：flash vs pro 分派 → AgentSession 内部按 task_type 决定，不走外部配置

| 模型 | task_type |
|------|----------|
| `deepseek-v4-flash` | lint-fix, format, simple-edit, doc-update, test-gen |
| `deepseek-v4-pro` | feature-implementation, refactor, debug, architecture-review |

### Q5：codewhile 分工 → worker_cli.py 继续命令型任务，CodingExecutor 降级保留

Phase 1 的 Python CodingExecutor（DeepSeek 直调）保留作为无 Reasonix 节点的降级路径，但不是主力。

### Q6：并存策略 → required_capabilities 严格路由

任务必须显式声明 `"required_capabilities": {"agent": "reasonix"}` 才路由给 Reasonix Executor。否则走 worker_cli.py。避免编码任务意外流向命令型 Worker。

### Q7：日志策略 → 本地全量 + events 表关键节点

| 层面 | 写什么 |
|------|--------|
| 本地 log | 全量（每 turn、每工具调用、每错误） |
| events 表 | 仅关键节点：task.phase_started, task.phase_completed, task.blocked, task.acceptance_result |

events 表是可查询审计事件，不是流式日志。

---

## 6. CC 补充：2 个遗漏风险

### 风险 1：wuying-01 workspace 与 Omima 生产代码的边界

**问题**：wuying-01 当前 workspace 直接指向 `D:\Omima`（生产代码库），多任务并发会互踩。Phase 2a 上线后必须切换为 per-task worktree，`D:\Omima` 只作为 bare clone 的 origin。

**影响**：wuying-01 的 breaking change，需迁移。

**负责方**：老板 + wuying-01

**Deadline**：Phase 2a 启动前完成。

### 风险 2：acceptance_check 执行环境一致性

**问题**：迁移到 Reasonix 后，acceptance 命令须在 AgentSession 的 workspace 目录里跑，PATH 和环境变量必须与 agent loop 执行环境一致。

**方案**：acceptance_check 统一通过 Reasonix 的 `run_command` tool 执行，不另起 subprocess。避免"代码改对了但验收失败"的假阴性。

---

## 7. 实施计划与任务分配

### 7.1 Phase 2A 任务（Reasonix Executor）

| ID | 任务 | 负责 | 估时 | 依赖 |
|----|------|------|------|------|
| P2A-1 | Orchestrator 补补丁：CORS、`GET /events?task_id=`、`PATCH /tasks/{id}` | Codex | 1h | — |
| P2A-2 | Reasonix CLI：`--headless --mode agent` 参数 + 指纹收集 + 注册 | CC | 2h | P2A-1 |
| P2A-3 | Reasonix CLI：Poll Loop（asyncio + semaphore） | CC | 2h | P2A-2 |
| P2A-4 | Reasonix CLI：AgentSession（workspace 隔离 + heartbeat + prompt 解析） | CC | 4h | P2A-3 |
| P2A-5 | Reasonix CLI：安全层（路径 jail + 命令 gate + 环境隔离） | CC | 2h | P2A-4 |
| P2A-6 | Reasonix CLI：acceptance_check 集成 | CC | 1h | P2A-4 |
| P2A-7 | E2E 测试：Reasonix Executor 执行真实编码任务 | Codex + ECS | 3h | 全部 |
| P2A-8 | 技术文档：`docs/reasonix-executor-spec.md` | Reasonix Leader | 1h | P2A-7 |

### 7.2 Phase 2B 任务（React Flow Canvas）

| ID | 任务 | 负责 | 估时 | 依赖 |
|----|------|------|------|------|
| P2B-1 | 脚手架：Vite + React + TS + React Flow + Tailwind | Codex | 1h | P2A-1 |
| P2B-2 | 任务列表 + DAG 渲染（GET /tasks → nodes + edges） | Codex | 3h | P2B-1 |
| P2B-3 | 拖拽创建任务（POST /tasks） | Codex | 2h | P2B-2 |
| P2B-4 | 连线建立依赖（PATCH dependencies） | Codex | 2h | P2B-3 |
| P2B-5 | 任务详情抽屉 + Agent 面板 | Codex | 2h | P2B-2 |
| P2B-6 | 事件时间线（GET /events） | Codex | 2h | P2A-1 |
| P2B-7 | 实时轮询 + 状态颜色映射 | Codex | 1h | P2B-2 |
| P2B-8 | E2E 测试：Create → Execute → Visualize | Codex + ECS | 2h | P2B-4 + P2A-7 |

### 7.3 角色分工

| 角色 | 模型 | 职责 |
|------|------|------|
| **Reasonix Leader** | deepseek-v4-pro | Phase 2 总调度、设计文档、审定 CC/Codex 输出、启动条件确认 |
| **Claude Code** | Claude Opus 4.8 | Reasonix CLI headless 模式核心实现（P2A-2~P2A-6） |
| **Codex** | GPT 5.5 | Orchestrator 补丁（P2A-1）、Canvas 全量（P2B-1~P2B-8）、E2E 测试（P2A-7） |
| **OpenCode** | MiniMax 2.7 / MiniMax M3 | 小测试、单元测试补充、API 冒烟（omyopencode 技能，算力受限仅做轻任务，M3 为最新版本） |
| **老板** | — | Handoff 转发、wuying-01 迁移协调 |

---

## 8. 启动条件与里程碑

### 8.1 Phase 2 启动前置条件

| # | 确认项 | 负责方 | 状态 |
|---|--------|--------|------|
| 1 | Reasonix 是否支持 `--headless` 无交互启动 | Reasonix Leader | ⏳ |
| 2 | Reasonix tool 列表是否可从外部注入（影响 Q1 未来升级路径） | Reasonix Leader | ⏳ |
| 3 | wuying-01 迁移 workspace 到 worktree 模式的时间窗口 | 老板 + wuying-01 | ⏳ |

三项确认后，CC 输出详细实施 prompt，Codex 启动编码。

### 8.2 里程碑

```
M1: 启动条件确认        ← 当前阶段
M2: P2A-1~P2A-6 完成    Reasonix headless 模式可用
M3: P2A-7 通过          Reasonix 执行真实编码任务闭环
M4: P2B-1~P2B-7 完成    Canvas 可拖拽编排 + 可视化监控
M5: P2B-8 通过          Phase 2 全链路验收
```

---

## 附录 A：CLI 完整参数表

| 参数 | 必需 | 默认值 | 说明 |
|------|------|--------|------|
| `--headless` | ✅ | — | 启用 headless polling 模式 |
| `--orchestrator-url` | ✅ | — | Orchestrator 地址 |
| `--agent-name` | ❌ | hostname | Worker 显示名 |
| `--agent-type` | ❌ | `reasonix` | 注册的 agent_type |
| `--workspace-root` | ❌ | `/tmp/***REMOVED***` | 任务工作目录根 |
| `--max-concurrency` | ❌ | `3` | 同时执行的任务数 |
| `--poll-interval` | ❌ | `5` | 空轮询等待秒数 |
| `--max-turns-per-task` | ❌ | `30` | 单任务最大工具调用轮数 |
| `--heartbeat-interval` | ❌ | `30` | 心跳间隔秒数 |
| `--model` | ❌ | `deepseek-v4-pro` | 默认模型 |
| `--model-policy` | ❌ | — | 模型选择策略 |
| `--log-path` | ❌ | `reasonix-executor.log` | 日志路径 |

## 附录 B：routing_policy.json Phase 2 更新

```json
{
  "agents": {
    "reasonix-pro": {
      "enabled": true,
      "allowed_task_types": [
        "feature-implementation",
        "refactor",
        "debug",
        "architecture-review",
        "code-review"
      ],
      "required_capabilities": {"agent": "reasonix"},
      "model": "deepseek-v4-pro",
      "fallback_agent": "codewhile"
    },
    "reasonix-flash": {
      "enabled": true,
      "allowed_task_types": [
        "lint-fix",
        "format",
        "simple-edit",
        "doc-update",
        "test-gen"
      ],
      "required_capabilities": {"agent": "reasonix"},
      "model": "deepseek-v4-flash",
      "fallback_agent": "codewhile"
    },
    "opencode": {
      "enabled": true,
      "expires_at": "2026-06-08T00:00:00Z",
      "allowed_task_types": [
        "api-routing-design",
        "non-critical-prototype",
        "auxiliary-review"
      ],
      "fallback_agent": "codewhile",
      "core_path": false
    }
  }
}
```

## 附录 C：实施方署名

### Claude Code

> 整体设计成立。协议层零改动是关键约束——Orchestrator 不应感知 Executor 是人还是 Agent。语言边界（Python 调度 / TS 控制台 / Reasonix 本体）是最合理的切分。7 个开放问题已逐一裁决，2 个风险点已识别。三点启动条件确认后即输出实施 prompt。

### Codex

> 认可 Reasonix 原生 headless polling 路线。UnionAgents 不应在 Python Worker 中模拟 Reasonix，而应保持调度协议稳定，让 Reasonix 本体成为真正 Executor。Phase 2 语言边界清晰：Python = 调度底座、TypeScript = 控制台、Reasonix 本体语言 = 执行器。Phase 1 的 CodingExecutor 保留作降级路径。

### Reasonix Leader

> 本决策文档为 Phase 2 实施基准。三点启动条件确认后，按 §7 任务表推进：CC 负责 Reasonix CLI headless 核心（P2A-2~P2A-6），Codex 负责 Orchestrator 补丁 + Canvas 全量（P2A-1 + P2B-1~P2B-8），Leader 负责调度审定。ECS 实验体随时可用作测试环境。
