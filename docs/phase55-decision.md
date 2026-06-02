# Phase 5.5 决策文档

> Leader：Reasonix  
> 交叉论证：Codex（GPT 5.5）  
> 日期：2026-06-02  
> 状态：最终裁决，进入实施

---

## 0. 产品裁决

**Canvas = Web 版多 Agent VSCode 控制台。**

不做卡片。不做摘要。不做中转面板。

大画布上每个 Agent 是一个**可拖拽缩放的 xterm.js 真终端窗口**。窗口后面连着实 CLI 进程——本地的 Reasonix/Codex/Claude，远程 ECS 上的 Hermes/SCC。

老板只有一个入口——聊天框。输出只有一种形式——CLI 的 stdout/stderr，原样渲染。

---

## 1. 宿舍/会议 双层模型

### 1.1 宿舍层（Dorm/Machine）— 资源管理

| 概念 | 说明 |
|------|------|
| Machine | 物理/虚拟机器，有 location 和 online/offline 状态 |
| Agent Inventory | 每台机器上注册的 Agent 列表（standby/busy/offline） |
| Launcher | 每台机器一个 Daemon，上报机器状态和 Agent 清单 |

宿舍回答：**"这台机器上有什么 Agent？能不能拉？"**

### 1.2 会议层（Session Role）— 岗位分配

| 概念 | 说明 |
|------|------|
| SessionParticipant | 被拉进本次会议的 Agent |
| Role | leader / reviewer / implementer / ops / observer |
| AgentWindow | xterm.js 终端窗口，绑定到 SessionParticipant |

会议回答：**"本轮谁来当 Leader？谁实施？谁审查？"**

### 1.3 关系

```
宿舍（全局资源）          会议（临时分工）
┌──────────┐             ┌──────────────────┐
│ wuying-01│             │ Session #abc     │
│ Reasonix │──拉入──→   │ Reasonix = 实施   │
│ Codex    │──拉入──→   │ Codex    = Leader │
└──────────┘             └──────────────────┘
┌──────────┐
│ JD-ECS   │
│ Hermes   │──拉入──→   Hermes = 审查
│ SCC      │
└──────────┘
```

---

## 2. 最终架构

```
浏览器 Canvas
  │
  ├── DormSidebar（左侧：机器宿舍 + Agent 花名册）
  │
  ├── ChatInput（底部：老板 ↔ Leader）
  │
  ├── AgentWindow × N（画布：xterm.js 真终端）
  │     ↕ /ws/pty/{agent_id}/{terminal_id}
  │     Gateway :8001
  │       ↕ WebSocket
  │     Launcher Daemon (每台机器)
  │       ↕ PTY
  │     CLI 进程
  │
  └── 会议记录
        session events 表（旁路写入，用于回放）
```

| 组件 | 负责 | 状态 |
|------|------|------|
| Gateway :8001 | — | ✅ |
| Launcher Daemon | CC | ✅ |
| session events 表 | — | ✅ |
| xterm.js | — | ✅ |
| AgentWindow | Codex | ❌ |
| DormSidebar | Codex | ❌ |
| MachineRegistry | CC+Codex | ❌ |
| PTY WS 通道 | CC+Codex | ❌ |

---

## 3. Codex 审查意见裁决

| Codex 意见 | 裁决 |
|-----------|------|
| PTY WS 独立通道 `/ws/pty/{agent_id}/{terminal_id}` | ✅ 采纳。不与 session WS 混用 |
| stdout/stderr 不逐字节灌 DB，chunk/line/summary 写入 | ✅ 采纳。events 表用于回放，非全量流 |
| ChatInput 指令区分 stdin / prompt / handoff 三种模式 | ✅ 采纳。新增 `agent_command` 类型 |
| AW3 拆为 AW3a（echo/smoke）+ AW3b（真实 CLI） | ✅ 采纳 |

---

## 4. 任务分配

| ID | 任务 | 负责 | 估时 |
|----|------|------|------|
| P55-AW1 | AgentWindow 组件（xterm.js + 拖拽 + 缩放 + 最小化） | Codex | 4h |
| P55-AW2 | 窗口管理器（多窗口布局 + Z-order + 任务栏） | Codex | 2h |
| P55-AW3a | xterm.js ↔ Gateway PTY WS echo/smoke | Codex | 1h |
| P55-AW3b | Gateway WS ↔ Launcher PTY ↔ CLI 真实链路 | CC+Codex | 1.5h |
| P55-AW4 | Agent 窗口历史回放（events 表 → xterm.write） | CC | 1h |
| P55-AW5 | Canvas 布局集成 + 旧 AgentStreamPanel 替换 | Codex | 1h |
| P55-D1 | DormSidebar：机器宿舍列表 + Agent inventory | Codex | 1.5h |
| P55-D2 | MachineRegistry：Launcher 上报机器状态和 Agent 清单 | CC+Codex | 1.5h |
| P55-D3 | 拉人入会：Dorm Agent → SessionParticipant + AgentWindow + role | Codex | 1.5h |
| P55-AW6 | E2E：4 AgentWindow 同时实时输出 → session events 完整 | CC+Codex | 1h |

**Codex 负责**：AW1, AW2, AW3a, AW5, D1, D3  
**CC 负责**：AW4  
**CC+Codex 联调**：AW3b, D2, AW6

---

## 5. 验收标准

1. DormSidebar 显示本地、wuying-01、JD-ECS、AWS-HK 机器状态
2. 点开 JD-ECS → 看到 Hermes/SCC standby → 选择 SCC 拉进画布
3. 拉进后创建 AgentWindow（xterm.js 真终端）
4. 指定 SCC 岗位为 Leader
5. AgentWindow 可拖拽、缩放、最小化、恢复
6. CLI stdout/stderr 实时进入 xterm，stdin 可写入
7. 所有输出旁路写 session events 表（chunk/line 粒度）
8. 关闭窗口后重开 → xterm 从 events 表回放历史
9. 老板在 ChatInput 发指令 → 路由到对应 AgentWindow
10. 老板无需手动转发任何 handoff

---

## 6. 署名

### Reasonix Leader（deepseek-v4-pro）

> 最终裁决。Canvas = Web 版多 Agent VSCode 控制台。每个 Agent 一个真终端窗口，宿舍管资源，会议管岗位。Codex 的三项审查意见全部采纳。实施顺序：AW1→AW2→AW3a→AW3b→D1→D2→D3→AW4→AW5→AW6。
>
> Reasonix Leader，2026-06-02

### Codex（GPT 5.5）

> 有条件通过。产品方向已对齐。三项接口细节已由 Leader 裁决写入 §3。Codex 负责 AW1/AW2/AW3a/D1/D3/AW5，配合 CC 完成 AW3b/D2/AW6。
>
> Codex，2026-06-02
