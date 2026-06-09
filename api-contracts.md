# API Contracts — UnionAgents Go 迁移

> O4 & R4 对齐基准。签字后不可单方修改。修改走 PR。

---

## 1. 共享数据结构 (`internal/models/`)

```go
// models/task.go

type TaskStatus string
const (
    StatusQueued       TaskStatus = "queued"
    StatusLeased       TaskStatus = "leased"
    StatusRunning      TaskStatus = "running"
    StatusDone         TaskStatus = "done"
    StatusFailedFinal  TaskStatus = "failed_final"
    StatusArchived     TaskStatus = "archived"
    StatusCancelled    TaskStatus = "cancelled"
    StatusNeedsReview  TaskStatus = "needs_review"
)

type Task struct {
    ID             string     `json:"id"`
    Title          string     `json:"title"`
    Description    string     `json:"description"`
    TaskType       string     `json:"task_type"`
    Status         TaskStatus `json:"status"`
    Priority       int        `json:"priority"`
    MaxAttempts    int        `json:"max_attempts"`
    TargetAgentID  *string    `json:"target_agent_id,omitempty"`
    LeaseOwner     *string    `json:"lease_owner,omitempty"`
    LeaseExpiresAt *time.Time `json:"lease_expires_at,omitempty"`
    CreatedBy      string     `json:"created_by"`
    Payload        json.RawMessage `json:"payload,omitempty"`
    CreatedAt      time.Time  `json:"created_at"`
    UpdatedAt      time.Time  `json:"updated_at"`
    FinishedAt     *time.Time `json:"finished_at,omitempty"`
}
```

```go
// models/agent.go

type AgentStatus string
const (
    AgentOnline   AgentStatus = "online"
    AgentOffline  AgentStatus = "offline"
    AgentDegraded AgentStatus = "degraded"
)

type Agent struct {
    ID           string      `json:"id"`
    Name         string      `json:"name"`
    AgentType    string      `json:"agent_type"`
    Status       AgentStatus `json:"status"`
    Capabilities json.RawMessage `json:"capabilities"`
    LastPollAt   *time.Time  `json:"last_poll_at,omitempty"`
    CreatedAt    time.Time   `json:"created_at"`
    UpdatedAt    time.Time   `json:"updated_at"`
}
```

---

## 2. ILS 数据结构 (`internal/ironlaw/`)

```go
// ironlaw/types.go

type AmbiguityFlag struct {
    Type       string `json:"type"`       // "vague_reference" | "missing_target" | "compound_request" | "high_risk"
    Span       string `json:"span"`       // 匹配到的原文片段
    Suggestion string `json:"suggestion"` // 建议 Hermes 如何向用户澄清
}

type SimilarCase struct {
    CaseID     string  `json:"case_id"`
    Title      string  `json:"title"`
    Similarity float64 `json:"similarity"`
    Category   string  `json:"category"`
    Summary    string  `json:"summary"`
}

type EnrichmentPacket struct {
    RawText         string          `json:"raw_text"`
    UserID          string          `json:"user_id"`
    EnrichedAt      string          `json:"enriched_at"`
    SimilarCases    []SimilarCase   `json:"similar_cases"`
    PriorFailures   []string        `json:"prior_failures"`
    AmbiguityFlags  []AmbiguityFlag `json:"ambiguity_flags"`
    RiskLevel       string          `json:"risk_level"`       // "low" | "medium" | "high"
    RiskReasons     []string        `json:"risk_reasons"`
    IsCompound      bool            `json:"is_compound"`
    CompoundParts   []string        `json:"compound_parts"`
    HermesGuidance  string          `json:"hermes_guidance"`
    Project         string          `json:"project"`
    ProcessingMs    float64         `json:"processing_ms"`
}

type EnrichRequest struct {
    RawText string `json:"raw_text"`
    UserID  string `json:"user_id"`
    Project string `json:"project,omitempty"`
}
```

---

## 3. API 端点

### 3.1 `POST /iron-law/enrich`

**用途：** Iron Law 前置增强——歧义检测 + 风险评估 + 相似案例召回

**请求：**
```json
{
    "raw_text": "把那个服务重启一下",
    "user_id": "user_001",
    "project": "omima"
}
```

**响应 200：**
```json
{
    "raw_text": "把那个服务重启一下",
    "user_id": "user_001",
    "enriched_at": "2026-06-07T14:00:00Z",
    "similar_cases": [...],
    "prior_failures": [],
    "ambiguity_flags": [
        {
            "type": "vague_reference",
            "span": "那个服务",
            "suggestion": "文本中含指代词 '那个服务'，建议确认具体指代对象。"
        }
    ],
    "risk_level": "medium",
    "risk_reasons": ["存在 1 处指代歧义"],
    "is_compound": false,
    "compound_parts": [],
    "hermes_guidance": "...",
    "project": "omima",
    "processing_ms": 45.2
}
```

### 3.2 `POST /iron-law/task` (validate)

**用途：** 在任务入队列前校验，返回警告列表

已在 orchestrator 端点中，不需要独立实现。O4 只需实现 `ValidateTaskBeforeDispatch()` 函数。

---

## 4. 函数签名

```go
// ironlaw/validator.go

func ValidateTaskBeforeDispatch(task map[string]interface{}) (warnings []string, err error)
// - 返回 RuleViolation 时 err != nil，任务被拒绝
// - 返回 warnings 时任务可入队但带警告标记

// ironlaw/pre_intake.go

func DetectAmbiguity(rawText string) []AmbiguityFlag
func AssessRisk(rawText string, cases []SimilarCase, flags []AmbiguityFlag) (level string, reasons []string)
func SearchSimilarCases(rawText string, topK int) []SimilarCase
func BuildGuidance(rawText string, cases []SimilarCase, flags []AmbiguityFlag,
    riskLevel string, riskReasons []string, isCompound bool) string
func Enrich(rawText string, userID string, project string) EnrichmentPacket
```

---

## 5. 外部依赖

O4 的 ironlaw 需要调用的外部服务：

| 服务 | URL | 用途 |
|------|-----|------|
| RAG 服务 | `http://***REMOVED***:8010/cases/search` | 相似案例召回 |
| mem-mcp | `http://***REMOVED***:3000/rpc` | 案例存储 |

---

## 6. CLI 命令签名

```bash
ils enrich <text>              # 单次增强（返回 EnrichmentPacket JSON）
ils check <task-id>            # 校验指定任务
ils stats                      # 铁律统计（驳回率、风险分布）
ils case add <title> <file>    # 手动添加案例
```

---

**签字：**

| 角色 | 签字 | 日期 |
|------|------|------|
| R4 (老安) — 通信管道 | | |
| O4 (欧二) — 铁律智能 | | |
