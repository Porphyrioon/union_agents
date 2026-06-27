# OB M1 UI/UX 功能设计需求稿

| 项 | 内容 |
|---|---|
| 作者 | Trae |
| 日期 | 2026-06-27 |
| 状态 | 需求稿（M1 实施前置） |
| 适用 | `D:\ua-workspaces\union_agents\cmd\ob` 的前端、状态机、错误处理 |
| 上游决策 | `docs/decisions-20260627-ob-m1-convergence.md` §2、§4、§6、§7 |
| 协议基线 | `docs/channel-protocol-standard.md`、`docs/go-code-standard.md` |
| 概念校准 | `docs/omima-concept-calibration-20260624.md` |
| 历史背景（不替代上游） | `docs/ob-formal-correction-design-20260626.md` §13–§42 |

---

## 0. 写作约定

- 本稿只描述 M1 必须覆盖的功能、状态、页面信息结构和失败体验；不规定视觉、字号、颜色、间距等细节（视觉稿单独出）。
- 状态名、字段名以 `docs/go-code-standard.md` §2、`docs/channel-protocol-standard.md` §3 为准；前端展示文案是后端字段的本地化表达，不影响协议。
- 普通用户不应看到 `keeper` / `worker` / `Orchestra` / 席位 / 内部相位等内部词（见 `omima-concept-calibration-20260624.md` §2.2、§4）。所有用户可见文案按"助手 / 基地 / 任务线程 / 通信"组织。

---

## 1. 设计目标

### 1.1 业务目标

OB M1 是老板和 UnionAgents 基地群之间的**通信手台 + 系统状态雷达**。三件事：

1. **通信手台**：把消息稳定、可观察地发到 Agent / 基地 / 任务线程；
2. **基地聚合灯**：把 H5 / H6 / JD-ECS / 本机等基地状态压成低干扰的三档指示；
3. **AI 工作流展示**：用灰色、可暂停、可收起的状态流，呈现"系统正在工作"的真实过程感。

OB 不重造 OMIMA 主产品界面；OMIMA 资产管理、贴图、OCR、确认卡片、找回能力归属 `@omima/web` / `@omima/core`。OB 只在需要时显示引用和跳转入口（见第 8 节）。

### 1.2 用户体验目标

| 目标 | 可观察的判据 |
|---|---|
| 一眼区分四种状态 | 用户能在 1 秒内说出"我没发出去 / 系统没接住 / 对方没回 / 失败要重试" |
| 失败必给下一步 | 每条红色状态必须挂至少一个"重试 / 切换目标 / 等待恢复 / 查看详情"动作 |
| 状态可追溯 | 每条消息的详情里能看到 Gateway 回执：`event_id`、`route`、`target_connected`、`delivered_to_connections`（或等价字段） |
| 状态来源真实 | 基地聚合灯来自 Gateway / Orchestrator / 本地探测；不出现"前端硬编码绿灯" |
| 推理展示不泄密 | 灰色工作流只显示摘要和工作流阶段；不出现完整 chain-of-thought、prompt、密钥、隐私原文 |
| 不抢戏 | 工作流不挡住主消息；聚合灯不抢首页；不复制 OMIMA Web 的 vault 主界面 |

### 1.3 明确不做

- 不做 vault 主界面、不做图片/文件/语音导入主流程、不做 OCR/确认卡片/资产管理；
- 不做 Agent runtime / IDE / Git / 命令执行器；
- 不做完整 chain-of-thought 展示；
- 不新增 `reasoning.delta` / `tool.event` 结构化协议（M1 阶段只做"Agent 文本事件模拟"展示，见第 6 节）；
- 不用纯 loading 动画替代状态机；
- 不把基地详情铺满首页（M1 首页优先通信手台）。

---

## 2. 页面信息架构

OB M1 单页应用，按"自上而下、自左而右"分为四区。**M1 不引入多路由**；所有内容都装在一个页内，靠分区、抽屉、浮层组织。

### 2.1 总体布局

```text
┌────────────────────────────────────────────────────────────────────┐
│  ① 顶部状态条：基地聚合灯 · 当前目标 · 连接/会话状态 · 设置入口     │
├──────────────┬─────────────────────────────────────┬───────────────┤
│              │                                     │               │
│  ② 目标侧栏  │  ③ 通信手台                         │  ⑤ 消息详情   │
│  - Agent     │     - 消息列表                      │  抽屉（按需）  │
│  - 基地      │     - 文本输入                      │  - Gateway    │
│  - 任务线程  │     - 工作流状态流（可折叠）        │    证据       │
│              │                                     │  - 重试记录   │
│              │                                     │               │
└──────────────┴─────────────────────────────────────┴───────────────┘
```

### 2.2 五个区域

| 区 | 职责 | 默认可见 | 备注 |
|---|---|---|---|
| ① 顶部状态条 | 聚合灯 + 当前目标 + 通信链路提示 + 设置 | 是 | M1 不做完整基地看板 |
| ② 目标侧栏 | Agent / 基地 / 任务线程 三种目标的切换 | 是 | 折叠态只显在线数 |
| ③ 通信手台 | 消息列表 + 输入 + 工作流状态流 | 是 | 视觉主体 |
| ④ 消息详情抽屉 | 单条消息的 Gateway 证据 / 重试记录 | 否 | 消息右侧"ⓘ"展开 |
| ⑤ 失败/恢复浮层 | 失败态用户下一步引导 | 触发即现 | 不抢占手台 |

### 2.3 目标侧栏的分组

侧栏按"目标类型"分三组，组织顺序固定（不允许用项目数排序代替类型分组）：

1. **任务线程**：M1 内可有可无。若有，按 `thread_id` 聚合最近 3 个，回车进入对应 thread。
2. **基地**：H5 / H6 / JD-ECS / 本机，按聚合灯规则排序（绿 > 黄 > 红），离线沉底。
3. **Agent**：当前基地下可见的 Agent，按 ready / last_seen 排序。

每个条目只暴露最少信息：

```text
┌──────────────────────────────┐
│ ● 老何                       │
│ H6 · hermes · 在线 · 2m 前   │
└──────────────────────────────┘
```

不允许出现"Agent Type / Agent UUID / Agent ID 前 8 位"等内部标识（UUID 顶部不展示，见 `omima-concept-calibration-20260624.md` §2.2）。

### 2.4 通信手台（主区）

```text
┌──────────────────────────────────────────────────────────────┐
│  消息区（自上而下，时间正序）                                  │
│   - 用户消息气泡                                              │
│   - 助手回复气泡                                              │
│   - 系统状态条（送达/接收/失败）                               │
│   - 灰色工作流状态流（折叠时为单行提示 "Agent 工作中…(展开)"）│
│                                                              │
│  ───────────── 视觉分隔  ─────────────                       │
│                                                              │
│  输入区                                                      │
│   [ 文本输入框 多行自适应 ]    [ 发送 ]   [ / 命令 ]          │
└──────────────────────────────────────────────────────────────┘
```

- 消息按 `Direction: sent | received` 区分对齐方向：sent 靠右、received 靠左。
- 灰色工作流状态流始终在消息区**底部、输入区上方**；不悬浮在消息气泡之上。
- 输入区在目标未选 / 通信中断时禁用并显式提示"选择目标后发送"或"通信中断，请等待恢复"。

---

## 3. 核心用户路径

### 3.1 路径 A：发一条消息并看到完整生命周期（happy path）

1. 用户进入 OB，顶部聚合灯为绿，目标侧栏默认选中第一个 ready Agent。
2. 用户在输入区打字，按 Enter / 点击"发送"。
3. 用户消息以 `Direction: sent` 出现，紧跟一行系统状态条 `draft → sending → sent → accepted`。
4. Gateway 推送目标 Agent 的 `event:ack` 后，系统状态条刷新为 `acked`。
5. 若 Agent 在响应中，灰色工作流状态流显示"正在理解 / 准备结论"等过程文本，**不阻塞**主消息区。
6. Agent 回复到达后，灰色工作流折叠为单行提示；新回复以 `Direction: received` 显示。
7. 用户可继续发下一条。

### 3.2 路径 B：目标离线，发不出去

1. 用户选中一个 offline Agent（侧栏标灰、聚合灯未必要变红）。
2. 输入区禁用并显式提示"目标离线，请选择其他助手"；"发送"按钮 ***REMOVED***d。
3. 用户切到 ready Agent，输入区恢复。

### 3.3 路径 C：发送中 Gateway 断开

1. 用户已点发送，消息以 `Direction: sent` 出现，状态停在 `sending`。
2. OB 后端探测到 Gateway 不可达（5xx / 超时 / WS 断线），状态条进入 `failed`，给出"原因：Gateway 不可达"。
3. 系统状态条右侧出现"重试"按钮。
4. 用户点击"重试"：状态进入 `retrying`，重新走 `sending → sent → accepted` 流程，**生成新的 event_id**，并在消息详情抽屉里保留原始失败证据。
5. 重试仍失败：停留在 `failed` 不重试，提示用户"切目标 / 等待恢复 / 查看详情"。

### 3.4 路径 D：发出去了但 Agent 长时间不 ack

1. 用户点发送，状态走 `sending → sent` 后停在 `sent`。
2. 超过 `ack_timeout`（M1 建议 8s，可配置）未收到 `event:ack`，状态进入 `failed`，原因：`ack 超时`。
3. 状态条挂"重试"按钮；若用户已经在该 thread 收到过对方的 ack，可选"等待"继续挂起不重试。

### 3.5 路径 E：Agent 已 ack 但长时间不回复

1. 状态走 `sending → sent → accepted → acked`。
2. 灰色工作流状态流开始显示 Agent 内部阶段（详见第 6 节）。
3. 超过 `reply_timeout`（M1 建议 60s，可配置）无 `received` 消息，状态进入 `failed`，原因：`Agent 回复超时`。
4. 灰色工作流保留为"已被记录但未完成"，方便用户查 audit。

### 3.6 路径 F：用户主动中止

1. 用户在 `sending / sent / acked` 任一阶段点消息右侧"中止"。
2. 状态进入 `failed`，原因：`用户主动中止`。
3. 灰色工作流标注"已中止"，但**不删除已发出的 Gateway event**；OB 后端只断开发送后的本地等待，Gateway 真实回执按原链路返回时，按"迟到"处理：进入消息详情抽屉的"迟到记录"区，不污染主消息列表。

### 3.7 路径 G：消息详情查看

1. 用户点消息右侧"ⓘ"。
2. 右侧抽屉滑出，显示：
   - 状态时间线（draft / sending / sent / accepted / acked / failed / retrying / replayed 各节点的 `ts` 与 `event_id`）；
   - Gateway 证据字段：`event_id` / `route` / `target_connected` / `delivered_to_connections`（或后端等价字段）；
   - 失败原因（如有）；
   - 重试记录（每次重试一行新证据）。

---

## 4. 消息生命周期设计

### 4.1 状态机

```text
                    ┌────────┐
                    │ draft  │  用户键入，未点发送
                    └────┬───┘
                         │  点击"发送"
                         ▼
                    ┌────────┐
                    │ sending│  OB → Gateway HTTP POST /chat
                    └────┬───┘
              失败 / 2xx │
        ┌────────────────┴─────────────────┐
        ▼                                  ▼
   ┌────────┐  Gateway 返回 2xx       ┌────────┐
   │ failed │  且 event 已下发        │  sent  │  Gateway 已接受
   └────┬───┘                         └────┬───┘
        │                                  │ 目标 Agent 收到 event:ack
        │                                  ▼
        │                             ┌────────┐
        │                             │accepted│  Gateway 已确认接收（中间态，可合并到 sent）
        │                             └────┬───┘
        │                                  ▼
        │                             ┌────────┐
        │                             │ acked  │  目标 Agent 发出 event:ack
        │                             └────┬───┘
        │                                  │ Agent 处理并回复（Direction: received）
        │                                  ▼
        │                             ┌────────┐
        │                             │  done  │  本次通信完成
        │                             └────────┘
        │ 用户点"重试"
        ▼
   ┌─────────┐
   │retrying │  重新走 sending → ... 生成新 event_id
   └────┬────┘
        │ 再次失败 → failed
        ▼
      failed  （可多次重试）
```

**状态合并建议**：M1 阶段允许把 `sent` 与 `accepted` 合并为同一外部态（"已送达"），但后端必须保留两个内部事件，前端详情抽屉里区分展示。

### 4.2 状态文案表

| 状态 | 用户可见文案 | 是否可操作 | 视觉 |
|---|---|---|---|
| `draft` | （本地，不显式提示） | 输入区可编辑 | — |
| `sending` | 正在发送… | 不可操作；"中止"可选 | 灰底 |
| `sent` | 已送达 Gateway | 不可操作 | 蓝灰 |
| `accepted` | （可与 sent 合并为"已送达"） | 不可操作 | 蓝灰 |
| `acked` | 助手已接收 | 不可操作 | 蓝 |
| `done` | 完成（隐式，不再显式标） | — | — |
| `failed` | 失败 + 原因 | "重试 / 切目标 / 查看详情" | 红 |
| `retrying` | 重试中… | "中止" | 黄 |
| `replayed` | （M1 不暴露给用户） | — | — |
| `cancelled`（用户主动中止） | 已中止 | "重发" | 灰 |

### 4.3 必填字段（消息条目）

| 字段 | 来源 | 必填 | 说明 |
|---|---|---|---|
| `id` | OB 本地 | 必填 | 自增 ID（沿用 `main.go:381` `chatMsgCounter`） |
| `direction` | OB 本地 | 必填 | `sent` / `received` |
| `target.base_id` | OB 本地 | 必填 | 选定的基地 ID |
| `target.agent_id` | OB 本地 | 必填 | 选定的 Agent ID |
| `target.thread_id` | OB 本地 | 选填 | 任务线程 ID（如有） |
| `text` | 用户输入 | 必填 | 文本内容（不携带原始附件） |
| `status` | OB 后端状态机 | 必填 | 上述 8 态之一 |
| `status_timeline` | OB 后端 | 必填 | `[{status, ts, event_id}, ...]` |
| `gateway.event_id` | Gateway 回执 | 发送后必填 | M1 关键证据 |
| `gateway.route` | Gateway 回执 | 发送后必填 | 例：`gateway.ws.agent_app` |
| `gateway.target_connected` | Gateway 回执 | 发送后必填 | 布尔 |
| `gateway.delivered_to_connections` | Gateway 回执 | 发送后必填 | 整数 / 列表 |
| `failure.reason` | OB 后端 | failed 时必填 | 字符串（受控词表见第 7 节） |
| `retry_of` | OB 后端 | retrying 时必填 | 引用原消息 `id` |

### 4.4 与 Gateway 协议的关系

- 发送：`POST /chat`，Body 使用 `from_agent_id` / `target_agent_id` / `text` / `conv_id`（与 `channel-protocol-standard.md` §3.1 一致）。
- 接收：`type: "chat"` 与历史 `chat:reply` 双兼容（与 `main.go:354` 处理一致）。
- M1 **不新增** `reasoning.delta` / `tool.event` 等结构化上游协议；推理展示走"Agent 文本事件模拟"（见第 6 节）。

### 4.5 重试规则

| 规则 | 描述 |
|---|---|
| 触发条件 | 当前 `status = failed` 且 `failure.reason` ∈ {`gateway_unreachable`, `send_timeout`, `ack_timeout`, `agent_offline`} |
| 次数 | M1 不强制上限；UI 必须显式显示"已重试 N 次" |
| 行为 | **生成新 event_id**，原始失败证据保留在 `status_timeline` 与消息详情抽屉 |
| 不重试 | `failure.reason` = `user_cancelled` / `replay_pending` / `agent_reply_timeout`（最后一种改用"切目标"或"等待"） |
| 取消重试 | 重试中可点"中止"，进入 `cancelled` |

---

## 5. 基地聚合灯设计

### 5.1 形态

顶部状态条左侧常驻一盏**聚合灯**（小圆点 + 文字）。三档：

| 灯色 | 文案 | 判据（M1 冻结版） |
|---|---|---|
| 绿 | 系统正常 | 所有配置的主基地 ready，**或**至少两个主基地 ready 且无红项 |
| 黄 | 部分退化 | 有基地/Agent 退化、延迟偏高、存在 pending/replay、无主基地 ready 但存在 ready 副基地 |
| 红 | 需要处理 | Gateway 断开、无可用 Agent、目标阻塞、需要用户接管 |

> 注：决策稿 §4.2 原定义为"至少一个主基地和一个 Agent ready 即绿"。本稿按 ZCode 第四轮 §42.3.1 收紧为"所有主基地 ready 或至少两个主基地 ready 且无红项"。

### 5.2 数据源（不允许前端硬编码）

| 信号 | 来源 | 用途 |
|---|---|---|
| 主基地 ready / 列表 | Gateway `/events/status`（参考 `main.go:185` `gatewayAgents`） | 实时在线状态 |
| Agent 能力 / 注册 | Orchestrator `/agents` | 稳定身份与归属 |
| 任务 / replay pending | Orchestrator `/tasks` / future task API | pending / replay 信号 |
| OB → Gateway 延迟 | OB 本地探测（ping / RTT） | 链路质量 |
| 用户最近一次失败 | OB 本地状态 | 辅助判据 |

聚合灯**必须**是这些数据源的真实计算结果；不允许"前端缓存绿灯超过 N 秒"。

### 5.3 交互

| 触发 | 行为 |
|---|---|
| 鼠标悬停聚合灯 | 弹出 tooltip：当前绿/黄/红简短解释 + 涉及基地名 + "点击查看详情" |
| 点击聚合灯 | 打开**聚合详情面板**（M1 阶段是顶部状态条下方一个折叠抽屉，不是新页面） |
| 聚合详情面板内容 | 各基地的 `base_id` / 在线 / 延迟 / last_seen / 当前任务数 / 最近失败来源 |
| 红色状态 | 详情面板顶部**必须**显示用户下一步："重试最后消息 / 切换目标 / 等待恢复 / 查看详情（M2）" |

### 5.4 文字一致性

- 聚合灯的灯色 ↔ 文案 ↔ 详情面板色调保持一致；
- 黄色不能"惊悚化"：避免红字 + 感叹号；用琥珀色 + 简短说明；
- 红色文案要带"行动动词"："需要处理 / 切目标 / 重试 / 等待"，避免"严重错误"这类空泛词。

---

## 6. AI 工作流流设计

### 6.1 产品意图

用户喜欢看模型"喃喃自语"的过程感。OB M1 必须把这种过程感做成**可控的灰色工作流状态流**，而不是泄露内部推理。

准确边界（与决策稿 §4.3、§39.3 一致）：

> **展示工作流过程感，不展示完整内部推理链。**

### 6.2 允许显示的"工作流文本"

```text
正在理解你的问题…
已识别为：规划 / 资料分析 / 任务执行
正在读取相关上下文…
已连接 H6 / 助手已就绪
正在检查约束…
正在生成方案…
正在等待工具返回…
发现一个冲突，正在校正…
准备给出结论…
```

允许的工具事件摘要：

```text
读取 docs/ob-formal-correction-design-20260626.md
查询 Gateway /events/status
检查 H5/H6 ready 状态
生成任务计划
等待 Agent 回复
收到 ack
```

### 6.3 禁止显示

- 完整 chain-of-thought；
- system prompt / developer prompt；
- 密钥、token、隐私字段、用户敏感原文；
- 未过滤的工具输出；
- worker / keeper 内部相位细节（`omima-concept-calibration-20260624.md` §2.2）；
- 误导用户的"半成品事实判断"（例如在没有真实证据前就写"已完成"）。

### 6.4 数据源（M1 阶段"选 A"，与决策稿 §42.2 一致）

- OB 当前的 `cmd/ob/main.go:354` 已经能解析 `subtype: thinking | tool_call | tool_result`；
- M1 推理展示**只做"Agent 文本事件模拟"**——OB 把收到的 `thinking` / 普通中间文本以**受控摘要**形式展示，不引入 `reasoning.delta` / `tool.event`；
- 摘要规则：单条 ≤ 24 个汉字或 12 个英文词；默认显示最近 3–5 条；过期条目折叠；
- `reasoning.delta` / `tool.event` 移出 M1 范围，留待 M2/M3 协议化时再启用。

### 6.5 视觉与交互（M1 草图）

- 位置：消息区底部、输入区上方，独立一栏，**不**嵌入消息气泡；
- 样式：灰底 + 小字号 + 等宽字体（与 `cmd/ob/web/index.html` 现 tool log 区分开）；
- 高度：折叠态单行；展开态最多 5 行，超出可滚动；
- 操作：
  - 暂停：用户点 ⏸ 后，新条目进入"等待区"不显示；再次点 ▶ 续流；
  - 收起：默认收起为单行"Agent 工作中…(点击展开)"；
  - 复制摘要：点"复制"把当前可见条目复制到剪贴板（明文可见部分，不含折叠区内容）；
  - 删除：仅清屏当前可见条目，不删 audit/状态机。

### 6.6 状态升级

下列情况必须把灰色工作流条目**升级为正式消息**，避免"用户漏看关键信息"：

- 助手请求确认（"需要你确认"）；
- 助手给出最终结论（升级为 `received` 消息）；
- 助手报错（升级为系统消息并触发失败态）；
- 助手揭示敏感字段（必须先过滤再升级，见第 6.3）。

---

## 7. 失败 / 恢复设计

### 7.1 失败原因（受控词表）

| 错误码 | 用户可见原因 | 出现条件 | 默认动作 |
|---|---|---|---|
| `gateway_unreachable` | Gateway 不可达 | OB → Gateway HTTP/WS 不可达 | 重试 / 切目标 / 等待 |
| `agent_offline` | 目标助手不在线 | Agent 离线 / WSS 未就绪 | 切目标 / 等待 |
| `send_timeout` | 发送超时 | OB → Gateway HTTP POST 超时 | 重试 |
| `ack_timeout` | 助手未确认接收 | 发出后未收到 `event:ack` | 重试 / 等待 |
| `agent_reply_timeout` | 助手回复超时 | 已 ack 但无 `received` | 等待 / 切目标 / 查看详情 |
| `replay_pending` | 等待服务端回放 | Gateway 进入 replay 流程 | 等待（不重试） |
| `user_cancelled` | 已中止 | 用户主动点"中止" | 重发 |
| `gateway_reject` | 网关拒绝 | Gateway 4xx/5xx | 查看详情 / 切目标 |
| `protocol_error` | 协议错误 | 字段缺失 / schema 不匹配 | 查看详情 |

### 7.2 每种失败的用户体验

#### 7.2.1 Gateway 不可达

- 顶部聚合灯：红（"需要处理"）；
- 输入区禁用，提示"通信中断，请等待恢复"；
- 失败消息条：`failed`，原因 `gateway_unreachable`，动作"重试 / 查看详情"；
- 详情抽屉内显示最近一次 5xx 状态码与时间。

#### 7.2.2 Agent 不在线

- 不影响聚合灯（其他 Agent 仍可用）；
- 选中 offline Agent 时，输入区禁用并显式提示"该助手不在线，请选择其他助手"；
- 侧栏条目灰色 + "离线"标签。

#### 7.2.3 发送超时

- 状态条：`failed`，原因 `send_timeout`；
- 动作为"重试"；重试仍失败 → 升级提示"Gateway 不稳定，请切目标"。

#### 7.2.4 ack 超时

- 状态条：`failed`，原因 `ack_timeout`；
- 动作为"重试 / 等待"；
- 等待态：状态条进入 `sent-pending-ack`，工具提示"已发出，等待助手确认"；超过 30s 自动转 `failed` 并保留超时截图。

#### 7.2.5 Agent 回复超时

- 状态条：`failed`，原因 `agent_reply_timeout`；
- 灰色工作流保留原状态，加注"已超时"；
- 动作"等待 / 切目标 / 查看详情"——**不**自动重试，避免重复发问。

#### 7.2.6 replay pending

- 状态条：`replay_pending`（M1 阶段可不显示给用户，转为"已送达，等待助手恢复"提示）；
- 输入区不禁用；
- 不允许用户主动重试；Gateway 完成后状态自然推进。

#### 7.2.7 用户主动中止

- 状态条：`cancelled`，原因 `user_cancelled`；
- 动作为"重发"（不是"重试"——重发是同一文本新一条消息）；
- Gateway 真实 event 不删除；迟到回执进入详情抽屉"迟到记录"区。

### 7.3 失败态的"下一步"必须存在

任何红色 / 黄色失败态必须挂至少一个动作（重试 / 切目标 / 等待 / 查看详情）。不允许出现"仅显示错误文字"。

### 7.4 恢复体验

- Gateway / Agent 恢复后，**不要**自动重发失败消息（避免重复发问）；
- 恢复后通过顶部状态条 / 聚合灯的灯色变化告知用户；
- 侧栏条目自动从灰转在线。

---

## 8. 与 OMIMA Web 的边界

### 8.1 明确不设计的内容

- vault 主界面（资产列表 / 资产详情 / 资产检索）；
- 图片 / 截图 / 文件 / 语音导入主流程（粘贴、拖放、转存、确认卡片、OCR 触发）；
- vault 解锁 / OAuth / SMS 登录（按 `ob-formal-correction-design-20260626.md` §33 事实复核：当前 `@omima/web` 主密码登录已废除，OB 不应重复造）；
- 资产管理、标签、provenance 编辑；
- 多模态输入（图片/语音转文字/结构化提取）。

### 8.2 OB 可显示的"OMIMA 资产"

只在**收到对方发来的引用时**显示，且必须**只显示引用，不携带原始内容**：

```text
┌────────────────────────────────────┐
│ 来自 OMIMA Web 的资产引用           │
│ asset_id:  asm_xxxxxxxxxxxx         │
│ thread_id: thr_xxxxxxxxxxxx         │
│ 来源: OMIMA Web · 2026-06-27 13:25  │
│ [ 在 OMIMA Web 中打开 ]（M2/M3）    │
└────────────────────────────────────┘
```

M1 阶段跳转入口**可灰显**或文案"暂未启用"。

### 8.3 OB 与 OMIMA Web 的接缝（不在本稿实现，仅定义边界）

- OB 通信线程 ↔ Web 资产引用 ↔ audit / provenance；
- 跨系统引用规则：`thread_id` / `asset_id` / `provenance_ref` 三类 ID 必须由 `@omima/core` 颁发，OB 只引用不颁发；
- OB 不写 user vault；OB 不调用 `@omima/vault`（按决策稿 §40 第 8 条 M1 禁止项）。

### 8.4 引用卡片的位置

- 出现在消息流中（不是侧栏、不是顶部）；
- 与 `received` 消息同样靠左；
- 不允许出现在 `sent`（用户发出的）消息旁边，避免把用户原始内容误标为"OMIMA 资产"。

---

## 9. 给前端实现的组件拆分建议

> 本节不强制技术栈；M1 仍以 `cmd/ob/web/index.html`（Go embed）单文件为基线，组件以"逻辑分区"方式组织即可，不要求拆成 React/Vue。

### 9.1 状态层（先于 UI）

| 模块 | 职责 | 关键 API |
|---|---|---|
| `MessageStore` | 维护消息条目、状态时间线、状态机推进 | `add / appendTimeline / getById / getByThread` |
| `BaseHealthStore` | 维护聚合灯计算所需的实时数据 | `refresh / getStatus` |
| `TargetStore` | 维护 Agent / 基地 / 任务线程三组目标 | `select / list / getActive` |
| `WorkflowStream` | 维护灰色工作流条目（暂停 / 收起 / 复制） | `push / pause / resume / collapse / copy` |
| `FailurePolicy` | 维护失败原因词表 + 默认动作映射 | `policyOf(reason)` |
| `GatewayEvidence` | 维护单条消息的 Gateway 证据字段 | `attach / get` |

### 9.2 视图组件

| 组件 | 输入 | 输出 |
|---|---|---|
| `<TopStatusBar>` | `BaseHealthStore.status`, `TargetStore.active` | 聚合灯、当前目标提示、连接状态 |
| `<TargetSidebar>` | `TargetStore` | 目标三组（任务 / 基地 / Agent） |
| `<MessageList>` | `MessageStore.list` | 用户消息 + 助手回复 + 系统状态条 |
| `<StatusTimelineBar>` | 单条 `Message` | `sending → sent → acked` 进度条 + 失败原因 + 动作按钮 |
| `<MessageDetailDrawer>` | 单条 `Message` | Gateway 证据 + 状态时间线 + 重试记录 |
| `<WorkflowStream>` | `WorkflowStream.entries` | 灰色工作流状态流（可暂停 / 收起 / 复制） |
| `<Composer>` | `TargetStore.active` | 输入框 + 发送 + / 命令 + 禁用提示 |
| `<FailureOverlay>` | `MessageStore.lastFailure` | 失败下一步引导（按 7.x 文案） |
| `<AssetReferenceCard>` | 收到的 OMIMA 资产引用 | 引用卡片（按 8.2） |

### 9.3 关键交互流程

- **发送**：`Composer.onSend → MessageStore.add(draft) → api /chat/send → MessageStore.appendTimeline(sending→sent) → SSE 回执推进状态`；
- **失败**：`MessageStore.appendTimeline(failed, reason) → FailureOverlay.bind(messageId) → 用户点击动作 → 触发 retry / cancel / switch target`；
- **重试**：`Composer.onRetry → MessageStore.markRetrying → 重新发请求 → 新 event_id → MessageStore.appendTimeline(sending→...)`；旧 evidence 保留；
- **中止**：`Composer.onCancel → MessageStore.markCancelled → 后端停止本地等待，但已发 event 不删`；
- **工作流**：`WorkflowStream.push(text) → 视觉插入；pause=true 时只入队不入屏；collapse=true 时折叠为单行`。

### 9.4 与现有 `cmd/ob/web/index.html` 的关系

- 不在本稿内重写 `index.html`；M1 实施时按组件拆分布局：
  - 保留侧栏 + 消息区 + 输入区的主结构；
  - 新增顶部状态条（替换当前 `sys-banner` 系统提示区）；
  - 新增工作流状态流（独立 `<div>` 块，不嵌入消息气泡）；
  - 新增消息详情抽屉（点击"ⓘ"打开）；
  - 消息条目按方向 / 状态机分类渲染（替换当前 4 种 subtype 简单分支）。
- 现有 4 种 `subtype` 渲染分支（`thinking` / `tool_call` / `tool_result` / 普通）改为受控的工作流条目来源（见第 6.4），不再直接渲染在主消息流。

### 9.5 性能与上限

- 消息列表本地保留 200 条（与 `main.go:390` 一致）；
- 工作流状态流默认保留最近 20 条（`main.go:390` 风格）；
- SSE 单连接 32 消息缓冲（与 `main.go:663` 一致）；
- 输入区：单条文本最大 8000 字符；超过截断并提示。

---

## 10. 自检清单

### 10.1 功能覆盖（M1 必过）

- [ ] 通信手台：选择 Agent / 基地 / 任务线程并发送文本消息；
- [ ] 消息状态机：覆盖 `draft → sending → sent → accepted → acked → done` 与 `failed → retrying` 全程；
- [ ] 失败原因：覆盖 §7.1 九种错误码的用户可见文案与默认动作；
- [ ] Gateway 证据：消息详情抽屉可见 `event_id` / `route` / `target_connected` / `delivered_to_connections`（或等价字段）；
- [ ] 手动重试：失败后可触发，生成新 event_id，原始证据保留；
- [ ] 基地聚合灯：绿/黄/红三档，数据来自 Gateway / Orchestrator / 本地探测；
- [ ] 聚合灯详情：点击 / 悬停可见来源与下一步；
- [ ] AI 工作流流：灰色 / 小字号 / 可暂停 / 可收起 / 可复制 / 默认最近 N 条；
- [ ] 工作流不泄密：不显示完整 CoT、prompt、密钥、隐私原文。

### 10.2 边界守住

- [ ] 不设计 vault 主界面；
- [ ] 不设计图片 / 文件 / 语音导入主流程；
- [ ] 不设计 OCR / 确认卡片 / 资产管理；
- [ ] OMIMA 资产只以引用卡片出现，不携带原始内容；
- [ ] 不调用 `@omima/vault`；不直接写 `@omima/core`；
- [ ] 不做 Agent runtime / IDE / Git / 命令执行器。

### 10.3 体验约束

- [ ] 失败态必给"下一步"动作，不允许"只显示红字"；
- [ ] 黄色状态不惊悚化（避免红字 + 感叹号）；
- [ ] 红色文案带行动动词；
- [ ] 工作流不遮挡主消息流；
- [ ] 聚合灯不抢首页焦点；
- [ ] 用户可见文案不出现 `keeper` / `worker` / `Orchestra` / 席位 / 内部相位等内部词。

### 10.4 协议与字段

- [ ] 发送字段遵循 `channel-protocol-standard.md` §3.1（`from_agent_id` / `target_agent_id` / `text` / `conv_id`）；
- [ ] 接收兼容 `type: "chat"` 与历史 `chat:reply`（与 `main.go:354` 一致）；
- [ ] 不新增 `reasoning.delta` / `tool.event`（M1 走"Agent 文本事件模拟"）；
- [ ] 状态名 / 错误码 / 字段名与本稿第 4、7 节一致。

### 10.5 验证脚本

- 单元：消息状态机正逆向、错误码映射、字段兼容；
- 后端 API：`/api/chat/send`、`/api/chat/messages`、`/api/chat/stream` 行为与本稿一致；
- 集成：至少一个真实 Agent 链路（建议 H6 hermes）做端到端 happy path + 失败 path；
- 前端：本稿 9.2 九个组件的渲染断言（状态 / 失败 / 重试 / 工作流暂停 / 详情抽屉 / 引用卡片）；
- 隐私过滤：审计清单确认工作流摘要不包含密钥 / token / 隐私原文；
- 回归：现有 Gateway / WSS / SSE 主链路未受 UI 改动影响。

### 10.6 禁止交付的判据

出现任一情况，M1 不得宣称完成：

- 只改 UI，状态来源仍是假的；
- 只显示 loading，不显示消息生命周期；
- 失败不可重试或失败原因不可见；
- 推理展示泄露完整 CoT / prompt / 密钥 / 敏感原文；
- 破坏现有 Gateway / WSS / SSE 通信主链；
- 把 `@omima/vault` 当产品主线接入；
- 把 vault 主产品能力搬进 OB；
- 把 `keeper` / `worker` / `Orchestra` / 内部相位暴露给普通用户。

---

## 11. 后续对接

本稿对接顺序建议：

1. Codex 依据第 4、6、7 节补 OB 后端状态机 / 错误码 / Gateway 证据字段；
2. ZCode 依据第 8 节复核"OMIMA 资产引用"边界是否与 `@omima/core` 当前 schema 一致；
3. Trae 依据第 9 节出 M1 视觉稿（不在本稿内）；
4. Hermes / 老何提供 H6 hermes 链路作为 M1 端到端 happy / 失败 path 验证；
5. 验收依据第 10 节自检清单 + 决策稿 §7.2 必过项。

---

*本稿不替代决策稿；如与 `docs/decisions-20260627-ob-m1-convergence.md` 冲突，以决策稿为准。*
