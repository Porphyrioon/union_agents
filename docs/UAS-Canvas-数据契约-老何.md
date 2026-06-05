# UAS Canvas 数据契约与安全脱敏边界
**作者：Hermes / 老何**
**日期：2026-06-04**
**版本：v1.0**

---

## 一、设计原则

1. **Canvas 不能靠抓日志作为主数据源**，必须消费结构化事件
2. **所有 secret-like 值必须后端先脱敏**，客户端再二次脱敏
3. **客户端永远不持有真实凭证**，只有脱敏后的展示值
4. **事件驱动**，不是轮询，Gateway 推结构化事件给 Canvas

---

## 二、UAS Canvas Event Schema

所有 Canvas 收到的事件都遵循这个统一 envelope：

```json
{
  "event_type": "agent.status | task.lifecycle | session.update | system.alert",
  "version": "1.0",
  "timestamp": "2026-06-05T03:00:00Z",
  "source": "gateway | orchestrator | agent:<id>",
  "payload": {
    //  event_type  specific fields
  },
  "trace_id": "uuid-for-correlation"
}
```

### 2.1 `agent.status` 事件

Agent 状态变更时推送：

```json
{
  "event_type": "agent.status",
  "payload": {
    "agent_id": "hermes-jd-ecs",
    "agent_type": "hermes | generic | claude_code",
    "status": "standby | active | blocked | offline",
    "current_task_id": "task-uuid | null",
    "current_task_title": "当前任务标题 | null",
    "capabilities": ["coding", "hermes"],
    "last_heartbeat": "2026-06-05T03:00:00Z",
    "resource_usage": {
      "cpu_pct": 12.5,
      "memory_mb": 256
    }
  }
}
```

### 2.2 `task.lifecycle` 事件

任务状态变更时推送：

```json
{
  "event_type": "task.lifecycle",
  "payload": {
    "task_id": "uuid",
    "title": "任务标题",
    "status": "queued | running | blocked | needs_review | done | failed",
    "assigned_agent": "agent-id | null",
    "lease_owner": "agent-id | null",
    "required_capabilities": ["claude_code"],
    "priority": 80,
    "created_at": "ISO timestamp",
    "updated_at": "ISO timestamp",
    "parent_task_id": "parent-uuid | null",
    "artifact_summary": "完成摘要 | null"
  }
}
```

### 2.3 `session.update` 事件

会话状态变更时推送：

```json
{
  "event_type": "session.update",
  "payload": {
    "session_id": "uuid",
    "status": "active | idle | closed",
    "agent_id": "assigned-agent",
    "task_id": "linked-task-uuid",
    "message_count": 42,
    "last_activity": "ISO timestamp"
  }
}
```

### 2.4 `system.alert` 事件

系统告警推送：

```json
{
  "event_type": "system.alert",
  "payload": {
    "level": "info | warning | critical",
    "title": "告警标题",
    "message": "详细描述",
    "source": "gateway | orchestrator | cost_guard",
    "action_required": true | false
  }
}
```

---

## 三、route_decision Schema

路由决策记录，所有任务分发都产生一条 route_decision：

```json
{
  "decision_id": "uuid",
  "timestamp": "ISO timestamp",
  "task_id": "task-uuid",
  "task_title": "任务标题",
  "required_capabilities": ["claude_code", "coding"],
  "candidates": [
    {
      "agent_id": "agent-uuid",
      "agent_name": "scc-jd-ecs",
      "capabilities": ["claude_code", "coding"],
      "match_score": 0.95,
      "available": true,
      "reason": "capabilities match, healthy"
    }
  ],
  "selected": {
    "agent_id": "agent-uuid",
    "agent_name": "scc-jd-ecs",
    "selection_reason": "best capability match"
  },
  "decision_time_ms": 12
}
```

---

## 四、safe reasoning_trace Schema

推理链安全脱敏版，用于 Canvas 展示 agent 思考过程（不暴露私密思维链）：

```json
{
  "trace_id": "uuid",
  "agent_id": "agent-uuid",
  "task_id": "task-uuid",
  "timestamp": "ISO timestamp",
  "steps": [
    {
      "step": 1,
      "action": "read_file | search | code_exec | delegate",
      "description": "读取任务书理解需求",
      "input_summary": "UAS-Canvas-Windows-Client-任务书.md",
      "output_summary": "理解了任务要求，需要输出6个文件",
      "status": "success | failed",
      "duration_ms": 1200
    }
  ],
  "total_duration_ms": 5000,
  "result": "success | partial | failed"
}
```

**安全规则：**
- 不记录 API key、token、Auth header
- 不展示原始思维链文本，只展示摘要描述
- 输入输出只保留摘要，不保留完整内容
- 敏感路径脱敏处理

---

## 五、Agent / Standby / Meeting / Task-Flow Endpoint 清单

### 5.1 Agent 相关 Endpoint
| Method | Path | 说明 |
|--------|------|------|
| GET | `/api/v1/agents` | 获取所有 agent 列表和状态 |
| GET | `/api/v1/agents/{agent_id}` | 获取单个 agent 详情 |
| GET | `/api/v1/agents/{agent_id}/tasks` | 获取该 agent 当前任务 |
| POST | `/api/v1/agents/{agent_id}/heartbeat` | agent 心跳上报 |
| WS | `/ws/agents/{agent_id}` | agent 状态实时推送 |

### 5.2 Standby 相关 Endpoint
| Method | Path | 说明 |
|--------|------|------|
| GET | `/api/v1/standby/pool` | 获取待命池所有 agent |
| POST | `/api/v1/standby/claim` | 从待命池领取任务 |
| POST | `/api/v1/standby/release` | 释放任务回待命池 |

### 5.3 Meeting（会话）相关 Endpoint
| Method | Path | 说明 |
|--------|------|------|
| GET | `/api/v1/sessions` | 获取活跃会话列表 |
| GET | `/api/v1/sessions/{session_id}` | 获取会话详情 |
| POST | `/api/v1/sessions` | 创建新会话 |
| POST | `/api/v1/sessions/{session_id}/close` | 关闭会话 |
| WS | `/ws/sessions/{session_id}` | 会话实时消息流 |

### 5.4 Task-Flow 相关 Endpoint
| Method | Path | 说明 |
|--------|------|------|
| GET | `/api/v1/tasks` | 获取任务列表（支持过滤） |
| GET | `/api/v1/tasks/{task_id}` | 获取任务详情 |
| POST | `/api/v1/tasks` | 创建新任务 |
| PATCH | `/api/v1/tasks/{task_id}` | 更新任务状态 |
| GET | `/api/v1/tasks/{task_id}/route-decision` | 获取任务路由决策记录 |
| GET | `/api/v1/tasks/{task_id}/trace` | 获取任务执行推理链摘要 |
| POST | `/api/v1/tasks/{task_id}/retry` | 重试失败任务 |

---

## 六、Secret Redaction Boundary

### 6.1 后端必须脱敏的字段
| 字段 | 脱敏规则 | 示例 |
|------|----------|------|
| API key | 只保留前6后4位，中间替换 | `sk-proj-***abcd` |
| Token | 只保留前6后4位 | `178056...1ffd` |
| Auth header | 完全移除 | `[REDACTED]` |
| Database password | 完全移除 | `[REDACTED]` |
| SSH key | 完全移除 | `[REDACTED]` |
| 内网 IP | 保留网段，替换最后一位 | `192.168.1.*` |
| 用户密码 | 完全移除 | `[REDACTED]` |

### 6.2 脱敏边界层次
```
[真实值] → Gateway 后端 → [一次脱敏] → 传输 → Canvas 客户端 → [二次脱敏展示]
```

**Gateway 一次脱敏（必须）：**
- 所有 API 请求/响应日志
- 推理链记录 reasoning_trace
- Agent 心跳数据
- 任务 artifact 内容

**Canvas 二次脱敏（防御性）：**
- 即使后端漏脱敏，客户端也要做二次过滤
- 使用正则匹配 secret pattern 再次替换
- 永远不把真实凭证显示在屏幕上

### 6.3 不进入 Canvas 的字段
以下字段**永远不传给 Canvas**：
- 完整 `.env` 内容
- 完整 config.yaml
- Agent 本地 credentials
- Database connection string
- OAuth refresh_token

---

## 七、安全约束总结

| 约束 | 说明 |
|------|------|
| Canvas 不持有真实凭证 | 只有脱敏后的展示值 |
| 后端先脱敏 | Gateway 传出的任何数据都必须先脱敏 |
| 推理链安全 | 不暴露原始私密思维链，只暴露摘要 |
| 事件驱动 | 消费结构化事件，不靠抓日志 |
| 最小权限 | Canvas 只能读，不能写凭证相关资源 |

---

**作者署名：** Hermes / 老何
