# OB M1 UI/UX 功能设计需求稿（桌面客户端）

| 项 | 内容 |
|---|---|
| 作者 | Trae |
| 日期 | 2026-06-27 |
| 版本 | v2 — 对象校准版 |
| 状态 | 需求稿（M1 实施前置） |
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

## 1. 产品对象澄清

**OB 正式版由两个组件构成，M1 UI/UX 设计对象是桌面客户端，不是 Go embed 调试页。**

### 1.1 两个组件的关系

| 组件 | 路径 | 技术栈 | M1 角色 |
|---|---|---|---|
| **Go OB 后端** | `D:\ua-workspaces\union_agents\cmd\ob` | Go + embed HTML | 通信后端、Gateway 回执、Agent 状态、SSE/API。X1 正在做状态机和 Gateway evidence。不修改。 |
| **OB 桌面客户端** | `D:\omima_beside\omima-cockpit` | Rust (Tauri) + vanilla JS + Vite | **M1 UI/UX 设计对象**。现有的 `omima-cockpit.exe` 是正式 OB 客户端的发布形态。 |

### 1.2 `cmd/ob` 与本稿的关系

`cmd/ob` 是 OB 后端的通信引擎，提供：
- `POST /api/chat/send` → Gateway `/chat` 的中转
- `GET /api/chat/messages` — 消息历史
- `GET /api/chat/stream` — SSE 实时推送
- `GET /api/agents` — Agent 列表
- `GET /api/health` — 健康检查

本稿定义的 M1 消息状态机、Gateway 证据、失败原因词表必须与 `cmd/ob` 后端状态机一一对应。但 **M1 UI/UX 的植入对象是 `omima-cockpit`（桌面客户端），不是 `cmd/ob/web/index.html`（debug 页面）**。

### 1.3 `omima-cockpit` 当前堆栈

```
Rust lib.rs — Tauri 命令层
  └─ invoke("send_gateway_chat", …)         — POST /chat
  └─ invoke("listen_gateway_ws", …)         — Rust WSS 常驻接收
  └─ invoke("fetch_orchestrator_data", …)   — 轮询 Agent 列表 & 任务统计
  └─ event("chat-message")                  — Rust WS → JS 事件桥

JS 前端 — 7 屏：
  splash.js         — 启动屏
  entry.js          — Agent 选择器（配置态）
  wizard.js         — 4 步引导
  main.js (shell)   — 侧栏 + 主区（M1 首页）
  chat.js           — 对话面板（M1 通信手台主体）
  dashboard.js      — 运行看板（M1 降级/隐藏）
  timeline.js       — 事件复盘（M1 M2 候选）

transport 抽象层：
  transport/tauri.js — Tauri invoke() 封装
  transport/http.js  — 浏览器 WS/HTTP 替代实现
  transport/indexeddb.js — 配置持久化
  
global.css — 设计系统单一致命源
52 个 CSS 变量（表面 5 阶、文本 3 阶、边框 3 阶、品牌紫、状态色、排版字体、半径 4 阶、运动 3 阶）
已加固：无双 :root、单品牌色、无 emoji 图标、所有 color 来自 var(--*)
```

### 1.4 `cmd/ob` 与 `omima-cockpit` 的通信接缝（现状）

```text
omima-cockpit (Tauri)
  ├─ gatewaySend()          ─→ invoke("send_gateway_chat")   ─→ POST http://GW:8001/chat
  ├─ gatewayListen()        ─→ invoke("listen_gateway_ws")   ─→ Rust WSS → Gateway :8001
  ├─ fetchAgents()          ─→ invoke("fetch_orchestrator_data") ─→ GET http://***REMOVED***:19800/api/agents
  └─ gatewayReplay()        ─→ invoke("replay_gateway_chat_events") ─→ GET GW:8001/events/replay
```

M1 设计不应改变这个通信接缝抽象模式。`omima-cockpit` 不直接访问 `cmd/ob` 的 `/api/chat/messages` 或 `/api/chat/stream`——它通过 transport 层走自己的通道（Rust WSS 或浏览器 WS）。M1 新增的状态字段需要**同时在 `cmd/ob` 后端状态机定义**和 `omima-cockpit` 前端状态机消费两端落地。

---

## 2. 现有 omima-cockpit 能力盘点

### 2.1 可保留 → 服务 M1 三件事

| 能力 | 文件 | 保留理由 |
|---|---|---|
| 侧栏 Agent 列表 + 在线状态 | `main.js` | 目标选择的基础。M1 需拆为三组（任务线程 / 基地 / Agent）但保留结构 |
| chat 面板：对话气泡、WS 状态 pill | `chat.js` | 通信手台的渲染容器，M1 在此基础上加状态机条 + 工作流流 |
| 输入区：多行 textarea + 发送按钮 | `chat.js` | 文本输入已完备；M1 加目标选择 + 禁用态 + 失败提示 |
| 发送/已送达/失败三态 (3-state) | `chat.js:515-524` | 三态已经是 `sending` / `delivered` / `failed` 雏形，M1 扩展到 9 态 |
| WS 状态指示器 | `chat.js:196-210` | `connected/error/disconnected/connecting` 四态，M1 需与消息状态机联动 |
| Tauri transport 抽象 | `transport/tauri.js` | 桌面端通信通道，M1 不修改接口 |
| Transport 接口定义 | `transport/index.js` | 统一契约，M1 不修改 |
| 设计系统 | `global.css` + `DESIGN.md` | 52 个 token、单品牌紫、状态色分离，M1 直接复用 |
| 窗口形态（Tauri 原生窗口 1440×900） | `tauri.conf.json` | 桌面客户端原生体验，M1 保留 |

### 2.2 可降级 → 从 M1 首页/侧栏移出或隐藏

| 能力 | 位置 | 降级理由 |
|---|---|---|
| 运行看板全屏 (dashboard) | `main.js` 侧栏导航 "运行看板" | 完整的 cockpit 式 KPI 面板（在线 Agent / 任务 / 铁律 / mem-mcp 四象限 + UAS 链路节点图 + Agent 状态列表 + 边界清单 + 近期任务）。M1 不做复杂 cockpit。降级为隐藏在"系统诊断"入口下，不是主功能。 |
| SSH 连通性测试按钮 | `dashboard.js` | 运维工具，不是 M1 通信手台的一部分。从 dashboard 默认展示中移除，移到诊断页。 |
| 终端面板入口 | `terminal-panel.js` | 命令执行器感知，与 M1 "不做 Agent runtime/IDE/命令执行器"直接冲突。M1 移除。 |
| 事件复盘全屏 (timeline) | `main.js` 侧栏导航 "事件复盘" | 有用但非 M1 起手功能。降级为二级入口。 |
| Agent 列表侧栏的 "连接数" 计数点 | `main.js:57-58` | 当前只显示 `online / total`，没有基地概念。M1 改为聚合灯替代。 |

### 2.3 需废弃 → 与 M1 边界冲突

| 遗留 | 为什么废弃 | 替代 |
|---|---|---|
| `main.js:155` 大背景 radial-gradient + linear-gradient 叠加 → cockpit 皮肤感 | M1 不做大 cockpit | 简化为 M1 三区布局；顶部 + 侧栏 + 通信手台，不需要全页渐变大背景 |
| `main.js:53-54` `__ZHANGWO_AGENTS` 全局变量 | 与 M1 三组目标侧栏（任务/基地/Agent）冲突 | M1 不再设全局变量，或改用命名空间 `__OB_STORE` |
| `main.js:31-35` `ROLE` 硬编码映射（C2/R2/R4/R5/老何） | M1 不能硬编码 Agent 身份。动态数据来自 Gateway/Orchestrator | 移除硬编码映射，从 API 返回的 `agent_type`/`capabilities` 推断 |
| `dashboard.js` 全屏模式（覆盖整个 `#main`） | M1 不做复杂 dashboard | M1 首页优先通信手台。dashboard 移到二级路径 |
| `chat.js` 当前三态状态机 (sending/delivered/failed) | 只有 3 态，且无状态时间线、无 Gateway 证据、无重试记录 | 扩展为第 4 节 9 态状态机 |

### 2.4 M1 完全不做（边界守住）

- vault 主界面 — 归属 `@omima/web`
- 图片/文件/语音导入主流程 — 归属 `@omima/web`
- OCR / 确认卡片 / 资产管理 — 归属 `@omima/web`
- Agent runtime / IDE / Git 操作 — 禁止
- 执行系统命令 — 禁止
- 完整 chain-of-thought 展示 — 禁止
- 把 keeper/worker/Orchestra/席位 暴露给普通用户 — 禁止

---

## 3. M1 正式信息架构

### 3.1 总体布局

M1 首页形态：基于现有 shell 改造，不做全屏 dashboard，不铺复杂 cockpit。

```
┌────────────────────────────────────────────────────────────────────┐
│  Tauri 原生窗口 chrome（标题栏 / 控制按钮 / 最小 1024×640）         │
├────────────────────────────────────────────────────────────────────┤
│  ① 顶部状态条：基地聚合灯 · 当前目标 · WS 连接状态（来自 chat.js）│
├──────────────┬─────────────────────────────────────┬───────────────┤
│              │                                     │               │
│  ② 目标侧栏  │  ③ 通信手台                         │  ⑤ 消息详情   │
│  [任务线程]  │     - 消息列表                      │  抽屉（按需）  │
│  [基地分组]  │     - 状态机标签                    │  - Gateway    │
│  [Agent]    │     - 文本输入                      │    证据       │
│              │     - 灰色工作流状态流（可折叠）     │  - 重试记录   │
│              │                                     │               │
├──────────────┴─────────────────────────────────────┴───────────────┤
│  ⑥ 底部状态条（折叠，不占据主页焦点）：连接详情 / 诊断入口         │
└────────────────────────────────────────────────────────────────────┘
```

### 3.2 五区职责

| 区 | 基于现有 | 变化 |
|---|---|---|
| ① 顶部状态条 | `chat.js` 的 `.chat-topbar` | 当前只显示 Agent 名 + WS 连接状态。M1 增加基地聚合灯（取代侧栏 `ob-conn-dot`），移除无 Agent 选中时的空标题态改为默认显示聚合状态 |
| ② 目标侧栏 | `main.js` 的 `.ob-agent-scroll` | 当前只显示 Agent 列表（不分组的线性列表）。M1 改为三组：**任务线程** / **基地** / **Agent**。折叠态只显在线数，展开时基地按绿黄红排序。移除 dashboard/timeline 导航按钮 |
| ③ 通信手台 | `chat.js` 的 `.chat-shell` | 当前已有消息气泡 + 输入区 + WS 状态 pill。M1 增加：状态机进度条（每条消息跟随）、灰色工作流状态流（输入区上方）、消息详情按扭入口。消息自身按方向 + 状态机推进渲染 |
| ④ 灰色工作流状态流 | 无（当前 `thinking` 状态显示为 `ch-typing-dots` 打字机动画） | 新增。独立栏目，灰色小字号可暂停/可收起，不嵌入消息气泡 |
| ⑤ 消息详情抽屉 | 无 | 新增。点击消息右侧 "ⓘ" 滑出，显示 Gateway 回执证据 + 状态时间线 + 重试记录 |

### 3.3 目标侧栏改造（三组结构 vs 当前线性列表）

**当前** (`main.js:65-93`)：Agent 列表无分组，按在线/离线排序，每个条目只显示 name + role + status dot。

**M1**：

```text
┌─ 任务线程 ──────────────────┐
│  ◆ 规划 AWS 迁移...        │  最近 3 个活跃线程
│  ◆ 例行健康检查           │
│  ◆ 调查日志异常            │
├─ 基地 ─────────────────────┤
│  ● H6 深圳  ← 绿           │  按聚合灯状态排序
│  ● H5 香港  ← 绿           │
│  ● JD-ECS  ← 黄            │
│  ● 本机     ← 灰（离线）    │
├─ Agent ────────────────────┤
│  ● 老何    H6 · 在线        │  每个条目缩短到 name + 基地 + 状态
│  ● 小寇    H5 · 在线        │
│  ● O4      本机 · 忙碌      │
└────────────────────────────┘
```

每个条目格式：

```text
● {agent_name}           ● = 在线状态点
  {base_id} · {type}     （第二行，灰色小字）
```

不允许出现 Agent UUID / Agent Type 全名（如 `agent_type: hermes` 在侧栏只显示 `hermes` 的前 8 字符缩略）。

侧栏底部移除当前的两个导航按钮（"运行看板"、"事件复盘"），改为一个**系统状态入口**链接（用于诊断/审计视图，M1 阶段可灰显）。

### 3.4 通信手台改造

**当前** (`chat.js:333-424`)：

```text
[顶部栏]  Agent名 · WS状态pill · 关闭按钮
[消息区]  用户气泡（右）| Agent气泡（左）
[输入区]  textarea + 发送按钮
```

**M1**：

```text
[顶部栏]  Agent名 · 基地聚合灯 · WS状态pill · [设置/诊断]
[消息区]
  用户消息气泡
    └─ 状态机进度条:  sending → sent → acked （行内小标签）
  助手回复气泡
  系统消息条（失败/重试）
[灰色工作流状态流]  ← 新增
  正在理解你的问题…
  已识别为：规划论证
  [ 暂停 ] [ 收起 ] [ 复制摘要 ]
───────────
[输入区]  [发送] [ 文本输入（多行自适应）] （目标未选时禁用）
```

---

## 4. 消息生命周期设计

> 本节的字段定义、状态机、重试规则必须与 `cmd/ob` 后端状态机接口一致。`omima-cockpit` 前端的消息状态是后端推送事件的本地表达。

### 4.1 状态机（9 态）

```text
                    ┌────────┐
                    │ draft  │  用户键入，未点发送
                    └────┬───┘
                         │  点击"发送"
                         ▼
                    ┌────────┐
                    │ sending│  invoke("send_gateway_chat")
                    └────┬───┘
              失败 / 2xx │
        ┌────────────────┴─────────────────┐
        ▼                                  ▼
   ┌────────┐  Gateway 返回 2xx       ┌────────┐
   │ failed │  且 event 已下发        │  sent  │  Gateway 已接受
   └────┬───┘                         └────┬───┘
        │                                  │ 目标 Agent WSS 收到 → event:ack
        │                                  ▼
        │                             ┌────────┐
        │                             │accepted│  Gateway 确认路由到目标（中间态）
        │                             └────┬───┘
        │                                  │ 目标 Agent 处理完成 → event:ack
        │                                  ▼
        │                             ┌────────┐
        │                             │ acked  │  目标 Agent 发出 event:ack
        │                             └────┬───┘
        │                                  │ Gateway WS 推 type:"chat"（回复到达）
        │                                  ▼
        │                             ┌────────┐
        │                             │  done  │  本次通信完成
        │                             └────────┘
        │ 用户点"重试"
        ▼
   ┌─────────┐
   │retrying │  重新发 → 生成新 event_id
   └────┬────┘
        │ 再次失败 → failed
        ▼
      failed  （可多次重试）
```

**当前 `chat.js` 只有 sending / delivered / failed 三态。M1 扩展为 9 态。**

### 4.2 状态文案表

| 状态 | 现有 chat.js 映射 | M1 用户可见文案 | 是否可操作 |
|---|---|---|---|
| `draft` | 无 | （本地，不显式提示） | 输入区可编辑 |
| `sending` | `.ch-msg-status.sending`: "发送中" | 正在发送… | 不可操作；"中止"可选 |
| `sent` | 无（当前直接跳 delivered） | 已送达 Gateway | 不可操作 |
| `accepted` | 无 | 已路由到目标 | 不可操作（可与 sent 合并展示为"已送达"） |
| `acked` | `.ch-msg-status.delivered`: "已送达" | 助手已接收 | 不可操作 |
| `done` | （隐式，收到 reply 后不再显式标记） | （不再显示标签） | — |
| `failed` | `.ch-msg-status.failed`: "发送失败" | 失败 + 原因 | "重试 / 切目标 / 查看详情" |
| `retrying` | 无 | 重试中… | "中止" |
| `cancelled` | 无 | 已中止 | "重发" |

现有 `chat.js:515-524` 的三态渲染条件正好映射到 `sending` / `acked`（当前叫 delivered）/ `failed`。M1 改造方案：
- 保持 `ch-msg-status` 类名不变，扩展 6 个新状态类（`.sending` / `.sent` / `.accepted` / `.acked` / `.failed` / `.retrying` / `.cancelled`）；
- 增加状态时间线字段（非破坏性扩展），消息详情抽屉内展示时间线；
- 不再用 `ch-msg-status.delivered`——M1 改为 `.acked`。

### 4.3 消息条目字段

| 字段 | 当前 chat.js | M1 需新增 |
|---|---|---|
| `event_id` | `chat.js:38` 只有 `OMIMA_CHAT_LAST_EVENT_ID` | 每条消息绑定 `gateway.event_id` |
| `status` | 三态（`sending`/`delivered`/`failed`） | 九态 + `status_timeline[]` |
| `status_timeline` | 无 | `[{status, ts, event_id}, ...]` |
| `gateway.route` | 无 | `gateway.ws.agent_app` 等 |
| `gateway.target_connected` | 无 | 布尔 |
| `gateway.delivered_to_connections` | `chat.js:75-82` 的 `isGatewayDeliveryAccepted()` 已用到 | 在详情抽屉中展示给用户 |
| `failure.reason` | 无（当前只显示"发送失败"） | 受控词表（见第 7 节） |
| `retry_of` | 无 | 引用原消息 id（重试时） |

### 4.4 与当前 Gateway WS 事件的关系

当前 `chat.js` 的 `routeChatEvent()` 接收 Gateway WS 推送的 `type:"chat"` 事件，格式：

```json
{
  "type": "chat",
  "event_id": "evt_...",
  "from": "老何",
  "from_agent_id": "uuid",
  "text": "回复内容",
  "conv_id": "ob-main",
  "ts": "2026-06-27T00:00:00Z"
}
```

M1 不应改变这个事件格式。新增的状态机信息来自：
- **`sending → sent`**：`invoke("send_gateway_chat")` 返回 2xx 即为 sent；
- **`sent → accepted → acked`**：Gateway WS 推 `event:ack`（当前 `chat.js` 只在收到 `type:"chat"` 后发送 event:ack，未消费 Gateway 发来的 event:ack）；
- **`acked → done`**：Gateway WS 推 `type:"chat"`（回复到达）即 done；
- **`failed`**：超时 / HTTP 5xx / WS 断线 → 前端状态机判定。

M1 **不新增** `reasoning.delta` / `tool.event` 等结构化上游协议（见第 6 节）。

### 4.5 对话气泡渲染改造

**当前** (`chat.js:493-536`)：
- 用户气泡：`createMsgRow("user", …)` → 固定角色名"你"
- Agent 气泡：`createMsgRow("agent", …)` → 带头像 + 名字 + 时间
- 状态的渲染位置：在气泡下方 `.ch-msg-status` 一行

**M1 改造**：

```text
用户气泡（右对齐）
┌─────────────────────────────┐
│  内容文本                     │
├─ 状态机进度条 ──────────────┤
│  ● sent → ● acked            │  状态点 + 时间
│  15:30                      │
└─────────────────────────────┘
     ⓘ  ← 新增：打开详情抽屉

Agent 气泡（左对齐）
┌─────────────────────────────┐
│  [头像] 内容文本              │
│        15:31               │
└─────────────────────────────┘

失败消息
┌─────────────────────────────┐
│  内容文本                     │
│  ❌ 发送失败：Gateway 不可达   │
│  [重试] [切目标] [查看详情]    │
└─────────────────────────────┘
```

- 用户消息气泡底部增加状态机进度指示（一条小横条 + 状态点，不占用额外行高）；
- 消息右上角新增 "ⓘ" 按钮（悬停出现），点击打开详情抽屉；
- 失败消息气泡底部显式显示错误原因 + 动作按钮；
- 删除 `ch-msg-status` 的 "发送中 / 已送达 / 发送失败" 文字标签（改为图形化进度条 + 工具提示）。

---

## 5. 基地聚合灯设计

### 5.1 当前状态

**现有** (`main.js:57-58`)：侧栏品牌区只有一个 `ob-conn-dot` 圆点 + `ob-conn-txt`（"online / total"），没有基地概念，没有聚合逻辑。

**M1 改造**：顶部状态条（`chat.js` 的 `.chat-topbar` 内）增加聚合灯，取代侧栏的点。

### 5.2 形态

三档状态 + 交互：

```text
┌─────────────────────────────────┐
│ ● 系统正常    │  目标: 老何     │  顶部状态条
│                │  WS: 在线       │
└─────────────────────────────────┘
       │ 悬停 → 弹出 tooltip
       │ 点击 → 展开聚合详情面板
```

| 灯色 | 文案 | 判据（冻结版） |
|---|---|---|
| 绿 | 系统正常 | 所有配置的主基地 ready，**或**至少两个主基地 ready 且无红项 |
| 黄 | 部分退化 | 有基地/Agent 退化、延迟偏稿、存在 pending/replay |
| 红 | 需要处理 | Gateway 断开、无可用 Agent、目标阻塞、需要用户接管 |

> 判定收紧：非"至少一个 ready 即绿"，见 ZCode 第四轮 §42.3.1。

### 5.3 数据源

| 信号 | 来源 | 现有路径 |
|---|---|---|
| 主基地 ready / 列表 | Gateway `/events/status` | 当前通过 `fetch_orchestrator_data()` 获取 agent 状态；M1 需补充 base_id 字段 |
| Agent 注册信息 | Orchestrator `/api/agents` → `main.js` → `fetchAgents()` | 已有 `main.js:44-48` |
| 任务 / replay pending | Gateway `/events/status` | 当前未获取。M1 需新增或复用现有回执 |
| OB → Gateway 延迟 | Rust WS 心跳 | 当前 Rust `lib.rs` 有 WS status 事件 (`gw-ws-status`)，包含 `state` 字段，但不含延迟数据。M1 延迟是选配 |
| 用户最近一次失败 | `chat.js` 本地状态 | 已有 `chatHistory` 数组 |

聚合灯**必须**是这些数据源的真实计算结果；不允许"前端硬编码绿灯"。

### 5.4 交互

| 触发 | 行为 |
|---|---|
| 鼠标悬停聚合灯 | tooltip：当前三档解释 + 涉及基地名 + "点击查看详情" |
| 点击聚合灯 | 顶部状态条下方展开**聚合详情面板**（折叠抽屉，非全页） |
| 面板内容 | 各基地 `base_id` / 在线 / last_seen / 当前任务数 / 最近失败来源 |
| 红色状态 | 面板顶部必须显示用户下一步："重试最后消息 / 切换目标 / 等待恢复" |

### 5.5 与现有 WS 状态 pill 的关系

当前 `chat.js:196-210` 已经有 `ch-ws-pill` 显示 Gateway WS 连接状态（ready/connecting/error/disconnected）。M1 下：

- **WS 状态 pill 保留**，在顶部状态条右侧（聚合灯居左，WS pill 居右）；
- WS pill 显示 Gateway WS 连接本身的状态；
- 聚合灯显示**多基地 + Agent 的整体系统状态**，两者不冲突；
- 聚合灯 != WS pill 的放大版。

---

## 6. AI 工作流流设计

### 6.1 现有的相关设计

当前 `chat.js:585-599` 有一个 `addTypingIndicator()`，在等待 Agent 回复时显示三个跳动圆点的"打字中"动画。这是目前唯一的"过程展示"。

M1 把这种简陋的"打字中"替换为**可控的灰色工作流状态流**，展示工作流过程感而非完整内部推理链。

### 6.2 与现有 typing indicator 的继承关系

```
当前                    M1
⏺ 三个跳点             → 灰色工作流状态流（可收起/暂停/复制）
只显示"打字中"          → 显示"正在理解你的问题…"等摘要
消失后 Agent 直接回复    → 消失后折叠为单行 "Agent 已完成思考 (点击展开)"
```

M1 阶段**不**新增 `reasoning.delta` / `tool.event` 等结构化上游协议。工作流文本来自 Agent 返回的 `thinking` 子类型文本，由 `chat.js` 当前已处理的 `subtype: thinking` 字段承载（`cmd/ob/main.go:354` 已解析该字段）。

### 6.3 位置

```text
消息区（聊天气泡）
  用户消息
  Agent 回复
  ────────────────────  ← 分隔线（弱）
  │ 正在理解你的问题…   │  灰色工作流状态流
  │ 已连接 H6          │  （独立栏目）
  │ [暂停] [收起] [复制] │
  ────────────────────  ← 分隔线
输入区
```

- 位置：消息区底部、输入区上方，独立一栏，不在消息气泡内；
- 默认只在最近 3–5 条可见，超出折叠；
- 收起态：单行 "Agent 工作中…(点击展开)";
- 暂停：新的工作流条目排队但不显示；恢复后批量显示。

### 6.4 允许显示的文本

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

### 6.5 禁止显示

- 完整 chain-of-thought；
- system prompt / developer prompt；
- 密钥、token、隐私字段、用户敏感原文；
- 未过滤的工具输出；
- worker / keeper 内部相位细节（`omima-concept-calibration-20260624.md` §2.2）；
- 误导用户的"半成品事实判断"。

### 6.6 状态升级

以下灰色条目必须升级为正式消息（不再灰色）：

- 助手请求确认 → 升级为系统消息 `需要你确认`
- 助手给出最终结论 → 升级为 `received` 消息（正常回复）
- 助手报错 → 升级为系统消息并进入失败态

---

## 7. 失败 / 恢复设计

### 7.1 当前状态

`chat.js:515-524` 三态中只有 `failed` 状态，渲染为红色 "发送失败" + 一个"重发"按钮。没有失败原因、没有重试记录、没有详情。

### 7.2 失败原因词表（与 `cmd/ob` 后端状态机一致）

| 错误码 | 用户可见原因 | 出现条件 | 默认动作 |
|---|---|---|---|
| `gateway_unreachable` | Gateway 不可达 | `invoke("send_gateway_chat")` 失败 / HTTP 不可达 | 重试 / 切目标 / 等待 |
| `agent_offline` | 目标助手不在线 | target Agent WSS 未连接或 last_seen 超时 | 切目标 / 等待 |
| `send_timeout` | 发送超时 | invoke 超时（当前 chat.js 无超时处理） | 重试 |
| `ack_timeout` | 助手未确认接收 | 发送后 WS 未收到 `event:ack` | 重试 / 等待 |
| `agent_reply_timeout` | 助手回复超时 | 已 ack 但无 `type:"chat"` 回复到达 | 等待 / 切目标 / 查看详情 |
| `replay_pending` | 等待服务端回放 | Gateway 进入 replay 流程 | 等待（不重试） |
| `user_cancelled` | 已中止 | 用户主动点"中止" | 重发 |
| `gateway_reject` | 网关拒绝 | Gateway 4xx/5xx | 查看详情 / 切目标 |
| `protocol_error` | 协议错误 | 字段缺失 / schema 不匹配 | 查看详情 |

### 7.3 失败态 UX 映射到 chat.js

| 失败场景 | 当前行为 | M1 行为 |
|---|---|---|
| Gateway 不可达 | WS 状态 pill → `error`，消息状态 → `failed`（无原因） | 聚合灯 → 红；输入区禁用，提示"通信中断"；消息气泡底部显示"原因：Gateway 不可达" + [重试] [查看详情] |
| Agent 不在线 | 侧栏条目灰显，发消息时 `invoke` 可能返回 null | 选中离线 Agent 时输入区禁用，提示"该助手不在线"；侧栏条目灰+离线标签 |
| 发送超时 | 无超时处理 | 超时（M1 建议 8s）后状态 → `failed` + 原因 `send_timeout` + [重试] |
| ack 超时 | 无 ack 超时处理 | 发出后 8s 无 ack → `failed` + `ack_timeout` + [重试/等待] |
| Agent 回复超时 | 无回复超时处理 | 已 ack 但 60s 无回复 → `failed` + `agent_reply_timeout` + [等待/切目标/查看详情]；**不自动重试**（避免重复发问） |
| 用户主动中止 | 无中止功能 | 消息气泡右侧"中止"按钮 → `cancelled` + `user_cancelled` + [重发] |
| 重试 | 仅"重发"按钮（重新发同一文本） | **生成新 event_id**，保留原始失败证据在消息详情抽屉。UI 显示"已重试 N 次" |

### 7.4 重试规则

| 规则 | 描述 |
|---|---|
| 触发条件 | 当前 `status = failed` 且 `failure.reason` ∈ {`gateway_unreachable`, `send_timeout`, `ack_timeout`, `agent_offline`} |
| 次数 | M1 不强制上限；UI 显示"已重试 N 次" |
| 行为 | **生成新 event_id**，原始失败证据保留在状态时间线与消息详情抽屉 |
| 不重试 | `user_cancelled` / `replay_pending` / `agent_reply_timeout` |
| 取消重试 | 重试中可点"中止"，进入 `cancelled` |

### 7.5 恢复体验

- Gateway / Agent 恢复后，**不**自动重发失败消息（避免重复发问）；
- 恢复后通过聚合灯 + WS 状态 pill 从红/黄恢复为绿/ready 告知用户；
- 侧栏条目自动从灰转在线。

---

## 8. 与 Go OB 后端 API 接缝

### 8.1 当前通信路径

```text
omima-cockpit ─── invoke("send_gateway_chat") ─── POST http://GW:8001/chat
                     ↓ Rust `lib.rs:174`
                     ↓ Body: { event_type, from, target_agent_id, text, conv_id, source, target, delivery }
                     ↓ Gateway 2xx → 前端标记 status = sent

omima-cockpit ─── invoke("listen_gateway_ws") ─── Rust WSS → ws://GW:8001/ws
                     ↓ Rust `lib.rs:334`
                     ↓ WS 推 type:"chat" → emit("chat-message") → JS routeChatEvent()

omima-cockpit ─── invoke("fetch_orchestrator_data") ─── GET http://***REMOVED***:19800/api/agents
                     ↓ Rust `lib.rs:107`
                     ↓ 返回 agents[] + task_stats
```

M1 **不改变**这个通信路径抽象。所有新增状态字段由 `cmd/ob` 后端状态机负责生产，`omima-cockpit` 前端状态机负责消费和展示。

### 8.2 M1 需要对齐的字段

| 字段 | 生产者 | consumer | 当前状态 |
|---|---|---|---|
| `event_id` | Gateway POST /chat 返回 | omima-cockpit chat.js | 已存储为 `OMIMA_CHAT_LAST_EVENT_ID`，但未绑定到单条消息 |
| `route` | Gateway 回执 | omima-cockpit 消息详情抽屉 | 无。需 `cmd/ob` 后端状态机新增 `gateway.route` 字段 |
| `target_connected` | Gateway 回执 / `delivery` 对象 | omima-cockpit `isGatewayDeliveryAccepted()` | 已有 `chat.js:75-82` 解析，但未向前端展示。M1 需要向前端暴露为消息详情 |
| `delivered_to_connections` | Gateway 回执 | omima-cockpit 消息详情抽屉 | 同上。M1 需从前端状态机字段而非 invoke 返回值中获取 |
| `failure.reason` | `cmd/ob` 状态机 | omima-cockpit 消息气泡底部 | 无。M1 需 `cmd/ob` 后端状态机输出 |
| `status_timeline` | `cmd/ob` 状态机 | omima-cockpit 消息详情抽屉 | 无。M1 需后端产出 `[{status, ts, event_id}]` |

### 8.3 API 接缝建议

M1 不改变 `invoke` 接口签名。状态字段通过以下两种方式到达前端：

1. **`invoke("send_gateway_chat")` 返回值**扩展：当前返回 `{status, event_id}`，M1 需扩展为 `{status: "sent", event_id, gateway: {route, target_connected, delivered_to_connections}}`。
2. **Gateway WS 事件扩展**：当前只推 `type:"chat"`。M1 新增 `event:ack` 事件的消费（当前 `chat.js` 只**发送** event:ack，未**消费** Gateway 发来的 event:ack）。

如果 `cmd/ob` 后端后续新增汇聚 API（如 `GET /api/messages/:id/status`），`omima-cockpit` 通过 transport 层新增一个 `fetchMessageStatus(id)` 接口——M1 阶段可先不做，用本地状态机模拟。

---

## 9. 哪些旧 cockpit 元素必须降级 / 删除

### 9.1 从首页移除

| 元素 | 位置 | 当前代码 | M1 处理 |
|---|---|---|---|
| 运行看板全屏入口 | 侧栏底部导航"运行看板" | `main.js:212` `#ob-btn-dash` | 移除。移到"系统诊断"二级入口 |
| 事件复盘全屏入口 | 侧栏底部导航"事件复盘" | `main.js:213` `#ob-btn-tl` | 移除。降级为隐藏入口（M1 暂不暴露） |
| 侧栏底部导航区 | 侧栏底部 | `main.js:184-214` `.ob-sidebar-nav` | 简化为一个"系统状态"链接（灰显/折叠） |
| 大背景 radial-gradient 叠加 | 整个 shell | `main.js:154` `background: radial-gradient(...), linear-gradient(...)` | 简化为 M1 三区布局；不删除色，但减少 cockpit 皮肤感 |

### 9.2 从 chat 面板移除

| 元素 | 当前代码 | M1 处理 |
|---|---|---|
| 打字机三点动画 (typing indicator) | `chat.js:585-599` | 替换为灰色工作流状态流（第 6 节） |
| 当前三态状态标签（发送中/已送达/发送失败） | `chat.js:515-524` | 替换为图形化状态机进度条 |

### 9.3 从 dashboard 移除

| 元素 | 当前代码 | M1 处理 |
|---|---|---|
| KPI 四象限（在线 Agent / 任务 / 铁律 / mem-mcp） | `dashboard.js:62-67` | 从主界面移除。转存到诊断页。 |
| UAS 通信链路 4 节点图（OB → JD-ECS Gateway → Orchestrator → Agent Runtime） | `dashboard.js:68-75` | 从主界面移除。可保留在诊断页。 |
| SSH 连接测试按钮 | `dashboard.js` 内部 | 移除。 |

### 9.4 保留但调整

| 元素 | 当前代码 | M1 调整 |
|---|---|---|
| dashboard 卡片容器 | `dashboard.js` | 不作为主页面，只作为聚合详情面板的数据源之一 |
| timeline 事件流 | `timeline.js` | 降级为三级入口；M1 不展示任务级 timelin，聚焦消息级状态 |
| `ROLE` 映射 | `main.js:29-35` | 移除硬编码映射 |

---

## 10. 哪些桌面客户端能力可保留

### 10.1 必须保留

| 能力 | 理由 |
|---|---|
| Tauri 原生窗口（1440×900，可调 min 1024×640） | 桌面客户端的基础形态。M1 保留。 |
| Transport 抽象层（`transport/tauri.js` + `transport/http.js`） | 统一接口，M1 不修改。 |
| Rust `listen_gateway_ws` WSS 常驻接收 | 核心通信通道。M1 需扩展响应 `event:ack` 事件。 |
| Gateway WS 状态 pill（connected/error/disconnected） | 已成熟。M1 保留并配给聚合灯联动。 |
| `global.css` 设计系统（52 个 token） | 是设计一致性的基础。M1 所有新 UI 元素必须使用已有 `var(--*)`。 |
| 对话气泡 markdown 渲染 | `chat.js:227-268` 已实现。M1 保留。 |
| 消息层叠/紧凑渲染（`ch-row.compact`） | `chat.js:500` 已经支持连续消息的紧凑模式。M1 保留。 |
| 新消息滚动到底部 + 顶部气泡 | `chat.js:447-476`。M1 保留。 |
| 输入框自动高度 | `chat.js:485-488`。M1 保留。 |

### 10.2 需扩展

| 能力 | 扩展方向 |
|---|---|
| 侧栏 agent 列表 | 从线性列表 → 三组结构（任务线程 / 基地 / Agent） |
| WS 状态指示 | 从单一 WS 连接态 → 聚合灯 + WS pill 分离 |
| 消息状态三态 | 三态 → 九态 + 状态时间线 |
| 发送结果处理 | 从简单 invoke 返回 → 回执证据 + 失败原因词表 |
| typing indicator | 从三点动画 → 灰色工作流状态流 |

### 10.3 设计 token 兼容性

M1 所有新 UI 元素**必须**使用 `global.css` 已定义的 token，不允许引入以下模式：

- 新 `:root` 块（已在 `DESIGN.md` §10 禁止）
- 新品牌色（紫禁）
- emoji 作为图标（已在 `global.css` 和 `DESIGN.md` §10 禁止）
- 任意半径值（只能用 `--r-sm`/`--r-md`/`--r-lg`/`--r-pill`）
- 未声明新的 `--b4`/`--t4`/`--b5` 等编号 Token

---

## 11. 组件拆分建议

### 11.1 状态层

| 模块 | 现有映射 | M1 改造 |
|---|---|---|
| `MessageStore` | `chat.js` 的 `chatHistory[]` 数组 | 扩展为支持 `status_timeline[]`、`gateway` 字段、`failure.reason` 的结构化存储 |
| `BaseHealthStore` | 无（`main.js` 只有 `_dotEl` + `_connTxtEl`） | 新增。维护聚合灯计算所需的实时数据 |
| `TargetStore` | `main.js` 的 `renderList(agents)` 线性列表 | 改为三组分组（任务/基地/Agent），每组维护自己过滤/排序逻辑 |
| `WorkflowStream` | `chat.js` 的 `addTypingIndicator()` | 新增。维护灰色工作流条目（暂停/收起/复制） |
| `GatewayEvidence` | `chat.js` 只存 `OMIMA_CHAT_LAST_EVENT_ID` | 扩展为每条消息绑定 `event_id / route / target_connected / delivered_to_connections` |

### 11.2 视图组件

| 组件 | 现有映射 | M1 变更 |
|---|---|---|
| `<TopStatusBar>` | `chat.js` 的 `.chat-topbar` | 新增聚合灯（左侧），保留 WS pill（右侧），中间显示当前目标名 |
| `<TargetSidebar>` | `main.js` 的 `.ob-agent-scroll` | 三组分组建模，移除导航按钮 |
| `<MessageList>` | `chat.js` 的 `.chat-scroll > .chat-thread` | 保持气泡结构；新增状态机进度条 + ⓘ 按钮 + 失败态动作 |
| `<StatusTimelineBar>` | `chat.js:515-524` 的 `ch-msg-status` | 替换文字标签为图形化进度条 |
| `<MessageDetailDrawer>` | 无 | 新增。右侧抽屉 |
| `<WorkflowStream>` | `chat.js` 的 `addTypingIndicator()` | 替换打字动画。独立栏目 |
| `<Composer>` | `chat.js` 的 `.chat-input-wrap` | 新增禁用态（目标未选/通信中断） |
| `<FailureOverlay>` | 无 | 新增。失败态用户下一步引导 |
| `<AggregationLight>` | 无（`main.js` 的 `ob-conn-dot` 为雏形） | 新增。三档灯 + tooltip + 详情面板 |
| `<AggregationPanel>` | 无（`dashboard.js` 的卡片为雏形） | 新增。点击聚合灯打开的折叠详情面板 |

### 11.3 改造路线

```text
Phase 1 — 叠加，不破现有结构
  1. MessageStore 扩展：status_timeline + gateway 字段
  2. 气泡底部增加状态机进度条（保留 ch-msg-status 不变）
  3. 新增 MessageDetailDrawer（ⓘ 按钮打开）
  4. 新增 WorkflowStream（替换 typing indicator）

Phase 2 — 侧栏改造
  5. TargetStore 重构为三组
  6. 聚合灯（BaseHealthStore）替换 ob-conn-dot
  7. 移除 dashboard/timeline 导航按钮

Phase 3 — 失败态扩展
  8. 失败原因词表落地（前后端同步）
  9. 重试规则（新 event_id + 证据保留）

Phase 4 — 清理
  10. dashboard 全屏移除 / 降级为诊断页
  11. 移除硬编码 ROLE 映射
  12. 移除 typing indicator 三点动画
```

---

## 12. 自检清单

### 12.1 功能覆盖（M1 必过）

- [ ] 通信手台：目标侧栏三组（任务/基地/Agent）选择并发送文本消息
- [ ] 消息状态机：覆盖 `draft → sending → sent → accepted → acked → done` 与 `failed → retrying` 全程
- [ ] 失败原因：覆盖 §7.2 九种错误码的用户可见文案与默认动作
- [ ] Gateway 证据：消息详情抽屉可见 `event_id` / `route` / `target_connected` / `delivered_to_connections`
- [ ] 手动重试：失败后可触发，生成新 event_id，原始证据保留
- [ ] 基地聚合灯：绿/黄/红三档，数据来自 Gateway / Orchestrator 真实数据
- [ ] 聚合灯详情：点击/悬停可见来源与下一步
- [ ] AI 工作流流：灰色/小字号/可暂停/可收起/可复制/默认最近 N 条
- [ ] 工作流不泄密：不显示完整 CoT、prompt、密钥、隐私原文

### 12.2 边界守住

- [ ] 不设计 vault 主界面
- [ ] 不设计图片/文件/语音导入主流程
- [ ] 不设计 OCR/确认卡片/资产管理
- [ ] OMIMA 资产只以引用卡片出现（M1 灰显跳转入口）
- [ ] 不调用 `@omima/vault`；不直接写 `@omima/core`
- [ ] 不做 Agent runtime / IDE / Git / 命令执行器
- [ ] 不新增 `reasoning.delta` / `tool.event` 结构化协议

### 12.3 旧 cockpit 元素降级确认

- [ ] 运行看板全屏移除或降级为二级入口
- [ ] SSH 连接测试按钮从主界面移除
- [ ] 终端面板入口从主界面移除
- [ ] 打字机三点动画替换为灰色工作流状态流
- [ ] `ROLE` 硬编码映射移除
- [ ] 状态文字标签替换为图形化进度条
- [ ] 侧栏导航按钮移除（dashboard / timeline）

### 12.4 协议与字段

- [ ] 发送字段遵循 `channel-protocol-standard.md` §3.1
- [ ] 接收兼容 `type: "chat"` 与历史 `chat:reply`
- [ ] 状态名/错误码/字段名与本稿第 4、7 节一致
- [ ] 新增 `event:ack` 事件的消费（当前只发送不消费）

### 12.5 与 `omima-cockpit` 现有代码兼容

- [ ] 不修改 `transport/tauri.js` 接口签名
- [ ] 不修改 `transport/http.js` 接口签名
- [ ] 不修改 `global.css` 的 `:root` 变量
- [ ] 不引入新 `:root` 块
- [ ] 不引入 emoji 图标
- [ ] 所有新 CSS 使用已有 `var(--*)`
- [ ] 不修改 `tauri.conf.json`
- [ ] 不修改 `Cargo.toml` / `lib.rs` / `main.rs`（Rust 层）

### 12.6 禁止交付的判据

出现任一情况，M1 不得宣称完成：

- 只改 UI，状态来源仍是假的
- 只显示 loading，不显示消息生命周期
- 失败不可重试或失败原因不可见
- 推理展示完整 CoT / prompt / 密钥 / 敏感原文
- 破坏现有 Gateway WSS / invoke 通信链路
- 把 `@omima/vault` 当产品主线接入
- 把 vault 主产品能力搬进 OB
- 把 `keeper` / `worker` / `Orchestra` / 内部相位暴露给普通用户
- M1 交付物包含对 `dashboard.js` / `terminal-panel.js` / SSH 测试功能的**新增**依赖

---

## 13. 后续对接

本稿对接顺序建议：

1. **产品审查**：确认 M1 范围（通信手台 + 聚合灯 + 工作流流）与旧 cockpit 元素降级清单是否可接受；
2. **Codex**：依据 §4、§7 补 `cmd/ob` 后端状态机 / 错误码 / Gateway 证据字段，扩展 `event:ack` 消费；
3. **前端实现**：依据 §11.3 Phase 1→4 改造路线，在 `omima-cockpit` 上渐进叠加 M1 功能；
4. **验收**：依据 §12 自检清单 + 决策稿 §7.2 必过项；
5. **清理**：§12.3 中的旧 cockpit 元素降级作为 M1 前置或 M1.1 任务。

---

*本稿不替代决策稿；如与 `docs/decisions-20260627-ob-m1-convergence.md` 冲突，以决策稿为准。*

*本稿所有引用路径均为产品逻辑路径，非工程构建路径。*
