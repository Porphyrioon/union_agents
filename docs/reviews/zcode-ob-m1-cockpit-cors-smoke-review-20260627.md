# Z1 审查：OB M1 cockpit 接入 + CORS + H5/H6 smoke 结果

| 项 | 内容 |
|---|---|
| 审查人 | ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2） |
| 日期 | 2026-06-27 |
| 审查对象 | X1 这轮接入工作：未提交的 CORS 改动（`cmd/ob/main.go` loggingMiddleware）+ H5/H6 E2E smoke 结果（`D:\Obsidian\agent-memory-hub\20-Agents\codex-memory\ob-m1-h5-h6-e2e-smoke-20260627.md`）+ failure-path 发现 |
| 审查依据 | `docs/specs/ob-m1-state-machine-and-acceptance-20260627.md` + `docs/decisions-20260627-ob-m1-convergence.md` §7.2 |
| 方法 | 实读未提交 diff + 全 `cmd/ob` 测试 + 对照 spec。行号基于当前 worktree HEAD `864ab5a` + 未提交改动 |

---

## 审查结论：附条件通过

**CORS 与 smoke 结果本身通过，但存在 1 项发布阻断（failure-path 状态语义），须修掉再编译 Tauri。**

拆开说：
- **H5/H6 E2E smoke**：通过。真实链路验证成立，spec §7.2 第 1 项满足。
- **CORS 接入**：通过（附 1 项 N 级安全观察）。改动正确，未破坏主链路。
- **failure-path 发现**：**发布阻断，未闭合**。这是 X1 自己发现的，Z1 确认成立。须先修再编译。

---

## 1. H5/H6 E2E smoke 结果（通过）

X1 报告：

| 链路 | event_id | target_connected | delivered | sent 最终 status | 回复内容 |
|---|---|---|---|---|---|
| H5 (`h5-hermes-aws-hk`) | `evt_49ae0fee56d7ffd6a004f69f` | true | 1 | acked | `OB_M1_h5-hermes-aws-hk_OK` |
| H6 (`h6-hermes-sz-aliyun`) | `evt_0abf0dc592deaa81beb034c8` | true | 1 | acked | `OB_M1_h6-hermes-aliyun_OK` |

聚合灯 `/api/system/lamp` 返回 `green`，`ready_agents=5/5`，Gateway connected。

**判定：通过。** 对照 spec §9.2 验收项：
- L1（端到端真实链路）✓——两个 Agent 都跑通，非 mock。
- L2（happy path `sending→accepted→acked`）✓——`target_connected:true`+`delivered:1`→`accepted`→收到回复→`acked`，与第三刀 `TestSSEAckedTransition` 路径一致。
- L4（不依赖 legacy）✓——ready_agents=5/5 表明用的是 `ils ws` 直连形态，非 Python responder。

**这是 M1 最有分量的验收**——之前三刀都是单元/集成测试，这是首次真实链路端到端。spec §9.1 前置依赖（H5/H6 切 `ils ws`）已满足。

---

## 2. CORS 接入（通过，附 N5 观察）

### 2.1 改动审查

未提交改动（`git diff cmd/ob/main.go`，loggingMiddleware）：

```go
func loggingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
+		w.Header().Set("Access-Control-Allow-Origin", "*")
+		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
+		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Accept")
+		if r.Method == http.MethodOptions {
+			w.WriteHeader(http.StatusNoContent)
+			return
+		}
		next.Serve(w, r)
		...
```

**判定：通过。**

- 放在 `loggingMiddleware`（所有路由都过它），统一生效，不在每个 handler 重复——结构正确。
- OPTIONS 预检直接返回 204，不进入业务 handler——预检语义对。
- 允许的 Methods/Header 覆盖 OB 现有 API（GET/POST + Content-Type）——够用。
- 不影响主链路——`go test ./cmd/ob -count=1` 全过（含三刀全部测试），CORS 头只加响应，不改请求处理。

> 注：此改动未提交。审查基于未提交 diff。X1 应在编译前 commit。

### 2.2 N5：`Allow-Origin: *` + OB 有 auth 的交互

OB 有认证（`UA_AUTH_TOKEN` `main.go:103`、`UA_AUTH_USERNAME`/`UA_AUTH_PASSWORD` `:924-925`）。`Access-Control-Allow-Origin: *` 允许任意源跨域访问 OB API。

- **本地桌面工具场景**：可接受。Tauri webview + 本地 dev server 需要宽松 CORS。OB 监听 localhost，外部网络默认访问不到。
- **风险点**：若 OB 绑定 `0.0.0.0` 或暴露到内网，任意网页可跨域调 OB API。但 OB 的 API 本就需 auth token（WS 连接要 BasicAuth），CORS 放宽不等于免认证——浏览器跨域请求仍会被 OB 的 auth 层拦。
- **判定：N5，非阻断。** 本地工具 `*` 是常规做法。建议生产部署文档注明"OB 监听地址应限 localhost，勿暴露公网"。

### 2.3 全测试不回归

```text
$ go test ./cmd/ob -count=1
ok  github.com/konspace/***REMOVED***-go/cmd/ob  0.716s
```

CORS 改动未破坏任何测试。wsclient 三基线 + 三刀测试全过。

---

## 3. failure-path 发现（发布阻断，未闭合）

### 3.1 X1 发现（成立）

X1 smoke：发给 `ob-m1-offline-smoke-target`，返回 `target_connected=false`、`delivered_to_connections=0`，但 OB 存成 `status=accepted`。

### 3.2 Z1 确认成立

实读代码确认根因（`cmd/ob/main.go:781-799`）：

```go
if receipt.Status == "" {
    receipt.Status = MessageStatusAccepted
}
...
cm := appendChatMessage(ChatMessage{
    ...
    Status:                 receipt.Status,   // :789 盲用 Gateway 的 "accepted"
    TargetConnected:        receipt.TargetConnected,        // 证据存了
    DeliveredToConnections: receipt.DeliveredToConnections, // 证据存了
    ...
})
```

而 Gateway `/chat`（`cmd/gateway/main.go:437-452`）**恒返回** `status:"accepted"`——无论是否投递。投递结果在 `target_connected`/`delivered_to_connections`。Gateway 还会 `StoreEventForReplay`（`:434`）把未投递消息进 replay 队列等重放，这是 Gateway 的设计，不是 bug。

**所以 OB 的 `accepted` 是盲目信任了 Gateway 的"已受理"，没据投递信号派生状态。** 这违反 spec §9.2 L3"目标 Agent 离线走 `failed`"，也违反 decisions §7.4"只显示 loading，不显示消息生命周期"精神（accepted 伪装成正常生命周期）。

### 3.3 为何是发布阻断

- 用户在 UI 发消息给离线 Agent，看到 `accepted`（绿灯/正常态），以为发出去了——实际没投递。这是功能性误导，不是边缘 case。
- smoke 已实锤（`target_connected:false` 仍 `accepted`），不是推测。
- spec L3 明确要求离线走 `failed`，当前实现违反 spec 验收项。

### 3.4 spec 也有 gap（非纯代码问题）

spec §2.2 迁移表只写：
```
sending ──/chat 2xx──→ accepted
sending ──/chat err/502/503──→ failed
```
只覆盖 HTTP 层。**没覆盖"2xx 但未投递"**——这是 spec 漏写的场景。X1 按字面 spec 实现没错，是 spec 该补。L3 已暗含正确预期（离线→failed），但 §2.2 迁移表没落地。

### 3.5 修正方向（供 X1，不写代码）

**只改 OB，Gateway 不动。** Gateway 的 `accepted`（恒返回）+ `target_connected`/`delivered`（真实投递）是合理分层契约：Gateway 管"受理+记录+尝试"，OB 管"据投递信号判成败"。改 Gateway 让未投递返回 `failed` 会破坏 replay 语义。

OB 修正（`handleChatSend` `:781-789`）：
1. 解析 receipt 后，据 `TargetConnected`/`DeliveredToConnections` 派生 `obStatus`：
   - 两者都非 nil 且 `*TargetConnected==false` 或 `*DeliveredToConnections==0` → `failed`，`FailureReason="target_offline"`。
   - 否则（含 nil 回退）→ `accepted`。
2. `Status` 用 `obStatus`，不用 `receipt.Status`。
3. `failed` 分支推 `status:"failed"` + 失败文案 workflow；不推"Gateway 已接收"。
4. HTTP 响应保持 200（Gateway 确实受理了），`status` 字段用 `obStatus`。
5. **nil 守卫关键**：`TargetConnected`/`DeliveredToConnections` 是指针（第一刀为 omitempty 吞零加的）。指针为 nil（Gateway 没返回该字段）按"投递未知"回退 `accepted`，不判 failed——避免老 Gateway 不返回字段时误杀。只有显式 `false`/`0` 才判 failed。
6. spec §2.2 迁移表 + L3 增补"2xx+未投递→failed"条款。

**防回归红线**：H5/H6 正路径（`target_connected:true`+`delivered:1`→`accepted`）绝不能被改坏。`TestChatSendAcceptsGatewayReceipt` 必须不回归。

### 3.6 验收判据（X1 实现后，Z1 复审）

| # | 判据 | 命令 |
|---|---|---|
| F1 | 离线目标（mock `accepted`+`target_connected:false`+`delivered:0`）→ ChatMessage.Status=="failed" | `go test ./cmd/ob -run TestChatSendOfflineTargetFailed -count=1` |
| F2 | F1 场景：`FailureReason=="target_offline"`，证据字段全保留 | 同 F1 追加断言 |
| F3 | F1 场景：OB 响应 `status:"failed"` 但 HTTP 200 | 同 F1 断言响应码 |
| F4 | 在线目标（`target_connected:true`+`delivered:1`）→ 仍 `accepted`（不回归 H5/H6 正路径） | `TestChatSendAcceptsGatewayReceipt` 不回归 |
| F5 | nil 证据（Gateway 没返回字段）→ 回退 `accepted`（不误杀） | `go test ./cmd/ob -run TestChatSendNilDeliveryFallsBackAccepted -count=1` |
| F6 | 全 `cmd/ob` 不回归 | `go test ./cmd/ob -count=1` |

---

## 4. 现在离发布的距离

按 X1 列的三步：
1. **修 failure-path 状态语义** ← 发布阻断，必须做（§3）。
2. Z1 审查这轮接入 ← **本审查，已完成**。CORS/smoke 通过，failure-path 待修。
3. 重新编译 Tauri exe/installer ← 等 failure-path 修完 + Z1 复审通过后再做。

**建议顺序**：先修 failure-path（§3.5）→ Z1 复审 failure-path（§3.6）→ commit CORS（如未 commit）→ 编译 Tauri。

不要在 failure-path 没修时编译——离线目标 `accepted` 伪装会进发布版本，是功能性缺陷。

---

## 5. 工作区状态说明

审查时 worktree 状态：
- `M cmd/ob/main.go`：X1 的 CORS 改动，**未提交**。本审查基于此 diff，未改动它，未 stage。
- 两个 Trae docs commit（`3dba12a`/`864ab5a`）已提交，未碰。
- 本 review 文档为本次新增。

---

## 6. 总结

| 项 | 结论 |
|---|---|
| H5/H6 smoke | 通过，真实链路验证成立，M1 最有分量验收通过 |
| CORS | 通过，改动正确，N5 安全观察（本地工具可接受，部署别暴露公网） |
| failure-path | **发布阻断，未闭合**——离线目标 `accepted` 伪装，须修 |
| 编译 Tauri | **暂缓**——等 failure-path 修完 + Z1 复审 |

failure-path 修正只改 OB（`handleChatSend` 据 delivered 信号派生状态 + nil 守卫 + spec §2.2/L3 增补），Gateway 不动。修正后 H5/H6 正路径须不回归（F4 红线）。

---

签名：**ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2）**
日期：**2026-06-27**

> 补记：本审查实读了未提交的 CORS diff（`git diff cmd/ob/main.go`）与 `cmd/ob/main.go:781-799`（failure-path 根因）、`cmd/gateway/main.go:437-452`（Gateway 恒 accepted 契约）。全 `cmd/ob` 测试通过（0.716s）。failure-path 阻断判断基于实代码 + spec L3 明文要求，非推测。spec §2.2 gap 判断基于迁移表实际内容。本审查未修改 X1 的未提交改动、未 commit 任何代码、未碰 Trae 文件。
