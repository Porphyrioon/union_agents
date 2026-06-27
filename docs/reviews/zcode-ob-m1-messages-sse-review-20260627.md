# X1 OB M1 第二刀实现审查：/api/chat/messages 与 SSE 状态事件（ZCode）

| 项 | 内容 |
|---|---|
| 审查人 | ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2） |
| 日期 | 2026-06-27 |
| 审查对象 | worktree `D:\ua-workspaces\_impl\union_agents-ob-m1`，commit `ad42cc4 feat(ob): stream chat status events` |
| 审查依据 | `docs/specs/ob-m1-state-machine-and-acceptance-20260627.md` §3.3/§5/§6/§7 + `docs/decisions-20260627-ob-m1-convergence.md` §7.2 + `docs/reviews/zcode-ob-m1-received-status-p1-review-20260627.md` |
| 方法 | 实跑测试 + 逐行核对 diff 与最终代码。行号基于 `ad42cc4` 的 `cmd/ob/main.go` 与 `cmd/ob/wsclient_test.go` |

---

## 审查结论：通过

**第二刀通过，可进入第三刀：基地聚合灯真实数据 + 前端/桌面端接入准备。**

依据：spec §5（messages）、§6（SSE）、§3.3（ack）第一阶段验收项全部满足；编译/`go vet`/全 `cmd/ob` 测试通过，五项指定测试全过，wsclient 三基线与第一刀测试不回归；无越界（仅动 `cmd/ob` 两文件，无 reasoning/UI/OMIMA/Trae）。

存在 1 项 P1 语义瑕疵（不阻断本次合并，须在 ack 精确化时修正）+ 1 项 N 级观察，详见 §3。

---

## 1. 验证命令结果（实测）

```text
$ go test ./cmd/ob -run "TestChatMessages(IncludesReceipt|Since|EvictionKeepsFailed)|TestSSE(InitialMessagesUseEnvelope|AckedTransition)" -count=1
=== RUN   TestChatMessagesIncludesReceipt
--- PASS: TestChatMessagesIncludesReceipt (0.00s)
=== RUN   TestChatMessagesSince
--- PASS: TestChatMessagesSince (0.00s)
=== RUN   TestChatMessagesEvictionKeepsFailed
--- PASS: TestChatMessagesEvictionKeepsFailed (0.00s)
=== RUN   TestSSEInitialMessagesUseEnvelope
--- PASS: TestSSEInitialMessagesUseEnvelope (0.10s)
=== RUN   TestSSEAckedTransition
--- PASS: TestSSEAckedTransition (0.03s)
PASS
ok  	github.com/konspace/***REMOVED***-go/cmd/ob	0.167s

$ go test ./cmd/ob -count=1
ok  	github.com/konspace/***REMOVED***-go/cmd/ob	0.735s

$ go vet -buildvcs=false ./cmd/ob/   → VET OK
$ go build -buildvcs=false ./...       → BUILD OK
```

完整 `cmd/ob` 包 0.735s 通过，含 wsclient 三基线 + 第一刀三 chat 测试 + P1 回归测试 + 第二刀五测试，全部不回归。

---

## 2. spec 条款逐项核对

### 2.1 `/api/chat/messages`（spec §5）

| spec §5 要求 | 实现 | 判定 |
|---|---|---|
| 返回 canonical ChatMessage（含 `event_id`/`route`/`status`/`target_connected`/`delivered_to_connections`） | `handleChatMessages`（`main.go:735-753`）未改结构，返回 `{messages: []ChatMessage}`；ChatMessage 已在第一刀带齐证据字段；测试 `TestChatMessagesIncludesReceipt` 断言五字段+指针保留 false/0 | ✓ M1 |
| `since` 增量过滤保持 | `main.go:744` `if m.ID > since` 保留，`TestChatMessagesSince` 覆盖（since=2 返回 id=3） | ✓ M2 |
| 淘汰不丢 failed/retrying 证据 | `trimChatMessagesLocked`（`main.go:585-604`）：softLimit 200，优先淘汰非 failed/retrying，仅达 hardLimit 250 才碰 failed；`TestChatMessagesEvictionKeepsFailed` 注入 1 failed + 205 accepted，断言 failed 仍在且总数 ≤200 | ✓ M3 |

**淘汰策略评价**：spec §5.4 要求"淘汰时若最旧记录是 failed/retrying，跳过它淘汰下一条，直到淘汰一条非失败记录或达到硬上限"。X1 实现更稳——它扫描**整个切片**找第一条非 failed/retrying 淘汰（而非只看最旧），这比 spec 字面"跳过最旧"更健壮（最旧若是 failed，能淘汰中部非 failed）。hardLimit 250 保护内存。满足 spec 意图。

### 2.2 SSE（spec §6）

| spec §6 要求 | 实现 | 判定 |
|---|---|---|
| 初始历史用 `{kind:"message", data: ChatMessage}` 封套 | `handleChatStream` `main.go:814` `json.Marshal(streamEvent{Kind: "message", Data: m})`；`TestSSEInitialMessagesUseEnvelope` 断言 body 含 `"kind":"message"` + `"text":"hello"` | ✓ E4 |
| send accepted 后推 `kind:"status"` | `handleChatSend` `main.go:715` `publishStreamEvent("status", statusEvent{...Status: receipt.Status, Source: "gateway_receipt"})` | ✓ E1 |
| send accepted 后推 `kind:"workflow"` | `main.go:716` `publishStreamEvent("workflow", workflowEvent{Text: "Gateway 已接收，等待目标 Agent...", Source: "local_derived", Category: "comm"})` | ✓ E2/§7 |
| Agent 回复后推 `kind:"message"` | `handleWSMessage` `main.go:413` `publishStreamEvent("message", cm)`；`TestSSEAckedTransition` 断言收到 message 事件 | ✓ |
| Agent 回复后 sent 消息迁 `acked` + 推 `kind:"status"` | `markLatestSentAckedLocked`（`main.go:641-650`）迁状态；`main.go:416` `publishStreamEvent("status", statusEvent{...Status: "acked", Source: "agent_reply"})`；测试断言 status 事件含 `"status":"acked"`+`"event_id":"evt_sent"` 且 sent 记录 Status==acked | ✓ E2 |

**事件封套结构**（`main.go:564-581`）：`streamEvent{Kind, Data}` + `statusEvent{MessageID, Status, EventID, Source}` + `workflowEvent{MessageID, Text, Source, Category}`。`source`/`category` 字段满足 spec §7.2（`local_derived`/`upstream_text`、`comm`/`agent`）与 §7.5 W1（事件必有 source）。`status` 事件 `Source` 区分 `"gateway_receipt"`（send 时）与 `"agent_reply"`（ack 时）——满足 spec §7.5 P4"区分真实上游事件与本地派生状态"。

### 2.3 Gateway ack（spec §3.3）

| spec §3.3 要求 | 实现 | 判定 |
|---|---|---|
| Agent 回复后调 `/events/ack` | `ackGatewayEvent`（`main.go:615-633`）POST `gatewayHTTPBase()+"/events/ack"`；`main.go:411` 收到回复时调用 | ✓ G1 |
| payload 含 `event_id`/`event_key:"chat"`/`consumer_id`/`status:"ack"` | `main.go:617-622` 四字段全对；`TestSSEAckedTransition` 断言 `event_id=="evt_sent"`/`event_key=="chat"`/`consumer_id=="ob-main"`/`status=="ack"` | ✓ |
| ack 调用失败不阻塞本地状态机 | `ackGatewayEvent` 失败仅 `slog.Warn`（`main.go:629,632`），不返回 error 影响迁移；`acked` 迁移已在 `markLatestSentAckedLocked` 内先于 ack 调用完成 | ✓ |

**`acked` 迁移与 ack 解耦评价**：spec §2.4 要求"`acked` M1 简化为收到 Agent 回复即 acked，ack 调用失败不阻塞"。X1 先迁状态（`main.go:410` `markLatestSentAckedLocked`）再发 ack（`main.go:411-412`），ack 失败不回退状态——精确符合 spec §2.4 与 §3.3。

---

## 3. 问题清单

### P1（语义瑕疵，不阻断本次合并，须在 ack 精确化时修正）

**P1-2：`markLatestSentAckedLocked` 不按 Agent 配对，跨 Agent 场景会错 ack。**

- 位置：`cmd/ob/main.go:641-650`
- 实现：从切片末尾向前找**第一条 `Direction=="sent" && Status != acked`** 的消息迁 `acked`，不看回复的 `from_agent_id` 是否匹配该 sent 消息的 `target_agent_id`。
- spec §2.4 原文："`acked` ……OB 收到该消息对应的 Agent 回复（`handleWSMessage` chat 分支，`from_agent_id` 匹配 `target_agent_id`）时，把对应 sent 消息迁为 `acked`"——要求**按 Agent 配对**。
- 错配场景：OB 先向 Agent A 发消息（evt_A），再向 Agent B 发消息（evt_B），收到 A 的回复——当前实现会把 evt_B（最后一条未 acked sent）迁 `acked`，而非 evt_A。或向同一 Agent 连发两条只收到一条回复，只 ack 最后一条。
- 为何不阻断本次合并：M1 典型用法是单会话单 Agent（用户选一个 Agent 发一条等回复），最后一条未 acked sent 多数情况是正确的。spec §2.4 本身已标"M1 简化"。测试 `TestSSEAckedTransition` 用单 sent + 单 reply 场景，覆盖了典型路径但未覆盖跨 Agent。此项不破坏编译/测试/主链路。
- **修正建议**（下一刀或 ack 精确化时）：`markLatestSentAckedLocked` 接收 `fromAgentID` 参数，只匹配 `ToAgent == fromAgentID` 的未 acked sent 消息。`handleWSMessage` 调用处传入 `fromAgent`（已有，`main.go:404`）。改动局部，不涉及协议。

### N 级（观察，非阻断）

**N3：`TestSSEAckedTransition` 直接操作 `sseClients` map 注册客户端，绕过 `sseRegister` channel。** `wsclient_test.go:599-604` 直接 `sseClients[ch]=struct{}{}`。这与 `handleChatStream` 的注册路径（`sseRegister <- ch`，`main.go:802`）不同，但测试目的是验证 `sseBroadcast` fan-out，直接注册可接受。cleanup 用 `defer` 删除，无泄漏。仅记录，不需改。

---

## 4. 边界检查（全部通过）

| 检查项 | 结果 |
|---|---|
| 未新增 reasoning.delta / tool.event | ✓ diff grep `reasoning\.delta\|tool\.event\|@omima\|vault\|omima/core` 零命中 |
| 未改前端 UI | ✓ `git diff --name-only` 仅 `cmd/ob/main.go`+`wsclient_test.go`，`index.html` 未碰 |
| 未碰 OMIMA | ✓ 同上，无 OMIMA import/引用 |
| 未碰 Trae 分支 | ✓ worktree 在 `master`（impl worktree），Trae 的 `docs/ui-ux/` 未出现在 diff |
| 未引入手搓脚本/新架构层 | ✓ 无 Python/Node，无新架构层名 |
| 未破坏主链路 | ✓ `handleChatSend` 仍 `POST /chat`，`handleWSMessage` 仍匹配 `chat`+`chat:reply`，SSE hub 逻辑保留 |
| 文件范围 | ✓ 仅 `cmd/ob/main.go`（+133/-24）+`wsclient_test.go`（+210） |

---

## 5. 测试覆盖评价

五项指定测试全部 PASS 且覆盖到位：

- `TestChatMessagesIncludesReceipt`：sent 消息五证据字段 + 指针保留 false/0。
- `TestChatMessagesSince`：since=2 返回 id=3，增量过滤正确。
- `TestChatMessagesEvictionKeepsFailed`：1 failed + 205 accepted，failed 保留 + 总数 ≤200——直接验证 spec §5.4。
- `TestSSEInitialMessagesUseEnvelope`：初始历史用 `{kind:"message"}` 封套。
- `TestSSEAckedTransition`：端到端——send(sent)→reply(message 事件 + acked status 事件 + ack 调用)→断言 sent Status==acked + received Status=="" + ack payload 四字段。**最完整的集成测试**，把 P1 修正（received 不带 acked）也一并回归了。

测试质量高，`resetChatTestState` + `ensureTestSSEHub`（`wsclient_test.go:483-486`，`sync.Once` 防重复启动 hub）做状态隔离。

**覆盖缺口**（与 P1-2 对应）：无跨 Agent 错配测试。这是 P1-2 未被测试发现的原因。建议修正 P1-2 时补一个 `TestAckedTransitionMatchesByAgent`。

---

## 6. 合并建议

**第二刀通过。可 fast-forward 合并到 master，并进入第三刀。**

第三刀范围（按 spec §12 顺序，下一步）：
- 基地聚合灯三档判据 + 文案（spec §8，验收 B1-B4）
- 前端/桌面端接入准备——前端从 `m.content` 改读 `m.text`、渲染 `kind:"status"`/`kind:"workflow"` 事件、消息生命周期展示（spec §6.4、§7、§12 第 6 步）

第三刀建议同步处理的关联项：
- **P1-2 修正**：`markLatestSentAckedLocked` 按 `from_agent_id` 配对。这是 ack 精确化，应在接入真实多 Agent 流量前修正，否则跨 Agent 错 ack 会污染状态机。改动局部（加一个参数），可与聚合灯或前端接入同刀做。
- **N1（第一刀遗留）**：legacy 兼容字段在第三刀前端切 canonical 后移除。

第二刀的核心价值：Gateway ack 链路已闭合（spec §3.3 G1 落地），`acked` 状态有真实来源（Agent 回复驱动 + ack 调用解耦），淘汰策略保护失败证据。M1 状态机主路径（sending→accepted→acked）已端到端可观测。

---

签名：**ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2）**
日期：**2026-06-27**

> 补记：本审查实跑了任务指定的两组测试命令（均 PASS）及 `go vet`/`go build`（均通过，worktree 需 `-buildvcs=false`）。diff 来自 `git diff d2413ce..ad42cc4`。行号基于 commit `ad42cc4`。P1-2 的配对语义判断基于 spec §2.4 原文"from_agent_id 匹配 target_agent_id"与 `markLatestSentAckedLocked`（`main.go:641-650`）实际只按 Direction/Status 筛选的实现差异。淘汰策略评价基于 `trimChatMessagesLocked`（`main.go:585-604`）实际逻辑与 spec §5.4 意图比对。本审查未修改 ad42cc4 commit、未改 cmd/ob 代码、未碰 Trae 文件。
