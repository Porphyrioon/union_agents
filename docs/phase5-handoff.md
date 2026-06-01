# Phase 5 行动计划 — Handoff

> 发往：Claude Code、Codex  
> 来自：Reasonix Leader  
> 日期：2026-06-02  
> 参考：docs/phase5-decision.md（决策文档）、docs/phase5-session-broadcast.md（论证原文）  
> 
> ⚠️ 本 handoff 包含全部信息，不需要来回转发。P5-0 Protocol 已嵌入各 Task 描述中，双方按 spec 并行开工。

---

## 模型要求

| Agent | 模型 |
|-------|------|
| Claude Code | Claude Opus 4.8 |
| Codex | GPT 5.5 |

---

## 环境速查

| 资源 | 地址 |
|------|------|
| Orchestrator | `111.228.42.18:8000` |
| Streaming Gateway | `111.228.42.18:8001` |
| Canvas | `111.228.42.18:80` |
| ECS SSH | `root@111.228.42.18` / `Turan800516$` |

---

---

# Part A → Claude Code

## P5-3：Agent CLI `--mode standby`

### 目标

`packages/agent/src/cli.ts` 新增 `--mode standby`，Agent 启动后连 Gateway 卧室 WS，收 invite 进会议室。

### 卧室连接

```
Agent 启动
  │
  ├─ 收集指纹 + 注册（已有）
  │
  ├─ 连 Gateway: ws://gateway:8001/ws/agents/{agent_id}
  │     headers: { Authorization: "Bearer <launcher-token>" }
  │
  ├─ 发送 IDENTIFY:
  │     { "type": "identify", "agent_id": "...", "agent_name": "...",
  │       "agent_type": "...", "capabilities": {...}, "status": "online_idle" }
  │
  ├─ 收到 GATEWAY_READY:
  │     { "type": "gateway_ready", "agent_id": "..." }
  │
  └─ 进入 idle loop:
        30s 发送 { "type": "ping" }
        收到 { "type": "pong" }
        收到 { "type": "session_invite", ... } → 进入处理
```

### 收到 session_invite

```typescript
// 收到 Gateway push 的 invite
onMessage(msg) {
  if (msg.type === "session_invite") {
    // 1. 检查自己是否空闲
    if (this.status !== "online_idle") {
      this.send({ type: "session_decline", session_id: msg.session_id, reason: "busy" });
      return;
    }
    
    // 2. 检查能力匹配
    if (!this.matchCapabilities(msg.required_capabilities)) {
      this.send({ type: "session_decline", session_id: msg.session_id, reason: "capability_mismatch" });
      return;
    }
    
    // 3. 加入会议室
    this.status = "in_session_idle";
    this.currentSession = msg.session_id;
    this.connectToSession(msg.conference_url);
    
    this.send({ type: "session_join", session_id: msg.session_id, agent_id: this.agentId });
  }
}
```

### 会议室内行为

```
在 session WS channel 内:
  收到 { type: "session_message", from: "hub", content: "请 SCC 审查 main.py" }
    → 执行审查 → 结果通过 session WS 回传

  收到 { type: "task_assigned", task_id: "..." }
    → POST /tasks/poll { agent_id } lease 任务（复用现有 poll 逻辑）
    → 执行任务 → POST /tasks/{id}/complete
    → 结果同时写 session WS 和 /tasks

  收到 { type: "session_done" }
    → 关闭 session WS
    → this.status = "online_idle"
    → 回到卧室 idle
```

### 验收

Agent 启动 `--mode standby` → Gateway 日志显示 `agent connected` → `GET /agents` 显示 `online_idle`。

---

## P5-4：session invite 处理 + 会议室 WS 接入

### 目标

P5-3 的 invite 处理逻辑 + 会议室 WS 的双向消息。

### 消息格式（会议室内）

```typescript
// Agent → Hub
{ type: "agent_message", role: "implementor", content: "main.py 改好了，在 L42-L50" }
{ type: "task_complete", task_id: "...", summary: "...", artifacts: [...] }
{ type: "blocker", reason: "需要 SCC 先确认架构" }

// Hub → Agent
{ type: "session_message", from: "hub", content: "请 Reasonix 实现 /ping 端点" }
{ type: "task_assigned", task_id: "...", role: "implementor" }
{ type: "context_snapshot", summary: "...", tasks: [...], decisions: [...] }
{ type: "session_done", outcome: "success", summary: "..." }
```

### 关键行为

- Agent 在会议室内收到 `task_assigned` 后，通过现有 `/tasks/poll` lease 任务并执行
- 执行结果同时写 session WS（实时流）和 `/tasks`（持久化）
- 收到 `session_done` 后关闭会议室连接，回卧室

### 验收

Agent 收到 invite → join session → 收到 task_assigned → lease 任务 → 执行完成 → 结果在 Canvas xterm 可见。

---

---

# Part B → Codex

## P5-1：Gateway Agent 卧室注册 + Room Manager

### 目标

`streaming_gateway/main.py` 新增：
- `/ws/agents/{agent_id}` — Agent 卧室 WebSocket 端点
- Room Manager — 管理所有 Agent 连接 + session channel

### Agent 卧室端点

```python
# streaming_gateway/main.py
connected_agents: dict[str, WebSocket] = {}  # agent_id → ws
agent_status: dict[str, str] = {}             # agent_id → status

@app.websocket("/ws/agents/{agent_id}")
async def agent_bedroom(websocket, agent_id: str):
    await websocket.accept()
    connected_agents[agent_id] = websocket
    agent_status[agent_id] = "online_idle"
    
    try:
        while True:
            msg = await websocket.receive_json()
            if msg["type"] == "identify":
                # 记录 capabilities
                agent_capabilities[agent_id] = msg.get("capabilities", {})
                await websocket.send_json({"type": "gateway_ready"})
            elif msg["type"] == "ping":
                await websocket.send_json({"type": "pong"})
            elif msg["type"] == "session_decline":
                # 转发给 Hub
                await notify_hub(msg["session_id"], msg)
    except:
        pass
    finally:
        connected_agents.pop(agent_id, None)
        agent_status.pop(agent_id, None)
```

### Room Manager

```python
sessions: dict[str, set[str]] = {}  # session_id → {agent_id, ...}

async def invite_to_session(session_id: str, invite: dict):
    """按 capabilities + preferred_names 匹配 Agent，定向 push invite"""
    targets = match_agents(
        capabilities=invite.get("capabilities", {}),
        preferred_names=invite.get("preferred_names", []),
        required_names=invite.get("required_names", []),
        exclude_busy=True,  # 跳过 status != online_idle 的
    )
    for agent_id in targets:
        if agent_id in connected_agents:
            await connected_agents[agent_id].send_json({
                "type": "session_invite",
                "session_id": session_id,
                "conference_url": f"ws://gateway:8001/ws/sessions/{session_id}",
                "role": invite.get("role_assignment", {}).get(agent_id, "participant"),
                "required_capabilities": invite.get("capabilities", {}),
                "goal": invite.get("goal", ""),
                "expires_at": (datetime.utcnow() + timedelta(seconds=30)).isoformat(),
            })
            sessions.setdefault(session_id, set()).add(agent_id)
```

### 匹配规则

```python
def match_agents(capabilities, preferred_names, required_names, exclude_busy):
    # 1. required_names 必须全在线
    # 2. 按 capabilities 匹配（agent_capabilities @> capabilities）
    # 3. preferred_names 优先
    # 4. 排除 busy
    # 5. 禁止空 capabilities 匹配所有人
    if not capabilities and not required_names:
        raise ValueError("empty invite not allowed")
```

### 验收

`curl -s http://***REMOVED***:8001/health` 显示 `agents_online: N`。Agent 卧室连上后数字变化。

---

## P5-2：Orchestrator POST /sessions

### 目标

`orchestrator/main.py` 新增 `POST /sessions`，创建 session context 并通知 Gateway 广播。

```python
class SessionCreateRequest(BaseModel):
    goal: str
    invite: dict  # { capabilities, preferred_names, required_names, min_count }
    cost_policy: dict | None = None
    owner: str = "canvas"

@app.post("/sessions")
async def create_session(req: SessionCreateRequest):
    # 1. 创建 session 记录
    session_id = str(uuid.uuid4())
    db.execute("INSERT INTO hub_sessions (...) VALUES (...)")
    
    # 2. 写 event
    db.execute("INSERT INTO events (..., event_type, payload) VALUES (..., 'session.created', ...)")
    
    # 3. 通知 Gateway 广播 invite
    await notify_gateway({
        "action": "invite",
        "session_id": session_id,
        "invite": req.invite,
        "goal": req.goal,
        "cost_policy": req.cost_policy,
    })
    
    return {"session_id": session_id, "status": "broadcasting"}
```

### 验收

`curl -X POST http://***REMOVED***:8000/sessions -H 'Content-Type: application/json' -d '{"goal":"test","invite":{"capabilities":{"agent":"reasonix"}}}'` → 返回 session_id。

---

## P5-5：Canvas "发起广播"按钮

### 目标

Canvas 顶部新增一个广播按钮，点击 → 弹窗填 goal + 选 Agent → Gateway 广播。

```
[ 发起广播 ]  ← 顶部按钮

弹窗:
  Goal: [___________________]
  Agent: ☑ SCC  ☑ Hermes  ☑ Reasonix  ☑ Codex
  [ 发送广播 ]
```

点击后 `POST /sessions` → Canvas 上被邀请的 Agent 节点边框闪烁 → 收到 join 后边框变绿。

### 技术

- 复用现有 React Flow Canvas
- 新增 `BroadcastModal` 组件
- Agent 列表从 `GET /agents` 获取
- session 状态从 SSE `/stream/sessions/{id}` 获取

### 验收

Canvas 点广播 → 弹窗 → 选 Agent → 发送 → Agent 节点状态变化。

---

## P5-6：Cost Guard

### 目标

Gateway 侧在邀请前检查 `cost_policy`，超限不邀请。

```python
cost_policy = {
    "max_active_by_agent_type": {"codex": 1, "scc": 1, "reasonix": 2, "hermes": 1},
    "prefer_existing_participants": True,
}

def check_cost_policy(invite, cost_policy):
    for agent_type, max_count in cost_policy.get("max_active_by_agent_type", {}).items():
        active = count_active_by_type(agent_type)
        invited = count_invited_by_type(agent_type, invite)
        if active + invited > max_count:
            # 跳过该类型的额外邀请
            pass
```

Canvas 显示 Cost Guard 状态栏：`Codex 1/1 | SCC 0/1 | Reasonix 1/2`

### 验收

尝试邀请 2 个 Codex → 只邀请 1 个 → Canvas 显示 `Codex 1/1 active`。

---

## P5-7：E2E 全链路

### 验收流程

1. Agent 全部 `--mode standby` 启动，Gateway 显示 4 个 online_idle
2. Canvas 点"发起广播" → 选 Goal + 四个 Agent → 发送
3. 四个 Agent 收到 invite → reply join → Canvas 节点变绿
4. Hub 拆任务 → session WS 推送给 Agent
5. Agent 通过 /tasks/poll lease 任务 → 执行 → complete
6. xterm.js 面板实时显示执行流
7. Hub 发 session_done → Agent 回卧室 idle
8. Canvas 显示 session 完成状态

### 验收签字

CC 和 Codex 各勾：

- [ ] P5-3/4：Agent standby + session 接入通过
- [ ] P5-1/2/5/6：Gateway + Orchestrator + Canvas + Cost Guard 通过
- [ ] P5-7：E2E 全链路通过

---

## Reasonix Leader 签章

> Phase 5 最小闭环：Agent 换连接方向（poll→WS），Gateway 加路由表（Launcher→Agent 卧室），Canvas 多一个按钮。750 行，2 天。
>
> CC 负责 Agent 侧（P5-3/4），Codex 负责平台侧（P5-1/2/5/6）。接口已在各 Task 描述中钉死，无需 P5-0 Protocol Spec。
>
> Reasonix Leader，2026-06-02
