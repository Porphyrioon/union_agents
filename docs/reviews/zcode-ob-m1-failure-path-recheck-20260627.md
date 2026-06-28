# Z1 复审：failure-path 修正（commit `47ecc0a`）

| 项 | 内容 |
|---|---|
| 审查人 | ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2） |
| 日期 | 2026-06-27 |
| 审查对象 | worktree `D:\ua-workspaces\_impl\union_agents-ob-m1`，commit `47ecc0a fix(ob): mark undelivered chat receipts failed` |
| 复审范围 | 上轮 review §3 发布阻断是否闭合：离线目标 `accepted` 伪装 → 须改 `failed` + `target_offline` + nil 守卫 + 正路不回归 + CORS 仍在 |
| 方法 | 实跑任务指定的 5 组验证命令 + 逐行核对 diff 与测试断言。行号基于 `47ecc0a` 的 `cmd/ob/main.go` 与 `cmd/ob/wsclient_test.go` |

---

## 复审结论：通过

**failure-path 发布阻断已闭合。可编译 Tauri exe/installer。**

五项准则全部满足，验证命令全过，无回归。下文逐项给证据。

---

## 1. 验证命令结果（实测）

```text
$ go test ./cmd/ob -run "TestChatSend(AcceptsGatewayReceipt|OfflineTargetFailed|NilDeliveryFallsBackAccepted)$" -count=1
=== RUN   TestChatSendAcceptsGatewayReceipt
--- PASS: TestChatSendAcceptsGatewayReceipt (0.03s)
=== RUN   TestChatSendOfflineTargetFailed
--- PASS: TestChatSendOfflineTargetFailed (0.00s)
=== RUN   TestChatSendNilDeliveryFallsBackAccepted
--- PASS: TestChatSendNilDeliveryFallsBackAccepted (0.00s)
PASS
ok  github.com/konspace/***REMOVED***-go/cmd/ob	0.068s

$ go test ./cmd/ob -count=1
ok  github.com/konspace/***REMOVED***-go/cmd/ob	0.717s

$ go vet -buildvcs=false ./cmd/ob/    → VET OK（无输出）
$ go build -buildvcs=false ./cmd/ob    → BUILD OK（无输出）
```

全 `cmd/ob` 包 0.717s 通过，含 wsclient 三基线 + 三刀全部测试 + failure-path 三新测试，不回归。

> `go vet`/`go build` 用 `-buildvcs=false`——worktree 环境 VCS stamping 的已知行为，非代码问题（前几轮已确认）。

---

## 2. 五项准则逐条核对

### 准则 1：failure-path 阻断闭合 ✓

**实现**（`cmd/ob/main.go:645-656`，新增 `chatReceiptStatus`）：

```go
func chatReceiptStatus(receipt gatewayChatReceipt) (string, string) {
	if receipt.TargetConnected != nil && !*receipt.TargetConnected {
		return MessageStatusFailed, "target_offline"
	}
	if receipt.DeliveredToConnections != nil && *receipt.DeliveredToConnections == 0 {
		return MessageStatusFailed, "target_offline"
	}
	if receipt.Status != "" {
		return receipt.Status, ""
	}
	return MessageStatusAccepted, ""
}
```

`handleChatSend` 调用它派生状态（`main.go:794` `obStatus, failureReason := chatReceiptStatus(receipt)`），不再盲用 `receipt.Status`。`Status`/`FailureReason`/响应 `status`/`failure_reason`/SSE status 事件/workflow 文案全用 `obStatus`。

**测试 `TestChatSendOfflineTargetFailed`**：mock Gateway 返回 `accepted`+`target_connected:false`+`delivered:0`，断言：
- 响应 `status:"failed"` + `failure_reason:"target_offline"` ✓
- ChatMessage `Status==failed` + `FailureReason=="target_offline"` ✓
- 证据保留：`EventID=="evt_offline"` + `*TargetConnected==false` + `*DeliveredToConnections==0`（断言行 `offline evidence not preserved`）✓

**判定：阻断闭合。** 离线/未投递不再伪装 `accepted`，UI 上会显示 `failed` 态。

### 准则 2：nil 守卫 ✓

`chatReceiptStatus` 两个守卫都是 `receipt.X != nil && <失败条件>`——指针先 nil 检查，nil 时跳过该分支，不会把"没返回字段"误判为失败。

**测试 `TestChatSendNilDeliveryFallsBackAccepted`**：mock Gateway 返回 `accepted` 但**不返回** `target_connected`/`delivered_to_connections` 字段（JSON 反序列化为 `*bool`/`*int` 的 nil 指针），断言：
- 响应 `status:"accepted"` + `failure_reason:""` ✓
- ChatMessage `Status==accepted` + `FailureReason==""` + `TargetConnected==nil` + `DeliveredToConnections==nil`（断言 `nil delivery should fall back to accepted`，显式验证指针是 nil 而非零值）✓

**判定：nil 守卫正确。** 老 Gateway 不返回投递字段时不误杀，回退 `accepted`。这避免了上轮 review §3.5 #5 标的红线风险。

### 准则 3：正路不回归 ✓

**`TestChatSendAcceptsGatewayReceipt`（第一刀测试，未改）PASS**——在线 `target_connected:true` + `delivered:1` 仍 `accepted`。这是上轮 review §3.6 F4 防回归红线。

**关于"后续 Agent reply 仍可 acked"**：准则 3 提到 send 后 reply 仍能走 `acked`。`TestSSEAckedTransition`（第二刀测试）覆盖此路径（send accepted → reply → acked），全包测试通过即未回归。failure-path 修正只动 `handleChatSend` 的状态派生，未碰 `handleWSMessage` 的 `markLatestSentAckedLocked`——acked 路径不受影响。

**判定：正路不回归。** H5/H6 实测路径（`delivered:1`→`accepted`→reply→`acked`）完整保留。

### 准则 4：CORS 仍在 loggingMiddleware ✓

`git show 47ecc0a` diff 显示 CORS 7 行仍在 `loggingMiddleware`（`main.go:1039-1045`），OPTIONS 返回 204：

```go
w.Header().Set("Access-Control-Allow-Origin", "*")
w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Accept")
if r.Method == http.MethodOptions {
	w.WriteHeader(http.StatusNoContent)
	return
}
```

**判定：CORS 补丁保留。** 本 commit 顺带把上轮未提交的 CORS 改动一并 commit 了（worktree 现在 clean，无遗留未提交改动）——这是对的，编译前 CORS 必须 commit。N5 安全观察（本地工具 `*` 可接受，部署别暴露公网）仍有效，非阻断。

### 准则 5：验证命令全过 ✓

§1 已列。3 项 targeted + 全包 + vet + build 全 PASS。

---

## 3. 实现质量评价

**`chatReceiptStatus` 抽成纯函数**（`main.go:645`）：状态派生逻辑独立可测，不与 HTTP handler 耦合，满足 spec §2.5"状态机逻辑独立可测"。这是比直接内联在 `handleChatSend` 更好的做法。

**OR 语义比 spec 字面更严**：守卫用"任一信号失败即 failed"（`target_connected:false` **或** `delivered:0`）。这覆盖了"连接了但没投递"（`target_connected:true`+`delivered:0`）的场景——比上轮 review §3.5 #1 建议的"两者都失败才 failed"更稳。正确选择。

**SSE workflow 文案分支**（`main.go:816-819`）：`failed` 时推"Gateway 已接收，但目标 Agent 未在线或未投递"，不推"Gateway 已接收，等待目标 Agent..."。文案区分正确，不误导。

**`failure_reason` 进响应**（`main.go:824`）：前端可据 `failure_reason` 显示失败原因，满足 spec L3"失败原因可见"。

**日志带 status**（`main.go:821` `slog.Info("chat accepted", ..., "status", obStatus)`）：运维可观测派生状态。小改进，好。

---

## 4. 边界检查

| 项 | 结果 |
|---|---|
| 仅动 `cmd/ob` 两文件 | ✓ `main.go`(+40/-) + `wsclient_test.go`(+121/-) |
| 无 reasoning/OMIMA/vault | ✓ diff 无相关关键字 |
| 未碰 Trae 文件 | ✓ worktree clean，无 Trae 文件 |
| worktree 无遗留未提交 | ✓ 上轮 CORS 已 commit，本 commit 后 clean |
| 未破坏主链路 | ✓ `handleChatSend` 仍 `POST /chat`，ack 路径未碰 |

---

## 5. 结论与下一步

**failure-path 发布阻断已闭合。可编译 Tauri exe/installer。**

发布前最后状态：
- 状态机主路径 `sending→accepted→acked` + failure path `failed`(含 `target_offline`) + nil 守卫——状态语义完整。
- H5/H6 真实链路 smoke 通过（上轮已验）。
- CORS 已 commit。
- N1（legacy 字段，UI 阶段移除）/N4（green 判据，M2 升级）/N5（CORS 部署注意）为非阻断跟踪项，不阻碍本次发布。

下一步：X1 编译 Tauri exe/installer。编译后建议做一次打包后 smoke（用编译产物而非 `go run`）确认可执行文件行为一致，再交付。

---

签名：**ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2）**
日期：**2026-06-27**

> 补记：本复审实跑了任务指定的 5 组命令（均 PASS）。diff 来自 `git show 47ecc0a`。nil 守卫判断基于 `chatReceiptStatus`（`main.go:645-656`）的 `!= nil` 前置检查 + `TestChatSendNilDeliveryFallsBackAccepted` 显式断言指针为 nil。正路不回归判断基于 `TestChatSendAcceptsGatewayReceipt` PASS + 全包测试含 `TestSSEAckedTransition`。CORS 判断基于 diff 中 `loggingMiddleware` 的 7 行仍在。本复审未修改 47ecc0a commit、未改代码、未碰 Trae 文件。
