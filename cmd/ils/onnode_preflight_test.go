package main

import (
	"testing"
)

// Preflight is spec §5.2 + handoff step 4: before touching the node, verify
// node reachability, sudo, arch=amd64, disk space, egress for image pulls,
// target ports (5432 etc.) free, container runtime up. Any failure →
// fail-fast with a concrete actionable reason, never proceed half-cocked.

// TestPreflightFailsWhenPortOccupied: the headline anti-deadlock guarantee —
// if a target port is already taken, preflight must report it with the PID
// holding it (so the operator can act), not let the apply race the port later.
func TestPreflightFailsWhenPortOccupied(t *testing.T) {
	pf := PreflightWith(PreflightDeps{
		Arch:         "amd64",
		SudoOK:       true,
		DiskFreeMB:   4096,
		CanPullImage: true,
		DockerUp:     true,
		PortHolders:  map[int]int{5432: 1234, 8001: 0}, // 5432 held by PID 1234, 8001 free
	})
	errs := pf.Check()
	if len(errs) == 0 {
		t.Fatal("expected a preflight failure for occupied port 5432, got none")
	}
	found := false
	for _, e := range errs {
		if e.Check == "port_5432" {
			found = true
			if !containsStr(e.Message, "5432") {
				t.Errorf("port failure message = %q, want it to mention 5432", e.Message)
			}
			if !containsStr(e.Message, "1234") {
				t.Errorf("port failure message = %q, want it to mention the holding PID 1234", e.Message)
			}
		}
	}
	if !found {
		t.Errorf("no port_5432 failure in %v", errs)
	}
}

// TestPreflightPassesOnCleanNode: a node that satisfies every check produces
// zero failures — the green path that lets apply proceed.
func TestPreflightPassesOnCleanNode(t *testing.T) {
	pf := PreflightWith(PreflightDeps{
		Arch:         "amd64",
		SudoOK:       true,
		DiskFreeMB:   4096,
		CanPullImage: true,
		DockerUp:     true,
		PortHolders:  map[int]int{5432: 0, 8001: 0},
	})
	if errs := pf.Check(); len(errs) != 0 {
		t.Fatalf("expected no preflight failures on clean node, got %v", errs)
	}
}

// TestPreflightAggregatesAllFailures: every failing dimension is reported,
// not just the first — so the operator gets the full repair list at once.
func TestPreflightAggregatesAllFailures(t *testing.T) {
	pf := PreflightWith(PreflightDeps{
		Arch:         "arm64",
		SudoOK:       false,
		DiskFreeMB:   100,
		CanPullImage: false,
		DockerUp:     false,
		PortHolders:  map[int]int{5432: 1234},
	})
	errs := pf.Check()
	// Expect failures for: arch, sudo, disk, egress, docker, port.
	if len(errs) < 6 {
		t.Fatalf("expected at least 6 failures, got %d: %v", len(errs), errs)
	}
	checks := map[string]bool{}
	for _, e := range errs {
		checks[e.Check] = true
	}
	for _, want := range []string{"arch", "sudo", "disk", "egress", "docker", "port_5432"} {
		if !checks[want] {
			t.Errorf("missing preflight failure for %q in %v", want, errs)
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
