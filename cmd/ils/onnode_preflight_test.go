package main

import (
	"testing"
)

// Preflight is spec §5.2 + handoff step 4: before touching the node, verify
// arch=amd64, sudo, disk space, egress for image pulls, container runtime up.
// Any failure → fail-fast with a concrete actionable reason, never proceed
// half-cocked. Preflight deliberately does NOT check target ports (Bug 3
// fix): it is target-state-blind and could not distinguish "port held by my
// own converged postgres container" from a foreign process, which broke the
// idempotency guarantee. Port conflicts now surface via StartPostgres's
// docker run failure path instead.

// TestPreflightPassesOnCleanNode: a node that satisfies every check produces
// zero failures — the green path that lets apply proceed. (A held port no
// longer blocks it — see TestPreflightDoesNotFailWhenPortHeldByTargetContainer.)
func TestPreflightPassesOnCleanNode(t *testing.T) {
	pf := PreflightWith(PreflightDeps{
		Arch:         "amd64",
		SudoOK:       true,
		DiskFreeMB:   4096,
		CanPullImage: true,
		DockerUp:     true,
	})
	if errs := pf.Check(); len(errs) != 0 {
		t.Fatalf("expected no preflight failures on clean node, got %v", errs)
	}
}

// TestPreflightAggregatesAllFailures: every failing dimension is reported,
// not just the first — so the operator gets the full repair list in one pass.
// After the Bug 3 fix there are five dimensions (arch/sudo/disk/egress/docker);
// ports are no longer a preflight dimension.
func TestPreflightAggregatesAllFailures(t *testing.T) {
	pf := PreflightWith(PreflightDeps{
		Arch:         "arm64",
		SudoOK:       false,
		DiskFreeMB:   100,
		CanPullImage: false,
		DockerUp:     false,
	})
	errs := pf.Check()
	want := []string{"arch", "sudo", "disk", "egress", "docker"}
	if len(errs) != len(want) {
		t.Fatalf("expected exactly %d failures (%v), got %d: %v", len(want), want, len(errs), errs)
	}
	checks := map[string]bool{}
	for _, e := range errs {
		checks[e.Check] = true
	}
	for _, w := range want {
		if !checks[w] {
			t.Errorf("missing preflight failure for %q in %v", w, errs)
		}
	}
}

func containsStr(s, sub string) bool {
	return len(sub) == 0 || (len(s) >= len(sub) && indexStr(s, sub) >= 0)
}
func indexStr(s, sub string) int {
	for i := 0; i+len(sub) <= len(s); i++ {
		if s[i:i+len(sub)] == sub {
			return i
		}
	}
	return -1
}
