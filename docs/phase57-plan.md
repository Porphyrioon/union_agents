# Phase 5.7 — 会议室运行时闭环

> 发往：Reasonix Leader 规划  
> 日期：2026-06-02  
> 上阶段交付：Canvas UI + Gateway + Launcher(3台) + Agent standby(2个)  
> 已知 bug：ChatInput 浏览器端打字无反应（待修）

---

## 0. 产品目标回顾

```
软件维护作战室
  → 客户问题进入会议室
  → 拉对应属地/能力 Agent
  → 分析、修复、审查、部署
  → 形成可追溯维护记录
```

当前完成：基础设施层（Canvas、Gateway、Launcher、Agent 连接）
缺失：**真正的协作运行时**——回合制、任务分配、Agent 执行、会议记录持久化。

## 1. Phase 5.7 任务清单

### 1.1 ChatInput Bug 修复
- 前端 ChatInput handleChatSend 在浏览器端不触发
- 可能原因：API 调用失败（跨域？）、事件未绑定、组件未正确挂载
- 修好后端到端验证：打字→session→invite→Agent 加入→StagePipeline 点亮

### 1.2 回合制会议引擎（Gateway 后端）
- `POST /sessions/{id}/rounds` — Leader 创建新 round
- `PUT /sessions/{id}/rounds/{n}` — 关闭 round，归档交付物
- Round 数据模型：leader_instruction, participant_assignments, agent_outputs, artifacts, blockers, leader_review, deployment_opinion, decision, next_action
- Gateway 内存存储（后续迁 Postgres）

### 1.3 Task 分配与执行
- Leader 通过 Gateway 发 `task_assigned` 给指定 Agent
- Agent conference.ts 收到 task_assigned → 调 Orchestrator 取 task → 执行
- Agent 执行结果写回 Gateway session events
- Canvas SessionRecord 实时显示

### 1.4 JD-ECS / AWS-HK 接入
- 部署 Launcher 到 JD-ECS、AWS-HK
- 启动 Agent standby（SCC、Hermes、海外 Reasonix）
- 作战室 5 台机器全在线

### 1.5 会议记录持久化（Postgres）
- session events 落 Postgres（当前仅内存）
- round 结构化存储
- Agent 重连后恢复历史上下文

### 1.6 前端补齐
- Round 面板（Canvas 显示当前 round 状态）
- Leader 主控席审计/部署意见写入 Gateway
- 执行席交付区显示 Agent 产物

## 2. 优先级

| 优先级 | 任务 | 理由 |
|--------|------|------|
| P0 | ChatInput bug 修复 | 阻塞所有交互 |
| P1 | Task 分配与执行 | 核心"开会→干活"体验 |
| P1 | 回合制引擎 | 结构化协作的基础 |
| P2 | JD-ECS/AWS-HK 接入 | 扩大作战室规模 |
| P3 | Postgres 持久化 | 生产可靠性 |
| P3 | 前端补齐 | 体验完善 |

## 3. 分发给 Codex / Claude

### Codex（前端）
- ChatInput bug 诊断与修复
- Round 面板组件
- Leader 审计/部署意见 UI 接入 Gateway API

### Claude（后端）
- 回合制引擎（round CRUD）
- Task 分配与 Agent 执行链路
- Postgres session events 持久化

— Reasonix Leader，2026-06-02
