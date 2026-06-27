# OB M1 状态机与编码前验收清单（Spec）

| 项 | 内容 |
|---|---|
| 作者 | ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2） |
| 日期 | 2026-06-27 |
| 性质 | 编码前 Spec——定义 OB M1 内部状态机、Gateway 回执字段映射、三个 API 验收判据；本文是编码的执行依据，不是复核意见 |
| 上游依据 | `docs/decisions-20260627-ob-m1-convergence.md`（最高优先级）+ `docs/reviews/zcode-ob-m1-readiness-review-20260627.md`（工程复核，commit `a674e22`）+ `development-standard.md` + `go-code-standard.md` + `channel-protocol-standard.md` |
| 适用范围 | `cmd/ob`（Go 后端 + `web/index.html` 前端）。Gateway/Orchestrator/ILS 侧不在本文改造范围，只作为只读依赖引用 |
| 分支 | `spec/ob-m1-state-machine-and-acceptance-20260627`（从 master 派生） |
| 代码行基准 | 本文引用的行号基于 master HEAD（commit `a674e22`，含 review 文档提交）的 `cmd/ob/main.go` 与 `cmd/gateway/main.go`。若后续 commit 改动这些文件，行号需重新核验，但字段名/结构稳定 |

---

## 0. 诚实约束与范围

- 本文只定义状态机、字段映射、验收判据。**不写业务代码**——实现留给后续任务（实现顺序见 §9）。
- 所有字段名、响应结构、行号来自实际源码静态核对，非推测。Gateway 侧字段来自 `cmd/gateway/main.go:437-452`；OB 侧现状来自 `cmd/ob/main.go:57-65, 537-593`。
- 本文不修改 Gateway/Orchestrator/ILS——回执证据在 Gateway 侧已存在（review §3.1 已核实），M1 的工作是"接"，不是"造"。
- 三份规范冲突时按 `decisions-20260627` 裁定；`decisions` 未覆盖时按规范生效顺序（`channel-protocol-standard` > `go-code-standard` > `development-standard`）。

---

## 1. ChatMessage 目标结构

### 1.1 现状（`cmd/ob/main.go:57-65`）

```go
type ChatMessage struct {
    ID        int64  `json:"id"`
    FromAgent string `json:"from_agent,omitempty"`
    ToAgent   string `json:"to_agent,omitempty"`
    Content   string `json:"content"`          // ← 禁用名（protocol §2）
    Subtype   string `json:"subtype,omitempty"` // thinking / tool_call / result
    Timestamp int64  `json:"timestamp"`
    Direction string `json:"direction"`        // "sent" or "received"
}
```

问题：无 `Status`、无 Gateway 证据字段、canonical 字段名 `content`/`from_agent` 违反 `channel-protocol-standard.md` §2 禁止字段表（应用 `text`/`from_agent_id`）。

### 1.2 M1 目标结构

```go
type ChatMessage struct {
    ID        int64  `json:"id"`
    Text      string `json:"text"`            // canonical（protocol §2）
    FromAgent string `json:"from_agent_id,omitempty"` // canonical（原 from_agent 改名）
    ToAgent   string `json:"target_agent_id,omitempty"` // canonical（原 to_agent 改名）
    Subtype   string `json:"subtype,omitempty"` // 保留：thinking / tool_call / tool_result（空=normal）
    Status    string `json:"status"`          // 新增：状态机（见 §2）
    Direction string `json:"direction"`       // "sent" | "received"
    Timestamp int64  `json:"timestamp"`

    // Gateway 回执证据（仅 sent 消息有；received 消息为空）
    EventID               string `json:"event_id,omitempty"`
    Route                 string `json:"route,omitempty"`
    TargetConnected       bool   `json:"target_connected,omitempty"`
    DeliveredToConnections int   `json:"delivered_to_connections,omitempty"`
    AckRequired           bool   `json:"ack_required,omitempty"`

    // 重试证据（§2 failure path）
    RetryOf   int64  `json:"retry_of,omitempty"`   // 重试记录指向原失败记录的 ID；0=非重试
    RetryCount int   `json:"retry_count,omitempty"` // 该消息已重试次数
}
```

### 1.3 兼容读路径（写规范、读容忍）

`channel-protocol-standard.md` §2 与 `decisions` §5.3 原则：**新发送路径只用 canonical 字段，解析路径容忍旧字段**。落地方式：

- **写入**（`handleChatSend` 构造 ChatMessage、SSE 推送、`/api/chat/messages` 返回）：只用 `text`/`from_agent_id`/`target_agent_id`。
- **读取**（`handleWSMessage` chat 分支解析 Gateway 推送的 `chat`/`chat:reply`）：先读 `text`，为空再读 `content`；先读 `from_agent_id`，为空再读 `from_agent`。当前 `main.go:356-376` 已是此容忍逻辑，保留。
- **前端 `index.html`**：从 `m.content` 改读 `m.text`。这是破坏性前端改动，但 M1 前端本就要重做消息生命周期（§9 第 6 步），一并改。

### 1.4 字段不增不减原则

除上述字段外，M1 不向 `ChatMessage` 增加 `reasoning.delta`、`tool.event`、`visibility`、`source` 等字段。`visibility`/`source` 属于工作流事件（§7），不挂在消息本体上——消息和工作流是两类事件，不混结构。

---

## 2. 消息状态机

### 2.1 状态枚举

`decisions` §4.1 要求六态：`draft / sending / sent / accepted / acked` + `failed → retrying`。本文补 `cancelled`，共八态。

```text
StatusDraft     = "draft"      // 草稿未发（前端态，OB 后端不持久化 draft）
StatusSending   = "sending"    // 已发往 Gateway，等待响应
StatusSent      = "sent"       // Gateway 已受理（理论中间态，见 §2.3 说明）
StatusAccepted  = "accepted"   // Gateway 已路由+记录 delivery（来自 /chat 响应）
StatusAcked     = "acked"      // 目标 Agent 已消费回执（来自 /events/ack 或 Agent reply）
StatusFailed    = "failed"     // 发送/路由失败
StatusRetrying  = "retrying"   // 重试中（从 failed 进入）
StatusCancelled = "cancelled"  // 用户主动中止
```

### 2.2 合法迁移

```text
draft ──send()──→ sending
sending ──/chat 2xx──→ accepted        （主路径，sent 状态见 §2.3）
sending ──/chat err/502/503──→ failed
sending ──用户取消──→ cancelled
accepted ──Agent reply 收到──→ acked    （M1 简化：收到 Agent 回复即视为 acked）
accepted ──ack 超时──→ acked(超时标记)   （M2 做，M1 仅留状态位）
failed ──retry()──→ retrying ──→ sending
failed ──用户取消──→ cancelled
retrying ──/chat 2xx──→ accepted
retrying ──/chat err──→ failed
```

**非法迁移**（必须拒绝）：`acked → sending`、`cancelled → *`、`accepted → sending`。状态机实现必须拒绝非迁移表内的跳转，不允许状态回退。

### 2.3 `sent` 状态的处理说明

`decisions` §4.1 把 `sent` 列在 `sending → sent → accepted` 链中。但 Gateway `/chat` 响应直接返回 `status:"accepted"`（`cmd/gateway/main.go:438`），没有独立的 `sent` 中间态。两种落地选择：

- **选 A（推荐）**：`sending` 收到 2xx 直接迁 `accepted`，`sent` 作为瞬态不持久化。理由：Gateway 已一步到位路由并记录 delivery，OB 强行插一个 `sent` 是无证据的中间态，违反 `decisions` §5.4"不得用 loading 动画长期替代状态机"的精神。
- **选 B**：`sending` 收到 2xx 先迁 `sent`，再立即迁 `accepted`。保留 `sent` 但生命周期极短。

本文采 **选 A**。`sent` 仍在枚举中保留（兼容 `decisions` §4.1 表述与未来 Gateway 返回纯 `sent` 的情况），但 M1 实现路径不产生它。验收 S2 因此断言 `sending → accepted → acked` 三态可观测，不强求 `sent`。

### 2.4 `acked` 的来源（M1 简化）

严格语义：`acked` 应来自 OB 主动调 `POST /events/ack` 并收到 Gateway 确认（§4 G1）。但 M1 的简化可接受：**OB 收到该消息对应的 Agent 回复（`handleWSMessage` chat 分支，`from_agent_id` 匹配 `target_agent_id`）时，把对应 sent 消息迁为 `acked`**。这是"收到回复即视为送达+处理"的近似。

精确化（M2）：OB 收到 chat 事件后调 `/events/ack`，Gateway 记录 consumer status，OB 再据 ack 状态迁移。M1 留接口位（`AckRequired` 字段、ack 调用函数），但不依赖 ack 响应驱动 `acked`——避免 ack 链路未接通时状态机卡死。

### 2.5 状态机实现要求

- 状态字段 `Status` 在 ChatMessage 上，状态迁移函数签名：`func (m *ChatMessage) transition(to string) error`，非法迁移返回 error。
- 状态机逻辑独立可测，不与 HTTP handler 耦合——满足验收 S1 的单测。
- `chatMessages` 切片（`main.go:44`）保留内存存储，M1 不持久化（`decisions` §4.1"保留本地会话消息历史"原文允许内存会话内可见）。但**失败证据不可因淘汰丢失**（§6 M3）——淘汰策略需保护 `failed`/`retrying` 记录。

---

## 3. Gateway 回执字段映射

### 3.1 字段对照表

OB `handleChatSend` 调 `POST /chat`（`cmd/gateway/main.go:454`），Gateway 返回（`main.go:437-452`）：

| Gateway 响应字段 | OB ChatMessage 字段 | 说明 |
|---|---|---|
| `status: "accepted"` | `Status` ← `accepted` | 触发状态迁移 |
| `event_id` | `EventID` | 主键，回执追溯与 ack 的 key |
| `route` | `Route` | `gateway.ws.agent_app` / `gateway.ws.agent_legacy` / `gateway.ws.clients` |
| `target_connected` | `TargetConnected` | 目标 Agent 是否在线 |
| `delivered_to_connections` | `DeliveredToConnections` | 实际投递连接数 |
| `ack_required` | `AckRequired` | 是否需要回 ack（恒 true，见 §3.2） |
| `message_id` / `conversation_id` / `conv_id` | （不存） | M1 不做多会话，conv 固定 obAgentID |
| `failed_writes` / `connection_count` | （不存） | M1 不需要，审计视图 M2 再加 |
| `client_message_id` | （不存） | OB 不生成 client_message_id |

### 3.2 `ack_required` 恒 true 的处理

`cmd/gateway/main.go:372` 强制 `deliveryMeta["requires_ack"] = true`，响应 `ack_required: true`（`main.go:450`）恒为 true。因此 OB 不需要据 `ack_required` 条件判断是否 ack——**收到 Gateway 2xx 响应的消息都需要 ack**。保留该字段是为了 M2 Gateway 可能支持 `ack_required: false`（如 fire-and-forget 场景）的前向兼容。

### 3.3 ack 调用

OB 收到 Agent 回复（`handleWSMessage` chat 分支）后，对原 sent 消息的 `EventID` 调：

```
POST http://gateway/events/ack
{
  "event_id": <ChatMessage.EventID>,
  "event_key": "chat",
  "consumer_id": <obAgentID>,
  "status": "ack"
}
```

请求结构对应 `cmd/gateway/main.go:282-310` 的 `/events/ack` handler。`event_key` 默认 `"chat"`（`main.go:297-298`），`consumer_id` 用 `obAgentID`（`main.go:72` 的 `UA_AGENT_ID`，默认 `ob-main`），`status` 用 `"ack"`（`main.go:303-304`）。

ack 调用失败不阻塞状态机——`acked` 迁移仍由"收到 Agent 回复"触发（§2.4 简化）。ack 调用失败仅记日志，不回退状态。

---

## 4. `/api/chat/send` 验收

### 4.1 现状缺陷（`main.go:537-593`）

1. 请求字段 `to_agent`/`content`（`main.go:539-540`）非 canonical。
2. `resp.Body.Close()`（`main.go:570`）前无 `json.Decode`，Gateway `accepted` 响应被丢弃。
3. 本地记录的 ChatMessage 无 `Status`/无证据字段（`main.go:579-585`）。
4. 返回 `{"status":"sent"}`（`main.go:592`），状态语义落后于 Gateway。

### 4.2 M1 目标行为

```
POST /api/chat/send
Request:  { "target_agent_id": "...", "text": "..." }   ← canonical 字段
Response: {
  "status": "accepted",                                   ← 对齐 Gateway
  "event_id": "...",                                      ← 来自 Gateway
  "target_connected": true,
  "delivered_to_connections": 1,
  "route": "gateway.ws.agent_app",
  "message_id": <ob local id>                             ← OB 自增 ID
}
```

### 4.3 验收判据

| # | 判据 | 依据 | 验收命令 |
|---|---|---|---|
| A1 | 解析 Gateway `/chat` 响应，ChatMessage 存下 `event_id`/`route`/`target_connected`/`delivered_to_connections` | decisions §7.2 第 4 项 | `go test ./cmd/ob -run TestChatSendAcceptsGatewayReceipt -count=1`；mock Gateway 返回 `accepted` 响应体，断言四字段非空 |
| A2 | OB 响应 `status:"accepted"` 且含 `event_id` | decisions §3.1、§5.3 | 同 A1 测试，断言 handler 返回体含 `event_id` 与 `status:"accepted"` |
| A3 | ChatMessage `Status` 迁为 `accepted` | §2 本 spec | A1 测试追加断言：存入 `chatMessages` 的记录 `Status=="accepted"` |
| A4 | Gateway 不可达返回 502/503 + 明确文案 | decisions §4.1 | `go test ./cmd/ob -run TestChatSendGatewayDown -count=1`；mock Gateway 拒连，断言 502 + error 文案 |
| A5 | 输入校验：`target_agent_id`/`text` 非空 | protocol §2、decisions §5.3 | `go test ./cmd/ob -run TestChatSendValidation -count=1`；空 body / 缺字段返回 400 |
| A6 | WS 未连接时返回 503 | 现状 `main.go:547-549` 保留 | `go test ./cmd/ob -run TestChatSendWSNotConnected -count=1` |

### 4.4 输入字段过渡

请求字段从 `to_agent`/`content` 改为 `target_agent_id`/`text`。前端 `index.html:267` 的 `sendMsg` 改发 canonical 字段。**过渡期不保留旧字段读**——`/api/chat/send` 是 OB 内部 API（非跨服务协议），前端 OB 自己控制，可直接切，无需兼容读。这与 §1.3 的"读容忍"不冲突：读容忍针对的是 Gateway 推送的外部 `chat`/`chat:reply` 事件（历史消息可能带旧字段），不是 OB 自有 API。

---

## 5. `/api/chat/messages` 验收

### 5.1 现状（`main.go:596-616`）

返回 `{messages: [...]}`，每条仅 `id/from_agent/to_agent/content/subtype/timestamp/direction`。无 Gateway 证据、无 `Status`、无 canonical 字段。

### 5.2 M1 目标行为

```
GET /api/chat/messages?since=<id>
Response: {
  "messages": [
    {
      "id": 1, "text": "...", "target_agent_id": "...",
      "status": "accepted", "direction": "sent",
      "event_id": "evt_...", "route": "gateway.ws.agent_app",
      "target_connected": true, "delivered_to_connections": 1,
      "timestamp": 1234567890
    },
    ...
  ]
}
```

`since` 游标逻辑保留（`main.go:597-615`），无改动。

### 5.3 验收判据

| # | 判据 | 依据 | 验收命令 |
|---|---|---|---|
| M1 | sent 消息返回含 `event_id`/`route`/`status` | decisions §7.2 第 4 项 | `go test ./cmd/ob -run TestChatMessagesIncludesReceipt -count=1`；先 send 一条，再调 messages，断言返回含三字段 |
| M2 | `since` 增量过滤正确 | decisions §8.2 第 2 步 | `go test ./cmd/ob -run TestChatMessagesSince -count=1`；插入 3 条，`since=2` 应返回 id>2 的记录 |
| M3 | 淘汰不丢失败证据 | decisions §5.3、§7.2 第 3 项 | `go test ./cmd/ob -run TestChatMessagesEvictionKeepsFailed -count=1`；填满 200+ 条含一条 `failed`，淘汰后断言 `failed` 记录仍在 |

### 5.4 淘汰策略修订

现状淘汰（`main.go:389, 587`）：`chatMessages = chatMessages[len-200:]`，无差别淘汰最旧。M1 修订：淘汰时若最旧记录是 `failed`/`retrying` 状态，跳过它淘汰下一条，直到淘汰一条非失败记录或达到硬上限（如 250）。**不允许失败证据因普通消息刷屏被淘汰**——这是 `decisions` §5.3"重试必须产生可区分的新状态记录，不覆盖原始失败证据"的引申。硬上限保护内存不无限增长。

---

## 6. `/api/chat/stream`（SSE）验收

### 6.1 现状（`main.go:649-695`）

SSE 只推送 `received` 类 ChatMessage（`handleWSMessage` chat 分支 `main.go:394-400` 推 `sseBroadcast`）。前端 `index.html:170-181` 只渲染消息，无状态变更推送、无工作流事件。

### 6.2 M1 目标行为

SSE 推送两类事件，用统一事件封套区分：

```json
// 消息事件（现状，canonical 字段化后）
{ "kind": "message", "data": { /* ChatMessage */ } }

// 状态变更事件（新增）
{ "kind": "status", "data": {
    "message_id": 1, "status": "accepted",
    "event_id": "evt_...", "source": "gateway_receipt"
} }

// 工作流事件（新增，§7）
{ "kind": "workflow", "data": { /* 见 §7.2 */ } }
```

### 6.3 验收判据

| # | 判据 | 依据 | 验收命令 |
|---|---|---|---|
| E1 | send 触发 `accepted` 后，SSE client 收到 `kind:"status"` 事件 | decisions §8.2 第 3 步 | `go test ./cmd/ob -run TestSSEStatusEvent -count=1`；连 SSE，send 一条，断言收到 status 事件 |
| E2 | Agent 回复到达，SSE 推 `kind:"message"` 且原 sent 消息状态推 `acked` | §2.4、decisions §7.2 第 2 项 | `go test ./cmd/ob -run TestSSEAckedTransition -count=1`；mock WS 收到 chat 事件，断言 status 事件 `status:"acked"` |
| E3 | SSE 重连不丢消息 | decisions §5.4 | `go test ./cmd/ob -count=1`（含 `wsclient_test.go` 三个 reconnect 用例不回归） |
| E4 | 消息事件与状态事件用 `kind` 区分，不混结构 | §1.4 | 代码审查：SSE payload 必有 `kind` 字段 |

### 6.4 不做的事

- SSE 不做事件回放（M2 才接 Gateway `/events/replay`）。
- SSE 不做断线补偿——前端已有 3s 重连（`index.html:183`），重连后通过 `since` 游标从 `/api/chat/messages` 拉补偿，不在 SSE 层做。

---

## 7. AI 工作流文本态展示边界

### 7.1 边界依据

`decisions` §2.3 选 A：M1 只做文本态中间状态展示，不引入 `reasoning.delta`/`tool.event` 结构化协议。review §3.4 已核实全 `cmd` grep `reasoning.delta`/`tool.event` 零命中——无上游生产者。

### 7.2 工作流事件结构

```json
{
  "kind": "workflow",
  "data": {
    "text": "正在等待 Agent 回复...",
    "category": "comm" | "agent",
    "source": "local_derived" | "upstream_text",
    "visibility": "user"
  }
}
```

- `category:"comm"`：OB 从通信状态派生（"正在发送"/"Gateway 已接收"/"等待 Agent 回复"/"消息失败，可重试"）。来源 `source:"local_derived"`。
- `category:"agent"`：Agent 通过 chat text 字段返回的 `thinking` 类文本或普通中间文本。来源 `source:"upstream_text"`。
- `visibility`：M1 默认 `"user"`。`"operator"`/`"audit"` 档在普通视图不展示（`decisions` §4.3）。M1 不生产 `operator`/`audit` 档内容——没有上游源，强行加是伪装。

### 7.3 允许展示

```text
正在发送消息...
Gateway 已接收，等待目标 Agent...
目标 Agent 已连接...
正在等待 Agent 回复...
收到中间状态...（来自 Agent thinking 文本）
正在整理回复...
消息失败，可重试...
```

### 7.4 禁止展示

- 完整 chain-of-thought
- system / developer prompt
- 密钥、token、隐私字段、用户敏感原文
- 未过滤工具输出
- worker/keeper 内部相位细节
- 误导用户的半成品事实判断
- 把 `local_derived` 伪装成 `upstream_text`

### 7.5 验收判据

| # | 判据 | 依据 | 验收命令 |
|---|---|---|---|
| W1 | 工作流事件必有 `source` 字段，区分本地派生与上游文本 | decisions §2.3、§5.4、review §4.7 P4 | 代码审查 + 单测：断言 workflow 事件含 `source` |
| W2 | `category:"comm"` 类提示文本来自真实状态迁移，非硬编码定时器 | decisions §5.4"不得用 loading 动画长期替代状态机" | 单测：`sending→accepted` 迁移时才发"Gateway 已接收"工作流事件 |
| W3 | 无 `reasoning.delta`/`tool.event` 字段或生产者 | decisions §2.3、§4.4 | `grep -rn "reasoning.delta\|tool.event" cmd/ob/` 零命中 |
| W4 | 日志（`slog`）与 SSE payload 不含密钥/token/敏感原文 | decisions §4.3、§5.3、review §4.7 P2 | 代码审查：`slog.Info` 与 SSE marshal 路径无原始敏感字段 |
| W5 | 灰色流可暂停、可收起、不遮挡主消息 | decisions §5.4、§6.4 | 前端审查清单 |

---

## 8. 基地聚合灯数据来源

### 8.1 数据来源（已部分接线）

- **Gateway `/events/status`**（`cmd/gateway/main.go:266`，经 `gateway.EventStatusSnapshot()`）：连接、ready、last_seen。OB 的 `gatewayAgents()`（`main.go:184-244`）已用，取 ready agent。
- **本地探测**：OB 到 Gateway 的 WS 连接状态（`wsClient.IsConnected()`，`main.go:547`）+ HTTP 探测延迟。
- **Orchestrator**（`main.go:420` `/agents`）：Agent 注册信息、能力（稳定身份）。`handleAgents` 三级 fallback（`main.go:156-182`）已接。
- **audit/任务事件**：M1 不接 audit chain（M2 候选）；任务状态 `taskCache`（`main.go:40`）现状保留但 M1 不依赖（M1 不做任务执行器）。

### 8.2 聚合灯三档判据（review §4.6 B2 收紧版）

| 档 | 判据 | 用户文案 |
|---|---|---|
| 绿 | 所有配置主基地 ready，或至少两个主基地 ready 且无红项 | 系统正常 |
| 黄 | 有基地/Agent 退化、延迟高、存在 pending/replay | 部分退化 |
| 红 | Gateway 断开、无可用 Agent、目标阻塞、需用户接管 | 需要处理 |

"配置主基地"指 M1 配置的 H5/H6/JD-ECS/本机。判据实现：遍历 `/events/status` 的 connections，按 agent_id 归属到基地，统计 ready 数。

### 8.3 验收判据

| # | 判据 | 依据 | 验收命令 |
|---|---|---|---|
| B1 | 聚合灯状态来自 `/events/status`，非前端硬编码 | decisions §4.2、§7.2 第 5 项 | 代码审查 + `curl http://gateway:8001/events/status` 返回含 `ready` 字段 |
| B2 | 三档判据单测覆盖 | review §4.6 B2 | `go test ./cmd/ob -run TestAggregateLamp -count=1`；mock 三种 connections 组合，断言绿/黄/红 |
| B3 | 红/黄态给出用户下一步文案 | decisions §6.3 | 前端审查清单：红态必带"重试/切换目标/查看详情"之一 |
| B4 | WS 断开时聚合灯不为绿 | decisions §7.4"只改 UI 状态来源仍是假的不交付" | B2 测试追加：`wsClient.IsConnected()==false` 时断言非绿 |

### 8.4 M1 不做

- 完整基地看板卡片（M2，`decisions` §4.2）
- audit 摘要接入（M2/M3）
- keeper 接管状态展示（M2/M3，`decisions` §4.2）
- 延迟阈值精细化（M1 用简单 bool：连得上=ready，连不上=不 ready）

---

## 9. H5/H6 smoke test 前置条件

### 9.1 前置依赖（非 OB 单方可闭环）

review §5.3 已标：`channel-protocol-standard.md` §8"当前已验证链路"实际跑在 legacy（`bridge inbox.sock` + `he_auto_responder.py` + `outbox.ndjson`）。`development-standard.md` §1.4 已把 `ils daemon`/`ils bridge`/Python responder 标 legacy，§1.5 要求"Agent 本体进程内嵌 ILS 通信库或调用 `ils ws`"。

**M1 smoke test 前置**：H5（`h5-hermes-aws-hk`）或 H6（`h6-hermes-sz-aliyun`）至少一个 Agent 已切到 `ils ws` 直连形态，非 legacy Python responder 形态。此依赖由 Hermes/老何确认，超出 OB 编码范围。

### 9.2 smoke test 判据（前置满足后）

| # | 判据 | 依据 | 验收命令 |
|---|---|---|---|
| L1 | 端到端：OB 发文本→Agent 收到→Agent 回复→OB 显示 | decisions §7.1、§7.2 第 1 项 | 手动 smoke 脚本（见 §9.3）+ 截图证据 |
| L2 | happy path 状态走 `sending→accepted→acked` | decisions §7.2 第 2 项、§2.3 本 spec 选 A | smoke 断言：消息记录 Status 序列含三态 |
| L3 | failure path：注入失败（目标 Agent 离线）走 `failed` | decisions §7.2 第 3 项 | smoke：向未 ready Agent 发消息，断言 `failed` + 可重试 |
| L4 | 不依赖 legacy：smoke 目标 Agent 进程非 `he_auto_responder.py` | dev-standard §1.2/§1.4/§1.5 | `systemctl status <agent unit>` 确认非 Python responder；或 `ls /root/hermes-bridge/` 不存在 |

### 9.3 smoke 脚本草案

```bash
# 前置：UA_AUTH_PASSWORD、UA_GATEWAY_URL 已配；目标 Agent 已 ils ws 接入
curl -s http://localhost:19800/api/chat/send \
  -H 'Content-Type: application/json' \
  -d '{"target_agent_id":"<h5 or h6 uuid>","text":"m1 smoke ping"}'
# 断言响应含 event_id 且 status:"accepted"
curl -s 'http://localhost:19800/api/chat/messages?since=0' | jq '.messages[-1] | {status,event_id,route}'
# 等待 Agent 回复，再查 status 应为 acked
```

验收命令必须可直接执行（`development-standard.md` §2）。smoke test 允许"打开浏览器手动验证"作为补充但不能作为唯一验收（同上）。

---

## 10. 不允许进入 M1 的功能清单

`decisions` §4.4 明确不做 + review §5.2 历史遗留需移除/禁用的项汇总：

### 10.1 不做（M1 范围外，M2/M3 候选）

| 功能 | 依据 | M1 处理 |
|---|---|---|
| vault 主界面 / 资产入库 / OCR / 截图导入 / 文件拖放 | decisions §4.4、§2.2 | 不做 |
| 语音输入 | decisions §4.4、§8.3 | 不做 |
| 结构化 `reasoning.delta` / `tool.event` 协议 | decisions §2.3、§4.4、§5.5 | 不做 |
| 完整基地看板卡片 | decisions §4.2、§4.4 | 不做（M1 只聚合灯） |
| audit 详情视图 | decisions §8.3 | 不做 |
| emergency fallback 自动切换 | decisions §4.1、§8.3 | 不做（留状态位，M2 做） |
| 与 OMIMA Web 的资产引用跳转 | decisions §2.2、§8.3 | 不做 |
| SSE 事件回放（接 Gateway `/events/replay`） | §6.4 本 spec | 不做（M2） |
| 任务执行器 / IDE / Git 操作 / 系统命令执行 | decisions §4.4、go-code-standard §1.3 | 不做 |

### 10.2 需移除/禁用的历史遗留（review §5.2）

| 遗留 | 位置 | M1 处理 |
|---|---|---|
| `buildTask`/`detectTaskType`/`agentTypeForTask`/`acceptanceType` | `main.go:474-532` | 删除或标注 deprecated；M1 不做任务执行器，这是 cockpit 期意图分类残留 |
| 前端 `/task` 斜杠命令 | `index.html:285` | 移除 |
| 前端 detail panel + tool log 占位 | `index.html:143-152, 337-374` | 降级或移除；M1 无结构化工具事件源，保留是伪装 |
| `tryLogin` 的 `"name": "OB Cockpit"` | `main.go:711` | 改为通信手台命名 |
| `sysBanner` legacy 安装提示 | `index.html:121-125` | 更新或移除（依赖 §9.1 legacy 退役确认） |

### 10.3 保留但标注的已知项

| 项 | 位置 | 处理 |
|---|---|---|
| `httpClient` `InsecureSkipVerify: true` | `main.go:29` | 内部 self-signed 保留，M1 验收记录为已知项 |
| `chatMessages` 内存上限 200 无持久化 | `main.go:44` | M1 接受内存会话内可见（decisions §4.1 原文允许），但 §5.4 淘汰策略修订保护失败证据 |

---

## 11. 验收汇总与门禁

### 11.1 必过验收（decisions §7.2 + 本 spec 判据合并）

| 类 | 必过项 | 全部通过的判定 |
|---|---|---|
| 状态机 | S1（§2）/A3 | `go test ./cmd/ob -run TestMessageStatus -count=1` + `TestChatSendAcceptsGatewayReceipt` |
| `/api/chat/send` | A1-A6（§4.3） | 六项单测全过 |
| `/api/chat/messages` | M1-M3（§5.3） | 三项单测全过 |
| `/api/chat/stream` | E1-E4（§6.3） | 四项全过（含 wsclient reconnect 不回归） |
| Gateway 回执 | G1 ack 调用、G2 证据可见（§3） | 集成测试 send→reply 断言 ack 发出 + 证据可见 |
| 基地聚合灯 | B1-B4（§8.3） | 四项全过 |
| 工作流边界 | W1-W5（§7.5） | 代码审查 + W1/W2/W3 单测 |
| smoke test | L1-L4（§9.2） | 前置满足后全过 |

### 11.2 禁止交付标准（decisions §7.4）

出现任一即不得宣称 M1 完成：
- 只改 UI，状态来源仍是假的
- 只显示 loading，不显示消息生命周期
- 失败不可重试或失败原因不可见
- 为推理看板新增无协议约束的假事件源
- 破坏现有 Gateway/WSS/SSE 通信主链
- 把 `@omima/vault` 当产品主线接入
- 把 vault 主产品能力搬进 OB

### 11.3 不破坏基线

`cmd/ob/wsclient_test.go` 三个用例（`TestReconnect_BackoffResetsAfterSuccess` / `TestSendRequest_DisconnectedReturnsImmediately` / `TestClose_UnblocksPending`）是 M1 不得回归的基线。`go test ./cmd/ob -count=1` 必须全过。

---

## 12. 实现顺序（本文档不执行，仅作编码依据）

1. **ChatMessage 结构改造 + 状态机**（§1、§2）——数据载体先行，无它则 A/G 无落点。
2. **`handleChatSend` 解析 Gateway `accepted` 响应 + canonical 字段**（§3、§4）——Gateway 侧零改动，OB 纯解析接证据，性价比最高。
3. **OB ack Gateway + `acked` 迁移**（§3.3、§2.4）——闭合回执链路。
4. **`/api/chat/messages` 返回结构收紧 + 淘汰策略**（§5）。
5. **SSE 补 status/workflow 事件**（§6、§7）。
6. **前端通信手台消息生命周期展示**——后端状态机稳定后做 UI。
7. **基地聚合灯三档判据 + 文案**（§8）。
8. **失败重试**（§2.2 failure path）。
9. **移除 §10.2 历史遗留**。
10. **H5/H6 smoke test + 验收**（§9，前置 §9.1 满足）。

顺序原则（`decisions` §8.2）："先把状态机和证据链做稳，再做 UI 表达。不得从视觉重做开始。"

---

签名：**ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2）**
日期：**2026-06-27**

> 补记：本文为编码前 Spec，未运行任何测试（M1 尚未实现）。所有字段名/行号来自 `cmd/ob/main.go`（commit `a674e22`）与 `cmd/gateway/main.go`（同 commit）静态核对。Gateway `/chat` 响应字段来自 `main.go:437-452`，`/events/ack` 请求结构来自 `main.go:282-310`，OB ChatMessage 现状来自 `main.go:57-65`，handleChatSend 现状来自 `main.go:537-593`。`sent` 状态选 A 的判断依据是 Gateway 响应无独立 `sent` 中间态（`main.go:438` 直接 `accepted`）。smoke test 前置 §9.1 的 legacy 切换状态本轮未实查 systemd，标为需 Hermes/老何确认。本文实现留给后续任务，本文档不修改任何代码。
