# Codex Architecture Review Handoff for Claude Code

## 目标

请基于现有 Union/Multi-Agent Automation Systems 方案，完善为一套可落地的分布式多 Agent 执行系统设计，并将实施任务拆分给对应 Agent。

核心目标不是“让多个 Agent 同时工作”，而是：

> 中心脑只负责任务图、策略、状态和验收；Worker 通过 Pull + Lease 安全领取任务；所有执行都产生日志、artifact 和可恢复状态；失败被分类为可重试、需等待、需授权、需人工确认或最终失败。

## Codex 总体意见

现有架构方向成立：

- 中心调度 + 分布式 Worker 适合异构算力。
- Worker 主动 Pull 适合无影云等内网/隔离节点。
- PostgreSQL 持久化适合承载任务状态、事件日志和恢复点。
- Claude/Codex/Reasonix/codewhile/OpenCode 分层使用，有利于控制成本。

但当前稿更像愿景和初始 handoff，缺少决定系统能否无人值守的执行协议。必须补齐：

- 任务租约和心跳。
- 明确失败态。
- 幂等和重试。
- Worker 能力上报。
- Artifact 存储边界。
- 验收节点和人工介入节点。

## 推荐 MVP 范围

第一阶段只做最小可验证闭环，不要一开始做完整智能路由或复杂 UI。

MVP 包含：

- 1 个中心 Orchestrator。
- 1 个 PostgreSQL 数据库。
- 2 个 Worker 节点，支持主动 Pull。
- 一个 CLI Worker 进程。
- 任务状态机。
- Lease + heartbeat。
- Artifact 写入。
- 基础验收命令。
- 失败分类和可见化日志。

MVP 暂不做：

- 复杂前端 dashboard。
- 自动购买、自动扩容、自动密钥分发。
- 完整对象存储集群。
- 多模型全自动智能调度。
- 无限制并发执行。

## 架构分层

建议拆成三层，不要让 LangGraph 或中心脑承担所有职责。

### 1. Orchestrator

职责：

- 拆分任务。
- 生成任务依赖图。
- 选择任务类型和执行策略。
- 决定是否重试、阻塞、取消或人工介入。
- 运行最终验收。

Orchestrator 可以使用 LangGraph 表达流程，但不建议直接把 LangGraph 当成跨机器任务队列。

### 2. Task Queue / Lease

职责：

- 任务排队。
- Worker 领取任务。
- 租约过期回收。
- 心跳检测。
- 重试次数限制。
- 防止重复执行导致状态互踩。

第一阶段可用 PostgreSQL 实现，不必额外引入 RabbitMQ、Redis 或 Kafka。

### 3. Artifact Store

职责：

- 存储日志。
- 存储 patch。
- 存储测试结果。
- 存储截图、报告、构建产物。
- 存储执行摘要。

建议第一阶段用本地目录或对象存储兼容接口。数据库只存 artifact URI、hash 和 metadata，不存大段代码或大文件。

## PostgreSQL 核心表建议

### agents

记录 Worker 和 Agent 能力。

字段建议：

- `id`
- `name`
- `agent_type`
- `host_id`
- `status`
- `capabilities`
- `model_policy`
- `max_concurrency`
- `last_heartbeat_at`
- `created_at`
- `updated_at`

### tasks

记录任务主状态。

字段建议：

- `id`
- `parent_task_id`
- `title`
- `description`
- `task_type`
- `status`
- `priority`
- `dependencies`
- `acceptance_check`
- `required_capabilities`
- `max_attempts`
- `created_by`
- `created_at`
- `updated_at`

### task_attempts

记录每次执行尝试。不要只在 `tasks` 表上覆盖状态，否则无法审计失败原因。

字段建议：

- `id`
- `task_id`
- `attempt_no`
- `agent_id`
- `lease_owner`
- `lease_expires_at`
- `heartbeat_at`
- `started_at`
- `finished_at`
- `status`
- `exit_code`
- `error_type`
- `error_message`
- `summary`

### artifacts

记录任务产物。

字段建议：

- `id`
- `task_id`
- `attempt_id`
- `artifact_type`
- `uri`
- `sha256`
- `metadata`
- `created_at`

### events

记录可追踪事件流。

字段建议：

- `id`
- `task_id`
- `attempt_id`
- `agent_id`
- `event_type`
- `message`
- `payload`
- `created_at`

## 任务状态机

必须显式区分不同失败类型，避免所有异常都显示为“处理中”。

建议任务状态：

- `queued`
- `leased`
- `running`
- `blocked_permission`
- `blocked_auth`
- `blocked_rate_limit`
- `blocked_env`
- `timeout_silent`
- `cancelled`
- `failed_retryable`
- `failed_final`
- `needs_review`
- `done`

关键规则：

- Worker 领取任务后进入 `leased`。
- Worker 开始实际执行后进入 `running`。
- Worker 必须定期 heartbeat。
- 超过 `lease_expires_at` 且无 heartbeat，进入 `timeout_silent` 或重新排队。
- 外部登录失败、Cloudflare/AWS/GitHub 等授权失败，进入 `blocked_auth`。
- Provider 限流进入 `blocked_rate_limit`，并写入 `blocked_until`。
- 需要用户确认的命令进入 `blocked_permission`。
- 验收失败但可重试进入 `failed_retryable`。
- 超过最大重试次数进入 `failed_final`。
- 需要人工判断的结果进入 `needs_review`。

## Worker Pull 协议

Worker 端不要只做简单轮询。必须实现 lease 语义。

### Worker 启动

Worker 启动后上报环境指纹：

- OS / arch。
- Python / Node / pnpm / git 版本。
- 可用命令。
- agent 类型。
- 模型或 API 路由能力。
- workspace 根目录。
- 网络能力。
- secret scope。
- 并发上限。

### Worker 领取任务

领取条件：

- 任务状态为 `queued` 或可重试。
- 依赖已完成。
- Worker capabilities 满足 `required_capabilities`。
- 当前并发未超过上限。

领取动作必须是原子操作：

- 设置 `lease_owner`。
- 设置 `lease_expires_at`。
- 创建 `task_attempts`。
- 写入 `events`。

### Worker 执行任务

执行期间：

- 定期 heartbeat。
- 流式写日志或阶段事件。
- 产物写入 artifact store。
- 不直接修改其他 Worker 的任务状态。

### Worker 完成任务

完成后：

- 写入 summary。
- 写入 artifact URI。
- 执行 acceptance check。
- 成功则标记 `done`。
- 失败则按 error_type 转入对应状态。

## Agent 分工建议

### Claude Code

职责：

- 总架构设计。
- 状态机定义。
- 数据库 schema 评审。
- 关键边界和安全策略。
- 最终验收。

限制：

- 不做长时间全仓扫描。
- 不承担大量机械代码实现。

### Codex

职责：

- 落代码。
- 写 Worker CLI。
- 写 schema/migration。
- 写测试。
- 做交叉审查。

### Reasonix

职责：

- 长任务执行协调。
- 任务拆解后的实施 leader。
- 根据总纲分发实施任务。
- 回收执行摘要。

### codewhile

职责：

- 主力 Worker。
- 执行明确代码任务。
- 处理低成本批量任务。

### OpenCode

职责：

- 酌情参与 API 智能路由、辅助实现或非关键任务。

限制：

- 不作为核心代码质量最终责任方。
- 不无限制调用子代理。

## 成本策略

成本策略不要只写在 prompt 里，应做成可配置 policy。

策略维度：

- 任务类型：设计、代码、测试、搜索、部署、复盘。
- 风险等级：只读、可回滚修改、不可逆操作。
- 上下文规模：单文件、小模块、全仓、跨仓。
- Provider 状态：rate limit、余额、失败率。
- Agent 能力标签：coding、review、browser、shell、long-running。

建议：

- Claude/Codex 处理架构、关键代码和验收。
- Reasonix/codewhile 处理长流程、明确实现和低成本执行。
- OpenCode 只在有明确收益时参与。

## 文件和代码状态管理

不要把 `current_codebase` 作为大字符串存入数据库。

建议：

- Git 仓库作为代码真源。
- 数据库只存 commit、branch、diff hash、artifact URI。
- 大文件使用 MinIO / S3-compatible / rsync / Git LFS 之一。
- Worker 执行前根据任务声明拉取 workspace snapshot。
- patch、日志、测试结果都作为 artifact 保存。

MVP 可先用：

- Git + patch 文件。
- 本地 artifact 目录。
- PostgreSQL metadata。

等产物规模变大后再接 MinIO。

## 验收节点

每个任务必须带 acceptance check。

验收类型：

- 命令验收：如 `pnpm test`、`pytest`、`curl /health`。
- 文件验收：目标文件存在、schema 生成、配置写入。
- 行为验收：API 返回、UI 截图、日志事件。
- 人工验收：不可逆操作或高风险变更。

没有 acceptance check 的任务，不应自动进入 `done`。

## 权限边界

必须区分 read-only 和 mutating 操作。

规则：

- 读文件、读日志、查状态可以自动执行。
- 修改代码可以在指定 workspace 内执行。
- 删除、部署、重置、覆盖远端、修改生产数据必须进入 `blocked_permission`。
- Worker 不应拥有超过任务需要的密钥范围。
- Secret 不进入日志、artifact 或 prompt。

## 第一阶段实施任务

建议 Claude Code 将任务拆成以下 todo：

1. 设计并确认 `tasks`、`task_attempts`、`agents`、`artifacts`、`events` schema。
2. 实现 PostgreSQL migration。
3. 实现中心 Orchestrator 的任务创建、依赖判断、状态转换。
4. 实现 Worker register。
5. 实现 Worker poll + lease。
6. 实现 Worker heartbeat。
7. 实现 Worker complete/fail。
8. 实现 artifact 写入。
9. 实现基础 CLI worker。
10. 实现一个示例任务：读取 repo、修改一个小文件、运行验收命令、回写结果。
11. 加入 `blocked_auth`、`blocked_rate_limit`、`timeout_silent` 的模拟测试。
12. 输出一份运行手册。

## 最终交付标准

第一阶段完成后，系统应能证明：

- Worker 可从中心领取任务。
- Worker 掉线后任务不会永久卡死。
- 静默超时会被识别。
- 授权失败会进入 `blocked_auth`。
- Provider 限流会进入 `blocked_rate_limit`，并带 `blocked_until`。
- 任务产物可追踪。
- 验收失败不会被误判为完成。
- 中心可以重新调度可重试任务。

## 给 Claude Code 的工作指令

收到本 handoff 后，请先不要直接大规模写代码。请先输出：

1. 最终 MVP 架构图或模块清单。
2. PostgreSQL schema 草案。
3. Worker 协议草案。
4. 状态机转移表。
5. 第一阶段 todo。
6. 哪些任务分配给 Codex、Reasonix、codewhile、OpenCode。

然后与 Codex 做一次交叉验证，确认状态机、lease、artifact 和验收边界无明显漏洞后，再进入实现阶段。
