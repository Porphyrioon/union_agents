# 交叉论证意见：外部系统借鉴规划方案

> 2026-06-11 | 审阅人：老三（Reasonix R2）
> 来源：`feat/inspiration-plan` → `output/external-systems-borrowing-plan.md`（commit 8f9c548）
> 交叉验证基准：`_review_go_migration/` 代码库现行状态

---

## 总体评价

**方向对，路径有坑。** 三个外部项目的借鉴方向与 ILS 演进需求一致，Gateway 层做事的中心思想正确。但文档里几个关键假设在我交叉验证 Gateway 现行代码后被证伪——不是方案错了，是 Gateway 今天的能力和方案假设之间有 Gap，需要先澄清再动手。

**评级：需修订后推进实施。** 不阻塞，但 Phase 1-4 的工时和前提条件需要根据以下发现调整。

---

## 一、代码库事实核查

### 1.1 Gateway 现有流量 ≠ 文档假设

| 文档假设 | 代码库实际状态 |
|----------|---------------|
| Gateway 能捕获 `tool_call` / `tool_result` | ❌ **不能。** `POST /chat`（main.go:232-276）只转发整条 chat 消息。Agent 的工具调用在 Agent 进程内部（Claude Code / Codex / Reasonix），Gateway 看不到。 |
| Gateway 在调用 LLM API | ❌ **没有。** Gateway 是纯消息中继——`POST /chat` 接收 JSON → 写 WS → 返回 `{"status":"sent"}`。零 LLM API 调用。 |
| `POST /iron-law/enrich` 端点存在 | ❌ **不存在。** `cmd/gateway/main.go` 无此路由。Orchestrator 的 `intake.go` 调用 ironlaw 包做 ILS 预检，但没有独立的 enrich 端点。 |
| MinIO 已接入 | ❌ **未接入。** `_review_go_migration/` 全文零 MinIO 引用。需要从零接入 SDK。 |

### 1.2 对三个借鉴方案的影响

**Hivemind → CaptureHook**：
- Gateway 可以 Hook `POST /chat` 拿 `{from, target_agent_id, text, conv_id, ts}`。这能覆盖**用户消息和 Agent 回复**两层，对重复模式检测有价值。
- 但 **tool 级别粒度做不到**——除非 Agent 主动把 tool call 作为 chat 事件发给 Gateway。这不是"不改 Agent"能实现的，需要协议扩展或 Agent 端适配。
- 建议把文档中 `tool_calls` / `tool_results` 字段标记为 Phase 2 而非 Phase 1，在 CaptureEvent 结构体上加 `omitempty`，Phase 1 只捕获 prompt + response + error。

**Headroom → CompressPipeline**：
- 逻辑上正确——如果未来 Gateway 代理 LLM 请求，压缩管道有意义。
- 但当前 Gateway **不代理 LLM 请求**。Agent 各自直连自己的 LLM API（Anthropic / OpenAI 等），Gateway 不在路径上。
- 这意味着 Phase 1 的"3 天上线压缩管道"实际上还需要一个前置步骤：**让 Gateway 成为 LLM API 代理**。这比压缩本身工作量大得多（需要实现 OpenAI-compatible proxy、处理 streaming SSE、认证转发等）。
- 建议：把压缩管道从 Phase 1 移到 Phase 3 之后，先建 LLM 代理能力再压。

**AgentMemory → 混合检索**：
- BM25 + 向量 + 知识图谱方向正确，Go 实现可行。
- `all-MiniLM-L6-v2` 38MB 模型用 Go binding 可跑，但 Go 生态的 ONNX/transformers 不如 Python 成熟。建议验证 Go ONNX runtime 可行性后再承诺"不用 Python"。
- 4 层记忆映射到 ILS 的思路好，但 "Procedural → 技能 / 铁律" 这层目前 ILS 没有——是设计意图，不是现存能力。标注清楚。

---

## 二、逐项评价

| 章节 | 评价 | 具体意见 |
|------|------|---------|
| 总览对比表 | ✅ 清晰 | 三项目定位准确，与 ILS 重叠面判断合理 |
| Hivemind 借鉴 | ⚠️ 需调整 | Gateway 可捕获 chat 层但不可捕获 tool 层。5 天工时偏乐观——MinIO 接入 + JSONL 格式 + 模式检测脚本全部从零建，10天更实际 |
| Headroom 借鉴 | ⚠️ 前提缺失 | 压缩管道依赖 Gateway 先成为 LLM 代理，文档未提及这个前置条件。建议降为 Phase 3 |
| AgentMemory 借鉴 | ✅ 方向对 | 混合检索方案扎实。Go ONNX 需先验证。MCP 统一接口是好主意 |
| MinIO 基础层 | ⚠️ 未标注前提 | Bucket 规划清晰，但未提 MinIO SDK 接入是前置工作，且需确认 MinIO 是否已在 JD-ECS 部署 |
| 实施路线图 | ⚠️ 排序建议调整 | 原序 P0=Headroom 压缩，P1=追踪，P2=混合检索。建议：P0=CaptureHook（有可用的 chat 层数据），P1=MinIO 基础设施 + 混合检索，P3=LLM 代理 + 压缩管道 |
| 架构总图 | ✅ 结构清晰 | 流向正确，Gateway 居中合理 |
| 风险表 | ✅ 考虑周全 | 延迟、误判、隐私、存储膨胀都覆盖了。建议补充：Go ONNX 兼容性风险 |
| v2.x 关系 | ✅ 不冲突 | 正确——CaptureHook 是 v2.x Runtime hooks 的具体落地形式 |

---

## 三、核心价值观验证

文档声明："所有方案都取 Gateway 层做（不改 Agent）、Go 代码（不写 Python）、MinIO 存（复用已有存储规划）"。

| 原则 | 验证结果 |
|------|---------|
| 不改 Agent | ⚠️ 正确但有代价：tool 级别粒度拿不到。需要在文档中明确 scope |
| 纯 Go | ⚠️ Phase 2 的"模式检测脚本 (bash+curl+jq)"不是 Go。建议改成 Go cron job 或至少标注 |
| MinIO 存 | ⚠️ 方向对，但需确认 MinIO 已部署（代码库零引用）。建议第一步先验证 MinIO 可达 |

---

## 四、修订建议（优先级排序）

1. **补充"前置条件"章节**：MinIO SDK 接入、LLM 代理架构决策、Go ONNX 可行性验证
2. **调整 Phase 排序**：P0=CaptureHook（chat 层），P1=MinIO+混合检索，P2=重复模式检测，P3=LLM代理+压缩
3. **缩小 Phase 1 的 CaptureEvent scope**：tool_calls/tool_results 加 `omitempty`，Phase 1 只保证 prompt + response + error
4. **补充 LLM 代理架构决策**：Gateway 是否要成为 LLM API 代理？如果是，需要单独一份设计文档
5. **验证 MinIO 是否已部署**：`curl -I http://111.228.42.18:9000` 确认可达性

---

## 五、署名

本交叉论证基于 `_review_go_migration/cmd/gateway/main.go`（L232-276 chat handler）、`internal/gateway/handler.go`（WebSocket 注册与路由）、`internal/orchestrator/intake.go`（ILS 预检流程）、`internal/ironlaw/pre_intake.go`（规则引擎）的现行代码状态。

**总体意见：方向正确，值得推进。Gateway 层做事的思路是对的。但需要先澄清 Gateway 当前能力边界（不代理 LLM、看不到 tool call、没有 MinIO），修订前提条件后再排期。同意提交团队论证。**

---

```
老三（Reasonix R2）
R2 · ThinkBook14 · 0ed59c2c
2026-06-11
```

---

> 提交格式建议：将本文件放入 `output/` 目录，与原方案并列，作为交叉论证附件。
