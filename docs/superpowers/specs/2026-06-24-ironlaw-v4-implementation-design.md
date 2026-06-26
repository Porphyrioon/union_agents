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

### 关键设计决策：双分类体系（增量，不替换）

| 维度 | engineering category（现有，保留） | life-scenario category（新增） |
|------|-----------------------------------|-------------------------------|
| 服务对象 | dev/* 工程执行路径 | user/* 生活场景路径 |
| 分类 | coding / reasoning / execution / ops_maintenance / chat / review | spark / research / planning / decision / daily / content |
| 路由 | ILS gate、agent queue、ILS-R008/R013 | 铁律三层校正、JARVIS 行为约束 |
| 代码位置 | `internal/ironlaw/task_category.go`（不改） | `internal/ironlaw/life_category.go`（新建） |

**X1 审查修正：** 不替换现有 engineering 分类器。当前 `coding/review/ops_maintenance` 服务 dev/* 工程路径，不是废物。OMIMA user/* 侧需要 life-scenario 分类，但应增量引入，不覆盖全局分类器。一刀切替换会把刚校准的 dev/user 隔离打散。

双分类的关系：一个任务可以同时有 engineering category（用于 ILS 路由）和 life-scenario category（用于铁律校正）。两者正交，不互斥。

## §2 实现计划

### Phase A：类型系统 + life-scenario 分类器新增

**改动文件：** `internal/ironlaw/types.go`, `internal/ironlaw/life_category.go`（新建）, `internal/ironlaw/life_category_test.go`（新建）

**不改动：** `internal/ironlaw/task_category.go`（engineering 分类保留不动）

#### types.go 新增类型

```go
// LifeCategory represents one of six life-scenario task types for user/* paths.
// Distinct from the engineering TaskCategory (coding/review/ops_maintenance etc.)
// which serves dev/* paths and ILS routing. The two are orthogonal: a task can
// have both an engineering category (for ILS gate/routing) and a life category
// (for iron law correction).
type LifeCategory string

const (
    LifeSpark    LifeCategory = "spark"     // 来回论证、启发、质疑、收敛
    LifeResearch LifeCategory = "research"  // 研究开源项目、数据规律、指标分析
    LifePlanning LifeCategory = "planning"  // 方案设计、计划制定
    LifeDecision LifeCategory = "decision"  // 选择支持、利弊权衡
    LifeDaily    LifeCategory = "daily"     // 简单操作、查询、执行
    LifeContent  LifeCategory = "content"   // 文案、报告、内容生产
)

// Phase represents one of three entropy phases within a task.
type Phase string

const (
    PhaseReduce   Phase = "reduce"   // VDDG: 发散→收敛
    PhaseConserve Phase = "conserve" // 边界: gate 检查
    PhaseIncrease Phase = "increase" // 火花机: 经验沉淀、新发散
)

// PhaseGraph defines which phases are reachable from each life-scenario type.
var PhaseGraph = map[LifeCategory][]Phase{
    LifeSpark:    {PhaseIncrease, PhaseReduce},
    LifeResearch: {PhaseReduce},
    LifePlanning: {PhaseIncrease, PhaseReduce, PhaseConserve},
    LifeDecision: {PhaseReduce, PhaseConserve},
    LifeDaily:    {PhaseConserve},
    LifeContent:  {PhaseIncrease},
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

#### life_category.go 新建（不替换 task_category.go）

新的 `ClassifyLifeTask` 函数，独立于现有 `ClassifyTask`。分类策略：

| 优先级 | 信号 | 分类 |
|--------|------|------|
| 1 | 用户显式标注 | 直接使用 |
| 2 | 火花关键词：来回论证、启发、质疑、收敛、brainstorm | spark |
| 3 | 研究关键词：研究、分析、调研、数据、指标 | research |
| 4 | 规划关键词：方案、计划、设计、架构、路径 | planning |
| 5 | 决策关键词：选择、利弊、权衡、对比、推荐 | decision |
| 6 | 创作文案关键词：文案、报告、内容、撰写、草稿 | content |
| 7 | 默认 | daily |

#### 测试

- 新建 `life_category_test.go`，六类各自的关键字测试用例 + fallback 到 daily
- `task_category_test.go` 不改动（engineering 分类不回归）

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
- `validator.go` 的 `ValidateTask` 末尾调用 `ClassifyLifeTask` 并将结果写入 task metadata
- `pre_intake.go` 的 `EnrichTask` 中增加 life-scenario 任务类型分类
- 重锚引擎和输出校正引擎作为独立模块暴露接口，**由 worker 自身调用**，不是 keeper 监管

### Phase E.1：执行主体边界（2026-06-26 校准）

> **来源：** `ironlaw-v4-spec.md` §10.8 + X1 总规划校准。此节修正铁律的执行主体假设。

铁律三层校正（Layer 1/2/3）的执行主体是 **worker 自身**，不是 keeper：

| 层 | 执行主体 | keeper 角色 |
|----|---------|------------|
| Layer 1 入口校正 | worker（任务入口时自检） | 不参与 |
| Layer 2 重锚 | worker（对话循环中自检） | 不参与 |
| Layer 3 输出校正 | worker（交付前自检） | 不参与 |
| 异常检测（心跳/超时/进程） | 基地 runtime 确定性设施 | 不是铁律职责 |
| keeper 接管后 | keeper 作为新 worker 执行同一套 Layer 1/2/3 | 相变为 worker |

**实现约束：**
- `ReanchorEngine.CheckTurn` 和 `OutputChecker.Check` 的调用者是 worker 的对话循环，不是 keeper
- keeper 冷备期间不调用铁律任何接口
- keeper 接管后走和 worker 完全相同的铁律路径，不切换到"监管模式"
- 异常检测（心跳/超时/进程存活）由基地 runtime 的确定性设施负责，不在 ironlaw 包内实现

## §3 文件清单

| 操作 | 文件 | 说明 |
|------|------|------|
| 修改 | `internal/ironlaw/types.go` | 新增 LifeCategory, Phase, ReanchorResult, OutputCheckResult 等类型 |
| 不改 | `internal/ironlaw/task_category.go` | engineering 分类保留不动 |
| 不改 | `internal/ironlaw/task_category_test.go` | engineering 分类测试不回归 |
| 新建 | `internal/ironlaw/life_category.go` | 六类 life-scenario 分类器（`ClassifyLifeTask`） |
| 新建 | `internal/ironlaw/life_category_test.go` | life-scenario 分类器测试 |
| 新建 | `internal/ironlaw/phase_tracker.go` | 相位追踪器 + 转移图 |
| 新建 | `internal/ironlaw/phase_tracker_test.go` | 相位追踪器测试 |
| 新建 | `internal/ironlaw/reanchor.go` | Layer 2 重锚引擎 |
| 新建 | `internal/ironlaw/reanchor_test.go` | 重锚引擎测试 |
| 新建 | `internal/ironlaw/output_check.go` | Layer 3 输出校正 |
| 新建 | `internal/ironlaw/output_check_test.go` | 输出校正测试 |
| 修改 | `internal/ironlaw/embed.go` | 升级嵌入内容到 v4.0 |
| 修改 | `internal/ironlaw/validator.go` | user/* 路径集成 life category 分类 |

## §4 不做什么（v4.0 范围外）

- 时间轴规则存储（v4.1）
- 校正记录持久化（v4.1）
- 用户纪律画像（v4.1）
- 跨框架重锚协议（v4.2）
- 完整 Loop 状态机（用关键词近似替代）
- 任务类型中途重判（schema 预留但不实现）
- keeper 常态监管（铁律由 worker 自治执行，keeper 只在接管后作为新 worker 运行同一套规则）
- 异常检测实现（心跳/超时/进程存活归基地 runtime，不在 ironlaw 包内）

## §5 验收标准

1. `go test ./internal/ironlaw/... -count=50 -race` 全绿
2. `ClassifyLifeTask` 对六类 life-scenario 任务的分类准确率 ≥ 80%（基于测试用例集）
3. `PhaseTracker` 正确追踪相位转移 + 10 轮兜底触发
4. `ReanchorEngine` 在模拟相位转移时生成校正指令
5. `OutputChecker` 能检测附和、过度发挥、表态回避
6. 全部校正返回 advisory 结果，不阻塞任何流程
7. 现有 `validator.go` 五条规则测试不回归
8. 现有 `task_category_test.go`（engineering 分类）不回归
