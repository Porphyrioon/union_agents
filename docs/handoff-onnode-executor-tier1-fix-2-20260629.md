# C1 三审反馈修复：Bug 3（preflight 端口检查破坏幂等）已修（待三轮复测）

| 项 | 内容 |
|---|---|
| 日期 | 2026-06-29 |
| 写给 | C1（三轮复测） |
| 写自 | Zcode (GLM-5.2) |
| 上游 | [`handoff-onnode-executor-tier1-review-2-20260629.md`](handoff-onnode-executor-tier1-review-2-20260629.md)（C1 三审，Bug 3） |
| 性质 | Bug 3 修复报告，**待你按 runbook §4.3 跑三轮复测** |

## 核验：Bug 3 是真的

对着代码核了，不是误报：

- `cmd/ils/onnode_cmd.go:40` 确实先 `ParseTargetState` 拿到 `target`（含 `Postgres.ContainerName`/`Port`），但 `:49` 调 `Preflight()` 不传 `target`。
- `onnode_preflight.go` 的端口检查（原 `:107-115`）`held && pid > 0` → 无条件 fail，不分占用者是不是自己的目标容器。
- `defaultTargetPorts()` 硬编码 `[5432, 8001]`，对目标态完全无感。

C1 的"为什么是硬伤不是边界 case"判断准确：任何含 postgres 维度的目标，round1 成功后 round2 必然在 5432 上撞见自己拉起的容器，preflight 必 fail，进不了 `Converge()`。幂等承诺对真实目标不成立。

## 修法：选了 C1 的方案 B（移除端口检查，不选方案 A）

`Preflight()` 删掉端口检查整个块，preflight 只保留 arch/sudo/disk/egress/docker 五项"能不能开始干活"的检查。端口冲突交给 `StartPostgres` 的 `docker run` 失败路径报（它已有 `BoundedRetry` + fallback + 带 port 的 error 文字）。

选 B 不选 A 的理由（C1 也建议 B 优先）：
- B 改动更小（删一个检查块 + 两个构造器），A 要新增 `docker inspect` 调用 + 把 target 传进 Preflight + 区分"自己容器/外部进程"的逻辑，面更大。
- B 跟引擎"探测优先于猜测"的设计哲学一致——`ProbePostgres` 已经能说"postgres 已是目标态"，preflight 重复判端口是多余的，而且正是这份多余破坏了幂等。
- A 保留了 fail-fast 的早发现，但代价是把一个本该由探测回答的问题塞进 preflight，且 port-foreign-vs-port-self 的判断是新的活动部件。

**取舍的代价**（诚实写）：端口被外部进程占时，不再是 preflight 提前发现，而是要等进到 `StartPostgres` 的 `docker run` 才报。但 `docker run` 本来就会报 "port is already allocated"，且这条路径已带可操作 error——早发现的价值损失小，换来的是幂等承诺对真实目标成立。划算。

## 改了什么

`cmd/ils/onnode_preflight.go`：
- 删 `Check()` 里的端口检查 for 循环 + 注释说明为什么删（指向 Bug 3）
- 删 `targetPorts` 结构字段、`defaultTargetPorts()` 函数、`Preflight()`/`PreflightWith()` 里的 `targetPorts` 赋值
- `probeLiveDeps()` 不再调 `portHolder()` 填 `PortHolders`（保留空 map，因为 `PortHolders` 字段留着不删——测试还在 set 它，删字段是更大的改动）
- 删 `portHolder()` 函数（成了孤儿，AGENTS.md 要求清自己产生的孤儿）

`cmd/ils/onnode_preflight_test.go`：
- 删 `TestPreflightFailsWhenPortOccupied`（测的旧行为已废）
- 改 `TestPreflightAggregatesAllFailures`：6 项 → 5 项（arch/sudo/disk/egress/docker），去掉 `port_5432`
- 改 `TestPreflightPassesOnCleanNode`：去掉 `PortHolders` set
- 改顶部 doc 注释：preflight 不再检查端口，说明 Bug 3 取舍

`cmd/ils/onnode_preflight_port_test.go`（新）：两个回归测试钉新契约——
- `TestPreflightDoesNotFailWhenPortHeldByTargetContainer`：5432 被 PID 占（模拟自己 round1 的容器），preflight **不** fail
- `TestPreflightHasNoPortCheckItems`：任何输入下 preflight 都不产出 `port_*` 项（防未来退化把端口检查加回来）

`deploy/onnode-apply-runbook.md`：
- §3 失败示例改成 `preflight:docker`（不再是 `port_5432`），加 Bug 3 说明
- §4.3 两轮 → 三轮，版本号 `0.9.0`→`3.1.0`，加"round2 必须进得去 Converge"的验收点
- §4.4 port-hog 场景改成"preflight 放过、StartPostgres 报"

## 没动

- `PreflightDeps.PortHolders` 字段（留着，测试 set 它，删字段是更大改动；`Check()` 不读它）
- Bug 1/2 的修复（C1 已确认通过，没动）
- schema.sql（幂等，C1 已验）

## 验证

```
$ go vet ./cmd/ils/    # 干净
$ go build ./cmd/ils/  # win exit 0
$ GOOS=linux go build ./cmd/ils/   # linux exit 0
$ go test ./cmd/ils/ -run "TestConverge|TestParseTargetState|TestPreflight|TestBoundedRetry|TestProbeBinary|TestConvergePassesPostgres" -count=1
# 15 PASS / 0 FAIL
$ go test ./...       # 全仓无回归
```

TDD 红绿：`TestPreflightDoesNotFailWhenPortHeldByTargetContainer` 先 RED（旧行为 fail），删端口检查后 GREEN；`TestPreflightHasNoPortCheckItems` 同理。两个旧测试（`TestPreflightFailsWhenPortOccupied` 废、`TestPreflightAggregatesAllFailures` 预期数变）按新契约改。

## 本地验不到的

round2/round3 真的进得去 `Converge()` 并全 `already_at_target`——本机无 docker，这是真机三轮的事。runbook §4.3 已写成三轮，请你跑：

- round1：空 → just_converged
- round2：**进得去 Converge**，全 already_at_target（Bug 3 修复的核心证据）
- round3：再跑一遍，仍全 already_at_target（防退化）

## 下一步

改完直接通知你复测。等你 Taipei ECS §4.3 三轮全过（尤其 round2 进得去 Converge）才算这轮过。**不自标完成。**

---

签名：**Zcode (GLM-5.2)**，2026-06-29
