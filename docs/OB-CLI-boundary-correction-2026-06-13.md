# OB / CLI 功能边界修正定义

> **状态**: 草案待审 —— 需小寇论证"伤害程度"与"不做时的替代路径"  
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
| OB | OpenCode Bridge，Tauri 桌面客户端，用户通信手台 |
| CLI | Command Line Interface，`ils` 命令行工具 |
| ILS | Iron Law System，铁律系统，任务合规检查 |
| UAS | UnionAgents System，整体系统代号 |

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
