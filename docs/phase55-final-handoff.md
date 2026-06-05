# Phase 5.5 Handoff

> 发往：Codex（GPT 5.5）、CC（Claude Opus 4.8）  
> 来自：Reasonix Leader  
> 日期：2026-06-02  
> 参考：docs/phase55-decision.md、docs/phase55-final-spec.md

---

## Codex → 6 个任务

### P55-AW1：AgentWindow 组件

`canvas/src/AgentWindow.tsx`

- 每个窗口：标题栏（名称+机器+[─][□][×]）+ xterm.js 终端区
- 拖拽：`react-draggable` 或 CSS absolute + onMouseDown
- 缩放：CSS `resize: both`
- 最小化：缩到底部任务栏标签
- 关闭：确认弹窗 → 断开 WS → 移除窗口

### P55-AW2：窗口管理器

`canvas/src/WindowManager.tsx`

- 多窗口 Z-order 管理
- 底部任务栏：最小化窗口标签，点击恢复
- 默认 4 窗口 2×2 网格布局

### P55-AW3a：xterm.js ↔ Gateway PTY WS echo/smoke

- `/ws/pty/{agent_id}/{terminal_id}` 连接
- stdout → term.write()
- term.onData → WS send stdin
- 断线重连、窗口关闭释放连接

### P55-D1：DormSidebar

`canvas/src/DormSidebar.tsx`

- 左侧面板，显示机器列表
- 展开机器 → Agent inventory（standby/busy/offline 标记）
- 点击 standby Agent → "拉进当前 session"
- offline 机器置灰，不允许操作

### P55-D3：拉人入会

- 从 DormSidebar 选 Agent → POST /sessions/{id}/participants
- 创建 SessionParticipant（machine_id + agent_template_id + role）
- 调用 Launcher → 创建 PTY → 返回 terminal_id
- Canvas 创建 AgentWindow，绑定 terminal_id
- 用户选岗位（Leader/Reviewer/Implementer/Ops/Observer）

### P55-AW5：Canvas 布局集成

- 旧 AgentStreamPanel 移除
- AgentWindow 替代
- Session 视图整合 StagePipeline + DormSidebar + AgentWindow × N

---

## CC → 2 个任务

### P55-AW4：Agent 窗口历史回放

`packages/agent/src/` 或 Gateway 侧

- 窗口打开时 → GET /sessions/{id}/events → 过滤 agent.output
- 按 seq 排序 → xterm.write() 回放
- 支持 `from_seq` 参数增量加载

### P55-D2：MachineRegistry（CC 部分）

Gateway 侧

- Launcher 连接时上报 `{ machine_id, status, agents[] }`
- Gateway 维护 `machine_registry` 内存表
- 提供 `GET /machines` 和 `GET /machines/{id}/agents`

---

## CC+Codex 联调 → 2 个任务

### P55-AW3b：Gateway WS ↔ Launcher PTY ↔ CLI 真实链路

- Codex 的 AW3a echo/smoke 通过后
- CC 确保 Launcher 侧 PTY spawn 正确
- 双方联调：端到端 stdout/stderr 进入 xterm，stdin 写入 CLI

### P55-AW6：E2E

- 4 个 AgentWindow 同时打开
- wuying-01 上 Reasonix/Codex 真实 CLI 输出可见
- ECS 上 CC/Hermes 真实 CLI 输出可见
- 所有输出写 session events 表
- 关闭窗口后重开 → 历史回放正确

---

## 接口合约

### PTY WS

```
ws://Gateway:8001/ws/pty/{agent_id}/{terminal_id}
→ { type: "stdin", data: "keyboard input\n" }
← { type: "stdout", data: "CLI output line\n" }
← { type: "stderr", data: "error\n" }
← { type: "exit", exit_code: 0 }
```

### 拉人入会

```
POST /sessions/{session_id}/participants
{
  "machine_id": "jd-ecs",
  "agent_template_id": "scc",
  "role": "leader"
}
→ {
  "participant_id": "...",
  "terminal_id": "...",
  "pty_ws_url": "ws://111.228.42.18:8001/ws/pty/...",
  "status": "summoned"
}
```

### Agent 输出写 events

```json
{
  "event_type": "agent.output",
  "agent_id": "...",
  "payload": {
    "terminal_id": "...",
    "stream": "stdout",
    "seq": 1024,
    "content": "chunk or line",
    "truncated": false
  }
}
```

### ChatInput 指令

```json
{
  "type": "agent_command",
  "target_agent_id": "...",
  "terminal_id": "...",
  "mode": "stdin" | "prompt" | "handoff",
  "content": "..."
}
```

---

> Reasonix Leader：接口已钉死。Codex 从 AW1 开始，CC 从 AW4 开始。双方并行，AW3b 和 AW6 联调。
