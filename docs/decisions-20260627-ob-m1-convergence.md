# OB M1 收敛决策文档 — 通信手台 / 基地聚合灯 / AI 工作流看板

| 项 | 内容 |
|---|---|
| 作者 | Codex（根据用户 2026-06-27 收敛要求整理） |
| 日期 | 2026-06-27 |
| 状态 | Decision for M1 implementation；进入编码前仍需按本文完成验收设计 |
| 适用范围 | `D:\ua-workspaces\union_agents\cmd\ob` 与 OB M1 后续工程 |
| 上游论证 | `docs/ob-formal-correction-design-20260626.md` §13–§42 |
| 依赖规范 | `docs/development-standard.md`、`docs/go-code-standard.md`、`docs/channel-protocol-standard.md` |

---

## 1. 本文目的

本文把 OB 正式版前四轮论证收敛成 M1 可执行决策，供 Codex、ZCode、Trae、Hermes 与后续 Agent 直接使用。

本文不是 UI 视觉稿，不是补丁清单，也不是继续扩大产品边界的草案。它只回答五件事：

1. OB M1 到底做什么；
2. OB 与 OMIMA 现有主产品代码是什么关系；
3. 后续工程必须遵守哪些代码规范；
4. Trae 做 UI/UX 设计时需要覆盖哪些功能；
5. M1 如何验证、审查、交付，确保长期稳定、易运维。

---

## 2. 最终决策

### 2.1 OB M1 定位

OB M1 是 UnionAgents 通信侧产品，不再重造 OMIMA vault 主产品界面。

M1 只做三件事：

1. **通信手台**：用户向 Agent / 基地 / 任务线程发消息，看到送达、处理、失败、重试；
2. **基地聚合灯**：把 H5、H6、JD-ECS、本机等基地状态压缩成低干扰可判断状态；
3. **AI 工作流展示看板**：用灰色、快速、可收起的工作流状态流展示“系统正在工作”。

一句话：

> OB M1 是老板和 UnionAgents 基地群之间的通信手台 + 系统状态雷达，不是 OMIMA vault 输入产品的替身。

### 2.2 OMIMA 主产品界面归属

OMIMA 主产品操作面以 `D:\OMIMA\packages\web` + `D:\OMIMA\packages\core` 为准。

OB 不复制以下能力：

- vault 资产入库；
- 图片 / 截图 / 文件拖放导入；
- OCR 与确认卡片；
- vault 搜索与问答；
- OAuth / SMS / vault 解锁；
- 用户隐私资产管理。

这些能力已经或应当归属 `@omima/web` / `@omima/core`。OB 只在需要时显示引用，不搬运原始附件，不绕过 Web/Core 的安全边界。

### 2.3 M1 推理展示选择 A

采纳 ZCode 第四轮建议：M1 选择 A。

M1 的 AI 工作流展示只做**文本态中间状态展示**，不在 M1 新增 `reasoning.delta`、`tool.event` 等结构化上游协议。

原因：当前代码事实是 `cmd/ob/main.go` 只在本地 `ChatMessage.Subtype` 上处理 `thinking` / `tool_call` / `result` 这类展示字段；未确认 Gateway、ILS、Hermes bridge 或 Agent Runtime 已有结构化 reasoning 事件生产者。若 M1 把结构化推理协议纳入范围，会把“通信手台”扩成“通信手台 + 新协议 + Agent 侧改造”，破坏 M1 的稳定交付。

M1 允许：

- 将 Agent 返回的 `thinking` 类文本或普通中间文本以灰色工作流形式展示；
- 前端对“发送中 / 等待回执 / 等待 Agent 回复 / 收到回复 / 失败重试”等真实通信状态生成非误导性提示；
- 明确标记这些提示是“工作流状态”，不是模型完整思维。

M1 禁止：

- 展示完整 chain-of-thought；
- 展示 system / developer prompt；
- 展示密钥、token、隐私字段、用户敏感原文；
- 把前端编造的状态伪装成真实上游事件；
- 为了 UI 效果手搓一个无协议约束的 reasoning 假通道。

结构化 `reasoning.delta` / `tool.event` 进入 M2 或 M3，前提是先完成协议设计、至少一个 Agent 侧生产者、隐私过滤和回放审计。

---

## 3. 瞻前顾后：工程继承原则

### 3.1 必须继承的已完成部分

后续工程必须保留并增强当前已完成的通信主线：

```text
OB Frontend
  → POST /api/chat/send
  → OB Backend
  → Gateway /chat
  → Agent WSS
  → Agent reply
  → Gateway broadcast
  → OB WSS handler
  → SSE /api/chat/stream
  → OB Frontend
```

不得为了 UI 改版破坏已验证的 Gateway / WSS / SSE 主链路。

### 3.2 必须修正的历史偏移

前期 `OB_GUIDE`、早期 cockpit 表达、`feat/ob-cockpit-brain-loop` 只能作为历史背景，不再作为正式产品方向。

当前 `docs/ob-formal-correction-design-20260626.md` 的早期段落里曾把 OB 说成 OMIMA 统一主产品界面，这是第二轮到第三轮之间的过渡判断。第三轮事实核验后，正式收敛为：

- `@omima/web` / `@omima/core` 承担 OMIMA 主产品面；
- OB 承担 UnionAgents 通信侧；
- 两者通过引用、任务线程、事件状态协作，不互相替代。

### 3.3 长期稳定优先

M1 后续工程必须优先保证：

- 单一主链路，不并行保留多条等价通信路径；
- 状态来源真实，不用假 UI 掩盖不可用；
- 失败可见，用户能判断是未送达、未接收、处理中、失败还是可重试；
- 运维可查，关键事件能落日志、audit 或可复核记录；
- 每个新增字段都能说明生产者、消费者、降级策略和验证命令。

---

## 4. M1 功能边界

### 4.1 通信手台

M1 必须支持：

- 选择目标 Agent / 基地 / 任务线程；
- 发送文本消息；
- 展示消息生命周期；
- 展示 Gateway 证据；
- 失败后手动重试；
- 保留本地会话消息历史；
- 在 Gateway / Agent 不可用时给出明确状态。

M1 消息状态至少覆盖：

```text
draft → sending → sent → accepted → acked
                         ↘ failed → retrying
```

M1 不承诺自动 fallback，但必须为 fallback 留出状态表达位置。

### 4.2 基地聚合灯

基地聚合灯是首页状态压缩层，不是复杂 cockpit。

状态分三档：

| 状态 | 判据 | 用户文案 |
|---|---|---|
| 绿 | 所有配置主基地 ready，或至少两个主基地 ready 且无红项 | 系统正常 |
| 黄 | 有基地 / Agent 退化、延迟高、pending / replay 存在 | 部分退化 |
| 红 | Gateway 断开、无可用 Agent、目标阻塞、需要用户接管 | 需要处理 |

聚合灯必须来自真实数据或明确可追溯的本地探测，不允许纯前端硬编码绿灯。

M1 点击聚合灯可展示简要详情；完整基地看板进入 M2。

### 4.3 AI 工作流展示看板

M1 显示“工作流过程感”，不显示完整内部推理链。

允许显示：

```text
正在发送消息...
Gateway 已接收，等待目标 Agent...
目标 Agent 已连接...
正在等待 Agent 回复...
收到中间状态...
正在整理回复...
消息失败，可重试...
```

允许显示 Agent 返回的安全中间文本摘要，例如：

```text
正在读取相关上下文...
正在检查约束...
等待工具返回...
准备给出结论...
```

禁止显示：

- 完整 CoT；
- prompt；
- 密钥、token、隐私字段；
- 未过滤工具输出；
- worker / keeper 内部相位细节；
- 误导用户的半成品事实判断。

`operator` / `audit` 可见内容只在用户进入审计或运维视图时展示，普通用户默认只看 `user` 级状态。

### 4.4 明确不做

M1 不做：

- vault 主界面；
- 图片、语音、文件采集与转存；
- OCR；
- 任务执行器 / IDE；
- Git 操作；
- 系统命令执行；
- 原始附件经 Gateway 传输；
- 新增结构化 reasoning 协议；
- 复杂基地 cockpit。

---

## 5. 代码规范

M1 编码必须遵守 `docs/development-standard.md`、`docs/go-code-standard.md`、`docs/channel-protocol-standard.md`。本文只补充 OB M1 的专项代码规则。

### 5.1 禁止补丁式开发

任何代码改动必须先说明：

1. 根因是什么；
2. 位于 OB / Gateway / Orchestrator / Agent Runtime 哪一层；
3. 影响哪个 API、事件字段或 UI 状态；
4. 如何验证；
5. 如何回滚。

只修表象、不解释链路位置的改动不得进入 M1。

### 5.2 禁止手搓脚本

不得用临时 Python、PowerShell、Node 脚本作为 M1 主线能力的一部分。

允许一次性只读核验命令；允许项目已有测试、构建、诊断命令；不允许新增常驻 watcher、bridge、glue script 来绕过正式协议。

### 5.3 OB 后端代码规则

- `cmd/ob` 只做通信手台、缓存、代理、SSE 推送，不执行业务任务；
- OB 状态缓存必须标明权威来源，不能把缓存当事实源；
- 新增 HTTP API 必须有端点合约、输入输出字段、错误码和验证命令；
- 新增消息字段必须保持 Gateway 既有 `text` / `from_agent_id` / `target_agent_id` 主字段，不回退到旧字段命名；
- 事件解析必须容忍旧字段，但新发送路径只能使用规范字段；
- 重试必须产生可区分的新状态记录，不覆盖原始失败证据；
- 日志不得写入密钥、token、完整隐私原文或未过滤工具输出。

### 5.4 OB 前端代码规则

- 前端只能展示真实状态或明确标记的本地派生状态；
- 灰色工作流流必须可暂停、可收起，不能遮挡主消息；
- 错误状态必须有用户可理解文案和下一步动作；
- 不得用 loading 动画长期替代状态机；
- 不得把基地详情铺满首页，M1 首页优先通信手台；
- 不得复制 `@omima/web` 的 vault 输入、导入、确认卡片和资产管理 UI。

### 5.5 协议演进规则

M1 不新增结构化 reasoning 协议。

若 M2/M3 需要新增 `reasoning.delta` / `tool.event`，必须先写单独协议决策，至少包含：

- 事件 schema；
- producer；
- consumer；
- privacy filter；
- replay / audit 策略；
- 版本兼容；
- 一个真实 Agent 生产者验收。

---

## 6. UI/UX 设计需求（交给 Trae）

本节只描述功能与行为需求，不规定视觉风格细节。

### 6.1 页面信息架构

UI/UX 需要覆盖四个区域：

1. **通信输入区**：文本输入、目标选择、发送、禁用态、失败提示；
2. **消息区**：用户消息、Agent 回复、中间状态、回执状态、失败重试；
3. **基地聚合灯**：系统正常 / 部分退化 / 需要处理；
4. **AI 工作流流**：灰色过程提示、可暂停、可收起、可复制摘要。

### 6.2 通信手台体验

需要表达完整消息生命周期：

- 草稿未发；
- 正在发送；
- Gateway 已接收；
- 已路由到目标；
- 目标已 ack；
- Agent 正在处理；
- 已回复；
- 失败；
- 重试中；
- 重试成功或失败。

用户必须能一眼区分“我没发出去”“系统发出去了但对方没接”“对方接了正在处理”“已经失败”。

### 6.3 基地聚合灯体验

聚合灯需要低干扰但高可信：

- 首页只显示压缩状态，不展开复杂运维面板；
- 点击或悬停显示简要来源，例如 Gateway、H5、H6、JD-ECS、本机；
- 红色状态必须给出用户下一步，例如重试、切换目标、查看详情、等待恢复；
- 黄色状态必须解释退化但不制造恐慌。

### 6.4 AI 工作流流体验

用户喜欢看模型“喃喃自语”的过程感，UI/UX 需要把它做成可控的工作流状态，而不是泄露内部推理。

需求：

- 灰色、小字号、低优先级；
- 快速闪过但可暂停；
- 默认只保留最近若干条；
- 重要状态升级为正式消息；
- 支持复制“工作流摘要”；
- 明确区分真实上游事件与本地通信状态；
- 不能显示完整 CoT、prompt、密钥、隐私原文。

### 6.5 失败与恢复体验

UI/UX 必须覆盖：

- Gateway 不可达；
- 目标 Agent 不在线；
- 发送超时；
- ack 超时；
- Agent 回复超时；
- 重试；
- replay pending；
- 用户主动中止。

失败界面不能只显示红字，必须给用户下一步。

### 6.6 与 OMIMA Web 的边界表达

UI/UX 不设计 vault 主界面，不设计文件/图片/语音导入主流程。

若需要表达 OMIMA 资产，只做引用卡片或跳转入口，例如：

```text
来自 OMIMA Web 的资产引用
asset_id / thread_id / provenance_ref
```

不在 OB 内重做导入、确认、搜索和资产管理。

---

## 7. 验证与审查

用户明确看重验证和审查，M1 不允许只靠“界面看起来能用”交付。

### 7.1 编码前验收设计

开工前必须先补 M1 验收清单，至少包含：

- 单元测试：消息状态机、错误映射、字段兼容；
- 后端 API 测试：`/api/chat/send`、`/api/chat/messages`、`/api/chat/stream`；
- Gateway 集成测试或可复现 mock；
- 前端状态审查清单；
- 隐私过滤审查清单；
- H5/H6 至少一个真实链路 smoke test。

### 7.2 M1 必过验收

M1 完成必须满足：

1. OB 能向至少一个 ready Agent 发送文本消息；
2. happy path 显示 `sending → sent → accepted → acked`；
3. failure path 显示 `failed`，且可进入 `retrying`；
4. 消息详情可见 Gateway 证据，例如 `event_id`、`route`、`target_connected`、`delivered_to_connections` 或等价字段；
5. 基地聚合灯来自真实 Gateway / Orchestrator / 本地探测数据；
6. 灰色工作流流可展示通信状态和安全中间文本；
7. 工作流展示不泄露完整 CoT、prompt、密钥、token、敏感原文；
8. OB 不调用 `@omima/vault`，不写 `@omima/core`，不承载原始附件；
9. Gateway / WSS / SSE 主链路未被破坏；
10. 关键失败有日志或可复核记录。

### 7.3 审查门

M1 至少需要三类审查：

- **代码审查**：检查职责边界、字段规范、错误处理、日志隐私；
- **产品审查**：检查是否回到 cockpit、是否复制 OMIMA Web、是否把假状态伪装成真状态；
- **运维审查**：检查启动、配置、健康状态、失败恢复、回滚路径。

建议角色：

- Codex：实现与自查；
- ZCode：批判性复核协议边界和工程对象；
- Trae：UI/UX 功能覆盖设计；
- Hermes / 老何：H5/H6/JD-ECS 链路与运维可用性复核。

### 7.4 禁止交付标准

出现任一情况，M1 不得宣称完成：

- 只改 UI，状态来源仍是假的；
- 只显示 loading，不显示消息生命周期；
- 失败不可重试或失败原因不可见；
- 为推理看板新增无协议约束的假事件源；
- 破坏现有 Gateway / WSS / SSE 通信主链；
- 把 `@omima/vault` 当产品主线接入；
- 把 vault 主产品能力搬进 OB。

---

## 8. 后续工程计划

### 8.1 M1 前置任务

1. 以本文为准更新 `docs/ob-formal-correction-design-20260626.md` 的 M1 缺口段或在实现任务中引用本文；
2. 写 M1 验收清单；
3. 梳理当前 `cmd/ob` 前后端状态字段；
4. 定义 OB 内部消息状态机，不改变 Gateway 协议主线；
5. 让 Trae 按第 6 节产出 UI/UX 方案；
6. 审查 UI/UX 是否覆盖第 7 节验收。

### 8.2 M1 实现顺序

建议顺序：

1. 后端状态机与 Gateway 回执证据；
2. `/api/chat/*` 返回结构收紧；
3. SSE 消息流补状态事件；
4. 前端通信手台消息生命周期；
5. 基地聚合灯真实数据接入；
6. 灰色工作流流接入文本态中间状态；
7. 失败重试；
8. 验收与审查。

不得从视觉重做开始。先把状态机和证据链做稳，再做 UI 表达。

### 8.3 M2/M3 候选

M2/M3 可论证但不进入 M1：

- 完整基地看板；
- 结构化 `reasoning.delta` / `tool.event` 协议；
- audit 详情视图；
- emergency fallback 自动切换；
- 与 OMIMA Web 的资产引用跳转；
- 语音输入、图片、文件能力的跨产品接缝。

---

## 9. OMIMA 现状事实表

| 包 | 当前判断 | OB M1 关系 |
|---|---|---|
| `D:\OMIMA\packages\web` / `@omima/web` | OMIMA 主产品界面，含输入、导入、确认、搜索、解锁等产品面 | OB 不复制；未来只做引用或跳转 |
| `D:\OMIMA\packages\core` / `@omima/core` | 真实 vault / records / import / search / ask / security 能力核心 | OB 不直接写；通过正式接缝引用 |
| `D:\OMIMA\packages\bot` / `@omima/bot` | 依赖 core 的产品侧 bot 能力 | M1 暂不接入 |
| `D:\OMIMA\packages\vault` / `@omima/vault` | 0.0.1 孤儿原型，非当前产品主线 | M1 禁止当接线对象 |
| `D:\ua-workspaces\union_agents\cmd\ob` | 当前 OB 代码，Go 后端 + Web 前端，具备早期 chat/debug/cockpit 能力 | M1 在此基础上收敛为通信手台 |

若 OMIMA monorepo 后续重构，上表必须重新核验，不能用旧事实继续指导工程。

---

## 10. 决策摘要

OB M1 正式收敛为：

```text
通信手台
+ 基地聚合灯
+ AI 工作流文本态展示
```

不做：

```text
OMIMA vault 主界面
+ 附件/图片/语音采集
+ 结构化推理协议
+ 复杂 cockpit
+ 任务执行器 / IDE
```

核心原则：

> 长期稳定、易运维、真实状态、可验证交付。


---

## 11. 2026-06-27 UI/UX 定型节点

### 11.1 产品对象最终口径

OB M1 正式 UI 对象是 `D:\omima_beside\omima-cockpit` Tauri 桌面客户端，不是 `cmd/ob/web/index.html` 的 Go 内嵌页面。`cmd/ob` / Gateway / SSE / WSS 是通信和状态来源，`omima-cockpit` 是用户真正打开和使用的客户端表面。

### 11.2 视觉方向定型

本轮 Trae 设计探索最终定型为：**科幻无人值守通信驾驶舱 + 聊天主控强化版**。

保留的最终设计成果：

- 设计项目：`D:\ALL_SETS\Trea Work\ob-m1-cockpit-fusion`
- 定型页面：`pages/cockpit-chat-primary.html`
- 对照页面：`pages/cockpit-fusion-preview.html`
- 底图资产：`assets/cockpit-map-no-seat.png`

被放弃的方向：

- 普通温馨原木客厅图；
- 赛博网络客厅图；
- 有沙发、茶几、文件柜或座椅的驾驶舱图；
- 在照片或底图上硬叠功能热点。

### 11.3 定型原则

1. 聊天框是用户真正使用的地方，必须成为主操作区，而不是背景地图上的一个小面板。
2. 主通信区使用重度玻璃化，但不能与驾驶舱底图冲突；配色应保持深灰、石墨、紫灰边线、低透明玻璃。
3. 启动动效采用“从上向下徐徐拉开”的舱体唤醒/玻璃幕扫描，而不是强 HUD、霓虹或游戏化动效。
4. 功能板块必须贴合驾驶舱结构：中央主屏是通信手台，左侧舱壁是目标选择，底部控制桥是当前任务，右侧舱体是证据和诊断恢复。
5. 失败态保持灰度、静默、可恢复，不使用红色恐吓式告警。
6. 状态机必须贴近发送动作，覆盖 `draft`、`sending`、`sent`、`accepted`、`acked`、`failed`、`retrying`。
7. Gateway 证据必须靠近聊天输入/发送区展示，包括 `event_id`、`route`、`target_connected`、`delivered_to_connections`。
8. 周边基地态势、证据湾、诊断舱是辅助层，不能抢聊天主控的视觉权重。

### 11.4 应用到客户端的实现对象

X1 后续应用时应优先改 `D:\omima_beside\omima-cockpit`：

- `src/chat.js`：聊天主控区、消息状态机、输入发射轨、Gateway 证据抽屉、工作流流；
- `src/main.js`：首页/壳层入口、聚合灯、导航到聊天主控；
- `src/global.css`：只补必要 token 或组件样式，保持 `DESIGN.md` 的单一紫色主色原则；
- `DESIGN.md`：追加本次定型原则，作为 cockpit 实现约束。

注意：截至本节点，`D:\omima_beside\omima-cockpit` 已存在大量未提交改动，X1 开始前必须先确认工作树并保护现场，不要直接覆盖。
