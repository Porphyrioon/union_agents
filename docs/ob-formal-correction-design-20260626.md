# OB 正式版矫正设计规划 — 统一输入框 / 通信手台 / 基地看板

| 项 | 内容 |
|---|---|
| 作者 | Codex（根据用户 2026-06-26 论证口径整理） |
| 日期 | 2026-06-26 |
| 状态 | Draft for Review — 第一至四轮已并入（§13–§42）；M1 执行决策已收敛到 `docs/decisions-20260627-ob-m1-convergence.md` |
| 适用范围 | OMIMA / UnionAgents 的 OB 正式版产品与系统边界 |
| 当前代码位置 | `D:\ua-workspaces\union_agents\cmd\ob` |
| 远端位置 | `https://github.com/Porphyrioon/union_agents/tree/master/cmd/ob` |
| M1 收敛决策 | `docs/decisions-20260627-ob-m1-convergence.md` |

---

## 0. 仓库与分支事实

当前 OB 代码**已经并入主仓库 `master`**，不是仍停留在独立分支。

证据：

- `master` 与 `origin/master` 当前一致。
- `cmd/ob/*` 已在 `master` 中。
- `feat/ob-under-union-agents` 是历史迁移分支；其提交 `6b6dfc2 feat(ob): migrate cockpit into union_agents` 已被 `master` 包含。
- `feat/ob-cockpit-brain-loop` 是早期闭环论证/修复分支，不代表当前正式版产品方向。

因此，后续 OB 正式版矫正可以在新设计分支上做，但设计基线应以当前 `master` 的 `cmd/ob` 为准。

---

## 1. 本轮核心纠偏

旧判断：“OB 不应成为 OMIMA 主产品界面，只是通信手台 + 看板。”

修正为：**OB 应该成为 OMIMA 主产品界面的底座，但它必须以统一输入框为核心，而不是以复杂 cockpit 为核心。**

原因：OMIMA 的第一动作非常简单——用户把需要系统记住、处理、论证或执行的材料丢进来。输入形态可能是：

- 打字；
- 语音输入或语音转文字；
- 粘贴文字；
- 粘贴图片；
- 拖放截图；
- 拖放文件；
- 发布任务；
- 继续创意论证；
- 要求 Agent 帮忙写脚本、查资料、参考报志愿、做生活决策辅助。

这些在交互原型上和 AI 框架的聊天输入框、Codex Desktop 输入框、OB 调 Agent 的聊天框没有本质区别。区别不在输入框，而在输入框背后的处理管线。

---

## 2. OB 正式版定位

OB 正式版是 OMIMA 的**统一操作入口**：

> 用户把意图和材料输入 OB；OB 负责识别、路由、执行跟踪、沉淀和展示状态。

它同时承担三种角色，但三者有主次：

1. **统一输入框（第一优先级）**  
   OMIMA 主产品入口。所有用户材料和意图从这里进入系统。

2. **通信手台（第二优先级）**  
   用户与 Agent / 基地 / 任务线程之间的通信设备。强调送达、回执、失败、重试、fallback。

3. **基地看板（第三优先级）**  
   展示 H5 / H6 / JD-ECS / 本机等基地的状态、任务、告警、接管和 audit 摘要。看板服务于输入框和通信，不反客为主。

一句话：**OB 不是 SaaS cockpit；OB 是统一输入框驱动的个人 AI 操作台。**

---

## 3. 当前 OB 现状评估

当前 `cmd/ob` 更接近“早期 Agent chat debug page + cockpit 皮肤”，不能算正式可用的 OMIMA 主界面。

### 3.1 已具备能力

- 能启动本地 HTTP 服务并提供 Web UI。
- 能通过 Gateway 获取在线 Agent 列表。
- 能选择 Agent。
- 能发送纯文本 chat 到 Gateway `/chat`。
- 能通过轮询/SSE 展示部分消息。
- 能显示一些 Agent detail 和 tool log 占位信息。

### 3.2 主要缺口

| 目标 | 当前状态 | 判定 |
|---|---|---|
| 统一输入框 | 只有单行文本输入 | 不达标 |
| 粘贴图片 / 拖放文件 | 无 | 不达标 |
| 语音输入 / 转文字 | 无 | 不达标 |
| 隐秘图片/文件转存 vault | 无加密入库、无确认流程 | 不达标 |
| 通信手台 | 只有发送文本，无完整回执/重试/fallback UI | 不达标 |
| 基地看板 | 只有 Agent 列表，没有基地抽象 | 不达标 |
| 任务状态 | 无正式任务线程视图 | 不达标 |
| audit/memory 沉淀 | UI 无沉淀入口和反馈 | 不达标 |
| OMIMA 主产品界面 | 未围绕用户材料输入构建 | 不达标 |

结论：**H5/H6 通信链路已经不是 0→1 阻塞；OB 现在才是产品闭环的主要偏离点。**

---

## 4. 正式版产品模型

### 4.1 统一输入框是唯一主入口

OB 首页不应先展示复杂 cockpit，而应先展示一个强输入区：

```text
[ 输入 / 粘贴 / 拖放 / 语音 ]
```

输入框接受：

- 文本：普通聊天、创意论证、任务说明、资料片段；
- 图片：截图、证件、凭证、保单、页面截屏；
- 文件：PDF、文档、表格、压缩包、代码片段；
- 语音：录音或实时语音转文字；
- 混合输入：文字 + 多附件 + 目标 Agent / 目标基地 / 目标模块。

用户不需要先理解“发给哪个系统”。系统应先接住，再判断进入哪条管线。

### 4.2 输入后的路由管线

```text
统一输入框
  → 输入解析（文字 / 图片 / 文件 / 语音 / 混合）
  → 意图识别（记住 / 找回 / 论证 / 执行 / 派任务 / 查询状态）
  → 路由决策
      → vault：结构化、加密、沉淀、找回
      → Agent：论证、执行、脚本、研究、任务处理
      → 基地：选择 H5/H6/JD-ECS/本机执行环境
      → 看板：状态查询、告警、接管、audit
  → 用户确认（敏感转存、不可逆动作、任务授权）
  → 执行 / 沉淀 / 返回
```

### 4.3 统一输入框不是“聊天玩具”

它是系统总线的用户侧表达。聊天只是表现形式，背后必须保留：

- 资产沉淀；
- 权限判断；
- 任务状态；
- 送达回执；
- audit；
- 跨基地执行；
- keeper/worker 相变结果展示。

---

## 5. 通信手台设计

通信手台是 OB 的第二层，不是首页主角。

### 5.1 必备能力

- 选择通信对象：Agent、基地、任务线程、系统频道。
- 消息状态：`draft / sending / sent / acked / failed / retrying / replayed`。
- 回执展示：Gateway accepted、Agent received、Agent replied、任务完成。
- 失败处理：重试、切换 fallback、复制诊断信息。
- 长连接状态：连接中、已连接、重连中、断线、fallback 模式。
- 消息历史：按 Agent / 任务 / 基地过滤。
- 系统消息：接管、超时、任务完成、audit 摘要。

### 5.2 不应做的事

- 不直接执行系统命令。
- 不直接改代码。
- 不把任务执行器塞进 OB UI。
- 不用 UI 包一层假装系统稳定。
- 不把内部席位/相位机制暴露给普通用户，除非用户进入审计/运维视图。

---

## 6. 基地看板设计

基地看板服务于“用户知道系统能不能干活”。它不是复杂运维后台。

### 6.1 基地抽象

看板对象不应只是 Agent 列表，而应是基地：

- H5：AWS HK；
- H6：SZ Aliyun；
- JD-ECS；
- 本机；
- 未来其他用户自有设备。

每个基地展示：

- 在线状态；
- 最后心跳；
- Gateway 链路状态；
- 当前 Agent；
- 当前任务数；
- 延迟；
- 告警；
- 是否可接管 / 是否自治中。

### 6.2 看板最小视图

```text
基地卡片：
- 名称 / 地点 / 类型
- 在线 / 退化 / 离线
- 延迟
- 当前 Agent
- 当前任务
- 最近 audit
- 操作：详情 / 诊断 / fallback / 接管确认
```

### 6.3 与 keeper 冷备规则一致

看板不能暗示 keeper 常态监管 worker。正确表达是：

- worker 正常：显示 worker 自治执行；
- runtime 监测异常：显示确定性异常信号；
- 用户无中断意图且 worker 异常：显示 keeper 可接管 / 已接管；
- 接管后：keeper 变成新的显性 worker，原 worker 不自动抢回。

---

## 7. 隐秘资产输入与转存设计

OB 正式版必须支持 OMIMA 的核心产品输入：文字、图片、文件的隐秘转存。

### 7.1 图片 / 文件输入

支持：

- 粘贴截图；
- 拖放图片；
- 拖放 PDF / 文档 / 表格；
- 手机端上传；
- 语音说明 + 附件。

### 7.2 转存流程

```text
用户拖入/粘贴材料
  → 本地预览
  → 系统识别材料类型
  → 用户选择：记住 / 分析 / 发给 Agent / 仅临时使用
  → 敏感内容确认
  → 客户端加密或基地侧受控加密
  → 写入 vault / memory / task context
  → 返回可追踪记录
```

### 7.3 必须避免

- 不经确认自动把敏感图片永久转存。
- 不把敏感内容写入普通日志。
- 不把 dev 执行链和 user 私密资产混在同一命名空间。
- 不让 Agent 自己决定永久存储用户资产；Agent 可以建议，用户或确定性规则拍板。

---

## 8. 语音输入设计

语音不是附加玩具，而是统一输入框的输入形态之一。

### 8.1 最小版本

- 按住说话 / 点击录音；
- 本地或受控服务转文字；
- 用户确认转写文本；
- 作为普通输入进入统一管线。

### 8.2 后续版本

- 语音 + 附件联合输入；
- 语音任务确认；
- 语音读取状态摘要；
- 手机端优先。

### 8.3 边界

- 默认不永久保存原始语音。
- 如需存语音，必须用户明确选择。
- 转写文本按普通输入进入 vault / task / Agent 管线。

---

## 9. 当前代码保留与重写边界

### 9.1 可保留

- `cmd/ob/wsclient.go` 的长连接与重连基础；
- Gateway `/chat` 发送路径；
- `/events/status` 获取连接状态；
- `/api/chat/stream` SSE 推送思路；
- `UA_GATEWAY_URL` / `UA_ORCHESTRATOR_URL` / `UA_OB_PORT` 配置机制。

### 9.2 需要重写或大改

- `cmd/ob/web/index.html`：当前 UI 只是 chat/cockpit 皮肤，不符合正式版入口；
- Agent list 信息模型：应升级为基地 + Agent + 任务线程；
- chat input：应升级为统一输入框；
- detail panel / tool log：当前偏演示，不应作为正式信息架构；
- `/api/chat/send`：需要扩展为统一输入事件，支持附件、意图、目标、任务上下文和回执状态。

### 9.3 新增后端接口方向

建议后续设计接口，不在本文直接定 schema：

- `POST /api/input`：统一输入事件；
- `POST /api/assets/import`：图片/文件导入与转存；
- `GET /api/bases`：基地看板；
- `GET /api/threads`：任务/对话线程；
- `GET /api/messages`：统一消息历史；
- `POST /api/messages/send`：通信手台发送；
- `GET /api/audit/recent`：最近审计摘要；
- `POST /api/voice/transcribe`：语音转文字。

---

## 10. 正式版里程碑

### M0：设计校准

- 本文完成两轮论证；
- 明确 OB 是 OMIMA 主产品界面底座；
- 明确统一输入框优先于 cockpit；
- 明确通信手台和基地看板是支撑层。

### M1：通信手台最小可用

- 文本消息稳定发到 H5/H6；
- 显示消息状态和失败原因；
- 支持重试；
- 显示 Gateway / Agent 连接状态；
- 不做图片、语音、vault。

### M2：基地看板最小可用

- H5/H6/JD-ECS/本机基地卡片；
- 在线、延迟、最后心跳、当前任务；
- 告警和接管状态；
- 最近 audit 摘要。

### M3：统一输入框最小可用

- 文本 + 粘贴 + 拖放图片/文件；
- 输入类型识别；
- 用户选择“记住 / 发给 Agent / 临时分析 / 创建任务”；
- 形成统一输入事件。

### M4：OMIMA 隐秘资产闭环

- 图片/文件加密转存；
- 结构化提取；
- 用户确认；
- vault/memory/audit 沉淀；
- 从输入框可找回。

### M5：语音输入

- 录音；
- 转文字；
- 用户确认；
- 进入统一输入管线。

---

## 11. 两轮后续论证建议

### 第一轮：产品形态论证

要回答：

1. OB 首页到底先看到什么？统一输入框、最近任务、基地状态三者如何排布？
2. 普通用户是否看到“基地 / Agent / keeper / worker”这些词？
3. “记住”和“发给 Agent 做事”在输入框里如何区分？
4. 图片/文件默认是临时分析还是永久转存？
5. OMIMA 主界面是否保留传统列表页，还是完全输入框驱动？

### 第二轮：系统实现论证

要回答：

1. 统一输入事件 schema 怎么设计？
2. asset import 与 chat message 是否同一事件流？
3. Gateway 是否承载附件，还是 OB 本地/OMIMA core 先落资产再发引用？
4. 基地看板的数据源来自 Gateway、Orchestrator、audit chain 还是组合？
5. 语音转写跑本地、基地还是外部服务？
6. 哪些动作需要用户确认，哪些可以自动执行？

---

## 12. 当前结论

OB 不是一个要被砍掉的 cockpit，也不是一个简单 chat 页。

OB 正式版应被定义为：

> **OMIMA 的统一输入与操作界面：以聊天式输入框接住用户材料和意图，以通信手台保证 Agent/基地可达，以基地看板暴露系统态势，以 vault/audit/memory 完成隐秘资产沉淀。**

当前 OB 代码只具备早期通信雏形。下一步不应继续修补 cockpit 皮肤，而应在本设计经过两轮论证后，按正式版信息架构重做前端与输入事件模型。

---

# 13. 第一轮论证：ZCode 批判性审查（署名）

| 项 | 内容 |
|---|---|
| 审查人 | ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2） |
| 日期 | 2026-06-27 |
| 立场 | 有条件赞同主方向；反对若干结构性假设与里程碑顺序 |
| 校准基准 | `omima-concept-calibration-20260624.md`、`ironlaw-v4-spec.md` §10.8、`席位制度-v1.0.md`、`cmd/ob` 实际代码、`@omima/vault` 实际代码 |
| 范围 | 仅本文件 §1–§12；不替代第二轮系统实现论证 |

先说结论：**X1 把"统一输入框"立为主入口、把 cockpit 降为支撑层，这个纠偏方向是对的，与校准文档 §1（vault 中心、Agent 是放大器）不冲突。但 X1 在"底座"这个词上滑了一跤——它把输入 UX 当成了系统底座，而 OMIMA 的底座是 vault，不是输入框。** 输入框是 vault 的前置闸门之一，不是 vault 的替代品。这个混淆不纠正，§4 的整条路由管线会建立在错误的归属上。

下面逐条展开。

---

## 14. 总体判断：方向对，"底座"一词越界

### 14.1 "底座"越界——这是最该先纠正的一点

X1 §1 的核心命题是：**"OB 应该成为 OMIMA 主产品界面的底座。"** 这个判断在"界面"层面成立，但在"系统"层面越界。

校准文档 §1 写得很死：

> OMIMA 首先是用户的私人记忆 vault / 数字资产保险柜……UnionAgents、OB、UAS、基地、通讯、任务发布、铁律和多 Agent 协作，都是围绕这个 vault 放大能力的系统。不能反过来把 OMIMA 讲成一个"多 Agent 平台"或"任务编排平台"。Agent 是能力放大器，vault 和用户主权是中心。

X1 的表述"OB 成为底座"在读者那里会产生一个隐含归属：**OB 在 vault 之上、在 Agent 之下，OB 是承接一切的总线。** 这恰好是 X1 §4.3 自己写的话——"统一输入框是系统总线的用户侧表达"。这句话如果不加约束，就把 OB 抬到了和 vault 平起平坐的位置。

正确的层级应该是：

```text
vault（资产 + 用户主权，OMIMA 中心）
  ↑ 输入与操作面只是 vault 的前置闸门之一
OB / 统一输入框（用户侧操作面）
  ↑ 通信与调度是放大器
Agent / 基地 / 通信手台（能力放大器）
```

X1 的三层定位（输入框 / 通信手台 / 基地看板）**全部是 vault 的下游消费者，不是 vault 的上游底座**。输入框接住材料后，第一动作是"是否进 vault"，而不是"路由给谁"。X1 §4.2 把"路由决策 → vault"放在第四步、和 Agent/基地/看板并列，这是把 vault 降级成了一个平级路由出口，与校准文档直接冲突。

**建议改法**：把 §1 的"底座"改为"**主操作面 / 主交互入口**"，并在 §4.2 路由管线最前面加一个不可路由、不可并列的首步——"vault 归属判定（是否沉淀、是否加密、是否敏感）"。vault 不是路由的一个分支，vault 是路由的前置条件。

### 14.2 主方向赞同的部分（不展开，只点名）

- 三层主次（输入框 > 手台 > 看板）的优先级排序合理，符合"先接住、再通信、最后态势"的使用动线。
- §3.2 把当前 OB 判为"早期 chat/debug page"是诚实的，与 `cmd/ob/web/index.html` 实际内容（单行 input、Agent 列表、SSE、tool log 占位）一致，没有夸大现状。
- §5.2"不应做的事"清单（不直接执行命令、不直接改代码、不塞任务执行器）与 `OB-CLI-boundary-correction-2026-06-13.md` §3.2 的"OB 禁止直接操作 Git / 改代码 / 执行系统命令"完全一致，没有越界。这点 X1 做对了。
- §6.3 keeper 冷备表达与 `ironlaw-v4-spec.md` §10.8 一字不差地吻合（worker 自治、keeper 冷备、runtime 确定性判活、接管后变新 worker、不自动抢回）。这条没有跑偏。

---

## 15. 结构性反对意见

### 15.1 反对 §4.2 把"意图识别"放进 OB 前端

X1 §4.2 的管线是：

```text
统一输入框 → 输入解析 → 意图识别（记住/找回/论证/执行/派任务/查询状态）→ 路由决策 → ...
```

**这一步越界了。** 意图识别（"这是要记住、还是找回、还是论证"）恰恰是铁律 Layer 1 入口校正 + worker 推理的职责，不是 OB 前端的职责。证据有三：

1. `ironlaw-v4-spec.md` §3 Layer 1 明确：入口校正在"任务/消息进入系统时"做歧义检测、风险评估、案例召回、粒度检查；§4 还要求 Layer 1 做"六类任务识别"。意图归类是铁律 + worker 的事，OB 只是递交材料的信箱。
2. 校准文档 §2.1：leader/worker/keeper 是同一类 Agent 能力体的运行姿态。让 OB 前端做意图识别，等于在 OB 里塞了一个隐形的"第四种席位"——一个没有 audit、没有相变、没有铁律约束的意图裁判。
3. 校准文档 §4 JARVIS 行为标准里"不抢决策权"是写给 Agent 的，但同理适用于 OB：OB 不应替用户/Agent 拍板"这条输入是哪种意图"。OB 最多做**显式标注**（用户自己选"记住/发给 Agent/临时"），不应做**隐式判定**。

**后果**：如果 OB 前端做意图识别，意图误判时责任无法落到 audit chain——因为意图识别发生在 OB 内存里，没进 vault、没进铁律、没进 audit。这正好违反 X1 自己 §7.3 写的"不让 Agent 自己决定永久存储用户资产；Agent 可以建议，用户或确定性规则拍板"。把判定权给了 OB 前端的隐式意图识别，和把它给了 Agent 一样危险。

**建议改法**：§4.2 删掉"意图识别"这一步作为 OB 职责。改为：OB 只做"**输入解析 + 用户显式意图标注（可选）+ 统一输入事件递交**"；意图判定（含歧义、含 fallback）由铁律 Layer 1 + worker 在收到输入事件后做。OB 的 `/api/input` 只递交，不裁决。

### 15.2 反对 §10 里程碑顺序——它和 §2 的优先级自相矛盾

X1 §2 明确：统一输入框是第一优先级、通信手台第二、基地看板第三。

但 §10 里程碑是：M1 通信手台 → M2 基地看板 → M3 统一输入框 → M4 vault → M5 语音。

**第一优先级的东西被排到了第三个里程碑。** 这不是细节问题，是自洽性问题。如果输入框是"系统总线的用户侧表达"（§4.3 自己说的），那它不该等通信手台和看板都做完才动工。理由：

- 通信手台（M1）要稳定的消息状态机，但消息状态机的端到端验证需要"用户发什么"——没有统一输入框，M1 只能拿单行文本 chat 凑数，验收的"真实投递字段"（`OB-CLI-boundary-correction` §13.2 要求展示 `event_id/route/delivered_to_connections`）测不出输入形态多样性对投递的影响。
- 更要命的是 M4（vault 闭环）被排到第四。校准文档说 vault 是中心——那 vault 闭环应该是 M1，不是 M4。把 vault 排在语音之前、输入框之后，等于承认"先把外壳做漂亮，再补真正的产品内核"。这是 cockpit 思路的变体，不是对 cockpit 的纠偏。

**建议改法**：里程碑重排为 **M1 vault 最小闭环（含统一输入框的文本+文件递交）→ M2 通信手台 → M3 基地看板 → M4 多模态输入（图片/语音）**。把"统一输入框"和"vault 接住"绑成同一个里程碑，因为它们本来就是同一条管线的前后两半。语音可以晚，但 vault 不能晚于输入框。

### 15.3 反对把 §7/§9.2 的资产能力写成"OB 要从零造"

这是整份设计里**事实层面的最大盲点**，必须单独拎出来。

X1 §7（隐秘资产输入与转存）和 §9.2（需要重写或大改）把图片/文件导入、加密转存、结构化提取、OCR 描述成 OB 正式版需要新建的能力。§10 M4 更是把它列为"OMIMA 隐秘资产闭环"里程碑，仿佛这是个待开发的绿地。

**但 `@omima/vault` 已经把这些造好了。** 实际代码位于 `D:\OMIMA\packages\vault`（TS，OMIMA monorepo），其 `src/index.ts` 已经导出：

- `ingest_asset(vaultRoot, source_path, metadata)` — 导入并落 ledger，返回 `asset_id` + `content_hash` + `ledger_path`；
- `ocr_asset` — OCR 提取；
- `compile_okf_note` — 结构化编译；
- `get_provenance` — 溯源链；
- `IngestMetadata` 已含 `privacy_level` / `tags` / `ingested_by` / `provenance_source`，正是 §7.2 要的"用户选择/敏感确认/受控加密"的字段基础；
- `utils.ts` 已有 `computeContentHash` / `writeAudit`，audit 沉淀是现成的。

也就是说，X1 §4.2 路由里"→ vault：结构化、加密、沉淀、找回"这一步，**引擎已存在，只是不在 Go 的 `cmd/ob` 里、而在 OMIMA TS 侧**。

这带来三个 X1 完全没处理的硬问题：

1. **语言分裂**：OB 是 Go（`cmd/ob`），vault 是 TS（`@omima/vault`）。X1 §9 列的"可保留/需重写"全在 Go 侧，对 TS vault 引擎只字未提。如果 OB 要调 vault，要么 OB 走 HTTP 调 OMIMA vault 服务，要么 vault 被 Go 重写，要么 OB 本身改 TS。X1 没选。校准文档 §6 明确说"是否迁移、迁多少、怎么切包，需要按用户产品路径和隐私边界逐步论证"——X1 跳过了这个论证，直接默认 vault 能力会出现在 OB 管线下游。
2. **里程碑虚标**：M4"隐秘资产闭环"不是新造，是"接线"。把它写成里程碑会让人以为还要造一遍引擎，浪费工期。
3. **隐私边界**：校准文档 §5.6 要求 `dev/*` 与 `user/*` 隔离。vault 是 `user/*` 核心。OB 当前是 `dev/*` 工具壳（chat debug）。让 `dev/*` 壳直接调 `user/*` vault 引擎，会污染隔离。X1 §7.3 提了"不让 dev 执行链和 user 私密资产混在同一命名空间"，但没说 OB 这个 dev 壳怎么避免污染——它假设了 OB 已经是 user 侧，但代码上 OB 还是 dev 侧。

**建议改法**：

- §7 改为"**vault 能力已存在于 `@omima/vault`，OB 正式版的任务是设计受控调用边界（HTTP/进程/重写三选一），不是重建引擎**"。
- §9.2 新增一条："`@omima/vault` 调用通道（语言边界决策）——这是 M1 前置，不是 M4"。
- §11 第二轮论证第 3 条"Gateway 是否承载附件，还是 OB 本地/OMIMA core 先落资产再发引用"应升级为**第一轮就要拍板的前置项**，因为它决定 vault 在哪一侧跑。在没定语言边界前，M3/M4 无法开工。

---

## 16. 次要但需修正的问题

### 16.1 §6.1 "基地"与席位制度 v1.0 的"席位"概念冲突未消解

X1 §6.1 列基地为 H5/H6/JD-ECS/本机，但 `席位制度-v1.0.md` 的基本单元是"席位 = 一台物理机 × 一种 Agent 类型"，且 §2.1 强调 `host_id` 唯一。一个"基地"（如无影02）上可能同时跑 R4 + O4 两个席位（同 host_id 不同 Agent）。

X1 的"基地卡片"展示"当前 Agent（单数）"，这与一基地多席位冲突。看板要么显示"当前 Agent 列表"，要么承认基地是席位之上的聚合。X1 没说基地和席位是一对多还是一一对应。**建议 §6.1 补一句：基地 ≥ 席位，一张基地卡片可含多个在线席位，按 host_id 聚合**，否则会和席位制度打架。

### 16.2 §3.1"能选择 Agent"与 §2"用户不需要先理解发给哪个系统"有张力

§3.1 把"能选择 Agent"列为已具备能力（正面），但 §4.1 又说"用户不需要先理解发给哪个系统，系统应先接住，再判断进入哪条管线"。这两句在产品上打架：如果输入框要先接住再判断，那"选择 Agent"就不该是首页必选动作。当前 `index.html` 恰恰是"先选 Agent 才能发消息"（`sendMsg` 里 `if(!selectedAgent) return`）。X1 一边承认这个现状、一边又主张首页是裸输入框，但没说现状怎么过渡。**建议 §3 加一句过渡说明：当前"先选 Agent 后发消息"是过渡态，正式版首页应是裸输入框，Agent 选择后置为可选**。

### 16.3 §9.3 接口方向里 `POST /api/input` 与现有 `POST /api/chat/send` 关系未定

X1 §9.3 新增 `POST /api/input`，但没说它和现有 `/api/chat/send`（`main.go:537`）是替代、并存还是 wrapper。现有 `handleChatSend` 已耦合了 `from:"老板"` 硬编码（`main.go:558`）和 `conv_id=obAgentID`。如果 `/api/input` 要统一，得明确 `/api/chat/send` 是降级为 input 的一个 subtype，还是被取代。**建议 §9.3 补一句归属**。

### 16.4 §0 事实陈述有一处需补强

§0 说 OB 代码已并入 `master`、`feat/ob-under-union-agents` 是历史迁移分支。这点我核对了 `cmd/ob/README.md`（"This command was migrated from the standalone `***REMOVED***-desktop` workspace"）属实。但 §0 没提一个相关事实：**当前 `***REMOVED***-desktop` 已不是独立顶层工作区**（`D:\ua-workspaces` 下无此目录），omima-cockpit（`OB-CLI-boundary-correction` §13.2 引用的 TS 前端）也已不存在于当前工作区。这意味着 X1 设想的"重做前端"只能在 `cmd/ob/web/index.html`（单文件 Go embed）里做，或新建前端工程。X1 §9.2 说"重写 index.html"，但没说重写成单文件还是独立前端工程——这影响 §11 第二轮第 1 条（输入事件 schema）之外的"前端工程形态"决策。**建议 §9.2 补一句前端工程边界**。

---

## 17. 对两轮论证问题清单的逐条预答

X1 §11 列了第一轮 5 问 + 第二轮 6 问。我给第一轮 5 问预答（供第二轮收口），并指出哪些问题本身提错了。

| # | X1 的问题 | ZCode 预答 |
|---|---|---|
| 1 | OB 首页先看到什么？输入框/最近任务/基地状态如何排布？ | 首页首屏应是**裸统一输入框居中**，基地状态退化为顶栏一个聚合指示灯（绿/黄/红），最近任务折叠在输入框下方次屏。不要把基地卡片铺首页——那是 cockpit 思路。 |
| 2 | 普通用户是否看到"基地/Agent/keeper/worker"这些词？ | **不看到。** 校准文档 §2.2/§5.5 已定死：席位对用户无感。看板只显示"基地在线/离线"和"助手在线/忙碌"，不显示 keeper/worker。keeper/worker 只在审计视图出现。 |
| 3 | "记住"和"发给 Agent 做事"在输入框里如何区分？ | **用户显式标注，不靠系统判定。** 输入框旁给三个动作按钮：记住(→vault) / 找回(→vault 查询) / 派给助手(→Agent)。不要让前端做隐式意图识别（见 §15.1）。 |
| 4 | 图片/文件默认临时分析还是永久转存？ | **默认临时，进 vault 必须显式确认。** 校准文档 §1 vault 是"保险柜"，保险柜不能默认往里塞东西。X1 §7.3 自己也写了"不经确认自动把敏感图片永久转存"是禁止项——那默认就只能是临时。这点 X1 内部一致，只是没把"默认值"写明。 |
| 5 | OMIMA 主界面是否保留传统列表页，还是完全输入框驱动？ | 倾向输入框驱动 + 可折叠的 vault 资产侧栏。但这条**不该在第一轮拍死**——它依赖 vault 检索 UX 是否成熟（`@omima/vault` 当前只有 `get_provenance`，没有检索 API）。列表页保留与否取决于 vault 检索能力，这是第二轮系统实现问题。X1 把它放进第一轮产品形态问，问早了。 |

第二轮 6 问里，第 3 条（Gateway 是否承载附件）我已在 §15.3 升级为第一轮前置项；其余 5 条（schema、asset 与 chat 是否同流、看板数据源、语音转写位置、确认动作清单）确属系统实现问题，留第二轮合理。

---

## 18. 收口意见

一句话：**X1 的方向（输入框为主、cockpit 降级）成立；但"底座"一词越界、意图识别越界、里程碑顺序自相矛盾、vault 引擎已存在却被当成绿地——这四点不修，设计进入第二轮会带病论证。**

最小修正清单（按优先级）：

1. **§1"底座"改"主操作面"**，并在 §4.2 管线最前加"vault 归属判定"为不可并列首步。
2. **§4.2 删除"意图识别"作为 OB 职责**，改为 OB 只递交、铁律+worker 判定。
3. **§10 里程碑重排**：M1 vault+输入框文本/文件 → M2 通信手台 → M3 基地看板 → M4 多模态。
4. **§7/§9.2 补 vault 引擎已存在事实**，把 M4 从"造引擎"改为"接线"，并把语言边界（Go OB ↔ TS vault）列为第一轮前置项。
5. **§6.1 补基地≥席位关系**，§3 补过渡说明，§9.3 补 `/api/input` 与 `/api/chat/send` 归属，§9.2 补前端工程边界。

以上 5 条改完，本设计才具备进入第二轮系统实现论证的条件。第二轮的核心议题应是：vault 语言边界、统一输入事件 schema、看板数据源组合——这三项里前两项是 M1 阻塞项，必须先答。

签名：**ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2）**
日期：**2026-06-27**

> 补记：本审查未跑代码、未跑测试，全部基于文档与既有源码静态核对。`@omima/vault` 引擎已存在的判断来自 `D:\OMIMA\packages\vault\src\index.ts` 的实际导出清单，非推测。若该 monorepo 状态与审查时点不同（例如 vault 包被迁走或重写），§15.3 结论需重新核验。

---

# 19. 第二轮设计论证：Codex 主审与系统实现收口

| 项 | 内容 |
|---|---|
| 主审 | Codex |
| 日期 | 2026-06-27 |
| 输入材料 | 本文 §1–§12、ZCode 第一轮 §13–§18、Phenomenon Studio AI 相关页面与案例、`cmd/ob` 当前代码、`@omima/vault` 当前导出 |
| 立场 | 采纳 ZCode 的主要纠偏；不采纳其“OB 不做意图识别”的绝对化表述；以 vault 归属、输入事件、语言边界、看板数据源为第二轮收口对象 |

## 19.1 对 ZCode 第一轮的批判性采纳

### 采纳 1：`OB 是主操作面，不是系统底座`

ZCode 对“底座”一词的反对成立。OMIMA 的系统中心是 vault 与用户主权，不是 OB。OB 应定义为**主操作面 / 主交互入口**，而不是系统底座。

修正口径：

```text
OMIMA 中心：vault / 用户主权
OB 定位：主操作面，负责接住输入、呈现状态、递交事件、承接确认
Agent / 基地 / 通信：能力放大器
铁律 / audit：纪律与可追溯层
```

后续文档和代码命名中，避免把 OB 写成 `platform core`、`system bus`、`runtime core`。可以写 `operation surface`、`main interaction surface`、`unified input surface`。

### 采纳 2：`vault 归属判定必须前置`

ZCode 指出 §4.2 把 vault 和 Agent / 基地 / 看板并列为路由分支，这一点确实冲突 OMIMA 校准文档。

第二轮修正：统一输入不是先“路由给谁”，而是先判断输入材料是否涉及用户资产。

```text
统一输入
  → 本地输入解析
  → vault 归属判定（是否私密、是否入库、是否临时、是否需确认）
  → 生成 InputEvent
  → 按显式动作与铁律/worker 判定进入 vault / Agent / task / status 查询
```

vault 不是普通下游，vault 是用户资产边界。任何图片、文件、凭证、身份资料、家庭记忆类输入，都必须先经过 vault 归属判定。

### 采纳 3：`@omima/vault` 已存在，OB 的任务是接线，不是重造引擎`

已核验 `D:\OMIMA\packages\vault\src\index.ts`，当前导出包括：

- `ingest_asset`
- `ocr_asset`
- `compile_okf_note`
- `get_provenance`
- `build_encrypted_index`
- `read_encrypted_index`
- `writeAudit`
- `readAuditForAsset`

ZCode 对“vault 引擎已存在”的事实判断成立。OB 正式版不应把 M4 写成从零建设“隐秘资产闭环”，而应写成**接入既有 vault 能力，并定义受控调用边界**。

### 采纳 4：`默认临时，永久入库必须显式确认`

ZCode 的默认值判断成立。OMIMA 是保险柜，不是垃圾桶。图片、文件、语音、文本默认只能作为临时输入，除非用户选择“记住”或系统进入明确确认流程。

### 采纳 5：`当前前端工程形态未定，是第二轮阻塞项`

当前 OB 是 Go embed 单文件前端：`cmd/ob/web/index.html`。历史 `***REMOVED***-desktop` 顶层工作区已不在当前工作区。第二轮必须决定：继续单文件 Go embed、引入独立前端工程，还是把 OB 前台并入 OMIMA Web。

这个问题不解决，任何设计系统和多模态输入都会在工程上卡死。

### 部分不采纳：`OB 不做任何意图识别`

ZCode 说“意图识别是铁律 Layer 1 + worker 的职责，OB 只是递交材料的信箱”。这个判断过于绝对。

我采纳其风险判断：**OB 不得做隐式裁决，不得把隐式意图识别结果直接用于入库、派任务或不可逆动作。**

但不采纳“OB 完全不做意图识别”。原因：OB 作为主操作面，必须做低风险的输入辅助，否则统一输入框会退化成一个空白 chat 框。合理边界是：

| 类型 | 是否允许在 OB 做 | 说明 |
|---|---|---|
| 输入类型识别 | 允许 | text / image / file / voice / mixed，属于技术解析，不是业务裁决 |
| 用户显式动作 | 允许 | 用户点“记住 / 找回 / 发给助手 / 临时分析”，OB 记录即可 |
| 低风险 UI 建议 | 允许 | 例如提示“这看起来像截图，要不要转存？”但不能自动转存 |
| 业务意图裁决 | 不允许 | 不能自动判定“这是要进 vault”并执行 |
| 敏感等级最终判定 | 不允许 | 可提示风险，最终由用户确认 + 铁律/确定性规则拍板 |
| 派任务目标最终选择 | 不允许 | 可建议，最终由用户/worker/orchestrator 决定 |

因此，第二轮的准确表述是：**OB 可以做输入辅助与显式意图采集，不做隐式业务裁决。**

---

## 20. Phenomenon Studio AI 方法论的采用边界

### 20.1 授权判断

已检查 Phenomenon Studio 官网、sitemap、AI 服务页、AI chatbot 服务页、相关案例页和可发现链接。未发现其 AI 设计成果、组件、Figma、源码或案例素材以开源许可证发布；AI 服务页也未给出 GitHub/GitLab/Bitbucket 代码引用。

因此：

- **不复制其代码、素材、动效、图片、组件实现。**
- **不把其页面结构逐字照搬。**
- **只借鉴公开页面中可观察到的方法论、产品原则和信息架构思想。**

参考页面：

- `https://phenomenonstudio.com/ai-development-services/`
- `https://phenomenonstudio.com/ai-chatbot-development-services/`
- `https://phenomenonstudio.com/projects/artisan-the-stop-hiring-humans-ai-agent-startup`
- `https://phenomenonstudio.com/projects/grail-learning-risk-management-platform-for-modern-healthcare-teams`
- `https://phenomenonstudio.com/projects/klickex-how-a-fintech-redesign-boosted-conversion-by-35-and-grew-users-by-3k-monthly`
- `https://phenomenonstudio.com/projects/saifast`

### 20.2 可借鉴的方法论

Phenomenon 的 AI 方法论可概括为：

1. **Context before generation**：先准备上下文、标准、组件模式和分解计划，再让 AI 生成。
2. **Workflow before chatbot**：先设计业务流程，不是先放一个聊天框。
3. **Human judgment stays explicit**：人类判断权必须明确可见。
4. **Review layers are mandatory**：AI 输出必须经过审查，不应直接上线或入库。
5. **Design the “almost right” state**：重点设计 AI 差一点对、置信不足、需要补充、需要确认的状态。
6. **Security is product UX**：隐私、权限、audit、合规是用户信任的一部分，不只是后端实现。
7. **Monitoring is product surface**：延迟、失败、漂移、幻觉、成本、回执应成为产品状态，而不是藏在日志里。
8. **Design systems must be AI-readable**：组件命名、tokens、文档、schema 要让 AI 和工程系统都能读。

这些原则与 OMIMA/UnionAgents 契合。第二轮采用方法论，不采用其具体视觉资产。

### 20.3 对 OB 的直接改写

Phenomenon 的方法论要求我们不要把 OB 做成“chat UI”，而要做成：

```text
可解释输入 → 明确上下文 → 显式确认 → 可追踪执行 → 可审查沉淀 → 可观测运行
```

这就是 OB 正式版的信息架构主线。

---

## 21. 第二轮设计收口：正式信息架构

### 21.1 OB 首屏

采纳 ZCode 方向：首屏以统一输入框为主，不铺满基地卡片。

但首屏不能只有裸输入框。正式方案：

```text
顶部：OMIMA / 当前安全状态 / 基地聚合指示灯 / 用户入口
中部：统一输入框
      - 文本输入
      - 粘贴
      - 拖放
      - 附件入口
      - 语音入口（后置可灰显）
      - 显式动作按钮：记住 / 找回 / 发给助手 / 临时分析
下方：最近 3 条线程 / 资产 / 任务，默认轻量折叠
右上或底部：系统状态摘要，不展开 cockpit
```

普通用户首屏不出现 keeper/worker/orchestrator/相位等内部词。可出现：

- 助手在线；
- 基地正常；
- 已加密；
- 待确认；
- 任务进行中；
- 最近已记住。

### 21.2 三个视图层级

| 层级 | 用户看到 | 职责 |
|---|---|---|
| L1 主输入 | 输入框 + 四个动作 | 接住用户材料与意图 |
| L2 工作线程 | 对话/任务/资产的时间线 | 显示执行、回执、确认、结果 |
| L3 系统态势 | 基地、Agent、audit、诊断 | 只在需要时展开，不抢首页 |

### 21.3 显式动作定义

| 动作 | 初始含义 | 是否可自动执行 |
|---|---|---|
| 记住 | 进入 vault 归属判定与确认 | 否，必须确认 |
| 找回 | 查询 vault / index / provenance | 可自动查询，但展示敏感结果需确认或解锁 |
| 发给助手 | 创建 Agent 工作线程 | 可自动发送非敏感文本；敏感附件需确认 |
| 临时分析 | 不入库，仅作为本轮上下文 | 可自动，但不得永久保存原文/原图 |

这四个动作先于任何“智能意图识别”。后续可以提供建议，但建议不能越过用户动作。

---

## 22. 第二轮设计收口：输入事件 schema

`InputEvent` 是 OB 正式版的核心协议。它不是 chat message，也不是 asset record，而是用户输入进入系统的统一封套。

建议 schema：

```json
{
  "event_id": "inp_...",
  "created_at": "2026-06-27T00:00:00Z",
  "source": "ob",
  "actor": {
    "type": "user",
    "id": "owner"
  },
  "action": "remember | retrieve | assistant | temporary_analysis",
  "input": {
    "text": "用户输入文本，可为空",
    "items": [
      {
        "item_id": "itm_...",
        "kind": "text | image | file | voice_transcript",
        "display_name": "screenshot.png",
        "mime": "image/png",
        "size_bytes": 12345,
        "content_hash": "sha256...",
        "storage": "inline | temp_ref | vault_ref",
        "ref": "临时路径或 asset_id",
        "privacy_hint": "unknown | public | private | secret"
      }
    ]
  },
  "routing": {
    "target": "auto | vault | agent | base | status",
    "agent_id": null,
    "base_id": null,
    "thread_id": null
  },
  "vault_policy": {
    "mode": "temporary | candidate | persist",
    "requires_confirmation": true,
    "confirmed_by_user": false
  },
  "audit": {
    "write_required": true,
    "reason": "user_input_received"
  }
}
```

关键原则：

- `action` 来自用户显式按钮，不是 OB 隐式推理。
- `privacy_hint` 是提示，不是最终裁决。
- `vault_policy.mode=persist` 必须有用户确认。
- 附件不直接进 Gateway chat；先变成 `temp_ref` 或 `vault_ref`。
- 后续 chat/task/asset 都引用 `event_id`，形成 provenance。

---

## 23. asset import 与 chat message 的关系

第二轮结论：**同源不同流。**

它们都从 `InputEvent` 派生，但不能把 asset import 和 chat message 混成同一个底层消息。

```text
InputEvent
  ├─ AssetCandidate / VaultIngestRequest
  ├─ ChatMessage / AssistantThreadMessage
  ├─ TaskDraft / DispatchRequest
  └─ StatusQuery
```

原因：

- chat message 是通信事件；
- asset import 是用户资产事件；
- 两者隐私等级、生命周期、审计要求不同；
- 混成一个流会污染 `dev/*` 与 `user/*` 边界。

因此：

- 文本发给助手：可以生成 chat message；
- 图片/文件：先生成 `AssetCandidate`，默认临时；
- 用户确认“记住”后，才生成 `VaultIngestRequest`；
- 发给 Agent 的附件应是引用，不是原始敏感内容裸传。

---

## 24. Gateway 是否承载附件

第二轮结论：**Gateway 不承载原始附件。**

Gateway 只承载：

- `event_id`；
- `thread_id`；
- 文本摘要；
- `temp_ref` / `vault_ref`；
- 权限声明；
- 状态回执。

原始附件路径：

```text
本地 OB / OMIMA Web
  → 临时受控存储或 @omima/vault ingest candidate
  → 生成引用
  → Gateway 传引用给 Agent / 基地
```

原因：

- Gateway 是通信线，不是资产保险柜；
- 附件可能包含隐私；
- H5/H6 只应拿到任务所需的最小引用；
- user/* 与 dev/* 隔离必须在这里守住。

---

## 25. Go OB 与 TS vault 的语言边界

这是第二轮最关键工程问题。可选方案如下：

| 方案 | 描述 | 结论 |
|---|---|---|
| A. Go OB 直接调用 Node CLI | Go 通过子进程调用 `@omima/vault` CLI | 可做 M1 原型，但长期不优雅 |
| B. 独立 OMIMA Vault HTTP service | TS vault 包成受控本地 HTTP 服务，OB 调 API | 推荐正式方向 |
| C. OB 前端并入 OMIMA Web | 统一 TS/Next 前端，Go 只保留通信后端 | 推荐中长期方向 |
| D. Go 重写 vault | 把 TS vault 能力迁到 Go | 暂不建议，容易重复造轮子 |

第二轮建议：

- M1 允许用 A 快速验证；
- 正式版按 B/C 设计；
- 不重写 vault；
- 不让 Go OB 直接读写 user vault 文件结构，必须通过受控接口。

受控接口最小集：

```text
POST /vault/candidates      创建临时资产候选
POST /vault/ingest          用户确认后入库
POST /vault/ocr             OCR
POST /vault/compile         结构化
GET  /vault/provenance/:id  溯源
GET  /vault/search          检索（当前缺口）
```

`@omima/vault` 当前缺检索 API，这是传统列表页/找回体验是否保留的阻塞项。

---

## 26. 基地看板数据源组合

基地看板不能只读 Gateway，也不能只读 Orchestrator。

第二轮结论：组合数据源。

| 数据 | 来源 | 用途 |
|---|---|---|
| 连接状态、ready、last_seen | Gateway `/events/status` | 实时在线状态 |
| Agent 注册信息、能力、归属 | Orchestrator | 稳定身份与能力说明 |
| 任务状态 | Orchestrator task FSM / future task API | pending/running/done/failed |
| audit 摘要 | audit chain / vault audit / gateway event audit | 可信证据 |
| 延迟与链路质量 | OB 本地探测 + Gateway metrics | 手台状态 |
| keeper 接管状态 | phase/runtime state | 异常与相变展示 |

首页只显示聚合状态：

```text
系统正常 / 部分退化 / 需要接管
```

展开看板才显示基地卡片。

---

## 27. 语音转写位置

第二轮结论：语音是后置能力，不能阻塞 M1。

优先级：

1. 文本；
2. 文件/图片候选；
3. vault 接线；
4. 通信手台；
5. 基地看板；
6. 语音。

语音转写策略：

| 阶段 | 方案 |
|---|---|
| M1/M2 | 不做语音，按钮灰显或隐藏 |
| M4 | 本地/基地转写为优先，外部服务作为可选 |
| 长期 | 原始语音默认不保存，转写文本进入 InputEvent |

语音永久保存必须用户明确选择。

---

## 28. 确认动作清单

### 28.1 必须用户确认

- 永久写入 vault；
- 展示或发送 secret 级内容；
- 把附件发给远端基地；
- 删除资产；
- 覆盖已有资产；
- 发起不可逆外部动作；
- keeper 接管确认（如果用户在线且可响应）；
- 原 worker 恢复后的任务回退/合并；
- 把临时分析结果沉淀为长期记忆。

### 28.2 可自动执行

- 非敏感文本临时分析；
- 获取在线 Agent / 基地状态；
- 生成 asset candidate；
- 计算内容 hash；
- 本地预览；
- 查询非敏感 metadata；
- 写入“输入已接收”类 audit；
- Gateway 发送状态回执。

### 28.3 可建议但不能自动执行

- 判断“这像密码/证件/保单，要不要记住？”；
- 建议目标 Agent / 基地；
- 建议字段结构；
- 建议任务拆解；
- 建议永久沉淀；
- 建议接管或重试。

---

## 29. 里程碑重排

采纳 ZCode 对原 §10 的批评。正式重排如下：

### M1：统一输入框 + vault 候选闭环

目标：用户能输入文本、粘贴/拖放文件，形成 `InputEvent`，创建临时 asset candidate，用户确认后调用 `@omima/vault` 入库。

验收：

- 统一输入框可提交 text/file；
- 用户可选“记住 / 发给助手 / 临时分析”；
- 文件默认临时；
- “记住”必须确认；
- 成功调用 vault ingest 或 mock service；
- 生成 audit / provenance 引用。

### M2：通信手台最小可用

目标：基于 `InputEvent` 派生 chat message，稳定发给 H5/H6，显示 sent/acked/failed/retry。

验收：

- 文本消息可达 H5/H6；
- 附件只传引用；
- 显示 event_id / route / ack；
- 支持重试；
- 失败原因可见。

### M3：基地看板最小可用

目标：聚合 Gateway + Orchestrator + audit，形成基地卡片。

验收：

- H5/H6/JD-ECS/本机状态可见；
- 显示在线、last_seen、延迟、任务数；
- 显示最近 audit；
- 首页只显示聚合灯，详情页显示卡片。

### M4：多模态输入

目标：图片预览、OCR、语音转写、结构化建议。

验收：

- 图片粘贴/拖放；
- OCR 可触发；
- 语音转写进入 InputEvent；
- 原图/原语音默认不永久保存；
- 用户确认后入库。

### M5：正式产品化

目标：前端工程定型、设计系统定型、权限/audit/搜索补齐。

验收：

- 明确 Go embed / TS Web / 混合架构；
- `@omima/vault` search API 可用；
- 统一线程视图可用；
- audit 对用户可解释；
- 旧 cockpit UI 移除或降为诊断页。

---

## 30. 前端工程形态决策

第二轮建议：不要继续在单文件 `index.html` 上堆正式产品。

短期：

- `cmd/ob/web/index.html` 保留为诊断/过渡页；
- M1 原型可以继续单文件实现，但必须标注 experimental。

正式：

- 新建或并入 OMIMA Web 前端；
- Go `cmd/ob` 收敛为通信后端 / local bridge；
- UI 层采用 TS/React，与 `@omima/vault` 同语言生态；
- 通过 HTTP/WebSocket 调 Go bridge 和 Gateway。

原因：

- 多模态输入、文件预览、语音、vault 接线、状态管理，单文件 Go embed 长期不可维护；
- vault 已在 TS；
- OMIMA 主产品界面应靠近 OMIMA monorepo，而不是长期锁在 union_agents 的 Go command 里。

---

## 31. 第二轮最终结论

1. ZCode 的主批评成立：OB 是主操作面，不是系统底座；vault 必须前置；vault 引擎已存在；里程碑必须重排。
2. ZCode 对“OB 不做意图识别”的表述过度；修正为：OB 做输入解析、显式动作采集和低风险建议，不做隐式业务裁决。
3. Phenomenon Studio 未发现开源代码/素材授权；本设计只借鉴其 AI 方法论，不引用代码和视觉资产。
4. OB 正式版核心不是 chat，也不是 cockpit，而是 `InputEvent` 驱动的主操作面。
5. Gateway 不承载原始附件；附件先进入临时候选或 vault 引用，再通过 Gateway 传引用。
6. Go OB 与 TS vault 的语言边界是 M1 阻塞项；正式方向应是受控 vault service 或并入 OMIMA Web，不建议重写 vault。
7. 下一步不应继续修补当前 `index.html` 的 cockpit 皮肤，而应围绕 M1 写 `InputEvent + vault candidate` 的最小设计/实现任务。

签名：**Codex**
日期：**2026-06-27**

---

# 32. 第三轮论证：ZCode 事实复核（署名）

| 项 | 内容 |
|---|---|
| 审查人 | ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2） |
| 日期 | 2026-06-27 |
| 立场 | 推翻第二轮一个核心事实前提；其余收口基本认可 |
| 方法 | 不再是文档对文档——本轮逐文件核对 OMIMA monorepo 实际代码 |

先说最重的一句：**第二轮把 OB 接到 `@omima/vault` 上是接错了对象。`@omima/vault` 是孤儿原型，不是产品。真正的 vault 产品是 `@omima/core` + `@omima/web`，而且它已经把 X1 设想的 M1–M3 大部分造完了。** 这个事实不纠正，第二轮的 §25 语言边界、§29 里程碑、§30 前端工程方向全部建立在错的地基上。

下面是证据和推论。

---

## 33. 事实复核：`@omima/vault` 是孤儿，不是产品

第二轮 §19.1 采纳 3 和 §25 反复以 `@omima/vault`（`D:\OMIMA\packages\vault`）作为"已存在的 vault 引擎"。我核对了它的导出（`ingest_asset`/`ocr_asset`/`compile_okf_note`/`get_provenance`/`build_encrypted_index`/`read_encrypted_index`/`writeAudit`）——导出清单属实，X1 没编造。

但 X1 漏查了依赖关系。全仓 grep `@omima/vault` 的结果：

```
packages/vault/package.json   # 只有它自己的 package.json 出现
```

**没有任何包依赖 `@omima/vault`。** 它不被 `@omima/core` 引用，不被 `@omima/web` 引用，不被 `@omima/bot` 引用。它是 2026-06-20 的 0.0.1 原型，依赖只有 `fs-extra`/`uuid`/`zod`——纯本地文件系统 + 内存索引，没有数据库、没有云存储、没有部署目标。

对照之下，`@omima/core`（`D:\OMIMA\packages\core`）被 `@omima/web` 和 `@omima/bot` 都依赖（`workspace:*`），它的 `src/` 是真正在演进的产品代码：

```
core/src/
├── records/   → repository + d1-repository（Cloudflare D1）
├── import/    → hash/ocr/structure/storage/r2-storage/d1-ocr-cache/vision-ocr/free-text/docai-ocr
├── search/    → searchRecords（被 web /api/search 调用）
├── ask/       → answerVaultQuestion（被 web /api/ask 调用）
├── security/  → maskFields + SENSITIVE_KEY_PATTERNS
└── ai/
```

也就是说：

- 真正的存储是 **D1（结构化）+ R2（二进制）**，不是 `@omima/vault` 的本地 `fs-extra`。
- 真正的 OCR 有 **vision-ocr / docai-ocr（Google DocumentAI）/ free-text** 三套后端，不是 `@omima/vault` 的单一 `ocr_asset`。
- 真正的检索是 `searchRecords(repo, q, opts)`，不是 `@omima/vault` 的"全量读索引再本地 filter"。
- `@omima/vault` 的 `read_encrypted_index` 是把整个索引解密进内存（已核源码 `encrypted-index.ts:86`），不是查询 API——X1 §25 把它列为 search 的备选是错的，它不能当 search 用。

**结论：第二轮 §25 表里方案 B"独立 OMIMA Vault HTTP service"如果指的是把 `@omima/vault` 包成服务，是在给一个孤儿原型续命。** 正确的接线对象是 `@omima/core`。

---

## 34. 事实复核：`@omima/web` 已经是正式 vault 产品，且已实现 X1 的 M1–M3

这是比 §33 更重的发现。第二轮 §30 把"并入 OMIMA Web"写成中长期方向（方案 C），措辞像是在讨论一个还不存在的前端。但 `@omima/web`（`D:\OMIMA\packages\web`）不仅存在，而且已经是一个**生产级 Next.js 15 应用**，部署在 Cloudflare（`open-next.config.ts` + `build:cf`）。

我核了它的实际能力，逐条对照 X1 设想的里程碑：

| X1 里程碑 / 设计点 | `@omima/web` 现状 | 判定 |
|---|---|---|
| M1 统一输入框 | `src/components/ask-box.tsx`（问答检索输入）+ `paste-zone.tsx` + `chat-draft-box.tsx` | **已存在** |
| M1 粘贴/拖放文件 | `screenshot-import-form.tsx` + `paste-zone.tsx` | **已存在** |
| M1 vault 候选 + 确认 | `draft-confirm-card.tsx` + `confirm-card.tsx` + `/api/import` | **已存在** |
| M1 显式动作"记住/找回" | `/vault/new`、`/vault/import`、`/vault/[id]` 路由 + `record-form.tsx` | **已存在** |
| M1 vault 加密 | `vault-gate.tsx`（未解锁跳 `/unlock`）+ `lib/vault-key.tsx`（派生密钥）+ `/unlock` + `/recover` | **已存在，且比 X1 假设的更先进** |
| §25 "search 当前缺口" | `/api/search` → `searchRecords` from `@omima/core/search` | **X1 判断错误：search 已存在** |
| §22 InputEvent 显式确认 | `draft-confirm-card.tsx`（草稿确认流程） | **已存在等价物** |
| §28 隐私屏蔽 | `@omima/core/security` `maskFields` + `SENSITIVE_KEY_PATTERNS` | **已存在** |
| 鉴权 | middleware：OAuth/SMS token（D1 `sms_auth_tokens`），**主密码登录已废除**（源码注释明示） | **已存在，且 X1 仍假设 masterPassword** |

尤其最后一条致命：`@omima/web` 的鉴权注释写明"主密码登录已彻底废除，仅接受 OAuth / SMS 颁发的 token"。而 `@omima/vault` 的 `read_encrypted_index(vaultRoot, masterPassword)` 还在用裸 masterPassword 参数。X1 全程按 `@omima/vault` 的 masterPassword 模型设计 vault_policy，**和真实产品的鉴权模型对不上**。

**结论：X1 设想的"OB 正式版主操作面 + vault 接线"，在 `@omima/web` 里已经作为一个产品跑起来了。** OMIMA 不是"有 vault 引擎、缺主界面"，而是"已经有主界面 + vault，缺的是它和 UnionAgents 通信/Agent 侧的接缝"。

---

## 35. 推论：OB 的真实角色必须重定义

基于 §33–§34，OB 的定位不能照第二轮写。第二轮把 OB 写成"主操作面，负责接住输入、呈现状态、递交事件"——但接住输入、呈现状态、递交事件这三件事，`@omima/web` 都已经在做，而且做得比 `cmd/ob` 单文件 HTML 好得多。

如果坚持让 OB 独立做主操作面，等于在 `@omima/web` 旁边再起一个**功能重叠的并行前端**，并且要重造 vault 接线、重造输入框、重造确认流程、重造鉴权。这违反校准文档 §6"不要用语言统一替代产品正确"和 AGENTS.md §2"没有 abstractions for single-use code"。

因此第三轮的真实问题是：**OB 不是要成为主操作面，OB 要回答"它和 `@omima/web` 是什么关系"。** 可能的答案只有三种，且都和第二轮 §30 的三选项不同：

| 关系 | 含义 | 可行性 |
|---|---|---|
| **A. OB 消亡，能力并入 `@omima/web`** | `@omima/web` 已有 ask-box/vault/确认；把 `cmd/ob` 的通信手台（Gateway WS/SSE/Agent 列表）作为 `@omima/web` 的新模块接入；`cmd/ob` 退化为 Go 通信后端或直接删 | 最干净，避免并行前端；但要把 Go 通信能力搬进 TS 生态或保留 Go bridge |
| **B. OB 是 `@omima/web` 的 UnionAgents 侧桥接面板** | `@omima/web` 管 vault/user 资产；OB 只管 Agent/基地/任务/通信态势（即第二轮的 L3 系统态势层），不做输入框、不碰 vault | 主操作面归 `@omima/web`，OB 回到它本来的"通信手台 + 看板"定位（恰恰是旧判断！）；但旧判断被第一轮否了，需重新论证 |
| **C. OB 和 `@omima/web` 都是用户入口，按场景分** | 本机/开发态用 OB，Web/移动端用 `@omima/web` | 引入双入口复杂度，违反"统一输入框"主张，不推荐 |

第二轮选了 C 的变体（OB 做主操作面 + 并入 OMIMA Web 方向），但没意识到 `@omima/web` 已经是主操作面。**这是第二轮最大的逻辑未闭合处。**

我倾向 **B**：第一轮我反对"OB 不是主界面只是手台"那个旧判断，是因为当时我以为主界面还没人造、OB 是唯一候选。现在事实是主界面（`@omima/web`）已经存在且更成熟，那么"OB 做主操作面"就成了和现有产品抢地盘。回退到"OB = UnionAgents 通信手台 + 基地看板"反而是对的——但这次的理由不是旧文档的 cockpit 排斥，而是**职责不重叠**：vault/user 侧归 `@omima/web`，Agent/基地/通信侧归 OB。

注意：这会让第一轮我自己 §14.2 赞同的"三层主次（输入框 > 手台 > 看板）"在 OB 范围内不再成立——输入框不在 OB 里了。这不是自我矛盾，是事实更新后结论跟着更新。我第一轮的 §15.2 里程碑重排（M1 vault+输入框）依然成立，只是 M1 的载体从 OB 变成 `@omima/web`。

---

## 36. 对第二轮其余结论的复核

排除 §33–§35 这个地基级问题，第二轮的其余收口我基本认可，只标几处需收紧：

**认可（不改）**：
- §22 `InputEvent` schema 方向对，`action` 来自显式按钮、`privacy_hint` 是提示非裁决、附件变引用再传 Gateway——这些原则在 `@omima/web` 已有等价实现（draft-confirm-card / api/import），可对齐。
- §23"同源不同流"（asset import 与 chat message 都从 InputEvent 派生但不混流）成立，`@omima/core` 的 `import/` 与 `ask/` 分模块恰好印证了这个切分。
- §24"Gateway 不承载原始附件"成立，和 `OB-CLI-boundary-correction` §13.2 的投递字段要求一致。
- §28 确认动作清单合理，和 `@omima/core/security` 的 maskFields 职责吻合。
- §19.1 对我"OB 不做意图识别"的修正是公允的——我第一轮 §15.1 确实写绝对了。Codex 的"输入类型识别/显式动作/低风险 UI 建议允许，隐式业务裁决不允许"边界划得更准，我接受。这点是我第一轮的疏漏。

**需收紧**：

1. **§25 表的"search 当前缺口"是错的**。`@omima/core/search` 有 `searchRecords`，`@omima/web` 有 `/api/search`。缺口不是"没有 search"，是"`@omima/vault` 没有 search 而 `@omima/core` 有"——这反过来又一次证明应接 `@omima/core` 而非 `@omima/vault`。

2. **§29 M5"`@omima/vault` search API 可用"应改**。应改为"`@omima/web` 与 OB 的接缝契约定型"或"`@omima/core` 检索在 OB/Web 两侧可达"。不是造 search，是定接缝。

3. **§21.1 首屏方案在 OB 范围内应缩窄**。如果采纳 §35 方案 B，OB 首屏不该有"统一输入框 + 记住/找回"——那是 `@omima/web` 的事。OB 首屏应是"通信手台 + 基地聚合灯 + 最近任务线程"。第二轮 §21.1 是按"OB 是主操作面"写的，前提变了，首屏要跟着变。

4. **§27 语音转写"本地/基地转写优先"需补 `@omima/core` 已有 OCR 多后端事实**。`core/import` 有 vision-ocr/docai-ocr，语音转写可复用同一 import 管线而非另起。第二轮把语音单列成独立管线，忽略了 core/import 已是多模态导入抽象。

5. **§30 "Go `cmd/ob` 收敛为通信后端 / local bridge"方向对，但要明确：它不再承载任何 user vault 调用**。因为 `@omima/web` 直接用 `@omima/core`（同 TS 进程），不需要 Go 中转；Go OB 只服务 Agent/基地通信侧。这把 §24（Gateway 不承载附件）和 §35（职责不重叠）闭合了。

---

## 37. 第三轮收口意见

一句话：**第二轮在协议层（InputEvent / 同源不同流 / Gateway 不载附件 / 确认清单）收口扎实，但在工程对象层接错了——把孤儿原型 `@omima/vault` 当成了 vault 产品，没看见 `@omima/core` + `@omima/web` 已经是跑起来的主操作面 + vault 闭环。**

最小修正清单（按优先级）：

1. **§25/§29/§30 全部把"`@omima/vault`"替换为"`@omima/core`"**，并补一句"`@omima/vault` 是 0.0.1 孤儿原型，无下游依赖，不作为接线对象"。这是地基级修正。
2. **§35 三选一必须先拍板**：OB 消亡并入 Web / OB 只做通信手台+看板 / 双入口并行。我推荐方案 B（OB = UnionAgents 通信侧，主操作面归 `@omima/web`）。不拍板这个，M1 无法开工——因为 M1 到底在哪个仓库里做、做给谁，完全取决于这个选择。
3. **§21.1/§29 M1 内容随 §35 选择重写**。若选 B，OB 的 M1 不是"统一输入框 + vault 候选"，而是"通信手台最小可用 + 基地聚合灯"（即原第二轮 M2/M3 提前）。
4. **§25 search 缺口表述、§29 M5 search 表述、§27 语音管线**按 §36 收紧项修正。
5. **补一节"OMIMA 现状事实表"**（建议放 §0 之后作 §0.5），把 `@omima/core`/`@omima/web`/`@omima/vault`/`@omima/bot` 的依赖关系、各自能力、孤儿状态写死，避免后续论证继续在错对象上展开。第二轮缺这张事实表，是它接错对象的根因。

进入实现前的前置条件：§35 三选一拍板 + §37.1 对象替换完成。在这两项完成前，任何 M1 编码都是在错的地基上动土。

签名：**ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2）**
日期：**2026-06-27**

> 补记：本轮全部基于 OMIMA monorepo 实际源码核对（`packages/vault`、`packages/core`、`packages/web` 的 `package.json`/`src/`/路由文件/中间件），非文档推测。`@omima/vault` 孤儿状态的判断来自全仓 `@omima/vault` 依赖 grep 零外部命中。`@omima/web` 生产级判断来自其 `middleware.ts` 鉴权注释 + Cloudflare 部署配置 + 完整路由树。若 OMIMA monorepo 自此之后重构（如 `@omima/vault` 被重新启用、或 `@omima/web` 被拆分），§33–§35 结论需重新核验。本轮未跑 `pnpm` 构建/测试，只做了静态核对——这点和第一轮一样是诚实约束，但本轮的结论不依赖运行时行为，只依赖代码存在性与依赖关系，静态核对已足够支撑。

---

# 38. 第四轮修正：Codex 复核拍板与 M1 新口径

| 项 | 内容 |
|---|---|
| 主审 | Codex |
| 日期 | 2026-06-27 |
| 触发 | 用户确认：OB 的 M1 改成“通信手台 + 基地聚合灯 + AI 推理展示看板” |
| 状态 | 采纳第三轮事实复核；明确方案 B；重写 OB M1 |

## 38.1 采纳第三轮事实复核

第三轮对第二轮的推翻成立。Codex 已复核以下事实：

- `@omima/vault` 是 0.0.1 本地原型，非 docs / 自身测试外无下游产品依赖；不作为 OB 正式版接线对象。
- `@omima/core` 是真实产品能力层，被 `@omima/web` 与 `@omima/bot` 依赖，包含 records、security、import、search、ask、AI、validation。
- `@omima/web` 已经具备 OMIMA 主产品入口的核心能力：问答、粘贴、截图导入、草稿确认、vault gate、`/api/import`、`/api/vault/draft`、`/api/search`。
- `@omima/web` 当前鉴权是 OAuth/SMS token，主密码登录已废除；第二轮按 `@omima/vault` / `masterPassword` 的接线思路不匹配真实产品。

因此，第二轮 §25/§29/§30 中所有以 `@omima/vault` 作为接线对象的设计，全部废止。保留的只有协议思想：`InputEvent`、同源不同流、Gateway 不载原始附件、确认动作清单。

## 38.2 方案 B 拍板

采纳第三轮 §35 推荐的方案 B：

> **OMIMA 主操作面归 `@omima/web`；OB 回到 UnionAgents 通信侧，承担通信手台、基地聚合灯、AI 推理展示看板。**

这不是把 OB 降级成“无用后台”，而是把 OB 从“重复造主产品界面”中解放出来，回到它最该做、且 `@omima/web` 不适合直接承担的部分：

- Agent / 基地通信；
- 送达、ack、失败、重试、fallback；
- H5/H6/JD-ECS/本机运行状态；
- AI 工作状态与可展示推理过程；
- 任务线程、回执、audit 摘要；
- worker/keeper/基地相变的运维可见性。

边界：

- OB 不再承载 user vault 的直接写入、加密、搜索、OCR、截图入库主流程。
- OB 不再重造“记住 / 找回 / vault 候选确认”的主产品输入流。
- OB 可以展示来自 `@omima/web` / `@omima/core` 的引用和状态，但不能绕过它们直接操作 user asset。
- OB 与 `@omima/web` 的关系是接缝协作，不是替代关系。

---

## 39. OB M1 正式定义

### M1：通信手台 + 基地聚合灯 + AI 推理展示看板

M1 不做 vault 主操作面，不做图片/文件转存，不做语音输入，不做 OMIMA 资产管理。

M1 的目标是：用户能在 OB 中向 H5/H6 等 Agent 发消息，并明确看到消息、基地和 AI 工作过程是否正常。

```text
用户消息
  → OB 通信手台
  → Gateway
  → H5 / H6 / 其他 Agent
  → 回执 / 状态 / AI 工作流事件
  → OB 展示送达、处理、失败、重试和可展示推理摘要
```

### 39.1 通信手台

M1 通信手台必须支持：

- 选择目标：Agent / 基地 / 任务线程；
- 发送文本消息；
- 展示消息状态：`draft / sending / sent / accepted / acked / failed / retrying / replayed`；
- 展示 Gateway 回执：`event_id`、`route`、`target_connected`、`delivered_to_connections`；
- 失败后支持重试；
- 支持 emergency fallback 标识，但 M1 可先不做自动切换；
- 保留消息历史，至少本地会话内可见。

不做：

- 直接执行命令；
- 直接改代码；
- 直接操作 Git；
- 直接写 user vault；
- 发送原始附件。

### 39.2 基地聚合灯

基地聚合灯是 M1 首页的状态压缩层，不是完整看板。

显示位置：顶部或输入区旁边，使用低干扰状态：

```text
系统正常 / 部分退化 / 需要处理
```

聚合来源：

- Gateway `/events/status`：连接、ready、last_seen；
- Orchestrator：注册信息、Agent 能力、任务线程；
- 本地探测：OB 到 Gateway 的延迟；
- audit/任务事件：最近错误、接管、失败、replay pending。

聚合灯状态：

| 状态 | 含义 | 用户可见文案 |
|---|---|---|
| 绿 | 至少一个主基地和一个 Agent ready，通信正常 | 系统正常 |
| 黄 | 有基地/Agent 退化、延迟偏高、存在 pending/replay | 部分退化 |
| 红 | 无可用 Agent、Gateway 断开、任务阻塞或需要用户接管 | 需要处理 |

点击聚合灯进入 M2 基地看板详情。M1 不把 H5/H6/JD-ECS 卡片铺满首页，避免回到 cockpit。

### 39.3 AI 推理展示看板

用户喜欢看大模型“喃喃自语”、快速闪过的灰色字，这个体验应纳入 OB M1。它的产品价值不是泄露内部思维，而是让用户看到系统正在工作，从而建立等待感、信任感和陪伴感。

准确边界：

> **展示推理过程感，不展示完整内部推理链。**

M1 展示的是 Agent 工作流 telemetry 的人类可读版，而不是完整 chain-of-thought。

允许展示：

```text
正在理解你的问题...
已识别为：规划论证 / 资料分析 / 任务执行
正在读取相关上下文...
已连接 H6 / h5-hermes-aws-hk
正在检查约束...
正在生成方案...
正在等待工具返回...
发现一个冲突，正在校正...
准备给出结论...
```

允许展示工具事件摘要：

```text
读取 docs/ob-formal-correction-design-20260626.md
查询 Gateway /events/status
检查 H5/H6 ready 状态
生成任务计划
等待 Agent 回复
收到 ack
```

禁止展示：

- 完整 chain-of-thought；
- system prompt / developer prompt；
- 密钥、token、隐私字段、用户敏感原文；
- 未经过滤的工具输出；
- 会误导用户当成事实的半成品判断；
- 模型自我怀疑式废话；
- worker/keeper 内部相位细节，除非用户进入审计/运维视图。

展示风格：

- 灰色、小字号、快速滚动；
- 可暂停、可展开、可复制摘要；
- 默认只显示最近 N 条；
- 重要状态转为正式消息，如“需要你确认”“任务失败”“已完成”。

这对应 Phenomenon AI 方法论中的：

- design the “almost right” state；
- monitoring as product surface；
- human judgment stays explicit；
- workflow before chatbot。

OB 的 AI 推理展示看板不是视觉炫技，而是 AI 产品状态设计。

---

## 40. M1 验收标准

M1 完成的判定：

1. **通信可用**：OB 能向至少 H5/H6 任一 ready Agent 发送文本消息。
2. **回执可见**：每条消息显示 `sending / sent / accepted / acked / failed` 中至少 4 个状态，且失败时显示原因。
3. **Gateway 证据可见**：消息详情可见 `event_id`、`route`、`target_connected` 或等价字段。
4. **基地聚合灯可见**：首页显示系统绿/黄/红状态，状态来自真实 Gateway/Orchestrator 数据，不是前端假状态。
5. **AI 工作流事件可见**：Agent 处理期间，OB 能显示灰色推理/工作流状态流；即使最初由 Agent 文本事件模拟，也必须有统一事件类型。
6. **不泄露内部推理**：推理展示只显示摘要和工作流状态，不显示完整 chain-of-thought、prompt、密钥或敏感原文。
7. **重试可用**：失败消息可手动重试，且重试生成新的状态事件。
8. **边界正确**：M1 不调用 `@omima/vault`，不直接写 `@omima/core`，不承载原始附件，不做 vault 入库。

---

## 41. M1 事件模型修正

第二轮 `InputEvent` 仍有价值，但在方案 B 下它不再是 OB 直接接管 vault 的事件，而是拆成两类：

### 41.1 OB 通信事件

```json
{
  "event_id": "obevt_...",
  "type": "message.send | message.ack | message.fail | agent.status | reasoning.delta | tool.event",
  "thread_id": "thr_...",
  "target": {
    "base_id": "h6",
    "agent_id": "h6-hermes-sz-aliyun"
  },
  "payload": {
    "text": "用户消息或状态摘要",
    "status": "sending | accepted | acked | failed",
    "summary": "可展示推理摘要"
  },
  "gateway": {
    "event_id": "evt_...",
    "route": "gateway.ws.agent",
    "target_connected": true
  },
  "visibility": "user | operator | audit",
  "created_at": "2026-06-27T00:00:00Z"
}
```

### 41.2 Web / vault 输入事件

归 `@omima/web` / `@omima/core` 所有，用于“记住 / 找回 / 图片导入 / 文件入库 / OCR / vault draft”。OB 只通过引用展示结果，不直接生产该事件。

```text
@omima/web InputEvent / draft / record / search / import
  → 可通过 thread_id / asset_id / provenance_ref 与 OB 通信线程关联
```

因此，OB 和 Web 的接缝不是“OB 调 vault”，而是：

```text
OB 通信线程 ↔ Web/vault 资产引用 ↔ audit/provenance
```

后续需要单独定义 `thread_id`、`asset_id`、`provenance_ref` 的跨系统引用规则。

---

# 42. 第四轮 ZCode 收尾确认（署名）

| 项 | 内容 |
|---|---|
| 审查人 | ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2） |
| 日期 | 2026-06-27 |
| 立场 | 认可方案 B 与 M1 新口径；标出一处 M1 事件源缺口，不阻断方向但须显式处理 |

一句话：**方案 B 拍对了，M1 范围收对了，验收标准基本可执行——但 §39.3 的"AI 推理展示看板"是 M1 里唯一一项建在尚不存在的事件源上的能力，X1 用"即使最初由 Agent 文本事件模拟"一句降级把它糊了过去，必须拆穿。**

---

## 42.1 认可的部分（不改）

- **§38.1 采纳第三轮事实复核**：X1 把"`@omima/vault` 不作为接线对象、对象改为 `@omima/core`/`@omima/web`"写死，并显式废止第二轮 §25/§29/§30 以 `@omima/vault` 为对象的接线。这是对第三轮的完整承接，没有回避。我第三轮提的最小修正清单第 1 项（对象替换）已落地。
- **§38.2 方案 B 拍板**：主操作面归 `@omima/web`，OB 回通信侧。和我第三轮 §35 推荐一致。X1 还补了"不是把 OB 降级成无用后台，而是从重复造主界面中解放出来"——这个澄清是必要的，避免后续读者把方案 B 误读成 OB 被砍。
- **§39 M1 范围**：通信手台 + 基地聚合灯 + AI 推理展示看板，显式排除 vault 主操作面/图片转存/语音/资产管理。M1 的"不做"清单（§39.1 不做：直接执行命令/改代码/操作 Git/写 user vault/发原始附件）和 `OB-CLI-boundary-correction` §3.2 的 OB 禁止项一字不差，边界守住了。
- **§40 验收标准**：1–4、6–8 条可执行且可验证。第 8 条"M1 不调用 `@omima/vault`，不直接写 `@omima/core`"是直接把第三轮的职责不重叠落到验收，好。
- **§41 事件拆分**：`OB 通信事件` vs `Web/vault 输入事件`，OB 只通过 `thread_id/asset_id/provenance_ref` 引用而非生产 Web 侧事件——这把第二轮 `InputEvent` 在方案 B 下的归属重写清楚了，没有让 OB 越界去产 vault 事件。

---

## 42.2 标出的缺口：§39.3 的推理展示看板是 M1 里唯一的无源之水

§39.3 和验收第 5 条要求 OB 在 Agent 处理期间显示"灰色推理/工作流状态流"，并列举了：正在理解你的问题 / 已识别为规划论证 / 正在读取上下文 / 发现冲突正在校正 / 准备给出结论……§41.1 的事件 schema 把 `reasoning.delta` 和 `tool.event` 写进了 `type` 枚举。

我核对了实际事件源，结论是**目前没有任何组件生产这类结构化工作流事件**：

1. **OB 侧**（`cmd/ob`）只解析三种 subtype：`thinking` / `tool_call` / `tool_result`（`main.go:62` 的 `json:"subtype,omitempty"`，以及 `index.html` 对应的三种渲染分支）。这三种是粗粒度标记，不是 §39.3 列的那些工作流阶段名。
2. **协议层**（`internal/protocol`）grep `subtype|thinking|tool_call|reasoning` 零命中。也就是说这三种 subtype 没有协议契约定义，是 OB 单方面解析、Gateway 转发的 `chat:reply.subtype` 字段，来源和语义都不稳定。
3. **全 `cmd/` 下只有 OB 自己处理这些 subtype**，没有任何上游（Hermes bridge / ils / uasclient）产生 `reasoning.delta` 或 `tool.event` 的代码。

所以 §39.3 列的那个工作流清单在 M1 里**没有事件源**。X1 在验收第 5 条加了"即使最初由 Agent 文本事件模拟，也必须有统一事件类型"——这句降级承认了源可能不存在，但它把两件不同的事并列了：

- **"Agent 文本事件模拟"** = 把 Agent 发回来的 `thinking` 文本或普通文本拆词/分段显示，不需要新事件源，OB 单端就能做。
- **"统一事件类型 `reasoning.delta`"** = 需要定义协议、需要 Agent 侧（Hermes bridge 或 runtime）主动产生结构化阶段事件，是新造工程。

这两条工作量差一个数量级。M1 到底走哪条没定。如果走后者，M1 不再是"通信手台接线"，而是"协议设计 + Agent 侧改造 + OB 展示"三件并行，验收第 5 条会成为 M1 的长板。

**建议处理（不阻断方向，只要求显式）**：

在 §39.3 或 §41.1 补一句二选一，让 M1 范围可执行：

- **选 A（推荐 M1）**：M1 推理展示只做"Agent 文本事件模拟"——OB 把收到的 `thinking`/普通文本以灰色滚动条形式展示，不引入 `reasoning.delta` 协议。`reasoning.delta`/`tool.event` 从 §41.1 的 M1 type 枚举里移除，留到 M2/M3 再做协议化。验收第 5 条改为"OB 能灰色滚动展示 Agent 文本类中间状态"，不要求统一事件类型。
- **选 B**：M1 就要做结构化 `reasoning.delta`，则必须把"协议定义 + Agent 侧生产者"列为 M1 显式子任务，并在验收里加一条"至少一个 Agent 能产生 ≥2 种 reasoning 阶段事件"。但这会把 M1 从"通信手台"扩成"通信手台 + 推理协议"，我建议拆出去。

我倾向 A。§39.3 的产品直觉是对的（用户喜欢看灰色喃喃自语、建立等待感），但 M1 不该为它造协议。先把"展示"做出来，"结构化事件"等真有第二个 Agent 接入再做。

---

## 42.3 三处次要收紧

1. **§39.2 聚合灯"绿"的判据偏松**。绿定义为"至少一个主基地和一个 Agent ready"。但 OMIMA 当前真实基地是 H5(AWS HK)/H6(SZ Aliyun)/JD-ECS/本机——"至少一个"在多基地场景下会把单点 ready 误报成全绿。建议绿改为"所有配置的主基地 ready，或至少两个主基地 ready 且无红项"。否则用户看到绿灯却发不出去（目标 Agent 恰好是那个没 ready 的）。
2. **§41.1 `visibility: user | operator | audit`** 三档没定义谁能看哪档。结合校准文档 §2.2（席位对用户无感）和 §4（keeper 沉默），应补一句：`operator`/`audit` 档只在用户进入审计/运维视图时可见，普通用户默认只看 `user` 档——否则 §39.3 禁止展示的"worker/keeper 内部相位细节"会通过 `visibility` 漏给普通用户。
3. **§40 验收第 2 条"至少 4 个状态"** 偏宽。§39.1 列了 8 个状态（draft/sending/sent/accepted/acked/failed/retrying/replayed），M1 至少应覆盖 happy path 的 sending→sent→accepted→acked 全程 + failed 一条 = 5 个，才能证明状态机闭环。"4 个"留了只测前半段不测失败的空间。

---

## 42.4 收尾意见

方案 B 已拍板、M1 范围已收对、事件归属已拆清——第四轮的核心收口我认可，OB 设计论证至此可以收尾进入实现准备。唯一阻断项是 §42.2 的推理展示事件源二选一：在选 A 或选 B 定下来之前，验收第 5 条不可执行。

进入 M1 编码前的最小前置：

1. §42.2 二选一定板（我推荐 A：M1 只做文本模拟，`reasoning.delta`/`tool.event` 移出 M1 枚举）。
2. §42.3 三处收紧并入验收。
3. 补一张 OMIMA 现状事实表（第三轮 §37.5 已提，第四轮仍未补）——把 `@omima/core`/`@omima/web`/`@omima/vault`/`@omima/bot` 的依赖与能力写死，作为 M1 之后接缝协作的基准。这张表不补，§41.2 的"thread_id/asset_id/provenance_ref 跨系统引用规则"会再次建在错的对象假设上。

除以上，OB 正式版矫正设计经四轮论证已收敛到一个可执行的方向：**`@omima/web` 是主操作面，OB 是 UnionAgents 通信侧的通信手台 + 基地聚合灯 + 推理展示，二者通过引用接缝协作，不重叠、不替代。** 我对此方向不再有异议。

签名：**ZCode（019695b4-bcd8-40d3-ab15-8f97d74eb75e / glm-5.2）**
日期：**2026-06-27**

> 补记：本轮缺口判断基于 `cmd/ob/main.go:62` 的 subtype 解析、`internal/protocol` grep 零命中、以及全 `cmd/` 下仅 OB 处理这些 subtype 的静态核对。若 Hermes bridge 或 uasclient 已在本次核对之后新增 `reasoning.delta` 生产者，§42.2 的"无源之水"判断需重新核验——这是和前几轮一致的诚实约束。认可部分基于对 §38–§41 文本的逻辑核验，未运行 M1 验收脚本（M1 尚未实现）。

