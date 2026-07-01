package ironlaw

import "testing"

// TestClassifyLifeTask_Spark — spark positives (spec §4 keywords).
// Note: when spark and decision keywords co-occur, decision wins (it is the
// more specific/terminal intent — a real "weigh and choose" overrides a bare
// dialectic). Spark inputs here therefore avoid decision-only tokens.
func TestClassifyLifeTask_Spark(t *testing.T) {
	for _, c := range []struct{ title, desc string }{
		{"论证方向", "来回论证哪种方案更优"},
		{"质疑假设", "对当前结论提出质疑"},
		{"发散讨论", "围绕这个启发发散地聊"},
	} {
		if got := ClassifyLifeTask(c.title, c.desc); got != LifeSpark {
			t.Fatalf("ClassifyLifeTask(%q,%q) = %q, want spark", c.title, c.desc, got)
		}
	}
}

// TestClassifyLifeTask_Research — research positives.
func TestClassifyLifeTask_Research(t *testing.T) {
	for _, c := range []struct{ title, desc string }{
		{"研究竞品", "分析三个竞品的数据规律"},
		{"指标分析", "调查核心指标的变化趋势"},
		{"数据调研", "统计近一个月的转化数据"},
	} {
		if got := ClassifyLifeTask(c.title, c.desc); got != LifeResearch {
			t.Fatalf("ClassifyLifeTask(%q,%q) = %q, want research", c.title, c.desc, got)
		}
	}
}

// TestClassifyLifeTask_Planning — planning positives.
func TestClassifyLifeTask_Planning(t *testing.T) {
	for _, c := range []struct{ title, desc string }{
		{"设计方案", "给出整体规划路线图"},
		{"排期计划", "制定两周的排期里程碑"},
		{"路线设计", "设计模块拆分的设计"},
	} {
		if got := ClassifyLifeTask(c.title, c.desc); got != LifePlanning {
			t.Fatalf("ClassifyLifeTask(%q,%q) = %q, want planning", c.title, c.desc, got)
		}
	}
}

// TestClassifyLifeTask_Decision — decision positives; decision wins over
// co-occurring planning/research keywords (it's the most specific).
func TestClassifyLifeTask_Decision(t *testing.T) {
	for _, c := range []struct{ title, desc string }{
		{"技术选型", "权衡 A 和 B 的利弊做选择"},
		{"方案决策", "对比两个方案决定取舍"},
		{"选哪个", "A 还是 B，给出取舍"},
	} {
		if got := ClassifyLifeTask(c.title, c.desc); got != LifeDecision {
			t.Fatalf("ClassifyLifeTask(%q,%q) = %q, want decision", c.title, c.desc, got)
		}
	}
}

// TestClassifyLifeTask_Content — content positives.
func TestClassifyLifeTask_Content(t *testing.T) {
	for _, c := range []struct{ title, desc string }{
		{"写文案", "撰写产品发布的文案"},
		{"起草报告", "起草季度总结报告"},
		{"润色内容", "润色并生成最终内容"},
	} {
		if got := ClassifyLifeTask(c.title, c.desc); got != LifeContent {
			t.Fatalf("ClassifyLifeTask(%q,%q) = %q, want content", c.title, c.desc, got)
		}
	}
}

// TestClassifyLifeTask_Daily — daily positives (simple ops/query).
func TestClassifyLifeTask_Daily(t *testing.T) {
	for _, c := range []struct{ title, desc string }{
		{"查天气", "今天北京天气"},
		{"设置提醒", "明早八点提醒我开会"},
		{"复制文件", "把 a.txt 复制到 b 目录"},
	} {
		if got := ClassifyLifeTask(c.title, c.desc); got != LifeDaily {
			t.Fatalf("ClassifyLifeTask(%q,%q) = %q, want daily", c.title, c.desc, got)
		}
	}
}

// TestClassifyLifeTask_Fallback — no keyword → LifeDaily (spec §4 fallback).
func TestClassifyLifeTask_Fallback(t *testing.T) {
	if got := ClassifyLifeTask("随便看看", "没什么具体目标"); got != LifeDaily {
		t.Fatalf("ClassifyLifeTask(no-keyword) = %q, want daily fallback", got)
	}
}
