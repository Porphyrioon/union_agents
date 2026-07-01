package ironlaw

import (
	"errors"
	"fmt"
)

// roundFallbackThreshold is the single-phase re-anchor fallback trigger
// (spec §10.4): if a phase runs this many rounds without transitioning,
// re-anchor fires as a safety net. The primary trigger is phase transition.
const roundFallbackThreshold = 10

// LegalTransitions returns the allowed phase graph for a life-task type
// (spec §10.1). Each entry maps a phase to the phases it may advance into.
// A phase absent from the map has no outgoing transitions (terminal).
func LegalTransitions(t LifeTaskType) map[Phase][]Phase {
	switch t {
	case LifeSpark:
		// 增 → 减
		return map[Phase][]Phase{PhaseIncrease: {PhaseReduce}}
	case LifeResearch:
		// 减 (single-phase)
		return map[Phase][]Phase{}
	case LifePlanning:
		// 增 → 减 → 守恒
		return map[Phase][]Phase{
			PhaseIncrease: {PhaseReduce},
			PhaseReduce:   {PhaseConserve},
		}
	case LifeDecision:
		// 减 → 守恒
		return map[Phase][]Phase{PhaseReduce: {PhaseConserve}}
	case LifeDaily:
		// 守恒 (single-phase)
		return map[Phase][]Phase{}
	case LifeContent:
		// 增 (single-phase)
		return map[Phase][]Phase{}
	}
	return map[Phase][]Phase{}
}

// ShouldReanchor reports whether a re-anchor is needed before advancing to
// newPhase (spec §10.4). Primary trigger: a phase transition. Fallback:
// the current phase has accumulated >= roundFallbackThreshold rounds
// without transitioning (guards against a phase running bare too long).
func (pt *PhaseTracker) ShouldReanchor(newPhase Phase) bool {
	if pt == nil {
		return false
	}
	// Phase transition is the primary trigger.
	if newPhase != pt.Current {
		return true
	}
	// Fallback: long single-phase window.
	return pt.RoundCount >= roundFallbackThreshold
}

// Advance moves the tracker to newPhase if the transition is legal for the
// tracker's LifeTask. Returns an error on an illegal transition. RoundCount
// resets on a real transition; stays (and increments) on a same-phase advance.
func (pt *PhaseTracker) Advance(newPhase Phase) error {
	if pt == nil {
		return errors.New("PhaseTracker.Advance: nil receiver")
	}
	if newPhase == pt.Current {
		pt.RoundCount++
		return nil
	}
	legal := LegalTransitions(pt.LifeTask)[pt.Current]
	for _, p := range legal {
		if p == newPhase {
			pt.Current = newPhase
			pt.RoundCount = 0
			return nil
		}
	}
	return fmt.Errorf("PhaseTracker.Advance: illegal transition %s → %s for task %s", pt.Current, newPhase, pt.LifeTask)
}

// PhaseTracker tracks the current phase of a life-scenario task and how many
// rounds have elapsed inside the current phase (spec §10). RoundCount drives
// the fallback re-anchor trigger; phase transitions drive the primary one.
type PhaseTracker struct {
	Current    Phase
	LifeTask   LifeTaskType
	RoundCount int // rounds elapsed in the current phase
}
