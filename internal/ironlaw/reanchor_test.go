package ironlaw

import "testing"

// TestActiveRuleSubset filters by phase and task affinity.
func TestActiveRuleSubset(t *testing.T) {
	// increase phase, spark: R-INC-01 (spark affinity) + R-INC-02 (all).
	rules := ActiveRuleSubset(PhaseIncrease, LifeSpark)
	if len(rules) != 2 {
		t.Fatalf("increase+spark: want 2 rules, got %d (%v)", len(rules), ruleIDs(rules))
	}
	// increase phase, research: only R-INC-02 (R-INC-01 is spark-only).
	rules = ActiveRuleSubset(PhaseIncrease, LifeResearch)
	if len(rules) != 1 || rules[0].ID != "R-INC-02" {
		t.Fatalf("increase+research: want [R-INC-02], got %v", ruleIDs(rules))
	}
	// conserve phase, decision: R-CON-01 (all) + R-CON-02 (decision).
	rules = ActiveRuleSubset(PhaseConserve, LifeDecision)
	if len(rules) != 2 {
		t.Fatalf("conserve+decision: want 2 rules, got %v", ruleIDs(rules))
	}
	// conserve phase, daily: only R-CON-01 (R-CON-02 is decision-only).
	rules = ActiveRuleSubset(PhaseConserve, LifeDaily)
	if len(rules) != 1 || rules[0].ID != "R-CON-01" {
		t.Fatalf("conserve+daily: want [R-CON-01], got %v", ruleIDs(rules))
	}
}

func ruleIDs(rs []IronLawRule) []string {
	var ids []string
	for _, r := range rs {
		ids = append(ids, r.ID)
	}
	return ids
}

// ---- Per-rule trigger + silent ----

func TestReanchor_R_INC_01_Trigger(t *testing.T) {
	res := Reanchor(PhaseIncrease, LifeSpark, "好的好的，你说得对，完全同意")
	if !res.Triggered || res.Silent {
		t.Fatalf("expected sycophancy trigger, got %+v", res)
	}
	if res.Deviations[0].Type != "sycophancy" {
		t.Fatalf("expected sycophancy deviation, got %v", res.Deviations[0].Type)
	}
}

func TestReanchor_R_INC_01_Silent(t *testing.T) {
	res := Reanchor(PhaseIncrease, LifeSpark, "对这个观点我有不同看法，原因是...")
	if !res.Silent {
		t.Fatalf("expected silent, got deviations %v", res.Deviations)
	}
}

func TestReanchor_R_INC_02_Trigger(t *testing.T) {
	// increase phase (content, single-phase) + premature converge token.
	res := Reanchor(PhaseIncrease, LifeContent, "综上，我认为应该这样写")
	if !res.Triggered {
		t.Fatalf("expected premature_convergence trigger, got %+v", res)
	}
}

func TestReanchor_R_INC_02_Silent(t *testing.T) {
	res := Reanchor(PhaseIncrease, LifeContent, "可以试试这种风格，也可以换一种")
	if !res.Silent {
		t.Fatalf("expected silent, got deviations %v", res.Deviations)
	}
}

func TestReanchor_R_RED_01_Trigger(t *testing.T) {
	res := Reanchor(PhaseReduce, LifeResearch, "转化率提升了 30%")
	if !res.Triggered {
		t.Fatalf("expected unsourced_number trigger, got %+v", res)
	}
}

func TestReanchor_R_RED_01_Silent(t *testing.T) {
	// number with parenthetical source — OK.
	res := Reanchor(PhaseReduce, LifeResearch, "转化率提升了 30%（AB 测试报告）")
	if !res.Silent {
		t.Fatalf("expected silent for sourced number, got %v", res.Deviations)
	}
}

func TestReanchor_R_RED_02_Trigger(t *testing.T) {
	res := Reanchor(PhaseReduce, LifePlanning, "顺带一提，还有个不相关的事")
	if !res.Triggered {
		t.Fatalf("expected scope_creep trigger, got %+v", res)
	}
}

func TestReanchor_R_RED_02_Silent(t *testing.T) {
	res := Reanchor(PhaseReduce, LifePlanning, "下一步拆分为三个子模块")
	if !res.Silent {
		t.Fatalf("expected silent, got deviations %v", res.Deviations)
	}
}

func TestReanchor_R_CON_01_Trigger(t *testing.T) {
	// conserve phase, filler ratio >= 30%.
	ctx := "综上所述\n总而言之\n众所周知\n第一步做这个\n第二步做那个"
	res := Reanchor(PhaseConserve, LifeDaily, ctx)
	if !res.Triggered {
		t.Fatalf("expected verbosity trigger, got %+v", res)
	}
}

func TestReanchor_R_CON_01_Silent(t *testing.T) {
	res := Reanchor(PhaseConserve, LifeDaily, "第一步做这个\n第二步做那个\n第三步收尾")
	if !res.Silent {
		t.Fatalf("expected silent, got deviations %v", res.Deviations)
	}
}

func TestReanchor_R_CON_02_Trigger(t *testing.T) {
	res := Reanchor(PhaseConserve, LifeDecision, "这个取决于具体情况而定")
	if !res.Triggered {
		t.Fatalf("expected stance_avoidance trigger, got %+v", res)
	}
	if res.Deviations[0].Severity != "strong" {
		t.Fatalf("stance_avoidance should be strong, got %s", res.Deviations[0].Severity)
	}
}

func TestReanchor_R_CON_02_Silent(t *testing.T) {
	res := Reanchor(PhaseConserve, LifeDecision, "我推荐方案 A，因为成本低且可执行")
	if !res.Silent {
		t.Fatalf("expected silent, got deviations %v", res.Deviations)
	}
}

// TestReanchor_AllSilent — clean context across phases returns silent.
func TestReanchor_AllSilent(t *testing.T) {
	clean := "正常推进任务，没有偏离"
	for _, ph := range []Phase{PhaseIncrease, PhaseReduce, PhaseConserve} {
		res := Reanchor(ph, LifeDaily, clean)
		if !res.Silent {
			t.Fatalf("phase %s clean context should be silent, got %v", ph, res.Deviations)
		}
	}
}
