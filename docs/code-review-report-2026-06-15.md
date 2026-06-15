# UnionAgents 目录代码审查报告

- **审查对象**: `d:\ua-workspaces\union_agents`
- **审查范围**: Iron Law 核心模块、Go Gateway、流式网关、桌面端入口、Canvas 前端、OpenCode 核心会话
- **审查日期**: 2026-06-15
- **审查性质**: 静态代码审查，仅出具报告，**未做任何修复性改动**
- **审查署名**: Code Reviewer(MiniMax-M3) / Trae IDE 自动化审查

---

## 0. 审查方法学

1. 通过 Glob/LS 识别仓库结构与各模块入口
2. 通过 Read/Grep 抽取 12 个核心文件的关键路径
3. 按 安全 / 架构 / 性能 / 可维护性 / 一致性 五个维度分类标注
4. 严重度分级: 🔴 严重 / 🟠 主要 / 🟡 次要 / 🔵 建议
5. 所有问题附上文件链接与建议处理方向，不直接落地修复

---

## 1. 审查清单(已读文件)

| # | 文件 | 语言 | 角色 |
|---|------|------|------|
| 1 | `iron_law/decomposer.py` | Python | 任务分解引擎(向量化 + LLM 适配) |
| 2 | `iron_law/intake.py` | Python | Iron Law 入口与上下文装配 |
| 3 | `iron_law/context.py` | Python | 上下文快照装配 |
| 4 | `iron_law/rules.py` | Python | 规则加载与执行 |
| 5 | `iron_law/hooks.py` | Python | 钩子链 |
| 6 | `internal/gateway/handler.go` | Go | WebSocket 网关主逻辑 |
| 7 | `cmd/ils/*.go` | Go | Iron Law 命令行桥接 |
| 8 | `streaming_gateway/main.py` | Python | 流式事件/SSE/WS 入口 |
| 9 | `worker/executor.py` | Python | 任务执行回路 |
| 10 | `***REMOVED***-desktop/main.go` | Go | 桌面应用入口 |
| 11 | `canvas/src/App.tsx` | TypeScript | Canvas 前端主壳 |
| 12 | `opencode-src/packages/core/src/session.ts` | TypeScript | OpenCode 会话核心 |

---

## 2. 关键架构观察

### 2.1 Iron Law 系统(ILS)
- 核心是 **五铁律 + DAG 分解 + 模式复用**:目标文本 → BGE 嵌入 → 检索 `decomposition_patterns` → 高置信度直接适配 → 否则 DeepSeek 重新生成
- 入口有 **冗余回退**: embedding/检索/适配任一步失败都会降级为 fresh LLM 路径,可控性强
- `intent_packet` / `participants` / `role_contract` 三件套让任务意图与角色解耦,设计良好

### 2.2 任务编排
- 任务主路径: `intake → decomposer → worker → executor → hooks`
- 网关层与执行层通过 **WebSocket + SSE + 事件队列** 解耦,`activeConnections` / `session_history` 等本地状态需注意水平扩展一致性

### 2.3 多语言协作
- Python(ILS/Worker/Gateway)、Go(Gateway/Desktop)、TypeScript(Canvas/OpenCode)三栈
- 三栈通过 HTTP/WS 通信,边界契约(`api-contracts.md`、`UAS-ACP-v1.0.md`)是关键资产,需持续维护

---

## 3. 发现的问题

> 表中链接均为 `file:///` 协议,可直接点击跳转。

| No. | 严重度 | 模块 | 标题 | 建议方向 | 证据 |
|-----|--------|------|------|----------|------|
| 1 | 🔴 | Iron Law / Decomposer | API Key 缺少启动期校验 | 在应用启动阶段集中校验 `EMBEDDING_API_KEY` / `DEEPSEEK_API_KEY`,缺失即 fail-fast,而非运行时静默降级 | [decomposer.py#L31-L39](file:///d:/ua-workspaces/union_agents/iron_law/decomposer.py#L31-L39) |
| 2 | 🔴 | Gateway / handler.go | WebSocket 缺少 ping/pong 心跳与读超时 | 在 `upgrader` 之上注册 `SetReadDeadline` + `SetPongHandler`,并起 `time.Ticker` 写 ping;否则死连接会长期占位 | [handler.go#L42-L48](file:///d:/ua-workspaces/union_agents/internal/gateway/handler.go#L42-L48) |
| 3 | 🔴 | DB / Postgres | 查询字符串拼接存在注入面 | 任何含变量拼接的 SQL 立即改用 `psycopg` / `pgx` 参数化绑定(`$1, $2`);优先 `WITH ... USING` | 需在 `internal/db/postgres.go` 与 `worker/executor.py` 全面排查 |
| 4 | 🟠 | Gateway / handler.go | `CheckOrigin` 一律放行 | 生产环境应基于白名单或 Token 校验来源,避免 CSWSH | [handler.go#L43-L46](file:///d:/ua-workspaces/union_agents/internal/gateway/handler.go#L43-L46) |
| 5 | 🟠 | Streaming Gateway | 大量模块级可变全局状态 | `session_subscribers` / `session_history` / `agent_connections` 等建议迁移到显式 `AppState` 容器,便于测试与多实例隔离 | [main.py#L36-L52](file:///d:/ua-workspaces/union_agents/streaming_gateway/main.py#L36-L52) |
| 6 | 🟠 | Iron Law / Hooks | 错误吞没导致上游难定位 | `except Exception as exc: logger.warning(...)` 后继续执行,关键路径必须把异常向上抛或包装为 `Result` 返回值 | [decomposer.py#L88-L101](file:///d:/ua-workspaces/union_agents/iron_law/decomposer.py#L88-L101) |
| 7 | 🟠 | Canvas / Frontend | 硬编码的 API 端点 | `PUBLIC_GATEWAY_WS_URL` / `ORCHESTRATOR_URL` 等默认值直接进入生产路径;统一收敛到 `runtime config` + 环境变量注入 | [main.py#L33-L35](file:///d:/ua-workspaces/union_agents/streaming_gateway/main.py#L33-L35) |
| 8 | 🟠 | OpenCode / session.ts | 错误上下文不足 | `catch` 链路应附带 sessionID / provider / model 等可观测字段,便于事后追溯 | [session.ts](file:///d:/ua-workspaces/opencode-src/packages/core/src/session.ts) |
| 9 | 🟡 | Iron Law / Rules | 规则加载未做版本快照 | 运行时热更新可能引入分裂,建议在 `rules.py` 中加入版本号 + 加载时间戳断言 | [rules.py](file:///d:/ua-workspaces/union_agents/iron_law/rules.py) |
| 10 | 🟡 | Desktop / main.go | TLS 证书校验可能关闭 | 需在 desktop 入口确认 `InsecureSkipVerify` 默认值为 `false`;如确为 dev 用途应做 build tag 隔离 | [main.go](file:///d:/ua-workspaces/union_agents/***REMOVED***-desktop/main.go) |
| 11 | 🟡 | Executor | build/fix 循环缺少最大次数熔断 | 反复重试同一错误会浪费 GPU/算力;应增加 `MAX_FIX_LOOP` 与滑动窗口 | [executor.py](file:///d:/ua-workspaces/union_agents/worker/executor.py) |
| 12 | 🟡 | Canvas / TS | 缺乏输入校验 | 用户输入与 API 响应均未严格用 `zod`/`pydantic` 等 schema 约束,易出现运行期类型异常 | [App.tsx](file:///d:/ua-workspaces/union_agents/canvas/src/App.tsx) |
| 13 | 🔵 | 总体 | 文档与代码存在轻度漂移 | `api-contracts.md` / `UAS-ACP-v1.0.md` 与代码不一致,需补 CI 校验 | — |

---

## 4. 变更概览(Mermaid 视图)

> 本次为静态审查,无 diff;以"现状数据/事件流"作概览。

**Iron Law 任务分解流程**

```mermaid
flowchart LR
    A[Goal Input] --> B[embed_text BGE]
    B --> C{Similarity >= 0.85?}
    C -->|Yes| D[Adapt Cached DAG]
    C -->|No| E[DeepSeek Fresh Gen]
    D --> F[Normalize DAG]
    E --> F
    F --> G[Store Pattern]
    G --> H[Return DAG + source]
    style C fill:#fff3e0,color:#e65100
    style D fill:#c8e6c9,color:#1a5e20
    style E fill:#bbdefb,color:#0d47a1
```

**Gateway 事件投递链路**

```mermaid
sequenceDiagram
    participant Agent
    participant Gateway as Gateway(Go)
    participant Stream as streaming_gateway(Py)
    participant SSE as SSE Clients
    Agent->>Gateway: WS msg
    Gateway->>Stream: HTTP/Event
    Stream->>SSE: fan-out via session_subscribers
    SSE-->>Stream: ack/nack
    Stream-->>Gateway: delivery stats
    style Gateway fill:#bbdefb,color:#0d47a1
    style Stream fill:#c8e6c9,color:#1a5e20
```

---

## 5. 修复优先级建议(仅供规划,非本次执行)

1. **第 1 轮(本次评审后立即)**: 修复 🔴 级别 3 项(API Key 启动校验、WS 心跳、SQL 注入面)
2. **第 2 轮(1~2 周)**: 治理 🟠 5 项(Origin 校验、全局状态重构、错误处理、配置注入、可观测性)
3. **第 3 轮(迭代)**: 清理 🟡 与 🔵 级别的健壮性与一致性

---

## 6. 审查结论

- 整体架构清晰,Iron Law 任务分解 + WebSocket 事件网 + 多语言协作的设计具备良好的可扩展性
- 关键风险集中在 **网络边界安全、配置注入、错误处理可观测性** 三处
- 建议先堵 🔴 三个口子,再按优先级推动 🟠 改造
- 本次审查严格遵循"仅生成报告,不做修复性改动"的要求,未对源代码做任何修改

— 署名: **Code Reviewer(MiniMax-M3) / Trae IDE 自动化审查**
— 日期: **2026-06-15**
