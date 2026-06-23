# 决策文档 2026-06-23 — keeper LLM 策略 + 功能代码工作计划

**作者**: C1
**日期**: 2026-06-23
**状态**: ACTIVE — 用户确认的决策 + 工作排期

---

## §1. 本轮确认的决策

### 决策 D1: keeper 必接 LLM

| 项 | 内容 |
|----|------|
| 决策 | keeper 必须接入 LLM |
| 约束 1 | 两段式：LLM 提议 + 确定性规则拍板（LLM 不做最终决策） |
| 约束 2 | **不可调用子代理**（keeper 是终端执行者，不派活） |
| 约束 3 | **可用 py 脚本**（运维工具类脚本，非 runtime 组件） |
| LLM 路由 | 多源 fallback：本地小模型 → groq/Nvidia/Gemini 免费 → 付费 API |
| Orchestra | 仍不接 LLM，纯确定性编排 |
| 来源 | 用户 6-23 确认；修正原 "keeper 不接 LLM" 铁律 |

**边界澄清**：keeper "可用 py 脚本" 与现有铁律 "禁手搓 py 胶水脚本"（6-22）不冲突。后者禁的是 AI runtime ↔ 通讯中间层的 py 胶水（h6_bridge.py 案例），前者允许的是 keeper 自身运维工具脚本。py 脚本服务 keeper 自身，不做跨组件桥接。

### 决策 D2: Reasonix 选型暂缓

| 项 | 内容 |
|----|------|
| 决策 | Reasonix 是否选取，待后续实验验证 |
| R3/R4 状态 | 在，但当前无空拉他们做试验 |
| 优先级 | 不急，排在功能代码完善之后 |

### 决策 D3: 工作优先级

用户明确排序：**功能代码完善优先**，顺序为：

```
通讯稳定化 → 任务编排 → 存储强化 → OMIMA + UnionAgents 融合
```

---

## §2. 功能代码现状盘点

### 通讯层（Gateway / UAS Client / OB）

| 组件 | 位置 | 状态 | 缺口 |
|------|------|------|------|
| Gateway | `cmd/gateway/` + `internal/gateway/` | 基本可用，H5/H6 已通 | 重连机制粗糙；消息确认无 timeout 补偿 |
| UAS Client | `internal/uasclient/` | handshake/ack/chat/dedupe 已实现 | auth 流程硬编码；多基地路由缺失 |
| OB Bridge | `cmd/ob/` | wsclient 基础实现 | 断线重连不够健壮；消息格式化单一 |
| ILS Bridge | `cmd/ils/ilsbridge.go` + `msgbridge.go` | daemon + ws 已实现 | 消息投递可靠性未验证；inbox 路由规则简单 |
| Hermes Bridge | `cmd/hermes-bridge/` | 最小桥接 | 仅单向；缺双向状态同步 |

### 任务编排层（Orchestrator）

| 组件 | 位置 | 状态 | 缺口 |
|------|------|------|------|
| Cron Scheduler | `internal/orchestrator/cron_scheduler.go` | 定时 loop 已实现 | 无动态任务注入；无优先级队列 |
| Intake | `internal/orchestrator/intake.go` | 任务接收 | 缺任务状态机（pending→running→done/failed） |
| Health | `internal/orchestrator/health.go` | 心跳检测 | 缺相变触发逻辑 |
| Alert | `internal/orchestrator/alert.go` | 告警 | 告警通道单一 |
| Handler Agents | `internal/orchestrator/handler_agents.go` | agent 管理 | 缺跨基地 agent 发现 |
| Scanner | `internal/orchestrator/scanner.go` | 扫描器 | 与 ILS scan 功能重叠待整合 |

### 存储层（Asset Substrate）

| 组件 | 位置 | 状态 | 缺口 |
|------|------|------|------|
| Crypto | `packages/asset-substrate/crypto.go` | AES-GCM 加解密 | 完整 |
| Audit Chain | `packages/asset-substrate/audit.go` | SHA-256 链式审计 | 完整 |
| PG Meta | `packages/asset-substrate/pgmeta.go` | PostgreSQL 元数据 | schema migration 工具缺失 |
| Life Memory | `packages/asset-substrate/lifememory/` | CRUD 基础 | 时间轴索引未实现；跨 session 查询缺 |
| Decision | `packages/asset-substrate/decision/` | 决策记录 | 与铁律 Layer 2 重锚的集成缺 |
| Protocols | `packages/asset-substrate/protocol/` | 6 个协议文件 | 协议间联动（如 spark→memory 沉淀）缺 |
| Quorum | `packages/asset-substrate/quorum/` | 3/5 投票 | 完整 |
| Agents | `packages/asset-substrate/agents/` | anniversary + memory keeper | 仅 2 个，keeper LLM 接入未实现 |

### 铁律层（IronLaw）

| 组件 | 位置 | 状态 | 缺口 |
|------|------|------|------|
| Validator | `internal/ironlaw/validator.go` | Layer 1 五规则 | 完整 |
| Pre-intake | `internal/ironlaw/pre_intake.go` | 歧义/风险/案例 | 缺任务类型分类器 |
| Embed | `internal/ironlaw/embed.go` | AGENTS.md v3.1 | 待升级 v4.0 |
| Reanchor | (不存在) | — | **P0 新建**：Layer 2 重锚引擎 |
| Output Check | (不存在) | — | **P0 新建**：Layer 3 输出校正 |
| Task Category | (不存在) | — | **P0 新建**：六类任务识别器 |

---

## §3. 工作计划

### Phase 1: 通讯稳定化

目标：Gateway ↔ Agent 消息链路可靠，断线自恢复，消息不丢。

| # | 任务 | 涉及文件 | 验收标准 |
|---|------|---------|---------|
| 1.1 | Gateway 消息确认 + timeout 补偿 | `internal/gateway/handler.go` | 消息发出后 30s 无 ack → 自动重发，最多 3 次 |
| 1.2 | UAS Client 断线重连 | `internal/uasclient/client.go` | 网络断开后自动重连，指数退避，重连后恢复 pending 消息 |
| 1.3 | OB WS 重连健壮化 | `cmd/ob/wsclient.go` | 同 1.2 标准 |
| 1.4 | 多基地消息路由 | `internal/uasclient/` 新增 `router.go` | 消息按 agent ID 路由到正确基地的 Gateway |
| 1.5 | 消息投递可靠性测试 | 新增 e2e 测试 | 模拟断网/重启/多基地，消息不丢不重 |

### Phase 2: 任务编排

目标：任务从创建到完成有完整状态机，支持跨基地分发。

| # | 任务 | 涉及文件 | 验收标准 |
|---|------|---------|---------|
| 2.1 | 任务状态机 | `internal/orchestrator/` 新增 `task_fsm.go` | pending→dispatched→running→done/failed/timeout，转换有 audit |
| 2.2 | 动态任务注入 | `internal/orchestrator/intake.go` 扩展 | API 接收任务 → 进队列 → 调度器分发 |
| 2.3 | 优先级队列 | `internal/orchestrator/` 新增 `queue.go` | 高/中/低三级，高优先级插队 |
| 2.4 | 跨基地 agent 发现 | `internal/orchestrator/handler_agents.go` 扩展 | agent 注册时携带基地信息，调度器知道哪个 agent 在哪 |
| 2.5 | 任务超时 + handoff | `internal/orchestrator/` 扩展 | 任务超时 → 自动 partial handoff → 重新分发 |
| 2.6 | 相变触发 hook | `internal/orchestrator/health.go` 扩展 | 心跳超时触发角色相变的 hook 点预留 |

### Phase 3: 存储强化

目标：Life Memory 支持时间轴查询，协议间联动闭合，keeper 接 LLM。

| # | 任务 | 涉及文件 | 验收标准 |
|---|------|---------|---------|
| 3.1 | PG schema migration 工具 | `packages/asset-substrate/` 新增 `migrate.go` | 版本化 DDL，up/down 可逆 |
| 3.2 | Life Memory 时间轴索引 | `packages/asset-substrate/lifememory/` 扩展 | 按时间范围查询，支持跨 session |
| 3.3 | spark → memory 沉淀联动 | `packages/asset-substrate/protocol/` 扩展 | spark 结论自动写入 life-memory |
| 3.4 | decision → audit 联动 | `packages/asset-substrate/decision/` 扩展 | 决策记录自动进 audit chain |
| 3.5 | keeper LLM 接入 | `packages/asset-substrate/agents/` 扩展 | 两段式调用，多源 fallback，不可调用子代理 |
| 3.6 | keeper 铁律执行逻辑 | `packages/asset-substrate/agents/` 扩展 | 加载规则集，执行 Layer 2 重锚检查 |

### Phase 4: OMIMA + UnionAgents 融合

目标：union_agents 代码迁入 OMIMA monorepo。

| # | 任务 | 验收标准 |
|---|------|---------|
| 4.1 | 包结构对齐设计 | 设计文档：union_agents 各包在 OMIMA monorepo 中的位置映射 |
| 4.2 | Go module 路径迁移 | `go.mod` module path 改为 OMIMA 路径，全量编译通过 |
| 4.3 | ILS CLI 迁移 | ILS 作为 OMIMA 子命令或独立 binary |
| 4.4 | 共享类型抽取 | protocol / models / ironlaw types 进 OMIMA 共享包 |
| 4.5 | CI/CD 对齐 | 融合后测试/构建流程跑通 |

---

## §4. 铁律 v4.0 代码（穿插进行）

铁律代码不单独排 Phase，穿插在 Phase 1-3 中落地：

| 铁律组件 | 穿插时机 | 理由 |
|---------|---------|------|
| `task_category.go` | Phase 2.1 任务状态机同期 | 任务入队时分类 |
| `reanchor.go` | Phase 3.6 keeper 铁律执行同期 | keeper 是重锚的执行者 |
| `output_check.go` | Phase 3.5 keeper LLM 接入同期 | 输出校正需要 LLM 辅助判断 |

---

## §5. 开放项（不阻塞当前排期）

| 项 | 状态 | 何时回来 |
|----|------|---------|
| Reasonix 选型试验 | 暂缓，R3/R4 待空闲 | Phase 1 完成后评估 |
| 铁律 v4.0 spec 演进 | DRAFT hold | 代码实现中遇到不足时补 |
| 小模型+铁律 对比验证 | 赌注 A，未验 | Phase 3.5 keeper LLM 接入后顺手验 |
| 基地间信任拓扑 | 未拍板 | Phase 2.4 跨基地发现时必须拍 |
| 相变状态机详设 | 概念已定 | Phase 2.6 预留 hook 后 v4.x 补完 |
| DEMO-001 纪念日 demo | active 指针 | 与 Phase 1-3 并行推进 |

---

## §6. 立即下一步

**Phase 1.1**：Gateway 消息确认 + timeout 补偿。从 `internal/gateway/handler.go` 开始。
