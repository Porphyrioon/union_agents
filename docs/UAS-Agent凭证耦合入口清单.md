# UAS Agent 凭证耦合入口清单

> **目的**：记录 UnionAgents 系统中所有涉及 API Key、Token、密码、数据库连接串等敏感凭证的耦合入口，以便后续进行凭证剥离（Secrets Injection / Vault Integration）改造。
>
> **原则**：本文档**不记录任何真实凭证值**，仅描述凭证的获取方式、使用位置和耦合类型。

---

## 1. 总览

| 凭证类别 | 来源方式 | 涉及组件 | 风险等级 |
|---------|---------|---------|---------|
| DeepSeek API Key | 环境变量 `DEEPSEEK_API_KEY` | agent, worker, hub_worker | 🔴 高 |
| 数据库连接串 | 环境变量 `DATABASE_URL` | orchestrator, scanner | 🔴 高 |
| Auth Secret | 环境变量 `AUTH_SECRET` | .env 配置 | 🟡 中 |
| Auth Password | 环境变量 `AUTH_PASSWORD` | .env 配置 | 🟡 中 |
| Embedding API Key | 环境变量 `EMBEDDING_API_KEY` | .env 配置 | 🟡 中 |
| Launcher Token | 环境变量 `LAUNCHER_TOKEN` | launcher/daemon | 🟡 中 |
| Claude Code CLI | 本地 OAuth 订阅（非 API Key） | cc-agent, cc_worker | 🟢 低 |

---

## 2. 详细耦合入口

### 2.1 DeepSeek API Key

**环境变量**：`DEEPSEEK_API_KEY`

| 文件 | 行号 | 使用方式 | 说明 |
|------|------|---------|------|
| `packages/agent/src/cli.ts` | L72 | `process.env['DEEPSEEK_API_KEY'] ?? ''` | 从环境变量读取，注入 `AgentConfig.apiKey` |
| `packages/agent/src/deepseek.ts` | L42 | `Authorization: Bearer ${this.cfg.apiKey}` | 在 HTTP Header 中直接传递 |
| `worker/executor.py` | L16 | `__init__(self, workspace, api_key)` | 构造函数接收，在 `_deepseek()` 中用于 Bearer Token |
| `worker/worker_cli.py` | L100 | `os.environ.get("DEEPSEEK_API_KEY", "")` | 从环境变量读取，传给 `CodingExecutor` |
| `worker/hub_worker.py` | L24 | `os.environ.get("DEEPSEEK_API_KEY", "")` | 模块级全局变量，在 `deepseek_chat()` 中用于 Bearer Token |

**耦合类型**：`process.env` / `os.environ` 直接读取 → 内存变量 → HTTP Header

---

### 2.2 数据库连接串

**环境变量**：`DATABASE_URL`

| 文件 | 行号 | 使用方式 | 说明 |
|------|------|---------|------|
| `orchestrator/main.py` | L27 | `os.environ.get("DATABASE_URL_ENV", ...)` | 模块级常量，`database_url()` 函数返回 |
| `orchestrator/main.py` | L97 | `def database_url()` | FastAPI `Depends` 注入到每个 DB 请求 |
| `orchestrator/scanner.py` | L37 | `psycopg.connect(database_url, ...)` | 后台扫描器直接连接 |

**耦合类型**：`os.environ` 读取 → FastAPI Depends 注入 → psycopg 直连

---

### 2.3 Auth Secret & Password

**环境变量**：`AUTH_SECRET`, `AUTH_PASSWORD`

| 文件 | 行号 | 使用方式 | 说明 |
|------|------|---------|------|
| `.env` | L2-L3 | `AUTH_SECRET=...`, `AUTH_PASSWORD=***` | 仅存在于 .env 文件中，当前代码未引用 |

**耦合类型**：仅配置存在，代码中尚未使用（预留）

---

### 2.4 Embedding API Key (SiliconFlow)

**环境变量**：`EMBEDDING_API_KEY`

| 文件 | 行号 | 使用方式 | 说明 |
|------|------|---------|------|
| `.env` | L5 | `EMBEDDING_API_KEY=sk-...` | 仅存在于 .env 文件中，当前代码未引用 |

**耦合类型**：仅配置存在，代码中尚未使用（预留）

---

### 2.5 Launcher Token

**环境变量**：`LAUNCHER_TOKEN`

| 文件 | 行号 | 使用方式 | 说明 |
|------|------|---------|------|
| `launcher/daemon.py` | L262 | `os.environ.get("LAUNCHER_TOKEN", "")` | 用于 WebSocket 连接的 Bearer Token 校验 |
| `launcher/daemon.py` | L199 | `auth_header != f"Bearer {token}"` | 在 `_handler()` 中校验 Authorization 头 |

**耦合类型**：`os.environ` 读取 → 内存变量 → WebSocket 认证

---

### 2.6 Claude Code CLI (OAuth 订阅)

**凭证形式**：本地 OAuth 令牌（非 API Key），由 `claude` CLI 自行管理

| 文件 | 行号 | 使用方式 | 说明 |
|------|------|---------|------|
| `packages/cc-agent/src/cli.ts` | L30 | `cp.execSync('claude --version', ...)` | 验证 CLI 可用性 |
| `packages/cc-agent/src/session.ts` | L72 | `spawn('claude', ['-p', prompt, ...])` | 通过子进程调用 Claude CLI |
| `worker/cc_worker.py` | L108 | `subprocess.run(claude_command([...]), ...)` | 通过子进程调用 Claude CLI |
| `packages/agent/src/codex-session.ts` | L80 | `spawn(command, args, ...)` | 通过子进程调用 Codex CLI |

**耦合类型**：子进程调用（CLI 自行管理 OAuth 凭证），无 API Key 硬编码

---

## 3. 凭证传递路径图

```
┌─────────────────────────────────────────────────────────────────┐
│  .env 文件 / 环境变量                                            │
│                                                                 │
│  DEEPSEEK_API_KEY ──→ agent/src/cli.ts ──→ AgentConfig.apiKey   │
│                    ──→ worker/executor.py ──→ CodingExecutor     │
│                    ──→ worker/hub_worker.py ──→ deepseek_chat()  │
│                                                                 │
│  DATABASE_URL     ──→ orchestrator/main.py ──→ psycopg.connect   │
│                    ──→ orchestrator/scanner.py ──→ scan_loop()   │
│                                                                 │
│  LAUNCHER_TOKEN   ──→ launcher/daemon.py ──→ WS Auth 校验       │
│                                                                 │
│  AUTH_SECRET      ──→ .env (预留，代码未引用)                    │
│  AUTH_PASSWORD    ──→ .env (预留，代码未引用)                    │
│  EMBEDDING_API_KEY──→ .env (预留，代码未引用)                    │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. 凭证剥离建议

### 4.1 高优先级

| 凭证 | 建议方案 | 影响范围 |
|------|---------|---------|
| `DEEPSEEK_API_KEY` | 统一从 Vault/Secrets Manager 读取，通过环境变量注入，禁止代码内 fallback | agent, worker, hub_worker |
| `DATABASE_URL` | 同上，orchestrator 启动时注入 | orchestrator, scanner |

### 4.2 中优先级

| 凭证 | 建议方案 | 影响范围 |
|------|---------|---------|
| `LAUNCHER_TOKEN` | 启动时注入，支持从文件或 Vault 读取 | launcher/daemon |

### 4.3 低优先级

| 凭证 | 建议方案 | 影响范围 |
|------|---------|---------|
| Claude Code OAuth | 保持现状（CLI 自行管理） | cc-agent, cc_worker |
| Codex CLI | 保持现状（CLI 自行管理） | codex-session |

---

## 5. 安全注意事项

1. **禁止日志输出凭证**：所有组件在日志中不得输出 API Key、Token 或密码。
2. **禁止凭证硬编码**：所有凭证必须通过环境变量或安全注入方式获取。
3. **禁止凭证持久化**：`worker/executor.py` 中的 `_save_state()` 不得保存凭证。
4. **最小权限原则**：每个组件只应获取其必需的凭证。
5. **凭证轮换**：支持运行时凭证轮换（通过信号或健康检查触发重载）。

---

## 6. 小寇复核补充：Agent注册前置耦合

本轮追踪确认 `packages/agent/src/cli.ts` 曾在注册 Orchestrator 之前检查 `DEEPSEEK_API_KEY`。这会导致模型供应商凭证缺失时，Agent 无法先获得 `agent_id` 并进入 UAS 可观测状态。该点属于“模型 API Key 被误用为 Agent 有效性前置条件”的核心耦合。

已拆出最小修复方向：Agent 身份注册先于模型供应商凭证检查；注册 capabilities 显式携带 `provider_auth`；缺少模型凭证时不得声明 `coding:true`，并以 `blocked_auth`/非执行状态暴露，而不是注册前失败。

---

*本文档由 Reasonix 自动生成，基于对 UnionAgents 代码库的静态分析。*
*生成时间：2026-06-04；小寇复核并用于后续解耦实施。*
