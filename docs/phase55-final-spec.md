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

### 0.0.1 产品定位：AionUi 网络化，而不是泛 Agent 平台

UnionAgents 当前要做的不是通用多 Agent 平台，也不是复刻 Dify/n8n/LangGraph 的大画布。

更准确的定位是：

```text
把 AionUi 本地 Team/Agent 协作能力网络化、远程化、可留痕化。
```

AionUi 的边界：

```text
本机 Team
  → 拉本地 Agent
  → 本地窗口协作
  → 上下文和过程主要困在本机
```

UnionAgents 的目标：

```text
UnionAgents Canvas
  → 拉本机 Agent
  → 拉无影 Agent
  → 拉 JD-ECS / AWS / GCP / 海外 Agent
  → 所有人进入同一个会议室
  → 指令、CLI、交付、审计、部署意见统一留痕
```

长期商业方向：

```text
软件维护作战室
  → 客户问题进入会议室
  → 拉对应属地/能力 Agent
  → 分析、修复、审查、部署
  → 形成可追溯维护记录
  → 未来转化为客服维护系统
```

因此，Phase 5.5 的所有 UI 和架构判断都应服务这个窄目标：**分布式软件维护协作**。不要把系统扩成“什么工作流都能做”的泛平台。

### 0.1 最新产品模型：Leader 主控席 + 执行席位

Phase 5.5 的 Canvas 不是“所有 Agent 平等排列”的卡片墙，而是一个 **Leader 主控席 + 多执行席位** 的回合制作战室。

老板手绘图表达的真实结构如下：

```text
┌─ Leader 主控席：Reasonix 本机 ───────────────────────────────┐
│ 状态 / 角色名：Leader + FBE                                  │
│ 指令区：拆任务、派发本轮指令、推进下一轮                      │
│ CLI 工作区：真实 Reasonix CLI                                 │
│ 审计意见区：只能 Leader/FBE 填写                              │
│ 部署意见区：只能 Leader/FBE 填写                              │
│ 下一轮决策区：继续 / 返工 / 换人 / 部署 / 验收 / 散会          │
└──────────────────────────────────────────────────────────────┘

┌─ 执行席位 A/B/C... ──────────────────────────────────────────┐
│ 状态 / 角色名：Implementer / Reviewer / Ops / Observer        │
│ 指令区：显示本轮收到的指令                                    │
│ CLI 工作区：真实 CLI 输出                                     │
│ 任务交付区：diff / commit / 结果 / 验收证据                    │
│ FBE 反馈区：阻塞、请求确认、需要接力                           │
└──────────────────────────────────────────────────────────────┘
```

权限边界：

- Leader 主控席默认是本机 Reasonix；以后可由老板改派为 SCC、Codex 或其他 Agent。
- 审计意见、部署意见、下一轮裁决只能由当前 Leader/FBE 写入。
- 执行席位可以提交交付物、阻塞反馈、补充意见，但不能覆盖 Leader/FBE 的裁决。
- 大画布上的每个席位必须是可操作工作窗口，不允许只显示信息摘要卡片。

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

### 1.1.1 AgentCard 与 AgentWindow 的两态原则

必须明确：**卡片只能是折叠态，不能是工作态。**

错误方向：

```text
Agent 卡片
  ├── 状态
  ├── 最近一句
  ├── 小摘要
  └── 署名意见
```

这会退化成任务看板，不是老板要的 VSCode/tmux 分屏。

正确方向：

```text
AgentCard = folded state / 占位摘要
AgentWindow = working state / 真实终端
```

折叠态 `AgentCard` 只显示资源摘要：

```text
SCC-001
JD-ECS / Claude
standby · leader-ready
last: waiting
cost: high
```

工作态 `AgentWindow` 才是真正执行界面：

```text
┌─ SCC-001 · JD-ECS · Leader ────────────── [收起] [关闭] ┐
│ $ claude ...                                            │
│ 正在分析...                                             │
│ 工具调用...                                             │
│ 输出结果...                                             │
└─────────────────────────────────────────────────────────┘
```

交互规则：

| 操作 | 含义 | 进程状态 |
|------|------|----------|
| 点 AgentCard | 展开/恢复 AgentWindow | 如果无 terminal，则创建；如果已有，则恢复 |
| 收起 / minimize | AgentWindow 缩回卡片或任务栏 | PTY/CLI 继续运行 |
| 关闭窗口 / detach | 从画布移除窗口显示 | 默认不杀进程，events 保留 |
| 停止进程 / stop | 显式停止 PTY/CLI | 需要二次确认 |
| 踢出会议 / leave | Agent 离开当前 session | 回宿舍 standby |
| 散会 / end session | 关闭整个 session | 所有 participant 退出并归档 |

设计原则：

- 卡片不是终端的替代品。
- 每个活跃 participant 必须能展开成 terminal-capable `AgentWindow`。
- 卡片只用于宿舍区、任务栏、最小化状态、离线占位。
- 工作区应像 VSCode/tmux 分屏：多个 `AgentWindow` 同屏观察与输入。
- 关闭/收起不能导致会议记录丢失；所有关键输出仍写 session events。

### 1.1.2 AgentWindow 内部分区

每个展开态 `AgentWindow` 不是单纯终端框，而是一个纵向席位面板：

```text
┌─ 状态 / 角色名 ───────────────────────────────┐
│ working · Leader/FBE · Reasonix【本机】        │
├─ 指令区 ─────────────────────────────────────┤
│ 本轮收到的目标、约束、验收标准                 │
├─ CLI 工作区 ─────────────────────────────────┤
│ xterm.js 真终端，stdin/stdout/stderr 双向      │
├─ 任务交付区 ─────────────────────────────────┤
│ diff / commit / 文件路径 / 测试结果 / 产物链接 │
├─ FBE 反馈区 ─────────────────────────────────┤
│ 阻塞、风险、需要 Leader 裁决的问题             │
└──────────────────────────────────────────────┘
```

Leader 主控席额外拥有两个专属区：

```text
审计意见区：本轮各 Agent 交付是否接受、退回、补测。
部署意见区：能否部署、部署风险、回滚点、最终 FBE 结论。
```

执行席位只能写自己的交付区和反馈区；Leader/FBE 读取这些内容后形成本轮裁决。

### 1.2 聊天框

- 固定在画布顶部或底部
- 老板在此输入，Leader 响应
- 发指令 → session events 记录 → 路由到对应 Agent 窗口
- 不替代 CLI——CLI 里是 Agent 自己打字，聊天框是老板和 Leader 对话

### 1.3 会议记录

- 所有 Agent 的 stdout/stderr、署名意见、工具调用 → session events 表
- 画布底部显示时间线，可滚动回放
- Agent 窗口关闭后重开 → 从 events 表恢复历史输出

### 1.3.1 回合制会议记录

系统背后的工作方式是回合制，不是无限聊天流。

```text
Round N 开始
  → Leader/FBE 发布本轮目标和分工
  → 执行席位收到本轮指令
  → Agent 在 CLI 工作区持续执行
  → Agent 写任务交付区 / FBE 反馈区
  → Leader/FBE 审计交付并写部署意见
  → Leader/FBE 生成下一轮决策
  → Round N 结束，进入 Round N+1 或散会
```

每轮必须保存：

| 字段 | 含义 |
|------|------|
| round_id | 第几轮 |
| leader_instruction | Leader/FBE 本轮总指令 |
| participant_assignments | 每个席位收到的指令 |
| agent_outputs | CLI 输出摘要与关键原文片段 |
| artifacts | diff、commit、文件、测试结果 |
| blockers | 阻塞和需要老板确认的点 |
| leader_review | Leader 审计意见 |
| deployment_opinion | FBE 部署意见 |
| decision | 接受 / 退回 / 继续 / 换人 / 部署 / 验收 / 散会 |
| next_action | 下一轮动作 |

### 1.3.2 会议记录 RAG 化

会议记录先做事实账本，再做 RAG 检索层。

```text
Postgres/events：保存原始事实和结构化状态。
round_summary：每轮结束后生成可读摘要。
Vector Store：只保存可检索语义片段，不替代原始会议记录。
```

RAG 化的目标：

- Leader 开新一轮前自动召回上轮未解决问题。
- Agent 断线重进后能恢复必要上下文。
- 老板询问历史问题时能检索类似失败、部署意见、审计结论。
- OMIMA / AionUi 长期维护时形成项目级记忆。

向量片段建议：

```text
本轮目标
Agent 交付摘要
Leader 审计意见
FBE 部署意见
阻塞原因
最终决策
下轮指令
```

### 1.4 宿舍管理与会议岗位

最终交互必须把 **Dorm/Machine（宿舍资源）** 和 **Session Role（会议岗位）** 分开。

宿舍管理回答的是：

```text
这台机器在不在线？
这台机器上有什么 Agent 可以用？
这些 Agent 是 standby / busy / offline / error？
能不能被拉进大画布？
```

会议岗位回答的是：

```text
本次 session 里谁当 Leader？
谁负责实施？
谁负责审查？
谁负责运维？
谁只是旁听？
```

示例侧边栏：

```text
Dorms / Machines

本地电脑
  status: online
  agents:
    Reasonix    standby
    Codex       standby
    Claude      standby
    OpenCode    standby

无影-01
  status: online
  agents:
    Reasonix    standby
    Codex       standby

无影-02
  status: offline / 未开机
  agents:
    unknown

JD-ECS
  status: online
  agents:
    Hermes      standby
    SCC         standby

AWS-HK
  status: online
  agents:
    Reasonix    standby
```

老板操作流程：

```text
1. 点开 JD-ECS 宿舍
2. 看到 Hermes / SCC standby
3. 选择 SCC → 拉进当前大画布 session
4. 系统创建 AgentWindow + terminal_id
5. 老板给它定岗位：Leader / Reviewer / Implementer / Ops / Observer
```

同一个 Agent 的岗位不是永久身份，而是本次会议的临时角色：

```text
今天：wuying-01 / codex → Leader
明天：wuying-01 / codex → Implementer
今天另一场：JD-ECS / SCC → Leader
```

数据模型：

```text
Dorm / Machine
  ├── machine_id
  ├── display_name
  ├── location: local | wuying | jd-ecs | aws-hk | gcp
  ├── status: online | offline | unknown | error
  ├── launcher_status
  └── agent_inventory[]

AgentInventoryItem
  ├── agent_template_id
  ├── agent_name
  ├── agent_type: reasonix | codex | claude | scc | hermes | opencode
  ├── status: standby | busy | offline | error
  ├── capabilities
  └── launch_command

SessionParticipant
  ├── session_id
  ├── participant_id
  ├── machine_id
  ├── agent_template_id
  ├── terminal_id
  ├── role: leader | reviewer | implementer | ops | observer
  └── status: summoned | joined | running | done | blocked | left
```

原则：

- 宿舍状态是全局资源状态。
- 岗位状态是 session 内临时分工。
- standby 只表示可拉起，不等于已经进入会议。
- 拉进会议室后才绑定 `terminal_id`、创建 `AgentWindow`、启动或 attach CLI。
- 未开机机器只显示状态，不允许拉人；可提示“去开机/等待 launcher 注册”。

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
| 宿舍管理 | **DormSidebar / MachineRegistry** | P5.5 | ❌ 待补 |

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

### 3.4.1 推荐布局：tmux / VSCode 分屏工作区

这不是“卡片铺满画布”，而是：

- 左侧卡片：宿舍资源和折叠态入口。
- 中间分屏：真实工作窗口。
- 右侧/底部：会议记录和回放。

```text
┌─ DormSidebar ─┬─ Workspace / tmux panes ────────────────┬─ SessionRecord ─┐
│ JD-ECS        │ ┌─────────────┬─────────────┐           │ timeline        │
│  SCC card     │ │ Reasonix    │ Codex       │           │ handoff         │
│  Hermes card  │ │ terminal    │ terminal    │           │ decisions       │
│ 无影-01       │ ├─────────────┼─────────────┤           │ blockers        │
│  Codex card   │ │ SCC         │ Hermes      │           │                 │
│  Reasonix card│ │ terminal    │ terminal    │           │                 │
└───────────────┴─┴─────────────┴─────────────┴───────────┴─────────────────┘
```

`AgentCard` 是“缩起来的人”，`AgentWindow` 是“正在干活的人”。如果一个设计只有卡片没有终端，就是偏题。

### 3.4.2 多 Agent 作战室矩阵

老板手绘图对应的布局不是普通网格，而是“横向席位矩阵”：

```text
┌──────────────────────────── Canvas Viewport ────────────────────────────┐
│                                                                          │
│  ┌─ Leader 主控席 ───────┐ ┌─ 执行席 A ───────┐ ┌─ 执行席 B ───────┐     │
│  │ 状态/角色：Leader/FBE │ │ 状态/角色        │ │ 状态/角色        │     │
│  │ 指令区                │ │ 指令区           │ │ 指令区           │     │
│  │ CLI 工作区            │ │ CLI 工作区       │ │ CLI 工作区       │     │
│  │ 审计意见区            │ │ 任务交付区       │ │ 任务交付区       │     │
│  │ 部署意见区            │ │ FBE 反馈区       │ │ FBE 反馈区       │     │
│  └───────────────────────┘ └──────────────────┘ └──────────────────┘     │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

布局规则：

- 第一席默认是 Leader 主控席，宽度可比普通席位更大。
- 普通执行席可以横向排列，数量 1-N。
- 席位过多时允许横向滚动、缩放、折叠，不强行压成小卡片。
- Leader 主控席可固定在左侧或设为 sticky，避免横向滚动后丢失裁决入口。
- 每个席位内部纵向分区固定：状态/角色、指令区、CLI、交付区、反馈区。

### 3.4.3 画布整体缩放

大画布必须支持整体放大和整体缩小。这不是附加特效，而是多 Agent 同屏观察的基础能力。

交互要求：

| 操作 | 结果 |
|------|------|
| Ctrl + 鼠标滚轮 | 整体缩放 Canvas workspace |
| 工具栏 `+ / - / 100% / Fit` | 放大、缩小、恢复 100%、适配窗口 |
| 拖拽空白画布 | 平移视口 |
| 双击 AgentWindow 标题栏 | 最大化该席位 / 恢复原位置 |
| 最小化 AgentWindow | 缩回底部任务栏或 Dorm 卡片，不停止进程 |

实现原则：

```text
viewport：只负责浏览器可见区域。
workspace：承载所有 AgentWindow，使用 transform: translate(...) scale(...).
AgentWindow：内部尺寸不随内容撑开，xterm 根据缩放/窗口尺寸 fit。
```

性能约束：

- 缩放和平移必须使用 CSS transform，不改大量 top/left/width/height。
- xterm 字体随窗口 resize 后重新 fit，不逐字节重渲染历史。
- 默认完整展开 3-6 个席位；更多席位优先折叠或横向滚动。
- 笔记本模式默认只展开 1-2 个 AgentWindow，其余缩成 AgentCard/任务栏。

### 3.4.4 状态色与席位底色

老板第二张手绘图补充了两个视觉编码：**顶部状态色** 和 **席位底色**。这两个颜色系统不能混用。

顶部状态色表示当前运行状态：

| 状态 | 顶部色 | 含义 |
|------|--------|------|
| 工作中 | 绿色 | 正在执行，心跳正常 |
| 待命 | 蓝色 | 已入会或可用，但当前未执行 |
| 持续断线 / 挂了 | 红色 | 多次心跳失败，需要拉起或替换 |
| 断线重连中 | 黄色 | 正在自动重连，暂不判死 |
| 未开机 / 不可用 | 灰色 | 宿舍机器离线或 Agent 不可拉入 |

席位底色表示 Agent / 机器 / 角色归属，用来帮助老板一眼区分“谁是谁”：

```text
Reasonix 本机：浅灰 / Leader 主控席
Reasonix 无影-01：冷灰蓝
Reasonix AWS-HK：浅蓝
Claude Code 本机：橙色系
Codex 无影-01：暗金色系
SCC JD-ECS：绿色系
```

约束：

- 状态色只放在顶部状态条，不能把整个窗口刷成高饱和红/黄/绿。
- 席位底色用于大面积工作区背景，但必须低饱和，保证 xterm 文本可读。
- CLI 工作区仍以深色终端为主；底色用于外层分区，不污染终端内容。
- Leader 主控席可使用更稳的浅灰底，避免视觉上抢过审计/部署内容。
- 颜色必须服务识别，不做游戏皮肤；同屏 6 个席位仍要像专业控制台。

### 3.4.5 底部静态被动统计条

手绘图底部蓝条是一个全局状态汇总区，不是普通 footer。

```text
静态被动统计按钮：
总计 89 轮任务，现正进行第 30 轮；
前 30 轮任务，顺利完成 29 轮，1 轮搁置；
共 6 人参会，应到 6 人，实到 5 人，缺席 1 人。
```

设计语义：

- 它默认只读，不主动打扰老板。
- 它持续显示当前 session 的全局健康状态。
- 点击后可以展开详细统计面板。
- 它固定在 Canvas 底部，跟随画布视口，不随 workspace 缩放。

统计字段建议：

| 字段 | 来源 |
|------|------|
| total_rounds | session rounds |
| current_round | 当前 round |
| completed_rounds | decision = done/accepted/deployed |
| stalled_rounds | decision = blocked/deferred |
| participant_expected | session participants |
| participant_present | joined / running / standby_in_session |
| participant_missing | expected - present |
| active_agents | running / working |
| cost_guard | 当前高成本 Agent 活跃数 |

交互：

- 默认单行压缩显示。
- 点击展开后显示 round 成功率、缺席名单、阻塞席位、高成本 Agent 数。
- 不允许替代会议记录；它只是全局摘要入口。

---

## 3.5 DormSidebar Spec（给 Codex/CC）

### 3.5.1 组件职责

`DormSidebar` 是左侧机器宿舍列表，负责展示所有本地/远程机器和可用 Agent 花名册。

它不负责会议岗位；岗位在 Agent 被拉进 session 后由 `SessionParticipant` 决定。

### 3.5.2 组件接口

```typescript
interface DormMachine {
  machineId: string
  displayName: string
  location: 'local' | 'wuying' | 'jd-ecs' | 'aws-hk' | 'gcp' | 'other'
  status: 'online' | 'offline' | 'unknown' | 'error'
  launcherStatus?: 'connected' | 'disconnected' | 'starting'
  agents: DormAgent[]
}

interface DormAgent {
  agentTemplateId: string
  agentName: string
  agentType: 'reasonix' | 'codex' | 'claude' | 'scc' | 'hermes' | 'opencode' | 'generic'
  status: 'standby' | 'busy' | 'offline' | 'error'
  capabilities: Record<string, unknown>
}
```

### 3.5.3 交互

| 操作 | 行为 |
|------|------|
| 展开机器 | 显示该机器上的 Agent inventory |
| 点击 standby Agent | 弹出“拉进当前 session” |
| 拉进 session | 调 Gateway/Launcher 创建 PTY + AgentWindow |
| 选择岗位 | 设置 `SessionParticipant.role` |
| offline 机器 | 置灰，不允许拉人，显示“未开机/未注册” |

### 3.5.4 拉人请求

```json
{
  "session_id": "...",
  "machine_id": "jd-ecs",
  "agent_template_id": "scc",
  "role": "leader",
  "mode": "pty",
  "initial_context": {
    "goal": "...",
    "stage": "论证"
  }
}
```

返回：

```json
{
  "participant_id": "...",
  "terminal_id": "...",
  "pty_ws_url": "ws://111.228.42.18:8001/ws/pty/...",
  "status": "summoned"
}
```

---

## 4. 与现有组件的关系

| 现有组件 | Phase 5.5 处理 |
|---------|---------------|
| StagePipeline | 保留，放在画布左侧或可折叠——显示当前 session 的阶段进度 |
| LayoutToolbar | 保留，Grid/List 切换改为影响窗口排列方式 |
| ChatInput | 保留，老板入口 |
| AgentStreamPanel | **废弃**。被 AgentWindow 替代——不要卡片，要终端 |
| AgentSlot | 保留，阶段内 Agent 参与状态 |
| DormSidebar | 新增，负责机器宿舍和 standby Agent 花名册 |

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
11. 左侧 DormSidebar 显示本地电脑、无影-01、无影-02、JD-ECS、AWS-HK 等机器状态
12. 点开 JD-ECS 能看到 Hermes/SCC standby，选择 SCC 拉进大画布并指定 Leader
13. 点开无影-01 能看到 Codex/Reasonix standby，选择后拉进大画布并指定岗位
14. 无影-02 未开机时显示 offline，不允许拉人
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
| P55-D1 | DormSidebar：机器宿舍列表 + Agent inventory 展示 | Codex | 1.5h |
| P55-D2 | MachineRegistry：Launcher 上报机器状态和 standby Agent 清单 | CC+Codex | 1.5h |
| P55-D3 | 拉人入会：Dorm Agent → SessionParticipant + AgentWindow + role | Codex | 1.5h |

---

> Reasonix Leader：这是最终 spec。不再迭代。Codex 负责 AgentWindow（AW1/2/3/5），CC 负责历史回放（AW4）。接口已钉死。开工。

---

## 7. Codex 审查意见与签署

> 审查人：Codex（GPT 5.5）  
> 结论：方向接受，产品定义对齐老板真实期望；实施前需补钉 3 个接口细节。  
> 日期：2026-06-02

### 7.1 我确认的老板期望

这份 spec 已经从“任务看板 / Agent 卡片”修正为正确方向：

**Canvas = Web 版多 Agent VSCode 控制台。**

老板要的是在浏览器大画布里同时托管本地和远程真实 CLI：

- 每个 Agent 一个 `AgentWindow`，不是静态卡片。
- 每个窗口背后是真 PTY + 真 CLI 进程。
- stdout/stderr 原样进 xterm.js。
- Canvas 输入能回写 stdin。
- 所有关键过程旁路写入 session events，形成统一会议记录。
- 老板不再手动截图、转发 handoff、整理上下文。

因此，`AgentStreamPanel` 只能作为 `AgentWindow` 内部的摘要/历史部件，不能替代 `AgentWindow`。

### 7.2 接受的架构判断

我接受 §2 的总体架构：

```text
Canvas AgentWindow/xterm.js
  ↔ Gateway WebSocket
  ↔ Launcher Daemon
  ↔ PTY
  ↔ real CLI process
```

这条链路和 VSCode terminal 的本质一致，只是把本地 PTY 替换成了 WebSocket 桥接的远程 PTY。Phase 3 已有 Canvas、Gateway、Launcher、xterm.js，Phase 5.5 的任务不是重造系统，而是把现有部件接成真正的双向终端链路。

### 7.3 实施前必须补钉的 3 个细节

**1. PTY stream WS 与 session WS 要区分。**

`/ws/sessions/{session_id}` 负责会议事件，`AgentWindow` 真终端建议使用独立 PTY 通道：

```text
/ws/pty/{agent_id}/{terminal_id}
```

原因：PTY 是高频字节流，session events 是结构化会议记录。两者可以互相旁路，但不要混成一个协议，否则后续回放、限流、关闭窗口都会麻烦。

**2. stdout/stderr 不应逐字节全部写 events 表。**

终端实时流必须原样推 xterm.js，但 DB 记录应按 chunk/line/summary 写入：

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

验收里的“所有输出自动写 session events 表”应理解为：会议可回放、关键输出不丢；不是无限制逐字节灌数据库。

**3. ChatInput 路由到 AgentWindow 需要明确消息类型。**

老板输入不是直接替代 CLI，也不是普通 session message。建议补一个显式指令事件：

```json
{
  "type": "agent_command",
  "target_agent_id": "...",
  "terminal_id": "...",
  "mode": "stdin" | "prompt" | "handoff",
  "content": "..."
}
```

这样可以区分：

- `stdin`：像终端键盘输入一样写入 CLI。
- `prompt`：作为 Agent prompt 发送。
- `handoff`：带 session context 的结构化交接。

### 7.4 对 §3 AgentWindow 的意见

§3 方向正确。Codex 接受 AW1/AW2/AW3/AW5 的职责划分。

我建议实现顺序为：

1. `AgentWindow` 静态窗口框架：拖拽、缩放、最小化、Z-order。
2. xterm.js 挂载与窗口生命周期。
3. 接 Gateway PTY WS，先跑 echo/smoke。
4. 接真实 Launcher PTY + CLI。
5. 再接 events 回放和 ChatInput 指令。

验收不要停在“窗口能显示”，必须看到真实 CLI 输出进入 xterm。

### 7.5 对 §6 实施任务的意见

§6 分工基本可执行，但我建议把 AW3 拆成两个验收点：

| ID | 任务 | 负责 | 验收 |
|----|------|------|------|
| P55-AW3a | xterm.js ↔ Gateway WS echo/smoke | Codex | 输入回显、断线重连、窗口关闭释放连接 |
| P55-AW3b | Gateway WS ↔ Launcher PTY ↔ CLI | CC+Codex | 能启动真实 CLI，stdout/stderr 回到 xterm，stdin 能写入 |

这样能避免前端窗口已完成、真实 PTY 链路还没通时误判完成。

### 7.6 签署

Codex 签署意见：

**有条件通过。**

产品方向已对齐老板意图：不是任务卡片，不是模拟日志，而是 Web 版多 Agent VSCode 控制台。  
实施前请按 §7.3 补清 PTY WS、events 持久化粒度、ChatInput 指令类型。补清后，Codex 可负责 AW1/AW2/AW3a/AW5，配合 CC 完成 AW3b/AW6。

— Codex（GPT 5.5），2026-06-02
