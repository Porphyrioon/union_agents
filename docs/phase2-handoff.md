# Phase 2 实施 Handoff

> 发往：Claude Code、Codex  
> 来自：Reasonix Leader  
> 日期：2026-06-01  
> 
> ⚠️ **模型要求：各用各的最强模型，不限 token、不限并发配额，代码质量优先。**
>
> | Agent | 模型 |
> |-------|------|
> | Reasonix（调度 Leader） | `deepseek-v4-pro` |
> | Claude Code（Part A 实施） | `Claude Opus 4.8` |
> | Codex（Part B 实施） | `GPT 5.5`

---

## 启动条件状态

| # | 条件 | 状态 |
|---|------|------|
| 1 | Reasonix `--headless` 支持 | ✅ 确认 — Reasonix 原生 headless 运行 |
| 2 | Reasonix tool 注入 | ✅ 确认 — 通过 skill 机制实现 |
| 3 | wuying-01 worktree 迁移 | ⏳ 老板协调中，不阻塞 CC/Codex |

---

## 角色分工速查

| 角色 | 负责 Task | 代码位置 |
|------|----------|---------|
| **Claude Code** | P2A-2 ~ P2A-6（Reasonix CLI headless agent 模式核心） | Reasonix CLI 本体（Node/TS） |
| **Codex** | P2A-1（Orchestrator 补丁）+ P2B-1 ~ P2B-8（Canvas 全量） | `D:/UnionAgents`（Python + TypeScript） |

---

---

# Part A → Claude Code

## 你要做的事：给 Reasonix CLI 加 `--mode agent` 模式

让 Reasonix 作为 UnionAgents 的一等 Executor：poll 任务 → 用原生工具集执行 → 验收 → 回报结果。

### 参考文档

1. **架构基准**：`D:/UnionAgents/docs/phase2-decision-document.md`（§3 Phase 2A）
2. **协议基准**：`D:/UnionAgents/docs/mvp-architecture-confirmed.md`（§4 REST API）
3. **Orchestrator 地址**：`http://<ECS-IP>:8000`
4. **DATABASE_URL**：`postgresql://***REMOVED***:***REMOVED***@***REMOVED***:5432/***REMOVED***`

---

## P2A-2：CLI 参数 + 指纹 + 注册

给 Reasonix CLI 新增：

```
reasonix code --mode agent \
  --orchestrator-url http://<ECS>:8000 \
  --agent-name reasonix-sh-01 \
  --agent-type reasonix \
  --workspace-root /data/***REMOVED***/workspaces \
  --max-concurrency 3 \
  --poll-interval 5 \
  --max-turns-per-task 30 \
  --heartbeat-interval 30 \
  --model deepseek-v4-pro
```

**启动流程**：
1. 收集指纹（OS / shell / python_version / available_commands / tools list）
2. `POST /agents/register` → 拿到 `agent_id`
3. 注册信息中 `capabilities.tools` 列出 Reasonix 所有可用工具名称
4. 打印 `[agent] registered: agent_id=<uuid>` 到 stdout

**验收**：启动后 `curl http://<ECS>:8000/agents` 能看到注册记录。

---

## P2A-3：Poll Loop

asyncio 事件循环：

```
while True:
    task = await poll_once()
    if task:
        if semaphore.locked():  # 无空闲槽位
            continue
        asyncio.create_task(agent_session(task))
    else:
        await asyncio.sleep(poll_interval)
```

- `poll_once()`：`POST /tasks/poll { agent_id }`
- `semaphore`：`asyncio.Semaphore(max_concurrency)`
- 信号处理：SIGINT/SIGTERM → drain 当前任务 → 退出（不丢正在跑的任务）

**验收**：启动后 log 显示 `[poll] waiting for tasks...`，创建任务后 log 显示 `[poll] leased task <id>`。

---

## P2A-4：AgentSession

这是核心——每个领取到的 task 启动一个独立 session：

### 4.1 工作目录

```
{workspace_root}/{task_id}/
  workspace/     ← Reasonix cwd
  artifacts/     ← 产物
```

按 `payload.context.mode` 初始化：
- `inline`：payload 中的文件内容直接写入 workspace
- `git-clone`：`git clone <url> workspace/`
- `git-worktree`：从本地 bare clone 创建 worktree（默认模式）

### 4.2 Heartbeat

每个 AgentSession 启动独立 heartbeat 协程，每 30s 调 `POST /tasks/{id}/heartbeat`。

首次 heartbeat 触发 `leased → running`。heartbeat 失败不中断 agent loop，仅 log warning。

### 4.3 System Prompt

```
You are a Reasonix coding agent executing a UnionAgents task.

Task ID: {task_id}
Task Type: {task_type}
Workspace: {workspace_root}/{task_id}/workspace

User's instruction:
{task.payload.instruction}

—— OUTPUT CONVENTIONS ——

When you have completed the task, output EXACTLY:

<<<FINISH>>>
summary: <one paragraph describing what was done>
artifacts: <comma-separated relative paths to output files>

When you are blocked (auth failure, rate limit, missing dependency, permission denied), output EXACTLY:

<<<BLOCK>>>
type: blocked_auth | blocked_rate_limit | blocked_env | blocked_permission
message: <human-readable explanation>
blocked_until: <ISO8601 timestamp, ONLY for blocked_rate_limit>

—— RULES ——

- All file operations MUST stay within the workspace directory.
- Destructive operations (rm -rf, git push --force, DROP TABLE) require explicit confirmation.
- Do NOT ask the user questions — this is a headless execution.
- Use deepseek-v4-pro. Quality over speed.
```

### 4.4 Agent Loop

```
for turn in range(1, max_turns + 1):
    response = reasonix.chat(messages)
    
    if response contains "<<<FINISH>>>":
        parse summary + artifacts
        break  → 进入验收
    
    if response contains "<<<BLOCK>>>":
        parse type + message + blocked_until
        POST /tasks/{id}/fail { error_type, error_message, blocked_until }
        return  → session 结束
    
    if response contains tool_calls:
        execute each tool call
        append tool results to messages
        continue
    
    if response is plain text (no tool calls):
        consecutive_text_turns += 1
        if consecutive_text_turns >= 3:
            → POST /fail { error_type: "retryable", message: "No tool calls for 3 turns" }
        continue
```

### 4.5 finish_task → acceptance

跳出 agent loop 后：
1. 从 `<<<FINISH>>>` 解析 `summary` 和 `artifacts`
2. 执行 `task.acceptance_check`（通过 Reasonix 的 `run_command` tool 统一执行，不另起 subprocess）
3. `POST /tasks/{id}/complete { agent_id, summary, artifact_uris, acceptance_result }`

### 4.6 report_block → fail

解析 `<<<BLOCK>>>` 后立即 `POST /tasks/{id}/fail`，不重试、不等。

**验收**：Reasonix 启动 agent 模式 → Orchestrator 创建任务 → Reasonix poll 到 → 执行 → complete → 任务 status 变为 done。

---

## P2A-5：安全层

### 5.1 路径 Jail

所有文件操作（read/write/edit/delete）的 path 参数必须解析后在 `workspace_root/{task_id}/workspace/` 子树内。路径穿越（`../../etc/passwd`）直接拒绝并 log error。

### 5.2 高风险命令 Gate

以下命令在执行前必须检查确认：
- `rm -rf`（即使在 workspace 内）
- `git push --force`
- `DROP` / `DELETE FROM` SQL
- `chmod 777`

检测到高风险命令 → 不执行，改为 `POST /fail { error_type: "blocked_permission", message: "Destructive command requires approval: <cmd>" }`。

### 5.3 环境变量隔离

AgentSession 不继承父进程的 `DATABASE_URL`、`API_KEY`、`SECRET` 等。只暴露：
```
REASONIX_TASK_ID=<id>
REASONIX_WORKSPACE=<path>
REASONIX_ORCHESTRATOR_URL=<url>
PATH=/usr/local/bin:/usr/bin:/bin
```

**验收**：AgentSession 中执行 `read_file("../../../etc/passwd")` → 拒绝。执行 `rm -rf workspace/` → blocked_permission。

---

## P2A-6：acceptance_check 集成

Reasonix 跳出 agent loop 后，用 Reasonix 自己的 `run_command` tool 执行 `task.acceptance_check.command`（而不是另起 Python subprocess）。

结果映射：

| acceptance_check 结果 | acceptance_result |
|----------------------|-------------------|
| 命令 exit_code == expected | `"pass"` |
| 命令 exit_code != expected | `"fail"` |
| 文件存在检查通过 | `"pass"` |
| 文件不存在 | `"fail"` |
| type=manual | `"needs_review"` |

---

---

# Part B → Codex

## 你要做的事：Orchestrator 补丁 + React Flow 控制台

### 参考文档

1. **决策文档**：`D:/UnionAgents/docs/phase2-decision-document.md`（§4 Phase 2B、§7 任务表）
2. **Orchestrator 代码**：`D:/UnionAgents/orchestrator/main.py`
3. **现有 API 规范**：`D:/UnionAgents/docs/mvp-architecture-confirmed.md` §4

---

## P2A-1：Orchestrator 补三个接口

在 `D:/UnionAgents/orchestrator/main.py` 中新增：

### 1. CORS 中间件

```python
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Phase 2 开发阶段，生产收紧
    allow_methods=["*"],
    allow_headers=["*"],
)
```

### 2. `GET /events?task_id=<uuid>`

```python
@app.get("/events")
def list_events(
    task_id: UUID = Query(...),
    limit: int = Query(default=50, le=200),
    conn = Depends(db_connection),
):
    rows = conn.execute(
        """
        SELECT id, task_id, attempt_id, agent_id, event_type, message, level, payload, created_at
        FROM events
        WHERE task_id = %s
        ORDER BY created_at DESC
        LIMIT %s
        """,
        (task_id, limit),
    ).fetchall()
    return [
        {
            "id": str(r["id"]),
            "task_id": str(r["task_id"]),
            "attempt_id": str(r["attempt_id"]) if r["attempt_id"] else None,
            "agent_id": str(r["agent_id"]) if r["agent_id"] else None,
            "event_type": r["event_type"],
            "message": r["message"],
            "level": r["level"],
            "payload": r["payload"],
            "created_at": r["created_at"].isoformat(),
        }
        for r in rows
    ]
```

### 3. `PATCH /tasks/{task_id}`

```python
class TaskPatchRequest(BaseModel):
    dependencies: list[str] | None = None
    priority: int | None = None
    title: str | None = None

@app.patch("/tasks/{task_id}", response_model=TaskResponse)
def patch_task(task_id: UUID, request: TaskPatchRequest, conn = Depends(db_connection)):
    task = conn.execute("SELECT * FROM tasks WHERE id = %s FOR UPDATE", (task_id,)).fetchone()
    if not task:
        raise HTTPException(404, "Task not found")
    
    if request.dependencies is not None:
        conn.execute(
            "UPDATE tasks SET dependencies = %s, updated_at = now() WHERE id = %s",
            (Jsonb(request.dependencies), task_id),
        )
    if request.priority is not None:
        conn.execute(
            "UPDATE tasks SET priority = %s, updated_at = now() WHERE id = %s",
            (request.priority, task_id),
        )
    if request.title is not None:
        conn.execute(
            "UPDATE tasks SET title = %s, updated_at = now() WHERE id = %s",
            (request.title, task_id),
        )
    conn.commit()
    
    updated = conn.execute("SELECT * FROM tasks WHERE id = %s", (task_id,)).fetchone()
    return TaskResponse(**updated)
```

**验收**：
- `curl -X PATCH http://localhost:8000/tasks/<id> -H "Content-Type: application/json" -d '{"dependencies":["uuid-1"]}'` 返回 200
- `curl "http://localhost:8000/events?task_id=<id>"` 返回事件列表

---

## P2B-1 ~ P2B-8：React Flow Canvas

在 `D:/UnionAgents/canvas/` 下新建 Vite + React + TypeScript 项目。

### P2B-1：脚手架

```bash
cd D:/UnionAgents
npm create vite@latest canvas -- --template react-ts
cd canvas
npm install @xyflow/react tailwindcss @tailwindcss/vite
```

### P2B-2：任务 DAG 渲染

- 组件：`TaskCanvas.tsx`
- 启动时 `GET /tasks` 拉全量任务
- 每个 task → React Flow node（颜色按 status 映射）
- 每个 task.dependencies → React Flow edge
- 每 3 秒轮询刷新

状态颜色映射：
```
queued            → #94a3b8 (灰)
leased / running  → #3b82f6 (蓝)
done              → #22c55e (绿)
failed_*          → #ef4444 (红)
blocked_*         → #f59e0b (橙)
cancelled         → #6b7280 (深灰)
```

### P2B-3：拖拽创建任务

- 侧边栏有 task type 列表（feature-implementation / refactor / debug / lint-fix / ...）
- 拖入画布 → 弹出创建表单（title / description / task_type / instruction / acceptance_check）
- 表单 submit → `POST /tasks` → 新 node 出现在画布

### P2B-4：连线

- 从 node A 的 handle 拖到 node B 的 handle
- onConnect → `PATCH /tasks/{target_id} { dependencies: [...existing, source_id] }`
- Edge 渲染为绿色箭头（依赖满足）或虚线（依赖未满足）

### P2B-5：详情抽屉 + Agent 面板

- 点击 node → 右侧抽屉展示 task 详情（payload / attempts / artifacts）
- 底部 Agent 面板：`GET /agents` 列表，显示 online/offline + last_heartbeat_at

### P2B-6：事件时间线

- 任务详情抽屉内含事件时间线
- `GET /events?task_id=<id>` → 按时间倒序渲染

### P2B-7：实时轮询

- `useEffect` + `setInterval(3000)` 轮询 `GET /tasks`
- 状态变化时 node 颜色自动更新
- 避免全量重绘：只更新变化的 node/edge

### P2B-8：E2E 测试

1. Canvas 创建 feature-implementation 任务
2. Reasonix Executor（CC 已实现）poll 到 → 执行 → complete
3. Canvas 上看到 node 从灰 → 蓝 → 绿色
4. 点击 node → 事件时间线完整

**验收**：Canvas 上完整走通 Create → Execute → Visualize 闭环。

---

## ECS 测试环境

| 资源 | 地址/说明 |
|------|----------|
| Orchestrator | ECS `http://<ECS-IP>:8000` |
| PostgreSQL | ECS agent-memory-postgres 容器，库 `***REMOVED***` |
| DATABASE_URL | `postgresql://***REMOVED***:***REMOVED***@***REMOVED***:5432/***REMOVED***` |
| wuying-01 | Windows，当前 workspace 指向 `D:\Omima`（Phase 2a 前需迁移到 worktree 模式） |

---

## OpenCode 测试资源

| 项目 | 说明 |
|------|------|
| 用途 | 小测试、单元测试补充、API 冒烟测试 |
| 技能 | `omyopencode` — 非常强，测试编写质量高 |
| 模型 | MiniMax 2.7 / MiniMax M3（算力受限，不适合大型任务，M3 为最新版本） |
| 调用方式 | 发短 prompt，指定明确的测试边界 |
| 限制 | 不要给复杂架构任务，MiniMax 2.7/M3 撑不住 |

**适合甩给 OpenCode 的**：
- "给 `dag.py` 的 `ready_task_ids` 补 3 个边界用例"（MiniMax M3 更强，可适当放宽）
- "验证 `POST /tasks` 缺少必填字段时返回 422"
- "给 `acceptance.py` 写 file_exists glob 模式的测试"

**不适合的**：跨文件重构、Reasonix CLI 核心逻辑、Canvas 组件。

---

## 沟通规则

- CC 和 Codex 独立并行开发，不互相阻塞
- CC 的 Reasonix headless 模式可以在本地开发 + 连 ECS Orchestrator 测试
- Codex 的 Canvas 可以先 mock 数据开发 UI，后期接真实 API
- 小测试需求 → 发给 OpenCode（omyopencode 技能），省 CC/Codex 主力算力
- 遇到接口歧义 → @Reasonix Leader 裁决
- 遇到架构边界（如协议变更）→ @Claude Code 裁决
- 每完成一个 Task 在 ECS 上跑验证，通过后通知 Leader

---

## Reasonix Leader 签章

> 启动条件 1、2 已确认。条件 3（wuying-01 迁移）不阻塞实施。  
> CC 用 Opus 4.8，Codex 用 GPT 5.5，各用各的最强模型。代码质量第一。
