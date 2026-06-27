# OB 鉴权层设计（公网部署前置 Spec）

| 项 | 内容 |
|---|---|
| 作者 | C1 (Claude Opus 4.8) |
| 日期 | 2026-06-27 |
| 性质 | 编码前 Spec——定义 OB 公网部署的鉴权层；本文是实现依据，不是复核意见 |
| 触发 | 用户 2026-06-27 确认 PWA 形态需"远程/手机访问"→ OB 必须公网部署 → 公网前必须有鉴权 |
| 上游依据 | `docs/decisions-20260627-ob-m1-convergence.md`（M1 边界）+ 安全立场（basic 物理隔离 / pro 加固） |
| 适用范围 | `cmd/ob`（Go 后端 + PWA 前端 `D:\omima_beside\omima-cockpit`）。Gateway/Orchestrator 不在改造范围 |
| 代码基准 | `cmd/ob/main.go` 路由表 line 137-148、中间件链 line 150、监听 line 151-156（commit HEAD 含 ACAO 移除） |
| 部署门禁 | **本鉴权层落地前，`handoff-c1-20260624.md` §2.3 的 JD-ECS HTTPS/wss 部署 spec 冻结，不得先行上线** |

---

## 0. 诚实约束

- 本文只定义鉴权层。**不写业务代码**——实现留给后续任务（顺序见 §9）。
- 路由名、中间件链、监听配置来自 `cmd/ob/main.go` 静态核对，非推测。
- Tauri 桌面形态不受本文影响——走 IPC，不经 HTTP API。鉴权只对 HTTP 形态生效。

---

## 1. 威胁模型

### 1.1 形态切换改变了前提

| 形态 | transport | 端口暴露 | 安全前提 |
|---|---|---|---|
| Tauri 桌面 | `transport/tauri.js`（Rust IPC） | 端口不出本机 | basic 档：物理隔离成立 |
| PWA 本机 | `transport/http.js` | localhost:19800 | 本机信任，localhost CORS 风险 |
| **PWA 公网** | `transport/http.js` | nginx → :19800 | **物理隔离失效，必须设门** |

PWA 公网 = 单操作者通信控制台挂网。**威胁**：任何能路由到该服务的网络主体，在无鉴权下可：
1. 读取全部 agent 通信（`/api/chat/messages`、`/api/chat/stream`）；
2. 冒充"老板"向任意 agent 发指令（`/api/chat/send`）；
3. 读写 OB 配置（`/api/config`）。

### 1.2 已止血项

`/api/chat/stream` 的 `Access-Control-Allow-Origin: *` 已移除（commit HEAD）。这堵住了"操作者浏览器里恶意页面跨域 EventSource 读流"。但**无鉴权本身**仍是裸奔——本 spec 解决根因。

---

## 2. 设计决策

### 2.1 Cookie-session（已定，非偏好）

采用 **httpOnly + Secure + SameSite=Strict 会话 cookie**，理由是硬约束：

- **EventSource(SSE) 无法设 `Authorization` header**。Bearer 方案下 SSE 只能把 token 塞 query string——违反铁律（密钥不进 URL：会落 nginx 日志 / 浏览器历史 / Referer）。Cookie 随 SSE 自动携带，天然解决。
- `SameSite=Strict` 基本消灭跨站 CSRF，于是 CORS 可整体不需要——PWA 经 nginx 与后端同源。
- 单操作者场景，无需多用户/多租户会话体系，cookie-session 是最小正确解。

### 2.2 不做的事（避免过度边界化）

- 不做多用户 / RBAC / 用户表——单操作者（老板）。
- 不做 OAuth / SSO——M1 通信手台不引入第三方身份。
- 不做密钥轮换基础设施——M1 用单一操作者口令 + 会话过期。
- 不在 OB 内做 TLS——nginx 终止（§2.3 部署 spec 负责）。

---

## 3. 组件

### 3.1 操作者口令来源

OB 读取操作者口令，**与 gateway_password 分离**（gateway 是 OB→Gateway 的下游凭证，操作者口令是用户→OB 的上游凭证，不复用）：

- 来源：环境变量 `OB_OPERATOR_PASSWORD`（与 OB 现有 env 配置风格一致，参 `UA_AGENT_ID` line 94）。
- 未设置时行为：**OB 拒绝以 HTTP 公网形态启动**（fail-closed）。Tauri 形态不读此变量。
- 口令以明文 env 注入由部署侧（systemd `EnvironmentFile`）负责，不写入仓库、配置文件或日志。

### 3.2 会话存储

- 内存 map：`sessionID → expiry`，`sync.Mutex` 保护（与 `chatMsgMu` 同模式）。
- `sessionID`：`crypto/rand` 32 字节 → base64url。**不可用 `math/rand`**。
- 过期：默认 7 天滑动；可 env `OB_SESSION_TTL` 覆盖。OB 重启会话全失效（内存态，可接受——单操作者重新登录成本低）。

### 3.3 登录端点

```
POST /api/auth/login
Request:  { "password": "..." }
Response 200: Set-Cookie: ob_session=<id>; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=<ttl>
              Body: { "ok": true }
Response 401: { "error": "invalid password" }   // 文案不区分"用户不存在/密码错"
```

- 口令比对用 `crypto/subtle.ConstantTimeCompare`，防时序侧信道。
- **登录限速**：同 IP 失败 N 次（默认 5）后冷却（默认 60s）。内存计数即可，M1 不引入 Redis。

### 3.4 登出端点

```
POST /api/auth/logout   →  删会话 + 过期 cookie。始终 200。
```

### 3.5 鉴权中间件

插入现有中间件链（line 150）：

```go
handler := authMiddleware(loggingMiddleware(mux))
```

- 校验 `ob_session` cookie → 查会话表 → 未过期则放行，否则 401。
- **放行清单**（无需会话）：`POST /api/auth/login`、`GET /api/health`、`GET /`（静态前端，让登录页能加载）+ 前端静态资源。
- **全门禁**（需会话）：`/api/agents`、`/api/tasks`、`/api/config`(GET+PUT)、`/api/system/lamp`、`/api/chat/send`、`/api/chat/messages`、`/api/chat/stream`、`/api/orchestrator/*`。
- **开关契约（实现已落地，较 spec 初稿精简）**：不引入独立的 `OB_AUTH_DISABLED`。鉴权"开"等价于"`OB_OPERATOR_PASSWORD` 已设"。本机/Tauri 不设密码 = 开放（无摩擦，`slog.Warn` 一行启动告警）；公网模式 `OB_BIND_PUBLIC=1` 无密码 = 拒绝启动（fail-closed）。即"想本机裸跑就别设密码，想公网就必须设密码"，无需第三个开关。

### 3.6 纵深防御：Origin 校验

所有 mutating 请求（`POST /api/chat/send`、`PUT /api/config`、`POST /api/auth/*`）额外校验 `Origin`/`Referer` 头属于部署 origin 白名单（env `OB_ALLOWED_ORIGIN`）。SameSite=Strict 漏网的边角由此兜底。GET 不强制（同源读已由 cookie + SameSite 保护）。

---

## 4. 前端改动（cockpit `transport/http.js` + 壳层）

1. **登录页**：无会话时 `/api/*` 返回 401 → 前端跳登录视图，提交口令到 `/api/auth/login`。
2. **fetch 带 cookie**：所有 `_obURL` fetch 加 `credentials: "include"`（[http.js:90](src/transport/http.js:90) 等）。
3. **SSE 带 cookie**：`new EventSource(url, { withCredentials: true })`。
4. **401 拦截**：fetch 包装层遇 401 → 清登录态 → 回登录页，不静默吞。
5. **Tauri 形态零改动**：`transport/tauri.js` 不碰 HTTP，无登录流程。
6. **`_wsURL` 的 token query**（[http.js:76-82](src/transport/http.js:76)）：Gateway WS 鉴权是独立轨（app_id/token），不在本 spec 范围；但需确认该 token 不是 OB 操作者口令，避免混淆两套凭证。

---

## 5. 与 nginx / TLS 的关系

- nginx 终止 TLS（§2.3 部署 spec），反代 `/`、`/api/*`、`/ws` 到 OB :19800，**同源**。
- cookie `Secure` 标志依赖 nginx 的 HTTPS——明文 http 下 `Secure` cookie 不下发，登录会失败（这是预期：公网形态必须 HTTPS）。
- nginx 需透传 `Cookie`、`Origin` 头，且**不得**缓存 `/api/*`。

---

## 6. 验收判据

| # | 判据 | 验收命令 |
|---|---|---|
| A1 | 无会话访问 `/api/chat/messages` 返回 401 | `go test ./cmd/ob -run TestAuthGatesProtectedRoutes` |
| A2 | 错误口令 `/api/auth/login` 返回 401，不下发 cookie | `TestAuthLoginRejectsBadPassword` |
| A3 | 正确口令下发 `HttpOnly; Secure; SameSite=Strict` cookie | `TestAuthLoginSetsSecureCookie`（断言三标志全在） |
| A4 | 持有效会话 cookie 可访问全部 protected 路由（含 SSE） | `TestAuthSessionGrantsAccess` |
| A5 | 口令比对为常量时间 | 代码审查：`subtle.ConstantTimeCompare` |
| A6 | sessionID 来自 `crypto/rand` | 代码审查：无 `math/rand` 于会话路径 |
| A7 | 登录限速：第 6 次失败被冷却 | `TestAuthLoginRateLimit` |
| A8 | mutating 请求 Origin 不在白名单时拒绝 | `TestAuthOriginCheckOnMutating` |
| A9 | 公网模式（`OB_BIND_PUBLIC=1`）无密码时拒绝启动 | `TestAuthFailClosedWithoutSecret` ✅ |
| A10 | 本机无密码时放行（开放）且 `slog.Warn` 告警 | `TestAuthDisabledIsOpen` ✅ + 启动日志 |
| A11 | 日志/SSE 不含口令、sessionID 明文 | 代码审查：`slog` 与 SSE marshal 路径 |
| A12 | 现有 SSE/chat 基线测试不回归 | `go test ./cmd/ob -race -count=10` ✅ |

> **实现状态（2026-06-27，C1）**：后端鉴权层（spec §9 step 1-5）已实现并测过——`cmd/ob/auth.go` + `cmd/ob/auth_test.go`，main.go 接线（initAuthConfig + 2 路由 + authMiddleware）。A1-A10 单测全过，全量 `-race -count=10` 24 测试函数零竞争。**剩余**：step 6 前端登录页 + `credentials:include`/SSE `withCredentials`（cockpit `transport/http.js`）、step 7 nginx 同源反代配置。A5(常量时间)/A6(crypto/rand)/A11(无密钥泄漏) 已在代码体现，A6 有 `TestSessionIDIsRandom` 佐证。

### 6.1 禁止交付标准

- 口令或 sessionID 进 URL/query/日志；
- 用 `math/rand` 生成 sessionID；
- 明文比对口令（非常量时间）；
- 公网部署却允许 `OB_AUTH_DISABLED`；
- 破坏现有 Gateway/WSS/SSE 主链或 Tauri IPC 形态。

---

## 7. M-staging

| 项 | 阶段 | 说明 |
|---|---|---|
| 单操作者口令 + 会话 cookie | **本 spec（M1.5）** | 公网部署前置 |
| 限速 + Origin 校验 | 本 spec | 纵深防御 |
| 会话持久化（重启不失效） | M2 | 内存态 → 文件/嵌入式 KV |
| 密钥轮换 / 多设备会话管理 | M2/M3 | |
| 二要素 / 设备绑定 | M3 | 远程访问加固 |

---

## 8. 开放问题（实现者需确认）

1. **静态前端是否需登录页 gate**：`GET /` 放行让登录页加载，但登录页之外的 JS bundle 是否含敏感默认值？需确认 bundle 不内嵌口令/密钥。
2. **Gateway WS token 与操作者口令的关系**：`_wsURL` 仍把 Gateway token 放 query（[http.js:79](src/transport/http.js:79)）。这是 Gateway 既有鉴权轨，本 spec 不改；但公网下 Gateway WS 也经 nginx，需确认 Gateway 侧 token 暴露面是否需同步收紧（可能触发独立 spec）。
3. **`WriteTimeout: 30s`（[main.go:155](cmd/ob/main.go:155)）对 SSE 的影响**：长连 SSE 在 30s 写超时下可能被服务端断开，靠前端 3s 重连续命。鉴权层不引入此问题，但实现 SSE 改动时需留意，避免会话校验放大重连风暴。

---

## 9. 实现顺序（本文档不执行，仅作编码依据）

1. 会话存储 + `crypto/rand` sessionID + 过期（§3.2）——数据载体先行。
2. `/api/auth/login` + `/api/auth/logout`（§3.3-3.4），含常量时间比对 + 限速。
3. `authMiddleware` 插入中间件链 + 放行清单（§3.5）。
4. fail-closed 启动校验 + `OB_AUTH_DISABLED` 逃生门（§3.1、§3.5）。
5. Origin 校验中间件（§3.6）。
6. 前端 `transport/http.js` 加 `credentials:include` + SSE `withCredentials` + 401 拦截 + 登录页（§4）。
7. nginx 配置确认同源反代 + 透传 cookie/origin（§5）。
8. 验收 A1-A12（§6）。

顺序原则：先把后端门禁做稳并测过，再做前端登录 UI。不得从登录页 UI 开始。

---

签名：**C1 (Claude Opus 4.8)**，2026-06-27

> 本文为编码前 Spec，未运行任何鉴权代码（尚未实现）。路由名/行号来自 `cmd/ob/main.go` 静态核对。前端行号来自 `D:\omima_beside\omima-cockpit\src\transport\http.js`。实现留给后续任务（X1）。
