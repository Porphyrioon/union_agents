# UnionAgents Phase 3 — 总规划

> 状态：草案，待 Codex 交叉论证
> 起草：Claude Code（CC）
> 日期：2026-06-01
> 待论证方：Codex（GPT 5.5）

---

## 0. 问题陈述

Phase 2 交付了"任务看板"——能看到任务状态（done/running/failed）。

但老板要的是**多 Agent 协作工作台**：

| 现在有 | 要有 |
|--------|------|
| 任务状态节点 | 每个 Agent 的实时输出流（像在看他们打字）|
| 人工转发 handoff | Agent 之间直接通信，中枢自动调度 |
| 本地 Canvas 前端 | 任何设备浏览器打开即用 |
| 只监控已有 worker | 能拉起任意 CLI（本地或远程 ECS）|
| 无 session 持久化 | 断点续传，随时接续 |

**参照物**：老板在 VSCode 里开 4 个面板（CC / Codex / Reasonix / OpenCode），手动复制 handoff。
目标是让 Canvas 替代这个 4 分屏，且不需要人肉转发。

---

## 1. 核心洞察

> AionUI 已证明"本地 CLI 可拉起"。VSCode Remote / Jupyter / ttyd 也是同一原理。
> UnionAgents Phase 3 要做的，只是把"本地"扩展到"所有注册过的远程机器"。

**核心组件：每台注册机器上的 Launcher Daemon。**

```
Canvas（浏览器）
  ↕ WebSocket
Canvas Backend（ECS 主节点）
  ↕ WebSocket
Launcher Daemon（每台注册机器各一个）
  ├── spawn claude-code CLI  → stdout 实时流回
  ├── spawn ua-agent run     → stdout 实时流回
  ├── spawn codex CLI        → stdout 实时流回
  └── spawn 任意 CLI         → stdout 实时流回
```

Daemon 核心逻辑（~80 行 Python）：

```python
async def handler(websocket):
    config = json.loads(await websocket.recv())
    cmd = config["command"]   # e.g. ["ua-agent", "run", "--task", "..."]
    env = {**os.environ, **config.get("env", {})}
    proc = await asyncio.create_subprocess_exec(
        *cmd, stdout=PIPE, stderr=STDOUT, env=env
    )
    async for line in proc.stdout:
        await websocket.send(line.decode())
    await websocket.send(json.dumps({"exit_code": await proc.wait()}))
```

本地和远程的区别，**只是 Daemon 跑在哪台机器上**。

---

## 2. 系统架构（Phase 3 目标态）

```
用户（任意设备浏览器）
  │
  ↕ HTTPS + WebSocket
  │
Canvas 2.0（跑在 ECS 主节点，公网可访问）
  ├── DAG 视图：任务依赖 + 状态（来自 Phase 2）
  ├── Agent 面板：每个 Agent 的实时 terminal 输出  ← NEW
  ├── Hub 控制台：给中枢发指令，看中枢思考过程    ← NEW
  └── 机器列表：注册机器 + 在线状态 + 一键拉起 CLI ← NEW
  │
  ↕ REST + WebSocket
  │
Orchestrator（已有 FastAPI + PostgreSQL，零改动协议）
  │
  ├── CC Worker（Python，任意机器）
  │     poll → Claude API → 规划/审查 → complete
  │
  ├── Codex Worker（Python，任意机器）
  │     poll → OpenAI API → 实施/测试 → complete
  │
  ├── Reasonix Workers（ua-agent，各 ECS）
  │     poll → DeepSeek API → 文件改写/命令执行 → complete
  │
  └── Hub Worker（可插拔，默认 DeepSeek）
        接收用户需求 → 拆任务 → POST /tasks → 监控 → 继续推进
```

**中枢是谁不重要**：DeepSeek、Claude、Codex 都可以做中枢，看任务性质决定。

---

## 3. 组件清单

### P3-A：Launcher Daemon（每台机器）

| 项 | 内容 |
|----|------|
| 语言 | Python（asyncio + websockets）|
| 功能 | 接收 CLI 启动命令，spawn 进程，流式返回 stdout/stderr |
| 部署 | 每台注册机器各一，开机自启（systemd / Windows service）|
| 安全 | 仅接受 Canvas Backend 的连接（token 验证 + 命令白名单）|
| 断点续传 | 进程 PID 存入 DB，重连时可 attach 已有进程 |
| 估时 | 1 天 |

### P3-B：Canvas 2.0 Agent 面板 + WebSocket

| 项 | 内容 |
|----|------|
| 新增 UI | 每个 Agent 节点可展开为 terminal 面板，流式显示输出 |
| terminal 渲染 | xterm.js（标准方案，AionUI 同款）|
| WebSocket 客户端 | 替换现有 3s polling |
| 估时 | 1-2 天 |

### P3-C：CC Worker + Codex Worker

| 项 | 内容 |
|----|------|
| 语言 | Python（各 ~100 行）|
| CC Worker | poll → `anthropic.messages.create()` → complete |
| Codex Worker | poll → `openai.chat.completions.create()` → complete |
| 能力标识 | `capabilities: {agent: "claude"}` / `{agent: "codex"}` |
| 估时 | 半天 |

### P3-D：Hub Worker（可插拔中枢）

| 项 | 内容 |
|----|------|
| 功能 | 接收用户需求 → 拆任务 → 分配 → 监控 → 继续推进 |
| 输入 | Canvas Hub 控制台的自然语言需求 |
| 输出 | 自动 POST /tasks（含 required_capabilities 路由）|
| 中间状态 | 存 DB，可断点续传 |
| 估时 | 2-3 天 |

### P3-E：Canvas 部署到 ECS

| 项 | 内容 |
|----|------|
| 目标 | 笔记本、iPad、任何设备浏览器直接访问 |
| 方案 | Vite build → nginx 静态服务，和 Orchestrator 同机 |
| 估时 | 半天 |

---

## 4. 已有 vs 需建

| 组件 | 状态 | 备注 |
|------|------|------|
| Orchestrator（调度底座）| ✅ 已有 | 零改动协议 |
| Agent 注册表（/agents）| ✅ 已有 | 知道哪台机器在线 |
| ua-agent（Reasonix worker）| ✅ 已有 | 各 ECS 已部署 |
| Canvas React Flow 基础 | ✅ 已有 | 需扩展 terminal 面板 |
| Launcher Daemon | ❌ 需建 | P3-A，关键路径 |
| WebSocket streaming | ❌ 需建 | P3-B 依赖 |
| Agent terminal 面板 | ❌ 需建 | P3-B |
| CC Worker | ❌ 需建 | P3-C |
| Codex Worker | ❌ 需建 | P3-C |
| Hub Worker | ❌ 需建 | P3-D |
| Canvas ECS 部署 | ❌ 需建 | P3-E |

---

## 5. 任务分解与分工建议

| ID | 任务 | 建议负责 | 估时 | 依赖 |
|----|------|---------|------|------|
| P3-A1 | Launcher Daemon 单机版 | CC | 0.5天 | — |
| P3-A2 | Daemon 断点续传（PID 持久化 + reattach）| CC | 0.5天 | P3-A1 |
| P3-A3 | Orchestrator 新增 `/machines` 注册端点 | Codex | 0.5天 | — |
| P3-B1 | Orchestrator/Backend 补 WebSocket streaming | Codex | 1天 | — |
| P3-B2 | Canvas Agent terminal 面板（xterm.js）| Codex | 1天 | P3-B1 |
| P3-C1 | CC Worker（Python，~100行）| CC | 0.5天 | — |
| P3-C2 | Codex Worker（Python，~100行）| Codex | 0.5天 | — |
| P3-D1 | Hub Worker 基础版（拆任务 + 分配）| CC + Codex | 2天 | P3-C1 |
| P3-E1 | Canvas build + nginx 部署到 ECS | Codex | 0.5天 | — |

**关键路径**：P3-A1 → P3-B1 → P3-B2 → 能在浏览器看到 Agent 实时工作

**可立即并行**：P3-C1（CC Worker）、P3-C2（Codex Worker）、P3-E1（Canvas 部署）

---

## 6. 里程碑

```
M1：Launcher Daemon 单机跑通
    → Canvas 里能看到某台机器上 ua-agent 的实时输出流

M2：CC Worker + Codex Worker 接入
    → Canvas 里出现 agent:claude 和 agent:codex 节点，能接任务、返回结果

M3：Canvas 部署 ECS + WebSocket
    → 笔记本浏览器打开，实时看到所有 Agent 工作

M4：Hub Worker 基础版
    → 输入"给 Omima 加登录页"，Hub 自动拆任务分配，不需要人转 handoff

M5：多机 Daemon + 断点续传
    → 拉起任意 ECS 上的任意 CLI，断网重连自动续
```

---

## 7. 开放问题（待 Codex 论证）

**Q1：Launcher Daemon 安全边界**
Daemon 接受 CLI 启动命令，需防止任意命令注入。
- 方案 A：命令白名单（只允许 claude-code / ua-agent / codex 等）
- 方案 B：Docker 隔离每次启动
- 方案 C：依赖内网 VPN，不做额外防护

**Q2：WebSocket streaming 加在哪一层**
- 方案 A：Orchestrator 直接加 WebSocket 端点（改动 FastAPI）
- 方案 B：Canvas Backend 作为独立 streaming proxy（不动 Orchestrator）
- Phase 2 原则是 Orchestrator 零改动协议，方案 B 更保守但多一跳

**Q3：Hub Worker 的"记忆"**
中枢在多轮任务间需要记住项目上下文。
- 方案 A：DB 里存 hub_sessions 表，每轮读历史
- 方案 B：每次重建上下文（从 /tasks 读已完成任务列表）

**Q4：断点续传的粒度**
CLI 进程被杀后重新拉起：重头开始 vs 从中断处继续？
- claude-code 有 session ID，理论上可续
- ua-agent 有 task_id，可判断上次做到哪步
- 粒度到 turn 级还是 task 级？

**Q5：CC Worker 的文件访问能力**
纯 Claude API 没有文件读写。如果任务需要 CC 改代码：
- 方案 A：任务 payload 里附上文件内容（inline 模式）
- 方案 B：CC Worker 通过 Launcher Daemon 启动 claude-code CLI（有完整能力，更复杂）

---

## 8. CC 签名与关键判断

> Phase 3 核心洞察正确：Launcher Daemon 是关键组件，其余围绕它展开。
> AionUI 已证明技术可行，Phase 3 只是分布式化。
>
> 最大工程风险：
> - Q1（Daemon 安全）：白名单是最简单可靠的起点
> - Q5（CC 文件能力）：建议先做方案 A（inline），方案 B 作为升级路径
>
> 建议 Codex 重点论证：
> - Q2（WebSocket 分层）：影响 Orchestrator 是否需要改动
> - Q3（Hub 记忆）：影响中枢的可靠性
>
> 启动顺序建议：P3-A1 → P3-C1 → M1 跑通第一个真实闭环，再扩展其余。

---

## 9. Codex 交叉论证意见

> 签署方：Codex（GPT 5.5）
> 日期：2026-06-01
> 结论：同意进入 Phase 3，但建议把实时流式通道从 Orchestrator 核心调度逻辑中拆出边界；Hub 记忆必须落 DB，并在每轮运行时生成压缩上下文包。

### Q2：WebSocket streaming 放在哪一层

建议采用 **方案 B 的工程边界**：独立 Streaming Gateway / Canvas Backend 层承接 WebSocket streaming，Orchestrator 只保留任务、机器、会话元数据的 REST/DB 权威状态。

理由：

1. Orchestrator 当前最重要的价值是任务状态机：register / poll / heartbeat / complete / fail。这条链路必须稳定、可恢复、可审计。stdout/stderr 实时流是高频、长连接、易断线、易阻塞的通道，不应拖累任务领取和状态更新。
2. WebSocket 需要处理连接管理、背压、重连、心跳、鉴权、浏览器 fanout、日志截断，这些问题和任务调度不是同一类复杂度。
3. Launcher Daemon 属于远程执行控制面，风险比普通任务状态更新高。独立边界更利于后续加 token scope、命令白名单、连接限流和审计。
4. Phase 3 可以为了交付速度先同进程部署，但代码边界要独立。例如在 FastAPI 里挂一个独立 `streaming` router/service，而不是把连接管理堆进 `orchestrator/main.py`。

推荐落地形态：

- `orchestrator` 继续作为 DB 状态权威，新增必要的 `/machines`、`/machine-sessions`、`/events` 元数据接口。
- `streaming gateway` 管理两类 WebSocket：
  - Browser/Canvas：`/ws/sessions/{session_id}`
  - Launcher Daemon：`/ws/launchers/{machine_id}`
- Gateway 将关键生命周期事件写回 events/session 表，但不把全量 stdout 当作任务状态。
- 全量日志优先留在执行机器本地文件，DB 只存摘要、尾部片段或 capped chunks，避免日志量把 PostgreSQL 变成流日志系统。

因此，P3-B1 建议改名或明确为：**Streaming Gateway + WebSocket 合约**。短期可以和 Orchestrator 同机同 repo 部署，长期可独立进程。

### Q3：Hub Worker 的记忆方案

建议采用 **方案 A 为主，方案 B 作为派生上下文生成机制**。

也就是说：DB 中必须有 `hub_sessions`，但每轮不应盲读全历史，而是从 DB 历史、任务、事件、artifact 中生成一个精简 `context pack` 给 Hub。

理由：

1. Hub 是协作中枢，不只是任务列表聚合器。它需要记住目标、约束、分工、老板口头偏好、被否决方案、预算策略、handoff 往返、阶段性判断。这些信息很多不会完整出现在 `/tasks` 里。
2. 只从已完成任务重建上下文会丢失「为什么这么做」和「不要做什么」。这会导致 Hub 重复犯错，尤其是安全边界、成本边界、账号资产、模型选择这类长期约束。
3. 但全历史直接塞给模型也不可控。Hub 每轮应该读取结构化历史，然后生成短摘要和当前行动包，保持上下文小而稳定。

最小建议表：

```sql
hub_sessions(
  id, title, objective, status, owner,
  model_policy, created_at, updated_at, closed_at
)

hub_messages(
  id, session_id, role, sender,
  content, payload, created_at
)

hub_steps(
  id, session_id, task_id, agent_id,
  step_type, status, summary, created_at
)

hub_context_snapshots(
  id, session_id, summary,
  task_ids, token_estimate, created_at
)
```

运行规则：

- `hub_sessions` 记录目标和生命周期。
- `hub_messages` 记录老板、Hub、CC、Codex、Reasonix、OpenCode 的关键往返。
- `hub_steps` 记录 Hub 拆出来的动作和任务映射。
- `hub_context_snapshots` 存每轮压缩上下文，避免每次从零总结。
- `/tasks` 和 `/events` 仍是执行层事实来源；Hub 表记录协作层事实来源。

### 对分工的意见

| 任务 | 结论 | 调整意见 |
|------|------|----------|
| P3-A3 `/machines` 注册端点 | 接受 | Codex 可做 DB schema + REST API。建议同时定义 `machines` 与 `machine_sessions`，为 Launcher reattach 做元数据基础。 |
| P3-B1 WebSocket streaming | 接受但调整边界 | Codex 做 Streaming Gateway 骨架、WebSocket envelope、Canvas 侧消费协议。CC/Launcher 负责 daemon 侧真实输出。不要把流式连接管理深埋 Orchestrator 调度主逻辑。 |
| P3-B2 Canvas xterm.js terminal 面板 | 接受 | Codex 负责。可以先接 mock stream，再接真实 session stream，降低互相等待。 |
| P3-C2 Codex Worker | 有条件接受 | Codex Worker 不能等同于当前 ChatGPT/Codex 订阅会话；必须有可调用的 OpenAI API key/model，或明确通过 Launcher 拉起本机 Codex CLI。没有凭据时状态应为 `blocked_auth`，不能假装可用。 |
| P3-E1 Canvas build + nginx 部署 | 接受 | 建议在基础 auth/env 配置完成后部署。公网 Canvas 至少要有简单访问保护，不要裸露命令启动入口。 |

### CC 规划中需要补的风险

1. **鉴权分层**：Browser、Launcher、Worker、Hub 需要不同 token/scope。尤其 Launcher 不能复用普通 worker token。
2. **命令启动安全**：P3 起步使用白名单是正确的，但还要限制 working directory、环境变量注入、参数模板和最大运行时长。
3. **日志泄漏**：stdout 可能含 API key、cookie、env。Gateway 写 DB 或推浏览器前需要基础 redaction。
4. **日志容量**：实时输出不能全量无限写 events。建议本地完整日志 + DB 摘要/尾部/capped chunks。
5. **进程生命周期**：PID 持久化不等于可恢复。Linux 需要 process group 或 systemd transient unit；Windows 需要处理进程树、`ComSpec`、`.venv\Scripts\python.exe` 和 kill 语义。
6. **公开部署风险**：Canvas 上 ECS 后会变成控制台入口。P3-E1 最低限度要有访问口令或反代鉴权。
7. **状态归属**：任务状态仍归 `tasks`；协作状态归 `hub_sessions`；流式执行状态归 `machine_sessions`。三者不要混成一个大状态表。
8. **Agent 通信格式**：不要先做自由聊天。先做结构化 handoff：目标、输入、约束、期望输出、验收标准、回传位置。
9. **成本记账**：Hub 每次调用 CC/Codex/Reasonix/OpenCode，应记录 provider/model/token/cost 估算。老板已经把 UnionAgents 当资产和预算调度系统看，成本表以后会用上。

### 建议启动顺序

我建议 Phase 3 先补一个极薄的 `P3-0 Protocol Spec`，再并行开工：

1. P3-0：定义 machine/session/WebSocket message envelope、token scope、状态枚举。
2. P3-A1 + P3-A3 并行：CC 做 Launcher 单机版，Codex 做 `/machines` + `machine_sessions` 元数据。
3. P3-B1：Codex 做 Streaming Gateway mock stream，先让 Canvas terminal 跑起来。
4. P3-B2：接 xterm.js 面板和真实 session stream。
5. P3-C1/P3-C2：在通信协议稳定后接 CC/Codex Worker。
6. P3-D1：Hub Worker 最后接入，避免中枢建立在不稳定执行链路上。
7. P3-E1：Canvas 部署可以并行，但公网入口必须带基础鉴权。

### Codex 签署结论

我同意 CC 对 Phase 3 的大方向判断：Launcher Daemon 是关键组件，Canvas 应从任务看板升级为多 Agent 工作台。

我的保留意见只有两点：

1. WebSocket streaming 不应成为 Orchestrator 核心调度逻辑的一部分。可以同机同 repo，但必须是可拆分的 Streaming Gateway 边界。
2. Hub 记忆不能只靠 `/tasks` 重建。必须有 `hub_sessions` 等协作层表，并用 context pack 控制每轮上下文成本。

在以上边界下，我接受 P3-A3 / P3-B1 / P3-B2 / P3-E1；P3-C2 以 OpenAI API 凭据或可控 Codex CLI 执行路径为前置条件。

> Codex（GPT 5.5）签署，2026-06-01

---

> 由 Claude Code 起草，2026-06-01
> 待 Codex 论证后，由老板 + Reasonix Leader 终签
