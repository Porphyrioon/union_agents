package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// Bug 1 regression (C1 review): ProbeBinary called `ils --version`, but the
// ils binary only has a `version` *subcommand* — `--version` falls into the
// default "unknown command" branch, prints the usage banner, and exits 1.
// The result: every binary was reported Present=true but Version="" and so
// the binary item always failed with a spurious version mismatch, even when
// the on-node binary was exactly the target version.
//
// This test exercises the REAL linuxProber against a real ils binary (built
// into a temp path) and asserts the version is actually extracted — not "".
// A fake-prober test cannot catch this because the bug lives in the real
// system-call implementation, not the engine.
func TestProbeBinaryExtractsRealVersion(t *testing.T) {
	binPath := buildTempILS(t)
	// Read the real version the binary reports via `ils version`, so the test
	// is robust to the version bumping over time.
	wantVer := strings.TrimSpace(mustRun(t, binPath, "version"))

	state := linuxProber{}.ProbeBinary(BinaryTarget{Path: binPath, Version: wantVer})
	if !state.Present {
		t.Fatalf("ProbeBinary: Present=false, want true (binary exists at %s)", binPath)
	}
	if state.Version != wantVer {
		t.Fatalf("ProbeBinary: Version=%q, want %q (the version `ils version` prints). "+
			"If empty, ProbeBinary is calling the wrong invocation and the binary item "+
			"will spuriously fail convergence.", state.Version, wantVer)
	}
}

func buildTempILS(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	binPath := filepath.Join(dir, "ils-test")
	if runtime.GOOS == "windows" {
		binPath += ".exe"
	}
	// Build from the module root so "./cmd/ils" resolves correctly regardless
	// of the test's working directory.
	root := moduleRoot(t)
	cmd := exec.Command("go", "build", "-o", binPath, "./cmd/ils")
	cmd.Dir = root
	cmd.Stderr = os.Stderr
	if err := cmd.Run(); err != nil {
		t.Fatalf("build temp ils: %v", err)
	}
	return binPath
}

// moduleRoot walks up from the test binary's location to find go.mod.
func moduleRoot(t *testing.T) string {
	t.Helper()
	dir, err := os.Getwd()
	if err != nil {
		t.Fatalf("getwd: %v", err)
	}
	for i := 0; i < 20; i++ {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	t.Fatalf("could not find go.mod above %s", dir)
	return ""
}

func mustRun(t *testing.T, name string, args ...string) string {
	t.Helper()
	out, err := exec.Command(name, args...).Output()
	if err != nil {
		t.Fatalf("run %s %v: %v", name, args, err)
	}
	return string(out)
}
