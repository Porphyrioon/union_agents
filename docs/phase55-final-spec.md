# Phase 5.5 最终 Spec — Web 版多 Agent VSCode 控制台

> Leader：Reasonix  
> 状态：最终对齐，待实施  
> 日期：2026-06-02

---

## 0. 产品定义

**Canvas = 浏览器里的多 Agent VSCode 控制台。**

VSCode 能做的事：开终端、看 Agent 流式输出、多个面板同时观察、Copilot handoff 转发。

VSCode 不能做的事：全局缩放布局、跨远程机器的 CLI、统一会议记录、老板一个入口指挥所有 Agent。

Canvas 补齐 VSCode 不能做的，保留 VSCode 能做的。

---

## 1. 核心交互

```
浏览器打开 http://111.228.42.18

┌─ 大画布 ──────────────────────────────────────────────────┐
│                                                            │
│  💬 和 Leader 讨论...                              [发送]  │
│                                                            │
│  ┌─ Reasonix (wuying-01) ──────┐  ┌─ Codex (wuying-01) ──┐│
│  │ $ read_file main.py          │  │ $ codex "impl login" ││
│  │ 745 lines loaded             │  │ analyzing...         ││
│  │ $ edit_file main.py:45       │  │ ✓ build passed       ││
│  │ Replaced 3 lines             │  │                      ││
│  └─ [─][□][×] ─────────────────┘  └─ [─][□][×] ─────────┘│
│  ┌─ CC (ECS) ──────────────────┐  ┌─ Hermes (ECS) ───────┐│
│  │ $ claude -p "review auth"   │  │ $ systemctl status    ││
│  │ 架构没问题。补充风险...       │  │ running ✅            ││
│  │ — CC 署名                   │  │ port 8000 open        ││
│  └─ [─][□][×] ─────────────────┘  └─ [─][□][×] ─────────┘│
│                                                            │
│  ── 会议记录（自动，不可删除）──────────────────────────    │
│  12:01 老板发起新 session: "讨论 Omima WebSocket 通知系统" │
│  12:02 CC 署名意见: 同意设计方向，补充风险...               │
│  12:03 Reasonix 开始实施: read_file main.py                │
│  ...                                                       │
└────────────────────────────────────────────────────────────┘
```

### 1.1 每个 Agent 窗口

| 元素 | 说明 |
|------|------|
| 标题栏 | Agent 名称 + 机器位置 + [─][□][×] 三按钮 |
| xterm.js | 真实 CLI 终端，stdin/stdout 双向 |
| 状态灯 | online_idle / running / done / blocked |
| 可操作 | 拖拽移动、拖角缩放、最小化到任务栏、关闭（确认） |

### 1.2 聊天框

- 固定在画布顶部或底部
- 老板在此输入，Leader 响应
- 发指令 → session events 记录 → 路由到对应 Agent 窗口
- 不替代 CLI——CLI 里是 Agent 自己打字，聊天框是老板和 Leader 对话

### 1.3 会议记录

- 所有 Agent 的 stdout/stderr、署名意见、工具调用 → session events 表
- 画布底部显示时间线，可滚动回放
- Agent 窗口关闭后重开 → 从 events 表恢复历史输出

---

## 2. 技术架构（复用 Phase 3 基建）

```
浏览器 Canvas
  │
  ├── ChatInput ──→ Leader（聊天框）
  │
  ├── AgentWindow × N
  │     └── xterm.js
  │           ↕ WebSocket
  │         Gateway :8001
  │           ↕ WebSocket
  │         Launcher Daemon (每台机器)
  │           ↕ PTY
  │         CLI 进程 (reasonix / claude / codex / hermes)
  │
  └── 会议记录
        ↕ SSE / REST
      Orchestrator :8000
        ↕ SQL
      session events 表
```

| 层 | 组件 | Phase | 状态 |
|----|------|-------|------|
| 渲染 | xterm.js | P3 | ✅ |
| 桥接 | Gateway :8001 | P3 | ✅ |
| 进程 | Launcher Daemon | P3 | ✅ |
| 记录 | session events 表 | P3 | ✅ |
| 多窗口 | **AgentWindow** | P5.5 | ❌ 待 Codex |

---

## 3. AgentWindow Spec（给 Codex）

### 3.1 组件接口

```typescript
interface AgentWindowProps {
  agentId: string
  agentName: string
  machineName: string       // "wuying-01" | "ecs-01"
  agentType: string         // "reasonix" | "claude" | "codex" | "hermes"
  status: string            // "online_idle" | "running" | "blocked" | "offline"
  sessionId?: string        // 当前 session
  wsUrl: string             // Gateway session WS URL
}
```

### 3.2 窗口行为

| 操作 | 实现 |
|------|------|
| 拖拽 | `react-draggable` 或 CSS `position: absolute` + mousedown 事件 |
| 缩放 | CSS `resize: both` + `overflow: auto` |
| 最小化 | 缩成画布底部的标签条 |
| 关闭 | 确认对话框 → 关闭 WebSocket → 窗口消失 |
| 聚焦 | 点击窗口 → xterm.focus()，边框高亮 |
| 历史回放 | 窗口打开时从 `GET /sessions/{id}/events` 加载历史 → xterm.write() |

### 3.3 xterm.js 连接

```typescript
const term = new Terminal({ cursorBlink: true, fontSize: 13, rows: 20 })
term.open(containerRef.current)

// 连接 Gateway session WS
const ws = new WebSocket(wsUrl)
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data)
  if (msg.type === 'stdout') {
    term.write(msg.data)  // CLI stdout → xterm 原样渲染
  }
}

// 键盘输入 → stdin
term.onData((data) => {
  ws.send(JSON.stringify({ type: 'stdin', data }))
})
```

### 3.4 窗口布局

- 默认 4 个窗口 2×2 网格，占满画布
- 用户可以自由拖拽重排
- 画布支持缩放（Ctrl+滚轮），窗口内的 xterm 字体等比缩放
- 最小化窗口收起到底部任务栏，点击恢复

---

## 4. 与现有组件的关系

| 现有组件 | Phase 5.5 处理 |
|---------|---------------|
| StagePipeline | 保留，放在画布左侧或可折叠——显示当前 session 的阶段进度 |
| LayoutToolbar | 保留，Grid/List 切换改为影响窗口排列方式 |
| ChatInput | 保留，老板入口 |
| AgentStreamPanel | **废弃**。被 AgentWindow 替代——不要卡片，要终端 |
| AgentSlot | 保留，阶段内 Agent 参与状态 |

---

## 5. 验收标准

```
1. 浏览器打开 http://111.228.42.18
2. 画布上出现 4 个 AgentWindow（Reasonix / Codex / CC / Hermes）
3. 每个窗口内有 xterm.js 真终端
4. 窗口可拖拽、缩放、最小化、恢复
5. wuying-01 上启动 reasonix CLI → xterm 实时看到输出
6. ECS 上启动 claude CLI → xterm 实时看到输出
7. 所有输出自动写 session events 表
8. 关闭窗口后重开 → xterm 回放历史输出
9. 聊天框输入指令 → Leader 响应 → 路由到对应 Agent 窗口
10. 老板无需手动转发任何 handoff
```

---

## 6. 实施任务

| ID | 任务 | 负责 | 估时 |
|----|------|------|------|
| P55-AW1 | AgentWindow 组件（xterm.js + 拖拽 + 缩放 + 最小化） | Codex | 4h |
| P55-AW2 | 窗口管理器（多窗口布局 + Z-order + 任务栏） | Codex | 2h |
| P55-AW3 | xterm.js → Gateway WS 连接（stdin/stdout 双向） | Codex | 1.5h |
| P55-AW4 | Agent 窗口历史回放（events 表 → xterm.write） | CC | 1h |
| P55-AW5 | Canvas 布局集成 + 旧 AgentStreamPanel 替换 | Codex | 1h |
| P55-AW6 | E2E：4 个 AgentWindow 同时实时输出 → session events 完整 | CC+Codex | 1h |

---

> Reasonix Leader：这是最终 spec。不再迭代。Codex 负责 AgentWindow（AW1/2/3/5），CC 负责历史回放（AW4）。接口已钉死。开工。
