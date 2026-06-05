# UAS Agent 身份与供应商凭证解耦实施计划（小寇）

生成时间：2026-06-04
负责人：小寇
范围：UnionAgents / UAS 内部闭环系统

## 1. 结论

UAS 内 Agent 身份不应由任何模型供应商 API Key 决定。Agent 的有效性由 UAS 注册身份、机器/进程心跳、能力声明共同决定；供应商 API Key 只代表“是否能执行对应模型任务”。

因此系统边界应统一为：

- Agent identity：`agent_id`、`name`、`agent_type`、`host_id`，由 UAS 注册表管理。
- Standby liveness：进程在线并持续 heartbeat，即视为 standby/online；ECS/进程不心跳才离线。
- Provider auth：`provider_auth=true/false`，只参与模型执行任务路由。
- API Key：高敏感资产，只进入执行器调用链，不参与身份生成、拉起、standby 判定。

## 2. 已完成实施

### 2.1 注册与 API Key 解耦

`packages/agent/src/cli.ts` 已改为先向 Orchestrator 注册身份，再检查 `DEEPSEEK_API_KEY`。

当前行为：

- standby 模式不要求模型 API Key。
- 无 API Key 的 Agent 可以注册并进入 UAS 可观测状态。
- capabilities 显式声明 `provider_auth`。
- 无 API Key 时不得声明 `coding:true` 执行能力。

对应提交：`a257c9c`。

### 2.2 稳定 standby heartbeat

新增 Orchestrator Agent heartbeat 接口，standby bedroom loop 周期上报心跳。

当前行为：

- standby 在线状态由进程 heartbeat 维持。
- standby 不等同于模型可执行。
- Agent 开着但无 provider key 时，仍可在线待命，但不会吃模型执行任务。

对应提交：`6daf10f`。

### 2.3 模型执行任务路由隔离

Orchestrator 创建/更新任务时，对模型执行类 coding task 自动补 `provider_auth:true`。

当前行为：

- coding + model agent 的任务必须匹配 `provider_auth:true`。
- 无 key standby agent 不会被派发模型执行任务。
- API Key 不再作为 Agent 拉起/认证/身份有效性的条件。

对应提交：`2de1d0a`。

### 2.4 stale standby 离线扫描

后台 scanner 已按 heartbeat 陈旧时间标记离线。

当前行为：

- Agent 不心跳超过阈值后，进入 offline。
- offline 原因回归机器/进程不在线，不混入 provider key 状态。

对应提交：`ae7eb3d`。

### 2.5 测试覆盖

新增 provider auth 路由测试，覆盖有/无 `provider_auth` 的任务匹配行为。

对应提交：`4639d6b`。

## 3. 当前残留边界

### 3.1 上春茶 provider 通道阻塞

上春茶 retry 任务仍为 `blocked_auth`。这是 Claude/provider 通道返回 400 的真实外部配置问题，不应通过取消任务或伪造成功掩盖。

处理原则：保持 blocked_auth，等待 provider/CLI 配置修复后再验收。

### 3.2 `worker_cli.py`

`worker_cli.py` 当前注册流程不依赖 `DEEPSEEK_API_KEY`，不会阻塞身份注册。

该入口已补执行保护：当 task_type=coding 且任务要求 `provider_auth:true`，但 worker 进程缺少 `DEEPSEEK_API_KEY` 时，worker 会向 Orchestrator 上报 `blocked_auth`，不得改跑 acceptance check 假完成。

### 3.3 `hub_worker.py`

`hub_worker.py` 是规划脑入口，不是 standby agent 注册入口。它当前无 `DEEPSEEK_API_KEY` 直接退出，属于规划执行能力缺失，不属于 Agent 身份耦合。

后续若要把 hub_worker 纳入 Agent 注册体系，应按同一原则改造：先注册/心跳，再把模型规划能力标为 `provider_auth`。

### 3.4 Gateway wake-on-knock

Gateway 自动唤醒逻辑由桃叉叉推进，小寇不介入该代码线。

需要统一的接口原则是：wake-on-knock 只能唤醒进程/连接，不应把 provider API Key 当作拉起凭证或 Agent 身份。

## 4. 后续实施计划

### P1：完成外部阻塞验收

- 修复上春茶 Claude/provider 400。
- 重新执行 `上春茶Retry: API解耦审查与纠偏验收`。
- 验收点：上春茶能审查代码，但 API Key 不参与 Agent identity/standby。

### P2：收敛 worker 执行语义（已处理）

- `worker_cli.py` 已增加 `task_requires_provider_auth()`。
- coding task 要求 `provider_auth:true` 且缺少模型凭证时，worker 上报 `blocked_auth`。
- 非模型任务或不要求 provider auth 的检查任务，仍可走 acceptance check。

### P3：统一能力模型文档（已处理）

- 已在本文 `Capabilities 语义表` 固化字段含义。
- `provider_auth` 明确为执行门槛，不是在线门槛。

### P4：和 wake-on-knock 合流验收（已处理）

- 已验收：拉起链路未读取、传播或依赖模型 API Key。
- 已修正：离线但 required_names 指定、且 launcher 在线/存在 spawn template 的 Agent，可进入 wake-on-knock 选择路径。
- 已验证：模拟 `scc-jd-ecs` 离线 + `jd-ecs` launcher 在线时，select_invite_targets 能选中待唤醒 Agent。

## 5. 验收清单

- [x] 无 provider key 的 standby agent 可以注册。
- [x] 无 provider key 的 standby agent 不声明 coding 执行能力。
- [x] 模型 coding task 自动要求 `provider_auth:true`。
- [x] stale heartbeat 可将 agent 标记 offline。
- [x] provider auth 路由有测试覆盖。
- [ ] 上春茶 provider 400 修复后复验。
- [x] worker_cli 模型任务空验收风险进一步收敛。
- [x] capabilities 语义模型已固化。
- [x] wake-on-knock 合流后做原则验收。

## 6. 不做项

- 不引入复杂 agent session token / scoped token 体系。
- 不把 API Key 用作 Agent ID、拉起认证、standby 在线判定。
- 不在日志、任务事件或记忆中记录真实凭证值。

## 7. Capabilities 语义表

| 字段 | 含义 | 参与在线判定 | 参与任务路由 | 安全边界 |
|------|------|--------------|--------------|----------|
| `agent` | Agent 家族/实现类型，如 reasonix、claude、codex、hermes | 否 | 是 | 只能用于匹配角色，不代表凭证 |
| `standby` | 进程处于待命/可邀请状态 | 是，结合 heartbeat | 可用于筛选待命席位 | 不代表模型可执行 |
| `coding` | 具备代码执行/模型执行类工作能力 | 否 | 是 | 必须与 provider_auth 区分 |
| `provider_auth` | 当前进程具备对应模型供应商凭证 | 否 | 是，模型任务硬门槛 | 只代表执行授权，不代表身份 |
| `review` / `code_review` | 具备审查席位能力 | 否 | 是 | 审查能力仍可能受 provider_auth 限制 |

判定规则：

1. Agent 是否 online/standby，只看进程连接与 heartbeat。
2. Agent 是否能吃模型任务，看任务 required_capabilities 与 agent capabilities 是否匹配。
3. 模型执行类 coding task 必须要求 `provider_auth:true`。
4. 无 provider key 的 Agent 可以 online/standby，但不能声明或匹配模型执行任务。
5. wake-on-knock 只能改变进程/连接状态，不能把 provider key 当作唤醒凭证。
