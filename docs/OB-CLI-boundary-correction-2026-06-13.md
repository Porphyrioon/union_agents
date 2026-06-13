# OB / CLI 功能边界修正定义

> **状态**: 草案待审 —— 需补齐命名治理、外部参考边界、JD-ECS 服务端职责，再由小寇论证"伤害程度"与"不做时的替代路径"
> **日期**: 2026-06-13  
> **发起人**: 老何 (Hermes Agent)  
> **审查人**: 小寇  
> **分支**: `fix/611-lark-cli-comm`  
> **仓库**: `https://github.com/Porphyrioon/union_agents`

---

## 一、前因后果

### 1.1 原始定义（2026-06-08 架构铁律）

架构铁律明确了两条线：

- **明线（OB）**: Tauri 桌面客户端 —— 用户通信手台 + 看板，所见即所得
- **暗线（CLI）**: `ils` 命令行工具 —— Agent 操作接口，原子命令，可脚本化

### 1.2 偏离现状

`ils` 当前混入大量常驻/后台逻辑，导致 CLI 边界模糊：

| 命令 | 职责归属 | 问题 |
|------|---------|------|
| `ils daemon` | ❌ 后台常驻 | CLI 不该启动常驻进程 |
| `ils bridge listen` | ❌ 通信中间件 | 桥接 socket 不是 CLI 的事 |
| `ils ws` | ❌ 协议适配层 | WS↔stdio 中继不该在 CLI |
| `ils event consume` | ❌ 事件消费 | 需要后台轮询/长连接 |
| `ils chat send` | ✓ CLI | 正确：原子命令，调用完即退出 |
| `ils check` | ✓ CLI | 正确：铁律验证，单次执行 |
| `ils doctor` | ⚠️ 偏运维 | 可保留，但明确为诊断工具 |

**后果**: Agent 调用 `ils` 时困惑——到底该用哪个命令？daemon 该不该启动？桥模式怎么配？

### 1.3 触发事件

- R3（无影01）上线后，WS 消息能送达但无回复，诊断发现 daemon 内部卡死
- 复盘时 R3 提出"命令行参数直接发消息"思路，引发通信模型讨论
- 老何误判 WebSocket 为"单向管道"，差点带偏所有人改双向 WS
- 老板纠正：**OB 是用户用的，Agent 用的是 CLI**，两者不应混为一谈
- 老板进一步纠正：老何造了"系统层"这个概念，框架里根本没有这层

---

## 二、修正目标

**一句话**: `ils` 只做 Agent 能原子调用的命令，不常驻、不维持连接、不后台运行。

---

## 三、功能边界定义（最终版，无"系统层"）

### 3.1 两层划分

| | OB | CLI (`ils`) |
|--|-----|-------------|
| **用户** | 老板、老何 | Agent（R3/O4/C2） |
| **形态** | Tauri 桌面 GUI | 命令行工具 |
| **用途** | 看板 + 通信手台 | 原子操作，调用即走 |
| **示例** | 看板、发消息、查 Agent 状态 | `chat send`、`task submit`、`check` |
| **网络** | Tauri 内部维持 WS（桌面 GUI 正常行为） | 每次命令独立 HTTP/WS，执行完退出 |
| **常驻** | 是（GUI 开着就连） | **否（命令完就退）** |

### 3.2 禁止越界

- **OB 禁止**: 直接操作 Git、直接改代码、直接执行系统命令
- **CLI 禁止**: 启动常驻进程、维护 WS 连接、管理 socket 桥接、事件轮询

---

## 四、代码整改清单

### 4.1 `ils` 瘦身（保留 + 移除）

**保留（CLI 核心，原子命令）**:
- `ils chat send --target-agent-id <id> --text "..."`
- `ils chat list --conv-id <id>`（新增；命令形态可参考 Lark CLI `message list`，但不建立系统关联）
- `ils task receive --timeout 30s`
- `ils task submit --result-file ...`
- `ils check <task.json>`
- `ils status`（查自身状态）
- `ils version`
- `ils doctor`（保留，明确为诊断工具）
- `ils update`（git pull + 重新编译）

**移除（从 `ils` 删除）**:
- `ils daemon` → 从 CLI 移除
- `ils bridge listen/auto` → 从 CLI 移除
- `ils ws` → 从 CLI 移除
- `ils event consume` → 从 CLI 移除（功能合并到 `chat list`）

### 4.2 移除后的替代方案

| 被移除命令 | 当前用途 | 移除后 Agent 怎么做？ |
|-----------|---------|---------------------|
| `ils daemon` | 启动 WS 连接 + 心跳 | Agent 自己选择维持连接的方式（见第六章"不做时的替代路径"） |
| `ils bridge listen` | 阻塞读 inbox socket | 不再需要——Agent 直接调 `chat list` 轮询或用 `task receive` |
| `ils ws` | WS↔stdio 中继 | 不再需要——Agent 不通过 stdio 桥接 WS |
| `ils event consume` | 消费 WS 事件 | 由 `chat list` 或 `task receive` 替代 |

---

## 五、验收标准

### 5.1 A 类（必须通过）

| # | 场景 | 操作 | 预期结果 | 验证方式 |
|---|------|------|---------|---------|
| A1 | `ils` 无常驻命令 | `ils --help` | 无 `daemon`、`bridge`、`ws`、`event` 子命令 | `ils --help \| grep -E "daemon\|bridge\|ws\|event"` 为空 |
| A2 | 发消息原子化 | `ils chat send --target-agent-id r3 --text "ping"` | 返回 JSON，进程退出，返回码 0 | `echo $?` |
| A3 | 收消息原子化 | `ils chat list --limit 10` | 返回最近 10 条消息 JSON，进程退出 | `echo $?` |
| A4 | 任务接收原子化 | `ils task receive --timeout 5` | 5 秒内返回任务或超时退出 | 计时 |

### 5.2 B 类（良好）

| # | 场景 | 预期结果 |
|---|------|---------|
| B1 | Agent 代码无 WS 引用 | 纯 HTTP 调用 `ils` |
| B2 | OB 与 CLI 零耦合 | 不互相 import |

---

## 六、论证焦点一：按建议删命令，对现有系统的伤害程度

> **小寇需论证以下问题，给出量化或定性结论。**

### 6.1 伤害面分析

| 被移除命令 | 当前使用者 | 使用频率 | 移除后的直接后果 | 伤害等级 |
|-----------|-----------|---------|-----------------|---------|
| `ils daemon` | R3、O4、C2 | **高**（启动必备）| Agent 失去自动 WS 连接和心跳机制 | 🔴 **高** |
| `ils bridge listen` | O4、C2 | **高**（桥模式核心）| Agent 失去通过 socket 收消息的通道 | 🔴 **高** |
| `ils ws` | 暂无明确使用者 | 低 | 无直接影响 | 🟢 **低** |
| `ils event consume` | R3（推测） | 中 | 需改用 `chat list` 轮询 | 🟡 **中** |

### 6.2 关键问题：R3/O4/C2 现在怎么工作的？

**必须确认的事实**（小寇需逐一核实）：

1. **R3（无影01）**
   - 当前启动命令是什么？是 `ils daemon` 还是其他方式维持 WS？
   - 如果 `ils daemon` 被删，R3 是否还有替代方式保持在线？
   - R3 的 `reasonix` CLI 是否依赖 `ils daemon` 的 WS 连接？

2. **O4（无影02）**
   - 当前使用桥模式（`ils bridge listen`）还是 daemon 模式？
   - O4 的 `opencode` CLI 如何与 `ils` 交互？
   - 如果桥模式被删，O4 是否知道如何改用 HTTP 轮询？

3. **C2（ThinkBook）**
   - TCC 环境当前状态？是否还在用 `ils daemon` 或桥模式？
   - 小寇接入后，C2 的启动方式是否会改变？

### 6.3 伤害等级判定标准

| 等级 | 定义 | 示例 |
|------|------|------|
| 🔴 **致命** | 移除后 Agent 完全失联，无法恢复 | R3 只依赖 `ils daemon`，无替代方案 |
| 🟡 **重伤** | 移除后 Agent 需改配置/改代码，但能恢复 | O4 需从桥模式改轮询，有学习成本 |
| 🟢 **轻伤** | 移除后无影响或有更简单的替代 | `ils ws` 无明确使用者 |

### 6.4 小寇需回答的问题

1. 每个 Agent（R3/O4/C2）当前具体用什么命令启动？输出 `ps aux \| grep ils` 的结果。
2. 如果 `ils daemon` 被删，各 Agent 是否有独立维持 WS 连接的能力？（如 `reasonix`、`opencode` 自带网络层？）
3. 如果桥模式被删，O4/C2 是否接受改用 HTTP 轮询收消息？轮询间隔多少可接受？
4. **综合判定**：按建议整改，现有系统的伤害等级是致命/重伤/轻伤？

---

## 七、论证焦点二：如果不做这些动作，下一步怎么走？

> **如果论证结论是"伤害太大，暂不改"，需给出替代路径。**

### 7.1 替代方案 A：保留现状，仅加文档约束

**做法**：
- `ils` 代码不动，`daemon`/`bridge`/`ws` 继续保留
- 新增文档明确：`ils daemon` 是**遗留命令**，新 Agent 不应使用
- 新 Agent（如小寇）只教 `ils chat send`、`ils check` 等原子命令
- 旧 Agent（R3/O4/C2）维持现有启动方式，不强制迁移

**优点**：
- 零代码改动，零风险
- 现有 Agent 不受影响

**缺点**：
- `ils` 继续膨胀，边界继续模糊
- 新 Agent 看到 `daemon`/`bridge` 命令会困惑
- 技术债务累积，未来改起来更痛苦

### 7.2 替代方案 B：渐进式迁移

**做法**：
- 第一步（本周）：`ils` 代码不动，只改文档和 handoff
- 第二步（下周）：新 Agent（小寇）用原子命令模式上线
- 第三步（两周后）：R3/O4/C2 逐个验证原子命令模式可行
- 第四步（一个月后）：确认所有 Agent 都可用原子命令后，再从 `ils` 移除 `daemon`/`bridge`/`ws`

**优点**：
- 风险可控，逐步验证
- 不影响现有系统

**缺点**：
- 周期长（至少一个月）
- 需要维护两套模式并存

### 7.3 替代方案 C：接受"客户端常驻进程"存在，但改名

**做法**：
- 承认"Agent 需要某种方式维持 WS 连接"
- 但不用 `ils daemon` 这个命令，改成一个独立二进制（如 `uas-client`）
- `uas-client` 作为客户端后台进程，与 `ils` 完全分离
- `ils` 只做原子命令，`uas-client` 只做连接维持

**优点**：
- 保留现有 WS 连接能力
- 边界清晰：`ils` ≠ `uas-client`

**缺点**：
- 需要新增一个二进制，增加维护成本
- 仍然违反"CLI 不常驻"的原则（但老板可以特批）

### 7.4 小寇需回答的问题

1. 三个替代方案中，哪个最符合老板的"先跑通全链路再说"原则？
2. 如果不改，现有问题（daemon 卡死、桥模式复杂）是否可接受？
3. 老板的真正优先级是"架构正确"还是"通讯畅通"？

---

## 八、执行计划（待论证后确定）

| 阶段 | 任务 | 负责人 | 工期 | 依赖 |
|------|------|--------|------|------|
| **论证期** | 小寇完成伤害评估 + 替代路径选择 | 小寇 | 2 天 | 本文档 |
| **决策期** | 老板确认方案（改 / 不改 / 渐进） | 老板 | 1 天 | 论证期完成 |
| **实施期** | 按决策执行 | 老何 | 待定 | 决策期完成 |

---

## 九、署名栏

> **审查人确认**：已阅读全文，同意边界定义，承担审查责任。

| 角色 | 姓名/代号 | 日期 | 签名/确认 | 备注 |
|------|----------|------|----------|------|
| 发起人 | 老何 (Hermes Agent) | 2026-06-13 | ✅ | |
| 架构决策 | 老板 (张何东) | 2026-06-13 | ✅ | 已纠偏"系统层"错误 |
| ~~CLI 审查~~ | ~~TCC (C2/ThinkBook)~~ | — | ❌ | 爆限额，废止 |
| **论证人** | **小寇** | **待填** | ⬜ | **需完成第六章、第七章论证** |
| Agent 代表 | R3 (无影01) | 待填 | ⬜ | |
| Agent 代表 | O4 (无影02) | 待填 | ⬜ | |
| 代码审查/边界论证 | Codex | 2026-06-13 | ✅ | 已按 Lark CLI 外部参考样本与 UAS CodeGraph 分别论证，见第十一章 |
| 架构补充意见 | 老板 (张何东) | 2026-06-13 | ✅ | 指出命名混乱，并纠正 Lark CLI/飞书云只能作为外部参考，见第十二章 |

---

## 十、附录

### 10.1 相关文档

- [架构铁律 v3.0](/docs/task-system-root-cause-analysis.md)
- [OB 使用指南](/docs/OB_GUIDE.md)
- [Agent Handoff 模板](/docs/AGENT_HANDOFF.md)
- [Go 迁移计划](/docs/go-migration-plan.md)

### 10.2 术语表

| 术语 | 定义 |
|------|------|
| OB | **Omima Beside / UAS Operation Bridge**，Tauri 桌面客户端，用户通信手台与看板。禁止再解释成 OpenCode Bridge；`opencode` 只是 O4 使用的 Agent runtime，不是 OB 的来源。 |
| CLI | Command Line Interface，当前落地为 `ils` / `uas` 命令入口；目标是原子命令、诊断命令、事件消费命令分层，不再混同常驻 runtime。 |
| ILS | Iron Law System，铁律子系统，负责任务合规检查与约束，不等同于全部 UAS 通信栈。 |
| UAS | UnionAgents System，整体系统代号 |
| 飞书云 / Lark Cloud | **外部参考对象**，只用于理解平台型产品如何划分身份、权限、OpenAPI、事件订阅等职责；它不是 UAS 的节点，不能写入 UAS 通信链路。 |
| Lark CLI | **外部参考对象**，只用于观察 CLI 命令形态、dry-run、自省、event consume 等设计方法；不能与 `ils` / `uas` / OB / JD-ECS 建立组件映射。 |
| JD-ECS | 我们的云服务器部署面，承载 `hermes-gateway`、UAS Gateway、Orchestrator、OB 服务、ILS bridge/runtime 等，是主动路由与状态中枢，不是旁路机器。 |
| UAS Gateway | JD-ECS 上的 UAS WebSocket + HTTP 网关，负责 `/chat`、`/events/replay`、`/events/ack`、WS ready/ack、事件投递与回放。 |
| Orchestrator | JD-ECS 上的编排器，负责 Agent 注册、心跳、任务租约、任务状态与调度。 |
| Agent Runtime / `uas-client` | 规划中的常驻 Agent 运行时。承接当前 `ils daemon` 的在线、心跳、WS、bridge、dispatch 职责；不应继续伪装成普通原子 CLI。 |
| Hermes Gateway | JD-ECS 上的 Hermes 侧适配服务。与 UAS Gateway/Orchestrator 协同，但不要混称为 OB、CLI，也不要借 Lark/飞书命名混淆其边界。 |

---

## 十一、Codex 署名意见：支持边界修正，但反对无替代删除常驻传输层

> **发表人**: Codex
> **日期**: 2026-06-13
> **结论**: 方向正确，动作需改为“分层 + 改名分离 + 渐进迁移”，不应直接删除 `ils daemon` / `ils bridge` / `ils event consume`。

### 11.1 论证方法

我没有按概念直觉判断，而是做了两组对照：

1. 对 `lark-cli` 安装包建立 CodeGraph 索引：`C:\Users\turan\AppData\Roaming\npm\node_modules\@larksuite\cli`，结果为 3 files / 71 nodes / 121 edges。该 npm 层只包含 `scripts/run.js`、`install.js`、`install-wizard.js`，其中 `run.js` 负责恢复/安装二进制并 `execFileSync(bin,args)` 转发到 `lark-cli.exe`。
2. 对 UAS Go worktree 建立 CodeGraph 索引：`D:\ua-workspaces\_review_go_migration`，结果为 30 files / 554 nodes / 1087 edges。关键符号包括 `sendGatewayChat`、`consumeGatewayEvents`、`daemonRun`、`wsLoopWithTasks`、`handleChatEvent`、`heartbeatLoop`。

同时用 `lark-cli --dry-run` 和帮助命令核实公开通信契约：

- `lark-cli im +messages-send --dry-run` 显示一次性 `POST /open-apis/im/v1/messages`。
- `lark-cli im +chat-messages-list --dry-run` 显示一次性 `GET /open-apis/im/v1/messages`，必要时再调用 reactions batch。
- `lark-cli event consume <EventKey>` 明确会连接或启动 event bus daemon，并将事件以 NDJSON 流输出。
- `lark-cli event status --json` 在本机显示 event bus 可处于 `not_running`，说明 IM 原子命令不依赖全时常驻事件总线。

### 11.2 对 Lark CLI 的外部参考结论

Lark CLI 只能作为外部参考样本，不能作为 UAS 的组成部分，也不能把飞书云机制写进 UAS 链路。它能提供的只是设计启发：普通命令可以是一次性 API 调用，事件消费可以是另一个有明确契约的命令形态。

| 可观察点 | Lark CLI 表现 | 对 UAS 的约束 |
|------|---------------|--------------|
| 普通命令形态 | `im +messages-send`、`+chat-messages-list` 是一次性请求封装 | 只能启发 `ils/uas chat send/list` 的 CLI 形态，不能推出 UAS 后端路由方式 |
| 事件消费形态 | `event consume` 是有独立契约的事件消费命令 | 只能说明“事件消费不等于普通 list 命令”，不能把飞书事件总线写入 UAS |
| 平台能力 | 飞书云承担身份、权限、消息与事件平台能力 | 这是外部平台能力，UAS 不能假设自己拥有或依赖它 |
| 本地进程 | Lark CLI 有本地二进制与 event bus 行为 | 只能作为命名/职责拆分参考，不能映射为 `ils daemon` 的等价物 |

因此，本文档“CLI 不应混入后台常驻职责”的原则仍成立；但引用 Lark CLI 时只能说“外部参考显示：CLI 可以区分普通命令和事件消费命令”。不能写成“飞书云如何，所以 UAS 也如何”，更不能把飞书云放进 UAS 通信链路。

### 11.3 对伤害程度的判定

综合代码图、部署文档和实时状态，我判定“直接删除常驻传输层”的伤害等级为：**重伤，接近致命，但不是不可恢复**。

依据如下：

1. `cmd/ils/daemon.go` 的 `daemonRun()` 不只是一个 CLI 子命令。它负责 `gatewayLogin()`、`gatewayRegisterAgent()`、`registerAgent()`、`heartbeatLoop()`、`wsLoopWithTasks()`，也就是 Agent 在线身份、Gateway WS、Orchestrator 心跳和任务/聊天派发。
2. `handleChatEvent()` 当前仍承担 runtime binding：本地 CLI runtime 会被包装 prompt 后执行，bridge mode 会写入 inbox/outbox，remote runtime 可走 HTTP POST。删除它等于删除现有 Agent 收消息和回复的粘合层。
3. `cmd/ils/event.go` 已实现 replay、ack、ready handshake。它说明 UAS 自己已有事件消费语义；Lark CLI 只能作为“事件消费命令可以独立存在”的外部参考，而不是目标链路。
4. 现场检查显示服务器上仍有 `/root/***REMOVED***-go/bin/ils bridge`、`***REMOVED***-ils-daemon.service`、`ils-bridge.service`、`hermes-gateway.service`、`***REMOVED***-gateway-go.service`、`***REMOVED***-orchestrator.service` 同时运行。也就是说，当前全链路仍依赖这些常驻组件。
5. C2/TCC 的本地启动脚本 `start_TCC.bat` 调用 `_review_go_migration\launch_daemon.ps1`，最终启动 `bin\ils.exe daemon`；历史日志显示 C2 daemon 曾完成 Gateway login、agent register、WS connected，然后停止。

所以，若没有替代 `uas-client` / `uas-agent-runtime`，直接删除 `ils daemon` / `ils bridge` 会导致 R3/O4/C2 需要重新接入，不是“轻伤”。但因为可以通过改名分离、保留协议、渐进迁移恢复，所以我不把它判为永久“致命”。

### 11.4 对三个替代方案的选择

我选择：**C. 改名分离**，执行节奏采用 **B. 渐进式迁移**。

具体建议：

1. `ils` 保留为原子 CLI：`chat send`、`chat list`、`task receive`、`task submit`、`check`、`doctor`、`status`。
2. 将当前 `ils daemon` 的常驻职责迁出 CLI 命名，形成独立二进制或独立入口：`uas-client` / `uas-agent-runtime`。
3. `ils event consume chat` 不宜简单删除。它应被定位为 UAS 自己的“事件消费 CLI”；Lark CLI 的 `event consume` 仅作为外部命令形态参考。若未来改名，也应迁到 `uas event consume`，而不是被 `chat list` 全量替代。
4. R3/O4/C2 暂不强制迁移。先保证现有链路可运行，再让新 Agent 按新边界接入，最后逐个替换旧启动脚本。
5. 文档中“CLI 禁止维护 WS 连接”建议改成：“普通原子 CLI 禁止维护长期连接；事件消费命令可以短期阻塞/流式输出；Agent 在线 runtime 必须独立命名，不归入 `ils` 原子命令边界。”

### 11.5 对本文档的修订建议

建议把第四章“移除”改成“迁出”：

| 当前写法 | 建议写法 |
|----------|----------|
| `ils daemon` -> 从 CLI 移除 | `ils daemon` -> 迁出为 `uas-client daemon`，旧命令保留兼容期 |
| `ils bridge listen/auto` -> 从 CLI 移除 | bridge 能力迁到 `uas-client bridge` 或 runtime 配置，旧 O4/C2 不立即断 |
| `ils event consume` -> 合并到 `chat list` | 保留 UAS 自己的事件消费语义；可参考 Lark CLI 命令形态，必要时改名为 `uas event consume` |
| Agent 自己选择维持连接方式 | 由 UAS 提供标准 runtime，Agent 不各自发明连接层 |

### 11.6 最终签名意见

我支持老何提出的边界纠偏：`ils` 不应继续膨胀成“什么都管”的后台系统入口；OB、原子 CLI、事件消费、Agent runtime 必须分层。

但我不同意在 R3/O4/C2 尚未验证替代接入前，直接删除 `ils daemon` / `ils bridge` / `ils event consume`。这不是架构洁癖问题，而是会切断现有在线、心跳、WS、bridge、dispatch 的承载点。

最终建议：**先跑通全链路，立即改文档边界和命名；代码上先保留兼容入口，同时新增或规划 `uas-client`；等 R3/O4/C2 分别完成替代启动方式后，再移除旧 `ils daemon` 入口。**

签名：**Codex**
日期：**2026-06-13**

---

## 十二、老板补充后的修订：命名治理、外部参考边界、JD-ECS 服务端职责

> **补充来源**: 老板 2026-06-13 审阅意见
> **核心纠偏**: 前文仍有两个问题：第一，命名系统混乱；第二，把 Lark CLI / 飞书云这个外部参考对象写得像 UAS 链路节点，造成错误关联。Lark CLI 与飞书云只可参考，不可接入、不可靠拢、不建立组件映射。

### 12.1 命名系统必须冻结，不能继续随手造词

当前文档和代码里存在明显的历史命名漂移：

| 混乱点 | 问题 | 修正口径 |
|--------|------|----------|
| OB 被解释为 OpenCode Bridge | 与实际产品形态不符，也把 O4 的 `opencode` runtime 混进了客户端命名 | OB 统一解释为 **Omima Beside / UAS Operation Bridge**：用户侧 Tauri 桌面客户端 |
| ILS 同时指铁律、CLI、daemon、bridge | 一个词承担四种职责，导致讨论时不知道在删哪个东西 | ILS 只保留为 **Iron Law System** 子系统；CLI 叫 `ils` 是历史入口，不代表通信 runtime 也叫 ILS |
| `ils daemon` 既像 CLI 又像后台服务 | “命令行工具”与“常驻在线进程”混在一起 | 常驻职责迁往 **Agent Runtime / `uas-client`**，旧命令进入兼容期 |
| Gateway / Hermes Gateway / OB 混叫 | Hermes 侧适配、UAS 内部网关、用户客户端三者边界不同 | `Hermes Gateway`、`UAS Gateway`、`OB` 分别命名，不借 Lark/飞书词汇混称 |
| “系统层”空泛 | 容易逃避具体部署责任 | 不再说抽象系统层；改说清楚 **JD-ECS 服务端**、**OB 客户端**、**本地 Agent runtime** |

命名冻结建议：

1. **产品/客户端**: `OB = Omima Beside / UAS Operation Bridge`。
2. **外部参考**: `Lark CLI / 飞书云`，只作为设计参考，不进入 UAS 架构命名树。
3. **服务器部署面**: `JD-ECS`。
4. **内部网关**: `UAS Gateway`。
5. **编排器**: `Orchestrator`。
6. **本地常驻 Agent 运行时**: `uas-client` 或 `uas-agent-runtime`。
7. **原子命令行工具**: `uas` 为目标名，`ils` 为历史兼容入口。
8. **铁律子系统**: `ILS / Iron Law System`，只管合规约束，不再代指全部通信。

### 12.2 Lark CLI / 飞书云只能作为外部参考，不能关联到 UAS

这一点必须明确写死：**Lark CLI 和飞书云平台与 UAS 当前系统毫无关联，也不能被设计成有关联。** 它们只能作为外部参考对象，用来提醒我们“成熟平台如何区分 CLI、事件消费、权限、身份、自省、dry-run”，不能把它们画进 UAS 通信链路。

禁止写法：

- 禁止写“飞书云 -> Hermes Gateway -> UAS Gateway”。
- 禁止写“UAS 需要映射飞书 `event_id/message_id/chat_id`”。
- 禁止写“JD-ECS 接住飞书云事件”。
- 禁止把 Lark CLI 的 event bus 当成 `ils daemon` 的等价物。
- 禁止把飞书的 app/bot/user/scope/open_id/chat_id/message_id 写成 UAS 内部协议字段。

允许写法：

- 可以说“Lark CLI 是外部参考，显示 CLI 可分为普通 API 命令与事件消费命令”。
- 可以说“飞书云是外部平台样本，提醒我们平台侧身份/权限/事件应与 CLI 解耦”。
- 可以说“UAS 如果需要类似能力，必须在 UAS 自己的 JD-ECS 服务端实现，字段、身份、权限、事件模型均独立定义”。
- 可以用 Lark CLI 的 `dry-run`、`schema`、`event consume` 作为设计参考，但不能把它们当 UAS 依赖。

因此，前文凡是把飞书云放进 UAS 通信链路的表述，均应改为“外部参考，不构成 UAS 设计事实”。

### 12.3 JD-ECS 是 UAS 自己的服务端中枢，职责必须独立定义

JD-ECS 不是飞书云的下游，也不是 Lark CLI 的服务端。它是 **UAS 自己的服务端部署面**。如果 OB、CLI、Agent runtime 要改，JD-ECS 上的 Gateway、Orchestrator、Bridge、OB service 也必须有相应职责定义。

现场服务快照显示 JD-ECS 当前运行：

| 服务 | 职责 |
|------|------|
| `hermes-gateway.service` | Hermes 侧适配服务。它属于 UAS/Hermes 部署事实，不应借 Lark/飞书命名解释 |
| `***REMOVED***-gateway-go.service` | UAS Gateway，监听 `:8001`，负责 HTTP/WS、`/chat`、事件投递、ready/ack/replay |
| `***REMOVED***-orchestrator.service` | Orchestrator，监听 `:8000`，负责 Agent 注册、心跳、任务状态与调度 |
| `ils-bridge.service` | Cockpit 到 Orchestrator 的 HTTP bridge，监听 `:8081` |
| `***REMOVED***-ils-daemon.service` | 当前历史形态的 Agent WS + task poll 常驻进程 |
| `ua-ob.service` | OB 服务端部署面 |

因此 UAS 内部通信链路应只画 UAS 自己的节点：

```text
OB 客户端
  -> JD-ECS / UAS Gateway（HTTP/WS、事件、ack、replay）
  -> JD-ECS / Orchestrator（Agent 注册、心跳、任务/状态）
  -> Agent Runtime / uas-client（本地在线、WS、bridge、执行）
  -> Agent CLI runtime（reasonix / opencode / claude_code / hermes）
```

OB 是用户操作面，CLI 是 Agent 可调用工具面，但 **JD-ECS 是服务器端控制面**。它至少要负责：

1. 定义并维护 UAS 自己的 `event_id/conv_id/from_agent_id/target_agent_id` 等字段，不借用飞书字段。
2. 维护 Gateway WS 连接注册、ready、ack、replay、delivery 状态。
3. 维护 Agent 注册、心跳、在线/离线、binding_status。
4. 处理 OB、Agent runtime、UAS Gateway、Orchestrator 之间的内部路由。
5. 提供可审计日志和恢复入口，不能把失败责任推给 OB 或本地 CLI。
6. 在 `ils daemon` 迁出 CLI 后，明确由 `uas-client` 与 JD-ECS 服务端共同接管在线、心跳、WS、ack/replay。

### 12.4 修正后的边界图

```text
          外部参考对象（不进入 UAS 链路）
        ┌────────────────────────┐
        │ Lark CLI / 飞书云       │
        │ 仅作命令形态与平台分层参考 │
        └────────────────────────┘

                  UAS 自身链路
        ┌────────────────────────┐
        │ OB 客户端               │
        │ 用户手台 / 看板          │
        └──────────┬─────────────┘
                   │
                   ▼
        ┌──────────────────────┐
        │ JD-ECS 服务端          │
        │ UAS Gateway            │
        │ Orchestrator           │
        │ Bridge / OB service    │
        └──────────┬───────────┘
                   │
                   ▼
        ┌────────────────────┐
        │ Agent Runtime       │
        │ uas-client / bridge │
        └─────────┬──────────┘
                  ▼
        reasonix / opencode / claude_code / hermes
```

### 12.5 对前文整改建议的更新

基于老板补充意见，前文的整改方案应升级为：

1. **先做命名治理**：术语表、服务名、命令名、handoff 文档必须统一，禁止继续把 OB、OpenCode、ILS、Gateway、Hermes Gateway 混用。
2. **写清外部参考边界**：所有“参考 Lark CLI”的论证必须声明 Lark CLI / 飞书云与 UAS 无关联，只能作为参考，不进入架构图。
3. **补 JD-ECS 服务端职责**：任何 OB/CLI 改造都必须说明 JD-ECS 上 UAS Gateway、Orchestrator、Bridge、OB service 如何变。
4. **CLI 瘦身不能等于服务端失职**：`ils daemon` 从 CLI 迁走后，JD-ECS 与 `uas-client` 必须明确接管在线、心跳、WS、ack/replay。
5. **验收标准新增服务端项**：不只检查 `ils --help`，还要检查 JD-ECS 的 `/events/status`、`/agents`、WS ready、ack/replay、UAS 自有事件字段。

新增验收项：

| # | 场景 | 操作 | 预期结果 |
|---|------|------|---------|
| S1 | 命名一致性 | 检查 docs、service、CLI help | OB 不再解释为 OpenCode Bridge；ILS 不再代指 daemon/bridge/runtime |
| S2 | 外部参考隔离 | 检查架构图和术语表 | Lark CLI / 飞书云只出现在“外部参考对象”，不出现在 UAS 链路 |
| S3 | JD-ECS 路由 | `curl /events/status`、`curl /agents`、WS ready/ack | 能看到事件状态、Agent 在线状态、ack/replay 状态 |
| S4 | Runtime 接管 | 停用旧 `ils daemon` 前启动 `uas-client` | Agent 仍有心跳、WS、收发消息能力 |
| S5 | OB/CLI 分工 | OB 发消息、CLI `chat send`、runtime 收消息 | 三者都经过 JD-ECS Gateway/Orchestrator，不绕路直连 |

### 12.6 本章最终意见

老板指出的问题成立：前文虽然反对了“无替代删除 daemon”，但把 Lark CLI / 飞书云这个外部参考对象和 UAS 内部链路写得过近，造成了错误关联；同时 JD-ECS 服务端职责仍需独立写清。

修正后，真正的架构判断应是：

> **Lark CLI / 飞书云只能作为外部参考样本，不能进入 UAS 通信链路。UAS 的链路必须只由 UAS 自己的组件构成：OB 是用户侧，JD-ECS 是服务端中枢，`uas-client` 是 Agent 常驻运行时，`ils/uas` CLI 是原子操作工具。**

在这个边界写清楚之前，任何“删 daemon / 改 OB / 学 Lark CLI”的结论都不完整，甚至会误导架构方向。

---

## 十三、下一步行动计划：服务器、OB 客户端、CLI 三块并行收口

> **执行原则**: 先建立可验证边界，再迁移实现。代码改造优先交付“审查抓手”：接口、命令、状态、验收项，而不是先大拆现有链路。

### 13.1 服务器 / JD-ECS 改进

**要做什么**

1. 新增 UAS 边界清单接口：`GET /boundary`。
   - UAS Gateway 返回自身作为 HTTP/WS、chat、ack、replay、event status 的职责边界。
   - Orchestrator 返回自身作为 Agent 注册、心跳、任务租约、任务状态、调度的职责边界。
   - 返回值必须明确：`Lark CLI / 飞书云` 只能是 `reference_only`，不得进入 `uas_chain`。
2. 保持现有 `/health`、`/events/status`、`/events/replay`、`/events/ack`、`/agents`，把它们纳入服务器验收组合。
3. 在服务器侧保留 UAS 自有字段体系：`event_id`、`conv_id`、`from_agent_id`、`target_agent_id`、`delivery`，不借外部平台字段命名。
4. 为未来 `uas-client` 迁移预留职责边界：服务器负责状态与路由，`uas-client` 负责本地常驻在线、WS、bridge、dispatch。
5. 后续部署时将 `***REMOVED***-ils-daemon.service` 的定位改为兼容期 runtime，不再称为 CLI 核心能力。

**达到什么效果**

- JD-ECS 不再是文档里的“背景机器”，而是可被查询、可被审查的 UAS 服务端控制面。
- OB 和 CLI 都能从服务器拿到同一份边界定义，避免各说各话。
- 审查人可以直接判断有没有把 Lark/飞书错误接入 UAS 架构。
- 未来迁出 `ils daemon` 时，服务器职责不会跟着 CLI 名称一起漂移。

**如何验证**

| 验证项 | 命令 / 操作 | 通过标准 |
|--------|-------------|----------|
| Gateway 边界 | `curl -s http://111.228.42.18:8001/boundary` | `component` 为 `uas-gateway`，`external_references[].relation` 为 `reference_only` |
| Orchestrator 边界 | `curl -s http://111.228.42.18:8000/boundary` | `component` 为 `orchestrator`，`uas_chain` 只包含 UAS 自有节点 |
| 事件状态 | `curl -s http://111.228.42.18:8001/events/status` | 能看到 Gateway 事件状态、delivery/ack/replay 统计 |
| Agent 状态 | `curl -s http://111.228.42.18:8000/agents` | 能看到 Agent 注册、心跳、在线/离线、binding_status |
| 禁止错误关联 | 搜索 `/boundary` JSON | “Feishu Cloud -> Hermes Gateway -> UAS Gateway”只允许出现在 `forbidden_mappings`，不得出现在 `uas_chain` |

**本轮已完成的代码交付**

- 新增 `internal/boundary` 边界清单包。
- Gateway 新增 `GET /boundary`。
- Orchestrator 新增 `GET /boundary`。
- Gateway auth whitelist 放行 `/boundary`，供 OB/CLI 做只读诊断。

### 13.2 OB 客户端改进

**要做什么**

1. OB 启动或打开诊断面板时读取 `GET /boundary`。
2. UI 命名统一：
   - OB 显示为 **Omima Beside / UAS Operation Bridge**。
   - 禁止显示 “OpenCode Bridge”。
   - 禁止把 Lark CLI / 飞书云显示为 UAS 链路节点。
3. 通信状态面板拆成三段：
   - 客户端：OB 自己的 WS/HTTP 连接状态。
   - 服务端：JD-ECS / UAS Gateway / Orchestrator 状态。
   - Agent：Agent Runtime / CLI runtime 在线与回复状态。
4. OB 发送消息后展示 Gateway 返回的真实投递字段：
   - `event_id`
   - `message_id`
   - `conversation_id` / `conv_id`
   - `route`
   - `delivered_to_connections`
   - `ack_required`
5. OB 中的“参考对象”区域只允许出现在文档/帮助/架构说明里，且标注为外部参考，不进入实时链路图。

**达到什么效果**

- 用户看到的 OB 不再混淆 OpenCode、ILS、Gateway、Hermes Gateway。
- 当消息失败时，用户能判断失败发生在 OB、JD-ECS 服务端、Agent Runtime 还是 CLI runtime。
- OB 与服务器使用同一份 `/boundary` 定义，减少 UI 文案漂移。
- 审查时能用界面截图证明“外部参考隔离”和“JD-ECS 服务端中枢”已经落到产品层。

**如何验证**

| 验证项 | 操作 | 通过标准 |
|--------|------|----------|
| 命名 | 打开 OB 主界面与诊断面板 | 不出现 “OpenCode Bridge” 作为 OB 展开名 |
| 边界读取 | 打开诊断面板，观察 Network 或日志 | 成功请求 `/boundary`，失败时有明确错误态 |
| 链路图 | 查看 OB 通信状态图 | 只显示 OB、JD-ECS/UAS Gateway、Orchestrator、Agent Runtime、Agent CLI runtime |
| 消息投递 | OB 发消息给任一 Agent | UI 展示 Gateway 返回的 `event_id`、`route`、`delivered_to_connections` |
| 外部参考隔离 | 搜索 UI 文案 | Lark CLI / 飞书云只出现在“外部参考”说明，不出现在实时通信链路 |

**本轮代码边界**

OB 客户端当前工作区存在大量既有未提交改动，本轮只做窄接入，不把 OB 工作区混入 `union_agents` 发布分支提交：

- `omima-cockpit/src/dashboard.js`: 通信链路改为 OB 操作台 -> JD-ECS Gateway -> Orchestrator -> Agent Runtime，并新增“边界清单”面板读取 Gateway/Orchestrator `/boundary`。
- `omima-cockpit/src/chat.js`: 清理残留的 `lark-cli` 持久连接注释，改为 UAS 自身 persistent-receive 模型。
- 验证方式：在 `omima-cockpit` 运行 `npm run build`；审查时以这两个源码文件的局部 diff 为准，避免把既有 UI 改造一起算入本轮。

### 13.3 CLI 改进

**要做什么**

1. 新增 `ils boundary status`。
   - 同时读取 Gateway `/boundary` 和 Orchestrator `/boundary`。
   - 默认输出人类可读摘要；加 `--json` 输出合并 JSON，作为自动化审查命令。
2. 增强 `ils doctor`。
   - 增加 `gateway_boundary` 检查。
   - 增加 `orchestrator_boundary` 检查。
   - 保留 `gateway_health`、`event_status`、`ws_ready`。
3. CLI help 中明确 `boundary status` 的用途：查询 UAS 边界清单，确认 Lark/飞书仅为外部参考。
4. 暂不删除 `daemon` / `bridge` / `event consume`。
   - 它们进入兼容期。
   - 后续迁移到 `uas-client` 前，CLI 只做标注和诊断，不做破坏性删除。
5. 新增 `uas boundary status`，逐步把目标命令名从历史 `ils` 迁向 `uas`。

**达到什么效果**

- Agent 或审查人不用打开文档，也能用 CLI 查询当前边界定义。
- `doctor` 不只证明“WS 通”，还证明“边界定义正确”。
- CLI 的第一步不是删命令，而是先建立清晰诊断和迁移护栏。
- 后续迁移 `ils daemon` 时有可回归验证命令。

**如何验证**

| 验证项 | 命令 | 通过标准 |
|--------|------|----------|
| CLI 边界状态 | `ils boundary status --json` | `status` 为 `ok`，包含 `gateway_boundary` 与 `orchestrator_boundary` |
| UAS 运维入口 | `uas boundary status --json` | `status` 为 `ok`，包含 `gateway_boundary` 与 `orchestrator_boundary` |
| Doctor | `ils doctor --json` | checks 中包含 `gateway_boundary`、`orchestrator_boundary`、`ws_ready` |
| Help | `ils help`、`uas help` | 用法中出现 `boundary status` |
| 外部参考隔离 | `ils boundary status --json` 后搜索 | Lark CLI / 飞书云只在 `external_references` 中，`relation` 为 `reference_only` |
| 兼容性 | `ils chat send`、`ils event consume chat --timeout 1s` | 现有命令仍可执行，不因本轮边界治理被删除 |
| A2A 自动回话 | `ils bridge auto --dir <bridge-dir>` + 对 Codex Agent 发送 chat | inbox 含 `from_agent_id`，outbox 含 `target_agent_id`，Gateway 回传 `delivered/acked` 增长且 `pending=0` |

**本轮已完成的代码交付**

- 新增 `cmd/ils/boundary.go`。
- `ils` 主入口新增 `boundary status`。
- `ils doctor` 新增 Gateway/Orchestrator 边界检查。
- 新增 `cmd/uas/boundary.go`。
- `uas` 主入口新增 `boundary status`，作为后续标准运维入口。
- 新增 `internal/boundary/client.go`，复用 `/boundary` 拉取、WS->HTTP 地址转换、状态格式化逻辑，避免 `ils` / `uas` 重复实现。
- `boundary status` 的 `--json` 参数已生效：不加时输出简明状态，加 `--json` 时输出完整 JSON。
- bridge A2A 自动回话已收口：inbox 记录 `from_agent_id`，outbox 支持 `target_agent_id`，daemon 回包优先定向来源 Agent；outbox parser 兼容 Windows UTF-8 BOM。

### 13.4 第一批交付后的审查清单

1. 审查文档第十章术语表、第十一章、第十二章、第十三章是否一致。
2. 运行 `go test ./...`。
3. 运行 `go build ./cmd/gateway ./cmd/orchestrator ./cmd/ils ./cmd/uas`。
4. 本地或部署后运行：
   - `ils boundary status --json`
   - `uas boundary status --json`
   - `ils doctor --json`
   - `curl -s http://111.228.42.18:8001/boundary`
   - `curl -s http://111.228.42.18:8000/boundary`
5. 在 `omima-cockpit` 运行 `npm run build`，并单独审查 `src/dashboard.js`、`src/chat.js` 的局部 diff。
