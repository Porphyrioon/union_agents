package main

import (
	"fmt"
	"os/exec"
	"runtime"
	"strconv"
	"strings"
)

// onnode_preflight.go — spec §5.2 / handoff step 4: fail-fast before any
// mutate action. Each dimension is checked and every failure is reported with
// a concrete actionable reason (PID holding a port, how much disk is needed,
// which package provides docker). The node is never touched until preflight
// is clean.

const preflightMinDiskMB = 2048 // 2 GiB headroom for image pull + data

// PreflightFailure is one actionable preflight problem.
type PreflightFailure struct {
	Check   string `json:"check"`
	Message string `json:"message"`
}

// PreflightDeps holds the probed node facts. In production these come from
// real system calls; in tests they're injected so the logic is unit-testable.
type PreflightDeps struct {
	Arch         string         // runtime.GOARCH or uname -m
	SudoOK       bool           // passwordless sudo available
	DiskFreeMB   int            // free disk on the target filesystem
	CanPullImage bool           // egress to a registry works
	DockerUp     bool           // container runtime is running
	PortHolders  map[int]int    // port → holding PID (0 = free)
}

// preflight carries the probed node facts and runs the checks. It deliberately
// does NOT know the target state — preflight answers only "can we start
// working here?" (arch/sudo/disk/egress/docker), not "are the target ports
// free". Port conflicts are owned by the mutate step (see Bug 3 fix note in
// Check).
type preflight struct {
	deps PreflightDeps
}

// Preflight returns a preflight bound to the real node: it probes the live
// system for each dimension.
func Preflight() preflight {
	return preflight{deps: probeLiveDeps()}
}

// PreflightWith returns a preflight bound to injected deps (for tests).
func PreflightWith(deps PreflightDeps) preflight {
	return preflight{deps: deps}
}

// Check runs every preflight dimension and returns all failures (not just
// the first), so the operator gets the complete repair list in one pass.
func (p preflight) Check() []PreflightFailure {
	var errs []PreflightFailure

	// arch = amd64 (the only tier-1 target per spec §6 sweet-spot spec).
	if p.deps.Arch != "amd64" && p.deps.Arch != "x86_64" {
		errs = append(errs, PreflightFailure{
			Check:   "arch",
			Message: fmt.Sprintf("arch is %s, want amd64/x86_64 — this tier-1 deploy target is amd64-only", p.deps.Arch),
		})
	}

	// sudo (needed to write /etc/systemd/system and manage services).
	if !p.deps.SudoOK {
		errs = append(errs, PreflightFailure{
			Check:   "sudo",
			Message: "passwordless sudo is not available — grant it for the deploy user before running apply",
		})
	}

	// disk headroom for image pull + data.
	if p.deps.DiskFreeMB < preflightMinDiskMB {
		errs = append(errs, PreflightFailure{
			Check:   "disk",
			Message: fmt.Sprintf("only %d MB free, need >= %d MB — free space on the target filesystem", p.deps.DiskFreeMB, preflightMinDiskMB),
		})
	}

	// egress to pull the postgres image.
	if !p.deps.CanPullImage {
		errs = append(errs, PreflightFailure{
			Check:   "egress",
			Message: "cannot reach a container registry — check outbound network / proxy; the apply needs to pull the postgres image",
		})
	}

	// container runtime up.
	if !p.deps.DockerUp {
		errs = append(errs, PreflightFailure{
			Check:   "docker",
			Message: "container runtime is not running — start docker (or your containerd/podman) service first",
		})
	}

	// NOTE: target-port conflict checks used to live here (Bug 3, C1 review-2).
	// They were removed because preflight is target-state-blind: it cannot tell
	// "port 5432 held by my own target postgres container" (a converged state —
	// not a failure) from "held by a foreign process" (a real conflict). That
	// blindness made round2 of an idempotent apply always fail at preflight,
	// breaking the idempotency guarantee for any postgres target. Port
	// conflicts now surface via StartPostgres's docker run failure path, which
	// already returns a clear, actionable error (and has BoundedRetry +
	// fallback). Preflight keeps only the "can we start working" checks.

	return errs
}

// --- live probing (production) ---

func probeLiveDeps() PreflightDeps {
	// PortHolders is left populated/empty — preflight no longer checks ports
	// (Bug 3 fix). The field stays on PreflightDeps so tests that set it
	// still compile, but Check() never reads it.
	return PreflightDeps{
		Arch:         liveArch(),
		SudoOK:       sudoOK(),
		DiskFreeMB:   diskFreeMB(),
		DockerUp:     dockerUp(),
		CanPullImage: canPullImage(),
		PortHolders:  map[int]int{},
	}
}

func liveArch() string {
	if a := runtime.GOARCH; a != "" {
		return a
	}
	out, err := runOut("uname", "-m")
	if err != nil {
		return ""
	}
	return out
}

func sudoOK() bool {
	// `sudo -n true` returns 0 iff passwordless sudo works.
	return runQuiet("sudo", "-n", "true") == nil
}

func diskFreeMB() int {
	out, err := runOut("df", "-m", "--output=avail", "/")
	if err != nil {
		return 0
	}
	// last line is the avail number.
	lines := strings.Split(strings.TrimSpace(out), "\n")
	if len(lines) < 2 {
		return 0
	}
	mb, _ := strconv.Atoi(strings.TrimSpace(lines[len(lines)-1]))
	return mb
}

func dockerUp() bool {
	if err := runQuiet("docker", "info"); err == nil {
		return true
	}
	return runQuiet("systemctl", "is-active", "--quiet", "docker") == nil
}

// canPullImage does a bounded egress probe to a registry. It uses docker's
// own pull probe (`docker pull <image>` would actually download — too heavy
// for preflight). Instead we check reachability to the registry host. This is
// a pragmatic proxy: if the host is unreachable, pulling certainly won't work.
func canPullImage() bool {
	// `docker manifest inspect` is the light-weight registry probe (no layer
	// download). If docker isn't up this returns an error and we report
	// CanPullImage=false, which is correct (can't pull without a runtime).
	if err := runQuiet("docker", "manifest", "inspect", "pgvector/pgvector:pg16"); err == nil {
		return true
	}
	// Fallback: a plain TCP connect to docker hub.
	c := exec.Command("bash", "-c", "timeout 5 bash -c '</dev/tcp/registry-1.docker.io/443'")
	return c.Run() == nil
}
