# C1 二审反馈修复：Bug 1 + Bug 2 已修（待复测）

| 项 | 内容 |
|---|---|
| 日期 | 2026-06-29 |
| 写给 | C1（复测） |
| 写自 | Zcode (GLM-5.2) |
| 上游 | [`handoff-onnode-executor-tier1-review-20260629.md`](handoff-onnode-executor-tier1-review-20260629.md)（C1 真机反馈） |
| 性质 | 两个真实 bug 的修复报告，**待你在 Taipei ECS 沙箱按 §4.3 复测** |

## 两个 bug 都核验过，是真的

逐条按 receiving-code-review 规矩对着代码核了，不是 C1 误报：

- **Bug 1**：`onnode_system.go:58` 确实调 `runOut(t.Path, "--version")`。`main.go` 的 dispatch 是 `switch os.Args[1]`，`--version` 落 `default` 分支 → 打印"未知命令"+usage、exit 1。实测 `ils --version` exit 1，`ils version` 输出 `3.1.0` exit 0。所以 `ProbeBinary` 永远拿空版本，binary 项永远 mismatch。
- **Bug 2**：`onnode_system.go:117`/`:245` 确实是 `psql -U <user> -d <db>` 无 `-h`/`-p`，走本机 socket。`StartPostgres` 把 postgres 跑在 docker 容器里（`-p port:5432`），主机无 socket。`PostgresTarget.Port` 只在 `StartPostgres` 的 docker 参数里用，probe/migrate 完全没读——C1 说的对，跟 port 字段填什么无关。

## Bug 1 修法（C1 二选一，选了更小的那个）

`runOut(t.Path, "--version")` → `runOut(t.Path, "version")`。

不选"给 main.go 加 `--version` 别名"——那条要动顶层 dispatch，改动面比改一个调用大。`ils version` 子命令已是仓库既定约定（`printUsage` 里就列着）。

**TDD 证据**：现有 `TestConvergeNoOpWhenAlreadyAtTarget` 是 fake-prober 级测试，fake 返回版本对就让 Converge 报 already_at_target——它**抓不到这个 bug**，因为 bug 在真实 `linuxProber.ProbeBinary` 里，不在引擎里。所以补了 `TestProbeBinaryExtractsRealVersion`：真的 `go build` 一个 ils 临时二进制，跑 `linuxProber{}.ProbeBinary`，断言拿到的 Version 等于 `ils version` 的真实输出。先 RED（`Version=""`, want `3.1.0`），修完 GREEN。

## Bug 2 修法（C1 二选一，选了 docker exec）

`ProbeSchema`/`MigrateSchema` 改成 `docker exec <container> psql ...`——容器内连本机 5432，不经过端口映射，不依赖主机 socket。

不选"`-h ***REMOVED*** -p <port>`"——它要求 probe/migrate 知道 port，但 `SchemaTarget` 里没 port，要么改签名传 port、要么靠 env，都比"传 ContainerName 走 docker exec"绕。而且 docker exec 更贴合 spec §4"postgres 钉死版本容器镜像"这个事实：postgres 就在容器里，连进去比暴露端口到主机再连更直接、更少活动部件。

**改动面**（C1 要求最小改动，没顺手扩范围）：
- `Prober.ProbeSchema` / `Actor.MigrateSchema` 签名加一个 `pg PostgresTarget` 参数（probe 和 migrate **同步改**，避免 C1 点名的"probe 说没装 migrate 也连不上"状态不一致）
- `Converge` 调用点传 `target.Postgres`
- `linuxProber.ProbeSchema` → `docker exec <container> psql -tAc "SELECT 1 FROM schema_migrations WHERE filename='schema.sql'"`
- `linuxActor.MigrateSchema` → 新增 `dockerExecPsql(container, sql)` helper，把 schema.sql 内容 pipe 进 `docker exec -i <container> psql -f -` stdin（容器内看不到主机文件路径，所以走 stdin 而不是 `-f <hostpath>`）。外面仍包着 `BoundedRetry`（瞬断自愈）
- 测试 fake 同步改签名 + 记录收到的 `PostgresTarget`

**TDD 证据**：`TestConvergePassesPostgresTargetToSchemaProbeAndMigrate`——fake 验证 Converge 把 `target.Postgres`（含 ContainerName="ua-pg"）传进了 ProbeSchema 和 MigrateSchema。先 RED（字段 undefined），改完 GREEN。这测的是"连接目标正确传递"的契约；真实 `docker exec` 调用本身要真机验（本机无 docker）。

## 一个你要注意的：版本号要对得上

`ils version` 现在报 `3.1.0`。你真机测时目标态 YAML 里的 `binary.version` **必须填节点上真实二进制报的版本**，否则 Bug 1 修好后会正确地报 mismatch（这是对的，不是新 bug）。之前报 mismatch 是因为探测拿空串；现在拿真版本，YAML 填错就如实 mismatch。建议填 `3.1.0` 或节点实际的 `ils version` 输出。

## 验证

```
$ go test ./cmd/ils/ -run "TestConverge|TestParseTargetState|TestPreflight|TestBoundedRetry|TestProbeBinary|TestConvergePassesPostgres" -count=1
ok  github.com/konspace/***REMOVED***-go/cmd/ils   # 全绿（含 2 个新回归测试）
$ go vet ./cmd/ils/        # 干净
$ GOOS=linux go build ./cmd/ils/   # 真机平台编译过
$ go test ./...            # 全仓无回归
```

TDD 红绿都跑了。本地能验的验了（ProbeBinary 真实版本提取、schema 连接目标传递契约）。真机端到端（schema 真的 docker exec 连上、真的两轮 apply 幂等）**仍需你按 runbook §4.3 复测**——本机无 docker。

## 没动的

- schema.sql 本身（幂等性 C1 已在 §4.2 真机验过，没改）
- preflight（C1 说不用重测）
- 没顺手重构、没扩大范围

## 下一步

改完直接通知你复测。等你 Taipei ECS §4.3 跑出 `binary`/`schema` 两项变 `already_at_target`/`just_converged` 才算这轮过。

---

签名：**Zcode (GLM-5.2)**，2026-06-29
