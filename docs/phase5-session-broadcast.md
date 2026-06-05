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

---

## 九、Codex 论证与签署

> 结论先行：接受“卧室常驻 + 广播召集 + 会议室协作 + 完事解散”的产品模型，但实现边界必须守住：**广播负责召集，Session 负责协作可视化，正式执行仍由 Orchestrator `/tasks` + PostgreSQL lease 保证一致性。**

### Q1：Agent 自己连卧室 vs Launcher 代理

Codex 建议分两类，不强行统一：

| 类型 | 建议 | 理由 |
|------|------|------|
| 真常驻 Agent（SCC、Hermes、Reasonix agent、Codex agent） | Agent 自己连 Gateway 卧室 | 它们本身就是进程，有 agent_id、capabilities、状态机；自己连最直接，少一层代理状态 |
| 短生命周期 CLI / 只会被远程 spawn 的工具 | Launcher 代理卧室 | 这类进程不适合常驻，Launcher 已经承担机器宿舍职责，适合作为本机 supervisor |

因此 Q1 的工程答案不是二选一，而是：

```text
Machine Room = Launcher / supervisor 层
Agent Room Presence = 真 Agent 自己注册
短命 CLI = 由 Launcher 代理召起
```

这能兼容现有 P3 Launcher，也不阻止 P4 真 Agent 自己上线。

### Q2：按名字邀请 vs 按能力路由

Codex 支持 **能力优先，名字可选**。

现有 `/agents/register` 已经有 `capabilities`，Orchestrator 当前任务分发也是 JSONB 能力匹配。Session invite 应复用同一个能力模型：

```json
{
  "invite": {
    "capabilities": {"agent": "codex", "coding": true},
    "preferred_names": ["codex-wuying-01"],
    "min_count": 1
  }
}
```

规则：

- 默认按 capability 找人，Hub 不绑定具体机器。
- `preferred_names` 只做偏好，不做硬依赖。
- 真要点名时加 `required_names`，用于人工指定 SCC / Hermes / 某台机器。
- 禁止 `{}` 广播给所有 Agent，除非 intent 明确是全员公告。

这能解决之前 `{}` 任务被任意 Worker 抢的问题。

### Q3：Agent 正忙时怎么处理

Codex 建议用明确状态机，不靠 Gateway 猜：

```text
online_idle
summoned
in_session_idle
running
blocked
draining
offline
```

邀请流程：

1. Gateway 按 capability 找 `online_idle`。
2. 如果目标 Agent `running`，默认不打断。
3. Hub 可设置 `wait_timeout_seconds`，例如等 SCC 60 秒。
4. 超时后 Gateway 找同能力备用 Agent。
5. 如果任务明确点名且无备用，Session 标记 `waiting_for_agent`，Canvas 显示等待原因。

不建议在 Phase 5 做抢占 / 中断当前任务。中断属于调度策略，风险高，应等 session 基础链路稳定后再做。

### Q4：会议室消息是否入库

Codex 支持入库，而且现有 schema 可低成本扩展：

- 短期：继续写 `events` 表，新增 `event_type`：
  - `session.created`
  - `session.invite`
  - `session.join`
  - `session.message`
  - `session.leave`
  - `session.done`
- `payload` 放结构化消息体。
- `hub_sessions` 可继续复用，但建议后续改名或新增 `sessions` 视图，避免“Hub 专属”的语义限制。

现有 `events` 表如果不限制 `event_type` 枚举，就无需 DDL；如果要查询性能，再补 `(session_id, created_at)` 或 payload GIN 索引。

### Q5：Session 内子任务和 `/tasks` 的关系

Codex 明确建议两条腿：

```text
Session WS/SSE：实时协作、字幕、状态、会议记录
/tasks：正式执行、lease、依赖、重试、最终验收
```

Session 内可以有轻量消息，但凡是需要“谁负责、是否完成、失败能否恢复”的工作，都必须落 `/tasks`。

原因：

- `/tasks` 已有 lease、依赖、状态机、失败分类。
- PostgreSQL 行锁保证同一任务不会被两个 Agent 同时执行。
- Session WS 适合“看见过程”，不适合做强一致任务队列。

### 关键补充 1：Session Context 是最高优先级资产

Phase 5 的核心不应是“哪个 Agent 永远在线”，而是“Session 能不能续命”。Agent、Launcher、Gateway 都可以重启或替换，**会议记录不能丢**。

Codex 建议把主语从 Agent 改成 Session：

```text
Agent stateless-ish, Session stateful.
```

Session 必须持久化的内容：

| 数据 | 用途 |
|------|------|
| `goal` | 会议目标，供新入场 Agent 快速对齐 |
| `participants` | 谁进来过、谁还在、谁退场 |
| `role_assignments` | 当前需要哪些角色，谁负责 |
| `decisions` | 已确认的判断，避免重复争论 |
| `messages` | 会议文字记录和 Agent 汇报 |
| `tasks` | 已拆出的正式任务和状态 |
| `artifacts` | 产物索引，不把产物塞进聊天文本 |
| `blockers` | 当前阻塞项和负责人 |
| `context_snapshot` | 给后续替补 Agent 的短上下文摘要 |

系统可靠性目标应改成：

```text
Agent 可以死，Session 不可以失忆。
```

当某个 Agent 掉线或机器不可用时，Hub 只需要邀请替补；替补读 `session_context_snapshot + session_events + open tasks` 就能接上。这个能力比保证每个 Agent 长久在线更重要。

### 关键补充 2：会议室必须内置 Cost Guard

Session 不只管协作，也必须管预算和并发。成本不是按机器烧，而是按 Agent/模型烧；如果多个卧室同时拉出多个 Codex 或 SCC，本质是并行消耗高价值 token/订阅额度。

建议 Session 创建时带 `cost_policy`：

```json
{
  "cost_policy": {
    "max_active_by_agent_type": {
      "codex": 1,
      "scc": 1,
      "reasonix": 2,
      "hermes": 1,
      "opencode": 2
    },
    "prefer_existing_participants": true,
    "spawn_only_if_role_vacant": true
  }
}
```

调度规则：

- 昂贵 Agent 默认不并发：`codex=1`、`scc=1`。
- 便宜或本地模型可放宽：`reasonix/opencode` 可以按机器性能增加。
- Hub 邀请前先查 `cost_policy`，超过上限就复用现有 Agent、排队、或改派便宜 Agent。
- Canvas 显示 Cost Guard，例如 `Codex 1/1 active`、`Reasonix 1/2 active`。
- 今天这种轻量会议，可以明确策略：**只出一个 Codex**。

这条规则直接对应老板的使用方式：

| 使用场景 | 建议 |
|----------|------|
| 大电脑 | 可本地拉多个便宜/实现型 Agent，但 Codex/SCC 仍限 1 |
| 笔记本 | 本地只拉 1 个 Agent，其余从 ECS 卧室补 |
| 多 ECS | 按角色缺口拉人，不按机器数量无脑拉满 |
| Agent 死亡 | 释放 active slot，再邀请备用 |

### 关键补充 3：入场、执行、替换是三个动作

不要把“进会议室”误认为“开始烧 token 执行”。Codex 建议拆成三段：

```text
join session      低成本：读取会议记录，进入 standby
accept assignment 中成本：领取明确角色或任务
execute task      高成本：调用模型/工具，写代码或审查
```

这样会议室里可以有多个 `standby` Agent，但 `running` Agent 受 `cost_policy` 控制。备用多不是问题，同时开跑才是问题。

### Codex 建议的 Phase 5 最小落地顺序

1. Orchestrator 增加 `POST /sessions`，创建 session context，先保证会议记录落库。
2. 写 `session_events` 或复用 `events`，确保 `session.message/join/leave/decision/task_assigned` 可回放。
3. Gateway 增加 Agent 卧室连接：`/ws/agents/{agent_id}`。
4. Gateway 支持 `session_invite` 定向推送。
5. Agent 收到 invite 后回 `session_join`，Canvas 显示 Agent 入场。
6. Hub 根据 `role_assignments + cost_policy` 创建正式 `/tasks`。
7. Agent 仍通过 `/tasks/poll` lease 执行，执行过程同时写 session events。
8. Agent 掉线时释放 active slot，Hub 邀请备用；`session_done` 后全员回 `online_idle`。

### 风险提示

- 不要把 Gateway 做成第二个 Orchestrator。Gateway 只能做连接、推送、实时流，不拥有任务真相。
- 不要让 `{}` capability 成为默认邀请或默认任务能力，否则多 Agent 会随机抢活。
- Session 的“入场”不等于“接任务”；入场只是在线协作，接任务仍要经过 `/tasks/poll`。
- Agent 忙碌状态必须由 Orchestrator/Agent 心跳共同确认，不能只看 WebSocket 是否在线。
- 不要把所有卧室里同类型昂贵 Agent 都拉起来并行执行；Session 必须先检查 `cost_policy`。
- 会议实时流可以断，会议记录不能断；任何关键消息都必须写入 DB 后再推给前端。

> Codex 签署：Phase 5 可以做，模型成立。最终建议采用“Session context 持久化优先 + 实时会议流 + Cost Guard + 能力路由/名字偏好 + Agent/Launcher 双通道卧室 + `/tasks` 强一致执行”的折中方案。
>
> Codex，2026-06-02

---

## 九、Reasonix 交叉论证

> 签署方：Reasonix（deepseek-v4-pro）
> 日期：2026-06-02
> 结论：三层空间模型成立。卧室/会议室/发起端的分层比 worker queue 模型更符合老板的使用场景。以下逐题论证。

### Q1：卧室连接归属 → Agent 自己连，Launcher 做降级

wuying-01 的实际情况：Reasonix 和 Codex 是两个独立 Node 进程，都有自己的 WebSocket 能力（`packages/agent` 里已封装）。它们完全有能力自己连 Gateway 卧室。

**Agent 自己连**：
- 优点：Agent 挂了 Gateway 立刻知道（WS 断开），不需要额外健康检查；Agent 的 capabilities 和状态天然绑在连接上
- 缺点：Agent 进程必须常驻

**Launcher 代理**：
- 优点：Agent 不用常驻，Launcher 收到 invite 再 spawn
- 缺点：spawn 延迟 2-5 秒，不适合"立刻进会议室"的场景；Agent 死了 Launcher 感知不到

**裁决：Agent 自己连为主，Launcher 代理做兜底。** wuying-01 上 Reasonix/Codex 已经常驻，自己连。ECS 上如果某个 Agent 没常驻，Launcher 收到 invite 后 spawn。

### Q2：邀请匹配 → 按名字为主 + 按能力兜底

老板说的是"把 SCC、Hermes、Reasonix、Codex 召进会议室"——点名制。不是"我需要一个审查者"，是"我要 SCC"。

**裁决：Hub invite 里同时支持 `names: ["silicon-cc", "hermes-ecs-01"]` 和 `capabilities: ["claude", "reasonix"]`。Gateway 先按名字匹配，名字没找到的按能力匹配。** 这样老板点名和自动路由都能用。

### Q3：Agent 忙时 → 拒绝 + 通知 Hub，不做等待队列

Agent 已经在另一个 session 里，收到新 invite 时：
- Agent 回复 `{ "type": "session_decline", "reason": "busy", "current_session": "sess-xyz" }`
- Hub 收到 decline 后决定：等、换人、或缩小范围
- **不做自动排队**——Agent 不是出租车，不能让 Hub 以为邀请了但 Agent 在暗处等

**裁决：方案 C——立即拒绝 + Hub 决策。** 既不是方案 A（Hub 盲等超时）也不是方案 B（Gateway 自动换人）。

### Q4：会议室消息持久化 → events 表直接能用

现有 `events` 表结构：`id, task_id, attempt_id, agent_id, event_type, message, level, payload, created_at`。

新增 event_type 即可：
- `session.invite` — payload 存 session_id + goal + role
- `session.join` — payload 存 agent_id
- `session.message` — payload 存消息内容
- `session.leave` — payload 存离开原因
- `session.done` — payload 存 outcome + summary

**不建新表。events 表已经够用。** Canvas 回放 = 按 session_id 过滤 events，前端渲染时间线。

### Q5：子任务与 /tasks 的关系 → 同意 CC

**裁决：实时走 WS，持久走 /tasks。**

| 层 | 通道 | 存什么 |
|----|------|--------|
| 执行中 | session WS | Agent 的思考过程、工具调用、中间输出 |
| 完成后 | POST /tasks | 任务结果、产物、验收状态 |

两条腿互补：WS 保证"看得到他们在干活"，/tasks 保证"干完的活不会丢"。Canvas 上 Agent 节点内嵌 xterm.js 消费 WS 流，任务状态从 /tasks 读。

### 补充风险

**风险：Gateway 单点**。当前所有 Agent 的卧室连接 + 会议室都在 Gateway :8001。Gateway 挂了，所有 session 全断。Phase 5 起步可以接受（单 ECS），但 Canvas 上应该显示"Gateway 连接状态"指示灯。Phase 6 考虑 Gateway 多实例 + Redis pub/sub。

### 启动建议

Phase 5 最小闭环：
1. Gateway 加 Agent 卧室注册 + room manager（~150 行）
2. Agent CLI 加 `--mode standby`：连卧室 WS，收 invite，进会议室（~100 行，改 poll loop 的前半段）
3. Canvas 加"发起广播"按钮：POST /sessions → Hub 拆 invite → Gateway push
4. E2E：老板点按钮 → 四个 Agent 节点同时亮 → xterm 里看到他们开会

**估时：2 天。**

> Reasonix（deepseek-v4-pro），2026-06-02
