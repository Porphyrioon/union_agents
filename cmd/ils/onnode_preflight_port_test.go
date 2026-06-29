package main

import (
	"testing"
)

// Bug 3 regression (C1 review-2): round2 of an idempotent apply was blocked at
// preflight because the postgres port (5432) is held — by the postgres
// container that round1 itself started. Preflight had no knowledge of the
// target state, so it treated "port held by my own target container" the same
// as "port held by a foreign process" and failed. That broke the idempotency
// guarantee for every real target containing a postgres dimension.
//
// Fix (C1 option B): preflight stops checking target ports entirely — port
// conflicts surface via StartPostgres's docker run failure path, which already
// returns a clear, actionable error. Preflight keeps only the "can we start
// working" checks (arch/sudo/disk/egress/docker). This test pins that
// contract: a node whose 5432 is held by the target postgres container must
// NOT fail preflight on the port.
func TestPreflightDoesNotFailWhenPortHeldByTargetContainer(t *testing.T) {
	pf := PreflightWith(PreflightDeps{
		Arch:         "amd64",
		SudoOK:       true,
		DiskFreeMB:   4096,
		CanPullImage: true,
		DockerUp:     true,
		// 5432 held by a PID — this used to be a hard preflight failure.
		// It must no longer be, because it may well be the target postgres
		// container that a prior converge round started.
		PortHolders: map[int]int{5432: 3622856, 8001: 0},
	})
	if errs := pf.Check(); len(errs) != 0 {
		t.Fatalf("expected preflight to pass when 5432 is held (it may be the target postgres container); got failures: %v", errs)
	}
}

// TestPreflightHasNoPortCheckItems: pins that preflight never emits a
// port_NNN item anymore — port conflicts are owned by the mutate step, not
// preflight. This guards against a future re-add that would re-break round2.
func TestPreflightHasNoPortCheckItems(t *testing.T) {
	pf := PreflightWith(PreflightDeps{
		Arch:         "arm64",
		SudoOK:       false,
		DiskFreeMB:   0,
		CanPullImage: false,
		DockerUp:     false,
		PortHolders:  map[int]int{5432: 1, 8001: 2},
	})
	for _, e := range pf.Check() {
		if len(e.Check) >= 5 && e.Check[:5] == "port_" {
			t.Errorf("preflight emitted a port_* item %q: %+v — preflight must not check ports (Bug 3 fix)", e.Check, e)
		}
	}
}
