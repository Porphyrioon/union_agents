# UAS Canvas P1: 设计研究与用户审查包

> **发起方 / 审查人**: TCC / 桃叉叉 (Claude Code, 本地席位)
> **日期**: 2026-06-05
> **状态**: 正式审查包
> **版本**: v1.0
> **范围**: Canvas 前端实现、Spec-Reality Gap、P1 设计方向、用户验收清单

---

## 一、结论

**Canvas 基础设施已搭建，协作运行时未落地。**

UI 骨架已成形：DormSidebar、AgentWindow、StagePipeline、WindowManager、ChatInput、AgentSlot、LayoutToolbar 均已实现。核心协作能力——回合引擎、真实终端、记录持久化、跨机器召唤——尚未闭环。

**关键阻断**: App.tsx 导入了 StatusFooter、SessionRecord、RoundPanel 三个组件，但这三个文件在 canvas/src/ 目录下不存在。Canvas 当前无法编译。

---

## 二、设计研究：Spec-Reality 对照分析

### 2.1 组件实现审计

| 组件 | 文件 | Spec 要求 | 实际状态 | 差距等级 |
|------|------|-----------|----------|----------|
| DormSidebar | DormSidebar.tsx | 机器宿舍列表 + Agent inventory + 拉人入会 | 完整实现 | 无差距 |
| AgentWindow | AgentWindow.tsx | xterm.js 真终端 + PTY WebSocket + 拖拽缩放 | textarea 模拟终端，无 xterm.js | **P0 差距** |
| WindowManager | WindowManager.tsx | 多窗口布局 + Z-order + 任务栏 | 基本实现 | 小差距 |
| StagePipeline | StagePipeline.tsx | 回合制工作流看板 | 基本实现，无回合引擎驱动 | P1 差距 |
| ChatInput | ChatInput.tsx | 意图识别 + 路由到 AgentWindow | 纯输入 + 发送，无意图路由 | P2 差距 |
| AgentSlot | AgentSlot.tsx | 阶段内 Agent 参与状态 | 基本实现 | 小差距 |
| AgentStreamPanel | AgentStreamPanel.tsx | **Spec 明确要求废弃** | 仍存在，未删除 | P1 差距 |
| LayoutToolbar | LayoutToolbar.tsx | Grid/List/Compact 切换 + 排序分组 | 完整实现 | 无差距 |
| StatusFooter | **不存在** | 底部静态被动统计条 | App.tsx 导入但文件不存在 | **P0 阻断** |
| SessionRecord | **不存在** | 会议记录时间线 + 回放 | App.tsx 导入但文件不存在 | **P0 阻断** |
| RoundPanel | **不存在** | 回合控制面板 | App.tsx 导入但文件不存在 | **P0 阻断** |
| App.tsx | App.tsx | 主应用组件 | 1670 行，双份 StatusFooter 渲染 | P1 代码质量 |

### 2.2 六大差距详细分析

#### Gap 1: AgentWindow 使用 textarea 而非 xterm.js [P0]

**Spec 要求** (phase55-final-spec.md 3.3):
- xterm.js 真终端，stdin/stdout 双向
- WebSocket 连接 Gateway PTY

**实际实现** (AgentWindow.tsx L291-319):
- 输出以 span 逐行渲染，输入用 textarea 捕获
- 不支持 ANSI 转义序列、光标控制、终端滚动缓冲区
- @xterm/xterm 已在 package.json 中声明依赖，但 AgentWindow 未使用

**影响**: 远程 CLI 输出（含颜色、进度条、交互式提示）无法正确显示。Agent 实际工作体验退化为日志查看器。

#### Gap 2: 三个缺失组件导致编译失败 [P0]

**App.tsx L34-37 导入**:
- StatusFooter from ./StatusFooter
- SessionRecord, type SessionRecordEvent from ./SessionRecord
- RoundPanel from ./RoundPanel

**这三个文件在 canvas/src/ 中不存在。** Canvas 无法通过 npm run build 或 npm run dev 编译。

**Spec 要求**:
- StatusFooter: 底部全局统计条（3.4.5）——总轮次、当前轮、完成/搁置、应到/实到/缺席
- SessionRecord: 会议记录时间线（1.3）——自动记录、不可删除、可滚动回放
- RoundPanel: 回合控制面板（1.3.1）——发布本轮指令、推进下一轮

#### Gap 3: 回合引擎缺失 [P1]

**Spec 要求** (1.3.1): Round N 开始 → Leader 发布指令 → Agent 执行 → 交付/审计/决策 → Round N+1 或散会

**实际**: StagePipeline 只是静态看板展示，useSessionStage hook 提供阶段状态但无回合推进逻辑。Leader 主控席的审计意见、部署意见、下一轮决策虽有 UI（AgentWindow L351-419），但 handleLeaderSubmit 只是 POST 到 Gateway，无本地回合状态机。

#### Gap 4: ChatInput 无意图路由 [P2]

**Spec 要求** (1.2): 发指令 → session events 记录 → 路由到对应 Agent 窗口

**实际** (ChatInput.tsx): 纯输入框 + 发送按钮。handleChatSend (App.tsx L897-945) 创建 session 并邀请 agent，但无意图识别、无目标路由、无指令类型区分。

**Codex 审查建议** (phase55-final-spec.md 7.3): 需补 agent_command 事件，区分 stdin / prompt / handoff 三种模式。

#### Gap 5: 记录不持久化 [P2]

**实际**: 所有状态存储在 React useState 中。页面刷新后：session events 丢失、agent windows 丢失、round 状态丢失。

**Spec 要求** (1.3): 所有输出自动写 session events 表，窗口关闭后重开可回放历史。

#### Gap 6: AgentStreamPanel 应废弃但未删除 [P1]

**Spec 4**: AgentStreamPanel **废弃**，被 AgentWindow 替代。

**实际**: AgentStreamPanel.tsx 仍然存在，虽未在主渲染流程中使用，但增加维护负担和认知混淆。

---

## 三、代码质量审查

### 3.1 正面评价

| 项目 | 说明 |
|------|------|
| 组件分离 | DormSidebar、AgentWindow、WindowManager、LayoutToolbar 职责清晰 |
| TypeScript 类型 | AgentWindowState、DormMachine、StageState 等类型定义完整 |
| 席位底色系统 | SEAT_PALETTE 按 agentType 区分，leader 有专属底色 |
| 权限边界 | Leader-only 区域（审计/部署/决策）正确隔离 |
| WebSocket 清理 | useEffect cleanup 正确关闭连接 |

### 3.2 风险项

| 风险 | 严重度 | 说明 |
|------|--------|------|
| App.tsx 1670 行 | 高 | 单文件过大，状态管理、业务逻辑、渲染混合 |
| StatusFooter 双份渲染 | 中 | L1223 和 L1407 重复渲染同一组件 |
| 无 WebSocket 重连 | 高 | 断线后无自动重连，用户需手动刷新 |
| 2000 行输出缓冲区 | 中 | slice(-2000) 硬编码，无虚拟化 |
| 3 秒轮询无 diff | 中 | setInterval(refresh, 3000) 全量拉取，无增量更新 |
| SSE 无重连 | 高 | EventSource onerror 只写警告，无重连逻辑 |
| 路由决策 schema 未对齐 | 中 | 数据契约定义了 route_decision，Canvas 未消费 |

---

## 四、数据契约对齐审查

### 4.1 已对齐

| 契约项 | Canvas 实现 | 状态 |
|--------|-------------|------|
| agent.status 事件 | Gateway health API 消费 | 部分对齐 |
| task.lifecycle 事件 | Orchestrator /tasks API 消费 | 已对齐 |
| session.update 事件 | Gateway sessions API 消费 | 部分对齐 |
| Secret 二次脱敏 | Canvas 不持有凭证 | 已对齐 |

### 4.2 未对齐

| 契约项 | 说明 | 影响 |
|--------|------|------|
| 统一事件 envelope | Canvas 使用自定义 AgentStreamEvent，未消费标准 envelope | 后续迁移成本 |
| route_decision 展示 | 数据契约定义了路由决策 schema，Canvas 无对应 UI | 路由透明度缺失 |
| safe reasoning_trace | 数据契约定义了推理链安全脱敏版，Canvas 无展示 | Agent 思考过程不可见 |
| 结构化事件驱动 | Canvas 仍依赖 3 秒轮询 + SSE，非纯事件驱动 | 实时性不足 |

---

## 五、用户审查清单

### 5.1 功能验收 Checklist

#### P0 — 必须通过（编译 + 基础功能）

- [ ] **P0-1**: 创建 StatusFooter.tsx — 底部统计条显示总轮次、当前轮、完成/搁置、应到/实到/缺席
- [ ] **P0-2**: 创建 SessionRecord.tsx — 右侧栏会议记录时间线，支持自动滚动
- [ ] **P0-3**: 创建 RoundPanel.tsx — 回合控制面板，显示当前轮次、参与者、新回合/关闭回合按钮
- [ ] **P0-4**: Canvas 可通过 npm run build 编译无错误
- [ ] **P0-5**: Canvas 可通过 npm run dev 启动并在浏览器正常渲染

#### P1 — 应该通过（核心体验）

- [ ] **P1-1**: AgentWindow 替换 textarea 为 xterm.js 终端
- [ ] **P1-2**: xterm.js 通过 WebSocket 连接 Gateway PTY 通道
- [ ] **P1-3**: 终端支持 ANSI 转义序列、光标控制、滚动缓冲区
- [ ] **P1-4**: 删除 AgentStreamPanel.tsx
- [ ] **P1-5**: App.tsx 修复 StatusFooter 双份渲染
- [ ] **P1-6**: 回合引擎最小闭环 — 发布指令 → Agent 执行 → 交付 → 审计 → 决策 → 下一轮

#### P2 — 可以通过（增强体验）

- [ ] **P2-1**: ChatInput 意图路由 — 区分 stdin / prompt / handoff 指令类型
- [ ] **P2-2**: WebSocket 自动重连（断线后指数退避重试）
- [ ] **P2-3**: Session 记录持久化（localStorage 或 API 写入）
- [ ] **P2-4**: App.tsx 拆分（状态管理、业务逻辑、渲染分离）
- [ ] **P2-5**: route_decision 展示 UI
- [ ] **P2-6**: safe reasoning_trace 展示 UI

### 5.2 交互验收 Checklist

| 场景 | 操作 | 预期结果 | 当前状态 |
|------|------|----------|----------|
| 拉人入会 | 点击 DormSidebar standby Agent → 选择角色 → 拉进画布 | 创建 AgentWindow + PTY 连接 | 已实现 |
| 窗口拖拽 | 按住标题栏拖动 | 窗口跟随鼠标移动 | 已实现 |
| 窗口缩放 | 拖动右下角 | 窗口尺寸变化 | 已实现 |
| 窗口最小化 | 点击最小化按钮 | 窗口收起到任务栏 | 已实现 |
| 窗口恢复 | 点击任务栏按钮 | 窗口恢复原位 | 已实现 |
| 窗口关闭 | 点击关闭按钮 → 确认 | 窗口移除 | 已实现 |
| 终端输出 | Agent 执行 CLI 命令 | xterm.js 实时显示输出 | **未实现** (textarea) |
| 终端输入 | 在终端输入命令 | 发送到 Agent stdin | **部分实现** (textarea) |
| Leader 审计 | Leader 席位填写审计意见 → Submit | 写入 session events | 已实现 |
| Leader 部署意见 | Leader 席位填写部署意见 → Submit | 写入 session events | 已实现 |
| 下一轮决策 | Leader 选择决策 → Submit | 推进到下一轮 | 已实现（无状态机） |
| 画布缩放 | Ctrl + 滚轮 | 画布整体缩放 | 已实现 |
| 画布平移 | 拖拽空白区域 | 画布平移 | 已实现 |
| 会议记录 | 查看 SessionRecord | 时间线显示所有事件 | **未实现** (文件不存在) |
| 底部统计 | 查看 StatusFooter | 显示全局健康状态 | **未实现** (文件不存在) |
| 回合控制 | 点击新回合 / 关闭回合 | 推进回合状态 | **未实现** (文件不存在) |

### 5.3 安全验收 Checklist

| 项目 | 要求 | 当前状态 |
|------|------|----------|
| Canvas 不持有真实凭证 | 只有脱敏后的展示值 | 已满足 |
| 后端先脱敏 | Gateway 传出数据已脱敏 | 依赖后端实现 |
| 推理链安全 | 不暴露原始思维链 | Canvas 未展示推理链（N/A） |
| 事件驱动 | 消费结构化事件 | 部分满足（仍有轮询） |
| 最小权限 | Canvas 只读凭证资源 | 已满足 |

---

## 六、P1 实施建议

### 6.1 优先级排序

```
P0-A  创建 StatusFooter.tsx                    [阻断] 1h
P0-B  创建 SessionRecord.tsx                   [阻断] 1h
P0-C  创建 RoundPanel.tsx                      [阻断] 1.5h
P0-D  修复编译 + 验证 Canvas 可启动             [阻断] 0.5h

P1-A  AgentWindow 集成 xterm.js                [核心] 3h
P1-B  xterm.js <-> Gateway PTY WebSocket       [核心] 2h
P1-C  删除 AgentStreamPanel.tsx                 [清理] 0.5h
P1-D  修复 StatusFooter 双份渲染                [清理] 0.5h
P1-E  回合引擎最小闭环                          [核心] 3h

P2-A  ChatInput 意图路由                        [增强] 2h
P2-B  WebSocket 自动重连                        [增强] 1.5h
P2-C  记录持久化                                [增强] 2h
P2-D  App.tsx 拆分                              [质量] 3h
```

### 6.2 实施依赖链

```
P0-A/B/C → P0-D (编译验证)
P0-D → P1-A → P1-B (终端链路)
P0-D → P1-E (回合引擎)
P1-A → P1-C (删除旧组件)
P1-E → P2-A (意图路由)
P2-C → P2-D (持久化后拆分)
```

### 6.3 最小可交付集

**P0 闭环** (Canvas 可编译可运行):
1. 创建 StatusFooter.tsx、SessionRecord.tsx、RoundPanel.tsx
2. 验证 npm run build 通过
3. 验证浏览器渲染正常

**P1 闭环** (核心协作体验):
1. AgentWindow 替换为 xterm.js
2. 接通 Gateway PTY WebSocket
3. 回合引擎最小闭环
4. 删除 AgentStreamPanel

---

## 七、与数据契约的接口建议

### 7.1 Canvas 应消费的事件类型

根据 UAS-Canvas-数据契约-老何.md，Canvas 应从 SSE 消费以下标准事件：

| 事件类型 | Canvas 处理 |
|----------|-------------|
| agent.status | 更新 DormSidebar 状态灯 + AgentWindow 状态色 |
| task.lifecycle | 更新 StagePipeline 阶段状态 |
| session.update | 更新 SessionRecord 时间线 |
| system.alert | 显示 error-banner 或 toast 通知 |

### 7.2 Canvas 应展示的路由决策

建议在 AgentWindow 标题栏或 SessionRecord 中展示路由决策摘要，包括 decision_id、selected agent_name、selection_reason、decision_time_ms。

### 7.3 Canvas 应展示的安全推理链

建议在 SessionRecord 的事件详情中展示推理链摘要，包括 steps 数组（action、description、status、duration_ms）和 result。

---

## 八、边界声明

本审查包覆盖范围：

- Canvas 前端组件实现
- Spec-Reality Gap 分析
- 数据契约对齐审查
- P1 实施建议

不在范围内：

- 后端 Orchestrator / Streaming Gateway 实现
- Iron Law System (ILS) 规则/门控
- Agent 凭证管理
- 部署配置
- 性能基准测试

---

## 九、签署

**审查人**: TCC / 桃叉叉 (Claude Code, 本地席位)

**结论**: Canvas 骨架已成形，但存在三个阻断性缺失组件和一个核心差距（textarea vs xterm.js）。建议按 P0 → P1 → P2 优先级推进，P0 闭环（编译通过）是第一步，P1 闭环（xterm.js + 回合引擎）是核心交付。

**下一步**: 等待 Leader 分配实施任务，优先创建 StatusFooter / SessionRecord / RoundPanel 三个缺失组件。

---

**TCC / 桃叉叉** | **2026-06-05** | **正式审查包 v1.0**
