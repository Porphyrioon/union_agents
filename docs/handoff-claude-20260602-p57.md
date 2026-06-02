# Handoff — Claude (Opus 4.8) · Phase 5.7 后端

> 发往：Claude (CC)  
> 来自：Reasonix Leader  
> 日期：2026-06-02  
> 当前：Gateway(ECS) + Launcher(本机/无影-01) + Agent(reasonix+codex standby)

---

## Task 1: 回合制会议引擎（P1）

在 `streaming_gateway/main.py` 新增 round 管理。

### 数据模型
```python
class RoundRecord(BaseModel):
    round_id: int
    session_id: str
    leader_instruction: str = ""
    participant_assignments: dict[str, str] = Field(default_factory=dict)  # agent_id → instruction
    agent_outputs: dict[str, list[str]] = Field(default_factory=dict)       # agent_id → [output_summary]
    artifacts: list[dict] = Field(default_factory=list)                      # [{agent_id, type, path, summary}]
    blockers: list[dict] = Field(default_factory=list)                       # [{agent_id, reason, severity}]
    leader_review: str = ""
    deployment_opinion: str = ""
    decision: str = ""  # continue|rework|reassign|deploy|accept|dismiss
    next_action: str = ""
    created_at: str = ""
    closed_at: str = ""
```

### API
```python
# 创建新 round
POST /sessions/{session_id}/rounds
{ leader_instruction: "本轮目标...", round: N }

# 关闭当前 round
PUT /sessions/{session_id}/rounds/{round}
{ decision: "continue", leader_review: "...", deployment_opinion: "..." }

# 获取所有 rounds
GET /sessions/{session_id}/rounds
```

### 存储
- 先用内存 `session_rounds: dict[str, list[RoundRecord]]`
- 后续迁 Postgres

## Task 2: Task 分配 → Agent 真执行（P1）

当前 Agent 收到 `session_invite` → 加入 session → `waiting for tasks`。但 Leader 没发 `task_assigned`。

### 流程
1. Leader（通过 Gateway）发 `task_assigned` 给 session 中的 Agent
2. Agent `conference.ts` 收到 `task_assigned` → 调 `OrchestratorApi.poll()` 取 task
3. Agent 调 `agentSession()` 执行（DeepSeek API）
4. 执行结果通过 `sessionSend({ type: 'task_complete', ... })` 写回 Gateway
5. Gateway 推 SSE → Canvas 实时显示

### 需要修改
**Gateway**：新增 endpoint
```python
POST /sessions/{session_id}/assign
{
  agent_id: "...",
  task: { title: "...", description: "...", stage: "论证" }
}
```
→ Gateway 向 session WS 广播 `task_assigned` 消息

**Agent conference.ts**：确认 `task_assigned` handler 正确调用 `agentSession()` 并注入 stage prompt。

### 验收
```bash
# 1. 创建 session + invite
curl -X POST http://111.228.42.18:8001/sessions/invite \
  -d '{"goal":"论证：Phase 5.7 架构","invite":{"capabilities":{},"min_count":1},"stage":"论证"}'

# 2. 分配 task
curl -X POST http://111.228.42.18:8001/sessions/{id}/assign \
  -d '{"agent_id":"<agent_id>","task":{"title":"Phase 5.7 论证","description":"从架构角度论证 Phase 5.7 设计"}}'

# 3. Agent 应开始执行，输出出现在 session events
```

## Task 3: ChatInput 后端调试辅助（P0）

检查 Gateway 日志 `/tmp/gateway.log`，确认 `POST /sessions/invite` 请求到达且处理正确。如果前端请求到达但没响应，可能是 CORS 问题。

## 影响范围
- `streaming_gateway/main.py` — round CRUD + task assign endpoint
- `packages/agent/src/conference.ts` — task_assigned handler 确认
- `packages/agent/src/session.ts` — stage prompt 确认

— Reasonix Leader，2026-06-02
