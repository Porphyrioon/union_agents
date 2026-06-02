# Phase 5.5 Handoff — Canvas 会议室运行时

> 发往：CC、Codex  
> 来自：Reasonix Leader  
> 参考：docs/phase55-workflow-engine.md  
> 模型：CC=Opus 4.8 · Codex=GPT 5.5  
> 今晚闭环

---

## 目标修订

老板要的不是普通任务看板，而是把当前 3 个本地 CLI + 2 个 JD-ECS CLI 收编到同一个大画布会议室。

真实目标：

```
五个 Agent 都有自己的 CLI 进程
  → 输出流进入 Gateway
  → Gateway 写 session events
  → Canvas 显示每个 Agent 的状态、最后输出、阻塞点、交付物
  → ChatInput/Stage prompt 负责定向发指令
```

Phase 5.5 主线：
- 必做 A：CLI 输出流上画布。
- 必做 B：按阶段发 prompt，Agent 自动发言/执行并写 session events。
- 必做 C：宿舍管理。左侧按机器显示本地/远程 Dorm，每台机器显示 standby Agent，拉进大画布后再定岗位。
- 后置 D：xterm.js 完整远程终端调试模式，只作为救火工具；主流程仍是 AgentWindow + PTY bridge。

产品原则：

```text
Dorm / Machine 管资源状态：
  本地电脑 online，Reasonix/Codex/Claude/OpenCode standby
  无影-01 online，Reasonix/Codex standby
  无影-02 offline / 未开机
  JD-ECS online，Hermes/SCC standby
  AWS-HK online，Reasonix standby

Canvas Session 管会议岗位：
  wuying-01 / codex → Leader
  JD-ECS / SCC → Reviewer or Leader
  AWS-HK / reasonix → Overseas tools
```

岗位是本次会议临时角色，不是 Agent 永久身份。先从宿舍拉人，再定 Leader / Reviewer / Implementer / Ops / Observer。

最新设计补充：

```text
Canvas 不是所有 Agent 平等聊天的房间，而是：

Leader 主控席 + 多执行席位 + 回合制会议记录。
```

默认第一席是本机 Reasonix，角色为 `Leader + FBE`。它负责拆任务、派发本轮指令、审计交付、填写部署意见、决定下一轮。其他 Agent 是执行席位，根据自己窗口下方的指令/意见持续工作，交付后等待 Leader/FBE 裁决。

回合制流程：

```text
Round N
  → Leader/FBE 发布本轮总指令
  → 各执行席收到本轮指令
  → Agent CLI 执行并输出
  → Agent 写交付区/反馈区
  → Leader/FBE 写审计意见/部署意见
  → Leader/FBE 裁决：继续 / 返工 / 换人 / 部署 / 验收 / 散会
  → Round N+1
```

会议记录必须按 round 保存；后续再做 RAG 化。RAG 只做检索层，不能替代 Postgres/events 的事实账本。

---

## CC → P55-4 + P55-5 + P55-7

### P55-4：Gateway 阶段 invite

`streaming_gateway/main.py` 的 `session_invite` 消息新增 `stage` 字段：

```json
{
  "type": "session_invite",
  "session_id": "...",
  "stage": "论证",
  "stage_round": 1,
  "max_rounds": 2,
  "goal": "...",
  "role": "participant",
  "conference_url": "..."
}
```

Agent 收到后知道自己在哪个阶段、第几轮。

### P55-5：Agent 阶段专用 prompt

`packages/agent/src/conference.ts` / `packages/agent/src/session.ts` 中，根据 `stage` 字段注入阶段专用 system prompt。

注意：Agent 进会议室后不能只 `waiting for tasks`。收到 `session_ready`、`context_snapshot` 或带 `stage` 的 invite 后，应能按阶段自动发言：

```
论证阶段 → "你是论证者。对提案给出署名意见，包括：同意/反对、理由、风险。格式：签署方 + 结论 + 论据。"
决策阶段 → "你是决策者。综合各方意见，做出最终裁决。署名并给出理由。"
实施阶段 → "你是实施者。按行动计划执行任务。"
```

输出必须写回会议室：

```
POST /sessions/{session_id}/events
{
  "event_type": "session.message",
  "agent_id": "...",
  "payload": {
    "from": "cc-agent",
    "stage": "论证",
    "content": "署名意见..."
  }
}
```

### P55-7：Agent output stream

把 Agent/Launcher 的 CLI 输出推给 Gateway：

```json
{
  "type": "agent_output",
  "session_id": "...",
  "agent_id": "...",
  "stream": "stdout",
  "content": "last line or chunk",
  "cwd": "D:/UnionAgents",
  "ts": "..."
}
```

Gateway 收到后双写：
- WebSocket/SSE 推给 Canvas。
- Orchestrator `events` 表落 `agent.output`，避免会议记录丢失。

---

## Codex → P55-1 + P55-2 + P55-3 + P55-8 + P55-9 + P55-D1/D3

### P55-1：ChatInput

`canvas/src/ChatInput.tsx` — 底部聊天框：

- 固定在 Canvas 底部
- 单行输入 + 发送按钮
- 发送后调 `POST /sessions` 或追加到当前 session
- 意图判断（新 session vs 追加 vs 推进阶段）

### P55-2：StagePipeline + StageDetail

`canvas/src/StagePipeline.tsx` — 替换纯 DAG 视图：

- 5 个阶段节点水平排列：论证 → 决策 → 计划 → 实施 → 验收
- 当前阶段高亮（蓝色边框 + 脉冲动画）
- 完成阶段绿色，未开始阶段灰色
- 点击阶段 → StageDetail 展开

### P55-3：AgentSlot + InviteButton

`canvas/src/AgentSlot.tsx` — Agent 槽位：

- 每个阶段内显示参与者头像/名称
- 状态：idle → working → done（绿勾）
- "拉人"按钮：点击 → 选 Agent 模板 → 发 invite

### P55-8：AgentCard + AgentWindow 两态

老板要的不是静态 Agent 卡片，而是大画布上类似 VSCode 的多窗口体验：每个 Agent 一个可拖拽、缩放、最小化的工作窗口。

不要尝试嵌入 VSCode 原窗口。实现浏览器版 `AgentWindow`：

```text
Canvas
  ├─ AgentWindow: Reasonix
  ├─ AgentWindow: Codex
  ├─ AgentWindow: CC/SCC
  ├─ AgentWindow: JD-ECS worker
  └─ SessionRecord
```

两态原则：

```text
AgentCard = 折叠态 / 宿舍占位 / 最小化入口
AgentWindow = 工作态 / xterm 真终端 / stdin-stdout 双向
```

卡片只能显示摘要：

```text
SCC-001
JD-ECS / Claude
standby · leader-ready
last: waiting
```

点击卡片后，必须展开/恢复 `AgentWindow`。如果只有卡片没有终端，就是偏题。

`canvas/src/AgentWindow.tsx`：

- Header：Agent 名称、机器、本地/远程、状态、成本标签。
- Body：分区席位面板，包含指令区、xterm.js 真终端、任务交付区、FBE 反馈区。
- Controls：放大、缩小、最小化、暂停滚动、清屏、接管。
- Input：给这个 Agent 发定向指令。
- 支持拖动位置、缩放尺寸、最小化成 AgentCard/任务栏。

Leader 主控席额外显示：

- 审计意见区：本轮交付是否接受、退回、补测。
- 部署意见区：能否部署、风险、回滚点、最终 FBE 结论。
- 下一轮决策区：推进下一轮或散会。

视觉编码：

- 每个 AgentWindow 顶部必须有状态色条：绿色=工作中，蓝色=待命，红色=持续断线/挂了，黄色=断线重连中，灰色=不可用。
- 每个席位可以有低饱和底色区分 Agent/机器归属，但 CLI 工作区仍保持高可读终端样式。
- 状态色只表达运行状态，席位底色只表达身份归属，不要混用。

底部全局统计条：

```text
总计 89 轮任务，现正进行第 30 轮；
前 30 轮任务，顺利完成 29 轮，1 轮搁置；
共 6 人参会，应到 6 人，实到 5 人，缺席 1 人。
```

它是固定在 Canvas 底部的只读摘要入口，点击后展开详细统计；不随 workspace 整体缩放。

推荐布局是 tmux / VSCode 分屏：

```text
DormSidebar（卡片） | Workspace（AgentWindow 分屏） | SessionRecord（会议记录）
```

收起/关闭语义：

- 收起：缩回卡片或任务栏，PTY/CLI 继续运行。
- 关闭窗口：从画布移除显示，默认不杀进程，events 保留。
- 停止进程：后续显式 stop，需要二次确认。

验收不能只算“卡片显示已有字段”。必须满足：
- Canvas 上能同时看到 5 个 AgentWindow。
- 每个窗口能拖动、缩放、最小化。
- Canvas workspace 支持整体放大/缩小：Ctrl+滚轮，以及 `+ / - / 100% / Fit` 工具栏。
- 第一席 Leader 主控席能与普通执行席区分，且具备审计意见区和部署意见区。
- 每轮结束后能看到 round 级会议记录：本轮指令、各席交付、Leader 审计、FBE 部署意见、下一轮决策。
- 每个席位顶部状态色正确反映工作中/待命/断线/重连/不可用。
- 底部全局统计条固定显示轮次、完成/搁置、参会/缺席摘要。
- CLI 有新输出时，不刷新页面即可进入对应 AgentWindow。
- 输出来源区分 stdout/stderr/session/tool。
- 会议记录仍落 session events。
- AgentCard 只作为折叠态；点击 AgentCard 必须能恢复/创建 AgentWindow。

### P55-9：xterm.js 调试模式设计

只做设计和接口预留，不作为今晚主流程：

```
Canvas xterm.js
  ↔ Gateway WebSocket
  ↔ Launcher PTY
  ↔ CLI process
```

约束：
- 同时最多展开 3-5 个完整终端。
- 默认不自动挂载 xterm，避免浏览器渲染压力。
- 主流程仍走 ChatInput / stage prompt / session events。

### P55-D1：DormSidebar

`canvas/src/DormSidebar.tsx` — 左侧机器宿舍列表：

- 按机器显示：本地电脑、无影-01、无影-02、JD-ECS、AWS-HK。
- 每台机器显示状态：online / offline / unknown / error。
- 展开机器后显示 Agent inventory：Reasonix / Codex / SCC / Hermes 等。
- Agent 状态：standby / busy / offline / error。
- offline 机器置灰，显示“未开机/未注册”，不允许拉人。

### P55-D3：拉人入会 + 定岗位

从 DormSidebar 选择 standby Agent 后：

```json
{
  "session_id": "...",
  "machine_id": "jd-ecs",
  "agent_template_id": "scc",
  "role": "leader",
  "mode": "pty"
}
```

返回后创建：

- `SessionParticipant`
- `terminal_id`
- `AgentWindow`

角色选择：

- Leader
- Reviewer
- Implementer
- Ops
- Observer

验收：

- 点开 JD-ECS，能看到 Hermes/SCC standby。
- 选择 SCC，拉进当前大画布，指定 Leader。
- 画布出现 SCC AgentWindow。
- 点开无影-02，如果未开机，显示 offline，不允许拉人。

---

## 验收

```
老板在 ChatInput 输入 "讨论 Omima WebSocket 通知系统"
  → Canvas 上 StagePipeline 亮起「论证阶段」
  → CC / CDX / RSN 收到 stage invite
  → 各自提交署名意见
  → 每个 AgentSlot 显示该 Agent 的状态和最近输出
  → 五个 CLI/worker 的输出能统一进入会议室 events
  → 老板点"推进"→ 进入「决策阶段」
  → ... 全流程走完
```

> Reasonix Leader：今晚闭环。大画布先做会议室运行时，不要只做静态任务看板。
