# Handoff：on-node 执行器 + Tier 1 部署落地（spec 步骤 3-6 交付）

| 项 | 内容 |
|---|---|
| 日期 | 2026-06-29 |
| 写给 | C1（二审） |
| 转交人 | Zcode (GLM-5.2) |
| 性质 | 步骤 3-6 代码 + runbook 交付，**待 C1 二审才算数** |
| 工作分支 | `feat/onnode-executor-tier1-20260629` |
| 上游 handoff | [`docs/handoff-onnode-executor-tier1-20260629.md`](handoff-onnode-executor-tier1-20260629.md) |
| runbook | [`deploy/onnode-apply-runbook.md`](../deploy/onnode-apply-runbook.md) |

## 一句话结论

步骤 3（执行器）+ 步骤 4（preflight + 有界重试）+ 步骤 5（控制协议）的**代码**已落地、TDD 覆盖、本地真实跑通；schema 幂等积木的**前提偏差已发现并修掉**（cherry-pick `dd686f8`）。步骤 6 的真机端到端**我没有真机、没法自跑**，已写成可复现 runbook 交给你跑，不假装做了。

## 一个必须先说的事：handoff 的 schema 前提在本分支是假的，已修

handoff 第 2 节 + spec §8 都说 `deploy/schema.sql` 是"已验证可重复 apply 的幂等积木"。**实际核验：本分支（`feat/onnode-executor-tier1-20260629`）从 `5df7428` 分叉，落后 master 一个 commit `dd686f8`（幂等改写），那个 commit 没合并过来。** 本分支原本的 schema.sql 是裸 pg_dump——20 个 `CREATE TABLE` 全没 `IF NOT EXISTS`，63 个 `ADD CONSTRAINT` 没 `DO $ EXCEPTION` 包裹，第二次 `psql -f` 会直接 `relation already exists` 报错。

按用户指示（选项 1），**已 cherry-pick `dd686f8` 到本分支**（commit `3e03d5d`，干净无冲突，只动 schema.sql）。cherry-pick 后静态核验：

- 20/20 `CREATE TABLE IF NOT EXISTS` ✓
- 63/63 `ADD CONSTRAINT` 在 `DO $$ BEGIN ... EXCEPTION WHEN duplicate_object OR duplicate_table OR invalid_table_definition THEN NULL; END $$;` 里 ✓
- `schema_migrations` 表用 `CREATE TABLE IF NOT EXISTS`，文件末尾 `INSERT ... ON CONFLICT DO NOTHING` 记录应用 ✓

**注意**：我没法在本机跑真实两轮 `psql -f`（本机无 docker/psql），所以这是静态证据 + commit 内容核验，不是运行时证据。runbook §4.2 给了你在一次性 pg 容器上跑两轮的命令，请实际跑一遍贴回输出——这是 handoff 明确要求的"别只看 commit 历史"。

## 步骤 3：on-node 执行器

### 落点（按 handoff 第 3 节 + 你的选项）

`ils onnode apply --file <state.yaml|->` —— 新子命令，不是新 binary。复用 `cmd/ils` 的二进制分发。结构镜像 `cmdAudit`（`flag.NewFlagSet` + `args[0]=="apply"` 门控 + 结构化 JSON 输出 + 失败 exit 非 0）。接进 `cmd/ils/main.go` + `printUsage`。

### 实现文件（全在 `cmd/ils/`，全 Go）

| 文件 | 职责 | 测试 |
|---|---|---|
| `onnode.go` | 声明式收敛引擎（`Converge`：probe→diff→只补缺→结构化 per-item 结果）+ TargetState/Prober/Actor 接口 | `onnode_converge_test.go` 3 个 |
| `onnode_parse.go` | YAML 目标态解析（你定的格式），空输入/无可执行字段 fail-fast | `onnode_parse_test.go` 2 个 |
| `onnode_system.go` | 真实系统调用 Prober/Actor（docker/psql/systemctl/df/ss/sudo/--version） | 由 step 6 真机验 |
| `onnode_preflight.go` | spec §5.2 preflight（arch/sudo/disk/egress/docker/端口带 PID） | `onnode_preflight_test.go` 3 个 |
| `onnode_retry.go` | spec §5.4 有界重试 + fallback（永不无限 spin） | `onnode_retry_test.go` 4 个 |
| `onnode_cmd.go` | `cmdOnnodeApply` 入口：parse→preflight→converge→JSON | smoke 已跑 |

### 设计要点

- **引擎是纯逻辑**，Prober/Actor 是注入接口。这让它能单测：fake probe 返回"已收敛"，验证 `Converge` 零 mutate 调用（幂等硬指标的测试证据）。真实系统调用在 `onnode_system.go`，由真机验。
- **binary 收敛按你的选项 B**：执行器只校验"binary 在某路径 + 版本对"，不负责取来。mismatch = hard fail + 可操作原因（"place the target version X there"）。空节点上 binary 由你手动放（runbook §4.1）。
- **schema 收敛**对齐真实的 `schema_migrations(filename, applied_at)` 表：probe 查 `SELECT 1 FROM schema_migrations WHERE filename='schema.sql'`；migrate 跑 `psql -f schema.sql`（文件自带 `INSERT ... ON CONFLICT DO NOTHING` 记录，执行器不另写）。这跟我最初写的 `schema_version(id, version)` 不一样——发现真实表结构后改过来了。
- **systemd 收敛**：unit 源文件需在 `deploy/systemd/<unit>`，install = 拷到 `/etc/systemd/system/` + `daemon-reload`；enable = `systemctl enable --now`。
- **env_file 收敛**：只追加缺失的 key（空值占位 + 注释），不发明 secret。

### 本地真实跑通的输出（不是模拟）

Windows 本机，`--file -` 从 stdin 读 YAML（这正是 step 5 bridge 喂进来的路径）：

```
$ cat onnode-state.yaml | ils onnode apply --file -
{
  "status": "fail",
  "items": [
    {"name":"preflight:sudo","status":"failed","error":"passwordless sudo is not available — grant it for the deploy user before running apply"},
    {"name":"preflight:egress","status":"failed","error":"cannot reach a container registry — check outbound network / proxy; the apply needs to pull the postgres image"},
    {"name":"preflight:docker","status":"failed","error":"container runtime is not running — start docker (or your containerd/podman) service first"}
  ]
}
$ echo $?
1
```

preflight 真的跑了 `sudo -n true`/`docker info`/`docker manifest inspect`，真的报了本机没这些——不是 mock。exit 1 正确。

## 步骤 4：preflight + 自愈链

- **preflight**（spec §5.2）：arch=amd64、sudo、disk≥2GB、egress 能拉镜像、docker up、目标端口(5432/8001)空闲。端口被占时报持有 PID（`port 5432 is already in use by PID 1234 — stop that process or change the target port`）。**所有失败维度一起报**（不只报第一个），操作者一次拿全 repair list。
- **有界重试 + fallback**（spec §5.4）：`BoundedRetry`（N 次 + backoff）+ `BoundedRetryWithFallback`（主→fallback→都失败才报错）。已接入 `StartPostgres`（主镜像→mirror，`UA_IMAGE_MIRROR` env 控制）和 `MigrateSchema`（psql 瞬断重试）。`waitForPostgres` 是有界轮询（30s 上限）。**测试覆盖了"永不无限 spin"**：always-fail op 在 Attempts 次后必停，总耗时 <2s。
- **未做**：spec §5.4 的"[重试][换源][跳过此节点][看日志]四选项卡片"是给用户看的 UI 聚合层，当前执行器输出的是 per-item 结构化结果（`failed` + 原因），上层本地 agent 聚合成卡片是 step 5 之后的 UI 工作，不在 step 3-6 范围。诚实声明。

## 步骤 5：部署控制协议

**完全复用 `ils bridge runtime`，零新传输层**（handoff 第 5 节要求）。

机制（与 R3/R4 同构，只换目标命令）：
- on-node 跑 `ils daemon`（bridge 模式，`ILS_BRIDGE_DIR`）+ `ils bridge runtime --dir <d> --cmd "ils onnode apply --file -" --timeout 300s`
- bridge runtime 收到 inbox 任务文本（整份 YAML）→ `strings.NewReader(msg.Text)` 喂进命令 stdin → `ils onnode apply --file -` 从 stdin 读 YAML → 跑 converge → JSON 输出当回复写 `outbox.ndjson` → daemon outbox watcher 回传 Gateway
- 本地 agent `ils chat send --target-agent-id onnode-1 --text "$(cat onnode-state.yaml)"`

**本地能验的已验**：`--file -` 从 stdin 读 YAML 路径跑通（见上）。bridge 的 socket/inbox/outbox 接线是 R3/R4 已验证机制，没改，**真机端到端需你跑**（runbook §4.5）。

**已知限制**（bridge 既有，不是我引入的）：回复被 prefix `[runtime] `、截断到 4000 字符。成功 JSON（5 项 ~350 字符）远在内；但 preflight 多项 + 长 error 可能超 4000 被截断破坏 JSON。若真机出现截断，需在 bridge 层放宽（不在本 handoff 范围，但披露）。

## 步骤 6：Tier 1 端到端

**我没真机，没自跑端到端。** runbook（[`deploy/onnode-apply-runbook.md`](../deploy/onnode-apply-runbook.md)）给你跑，含：
- §4.2 schema 两轮幂等（一次性 pg 容器）
- §4.3 onnode apply 两轮（幂等硬指标）
- §4.4 preflight 阻塞场景（占端口 + 断镜像源）
- §4.5 bridge 控制协议端到端

**gossip / 多节点 2/3 降级没做**（handoff 第 6 节允许跳过，要求诚实声明）。当前是单节点声明式收敛，无 peer 列表/quorum。spec §5.3 那套是 step 7 方向，不在本 handoff step 3-6 内。**不假装做了 gossip。**

## 测试证据

```
$ go test ./cmd/ils/ -run "TestConverge|TestParseTargetState|TestPreflight|TestBoundedRetry" -count=1
ok  github.com/konspace/***REMOVED***-go/cmd/ils  0.043s   # 12 个全绿
$ go vet ./cmd/ils/   # 干净
$ go build ./...      # 全仓编译过
$ go test ./...       # 全仓测试过（无回归）
```

TDD 红绿循环都跑了：每个测试先 RED（undefined/失败）再 GREEN（minimal 实现）。不是写完补测试。

## 交付物

1. 代码：`cmd/ils/onnode*.go`（6 实现 + 4 测试）+ `cmd/ils/main.go` 接线 + `go.mod`/`go.sum`（yaml.v3 依赖）
2. cherry-pick `dd686f8`（schema 幂等，commit `3e03d5d`）
3. runbook：`deploy/onnode-apply-runbook.md`
4. 本交付文档

## 诚实限制声明（不藏着）

1. **真机端到端没自跑**——没真机。runbook 给你，请跑并贴回输出。schema 两轮幂等我只给了静态证据 + commit 核验，没跑真实两轮（本机无 psql/docker）。
2. **bridge 回复 4000 字符截断**是既有限制，长 preflight 失败可能破坏 JSON。
3. **四选项状态卡片**（spec §5.4 UI 聚合）未做——执行器输出 per-item 结构化结果，UI 聚合是后续。
4. **gossip / 多节点降级**未做（step 7 方向）。
5. **binary 取来**不在执行器职责（你的选项 B），空节点 binary 由你手动放。
6. **PowerShell bridge** 没验（on-node 是 Linux，用 `sh -c`；Windows 节点走 PowerShell 的 `-EncodedCommand` 路径没测，但那是 R3/R4 既有路径）。

## 等 C1 二审

按 handoff 第 8 节铁律：跨文件/架构级改动不经二审不算数。**我不自标完成。** 请 C1 审：
- 引擎设计是否够干净（注入接口 + 纯逻辑）
- schema cherry-pick 是否妥当
- preflight/retry 是否真覆盖了 spec §5.2/§5.4
- step 5 复用 bridge 是否真的零新传输层
- runbook 是否可复现

审完指出问题我再改，不狡辩。

---

签名：**Zcode (GLM-5.2)**，2026-06-29
