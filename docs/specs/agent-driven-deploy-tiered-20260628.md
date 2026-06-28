# 分层部署 + Agent 驱动 onboarding 设计 Spec

| 项 | 内容 |
|---|---|
| 作者 | C1 (Claude Opus 4.8) |
| 日期 | 2026-06-28 |
| 性质 | 用户部署与 onboarding 架构 spec；编码前依据，不写代码 |
| 触发 | 用户 2026-06-27/28 定调：要稳定、多基地 opt-in、本地必须独立可用、agent 驱动部署 |
| 上游 | `D:\OMIMA\docs\omima\architecture\omima-uas-fusion-and-life-memory-20260627.md`、`asset-substrate-and-user-seats-v0.0.2.md` §4.6 节点矩阵 |
| 现状基线 | `union_agents/deploy/`：systemd unit（gateway/orchestrator/brain/agent-template）+ `schema.sql` + env 模板 + handoff 文档。**当前 = 手工 runbook**，本 spec 将其自动化 |
| 关键反转 | **推翻 v0.0.2 §4.6「Basic 标配 = 2无影云+1本地」**：本地单机是地板（必须独立全功能），多基地是 opt-in 延展 |

---

## 0. 范围与诚实声明

- 本文定义部署形态、分层、agent 驱动模型、Postgres 选型、防卡死机制。**不写代码。**
- 现状基线基于实际核验：`deploy/` 是手工 systemd + schema.sql + handoff，无 cloud-init / bootstrap / 声明式 provisioning。
- 诚实底线：多节点部署不可能"永不失败"。本设计的目标是**永不卡死**——每个失败收敛到「自动恢复」或「清晰可操作卡片」，绝不出现冻死的进度条。复杂度是真实风险（§7）。

---

## 1. 最高原则：本地是地板，多基地是延展

| 原则 | 内容 |
|---|---|
| **本地必须独立全功能** | 用户下载一个包、本地安装，OMIMA 全功能（vault / spark / memory / 决策 / 本地 agent）即可用。无 SSH、无 ECS、无 gossip、无网络依赖于核心功能 |
| **多基地 = opt-in 延展** | 多 ECS / 副本 / gossip 是用户的多样性选择，不是强制要求。用户可能拥有什么，我们左右不了——只推荐，不强制 |
| **复杂层不挡地板** | 多基地再怎么卡，永远不影响 Tier 0 本地核心产品的可用性 |

> 这条反转的回报：必须稳的那层部署面 ≈ 零；复杂的那层是可选 + agent 驱动，其脆性被隔离在核心产品之外。

---

## 2. 三层部署模型

| 层 | 定位 | 部署方式 | 复杂度 | 稳定性要求 |
|---|---|---|---|---|
| **Tier 0 本地单机** | 地板，必须铁稳 | 一个包，本地安装，内置 Postgres，单节点 substrate | ≈ 零 | **不容失败** |
| **Tier 1 无影云（推荐）** | 延展，blessed path | GUI 装 hermes/openclaw → 本地 agent 发指南 → on-node agent 本地落实 | 中（opt-in） | 失败不影响 Tier 0 |
| **Tier 2 Pro / 自有 ECS** | 技术用户自管 | SSH 或自理，本地 agent 可辅助 | 高 | 不为大众优化 |

### 2.1 一个包（回答"一个还是几个包"）

用户只下载**一个东西**：本地控制端（掌斡桌面 = OB + 本地 Agent + 部署器 + 内置 Postgres + 单节点 substrate）。

ECS 节点**不下载任何东西**——由 on-node agent 自己装（Tier 1）或本地 agent 推（Tier 2）。

---

## 3. Agent 驱动部署模型（Tier 1 核心，最短路径）

**不用 SSH 编排推二进制**（脆）。改为 **agent-on-node 指令驱动**：

```
1. 用户买无影云（我们给推荐理由，§6）
2. 用户在无影云 GUI 装 hermes 或 openclaw agent（云桌面登录即装，零 SSH）
3. 本地 agent 把「部署指南」通过已验证通信层（Gateway/Hermes）发给 on-node agent
4. on-node agent 在节点本地执行：装 Postgres 容器、拉 substrate binary、写 systemd、跑 schema、加入 gossip
5. on-node agent 本地自愈、本地重试、把每步状态回报本地 agent
6. 本地 agent 聚合状态，给用户看进度 / 卡片
```

**为什么这是最短路径**：
- 不造新的 SSH 编排层，**复用刚跑通的通信层**当部署控制信道
- provisioning 是 on-node agent 本地跑 shell——本地自愈，不受 SSH 会话脆性拖累
- 符合 dogfood 原则（hermes 即 worker）；部署 = 发给 agent 的一个任务，不是脚本

**铁律约束**：部署器 / on-node 执行器是 Go binary 或 agent skill，**不是手搓 py 胶水、不是 ansible**（违反全 Go + 禁 py-glue 铁律）。on-node agent 走 hermes plugin/skill 合法路径。

---

## 4. Postgres 选型（用户授权 C1 按"稳定"定）

| 场景 | 方案 | 理由 |
|---|---|---|
| **Tier 0 本地** | 随包内置钉死版本 Postgres 二进制，应用作为子进程托管，数据落应用目录 | 零系统安装、零管理员、零服务配置——本地最稳形态 |
| **Tier 1/2 远程节点** | on-node agent 装钉死版本容器镜像（`postgres:16-pinned`） | 一次 pull、版本锁死，把最脆的一步塌缩成单个幂等步，远小于 apt 跨异构 ECS 的失败面；代价是 preflight 多一项"确保容器运行时" |

**统一原则**：本地与节点跑**同一套 substrate**，只是 1 节点 vs N 节点。一套 schema、一套代码，本地 = 单节点版。不维护两套 = 稳定性本身。

---

## 5. 防卡死机制（"永不卡死"而非"永不失败"）

主要作用于 Tier 1+（可选层），因此**永不阻挡 Tier 0 地板**。

### 5.1 声明式幂等收敛，不是线性脚本
每节点有**目标态**（binary 版本、systemd 装好+启用、Postgres 在跑、schema 已迁移、env 已设、gossip peer 列表）。执行器**探测当前态 → 算差 → 只补缺的**。某步挂了，重跑自动续（前序步幂等探测秒过）。头号防卡死机制。

### 5.2 动手前 preflight
逐节点先验：节点可达、sudo 可用、arch=amd64、磁盘够、出网能拉镜像、端口（5432/网关口）没占、容器运行时在。**不满足 fail-fast + 给具体补救**，绝不半截下手。

### 5.3 逐节点隔离 + 优雅降级
节点并行独立，一个挂不挡其他。接 [[project_role_phase_change_resilience]]：若启用 gossip（opt-in），最小 3 节点，2/3 起来即降级可用 + 后台补第 3 个。用户看到的是"2/3 就绪，可用，补节点中"，不是 all-or-nothing。

### 5.4 阻塞分类 + 有界处理
每步：超时 + 有界退避重试 → fallback（换镜像源）→ 仍卡住就**停下该步、弹清晰卡片**（[重试][换源][跳过此节点][看日志]）。**永不无限 spin**。常见情况 on-node agent 先本地自愈（重试瞬断、切镜像、清半装残留）再升级给用户。

### 5.5 幂等积木已存在
`deploy/` 的 systemd unit + `schema.sql` 已是积木，执行器只是可靠地推它们。**`schema.sql` 必须改成迁移安全**（`CREATE IF NOT EXISTS` / 版本化迁移），重跑不洗数据。

---

## 6. 无影云推荐理由（对外话术，不强制）

我们只**推荐**无影云，左右不了用户拥有什么。推荐理由：

1. **「只进不出」= 天然防泄漏**，与 OMIMA「数字主权 + 出境检查官」哲学同构（v0.0.2 §4.6）
2. **云厂商可信度背书**——「安全模型由阿里云无影底层背书」，对普通用户消除"AI 偷我数据"恐惧最有效
3. **2H4G 甜点规格**，刚好够 Go substrate + Postgres
4. **GUI 装 agent 零门槛**——云桌面登录即装，避开 SSH，接 §3 最短路径

---

## 7. 真实风险

1. **Postgres-on-fresh-node 是最高风险步**（远程）——钉死容器是缓解，但加容器运行时依赖（preflight 兜底）。
2. **跨云异构**（无影云 / 阿里云 / JD-ECS / 自有）—— preflight 必须**探测不假设**。
3. **无影云「只进不出」与部署的兼容性需实测**——让无影云安全的属性（数据进得去出不来），需确认 on-node agent 能正常拉镜像 / 回报状态（被挡的应是 exfil 不是正常出网，但要验，别想当然）。
4. 复杂度是新增的、未验证的子系统。Tier 1+ 与融合文档 §5.2 复制层同属"通信通 ≠ 它也稳"——**靠 Tier 0 地板隔离风险**，是本设计的根本缓解。

---

## 8. 落地顺序（编码依据，本文不执行）

1. **Tier 0 先做透**：本地一个包 + 内置 Postgres + 单节点 substrate 全功能。这是地板，先铁稳。
2. ~~`schema.sql` 改迁移安全（幂等重跑）。~~ **已完成（2026-06-28）**：`union_agents-ob-m1` worktree（master 分支）commit `dd686f8`，将 `deploy/schema.sql` 由原始 `pg_dump` 快照改写为幂等版本（`CREATE ... IF NOT EXISTS` / `CREATE OR REPLACE FUNCTION` / 约束加 `DO $ BEGIN ... EXCEPTION WHEN duplicate_object OR duplicate_table OR invalid_table_definition THEN NULL; END $;`），并在 H6 上用一次性 `pgvector/pgvector:pg15` 容器做了真实两轮 apply 验证（0 报错、数据不丢、约束数稳定 63 个不重复）。
3. on-node 执行器（Go binary 或 hermes skill）+ 声明式目标态 + 探测/算差/收敛。
4. preflight 清单 + 阻塞分类有界处理 + 自愈链。
5. 本地 agent ↔ on-node agent 的部署控制协议（复用 Gateway/Hermes 通信层，发指南 + 收状态）。
6. Tier 1 无影云 blessed path 端到端跑通（含 2/3 降级）。
7. Tier 2 Pro/自有 ECS 支持（SSH 或自理），不为大众优化。

顺序原则：**先把本地地板做到不容失败，再做可选的多基地延展。** 不从多节点编排开始。

---

签名：**C1 (Claude Opus 4.8)**，2026-06-28

> 本文为部署架构 spec，未运行部署代码。现状基线基于 2026-06-28 实际核验（`deploy/` 为手工 systemd + schema.sql + handoff，无自动化 provisioning）。Postgres 选型与分层模型为 C1 按"稳定优先"决策（用户授权）。实现留给后续任务。
