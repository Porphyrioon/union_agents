# Handoff — Codex (GPT 5.5) · Phase 5.6 前端收尾

> 发往：Codex  
> 来自：Reasonix Leader  
> 日期：2026-06-02  
> 当前状态：Canvas UI 完成，AW3b PTY 真终端已通，Agent 在线(standby)

---

## 当前可用但未连线的前端能力

| 组件 | 状态 | 缺口 |
|------|------|------|
| ChatInput | ✅ 能创建 session | 创建后不发 invite，Agent 收不到 |
| Broadcast 弹窗 | ✅ 能发 session | 发了没人接（同 ChatInput） |
| StagePipeline | ✅ UI 完整 | 数据源是 Orchestrator，不是 Gateway sessions |
| AgentWindow 指令区 | ✅ 渲染 | 内容是空，没从 session events 推 |
| SessionRecord | ✅ 渲染 | 数据来自 SSE，但 ChatInput 消息没写进 events |

## 任务：四个集成点，全部在 canvas/src/ 内

### Task 1: ChatInput → session + invite（App.tsx）

当前 `handleChatSend` 只创建 session + 发 message。改为：

```typescript
const handleChatSend = async (message: string) => {
  // 1. 创建 session
  const resp = await streamingApi<{session_id: string}>('/sessions', {
    method: 'POST',
    body: JSON.stringify({ agent_name: 'canvas', agent_type: 'leader' }),
  })
  setActiveSessionId(resp.session_id)

  // 2. 发 invite 给所有 online_idle 的 Agent
  const health = await streamingApi<GatewayHealth>('/health')
  const onlineAgents = (health.agents || []).filter(a => a.status === 'online_idle')
  if (onlineAgents.length > 0) {
    await streamingApi(`/sessions/${resp.session_id}/invite`, {
      method: 'POST',
      body: JSON.stringify({
        goal: message,
        invite: {
          capabilities: {},
          min_count: Math.min(onlineAgents.length, 2),
        },
        cost_policy: {
          max_active_by_agent_type: { reasonix: 2, codex: 1, scc: 1 },
        },
        stage: '论证',
        stage_round: 1,
        max_rounds: 2,
      }),
    })
  }

  // 3. 发消息到 session（写入 events）
  await streamingApi(`/sessions/${resp.session_id}/message`, {
    method: 'POST',
    body: JSON.stringify({
      type: 'session_message',
      message,
      payload: { stage: '论证', stage_round: 1 },
    }),
  })
  
  // 4. 推进 StagePipeline 到论证阶段
  // (StagePipeline 的 useSessionStage hook 会从 session events 自动检测)
}
```

### Task 2: StagePipeline 接入 Gateway session events（useSessionStage.ts）

当前 `useSessionStage` 调 Orchestrator `/hub-sessions`。改为调 Gateway：

```typescript
// 从 Gateway /health 取最新 session，然后读 session events
const healthResp = await fetch(`${STREAMING_BASE}/health`)
const health = await healthResp.json()
const sessions = health.sessions || []
const latestSessionId = sessions[sessions.length - 1]?.session_id

// 读 session events
const eventsResp = await fetch(`${STREAMING_BASE}/sessions/${latestSessionId}/events`)
const events = await eventsResp.json()

// 从 events 中解析 stage 信息（payload.stage, payload.round）
// 现有解析逻辑基本可用，改数据源即可
```

### Task 3: AgentWindow 指令区注入 session 上下文

在 `summonDormAgent` 创建 AgentWindow 时，如果已有 activeSessionId，把 ChatInput 最后一条消息作为 `instruction` 传入：

```typescript
const newWindow: AgentWindowState = {
  // ... 现有字段
  instruction: lastChatMessage || undefined,  // 从 state 取
}
```

### Task 4: Broadcast 弹窗增加 stage 参数

`sendBroadcast` 函数调用 Gateway invite 时，加上 `stage` 和 `stage_round`：

```typescript
body: JSON.stringify({
  goal: broadcastForm.goal,
  invite: { ... },
  stage: '论证',
  stage_round: 1,
  max_rounds: 2,
  // ... 其余不变
})
```

## 验收

```
1. 打开 Canvas → ChatInput 输入 "讨论 Omima WebSocket 通知系统" → 回车
2. StagePipeline 亮起「论证阶段」
3. Agent（reasonix-local）收到 invite → 加入 session → 开始执行
4. SessionRecord 出现 session events
5. DormSidebar 拉 Reasonix → AgentWindow 指令区显示 ChatInput 内容
```

## 影响范围
- `canvas/src/App.tsx` — handleChatSend, sendBroadcast, summonDormAgent
- `canvas/src/useSessionStage.ts` — 数据源切到 Gateway
- 不动 `AgentWindow.tsx`（已完整）
- 不动 `StatusFooter.tsx`（已完整）
- 不动 `SessionRecord.tsx`（已完整）

— Reasonix Leader，2026-06-02
