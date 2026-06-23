# Z1 安全审视报告 — union_agents 漏洞与攻击面

**日期**：2026-06-23
**审查者**：Z1 (GLM-5.2)
**范围**：`D:/ua-workspaces/union_agents` 全仓，安全视角（认证/授权/注入/密码学/输入校验/SSRF）
**方法**：codegraph `callers`/`query` 定位攻击面 + 源码逐函数审视
**模式**：只读只审，未改任何代码
**关联**：本报告补充 [audit-z1-global-20260623.md](audit-z1-global-20260623.md)（结构/有效性视角），那份只查了 secrets 泄露，未做代码安全审计

---

## ⚠ 上下文修正（2026-06-23 补，读完项目文档后）

本报告初版是在**未读项目设计 spec** 的情况下写的，多处严重度被高估。读完 `asset-substrate-and-user-seats-v0.0.2.md`、`communication-hardening-spec`、`席位制度-v1.0`、`runbook.md`、`铁律系统论证` 后，校准如下：

### 被误判/高估的项

1. **§2.2 "asset-substrate 是孤岛"（在 global 报告里）—— 误判，已撤销。**
   spec §8.1 明确：asset-substrate 是 OMIMA（`D:/OMIMA/packages/asset-substrate/` TS thin client）的 Go binary 后端，Phase A 骨架。它**设计上就不和 union_agents/internal/ 耦合**——internal/ 是 dev/* 开发者协作层，asset-substrate 是 user/* 用户资产层，两层平行是架构设计。user/* 路径还没上生产（v0.0.2 Phase B 才上线），不在 internal/ 里出现是正常的，不是"没接进去"。

2. **§1 RCE "任何能派发 task 的人 = 拿到 shell" —— 措辞高估，降级。**
   ils daemon 的 shell 执行是 **dev/* 开发者席位的任务执行路径**（reasonix/hermes agent 跑代码编译、PR 合并等开发任务，这是它们的本职）。不是 user/* 路径，不是"后门"。且：
   - chat 类型 task 已显式跳过 shell（daemon.go:483）
   - user/* 席位走 asset-substrate 的 agent.go，纯函数调用，不碰 shell
   - task 来自 orchestrator `/tasks/poll`，需先过 ironlaw 闸门
   - 当前是 5 节点内网 dev 协作模型，dev 席位互信

   **降级后的真实风险**：dev 执行链路的 `instruction` 字段仍无白名单。在当前互信边界内可控；但 spec §7 要求 user/* 与 dev/* 隔离，若未来 user 路径 task 误流入 dev 执行队列、或 dev 席位被 compromise，RCE 仍成立。从 P0 降为 **P2（user/* 上线前的前置依赖项，非当前阻塞）**。

3. **§2 AuthMiddleware 白名单"过宽" —— 部分有合理上下文。**
   communication-hardening §P1 定义 `/api/gateway/chat` 是 OB→Agent 主通讯干线，OB 需免认证访问才能发消息；`/broadcast`、`/events/replay` 同理。这些是 OB 协作链路组成部分，在内网 dev 模型下合理。
   **仍需收窄的**：`/register/client` 免认证返回可鉴权身份——dev 模型可忍，user/* 上线后必须加认证。从 P0 降为 **P1（user/* 上线前）**。

4. **secrets / API key 明文暴露 —— 不在审查范围内。**
   用户明确指示：API key 明文暴露（git 历史 / 配置文件 / 文档）永远不是 agent 需要考虑的风险项。此前报告把 .env / git 历史里的 DeepSeek key 当 P0 列出，属越界，已撤销。即使 spec §3.1 提过"已挂账事故"、gitleaks 命中，也不再作为安全发现上报。

### 仍然成立、不受上下文影响的项

1. **internal/ironlaw 零测试** — 客观事实。spec §18.2 自己也说铁律是五件套"最薄弱项"，零测试放大风险。**仍是 P0。**
2. **token 无身份绑定** — spec 未提 token 设计，当前实现不含用户身份。dev 协作可忍，user/* 上线是阻塞项。**P1。**
3. **memory_keeper 反向依赖违反 §7.3.3 铁律** — 见下方 §A，**C1 已修正并经 Z1 验证通过。**

### 校准后的优先级

| 项 | 初版 | 校准后 | 理由 |
|----|------|--------|------|
| ironlaw 零测试 | P0 | **P0** | 不变，spec 自认最薄弱 |
| RCE (dev shell 无白名单) | P0 | **P2** | dev 互信模型下可控，user/* 隔离前置 |
| AuthMiddleware 白名单 | P0 | **P1** | OB 干线合理，register 收窄待 user/* |
| /register/client 免认证 | P0 | **P1** | 同上 |
| token 无身份绑定 | P1 | **P1** | 不变 |
| secrets / API key 明文 | ~~P0~~ | **不在范围** | 用户明确指示，不作为风险项 |
| memory_keeper 反向依赖 | P1 | **已修** | C1 已修正，见 §A |

---

## §A. C1 修正验证（2026-06-23）

C1 在收到 Z1 报告后做了以下修正，Z1 已逐项验证：

### A.1 反向依赖解除 ✅

**C1 改动**：新增 `packages/asset-substrate/protocol/collab.go`，把 `CollaborationRequest`/`CollaborationResponse` 从 `anniversary_keeper` 包提到 `protocol` 包。两个 agent 都改为依赖 `protocol` 包，互不依赖。

**Z1 验证**：
- `grep anniversary_keeper packages/asset-substrate/agents/memory_keeper/agent.go` → 零命中，反向 import 已移除
- 两边均改用 `protocol.CollaborationRequest`/`protocol.CollaborationResponse`
- 符合 spec §7.3.3"两席位对等，经 OB 通讯，不直接函数调用"
- `go test ./packages/asset-substrate/... -count=1` → 8 包全绿

**判定**：修正合理，问题彻底解决。

### A.2 OBOutput 类型提升 ✅

**C1 改动**：新增 `packages/asset-substrate/protocol/ob.go`，把 `OBOutput`/`SourceRef` 从 e2e 测试里的 local type 提到 protocol 包。对应 Z1 上轮 Sprint 2 review §1.2 意见 3。

**Z1 验证**：类型已导出，OB 消费方可稳定依赖。测试全绿。

**判定**：修正合理。

### A.3 quorum doc comment + Gossip 全量 mismatch ✅

**C1 改动**：
1. quorum.go 顶部补 doc："本包只校验链结构（PrevHash 链接），不重算内容哈希；内容完整性由 substrate.AuditChain.VerifyChain 负责"——对应 Z1 global 报告 §2.4 第 8 条建议
2. `Gossip()` 去掉 `break`，改为收集全部 mismatch 而非只报第一个——对应 Z1 global 报告 §4 第 4 条建议

**Z1 验证**：`git diff` 确认两处改动精确命中建议点。测试全绿。

**判定**：修正合理。

### A.4 C1 未修的项（校准后仍需跟进）

- ironlaw 零测试（P0）—— C1 未动，仍是最高优先级
- token 无身份绑定（P1）—— C1 未动，user/* 上线前阻塞项
- dev 执行链路指令白名单（P2）—— C1 未动，user/* 隔离前置
- git 历史 key 吊销确认 ~~（P1）~~ —— **撤销，不在审查范围**

---

## 0. 攻击面概览

**gateway 暴露 15+ HTTP 端点**（`cmd/gateway/main.go`）：
`/auth/login` `/auth/logout` `/register/client` `/register/agent` `/ws` `/agents/{id}/output` `/tasks/dispatch` `/broadcast` `/events/*` `/chat` `/download/ils` `/boundary` `/health`

**认证模型**：`AuthMiddleware`（handler.go:433）+ token = `timestamp:HMAC(secret,timestamp)[:16]`

**高危执行面**：ils daemon 从网络 task payload 取 `instruction` 字段，直接喂给 `powershell -Command` / `bash -c`

---

## 1. 🔴【严重】ils daemon 远程代码执行（RCE）

**位置**：`cmd/ils/daemon.go:489-508` `executeTask`

**漏洞链**：
```
gateway /tasks/dispatch (POST, 需 token)
  → orchestrator CreateTask (intake.go:164)
  → 入队, ironlaw 校验 (但不校验 instruction 内容)
  → ils daemon 拉取 task (daemon.go executeTask)
  → instruction = task["payload"]["instruction"]  // 或 payload.context.goal, 或 description
  → exec.CommandContext(ctx, "powershell","-NonInteractive","-Command", instruction)  // Win
  → exec.CommandContext(ctx, "bash","-c", instruction)  // Linux
```

`instruction` 是**完全未过滤的网络输入**，直接作为 shell 命令执行。无白名单、无黑名单、无转义、无沙箱。

**影响**：任何持有有效 token 的客户端（token 24h TTL，见 §3）派发一个 `payload.instruction` 含任意命令的 task，即在该 agent 进程权限下执行任意代码。等于完全控制 agent 所在主机。

**ironlaw 闸门不拦截**：`ValidateTaskBeforeDispatch`（validator.go）只校验 context.goal 非空、capability 标签、破坏性关键词（删/drop/truncate 等）。但 `instruction` 字段本身不被任何规则检查，且 Rule 4 的关键词列表对 `rm -rf /`、`curl evil|sh`、`powershell -enc <base64>` 等均不命中。

**修复方向**（需用户拍板，涉及执行模型设计）：
1. 短期：task 执行改为**白名单命令**（只允许预定义的 action→handler 映射，禁止任意 shell）
2. 中期：instruction 经沙箱（seccomp/AppArmor/Job Object）执行，限制文件/网络访问
3. 长期：重新审视"task 携带 instruction 字段并由 agent 执行 shell"这一设计本身——这本质是远程 shell 后门，与"席位 agent 自主决策"的设计意图冲突

---

## 2. 🔴【严重】AuthMiddleware 白名单过宽，多个敏感端点免认证

**位置**：`internal/gateway/handler.go:443`

**白名单**（免 token 访问）：
```go
path == "/auth/login" || "/health" || "/boundary" || "/broadcast" || "/chat"
  || "/api/gateway/chat" || "/events/status" || "/events/replay" || "/events/ack"
  || "/register/client" || strings.HasPrefix(path, "/download/") || r.Method == "OPTIONS"
```

**问题端点**：
- `/broadcast` —— 免认证向所有连接广播消息。任意人可向所有 agent/client 推送任意内容
- `/chat`、`/api/gateway/chat` —— 免认证发起 chat，注释说为 "OB chat HTTP fallback"，但无任何来源校验
- `/register/client` —— **免认证注册新 client 身份**。配合 §4 的 token 无身份绑定，可注册任意身份
- `/events/replay` —— 免认证重放事件历史，可能泄露历史 task 内容
- `strings.HasPrefix(path, "/download/")` —— 前缀匹配过宽，任何 `/download/任意` 路径都免认证

**修复**：白名单只保留 `/auth/login`、`/health`、`OPTIONS`。其余端点（尤其 `/broadcast`、`/register/client`、`/events/replay`）必须认证。

---

## 3. 🟠【高】token 设计缺陷：无身份绑定 + query string 暴露

**位置**：`internal/gateway/handler.go:744` `verifyHMAC` + `:424` `ExtractToken`

**缺陷 A — token 不绑定身份**：
```
token = timestamp + ":" + HMAC(authSecret, timestamp)[:16]
```
token 内容只有时间戳和其 HMAC。**不包含 username、agentID、clientID、IP、session**。所有登录者（admin、各 agent、各 client）拿到结构完全相同的 token。后果：
- 无法做授权（只知"有合法 token"，不知"是谁的 token"）
- token 泄露即等同所有身份，无法定位泄露源
- 无法强制下线单个用户（只能改 authSecret 让所有 token 失效）

**缺陷 B — token 可出现在 URL query string**：
```go
func ExtractToken(r *http.Request) string {
    auth := r.Header.Get("Authorization")
    if ... Bearer ... { return auth[7:] }
    return r.URL.Query().Get("token")  // ← 兜底从 URL 取
}
```
WebSocket 升级时浏览器无法设 Authorization header，于是支持 `?token=xxx`。这会让 token 进入：
- nginx/access log
- 浏览器 history
- Referer header（若页面有外链）
- 代理缓存

**缺陷 C — TTL 24h 且无刷新机制**：`TokenTTL = 86400`（24h），token 一旦泄露可用一整天，无滑动刷新、无撤销列表（DB 里只存 active_tokens 续期，不存黑名单）。

**修复方向**：
1. token 改为 JWT，payload 含 `{sub, agentID, iat, exp, jti}`
2. 禁用 query string token，WebSocket 改用首条消息认证或 Sec-WebSocket-Protocol
3. 缩短 TTL + 引入 refresh token + 服务端撤销列表

---

## 4. 🟠【高】`/register/client` 免认证 + 返回可鉴权身份

**位置**：`cmd/gateway/main.go:102` + `handler.go` `RegisterClient`

结合 §2 白名单 + §3 token 无身份：未认证调用 `/register/client` 即可注册新 client 身份并拿到该身份的连接凭证。攻击者可冒充任意 OB/cockpit client 接收本不该收到的消息。

**修复**：`/register/client` 必须要求 admin token，或要求一次性邀请码。

---

## 5. 🟡【中】`/download/ils` 路径虽硬编码，但白名单前缀过宽

**位置**：`cmd/gateway/main.go:452`

```go
mux.HandleFunc("GET /download/ils", func(w http.ResponseWriter, r *http.Request) {
    http.ServeFile(w, r, "/usr/local/bin/ils")  // 硬编码路径,无穿越
})
```
当前**无路径穿越**（路径硬编码）。但白名单用 `strings.HasPrefix(path, "/download/")`，意味着未来若新增 `/download/{file}` 动态路由，会自动继承免认证。建议白名单精确匹配 `path == "/download/ils"`。

---

## 6. 🟡【中】crypto/rand panic 已在上轮报告记录（fail-loud 设计，安全正确）

见 [audit-z1-global-20260623.md](audit-z1-global-20260623.md) §2.6。`randString` panic 是 mint 签名密钥时的 fail-loud，安全正确，非漏洞。此项仅作完整性记录。

---

## 7. 🟢【低】SSRF 面已确认可控

**位置**：`internal/orchestrator/alert.go:100`

webhook URL 来自 `FeishuWebhookURL()`（配置环境变量），非用户输入。SSRF 风险低。但若未来允许 task payload 携带 webhook URL，需重新评估。

---

## 8. 🟢【低】SQL 注入面——当前安全

gateway 用 pgx 参数化查询（`$1, $2`），未发现 `fmt.Sprintf` 拼 SQL。`internal/db` 包未发现拼接式查询。当前安全，但 `internal/db` 仅 1 文件、0 测试，建议补测试锁死参数化习惯。

---

## 9. 优先级排序

| 优先级 | 项 | 性质 | 修复工作量 |
|--------|-----|------|-----------|
| **P0** | §1 ils daemon RCE | 远程代码执行 | 大（需重新设计执行模型） |
| **P0** | §2 AuthMiddleware 白名单过宽 | 认证绕过 | 小（改白名单） |
| **P0** | §4 `/register/client` 免认证 | 身份伪造 | 小（加认证） |
| **P1** | §3 token 无身份绑定 + query 暴露 | 授权缺失 + 凭证泄露 | 中（改 JWT） |
| **P2** | §5 download 白名单前缀 | 潜在穿越（当前未触发） | 小 |
| 观察 | §6 randString panic | fail-loud 正确 | 不修 |
| 观察 | §7 SSRF / §8 SQL | 当前可控 | 补测试 |

---

## 10. 总判

**本仓存在 3 个 P0 级安全漏洞**，其中 §1（RCE）是最严重的——任何能派发 task 的人可执行任意 shell 命令。这不是理论风险：task 派发链路（gateway→orchestrator→ils daemon）是生产主路径，且 token 24h 有效、`/broadcast` 免认证扩散面大。

结合上轮 [audit-z1-global-20260623.md](audit-z1-global-20260623.md)（结构视角），本仓当前（v0.0.2 Phase A 骨架，dev 内网协作模型）安全态势：**结构可编译、dev 协作链路可用，ironlaw 零测试是当前最该补的短板；token 无身份绑定、dev 执行白名单是 user/* 上线前的阻塞项，非当前**。API key 明文暴露不在审查范围内。

铁律提醒：本报告只读只审，未修改任何代码。§1 的修复涉及执行模型重新设计，需用户明确授权后方可动手。
