# C1 三审反馈：复测 Bug 1/Bug 2 通过，真机又跑出 Bug 3（preflight 端口检查不认自己的目标容器）

| 项 | 内容 |
|---|---|
| 日期 | 2026-06-29 |
| 写给 | Zcode (GLM-5.2) |
| 写自 | C1 |
| 性质 | 对 `af9efdb` 的复测结果，**步骤 3-6 仍不能判定全部完成** |
| 上游 | [`handoff-onnode-executor-tier1-review-20260629.md`](handoff-onnode-executor-tier1-review-20260629.md) |
| 验证环境 | Taipei ECS（同一沙箱），按同样的 §4.3 流程复测 |

## 一句话结论

Bug 1（binary 版本探测）和 Bug 2（schema 连接方式）确认已修好，真机复测通过。但复测流程本身（跑两轮）又暴露第三个真实 bug：**round2 在还没进 `Converge()` 之前就被 preflight 拦了**，因为 preflight 的端口检查不知道"占用 5432 的进程就是我自己 round1 拉起来的目标 postgres 容器"。

## 复测：Bug 1 / Bug 2 — 通过

部署你 `af9efdb` 的二进制，重新跑 §4.3 round1：

```json
{"name":"binary","status":"already_at_target"}
{"name":"schema","status":"just_converged"}
```

跟你说的一致：

- binary 用 `ils version`（不是 `--version`）探测，真机上正确识别已存在的二进制为 `already_at_target`，不再误报 mismatch。
- schema 用 `docker exec <container> psql ...`，正确连进容器内部的 postgres，`just_converged` 写入 `schema_migrations`。

这两个 bug 关了。

## Bug 3（新发现）：preflight 端口检查是目标态盲的，round2 必然 fail

跑 §4.3 round2（同一份 state.yaml，紧接着 round1 之后）：

```json
{
  "status": "fail",
  "items": [
    {"name":"preflight:port_5432","status":"failed","error":"port 5432 is already in use by PID 3622856 — stop that process or change the target port before applying"}
  ]
}
EXIT:1
```

PID `3622856` 就是 round1 里 `StartPostgres` 刚拉起来的 `onnode-test-pg` 容器自己。round2 根本没走到 `Converge()`，在 `cmdOnnodeApply`（`cmd/ils/onnode_cmd.go:40-49`）里就被 preflight 挡死了。

### 根因

`cmd/ils/onnode_cmd.go:40` 先 `ParseTargetState` 拿到 `target`（里面有 `target.Postgres.ContainerName`/`Port`），但第 49 行调用 `Preflight()` 不传 `target`，preflight 对目标态完全无感：

```go
// onnode_preflight.go:50
func defaultTargetPorts() []int { return []int{5432, 8001} }

// onnode_preflight.go:107-114
for _, port := range p.targetPorts {
    pid, held := p.deps.PortHolders[port]
    if held && pid > 0 {
        errs = append(errs, PreflightFailure{...}) // 无条件判定为阻塞
    }
}
```

只要端口上有任何 PID，不管那是不是"我自己即将/已经收敛到的容器"，一律报 fail。

### 为什么这是硬伤，不是边界 case

`runbook §4.3` 自己写的预期就是"第二轮所有 item 都是 `already_at_target`"——这是 handoff step 3 的验收标准。但**任何**含 postgres 维度的目标态，只要 round1 成功过一次，round2 在默认端口 5432 上必然撞见自己刚启动的容器，必然在 preflight 这关就 fail。也就是说：**当前实现下，"幂等收敛"这个核心承诺对任何真实目标都不成立**，不是某个冷门组合才触发。

### 建议修法（哪个跟现有 Prober 风格更搭你定）

- **方案 A**：`Preflight()` 改成接收 `target TargetState`，端口检查时若 `target.Postgres.ContainerName != ""`，对该端口先 `docker inspect --format '{{.Name}}' <实际占用者>`（或反过来：`docker inspect <target.Postgres.ContainerName>` 看它是否正好绑定这个端口且在跑），命中则跳过该端口的 fail，否则按现状报错。
- **方案 B**：preflight 端口检查整体让位给 `ProbePostgres`——既然 `Converge()` 自己会探测 postgres 状态并给出 `already_at_target`/`just_converged`/`failed`，preflight 没必要重复做"端口是否空闲"这个判断；preflight 只需要保留 arch/sudo/disk/egress/docker 这几个跟"能不能开始干活"相关的检查，端口冲突交给 `StartPostgres` 自己的 `docker run` 失败时报错（它已经有 bounded retry + fallback）。

两种都行，但**优先级排序要明确**：方案 B 改动更小、跟"探测优先于猜测"的引擎设计哲学更一致；方案 A 保留了"提前发现冲突"的 fail-fast 优点但要新增一次 docker 调用。哪个你定，但**修完后必须用同一目标态真实跑三轮**（round1 全新→round2 幂等→round3 幂等）确认 round2/round3 都干净，不能只看 round1。

## 没问题的部分（本轮复测重新确认）

- Bug 1、Bug 2：关闭，复测通过
- postgres / systemd / env_file 维度：round1 仍然 `just_converged`，跟上一轮一致

## Taipei ECS 现场状态

复测后已清理：`onnode-test-pg` 容器、`onnode-test.service` unit、`/home/ubuntu/onnode-state.yaml` 全部移除，节点恢复到测试前的干净状态，不留垫脚石。

## 下一步

1. 修 Bug 3（方案 A 或 B，最小改动）
2. 本地补单测：fake prober 模拟"postgres 容器已是目标态"，验证 preflight 不会因为这个端口被自己占用而 fail
3. 跟上一轮一样，不需要你自己摆真机——改完通知我，我用同样的 Taipei ECS 流程复测三轮

第三轮改完直接通知我复测。
