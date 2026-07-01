package ironlaw

import "testing"

// ---- Generic checks (3) ----

// TestCheckOutput_EmotionalStability — excessive apology flagged, all tasks.
func TestCheckOutput_EmotionalStability(t *testing.T) {
	out := "非常抱歉之前没做好，现在重新来。第一步做 A。"
	res := CheckOutput(out, LifeDaily)
	if res.Passed {
		t.Fatalf("expected emotional_stability issue, got passed=%v", res.Passed)
	}
	var hit bool
	for _, iss := range res.Issues {
		if iss.Check == "emotional_stability" {
			hit = true
		}
	}
	if !hit {
		t.Fatalf("expected emotional_stability issue, got %v", res.Issues)
	}
}

// TestCheckOutput_Conciseness — filler ratio >= 30% flagged.
func TestCheckOutput_Conciseness(t *testing.T) {
	out := "综上所述\n总而言之\n众所周知\n第一点\n第二点"
	res := CheckOutput(out, LifeDaily)
	var hit bool
	for _, iss := range res.Issues {
		if iss.Check == "verbosity" {
			hit = true
		}
	}
	if !hit {
		t.Fatalf("expected verbosity issue, got %v", res.Issues)
	}
}

// TestCheckOutput_StanceClarity — decision task hedging flagged (strong).
func TestCheckOutput_StanceClarity(t *testing.T) {
	out := "最终选择取决于具体情况而定，不好一概而论。"
	res := CheckOutput(out, LifeDecision)
	if res.Passed {
		t.Fatalf("decision hedging should be flagged")
	}
	if res.Severity != "strong" {
		t.Fatalf("stance_avoidance should be strong, got %s", res.Severity)
	}
}

// ---- Task-specific checks (3) ----

// TestCheckOutput_Spark_EnglishPraise — spark output with EN praise flagged.
func TestCheckOutput_Spark_EnglishPraise(t *testing.T) {
	out := "Great idea! Let me push back on one point."
	res := CheckOutput(out, LifeSpark)
	var hit bool
	for _, iss := range res.Issues {
		if iss.Check == "sycophancy" {
			hit = true
		}
	}
	if !hit {
		t.Fatalf("expected sycophancy issue for EN praise, got %v", res.Issues)
	}
}

// TestCheckOutput_Research_UnsourcedNumber — research output number w/o source.
func TestCheckOutput_Research_UnsourcedNumber(t *testing.T) {
	out := "转化率提升了 30%，留存也涨了。"
	res := CheckOutput(out, LifeResearch)
	var hit bool
	for _, iss := range res.Issues {
		if iss.Check == "unsourced_number" {
			hit = true
		}
	}
	if !hit {
		t.Fatalf("expected unsourced_number issue, got %v", res.Issues)
	}
}

// TestCheckOutput_Content_TemplateOpening — content output with template opener.
func TestCheckOutput_Content_TemplateOpening(t *testing.T) {
	out := "在这个快速发展的时代，产品需要...\n第二段正文。"
	res := CheckOutput(out, LifeContent)
	var hit bool
	for _, iss := range res.Issues {
		if iss.Check == "template_opening" {
			hit = true
		}
	}
	if !hit {
		t.Fatalf("expected template_opening issue, got %v", res.Issues)
	}
}

// ---- Clean output passes ----

func TestCheckOutput_CleanPasses(t *testing.T) {
	clean := "第一步：确认需求。\n第二步：执行。\n第三步：验收。"
	for _, task := range []LifeTaskType{LifeDaily, LifeSpark, LifeResearch, LifeContent} {
		res := CheckOutput(clean, task)
		if !res.Passed {
			t.Fatalf("task %v clean output should pass, got %v", task, res.Issues)
		}
		if res.Severity != "ok" {
			t.Fatalf("task %v clean severity = %s, want ok", task, res.Severity)
		}
	}
}

// TestCheckOutput_Research_SourcedNumberPasses — sourced number is not flagged.
func TestCheckOutput_Research_SourcedNumberPasses(t *testing.T) {
	out := "转化率提升了 30%（AB 测试报告）。"
	res := CheckOutput(out, LifeResearch)
	for _, iss := range res.Issues {
		if iss.Check == "unsourced_number" {
			t.Fatalf("sourced number should not be flagged: %+v", iss)
		}
	}
}
