# Handoff — Codex (GPT 5.5) · Phase 5.5 前端收尾

> 发往：Codex  
> 来自：Reasonix Leader  
> 日期：2026-06-02  
> 任务：4 个前端组件/集成任务，今晚闭环

---

## 项目背景

后端链路全通：Gateway :8001（SSE/WS/PTY）、Launcher（PTY handler）、Agent（conference session）。  
前端已有骨架：AgentWindow（xterm + drag）、DormSidebar、StagePipeline、ChatInput、WindowManager。  
缺的是 spec 要求的内部区域、视觉编码、交互接入。

你的任务：**纯前端 React/TS，不动后端**。

---

## Task 1: AgentWindow 席位面板升级

文件：`canvas/src/AgentWindow.tsx`

### 当前状态
纯终端窗口：titlebar + xterm。无内部分区。

### 目标状态
Spec 要求的完整席位面板（[docs/phase55-final-spec.md §3.4.2](../docs/phase55-final-spec.md)）：

```
┌─ 状态色条 (3px) ────────────────────────────┐
├─ 标题栏: Agent · Machine · Role · Status ───┤
├─ 指令区 (可折叠) ───────────────────────────┤
├─ CLI 工作区 (xterm, flex:1) ───────────────┤
├─ 任务交付区 (可折叠) ───────────────────────┤
├─ FBE 反馈区 (可折叠) ───────────────────────┤
├─ [Leader only] 审计意见 / 部署意见 / 下一轮决策 ┤
└─────────────────────────────────────────────┘
```

### 具体要求

1. **状态色条** — 最顶部 3px 横条，颜色按 status：
   - `running` → `#22c55e` 绿
   - `joined`/`summoned` → `#3b82f6` 蓝
   - `blocked` → `#eab308` 黄
   - `done` → `#22c55e`
   - `left` → `#6b7280` 灰

2. **AgentWindowState 新增字段**（保持向后兼容，全部可选）：
   ```typescript
   seatColor?: string        // 席位底色，由 App.tsx 传入
   instruction?: string      // 本轮指令文本
   delivery?: string         // 交付物摘要
   feedback?: string         // 阻塞/反馈
   auditOpinion?: string     // [Leader only] 审计意见
   deploymentOpinion?: string // [Leader only] 部署意见
   nextDecision?: string     // [Leader only] 下一轮决策: continue|rework|reassign|deploy|accept|dismiss
   ```

3. **指令区** — 标题栏下方可折叠区域。折叠按钮 `[>] 指令区`，展开显示 `instruction` 或占位文字"等待 Leader 发布本轮指令..."

4. **任务交付区** — xterm 下方可折叠区域。有交付物时显示绿勾。

5. **FBE 反馈区** — 可折叠，blocked 状态时显示黄色警告图标。

6. **Leader 专属区**（`role === 'leader'` 时显示）：
   - 审计意见：textarea，可编辑
   - 部署意见：textarea，可编辑  
   - 下一轮决策：select dropdown（继续/返工/换人/部署/验收/散会）

7. **席位底色** — `seatColor` prop 或根据 agentType 自动映射低饱和色：
   ```typescript
   reasonix → rgba(148,163,184,0.06)
   codex    → rgba(251,191,36,0.04)
   claude   → rgba(249,115,22,0.04)
   scc      → rgba(34,197,94,0.04)
   hermes   → rgba(59,130,246,0.04)
   leader   → rgba(203,213,225,0.06)
   ```
   作为 `background: linear-gradient(135deg, seatBg 0%, #0f172a 100%)` 应用。
   `CLI 工作区` 保持 `#07111f` 深色，不被底色覆盖。

8. **布局** — 用 flex column 或 grid，不要影响现有 xterm 的创建/销毁逻辑。终端 ref 和 WebSocket 逻辑**不变**。

9. **最小高度** — 从 260px 提到 360px（容纳新区域）。

10. **标题栏** — Leader 角色显示 `Leader` 徽章。

### 验收
- 非 Leader AgentWindow：状态色条 + 标题栏 + 指令区 + xterm + 交付区 + 反馈区
- Leader AgentWindow：额外显示审计/部署/决策三个区
- 所有新区可折叠
- xterm PTY 连接不受影响
- min-height 360px

---

## Task 2: StatusFooter 底部统计条

新增文件：`canvas/src/StatusFooter.tsx`

### Spec
[docs/phase55-final-spec.md §3.4.5](../docs/phase55-final-spec.md)

固定在 Canvas 底部的只读统计条：

```
总计 89 轮任务，现正进行第 30 轮；
前 30 轮任务，顺利完成 29 轮，1 轮搁置；
共 6 人参会，应到 6 人，实到 5 人，缺席 1 人。
```

### Props
```typescript
interface StatusFooterProps {
  totalRounds: number
  currentRound: number
  completedRounds: number
  stalledRounds: number
  participantExpected: number
  participantPresent: number
  participantMissing: number
  activeAgents: number
  costGuardWarnings?: string[]  // 高成本 Agent 活跃数超限告警
}
```

### 要求
- 固定在视口底部（`position: fixed; bottom: 0`），不随 workspace 缩放
- 默认单行压缩显示
- 点击展开详情面板（round 成功率、缺席名单、阻塞详情）
- 视觉：深色底 `#0f172a`，低饱和文字

### 验收
- 底部始终可见
- 点击可展开
- 数据从 props 驱动

---

## Task 3: SessionRecord 会议记录面板

新增文件：`canvas/src/SessionRecord.tsx`

### Spec
会议记录时间线，显示在画布右侧或底部。数据来源：Gateway SSE events。

### Props
```typescript
interface SessionRecordProps {
  sessionId: string | null
  events: Array<{
    timestamp: string
    type: string
    agentId: string
    content: string
  }>
  onScrollToTop?: () => void
}
```

### 要求
- 垂直时间线，最新在下
- 每条记录：时间戳 + Agent 名 + 类型标签 + 内容摘要
- 支持自动滚动到底部，也支持手动翻看历史
- 空态："暂无会议记录"
- 样式参考 spec §1: 深色底，左侧时间线竖线

### 验收
- 有 session 时显示时间线
- 无 session 时显示空态

---

## Task 4: App.tsx 集成

文件：`canvas/src/App.tsx`

4 个子任务：

### 4a. ChatInput → session 创建
当前 `handleChatSend` 只做 `console.log`。改为：
```typescript
const handleChatSend = async (message: string) => {
  // 1. 创建 Gateway session
  const resp = await streamingApi<GatewaySessionCreateResponse>('/sessions', {
    method: 'POST',
    body: JSON.stringify({ agent_name: 'canvas', agent_type: 'leader' }),
  })
  setActiveSessionId(resp.session_id)
  
  // 2. 发消息到 session
  await streamingApi(`/sessions/${resp.session_id}/message`, {
    method: 'POST',
    body: JSON.stringify({ type: 'session_message', message }),
  })
  
  // 3. 推进 StagePipeline 到"论证"
  // (StagePipeline 已有 useSessionStage hook，会自动检测)
}
```

### 4b. 画布缩放
- 用 CSS `transform: scale()` 包裹 `canvas-workspace` 区域
- Ctrl+滚轮 → 调整 scale (0.25 ~ 2.0)
- 工具栏加 `+` / `-` / `100%` / `Fit` 按钮
- 拖拽空白区域 → 平移视口（`translate`）

### 4c. AgentWindow 集成
- `summonDormAgent` 创建 AgentWindow 时传入 `seatColor`
- 在 App.tsx 中渲染 StatusFooter 和 SessionRecord

### 4d. 布局调整
- 左侧：DormSidebar（现有）
- 中间：canvas-workspace（StagePipeline + AgentWindow + StatusFooter）
- 右侧或底部：SessionRecord

---

## 参考文件

- Spec: `docs/phase55-final-spec.md`
- 现有 AgentWindow: `canvas/src/AgentWindow.tsx`（~180行）
- 现有 App.tsx: `canvas/src/App.tsx`（~700行）
- CSS: `canvas/src/App.css`（~1150行）

## 原则
- 不改后端
- 不改 xterm 创建/WebSocket 逻辑
- SessionRecord/StatusFooter 是纯展示组件，数据由 App.tsx 传入
- 内部区域的指令/交付/反馈数据暂时留空（后续由 session events 填充）

— Reasonix Leader，2026-06-02
