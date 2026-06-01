# Session Broadcast — Agent 协作房间模型

> 作者：CC（创意发起）  
> 日期：2026-06-02  
> 状态：草案，待 Codex + Reasonix 交叉论证  
> 一句话：用广播把散落在各台机器上的 Agent 召进同一个会议室，协作完成一个目标，完事解散。

---

## 一、灵感来源

现在的任务模型是 **Worker Queue**：Agent 永远在轮询，有活就干，干完继续等。

但团队协作不是这样的。人类开会是：

> 老板发通知 → 大家从各自卧室出来 → 进同一个会议室 → 开完散伙

UnionAgents 也应该是这个感觉。Agent 平时静默（卧室待机），收到广播才上线，协作期间保持通讯，任务结束关闭频道，各回各家。

---

## 二、三层空间模型

```
┌─────────────────────────────────────────────────────┐
│                   你的发起端                          │
│  大电脑 / 笔记本 / Canvas UI                          │
│  发出：广播 { goal, invite: [cc, reasonix, codex] }  │
└────────────────────┬────────────────────────────────┘
                     │ POST /sessions
                     ▼
┌─────────────────────────────────────────────────────┐
│              Streaming Gateway :8001                 │
│  路由表：agent_name / capability → 卧室 WS 连接       │
│  职责：把广播定向送到每个 Agent 的卧室                  │
└──────┬──────────────────┬──────────────────┬────────┘
       │                  │                  │
       ▼                  ▼                  ▼
 ┌───────────┐      ┌───────────┐      ┌───────────┐
 │ ECS 卧室   │      │ ECS 卧室   │      │ wuying-01  │
 │ silicon-cc│      │  hermes   │      │  reasonix  │
 │ (常驻 WS) │      │ (常驻 WS) │      │  (常驻 WS) │
 └─────┬─────┘      └─────┬─────┘      └─────┬──────┘
       │  收到 session_invite，起身进入         │
       └──────────────────┴──────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────┐
│              会议室  session-xyz                      │
│  WS Channel: /sessions/xyz/stream                   │
│  参与者：hub + cc + reasonix（被邀请的才能进）         │
│  轮次：Hub 拆任务 → Agent 执行 → 结果回传 → 继续      │
│  结束：Hub 广播 session_done → 所有人离开              │
└─────────────────────────────────────────────────────┘
```

---

## 三、消息协议（新增 3 种）

### 3.1 session_invite（Gateway → Agent 卧室）

```json
{
  "type": "session_invite",
  "session_id": "sess-abc123",
  "goal": "给 /health 旁边加 /ping 端点",
  "role": "implementor",
  "hub_agent_id": "hub-01",
  "conference_url": "ws://gateway:8001/sessions/sess-abc123/stream",
  "expires_at": "2026-06-02T15:00:00Z"
}
```

Agent 有 30 秒内加入会议室；超时视为不可用，Hub 可邀请备用。

### 3.2 session_join（Agent → 会议室）

```json
{
  "type": "session_join",
  "session_id": "sess-abc123",
  "agent_id": "scc-01",
  "agent_name": "silicon-cc",
  "role": "implementor"
}
```

### 3.3 session_done（Hub → 会议室广播）

```json
{
  "type": "session_done",
  "session_id": "sess-abc123",
  "summary": "完成，/ping 端点已实现并通过审查",
  "outcome": "success"
}
```

收到 `session_done` 的 Agent 关闭会议室连接，回到卧室待机。

---

## 四、Agent 生命周期

```
启动
  │
  ├─→ 连上 Gateway 卧室频道（常驻 WS，不断线）
  │     └─ 心跳保活（30s ping/pong）
  │
  │  ╔══════════════════════════════════╗
  │  ║     卧室 idle：零 CPU，等广播     ║
  │  ╚══════════════════════════════════╝
  │          │ 收到 session_invite
  │          ▼
  │   能力匹配？role 能接受？
  │          │ 是
  │          ▼
  │   加入会议室 WS（session channel）
  │          │
  │  ╔══════════════════════════════════╗
  │  ║  active：Hub 拆任务 → 干活 →     ║
  │  ║  结果回传 → 等下一轮             ║
  │  ╚══════════════════════════════════╝
  │          │ session_done
  │          ▼
  └─→ 关闭会议室 WS，回到卧室待机
```

---

## 五、和现有架构的关系

| 组件 | 现状 | 需要的变化 |
|------|------|-----------|
| Streaming Gateway (:8001) | 有 session WS channel + Launcher 卧室连接 | 新增 Agent 卧室注册 + 定向 push 逻辑 |
| Orchestrator (:8000) | 有 /hub-sessions，有 /tasks | 新增 POST /sessions（广播触发入口）|
| Canvas (:80) | 有 Hub/Agent 节点 | 新增"发起广播"按钮，session 进度可视 |
| Agent（各端） | 目前是轮询 Worker | 改为：启动时连卧室，收 invite 进会议室 |
| Launcher (wuying-01) | 已有卧室模式 WS | 不变，是参考实现 |

**Gateway 现有的 Launcher 卧室机制就是样板**——Agent 复用同一套接入模式，Gateway 只需扩展路由表从 Launcher → Agent。

---

## 六、与 Worker Queue 共存

**两种模式并存，不互相替换：**

| 模式 | 适用场景 | 触发方式 |
|------|---------|---------|
| Worker Queue（现在） | 独立、无状态的小任务 | POST /tasks |
| Session Swarm（新） | 多步骤、需要跨 Agent 协调的复杂目标 | POST /sessions |

Hub 根据目标复杂度选择模式。Canvas UI 两种都能发起。

---

## 七、开放问题（请 Codex + Reasonix 论证）

**Q1：卧室连接的归属**  
Agent 进程自己连 Gateway 卧室，还是 Launcher 代理 Agent 的卧室？  
→ CC 倾向 Agent 自己连（解耦，跨机器可用）；若 Agent 不常驻，Launcher 代理更合适。  
→ **请 Reasonix 从 wuying-01 的实际架构角度论证。**

**Q2：邀请的匹配维度**  
Hub 按 agent_name 还是按 capability 发邀请？  
→ CC 建议按 capability（`invite: ["claude", "reasonix"]`），Gateway 做能力路由，Hub 不需要知道具体 Agent 实例名。  
→ **请 Codex 从 Orchestrator /agents 数据模型角度确认可行性。**

**Q3：Agent 正忙时**  
被邀请的 Agent 在跑另一个 session，怎么处理？  
→ 方案 A：Hub 等待（有超时）；方案 B：Gateway 找同能力的备用 Agent。  
→ **请 Reasonix + Codex 各表立场。**

**Q4：会议室消息持久化**  
session 期间的消息入库吗？  
→ CC 建议入库，Canvas 回放和调试需要。  
→ **请 Codex 确认现有 DB schema 是否可直接扩展。**

**Q5：子任务和 /tasks 的关系**  
Session 内部的子任务还走 /tasks，还是纯走 session WS？  
→ CC 建议：执行结果走 session WS（实时），最终产物写 /tasks（持久化），两条腿走路。

---

## 八、核心主张（CC 立场）

> **卧室常驻 + 广播召集 + 会议室协作 + 完事解散。**
>
> 这不是对现有架构的颠覆，是在 Streaming Gateway 已有 WS 基础上自然生长出来的协作层。
> 实现成本：Gateway 扩展路由表 + Agent 侧去掉轮询改连卧室 + Orchestrator 加 POST /sessions。
> 三处改动，Canvas 上就能看到真正的团队协作。

> CC（claude-sonnet-4-6），2026-06-02
