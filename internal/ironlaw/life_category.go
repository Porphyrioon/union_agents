package ironlaw

import (
	"regexp"
	"strings"
)

// ClassifyLifeTask identifies the six life-scenario task types (spec §4).
// It is orthogonal to ClassifyTask in task_category.go: that routes an agent,
// this tunes Layer 2/3 discipline checks. Both can be derived from the same
// input and stored independently.
//
// Priority: explicit keyword > context inference > fallback LifeDaily.
// Daily is the most conservative check set, matching spec §4's fallback rule.
func ClassifyLifeTask(title, description string) LifeTaskType {
	text := strings.ToLower(title + " " + description)

	// Decision first — "选择 A 还是 B" patterns are unambiguous and must win
	// over generic planning/research keywords that often co-occur.
	if reLifeDecision.MatchString(text) {
		return LifeDecision
	}
	if reLifeSpark.MatchString(text) {
		return LifeSpark
	}
	if reLifeResearch.MatchString(text) {
		return LifeResearch
	}
	if reLifePlanning.MatchString(text) {
		return LifePlanning
	}
	if reLifeContent.MatchString(text) {
		return LifeContent
	}
	return LifeDaily
}

var (
	// spark: argument / inspiration / questioning / dialectic / diverge-converge
	reLifeSpark = regexp.MustCompile(`(论证|启发|质疑|辩证|发散|收敛|火花|探讨|辩论|反驳)`)
	// research: study / analyze / data / metrics / pattern
	reLifeResearch = regexp.MustCompile(`(研究|分析|调查|数据|规律|指标|调研|统计|趋势)`)
	// planning: scheme / plan / design / roadmap
	reLifePlanning = regexp.MustCompile(`(方案|规划|计划|设计|路线|路线图|排期|里程碑)`)
	// decision: choose / weigh / decide / compare / pros-cons
	reLifeDecision = regexp.MustCompile(`(选择|权衡|决定|对比|利弊|还是|选哪个|取舍)`)
	// content: write / copy / report / content / generate
	reLifeContent = regexp.MustCompile(`(写作|文案|报告|内容|生成|撰写|起草|润色)`)
)
