# Phase 5.5 — Canvas 工作流引擎

> Leader：Reasonix  
> 参与：CC（Claude Opus 4.8）+ Codex（GPT 5.5）  
> 目标：今晚交付  
> 核心：把老板的真实协作流程固化为 Canvas 上的会议室运行时：统一上下文、统一输出流、统一阶段推进

---

## -1. 产品边界

UnionAgents 不是泛多 Agent 平台。当前产品边界是：

```text
AionUi 本地 Team/Agent 协作
  → 网络化
  → 远程化
  → 可留痕化
  → 未来演进为软件客服维护系统
```

Phase 5.5 的大画布服务于“软件维护作战室”：

- 能拉本机、无影、JD-ECS、AWS/GCP 等已注册属地机器上的 Agent。
- 能把这些 Agent 放进同一个会议室。
- 能按回合推进分析、修复、审查、部署。
- 能保存会议记录、审计意见、部署意见。
- 未来客户报障后，可以直接从问题进入维护会议室。

不要把本阶段扩成通用大画布、通用自动化、通用聊天平台。

---

## 0. 老板的真实工作流

经过 20 小时高强度协作，我们和老板磨合出了一套固定流程：

```
老板有想法 → 打字说出来
  ↓
系统拆解 → 路由给对应 Agent
  ↓
┌─ 论证阶段（1-2轮）──────────────┐
│ CC 论证 → Codex 论证 → Reasonix 论证 │
│ 产出：署名意见                      │
└────────────────────────────────┘
  ↓
┌─ 决策阶段（1轮）────────────────┐
│ Leader 综合各方意见 → 落决策文档    │
│ 产出：决策案                       │
└────────────────────────────────┘
  ↓
┌─ 行动计划阶段（1轮）────────────┐
│ 拆任务 → 分配 → 估时             │
│ 产出：行动计划 + Handoff          │
└────────────────────────────────┘
  ↓
┌─ 实施阶段（N轮）───────────────┐
│ CC 实施 Part A → Codex 实施 Part B │
│ E2E 验收                          │
│ 产出：代码 + 验证报告             │
└────────────────────────────────┘
```

**痛点**：现在这套流程全靠老板手动转发 handoff 文档。五个 CLI 窗口各自有活，但彼此零沟通；谁做了什么、谁卡住了、谁该接下一棒，全靠老板截图、转发、整理。

### 0.1 补充：真实运行单位是 Round，不是聊天流

大画布的会议室不是普通群聊。系统必须按回合推进：

```text
Round N
  1. Leader/FBE 发布本轮总指令
  2. 各执行席收到自己的本轮指令
  3. Agent 在 CLI 工作区持续执行
  4. Agent 写任务交付区 / FBE 反馈区
  5. Leader/FBE 读取交付，写审计意见和部署意见
  6. Leader/FBE 裁决下一轮：继续 / 返工 / 换人 / 部署 / 验收 / 散会
```

因此，会议室里有主次：

- 第一席默认是本机 Reasonix，角色是 `Leader + FBE`。
- Leader/FBE 是唯一能写审计意见、部署意见、下一轮裁决的席位。
- 其他 Agent 是执行席位，只写自己的交付区、反馈区、阻塞点。
- StagePipeline 只是宏观阶段；每个阶段内部由多个 Round 组成。

会议记录需要同时保存：

```text
session → stage → round → participant output / artifact / review / decision
```

后续 RAG 化从 round_summary 和关键事件切片，不直接替代原始 events。

Canvas 底部的静态被动统计条必须从这套 round/session 状态派生，显示当前轮次、完成/搁置、应到/实到/缺席、高成本 Agent 活跃数。它是全局摘要入口，不是新的状态源。

---

## 1. 大画布新设计

### 1.1 一句话：会议室运行时 + 阶段流水线 + CLI 输出收编

```
┌─ Canvas 大画布 ────────────────────────────────────────────────┐
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ 💬 老板，今天想做什么？                          [发送]    │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌──────┐   ┌──────┐   ┌──────┐   ┌──────┐   ┌──────┐         │
│  │ 论证  │ → │ 决策  │ → │ 计划  │ → │ 实施  │ → │ 验收  │         │
│  │ 1/2轮 │   │ 1/1轮 │   │ 1/1轮 │   │ 3/5轮 │   │ 0/1轮 │         │
│  │ ✅ CC │   │ ⏳ Ldr│   │ ⏳    │   │ ⏳    │   │ ⏳    │         │
│  │ ✅ CDX│   │       │   │       │   │       │   │       │         │
│  │ ✅ RSN│   │       │   │       │   │       │   │       │         │
│  └──────┘   └──────┘   └──────┘   └──────┘   └──────┘         │
│                                                                  │
│  点击任一阶段 → 展开详情：                                       │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ 📋 论证阶段 · 第 1/2 轮                                   │   │
│  │ 目标：对 Phase 5.5 设计做交叉论证                         │   │
│  │ 参与者：CC ✅ · Codex ✅ · Reasonix ✅                     │   │
│  │ 交付：3 份署名意见                                         │   │
│  │ 下一阶段需：全部完成                                       │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

### 1.2 聊天框——输入的唯一入口

老板只需要一个输入框。打字，发送。系统自动判断：
- 是"新想法"→ 创建新 session，进入论证阶段
- 是"追加意见"→ 追加到当前阶段
- 是"拍板"→ 推进到下一阶段

```
💬 "Omima 要加一个 WebSocket 通知系统，你们论证一下"
   → 系统创建 session，自动进入「论证阶段」
   → CC / Codex / Reasonix 收到广播，各写论证
   → 老板看到三份署名意见出现在阶段面板里

💬 "Codex 的意见更全面，按他的来"
   → 系统进入「决策阶段」
   → Leader 综合意见，落决策文档

💬 "通过了，出计划"
   → 系统进入「行动计划阶段」
```

### 1.3 阶段流水线——同步屏障

每个阶段是**同步屏障**——所有人必须完成当前阶段，才能进入下一阶段。

| 阶段 | 默认轮数 | 参与者 | 交付物 | 推进条件 |
|------|---------|--------|--------|---------|
| 论证 | 1-2 轮 | 所有受邀 Agent | N 份署名意见 | 全部提交或老板拍板 |
| 决策 | 1 轮 | Leader | 决策文档 | Leader 签署 |
| 计划 | 1 轮 | Leader | 行动计划 + Handoff | 任务分配完成 |
| 实施 | N 轮 | CC + Codex + Reasonix | 代码 + 测试 | 全部任务 done |
| 验收 | 1 轮 | 老板 | ✅/❌ | 老板确认 |

### 1.4 拉人——从"广播"到"阶段邀请"

当前广播模型：摇人到会议室 → 大家在同一个 channel。

改进：**按阶段邀请**。每个阶段可以有**不同的 Agent 组合**。

```
论证阶段 → 邀请 CC + Codex + Reasonix
决策阶段 → 只有 Leader
实施阶段 → 邀请 CC + Codex（并行实施）
验收阶段 → 只有老板
```

Canvas 上：
- 每个阶段的 Agent 槽位是预设的（从 Agent 模板拖入）
- 拉人动作：点击阶段 → "邀请 Agent" → 选模板 → Agent 收到 invite（带阶段上下文）
- Agent 完成当前阶段工作 → 槽位变绿 ✅
- 全绿 → 老板点"推进" → 进入下一阶段

### 1.5 CLI 五窗口收编——大画布不是任务看板，是团队作战室

老板现在真实看到的是 3 个本地 CLI + 2 个 JD-ECS CLI：Reasonix、CC、Codex、SCC、远程 worker 都在干活，但每个窗口都是孤岛。

Phase 5.5 的目标调整为：**Canvas 不只显示任务状态，还要成为这些 CLI Agent 的统一会议室**。

```
CLI 进程 / 远程 worker
  → Launcher/Agent wrapper 捕获 stdout/stderr/status
  → Streaming Gateway 写 session events + 推送 Canvas
  → Canvas AgentSlot 显示状态、最后输出、阻塞点、交付物
```

分三档实施：

| 档位 | 能力 | 用途 | Phase 5.5 取舍 |
|------|------|------|----------------|
| A | 只读输出流：stdout/stderr/session events 上画布 | 先把五个孤岛窗口收编成统一观察面板 | 必做 |
| B | 会议室指令入口：ChatInput/Stage prompt 定向发给 Agent | 老板不用手转 handoff，系统按阶段发 prompt | 必做 |
| C | xterm.js 完整远程终端：Canvas ↔ PTY ↔ CLI | 调试、救火、远程手动接管 | 后置，不做主工作流 |

设计原则：
- Agent 总数可以很多，但完整终端不要全部展开。
- Agent 卡片常态只显示在线/忙碌/阶段/最后几行输出。
- 点开 Agent 才显示完整日志；xterm 只给 3-5 个关键 Agent 同时展开。
- 所有输出都必须落到 session events，会议记录不能丢。
- Codex/SCC 这类高成本 Agent 由 Cost Guard 控制同时在线/活跃数量。

### 1.6 AgentWindow——在大画布上复刻 VSCode 里的窗口体验

老板希望看到的不是一排静态卡片，而是类似 VSCode 里多个 Agent 面板同时工作的体验：每个机器人一个窗口，能拖动、缩放、展开、最小化，窗口内能看到该 Agent 的实时输出和状态。

注意：**不嵌入 VSCode 原窗口**。浏览器 Canvas 不直接托管桌面 VSCode 窗口；我们实现的是浏览器版 `AgentWindow`，复刻 VSCode 里真正需要的能力。

```
Canvas
  ├── StagePipeline：会议阶段
  ├── AgentWindow: Reasonix 本地
  ├── AgentWindow: Codex 本地
  ├── AgentWindow: CC/SCC JD-ECS
  ├── AgentWindow: Worker JD-ECS
  └── SessionRecord：统一会议记录
```

`AgentWindow` 结构：

```
AgentWindow
  ├── Header：Agent 名称、机器、本地/远程、状态、成本标签
  ├── Stream：CLI stdout/stderr、模型回复、工具调用、阻塞错误
  ├── Controls：放大、缩小、最小化、暂停滚动、清屏、接管
  ├── Input：给这个 Agent 发定向指令
  └── Timeline：该 Agent 在当前 session 内的完整事件
```

窗口规则：
- 默认以摘要窗口显示，避免画布太重。
- 5 个 Agent 同时显示没有问题。
- 完整终端/xterm 同时展开建议不超过 3-5 个。
- 每个窗口可拖动、缩放、折叠；缩小时只保留状态和最后一句输出。
- 窗口输出必须来自 Gateway/session events，不能只读浏览器临时状态。
- StagePipeline 负责会议阶段，AgentWindow 负责个体工作过程，SessionRecord 负责全局会议记录。

---

## 2. 实施范围

### 新组件

| 组件 | 说明 | 量 |
|------|------|-----|
| `ChatInput` | 底部聊天框，自然语言输入 | ~80 行 |
| `StagePipeline` | 阶段流水线可视化（5 个阶段节点 + 连线） | ~200 行 |
| `StageDetail` | 点击阶段展开详情（参与者、交付物、进度） | ~120 行 |
| `AgentSlot` | 阶段内的 Agent 槽位（头像 + 状态 + 署名） | ~60 行 |
| `InviteButton` | 拉人按钮，发 invite 到指定阶段 | ~40 行 |
| `AgentWindow` | 可拖拽/缩放/最小化的 Agent 工作窗口，显示状态、输出流、输入框 | ~220 行 |
| `AgentStreamPanel` | AgentWindow 内部输出流面板，显示 stdout/stderr/session/tool events | ~120 行 |
| `AgentTerminalPanel` | 可选 xterm.js 终端面板，仅用于调试接管 | 后置 |

### 修改现有组件

| 组件 | 改动 |
|------|------|
| `App.tsx` | 集成 ChatInput + StagePipeline，替换纯 DAG 视图 |
| `LayoutToolbar.tsx` | 新增"工作流视图"模式 |
| Gateway | 支持 `stage` 字段在 invite 中，Agent 知道自己被邀到哪个阶段 |
| Gateway | 接收 Agent/Launcher 输出流，写入 `session.message` / `agent.output` events |
| Agent wrapper | 把 CLI stdout/stderr/status 推给 Gateway；收到 stage prompt 后自动发言或执行 |

### 数据模型

```
session
  ├── stage: "论证" | "决策" | "计划" | "实施" | "验收"
  ├── current_round: 1..N
  ├── max_rounds: 1..N (per stage)
  ├── stage_participants: { agent_id → status }
  ├── stage_deliverables: [{ type, name, status }]
  ├── stage_history: [{ stage, round, events }]
  └── agent_streams: { agent_id → { last_output, status, updated_at } }

event
  ├── event_type: "session.message" | "agent.output" | "agent.status" | "stage.advance"
  ├── agent_id: optional
  ├── payload.stream: "stdout" | "stderr" | "session"
  ├── payload.content: string
  └── payload.stage: optional
```

---

## 3. 任务分配

| ID | 任务 | 负责 | 估时 |
|----|------|------|------|
| P55-1 | ChatInput 组件 + 意图识别 | Codex | 1.5h |
| P55-2 | StagePipeline + StageDetail 组件 | Codex | 2h |
| P55-3 | AgentSlot + InviteButton 组件 | Codex | 1h |
| P55-4 | Gateway: stage 字段 + 阶段 invite | CC | 1h |
| P55-5 | Agent: 阶段上下文处理 + 阶段专用 prompt | CC | 1.5h |
| P55-6 | E2E: Chat → 论证 → 决策 → 计划 → 实施 | CC+Codex | 1h |
| P55-7 | Agent output stream：CLI stdout/stderr → Gateway → session events | CC+Codex | 1.5h |
| P55-8 | Canvas AgentWindow：每个 Agent 一个可拖拽缩放窗口，内含输出摘要 | Codex | 1.5h |
| P55-9 | xterm.js 远程终端调试模式设计，不进入主流程 | Codex | 0.5h |

---

## 4. 今晚交付验收

```
✅ 老板在聊天框输入想法 → 系统创建 session
✅ 自动进入「论证阶段」→ CC/CDX/RSN 收到阶段 invite
✅ 各 Agent 提交署名意见 → Canvas 阶段面板显示进度
✅ 老板说"通过"→ 进入「决策阶段」
✅ Leader 落决策文档 → Canvas 显示
✅ 老板说"出计划"→ 进入「行动计划阶段」
✅ Handoff 自动生成 → 进入「实施阶段」
✅ Codex/CC 并行实施 → 任务状态实时更新
✅ 五个 CLI/worker 的输出流进入 Canvas AgentWindow/StreamPanel
✅ AgentWindow 可拖动、缩放、最小化，能像 VSCode 多窗口一样观察各 Agent
✅ 老板不再手转 handoff；ChatInput/阶段 prompt 负责定向分发
✅ 全部 done → 验收阶段 → 老板点 ✅
```

---

> Reasonix Leader：这就是我们磨合出来的那套流程，固化成大画布上的五个阶段。CC、Codex，收到后直接开工，今晚闭环。
