# OB M1 编码前工程复核与验收清单（ZCode）

| 项 | 内容 |
|---|---|
| 审查人 | ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2） |
| 日期 | 2026-06-27 |
| 性质 | 工程复核 + 验收清单；不写业务代码，不改 OB，不改既有设计文档 |
| 依据 | `docs/decisions-20260627-ob-m1-convergence.md`（最高优先级）+ `docs/ob-formal-correction-design-20260626.md` §13–§42 四轮论证背景 + 三份开发规范 + `cmd/ob` / `cmd/gateway` 实际代码 |
| 分支 | `review/zcode-ob-m1-readiness-20260627`（从 master 派生；parent commit 为 `82541ca`，即 CC 的 M1 convergence baseline，`82541ca` 是 `e4c873f` 的 fast-forward 后代） |

---

## 0. 本文定位与诚实约束

本文不是第四轮论证的延续，而是编码前的一次"地基复核"。目的只有一个：在 Codex 进入 M1 编码之前，确认边界是否真的收敛、验收项是否可执行、当前代码哪些可复用、哪些是必须改造的历史遗留。

方法上的诚实约束：
- 全部结论基于实际源码静态核对，未运行 M1 验收脚本（M1 尚未实现）。
- 引用的代码行号基于审查时点（master `e4c873f`）的 `cmd/ob/main.go`、`cmd/ob/wsclient.go`、`cmd/ob/web/index.html`、`cmd/gateway/main.go`。若后续 commit 改动这些文件，行号需重新核验，但结论结构在文件未大改前稳定。
- 未跑 `go build ./...`、`go test ./...`——本轮交付物是一份文档，不修改任何代码，因此不触发构建/测试验证义务（符合 AGENTS.md §5"验证义务只对代码改动生效"）。

---

## 1. 收敛复核结论：M1 严格收敛为三件事

复核 `decisions-20260627-ob-m1-convergence.md` §2.1、§4 与 `ob-formal-correction-design-20260626.md` §38–§42 四轮收口，确认 OB M1 已严格收敛为：

1. **通信手台**（§4.1）：发文本、展示消息生命周期 `draft → sending → sent → accepted → acked`（带 `failed → retrying` 分支）、失败重试、保留本地会话历史、Gateway 不可用时给明确状态。
2. **基地聚合灯**（§4.2）：首页状态压缩层，绿/黄/红三档，必须来自真实数据，不允许纯前端硬编码绿灯。
3. **AI 工作流文本态展示看板**（§4.3）：灰色、可收起、可暂停的"系统正在工作"状态流；采纳第四轮选 A——只做文本态中间状态展示，不引入 `reasoning.delta` / `tool.event` 结构化协议。

**与"第三轮/第四轮遗留争议"的衔接**：第四轮 §42.2 的"推理展示是无源之水"二选一，已被 `decisions-20260627` §2.3 明确选 A 解决——M1 把 `reasoning.delta` / `tool.event` 移出范围，留到 M2/M3。这是本轮不需要再争的，验收清单按选 A 落地即可。

收敛判定：**通过。** 三件事边界清晰，且与 §4.4"明确不做"清单（vault 主界面 / 附件采集 / OCR / 任务执行器 / Git / 系统命令 / 结构化 reasoning 协议 / 复杂 cockpit）形成正反闭合。

---

## 2. 越界边界复核：五项禁止全部成立

| 越界项 | 收敛文档出处 | 核对结论 |
|---|---|---|
| 不接 `@omima/vault` | §9 现状事实表 + §2.2 | 通过。`@omima/vault` 已被第三轮判定为 0.0.1 孤儿原型，`decisions` §9 明确"M1 禁止当接线对象" |
| 不写 `@omima/core` | §2.2、§4.4 | 通过。M1 不做 vault 入库、不写 user asset，OB 不直接操作 `@omima/core` |
| 不承载原始附件 | §2.2、§4.4 | 通过。M1 只发文本，附件采集是 OMIMA Web 的主产品能力 |
| 不新增 `reasoning.delta` / `tool.event` 结构化协议 | §2.3、§4.4、§5.5 | 通过。采纳选 A，结构化推理协议进 M2/M3 |
| 不复制 OMIMA Web 的 vault 主产品能力 | §2.2、§4.4、§6.6 | 通过。OB 只做引用卡片/跳转入口，不做导入、确认、搜索、资产管理 UI |

边界复核判定：**通过。** 五项禁止与 §9 现状事实表（`@omima/web`/`@omima/core` 是主产品面，OB 是通信侧）自洽。

---

## 3. 工程边界的关键发现：Gateway 回执证据已存在，OB 没接

这是本轮复核最重要的发现，直接决定验收清单第 5 项的可执行性，也决定编码顺序。

### 3.1 Gateway 已生产全部回执证据

`cmd/gateway/main.go:437-452` 的 `/chat` 响应已经返回 M1 验收需要的全部字段：

```text
status:                   "accepted"
event_id:                 evt_xxx
message_id:               msg_xxx
conversation_id / conv_id
target_connected:         bool
connection_count:         int
delivered_to_connections: int
failed_writes:            int
ack_required:             true
route:                    "gateway.ws.agent_app" | "gateway.ws.agent_legacy" | "gateway.ws.clients"
```

并且 Gateway 侧已经具备完整的回执基础设施：
- `POST /events/ack`（`main.go:282`）——消费方回执，记录 `event_id` / `event_key` / `consumer_id` / `status`，经 `gateway.RecordEventConsumerStatus`。
- `GET /events/replay`（`main.go:270`）——按 `since_event_id` 重放未消费事件，经 `gateway.ReplayEventsSince`。
- `GET /events/status`（`main.go:266`）——连接快照，经 `gateway.EventStatusSnapshot`，OB 的 `gatewayAgents()`（`main.go:184`）已用它取 ready agent。
- `gateway.StoreEventForReplay` + `gateway.RecordEventDeliveryRouted`（`main.go:435-436`）——每条 chat 已落 replay 存储 + delivery 记录。

**结论：M1 验收第 4 项"消息详情可见 Gateway 证据"不是要造证据，是要接线——让 OB 把 Gateway 已经返回的 `accepted` 响应解析出来，存进消息记录，展示给前端。**

### 3.2 OB 当前丢弃了全部回执证据

`cmd/ob/main.go:537-593` 的 `handleChatSend`：

```go
resp, err := httpClient.Post(httpGateway+"/chat", ...)
...
resp.Body.Close()   // ← main.go:570：响应体直接 Close，未解析
if resp.StatusCode >= 300 {
    writeJSON(w, 502, ...)
    return
}
...
writeJSON(w, 200, map[string]any{"status": "sent"})  // ← main.go:592
```

问题清单：
1. **响应体未解析**（`main.go:570` `resp.Body.Close()` 前无 `json.Decode`）。Gateway 返回的 `event_id` / `target_connected` / `delivered_to_connections` / `route` / `ack_required` 全部被丢弃。
2. **OB 返回状态是 `"sent"`，Gateway 返回的是 `"accepted"`**。两者语义不同：Gateway 已路由并记录 delivery，OB 却报一个比 Gateway 更早的 `sent` 状态，状态机存在断层。
3. **无状态机**。`ChatMessage` 结构（`main.go:57`）只有 `Direction`（sent/received）和 `Subtype`，没有 `Status` 字段承载 `sending/sent/accepted/acked/failed/retrying`。`decisions` §4.1 要求的六态状态机在代码层完全不存在。
4. **无 ack 接线**。OB 收到 chat 事件后（`handleWSMessage` `main.go:354`）只存进 `chatMessages` 并推 SSE，从不调 `POST /events/ack`。Gateway 的 `ack_required: true` 对 OB 是悬空字段。
5. **无重试证据**。`chatMessages` 是 `[]ChatMessage` 内存切片（`main.go:44`），上限 200，无持久化、无 per-message 的 gateway 证据、无重试次数/重试记录。

### 3.3 字段规范偏离

`channel-protocol-standard.md` §2 明确禁止字段：`content`（应用 `text`）、`from_agent`（应用 `from_agent_id`）。OB 的 `ChatMessage`（`main.go:57`）字段名是 `Content`（`json:"content"`，`main.go:61`），`handleChatSend` 向前端返回的也是 `content`。前端 `index.html` 通篇用 `m.content`。`handleWSMessage` 的 chat 分支（`main.go:356-376`）同时解析规范字段 `text`/`from_agent_id` 和遗留字段 `content`/`from_agent`，以兼容旧消息——这是 §5.3 允许的"解析容忍旧字段"，但 `ChatMessage` 的 canonical 字段名仍是禁用名 `content`。

`decisions` §5.3 明确"新增消息字段必须保持 Gateway 既有 `text`/`from_agent_id`/`target_agent_id` 主字段，不回退到旧字段命名"。当前 OB 的 `Content` 字段是偏离项，M1 应在收紧返回结构时一并纠正（新增 `Text` 字段，`content` 作为兼容读路径）。这是 §8.2 第 2 步"`/api/chat/*` 返回结构收紧"的应有之义。

### 3.4 结构化 reasoning 源确认不存在

复核第四轮 §42.2 的判断，本轮再次核对：
- `cmd/ob/main.go:62` `Subtype string` 注释 `thinking / tool_call / result`，前端 `index.html:308-318` 三个渲染分支（`thinking`/`tool_call`/`tool_result`）。
- 全 `cmd/ils` grep `reasoning|thinking|tool_call|subtype|tool_event` **零命中**——ILS 不生产这些。
- 全 `cmd` grep `reasoning\.delta|tool\.event|reasoning_delta` **零命中**——无任何组件生产结构化推理事件。

**结论：第四轮"无源之水"判断成立，`decisions` 选 A 正确。** M1 的 AI 工作流看板只能基于：(a) OB 本地从通信状态派生的过程提示（"正在发送/Gateway 已接收/等待 Agent 回复"）；(b) Agent 通过 chat text 字段返回的 `thinking` 类文本或普通中间文本。验收第 6 项（灰色工作流可展示通信状态和安全中间文本）按此落地。

---

## 4. M1 编码前验收清单

清单分六类。每项标注：**依据**（收敛文档出处）、**当前代码状态**、**验收命令/判据**。判据必须是可直接执行的 shell 或可观测断言，符合 `development-standard.md` §2"验收命令必须是可直接执行的 shell 命令"。

### 4.1 消息状态机

| # | 验收项 | 依据 | 当前状态 | 验收判据 |
|---|---|---|---|---|
| S1 | `ChatMessage` 新增 `Status` 字段，枚举 `sending/sent/accepted/acked/failed/retrying`（至少） | §4.1、§5.3 | 缺失（`main.go:57` 无 `Status`） | `go test ./cmd/ob -run TestMessageStatus -count=1` 覆盖六态迁移 |
| S2 | happy path `sending → sent → accepted → acked` 全程可观测 | §7.2 第 2 项 | 缺失 | 单元测试断言四态顺序，且 `accepted` 来自 Gateway 响应解析 |
| S3 | failure path `failed`，可进入 `retrying`，重试生成新状态记录不覆盖原失败证据 | §5.3、§7.2 第 3 项 | 缺失 | 单测：注入 Gateway 502，断言 `failed`；触发重试，断言新记录 ID 不同于原失败记录 |
| S4 | 字段规范：canonical 字段为 `text`/`from_agent_id`/`target_agent_id`，`content`/`from_agent` 仅作兼容读 | §5.3、protocol §2 | `Content` 偏离（`main.go:61`） | `go vet ./cmd/ob` + 单测断言新发消息序列化用 `text` |
| S5 | 状态机不破坏 Gateway/WSS/SSE 主链路 | §3.1、§7.4 | 主链路在 | `go test ./cmd/ob -count=1`（含 `wsclient_test.go` 现有三个 reconnect 用例不回归） |

### 4.2 `/api/chat/send`

| # | 验收项 | 依据 | 当前状态 | 验收判据 |
|---|---|---|---|---|
| A1 | 解析 Gateway `/chat` 响应，至少捕获 `event_id`/`target_connected`/`delivered_to_connections`/`route` | §7.2 第 4 项、§4.1 | 丢弃（`main.go:570` `resp.Body.Close()` 前无解析） | 单测：mock Gateway 返回 `accepted` 响应，断言 OB 存下四个字段 |
| A2 | 返回结构包含 Gateway 证据，状态对齐 Gateway 的 `accepted` | §3.1、§5.3 | 返回 `{"status":"sent"}` 无证据 | 单测断言响应含 `event_id` 且 `status` 反映 accepted |
| A3 | Gateway 不可达时返回 503 + 明确文案 | §4.1 | 部分有（`main.go:548` 503，但仅在 `wsClient` 未连时） | 单测：mock Gateway 连接拒绝，断言 503 + 文案 |
| A4 | 输入校验：`to_agent`/`content`（`text`）非空 | §5.3 | 有（`main.go:542`） | 单测：空 body 返回 400 |

### 4.3 `/api/chat/messages`

| # | 验收项 | 依据 | 当前状态 | 验收判据 |
|---|---|---|---|---|
| M1 | 返回结构含每条消息的 gateway 证据字段（`event_id`/`route` 等） | §7.2 第 4 项 | 缺失（`main.go:596` 只返回 id/from/to/content/subtype/timestamp/direction） | 单测：send 后立即 messages，断言返回含 `event_id` |
| M2 | `since` 游标正确（增量轮询） | §8.2 第 2 步 | 有（`main.go:597-615`） | 现有逻辑保留，单测覆盖 `since` 过滤 |
| M3 | 消息上限/淘汰不丢证据 | §5.3 重试不覆盖证据 | 上限 200 硬编码（`main.go:389,587`） | 单测：超 200 条后最旧被淘汰但失败记录可追溯 |

### 4.4 `/api/chat/stream`（SSE）

| # | 验收项 | 依据 | 当前状态 | 验收判据 |
|---|---|---|---|---|
| E1 | SSE 推送含状态变更事件（不只是 received 消息） | §8.2 第 3 步、§4.3 | 仅推 `received` 类 ChatMessage | 单测：send 触发 `accepted` 后，SSE client 收到状态事件 |
| E2 | 灰色工作流流：通信状态（"等待 Agent 回复"等）作为可暂停可收起事件推送 | §4.3、§5.4 | 缺失 | 前端审查清单 + 可观测：SSE 收到 `kind:workflow` 事件 |
| E3 | SSE 重连（`index.html:183` 3s 重连）不丢消息 | §5.4 | 有重连逻辑 | `wsclient_test.go` reconnect 用例不回归 |
| E4 | 不把本地派生状态伪装成上游真实事件 | §5.4、§4.3 | —— | 代码审查：workflow 事件标注 `source:local_derived` 区分 |

### 4.5 Gateway 回执证据

| # | 验收项 | 依据 | 当前状态 | 验收判据 |
|---|---|---|---|---|
| G1 | OB 收到 chat 事件后调 `POST /events/ack`（ack_required=true 时） | protocol §6、§7.2 第 4 项 | 缺失（OB 从不 ack） | 集成测试：send→Agent reply，断言 Gateway 收到对应 `event_id` 的 ack |
| G2 | 消息详情可见 `event_id`/`route`/`target_connected`/`delivered_to_connections` 或等价字段 | §7.2 第 4 项 | Gateway 侧已有（`main.go:446-448`），OB 侧未接 | §4.2 A1 落地后此项自动满足 |
| G3 | replay 能力可观测：`GET /events/replay?since_event_id=` 返回未消费事件 | protocol §6、§3.3 长期稳定 | Gateway 已有 | 一次性只读命令：`curl 'http://gateway:8001/events/replay?event_key=chat&since_event_id=<id>'` 返回非空 |
| G4 | 主链路 `OB→POST /chat→Gateway→Agent WSS→reply→broadcast→OB WSS→SSE→前端` 未被破坏 | §3.1、§7.4 | 在 | 集成 smoke test（见 §4.8） |

### 4.6 基地聚合灯真实数据来源

| # | 验收项 | 依据 | 当前状态 | 验收判据 |
|---|---|---|---|---|
| B1 | 聚合灯状态来自真实数据，非前端硬编码 | §4.2、§7.2 第 5 项、§7.4 | 部分有（`gatewayAgents()` 已用 `/events/status`） | 代码审查 + 断言：前端不出现硬编码 `green` 字面量 |
| B2 | 绿档判据收紧为"所有配置主基地 ready，或至少两个主基地 ready 且无红项" | §4.2 表 + 第四轮 §42.3 第 1 项 | 当前 OB 无聚合灯逻辑 | 单测覆盖三种判据组合（全 ready→绿 / 一退→黄 / 无可用→红） |
| B3 | 红/黄给出用户下一步文案 | §4.2、§6.3 | 缺失 | 前端审查清单：红态必带"重试/切换目标/查看详情"之一 |
| B4 | 数据来源可追溯（Gateway `/events/status` + 本地探测延迟） | §4.2、§3.3 | `/events/status` 已接 | `curl http://gateway:8001/events/status` 返回含 `ready` 字段 |

### 4.7 灰色工作流展示隐私边界

| # | 验收项 | 依据 | 当前状态 | 验收判据 |
|---|---|---|---|---|
| P1 | 不展示完整 CoT / system prompt / developer prompt | §4.3、§7.2 第 7 项 | 现状不展示（也无源） | 代码审查：前端无 prompt 渲染分支 |
| P2 | 不展示密钥/token/隐私字段/用户敏感原文/未过滤工具输出 | §4.3、§5.3 | —— | 代码审查：日志（`slog`）与 SSE payload 均无原始敏感字段；建议加隐私过滤审查清单 |
| P3 | `visibility: user|operator|audit`，普通用户默认只看 `user`，`operator`/`audit` 仅审计/运维视图可见 | §4.3、§5.5、第四轮 §42.3 第 2 项 | 缺失 | 代码审查：workflow/状态事件带 `visibility`，前端默认过滤 |
| P4 | 区分真实上游事件与本地通信派生状态，不以前者伪装后者 | §2.3、§4.3、§5.4 | —— | 代码审查：事件带 `source` 字段（`upstream` vs `local_derived`） |
| P5 | 灰色流可暂停、可收起、不遮挡主消息 | §5.4、§6.4 | 前端无此控件 | 前端审查清单 |

### 4.8 H5/H6 真实链路 smoke test

| # | 验收项 | 依据 | 当前状态 | 验收判据 |
|---|---|---|---|---|
| L1 | 至少一个真实链路（H5 或 H6）端到端 smoke test | §7.1、§7.2 第 1 项 | 见下方说明 | 见 §5 |
| L2 | smoke test 覆盖 happy path 4 态 + failed | §7.2 第 2、3 项 | —— | smoke 断言：消息走完 `sending→accepted→acked`，再注入失败走 `failed` |
| L3 | smoke test 不依赖 legacy Python responder 链路 | dev-standard §1.2、§1.4 | **风险点**，见 §5 | smoke test 目标 Agent 必须是 `ils ws` 直连形态，非 `inbox.sock`+Python 形态 |

**验收清单总体判定**：可执行。唯一阻塞项是 §5 的 legacy 链路风险——若 H5/H6 现网仍是 Python responder 形态，smoke test 的"真实链路"定义需要先和 Hermes/老何对齐。

---

## 5. 当前代码：可复用基础 vs 需改造的历史/debug/cockpit 遗留

### 5.1 M1 可复用基础（保留增强，不重写）

| 代码 | 位置 | 复用价值 |
|---|---|---|
| WSClient 长连接 + 重连 + 写互斥 + ping/pong + pending 请求释放 | `wsclient.go` 全文 | 通信主线骨架。`wsclient_test.go` 三个用例（backoff 重置 / 断线即返回 / Close 释放 pending）是 M1 不得回归的基线 |
| `gatewayAgents()` 用 `/events/status` 取 ready agent | `main.go:184-244` | 聚合灯的真实数据来源之一，已接线 |
| `handleAgents` 三级 fallback（gateway→ws_cache→orchestrator proxy） | `main.go:156-182` | 数据来源容错思路可保留 |
| `handleChatSend` 向 Gateway `POST /chat` 的发送路径 | `main.go:552-565` | 主链路发送路径正确（HTTP POST，非 WS chat:send），只需补响应解析 |
| SSE hub fan-out + 注册/注销 + 慢客户端 skip | `main.go:621-695` | 推送骨架可复用，需补状态事件类型 |
| `handleWSMessage` 同时匹配 `chat` 和 `chat:reply` | `main.go:354` | 符合 protocol §4 要求，保留 |
| 环境配置机制 `UA_GATEWAY_URL`/`UA_ORCHESTRATOR_URL`/`UA_OB_PORT`/`UA_AUTH_TOKEN` | `main.go:70-81` | 部署配置基础 |

### 5.2 需正式改造的历史/debug/cockpit 遗留

| 遗留 | 位置 | 性质 | M1 处理 |
|---|---|---|---|
| `handleChatSend` 丢弃 Gateway 响应 | `main.go:565-570` | **核心缺陷** | 必改：解析 `accepted` 响应，接回执证据 |
| `ChatMessage` 无 `Status` 字段、canonical 字段名 `content` 偏离 | `main.go:57-65` | 协议偏离 | 必改：加 `Status`，canonical 用 `text` |
| OB 从不 ack Gateway | `handleWSMessage` chat 分支 | 回执断层 | 必改：收 chat 后调 `/events/ack` |
| `buildTask`/`detectTaskType`/`agentTypeForTask`/`acceptanceType` | `main.go:474-532` | **task dispatch 残留**——M1 不做任务执行器（§4.4），这是 cockpit 期的意图分类遗留，且与第四轮"OB 不做隐式意图识别"冲突 | 建议删除或显式标注 deprecated；若保留需说明 M1 不调用路径 |
| 前端 `handleSlashCommand` 的 `/task` 创建任务 | `index.html:285` | cockpit 遗留 | M1 不做任务执行器，应移除或禁用 |
| 前端 detail panel + tool log 占位 | `index.html:143-152, 337-374` | debug/cockpit 皮肤 | M1 收敛为通信手台，detail panel 应降级或移除；tool log 若保留需接真实工具事件（M1 选 A 下无结构化源，应移除伪装） |
| `tryLogin` 的 `"name": "OB Cockpit"` | `main.go:711` | cockpit 命名遗留 | 改为通信手台命名 |
| `sysBanner` 提示 `git clone ... AGENT_HANDOFF.md` 安装通信桥 | `index.html:121-125` | 早期接入提示，指向 legacy 安装路径 | 评估：若 legacy bridge 已退役（见 §5.3），此提示应更新或移除 |
| `chatMessages` 内存上限 200 无持久化 | `main.go:44,389,587` | M1 §4.1 要求"保留本地会话消息历史" | M1 可接受内存会话内可见（§4.1 原文），但失败证据需可追溯——结合 S3 |
| `httpClient` `InsecureSkipVerify: true` | `main.go:29` | self-signed 内部用 | 内部用可保留，但 M1 验收应记录此为已知项 |

### 5.3 legacy 链路风险（smoke test 阻塞项）

`channel-protocol-standard.md` §8"当前已验证的链路"（2026-06-14）写的是：

```text
OB → Gateway → 老何 WSS daemon → bridge inbox.sock（legacy，待替换）
  → he_auto_responder.py → outbox.ndjson → daemon outbox watcher → POST /api/gateway/chat
```

且 §9 P1-P4 明确 `ils ws` 替代 daemon+bridge、Agent 本体内嵌通信循环、清理 Python responder 均**未完成**。`development-standard.md` §1.4 已把 `ils daemon` / `ils bridge` / Python responder 标记为 legacy。

**风险**：验收清单 L1/L3 要求"H5/H6 真实链路 smoke test 且不依赖 legacy"。若 H5（`h5-hermes-aws-hk`）或 H6（`h6-hermes-sz-aliyun`）现网仍是 Python responder 形态，则：
- "真实链路"实际跑在 legacy 上，违反 dev-standard §1.4"立即停止向 legacy 路径添加新功能"的精神（虽然 smoke test 不是新增功能，但以 legacy 为验收对象会让 M1 验收绑定 legacy）。
- 这不是 OB 代码能解决的问题，是 Hermes/老何侧的 Agent 接入形态问题。

**建议**：M1 smoke test 验收前，必须由 Hermes/老何确认至少一个 H5/H6 Agent 已切到 `ils ws` 直连形态（dev-standard §1.5"Agent 本体进程内嵌 ILS 通信库或调用 `ils ws`"）。若现网仍是 legacy，应在验收清单 L1 标注"前置依赖：H5/H6 任一 Agent 完成 `ils ws` 切换"，并把它列为 M1 编码前与 Hermes 对齐的事项，而非 OB 单方面能闭环的验收点。这一项超出本轮（OB 工程复核）范围，但必须显式标出，不能藏。

---

## 6. 编码顺序建议（不编码）

基于 `decisions` §8.2 的顺序，结合 §3 的"Gateway 证据已存在、OB 未接"发现，给出带依据的顺序。**本轮只给顺序与理由，不写代码。**

1. **后端状态机 + ChatMessage 结构改造**（S1/S4）。先定义 `Status` 字段和 canonical 字段名，这是后续所有接线的数据载体。不先定结构，A1/G1 无处落字段。
2. **`handleChatSend` 解析 Gateway `accepted` 响应**（A1/A2/G2）。这是 §3 发现的核心接线点——Gateway 证据现成，OB 补解析即可，工作量小、收益最大，直接满足验收第 4 项。
3. **OB ack Gateway**（G1）。收到 chat 事件后调 `/events/ack`，闭合 `ack_required` 链路，让 `acked` 状态有真实来源。
4. **`/api/chat/messages` 返回结构收紧**（M1/M3）。在前两步数据落地后，返回结构自然带上证据。
5. **SSE 补状态事件 + workflow 事件**（E1/E2/E4）。状态机有了，推送层补事件类型。
6. **前端通信手台消息生命周期展示**。后端状态机稳定后，前端渲染 `sending/accepted/acked/failed`，这是 §8.2"不得从视觉重做开始"的体现。
7. **基地聚合灯真实数据接入**（B1-B4）。`gatewayAgents()` 已接 `/events/status`，补聚合判据 + 三档文案。
8. **灰色工作流流接入文本态中间状态**（P1-P5）。选 A 下，基于通信派生状态 + Agent `thinking` 文本，不造协议。
9. **失败重试**（S3）。状态机有 `failed→retrying` 后，接重试生成新记录。
10. **H5/H6 smoke test + 验收审查**（L1-L3 + §4 全清单）。前置：§5.3 legacy 切换确认。

顺序原则与 `decisions` §8.2 一致："先把状态机和证据链做稳，再做 UI 表达"。本轮额外强调：**第 2 步（解析 Gateway 响应）是性价比最高的接线点**，因为 Gateway 侧零改动，OB 侧是纯解析 + 落字段，应优先于其他接线。

---

## 7. 收口意见

OB M1 的收敛决策在边界和范围上成立：三件事清晰、五项越界禁止闭合、选 A 解了第四轮遗留的推理源争议。进入编码前真正的阻塞不是设计争议，而是三件工程事实：

1. **Gateway 回执证据已存在，OB 没接**（§3）——这是 M1 最该优先的接线点，不是造证据。
2. **`ChatMessage` 无状态机、字段名偏离协议**（§3.2/§3.3）——数据载体没定，所有验收项无落点。
3. **H5/H6 真实链路可能仍跑在 legacy Python responder 上**（§5.3）——smoke test 的"真实"定义依赖 Hermes 侧切换，不是 OB 单方能闭环。

这三件不解决，验收清单 §4 里 S/A/G/L 四类都不可执行。解决后，§4 清单可直接驱动 M1 编码与验收。

签名：**ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2）**
日期：**2026-06-27**

> 补记：本轮全部结论基于 `cmd/ob`（`main.go`/`wsclient.go`/`wsclient_test.go`/`web/index.html`）、`cmd/gateway/main.go`、`cmd/ils` grep 零命中、三份开发规范、`decisions-20260627`、`ob-formal-correction-design-20260626` §13–§42、`omima-concept-calibration-20260624` 的静态核对。未运行 `go build`/`go test`（本轮不修改代码，不触发构建验证义务）。Gateway 字段清单来自 `cmd/gateway/main.go:437-452` 实际响应体，非推测。`reasoning.delta`/`tool.event` 零命中来自全 `cmd` grep。若 Hermes bridge 或 uasclient 自审查时点后新增结构化 reasoning 生产者，§3.4 结论需重新核验。H5/H6 现网 Agent 接入形态（`ils ws` vs legacy Python）本轮未实查 systemd 状态，§5.3 标为需 Hermes/老何确认的前置项。
