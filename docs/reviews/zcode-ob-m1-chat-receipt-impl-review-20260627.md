# X1 OB M1 后端第一刀实现审查（ZCode）

| 项 | 内容 |
|---|---|
| 审查人 | ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2） |
| 日期 | 2026-06-27 |
| 审查对象 | 分支 `impl/ob-m1-chat-state-gateway-evidence-20260627`，commit `b4d6c38 feat(ob): capture gateway chat receipts` |
| worktree | `D:\ua-workspaces\_impl\union_agents-ob-m1` |
| 审查依据 | `docs/decisions-20260627-ob-m1-convergence.md` + `docs/reviews/zcode-ob-m1-readiness-review-20260627.md` + `docs/specs/ob-m1-state-machine-and-acceptance-20260627.md` + `docs/go-code-standard.md` + `docs/channel-protocol-standard.md` |
| 方法 | 实跑测试 + 静态逐行核对 diff 与最终代码。所有行号基于 `b4d6c38` 的 `cmd/ob/main.go` 与 `cmd/ob/wsclient_test.go` |

---

## 审查结论：通过

**可 fast-forward 合并到 master。**

依据：spec §4 的第一阶段验收项 A1-A6 全部满足；编译、`go vet`、全 `cmd/ob` 测试通过；无越界（只动 `cmd/ob/main.go` + `cmd/ob/wsclient_test.go`，未碰前端 UI / reasoning 协议 / OMIMA / Trae 文件 / 手搓脚本）。Gateway 回执证据已正确接入状态机，`omitempty` 吞零问题用指针类型正确解决。

存在 1 项 P1 语义瑕疵（不阻断本次合并，但须在 spec §2 ack 接线阶段修正）+ 2 项 N 级清理建议，详见 §3。

---

## 1. 验证命令结果（实测）

```text
$ go test ./cmd/ob -run "TestChatSend(AcceptsGatewayReceipt|Validation|WSNotConnected)" -count=1
--- PASS: TestChatSendAcceptsGatewayReceipt (0.03s)
--- PASS: TestChatSendValidation (0.00s)
--- PASS: TestChatSendWSNotConnected (0.00s)
PASS
ok  	github.com/konspace/***REMOVED***-go/cmd/ob	0.065s

$ go test ./cmd/ob -count=1
ok  	github.com/konspace/***REMOVED***-go/cmd/ob	0.608s

$ go vet -buildvcs=false ./cmd/ob/
（无输出，exit 0）

$ go build -buildvcs=false ./...
（无输出，BUILD OK）
```

完整 `cmd/ob` 包测试 0.608s 通过，含 `wsclient_test.go` 原有三个 reconnect 基线用例（`TestReconnect_BackoffResetsAfterSuccess` / `TestSendRequest_DisconnectedReturnsImmediately` / `TestClose_UnblocksPending`）不回归——满足 spec §11.3"不得回归基线"。

> 注：`go build ./...`（不带 `-buildvcs=false`）在 worktree 环境报 `error obtaining VCS status: exit status 128`。这是 git worktree 下 Go VCS stamping 的已知行为，与本次代码无关，加 `-buildvcs=false` 即正常编译。非阻断项。

---

## 2. spec 条款逐项核对

### 2.1 ChatMessage 结构（spec §1）

| spec §1 要求 | 实现（`cmd/ob/main.go:58-80`） | 判定 |
|---|---|---|
| canonical `text` | `Text string \`json:"text"\``（`:60`） | ✓ |
| canonical `from_agent_id` | `FromAgent string \`json:"from_agent_id,omitempty"\``（`:61`） | ✓ |
| canonical `target_agent_id` | `ToAgent string \`json:"target_agent_id,omitempty"\``（`:62`） | ✓ |
| 新增 `Status` | `Status string \`json:"status,omitempty"\``（`:64`） | ✓ |
| Gateway 证据字段 | `EventID`/`Route`/`TargetConnected`/`DeliveredToConnections`/`AckRequired`（`:68-72`） | ✓ |
| 重试证据 `RetryOf`/`RetryCount` | `:73-74` | ✓ |
| 额外 `FailureReason` | `:75`（spec 未列，但属失败证据合理扩展，不越界） | ✓ 可接受 |
| **false/0 不被 omitempty 吞** | `TargetConnected *bool`、`DeliveredToConnections *int`、`AckRequired *bool`——用指针类型 | ✓ **关键正确决策** |

**关于 omitempty 吞零**：这是 spec §1.2 明确要求的难点。X1 用指针类型（`*bool`/`*int`）解决——指向零值的指针非 nil，`omitempty` 不丢弃。测试 `TestChatSendAcceptsGatewayReceipt`（`wsclient_test.go:389-398`）专门断言 `target_connected==false` 与 `delivered_to_connections==0` 被保留为显式值，证明此决策落地正确。这是本 commit 最值得肯定的设计点。

### 2.2 legacy 字段兼容（spec §1.3）

X1 新增 `LegacyFromAgent`/`LegacyToAgent`/`LegacyContent`（`:77-79`），分别映射 `from_agent`/`to_agent`/`content`。

- spec §1.3 原文："写入只用 canonical 字段，解析路径容忍旧字段"，并说前端"从 m.content 改读 m.text……本就要重做……一并改"。
- 本 commit 是第一阶段，**明确不动前端 UI**（见 §4 越界检查）。前端 `index.html` 仍读 `m.content`（`index.html:309,312,317,320,322,324,339`）与 `m.from_agent`（`index.html:322,331,332`）。若后端只写 canonical，未改的前端会全部显示空。
- X1 的 legacy 字段是"前端未改期间的过渡垫片"，不是永久偏离。**判定：可接受的过渡策略**，标为 N1（见 §3），须在 UI 阶段移除。

`handleWSMessage` 解析路径（`main.go:390-397`）保留 spec §1.3 要求的读容忍（先 `text` 后 `content`，先 `from_agent_id` 后 `from_agent`），符合。

### 2.3 handleChatSend（spec §4）

| spec §4 要求 | 实现（`main.go:569-647`） | 判定 |
|---|---|---|
| 只接收 `target_agent_id`/`text` | `req` 结构 `:571-574` | ✓ A5 |
| 发 Gateway 用 canonical | `chatPayload` `:585-591` 全 canonical | ✓ |
| 解析 Gateway accepted 回执 | `json.Decode(&receipt)` `:604-608`，不再 `resp.Body.Close()` 前丢弃 | ✓ A1 |
| 存 `event_id`/`route`/`target_connected`/`delivered_to_connections`/`ack_required` | `cm` `:623-627` 五字段全存 | ✓ A1 |
| 返回 `status:"accepted"` + `message_id` | `:638-646` 含 `status`+`event_id`+`message_id` | ✓ A2 |
| Gateway 不可达 502/503 + 文案 | post err 502(`:595`)、non-2xx 502(`:600`)、decode fail 502(`:606`)、WS 未连 503(`:581`) | ✓ A4/A6 |
| 输入校验 400 | `:575-577` | ✓ A5 |
| Status 迁为 accepted | `Status: receipt.Status`(`:620`)，receipt 来自 Gateway | ✓ A3 |

**额外肯定**：X1 用 `gatewayHTTPBase()`（`main.go:246` 已有 helper）替代原 `strings.Replace` 三连（`:593`），消除了 spec review §5.2 提到的内联 URL 转换重复。是合理的顺手清理，不越界。

### 2.4 测试覆盖（spec A1-A6 第一阶段）

| spec 测试 | 实现 | 判定 |
|---|---|---|
| TestChatSendAcceptsGatewayReceipt | `wsclient_test.go:363-411`：mock Gateway 返回含 `target_connected:false`/`delivered:0` 的 accepted 响应，断言四字段存下 + 指针保留显式 false/0 + canonical payload + handler 返回 accepted | ✓ 覆盖 A1/A2/A3 |
| TestChatSendValidation | `:413-423`：发旧字段 `to_agent`/`content`，断言 400 | ✓ 覆盖 A5 |
| TestChatSendWSNotConnected | `:425-434`：`wsClient=nil`，断言 503 | ✓ 覆盖 A6 |

测试用 `resetChatTestState`（`:338-356`）做全局状态隔离与 cleanup，避免测试间污染——质量良好。

---

## 3. 问题清单

### P1（语义瑕疵，不阻断本次合并，须在 spec §2 ack 接线阶段修正）

**P1-1：received 消息被标记为 `acked` 状态，混淆状态机语义。**

- 位置：`cmd/ob/main.go:406`，`handleWSMessage` chat 分支构造 received ChatMessage 时 `Status: MessageStatusAcked`。
- spec §2.2/§2.4 定义：`acked` 是 **sent 消息**的状态迁移终点（"收到 Agent 回复 → 把对应 sent 消息迁为 acked"）。`acked` 语义是"我发出的消息已被确认"，属于发送方记录。
- 当前实现把"收到的 Agent 回复"这条新记录标记为 `acked`。received 消息是独立的新 ChatMessage（`Direction:"received"`），它不该有 `acked` 状态——`acked` 描述的是与之配对的 sent 消息。
- 影响：不破坏编译/测试/主链路，但状态机语义错位。前端若按 `status` 渲染会把 Agent 的回复消息显示成"已确认"状态，与"这是对方发来的消息"混淆。spec §2 的状态机是 M1 核心，此字段语义应在 ack 接线阶段（spec §2.4）连同"sent 消息迁 acked"一起修正：received 消息 Status 留空或用专门的 received 状态，`acked` 只落在 sent 消息上。
- 为何不阻断本次合并：本 commit 的第一阶段范围是"sent 侧接 Gateway 回执"（spec §4），received 侧 `Status` 赋值是顺带改动，且前端尚未按 status 渲染（UI 阶段才做）。标 P1 是要求下一阶段修正，非要求回滚本 commit。

### N 级（非阻断，建议清理）

**N1：legacy 兼容字段须在 UI 阶段移除。** `LegacyFromAgent`/`LegacyToAgent`/`LegacyContent`（`main.go:77-79`）+ `handleWSMessage` 与 `handleChatSend` 中的双写（`:409-410, :628-629`）。spec §1.3 明确前端最终读 `m.text`。当前作为前端未改期的垫片合理，但 spec §10.2 已把前端 detail/tool-log 遗留列为"移除或降级"。UI 阶段前端切到 canonical 后，应删除这三个 legacy 字段及双写，避免长期维护双 schema。

**N2：`stubConnectedWSClient` 是死代码。** `wsclient_test.go:360` `type stubConnectedWSClient struct{}` 声明后无任何引用（全 `cmd/ob` grep 仅此一处）。测试实际用 `newMiniGateway()`+`newTestClient()`（`:366-372`），这是更稳的真实连接路径。建议删除该空类型。

---

## 4. 越界检查（全部通过）

| 检查项 | 结果 |
|---|---|
| 未动前端 UI | ✓ `git diff 57f1c87..b4d6c38 --name-only` 仅 `cmd/ob/main.go` + `cmd/ob/wsclient_test.go`，`index.html` 未触碰 |
| 未新增 reasoning.delta / tool.event | ✓ diff grep `reasoning\|tool.event\|@omima\|vault\|core` 零命中 |
| 未碰 OMIMA Web/Core/Vault | ✓ 同上，且无 import 变更指向 OMIMA |
| 未碰 Trae 进行中文件 | ✓ Trae 的 `docs/ui-ux/` 在本 worktree 未被 add（`git status` 干净，无 Trae 文件进 commit） |
| 未引入手搓脚本 / 新架构层名 | ✓ 无 Python/Node 脚本，无新架构层；`go-code-standard.md` §1.6 固定层名未变 |
| 未破坏主链路 | ✓ `handleChatSend` 仍是 `POST /chat`（非 WS chat:send），`handleWSMessage` 仍匹配 `chat`+`chat:reply`，SSE hub 未动 |

---

## 5. 字段命名偏离协议检查

对照 `channel-protocol-standard.md` §2 禁止字段表（`content`→`text`、`from_agent`→`from_agent_id`、`to_agent`→`target_agent_id`）：

- `ChatMessage` canonical 字段 `text`/`from_agent_id`/`target_agent_id`（`main.go:60-62`）✓ 合规。
- legacy 字段 `content`/`from_agent`/`to_agent`（`:77-79`）作为**输出兼容垫片**存在，非新发送路径字段。spec §1.3 与 protocol §2 的"写规范"针对新发送路径——`handleChatSend` 向 Gateway 发的 `chatPayload`（`:585-591`）全 canonical ✓。legacy 字段仅用于未改前端的读路径过渡，不违反"新发送路径只用 canonical"。
- `gatewayChatReceipt`（`:560-567`）解析 Gateway 响应，字段全对齐 `cmd/gateway/main.go:437-452` ✓。

**判定：字段命名合规。** legacy 输出字段是过渡期容忍，N1 已标注须移除。

---

## 6. 合并建议

**可 fast-forward 合并到 master。**

理由汇总：
1. spec §4 第一阶段验收 A1-A6 全部满足（§2.3）。
2. 编译 / `go vet` / 全 `cmd/ob` 测试通过（§1），wsclient 三基线不回归（spec §11.3）。
3. ChatMessage 结构合规，`omitempty` 吞零用指针正确解决（§2.1）。
4. Gateway 回执证据完整接入，无丢失（§2.3 A1）。
5. 无越界（§4），字段命名合规（§5）。

P1-1（received 消息 acked 语义）不阻断本次合并，但须作为 spec §2 ack 接线阶段的显式修正项跟踪——在那阶段把 `acked` 落到 sent 消息、received 消息 Status 改为合理值。N1/N2 是 UI 阶段与即时的清理建议。

后续阶段（按 spec §12 顺序）：
- 第 3 步"OB ack Gateway + acked 迁移"时修正 P1-1；
- 第 6 步"前端通信手台"时移除 N1 legacy 字段；
- N2 可随时删除。

---

签名：**ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2）**
日期：**2026-06-27**

> 补记：本审查实跑了 `go test ./cmd/ob -run "TestChatSend(...)" -count=1` 与 `go test ./cmd/ob -count=1`（均 PASS）及 `go vet`/`go build`（均通过，worktree 需 `-buildvcs=false`）。所有行号基于 commit `b4d6c38` 的实际代码核对。P1-1 的状态机语义判断基于 spec §2.2/§2.4 的迁移表定义。legacy 兼容字段的"过渡垫片"定性基于 spec §1.3 原文 + 前端 `index.html` 实际仍读 `m.content`/`m.from_agent` 的事实。本审查未修改 X1 的 commit、未改 cmd/ob 代码、未碰 Trae 文件。
