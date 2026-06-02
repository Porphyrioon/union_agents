# Handoff — Claude (Opus 4.8) · Phase 5.5 CSS + 集成测试

> 发往：Claude (CC)  
> 来自：Reasonix Leader  
> 日期：2026-06-02  
> 任务：CSS 样式补齐 + Gateway 集成验证 + Codex 代码审查

---

## 项目背景

后端链路全通（你之前修的 `agentTemplateId Optional` 已在 HEAD `58bb003`）。  
前端 Codex 正在实现 AgentWindow 席位面板、StatusFooter、SessionRecord、App.tsx 集成。  
你的任务：**CSS 样式 + 集成测试 + 代码审查**。

---

## Task 1: CSS 样式补齐

文件：`canvas/src/App.css`

Codex 会新增以下 HTML 结构和 class，你需要补齐 CSS：

### 1a. AgentWindow 新区样式

```css
/* 状态色条 */
.agent-window-status-strip {
  height: 3px;
  /* background 由 inline style 动态设置 */
}

/* 标题栏 Leader 徽章 */
.leader-badge {
  display: inline-block;
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 4px;
  background: #3b82f6;
  color: #fff;
  font-size: 9px;
  font-weight: 600;
  vertical-align: middle;
}

/* 可折叠区域容器 */
.agent-window-zone {
  border-top: 1px solid #1e293b;
}

/* 折叠按钮 */
.zone-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 5px 8px;
  border: none;
  background: #111827;
  color: #94a3b8;
  font-size: 11px;
  cursor: pointer;
}
.zone-toggle:hover { color: #e2e8f0; }

/* 区域内容 */
.zone-body {
  padding: 6px 10px;
  background: #0f172a;
  font-size: 11px;
  color: #cbd5e1;
  max-height: 80px;
  overflow-y: auto;
}
.zone-placeholder {
  color: #475569;
  font-style: italic;
}

/* Leader 专属区 */
.agent-window-leader-zones {
  border-top: 1px solid #1e293b;
  display: grid;
  gap: 4px;
  padding: 6px 8px;
  background: #0c1525;
}
.leader-zone {
  display: grid;
  grid-template-columns: 14px auto 1fr;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  color: #94a3b8;
}
.leader-zone-input,
.leader-zone-select {
  grid-column: 3;
  width: 100%;
  padding: 3px 6px;
  border: 1px solid #334155;
  border-radius: 4px;
  background: #0f172a;
  color: #e2e8f0;
  font-size: 10px;
  font-family: inherit;
  resize: vertical;
}
.leader-zone-select {
  cursor: pointer;
}

/* AgentWindow 布局调整 */
.agent-window {
  /* 从 grid-template-rows: 40px minmax(0, 1fr) 
     改为 flex column，让内部区域自然排布 */
  display: flex;
  flex-direction: column;
}
.agent-window-terminal {
  flex: 1;  /* xterm 占剩余空间 */
}
```

### 1b. StatusFooter 样式

```css
.status-footer {
  position: fixed;
  bottom: 0;
  left: 280px;  /* sidebar 宽度 */
  right: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 30px;
  padding: 4px 16px;
  background: #0f172a;
  border-top: 1px solid #1e293b;
  color: #94a3b8;
  font-size: 11px;
  cursor: pointer;
  user-select: none;
}
.status-footer:hover {
  color: #cbd5e1;
}
.status-footer-detail {
  display: none;
  position: absolute;
  bottom: 100%;
  left: 0;
  right: 0;
  padding: 12px 16px;
  background: #0f172a;
  border-top: 1px solid #1e293b;
}
.status-footer.expanded .status-footer-detail {
  display: block;
}
```

### 1c. SessionRecord 样式

```css
.session-record {
  width: 320px;
  height: 100%;
  overflow-y: auto;
  border-left: 1px solid #1e293b;
  background: #0f172a;
  padding: 12px;
}
.session-record h3 {
  color: #e2e8f0;
  font-size: 13px;
  margin: 0 0 10px;
}
.sr-event {
  display: grid;
  grid-template-columns: 50px 1fr;
  gap: 8px;
  padding: 4px 0;
  border-left: 2px solid #334155;
  padding-left: 10px;
  margin-bottom: 6px;
}
.sr-time {
  color: #64748b;
  font-size: 10px;
}
.sr-agent {
  color: #38bdf8;
  font-size: 10px;
}
.sr-content {
  color: #cbd5e1;
  font-size: 11px;
  grid-column: 2;
}
```

### 1d. Canvas 缩放

```css
.canvas-workspace {
  position: relative;
  flex: 1;
  overflow: hidden;
  background: #0c1525;
}
.canvas-workspace-inner {
  position: absolute;
  inset: 0;
  transform-origin: 0 0;
  /* transform: translate(...) scale(...) 由 JS 设置 */
}
.zoom-toolbar {
  position: absolute;
  top: 8px;
  right: 12px;
  z-index: 40;
  display: flex;
  gap: 4px;
}
.zoom-toolbar button {
  min-width: 32px;
  height: 28px;
  border: 1px solid #334155;
  border-radius: 5px;
  background: rgba(15, 23, 42, 0.9);
  color: #cbd5e1;
  font-size: 13px;
  cursor: pointer;
}
.zoom-toolbar button:hover {
  border-color: #64748b;
  color: #fff;
}
```

### 1e. 响应式
- 宽度 < 1100px 时，StatusFooter left 改为 0（sidebar 变为 overlay）
- SessionRecord 在小屏时放到底部而非右侧

### 验收
- AgentWindow 所有新区样式正确（色条、折叠区、Leader 区）
- StatusFooter 固定在底部
- SessionRecord 时间线可滚动
- 缩放按钮可见可点击
- 无样式冲突

---

## Task 2: Gateway 集成验证

### 2a. 启动 Gateway
```bash
cd D:\UnionAgents
python -m uvicorn streaming_gateway.main:app --host 0.0.0.0 --port 8001
```

### 2b. 验证端点
```bash
# 1. 健康检查
curl http://localhost:8001/health

# 2. 机器列表
curl http://localhost:8001/machines

# 3. 创建 session
curl -X POST http://localhost:8001/sessions \
  -H "Content-Type: application/json" \
  -d '{"agent_name":"test","agent_type":"generic"}'

# 4. 创建 participant（用返回的 session_id）
curl -X POST http://localhost:8001/sessions/{session_id}/participants \
  -H "Content-Type: application/json" \
  -d '{"machine_id":"local","agent_template_id":"reasonix-local","role":"leader","mode":"pty"}'

# 5. 事件查询
curl "http://localhost:8001/sessions/{session_id}/events?from_seq=0"
```

### 2c. WebSocket PTY 验证
用 wscat 或浏览器 console 连 `ws://localhost:8001/ws/pty/{agent_id}/{terminal_id}?session_id={session_id}`，确认能收到 stdout。

### 验收
- 所有 REST 端点返回 200/201
- PTY WS 连接成功并收到 stdout
- 机器列表包含 5 台静态机器 + 动态 launcher

---

## Task 3: Codex 代码审查

Codex 完成后，审查以下文件：
- `canvas/src/AgentWindow.tsx` — 确认 xterm 生命周期不被破坏
- `canvas/src/StatusFooter.tsx` — 确认 props 类型正确
- `canvas/src/SessionRecord.tsx` — 确认空态处理
- `canvas/src/App.tsx` — 确认 ChatInput 集成不回退现有功能

重点关注：
- TypeScript 类型安全
- React hooks 依赖数组
- WebSocket 清理（useEffect return）
- memory leak（EventSource、interval）
- 不引入新的 any 类型

---

## 参考文件
- Gateway: `streaming_gateway/main.py`
- CSS: `canvas/src/App.css`
- Spec: `docs/phase55-final-spec.md`

— Reasonix Leader，2026-06-02
