# Handoff: X1 — Phase 3b OB 不可逆确认卡片

## 1. 背景

Looper Gate 后端(Z1 并行在做,`docs/handoff-z1-phase3a-gate-execution-loop-20260702.md` in union_agents 仓)会在不可逆步骤被机械拦截时，写一条 `events` 表记录并广播到 Gateway，事件类型 `"task:gate_blocked"`，payload 结构：

```json
{
  "step_id": "...",
  "step_name": "...",
  "check_cmd": "...",
  "exit_code": 1,
  "stdout": "...",
  "stderr": "...",
  "mechanical_worse": 2,
  "risk_desc": "不可逆步骤，连续失败 2 次，已拦截"
}
```

Phase 3b 是 OB 侧接住这条事件、渲染成可交互的确认卡片、把用户的确认/拒绝回传给后端。C1 审查代码后确认：`chat.js` 里已有的 SSE workflow-listener 骨架可以直接复用，不用新建通信面。

## 2. 现状（C1 审查结论，直接采信，不用重新调研）

- `chat.js:127-139 normalizeEscortWorkflow()` + `chat.js:141-166 routeChatStreamEvent()` 是通用的 `{kind, data}` 信封分发层，支撑 `message`/`status`/`workflow` 等多种 kind，Phase 3b 的事件走同一条路，不是新协议。
- `chat.js:820 handleWorkflowEvent(data)` 目前只认 `data.type === "ironlaw_escort"`（护航文案），调 `addWorkflowLine()` 追加一行只读文本。Phase 3b 需要在这里加一个新分支：`data.type === "gate_blocked"`。
- OB 目前**没有任何确认卡片组件**、**没有 confirm/reject 按钮**、**没有向后端发确认动作的代码**。`chat.js:582-589 updateEvidenceBay()` 那个 4 字段侧栏是消息送达回执（EVENT/ROUTE/LINK/DELIVERED），跟这里的门禁确认是两回事，不要混用/复用那个组件。
- 确认动作要调的后端接口是已经存在、能用的 `POST /tasks/{taskID}/confirm`（Phase 1 交付，Z1 这轮不改它）。目前仓里没有任何前端代码调用过这个接口——这个 fetch 调用是全新的。

## 3. 范围

### 3.1 `handleWorkflowEvent` 新分支（`chat.js:820` 附近）

```js
if (data.type === "gate_blocked") {
  renderGateConfirmCard(data.task_id, data.escort ?? data); // 具体字段名以 Z1 实际广播 payload 为准，联调时对齐
  return;
}
```

### 3.2 新组件 `renderGateConfirmCard(taskId, payload)`

渲染一张卡片（不是 `addWorkflowLine` 那种单行文本），至少包含：

- 步骤名 / 风险描述（`step_name` / `risk_desc`）
- 证据摘要：`check_cmd` + `exit_code` + `stdout`/`stderr`（长文本可折叠，不要整段铺开吃掉聊天区）
- 两个按钮：**确认放行** / **拒绝**（拒绝先只做前端状态标记 + 提示，后端目前没有 reject 接口，不要凭空调一个不存在的 endpoint）

### 3.3 确认动作

按钮点击 → `fetch(\`\${API_BASE}/tasks/\${taskId}/confirm\`, {method:'POST', ...})`，参照仓内其他现有 fetch 调用的 base-url/错误处理写法（不要新起一套请求封装）。成功后卡片状态切换为"已确认，继续执行中"，不要销毁卡片（审计可追溯——用户应该能在聊天记录里回看这条卡片曾经发生过什么）。

### 3.4 人工接管入口

在 OB 界面（具体位置——沿用现有 command-island/侧栏风格，不要新开一个游离的面板）加一个常驻入口，点击后展示"当前所有处于 `gate_blocked` 状态、尚未确认的任务"列表。数据来源：Z1 那边如果没有现成的"查所有阻塞中任务"接口，先用轮询 `GET /tasks/{taskID}` 或已有的 `/tasks/stats`（联调时和 Z1 确认，不要假设一个不存在的字段）。

## 4. 明确不做

- 不做 reject 的后端调用（后端没有对应接口，前端点了拒绝只做本地状态标记）。
- 不改 `updateEvidenceBay`/回执侧栏——两个是不同语义，不要合并。
- 不引入 React 或任何新前端框架——继续原生 JS，和 M1/escort-live-integration 保持同一套写法。

## 5. 联调依赖

Z1 的 `task:gate_blocked` 广播 payload 字段名以其实际交付为准，若和本文档 §1 假设的字段不一致，以联调时的真实 SSE 抓包为准调整解析代码（这点是 X1 上一轮 escort-live-integration 已经验证过的联调方式：先用临时 Go 测试脚本发一条真实事件，`node --input-type=module` 解析确认字段路径，再改前端代码）。

## 6. 交付后

二审仍是 C1，会用 headless Chrome CDP 读 DOM 验证卡片真的渲染出来、按钮真的能点、确认后状态真的变化，不接受"代码看起来对"当验收证据。
