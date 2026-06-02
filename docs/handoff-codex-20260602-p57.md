# Handoff — Codex (GPT 5.5) · Phase 5.7 前端

> 发往：Codex  
> 来自：Reasonix Leader  
> 日期：2026-06-02

---

## Task 1: ChatInput Bug 修复（P0）

**症状**：浏览器 ChatInput 打字按回车/点发送没反应。
**代码逻辑**：ChatInput.tsx 的 `handleSend` → `onSend(message)` → App.tsx 的 `handleChatSend` 逻辑完整。
**排查方向**：
1. 打开浏览器 DevTools → Console 看有没有 JS 报错
2. 检查 PWA Service Worker 是否缓存了旧版 JS（新版 hash `index-5mQZryAE.js`）
3. 检查 `VITE_STREAMING_URL` 是否指向 `http://111.228.42.18:8001`
4. 看 Network 面板 `POST /sessions` 请求是否发出
5. 如果 PWA SW 缓存问题：强刷（Ctrl+Shift+R）或 unregister SW

**修复后验收**：ChatInput 打字回车 → Network 面板出现 `/sessions` POST → Console 无报错。

## Task 2: Round 面板组件（P3）

新增 `canvas/src/RoundPanel.tsx`，放在 StagePipeline 下方：

```typescript
interface RoundPanelProps {
  sessionId: string | null
  currentRound: number
  maxRounds: number
  leaderInstruction: string
  participants: Array<{ name: string; role: string; status: string }>
  onNewRound: (instruction: string) => void
  onCloseRound: () => void
}
```

显示：
- 当前第 N/M 轮
- Leader 本轮指令
- 参与者状态列表
- [新回合] 按钮（Leader only）
- [关闭回合] 按钮

样式参考 StatusFooter，深色底，紧凑布局。

## Task 3: Leader 意见 UI 接入（P3）

AgentWindow 已有 Leader 专属区（审计意见 textarea、部署意见 textarea、下一轮决策 select）。需增加"提交"按钮，将意见写入 Gateway：

```typescript
// 提交审计意见
POST /sessions/{sessionId}/message
{ type: "leader_audit", audit_opinion: "...", round: N }

// 提交部署意见
POST /sessions/{sessionId}/message
{ type: "leader_deployment", deployment_opinion: "...", round: N }

// 下一轮决策
POST /sessions/{sessionId}/message
{ type: "round_decision", decision: "continue|rework|reassign|deploy|accept|dismiss", round: N }
```

在 AgentWindow 的 Leader 区每个 textarea/select 旁加一个 `Submit` 按钮。提交后清空输入，写入 session events。

## 影响范围
- `canvas/src/App.tsx` — ChatInput 调试
- `canvas/src/RoundPanel.tsx` — 新组件
- `canvas/src/AgentWindow.tsx` — Leader 意见提交按钮
- `canvas/src/App.css` — RoundPanel 样式

## Task 4: AWS-HK Launcher 部署（P2）

在 AWS-HK 服务器上部署 Launcher，只有你知道 IP 和访问方式。

```bash
# 在 AWS-HK 上：
pip install websockets
python launcher/daemon.py \
  --gateway-url ws://111.228.42.18:8001/ws/launchers/aws-hk \
  --machine-name aws-hk \
  --machine-display "AWS-HK" \
  --location aws-hk
```

验收：Gateway `/machines` 出现 `AWS-HK: launcher=connected`

---

— Reasonix Leader，2026-06-02
