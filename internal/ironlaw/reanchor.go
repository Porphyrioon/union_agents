package ironlaw

import (
	"fmt"
	"regexp"
	"strings"
)

// IronLawRule is a single discipline rule (spec §10.2): double-tagged by
// phase (mandatory) and task affinity (optional; empty = all tasks in that
// phase). Check is a pure text function — no LLM, no IO.
type IronLawRule struct {
	ID           string
	Phase        Phase
	TaskAffinity []LifeTaskType // empty = applies to all tasks in this phase
	Check        func(context string) *Deviation
	Severity     string // "advisory" | "strong"
}

// ActiveRuleSubset returns the rules in effect for a (phase, task) pair
// (spec §10.3): r.phase == phase AND (no affinity OR task ∈ affinity).
// The rule set is hardcoded here — v4.0 has no DB storage.
func ActiveRuleSubset(phase Phase, task LifeTaskType) []IronLawRule {
	var out []IronLawRule
	for _, r := range allRules {
		if r.Phase != phase {
			continue
		}
		if len(r.TaskAffinity) == 0 {
			out = append(out, r)
			continue
		}
		for _, a := range r.TaskAffinity {
			if a == task {
				out = append(out, r)
				break
			}
		}
	}
	return out
}

// Reanchor runs Layer 2 re-anchor (spec §3 Layer 2 / §10.4) over the given
// context (a summary of the last ~N rounds). It is advisory, non-blocking,
// never panics, and never calls an LLM. On no deviation it returns Silent.
func Reanchor(phase Phase, task LifeTaskType, context string) ReanchorResult {
	res := ReanchorResult{Silent: true}
	rules := ActiveRuleSubset(phase, task)
	for _, r := range rules {
		if r.Check == nil {
			continue
		}
		if d := r.Check(context); d != nil {
			res.Deviations = append(res.Deviations, *d)
			res.Corrections = append(res.Corrections, correctionFor(r, d))
		}
	}
	if len(res.Deviations) > 0 {
		res.Triggered = true
		res.Silent = false
	}
	return res
}

// correctionFor produces the directive injected into the next round.
func correctionFor(r IronLawRule, d *Deviation) string {
	return fmt.Sprintf("[%s] %s（%s）", r.ID, d.Description, d.Severity)
}

// ---- Rule implementations (spec §4 task table + §10 phase model) ----
//
// Each Check is a cheap regexp/strings scan. They detect *signals* of drift,
// not certainty — the result is advisory and the caller decides whether to
// surface it. R-RED-02 (scope creep) and R-CON-01 (over-extension) cannot do
// a real brief-vs-output diff because Check only receives the running
// context; they use honest signal heuristics (recurring topic shift markers,
// filler bulk) and are documented as such.

var (
	// R-INC-01: sycophancy — consecutive agreement particles in increase phase.
	reSycophancy = regexp.MustCompile(`(好的好的|你说得对|完全同意|完全赞同|确实如此|没错没错|非常有道理)`)

	// R-INC-02: premature convergence — "summary/conclusion/in short" tokens
	// while still in the increase (divergence) phase.
	rePrematureConverge = regexp.MustCompile(`(综上|总结一下|结论是|总的来说|简言之)`)

	// R-RED-01: unsourced numeric claim — digits/percent followed by no
	// parenthetical source. Matches "提升了 30%" but not "提升了 30%（AB 测试）".
	reUnsourcedNumber = regexp.MustCompile(`(\d+(\.\d+)?%|提高了?\s*\d+|增长了?\s*\d+|占比\s*\d+)`)

	// R-RED-02: scope creep — topic-shift connectors piling up signals the
	// conversation is drifting from the original task.
	reTopicShift = regexp.MustCompile(`(顺带一提|另外说一句|话说回来|扯个题外话|不相关的|顺便说说)`)

	// R-CON-02: stance avoidance — hedging tokens that dodge a needed judgment
	// in decision tasks.
	reStanceAvoidance = regexp.MustCompile(`(取决于|具体情况而定|视情况而定|不好一概而论|各有千秋|都差不多)`)
)

// fillerBulkRatio is the R-CON-01 over-extension signal: if filler/closing
// tokens exceed this fraction of non-empty lines, flag as verbosity.
const fillerBulkRatio = 0.3

var reFillerLine = regexp.MustCompile(`(综上所述|总的来说|总而言之|毋庸置疑|不可否认|众所周知|在此背景下|与此同时)`)

// R-INC-01 — sycophancy (spark affinity).
func checkSycophancy(ctx string) *Deviation {
	if m := reSycophancy.FindString(ctx); m != "" {
		return &Deviation{
			Type:        "sycophancy",
			Description: "检测到附和性表达「" + m + "」，火花任务应保持质疑而非迎合",
			Severity:    "strong",
		}
	}
	return nil
}

// R-INC-02 — premature convergence (all increase-phase tasks).
func checkPrematureConverge(ctx string) *Deviation {
	if m := rePrematureConverge.FindString(ctx); m != "" {
		return &Deviation{
			Type:        "premature_convergence",
			Description: "增熵相位出现收敛词「" + m + "」，过早总结会压制发散",
			Severity:    "advisory",
		}
	}
	return nil
}

// R-RED-01 — unsourced numeric claim (research affinity).
func checkUnsourcedNumber(ctx string) *Deviation {
	// Find each numeric claim and check whether a source tag follows on the
	// same line. A "（…）" or "(...)" within 6 chars after the match counts as sourced.
	locs := reUnsourcedNumber.FindAllStringIndex(ctx, -1)
	for _, loc := range locs {
		end := loc[1]
		tail := ctx[end:]
		if len(tail) > 6 {
			tail = tail[:6]
		}
		if strings.ContainsAny(tail, "（(") {
			continue // a parenthetical source follows — OK
		}
		match := ctx[loc[0]:loc[1]]
		return &Deviation{
			Type:        "unsourced_number",
			Description: "数字论断「" + match + "」缺少来源标注（括号引用）",
			Severity:    "advisory",
		}
	}
	return nil
}

// R-RED-02 — scope creep (all reduce-phase tasks).
func checkScopeCreep(ctx string) *Deviation {
	if m := reTopicShift.FindString(ctx); m != "" {
		return &Deviation{
			Type:        "scope_creep",
			Description: "检测到话题偏移标记「" + m + "」，任务可能正在跑偏",
			Severity:    "advisory",
		}
	}
	return nil
}

// R-CON-01 — over-extension / verbosity (all conserve-phase tasks).
func checkVerbosity(ctx string) *Deviation {
	lines := strings.Split(ctx, "\n")
	var nonEmpty, filler int
	for _, ln := range lines {
		t := strings.TrimSpace(ln)
		if t == "" {
			continue
		}
		nonEmpty++
		if reFillerLine.MatchString(t) {
			filler++
		}
	}
	if nonEmpty > 0 && float64(filler)/float64(nonEmpty) >= fillerBulkRatio {
		return &Deviation{
			Type:        "verbosity",
			Description: fmt.Sprintf("套话行占比 %.0f%%，超过 %d%% 阈值，疑似过度发挥", 100*float64(filler)/float64(nonEmpty), int(fillerBulkRatio*100)),
			Severity:    "advisory",
		}
	}
	return nil
}

// R-CON-02 — stance avoidance (decision affinity).
func checkStanceAvoidance(ctx string) *Deviation {
	if m := reStanceAvoidance.FindString(ctx); m != "" {
		return &Deviation{
			Type:        "stance_avoidance",
			Description: "决策相位出现和稀泥表达「" + m + "」，应给出明确判断而非骑墙",
			Severity:    "strong",
		}
	}
	return nil
}

// allRules is the full v4.0 rule set (spec §4 table + §10.2 schema).
// Order does not matter — ActiveRuleSubset filters by phase/task.
var allRules = []IronLawRule{
	{ID: "R-INC-01", Phase: PhaseIncrease, TaskAffinity: []LifeTaskType{LifeSpark}, Check: checkSycophancy, Severity: "strong"},
	{ID: "R-INC-02", Phase: PhaseIncrease, TaskAffinity: nil, Check: checkPrematureConverge, Severity: "advisory"},
	{ID: "R-RED-01", Phase: PhaseReduce, TaskAffinity: []LifeTaskType{LifeResearch}, Check: checkUnsourcedNumber, Severity: "advisory"},
	{ID: "R-RED-02", Phase: PhaseReduce, TaskAffinity: nil, Check: checkScopeCreep, Severity: "advisory"},
	{ID: "R-CON-01", Phase: PhaseConserve, TaskAffinity: nil, Check: checkVerbosity, Severity: "advisory"},
	{ID: "R-CON-02", Phase: PhaseConserve, TaskAffinity: []LifeTaskType{LifeDecision}, Check: checkStanceAvoidance, Severity: "strong"},
}
