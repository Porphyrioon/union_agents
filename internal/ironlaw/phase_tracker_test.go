package ironlaw

import "testing"

// TestLegalTransitions_Spark — spark: increase → reduce, no other edges.
func TestLegalTransitions_Spark(t *testing.T) {
	g := LegalTransitions(LifeSpark)
	if len(g[PhaseIncrease]) != 1 || g[PhaseIncrease][0] != PhaseReduce {
		t.Fatalf("spark increase→ {reduce} expected, got %v", g[PhaseIncrease])
	}
	if _, ok := g[PhaseReduce]; ok {
		t.Fatalf("spark reduce must be terminal, got %v", g[PhaseReduce])
	}
}

// TestLegalTransitions_Planning — planning: increase→reduce→conserve.
func TestLegalTransitions_Planning(t *testing.T) {
	g := LegalTransitions(LifePlanning)
	if len(g[PhaseIncrease]) != 1 || g[PhaseIncrease][0] != PhaseReduce {
		t.Fatalf("planning increase→ {reduce} expected, got %v", g[PhaseIncrease])
	}
	if len(g[PhaseReduce]) != 1 || g[PhaseReduce][0] != PhaseConserve {
		t.Fatalf("planning reduce→ {conserve} expected, got %v", g[PhaseReduce])
	}
	if _, ok := g[PhaseConserve]; ok {
		t.Fatalf("planning conserve must be terminal, got %v", g[PhaseConserve])
	}
}

// TestLegalTransitions_SinglePhase — research/daily/content have no edges.
func TestLegalTransitions_SinglePhase(t *testing.T) {
	for _, task := range []LifeTaskType{LifeResearch, LifeDaily, LifeContent} {
		if g := LegalTransitions(task); len(g) != 0 {
			t.Fatalf("task %v should have no transitions, got %v", task, g)
		}
	}
}

// TestPhaseTracker_Advance_Legal — spark increase→reduce advances and resets.
func TestPhaseTracker_Advance_Legal(t *testing.T) {
	pt := &PhaseTracker{Current: PhaseIncrease, LifeTask: LifeSpark, RoundCount: 3}
	if err := pt.Advance(PhaseReduce); err != nil {
		t.Fatalf("legal advance returned error: %v", err)
	}
	if pt.Current != PhaseReduce {
		t.Fatalf("after advance current = %s, want reduce", pt.Current)
	}
	if pt.RoundCount != 0 {
		t.Fatalf("after transition roundCount = %d, want 0", pt.RoundCount)
	}
}

// TestPhaseTracker_Advance_Illegal — illegal transition returns error and
// leaves state unchanged.
func TestPhaseTracker_Advance_Illegal(t *testing.T) {
	pt := &PhaseTracker{Current: PhaseReduce, LifeTask: LifeSpark, RoundCount: 0}
	err := pt.Advance(PhaseConserve) // spark has no reduce→conserve edge
	if err == nil {
		t.Fatal("illegal advance should return error")
	}
	if pt.Current != PhaseReduce {
		t.Fatalf("after failed advance current = %s, want unchanged reduce", pt.Current)
	}
}

// TestPhaseTracker_Advance_SamePhase — advancing to the same phase increments
// RoundCount without error.
func TestPhaseTracker_Advance_SamePhase(t *testing.T) {
	pt := &PhaseTracker{Current: PhaseReduce, LifeTask: LifeResearch, RoundCount: 4}
	if err := pt.Advance(PhaseReduce); err != nil {
		t.Fatalf("same-phase advance returned error: %v", err)
	}
	if pt.RoundCount != 5 {
		t.Fatalf("same-phase advance roundCount = %d, want 5", pt.RoundCount)
	}
}

// TestPhaseTracker_ShouldReanchor_PhaseTransition — moving to a new phase
// triggers re-anchor (primary trigger, spec §10.4).
func TestPhaseTracker_ShouldReanchor_PhaseTransition(t *testing.T) {
	pt := &PhaseTracker{Current: PhaseIncrease, LifeTask: LifeSpark, RoundCount: 1}
	if !pt.ShouldReanchor(PhaseReduce) {
		t.Fatal("phase transition should trigger re-anchor")
	}
}

// TestPhaseTracker_ShouldReanchor_Fallback — same phase, RoundCount >= 10
// triggers re-anchor (fallback, spec §10.4).
func TestPhaseTracker_ShouldReanchor_Fallback(t *testing.T) {
	pt := &PhaseTracker{Current: PhaseReduce, LifeTask: LifeResearch, RoundCount: 10}
	if !pt.ShouldReanchor(PhaseReduce) {
		t.Fatal("roundCount=10 in same phase should trigger fallback re-anchor")
	}
	// 9 rounds — not yet.
	pt.RoundCount = 9
	if pt.ShouldReanchor(PhaseReduce) {
		t.Fatal("roundCount=9 should not yet trigger fallback re-anchor")
	}
}

// TestPhaseTracker_ShouldReanchor_Silent — same phase, low count, silent.
func TestPhaseTracker_ShouldReanchor_Silent(t *testing.T) {
	pt := &PhaseTracker{Current: PhaseReduce, LifeTask: LifeResearch, RoundCount: 2}
	if pt.ShouldReanchor(PhaseReduce) {
		t.Fatal("low roundCount same-phase should not trigger re-anchor")
	}
}

// TestPhaseTracker_ShouldReanchor_NilReceiver — nil must not panic.
func TestPhaseTracker_ShouldReanchor_NilReceiver(t *testing.T) {
	var pt *PhaseTracker
	if pt.ShouldReanchor(PhaseReduce) {
		t.Fatal("nil tracker should not trigger")
	}
}

// TestPhaseTracker_Advance_NilReceiver — nil returns error, not panic.
func TestPhaseTracker_Advance_NilReceiver(t *testing.T) {
	var pt *PhaseTracker
	if err := pt.Advance(PhaseReduce); err == nil {
		t.Fatal("nil Advance should return error")
	}
}
