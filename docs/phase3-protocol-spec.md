# Phase 3 — Protocol Spec（P3-0）

> 交付方：Reasonix Leader  
> 消费方：Claude Code（P3-A1/A2/C1/D1）、Codex（P3-B1/B2/B3/D2/E1）  
> 日期：2026-06-01  
> 本 spec 钉死后双方并行开工，不再修改核心消息格式。

---

## 0. 设计原则

1. **Orchestrator 协议零改动** — 已有 REST API 不变
2. **SSE 优先于 WebSocket** — 单向流用 SSE，双向控制才用 WebSocket
3. **AgentStreamEvent 统一** — 不同 CLI 的输出通过 adapter 转成同一种事件流
4. **消息结构化** — Agent 间通信走信封，不靠自然语言传话

---

## 1. SSE 事件格式（Streaming Gateway → Canvas）

### 1.1 端点

```
GET /stream/sessions/{session_id}
Authorization: Bearer <canvas-token>
```

返回 `text/event-stream`（SSE）。

### 1.2 事件类型

```
event: agent_output
data: {"session_id":"<uuid>","msg_id":"<uuid>","agent_id":"<uuid>","type":"<AgentOutputType>","payload":{...},"timestamp":"<ISO8601>"}
```

#### AgentOutputType 枚举

| type | payload | 说明 |
|------|---------|------|
| `init` | `{agent_name, agent_type, tools[], model}` | Agent 会话初始化 |
| `thinking` | `{content: string}` | 推理过程（可折叠） |
| `tool_use` | `{tool_id, tool_name, input: {}}` | 工具调用开始 |
| `tool_result` | `{tool_id, content: string, error?: string}` | 工具调用结果 |
| `text` | `{content: string}` | 纯文本输出 |
| `warning` | `{message: string}` | 警告 |
| `error` | `{message: string, recoverable: bool}` | 错误 |
| `phase` | `{phase: "plan"\|"execute"\|"review"\|"acceptance", status: "start"\|"end"}` | 阶段切换 |
| `block` | `{block_type: "auth"\|"rate_limit"\|"env"\|"permission", message: string, blocked_until?: string}` | 阻塞 |
| `finish` | `{summary: string, artifacts: string[]}` | Agent 完成 |
| `done` | `{usage: {input_tokens: int, output_tokens: int}, duration_ms: int}` | 会话结束 |
| `heartbeat` | `{}` | 心跳（30s 无其他事件时发送） |

### 1.3 示例流

```
event: agent_output
data: {"session_id":"s1","msg_id":"m1","agent_id":"a1","type":"init","payload":{"agent_name":"reasonix-wuying-01","agent_type":"reasonix","tools":["read_file","write_file","edit_file","run_command"],"model":"deepseek-v4-pro"},"timestamp":"2026-06-01T12:00:00Z"}

event: agent_output
data: {"session_id":"s1","msg_id":"m2","agent_id":"a1","type":"phase","payload":{"phase":"plan","status":"start"},"timestamp":"2026-06-01T12:00:01Z"}

event: agent_output
data: {"session_id":"s1","msg_id":"m3","agent_id":"a1","type":"thinking","payload":{"content":"I need to read the current main.py first."},"timestamp":"2026-06-01T12:00:02Z"}

event: agent_output
data: {"session_id":"s1","msg_id":"m4","agent_id":"a1","type":"tool_use","payload":{"tool_id":"t1","tool_name":"read_file","input":{"path":"orchestrator/main.py"}},"timestamp":"2026-06-01T12:00:03Z"}

event: agent_output
data: {"session_id":"s1","msg_id":"m5","agent_id":"a1","type":"tool_result","payload":{"tool_id":"t1","content":"[745 lines loaded]"},"timestamp":"2026-06-01T12:00:04Z"}

event: agent_output
data: {"session_id":"s1","msg_id":"m6","agent_id":"a1","type":"finish","payload":{"summary":"Added /hello endpoint to main.py","artifacts":["orchestrator/main.py"]},"timestamp":"2026-06-01T12:00:10Z"}

event: agent_output
data: {"session_id":"s1","msg_id":"m7","agent_id":"a1","type":"done","payload":{"usage":{"input_tokens":1500,"output_tokens":800},"duration_ms":10000},"timestamp":"2026-06-01T12:00:10Z"}
```

---

## 2. WebSocket 消息格式（Streaming Gateway ↔ Launcher Daemon）

### 2.1 端点

```
ws://<gateway>:8001/ws/launchers/{machine_id}
```

Gateway 主动连 Launcher。Launcher 启动时向 Gateway 注册。

### 2.2 Gateway → Launcher (control)

```json
{
  "msg_id": "<uuid>",
  "action": "spawn",
  "session_id": "<uuid>",
  "agent_type": "claude-code | codex | reasonix",
  "command": ["claude", "-p", "--output-format", "stream-json"],
  "args": ["The user's prompt..."],
  "env": {"ANTHROPIC_API_KEY": "***"},
  "cwd": "/data/***REMOVED***/workspaces/{task_id}/workspace",
  "timeout_seconds": 1800
}
```

```json
{
  "msg_id": "<uuid>",
  "action": "signal",
  "session_id": "<uuid>",
  "signal": "SIGINT"
}
```

```json
{
  "msg_id": "<uuid>",
  "action": "status",
  "session_id": "<uuid>"
}
```

### 2.3 Launcher → Gateway (events)

```json
{
  "msg_id": "<uuid>",
  "type": "spawned",
  "session_id": "<uuid>",
  "pid": 12345
}
```

```json
{
  "msg_id": "<uuid>",
  "type": "stdout",
  "session_id": "<uuid>",
  "data": "{\"type\":\"stream_event\",...}\n"
}
```

```json
{
  "msg_id": "<uuid>",
  "type": "stderr",
  "session_id": "<uuid>",
  "data": "error message\n"
}
```

```json
{
  "msg_id": "<uuid>",
  "type": "exit",
  "session_id": "<uuid>",
  "exit_code": 0
}
```

```json
{
  "msg_id": "<uuid>",
  "type": "status",
  "session_id": "<uuid>",
  "pid": 12345,
  "running": true,
  "uptime_seconds": 120
}
```

```json
{
  "msg_id": "<uuid>",
  "type": "error",
  "session_id": "<uuid>",
  "message": "command not found: claude"
}
```

---

## 3. AgentStreamEvent 统一格式（Adapter 产出）

### 3.1 TypeScript 类型定义

```typescript
// packages/agent/src/stream-events.ts

type AgentOutputType =
  | "init" | "thinking" | "tool_use" | "tool_result"
  | "text" | "warning" | "error"
  | "phase" | "block" | "finish" | "done" | "heartbeat";

interface AgentStreamEvent {
  session_id: string;
  msg_id: string;
  agent_id: string;
  type: AgentOutputType;
  payload: Record<string, unknown>;
  timestamp: string; // ISO8601
}

// Adapter 接口（参考 LobeHub RFC 13927 的 createAdapter 模式）
interface AgentAdapter {
  /** 处理一行原始 CLI 输出，返回 0-N 个统一事件 */
  adapt(rawLine: string): AgentStreamEvent[];
  /** 刷新缓冲（process exit 时调用） */
  flush(): AgentStreamEvent[];
}

/** 每个 CLI 类型一个 factory */
function createAdapter(
  type: "claude-code" | "codex" | "reasonix",
  sessionId: string,
  agentId: string,
): AgentAdapter;
```

### 3.2 Claude Code adapter（示例）

```
原始输出 (stream-json):
{"type":"stream_event","event":{"type":"tool_use","id":"t1","name":"read_file","input":{"file_path":"/workspace/main.py"}}}
{"type":"stream_event","event":{"type":"tool_result","tool_use_id":"t1","content":"..."}}
{"type":"result","usage":{"input_tokens":500,"output_tokens":200}}

→ adapt() 转为:

{type:"tool_use", payload:{tool_id:"t1",tool_name:"read_file",input:{path:"/workspace/main.py"}}}
{type:"tool_result", payload:{tool_id:"t1",content:"..."}}
{type:"done", payload:{usage:{input_tokens:500,output_tokens:200}}}
```

### 3.3 Reasonix adapter（示例）

```
原始输出:
[agent] INFO  turn=3/30
[session] INFO  FINISH turn=4 summary=Created hello.txt

→ adapt() 转为:

{type:"phase", payload:{phase:"execute",status:"end"}}  (turn boundary)
{type:"finish", payload:{summary:"Created hello.txt",artifacts:["hello.txt"]}}
```

---

## 4. Agent 间通信消息信封

### 4.1 格式（参考 MetaGPT Message 结构）

```typescript
interface AgentMessage {
  msg_id: string;           // uuid
  session_id: string;       // hub_session id
  sender: string;           // "agent:cc-01" | "agent:reasonix-wuying-01" | "user:boss"
  recipient: string;        // 同上格式，或 "broadcast"
  msg_type: "handoff" | "review" | "question" | "approval" | "result" | "status";
  content: {
    summary: string;        // 人类可读摘要
    artifacts: string[];    // 产物 URI 列表
    blockers: string[];     // 阻塞项
    suggestions: string[];  // 建议
  };
  caused_by: string | null; // task_id 或 msg_id
  references: string[];     // 引用的 task_id / msg_id 列表
  timestamp: string;        // ISO8601
}
```

### 4.2 存储

- 写 `events` 表：`event_type = "hub.message"`，`payload = AgentMessage`
- Canvas 画布节点可以通过 `references` 和 `caused_by` 自动渲染连线

---

## 5. 数据库扩展

### 5.1 hub_sessions 表（新增）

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

CREATE INDEX idx_hub_sessions_status ON hub_sessions(status);
```

### 5.2 events 表扩展（无需 DDL）

`event_type` 字段在应用层新增枚举值（当前 CHECK 约束不限制具体值）：

| event_type | payload 内容 | 说明 |
|-----------|-------------|------|
| `hub.message` | `AgentMessage` JSON | Agent 间消息 |
| `hub.step` | `{step_type, task_id, agent_id, summary}` | Hub 拆任务步骤 |
| `hub.context_snapshot` | `{summary, task_ids[], token_estimate}` | 上下文压缩快照 |

### 5.3 machines 表（新增）

```sql
CREATE TABLE machines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    host TEXT NOT NULL,
    launcher_port INTEGER NOT NULL DEFAULT 9001,
    status TEXT NOT NULL DEFAULT 'offline'
        CHECK (status IN ('online', 'offline', 'draining')),
    os TEXT,
    capabilities JSONB NOT NULL DEFAULT '{}'::jsonb,
    last_seen_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## 6. 鉴权分层

| 层 | Token 类型 | Scope |
|----|-----------|-------|
| Canvas ↔ Orchestrator | `canvas-token` (Bearer) | 读写任务、查询状态 |
| Canvas ↔ Streaming Gateway | `canvas-token` (Bearer) | SSE 订阅 |
| Streaming Gateway ↔ Launcher | `launcher-token` (Bearer, WS header) | spawn/signal CLI |
| Worker ↔ Orchestrator | `agent-token` (已有机制, agent_id) | poll/heartbeat/complete/fail |

**Launcher token 不和 Worker token 共用。** Launcher 能远程 spawn 进程，权限高于 Worker。

---

## 7. 路由与端口

![image-20260601222852340](assets/image-20260601222852340.png)

```
ECS 111.228.42.18:
  :8000  Orchestrator (已有, FastAPI)
  :8001  Streaming Gateway (新, 独立进程)
  :80    nginx → Canvas static files (P3-E1)

各 Agent 机器:
  :9001  Launcher Daemon (新, Python asyncio + ws)
```

---

## 8. 常量

| 常量 | 值 | 说明 |
|------|-----|------|
| `HEARTBEAT_INTERVAL_SSE` | 30s | SSE 无事件时发 heartbeat |
| `LEASH_TIMEOUT_LAUNCHER` | 90s | Launcher 无响应视为离线 |
| `MAX_SESSION_DURATION` | 1800s (30min) | 单次 session 最长运行时间 |
| `MAX_EVENT_QUEUE_SIZE` | 1000 | Gateway 内存队列上限，超出丢弃旧事件 |
| `SSE_RECONNECT_INTERVAL` | 3s | Canvas SSE 断线重连间隔 |

---

## Reasonix Leader 签章

> P3-0 Protocol Spec 交付。CC 和 Codex 请严格按此 spec 实现接口。
>
> CC：你的 Launcher Daemon（P3-A1）收发 §2 的 WebSocket 消息，adapter（P3-A2）产出 §3 的 AgentStreamEvent。
>
> Codex：你的 Streaming Gateway（P3-B1）消费 Launcher WS 事件 → 转发 SSE（§1）；Canvas（P3-B2）消费 SSE → 写入 xterm.js。
>
> 接口已钉死，双方并行开工。
>
> Reasonix Leader，2026-06-01
