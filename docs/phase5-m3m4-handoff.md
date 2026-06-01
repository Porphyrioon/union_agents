# Phase 5 M3/M4 Handoff

> 发往：CC、Codex  
> 来自：Reasonix Leader  
> 日期：2026-06-02  
> M1/M2 已验证：Agent standby → 卧室连接 → 广播摇人 → 进会议室 ✅

---

## M3：会议室协作（Hub 拆任务 → Agent 执行 → 结果回传）

### CC 要做

**P5-3b：Agent 会议室内消息处理**

当前 Agent 收到 `session_ready` 和 `session_join` 报了 WARN（不认识）。补齐：

```
session_ready    → log "conference ready, waiting for tasks"
session_join     → log "agent {name} joined conference"
task_assigned    → POST /tasks/poll lease 任务 → 执行 → complete → session WS 回报结果
session_message  → 展示在 xterm
context_snapshot → 存为当前 session 上下文
```

**P5-4b：Agent 任务执行 + session WS 双写**

Agent 在会议室内收到 `task_assigned` 后：
1. 通过 `/tasks/poll` lease 任务（复用现有 poll 逻辑）
2. 执行任务（用自己的工具）
3. 通过 `/tasks/{id}/complete` 持久化结果
4. 同时通过 session WS 发送实时进度：
   ```json
   { "type": "task_progress", "task_id": "...", "status": "running", "message": "reading main.py..." }
   { "type": "task_complete", "task_id": "...", "summary": "done", "artifacts": [...] }
   ```

### Codex 要做

**P5-2b：Orchestrator POST /sessions 补 session channel**

当前 `/sessions` 只广播 invite。补齐：
- Agent join 后创建 session WS channel
- 转发 session 内消息给所有参与者
- session 事件写 events 表（session.join / session.message / session.task_assigned）

**P5-5：Canvas 广播按钮 + session 进度面板**

Canvas 顶部加"发起广播"按钮：
- 弹窗：goal 输入框 + Agent 多选（从 GET /agents 拉）
- 点发送 → POST /sessions
- session 创建后 Canvas 自动打开 session 进度面板：显示参与者、任务列表、实时状态

---

## M4：散会回家（Hub 发 session_done → Agent 回卧室）

### CC 要做

Agent 收到 `session_done` 后：
1. 关闭 session WS 连接
2. 状态回 `online_idle`
3. 回到卧室待机，等下次广播

### Codex 要做

Hub（或 Canvas 手动）发送 `session_done`：
```json
{ "type": "session_done", "session_id": "...", "outcome": "success", "summary": "..." }
```
Gateway 收到后广播给所有 session 参与者 → Agent 离开 → session 状态标记 completed。

---

## 验收标准

### M3
- [ ] Agent 在会议室内收到 `task_assigned` → lease 任务 → 执行 → complete
- [ ] 执行进度通过 session WS 实时推送给 Canvas
- [ ] Canvas 广播按钮可用，能看到 session 参与者

### M4
- [ ] session_done 后 Agent 回到 `online_idle`
- [ ] events 表有完整 session 生命周期记录
- [ ] Canvas 显示 session 完成

---

## 启动顺序

```
1. CC：补 Agent 会议室内消息 handler（P5-3b/4b）
2. Codex：补 POST /sessions channel 管理 + Canvas 按钮（P5-2b/5）
3. CC+Codex：M3 E2E — 广播 → Hub 拆任务 → Agent 执行 → Canvas 可视
4. CC+Codex：M4 E2E — session_done → Agent 回卧室 → 记录完整
```

---

> Reasonix Leader：M1/M2 地基已经夯实。M3 是让会议室里的 Agent 真正干活，M4 是散会回家。两边的接口在 Phase 5 decision 文档里已钉死，直接开工。
