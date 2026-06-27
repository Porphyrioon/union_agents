# X1 OB M1 第三刀实现审查：P1-2 修正 + 基地聚合灯 API（ZCode）

| 项 | 内容 |
|---|---|
| 审查人 | ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2） |
| 日期 | 2026-06-27 |
| 审查对象 | worktree `D:\ua-workspaces\_impl\union_agents-ob-m1`，commits `1c5db54 fix(ob): match acked status by reply agent` + `7912832 feat(ob): expose base aggregate lamp` |
| 审查依据 | `docs/specs/ob-m1-state-machine-and-acceptance-20260627.md` §2.4/§8 + `docs/decisions-20260627-ob-m1-convergence.md` §4.2/§7.2 + 上一轮 review P1-2 |
| 方法 | 实跑测试 + 逐行核对 diff 与最终代码。行号基于 `7912832` 的 `cmd/ob/main.go` 与 `cmd/ob/wsclient_test.go` |

---

## 审查结论：通过

**第三刀后端通过，可进入前端/桌面端接入准备。**

依据：P1-2 已关闭并加防错测试；基地聚合灯 API（spec §8）验收 B1-B4 满足；`/api/agents` 复用 `fetchGatewayStatus` 不破坏 ready 过滤；编译/`go vet`/全 `cmd/ob` 测试通过，三项指定测试全过，wsclient 三基线与第一/二刀测试不回归；无越界。

存在 1 项 N 级观察（green 判据简化，不阻断），详见 §4。

---

## 1. 验证命令结果（实测）

```text
$ go test ./cmd/ob -run "TestSSEAckedTransitionMatchesReplyAgent|TestAggregateSystemLampStates|TestHandleSystemLampUsesGatewayStatus" -count=1
=== RUN   TestSSEAckedTransitionMatchesReplyAgent
--- PASS: TestSSEAckedTransitionMatchesReplyAgent (0.03s)
=== RUN   TestAggregateSystemLampStates
--- PASS: TestAggregateSystemLampStates (0.00s)
=== RUN   TestHandleSystemLampUsesGatewayStatus
--- PASS: TestHandleSystemLampUsesGatewayStatus (0.00s)
PASS
ok  	github.com/konspace/***REMOVED***-go/cmd/ob	0.069s

$ go test ./cmd/ob -count=1
ok  	github.com/konspace/***REMOVED***-go/cmd/ob	0.716s

$ go vet -buildvcs=false ./cmd/ob/   → VET OK
$ go build -buildvcs=false ./...       → BUILD OK
```

完整 `cmd/ob` 包 0.716s 通过，含 wsclient 三基线 + 第一/二刀全部测试 + 第三刀三测试，不回归。

---

## 2. P1-2 闭合确认（commit `1c5db54`）

**P1-2 原文**（上一轮 review §3）：`markLatestSentAckedLocked` 不按 Agent 配对，跨 Agent 场景会错 ack——向 A 发后向 B 发，收 A 回复会 ack B 的消息。

**本次修正**（`cmd/ob/main.go:645-657`）：

```go
func markLatestSentAckedLocked(fromAgentID string) (ChatMessage, bool) {
	for i := len(chatMessages) - 1; i >= 0; i-- {
		message := chatMessages[i]
		if message.Direction != "sent" || message.Status == MessageStatusAcked {
			continue
		}
		if fromAgentID != "" && message.ToAgent != "" && message.ToAgent != fromAgentID {
			continue
		}
		chatMessages[i].Status = MessageStatusAcked
		return chatMessages[i], true
	}
	return ChatMessage{}, false
}
```

- 新增 `fromAgentID` 参数，调用处 `handleWSMessage`（`main.go:410`）传入 `fromAgent`（回复的 `from_agent_id`）。
- 守卫 `message.ToAgent != fromAgentID → continue`：只 ack 与回复 Agent 配对的 sent 消息。**精确符合 spec §2.4"from_agent_id 匹配 target_agent_id"。**
- 空值守卫 `fromAgentID != "" && message.ToAgent != ""`：任一为空时回退到原行为（ack 最后一条未 acked sent）。这是合理的退化——legacy 消息无 `ToAgent` 或上游事件无 `from_agent_id` 时不卡死，宁可多 ack 也不漏 ack。spec §2.4 未约束空值场景，此退化可接受。

**防错测试 `TestSSEAckedTransitionMatchesReplyAgent`**（`wsclient_test.go:686-728`）：
- 构造 sent 到 agent-a（evt_a）+ sent 到 agent-b（evt_b）两条未 acked 消息。
- 注入 agent-a 的回复，断言 ack 的 `event_id == "evt_a"`（**不是 evt_b**——这正是 P1-2 的错配场景）。
- 断言 `chatMessages[0]`（to A）Status==`acked`，`chatMessages[1]`（to B）Status==`accepted`（未被错 ack）。

**判定：P1-2 closed。** 测试直接锁定错配场景——若回退到旧实现（不按 Agent 配对），evt_b 会被 ack，测试失败。

---

## 3. 基地聚合灯 API（commit `7912832`，spec §8）

### 3.1 端点与数据来源（spec §8.1/§8.3 B1/B4）

| spec 要求 | 实现 | 判定 |
|---|---|---|
| 新增 `GET /api/system/lamp` | `main.go:145` `mux.HandleFunc("GET /api/system/lamp", handleSystemLamp)` | ✓ |
| 数据来自 Gateway `/events/status` 真实数据 | `fetchGatewayStatus()`（`main.go:236-253`）GET `/events/status`，非硬编码 | ✓ B1 |
| 结合 OB 到 Gateway WS 连接状态 | `handleSystemLamp` `main.go:298` `gatewayConnected := wsClient != nil && wsClient.IsConnected()` | ✓ |
| 输出 green/yellow/red 三档 | `aggregateSystemLamp`（`main.go:255-295`）三档 | ✓ |
| 红态有 next_actions | red 分支 `NextActions`（`:277,284,307`） | ✓ B3 |
| 黄态有 next_actions | yellow 分支 `NextActions`（`:291`） | ✓ B3 |
| WS 断开时不为绿 | `!gatewayConnected → red`（`:273-278`） | ✓ B4 |
| `fetchGatewayStatus` 失败返回 red（非 green） | `handleSystemLamp` `:300-308` 失败路径返回 red + NextActions | ✓ |

### 3.2 三档判据（spec §8.2）

| 档 | spec §8.2 判据 | 实现（`main.go:273-294`） | 判定 |
|---|---|---|---|
| 绿 | 所有配置主基地 ready，或至少两个主基地 ready 且无红项 | `ReadyAgents >= 2 → green` | ✓（取 spec 第二判据，见 §4 N4） |
| 黄 | 有基地/Agent 退化、延迟高、存在 pending/replay | `ReadyAgents < 2 且 > 0 → yellow`（"ready Agent 少于两个"） | ✓ |
| 红 | Gateway 断开、无可用 Agent、目标阻塞、需用户接管 | `!gatewayConnected` 或 `ReadyAgents==0 → red` | ✓ |

### 3.3 `/api/agents` 复用（spec §8.1 容错保留）

| 检查 | 实现 | 判定 |
|---|---|---|
| `gatewayAgents` 复用 `fetchGatewayStatus` | `main.go:314` 调 `fetchGatewayStatus()`，消除原内联 HTTP 重复 | ✓ DRY 改进 |
| ready agent 过滤逻辑未破坏 | `main.go:323` `if !conn.Ready { continue }` 保留——只返回 ready agent | ✓ |
| `handleAgents` 三级 fallback（gateway→cache→proxy）保留 | `main.go:172-203` 未改结构 | ✓ |

### 3.4 测试覆盖

| 测试 | 覆盖 | 判定 |
|---|---|---|
| `TestSSEAckedTransitionMatchesReplyAgent` | P1-2 跨 Agent 防错（§2） | ✓ |
| `TestAggregateSystemLampStates` | `aggregateSystemLamp` 纯函数：green(2 ready)/yellow(1 ready)/red(ws 断)，断言 state/label/ReadyAgents/NextActions | ✓ B2 |
| `TestHandleSystemLampUsesGatewayStatus` | 端到端：mock `/events/status` 返回 2 ready + 连 miniGateway，调 `handleSystemLamp`，断言 green + ReadyAgents==2 + GatewayConnected==true | ✓ B1/B4 |

`TestHandleSystemLampUsesGatewayStatus` 用真实 WS 连接（`newMiniGateway`+`newTestClient`）验证 `gatewayConnected` 来自 `wsClient.IsConnected()`，不是 mock——`GatewayConnected` 字段真实性有保证。

---

## 4. 问题清单

### N 级（观察，非阻断）

**N4：green 判据取 spec §8.2 第二判据"至少两个 ready"，未实现第一判据"所有配置主基地 ready"。**

- spec §8.2 green 判据是"或"关系：所有配置主基地 ready **或** 至少两个主基地 ready 且无红项。
- 实现（`main.go:287` `ReadyAgents >= 2`）只取第二判据。原因合理：OB 当前无"配置主基地"注册表（spec §8.4 明确 M1 不做完整基地看板），无法判断"所有配置基地"是否 ready，故用"≥2 ready"作 M1 简化。
- 第四轮 §42.3 P1 当初正是担心"至少一个 ready 误报全绿"。实现用"≥2"比"≥1"更严，已收窄误报面。这是可接受的 M1 简化。
- **建议**：当 OB 后续有配置基地清单（M2 基地看板）时，green 判据应升级为"所有配置主基地 ready"为主、"≥2 ready"为辅。当前不阻断——spec §8.4 明确 M1 不做基地看板，无配置清单时"≥2"是正确退化。

---

## 5. 边界检查（全部通过）

| 检查项 | 结果 |
|---|---|
| 未改 Trae UI | ✓ `git diff 156da0b..7912832 --name-only` 仅 `cmd/ob/main.go`+`wsclient_test.go`，`index.html` 未碰 |
| 未引入 cockpit 大看板 | ✓ diff grep `cockpit` 零命中；`systemLamp` 结构是聚合状态（state/label/reason/agents 摘要），非复杂运维面板，符合 spec §4.2"首页状态压缩层，不是复杂 cockpit" |
| 未新增 OMIMA/vault 能力 | ✓ diff grep `@omima\|vault\|omima/core` 零命中 |
| 未新增 reasoning.delta/tool.event | ✓ diff grep `reasoning\.delta\|tool\.event` 零命中 |
| 未破坏主链路 | ✓ `/api/agents` 复用不改行为，`handleChatSend`/`handleWSMessage`/SSE 未动 |
| 文件范围 | ✓ 仅 `cmd/ob/main.go`（+123/-21）+`wsclient_test.go`（+60）两 commit 合计 |

---

## 6. 合并建议

**第三刀后端通过。可 fast-forward 合并到 master，并进入前端/桌面端接入准备。**

前端/桌面端接入准备范围（按 spec §12 第 6 步）：
- 前端从 `m.content` 改读 `m.text`（spec §1.3）——届时移除 N1 legacy 字段（`LegacyContent`/`LegacyFromAgent`/`LegacyToAgent`）
- 渲染 `kind:"status"` 事件（消息生命周期 `sending/accepted/acked/failed`）
- 渲染 `kind:"workflow"` 事件（灰色可收起可暂停工作流流，spec §7）
- 接入 `GET /api/system/lamp`（聚合灯绿/黄/红 + NextActions 文案，spec §8）
- 消息区显示 Gateway 证据（`event_id`/`route`/`target_connected`）

第三刀核心价值：
- **P1-2 闭合**：ack 按 Agent 配对，跨 Agent 错配风险消除，状态机语义正确。
- **聚合灯真实化**：`/api/system/lamp` 来自 `/events/status` + WS 连接状态，三档判据 + NextActions，`fetchGatewayStatus` 失败降级 red 而非伪装 green。满足 spec §7.2 第 5 项"基地聚合灯来自真实数据"与 §7.4"状态来源仍是假的不交付"。
- **`/api/agents` 复用**：消除 HTTP 重复调用，ready 过滤不破坏。

至此 M1 后端三刀（状态机+回执 / messages+SSE+ack / 聚合灯）全部通过，状态机主路径 `sending→accepted→acked` + 失败证据保护 + 真实聚合灯均已落地。剩余 N1（legacy 字段，UI 阶段移除）、N4（green 判据，M2 基地看板时升级）为非阻断跟踪项。

---

签名：**ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2）**
日期：**2026-06-27**

> 补记：本审查实跑了任务指定的两组测试命令（均 PASS）及 `go vet`/`go build`（均通过，worktree 需 `-buildvcs=false`）。diff 来自 `git show 1c5db54` 与 `git show 7912832`。行号基于 commit `7912832`。P1-2 闭合判断基于 spec §2.4"from_agent_id 匹配 target_agent_id"与 `markLatestSentAckedLocked`（`main.go:645-657`）实际守卫逻辑比对。green 判据 N4 判断基于 spec §8.2 双判据与实现取第二判据的差异，结合 spec §8.4"M1 不做基地看板"无配置清单的事实。本审查未修改两个 commit、未改 cmd/ob 代码、未碰 Trae 文件。
