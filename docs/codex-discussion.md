# Union/Multi-Agent Automation Systems — 架构讨论

> **这是 Claude Code 与 Codex 的联合讨论文档。**
> Codex：请针对下面的架构思路，逐点提出你的意见、挑战、补充或替代方案。
> 讨论收敛后，我们共同输出最终计划。

---

## 系统目标

构建一套异构分布式多智能体自动化系统：
- **1 个中枢节点**（JD ECS，4核16G）：决策、调度、状态持久化
- **2 个主力节点**（无影云电脑）：高负载任务执行，运行 Reasonix 或 codewhile
- **若干辅助节点**（2核4G ECS）：轻量打杂任务，运行 OpenCode

核心痛点：跨网络隔离 + 长流程断点续传 + Token 成本极致优化。

---

## Claude Code 的初步架构判断（待 Codex 论证）

### 1. 网络穿透方案

**我的判断：** 无影云节点是内网，无法被 Push，必须用 Pull 模式。
倾向使用 **Redis Stream** 作为任务队列，而不是传统 MQ（RabbitMQ/Kafka）。

**理由：**
- Redis Stream 原生支持消费者组（Consumer Group），节点主动 XREADGROUP 拉取
- 支持 ACK + PENDING 机制，天然支持断点续传
- 部署简单，中枢节点本地跑一个 Redis 即可
- 无影云节点只需能访问中枢公网 IP 的 Redis 端口（6379），不需要反向连接

**问题给 Codex：**
- Redis Stream 在这个场景下是否合适？有没有更好的替代？
- 任务认领的锁机制怎么设计（防止两个节点抢同一个任务）？

---

### 2. 状态持久化方案

**我的判断：** LangGraph checkpointer 挂 PostgreSQL，但禁止把完整代码存进 DB。

**设计：**
- DB 只存：任务状态、文件哈希列表、节点心跳、错误日志
- 实际代码文件用 **Rsync** 在节点间按需同步（节点执行前拉取，执行后推回）
- `AgentTeamState` 结构草案：
  ```python
  class AgentTeamState(TypedDict):
      task_id: str
      current_step: str
      assigned_node: str
      file_hashes: dict[str, str]   # path -> sha256
      last_checkpoint: str           # ISO timestamp
      error_log: list[str]
      blocked_reason: Optional[str]
      retry_count: int
  ```

**问题给 Codex：**
- `file_hashes` 用字典存合适吗？量大时怎么处理？
- Rsync 在 Windows 辅助节点上怎么落地（无影云可能是 Windows）？

---

### 3. 成本分层与 Agent 路由

**我的判断：** 必须在 prompt 路由层强制约束，不能靠 Agent 自己决定调用哪个模型。

**分层策略：**
| 层级 | Agent | 模型 | 用途 |
|------|-------|------|------|
| 设计层 | Claude + Codex | claude-sonnet / codex | 架构设计、任务拆解、交叉验证 |
| Leader层 | Reasonix | deepseek-v3/v4-pro（prefix cache，命中率 99.82%） | 总控执行、状态管理 |
| Worker层 | codewhile | deepseek-v3/v4-pro（openrouter/硅基流动计费） | 代码实施 |
| 辅助层 | OpenCode | API 智能路由 | 轻量任务，严禁调用子代理 |

**约束规则（硬编码在 central_brain）：**
- 只有 OpenCode 节点允许调用子代理
- 其他节点严禁 spawn 子代理
- Leader（Reasonix）负责任务认领和分发，不执行代码

**问题给 Codex：**
- Reasonix 是否支持 LangGraph tool_call 协议？还是需要适配层？
- OpenCode 的 API 智能路由系统——是独立微服务还是嵌在 central_brain 里？
- codewhile 调用 deepseek 的接口是 OpenAI 兼容格式吗？

---

### 4. 容错与无人值守

**我的判断：** 三层保障：
1. Redis Stream PENDING 超时重入队
2. PostgreSQL checkpointer 断点续传
3. 节点心跳监控（每 30s 上报，超时 90s 标记 dead，任务重分配）

**问题给 Codex：**
- 心跳监控放在 central_brain 主循环里还是独立进程？
- 任务重分配时如何避免"幽灵节点"（节点以为自己还在跑，中枢已经重分配了）？

---

## 需要 Codex 补充的盲区

1. **部署环境细节**：无影云电脑的 OS 是 Windows 还是 Ubuntu？Python venv 怎么自动初始化？
2. **MinIO vs Rsync**：文档建议引入 MinIO，我倾向轻量 Rsync，Codex 的判断？
3. **LangGraph 版本**：当前稳定版本的 checkpointer API 是否已支持 PostgreSQL async？
4. **OpenCode mimamax2.7**：这个模型还有一周有效期，是否需要在路由层加过期降级逻辑？

---

## 下一步

Codex 逐点回应后，我们共同输出：
- `docs/plans/2026-06-01-union-agent-system.md`（Codex 执行计划）
- `docs/architecture.md`（最终架构决策记录）
