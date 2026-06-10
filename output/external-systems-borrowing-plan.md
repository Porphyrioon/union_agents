# 外部系统借鉴规划方案

> 2026-06-11 | 作者：Hermes Agent（首席安全顾问）
> 
> 基于三个开源项目（Hivemind、Headroom、AgentMemory）的深度研究，提炼可落地的工程借鉴方案。
> 
> ILS 的设计理念比三者都广——不仅是 Agent 经验复用，更是全团队方法论完善。但工程实现路径不足。本方案聚焦 **把理念变成代码**。

---

## 总览：三个项目定位对比

| 项目 | 核心能力 | 解决什么问题 | 与 ILS 重叠面 | 借鉴价值 |
|------|---------|-------------|--------------|---------|
| **Hivemind** | 会话追踪→模式提炼→SKILL.md自动传播 | Agent 经验不跨会话、不跨Agent | **高** — 与 ILS 逆向RAG经验复用同频 | 工程实现路径 |
| **Headroom** | LLM 请求透明压缩（60-95% Token节省） | Token浪费、成本过高 | **低** — 纯成本优化 | 直接复用降本 |
| **AgentMemory** | BM25+向量混合检索、12个自动钩子、4层记忆、知识图谱 | Agent 持久记忆、零手动add() | **中** — 记忆层对标 ILS Case Memory | MCP集成+混合检索架构 |

---

## 一、Hivemind 借鉴：Gateway 层全量追踪 + 自动模式提取

### 1.1 Hivemind 的核心做法

```
Agent 启动 → SessionStart(打开追踪)
  → UserPromptSubmit(记录问题文本)
    → PreToolUse(记录即将执行的操作)
    → PostToolUse(记录结果/错误/退出码)
  → Stop(暂停追踪)
  → SubagentStop(子Agent结果归集)
→ SessionEnd(关闭追踪 → 送Deeplake分析)

Deeplake → 重复模式检测(3次+自动触发)
  → 自动生成 SKILL.md
  → 实时推给所有 Agent
```

**关键成功要素**：
1. 钩子粒度在 **Agent 工具调用层**（每次 tool call），不在调度层
2. 捕获全量数据：prompt + response + tool output + error
3. Deeplake 向量存储做模式匹配
4. 输出物是 SKILL.md（跨Agent统一的技能传播单元）

### 1.2 ILS 现状差距

| 维度 | Hivemind 已实现 | ILS 当前状态 |
|------|-----------------|-------------|
| 数据捕获 | 细粒度，每次 tool call | 只有任务文本 (context.goal) |
| 钩子位置 | Agent 工具调用层 | Orchestrator 调度层 |
| 经验提取 | 自动 Deeplake | 手动写案例，ILS bridge ***REMOVED***d (强制 task_type=discussion) |
| 传播能力 | 云实时推送 | 无，靠人工查 |
| 代码量 | 1407 commits 跑着 | pre_intake.go 被绕过 |

### 1.3 借鉴方案：Gateway 层全量追踪（方案A，推荐）

**核心思路**：不改任何 Agent 平台（不入侵 Claude Code / Codex / OpenCode），利用 Gateway 是所有 Agent 流量的必经之路做全量追踪。

#### 实现路径（5天）

```
Day 1-2: Gateway handler.go 加 CaptureHook
  - 位置: internal/gateway/handler.go 中处理 LLM 请求处
  - 功能: 只记录，不阻塞，不影响现有流程
  - 捕获内容:
    - agent_id, session_id, timestamp
    - prompt_text  (用户发往Agent的原始消息)
    - response_text (Agent回复/LLM输出)
    - tool_calls    (Agent执行了哪些工具调用)
    - tool_results  (工具执行结果/stdout/error)
    - token_usage   (LLM调用消耗)
    - exit_code     (0=成功, 非0=失败)
    - error_message (如有错误)

Day 3: 结构化日志格式 + 存储
  - JSONL 格式，每行一个完整的事件
  - 存 MinIO agent-logs bucket
  - Key 模式: traces/{agent_id}/{date}/{session_id}.jsonl
  
Day 4: 重复模式检测脚本
  - bash + curl + jq (不写 Python)
  - 扫当天日志，按 error_message / exit_code 聚类
  - 同一错误出现 3 次 → 标记为"重复失败模式"
  - 同一解决方案出现 3 次 → 标记为"成功模式"
  - 输出: 模式摘要 JSON → POST /iron-law/enrich 触发 ILS入库

Day 5: ILS 案例自动入库 Hook
  - 模式检测输出 → 调用 ILS Pre-intake RAG → 案例仓库写入
  - Gateway 进程内集成，不需要单独服务
  - 自动传播：Orchestrator 收到新模式时，通过 WS 广播摘要给所有活跃 Agent
```

#### Gateway CaptureHook 接口设计

```go
// internal/gateway/capture.go

type CaptureHook struct {
    store  storage.Client  // MinIO 客户端
    buffer []CaptureEvent  // 内存缓冲，定期刷盘
    mu     sync.Mutex
}

type CaptureEvent struct {
    AgentID     string          `json:"agent_id"`
    SessionID   string          `json:"session_id"`
    Timestamp   time.Time       `json:"timestamp"`
    Phase       string          `json:"phase"`  // "prompt" | "response" | "tool_call" | "tool_result" | "error"
    PromptText  string          `json:"prompt_text,omitempty"`
    ResponseText string         `json:"response_text,omitempty"`
    ToolCall    string          `json:"tool_call,omitempty"`
    ToolResult  string          `json:"tool_result,omitempty"`
    TokenUsage  map[string]int  `json:"token_usage,omitempty"`
    ExitCode    int             `json:"exit_code,omitempty"`
    Error       string          `json:"error,omitempty"`
}

// Hook points — 不阻塞主流程，异步写入
func (c *CaptureHook) OnPrompt(agentID, sessionID string, prompt string)
func (c *CaptureHook) OnResponse(agentID, sessionID string, response string, tokens map[string]int)
func (c *CaptureHook) OnToolResult(agentID, sessionID string, tool string, result string, exitCode int)
func (c *CaptureHook) OnError(agentID, sessionID string, err string)

// Flush — 每 N 条或每 30 秒刷一次到 MinIO
func (c *CaptureHook) Flush()
```

### 1.4 与 ILS 的衔接

```
Gateway CaptureHook → MinIO agent-logs
  ↓ 定时脚本(每天/每N小时)
重复模式检测脚本 → 聚类输出
  ↓ POST /iron-law/enrich
ILS Pre-Intake RAG → 案例仓库写入
  ↓ Broadcast via Orchestrator
活跃 Agent 收到"新模式"通知
```

---

## 二、Headroom 借鉴：Gateway 内嵌压缩管道

### 2.1 Headroom 的核心能力

**功能**：在 LLM 请求到达 API 提供商之前透明压缩，省 60-95% Token 不丢信息。

**6 种内容感知压缩算法**：

| 算法 | 检测条件 | 典型压缩率 | 适用场景 |
|------|---------|-----------|---------|
| SmartCrusher | JSON 数组结构 | 70-90% | Agent tool call 输出 |
| CodeAwareCompressor | AST 语法分析 | 40-70% | C2/SCC 修改的代码 |
| LogCompressor | 时间戳+日志级别 | 85-95% | 构建/测试日志 |
| DiffCompressor | unified diff 格式 | 60-80% | 代码变更对比 |
| SearchCompressor | file:line:content 格式 | 80-95% | 搜索结果 |
| TextCompressor | 纯文本回退 | 60-80% | 通用文本 |

**3 种接入模式**：
1. **Proxy 模式**：`headroom proxy --port 8787` → 零代码改动，所有客户端指向代理即可
2. **库调用**：`compress(messages)` 在应用内直接调
3. **MCP 服务器**：MCP 工具 `headroom_compress`, `headroom_retrieve`, `headroom_stats`

**CCR（Compress-Cache-Retrieve）可逆压缩**：
- 原始数据存本地，永不删除
- LLM 通过 retrieval tool 按需获取完整内容
- 保证压缩不丢关键信息

**CacheAligner**：
- 从系统提示中提取动态内容（日期、用户上下文）
- 稳定静态前缀 → 触发 LLM 提供商的 KV Cache 命中 → 额外降 Token

### 2.2 借鉴方案：Gateway 内嵌压缩管道

**核心思路**：Gateway 已经是所有 Agent LLM 请求的出口，在 `handler.go` 中 `CreateChatCompletion` 调用之前插入压缩步骤。

#### 实现路径（3天）

```
Day 1: 压缩核心接口
  - 在 Gateway 内实现 ContentRouter 轻量版本
  - 检测内容类型 → 路由到对应压缩器
  - 先不做 ML 压缩（后续可加），只做规则压缩

Day 2: SmartCrusher + LogCompressor
  - SmartCrusher: JSON 数组的统计压缩
  - LogCompressor: 日志去重+截断
  - 这两个覆盖 Agent tool output 的 80% 场景

Day 3: CCR + CacheAligner
  - CCR 存储用 MinIO（streaming ↔ MinIO 直连）
  - CacheAligner 只处理 system prompt（低成本高回报）
  - 对接 Gateway handler.go 的 LLM 请求流
```

#### 对现有 Gateway 代码的改动位置

```go
// internal/gateway/handler.go
// 现有流程：Agent发消息 → Gateway → LLM API
// 改动：Agent发消息 → Gateway → [压缩管道] → LLM API

func (h *Handler) handleChat(w http.ResponseWriter, r *http.Request) {
    // ... 现有消息解析逻辑 ...

    // 新增：压缩步骤
    if h.compressor != nil {
        compressed := h.compressor.Compress(messages)
        originalStore := h.ccr.Store(originalMessages) // 存原始
        compressed.Meta["ccr_id"] = originalStore.ID
        messages = compressed.Messages
    }

    // 现有 LLM 调用逻辑 ...
    resp, err := h.client.CreateChatCompletion(ctx, messages)
}
```

#### 压缩结果上报

每次压缩后记录统计，可查看成本节省情况：

```bash
# 查询效果（bash+curl+jq）
curl -s http://localhost:8001/api/gateway/stats | jq '.compression'
# 输出示例:
# {
#   "total_tokens_saved": 458000,
#   "compression_rate": "72.3%",
#   "total_requests_compressed": 1234
# }
```

### 2.3 与 MinIO 的衔接

```
Agent 消息 → Gateway 压缩管道
  ├─ 压缩版本 → LLM API (省 Token)
  └─ 原始版本 → MinIO agent-logs bucket (CCR 存储)
                     └─ 7天后自动过期 (mc ilm rule)
```

---

## 三、AgentMemory 借鉴：混合检索 + 4层记忆架构

### 3.1 AgentMemory 的核心能力

**GMV (GitHub Market 验证)**：高 Star 增长、长 Benchmark 对比表、支持 10+ Agent 平台

**关键特性**：

| 特性 | 描述 |
|------|------|
| **12 个自动钩子** | sessionStart, beforeSubmitPrompt, postToolUse, afterAgentResponse, stop, sessionEnd 等，零手动add() |
| **混合检索** | BM25 + 向量 + 知识图谱，R@5 95.2% |
| **4层记忆** | Working → Episodic → Semantic → Procedural (逐层固化) |
| **零外部依赖** | 全部自包含（SQLite + 本地 Embedding） |
| **记忆衰减** | Ebbinghaus 遗忘曲线 + 分层 TTL |
| **隐私过滤** | 存前自动过滤 API Key 等秘密 |
| **MCP 服务器** | 53个 MCP 工具，0依赖接入 |
| **版本/替代检测** | Jaccard 相似度，自动替换重复内容 |

**Benchmark vs ILS Case Memory**：

| 维度 | AgentMemory | ILS Case Memory |
|------|-------------|----------------|
| 搜索策略 | BM25 + 向量 + 知识图谱 | 只有关键词匹配（RAG 在规划中） |
| 检索准确率 | 95.2% R@5 | 未测量 |
| 记忆分层 | 4层完善 | 只有"案例"一层 |
| 遗忘机制 | Ebbinghaus 曲线 | 无 |
| 外部依赖 | 零（纯自包含） | 依赖 PostgreSQL |
| 多Agent共享 | ✅ MCP + REST | ✅ 同数据库 |

### 3.2 借鉴方案：选点集成

AgentMemory 不直接替代 ILS Case Memory（ILS 的数据结构更丰富），但以下组件值得借鉴：

#### ① 混合检索（BM25 + 向量 + 知识图谱）

ILS 目前的 Pre-Intake RAG 只有关键词匹配。建议增加：

```go
// internal/ironlaw/search.go

type HybridSearcher struct {
    bm25    *BM25Index      // 本地构建的 BM25
    vector  VectorIndex     // PGVector 或本地 Embedding
    graph   *KnowledgeGraph // 实体关系图（可选）
}

func (s *HybridSearcher) Search(query string, topK int) []SearchResult {
    // 1. BM25 快速检索（本地，<1ms）
    bm25Results := s.bm25.Search(query, topK*2)
    
    // 2. 向量语义检索（需要 Embedding 服务）
    vectorResults := s.vector.Search(query, topK*2)
    
    // 3. 知识图谱（实体链接）
    graphResults := s.graph.Search(query, topK)
    
    // 4. 加权融合（Reciprocal Rank Fusion）
    return rrf(bm25Results, vectorResults, graphResults, topK)
}
```

**为什么用混合搜索**：
- BM25：快（<1ms）、零依赖、离线可用
- 向量：能召回语义相似但关键词不同的案例
- 知识图谱：能发现案例间的间接关联（"A 和 B 用了同一个端口"）

#### ② 零外部依赖的本地 Embedding

AgentMemory 用 `all-MiniLM-L6-v2`（38MB 模型），CPU 推理，不需要 GPU。ILS 也可以用同样的策略——Embedding 推理放在本地，不依赖外部 Embedding API。

#### ③ 4层记忆架构参考

| 层级 | ILS 映射 | 存储介质 | 刷新周期 |
|------|---------|---------|---------|
| Working | 当前对话上下文 | 内存 | 每次消息 |
| Episodic | 任务执行记录 | MinIO agent-logs | 每任务完成 |
| Semantic | ILS 案例仓库 | PostgreSQL | 每天固化 |
| Procedural | Skill / 铁律 | ~/.hermes/skills/ | 模式检测触发 |

#### ④ 隐私过滤

AgentMemory 在存数据前自动过滤 API Key、Token 等敏感信息。ILS 同样需要在 CaptureHook 和 Pre-Intake 层做类似过滤——Gateway 捕获的数据可能包含明文密钥。

```go
// 在 CaptureHook 中嵌入
func Sanitize(data string) string {
    // 替换常见密钥模式
    data = regexp.MustCompile(`(?i)(sk-[a-zA-Z0-9]{20,})`).ReplaceAllString(data, "[REDACTED]")
    data = regexp.MustCompile(`(?i)(ANTHROPIC_API_KEY=)`).ReplaceAllString(data, "${1}[REDACTED]")
    // ...
    return data
}
```

### 3.3 MCP 统一接入（三项目共用的推动力）

AgentMemory 以 **MCP 服务器** 作为统一入口（53个工具），对 UnionAgents 的启发：

**ILS 应该提供 MCP 接口**，任何 Agent（C2、SCC、老何、R4）都能通过标准 MCP 协议访问案例库，不需要各自实现 SDK。

```yaml
# 在 Agent 的 MCP 配置中添加
mcpServers:
  ils-memory:
    command: npx
    args: ["@***REMOVED***/ils-memory"]
    # 或 Docker:
    # url: http://111.228.42.18:8099/mcp
```

Agent 通过 MCP 访问 ILS：
- `ils_search(query, topK)` → 搜索相似案例
- `ils_lookup(caseID)` → 获取完整案例
- `ils_contribute(text, tags)` → 提交新经验
- `ils_stats()` → 案例统计

---

## 四、MinIO 共享基础层

三个借鉴方案都依赖 MinIO 作为统一存储：

| 场景 | Bucket | 用途 | GCL(过期) |
|------|--------|------|-----------|
| Hivemind 追踪 | `agent-traces` | 全量 Agent 会话追踪 | 永久 |
| Headroom CCR | `agent-ccr` | 压缩前原始数据 | 30天 |
| AgentMemory 4层记忆 | `agent-memory` | Episodic/Semantic 层级 | 永久 |
| ILS 案例附件 | `ils-attachments` | 案例引用文件 | 永久 |
| 临时中转 | `temp-staging` | 非 Go Agent Presigned URL | 7天 |

---

## 五、实施路线图

### Phase 1（P0, 3天）：Headroom 压缩管道（最直接降成本）

```
- [ ] Gateway handler.go 内嵌 CompressPipeline
- [ ] 实现 SmartCrusher (JSON) + LogCompressor
- [ ] CCR 存储对接 MinIO
- [ ] CacheAligner (system prompt 稳定)
- [ ] 统计上报接口 /api/gateway/stats
```

### Phase 2（P1, 5天）：Hivemind 追踪体系（ILS 自动化基础）

```
- [ ] Gateway CaptureHook 接口实现
- [ ] JSONL 日志格式 + MinIO agent-traces bucket
- [ ] 重复模式检测脚本 (bash+curl+jq)
- [ ] 模式自动触发 ILS 入库 (POST /iron-law/enrich)
- [ ] 广播通知机制 (Orchestrator → WS → Agent)
```

### Phase 3（P2, 3天）：AgentMemory 混合检索

```
- [ ] BM25 索引构建（本地，零依赖）
- [ ] 向量检索接入（all-MiniLM-L6-v2 本地推理）
- [ ] 知识图谱实体提取（可选启停）
- [ ] RRF 融合策略实现
- [ ] BM25+向量 vs 纯关键词 对比测试
```

### Phase 4（P3, 2天）：MCP 统一接口

```
- [ ] ILS MCP 服务器（ils_search, ils_lookup, ils_contribute, ils_stats）
- [ ] CaptureHook 结果 MCP 接口（查询追踪数据）
- [ ] MinIO Presigned URL 保持非 Go Agent 兼容
```

---

## 六、架构总图

```
                         ┌─────────────────────────────┐
                         │         Agent 群             │
                         │  C2 · SCC · 老何 · R4 · ... │
                         └──────────┬──────────────────┘
                                    │ WS / HTTP
                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         Gateway (:8001)                              │
│                                                                      │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────────────────────┐ │
│  │ CaptureHook   │  │ Compress     │  │ LLM 路由 & Chat            │ │
│  │ (追踪全量)     │  │ Pipeline     │  │ (现有逻辑)                  │ │
│  │ → MinIO       │  │ → LLM + CCR  │  │                            │ │
│  └──────┬───────┘  └──────┬───────┘  └────────────────────────────┘ │
└─────────┼────────────────┼──────────────────────────────────────────┘
          │                │
          ▼                ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     MinIO (JD-ECS :9000)                             │
│                                                                      │
│  agent-traces │ agent-ccr │ agent-logs │ ils-attachments │ temp     │
└──────────────┬───────────────────────────────┬───────────────────────┘
               │                               │
               ▼                               ▼
┌──────────────────────────┐    ┌─────────────────────────────┐
│  ILS Pre-Intake RAG      │    │  Orchestrator               │
│  ┌────────────────────┐  │    │  ┌───────────────────────┐  │
│  │ BM25 + Vector +    │  │    │  │ 模式检测 → 案例入库    │  │
│  │ Knowledge Graph    │  │    │  │ → 广播 + MCP 推送      │  │
│  └────────────────────┘  │    │  └───────────────────────┘  │
└──────────────────────────┘    └─────────────────────────────┘
```

---

## 七、风险与缓解

| 风险 | 概率 | 影响 | 缓解措施 |
|------|------|------|---------|
| Gateway 增加延迟 | 中 | 中 | CaptureHook 异步非阻塞；压缩管道 <50ms |
| 重复模式误判 | 中 | 低 | 所有自动触发走 ILS review 流程，不自动执行 |
| 隐私泄露（日志存明文密钥） | 低 | 高 | CaptureHook 内嵌 Sanitize 函数，先过滤再存储 |
| 存储爆炸（全量追踪数据膨胀） | 高 | 中 | 分层 TTL：原始日志7天、模式摘要永久、聚合数据30天 |
| 与现有 ILS v2.x 计划冲突 | 低 | 中 | 捕获层是对 v2.x Runtime hooks 的具体实现，不冲突 |

---

## 附录：与现有 ILS v2.x 计划的关系

ILS v2.x 的 Runtime hooks 规划（v2.1 logging stubs → v2.2 blocking hooks → v2.4 full hooks）是理论框架。

本方案是它的 **具体工程实现**：

| ILS v2.x 规划 | 本方案对应 |
|---------------|-----------|
| v2.1 logging stubs | Gateway CaptureHook(记录) |
| v2.2 blocking hooks | 暂不实现（ILS v2.x 已有 Gate 机制） |
| v2.4 full hooks | CaptureHook + CompressPipeline + Auto Detection 三步到位 |

**二者不冲突，本方案是对 ILS v2.x Runtime hooks 层的"代码化落地"**。