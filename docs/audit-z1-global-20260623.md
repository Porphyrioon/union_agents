# Z1 全局审视报告 — union_agents 仓库结构与漏洞

**日期**：2026-06-23
**审查者**：Z1 (GLM-5.2)
**范围**：`D:/ua-workspaces/union_agents` 全仓（Go，module `github.com/konspace/***REMOVED***-go`）
**方法**：codegraph 索引（`codegraph init`，228 文件/3828 节点/9084 边）+ `codegraph callers/query/explore` 精确复核 + `go build`/`go vet` + 源码逐包审视
**模式**：只读只审，未改任何代码

---

## 0. 仓库全貌

- **module**：`github.com/konspace/***REMOVED***-go`，Go 1.25.0
- **规模**：24 个包，105 个 `.go` 文件
- **编译/vet**：`go build ./...` 通过，`go vet ./...` 通过，0 error
- **测试覆盖**：仅 `cmd/ils`（10 测试文件）和 `packages/asset-substrate`（含 e2e）有像样覆盖；多数核心包 0 测试（见 §3）

---

## 1. 依赖图谱

### 1.1 两层架构分层

```
┌─────────────────────────────────────────────────────────┐
│  cmd/ 层 (7 个二进制入口)                                  │
│  brain · gateway · hermes-bridge · ils · ob ·           │
│  orchestrator · uas                                      │
└───────────────┬─────────────────────────────────────────┘
                │ import
┌───────────────▼─────────────────────────────────────────┐
│  internal/ 层 (核心实现，不可外部依赖)                      │
│  agent · boundary · db · gateway · ironlaw · models ·    │
│  orchestrator · protocol · uasclient                     │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│  packages/asset-substrate (Sprint 1/2 交付)               │
│  substrate · protocol · decision · lifememory ·          │
│  quorum · agents/{anniversary_keeper, memory_keeper}     │
│                                                           │
│  ⚠ 孤岛：无任何 internal/ 或 cmd/ 包依赖它（见 §2.2）       │
└─────────────────────────────────────────────────────────┘
```

### 1.2 internal/ 层内部依赖

```
cmd/orchestrator ─→ internal/orchestrator ─→ internal/ironlaw  (铁律闸门)
cmd/gateway      ─→ internal/gateway
                 ─→ internal/db, internal/boundary
cmd/ils          ─→ internal/uasclient (6 文件引用)
                 ─→ internal/agent, internal/boundary, internal/ironlaw
cmd/uas          ─→ internal/agent, internal/boundary
cmd/brain        ─→ internal/uasclient
```

### 1.3 asset-substrate 内部依赖（含 §2.3 反向依赖问题）

```
e2e ─→ substrate, decision, lifememory, protocol, quorum, agents/*
anniversary_keeper ─→ protocol, lifememory
memory_keeper ─→ lifememory
              └─→ anniversary_keeper  ⚠ 反向依赖（见 §2.3）
```

---

## 2. 重大问题与漏洞

### 2.1 🔴【严重】git 历史中泄露 DeepSeek API Key，未清除

**证据**：
- `gitleaks-report.json` 记录：`.env` 第 1 行曾含 `API_KEY=***REMOVED***`，commit `a3b3e65`（作者 TCC，2026-06-04）
- 当前工作区 `.env` 已移除该 key，但 **`git show a3b3e65:.env` 仍可完整提取**
- `.gitignore` 有 `.env` 规则，但对已跟踪文件无效（先提交后加 ignore）
- `.env` 当前仍被 `git ls-files` 跟踪，且含 `DB_PASSWORD`/`AUTH_SECRET`/`AUTH_PASSWORD`/`GATEWAY_PASSWORD` 等真实凭据

**风险**：任何能 clone 仓库的人可从历史取出 DeepSeek key 并盗用余额；当前 .env 里的库密码/网关密码也随每次 commit 持续泄露。

**修复（需用户拍板执行，因涉及 history rewrite）**：
1. 立即在 DeepSeek 控制台吊销 `***REMOVED***`
2. `git rm --cached .env`，确认 `.gitignore` 生效
3. 用 `git filter-repo` 或 BFG 清除历史中的 `.env`，force push
4. 轮换 .env 内所有凭据（DB/AUTH/GATEWAY password）
5. 通知所有 clone 方重新 clone

### 2.2 🟠【高】asset-substrate 是孤岛，Sprint 2 成果未接入主系统

**证据**：`grep -rn "packages/asset-substrate" --include="*.go" internal/ cmd/` → **零命中**。

asset-substrate（含我上轮审的 Sprint 2 全部交付：audit chain、quorum、decision、agents）没有任何 `internal/` 或 `cmd/` 包引用它。主系统（orchestrator/gateway/ils）跑的是 `internal/orchestrator` + `internal/ironlaw` 那套，与 asset-substrate 完全平行。

**风险**：
- Sprint 2 验收清单 12/12 全过，但验收的代码不在生产路径上。demo 能跑通是因为 e2e 测试自闭环，主系统实际未用。
- 存在两套并行的"任务分发 + 铁律"实现：`internal/ironlaw`（生产用）vs `packages/asset-substrate/decision`（demo 用），长期会漂移。

**建议**：明确 asset-substrate 的定位——是替换 internal/ 的新一代 substrate，还是纯 demo？若前者，需规划 internal/ → packages/ 的迁移路径；若后者，应在 spec 标注"demo-only，不入生产"。

### 2.3 🟠【高】memory_keeper 反向依赖 anniversary_keeper，违反席位对等

**证据**：`packages/asset-substrate/agents/memory_keeper/agent.go:9` import 了 `anniversary_keeper`，9 处引用其 `CollaborationRequest`/`CollaborationResponse` 类型。

**问题**：
- 席位协作应是 P2P 对等关系，请求/响应类型不应由某一个席位独占定义
- 现状：memory_keeper 编译期硬绑 anniversary_keeper，无法独立复用；若新增第三个席位，要么继续污染 anniversary_keeper，要么大改
- 这也使得 anniversary_keeper 成了事实上的"协议中心"，与"去中心席位"设计意图冲突

**修复**：把 `CollaborationRequest`/`CollaborationResponse` 提升到 `packages/asset-substrate/protocol/collab.go`（或独立 `collab` 包），两个 agent 都依赖协议包，互不依赖。

### 2.4 🟠【高】铁律核心包 internal/ironlaw 零测试

**证据**：`find . -path "*ironlaw*" -name "*_test.go"` → 空。

`ironlaw.ValidateTaskBeforeDispatch` 是 orchestrator 的入队闸门，**有 2 个 callers**（codegraph 复核，先前报告漏了 1 个）：
- `internal/orchestrator/intake.go:164` `CreateTask`（生产路径）
- `cmd/ils/main.go:144` `cmdCheck`（ils CLI `ils check` 子命令）

它含 5 条规则（context 必需、capability 归属、任务粒度、破坏性操作锁、验收必需），**一条都没被测试覆盖**。

**已知脆弱点**（读源码即见，无需运行）：
- `validator.go:9-19` `gateExemptTaskTypes` 让 `chat`/`review`/`audit`/`research` 等 9 类任务**跳过 Rule 1/4/5**，仅跑 Rule 3。注释说为 "OB chat:send HTTP fallback"，但豁免面过宽——`deployment` 类型竟也豁免 Rule 4（破坏性操作锁），与铁律相悖
- `checkRule4ScopeLock` 仅靠正则 `删|drop|truncate|clear|wipe|purge` + 数据库关键词匹配，中文"删除"命中但"清空数据"不命中 `clear`（因为是中文），易绕过
- `checkRule3TaskGranularity` 的串行连接词列表（然后/接着/...）硬编码，新连接词不覆盖

**建议**：这是全仓测试投入产出比最高的地方。先补 Rule 1/4/5 的正向+反向用例，再收窄 `deployment` 豁免。

### 2.5 🟡【中】boundary 的 Verification 是摆设

**证据**：`internal/boundary/boundary.go:34` 定义了 `Verification{Area, Command, Expect}` 结构，`:107` 填充了验证项列表，但全仓 grep 无任何代码 `exec` 或调用这些 Command —— 它们只是 JSON 输出给人看，从未被执行。

**风险**：boundary 报告声称"可验证"，实际不验证。若运维依赖这些项做巡检，会得到虚假的"通过"。

**建议**：要么实现一个 `RunVerifications()` 真正 exec Command 并比对 Expect，要么在文档明确"Verification 仅为人工检查清单，系统不自动执行"。

### 2.6 🟡【中，已修正】gateway `randString` panic —— 实为 fail-loud 安全设计，降级为非阻塞

**证据**（codegraph 精确定位）：
- panic 在 `internal/gateway/handler.go:789` 的 `randString` 函数（非先前误报的 :791 / generateToken）
- `randString` 用于 mint 签名密钥 / app_id / connection_id，3 个 callers：`RegisterClient`、`RegisterAgent`、`newConnectionID`，均在 HTTP handler 路径
- 注释明确写：`// crypto/rand should never fail; if it does, fail loud rather than emit weak secrets.`

**修正先前判定**：上轮报告建议"改 500 错误响应"——**这是错的**。`randString` 生成的是身份签名密钥，若 rand 失败还继续返回弱密钥，攻击者可伪造任意 agent/client 身份。fail-loud（panic）在此是安全正确选择，比返回弱密钥危害小得多。

**保留的观察（非阻塞）**：panic 在 HTTP handler 路径会 crash 整个 gateway 进程、断所有连接。若要兼顾安全与可用性，可改为：rand 失败时拒绝该次注册请求（返回 503）并告警，而非 crash 全进程。但当前实现的安全性没问题，优先级低。

**结论**：从"应修复"降级为"非阻塞观察"。先前报告此处判定错误，已修正。

---

## 3. 测试覆盖矩阵

| 包 | 测试文件数 | 关键性 | 风险 |
|----|----------|--------|------|
| **internal/ironlaw** | **0** | 🔴 铁律闸门 | **极高** |
| internal/agent | 0 | 🟠 身份/凭证 | 高 |
| internal/db | 0 | 🟠 数据层 | 高 |
| internal/models | 0 | 🟡 数据模型 | 中 |
| cmd/gateway | 0 | 🟠 生产入口 | 高 |
| cmd/orchestrator | 0 | 🟠 生产入口 | 高 |
| cmd/ob / hermes-bridge / uas / brain | 0 | 🟡 入口 | 中 |
| internal/orchestrator | 1 | 🟡 调度 | 中（仅 1 文件） |
| internal/boundary | 1 | 🟡 边界声明 | 中 |
| internal/gateway | 1 | 🟡 网关 | 中 |
| internal/uasclient | 1 | 🟡 客户端 | 中 |
| internal/protocol | 1 | 🟡 | 低 |
| cmd/ils | 10 | 🟢 | 低（覆盖好） |
| packages/asset-substrate/* | 充足 | 🟢 | 低（Sprint 2 已审） |

**结论**：测试集中在 ils（CLI 工具）和 asset-substrate（demo），生产核心（ironlaw/orchestrator/gateway/agent）几乎裸奔。

---

## 4. 非阻塞观察

1. **`packages/asset-substrate/quorum/quorum.go:80`** `NewCluster` 对非 5 节点 panic。上轮 Sprint 2 审查已记，对固定 3-of-5 拓扑合理，但应在 doc 标注"仅限 5 节点"。
2. **`cmd/ils/update.go:68`** `err = nil` —— 尝试备用 systemd 服务名成功后清除错误，逻辑正确，非 bug。
3. **仓库根目录有大量临时文件**：`_canvas_*.png`、`_smoke_test.py`、`brain.exe`/`gateway.exe`/`ils.exe`（二进制）、`*.log`、`state.db`。建议 `.gitignore` 收紧并清理，避免误提交。
4. **`internal/ironlaw/validator.go:85`** 破坏性操作正则 `删|drop|truncate|clear|wipe|purge` 漏了 `rm`/`delete`/`remove`/`format` 等常见词。

---

## 5. 优先级排序（建议处理顺序）

| 优先级 | 项 | 工作量 |
|--------|-----|--------|
| P0 | §2.1 吊销泄露的 DeepSeek key + 清 git 历史 + 轮换凭据 | 1h（需用户授权 force push） |
| P0 | §2.4 给 internal/ironlaw 补测试 + 收窄 `deployment` 豁免 | 0.5 天 |
| P1 | §2.3 提取 CollaborationRequest/Response 到协议包，消除反向依赖 | 2h |
| P1 | §2.2 明确 asset-substrate 定位（生产迁移 or demo-only） | 决策，需用户拍 |
| P2 | §2.5 boundary Verification 明确语义（实现 or 文档标注） | 1h |
| ~~P2~~ | ~~§2.6 gateway panic 改 500~~ | **已撤销（fail-loud 是正确设计）** |
| P3 | §4 仓库临时文件清理 | 30min |

---

## 6. 总判

**仓库可编译、可 vet，Sprint 2 交付质量良好（见上轮 review）。但全局存在 1 个已发生的安全泄露（P0）、1 个零测试的核心铁律包（P0）、1 处架构孤岛和 1 处反向依赖（P1）。** 建议在进入 Sprint 3 前先处理两个 P0，避免在未验证的地基上继续加层。

铁律提醒：本报告只读只审，未修改任何代码。涉及 git history rewrite（§2.1）和架构决策（§2.2）需用户明确授权后方可执行。
