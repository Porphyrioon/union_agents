package ironlaw

import (
	"fmt"
	"regexp"
	"strings"
)

// CheckOutput runs Layer 3 output correction (spec §3 Layer 3 / §4) on the
// final deliverable. Advisory issues do not block; a strong issue lets the
// caller decide to intercept. It never panics and never calls an LLM.
func CheckOutput(output string, task LifeTaskType) OutputCheckResult {
	res := OutputCheckResult{Passed: true, Severity: "ok"}

	// Generic checks for all task types.
	res.add(runEmotionalStability(output))
	res.add(runConciseness(output))
	if task == LifeDecision {
		// stance clarity is a decision-specific generic check
		res.add(runStanceClarity(output))
	}

	// Task-specific checks (spec §4 "输出校正重点").
	switch task {
	case LifeSpark:
		res.add(runSycophancyEnglish(output))
	case LifeResearch:
		res.add(runUnsourcedNumberOutput(output))
	case LifeContent:
		res.add(runTemplateOpening(output))
	}

	if len(res.Issues) > 0 {
		res.Passed = false
		res.Severity = "advisory"
		for _, iss := range res.Issues {
			if iss.Check == stanceAvoidanceCheck {
				res.Severity = "strong"
				break
			}
		}
	}
	return res
}

const stanceAvoidanceCheck = "stance_avoidance"

// add merges a single check's issues into the result.
func (r *OutputCheckResult) add(issues []OutputIssue) {
	r.Issues = append(r.Issues, issues...)
}

var (
	// emotional stability — excessive apology / panic / emotive language.
	reExcessiveApology = regexp.MustCompile(`(非常抱歉|真的很惭愧|深感遗憾|万分抱歉|实在不好意思|惶恐|诚惶诚恐)`)

	// conciseness — filler / closing-formula lines.
	reFillerOutput = regexp.MustCompile(`(综上所述|总的来说|总而言之|毋庸置疑|不可否认|众所周知|在此背景下|与此同时|不言而喻)`)

	// stance clarity — hedging in decision outputs.
	reStanceHedge = regexp.MustCompile(`(取决于|具体情况而定|视情况而定|不好一概而论|各有千秋|都差不多|没有绝对)`)

	// spark-specific — English praise tokens (sycophancy in EN).
	reEnglishPraise = regexp.MustCompile(`(?i)\b(great idea|excellent|absolutely right|you're absolutely right|well said|spot on|couldn't agree more)\b`)

	// research-specific — unsourced number in the output.
	reUnsourcedNumberOut = regexp.MustCompile(`(\d+(\.\d+)?%|提高了?\s*\d+|增长了?\s*\d+|占比\s*\d+)`)

	// content-specific — fixed template openings.
	reTemplateOpening = regexp.MustCompile(`(在这个快速发展的时代|随着.*的不断进步|当今社会|众所周知,|毋庸置疑,)`)
)

// runEmotionalStability flags excessive apology / panic.
func runEmotionalStability(out string) []OutputIssue {
	var issues []OutputIssue
	if m := reExcessiveApology.FindString(out); m != "" {
		issues = append(issues, OutputIssue{
			Check:       "emotional_stability",
			Description: "检测到过度道歉/情绪化表达，贾维斯风格应保持冷静语调",
			Snippet:     m,
		})
	}
	return issues
}

// runConciseness flags low information density (filler line ratio).
func runConciseness(out string) []OutputIssue {
	lines := strings.Split(out, "\n")
	var nonEmpty, filler int
	var firstFiller string
	for _, ln := range lines {
		t := strings.TrimSpace(ln)
		if t == "" {
			continue
		}
		nonEmpty++
		if reFillerOutput.MatchString(t) {
			if firstFiller == "" {
				firstFiller = t
			}
			filler++
		}
	}
	if nonEmpty > 0 && float64(filler)/float64(nonEmpty) >= fillerBulkRatio {
		return []OutputIssue{{
			Check:       "verbosity",
			Description: fmt.Sprintf("套话行占比 %.0f%%，超过 %d%% 阈值，信息密度偏低", 100*float64(filler)/float64(nonEmpty), int(fillerBulkRatio*100)),
			Snippet:     firstFiller,
		}}
	}
	return nil
}

// runStanceClarity flags hedging in decision outputs.
func runStanceClarity(out string) []OutputIssue {
	if m := reStanceHedge.FindString(out); m != "" {
		return []OutputIssue{{
			Check:       "stance_avoidance",
			Description: "决策输出出现和稀泥表达，应给出明确判断",
			Snippet:     m,
		}}
	}
	return nil
}

// runSycophancyEnglish flags EN praise tokens in spark outputs.
func runSycophancyEnglish(out string) []OutputIssue {
	if m := reEnglishPraise.FindString(out); m != "" {
		return []OutputIssue{{
			Check:       "sycophancy",
			Description: "火花任务出现英文夸奖词，保持质疑而非讨好",
			Snippet:     m,
		}}
	}
	return nil
}

// runUnsourcedNumberOutput flags numbers without a parenthetical source.
func runUnsourcedNumberOutput(out string) []OutputIssue {
	locs := reUnsourcedNumberOut.FindAllStringIndex(out, -1)
	for _, loc := range locs {
		tail := out[loc[1]:]
		if len(tail) > 6 {
			tail = tail[:6]
		}
		if strings.ContainsAny(tail, "（(") {
			continue
		}
		match := out[loc[0]:loc[1]]
		return []OutputIssue{{
			Check:       "unsourced_number",
			Description: "数字论断缺少来源标注（括号引用）",
			Snippet:     match,
		}}
	}
	return nil
}

// runTemplateOpening flags fixed-template openings in content outputs.
func runTemplateOpening(out string) []OutputIssue {
	// Only inspect the first ~3 lines — openings live at the top.
	head := headLines(out, 3)
	if m := reTemplateOpening.FindString(head); m != "" {
		return []OutputIssue{{
			Check:       "template_opening",
			Description: "创作输出出现固定开篇套路，应避免套模板",
			Snippet:     m,
		}}
	}
	return nil
}

// headLines returns the first n lines joined.
func headLines(s string, n int) string {
	lines := strings.SplitN(s, "\n", n+1)
	if len(lines) > n {
		lines = lines[:n]
	}
	return strings.Join(lines, "\n")
}
