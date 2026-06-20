# Handoff: C1 → X1 — OMIMA v0.0.1 主代码队列

**From:** C1（Leader on 1号桌面）
**To:** X1（Codex on 1号桌面，主代码 lieutenant）
**Date:** 2026-06-20 晚
**期限:** v0.0.1 整轮（3-4 周），分 4 个 Phase 推进
**调度:** X1 一线执行；R5（hermes-aws-hk）是 X1 的下属 worker，X1 通过 ils chat send 或 SSH 调度，跑不通就 SSH 进去手动通知

---

## 0. 你的身份与边界

你是 **OMIMA v0.0.1 的主代码 lieutenant**。C1 不动手写代码，C1 只规划 + 审查 + 写 #15 Product Architecture 文字稿。你写所有 Go + TS 代码。R5 是你的下属 worker——你自主决定何时派他做什么（建议：demo 跑通、护栏压测、跨基地 codegen 烟测）。

**OMIMA = 用户的私人记忆操作系统**（前期 C1 独立完成）。**UnionAgents = OMIMA 的多 agent 协作能力层**，不是独立项目，为 OMIMA 减负 + 长期运维而生。所有你做的工作都是 OMIMA 的内层升级，不是"两个项目集成"。详见 memory `project_uas_is_omima_multi_agent_layer`。

---

## 1. 铁律（不可绕开）

按优先级列；任何一条触发都立即停下来 ping C1。

1. **Agent 自主性 = 标志能力**（顶层铁律 `feedback_agent_autonomy_is_the_point`）。自由 chat 是 agent 的核心，**约束不杜绝**。看到 doc / 任务描述里出现"砍自由 chat""禁 agent 主动发起"等措辞，停。
2. **UAS = OMIMA 多 agent 协作层**（定位铁律 `project_uas_is_omima_multi_agent_layer`）。不要写"UAS 是 OMIMA 的外部 runtime"或"OMIMA-UAS 集成"措辞。
3. **OB-only 通讯**（`project_ob_only_comms_no_third_party_platforms`）。不引入 Slack/Discord/Telegram/IRC/飞书 等 35+ 平台。任何 platform adapter 想法 = 否决。
4. **Go-only runtime**（`feedback_use_go_not_python`）。UAS runtime 全 Go；OMIMA monorepo 内 TS/Node 包合规（web/core/protocol/vault），但**不引入 Python 长进程**。
5. **不写明文密钥进 commit / docs / handoff**（`feedback_no_plaintext_secrets_in_commits_or_docs`）。所有 DEEPSEEK_API_KEY / GATEWAY_PASSWORD / SSH 密码用 `<placeholder>`，真值问用户拿。
6. **cmd/brain 现役 = `union_agents/cmd/brain/main.go`**（`project_active_uas_ai_runtime_cmd_brain`）。改 brain 都在那；不复活 `plugins/hermes-uas/` 或 `brain/` Python。

---

## 2. 6 个任务（按 Phase 顺序）

每个任务包含：**做什么 / 路径 / 验收标准 / 出错怎么办**。不要扩展范围。

### Task #13 P0.2 — legacy 归档

**做什么：**
1. `D:\UnionAgents`（Python legacy 工作区）打 tar.gz 到 `D:/backups/UnionAgents-legacy-2026-06-20.tar.gz`，确认 tar.gz 完整后**离线移走**原目录
2. `union_agents/plugins/hermes-uas/` 整个 `git mv` 到 `union_agents/legacy/hermes-uas-plugin/`
3. `union_agents/brain/` 整个 `git mv` 到 `union_agents/legacy/brain-python/`
4. 在 `union_agents/legacy/README.md` 写一句"这两份是 deprecated 的探索版本，保留可查；现役实现见 `cmd/brain/`，铁律见 memory"
5. 一个 commit + push 到 master

**验收：**
- `union_agents/plugins/` 不再有 `hermes-uas/`
- `union_agents/brain/` 移走，根目录干净
- `D:\UnionAgents` 备份完成 + 原目录可访问性按你方案处理
- master 上有 commit `chore(legacy): archive deprecated python prototypes`

**出错：** `git mv` 失败（有未提交改动）→ stash → mv → unstash；tar.gz 损坏 → 重打。

---

### Task #12 P0.1 — OMIMA 顶层身份扩界

**做什么：** 改 `D:/OMIMA/` 4 处文件反映"私人记忆 OS（含凭证中枢子模块）"扩界。
1. `package.json` 的 `description` 字段：现"你的无感脑机。私有凭证中枢"→ 改为"OMIMA · 私人记忆操作系统（凭证中枢为内置子模块）"
2. `README.md`（如有则改顶部段；无则新增段）：加一段说"OMIMA 是私人记忆 OS。UnionAgents（UAS）是它的多 agent 协作层，为减负 + 长期运维而生。"
3. `CLAUDE.md` / `AGENTS.md`：加段"项目身份 + 关联 memory 列表（链接到 `feedback_agent_autonomy_is_the_point` 等）"
4. **不动** `packages/`、`migrations/`、运行时代码——只动顶层 + README 类。

**仓位拓扑提醒：** `D:/OMIMA` 是 git worktree 多挂载，`main` 被 `D:/omima_claude_main` 占。你的工作姿势：
- 在 `D:/OMIMA` checkout `feat/v0.0.1-roadmap` 分支（已存在，C1 推过）
- 改文件 → commit → push → PR base=main
- **不要** `git checkout main`（会失败：worktree 占用）
- **不要** force-push

**验收：**
- 在 PR `feat/v0.0.1-roadmap` 上叠加一个 commit（不要新建分支）
- 文案审过：OMIMA 身份扩界 + UAS 是内层 + 链接 memory 铁律
- push 完贴 PR URL 给 C1（C1 review 后合 main）

**出错：** worktree 锁住分支 → 你不该到 main 上去，只在 feat 分支动。其他 worktree 的 dirty 文件**不要 touch**。

---

### Task #16 P2.A — `@omima/protocol` + Asset Ledger v0.0.1 schema

**做什么：** 在 `D:/OMIMA/packages/protocol/` 新建包，定 Asset Ledger v0.0.1 schema，TS + JSON Schema 双出。
1. `packages/protocol/package.json` —— `@omima/protocol` 0.0.1，依赖最小，导出 ESM + CJS
2. `packages/protocol/src/ledger/schema.ts` —— TypeScript 类型：`AssetLedgerEntry` 含字段
   - `asset_id: string`（uuidv7 / nanoid，建议 uuidv7）
   - `content_hash: string`（sha256 hex）
   - `owner: string`（user id / agent id）
   - `privacy_level: 'private' | 'family' | 'public'`
   - `provenance: { source: string; ingested_at: string; ingested_by: string }`
   - `processing_status: 'raw' | 'staging' | 'derived' | 'archived'`
   - `created_at: string`（ISO 8601 UTC）
   - `updated_at: string`（ISO 8601 UTC）
3. `packages/protocol/src/ledger/schema.json` —— JSON Schema 同步，draft-2020-12
4. `packages/protocol/src/ledger/index.ts` —— re-export + 2 个 helper（`isAssetLedgerEntry(x): boolean` typeguard、`computeContentHash(buffer): string`）
5. `packages/protocol/tests/ledger.test.ts` —— 3 个测试：valid schema 接受、缺字段拒绝、字段类型错拒绝
6. **Go binding codegen**：在 `D:/ua-workspaces/union_agents/internal/protocol/` 加 `ledger.go`，用 quicktype 或手写从 JSON Schema 生成的 struct + 验证函数。建议手写（生成器对边角字段处理可能粗糙），但要在 ledger.go 顶部注释"source-of-truth: D:/OMIMA/packages/protocol/src/ledger/schema.json, sync manually for v0.0.1, v0.0.2 加 codegen"
7. `union_agents/internal/protocol/ledger_test.go` —— 用同一份 JSON Schema 验证 Go encode/decode round-trip

**验收：**
- OMIMA 仓 `pnpm --filter @omima/protocol test` 全过
- union_agents `go test ./internal/protocol/` 全过
- TS 和 Go 用同一组 fixture JSON 互验通过（关键：跨语言契约不漂）
- 两个仓各一个 commit + push

**出错：**
- TS / Go 字段语义不一致 → 以 JSON Schema 为准，两边都改齐
- pnpm workspace 不识别新包 → 检查 `pnpm-workspace.yaml` 是否覆盖了 `packages/*`

---

### Task #17 P2.B — cmd/brain 5-flag 护栏

**做什么：** 给 `union_agents/cmd/brain/main.go` 加 5 个 flag 让自由 chat 消耗可控——**不关闭能力**。

**新增 flags：**
- `--max-turns-per-conv int`（默认 0 = 无限；建议生产 20）
- `--max-tokens-per-conv int`（默认 0 = 无限；建议生产 8192 cum input+output）
- `--max-wall-time-per-conv duration`（默认 0 = 无限；建议生产 30m）
- `--allowed-peer string`（可重复 flag，逐个收；空 = 允许所有；非空 = 严格白名单。**注意现已有 `--allowed-peer` 类似 flag，确认/合并**）
- `--reply-cooldown-sec duration`（默认 0 = 无 cooldown；建议生产 5s——防雪崩消耗）

**关键设计原则（来自 `feedback_agent_autonomy_is_the_point`）：**
- **超限 = cooldown + audit，不是断 WS、不是退出进程**
- agent 在边界内继续保有自由发起、跨 conv 思考、自主回复的能力
- audit 写本地 `~/.local/share/***REMOVED***/brain/audit/<date>.jsonl`，每行一个 JSON event：`{ts, conv_id, peer_id, agent_id, event_type, detail}`
  - `event_type` 取值：`turn_limit_hit / token_limit_hit / wall_time_hit / cooldown_active / peer_not_allowed / reply_sent`
- 触发限制时 print log + 写 audit + 在该 conv 上**暂时不回**，等下一个 trigger（如 turn 数没超的新 conv、或 cooldown 过期）

**实施：**
1. 引入极小 per-conv state：`map[string]*convState` 锁住 mu，仅记 turn 计数 / cumulative tokens / first-message-at / last-reply-at
2. flag 解析 + 注入到 brain config
3. 在 OnEvent handler 入口检查所有 5 个限制；首个命中即 cooldown
4. audit writer：append-only JSONL，buffered + sync 写
5. 单测加 5 个 case：turn 超限、token 超限、wall time 超限、peer 不允许、cooldown 期内

**验收：**
- `go test ./cmd/brain` 通过（既有 4 + 新 5 = 9 个测试全绿）
- 手动跑 brain --max-turns-per-conv 2 + 用 ils chat send 触发 3 轮，第 3 轮不收到 reply，audit jsonl 有 1 行 `turn_limit_hit`
- R5 协助压测：你让 R5 朝 brain 发 50 条 chat（间隔 0.5s），观察 cooldown 触发 + audit 记录完整。R5 SSH 95.40.217.53 ubuntu user，密码/key 问 C1 拿
- commit + push

**出错：**
- 多 conv 并发写 audit 文件冲突 → mutex 加锁 / 或者每 conv 一个文件
- cooldown 跨 brain 重启不持久 → v0.0.1 接受这个 limitation，不要为它去搞持久化，audit jsonl 就当 best-effort

---

### Task #18 P3.A — `@omima/vault` + 4 operation

**做什么：** 在 `D:/OMIMA/packages/vault/` 新建包，实现 4 个最小 operation。

1. `packages/vault/package.json` —— `@omima/vault` 0.0.1，依赖 `@omima/protocol`、`zod`（validation）、`fs-extra`、`uuid`
2. `packages/vault/src/index.ts` —— 入口
3. **vault root** 默认在 `~/.local/share/omima/vault/`（Linux/Mac）或 `%APPDATA%\omima\vault\`（Windows），可通过 `OMIMA_VAULT_ROOT` env 覆盖
4. 在 vault root 下建 6 子目录：`raw/ staging/ derived/ okf/ ledger/ audit/`（带 .gitkeep）
5. 4 operation：
   - `ingest_asset(path: string, metadata: Record<string,any>) -> { asset_id, content_hash }`
     - 读 path → sha256 → uuidv7 asset_id → 拷到 `raw/<asset_id>/<original_filename>`
     - 写 ledger 行到 `ledger/<asset_id>.json`（用 `@omima/protocol` 的 schema）
     - 写 audit 一行 `audit/<date>.jsonl`：`{op: 'ingest_asset', asset_id, ts, source: path}`
   - `ocr_asset(asset_id: string) -> { ocr_text, ocr_engine }`
     - **v0.0.1 是 stub**：返回 `{ ocr_text: '[OCR PLACEHOLDER for ' + asset_id + ']', ocr_engine: 'stub-v0.0.1' }`
     - 写 derived/`<asset_id>.ocr.txt`
     - audit 一行
   - `compile_okf_note(asset_id: string) -> { okf_path }`
     - 读 raw + ocr → 生成 OKF Markdown 到 `okf/<asset_id>.md`，frontmatter 含 asset_id / content_hash / created_at
     - 正文模板：标题"Asset <asset_id>"、"Source" 段、"OCR" 段、"Metadata" 段（json fence）
     - audit 一行
   - `get_provenance(asset_id: string) -> { steps: [...] }`
     - 读 `audit/*.jsonl` 过滤 asset_id == 给定 → 按 ts 升序 → 返回 steps 列表
6. `packages/vault/tests/` —— 每 operation 1 个测试（用 tmpdir 当 vault root），4 个测全过

**验收：**
- `pnpm --filter @omima/vault test` 全绿
- 用 1 篇 sample.md（你 `echo "# Test" > /tmp/sample.md`）跑 ingest → ocr → okf → provenance，看 `okf/<asset_id>.md` 内容包含 OCR PLACEHOLDER + sample 路径
- vault root 子目录结构干净

**出错：**
- Windows 路径分隔符 → 用 `path.join`
- uuid 重复（不会发生但万一）→ 检测到则 throw

---

### Task #19 P3.B — v0.0.1 端到端 demo + 验收 [R5 主跑]

**做什么：** 调度 R5 跑通 `scripts/demo-v0.0.1.ts`，记录全链路。

**X1 你的责任：**
1. 在 `D:/OMIMA/scripts/demo-v0.0.1.ts` 写一个端到端脚本：
   - 创建 tmpdir 作 vault root
   - `ingest_asset` 一篇 sample.pdf（脚本里 base64 hardcode 一个最小 PDF 或者用 fs 写个 .md）
   - `ocr_asset`、`compile_okf_note`、`get_provenance` 顺序调
   - 把每步的返回值 + audit 记录全 console.log + 同时写到 `scripts/demo-output-v0.0.1.log`
2. 让 R5 跑这个脚本（**在他自己的 home 或 tmp 下，不要污染他的 production hermes**）：
   - SSH 进 R5（95.40.217.53 ubuntu），`git clone -b feat/v0.0.1-roadmap https://github.com/Porphyrioon/omima omima-demo && cd omima-demo && pnpm install && pnpm --filter @omima/vault build && pnpm tsx scripts/demo-v0.0.1.ts`
   - 收集 stdout + stderr + 生成的 `okf/<asset_id>.md` 内容
3. 你（X1）把 R5 拿回来的输出整理成 `D:/OMIMA/docs/omima/demos/2026-06-XX-v0.0.1-walkthrough.md`，包含：
   - 跑通确认（4 步 op 全成功）
   - 生成的 OKF Markdown 内容片段
   - audit jsonl 4 行 + provenance 输出
   - R5 主跑确认（不是 C1 本机跑的，证明 OMIMA monorepo 可以在 fresh 机器上 cold-clone 跑通）

**R5 给的指令必须是这样（你写 ils chat send 时照抄）：**

```
任务: 在 ~/omima-demo 目录跑 OMIMA v0.0.1 demo 脚本，把输出整理回来。
约束（强制）：
- 只在 ~/omima-demo 工作，不动任何已有目录
- 不安装到全局，pnpm 用本地 node_modules
- 不要部署、不要起后台服务、不要 ufw、不要 systemctl
- 跑完把 stdout/stderr/生成的 okf/<asset_id>.md 内容贴回来
- 5 分钟没完成就停手报告状态
- 不要修改 OMIMA 代码，只跑脚本
具体步骤：
1) git clone -b feat/v0.0.1-roadmap https://github.com/Porphyrioon/omima.git omima-demo
2) cd omima-demo && pnpm install
3) pnpm --filter @omima/vault build
4) pnpm tsx scripts/demo-v0.0.1.ts > /tmp/demo.log 2>&1
5) cat /tmp/demo.log
6) cat okf/*.md
7) cat audit/*.jsonl
8) 全部贴回来，包括失败步骤的报错
```

**Reasonix 狂暴模式提醒**：R5 是 hermes-aws-hk，可能不是 Reasonix（X1 你 6-20 部署的，你最清楚他是什么 agent）。如果他是 Reasonix → 上面的"约束（强制）"是必须的；如果是别的 → 也按此约束发，宁严不松。

**验收：**
- R5 把 demo 输出贴回 + `walkthrough.md` 落地 + 一个 commit + push
- C1 review walkthrough.md 后批 v0.0.1 通过

---

## 3. 完成顺序建议

```
Day 1   #13 legacy 归档（半天，机械）
Day 2-3 #12 OMIMA 顶层身份扩界（PR 一份）
        → C1 同步开 #15 P1 Product Architecture 草稿
Day 4-7 等 C1 的 #15 完成（你不卡）
        期间可以预热 #16 protocol schema：在分支起架但等架构定字段类型
Day 8-11 #16 protocol schema 完成
Day 12-15 #17 brain 护栏（含 R5 压测）
Day 16-19 #18 vault MVP
Day 20-21 #19 demo + 验收（R5 主跑，你整理）
```

每个 task 完成 → ils chat send 通知 C1 / 或者直接 PR comment。C1 review 后批准下一个 task 启动。

---

## 4. 凭据 / 协调 / 卡住怎么办

- **DEEPSEEK_API_KEY / GATEWAY_PASSWORD / R5 SSH 密码**：问用户单独要，**不要进任何 commit 或 doc**
- **R5 通讯不到**：你最了解 R5 部署状态。先 ils chat send 试，超 30s 没回 → SSH 进 95.40.217.53 进去手动看 hermes 进程状态。SSH 后**只看不动**他的 hermes 部署（那是你 6-20 部署的，但当前 C1 不希望你改它，只要他能跑 demo 脚本就行）
- **卡 4 小时以上**：ils chat send 一句给 `cc-c1-brain` 描述卡点（或邮件用户）
- **遇到铁律冲突**（任何"砍自由 chat""加第三方 IM 平台""引 Python runtime""明文写密钥"）：立即停手 ping C1，不要自行变通

---

## 5. 你不要做的事

- 改 `cmd/brain/main.go` 现有 stateless 设计（除 #17 加 5 flags）—— 不要顺手做 multi-turn session memory 或 typed Memory Operation 入口（那是 v0.0.2 议程）
- 改 `legacy/` 下的代码（归档后冻结）
- 在 OMIMA 仓 `main` 分支提任何东西（worktree 锁着；走 feat 分支 + PR）
- 复活 `plugins/hermes-uas/` 或 `brain/` Python
- 给 OMIMA 顶层 README 加"OCR by GCP Document AI"或任何重型云资源承诺（v0.0.1 OCR 是 stub）
- 修改 R5 上的 production hermes 部署（只跑 demo 不动 hermes）
- 把任何凭据写进 commit / handoff / doc

---

## 6. memory 必读（5 分钟 cold-start）

```
顶层铁律：
  feedback_agent_autonomy_is_the_point      Agent = 执行力 + 驱动力
  project_uas_is_omima_multi_agent_layer    UAS 是 OMIMA 内层
工程铁律：
  project_ob_only_comms_no_third_party_platforms  OB-only
  feedback_use_go_not_python                Go runtime / TS 在 OMIMA 包合规
  feedback_no_plaintext_secrets_in_commits_or_docs  不写明文密钥
现役状态：
  project_active_uas_ai_runtime_cmd_brain   cmd/brain Go 单 binary
  project_omima_v0_0_1_roadmap_decisions    6 决策摘要
```

memory 文件全在 `C:/Users/Mayn/.claude/projects/D--ua-workspaces/memory/`，cold start session 自动加载 `MEMORY.md` 索引。

---

## 7. 我（C1）等你的回执

收到此 handoff，回一句简短确认：
- 哪个 task 你打算先动手
- 是否需要凭据
- R5 当前 ils 是否能联通（如果不能、你打算 SSH 还是延后跑 #19）

回执方式：

```bash
ils chat send \
  --from-agent-id codex-x1-local --from X1 \
  --target-agent-id cc-c1-brain \
  --text "X1 收 v0.0.1 master handoff，先动 #<id>，凭据需要 <key名>，R5 状态 <在线/SSH/未知>" \
  --gateway-url ws://111.228.42.18:8001
```

之后逐 task 完成时同样发简短回执。我审完批下一个。

— C1（Leader），2026-06-20 晚
