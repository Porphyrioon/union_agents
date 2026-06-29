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

// preflight runs the checks. It carries the deps and the target ports to
// verify are free (extracted from the TargetState by the caller).
type preflight struct {
	deps        PreflightDeps
	targetPorts []int
}

// Preflight returns a preflight bound to the real node: it probes the live
// system for each dimension. targetPorts are the ports the converge step will
// bind (postgres, gateway, …).
func Preflight() preflight {
	return preflight{deps: probeLiveDeps(), targetPorts: defaultTargetPorts()}
}

func defaultTargetPorts() []int { return []int{5432, 8001} }

// PreflightWith returns a preflight bound to injected deps (for tests).
func PreflightWith(deps PreflightDeps) preflight {
	return preflight{
		deps: deps,
		// Mirror the production default target ports so the port check runs.
		targetPorts: defaultTargetPorts(),
	}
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

	// target ports free, with the holding PID named.
	for _, port := range p.targetPorts {
		pid, held := p.deps.PortHolders[port]
		if held && pid > 0 {
			errs = append(errs, PreflightFailure{
				Check:   fmt.Sprintf("port_%d", port),
				Message: fmt.Sprintf("port %d is already in use by PID %d — stop that process or change the target port before applying", port, pid),
			})
		}
	}

	return errs
}

// --- live probing (production) ---

func probeLiveDeps() PreflightDeps {
	d := PreflightDeps{
		Arch:        liveArch(),
		SudoOK:      sudoOK(),
		DiskFreeMB:  diskFreeMB(),
		DockerUp:    dockerUp(),
		PortHolders: map[int]int{},
	}
	for _, port := range defaultTargetPorts() {
		if pid := portHolder(port); pid > 0 {
			d.PortHolders[port] = pid
		} else {
			d.PortHolders[port] = 0
		}
	}
	d.CanPullImage = canPullImage()
	return d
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

// portHolder returns the PID listening on port, or 0 if free.
func portHolder(port int) int {
	// `ss -ltnpH` line for the port looks like:
	//   LISTEN ... 0.0.0.0:5432 ... users:(("docker-proxy",pid=1234,fd=4))
	out, err := runOut("ss", "-ltnp")
	if err != nil {
		return 0
	}
	for _, line := range strings.Split(out, "\n") {
		if !strings.Contains(line, fmt.Sprintf(":%d ", port)) {
			continue
		}
		if i := strings.Index(line, "pid="); i >= 0 {
			rest := line[i+len("pid="):]
			num := ""
			for _, r := range rest {
				if r >= '0' && r <= '9' {
					num += string(r)
				} else {
					break
				}
			}
			if pid, err := strconv.Atoi(num); err == nil && pid > 0 {
				return pid
			}
		}
	}
	return 0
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
