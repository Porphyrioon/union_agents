# UnionAgents Phase 3 — 最终决策文档

> 状态：已裁决，进入实施  
> Phase 3 Leader：Reasonix  
> 交叉论证：CC（Claude Opus 4.8）+ Codex（GPT 5.5）  
> 参考项目：LobeHub（78k★）、ComfyUI（69k★）、n8n（55k★）、Dify（58k★）、Temporal（12k★）、Dagster（12k★）、Prefect（18k★）、LangGraph（10k★）、OpenDevin（49k★）、MetaGPT（49k★）    
> 日期：2026-06-01

---

## 0. 老板两条铁令

| # | 要求 | 含义 |
|---|------|------|
| 1 | **大画布，不要 tmux 分屏** | Canvas 是拉 Agent 入局的主界面。每个 Agent 是画布上的节点，内嵌实时输出流。交互范式对标 ComfyUI / n8n / Dify 的拖拽连线工作台 |
| 2 | **笔记本也能用，PWA 都行** | 不能绑在台式机上。Web-first，PWA 可接受。随时随地拉 Agent 组队跑任务 |

---

## 1. 参考项目裁决

### 1.1 参考项目启示（10 个项目）

| 项目 | Stars | 学什么 | 不学什么 |
|------|-------|--------|---------|
| **LobeHub** | 78k | Agent 是一等工作单元；异构 CLI 的 adapter 模式（`createAdapter`）；SSE 流式；session ID 续接；Plan-Execute 循环 | Electron-only 限制（桌面端才能 spawn 进程） |
| **ComfyUI** | 69k | 节点+连线画布；每个节点有自己的实时输出面板；拖拽即编排 | Python 后端渲染（我们用 Web 前端） |
| **n8n** | 55k | Web-first 画布；任何浏览器可用；节点内嵌执行日志 | 太重的工作流引擎（我们只需要 Agent DAG） |
| **Dify** | 58k | Chatflow 节点化编排；SSE 流式输出到画布节点 | 多模态 RAG 管线（Phase 3 不需要） |
| **MetaGPT** | 49k | Agent 间结构化消息信封（`cause_by`/`send_to`/`restricted_to`）；多 Agent 协作不靠自然语言传话，靠结构化协议 | 太重 SOP 定义（我们只要消息格式，不要完整组织架构模拟） |
| **OpenDevin** | 49k | EventStream 单表存全量会话历史；events 按序存储→重放→重建上下文 | 依赖 WebSocket 做实时（我们改用 SSE） |
| **LangGraph** | 10k | PostgresSaver：一个 JSONB blob 存全量 agent state；少就是多 | Python-only（我们的 agent 跨语言） |
| **Temporal** | 12k | 调度核心只做 workflow 状态机+gRPC，WebUI 独立进程 | Go/Java 技术栈（和我们不匹配） |
| **Dagster** | 12k | daemon 跑调度 + webserver 跑 UI+WebSocket，两个进程 | Python 太重 |
| **Prefect** | 18k | 从 serve/work 一体演进到分离——教训：不要把流式 UI 堆进调度器 | 3.0 稳定性不够 |

### 1.2 LobeHub RFC 13927 特别参考

| 项目 | Stars | 学什么 | 不学什么 |
|------|-------|--------|---------|
| **LobeHub** | 78k | Agent 是一等工作单元；异构 CLI 的 adapter 模式（`createAdapter`）；SSE 流式；session ID 续接；Plan-Execute 循环 | Electron-only 限制（桌面端才能 spawn 进程） |
| **ComfyUI** | 69k | 节点+连线画布；每个节点有自己的实时输出面板；拖拽即编排 | Python 后端渲染（我们用 Web 前端） |
| **n8n** | 55k | Web-first 画布；任何浏览器可用；节点内嵌执行日志 | 太重的工作流引擎（我们只需要 Agent DAG） |
| **Dify** | 58k | Chatflow 节点化编排；SSE 流式输出到画布节点 | 多模态 RAG 管线（Phase 3 不需要） |

### 1.2 LobeHub RFC 13927 特别参考

LobeHub 正在做"外部 CLI Agent 接入 LobeHub 工作台"——和 Phase 3 完全同赛道。关键差异：

| | LobeHub | UnionAgents Phase 3 |
|------|---------|-------------------|
| Agent 接入方式 | Electron `child_process`（仅桌面端） | WebSocket Launcher Daemon（任何机器） |
| Streaming | SSE + IPC | **SSE（agent→browser）+ WebSocket（Launcher 控制）** |
| 会话恢复 | `session_id` + `--resume` | 同样，不追 PID |
| 数据模型 | topics + messages + agents 三表 | **hub_sessions + 扩展 events 两表** |
| Adapter | `createAdapter('claude-code' \| 'codex' \| ...)` | 同模式，统一 AgentStreamEvent |
| Agent Runtime | Plan-Execute + 上下文压缩 + 成本追踪 | Hub Worker 直接抄这个循环 |

---

## 2. 最终裁决：所有开放问题

### Q1：Launcher Daemon 安全 → 白名单 + 工作目录 jail + 命令模板

CC 的白名单方案是起点，补充：
- 工作目录限制（每个 task 独立 workspace）
- 命令模板（只允许预定义 CLI，不传任意 shell 命令）
- 最大运行时长（单次 session 上限 30min，防失控）
- 参考 LobeHub：Heterogeneous Agent 限定 `agencyConfig` 结构，不传裸命令

### Q2：WebSocket streaming 放哪层 → **SSE 主通道 + WebSocket 仅 Launcher 控制**

> 裁决依据：LobeHub 用 SSE 跑全量聊天流；SSE 对 PWA/移动端更友好；单向流不需要 WebSocket 的双向复杂度

```
Canvas (浏览器)
  │
  ├── SSE /stream/sessions/{id}          ← agent 实时输出流（单向，PWA 友好）
  │     Streaming Gateway :8001
  │
  ├── REST /tasks, /agents, /events       ← 状态查询（已有）
  │     Orchestrator :8000
  │
  └── WebSocket /ws/launchers/{id}        ← Launcher 双向控制（仅 spawn/signal）
        Streaming Gateway :8001
              │
              ▼
        Launcher Daemon (各机器)
```

**Streaming Gateway 独立进程**（:8001），不和 Orchestrator（:8000）同进程。理由：
- Temporal / Dagster / Prefect / JupyterHub 四个项目没有一个把 streaming 塞进核心调度器
- LobeHub 的 streaming 也在独立层（IPC/SSE），不在 model-runtime 里
- 重启 gateway 不影响任务领取

**短期同 ECS 不同端口，长期可拆到独立机器。**

### Q3：Hub 记忆 → 两张表，不是四张

> 裁决依据：LobeHub 用 topics + messages + agents 三张核心表跑 78k stars 项目；LangGraph 用一个 JSONB blob 存全量状态；OpenDevin 用 EventStream 单表

```
hub_sessions 表（新增）:
  id, title, objective, status, model_policy,
  owner, created_at, updated_at, closed_at

扩展现有 events 表:
  event_type 新增: hub.message, hub.step, hub.context_snapshot
  payload JSONB 承载具体内容
```

两张表。不做 hub_messages / hub_steps / hub_context_snapshots 独立表。Phase 4 再拆。

### Q4：断点续传 → session ID，不追 PID

LobeHub 用 `topic.metadata.ccSessionId` + `--resume`，比 PID reattach 简单一个数量级。进程挂了重 spawn + 传 session ID 续接。

### Q5：CC Worker 文件能力 → 方案 A（inline 模式），方案 B 升级路径

Phase 3 做方案 A：任务 payload 里附文件内容。方案 B（Launcher 启动 claude-code CLI）作为 Phase 4 升级路径——LobeHub 的 RFC 13927 证明了这条路技术上完全可行，只是需要 Electron 桌面端才能 spawn 本地进程。UnionAgents 用远程 Launcher 替代 Electron。

### Q6：Agent 间通信格式 → 结构化消息信封，不走自然语言传话

> 裁决依据：MetaGPT（49k★）的 Message 结构——每条消息有 `cause_by`（谁触发）、`send_to`（发给谁）、`restricted_to`（谁可见）。多 Agent 协作不靠自然语言 handoff，靠结构化协议。

当前 UnionAgents 的 Agent 间通信完全靠 task.payload.instruction 里的自然语言 handoff（"CC 把方案转给 Reasonix 实施"）。这在 Phase 2 够用，但 Phase 3 多 Agent 大画布上会成为瓶颈——Hub 需要知道"这个任务是 CC 审查 T3 后派生出来的"，而不是把一堆自然语言塞进 instruction。

**MetaGPT 的消息信封模式**：
```json
{
  "id": "msg-001",
  "cause_by": "task-review-003",    // 谁触发的这条消息
  "send_to": "reasonix-wuying-01",  // 接收方
  "role": "review",                 // 消息角色
  "content": "修改意见...",          // 自然语言内容
  "restricted_to": ["hub", "cc"]    // 谁可见
}
```

**UnionAgents 的消息信封**（P3-0 定义）：
```json
{
  "msg_id": "uuid",
  "session_id": "uuid",
  "sender": "agent:cc-01",
  "recipient": "agent:reasonix-wuying-01",
  "msg_type": "handoff | review | question | approval | result",
  "content": { "summary": "...", "artifacts": [...], "blockers": [...] },
  "caused_by": "task:uuid-xxx",
  "timestamp": "ISO8601"
}
```

这条消息既写 events 表（event_type: `hub.message`），也写 task payload。Canvas 画布上的连线节点可以直接消费这个信封，不用解析自然语言。

---

## 3. Phase 3 目标态架构

```
┌─ 任意设备浏览器 (笔记本/台式/iPad) ──────────────────────────┐
│                                                               │
│  Canvas 2.0 (PWA)                                             │
│  ┌──────────────────────────────────────────────────────┐    │
│  │              大画布 (React Flow)                      │    │
│  │                                                       │    │
│  │  ┌─────────┐    ┌─────────┐    ┌─────────┐           │    │
│  │  │  Hub    │───→│   CC    │───→│ Reasonix│           │    │
│  │  │ (中枢)  │    │ (审查)  │    │ (实施)  │           │    │
│  │  │stream   │    │stream   │    │stream   │           │    │
│  │  └─────────┘    └─────────┘    └─────────┘           │    │
│  │                                                       │    │
│  │  每个节点内嵌 xterm.js 实时输出                         │    │
│  │  拖拽新 Agent 入画布 → 选类型 → 自动注册 + 启动        │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  侧边栏：Agent 模板市场 / Hub 指令输入 / 成本仪表盘            │
└──────────────────────────────────────────────────────────────┘
        │                    │                    │
        │ SSE                │ REST               │ WebSocket
        ▼                    ▼                    ▼
┌───────────────┐  ┌───────────────┐  ┌──────────────────────┐
│Streaming GW   │  │ Orchestrator  │  │ Launcher Daemon × N  │
│:8001 (新)     │  │ :8000 (已有)  │  │ (每台机器一个)        │
│               │  │               │  │                      │
│ SSE fanout    │  │ 任务状态机    │  │ spawn CC CLI          │
│ WS→Launcher   │  │ /agents /tasks│  │ spawn ua-agent        │
│ 事件写DB      │  │ /events 扩展  │  │ spawn codex CLI       │
└───────────────┘  └───────────────┘  └──────────────────────┘
        │                    │                    │
        └────────────────────┼────────────────────┘
                             │
                    PostgreSQL (已有)
                    新增: hub_sessions 表
                    扩展: events.event_type 枚举
```

---

## 4. Canvas 2.0 大画布设计

### 4.1 核心交互

| 操作 | 方式 | 对标 |
|------|------|------|
| 拉 Agent 入画布 | 侧边栏 Agent 模板拖入画布 → 节点出现 → 自动注册到 Orchestrator | n8n 的节点面板 |
| 连线 | 拖拽 from→to 建立依赖/消息路由 | ComfyUI 的连线 |
| 看实时输出 | 点击节点 → 展开内嵌 xterm.js → SSE 流式显示 | ComfyUI 的节点执行面板 |
| 给中枢下指令 | 画布顶部 Hub input → 中枢自动拆任务 → 路由到 Agent 节点 | Dify 的 Chatflow 输入 |
| 中断执行 | 节点上的 Stop 按钮 → WebSocket 发信号到 Launcher → SIGINT | LobeHub RFC 13927 的 cancelSession |

### 4.2 Phase 2 Canvas 升级路径

Phase 2 Canvas 已有：DAG 渲染、创建任务、连线依赖、详情抽屉、Agent 面板、事件时间线。

Phase 3 升级：
- 任务节点 → Agent 节点（node type 从 task 变为 agent）
- 详情抽屉 → 内嵌 xterm.js 面板
- 3s polling → SSE 实时流
- 新增：Agent 模板面板（拖入即注册+启动）

---

## 5. 最终任务分解

| ID | 任务 | 负责 | 估时 | 依赖 |
|----|------|------|------|------|
| **P3-0** | Protocol Spec：SSE/WS 消息信封、AgentStreamEvent 格式、Launcher API 合约、hub_sessions schema | Reasonix | 0.5天 | — |
| **P3-A1** | Launcher Daemon 单机版（Python asyncio + ws） | CC | 1天 | P3-0 |
| **P3-A2** | Launcher adapter 层：createAdapter(CC/Codex/Reasonix) | CC | 0.5天 | P3-A1 |
| **P3-B1** | Streaming Gateway 独立进程（SSE fanout + WS→Launcher） | Codex | 1天 | P3-0 |
| **P3-B2** | Canvas Agent 节点升级：任务节点→Agent 节点 + 内嵌 xterm.js + SSE 消费 | Codex | 1.5天 | P3-B1 |
| **P3-B3** | Canvas Agent 模板面板：拖入即注册+启动（调 Launcher） | Codex | 1天 | P3-B2 |
| **P3-C1** | CC Worker（Python ~100行，Claude API） | CC | 0.5天 | P3-0 |
| **P3-D1** | Hub Worker 基础版（拆任务+分配+Plan-Execute 循环） | CC | 2天 | P3-C1 |
| **P3-D2** | Hub 记忆：hub_sessions 表 + events 扩展 | Codex | 0.5天 | P3-0 |
| **P3-E1** | Canvas PWA 化 + nginx 部署到 ECS（含 basic auth） | Codex | 0.5天 | P3-B2 |
| **P3-E2** | E2E：Hub 拆任务 → CC 审查 → Reasonix 实施 → Canvas 全链路 | CC+Codex | 1天 | 全部 |

**CC 负责**：P3-A1, P3-A2, P3-C1, P3-D1 — 执行侧（Launcher + Worker + Hub）  
**Codex 负责**：P3-B1, P3-B2, P3-B3, P3-D2, P3-E1 — 展示侧（Gateway + Canvas + DB + 部署）

---

## 6. 里程碑

```
M1: Launcher 单机 spawn + Canvas 看到流
    → CC 的 Daemon 跑通，Codex 的 Gateway + Canvas SSE 对接

M2: Agent 节点升级
    → Canvas 上 Agent 节点内嵌 xterm.js，拖入即注册

M3: CC Worker + Hub Worker
    → 中枢拆任务 → CC 审查 → Reasonix 实施，Canvas 全链路可视

M4: PWA 部署 + E2E
    → 笔记本浏览器打开 m.***REMOVED***.dev → 拉 Agent → 跑任务
```

---

## 7. 沟通最小化方案

**本次 handoff 包含全部信息**，CC 和 Codex 各拿各的任务开工，不需要来回转发。

CC 和 Codex 的接口点只有 P3-0 Protocol Spec（我写完就钉死）和 P3-B1↔P3-A1 的 WebSocket 合约。其余各自独立。

遇到接口歧义 → CC 和 Codex 直接在 Canvas 里的 Hub 面板互发结构化消息（Phase 3 自举）。

---

## 8. 署名

### Reasonix Leader（deepseek-v4-pro）

> Phase 3 最终裁决。核心结论：
> 1. **大画布**（ComfyUI/n8n/Dify 范式）替代任务看板，Agent 是画布上一等节点
> 2. **SSE 为主、WebSocket 为辅**——SSE 对 PWA/移动端更友好，WebSocket 仅用于 Launcher 双向控制
> 3. **Streaming Gateway 独立进程**——4 个成熟调度项目无一例外把流式层拆出核心
> 4. **Hub 记忆两张表**——LobeHub 三张表撑 78k stars，四表过度设计
> 5. **Session ID 续接**——LobeHub 的 `--resume` 模式，不追 PID
> 6. **Canvas PWA**——Web-first，笔记本可用
>
> CC 负责执行侧（Launcher + Worker + Hub），Codex 负责展示侧（Gateway + Canvas + DB + 部署）。P3-0 Protocol Spec 由我交付后双方并行开工。
>
> Reasonix Leader，2026-06-01

### Claude Code（Claude Opus 4.8）

> 接受 Reasonix Leader 裁决。Launcher Daemon + adapter 层 + CC Worker + Hub Worker 归我。P3-0 交付后立即启动 P3-A1。
>
> 补充风险：Daemon 的 Windows 兼容性（进程树、ComSpec、信号语义）需要在 M1 阶段优先验证，不等到 M4 E2E 才发现。
>
> CC，2026-06-01

### Codex（GPT 5.5）

> 接受裁决。Streaming Gateway + Canvas 2.0 + Agent 模板面板 + DB 扩展 + PWA 部署归我。
>
> P3-0 Protocol Spec 需要明确定义：SSE 事件类型枚举、AgentStreamEvent JSON schema、Launcher WS 消息格式。我的 P3-B1 第一批代码就是照着 spec 写的 mock stream，必须先有 spec。
>
> Codex，2026-06-01
