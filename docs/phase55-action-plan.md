# Phase 5.5 Action Plan — Canvas 会议室运行时

> Reasonix Leader  
> 2026-06-02  
> 今晚闭环

---

## 状态盘点

| 已完成 | 谁 |
|--------|-----|
| P55-1 ChatInput（"和 Leader 讨论"） | Reasonix |
| P55-2 StagePipeline（五阶段看板） | Reasonix |
| P55-3 AgentSlot（Agent 状态槽位） | Reasonix |
| P55-4 Gateway stage invite 转发 | CC |
| P55-5 Agent STAGE_PROMPTS 注入 | CC |

| 缺 | 说明 |
|----|------|
| P55-7 | Agent CLI stdout/stderr → Gateway → session events |
| P55-8 | Canvas AgentStreamPanel：每个 Agent 卡片显示最近输出 |
| P55-9 | xterm.js 远程终端（后置，调试用） |

---

## P55-7：Agent Output Stream → Gateway → Session Events

### 目标

Agent 在会议室内执行任务时，所有的 `thinking` / `tool_use` / `tool_result` / `finish` / `done` 事件，通过 session WS 回传 Gateway，Gateway 异步写 session events 表。

### 数据流

```
Agent (session.ts)
  │  每轮思考/工具调用
  │  生成 AgentStreamEvent
  ▼
Session WS Channel
  │  { type: "agent_output", payload: {...} }
  ▼
Gateway (streaming_gateway/main.py)
  │  收到 agent_output
  │  → 转发给 Canvas SSE
  │  → 异步 POST /sessions/{sid}/events (写 DB)
  ▼
session events 表
  │  event_type: session.message
  │  payload: { from: "cc-agent", type: "tool_use", ... }
```

### 实现

**CC — `packages/agent/src/session.ts`**：
```typescript
// AgentSession 每轮循环后
function emitSessionEvent(event: AgentStreamEvent) {
  if (this.conferenceWs?.readyState === WebSocket.OPEN) {
    this.conferenceWs.send(JSON.stringify({
      type: "agent_output",
      session_id: this.sessionId,
      agent_id: this.agentId,
      agent_name: this.agentName,
      payload: event,
      timestamp: new Date().toISOString(),
    }))
  }
}
```

**Codex — `streaming_gateway/main.py`**：
```python
# 在 session WS handler 中
if msg["type"] == "agent_output":
    # 转发给 Canvas SSE
    await broadcast_to_session(msg["session_id"], msg)
    # 异步写 DB
    asyncio.create_task(write_session_event(
        session_id=msg["session_id"],
        agent_id=msg["agent_id"],
        event_type="session.message",
        payload={
            "from": msg["agent_name"],
            "type": msg["payload"]["type"],
            "content": msg["payload"].get("payload", {}).get("content", ""),
        }
    ))
```

---

## P55-8：Canvas AgentStreamPanel

### 目标

侧边栏每个 Agent 卡片显示：
- 当前状态（online_idle / in_session_idle / running）
- 最近 3 条输出摘要
- 如果有署名意见，显示在卡片上

### UI

```
┌─ Agent 卡片 ──────────────────────────┐
│ 🤖 CC Agent              ● in_session │
│ ───────────────────────────────────── │
│ 💬 同意设计方向。ChatInput+StagePipeline│
│    是正确的抽象。补充风险...            │
│                        — CC 署名      │
│ ───────────────────────────────────── │
│ 最近:                                  │
│  · tool_use: read_file main.py        │
│  · tool_result: 745 lines loaded      │
│  · finish: Added /hello endpoint      │
└───────────────────────────────────────┘
```

### 实现

**Codex — `canvas/src/AgentStreamPanel.tsx`**：
```tsx
interface AgentStreamPanelProps {
  agentId: string
  agentName: string
  status: string
  streamEvents: AgentStreamEvent[]
  opinion?: string  // 署名意见（来自 session events）
}

export function AgentStreamPanel({ agentName, status, streamEvents, opinion }: AgentStreamPanelProps) {
  const recent = streamEvents.slice(-3)
  return (
    <div className={`agent-card ${status}`}>
      <div className="agent-card-header">
        <Bot size={16} />
        <span>{agentName}</span>
        <span className="agent-status-badge">{status}</span>
      </div>
      {opinion && (
        <div className="agent-opinion-block">
          <div className="opinion-text">{opinion}</div>
          <div className="opinion-sig">— {agentName} 署名</div>
        </div>
      )}
      <div className="agent-recent-output">
        {recent.map((e, i) => (
          <div key={i} className="stream-line">{streamLine(e)}</div>
        ))}
      </div>
    </div>
  )
}
```

### 数据源

Canvas 从 SSE `/stream/sessions/{session_id}` 消费事件，按 `agent_id` 分组，每个 Agent 卡片渲染自己的流。

---

## P55-9：xterm.js 远程终端（后置）

不做在今晚主流程。Phase 6 作为调试/救火工具：

- 点击 Agent 卡片上的 "Terminal" 按钮
- 打开 xterm.js 完整终端面板
- 通过 Gateway 桥接到 Launcher Daemon 的 PTY
- 用于 debug Agent 卡住、手动干预等场景

今晚不实现。

---

## 任务分配

| ID | 任务 | 负责 | 估时 |
|----|------|------|------|
| P55-7a | Agent session.ts：emitSessionEvent，每轮输出进 WS | CC | 1h |
| P55-7b | Gateway：agent_output → SSE 转发 + 异步写 DB | Codex | 1h |
| P55-8a | AgentStreamPanel 组件 | Codex | 1.5h |
| P55-8b | Canvas SSE 消费 + 按 agent_id 分组渲染 | Codex | 1h |
| P55-9 | xterm.js 远程终端 | — | 后置 |

---

## 验收

```
1. Agent 执行任务 → session WS 收到 agent_output 事件
2. Gateway 转发给 Canvas SSE → 写入 session events 表
3. Canvas AgentStreamPanel 显示每个 Agent 的实时输出
4. 署名意见出现在卡片上（CC/Codex/Reasonix 三方意见）
5. StagePipeline 阶段进度和 Agent 输出联动
6. Canvas 刷新 http://111.228.42.18 → 五个 Agent 的输出全部可见
```

---

> Reasonix Leader：P55-7/8 是今晚最后一块拼图。CC 补 Agent 输出流，Codex 补 Gateway 转发 + Canvas 面板。P55-9 后置。开工。
