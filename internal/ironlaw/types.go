package ironlaw

import "time"

type AmbiguityFlag struct {
	Type       string `json:"type"`
	Span       string `json:"span"`
	Suggestion string `json:"suggestion"`
}

type SimilarCase struct {
	CaseID     string  `json:"case_id"`
	Title      string  `json:"title"`
	Similarity float64 `json:"similarity"`
	Category   string  `json:"category"`
	Summary    string  `json:"summary"`
}

type EnrichmentPacket struct {
	RawText        string          `json:"raw_text"`
	UserID         string          `json:"user_id"`
	EnrichedAt     string          `json:"enriched_at"`
	SimilarCases   []SimilarCase   `json:"similar_cases"`
	PriorFailures  []string        `json:"prior_failures"`
	AmbiguityFlags []AmbiguityFlag `json:"ambiguity_flags"`
	RiskLevel      string          `json:"risk_level"`
	RiskReasons    []string        `json:"risk_reasons"`
	IsCompound     bool            `json:"is_compound"`
	CompoundParts  []string        `json:"compound_parts"`
	HermesGuidance string          `json:"hermes_guidance"`
	Project        string          `json:"project"`
	ProcessingMs   float64         `json:"processing_ms"`
}

type EnrichRequest struct {
	RawText string `json:"raw_text"`
	UserID  string `json:"user_id"`
	Project string `json:"project,omitempty"`
}

type EnrichResponse struct {
	Enriched        bool            `json:"enriched"`
	SimilarCases    []SimilarCase   `json:"similar_cases"`
	AmbiguityFlags  []AmbiguityFlag `json:"ambiguity_flags"`
	RiskLevel       string          `json:"risk_level"`
	RiskReasons     []string        `json:"risk_reasons"`
	HermesGuidance  string          `json:"hermes_guidance"`
	ProcessingMs    float64         `json:"processing_ms"`
}

type RuleViolation struct {
	Rule        int    `json:"rule"`
	Message     string `json:"message"`
	AutoFixable bool   `json:"auto_fixable"`
}

func (e *RuleViolation) Error() string {
	return e.Message
}

type taskPayload struct {
	Context        *taskContext `json:"context,omitempty"`
	EstimatedHours *float64     `json:"estimated_hours,omitempty"`
}

type taskContext struct {
	Goal string `json:"goal"`
}

type acceptanceCheck struct {
	Type    string   `json:"type"`
	Command []string `json:"command"`
}

type taskDict struct {
	Title              string                 `json:"title"`
	Description        string                 `json:"description"`
	TaskType           string                 `json:"task_type"`
	Payload            taskPayload            `json:"payload"`
	AcceptanceCheck    *acceptanceCheck       `json:"acceptance_check,omitempty"`
	RequiredCaps       map[string]interface{} `json:"required_capabilities"`
	EstimatedHours     *float64               `json:"estimated_hours,omitempty"`
}

// timenow returns the current UTC time; extracted for testability.
var timenow = time.Now

// ragSearchFunc is the function signature for RAG search; extracted for testability.
var ragSearchFunc func(rawText string, topK int) ([]ragResult, error)

// ragResult is the raw search result from the RAG service.
type ragResult struct {
	Case struct {
		CaseID   string `json:"case_id"`
		Title    string `json:"title"`
		Category string `json:"category"`
		Content  struct {
			WhatWorked       string `json:"what_worked"`
			AcceptanceResult string `json:"acceptance_result"`
			Goal             string `json:"goal"`
		} `json:"content"`
	} `json:"case"`
	Similarity float64 `json:"similarity"`
}

// ---- v4.0 additions: life-scenario task types, phases, re-anchor & output check ----
// Spec: docs/ironlaw-v4-spec.md §3 (three layers), §4 (six life tasks), §10 (phases).
// These are orthogonal to TaskCategory (task_category.go, engineering routing).
// Both coexist: TaskCategory routes an agent; LifeTaskType tunes Layer 2/3 checks.

// LifeTaskType is the six-class life-scenario classification (spec §4).
// It drives Layer 2 re-anchor rule affinity and Layer 3 output checks.
type LifeTaskType string

const (
	LifeSpark    LifeTaskType = "spark"    // 火花：论证/启发/质疑
	LifeResearch LifeTaskType = "research" // 研究：分析/数据/报告
	LifePlanning LifeTaskType = "planning" // 规划：方案/计划
	LifeDecision LifeTaskType = "decision" // 决策：权衡/选择
	LifeDaily    LifeTaskType = "daily"    // 日常执行：简单操作/查询
	LifeContent  LifeTaskType = "content"  // 创作：文案/报告/内容
)

// Phase is one of three entropy registers (spec §10.1): the three ILS
// subsystems as phases — reduce (VDDG), conserve (boundary), increase (spark).
type Phase string

const (
	PhaseReduce   Phase = "reduce"   // VDDG 减熵（分析/收敛）
	PhaseConserve Phase = "conserve" // 边界 守恒（执行/验收）
	PhaseIncrease Phase = "increase" // 火花机 增熵（探索/发散）
)

// Deviation is a single detected behavioral drift during re-anchor (Layer 2).
type Deviation struct {
	Type        string `json:"type"`        // "sycophancy" | "scope_creep" | "suppression" | "verbosity" | ...
	Description string `json:"description"`
	Severity    string `json:"severity"`   // "advisory" | "strong"
}

// ReanchorResult is the outcome of a Layer 2 re-anchor pass.
type ReanchorResult struct {
	Triggered   bool        `json:"triggered"`    // true if any deviation was found
	Deviations  []Deviation `json:"deviations"`
	Corrections []string    `json:"corrections"`  // correction directives injected next round
	Silent      bool        `json:"silent"`       // true = no deviation, silent pass
}

// OutputIssue is one flagged problem in a final deliverable (Layer 3).
type OutputIssue struct {
	Check       string `json:"check"`       // "sycophancy" | "verbosity" | "stance_avoidance" | ...
	Description string `json:"description"`
	Snippet     string `json:"snippet"`      // the text span that triggered the issue
}

// OutputCheckResult is the outcome of a Layer 3 output check.
type OutputCheckResult struct {
	Passed   bool          `json:"passed"`
	Issues   []OutputIssue `json:"issues"`
	Severity string        `json:"severity"` // "ok" | "advisory" | "strong"
}
