# OB v0.2 形态决策与行动计划

| 项 | 值 |
|---|---|
| 主题 | 新版 OB（Operation Bridge）功能形态、仓库关系、演进路径 |
| 作者 | Z1 (GLM-5.2) 交叉论证 |
| 决策人 | 老板 (张何东) |
| 日期 | 2026-06-23 |
| 状态 | 待老板终审 |
| 前置文档 | `docs/OB-CLI-boundary-correction-2026-06-13.md`、`docs/specs/ob-cockpit-brain-loop-v0.0.2.md`、`docs/decisions-20260623-keeper-llm-and-workplan.md`、`omima-cockpit/DESIGN.md` |

---

## 0. TL;DR

- OB = **用户通讯手台（user→agent）+ 信息看板（agent→user 可见性）**。用户是老板/老何，不是 Agent。
- 形态：**Tauri 桌面应用（完整形态）+ PWA（移动端降级形态）**，靠 transport 抽象层共存。
- 仓库：omima-cockpit 与 `union_agents/cmd/ob` **不是二选一**。前者是客户端，后者是 HTTP 服务端部署面（`ua-ob.service`）。**客户端+服务端分离**。
- 演进：剥离越界职责（Phase 0）→ 抽 transport 接口（Phase 1）→ 出 PWA 构建目标（Phase 2）。Tauri 不弃，PWA 是叠加不是替换。
- 本文档**只落决策与计划，不动代码**。

---

## 1. 事实基础（论证前提）

### 1.1 两套 OB 实现的真实关系

经代码与 git 历史核实，二者不是竞争关系，是**客户端 + 服务端**：

```
omima-cockpit (Tauri GUI, 用户操作面)
   │
   │  HTTP /api/agents, /api/tasks   ←  fetch_orchestrator_data (lib.rs:122-123)
   │  HTTP /chat                      ←  send_gateway_chat (lib.rs:256, 经 Gateway 8001)
   │  WS   /ws                        ←  listen_gateway_ws  (lib.rs:465, 经 Gateway 8001)
   ▼
cmd/ob (Go HTTP :19800, ua-ob.service)  ←  OB 服务端部署面
   │
   │  代理 / 聚合
   ▼
Gateway (8001) + Orchestrator (8000)
```

证据：
- `omima-cockpit/src-tauri/src/lib.rs:122` — `fetch_orchestrator_data` 打 `http://***REMOVED***:19800/api/agents`，即 cmd/ob
- `omima-cockpit/src-tauri/src/lib.rs:256` — `send_gateway_chat` 直打 Gateway 8001，不经 cmd/ob
- `union_agents/cmd/ob/main.go:264` — `handleAgents` 优先打 Gateway `/events/status`，回退 orchestrator
- `union_agents/docs/go-code-standard.md:208` — `ua-ob.service` 端口 19800，是 JD-ECS 部署事实

**结论**：cmd/ob 承担"OB HTTP 服务端部署面"职责，给远程访问、给 omima-cockpit 做数据聚合代理。它不是 PoC，不能废弃。但它混入了越界职责（见 §1.3）。

### 1.2 omima-cockpit 完成度（非空壳）

`D:\omima_beside\omima-cockpit`，已实现到 design freeze（DESIGN.md 2026-06-22）：

| 模块 | 文件 | 完成度 |
|---|---|---|
| 设计系统 | `DESIGN.md` + `src/global.css` | 冻结，7 屏 inventory，单源 token |
| Shell + sidebar | `src/main.js` (14KB) | 完整，agent 列表轮询、splash→wizard→shell |
| 通讯手台 | `src/chat.js` (46KB) | 完整：markdown、typing、发送中/已送达/失败重发、localStorage 持久化、WS 双通道、event ack/replay、WS 状态指示 |
| 信息看板 | `src/dashboard.js` (18KB) | 完整：KPI、UAS 链路 flow、Agent 状态、boundary、任务列表 |
| 事件复盘 | `src/timeline.js` (12KB) | 完整 |
| 配置向导 | `src/wizard.js` (42KB) | 完整，含 SSH 自检 |
| Tauri Rust 层 | `src-tauri/src/lib.rs` (34KB) | 22 个 invoke 命令 |

已编译：`src-tauri/target/release/omima-cockpit.exe` 存在。

### 1.3 越界职责（两套实现都有）

文档 `OB-CLI-boundary-correction §3.2` 明令：**OB 禁止直接操作 Git、直接改代码、直接执行系统命令**。

| 位置 | 越界项 | 状态 | 处置 |
|---|---|---|---|
| `cmd/ob/main.go:160` `handleCreateTask` | 跑 `ils enrich` 子进程做铁律检查 | 活 | 剥离（ILS 归服务端/Agent） |
| `cmd/ob/main.go:235` `handleEnrich` | 直接调 `ils enrich` | 活 | 剥离 |
| `lib.rs:186` `dispatch_task` | 直接 POST orchestrator 建任务 | **死代码**（chat.js 改走 send_gateway_chat） | 删 |
| `lib.rs:864/918/939` `git_worktree_*` ×3 | OB 执行 git 命令 | **死代码**（无调用方） | 删 |
| `lib.rs:394` `nudge_creator` | 等价 send_chat | **死代码** | 删 |
| `lib.rs:959` `open_design_window` | 开窗 | **死代码** | 删 |
| `lib.rs:625` `test_ssh_connection` | TCP 探测 | 活（wizard 用） | 保留，定性为"配置自检"，仅 Tauri 可用 |

### 1.4 仓库状态（关键事实）

```
remote: https://github.com/Porphyrioon/union_agents.git （单一 remote，两个工作区共用）
```

| 工作区 | 分支 | 内容 | 远程 |
|---|---|---|---|
| `D:\ua-workspaces\union_agents` | `master` | union_agents 主代码，含 `cmd/ob` | origin/master |
| `D:\omima_beside` | `codex/ob-cockpit-standalone-20260615` | 仅 `icons/` + `omima-cockpit/`，孤儿分支 | origin/codex/ob-cockpit-standalone-20260615 |

- omima-cockpit 引入于 commit `7c93259 feat: publish zhangwo cockpit standalone`
- `7c93259` **未合并进 master**（`git branch --contains` 无输出）
- standalone 分支根目录只有 `icons/` 和 `omima-cockpit/`，与 master 内容互不相交
- 这就是 `handoff-z1-ob-desktop-cleanup-20260621.md` 所说"remote Porphyrioon/ua-desktop does not resolve"的真相：不是远程不通，是 omima-cockpit 在孤儿分支上，跟主代码线没接上

**待老板拍板的问题**：omima-cockpit 长期归属——留在 standalone 分支、合进 master、还是独立成仓。此项**不阻塞 v0.2 技术演进**，但阻塞发布流程。

---

## 2. 交叉论证记录

每个命题经受最强反驳检验。**3 处初始判断被修正**——这是论证的价值所在。

### 2.1 命题：废弃 `union_agents/cmd/ob`

| | |
|---|---|
| 初始主张 | cmd/ob 是 PoC，omima-cockpit 更完整，应废弃 |
| 最强反驳 | `decisions-20260623` §3 Phase 1.3 排了"OB WS 重连健壮化"针对 `cmd/ob/wsclient.go`；`audit-z1-global` 把 cmd/ob 列生产入口；`lib.rs:122` 证明 omima-cockpit 打 `:19800` 即 cmd/ob |
| 反驳成立？ | **成立**。cmd/ob 是 OB HTTP 服务端部署面（`ua-ob.service`），不是桌面客户端 PoC |
| **修正结论** | 不废弃。剥离越界职责（ILS、task:create 内嵌逻辑），保留 HTTP 服务端部署面。客户端+服务端分离 |

### 2.2 命题：删 `dispatch_task`（OB 不建任务）

| | |
|---|---|
| 初始主张 | 按"通讯手台"定义，用户只发 chat，任务由服务端解析 |
| 最强反驳 | `OB_GUIDE §4.2` 方式 1 明确"OB 页面发任务"；老板工作流就是选中 Agent 写任务书发送；cmd/ob `handleCreateTask` 跑 ILS 后 dispatch 是有意的"发前合规" |
| 反驳成立？ | **成立**。"通讯手台"不等于"只能发纯文本"。任务书是消息的一种形式 |
| **修正结论** | 保留派任务能力。但 ILS enrich/check 从 OB 移除——铁律是服务端/Agent 的事，OB 不在客户端跑本地 `ils` 子进程。OB 只负责把结构化内容发给服务端 |

### 2.3 命题：transport 抽象让 Tauri 与 PWA 对等共存

| | |
|---|---|
| 初始主张 | 抽接口，两套实现，对等 |
| 最强反驳 | iOS PWA 后台 WS 5 分钟被杀；omima-cockpit 用 Rust WS + replay 正是绕此限制，PWA 无等价；localStorage 隐私模式可能被清 |
| 反驳成立？ | **部分成立，不致命**。PWA 前台时靠 WS，后台靠 replay 补拉，消息不丢但实时性降级 |
| **修正结论** | transport 抽象成立，但**不对等**。Tauri 是完整形态，PWA 是降级形态。设计文档与用户提示必须写明能力差异 |

### 2.4 命题：PWA 是移动端正确选择

| | |
|---|---|
| 主张 | App 商城有阻塞，PWA 绕开 |
| 反驳 | iOS PWA 推送需 16.4+ 且装主屏；后台存活严苛；iPhone 体验打折；Tauri Mobile 能出原生但要过审 |
| 反驳成立？ | 成立但可接受。这是阶段性决策，Tauri Mobile 是后路 |
| **结论** | 成立。风险记入：iOS PWA 是降级体验，需向用户明示"保持前台或定期打开"。transport 抽象为未来 Tauri Mobile 留 `tauriMobileTransport` 接口位 |

### 2.5 命题：两套仓库现状

| | |
|---|---|
| 事实 | 共用 remote，omima-cockpit 在孤儿分支 `codex/ob-cockpit-standalone-20260615`，未合 master |
| 结论 | 不需论证对错，是待澄清事实。老板已答"不知道远程啥情况"——此项留作 §5 待办 |

---

## 3. 决策

### D1. 产品定义
OB = 用户通讯手台（user→agent）+ 信息看板（agent→user 可见性）。用户是老板/老何。OB 不做编排、不做铁律、不操作 Git、不执行 shell。

### D2. 形态
Tauri 桌面应用（完整形态）+ PWA（移动端降级形态），transport 抽象层共存。Tauri 不弃，PWA 是叠加。

### D3. 客户端+服务端分离
- **客户端** = `omima-cockpit`（Tauri GUI + Vite 前端 + Rust IPC 层）
- **服务端部署面** = `union_agents/cmd/ob`（Go HTTP :19800，`ua-ob.service`），做数据聚合代理与远程访问入口
- 两者经 HTTP API 通信，不共享代码

### D4. transport 抽象（核心架构）
前端 `invoke()` / `tauriListen()` 抽成 `transport` 接口，两套实现：
- `tauriTransport` — 桌面用，走 Rust IPC（WS 后台保活、本地 TCP 探测、文件配置）
- `httpTransport` — PWA 用，走 HTTP + 浏览器 WS + IndexedDB

能力差异明示（非对等）：

| 能力 | tauriTransport | httpTransport |
|---|---|---|
| WS 实时收消息 | ✅ Rust WS 后台保活 | ⚠️ 浏览器 WS，前台有效 |
| 消息不丢 | ✅ WS + replay | ✅ 靠 replay 前台补拉 |
| 本地 TCP 探测 | ✅ | ❌ 浏览器无原始 TCP |
| 配置持久化 | app_config_dir 文件 | IndexedDB |
| WS 穿透 mixed-content | ✅ Rust 直连 | 需部署 HTTPS + wss |

### D5. 越界职责剥离
- `cmd/ob`：移除 `handleCreateTask` 内 ILS 调用、`handleEnrich`。保留 task 派发 API 但不再客户端跑铁律
- `lib.rs`：删除 `dispatch_task`/`git_worktree_*`×3/`nudge_creator`/`open_design_window`（全死代码）。保留 `test_ssh_connection`，定性为配置自检，仅 Tauri 可用
- 派任务能力保留（OB 发结构化任务书消息 → 服务端解析建 task），但 ILS 检查移到服务端

### D6. 仓库归属（待老板定，不阻塞技术演进）
omima-cockpit 当前在孤儿分支 `codex/ob-cockpit-standalone-20260615`。三个选项：
- A. 留 standalone 分支，作为长期独立工作线
- B. 合进 master（需处理目录结构：`omima-cockpit/` 进 union_agents 根，或 `desktop/omima-cockpit/`）
- C. 独立成仓

老板答"不知道远程啥情况"——此项降为 §5 待办，不阻塞 v0.2。

---

## 4. 行动计划（分阶段，每阶段独立可验）

### Phase 0: 越界剥离（低风险先行）
**目标**：清掉死代码与越界逻辑，不动架构。

| # | 任务 | 文件 | 验收 |
|---|---|---|---|
| 0.1 | 删 lib.rs 死代码 | `dispatch_task`/`git_worktree_*`×3/`nudge_creator`/`open_design_window` | `cargo build` 通过，`invoke_handler!` 列表相应缩减 |
| 0.2 | cmd/ob 剥 ILS | `handleCreateTask` 移除 `runILSCheck`，`handleEnrich` 删除 | `go build ./cmd/ob` 通过，`/api/enrich` 返回 410 或移除路由 |
| 0.3 | cmd/ob task 派发保留但去铁律 | `buildTask` 不再附 `ils_pass` | task 派发链路功能不破 |

**风险**：低。全是删死代码 + 移除客户端子进程调用。`test_ssh_connection` 不动。

### Phase 1: transport 抽象
**目标**：前端不再硬绑 Tauri IPC，为 PWA 铺路。

| # | 任务 | 验收 |
|---|---|---|
| 1.1 | 定义 `transport` 接口（src/transport/index.js），覆盖现有 22 个 Rust 命令的语义面 | 接口文档，每个方法有 Tauri/HTTP 两实现签名 |
| 1.2 | 实现 `tauriTransport`（封装现有 invoke/tauriListen 调用） | chat.js / dashboard.js / main.js / wizard.js 改用 transport，桌面端行为不变 |
| 1.3 | 实现 `httpTransport`（fetch + 浏览器 WS + IndexedDB） | 浏览器直接打开 vite dev server 能跑通 chat 全链路（chat.js 已有 browser WS dev fallback，补齐 dashboard/wizard 的 HTTP 实现） |
| 1.4 | 启动时探测环境选 transport | Tauri 环境用 tauriTransport，浏览器用 httpTransport |

**风险**：中。chat.js 已有 dev fallback（browser WS），但 dashboard/wizard 的 invoke 调用需逐一改写。建议先改 chat.js 验证模式，再铺开。

### Phase 2: PWA 构建目标
**目标**：产出可安装的 PWA。

| # | 任务 | 验收 |
|---|---|---|
| 2.1 | 加 `manifest.webmanifest` + icon | Lighthouse PWA 可安装 |
| 2.2 | 加 service worker（缓存壳 + 离线降级） | 离线打开不白屏，显示上次数据 |
| 2.3 | HTTPS 部署（PWA 前置条件） | Gateway 需配 wss://，或 PWA 部署在 HTTPS 反代后 |
| 2.4 | IndexedDB 配置层（替代 app_config_dir） | wizard 配置在 PWA 模式可存取 |
| 2.5 | iOS 降级提示 | 检测 iOS PWA，提示"保持前台以接收消息" |

**风险**：中高。wss 证书、service worker 缓存策略、iOS 兼容性都有坑。建议先出 Android PWA 验证，iOS 后跟。

### Phase 3: 仓库归属收口（待 D6 决策）
**目标**：解决 omima-cockpit 孤儿分支问题。

依赖 D6 老板定方向。无论 A/B/C，都要：
- 确认 omima_beside 工作区的远程同步状态
- 决定 standalone 分支命运（保留/合并/独立）
- 若合 master，设计目录结构与 CI 影响

---

## 5. 待办与开放问题

| # | 问题 | 负责人 | 阻塞性 |
|---|---|---|---|
| Q1 | omima_beside 仓库远程同步状态（老板"不知道"） | 老板核查 | 不阻塞 v0.2 技术，阻塞发布 |
| Q2 | D6 仓库归属（A/B/C） | 老板定 | 不阻塞 Phase 0-2 |
| Q3 | PWA 部署的 HTTPS/wss 证书来源 | 待定 | 阻塞 Phase 2.3 |
| Q4 | `union_agents/cmd/ob` 的 Phase 1.3（WS 重连健壮化，decisions 文档已排）与本计划的关系 | 待澄清 | 并行项，不冲突 |
| Q5 | omima-cockpit 设计系统已 freeze（6-22），v0.2 是否需要新增屏幕（如 PWA 安装引导） | 设计侧 | Phase 2 触发 |

---

## 6. 不在 scope

- OB 不做任务编排、不做铁律检查（ILS 由 Agent/服务端调用）
- OB 不做 Git 操作、不执行 shell
- OB 不直接管理 Agent runtime（那是 `uas-client` 的事）
- 不重构 omima-cockpit 设计系统（已 freeze）
- 不动 `cmd/ob/wsclient.go` 的 WS 重连逻辑（归 decisions Phase 1.3，与本计划并行）

---

## 7. 论证诚信声明

本文档 §2 记录了 3 处初始判断被反驳修正的过程。这些修正是论证的实际产出：
1. "废弃 cmd/ob" → 修正为"客户端+服务端分离"（反驳来自 lib.rs:122 + decisions/audit 文档）
2. "删 dispatch_task" → 修正为"保留派任务，剥客户端 ILS"（反驳来自 OB_GUIDE §4.2）
3. "transport 对等" → 修正为"Tauri 完整形态 + PWA 降级形态"（反驳来自 iOS PWA 后台限制）

未修正的命题（2.4 PWA 选择、2.5 仓库现状）也经受了对立检验，结论稳健。

---

— Z1, 2026-06-23
