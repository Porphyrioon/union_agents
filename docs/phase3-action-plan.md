# Phase 3 行动计划 — Handoff

> 发往：Claude Code、Codex  
> 来自：Reasonix Leader  
> 日期：2026-06-01  
> 
> ⚠️ **本 handoff 包含全部信息。CC 和 Codex 各拿各的 Task 独立开工，不需要来回转发。唯一接口点：P3-0 Protocol Spec（Reasonix 交付后双方按 spec 对齐）。**

---

## 模型要求

| Agent | 模型 |
|-------|------|
| Claude Code（Part A 执行侧） | Claude Opus 4.8 |
| Codex（Part B 展示侧） | GPT 5.5 |

---

## 参考文档

1. **决策文档**：`D:/UnionAgents/docs/phase3-decision-document.md`（§3 架构、§4 画布、§5 任务表）
2. **Phase 1 代码基准**：`D:/UnionAgents/orchestrator/main.py`
3. **Phase 2 代码基准**：`D:/UnionAgents/canvas/`、`D:/UnionAgents/packages/agent/`
4. **ECS 地址**：`111.228.42.18`，密码 `Turan800516$`
5. **DATABASE_URL**：`postgresql://***REMOVED***:***REMOVED***@***REMOVED***:5432/***REMOVED***`

---

---

# Part A → Claude Code

## 你的任务：P3-A1、P3-A2、P3-C1、P3-D1

执行侧——让 Agent 能被远程拉起来、跑起来、协作起来。

---

## P3-A1：Launcher Daemon 单机版

### 目标

每台注册机器上一个 Python 进程，接受 WebSocket 连接，spawn CLI 并流式回传 stdout/stderr。

### 接口合约（P3-0 定义）

```
WebSocket /ws/launchers/{machine_id}
  ← { "action": "spawn", "session_id": "...", "command": ["claude", "-p", "..."], "env": {...}, "cwd": "/path" }
  → { "type": "stdout", "session_id": "...", "data": "line text\n" }
  → { "type": "stderr", "session_id": "...", "data": "error\n" }
  → { "type": "exit", "session_id": "...", "exit_code": 0 }
  ← { "action": "signal", "session_id": "...", "signal": "SIGINT" }
```

### 核心逻辑

```python
# launcher_daemon.py
import asyncio, json, os, signal, websockets

sessions = {}  # session_id → asyncio.Process

async def spawn(session_id, command, env, cwd):
    proc = await asyncio.create_subprocess_exec(
        *command,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        env={**os.environ, **env},
        cwd=cwd,
    )
    sessions[session_id] = proc
    return proc

async def stream_output(proc, ws, session_id):
    async def read_stream(stream, prefix):
        async for line in stream:
            await ws.send(json.dumps({
                "type": prefix, "session_id": session_id,
                "data": line.decode()
            }))
    await asyncio.gather(
        read_stream(proc.stdout, "stdout"),
        read_stream(proc.stderr, "stderr"),
    )
    exit_code = await proc.wait()
    await ws.send(json.dumps({"type": "exit", "session_id": session_id, "exit_code": exit_code}))
    sessions.pop(session_id, None)

async def handler(websocket):
    async for msg in websocket:
        req = json.loads(msg)
        if req["action"] == "spawn":
            proc = await spawn(req["session_id"], req["command"], req.get("env", {}), req.get("cwd", "/tmp"))
            asyncio.create_task(stream_output(proc, websocket, req["session_id"]))
        elif req["action"] == "signal":
            proc = sessions.get(req["session_id"])
            if proc:
                sig = getattr(signal, req.get("signal", "SIGINT"), signal.SIGINT)
                proc.send_signal(sig)
```

### 安全

- 命令白名单：只允许 `claude`, `codex`, `node`（ua-agent）, `python`
- cwd 限制在 `/data/***REMOVED***/workspaces/{task_id}/` 子树
- 最大运行时长 30min，超时 SIGKILL
- stdin 关闭（-p 模式不需要交互）

### 部署

```bash
# 每台机器
pip install websockets
python launcher_daemon.py --port 9001 --token <shared-secret>
# systemd / Windows service 开机自启
```

### Windows 兼容

- `ComSpec` 处理：Python 子进程默认用 `cmd.exe`，spawn 时不需要特殊设置
- 信号：Windows 不支持 SIGINT，用 `proc.terminate()` 替代
- 路径：`D:\ua-workspaces\{task_id}\`

### 验收

从 Streaming Gateway 发 spawn 请求 → Launcher 返回 stdout 流 → Gateway 收到 SSE event。

---

## P3-A2：Adapter 层

### 目标

参考 LobeHub RFC 13927 的 `createAdapter` 模式，把不同 CLI 的原始输出转为统一的 `AgentStreamEvent`。

```typescript
// AgentStreamEvent 统一格式 (P3-0 定义)
type AgentStreamEvent =
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; id: string; content: string }
  | { type: "assistant_text"; content: string }
  | { type: "step_start"; step: number }
  | { type: "step_end"; step: number }
  | { type: "session_init"; session_id: string }
  | { type: "error"; message: string }
  | { type: "done"; usage: { input_tokens: number; output_tokens: number } }
```

```typescript
// 每个 CLI 一个 adapter
interface AgentAdapter {
  adapt(rawLine: string): AgentStreamEvent[];
  flush(): AgentStreamEvent[];
}

function createAdapter(type: "claude-code" | "codex" | "reasonix"): AgentAdapter
```

- CC adapter：解析 `stream-json` 格式（LobeHub 已验证）
- Codex adapter：解析 Codex CLI 的 JSON 输出
- Reasonix adapter：解析 ua-agent 的日志格式

### 验收

给每个 adapter 喂一条 CLI 原始输出 → 输出正确的 AgentStreamEvent。

---

## P3-C1：CC Worker

### 目标

Python Worker（~100 行），poll 任务 → 调 Claude API → complete。

```python
# cc_worker.py
import anthropic

async def execute_task(task):
    client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    response = client.messages.create(
        model="claude-opus-4-8-20250514",
        max_tokens=4096,
        messages=[{"role": "user", "content": task["payload"]["instruction"]}],
    )
    summary = response.content[0].text
    # ... complete task via Orchestrator API
```

- 注册 capabilities：`{"agent": "claude"}`
- 支持 inline 模式（文件内容在 payload 中）
- 错误处理：API 错误 → `failed_retryable`，内容过滤 → `failed_final`

### 验收

创建 CC 任务 → CC Worker poll → Claude API 执行 → complete → 任务 done。

---

## P3-D1：Hub Worker 基础版

### 目标

接收用户自然语言需求 → 拆为子任务 → 分配 Agent → 监控进度 → 继续推进。

### Plan-Execute 循环（参考 LobeHub agent-runtime）

```
1. 用户输入: "给 Omima 加登录页"
2. Hub 拆任务:
   - T1: CC 审查设计方案 (agent:claude)
   - T2: Reasonix 实现代码 (agent:reasonix)
   - T3: CC 审查代码 (agent:claude)
3. POST /tasks 创建 T1, T2, T3（含 dependencies）
4. 轮询 /tasks 等待完成
5. 收集结果 → 继续推进或回报用户
```

### 记忆

- 每轮从 `hub_sessions` 读目标 + 状态
- 从 `events` 读历史消息和步骤
- 生成压缩 context pack 给 LLM（控制 token 成本）
- 完成后写 events（hub.message / hub.step / hub.context_snapshot）

### 验收

Hub 控制台输入需求 → Hub Worker 自动拆 3 个子任务 → CC + Reasonix 执行 → 全部 done。

---

---

# Part B → Codex

## 你的任务：P3-B1、P3-B2、P3-B3、P3-D2、P3-E1

展示侧——让 Canvas 变成大画布，Agent 节点内嵌实时流。

---

## P3-B1：Streaming Gateway 独立进程

### 目标

独立进程（:8001），承接两类连接：

```
Canvas ← SSE /stream/sessions/{session_id}  ← Gateway  ← WebSocket ← Launcher
Canvas → WebSocket /ws/launchers/{machine_id} → Gateway → WebSocket → Launcher
```

### 核心逻辑

```python
# streaming_gateway.py (独立 FastAPI 或纯 asyncio)
# SSE endpoint: agent→browser 的单向流
@app.get("/stream/sessions/{session_id}")
async def stream_session(session_id: str):
    async def event_generator():
        queue = get_or_create_queue(session_id)
        while True:
            event = await queue.get()
            yield f"data: {json.dumps(event)}\n\n"
    return StreamingResponse(event_generator(), media_type="text/event-stream")

# WS endpoint: Gateway→Launcher 的双向控制
@app.websocket("/ws/launchers/{machine_id}")
async def launcher_ws(websocket, machine_id: str):
    # 连接 Launcher Daemon
    async with websockets.connect(f"ws://{machine_addr}:9001") as launcher:
        # 双向转发
        ...
```

### SSE 事件格式（P3-0 定义）

```
event: tool_use
data: {"session_id":"...","type":"tool_use","name":"read_file","input":{...}}

event: assistant_text
data: {"session_id":"...","type":"assistant_text","content":"I'll modify..."}

event: done
data: {"session_id":"...","type":"done","usage":{"input_tokens":1500,"output_tokens":800}}
```

### 关键

- SSE endpoint 支持多浏览器同时连接（fanout）
- Gateway 将关键事件写 events 表（不写全量 stdout）
- 全量日志保留在 Launcher 机器本地
- Gateway 不依赖 Orchestrator 进程

### 验收

Launcher Daemon 启动 → Gateway 连上 → Canvas SSE 收到实时流。

---

## P3-B2：Canvas Agent 节点升级

### 目标

把 Phase 2 的任务节点升级为 Agent 节点，内嵌实时输出。

### 技术栈

- xterm.js（终端渲染，LobeHub/AionUI 同款）
- EventSource API（SSE 客户端，零依赖）
- 现有 React Flow canvas

### 节点设计

```
┌─ Agent 节点 ───────────────────────────┐
│  🤖 Reasonix          ● running        │
│  ┌──────────────────────────────────┐  │
│  │ $ read_file main.py              │  │
│  │ 123 lines loaded                 │  │
│  │ $ edit_file main.py:45           │  │
│  │ Replaced 3 lines                 │  │
│  │ $ python -m pytest -q            │  │
│  │ 8 passed                         │  │
│  │ ✅ done                          │  │
│  └──────────────────────────────────┘  │
│  [Stop] [Expand] [Rerun]               │
└────────────────────────────────────────┘
```

- 节点颜色 = Agent 状态（green=running, gray=idle, red=error）
- 点击节点 → xterm.js 展开/折叠
- SSE 流式写入 xterm.js
- Stop 按钮 → WebSocket 发 SIGINT → Launcher

### 验收

创建任务 → wuying-01 Reasonix Agent 领取执行 → Canvas 节点内实时看到输出流。

---

## P3-B3：Agent 模板面板

### 目标

侧边栏有 Agent 模板列表，拖入画布即注册+启动。

```
侧边栏 Agent Templates:
┌──────────────┐
│ 🧠 Hub       │ ← 拖入画布
│ 🔍 CC 审查   │
│ 🔧 Reasonix  │
│ 📝 Codex     │
└──────────────┘
```

- 拖入 → 弹出配置表单（agent name / model / concurrency）
- 提交 → POST /agents/register + 通知 Launcher 启动
- 节点出现在画布，状态 online

### 验收

从模板拖入 "Reasonix" → 画布出现节点 → wuying-01 上 ua-agent 启动 → 节点状态变 green。

---

## P3-D2：Hub 记忆 DB

### 目标

在 PostgreSQL 中新增 hub_sessions 表 + 扩展 events 表。

```sql
CREATE TABLE hub_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    objective TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'paused', 'completed', 'cancelled')),
    model_policy TEXT,
    owner TEXT NOT NULL DEFAULT 'system',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    closed_at TIMESTAMPTZ
);

-- events 表无需改 DDL，只需在应用层扩展 event_type 枚举值
-- 新增: hub.message, hub.step, hub.context_snapshot
```

### 验收

`hub_sessions` 表可读写，events 表接受 `hub.message` 类型。

---

## P3-E1：Canvas PWA 化 + ECS 部署

### 目标

Canvas build → nginx 静态服务 → 笔记本浏览器访问。

### PWA

- `vite-plugin-pwa` 生成 service worker + manifest
- 离线缓存 Canvas shell（节点模板、UI 框架）
- 实时数据仍需网络（SSE）

### 部署

```bash
cd canvas
VITE_ORCHESTRATOR_URL=http://111.228.42.18:8000 \
VITE_STREAMING_URL=http://111.228.42.18:8001 \
npm run build

# 部署到 ECS
scp -r dist/ root@111.228.42.18:/var/www/canvas/
```

nginx 配置：
```nginx
server {
    listen 80;
    server_name canvas.***REMOVED***.local;
    
    auth_basic "UnionAgents";
    auth_basic_user_file /etc/nginx/.htpasswd;
    
    location / {
        root /var/www/canvas;
        try_files $uri /index.html;
    }
}
```

### 验收

笔记本浏览器打开 `http://111.228.42.18` → 输入 basic auth → Canvas 大画布出现 → 拉 Agent → 看到实时流。

---

## 接口对齐清单

CC 和 Codex 的唯一接口点：

| 接口 | 定义方 | 消费方 |
|------|--------|--------|
| AgentStreamEvent JSON schema | P3-0 (Reasonix) | P3-A2 adapter 产出 / P3-B1 Gateway 转发 |
| Launcher WS 消息格式 | P3-0 (Reasonix) | P3-A1 Daemon 接收 / P3-B1 Gateway 发送 |
| SSE event 格式 | P3-0 (Reasonix) | P3-B1 Gateway 产出 / P3-B2 Canvas 消费 |
| hub_sessions + events schema | P3-0 (Reasonix) | P3-D2 Codex DDL / P3-D1 CC 读写 |

---

## 启动顺序

```
Day 0: Reasonix 交付 P3-0 Protocol Spec
       ↓
Day 1-2: CC=P3-A1/A2 + Codex=P3-B1/P3-D2 并行
         Codex 先用 mock stream 跑 P3-B2 Canvas UI
       ↓
Day 2-3: Codex=P3-B2/B3 真实对接（P3-B1 就绪后）
         CC=P3-C1 CC Worker (P3-A1 就绪后)
       ↓
Day 3-5: CC=P3-D1 Hub Worker
       ↓
Day 5: Codex=P3-E1 部署 + CC+Codex=P3-E2 E2E
```

---

## Reasonix Leader 签章

> P3-0 Protocol Spec 马上交付。CC 和 Codex 收到后立即按 §启动顺序 并行开工。  
> 接口已在 §接口对齐清单 中明确，不需要来回转发。  
> 模型：CC 用 Opus 4.8，Codex 用 GPT 5.5。代码质量第一。
>
> Reasonix Leader，2026-06-01
