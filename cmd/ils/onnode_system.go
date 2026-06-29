package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

// onnode_linux.go — real system-call implementations of Prober/Actor.
//
// These call the node's actual tools (docker, psql, systemctl, the binary
// under convergence) via exec. They are exercised end-to-end on a Linux node
// in step 6; locally only the pure engine + parser are unit-tested. There is
// no build tag: the code compiles everywhere, but the tools it shells out to
// only exist on a provisioned Linux node.
//
// Every Actor method here is written to be individually idempotent: the engine
// only calls them when a probe reported a gap, but a defensive re-check inside
// the method keeps a stray double-call from doing damage (e.g. docker run is
// guarded by an existence check first).

// --- helpers ---

// runOut runs cmd and returns trimmed stdout. A non-zero exit returns the
// combined stderr as the error so callers can surface a concrete reason.
func runOut(name string, args ...string) (string, error) {
	cmd := exec.Command(name, args...)
	out, err := cmd.Output()
	if err != nil {
		if ee, ok := err.(*exec.ExitError); ok {
			return "", fmt.Errorf("%s %s: exit %d: %s", name, strings.Join(args, " "), ee.ExitCode(), string(ee.Stderr))
		}
		return "", fmt.Errorf("%s %s: %w", name, strings.Join(args, " "), err)
	}
	return strings.TrimSpace(string(out)), nil
}

func runQuiet(name string, args ...string) error {
	_, err := runOut(name, args...)
	return err
}

// --- Prober ---

type linuxProber struct{}

func (linuxProber) ProbeBinary(t BinaryTarget) BinaryState {
	if t.Path == "" {
		return BinaryState{}
	}
	if _, err := os.Stat(t.Path); err != nil {
		return BinaryState{Path: t.Path, Present: false}
	}
	// `ils version` is the convergence check (decision B: executor verifies,
	// never fetches). Note: it is the `version` *subcommand*, NOT a `--version`
	// flag — `ils --version` falls into the default "unknown command" branch,
	// exits 1, and yields an empty version, which would spuriously fail every
	// binary as a version mismatch.
	ver, err := runOut(t.Path, "version")
	if err != nil {
		// Binary exists but won't report a version — treat as present but unknown.
		return BinaryState{Path: t.Path, Present: true, Version: ""}
	}
	return BinaryState{Path: t.Path, Present: true, Version: extractVersion(ver)}
}

// extractVersion pulls the first version-looking token out of a `ils version`
// line. `ils version` prints just the version (e.g. "3.1.0"); we take the
// first dotted-numeric token defensively in case the format ever gains a prefix.
func extractVersion(s string) string {
	for _, f := range strings.Fields(s) {
		if hasDotAndDigits(f) {
			return f
		}
	}
	return s
}
func hasDotAndDigits(s string) bool {
	hasDot, hasDigit := false, false
	for _, r := range s {
		if r == '.' {
			hasDot = true
		} else if r >= '0' && r <= '9' {
			hasDigit = true
		} else if !hasDigit {
			return false // leading non-digit, not a version token
		}
	}
	return hasDot && hasDigit
}

func (linuxProber) ProbePostgres(t PostgresTarget) PostgresState {
	if t.ContainerName == "" {
		return PostgresState{}
	}
	name, err := runOut("docker", "inspect", "--format", "{{.Config.Image}}", t.ContainerName)
	if err != nil {
		return PostgresState{ContainerName: t.ContainerName, Running: false}
	}
	state, _ := runOut("docker", "inspect", "--format", "{{.State.Running}}", t.ContainerName)
	return PostgresState{
		ContainerName: t.ContainerName,
		Image:         name,
		Running:       state == "true",
	}
}

func (linuxProber) ProbeSchema(t SchemaTarget, pg PostgresTarget) SchemaState {
	if t.MigrationFile == "" {
		return SchemaState{}
	}
	if pg.ContainerName == "" {
		// No container to query means we cannot tell whether the schema is
		// applied — fail safe (report not-applied) rather than guessing.
		return SchemaState{Version: "", Applied: false}
	}
	// Postgres runs *inside the container* (StartPostgres puts it there with
	// -p port:5432 — there is no host socket). So probe via `docker exec`
	// against the container, not a bare `psql` (which would hit the missing
	// host socket /var/run/postgresql/.s.PGSQL.5432).
	//
	// The idempotent schema.sql records its own application in the
	// schema_migrations table (filename, applied_at) via an
	// INSERT ... ON CONFLICT DO NOTHING at the end of the file. A row for
	// 'schema.sql' = already applied. Probe existence of that row; absence =
	// not applied. Version tracking is per-filename (the migration file is
	// the version unit), so Version is the declared target version when applied.
	row, err := runOut("docker", "exec", pg.ContainerName,
		"psql", "-U", envOr("POSTGRES_USER", "postgres"),
		"-d", envOr("POSTGRES_DB", "***REMOVED***"),
		"-tAc", "SELECT 1 FROM schema_migrations WHERE filename='schema.sql' LIMIT 1")
	if err != nil {
		return SchemaState{Version: "", Applied: false}
	}
	applied := strings.TrimSpace(row) == "1"
	return SchemaState{Version: t.Version, Applied: applied}
}

func (linuxProber) ProbeSystemd(t SystemdTarget) SystemdState {
	if t.Unit == "" {
		return SystemdState{}
	}
	installed := true
	if _, err := runOut("systemctl", "cat", t.Unit); err != nil {
		installed = false
	}
	enabled := false
	if installed {
		if out, err := runOut("systemctl", "is-enabled", t.Unit); err == nil && out == "enabled" {
			enabled = true
		}
	}
	return SystemdState{Unit: t.Unit, Installed: installed, Enabled: enabled}
}

func (linuxProber) ProbeEnvFile(t EnvFileTarget) EnvFileState {
	if t.Path == "" {
		return EnvFileState{}
	}
	data, err := os.ReadFile(t.Path)
	if err != nil {
		return EnvFileState{Path: t.Path}
	}
	var present []string
	for _, line := range strings.Split(string(data), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		if i := strings.IndexByte(line, '='); i > 0 {
			present = append(present, strings.TrimSpace(line[:i]))
		}
	}
	return EnvFileState{Path: t.Path, PresentKeys: present}
}

// --- Actor ---

type linuxActor struct {
	timeout time.Duration
}

func newLinuxActor() linuxActor { return linuxActor{timeout: 120 * time.Second} }

func (a linuxActor) StartPostgres(t PostgresTarget) error {
	if t.ContainerName == "" {
		return fmt.Errorf("postgres target has no container_name")
	}
	if t.Image == "" {
		return fmt.Errorf("postgres target has no image")
	}
	// Idempotent guard: if a container of this name already exists, start it;
	// only `docker run` when there is none. This keeps a re-call from
	// colliding with an existing container.
	if _, err := runOut("docker", "inspect", t.ContainerName); err == nil {
		// exists — just ensure it's running.
		return runQuiet("docker", "start", t.ContainerName)
	}
	port := t.Port
	if port == 0 {
		port = 5432
	}
	buildArgs := func(image string) []string {
		return []string{"run", "-d", "--name", t.ContainerName,
			"-e", "POSTGRES_PASSWORD=" + envOr("POSTGRES_PASSWORD", "ua"),
			"-e", "POSTGRES_USER=" + envOr("POSTGRES_USER", "postgres"),
			"-e", "POSTGRES_DB=" + envOr("POSTGRES_DB", "***REMOVED***"),
			"-p", fmt.Sprintf("%d:5432", port),
			"--restart", "unless-stopped",
			image,
		}
	}
	// Primary: run with the declared image. Fallback: a mirror-prefixed image
	// (common China-egress workaround — the spec §5.4 "换镜像源" case).
	mirrorImage := mirrorPrefix() + t.Image
	primary := func() error {
		if err := runQuiet("docker", buildArgs(t.Image)...); err != nil {
			return fmt.Errorf("start postgres container %s (image %s): %w (check port %d is free and docker daemon is running)", t.ContainerName, t.Image, err, port)
		}
		return waitForPostgres(t.ContainerName, 30*time.Second)
	}
	fallback := func() error {
		if mirrorImage == t.Image {
			return fmt.Errorf("no mirror configured")
		}
		if err := runQuiet("docker", buildArgs(mirrorImage)...); err != nil {
			return fmt.Errorf("start postgres container %s via mirror image %s: %w", t.ContainerName, mirrorImage, err)
		}
		return waitForPostgres(t.ContainerName, 30*time.Second)
	}
	return BoundedRetryWithFallback(primary, fallback, DefaultRetryPolicy())
}

// mirrorPrefix returns a registry mirror prefix from env, or empty if unset.
// Operators behind a restricted egress (e.g. Wuying "只进不出") set
// UA_IMAGE_MIRROR=registry.cn-hangzhou.aliyuncs.com/ to route pulls through a
// reachable mirror. Empty = no fallback image.
func mirrorPrefix() string {
	return envOr("UA_IMAGE_MIRROR", "")
}

func (a linuxActor) MigrateSchema(t SchemaTarget, pg PostgresTarget) error {
	if t.MigrationFile == "" {
		return fmt.Errorf("schema target has no migration_file")
	}
	if pg.ContainerName == "" {
		return fmt.Errorf("schema migrate needs a postgres container_name to docker exec into")
	}
	path := t.MigrationFile
	data, err := os.ReadFile(path)
	if err != nil {
		// Allow a repo-relative path resolved from the cwd; if not found, fail
		// with a concrete reason rather than letting psql report a mystery.
		return fmt.Errorf("migration file %s not found: %w", path, err)
	}
	// Postgres runs *inside the container* — there is no host socket and the
	// host filesystem path is not visible inside the container. So pipe the
	// schema file into `docker exec -i <container> psql` (stdin), which runs
	// psql inside the container against the container's own postgres. This is
	// the same model C1 used to manually validate schema idempotency (§4.2).
	//
	// Bounded retry: a transient DB-connect blip (the container was just
	// started by StartPostgres and may still be settling) should self-heal,
	// not fail the whole converge. The schema file itself is idempotent so a
	// successful retry does no damage.
	apply := func() error {
		if err := dockerExecPsql(pg.ContainerName, data); err != nil {
			return fmt.Errorf("apply schema %s via docker exec %s: %w", path, pg.ContainerName, err)
		}
		return nil
	}
	return BoundedRetry(apply, DefaultRetryPolicy())
}

// dockerExecPsql runs psql inside the postgres container, feeding the given
// SQL bytes on stdin (-f - reads stdin). Used for schema migration because
// the host has no direct socket into the containerized postgres.
func dockerExecPsql(container string, sql []byte) error {
	cmd := exec.Command("docker", "exec", "-i", container,
		"psql", "-U", envOr("POSTGRES_USER", "postgres"),
		"-d", envOr("POSTGRES_DB", "***REMOVED***"),
		"-v", "ON_ERROR_STOP=1",
		"-f", "-")
	cmd.Stdin = strings.NewReader(string(sql))
	out, err := cmd.CombinedOutput()
	if err != nil {
		if ee, ok := err.(*exec.ExitError); ok {
			return fmt.Errorf("exit %d: %s", ee.ExitCode(), strings.TrimSpace(string(ee.Stderr)+string(out)))
		}
		return err
	}
	return nil
}

func (a linuxActor) InstallSystemdUnit(t SystemdTarget) error {
	if t.Unit == "" {
		return fmt.Errorf("systemd target has no unit name")
	}
	// The unit file is expected to already exist in deploy/systemd/ (per the
	// existing build blocks). Installing = copying to /etc/systemd/system
	// and reloading. The unit source path is conventionally
	// deploy/systemd/<unit>.
	src := filepath.Join("deploy", "systemd", t.Unit)
	if _, err := os.Stat(src); err != nil {
		return fmt.Errorf("unit source %s not found: %w", src, err)
	}
	dst := filepath.Join("/etc/systemd/system", t.Unit)
	if err := copyFile(src, dst); err != nil {
		return fmt.Errorf("install unit %s: %w", t.Unit, err)
	}
	return runQuiet("systemctl", "daemon-reload")
}

func (a linuxActor) EnableSystemdUnit(unit string) error {
	if err := runQuiet("systemctl", "enable", unit); err != nil {
		return fmt.Errorf("enable unit %s: %w", unit, err)
	}
	return runQuiet("systemctl", "start", unit)
}

func (a linuxActor) WriteEnvFile(t EnvFileTarget, missing []string) error {
	if t.Path == "" {
		return fmt.Errorf("env_file target has no path")
	}
	if err := os.MkdirAll(filepath.Dir(t.Path), 0o755); err != nil {
		return fmt.Errorf("mkdir for %s: %w", t.Path, err)
	}
	// Append only the missing keys with an empty placeholder value + a
	// marker the operator can find. The operator fills real secrets — we never
	// invent them. Re-run safety: check each key is already present first.
	existing := readKeys(t.Path)
	var lines []string
	for _, k := range missing {
		if existing[k] {
			continue
		}
		lines = append(lines, fmt.Sprintf("%s=  # onnode: set by apply, fill me", k))
	}
	if len(lines) == 0 {
		return nil
	}
	f, err := os.OpenFile(t.Path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
	if err != nil {
		return fmt.Errorf("open env file %s: %w", t.Path, err)
	}
	defer f.Close()
	for _, l := range lines {
		if _, err := fmt.Fprintln(f, l); err != nil {
			return fmt.Errorf("write env file %s: %w", t.Path, err)
		}
	}
	return nil
}

// --- small utils ---

func copyFile(src, dst string) error {
	data, err := os.ReadFile(src)
	if err != nil {
		return err
	}
	return os.WriteFile(dst, data, 0o644)
}

func readKeys(path string) map[string]bool {
	out := map[string]bool{}
	data, err := os.ReadFile(path)
	if err != nil {
		return out
	}
	for _, line := range strings.Split(string(data), "\n") {
		line = strings.TrimSpace(line)
		if i := strings.IndexByte(line, '='); i > 0 {
			out[strings.TrimSpace(line[:i])] = true
		}
	}
	return out
}

// waitForPostgres polls `docker exec` + psql readiness until the DB accepts a
// connection or the deadline passes. Bounded — never blocks forever.
func waitForPostgres(container string, limit time.Duration) error {
	deadline := time.Now().Add(limit)
	for time.Now().Before(deadline) {
		if err := runQuiet("docker", "exec", container,
			"pg_isready", "-U", envOr("POSTGRES_USER", "postgres")); err == nil {
			return nil
		}
		time.Sleep(time.Second)
	}
	return fmt.Errorf("postgres container %s did not become ready within %s", container, limit)
}
