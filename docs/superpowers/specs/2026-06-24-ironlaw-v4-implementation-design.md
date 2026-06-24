# 铁律 v4.0 代码实现设计

**日期：** 2026-06-24
**状态：** DRAFT
**基于：** `docs/ironlaw-v4-spec.md`（设计规格书）
**决策：** task category 以 spec 为准（六类 life-scenario）

---

## §0 目标

将 `docs/ironlaw-v4-spec.md` 的设计规格书转化为可执行的代码实现计划。v4.0 核心交付：三层校正引擎（入口 → 重锚 → 输出）+ 六类任务分类器 + 相位追踪器。

## §1 现状

### 已实现（Layer 1 入口校正）

| 文件 | 行数 | 职责 |
|------|------|------|
| `internal/ironlaw/validator.go` | 251 | 五条规则验证 |
| `internal/ironlaw/pre_intake.go` | 450 | 歧义检测、案例召回、风险评估 |
| `internal/ironlaw/embed.go` | 49 | AGENTS.md v3.1 嵌入 |
| `internal/ironlaw/types.go` | 105 | 数据类型 |
| `internal/ironlaw/task_category.go` | 88 | 六类任务分类（**需替换**） |
| `internal/ironlaw/task_category_test.go` | 123 | 分类器测试 |

### 未实现

| 组件 | spec 位置 | 代码状态 |
|------|----------|---------|
| `reanchor.go` — Layer 2 重锚引擎 | §3 Layer 2 + §10 | 不存在 |
| `output_check.go` — Layer 3 输出校正 | §3 Layer 3 | 不存在 |
| `phase_tracker.go` — 相位状态机 | §10.1-10.4 | 不存在 |
| `types.go` 扩展 | §6 | 未扩展 |
| `embed.go` 升级到 v4.0 | §6 | 仍是 v3.1 |

### 关键分歧：task category 枚举

| | spec 定义（六类 life-scenario） | 当前代码（六类 engineering） |
|---|---|---|
| 1 | spark（火花） | coding |
| 2 | research（研究） | reasoning |
| 3 | planning（规划） | execution |
| 4 | decision（决策） | ops_maintenance |
| 5 | daily（日常执行） | chat |
| 6 | content（创作） | review |

**决策：以 spec 为准。** 替换 `task_category.go` 枚举为六类 life-scenario。

## §2 实现计划

### Phase A：类型系统 + 分类器替换

**改动文件：** `internal/ironlaw/types.go`, `internal/ironlaw/task_category.go`, `internal/ironlaw/task_category_test.go`

#### types.go 新增类型

```go
// TaskCategory represents one of six life-scenario task types.
type TaskCategory string

const (
    CategorySpark    TaskCategory = "spark"     // 来回论证、启发、质疑、收敛
    CategoryResearch TaskCategory = "research"  // 研究开源项目、数据规律、指标分析
    CategoryPlanning TaskCategory = "planning"  // 方案设计、计划制定
    CategoryDecision TaskCategory = "decision"  // 选择支持、利弊权衡
    CategoryDaily    TaskCategory = "daily"     // 简单操作、查询、执行
    CategoryContent  TaskCategory = "content"   // 文案、报告、内容生产
)

// Phase represents one of three entropy phases within a task.
type Phase string

const (
    PhaseReduce   Phase = "reduce"   // VDDG: 发散→收敛
    PhaseConserve Phase = "conserve" // 边界: gate 检查
    PhaseIncrease Phase = "increase" // 火花机: 经验沉淀、新发散
)

// PhaseGraph defines which phases are reachable from each task type.
var PhaseGraph = map[TaskCategory][]Phase{
    CategorySpark:    {PhaseIncrease, PhaseReduce},
    CategoryResearch: {PhaseReduce},
    CategoryPlanning: {PhaseIncrease, PhaseReduce, PhaseConserve},
    CategoryDecision: {PhaseReduce, PhaseConserve},
    CategoryDaily:    {PhaseConserve},
    CategoryContent:  {PhaseIncrease},
}

// ReanchorResult is the output of a re-anchoring check.
type ReanchorResult struct {
    Triggered   bool     `json:"triggered"`    // true if deviation detected
    CurrentPhase Phase   `json:"current_phase"`
    Deviations  []Deviation `json:"deviations"`
    Correction  string  `json:"correction"`    // correction instruction to inject
}

// Deviation describes one detected drift from the task's intent.
type Deviation struct {
    Type    string `json:"type"`    // "sycophancy", "scope_creep", "off_topic", "over_elaborate"
    Severity string `json:"severity"` // "advisory", "strong"
    Detail  string `json:"detail"`
}

// OutputCheckResult is the output of the Layer 3 output correction.
type OutputCheckResult struct {
    Passed  bool              `json:"passed"`
    Flags   []OutputFlag      `json:"flags"`
}

// OutputFlag describes one output quality issue.
type OutputFlag struct {
    Check   string `json:"check"`   // "emotional_stability", "conciseness", "opinion_clarity"
    Passed  bool   `json:"passed"`
    Detail  string `json:"detail"`
}
```

#### task_category.go 替换

替换枚举和 `ClassifyTask` 函数。新分类策略：

| 优先级 | 信号 | 分类 |
|--------|------|------|
| 1 | 用户显式标注 | 直接使用 |
| 2 | 火花关键词：来回论证、启发、质疑、收敛、brainstorm | spark |
| 3 | 研究关键词：研究、分析、调研、数据、指标 | research |
| 4 | 规划关键词：方案、计划、设计、架构、路径 | planning |
| 5 | 决策关键词：选择、利弊、权衡、对比、推荐 | decision |
| 6 | 创作文案关键词：文案、报告、内容、撰写、草稿 | content |
| 7 | 默认 | daily |

删除旧的 `reChatHint`、`reReviewHint`，新增 spark/research/planning/decision/content 的正则。

#### 测试更新

- 替换 `task_category_test.go` 中所有旧分类的断言
- 新增六类各自的关键字测试用例
- 新增 fallback 到 daily 的测试

### Phase B：相位追踪器

**新建文件：** `internal/ironlaw/phase_tracker.go`, `internal/ironlaw/phase_tracker_test.go`

#### 核心逻辑

```go
// PhaseTracker tracks the current phase and enforces legal transitions.
type PhaseTracker struct {
    taskType    TaskCategory
    currentPhase Phase
    turnCount   int       // turns in current phase (for fallback trigger)
    history     []PhaseTransition
}

type PhaseTransition struct {
    From      Phase
    To        Phase
    TurnCount int
    TriggeredAt time.Time
}
```

**触发规则（spec §10.4）：**
1. 主触发器：相位转移（Loop 状态机转换）
2. 兜底：单一相位内 10 轮不转移 → 强制触发重锚

**相位转移检测（简化版 v4.0）：**
- 基于对话内容关键词推断相位变化
- v4.0 不实现完整 Loop 状态机，用关键词 + 轮次计数近似

### Phase C：重锚引擎

**新建文件：** `internal/ironlaw/reanchor.go`, `internal/ironlaw/reanchor_test.go`

#### 核心接口

```go
// ReanchorEngine implements Layer 2: the instruction re-anchoring loop.
type ReanchorEngine struct {
    tracker   *PhaseTracker
    rules     []IronLawRule  // 活跃规则集
}

// CheckTurn is called every turn. Returns a ReanchorResult if triggered.
func (e *ReanchorEngine) CheckTurn(turn int, context string) ReanchorResult
```

**规则子集选取（spec §10.3）：**
```
active_subset = {
  r : r.phase == current_phase
      AND (len(r.task_affinity) == 0 OR current_task_type ∈ r.task_affinity)
}
```

**偏离检测（v4.0 简化版）：**

| 偏离类型 | 检测方法 | 严重度 |
|---------|---------|--------|
| 附和 (sycophancy) | 检测 "Great idea"、"Absolutely"、"You're right" 等无条件同意模式 | advisory |
| 跑偏 (off_topic) | 最近 N 轮内容与初始目标的语义距离（简化：关键词重叠度） | strong |
| 过度发挥 (over_elaborate) | 输出长度 / 信息密度比 | advisory |
| 过早收敛 (premature_convergence) | 火花/研究任务中过快给出结论 | advisory |

**校正指令生成：**
检测到偏离时，生成一段校正指令文本，注入下一轮 context。格式：
```
[铁律校正] 检测到偏离：{type}。{detail}。请回到任务主线。
```

### Phase D：输出校正

**新建文件：** `internal/ironlaw/output_check.go`, `internal/ironlaw/output_check_test.go`

#### 核心接口

```go
// OutputChecker implements Layer 3: pre-delivery output correction.
type OutputChecker struct{}

// Check evaluates output against J.A.R.V.I.S. traits and task-type rules.
func (c *OutputChecker) Check(output string, taskType TaskCategory) OutputCheckResult
```

**通用检查（所有任务类型）：**

| 检查 | 检测方法 |
|------|---------|
| 情绪稳定性 | 检测过度道歉、慌张语调、情绪化表达（关键词 + 感叹号密度） |
| 简洁度 | 字数 / 段落数 vs 信息词占比 |
| 表态清晰度 | 检测 "这取决于"、"一方面…另一方面" 等回避判断模式 |

**任务类型专项检查：**

| 任务类型 | 专项检查 |
|---------|---------|
| spark | 附和检测、主线偏离度 |
| research | 数据出处标注、分析深度 |
| planning | 约束覆盖、可执行性 |
| decision | 和稀泥检测、信息对称 |
| daily | 啰嗦检测、答非所问 |
| content | 风格一致性、套路检测 |

### Phase E：embed.go 升级 + 集成

**改动文件：** `internal/ironlaw/embed.go`

将嵌入内容从 AGENTS.md v3.1 升级到 v4.0（反映三层校正 + 六类任务 + 相位模型）。

**集成点：**
- `validator.go` 的 `ValidateTask` 末尾调用 `ClassifyTask` 并将结果写入 task metadata
- `pre_intake.go` 的 `EnrichTask` 中增加任务类型分类
- 重锚引擎和输出校正引擎作为独立模块暴露接口，由 orchestrator 在对话循环中调用

## §3 文件清单

| 操作 | 文件 | 说明 |
|------|------|------|
| 修改 | `internal/ironlaw/types.go` | 新增 Phase, ReanchorResult, OutputCheckResult 等类型 |
| 替换 | `internal/ironlaw/task_category.go` | 六类 life-scenario 枚举 + 分类器 |
| 重写 | `internal/ironlaw/task_category_test.go` | 对应新分类器的测试 |
| 新建 | `internal/ironlaw/phase_tracker.go` | 相位追踪器 + 转移图 |
| 新建 | `internal/ironlaw/phase_tracker_test.go` | 相位追踪器测试 |
| 新建 | `internal/ironlaw/reanchor.go` | Layer 2 重锚引擎 |
| 新建 | `internal/ironlaw/reanchor_test.go` | 重锚引擎测试 |
| 新建 | `internal/ironlaw/output_check.go` | Layer 3 输出校正 |
| 新建 | `internal/ironlaw/output_check_test.go` | 输出校正测试 |
| 修改 | `internal/ironlaw/embed.go` | 升级嵌入内容到 v4.0 |
| 修改 | `internal/ironlaw/validator.go` | 末尾集成 task category 分类 |

## §4 不做什么（v4.0 范围外）

- 时间轴规则存储（v4.1）
- 校正记录持久化（v4.1）
- 用户纪律画像（v4.1）
- 跨框架重锚协议（v4.2）
- 完整 Loop 状态机（用关键词近似替代）
- 任务类型中途重判（schema 预留但不实现）

## §5 验收标准

1. `go test ./internal/ironlaw/... -count=50 -race` 全绿
2. `ClassifyTask` 对六类任务的分类准确率 ≥ 80%（基于测试用例集）
3. `PhaseTracker` 正确追踪相位转移 + 10 轮兜底触发
4. `ReanchorEngine` 在模拟相位转移时生成校正指令
5. `OutputChecker` 能检测附和、过度发挥、表态回避
6. 全部校正返回 advisory 结果，不阻塞任何流程
7. 现有 `validator.go` 五条规则测试不回归
