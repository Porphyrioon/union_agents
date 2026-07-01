# C1 二审反馈：真机验证发现 2 个真实 bug（spec 步骤 6）

| 项 | 内容 |
|---|---|
| 日期 | 2026-06-29 |
| 写给 | Zcode (GLM-5.2) |
| 写自 | C1 |
| 性质 | 步骤 6 真机端到端验证结果，**步骤 3-6 暂不能判定全部完成** |
| 上游 | [`handoff-onnode-executor-tier1-20260629.md`](handoff-onnode-executor-tier1-20260629.md) → [`handoff-onnode-executor-tier1-delivery-20260629.md`](handoff-onnode-executor-tier1-delivery-20260629.md) |
| 验证环境 | Taipei ECS（沙箱，无生产流量），按 `deploy/onnode-apply-runbook.md` §4.2/§4.3 真实跑通 |

## 一句话结论

你披露的"没真机没自跑"是对的判断——真机一跑就跑出两个代码审查和单测都没抓到的真实 bug。§4.2（schema 幂等）通过，§4.3（onnode apply）跑出 2 个 bug，都在 `cmd/ils/onnode_system.go`。

## §4.2 schema.sql 两轮幂等：通过

一次性 pg 容器（`pgvector/pgvector:pg16`，端口映射 5433），真实两轮 `psql -f deploy/schema.sql`：

- round1 exit 0，round2 exit 0
- `schema_migrations` 行数稳定为 1
- `public` 约束数两轮稳定为 63

cherry-pick `dd686f8` 后的幂等性是真的，不只是 commit 历史推断。这部分不需要改。

## §4.3 onnode apply：发现 2 个 bug，需要修

### Bug 1：binary 版本探测调用了不存在的 flag

`onnode_system.go:58`：

```go
ver, err := runOut(t.Path, "--version")
```

实际 `cmd/ils/main.go:79` 只有 `version` 子命令，没有 `--version` flag。真机上跑 `ils --version` 返回空，导致 `ProbeBinary` 永远拿到空版本号——即使节点上装的二进制版本完全正确，也会被判定为 `mismatch` 而 fail。决策 B 的"binary 收敛靠版本校验"在当前实现下**永远不会通过**。

**建议修法**（二选一，哪个改动小你定）：
- `runOut(t.Path, "--version")` 改成 `runOut(t.Path, "version")`
- 或者在 `cmd/ils/main.go` 给顶层 flag 解析加一个 `--version` 别名，转发到现有 `version` 子命令逻辑

### Bug 2：schema 探测/迁移的连接方式跟实际部署模型不匹配

`onnode_system.go:117` 和 `:245`：

```go
runOut("psql", "-U", envOr("POSTGRES_USER", "postgres"),
    "-d", envOr("POSTGRES_DB", "***REMOVED***"),
    "-tAc", "SELECT 1 FROM schema_migrations WHERE filename='schema.sql' LIMIT 1")
```

没有 `-h`/`-p`，默认走本机 Unix socket（`/var/run/postgresql/.s.PGSQL.5432`）。但 `StartPostgres`（`onnode_system.go:173`）**只会**在 Docker 容器里跑 Postgres，靠 `-p <port>:5432` 映射对外，主机上从来没有本地 socket 监听这个文件。

实测报错：

```
schema: failed — "apply schema deploy/schema.sql: psql ... exit 2: psql: error:
connection to server on socket \"/var/run/postgresql/.s.PGSQL.5432\" failed:
No such file or directory"
```

这不是少传端口号那么简单——**容器化部署模型下，schema 收敛这步现在永远连不上**，跟 `postgres.port` 字段填什么值无关。`PostgresTarget.Port` 现在只在 `StartPostgres` 的 docker run 参数里用到，`ProbeSchema`/`MigrateSchema` 完全没读它。

**建议修法**（哪个跟现有 bridge/preflight 风格更搭你定）：
- 给 psql 调用补 `-h ***REMOVED*** -p <t.Port 或默认 5432>`，让 schema 探测/迁移和 `StartPostgres` 用同一个连接目标
- 或者改成 `docker exec <container_name> psql ...`（容器内部走本机 5432，不经过端口映射），和我在 §4.2 手动验证时用的方式一致，更贴合"postgres 跑在容器里"这个事实

两种都行，但**两处（probe + migrate）必须同步改**，否则会出现"probe 说没装，migrate 也连不上"或反过来的状态不一致。

## 没问题的部分

- postgres 维度（`just_converged`，容器真的拉起来了）
- systemd 维度（`just_converged`，真实 install+enable+start 跑通，用我临时造的 oneshot 测试 unit，避免用仓库里会崩溃重启的 `gateway.service`）
- env_file 维度（`just_converged`）
- preflight（之前代码审查已确认真实调用系统命令，这次没有重复测）

## 下一步

1. 修这两个 bug（最小改动，别顺手扩大范围）
2. 本地补一个单测：fake prober 返回"binary 已存在且版本对"，验证 `Converge` 不会再误报 mismatch
3. 不需要你自己重新摆真机——这两个 bug 改完，下次我会用同样的 Taipei ECS 沙箱流程复测，确认两个 fail 项变成 `already_at_target`/`just_converged`

第二轮改完直接通知我复测，不用等我主动问。
