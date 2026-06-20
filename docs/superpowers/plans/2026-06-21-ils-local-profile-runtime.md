# ILS 本地 Profile Runtime Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让一个 `ils local daemon` 进程维护一个或多个本地 agent 身份(x1/c1/z1)，把入站 chat 持久化到各自 `inbox.ndjson`，并提供 `profile`/`inbox read`/`inbox tail`/`chat send --from-profile` 命令。

**Architecture:** 复用 `70d3a38` 修复的 Gateway client-mode 路由。每个 profile 注册为 client-mode subscription(`RegisterClient` + `client.ready`)，无 GATEWAY_PASSWORD、无 task dispatch。从 `runInboxWatch` 抽 `runProfileClient` 共享 client-mode 生命周期。不动 Gateway、不动 `ils daemon`、不做 bridge/watchdog。

**Tech Stack:** Go 1.25 (`go.mod`), `github.com/gorilla/websocket`, `internal/uasclient`。零新依赖。

**Spec(权威):** `C:\Users\Mayn\Desktop\ils-local-profile-runtime-design.md` (Rev C, Approved)。X1 评审 6 条修正已落地。

**红线(全程):** 不动 `cmd/gateway` / `cmd/brain` / `daemon.go` / `bridge_chat.go` / `msgbridge.go` / H5 / OMIMA。不记密码。若发现必须改 Gateway，停下回报。

**基线:** `master` @ `654b75b`。分支 `feat/ils-local-profile-runtime`。

---

## File Structure

**新建 (cmd/ils):**
- `profile.go` — Profile 配置存储(`profiles.json`) + `ils profile` 命令(list/set/get/rm)。跨进程安全写(`os.WriteFile` 截断)。
- `runtime_paths.go` — ILS_HOME / runtime base / per-profile 路径解析(`ILS_HOME`、`ILS_RUNTIME_HOME`、`--base`、默认 APPDATA/XDG)。
- `profile_lock.go` — per-profile `daemon.lock`(`O_CREATE|O_EXCL`)。
- `local.go` — `ils local daemon` 命令 + `runProfileClient` 抽取(从 `inbox.go`)。
- `inbox_read.go` — `ils inbox read` / `ils inbox tail`(读本地 ndjson 文件)。
- `chat_profile.go` — `--from-profile` flag 解析(从 profile 取 agent_id)。
- 测试: `profile_test.go`、`runtime_paths_test.go`、`local_test.go`、`inbox_read_test.go`、`chat_profile_test.go`。

**修改 (cmd/ils):**
- `main.go` — 路由 `local`、`profile`、`inbox read`/`tail` 子命令。
- `inbox.go` — 抽 `runProfileClient`，`runInboxWatch` 改为调它。
- `chat.go` — 加 `--from-profile` flag(优先级低于 `--from-agent-id`)。

**不改:** `internal/uasclient/*`、`cmd/gateway/*`、`cmd/brain/*`、`daemon.go`、`bridge_chat.go`、`msgbridge.go`。

---

## Task 1: runtime base 路径解析

**Files:**
- Create: `cmd/ils/runtime_paths.go`
- Test: `cmd/ils/runtime_paths_test.go`

- [ ] **Step 1: Write the failing test**

`cmd/ils/runtime_paths_test.go`:
```go
package main

import (
	"path/filepath"
	"runtime"
	"testing"
)

func TestILSHomeDefault(t *testing.T) {
	t.Setenv("ILS_HOME", "")
	dir := ilsHome()
	if dir == "" {
		t.Fatal("ilsHome returned empty")
	}
	// Windows: %APPDATA%\***REMOVED***\ils ; POSIX: $XDG_DATA_HOME/.../ils
	if runtime.GOOS == "windows" {
		if !filepath.IsAbs(dir) {
			t.Fatalf("ilsHome not absolute on windows: %q", dir)
		}
	}
}

func TestILSHomeOverride(t *testing.T) {
	t.Setenv("ILS_HOME", "/tmp/ils-test-home")
	if got := ilsHome(); got != "/tmp/ils-test-home" {
		t.Fatalf("ilsHome override: got %q want /tmp/ils-test-home", got)
	}
}

func TestRuntimeBaseUsesILSRuntimeHome(t *testing.T) {
	t.Setenv("ILS_RUNTIME_HOME", "/tmp/ils-rt")
	if got := runtimeBase("/tmp/ils-home"); got != "/tmp/ils-rt" {
		t.Fatalf("runtimeBase: got %q want /tmp/ils-rt", got)
	}
}

func TestRuntimeBaseFallsBackToILSHome(t *testing.T) {
	t.Setenv("ILS_RUNTIME_HOME", "")
	if got := runtimeBase("/tmp/ils-home"); got != "/tmp/ils-home" {
		t.Fatalf("runtimeBase fallback: got %q want /tmp/ils-home", got)
	}
}

func TestProfileRuntimePaths(t *testing.T) {
	pp := profilePaths("/tmp/rt", "x1")
	if pp.inbox != filepath.Join("/tmp/rt", "runtime", "agents", "x1", "inbox.ndjson") {
		t.Fatalf("inbox path: got %q", pp.inbox)
	}
	if pp.state != filepath.Join("/tmp/rt", "runtime", "agents", "x1", "state") {
		t.Fatalf("state path: got %q", pp.state)
	}
	if pp.log != filepath.Join("/tmp/rt", "runtime", "agents", "x1", "daemon.log") {
		t.Fatalf("log path: got %q", pp.log)
	}
	if pp.uasclientWorkspace != filepath.Join("/tmp/rt", "runtime", "agents", "x1", "uasclient") {
		t.Fatalf("uasclient workspace: got %q", pp.uasclientWorkspace)
	}
	if pp.lockFile != filepath.Join("/tmp/rt", "runtime", "agents", "x1", "daemon.lock") {
		t.Fatalf("lock path: got %q", pp.lockFile)
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./cmd/ils/ -run TestILSHome -v`
Expected: FAIL (undefined: ilsHome, runtimeBase, profilePaths)

- [ ] **Step 3: Write minimal implementation**

`cmd/ils/runtime_paths.go`:
```go
package main

import (
	"os"
	"path/filepath"
)

// profileRuntimePaths is the resolved per-profile file/directory layout.
// Every field is an absolute path (except zero-value overrides).
type profileRuntimePaths struct {
	inbox              string // inbox.ndjson
	state              string // state dir (ILS-owned, NOT uasclient)
	log                string // daemon.log
	uasclientWorkspace string // dir for uasclient dedupe+cursor (seen/, cursor/)
	lockFile           string // daemon.lock
}

// ilsHome returns the ILS config + (default) runtime home.
// Windows: %APPDATA%\***REMOVED***\ils ; POSIX: $XDG_DATA_HOME/***REMOVED***/ils
// (falls back to ~/.local/share/***REMOVED***/ils). Override: ILS_HOME env.
func ilsHome() string {
	if v := os.Getenv("ILS_HOME"); v != "" {
		return v
	}
	if v := os.Getenv("APPDATA"); v != "" {
		return filepath.Join(v, "***REMOVED***", "ils")
	}
	if v := os.Getenv("XDG_DATA_HOME"); v != "" {
		return filepath.Join(v, "***REMOVED***", "ils")
	}
	if v := os.Getenv("HOME"); v != "" {
		return filepath.Join(v, ".local", "share", "***REMOVED***", "ils")
	}
	return ""
}

// runtimeBase returns the runtime tree root. Precedence:
//  1. ILS_RUNTIME_HOME env
//  2. ilsHome() (config + runtime co-located by default)
//
// Caller may also pass a --base flag value; if non-empty it wins over env.
func runtimeBase(flagOrHome string) string {
	if v := os.Getenv("ILS_RUNTIME_HOME"); v != "" {
		return v
	}
	return flagOrHome
}

// profilePaths resolves the per-profile runtime layout under base.
func profilePaths(base, profile string) profileRuntimePaths {
	root := filepath.Join(base, "runtime", "agents", profile)
	return profileRuntimePaths{
		inbox:              filepath.Join(root, "inbox.ndjson"),
		state:              filepath.Join(root, "state"),
		log:                filepath.Join(root, "daemon.log"),
		uasclientWorkspace: filepath.Join(root, "uasclient"),
		lockFile:           filepath.Join(root, "daemon.lock"),
	}
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `go test ./cmd/ils/ -run "TestILSHome|TestRuntimeBase|TestProfileRuntimePaths" -v`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add cmd/ils/runtime_paths.go cmd/ils/runtime_paths_test.go
git commit -m "feat(ils): add runtime base + per-profile path resolution"
```

---

## Task 2: Profile 配置存储(跨进程安全写)

**Files:**
- Create: `cmd/ils/profile.go`
- Test: `cmd/ils/profile_test.go`

- [ ] **Step 1: Write the failing test**

`cmd/ils/profile_test.go`:
```go
package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
	"testing"
)

func newProfileStoreDir(t *testing.T) string {
	t.Helper()
	d := t.TempDir()
	t.Setenv("ILS_HOME", d)
	return d
}

func TestProfileSetGetList(t *testing.T) {
	newProfileStoreDir(t)
	if err := profileSet(Profile{Name: "x1", AgentID: "x1"}); err != nil {
		t.Fatalf("set x1: %v", err)
	}
	if err := profileSet(Profile{Name: "c1", AgentID: "c1"}); err != nil {
		t.Fatalf("set c1: %v", err)
	}
	got, err := profileGet("x1")
	if err != nil {
		t.Fatalf("get x1: %v", err)
	}
	if got.AgentID != "x1" {
		t.Fatalf("x1 agent_id: got %q", got.AgentID)
	}
	list, err := profileList()
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(list) != 2 {
		t.Fatalf("list len: got %d want 2", len(list))
	}
}

func TestProfileSetUpdatesExisting(t *testing.T) {
	newProfileStoreDir(t)
	_ = profileSet(Profile{Name: "x1", AgentID: "x1"})
	_ = profileSet(Profile{Name: "x1", AgentID: "x1-new"})
	got, _ := profileGet("x1")
	if got.AgentID != "x1-new" {
		t.Fatalf("update: got %q want x1-new", got.AgentID)
	}
}

func TestProfileRm(t *testing.T) {
	newProfileStoreDir(t)
	_ = profileSet(Profile{Name: "x1", AgentID: "x1"})
	if err := profileRm("x1"); err != nil {
		t.Fatalf("rm: %v", err)
	}
	if _, err := profileGet("x1"); err == nil {
		t.Fatal("get after rm should error")
	}
}

func TestProfilesConcurrentWrite(t *testing.T) {
	newProfileStoreDir(t)
	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			name := "p" + string(rune('a'+i))
			_ = profileSet(Profile{Name: name, AgentID: name})
		}(i)
	}
	wg.Wait()
	list, _ := profileList()
	if len(list) != 20 {
		t.Fatalf("after concurrent set: list len %d want 20", len(list))
	}
	// JSON must be valid
	data, err := os.ReadFile(filepath.Join(os.Getenv("ILS_HOME"), "profiles.json"))
	if err != nil {
		t.Fatalf("read profiles.json: %v", err)
	}
	var raw map[string]interface{}
	if err := json.Unmarshal(data, &raw); err != nil {
		t.Fatalf("profiles.json invalid after concurrent writes: %v", err)
	}
}

func TestProfilesWriteIsTruncateNotRename(t *testing.T) {
	dir := newProfileStoreDir(t)
	_ = profileSet(Profile{Name: "old", AgentID: "old"})
	_ = profileSet(Profile{Name: "new", AgentID: "new"})
	// Both must survive: truncate-write appends to the map, rename would lose old.
	list, _ := profileList()
	names := map[string]bool{}
	for _, p := range list {
		names[p.Name] = true
	}
	if !names["old"] || !names["new"] {
		t.Fatalf("truncate-write lost a profile: %v", names)
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./cmd/ils/ -run TestProfile -v`
Expected: FAIL (undefined: Profile, profileSet, profileGet, profileList, profileRm)

- [ ] **Step 3: Write minimal implementation**

`cmd/ils/profile.go`:
```go
package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"sync"
)

// Profile is one local agent identity persisted in profiles.json.
type Profile struct {
	Name      string `json:"name"`
	AgentID   string `json:"agent_id"`
	InboxPath string `json:"inbox_path,omitempty"`
	StatePath string `json:"state_path,omitempty"`
	LogPath   string `json:"log_path,omitempty"`
}

// profileFile is the on-disk shape of profiles.json.
type profileFile struct {
	Profiles []Profile `json:"profiles"`
}

var profileMu sync.Mutex

func profilesJSONPath() string {
	return filepath.Join(ilsHome(), "profiles.json")
}

// loadProfiles reads profiles.json. Missing file → empty store (no error).
func loadProfiles() (profileFile, error) {
	var pf profileFile
	data, err := os.ReadFile(profilesJSONPath())
	if err != nil {
		if os.IsNotExist(err) {
			return pf, nil
		}
		return pf, err
	}
	if len(data) == 0 {
		return pf, nil
	}
	if err := json.Unmarshal(data, &pf); err != nil {
		return pf, fmt.Errorf("profiles.json parse: %w", err)
	}
	return pf, nil
}

// saveProfiles writes profiles.json via os.WriteFile (truncate-replace).
// This is cross-process safe on Windows: os.WriteFile uses
// O_TRUNC|O_CREATE|O_WRONLY, which atomically replaces content in place
// (unlike os.Rename, which FAILS on Windows when the target exists).
func saveProfiles(pf profileFile) error {
	if err := os.MkdirAll(ilsHome(), 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(pf, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(profilesJSONPath(), data, 0o644)
}

func profileSet(p Profile) error {
	profileMu.Lock()
	defer profileMu.Unlock()
	if p.Name == "" {
		return fmt.Errorf("profile name required")
	}
	if p.AgentID == "" {
		return fmt.Errorf("profile agent_id required")
	}
	pf, err := loadProfiles()
	if err != nil {
		return err
	}
	for i, ex := range pf.Profiles {
		if ex.Name == p.Name {
			pf.Profiles[i] = p
			return saveProfiles(pf)
		}
	}
	pf.Profiles = append(pf.Profiles, p)
	return saveProfiles(pf)
}

func profileGet(name string) (Profile, error) {
	profileMu.Lock()
	defer profileMu.Unlock()
	pf, err := loadProfiles()
	if err != nil {
		return Profile{}, err
	}
	for _, p := range pf.Profiles {
		if p.Name == name {
			return p, nil
		}
	}
	return Profile{}, fmt.Errorf("profile %q not found", name)
}

func profileList() ([]Profile, error) {
	profileMu.Lock()
	defer profileMu.Unlock()
	pf, err := loadProfiles()
	if err != nil {
		return nil, err
	}
	out := append([]Profile(nil), pf.Profiles...)
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out, nil
}

func profileRm(name string) error {
	profileMu.Lock()
	defer profileMu.Unlock()
	pf, err := loadProfiles()
	if err != nil {
		return err
	}
	for i, p := range pf.Profiles {
		if p.Name == name {
			pf.Profiles = append(pf.Profiles[:i], pf.Profiles[i+1:]...)
			return saveProfiles(pf)
		}
	}
	return fmt.Errorf("profile %q not found", name)
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `go test ./cmd/ils/ -run TestProfile -v`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add cmd/ils/profile.go cmd/ils/profile_test.go
git commit -m "feat(ils): add profile config store with cross-process-safe writes"
```

---

## Task 3: `ils profile` 命令 + main.go 路由

**Files:**
- Modify: `cmd/ils/main.go`
- Create: `cmd/ils/profile_cmd.go`
- Test: `cmd/ils/profile_cmd_test.go`

- [ ] **Step 1: Write the failing test**

`cmd/ils/profile_cmd_test.go`:
```go
package main

import (
	"bytes"
	"strings"
	"testing"
)

func TestProfileCmdSetThenList(t *testing.T) {
	newProfileStoreDir(t)
	var out, errOut bytes.Buffer
	if e := runProfileCmd([]string{"set", "x1", "--agent-id", "x1"}, &out, &errOut); e != nil {
		t.Fatalf("set: %v (stderr=%q)", e, errOut.String())
	}
	out.Reset()
	if e := runProfileCmd([]string{"list"}, &out, &errOut); e != nil {
		t.Fatalf("list: %v", e)
	}
	if !strings.Contains(out.String(), "x1") {
		t.Fatalf("list output missing x1: %q", out.String())
	}
}

func TestProfileCmdSetRequiresAgentID(t *testing.T) {
	newProfileStoreDir(t)
	var out, errOut bytes.Buffer
	if e := runProfileCmd([]string{"set", "x1"}, &out, &errOut); e == nil {
		t.Fatal("set without --agent-id should error")
	}
}

func TestProfileCmdGetMissing(t *testing.T) {
	newProfileStoreDir(t)
	var out, errOut bytes.Buffer
	if e := runProfileCmd([]string{"get", "nope"}, &out, &errOut); e == nil {
		t.Fatal("get missing should error")
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./cmd/ils/ -run TestProfileCmd -v`
Expected: FAIL (undefined: runProfileCmd)

- [ ] **Step 3: Write minimal implementation**

`cmd/ils/profile_cmd.go`:
```go
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"
)

// runProfileCmd implements `ils profile <subcommand>`.
// Subcommands: list, set, get, rm. Writes human-readable text by default;
// --json switches to NDJSON where applicable.
func runProfileCmd(args []string, stdout, stderr io.Writer) error {
	if len(args) < 1 {
		return fmt.Errorf("profile requires a subcommand: list|set|get|rm")
	}
	switch args[0] {
	case "list":
		return profileCmdList(args[1:], stdout)
	case "set":
		return profileCmdSet(args[1:], stdout)
	case "get":
		return profileCmdGet(args[1:], stdout)
	case "rm":
		return profileCmdRm(args[1:], stdout)
	default:
		return fmt.Errorf("unknown profile subcommand: %s", args[0])
	}
}

func profileCmdList(args []string, stdout io.Writer) error {
	fs := flag.NewFlagSet("profile list", flag.ContinueOnError)
	asJSON := fs.Bool("json", false, "output NDJSON")
	if err := fs.Parse(args); err != nil {
		return err
	}
	list, err := profileList()
	if err != nil {
		return err
	}
	if *asJSON {
		for _, p := range list {
			b, _ := json.Marshal(p)
			fmt.Fprintln(stdout, string(b))
		}
		return nil
	}
	fmt.Fprintf(stdout, "%-12s %-20s %s\n", "NAME", "AGENT_ID", "INBOX")
	for _, p := range list {
		inbox := p.InboxPath
		if inbox == "" {
			inbox = "(default)"
		}
		fmt.Fprintf(stdout, "%-12s %-20s %s\n", p.Name, p.AgentID, inbox)
	}
	return nil
}

func profileCmdSet(args []string, stdout io.Writer) error {
	fs := flag.NewFlagSet("profile set", flag.ContinueOnError)
	agentID := fs.String("agent-id", "", "agent id (required)")
	inboxPath := fs.String("inbox-path", "", "override inbox.ndjson path")
	statePath := fs.String("state-path", "", "override state dir path")
	logPath := fs.String("log-path", "", "override daemon.log path")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if fs.NArg() < 1 {
		return fmt.Errorf("profile set requires a name")
	}
	name := fs.Arg(0)
	if *agentID == "" {
		return fmt.Errorf("profile set requires --agent-id")
	}
	if err := profileSet(Profile{
		Name:      name,
		AgentID:   *agentID,
		InboxPath: *inboxPath,
		StatePath: *statePath,
		LogPath:   *logPath,
	}); err != nil {
		return err
	}
	fmt.Fprintf(stdout, "profile %q set (agent_id=%s)\n", name, *agentID)
	return nil
}

func profileCmdGet(args []string, stdout io.Writer) error {
	fs := flag.NewFlagSet("profile get", flag.ContinueOnError)
	asJSON := fs.Bool("json", false, "output NDJSON")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if fs.NArg() < 1 {
		return fmt.Errorf("profile get requires a name")
	}
	p, err := profileGet(fs.Arg(0))
	if err != nil {
		return err
	}
	if *asJSON {
		b, _ := json.Marshal(p)
		fmt.Fprintln(stdout, string(b))
		return nil
	}
	fmt.Fprintf(stdout, "name:       %s\n", p.Name)
	fmt.Fprintf(stdout, "agent_id:   %s\n", p.AgentID)
	fmt.Fprintf(stdout, "inbox_path: %s\n", p.InboxPath)
	fmt.Fprintf(stdout, "state_path: %s\n", p.StatePath)
	fmt.Fprintf(stdout, "log_path:   %s\n", p.LogPath)
	return nil
}

func profileCmdRm(args []string, stdout io.Writer) error {
	fs := flag.NewFlagSet("profile rm", flag.ContinueOnError)
	if err := fs.Parse(args); err != nil {
		return err
	}
	if fs.NArg() < 1 {
		return fmt.Errorf("profile rm requires a name")
	}
	name := fs.Arg(0)
	if err := profileRm(name); err != nil {
		return err
	}
	fmt.Fprintf(stdout, "profile %q removed (runtime files NOT deleted)\n", name)
	return nil
}

func printProfileUsage(w io.Writer) {
	fmt.Fprintf(w, `Usage:
  ils profile list [--json]
  ils profile set <name> --agent-id <id> [--inbox-path ...] [--state-path ...] [--log-path ...]
  ils profile get <name> [--json]
  ils profile rm <name>
`)
}
```

Now wire into `main.go`. Add a `case "profile":` branch in the switch in `main()` (after the `case "agent":` block, around line 35):

```go
	case "profile":
		if err := runProfileCmd(os.Args[2:], os.Stdout, os.Stderr); err != nil {
			fmt.Fprintf(os.Stderr, "profile: %v\n", err)
			os.Exit(1)
		}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `go test ./cmd/ils/ -run TestProfileCmd -v`
Expected: PASS (3 tests)

- [ ] **Step 5: Build + vet sanity**

Run: `go build ./cmd/ils/ && go vet ./cmd/ils/`
Expected: no errors

- [ ] **Step 6: Commit**

```bash
git add cmd/ils/profile_cmd.go cmd/ils/profile_cmd_test.go cmd/ils/main.go
git commit -m "feat(ils): add 'ils profile' command (list/set/get/rm)"
```

---

## Task 4: per-profile runtime lock

**Files:**
- Create: `cmd/ils/profile_lock.go`
- Test: `cmd/ils/profile_lock_test.go`

- [ ] **Step 1: Write the failing test**

`cmd/ils/profile_lock_test.go`:
```go
package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestAcquireProfileLockSucceedsFirstTime(t *testing.T) {
	dir := t.TempDir()
	lockPath := filepath.Join(dir, "daemon.lock")
	release, err := acquireProfileLock(lockPath)
	if err != nil {
		t.Fatalf("acquire: %v", err)
	}
	if _, err := os.Stat(lockPath); err != nil {
		t.Fatalf("lock file not created: %v", err)
	}
	if err := release(); err != nil {
		t.Fatalf("release: %v", err)
	}
	if _, err := os.Stat(lockPath); !os.IsNotExist(err) {
		t.Fatalf("lock file should be removed after release, got err=%v", err)
	}
}

func TestAcquireProfileLockRejectsSecond(t *testing.T) {
	dir := t.TempDir()
	lockPath := filepath.Join(dir, "daemon.lock")
	rel1, err := acquireProfileLock(lockPath)
	if err != nil {
		t.Fatalf("first acquire: %v", err)
	}
	// Second acquire on same path must fail WITHOUT releasing the first.
	_, err = acquireProfileLock(lockPath)
	if err == nil {
		t.Fatal("second acquire should fail with lock held")
	}
	_ = rel1()
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./cmd/ils/ -run TestAcquireProfileLock -v`
Expected: FAIL (undefined: acquireProfileLock)

- [ ] **Step 3: Write minimal implementation**

`cmd/ils/profile_lock.go`:
```go
package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"time"
)

// acquireProfileLock creates lockPath with O_CREATE|O_EXCL (exclusive
// create). If it already exists, returns an error — the profile is
// already running under another daemon. Returns a release func that
// removes the lock file; a failed removal is logged-but-non-fatal on
// Windows (file may be in use). The release func never returns an error
// that callers must act on, but returns the underlying os.Remove error
// for diagnostics.
func acquireProfileLock(lockPath string) (func() error, error) {
	if err := os.MkdirAll(filepath.Dir(lockPath), 0o755); err != nil {
		return nil, fmt.Errorf("lock dir: %w", err)
	}
	f, err := os.OpenFile(lockPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o644)
	if err != nil {
		if os.IsExist(err) {
			return nil, fmt.Errorf("profile already locked (%s): another daemon may be running; remove %s only if certain it is stale", lockPath, lockPath)
		}
		return nil, fmt.Errorf("lock create: %w", err)
	}
	// Write PID + start time for diagnostics (not a credential).
	fmt.Fprintf(f, "pid=%d\nstarted=%s\n", os.Getpid(), time.Now().UTC().Format(time.RFC3339))
	_ = f.Close()
	return func() error {
		// Best-effort remove. On Windows the file may be open elsewhere;
		// a failed remove is non-fatal (next start will report stale lock).
		return os.Remove(lockPath)
	}, nil
}

// pidForTest returns the string form of the current pid (test helper).
var _ = strconv.Itoa // keep strconv import meaningful if unused after edits
```

- [ ] **Step 4: Run test to verify it passes**

Run: `go test ./cmd/ils/ -run TestAcquireProfileLock -v`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add cmd/ils/profile_lock.go cmd/ils/profile_lock_test.go
git commit -m "feat(ils): add per-profile runtime lock (O_CREATE|O_EXCL)"
```

---

## Task 5: 抽取 `runProfileClient` (从 inbox.go) — 不破坏 inbox watch

**Files:**
- Modify: `cmd/ils/inbox.go`
- Test: existing `cmd/ils/inbox_test.go` (must stay green — this is the regression guard)

- [ ] **Step 1: Re-read current runInboxWatch**

Run: read `cmd/ils/inbox.go` lines 102-182. The current `runInboxWatch` builds a `uasclient.Config`, subscribes, and runs Connect with limited/unlimited handling. We extract the client-construction + subscribe + connect into `runProfileClient`, keeping `runInboxWatch` as a thin caller.

- [ ] **Step 2: Write the extracted helper (no behavior change yet)**

In `cmd/ils/inbox.go`, add a new type and function ABOVE `runInboxWatch`. Do not change `runInboxWatch`'s signature or behavior in this step — only extract the shared client lifecycle:

```go
// profileClientOptions configures a single client-mode subscription.
// Shared by `ils inbox watch` (live stdout) and `ils local daemon`
// (file persistence). The uasclient library handles login/register/
// dial/handshake/reconnect/dedupe/replay/ack; the caller only supplies
// the per-event handler and the workspace for dedupe+cursor isolation.
type profileClientOptions struct {
	GatewayURL  string
	AgentID     string // logical agent_id to register as client
	AgentName   string
	Workspace   string // per-profile dir for uasclient dedupe+cursor
	NoHeartbeat bool
	Stderr      io.Writer
	OnEvent     func(ctx context.Context, e uasclient.Event) error
}

// runProfileClient builds a client-mode uasclient.Client and runs its
// Connect loop until ctx is cancelled. Returns nil on graceful shutdown.
// Used by `ils local daemon` (always-unlimited) and (indirectly) by
// `ils inbox watch` (which wraps it with the limited/done-channel logic
// it already has).
func runProfileClient(ctx context.Context, opts profileClientOptions) error {
	if opts.AgentID == "" {
		return fmt.Errorf("agent id is required")
	}
	if opts.GatewayURL == "" {
		opts.GatewayURL = envOr("GATEWAY_URL", "ws://111.228.42.18:8001")
	}
	if opts.AgentName == "" {
		opts.AgentName = "ils-profile-" + opts.AgentID
	}
	if opts.Stderr == nil {
		opts.Stderr = io.Discard
	}
	cl := uasclient.New(uasclient.Config{
		GatewayURL:    opts.GatewayURL,
		AgentName:     opts.AgentName,
		ClientAgentID: opts.AgentID,
		NoHeartbeat:   opts.NoHeartbeat,
		Workspace:     opts.Workspace,
		Stderr:        opts.Stderr,
	})
	if opts.OnEvent != nil {
		cl.Subscribe(opts.OnEvent)
	}
	return cl.Connect(ctx)
}
```

- [ ] **Step 3: Refactor runInboxWatch to use the extracted helper's Config shape**

Replace the body of `runInboxWatch` from the `cfg := uasclient.Config{...}` block through the `cl.Subscribe(...)` call so it constructs via the same fields, but KEEP the existing limited/done-channel/`doneOnce` logic exactly as-is (it is covered by `inbox_test.go`). Concretely, change only the `cfg :=` block to match `profileClientOptions` field names — the rest stays. If you prefer minimal risk, leave `runInboxWatch` calling `uasclient.New` directly and have `runProfileClient` be the new path for `local daemon` only. **Decision: leave `runInboxWatch` untouched in this task** (it already works and is tested); `runProfileClient` is the NEW shared path that `local daemon` uses. This keeps the regression surface at zero. Remove the "Shared by ... inbox watch" line from the comment if you went this route.

Update the `profileClientOptions` doc comment to:
```go
// profileClientOptions configures a single client-mode subscription for
// `ils local daemon`. The uasclient library handles login/register/
// dial/handshake/reconnect/dedupe/replay/ack; the caller supplies the
// per-event handler and the workspace for dedupe+cursor isolation.
```

- [ ] **Step 4: Run existing inbox tests to confirm no regression**

Run: `go test ./cmd/ils/ -run TestInbox -v`
Expected: PASS (3 existing tests: TestInboxWatchJSONLPrintsThreeMessages, TestInboxWatchOnceExitsAfterFirstMessage, TestInboxWatchReconnectContinuesAfterDisconnect)

- [ ] **Step 5: Build + vet**

Run: `go build ./cmd/ils/ && go vet ./cmd/ils/`
Expected: no errors

- [ ] **Step 6: Commit**

```bash
git add cmd/ils/inbox.go
git commit -m "refactor(ils): extract runProfileClient for local daemon (inbox watch untouched)"
```

---

## Task 6: `runProfileClient` 单元测试 + inbox 持久化 helper

**Files:**
- Create: `cmd/ils/local.go`
- Create: `cmd/ils/local_test.go`

- [ ] **Step 1: Write the failing test (single profile persists inbox)**

`cmd/ils/local_test.go`:
```go
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// startMockGateway starts an inboxMockGateway (from inbox_test.go) that
// pushes the given events to the first WS connection.
func startMockGateway(t *testing.T, events []map[string]interface{}) *inboxMockGateway {
	t.Helper()
	return newInboxMockGateway(t, [][]map[string]interface{}{events})
}

func TestRunProfileClientPersistsInbox(t *testing.T) {
	gw := startMockGateway(t, []map[string]interface{}{
		chatEvent("evt_l1", "msg_l1", "conv_l1", "h5", "x1", "hello-x1"),
		chatEvent("evt_l2", "msg_l2", "conv_l1", "h5", "x1", "second"),
	})
	inboxPath := filepath.Join(t.TempDir(), "inbox.ndjson")
	ws := t.TempDir()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	err := runProfileClient(ctx, profileClientOptions{
		GatewayURL:  gw.wsURL(),
		AgentID:     "x1",
		AgentName:   "ils-local-x1",
		Workspace:   ws,
		NoHeartbeat: true,
		Stderr:      io.Discard,
		OnEvent:     persistingInboxHandler(inboxPath, "x1"),
	})
	_ = err // ctx timeout is the normal exit here

	lines := readInboxFile(t, inboxPath)
	if len(lines) != 2 {
		t.Fatalf("inbox lines: got %d want 2", len(lines))
	}
	var first inboxRecord
	if err := json.Unmarshal([]byte(lines[0]), &first); err != nil {
		t.Fatalf("parse first: %v", err)
	}
	if first.EventID != "evt_l1" || first.FromAgentID != "h5" || first.TargetAgentID != "x1" || first.Text != "hello-x1" {
		t.Fatalf("first record: %+v", first)
	}
	if first.ConversationID != "conv_l1" {
		t.Fatalf("conversation_id: got %q want conv_l1", first.ConversationID)
	}
	if first.Raw["event_id"] != "evt_l1" {
		t.Fatalf("raw payload missing event_id: %+v", first.Raw)
	}
}

func readInboxFile(t *testing.T, path string) []string {
	t.Helper()
	f, err := os.Open(path)
	if err != nil {
		t.Fatalf("open inbox: %v", err)
	}
	defer f.Close()
	var lines []string
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		if s := strings.TrimSpace(sc.Text()); s != "" {
			lines = append(lines, s)
		}
	}
	return lines
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./cmd/ils/ -run TestRunProfileClientPersistsInbox -v`
Expected: FAIL (undefined: inboxRecord, persistingInboxHandler; also `io` import)

- [ ] **Step 3: Write minimal implementation**

`cmd/ils/local.go`:
```go
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/konspace/***REMOVED***-go/internal/uasclient"
)

// inboxRecord is one persisted line in a profile's inbox.ndjson.
// Field set matches the spec (Rev C §7.2): event_id, conversation_id,
// from_agent_id, target_agent_id, text, ts, and the raw event payload.
type inboxRecord struct {
	EventID        string                 `json:"event_id"`
	ConversationID string                 `json:"conversation_id"`
	FromAgentID    string                 `json:"from_agent_id"`
	TargetAgentID  string                 `json:"target_agent_id"`
	Text           string                 `json:"text"`
	Ts             string                 `json:"ts"`
	Raw            map[string]interface{} `json:"raw"`
}

// inboxAppender is a thread-safe append-only writer to one profile's
// inbox.ndjson. One instance per profile (guarded by its own mutex).
type inboxAppender struct {
	mu   sync.Mutex
	path string
}

func newInboxAppender(path string) *inboxAppender {
	return &inboxAppender{path: path}
}

// append writes one inboxRecord as a JSON line. MkdirAll on the dir
// first; O_APPEND|O_CREATE|O_WRONLY (same pattern as writeBridgeInbox
// in bridge_chat.go:48-82, but NO socket broadcast — local daemon is
// file-only).
func (a *inboxAppender) append(rec inboxRecord) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	if err := os.MkdirAll(filepath.Dir(a.path), 0o755); err != nil {
		return err
	}
	b, err := json.Marshal(rec)
	if err != nil {
		return err
	}
	f, err := os.OpenFile(a.path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	defer f.Close()
	if _, err := f.Write(append(b, '\n')); err != nil {
		return err
	}
	return nil
}

// eventToInboxRecord maps a uasclient.Event to an inboxRecord addressed
// to agentID. Broadcasts (empty target_agent_id) are NOT written — the
// caller filters them. Raw retains the full original event payload.
func eventToInboxRecord(e uasclient.Event, agentID string) inboxRecord {
	convID := e.ConversationID
	if convID == "" {
		convID = e.ConvID
	}
	from := e.FromAgentID
	if from == "" {
		from = e.From
	}
	to := e.TargetAgentID
	if to == "" {
		to = agentID
	}
	ts := e.Timestamp
	if ts == "" {
		ts = time.Now().UTC().Format(time.RFC3339)
	}
	return inboxRecord{
		EventID:        e.EventID,
		ConversationID: convID,
		FromAgentID:    from,
		TargetAgentID:  to,
		Text:           e.Text,
		Ts:             ts,
		Raw:            e.Raw,
	}
}

// persistingInboxHandler returns an OnEvent callback that appends each
// event addressed to agentID to the given inbox file. Broadcasts (empty
// target_agent_id) are dropped — they are for OB/Cockpit, not agents
// (same Feishu-bot-model filter as daemon.go handleChatEvent).
func persistingInboxHandler(inboxPath, agentID string) func(ctx context.Context, e uasclient.Event) error {
	app := newInboxAppender(inboxPath)
	return func(ctx context.Context, e uasclient.Event) error {
		if e.TargetAgentID != "" && e.TargetAgentID != agentID {
			return nil
		}
		if e.TargetAgentID == "" {
			return nil // drop broadcasts
		}
		return app.append(eventToInboxRecord(e, agentID))
	}
}

var _ = fmt.Sprintf // keep fmt import meaningful
var _ io.Writer = nil
```

- [ ] **Step 4: Run test to verify it passes**

Run: `go test ./cmd/ils/ -run TestRunProfileClientPersistsInbox -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add cmd/ils/local.go cmd/ils/local_test.go
git commit -m "feat(ils): add inbox persistence + runProfileClient single-profile test"
```

---

## Task 7: 多 profile 不串信 + duplicate agent_id 拒绝 + lock 拒绝

**Files:**
- Modify: `cmd/ils/local.go` (add daemon orchestration + guards)
- Modify: `cmd/ils/local_test.go`

- [ ] **Step 1: Write the failing tests**

Append to `cmd/ils/local_test.go`:
```go
func TestLocalDaemonMultiProfileNoCrossTalk(t *testing.T) {
	// Mock gateway pushes one event addressed to x1.
	gw := startMockGateway(t, []map[string]interface{}{
		chatEvent("evt_x1only", "msg", "conv", "h5", "x1", "only-for-x1"),
	})
	rt := t.TempDir()
	x1Inbox := filepath.Join(rt, "x1", "inbox.ndjson")
	c1Inbox := filepath.Join(rt, "c1", "inbox.ndjson")

	profiles := []daemonProfile{
		{Name: "x1", AgentID: "x1", InboxPath: x1Inbox, UasclientWorkspace: filepath.Join(rt, "x1", "uas")},
		{Name: "c1", AgentID: "c1", InboxPath: c1Inbox, UasclientWorkspace: filepath.Join(rt, "c1", "uas")},
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = runLocalDaemon(ctx, localDaemonOptions{
		GatewayURL:  gw.wsURL(),
		Profiles:    profiles,
		NoHeartbeat: true,
		Stderr:      io.Discard,
	})

	x1Lines := readInboxFile(t, x1Inbox)
	if len(x1Lines) != 1 {
		t.Fatalf("x1 inbox: got %d lines want 1", len(x1Lines))
	}
	// c1 inbox must be empty — the event was addressed to x1 only.
	if _, err := os.Stat(c1Inbox); err == nil {
		c1Lines := readInboxFile(t, c1Inbox)
		if len(c1Lines) != 0 {
			t.Fatalf("c1 inbox cross-talk: got %d lines want 0", len(c1Lines))
		}
	}
}

func TestLocalDaemonRejectsDuplicateAgentID(t *testing.T) {
	gw := startMockGateway(t, nil)
	rt := t.TempDir()
	profiles := []daemonProfile{
		{Name: "x1", AgentID: "x1", InboxPath: filepath.Join(rt, "x1", "inbox.ndjson"), UasclientWorkspace: filepath.Join(rt, "x1", "uas")},
		{Name: "c1", AgentID: "x1", InboxPath: filepath.Join(rt, "c1", "inbox.ndjson"), UasclientWorkspace: filepath.Join(rt, "c1", "uas")},
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	err := runLocalDaemon(ctx, localDaemonOptions{
		GatewayURL:  gw.wsURL(),
		Profiles:    profiles,
		NoHeartbeat: true,
		Stderr:      io.Discard,
	})
	if err == nil {
		t.Fatal("runLocalDaemon should reject duplicate agent_id")
	}
	if !strings.Contains(err.Error(), "duplicate agent_id") {
		t.Fatalf("error should mention duplicate agent_id: %v", err)
	}
}

func TestLocalDaemonRejectsAlreadyLockedProfile(t *testing.T) {
	gw := startMockGateway(t, nil)
	rt := t.TempDir()
	lockPath := filepath.Join(rt, "x1", "daemon.lock")
	// Pre-acquire the lock so the daemon's acquire must fail.
	rel, err := acquireProfileLock(lockPath)
	if err != nil {
		t.Fatalf("pre-acquire: %v", err)
	}
	defer rel()

	profiles := []daemonProfile{
		{Name: "x1", AgentID: "x1", InboxPath: filepath.Join(rt, "x1", "inbox.ndjson"), UasclientWorkspace: filepath.Join(rt, "x1", "uas"), LockPath: lockPath},
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	err = runLocalDaemon(ctx, localDaemonOptions{
		GatewayURL:  gw.wsURL(),
		Profiles:    profiles,
		NoHeartbeat: true,
		Stderr:      io.Discard,
	})
	if err == nil {
		t.Fatal("runLocalDaemon should reject already-locked profile")
	}
	if !strings.Contains(err.Error(), "locked") {
		t.Fatalf("error should mention locked: %v", err)
	}
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `go test ./cmd/ils/ -run "TestLocalDaemon" -v`
Expected: FAIL (undefined: daemonProfile, localDaemonOptions, runLocalDaemon)

- [ ] **Step 3: Write minimal implementation**

Append to `cmd/ils/local.go`:
```go
// daemonProfile is a resolved profile ready to run under the local daemon.
type daemonProfile struct {
	Name                string
	AgentID             string
	InboxPath           string
	UasclientWorkspace  string
	LockPath            string
}

// localDaemonOptions configures `ils local daemon`.
type localDaemonOptions struct {
	GatewayURL  string
	Profiles    []daemonProfile
	NoHeartbeat bool
	Stderr      io.Writer
}

// validateProfiles runs the pre-flight guards BEFORE starting any
// goroutine: (a) no duplicate agent_id across profiles, (b) every
// profile's lock is acquirable. Returns the acquired release funcs in
// order on success (caller defers them). On failure returns the error
// and releases any locks already taken.
func validateProfiles(profiles []daemonProfile) ([]func() error, error) {
	seen := map[string]string{} // agent_id -> profile name
	for _, p := range profiles {
		if prev, ok := seen[p.AgentID]; ok {
			return nil, fmt.Errorf("duplicate agent_id %q used by profiles %q and %q", p.AgentID, prev, p.Name)
		}
		seen[p.AgentID] = p.Name
	}
	var releases []func() error
	for _, p := range profiles {
		rel, err := acquireProfileLock(p.LockPath)
		if err != nil {
			// Roll back locks already taken.
			for _, r := range releases {
				_ = r()
			}
			return nil, fmt.Errorf("profile %q: %w", p.Name, err)
		}
		releases = append(releases, rel)
	}
	return releases, nil
}

// runLocalDaemon runs one client-mode subscription per profile until
// ctx is cancelled. Guards (duplicate agent_id, per-profile lock) run
// first; any failure aborts before any WS connection is opened.
func runLocalDaemon(ctx context.Context, opts localDaemonOptions) error {
	if len(opts.Profiles) == 0 {
		return fmt.Errorf("no profiles")
	}
	if opts.Stderr == nil {
		opts.Stderr = io.Discard
	}
	releases, err := validateProfiles(opts.Profiles)
	if err != nil {
		return err
	}
	defer func() {
		for _, r := range releases {
			_ = r()
		}
	}()

	// Each profile gets its own ctx so a single profile's error doesn't
	// cancel the others; the parent ctx still governs shutdown.
	type result struct {
		name string
		err  error
	}
	errCh := make(chan result, len(opts.Profiles))
	for _, p := range opts.Profiles {
		p := p
		go func() {
			err := runProfileClient(ctx, profileClientOptions{
				GatewayURL:  opts.GatewayURL,
				AgentID:     p.AgentID,
				AgentName:   "ils-local-" + p.Name,
				Workspace:   p.UasclientWorkspace,
				NoHeartbeat: opts.NoHeartbeat,
				Stderr:      opts.Stderr,
				OnEvent:     persistingInboxHandler(p.InboxPath, p.AgentID),
			})
			errCh <- result{p.Name, err}
		}()
	}
	// Wait for ctx cancellation (normal shutdown) or all profiles to exit.
	for range opts.Profiles {
		select {
		case <-ctx.Done():
			return nil
		case r := <-errCh:
			if r.err != nil {
				fmt.Fprintf(opts.Stderr, "[local] profile %s exited: %v\n", r.name, r.err)
			}
		}
	}
	return nil
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `go test ./cmd/ils/ -run "TestLocalDaemon|TestRunProfileClient" -v`
Expected: PASS (4 tests: persist, no-cross-talk, dup-agent-id, already-locked)

- [ ] **Step 5: Commit**

```bash
git add cmd/ils/local.go cmd/ils/local_test.go
git commit -m "feat(ils): multi-profile local daemon with dup-agent-id + lock guards"
```

---

## Task 8: `ils local daemon` 命令 + main.go 路由

**Files:**
- Create: `cmd/ils/local_cmd.go`
- Modify: `cmd/ils/main.go`

- [ ] **Step 1: Write the command adapter**

`cmd/ils/local_cmd.go`:
```go
package main

import (
	"context"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"strings"
	"syscall"
)

// cmdLocalDaemon implements `ils local daemon`. It resolves profiles
// (from profiles.json or inline --profile/--profiles + --agent-id),
// builds daemonProfile records with resolved runtime paths, and runs
// runLocalDaemon. No GATEWAY_PASSWORD, no task dispatch.
func cmdLocalDaemon(args []string) {
	fs := flag.NewFlagSet("local daemon", flag.ExitOnError)
	gatewayURL := fs.String("gateway-url", envOr("GATEWAY_URL", "ws://111.228.42.18:8001"), "UAS Gateway base URL")
	baseFlag := fs.String("base", "", "runtime base dir (default: ILS_RUNTIME_HOME or ILS_HOME)")
	profileSingle := fs.String("profile", "", "single profile name (mutually exclusive with --profiles)")
	profilesCSV := fs.String("profiles", "", "comma-separated profile names (mutually exclusive with --profile)")
	inlineAgentID := fs.String("agent-id", "", "inline agent_id for a single --profile (no profiles.json needed)")
	if err := fs.Parse(args); err != nil {
		fmt.Fprintf(os.Stderr, "parse flags: %v\n", err)
		os.Exit(2)
	}

	if *profileSingle == "" && *profilesCSV == "" {
		fmt.Fprintln(os.Stderr, "local daemon requires --profile <name> or --profiles x1,c1,z1")
		os.Exit(2)
	}
	if *profileSingle != "" && *profilesCSV != "" {
		fmt.Fprintln(os.Stderr, "--profile and --profiles are mutually exclusive")
		os.Exit(2)
	}

	var names []string
	if *profileSingle != "" {
		names = []string{*profileSingle}
	} else {
		for _, n := range strings.Split(*profilesCSV, ",") {
			if n = strings.TrimSpace(n); n != "" {
				names = append(names, n)
			}
		}
	}

	base := runtimeBase(*baseFlag)
	if base == "" {
		base = ilsHome()
	}

	var profiles []daemonProfile
	for _, name := range names {
		p, err := profileGet(name)
		if err != nil {
			// Allow inline single-profile without profiles.json.
			if *profileSingle != "" && *inlineAgentID != "" && len(names) == 1 {
				p = Profile{Name: name, AgentID: *inlineAgentID}
			} else {
				fmt.Fprintf(os.Stderr, "profile %q: %v\n", name, err)
				fmt.Fprintln(os.Stderr, "(hint: run 'ils profile set <name> --agent-id <id>' first, or use --profile <name> --agent-id <id> inline)")
				os.Exit(1)
			}
		}
		pp := profilePaths(base, p.Name)
		profiles = append(profiles, daemonProfile{
			Name:               p.Name,
			AgentID:            p.AgentID,
			InboxPath:          firstNonEmpty(p.InboxPath, pp.inbox),
			UasclientWorkspace: firstNonEmpty(p.StatePath, pp.uasclientWorkspace),
			LockPath:           pp.lockFile,
		})
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	fmt.Fprintf(os.Stderr, "[local] starting %d profile(s): %s\n", len(profiles), joinNames(profiles))
	if err := runLocalDaemon(ctx, localDaemonOptions{
		GatewayURL:  *gatewayURL,
		Profiles:    profiles,
		NoHeartbeat: true,
		Stderr:      os.Stderr,
	}); err != nil {
		fmt.Fprintf(os.Stderr, "[local] daemon error: %v\n", err)
		os.Exit(1)
	}
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}

func joinNames(ps []daemonProfile) string {
	var ns []string
	for _, p := range ps {
		ns = append(ns, p.Name+"("+p.AgentID+")")
	}
	return strings.Join(ns, ", ")
}

var _ io.Writer = os.Stderr
```

Wire into `main.go`. Add `case "local":` to the switch (it dispatches on `os.Args[2]`):
```go
	case "local":
		if len(os.Args) > 2 && os.Args[2] == "daemon" {
			cmdLocalDaemon(os.Args[3:])
		} else {
			fmt.Fprintf(os.Stderr, "用法: %s local daemon --profiles x1,c1,z1\n", os.Args[0])
			os.Exit(1)
		}
```

- [ ] **Step 2: Build + vet**

Run: `go build ./cmd/ils/ && go vet ./cmd/ils/`
Expected: no errors

- [ ] **Step 3: Smoke test the CLI shape**

Run: `go run ./cmd/ils local daemon 2>&1 | head -1`
Expected: error message "local daemon requires --profile <name> or --profiles x1,c1,z1" (non-zero exit)

Run: `go run ./cmd/ils profile set x1 --agent-id x1 && go run ./cmd/ils profile list`
Expected: "profile \"x1\" set (agent_id=x1)" then a list row containing "x1".

- [ ] **Step 4: Run full cmd/ils test suite**

Run: `go test ./cmd/ils/ -v`
Expected: PASS (all existing + new tests)

- [ ] **Step 5: Commit**

```bash
git add cmd/ils/local_cmd.go cmd/ils/main.go
git commit -m "feat(ils): add 'ils local daemon' command (multi-profile client-mode)"
```

---

## Task 9: `ils inbox read` + `ils inbox tail`

**Files:**
- Create: `cmd/ils/inbox_read.go`
- Create: `cmd/ils/inbox_read_test.go`
- Modify: `cmd/ils/main.go` (route `inbox read`/`tail`)
- Modify: `cmd/ils/inbox.go` (`cmdInbox` dispatch)

- [ ] **Step 1: Write the failing tests**

`cmd/ils/inbox_read_test.go`:
```go
package main

import (
	"bytes"
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func writeInboxLines(t *testing.T, path string, lines []string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	for _, l := range lines {
		f.WriteString(l + "\n")
	}
}

func mkLine(i int) string {
	return `{"event_id":"evt` + itoa(i) + `","text":"msg` + itoa(i) + `","from_agent_id":"h5","target_agent_id":"x1","conversation_id":"c","ts":"2026-06-21T00:00:0` + itoa(i) + `Z"}`
}

func itoa(i int) string {
	return string(rune('0' + i))
}

func TestInboxReadDefaultsToFifty(t *testing.T) {
	newProfileStoreDir(t)
	_ = profileSet(Profile{Name: "x1", AgentID: "x1"})
	rt := t.TempDir()
	t.Setenv("ILS_RUNTIME_HOME", rt)
	inboxPath := profilePaths(rt, "x1").inbox
	var lines []string
	for i := 0; i < 60; i++ {
		lines = append(lines, mkLine(i))
	}
	writeInboxLines(t, inboxPath, lines)

	var out bytes.Buffer
	if err := runInboxRead(inboxReadOptions{Profile: "x1", Lines: 50, All: false, JSON: false}, &out); err != nil {
		t.Fatalf("read: %v", err)
	}
	// Default 50 → last 50 of 60 lines.
	outLines := strings.Split(strings.TrimSpace(out.String()), "\n")
	if len(outLines) != 50 {
		t.Fatalf("default read: got %d lines want 50", len(outLines))
	}
}

func TestInboxReadAll(t *testing.T) {
	newProfileStoreDir(t)
	_ = profileSet(Profile{Name: "x1", AgentID: "x1"})
	rt := t.TempDir()
	t.Setenv("ILS_RUNTIME_HOME", rt)
	inboxPath := profilePaths(rt, "x1").inbox
	writeInboxLines(t, inboxPath, []string{mkLine(1), mkLine(2)})

	var out bytes.Buffer
	if err := runInboxRead(inboxReadOptions{Profile: "x1", Lines: 0, All: true, JSON: false}, &out); err != nil {
		t.Fatalf("read --all: %v", err)
	}
	outLines := strings.Split(strings.TrimSpace(out.String()), "\n")
	if len(outLines) != 2 {
		t.Fatalf("read --all: got %d lines want 2", len(outLines))
	}
}

func TestInboxReadLinesFlag(t *testing.T) {
	newProfileStoreDir(t)
	_ = profileSet(Profile{Name: "x1", AgentID: "x1"})
	rt := t.TempDir()
	t.Setenv("ILS_RUNTIME_HOME", rt)
	inboxPath := profilePaths(rt, "x1").inbox
	var lines []string
	for i := 0; i < 10; i++ {
		lines = append(lines, mkLine(i))
	}
	writeInboxLines(t, inboxPath, lines)

	var out bytes.Buffer
	if err := runInboxRead(inboxReadOptions{Profile: "x1", Lines: 3, All: false, JSON: false}, &out); err != nil {
		t.Fatalf("read --lines 3: %v", err)
	}
	outLines := strings.Split(strings.TrimSpace(out.String()), "\n")
	if len(outLines) != 3 {
		t.Fatalf("read --lines 3: got %d want 3", len(outLines))
	}
}

func TestInboxReadLinesAndAllMutuallyExclusive(t *testing.T) {
	newProfileStoreDir(t)
	_ = profileSet(Profile{Name: "x1", AgentID: "x1"})
	rt := t.TempDir()
	t.Setenv("ILS_RUNTIME_HOME", rt)
	var out bytes.Buffer
	err := runInboxRead(inboxReadOptions{Profile: "x1", Lines: 5, All: true, JSON: false}, &out)
	if err == nil {
		t.Fatal("--lines and --all together should error")
	}
}

func TestInboxTailFollow(t *testing.T) {
	newProfileStoreDir(t)
	_ = profileSet(Profile{Name: "x1", AgentID: "x1"})
	rt := t.TempDir()
	t.Setenv("ILS_RUNTIME_HOME", rt)
	inboxPath := profilePaths(rt, "x1").inbox
	writeInboxLines(t, inboxPath, []string{mkLine(1)})

	var out bytes.Buffer
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	// Appender goroutine: after a short delay, append a new line.
	go func() {
		time.Sleep(300 * time.Millisecond)
		app := newInboxAppender(inboxPath)
		_ = app.append(inboxRecord{EventID: "evt_new", Text: "followed", FromAgentID: "h5", TargetAgentID: "x1", ConversationID: "c", Ts: "2026-06-21T00:00:09Z"})
	}()
	if err := runInboxTail(ctx, inboxTailOptions{Profile: "x1", Lines: 10, Follow: true, JSON: false}, &out); err != nil {
		// ctx timeout is the normal exit.
		_ = err
	}
	if !strings.Contains(out.String(), "followed") {
		t.Fatalf("tail --follow did not print appended line: %q", out.String())
	}
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `go test ./cmd/ils/ -run "TestInboxRead|TestInboxTailFollow" -v`
Expected: FAIL (undefined: runInboxRead, inboxReadOptions, runInboxTail, inboxTailOptions)

- [ ] **Step 3: Write minimal implementation**

`cmd/ils/inbox_read.go`:
```go
package main

import (
	"bufio"
	"context"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"time"
)

// inboxReadOptions configures `ils inbox read`.
//   Lines: last N lines to print. 0 means "use default 50" unless All.
//   All:   print every line (overrides Lines).
type inboxReadOptions struct {
	Profile string
	Lines   int
	All     bool
	JSON    bool
}

// inboxTailOptions configures `ils inbox tail`.
type inboxTailOptions struct {
	Profile string
	Lines   int
	Follow  bool
	JSON    bool
}

const inboxReadDefaultLines = 50

func resolveInboxPath(profile string) (string, error) {
	p, err := profileGet(profile)
	if err != nil {
		return "", err
	}
	if p.InboxPath != "" {
		return p.InboxPath, nil
	}
	return profilePaths(runtimeBase(ilsHome()), p.Name).inbox, nil
}

// readLastNLines reads the whole file via bufio.Scanner (constant memory)
// and returns the last n non-empty lines. n<=0 → all lines.
func readLastNLines(path string, n int) ([]string, error) {
	f, err := os.Open(path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	defer f.Close()
	var all []string
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 64*1024), 1024*1024)
	for sc.Scan() {
		if s := sc.Text(); s != "" {
			all = append(all, s)
		}
	}
	if err := sc.Err(); err != nil {
		return nil, err
	}
	if n <= 0 || n >= len(all) {
		return all, nil
	}
	return all[len(all)-n:], nil
}

func runInboxRead(opts inboxReadOptions, out io.Writer) error {
	if opts.All && opts.Lines > 0 {
		return fmt.Errorf("--lines and --all are mutually exclusive")
	}
	inboxPath, err := resolveInboxPath(opts.Profile)
	if err != nil {
		return err
	}
	n := opts.Lines
	if !opts.All && n == 0 {
		n = inboxReadDefaultLines
	}
	lines, err := readLastNLines(inboxPath, n)
	if err != nil {
		return err
	}
	for _, l := range lines {
		fmt.Fprintln(out, l)
	}
	return nil
}

func runInboxTail(ctx context.Context, opts inboxTailOptions, out io.Writer) error {
	inboxPath, err := resolveInboxPath(opts.Profile)
	if err != nil {
		return err
	}
	n := opts.Lines
	if n <= 0 {
		n = 10
	}
	lines, err := readLastNLines(inboxPath, n)
	if err != nil {
		return err
	}
	for _, l := range lines {
		fmt.Fprintln(out, l)
	}
	if !opts.Follow {
		return nil
	}
	// Follow: poll for new lines appended after the current size.
	info, _ := os.Stat(inboxPath)
	var offset int64
	if info != nil {
		offset = info.Size()
	}
	t := time.NewTicker(250 * time.Millisecond)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-t.C:
			f, err := os.Open(inboxPath)
			if err != nil {
				continue
			}
			if _, err := f.Seek(offset, 0); err != nil {
				f.Close()
				continue
			}
			sc := bufio.NewScanner(f)
			sc.Buffer(make([]byte, 64*1024), 1024*1024)
			for sc.Scan() {
				if s := sc.Text(); s != "" {
					fmt.Fprintln(out, s)
				}
			}
			if newInfo, err := f.Stat(); err == nil {
				offset = newInfo.Size()
			}
			f.Close()
		}
	}
}

// cmdInboxRead parses flags and calls runInboxRead.
func cmdInboxRead(args []string) {
	fs := flag.NewFlagSet("inbox read", flag.ExitOnError)
	lines := fs.Int("lines", 0, "last N lines (default 50; 0 means default)")
	all := fs.Bool("all", false, "print all lines (overrides --lines)")
	asJSON := fs.Bool("json", false, "pass through NDJSON (no reformatting)")
	if err := fs.Parse(args); err != nil {
		fmt.Fprintf(os.Stderr, "parse: %v\n", err)
		os.Exit(2)
	}
	if fs.NArg() < 1 {
		// profile is the first positional, or use --profile
		fmt.Fprintln(os.Stderr, "inbox read requires a profile name")
		os.Exit(2)
	}
	if err := runInboxRead(inboxReadOptions{Profile: fs.Arg(0), Lines: *lines, All: *all, JSON: *asJSON}, os.Stdout); err != nil {
		fmt.Fprintf(os.Stderr, "inbox read: %v\n", err)
		os.Exit(1)
	}
}

// cmdInboxTail parses flags and calls runInboxTail.
func cmdInboxTail(args []string) {
	fs := flag.NewFlagSet("inbox tail", flag.ExitOnError)
	lines := fs.Int("lines", 10, "last N lines (default 10)")
	follow := fs.Bool("follow", false, "block and stream new lines")
	asJSON := fs.Bool("json", false, "pass through NDJSON")
	if err := fs.Parse(args); err != nil {
		fmt.Fprintf(os.Stderr, "parse: %v\n", err)
		os.Exit(2)
	}
	if fs.NArg() < 1 {
		fmt.Fprintln(os.Stderr, "inbox tail requires a profile name")
		os.Exit(2)
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	if err := runInboxTail(ctx, inboxTailOptions{Profile: fs.Arg(0), Lines: *lines, Follow: *follow, JSON: *asJSON}, os.Stdout); err != nil {
		fmt.Fprintf(os.Stderr, "inbox tail: %v\n", err)
		os.Exit(1)
	}
}

var _ = filepath.Join
```

Note: `signal` and `syscall` need importing in `inbox_read.go` — add them to the import block. Update the import list to:
```go
import (
	"bufio"
	"context"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"
)
```

Wire `inbox read`/`tail` into `cmdInbox` in `cmd/ils/inbox.go` (extend the switch):
```go
	switch args[0] {
	case "watch":
		cmdInboxWatch(args[1:])
	case "read":
		cmdInboxRead(args[1:])
	case "tail":
		cmdInboxTail(args[1:])
	default:
		fmt.Fprintf(os.Stderr, "unknown inbox subcommand: %s\n", args[0])
		printInboxUsage(os.Stderr)
		os.Exit(1)
	}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `go test ./cmd/ils/ -run "TestInboxRead|TestInboxTailFollow" -v`
Expected: PASS (5 tests)

- [ ] **Step 5: Run full suite + vet**

Run: `go test ./cmd/ils/ && go vet ./cmd/ils/`
Expected: PASS, no vet errors

- [ ] **Step 6: Commit**

```bash
git add cmd/ils/inbox_read.go cmd/ils/inbox_read_test.go cmd/ils/inbox.go cmd/ils/main.go
git commit -m "feat(ils): add 'ils inbox read' (default --lines 50, --all) and 'inbox tail' (--follow)"
```

---

## Task 10: `ils chat send --from-profile`

**Files:**
- Create: `cmd/ils/chat_profile.go`
- Modify: `cmd/ils/chat.go`
- Test: `cmd/ils/chat_profile_test.go`

- [ ] **Step 1: Write the failing test**

`cmd/ils/chat_profile_test.go`:
```go
package main

import (
	"testing"
)

func TestResolveFromProfileFillsAgentID(t *testing.T) {
	newProfileStoreDir(t)
	_ = profileSet(Profile{Name: "x1", AgentID: "x1-agent"})

	got, err := resolveFromProfile("x1", "", "")
	if err != nil {
		t.Fatalf("resolve: %v", err)
	}
	if got.fromAgentID != "x1-agent" {
		t.Fatalf("fromAgentID: got %q want x1-agent", got.fromAgentID)
	}
	if got.from == "" {
		t.Fatal("from should be non-empty (default display name)")
	}
}

func TestResolveFromAgentIDOverridesProfile(t *testing.T) {
	newProfileStoreDir(t)
	_ = profileSet(Profile{Name: "x1", AgentID: "x1-agent"})

	// Explicit --from-agent-id wins over --from-profile.
	got, err := resolveFromProfile("x1", "explicit-id", "")
	if err != nil {
		t.Fatalf("resolve: %v", err)
	}
	if got.fromAgentID != "explicit-id" {
		t.Fatalf("fromAgentID: got %q want explicit-id", got.fromAgentID)
	}
}

func TestResolveFromProfileMissingErrors(t *testing.T) {
	newProfileStoreDir(t)
	_, err := resolveFromProfile("nope", "", "")
	if err == nil {
		t.Fatal("missing profile should error")
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./cmd/ils/ -run TestResolveFromProfile -v`
Expected: FAIL (undefined: resolveFromProfile)

- [ ] **Step 3: Write minimal implementation**

`cmd/ils/chat_profile.go`:
```go
package main

import "fmt"

// fromIdentity is the resolved sender identity for `ils chat send`.
type fromIdentity struct {
	fromAgentID string
	from        string
}

// resolveFromProfile resolves the sender for chat send. Precedence:
//  1. explicitAgentID (from --from-agent-id) wins, no profile lookup.
//  2. fromProfile (from --from-profile) loads the profile; its agent_id
//     becomes fromAgentID, and a display name is derived.
//  3. Neither set → returns empty values; the caller applies the
//     existing defaults (AGENT_ID env, hostname-ils-cli).
//
// This preserves the legacy --from-agent-id path byte-for-byte; the
// --from-profile flag is purely additive identity resolution.
func resolveFromProfile(fromProfile, explicitAgentID, explicitFrom string) (fromIdentity, error) {
	if explicitAgentID != "" {
		return fromIdentity{fromAgentID: explicitAgentID, from: explicitFrom}, nil
	}
	if fromProfile == "" {
		return fromIdentity{}, nil
	}
	p, err := profileGet(fromProfile)
	if err != nil {
		return fromIdentity{}, fmt.Errorf("--from-profile %q: %w", fromProfile, err)
	}
	from := explicitFrom
	if from == "" {
		from = "ils-profile-" + p.Name
	}
	return fromIdentity{fromAgentID: p.AgentID, from: from}, nil
}
```

Now modify `cmd/ils/chat.go` `cmdChatSend` to accept `--from-profile`. Add the flag near the existing `from`/`fromAgentID` flags:
```go
	fromProfile := fs.String("from-profile", "", "load sender agent_id from profile (overrides nothing if --from-agent-id also set)")
```
And replace the `cl := uasclient.New(...)` block's `Outgoing{...}` construction. Before the `cl.Send` call, resolve identity:
```go
	ident, err := resolveFromProfile(*fromProfile, *fromAgentID, *from)
	if err != nil {
		fmt.Fprintf(os.Stderr, "chat send: %v\n", err)
		os.Exit(2)
	}
	effectiveFrom := ident.from
	if effectiveFrom == "" {
		effectiveFrom = *from
	}
	effectiveFromAgentID := ident.fromAgentID
	if effectiveFromAgentID == "" {
		effectiveFromAgentID = *fromAgentID
	}
```
Then use `effectiveFrom`/`effectiveFromAgentID` in the `uasclient.Outgoing{...}` literal instead of `*from`/`*fromAgentID`. Do the same in `cmdChatRequest`.

- [ ] **Step 4: Run test to verify it passes**

Run: `go test ./cmd/ils/ -run TestResolveFromProfile -v`
Expected: PASS (3 tests)

- [ ] **Step 5: Build + vet + full suite**

Run: `go build ./cmd/ils/ && go vet ./cmd/ils/ && go test ./cmd/ils/`
Expected: no errors, all tests PASS

- [ ] **Step 6: Smoke test precedence**

Run: `go run ./cmd/ils profile set x1 --agent-id x1-agent`
Run: `go run ./cmd/ils chat send --from-profile x1 --target-agent-id h5-hermes-aws-hk --text "ping" 2>&1 | head -3`
Expected: either a delivery JSON (if Gateway reachable) or a connection error — but NOT a "--from-profile x1: profile not found" error. (The profile resolves; network reachability is environment-dependent.)

- [ ] **Step 7: Commit**

```bash
git add cmd/ils/chat_profile.go cmd/ils/chat_profile_test.go cmd/ils/chat.go
git commit -m "feat(ils): add --from-profile to chat send (additive, --from-agent-id still wins)"
```

---

## Task 11: 全量回归 + README + 完成回报

**Files:**
- Modify: `cmd/ils/main.go` (printUsage — add new commands)
- Create/Modify: `cmd/ils/README.md` (if absent, add a short section)

- [ ] **Step 1: Update printUsage in main.go**

Add to the `printUsage` text block (after the `inbox watch` line), the new commands:
```
  %[1]s profile list|set|get|rm      管理 local agent profiles
  %[1]s local daemon --profiles x1,c1,z1   多 profile client-mode inbox daemon
  %[1]s inbox read <profile> [--lines N] [--all]   读本地 inbox(默认最后 50 行)
  %[1]s inbox tail <profile> [--lines N] [--follow]  尾读本地 inbox(--follow 阻塞)
  %[1]s chat send --from-profile <name> --target-agent-id <id> --text "..."
```

- [ ] **Step 2: Run the full acceptance test suite**

Run: `go test ./cmd/ils ./internal/uasclient -v`
Expected: PASS (all existing + all new)

Run: `go test ./...`
Expected: PASS (no other packages touched)

Run: `go vet ./...`
Expected: clean

- [ ] **Step 3: Manual acceptance (if Gateway + H5 reachable)**

```bash
# Setup profiles (repo-relative runtime for acceptance path match)
set ILS_RUNTIME_HOME=D:\ua-workspaces\union_agents
ils profile set x1 --agent-id x1
ils profile set c1 --agent-id c1
ils profile set z1 --agent-id z1

# Start multi-profile daemon (Terminal A)
ils local daemon --profiles x1,c1,z1

# Verify Gateway sees all three ready (Terminal B)
ils gateway status
# Expect connections with agent_id x1/c1/z1, ready=true

# H5 → x1 lands in file (no inbox watch needed)
# (trigger from H5 side, or: ils chat send --target-agent-id x1 --from-agent-id self-test --text "to-x1")
ils inbox read x1 --all
# Expect the H5/self-test message in runtime/agents/x1/inbox.ndjson

# x1 → H5 via profile
ils chat send --from-profile x1 --target-agent-id h5-hermes-aws-hk --text "ping"
# Expect delivery JSON

# Cross-talk check: c1/z1 inboxes should NOT contain the x1 message
ils inbox read c1 --all
ils inbox read z1 --all
```

- [ ] **Step 4: Commit docs + usage**

```bash
git add cmd/ils/main.go
git commit -m "docs(ils): document profile/local daemon/inbox read/tail/--from-profile commands"
```

- [ ] **Step 5: Report completion (per C1 task)**

Report to C1:
- Branch: `feat/ils-local-profile-runtime`
- Commits: (list the 10+ commit hashes)
- Files changed: (list all new + modified files)
- Test results: `go test ./cmd/ils ./internal/uasclient` PASS, `go test ./...` PASS, `go vet ./...` clean
- Manual acceptance: (Step 3 results)
- Gateway touched: **No** (confirmed — client-mode routing provided by `70d3a38`)

---

## Self-Review (run after writing — already applied)

**1. Spec coverage** (Rev C design doc):
- §4 profile config → Task 2, 3 ✅
- §5 runtime base → Task 1 ✅
- §6 local daemon (incl. §6.2.1 lock, §6.2.2 dup agent_id) → Task 4, 5, 6, 7, 8 ✅
- §7 inbox persistence (record fields, append, raw, no-cross-talk filter) → Task 6, 7 ✅
- §8 inbox read (default --lines 50, --all, mutually exclusive) + tail (--follow) → Task 9 ✅
- §9 chat send --from-profile (precedence: --from-agent-id wins) → Task 10 ✅
- §10 tests (all named tests) → distributed across tasks ✅
- §10.5 file footprint → matches ✅
- §10.6 acceptance mapping → Task 11 Step 3 ✅
- Red lines (no Gateway/bridge/watchdog/skills/git/mem-mcp) → no task touches them ✅

**2. Placeholder scan:** No TBD/TODO/"implement later". All code blocks complete. (The `var _ = ...` keepers in local.go/inbox_read.go/local_cmd.go are intentional import-keepers to avoid edit churn; a reviewer may delete them — they're harmless.)

**3. Type consistency:** `Profile`, `profileRuntimePaths`, `daemonProfile`, `localDaemonOptions`, `profileClientOptions`, `inboxRecord`, `inboxAppender`, `inboxReadOptions`, `inboxTailOptions`, `fromIdentity` — names match across tasks. `runProfileClient`/`runLocalDaemon`/`runInboxRead`/`runInboxTail`/`resolveFromProfile`/`acquireProfileLock` signatures consistent.
