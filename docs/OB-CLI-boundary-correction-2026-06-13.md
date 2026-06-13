# OB / CLI 功能边界修正定义

> **状态**: 草案待审 —— 需补齐命名治理、飞书云机制、JD-ECS 服务端职责，再由小寇论证"伤害程度"与"不做时的替代路径"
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
- `ils chat list --conv-id <id>`（新增，对标 Lark CLI `message list`）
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
| 代码审查/边界论证 | Codex | 2026-06-13 | ✅ | 已按 Lark CLI 通信机制与 UAS CodeGraph 对照发表意见，见第十一章 |
| 架构补充意见 | 老板 (张何东) | 2026-06-13 | ✅ | 指出命名混乱，且遗漏飞书云与 JD-ECS 服务端机制，见第十二章 |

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
| 飞书云 / Lark Cloud | 外部平台侧，负责飞书账号/机器人身份、OpenAPI、事件订阅、消息 ID、会话 ID、权限与 scope、事件推送/拉取语义。它不是本地 CLI，也不是 JD-ECS。 |
| Lark CLI | 飞书官方 CLI 客户端。普通 IM 命令是一次性 OpenAPI 调用；`event consume` 会连接本地 event bus daemon 并消费飞书云事件。 |
| JD-ECS | 我们的云服务器部署面，承载 `hermes-gateway`、UAS Gateway、Orchestrator、OB 服务、ILS bridge/runtime 等，是主动路由与状态中枢，不是旁路机器。 |
| UAS Gateway | JD-ECS 上的 UAS WebSocket + HTTP 网关，负责 `/chat`、`/events/replay`、`/events/ack`、WS ready/ack、事件投递与回放。 |
| Orchestrator | JD-ECS 上的编排器，负责 Agent 注册、心跳、任务租约、任务状态与调度。 |
| Agent Runtime / `uas-client` | 规划中的常驻 Agent 运行时。承接当前 `ils daemon` 的在线、心跳、WS、bridge、dispatch 职责；不应继续伪装成普通原子 CLI。 |
| Hermes Gateway | JD-ECS 上连接外部消息平台和 UAS 的适配服务。与 UAS Gateway/Orchestrator 协同，但不要混称为 OB 或 CLI。 |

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

### 11.2 与 Lark CLI 的真实差异

Lark CLI 不是“所有能力都必须命令执行完即退出”。更准确的分层是：

| 层级 | Lark CLI 表现 | UAS 当前对应 | 评价 |
|------|---------------|--------------|------|
| 原子 API 命令 | `im +messages-send`、`+chat-messages-list`，单次 HTTP 调用后退出 | `ils chat send` 的 `sendGatewayChat()` 单次 `POST /chat` | 可以对标，应保留 |
| 事件消费命令 | `event consume`，连接 event bus daemon，stdout 输出 NDJSON | `ils event consume chat` 的 `consumeGatewayEvents()`、replay、ack | 概念可对标，不应简单合并进 `chat list` |
| 常驻事件/连接层 | event bus daemon，仅在需要实时事件时运行 | `ils daemon` 同时承担 login、register、heartbeat、WS、dispatch | UAS 职责更重，应从 CLI 命名中分离 |
| Agent 在线身份 | Lark 平台由应用/机器人身份和开放平台事件承载 | UAS 由 `daemonRun()` 维持 Gateway/Orchestrator 在线与心跳 | 删除前必须先提供替代 runtime |

因此，本文档“CLI 不应混入后台常驻职责”的原则成立；但把 `ils event consume` 直接归为越界、并用 `chat list` 完全替代实时事件消费，和 Lark CLI 的实际分层不一致。Lark CLI 本身也有 event consume / event bus，只是它把事件层和普通 IM 命令分开了。

### 11.3 对伤害程度的判定

综合代码图、部署文档和实时状态，我判定“直接删除常驻传输层”的伤害等级为：**重伤，接近致命，但不是不可恢复**。

依据如下：

1. `cmd/ils/daemon.go` 的 `daemonRun()` 不只是一个 CLI 子命令。它负责 `gatewayLogin()`、`gatewayRegisterAgent()`、`registerAgent()`、`heartbeatLoop()`、`wsLoopWithTasks()`，也就是 Agent 在线身份、Gateway WS、Orchestrator 心跳和任务/聊天派发。
2. `handleChatEvent()` 当前仍承担 runtime binding：本地 CLI runtime 会被包装 prompt 后执行，bridge mode 会写入 inbox/outbox，remote runtime 可走 HTTP POST。删除它等于删除现有 Agent 收消息和回复的粘合层。
3. `cmd/ils/event.go` 已实现 replay、ack、ready handshake，说明我们已经在向 Lark CLI 的 event consume 形态靠拢，而不是单纯旧式 daemon。
4. 现场检查显示服务器上仍有 `/root/***REMOVED***-go/bin/ils bridge`、`***REMOVED***-ils-daemon.service`、`ils-bridge.service`、`hermes-gateway.service`、`***REMOVED***-gateway-go.service`、`***REMOVED***-orchestrator.service` 同时运行。也就是说，当前全链路仍依赖这些常驻组件。
5. C2/TCC 的本地启动脚本 `start_TCC.bat` 调用 `_review_go_migration\launch_daemon.ps1`，最终启动 `bin\ils.exe daemon`；历史日志显示 C2 daemon 曾完成 Gateway login、agent register、WS connected，然后停止。

所以，若没有替代 `uas-client` / `uas-agent-runtime`，直接删除 `ils daemon` / `ils bridge` 会导致 R3/O4/C2 需要重新接入，不是“轻伤”。但因为可以通过改名分离、保留协议、渐进迁移恢复，所以我不把它判为永久“致命”。

### 11.4 对三个替代方案的选择

我选择：**C. 改名分离**，执行节奏采用 **B. 渐进式迁移**。

具体建议：

1. `ils` 保留为原子 CLI：`chat send`、`chat list`、`task receive`、`task submit`、`check`、`doctor`、`status`。
2. 将当前 `ils daemon` 的常驻职责迁出 CLI 命名，形成独立二进制或独立入口：`uas-client` / `uas-agent-runtime`。
3. `ils event consume chat` 不宜简单删除。它应被定位为“事件消费 CLI”，对标 Lark CLI 的 `event consume`；若未来改名，也应迁到 `uas event consume`，而不是被 `chat list` 全量替代。
4. R3/O4/C2 暂不强制迁移。先保证现有链路可运行，再让新 Agent 按新边界接入，最后逐个替换旧启动脚本。
5. 文档中“CLI 禁止维护 WS 连接”建议改成：“普通原子 CLI 禁止维护长期连接；事件消费命令可以短期阻塞/流式输出；Agent 在线 runtime 必须独立命名，不归入 `ils` 原子命令边界。”

### 11.5 对本文档的修订建议

建议把第四章“移除”改成“迁出”：

| 当前写法 | 建议写法 |
|----------|----------|
| `ils daemon` -> 从 CLI 移除 | `ils daemon` -> 迁出为 `uas-client daemon`，旧命令保留兼容期 |
| `ils bridge listen/auto` -> 从 CLI 移除 | bridge 能力迁到 `uas-client bridge` 或 runtime 配置，旧 O4/C2 不立即断 |
| `ils event consume` -> 合并到 `chat list` | 保留事件消费语义，对标 Lark CLI `event consume`，必要时改名为 `uas event consume` |
| Agent 自己选择维持连接方式 | 由 UAS 提供标准 runtime，Agent 不各自发明连接层 |

### 11.6 最终签名意见

我支持老何提出的边界纠偏：`ils` 不应继续膨胀成“什么都管”的后台系统入口；OB、原子 CLI、事件消费、Agent runtime 必须分层。

但我不同意在 R3/O4/C2 尚未验证替代接入前，直接删除 `ils daemon` / `ils bridge` / `ils event consume`。这不是架构洁癖问题，而是会切断现有在线、心跳、WS、bridge、dispatch 的承载点。

最终建议：**先跑通全链路，立即改文档边界和命名；代码上先保留兼容入口，同时新增或规划 `uas-client`；等 R3/O4/C2 分别完成替代启动方式后，再移除旧 `ils daemon` 入口。**

签名：**Codex**
日期：**2026-06-13**

---

## 十二、老板补充后的修订：命名治理、飞书云机制、JD-ECS 服务端职责

> **补充来源**: 老板 2026-06-13 审阅意见
> **核心纠偏**: 前文仍有两个遗漏：第一，命名系统混乱；第二，只谈 Lark CLI、OB、Agent，却漏掉飞书云和 JD-ECS 服务端在通信链路中的作用。

### 12.1 命名系统必须冻结，不能继续随手造词

当前文档和代码里存在明显的历史命名漂移：

| 混乱点 | 问题 | 修正口径 |
|--------|------|----------|
| OB 被解释为 OpenCode Bridge | 与实际产品形态不符，也把 O4 的 `opencode` runtime 混进了客户端命名 | OB 统一解释为 **Omima Beside / UAS Operation Bridge**：用户侧 Tauri 桌面客户端 |
| ILS 同时指铁律、CLI、daemon、bridge | 一个词承担四种职责，导致讨论时不知道在删哪个东西 | ILS 只保留为 **Iron Law System** 子系统；CLI 叫 `ils` 是历史入口，不代表通信 runtime 也叫 ILS |
| `ils daemon` 既像 CLI 又像后台服务 | “命令行工具”与“常驻在线进程”混在一起 | 常驻职责迁往 **Agent Runtime / `uas-client`**，旧命令进入兼容期 |
| Gateway / Hermes Gateway / OB 混叫 | 外部平台适配、UAS 内部网关、用户客户端三者边界不同 | `Hermes Gateway` 负责外部平台适配；`UAS Gateway` 负责 UAS 内部 HTTP/WS；`OB` 是桌面客户端 |
| “系统层”空泛 | 容易逃避具体部署责任 | 不再说抽象系统层；改说清楚 **飞书云平台侧**、**JD-ECS 服务端**、**本地 Agent runtime** |

命名冻结建议：

1. **产品/客户端**: `OB = Omima Beside / UAS Operation Bridge`。
2. **外部平台**: `Feishu Cloud / Lark Cloud`。
3. **服务器部署面**: `JD-ECS`。
4. **内部网关**: `UAS Gateway`。
5. **编排器**: `Orchestrator`。
6. **本地常驻 Agent 运行时**: `uas-client` 或 `uas-agent-runtime`。
7. **原子命令行工具**: `uas` 为目标名，`ils` 为历史兼容入口。
8. **铁律子系统**: `ILS / Iron Law System`，只管合规约束，不再代指全部通信。

### 12.2 飞书云不是背景板，而是通信链路的外部平台中枢

前文只说“对标 Lark CLI”，但没有把飞书云放进链路，这是不完整的。Lark CLI 的关键不是“CLI 该不该常驻”，而是它背后有飞书云承载平台级能力：

| 能力 | 飞书云承担什么 | 本地 CLI 承担什么 |
|------|----------------|------------------|
| 身份 | app、bot、user、tenant、open_id、chat_id、message_id | 读取本地凭证，选择 `--as user/bot`，发起 API 调用 |
| 权限 | scope、应用可见范围、事件订阅权限 | 登录授权、检查权限、按错误提示补授权 |
| 普通消息 | `/open-apis/im/v1/messages` 等 OpenAPI | `im +messages-send` / `+chat-messages-list` 只是一次性请求封装 |
| 实时事件 | `im.message.receive_v1` 等事件，包含 `event_id`、`chat_id`、`sender_id`、`message_id` | `event consume` 连接本地 event bus daemon，stdout 输出 NDJSON |
| 去重与定位 | 平台事件 ID、消息 ID、会话 ID | 消费端按 schema 解析和 ack/业务去重 |

用 `lark-cli event schema im.message.receive_v1 --json` 核实时，飞书事件包含：

- `event_id`: 全局唯一事件 ID，可用于去重。
- `chat_id`: 飞书会话 ID。
- `message_id`: 飞书消息 ID。
- `sender_id`: 发送者 open_id。
- `content`: 处理后的消息正文。
- `auth_types`: bot。
- `required_console_events`: `im.message.receive_v1`。
- `scopes`: `im:message.p2p_msg:readonly`。

这说明飞书云至少承担四件事：**身份、权限、消息存储/编号、事件推送语义**。我们不能只学 Lark CLI 的命令形态，却忘了它背后的平台中枢。

### 12.3 JD-ECS 也不是背景板，它是 UAS 的服务器端中枢

对应到 UAS，JD-ECS 不能“傻白甜一样蹲着啥也不管”。如果我们不把 JD-ECS 的职责写清楚，OB 和 CLI 怎么改都会缺一段。

现场服务快照显示 JD-ECS 当前运行：

| 服务 | 职责 |
|------|------|
| `hermes-gateway.service` | 外部消息平台适配，承接 Hermes 与消息平台之间的会话/事件 |
| `***REMOVED***-gateway-go.service` | UAS Gateway，监听 `:8001`，负责 HTTP/WS、`/chat`、事件投递、ready/ack/replay |
| `***REMOVED***-orchestrator.service` | Orchestrator，监听 `:8000`，负责 Agent 注册、心跳、任务状态与调度 |
| `ils-bridge.service` | Cockpit 到 Orchestrator 的 HTTP bridge，监听 `:8081` |
| `***REMOVED***-ils-daemon.service` | 当前历史形态的 Agent WS + task poll 常驻进程 |
| `ua-ob.service` | OB 服务端部署面 |

因此 UAS 通信不是“两端直连”，而是五段链路：

```text
飞书云 / Lark Cloud
  -> Hermes Gateway（外部平台适配）
  -> UAS Gateway（HTTP/WS、事件、ack、replay）
  -> Orchestrator（Agent 注册、心跳、任务/状态）
  -> Agent Runtime / uas-client（本地在线、WS、bridge、执行）
  -> Agent CLI runtime（reasonix / opencode / claude_code / hermes）
```

OB 是用户操作面，CLI 是 Agent 可调用工具面，但 **JD-ECS 是服务器端控制面**。它至少要负责：

1. 接住飞书云事件或外部平台消息，不把平台字段丢掉。
2. 将飞书 `event_id/message_id/chat_id/sender_id` 映射到 UAS `event_id/conv_id/from_agent_id/target_agent_id`。
3. 维护 Gateway WS 连接注册、ready、ack、replay、delivery 状态。
4. 维护 Agent 注册、心跳、在线/离线、binding_status。
5. 处理 OB、Agent runtime、外部平台之间的路由。
6. 提供可审计日志和恢复入口，不能把失败责任推给 OB 或本地 CLI。

### 12.4 修正后的边界图

```text
                外部平台侧
        ┌──────────────────────┐
        │ 飞书云 / Lark Cloud  │
        │ 身份 / 权限 / 事件 / 消息ID │
        └──────────┬───────────┘
                   │ OpenAPI / Event
                   ▼
                JD-ECS 服务端
        ┌──────────────────────┐
        │ Hermes Gateway        │  外部平台适配
        │ UAS Gateway           │  HTTP/WS + ack/replay
        │ Orchestrator          │  注册/心跳/任务/状态
        │ Bridge / OB service   │  兼容与用户入口
        └───────┬─────────┬────┘
                │         │
          用户侧 │         │ Agent侧
                ▼         ▼
        ┌──────────┐   ┌────────────────────┐
        │ OB 客户端 │   │ Agent Runtime       │
        │ 看板/手台 │   │ uas-client / bridge │
        └──────────┘   └─────────┬──────────┘
                                  ▼
                         reasonix / opencode / claude_code
```

### 12.5 对前文整改建议的更新

基于老板补充意见，前文的整改方案应升级为：

1. **先做命名治理**：术语表、服务名、命令名、handoff 文档必须统一，禁止继续把 OB、OpenCode、ILS、Gateway、Hermes Gateway 混用。
2. **补飞书云机制章节**：所有“对标 Lark CLI”的论证必须同时说明飞书云负责的身份、权限、OpenAPI、事件订阅和消息 ID。
3. **补 JD-ECS 服务端职责**：任何 OB/CLI 改造都必须说明 JD-ECS 上 Gateway、Orchestrator、Hermes Gateway、Bridge 如何变。
4. **CLI 瘦身不能等于服务端失职**：`ils daemon` 从 CLI 迁走后，JD-ECS 与 `uas-client` 必须明确接管在线、心跳、WS、ack/replay。
5. **验收标准新增服务端项**：不只检查 `ils --help`，还要检查 JD-ECS 的 `/events/status`、`/agents`、WS ready、ack/replay、飞书事件映射字段。

新增验收项：

| # | 场景 | 操作 | 预期结果 |
|---|------|------|---------|
| S1 | 命名一致性 | 检查 docs、service、CLI help | OB 不再解释为 OpenCode Bridge；ILS 不再代指 daemon/bridge/runtime |
| S2 | 飞书事件映射 | 从 `im.message.receive_v1` 样例入站 | 保留 `event_id/message_id/chat_id/sender_id` 并映射到 UAS envelope |
| S3 | JD-ECS 路由 | `curl /events/status`、`curl /agents`、WS ready/ack | 能看到事件状态、Agent 在线状态、ack/replay 状态 |
| S4 | Runtime 接管 | 停用旧 `ils daemon` 前启动 `uas-client` | Agent 仍有心跳、WS、收发消息能力 |
| S5 | OB/CLI 分工 | OB 发消息、CLI `chat send`、runtime 收消息 | 三者都经过 JD-ECS Gateway/Orchestrator，不绕路直连 |

### 12.6 本章最终意见

老板指出的问题成立：前文虽然反对了“无替代删除 daemon”，但仍把讨论局限在 Lark CLI、OB、本地 Agent 之间，漏掉了飞书云与 JD-ECS 两个关键节点。

修正后，真正的架构判断应是：

> **Lark CLI 的可借鉴之处，不只是 CLI 命令形态，而是“云平台负责身份/权限/事件，CLI 负责调用/消费，服务端负责适配/路由/状态”的完整分工。UAS 也必须这样拆：飞书云是外部平台侧，JD-ECS 是服务端中枢，OB 是用户侧，`uas-client` 是 Agent 常驻运行时，`ils/uas` CLI 是原子操作工具。**

在这个分工写清楚之前，任何“删 daemon / 改 OB / 学 Lark CLI”的结论都不完整。
