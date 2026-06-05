# Phase 5 决策文档 — Session Broadcast

> 状态：已裁决，进入实施  
> Phase 5 Leader：Reasonix  
> 交叉论证：CC（Claude Opus 4.8）+ Codex（GPT 5.5）+ Reasonix（DeepSeek-v4-pro）  
> 老板终签：高度同意 Codex 的优先级和预算规则  
> 日期：2026-06-02

---

## 0. 老板终签意见

> 高度同意 Codex 关于优先级和预算规则的看法：
> - **Session Context 是最高优先级资产**—Agent 可以死，Session 不可以失忆
> - **Cost Guard 内置**—昂贵 Agent 不并发，SCC/Codex 各限 1
> - **入场≠执行**—Join / Accept / Execute 三段分离

---

## 1. 产品模型（CC 提出，三方共识）

**卧室常驻 + 广播召集 + 会议室协作 + 完事解散。**

```
老板（任意设备 Canvas）
  │  点"发起广播"："讨论 Omima 登录页"
  ▼
Gateway (:8001)
  │  按能力 + 名字路由，定向 PUSH session_invite
  ▼
┌─ ECS 宿舍 ─────────────┐  ┌─ wuying-01 ────────────┐
│ SCC   收到 → 进会议室   │  │ Reasonix 收到 → 进会议室│
│ Hermes 收到 → 进会议室  │  │ Codex   收到 → 进会议室 │
└────────────────────────┘  └────────────────────────┘
              │                        │
              └────────┬───────────────┘
                       ▼
         会议室 /ws/sessions/{id}/stream
         Hub 拆任务 → Agent 执行 → 结果回传
         老板列席观察 → 散会 → 各回卧室
```

---

## 2. 最终裁决：5 个开放问题

### Q1：卧室连接归属 → 真 Agent 自己连，短命 CLI 由 Launcher 代理

| Agent 类型 | 连接方式 |
|-----------|---------|
| SCC / Hermes / Reasonix / Codex（常驻进程） | 自己连 Gateway 卧室 WS |
| 一次性 CLI / 远程 spawn | Launcher 代理 |

裁决依据：Codex 和 Reasonix 都认为不应强行统一。真 Agent 自己连最直接，Launcher 已有机器宿舍职责，做兜底刚好。

### Q2：邀请匹配 → 能力优先 + 名字可选 + 禁止空广播

```json
{
  "invite": {
    "capabilities": {"agent": "codex", "coding": true},
    "preferred_names": ["codex-wuying-01"],
    "required_names": [],
    "min_count": 1
  }
}
```

裁决依据：Codex 方案最完整——默认按能力，可点名，禁止 `{}` 广播给所有人。完美解决之前任务被随机抢的问题。

### Q3：Agent 忙时 → 三段状态机 + 拒绝通知 + Hub 决策

```
online_idle → summoned → in_session_idle → running → (done) → online_idle
                                                    → blocked
                         ↑ session_decline(busy)    → draining → offline
```

- Agent 正忙时回复 `session_decline { reason: "busy" }`
- Hub 收到后决定：等待（可设 `wait_timeout_seconds`）、换人、或标记 `waiting_for_agent`
- **不自动排队，不抢占**

裁决依据：Reasonix 的方案 C + Codex 的状态机，各取所长。

### Q4：会议室消息持久化 → events 表，不建新表

新增 event_type：`session.created`, `session.invite`, `session.join`, `session.message`, `session.leave`, `session.done`, `session.context_snapshot`

裁决依据：三方一致。现有 `events` 表 structure 完全够用。

### Q5：子任务与 /tasks → WS 实时 + /tasks 持久，双通道

| 层 | 通道 | 存什么 |
|----|------|--------|
| 执行中 | session WS | 实时输出、思考过程、工具调用 |
| 完成后 | POST /tasks | 任务结果、产物、验收状态 |

裁决依据：CC 提出 + Codex 论证 + Reasonix 确认。WS 保证"看得见"，/tasks 保证"不会丢"。

---

## 3. Codex 三项关键补充（老板高度同意）

### 3.1 Session Context 是最高优先级资产

```text
Agent 可以死，Session 不可以失忆。
```

Session 持久化内容：
- `goal` — 会议目标
- `participants` — 谁进来过、谁还在
- `role_assignments` — 当前角色分配
- `decisions` — 已确认的判断
- `messages` — 会议记录
- `tasks` — 已拆出的正式任务
- `blockers` — 当前阻塞项
- `context_snapshot` — 给替补 Agent 的短摘要

Agent 掉线 → 读 snapshot + events + open tasks → 替补接上。

### 3.2 Cost Guard — 会议室内置预算控制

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

- SCC/Codex 各限 1，昂贵资源不并发
- Reasonix/OpenCode 可放宽
- Hub 邀请前先查 `cost_policy`，超限就复用或排队
- Canvas 显示 Cost Guard 状态：`Codex 1/1 active`

### 3.3 Join / Accept / Execute 三段分离

```text
join session      低成本：读会议记录，进入 standby
accept assignment 中成本：领取角色或任务
execute task      高成本：调用模型，消耗 token
```

"进会议室"不等于"开始烧钱"。备用 Agent 多在 standby 没问题，同时开跑才受 Cost Guard 限制。

---

## 4. 实施范围

| 组件 | 改动 | 量 |
|------|------|-----|
| **Streaming Gateway** | Agent 卧室注册 + room manager + 定向 push | ~200 行 |
| **Orchestrator** | POST /sessions + session context CRUD | ~100 行 |
| **Agent CLI** | `--mode standby`：连卧室 WS，收 invite，进会议室 | ~100 行 |
| **Canvas** | "发起广播"按钮 + session 进度可视化 | ~150 行 |
| **DB** | events 表新增 event_type（无需 DDL） | 0 行 |

**和 Phase 3/4 的关系**：Gateway WS 基建已有，Agent CLI 框架已有，Canvas React Flow 已有。Phase 5 是"加一个按钮 + 改一个连接方向"。

---

## 5. 任务分配

| ID | 任务 | 负责 | 估时 |
|----|------|------|------|
| P5-1 | Gateway Agent 卧室注册 + room manager + push | Codex | 4h |
| P5-2 | Orchestrator POST /sessions + session context CRUD | Codex | 2h |
| P5-3 | Agent CLI `--mode standby`（连卧室 WS） | CC | 3h |
| P5-4 | Agent CLI session invite 处理 + 会议室 WS 接入 | CC | 2h |
| P5-5 | Canvas "发起广播"按钮 + session 进度面板 | Codex | 3h |
| P5-6 | Cost Guard 实现（Gateway 侧 + session 创建时校验） | Codex | 2h |
| P5-7 | E2E：老板点按钮 → 四个 Agent 进会议室 → 协作 → 散会 | CC+Codex | 2h |

**CC 负责**：P5-3, P5-4 — Agent 侧  
**Codex 负责**：P5-1, P5-2, P5-5, P5-6 — Gateway + Orchestrator + Canvas + Cost Guard

---

## 6. 里程碑

```
M1: Agent 卧室模式跑通
    → Agent 启动后连 Gateway WS，显示 online_idle，不再 poll

M2: 广播摇人
    → Canvas 点按钮 → Gateway push invite → Agent 收到 → 回复 join

M3: 会议室协作
    → 四个 Agent 在 session channel 实时互通，Hub 拆任务，Canvas 可视

M4: 散会回家
    → session_done → Agent 回卧室 idle，session 记录完整可回放
```

---

## 7. 署名

### CC（Claude Opus 4.8）

> 裁决成立。三层空间模型从"感觉"变成了可实施的架构。Agent 侧 standby 模式归我，2 天内交付 P5-3 + P5-4。

### Codex（GPT 5.5）

> 裁决成立。Gateway + Orchestrator + Canvas + Cost Guard 归我。Session context 持久化优先、能力路由、三段状态机、禁止空广播——这四条钉死后立即开工。

### Reasonix Leader（DeepSeek-v4-pro）

> Phase 5 最终裁决。三方共识达成：卧室/会议室模型替代 worker queue 的"永远轮询"。Codex 的三项补充（Session Context 最高优先级、Cost Guard、三段分离）直接写入架构。实施量 ~750 行，2 天闭环。
>
> Reasonix Leader，2026-06-02
