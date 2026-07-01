package main

import "fmt"

// onnode.go — `ils onnode apply` declarative convergence engine.
//
// Implements spec §5.1 "声明式幂等收敛，不是线性脚本": the executor probes
// the current node state, computes the diff against a declared target state,
// and only executes the steps that fill actual gaps. A re-run against an
// already-converged node performs zero mutating actions (idempotency hard
// requirement, handoff step 3).
//
// The engine is pure logic over two injected interfaces (Prober/Actor) so it
// is unit-testable with fakes; the real system-call implementations live in
// onnode_linux.go and are exercised end-to-end in step 6.

// --- Target state (declared, parsed from YAML) ---

// TargetState is the full desired-state a node is converged toward.
// Field tags use yaml so the same struct parses the onnode-state.yaml input.
type TargetState struct {
	Binary   BinaryTarget    `yaml:"binary"`
	Postgres PostgresTarget  `yaml:"postgres"`
	Schema   SchemaTarget    `yaml:"schema"`
	Systemd  []SystemdTarget `yaml:"systemd"`
	EnvFile  EnvFileTarget   `yaml:"env_file"`
}

type BinaryTarget struct {
	Path    string `yaml:"path"`
	Version string `yaml:"version"`
}

type PostgresTarget struct {
	ContainerName string `yaml:"container_name"`
	Image         string `yaml:"image"`
	Port          int    `yaml:"port,omitempty"`
}

type SchemaTarget struct {
	Version       string `yaml:"version"`
	MigrationFile string `yaml:"migration_file"`
}

type SystemdTarget struct {
	Unit    string `yaml:"unit"`
	Enabled bool   `yaml:"enabled"`
}

type EnvFileTarget struct {
	Path         string   `yaml:"path"`
	RequiredKeys []string `yaml:"required_keys"`
}

// --- Current state (probed from the node) ---

type BinaryState struct {
	Path    string
	Version string
	Present bool
}

type PostgresState struct {
	ContainerName string
	Image         string
	Running       bool
}

type SchemaState struct {
	Version string
	Applied bool
}

type SystemdState struct {
	Unit      string
	Installed bool
	Enabled   bool
	Active    bool
}

type EnvFileState struct {
	Path        string
	PresentKeys []string
}

// --- Interfaces (probing + acting) ---

// Prober reads the current state of each dimension. Read-only: it never
// mutates the node. Implementations must be safe to call repeatedly.
//
// ProbeSchema receives the PostgresTarget because the schema lives inside the
// postgres container that StartPostgres runs — probing it requires connecting
// via `docker exec <container>`, not a host socket.
type Prober interface {
	ProbeBinary(target BinaryTarget) BinaryState
	ProbePostgres(target PostgresTarget) PostgresState
	ProbeSchema(target SchemaTarget, pg PostgresTarget) SchemaState
	ProbeSystemd(target SystemdTarget) SystemdState
	ProbeEnvFile(target EnvFileTarget) EnvFileState
}

// Actor performs the mutating steps. Every method must be idempotent on its
// own: a re-call after success is a no-op, because the engine only calls an
// actor method when the probe reported a gap, and the probe of an
// already-converged dimension reports no gap.
type Actor interface {
	StartPostgres(target PostgresTarget) error
	MigrateSchema(target SchemaTarget, pg PostgresTarget) error
	InstallSystemdUnit(target SystemdTarget) error
	EnableSystemdUnit(unit string) error
	WriteEnvFile(target EnvFileTarget, missing []string) error
}

// --- Result ---

const (
	ItemAlreadyAtTarget = "already_at_target"
	ItemJustConverged   = "just_converged"
	ItemFailed          = "failed"
)

type ConvergeItem struct {
	Name   string `json:"name"`
	Status string `json:"status"`
	Error  string `json:"error,omitempty"`
}

type ConvergeResult struct {
	Status string        `json:"status"`
	Items  []ConvergeItem `json:"items"`
}

// Converge drives the declarative probe→diff→act loop. For each dimension it
// probes the current state, compares against the target, and either reports
// already-at-target, performs the one mutating action that fills the gap, or
// records the failure with the actor's reason. It never re-does a step that
// is already at target. Returns a structured per-item result.
func Converge(target TargetState, p Prober, a Actor) ConvergeResult {
	res := ConvergeResult{Status: "ok"}

	// Binary: convergence is out of scope for the actor (decision B from the
	// user — the executor only verifies a binary is present at the target path
	// and at the target version; it does not fetch it). So binary is a
	// pure-check item: probe only, no actor call. A mismatch is a hard fail
	// with an actionable reason — the operator must place the binary.
	bs := p.ProbeBinary(target.Binary)
	switch {
	case !bs.Present:
		res.appendItem("binary", ItemFailed, fmt.Sprintf("binary not present at %s — place the target version %s there (executor does not fetch binaries)", target.Binary.Path, target.Binary.Version))
	case bs.Version != target.Binary.Version:
		res.appendItem("binary", ItemFailed, fmt.Sprintf("binary at %s is version %s, want %s — replace it with the target version", target.Binary.Path, bs.Version, target.Binary.Version))
	default:
		res.appendItem("binary", ItemAlreadyAtTarget, "")
	}

	// Postgres container.
	ps := p.ProbePostgres(target.Postgres)
	if ps.Running && matchesImage(ps.Image, target.Postgres.Image) {
		res.appendItem("postgres", ItemAlreadyAtTarget, "")
	} else {
		if err := a.StartPostgres(target.Postgres); err != nil {
			res.appendItem("postgres", ItemFailed, err.Error())
		} else {
			res.appendItem("postgres", ItemJustConverged, "")
		}
	}

	// Schema migration.
	sc := p.ProbeSchema(target.Schema, target.Postgres)
	if sc.Applied && sc.Version == target.Schema.Version {
		res.appendItem("schema", ItemAlreadyAtTarget, "")
	} else {
		if err := a.MigrateSchema(target.Schema, target.Postgres); err != nil {
			res.appendItem("schema", ItemFailed, err.Error())
		} else {
			res.appendItem("schema", ItemJustConverged, "")
		}
	}

	// Systemd units.
	for _, st := range target.Systemd {
		ss := p.ProbeSystemd(st)
		if !ss.Installed {
			if err := a.InstallSystemdUnit(st); err != nil {
				res.appendItem("systemd:"+st.Unit, ItemFailed, err.Error())
				continue
			}
			res.appendItem("systemd:"+st.Unit, ItemJustConverged, "")
			continue
		}
		if st.Enabled && !ss.Enabled {
			if err := a.EnableSystemdUnit(st.Unit); err != nil {
				res.appendItem("systemd:"+st.Unit, ItemFailed, err.Error())
				continue
			}
			res.appendItem("systemd:"+st.Unit, ItemJustConverged, "")
			continue
		}
		res.appendItem("systemd:"+st.Unit, ItemAlreadyAtTarget, "")
	}

	// Env file required keys.
	es := p.ProbeEnvFile(target.EnvFile)
	missing := missingKeys(es.PresentKeys, target.EnvFile.RequiredKeys)
	if len(missing) == 0 {
		res.appendItem("env_file", ItemAlreadyAtTarget, "")
	} else {
		if err := a.WriteEnvFile(target.EnvFile, missing); err != nil {
			res.appendItem("env_file", ItemFailed, err.Error())
		} else {
			res.appendItem("env_file", ItemJustConverged, "")
		}
	}

	for _, it := range res.Items {
		if it.Status == ItemFailed {
			res.Status = "fail"
			break
		}
	}
	return res
}

func (r *ConvergeResult) appendItem(name, status, errMsg string) {
	r.Items = append(r.Items, ConvergeItem{Name: name, Status: status, Error: errMsg})
}

// matchesImage reports whether the running container's image equals the
// target. Both are compared as-is (no tag normalization yet); a real
// implementation may want prefix matching, but that is out of scope for the
// first convergence pass.
func matchesImage(running, target string) bool {
	if target == "" {
		return running != ""
	}
	return running == target
}

func missingKeys(present, required []string) []string {
	set := make(map[string]bool, len(present))
	for _, k := range present {
		set[k] = true
	}
	var miss []string
	for _, k := range required {
		if !set[k] {
			miss = append(miss, k)
		}
	}
	return miss
}
