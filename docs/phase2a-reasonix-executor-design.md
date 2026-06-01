# Phase 2a: Reasonix 作为真 Executor — 详细设计

> 状态：设计草案，待交叉论证  
> 作者：Reasonix Leader  
> 日期：2026-06

---

## 目录

1. [问题定义](#1-问题定义)
2. [架构总览](#2-架构总览)
3. [协议层：Worker 协议不变](#3-协议层worker-协议不变)
4. [Reasonix 接入：headless polling 模式](#4-reasonix-接入headless-polling-模式)
5. [任务执行生命周期](#5-任务执行生命周期)
6. [错误分类与状态转移](#6-错误分类与状态转移)
7. [并发模型](#7-并发模型)
8. [安全边界](#8-安全边界)
9. [与现有 worker_cli.py 的关系](#9-与现有-worker_clipy-的关系)
10. [实现计划](#10-实现计划)
11. [开放问题](#11-开放问题)

---

## 1. 问题定义

### 当前状态

`worker/worker_cli.py` 是一个**占位符**——poll 到任务后只跑 `acceptance_check` 命令就 complete，不执行任何实际工作：

```python
# worker_cli.py: execute_placeholder_task (现状)
post_json(f"/tasks/{task_id}/complete", {
    "acceptance_result": acceptance_result,  # 只跑验收命令
})
```

### 目标

让 **Reasonix 本身**成为 UnionAgents 的一等 Executor——poll 到编码任务后用其原生工具集（read_file / edit_file / run_command / search_content 等）真实执行，完成后回报验收结果。

### 核心要求

| 要求 | 说明 |
|------|------|
| 原生工具集 | 不通过 Python subprocess 间接调用，Reasonix 直接使用自己的工具 |
| 协议兼容 | 完全复用现有 REST API（poll / heartbeat / complete / fail） |
| 状态准确 | 执行中的 blocked_* / timeout_silent / failed_retryable 分类正确 |
| 安全可控 | 工作目录隔离、命令白名单、不可逆操作确认 |
| 并发执行 | 一个 Reasonix 实例可同时执行多个任务 |

---

## 2. 架构总览

```
┌─────────────────────────────────────────────────────────────┐
│                    ECS Orchestrator                          │
│  FastAPI :8000                                               │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────┐  │
│  │ POST     │  │ POST     │  │ POST     │  │ Scanner    │  │
│  │ /poll    │  │ /heartbt │  │ /complete│  │ (60s)      │  │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────────────┘  │
│       │              │              │                        │
│       │    REST (已有, 零改动)       │                        │
└───────┼──────────────┼──────────────┼────────────────────────┘
        │              │              │
        ▼              ▼              ▼
┌─────────────────────────────────────────────────────────────┐
│              Reasonix Executor (每台 Worker 机器)             │
│                                                              │
│  reasonix code --headless --orchestrator-url <ECS>          │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  Poll Loop (asyncio)                                  │   │
│  │                                                       │   │
│  │  while True:                                          │   │
│  │    task = POST /tasks/poll                            │   │
│  │    if task:                                           │   │
│  │      spawn AgentSession(task)  ← 独立 context         │   │
│  │    else:                                              │   │
│  │      sleep(poll_interval)                             │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  AgentSession (per task)                              │   │
│  │                                                       │   │
│  │  1. HeartbeatThread (30s)                             │   │
│  │  2. Reasonix Agent Loop:                              │   │
│  │       system_prompt + task.payload.instruction        │   │
│  │       → 工具调用 (read_file / edit_file / ...)        │   │
│  │       → 工具结果回传                                   │   │
│  │       → 循环直到 done / max_turns / error             │   │
│  │  3. run_acceptance_check(task.acceptance_check)       │   │
│  │  4. POST /tasks/{id}/complete                         │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  Sandbox                                              │   │
│  │  - workspace_root: 每个 task 独立子目录               │   │
│  │  - 文件操作限制在 workspace_root 内                    │   │
│  │  - 网络：按 agent 注册时的 network_capabilities 控制   │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

---

## 3. 协议层：Worker 协议不变

Reasonix Executor 对 Orchestrator 而言就是一个普通的 Worker。**REST API 零改动。**

### 3.1 注册

```
POST /agents/register
{
  "name": "reasonix-sh-01",
  "agent_type": "reasonix",
  "host_id": "...",
  "os": "linux",
  "shell": "bash",
  "python_version": "3.12.x",
  "available_commands": ["git", "python", "node", "npm", ...],
  "workspace_root": "/data/***REMOVED***/workspaces",
  "model_policy": "deepseek-v4-pro",
  "max_concurrency": 3,
  "network_capabilities": ["outbound-http", "github"],
  "capabilities": {
    "agent": "reasonix",
    "version": "0.x",
    "tools": ["read_file", "write_file", "edit_file", "run_command", ...]
  }
}
```

关键：`capabilities.tools` 告诉 Orchestrator 这个 Worker 能做什么，任务分发时做能力匹配。

### 3.2 心跳

```
POST /tasks/{task_id}/heartbeat
{ "agent_id": "..." }
→ 续租 lease_expires_at += 90s
→ 首次心跳触发 leased → running
```

### 3.3 完成回报

```
POST /tasks/{task_id}/complete
{
  "agent_id": "...",
  "summary": "修改了 3 个文件，添加了 XXX 功能...",
  "artifact_uris": ["file:///artifacts/xxx.patch"],
  "acceptance_result": "pass" | "fail" | "needs_review"
}
```

### 3.4 失败回报

```
POST /tasks/{task_id}/fail
{
  "agent_id": "...",
  "error_type": "blocked_auth" | "blocked_rate_limit" | ...,
  "error_message": "...",
  "blocked_until": "ISO8601"  // 仅 rate_limit
}
```

---

## 4. Reasonix 接入：headless polling 模式

### 4.1 CLI 接口

```bash
reasonix code \
  --headless \                        # 无交互模式（关键新增）
  --orchestrator-url http://10.0.0.5:8000 \
  --agent-name reasonix-sh-01 \
  --agent-type reasonix \
  --workspace-root /data/***REMOVED***/workspaces \
  --max-concurrency 3 \
  --poll-interval 5 \
  --max-turns-per-task 50 \           # 单任务最多工具调用轮数
  --heartbeat-interval 30 \
  --model deepseek-v4-pro
```

### 4.2 启动流程

```
reasonix code --headless 启动
  │
  ├─ 1. 收集指纹 (OS / shell / python / available_commands)
  │
  ├─ 2. POST /agents/register → agent_id
  │
  ├─ 3. 启动 Poll Loop (asyncio)
  │     │
  │     ├─ 并发槽位: Semaphore(max_concurrency)
  │     │
  │     └─ 每 poll_interval 秒:
  │          POST /tasks/poll { agent_id }
  │          → 有任务 → acquire semaphore → AgentSession(task)
  │          → 无任务 → sleep
  │
  └─ 4. 信号处理: SIGINT/SIGTERM → drain 当前任务 → 退出
```

### 4.3 AgentSession 内部循环

这是 Reasonix 真正"干活"的地方：

```
AgentSession(task)
  │
  ├─ 1. 创建工作目录
  │     {workspace_root}/{task_id}/
  │     ├── workspace/   ← Reasonix 的 cwd
  │     └── artifacts/   ← 产物输出
  │
  ├─ 2. 启动 HeartbeatThread (30s)
  │
  ├─ 3. 构造 System Prompt
  │     """
  │     You are a Reasonix coding agent executing a UnionAgents task.
  │     Task ID: {task_id}
  │     Task Type: {task_type}
  │     Workspace: {workspace_root}/{task_id}/workspace
  │
  │     Instructions:
  │     {task.payload.instruction}
  │
  │     Constraints:
  │     - All file operations are confined to the workspace directory.
  │     - Destructive operations (delete, force push) must be confirmed.
  │     - When done, call the 'finish_task' tool with a summary.
  │     - If blocked (auth/rate-limit/env), call the 'report_block' tool.
  │     """
  │
  ├─ 4. Agent Loop (最多 max_turns 轮)
  │     │
  │     for turn in 1..max_turns:
  │       │
  │       ├─ Reasonix 返回 tool_call 或 text
  │       │
  │       ├─ 如果是 finish_task(summary, artifacts)
  │       │     → 跳出循环，进入验收
  │       │
  │       ├─ 如果是 report_block(block_type, message)
  │       │     → POST /tasks/{id}/fail
  │       │     → 结束 session
  │       │
  │       ├─ 如果是普通工具调用
  │       │     → 执行工具（文件操作/命令/shell）
  │       │     → 结果注入 context
  │       │     → 继续下一轮
  │       │
  │       └─ 达到 max_turns 仍未 finish
  │             → 强制 finish_task(自动摘要)
  │
  ├─ 5. 执行 acceptance_check
  │     │
  │     ├─ type=command: 跑命令，检查 exit_code
  │     ├─ type=file_exists: 检查产物文件存在
  │     └─ type=manual: 直接 needs_review
  │
  ├─ 6. POST /tasks/{id}/complete
  │     { agent_id, summary, artifact_uris, acceptance_result }
  │
  └─ 7. 停止 HeartbeatThread → release semaphore
```

---

## 5. 任务执行生命周期

### 5.1 Task Payload Schema

```json
{
  "title": "为 UnionAgents 添加用户认证中间件",
  "description": "...",
  "task_type": "feature-implementation",
  "priority": 100,
  "max_attempts": 3,
  "dependencies": ["task-uuid-1", "task-uuid-2"],
  "required_capabilities": {
    "tools": ["read_file", "write_file", "edit_file", "run_command"]
  },
  "acceptance_check": {
    "type": "command",
    "command": ["python", "-m", "pytest", "tests/test_auth.py", "-q"],
    "expected_exit_code": 0,
    "timeout_seconds": 120
  },
  "payload": {
    "instruction": "在 orchestrator/main.py 中添加 FastAPI middleware 对 /admin/* 路径做 Bearer token 认证...",
    "context": {
      "repo_url": "https://github.com/org/UnionAgents",
      "base_branch": "main",
      "related_files": ["orchestrator/main.py", "orchestrator/__init__.py"],
      "design_doc_uri": "docs/design/auth-middleware.md"
    },
    "expected_artifacts": ["orchestrator/auth.py", "tests/test_auth.py"]
  }
}
```

### 5.2 完整状态流转

```
POST /tasks (创建)
  │
  ▼
queued ──────────────────────────────────────────────
  │
  │  POST /tasks/poll (Reasonix 领取)
  ▼
leased ──────────────────────────────────────────────
  │
  │  HeartbeatThread 首次心跳
  ▼
running ─────────────────────────────────────────────
  │
  ├─ Agent 正常完成 + acceptance pass
  │    → done ✅
  │
  ├─ Agent 正常完成 + acceptance fail
  │    → failed_retryable (attempt_no < max_attempts)
  │    → failed_final (attempt_no >= max_attempts)
  │
  ├─ Agent 正常完成 + acceptance needs_review
  │    → needs_review
  │
  ├─ Agent 调用 report_block("blocked_auth", ...)
  │    → blocked_auth
  │
  ├─ Agent 调用 report_block("blocked_rate_limit", ...)
  │    → blocked_rate_limit (带 blocked_until)
  │
  ├─ Agent 调用 report_block("blocked_env", ...)
  │    → blocked_env
  │
  ├─ Agent 调用 report_block("blocked_permission", ...)
  │    → blocked_permission
  │
  ├─ Heartbeat 丢失 > 90s
  │    → timeout_silent (Scanner 触发)
  │
  └─ 显式取消
       → cancelled
```

---

## 6. 错误分类与状态转移

Reasonix 在执行过程中通过两个特殊 tool 向 Orchestrator 汇报状态：

### 6.1 `finish_task` — 正常完成任务

```json
{
  "name": "finish_task",
  "description": "Call when the task is complete. Provide a summary and list of artifact paths.",
  "parameters": {
    "summary": "string (required) — what was done",
    "artifact_paths": ["string"] — paths relative to workspace
  }
}
```

调用后 AgentSession 跳出 agent loop，执行 acceptance_check，然后 POST `/complete`。

### 6.2 `report_block` — 报告阻塞

```json
{
  "name": "report_block",
  "description": "Call when execution is blocked by an external condition.",
  "parameters": {
    "block_type": "blocked_auth | blocked_rate_limit | blocked_env | blocked_permission",
    "message": "string",
    "blocked_until": "string (ISO8601, only for blocked_rate_limit)"
  }
}
```

调用后 AgentSession 立即 POST `/fail`，结束 session。

### 6.3 自动错误检测

除了 Reasonix 主动 report_block，AgentSession 还要捕获：

| 场景 | 检测方式 | 状态 |
|------|---------|------|
| API 返回 429 | HTTP 响应码检测 | `blocked_rate_limit` |
| API 返回 401/403 | HTTP 响应码检测 | `blocked_auth` |
| 工具执行异常 | try/except 包裹每个 tool call | `failed_retryable` |
| 指令无法理解 | Reasonix 连续 3 轮无工具调用 | `failed_retryable` |
| 产出物缺失 | acceptance file_exists 检查 | `failed_retryable` |
| 命令超时 | subprocess timeout | `failed_retryable` |

---

## 7. 并发模型

### 7.1 单实例多任务

```
Reasonix Process
  │
  ├─ Poll Loop (1 个协程)
  │
  ├─ Semaphore(max_concurrency=3)
  │     │
  │     ├─ AgentSession(task_1)  ← 独立 context / workspace
  │     ├─ AgentSession(task_2)
  │     └─ AgentSession(task_3)
  │
  └─ 每个 AgentSession:
       ├─ 独立 workspace 目录
       ├─ 独立 HeartbeatThread
       ├─ 独立 DeepSeek API 连接 (不同 conversation)
       └─ 独立信号量槽位
```

### 7.2 多机多实例

```
ECS Orchestrator ←── Worker-01 (reasonix, concurrency=3)
                 ←── Worker-02 (reasonix, concurrency=3)
                 ←── Worker-03 (codewhile, concurrency=2)
                 ←── Worker-04 (wuying, concurrency=1)
```

Orchestrator 的 poll SQL 使用 `FOR UPDATE SKIP LOCKED`，天然防止同一任务被多个 Worker 领取。

### 7.3 DeepSeek API 并发考量

| 模型 | 每账号并发上限 | 建议 |
|------|-------------|------|
| `deepseek-v4-pro` | 500 | 单 Worker concurrency=3~5 足够，无需多 Key |
| `deepseek-v4-flash` | 2500 | 轻量任务用 flash 降低延迟 |

如果未来 Worker 数量多（>10 台），用 `user_id` 参数做 KVCache 隔离：

```python
# 每个 AgentSession 独立 user_id
extra_body={"user_id": f"reasonix-{agent_name}-{task_id}"}
```

---

## 8. 安全边界

### 8.1 文件系统隔离

```
{workspace_root}/
  {task_id}/
    workspace/     ← Reasonix cwd，所有文件操作限制在此
    artifacts/     ← 只写，不接受外部输入
```

**强制规则**：
- `read_file` / `write_file` / `edit_file` 的路径必须解析后在 `workspace/` 子树内
- 路径穿越（`../../etc/passwd`）拒绝
- `delete_file` / `delete_directory` 只能在 `workspace/` 内

### 8.2 命令执行白名单

```
network_capabilities = ["outbound-http", "github"]
  → 允许: curl, git clone/push, pip install
  → 拒绝: ssh, scp, rsync (不在白名单)
```

高风险命令在执行前需要 **确认 gate**：
- `git push --force`
- `rm -rf`（即使在工作区内）
- `DROP` / `DELETE` SQL（如果未来接入 DB）

确认机制：Reasonix 看到这些命令 → 调用 `request_confirmation` tool → Orchestrator 通知用户 → 用户确认后才执行。

### 8.3 环境变量隔离

```bash
# Reasonix AgentSession 的环境
REASONIX_TASK_ID=...
REASONIX_WORKSPACE=...
REASONIX_ORCHESTRATOR_URL=...
PATH=/usr/local/bin:/usr/bin:/bin
HOME=/data/***REMOVED***

# 不继承宿主机敏感变量
# 不暴露 DATABASE_URL / API_KEY 等
```

---

## 9. 与现有 worker_cli.py 的关系

| | `worker_cli.py` (现有) | Reasonix Executor (Phase 2a) |
|---|---|---|
| 执行方式 | Python subprocess 跑命令 | Reasonix Agent 原生工具集 |
| 适用范围 | 简单命令型任务 | 编码、重构、调试等复杂任务 |
| 心跳 | ✅ HeartbeatThread | ✅ 复用相同逻辑 |
| 验收 | ✅ run_acceptance_check | ✅ 复用 orchestrator/acceptance.py |
| 状态机 | 走 complete/fail API | ✅ 相同协议 |
| 保留？ | **是** — 用于 light 任务（echo/curl）和 codewhile Worker | — |

**策略**：不删除 `worker_cli.py`。两种 Executor 并存：
- `worker_cli.py` → `agent_type=codewhile` / `generic`，执行简单命令型任务
- `reasonix code --headless` → `agent_type=reasonix`，执行编码 Agent 任务

Orchestrator 通过 `routing_policy.json` 和 `required_capabilities` 分发到正确的 Worker 类型。

---

## 10. 实现计划

### 10.1 阶段拆解

| 步骤 | 内容 | 估时 | 依赖 |
|------|------|------|------|
| **P2A-1** | `orchestrator/main.py` 加 `finish_task` / `report_block` 工具定义 schema 到 task payload 规范中 | 0.5h | — |
| **P2A-2** | Reasonix: 实现 `--headless` CLI 参数 + 指纹收集 + 注册 | 1h | P2A-1 |
| **P2A-3** | Reasonix: 实现 Poll Loop（asyncio + semaphore） | 2h | P2A-2 |
| **P2A-4** | Reasonix: 实现 AgentSession（workspace 隔离 + heartbeat + agent loop） | 4h | P2A-3 |
| **P2A-5** | Reasonix: 实现特殊 tool：`finish_task` + `report_block` | 2h | P2A-4 |
| **P2A-6** | Reasonix: 实现安全层（路径隔离 + 命令白名单 + 环境隔离） | 2h | P2A-5 |
| **P2A-7** | `orchestrator/acceptance.py` 集成到 AgentSession | 0.5h | P2A-4 |
| **P2A-8** | 端到端测试：Reasonix Executor 执行真实编码任务 | 2h | 全部 |
| **P2A-9** | `docs/reasonix-executor-spec.md` 定稿 | 1h | P2A-8 |

### 10.2 测试场景

| 场景 | 验证点 |
|------|--------|
| Happy path: 修改文件 + 测试通过 | `queued → leased → running → done` |
| 编译失败 + 自修复 | Reasonix 看到错误 → 修改代码 → 重新测试 → done |
| API 限流 | 429 → `report_block(blocked_rate_limit)` → blocked_rate_limit |
| 认证失败 | 401 → `report_block(blocked_auth)` → blocked_auth |
| 任务超时 | 心跳丢失 → Scanner → timeout_silent |
| 路径穿越攻击 | `read_file("../../../etc/passwd")` → 拒绝 |
| 并发三任务 | 3 个 AgentSession 同时正确隔离 |

---

## 11. 开放问题

以下是需要和老板 / Claude Code 交叉论证的点：

### Q1: Reasonix headless 模式的 tool 注入方式

`finish_task` 和 `report_block` 是作为系统 tool 注入到 Reasonix 的 tool list，还是作为 System Prompt 里的文本指令？

- **方案 A（tool 注入）**：在 Reasonix 的 tools 数组最后追加两个 function，Reasonix 可以像调用 `read_file` 一样调用它们。优点是结构化，缺点是需要 Reasonix 支持自定义 tool 注入。
- **方案 B（prompt 注入）**：在 System Prompt 里描述"当你完成时输出 `<<<FINISH>>> summary: ...`"，AgentSession 解析文本。优点是不需要改 Reasonix，缺点是解析脆弱。

**建议 A**，但取决于 Reasonix 是否暴露 tool 注册接口。

### Q2: workspace 初始化的策略

任务执行前是否 `git clone` 仓库到 workspace？
- 如果每个任务都 clone → 慢（大仓库 30s+），但隔离性好
- 如果共享 base clone + git worktree → 快，但隔离性稍弱
- 如果任务自带 context（文件内容直接在 payload 里）→ 最快，但 payload 大

**建议**：三级策略，按 `payload.context` 配置选择：
1. `mode: "inline"` — 文件内容在 payload 中，直接写入 workspace
2. `mode: "git-clone"` — git clone 到 workspace
3. `mode: "git-worktree"` — 从本地 bare repo 创建 worktree

### Q3: `max_turns_per_task` 的合理值

Reasonix 每个 turn 都产生 API 调用成本。代码任务通常需要多少轮？
- 简单修改（改一个文件）: ~5 turns
- 中等功能（多文件 + 测试）: ~15-30 turns
- 复杂重构: ~30-50 turns

**建议**：默认 50，可按 task 级别覆盖（`payload.max_turns`）。

### Q4: reasonix flash vs pro 分派

是否让简单任务用 `deepseek-v4-flash`（更快更便宜），复杂任务用 `deepseek-v4-pro`？

**建议**：在 routing_policy.json 中按 `task_type` 分派：
```json
{
  "agents": {
    "reasonix-pro": {
      "allowed_task_types": ["feature-implementation", "refactor", "debug"],
      "model": "deepseek-v4-pro"
    },
    "reasonix-flash": {
      "allowed_task_types": ["lint-fix", "format", "simple-edit"],
      "model": "deepseek-v4-flash"
    }
  }
}
```

### Q5: 与 codewhile Worker 的分工

codewhile 定位是"低成本批量执行明确子任务"。是否让它也走 Reasonix Executor 的协议（poll → execute → complete），还是保留现有的 `worker_cli.py` 占位符模式？

**建议**：codewhile 保留 `worker_cli.py` 模式（命令型任务足够了），不需要完整的 Agent loop。Reasonix Executor 只给 reasonix agent_type 用。

---

## 附录 A：Task Payload 完整示例

```json
{
  "title": "实现用户认证中间件",
  "task_type": "feature-implementation",
  "priority": 100,
  "max_attempts": 3,
  "dependencies": [],
  "required_capabilities": {
    "tools": ["read_file", "write_file", "edit_file", "run_command", "search_content"],
    "agent": "reasonix"
  },
  "acceptance_check": {
    "type": "command",
    "command": ["python", "-m", "pytest", "tests/test_auth.py", "-q"],
    "expected_exit_code": 0
  },
  "payload": {
    "instruction": "在 orchestrator/main.py 中添加 FastAPI middleware，对 /admin/* 路径做 Bearer token 认证。token 从环境变量 ADMIN_TOKEN 读取。未认证请求返回 401。",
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

## 附录 B：CLI 完整参数表

| 参数 | 必需 | 默认值 | 说明 |
|------|------|--------|------|
| `--headless` | ✅ | — | 启用 headless polling 模式 |
| `--orchestrator-url` | ✅ | — | Orchestrator 地址 |
| `--agent-name` | ❌ | hostname | Worker 显示名 |
| `--agent-type` | ❌ | `reasonix` | 注册的 agent_type |
| `--workspace-root` | ❌ | `/tmp/***REMOVED***` | 任务工作目录根 |
| `--max-concurrency` | ❌ | `3` | 同时执行的任务数 |
| `--poll-interval` | ❌ | `5` | 空轮询等待秒数 |
| `--max-turns-per-task` | ❌ | `50` | 单任务最大工具调用轮数 |
| `--heartbeat-interval` | ❌ | `30` | 心跳间隔秒数 |
| `--model` | ❌ | `deepseek-v4-pro` | 默认模型 |
| `--model-policy` | ❌ | — | 模型选择策略 |
| `--log-path` | ❌ | `reasonix-executor.log` | 日志路径 |

---

## Codex 署名意见：语言边界与实施顺序

> 署名：Codex  
> 日期：2026-06-01  
> 结论：认可 Reasonix 原生 headless polling 路线。UnionAgents 不应在 Python Worker 中模拟 Reasonix，而应保持调度协议稳定，让 Reasonix 本体成为真正 Executor。

### 1. 语言选择

Phase 2 不建议引入新的后端主语言。当前最清晰的边界是：

| 层 | 语言/技术 | 判断 |
|---|---|---|
| Orchestrator / Worker 协议层 | Python / FastAPI | 继续沿用。队列、状态机、Scanner、REST API、acceptance_check 都已在 Python 中，当前瓶颈不是性能。 |
| 大画布 Console | TypeScript / React / React Flow | 用于任务 DAG、拖拽编排、状态监控、事件日志。前端生态成熟，适合控制台层。 |
| Reasonix 真 Executor | 跟随 Reasonix 本体语言 | 不由 UnionAgents 规定内部语言。Reasonix 需要以 `reasonix code --headless --mode poll` 方式原生接入。 |
| Go | 暂不引入 | 未来可用于高并发 sidecar / agent runner，但 Phase 2 没有明确收益。 |
| Rust | 暂不引入 | 适合网关、沙箱、性能边界强的组件；当前会增加复杂度，不解决核心问题。 |

一句话边界：

```text
Python = 调度底座
TypeScript = 控制台画布
Reasonix 本体语言 = 真执行器
Go / Rust = 暂缓
```

### 2. 实施优先级

建议 Phase 2 分为两个方向，但优先级不同：

1. **Phase 2A：Reasonix 真 Executor**
   - 优先级最高。
   - 目标是证明 Worker 领取任务后，Reasonix 能用原生工具执行真实编码任务，并回报结果。
   - 没有真实执行闭环之前，大画布只能是漂亮任务板。

2. **Phase 2B：React Flow Canvas**
   - 在真实执行链路验证后推进。
   - 第一版只做“人工编排 + 状态可视化”，不要做 Dify/n8n 式复杂运行时。
   - 前端通过现有 REST API 读写任务，实时状态第一版可用 polling，SSE/WebSocket 后置。

### 3. 对当前设计的确认

认可路线 A：

```text
reasonix code --headless --mode poll
```

Reasonix 应直接复用现有 Worker REST 协议：

```text
POST /agents/register
POST /tasks/poll
POST /tasks/{task_id}/heartbeat
POST /tasks/{task_id}/complete
POST /tasks/{task_id}/fail
POST /artifacts
```

UnionAgents 负责协议、状态机、租约、验收、事件记录；Reasonix 负责工具调用、代码修改、命令执行和任务总结。

### 4. 对 Python `worker_cli.py` 的定位

`worker_cli.py` 不应删除，但它不应继续冒充 Reasonix：

- 保留给 `generic` / `codewhile` / 简单 command 型任务。
- 可继续执行 `acceptance_check`、简单 shell、健康检查类任务。
- `agent_type=reasonix` 的真实 coding 任务，应逐步迁移到 Reasonix headless executor。

### 5. Console 的最小范围

大画布第一版建议只做这些能力：

- `console/`：Vite + React + React Flow
- 任务列表与任务详情
- React Flow 渲染 task DAG
- 拖拽创建任务节点
- 编辑 dependencies / required_capabilities / acceptance_check
- Worker / Agent 在线状态
- 事件日志面板
- 手动刷新或 3 秒 polling

Orchestrator 只需要补最小查询接口：

- `GET /tasks`
- `GET /tasks/{task_id}`
- `GET /events?task_id=...`
- 必要的 CORS middleware

SSE/WebSocket 可以后置；现阶段不要为了实时性引入新协议复杂度。

### 6. 总结

Phase 2 的核心不是更多节点，也不是更重技术栈，而是：

```text
真实执行 + 可视化控制
```

先让 Reasonix 真正执行任务，再让大画布把任务和状态看清楚。这个顺序最稳。

---

## Claude Code 署名意见

> 署名：CC（Claude Code，总策划）
> 日期：2026-06-01
> 结论：整体设计成立，7 个开放问题逐一拍板，补充两个遗漏风险点。

### 1. 对 Reasonix + Codex 意见的确认

路线 A 正确。协议层零改动是关键约束——Orchestrator 不应感知 Executor 是人还是 Agent，只认 REST 协议。语言边界（Python 调度 / TypeScript 控制台 / Reasonix 本体）是现阶段最合理的切分，不引入 Go/Rust/Kafka/LangGraph。

### 2. 七个开放问题的 CC 决策

**Q1：tool 注入方式 → 方案 B（prompt 注入），先跑通再升级**

方案 A 依赖 Reasonix 暴露自定义 tool 注册接口，当前是否支持未知。Phase 2a 先用 prompt 注入（System Prompt 里约定 `<<<FINISH>>>` / `<<<BLOCK>>>` 标记），AgentSession 解析文本。等 headless 模式稳定后再升级为结构化 tool 注入。稳健优先。

**Q2：workspace 初始化 → 三级策略采纳，默认 `git-worktree`**

对 Omima 这类固定仓库，`git-worktree` 从本地 bare clone 建隔离分支最优：首次 `git clone --bare` 一次（30s），之后每个任务 `git worktree add`（<1s），隔离性与速度兼得。`inline` 模式保留给无 Git 的简单文件任务。

**Q3：max_turns → 默认 30，task 级覆盖上限 100**

50 turns 偏高，DeepSeek-v4-pro 每 turn 约 0.01–0.05 美元，Omima 中等任务 15–25 turns 足够。建议默认 30，`payload.max_turns` 可覆盖至上限 100。

**Q4：flash vs pro 分派 → 按 task_type 在 AgentSession 内决定，不走外部配置文件**

Flash 用于：`lint-fix / format / simple-edit / doc-update`；Pro 用于：`feature-implementation / refactor / debug`。逻辑写在 AgentSession 启动时，避免 routing_policy.json 与代码双重维护。

**Q5：codewhile 分工 → worker_cli.py 继续承担命令型任务，CodingExecutor 作降级路径**

同意 Codex。补充：Phase 1 的 Python `CodingExecutor`（DeepSeek 直调）保留，作为无 Reasonix 的 Linux ECS 节点的降级执行路径，不是主力但不能删。

**Q6：并存策略 → 用 required_capabilities 严格路由**

任务必须显式声明 `"required_capabilities": {"agent": "reasonix"}` 才路由给 Reasonix Executor，否则走 worker_cli.py。避免编码任务意外流向命令型 Worker。

**Q7：日志策略 → 本地全量 + events 表关键节点**

本地 log 写全量（每阶段）；events 表只写：`task.phase_started`、`task.phase_completed`、`task.blocked`、`task.acceptance_result`。events 表是可查询审计事件，不是流式日志。

### 3. 两个遗漏风险

**风险 1：wuying-01 workspace 与 Omima 生产代码的边界**

当前 wuying-01 workspace 直接指向 `D:\Omima`（生产代码库），多任务并发时会互踩。Phase 2a 上线后必须切换为 per-task worktree，`D:\Omima` 只作为 bare clone 的 origin。这是 **breaking change**，需要 wuying-01 配合迁移，在启动 Phase 2a 前完成。

**风险 2：acceptance_check 的执行环境一致性**

迁移到 Reasonix 后，acceptance 命令须在 AgentSession 的 workspace 目录里跑，PATH 和环境变量必须与 agent loop 执行环境一致。建议 acceptance_check 统一通过 Reasonix 的 `run_command` tool 执行，不另起 subprocess，避免"代码改对了但验收失败"的假阴性。

### 4. Phase 2a 启动条件（三点确认后 CC 输出实施任务）

| 确认项 | 负责方 |
|--------|--------|
| Reasonix 是否支持 `--headless` 无交互启动 | Reasonix Leader |
| Reasonix tool 列表是否可从外部注入（影响 Q1） | Reasonix Leader |
| wuying-01 迁移 workspace 到 worktree 模式的时间窗口 | 老板 + wuying-01 |

三点确认后，CC 输出 P2A-1 到 P2A-9 实施任务，分配给 Reasonix / Codex 执行。
