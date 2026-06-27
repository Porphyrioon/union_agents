# P1 修正审查：received 消息不再使用 `acked` 状态（ZCode）

| 项 | 内容 |
|---|---|
| 审查人 | ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2） |
| 日期 | 2026-06-27 |
| 审查对象 | worktree `D:\ua-workspaces\_impl\union_agents-ob-m1`，commit `0d0cdb3 fix(ob): leave received chat status unset` |
| 审查依据 | `docs/specs/ob-m1-state-machine-and-acceptance-20260627.md` §2.2/§2.4 + `docs/reviews/zcode-ob-m1-chat-receipt-impl-review-20260627.md` §3 P1-1 |
| 方法 | 实跑测试 + 逐行核对 diff。行号基于 `0d0cdb3` 的 `cmd/ob/main.go` 与 `cmd/ob/wsclient_test.go` |

---

## 审查结论：通过

**P1 closed，可进入第二刀：`/api/chat/messages` 与 SSE 状态事件。**

依据：
1. P1-1 指出的 `received 消息被标记为 MessageStatusAcked` 已移除（`main.go:406` 删除 `Status: MessageStatusAcked` 一行）。
2. 新增回归测试 `TestHandleWSMessageReceivedDoesNotMarkAcked` 锁定该行为——若未来回退会测试失败。
3. 编译 / `go vet` / 全 `cmd/ob` 测试通过，wsclient 三基线与第一刀三个 chat 测试不回归。

---

## 1. 验证命令结果（实测）

```text
$ go test ./cmd/ob -run "TestHandleWSMessageReceivedDoesNotMarkAcked|TestChatSend(AcceptsGatewayReceipt|Validation|WSNotConnected)" -count=1
=== RUN   TestChatSendAcceptsGatewayReceipt
--- PASS: TestChatSendAcceptsGatewayReceipt (0.03s)
=== RUN   TestChatSendValidation
--- PASS: TestChatSendValidation (0.00s)
=== RUN   TestChatSendWSNotConnected
--- PASS: TestChatSendWSNotConnected (0.00s)
=== RUN   TestHandleWSMessageReceivedDoesNotMarkAcked
--- PASS: TestHandleWSMessageReceivedDoesNotMarkAcked (0.00s)
PASS
ok  	github.com/konspace/***REMOVED***-go/cmd/ob	0.067s

$ go test ./cmd/ob -count=1
ok  	github.com/konspace/***REMOVED***-go/cmd/ob	0.633s

$ go vet -buildvcs=false ./cmd/ob/   → VET OK
$ go build -buildvcs=false ./...       → BUILD OK
```

完整 `cmd/ob` 包 0.633s 通过，含原 wsclient 三基线 + 第一刀三 chat 测试 + 新回归测试，全部不回归。

---

## 2. 修正核对

### 2.1 P1-1 闭合

**P1-1 原文**（上一轮 review §3）："`cmd/ob/main.go:406`，`handleWSMessage` chat 分支构造 received ChatMessage 时 `Status: MessageStatusAcked`。spec §2.2/§2.4 定义 `acked` 是 sent 消息的状态迁移终点……received 消息是独立的新 ChatMessage，它不该有 `acked` 状态。"

**本次修正**（`git diff a670144..0d0cdb3`）：

```diff
 					Text:            content,
 					FromAgent:       fromAgent,
 					Subtype:         chatReply.Subtype,
-					Status:          MessageStatusAcked,
 					Timestamp:       time.Now().UnixMilli(),
 					Direction:       "received",
```

- `main.go:406` 的 `Status: MessageStatusAcked` 已删除。
- `Status` 字段（`main.go:64` `json:"status,omitempty"`）现取 Go 零值 `""`，因 `omitempty` 在 JSON 输出中被省略——前端收到 received 消息时无 `status` 键，而非错误的 `acked`。
- 修正后 `handleWSMessage` chat 分支最终结构（`main.go:401-410`）：

```go
cm := ChatMessage{
    ID:              chatMsgCounter,
    Text:            content,
    FromAgent:       fromAgent,
    Subtype:         chatReply.Subtype,
    Timestamp:       time.Now().UnixMilli(),
    Direction:       "received",
    LegacyFromAgent: fromAgent,
    LegacyContent:   content,
}
```

received 消息无 `Status` 赋值，符合 spec §2.4：`acked` 是 sent 消息的终点（"收到 Agent 回复 → 把对应 sent 消息迁为 acked"），不是 received 消息的属性。received 消息留空是 M1 正确中间态——它是独立入站记录，其对应 sent 消息的 `acked` 迁移留给 spec §3.3 ack 接线阶段做。

### 2.2 回归测试质量

新增 `TestHandleWSMessageReceivedDoesNotMarkAcked`（`wsclient_test.go:457-472`）：

```go
raw := json.RawMessage(`{"type":"chat","from_agent_id":"agent-1","text":"reply"}`)
handleWSMessage(WSMessage{Type: "chat", Raw: raw})
...
if msg.Direction != "received" { t.Fatalf(...) }
if msg.Status != "" { t.Fatalf("received message status=%q, want empty", msg.Status) }
```

- 直接调 `handleWSMessage`（不绕 HTTP），用 canonical 字段 `from_agent_id`/`text` 的原始 chat 事件，覆盖 spec §1.3 读路径。
- 断言 `Direction=="received"` 且 `Status==""`——**精确锁定 P1**：任何回退（重新赋 `acked` 或任何非空值）都会让此测试失败。
- 用 `resetChatTestState`（`wsclient_test.go:338`）做状态隔离，无测试间污染。

这是 P1 应有的回归覆盖。上一轮 review 没要求测试（P1 是"须修正"非"须补测试"），X1 主动补了，质量好。

---

## 3. 越界与副作用检查

| 检查 | 结果 |
|---|---|
| diff 范围 | 仅 `cmd/ob/main.go`（删 1 行）+ `cmd/ob/wsclient_test.go`（加 20 行），无其他文件 |
| 副作用 | 无——只删一行赋值，不改结构、不改协议、不改主链路 |
| 前端 UI 未碰 | ✓（同第一刀，本 commit 仍未动 `index.html`） |
| reasoning/OMIMA/Trae | ✓ diff 无相关关键字 |
| 手搓脚本/新架构层 | ✓ 无 |
| 回归 | ✓ 全包测试通过，第一刀三测试 + wsclient 三基线不回归 |
| N1/N2（上一轮遗留） | 未处理——N1 legacy 字段、N2 `stubConnectedWSClient` 死代码仍在。这正确：N1 约定 UI 阶段移除，N2 可随时，不在本 P1 范围 |

---

## 4. 合并建议

**P1 closed。可 fast-forward 合并到 master，并进入第二刀。**

第二刀范围（按 spec §12 顺序，下一步）：
- `/api/chat/messages` 返回结构收紧 + 淘汰策略修订（spec §5，验收 M1-M3）
- SSE 补 `kind:"status"` / `kind:"workflow"` 事件（spec §6，验收 E1-E4）

第二刀建议同步处理的关联项：spec §3.3 ack 接线——那是 `acked` 状态的正确落点（sent 消息收到 Agent 回复时迁移），与 received 消息 Status 留空闭合。本次 P1 修正已为 ack 接线扫清语义障碍：received 不再抢 `acked`，sent 侧可放心接入。

---

签名：**ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2）**
日期：**2026-06-27**

> 补记：本审查实跑了任务指定的两组测试命令（均 PASS）及 `go vet`/`go build`（均通过，worktree 需 `-buildvcs=false`）。diff 来自 `git diff a670144..0d0cdb3`。行号基于 commit `0d0cdb3`。P1 闭合判断基于 spec §2.2/§2.4 状态机定义与上一轮 review §3 P1-1 原文。本审查未修改 0d0cdb3 commit、未改 cmd/ob 代码、未碰 Trae 文件。
