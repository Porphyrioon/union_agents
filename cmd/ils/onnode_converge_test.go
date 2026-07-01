package main

import (
	"fmt"
	"reflect"
	"strings"
	"testing"
)

// TestConvergeNoOpWhenAlreadyAtTarget is the idempotency guarantee from
// handoff step 3: "对同一目标态描述跑两次，第二次不应产生任何副作用".
// A converge pass against a node already matching the target must invoke
// zero mutating actions and report every item as already-at-target.
func TestConvergeNoOpWhenAlreadyAtTarget(t *testing.T) {
	target := TargetState{
		Binary:  BinaryTarget{Path: "/usr/local/bin/ils", Version: "0.9.0"},
		Postgres: PostgresTarget{ContainerName: "ua-pg", Image: "pgvector/pgvector:pg16"},
		Schema:  SchemaTarget{Version: "20260615", MigrationFile: "deploy/schema.sql"},
		Systemd: []SystemdTarget{
			{Unit: "ua-gateway.service", Enabled: true},
		},
		EnvFile: EnvFileTarget{Path: "/etc/***REMOVED***/gateway.env", RequiredKeys: []string{"GATEWAY_PASSWORD"}},
	}

	probe := &fakeProbe{
		binaryState:  BinaryState{Path: "/usr/local/bin/ils", Version: "0.9.0", Present: true},
		postgresState: PostgresState{ContainerName: "ua-pg", Image: "pgvector/pgvector:pg16", Running: true},
		schemaState:   SchemaState{Version: "20260615", Applied: true},
		systemdState:  map[string]SystemdState{"ua-gateway.service": {Unit: "ua-gateway.service", Installed: true, Enabled: true, Active: true}},
		envState:      EnvFileState{Path: "/etc/***REMOVED***/gateway.env", PresentKeys: []string{"GATEWAY_PASSWORD"}},
	}
	actor := &fakeActor{}

	result := Converge(target, probe, actor)

	if len(actor.calls) != 0 {
		t.Fatalf("expected zero mutating actions on already-converged node, got %d: %v", len(actor.calls), actor.calls)
	}
	if result.Status != "ok" {
		t.Errorf("status = %q, want %q", result.Status, "ok")
	}
	for _, item := range result.Items {
		if item.Status != ItemAlreadyAtTarget {
			t.Errorf("item %q status = %q, want %q", item.Name, item.Status, ItemAlreadyAtTarget)
		}
	}
}

// TestConvergeOnlyFillsGaps is the spec §5.1 core: probe current → compute
// diff → only execute the steps that are missing. Items already at target
// must not be touched; only the divergent items trigger actions.
func TestConvergeOnlyFillsGaps(t *testing.T) {
	target := TargetState{
		Binary:   BinaryTarget{Path: "/usr/local/bin/ils", Version: "0.9.0"},
		Postgres: PostgresTarget{ContainerName: "ua-pg", Image: "pgvector/pgvector:pg16"},
		Schema:   SchemaTarget{Version: "20260615", MigrationFile: "deploy/schema.sql"},
		Systemd: []SystemdTarget{
			{Unit: "ua-gateway.service", Enabled: true},
		},
		EnvFile: EnvFileTarget{Path: "/etc/***REMOVED***/gateway.env", RequiredKeys: []string{"GATEWAY_PASSWORD"}},
	}

	// Binary already correct; postgres missing; schema not applied;
	// systemd installed but not enabled; env missing a required key.
	probe := &fakeProbe{
		binaryState:   BinaryState{Path: "/usr/local/bin/ils", Version: "0.9.0", Present: true},
		postgresState: PostgresState{ContainerName: "ua-pg", Image: "", Running: false},
		schemaState:    SchemaState{Version: "20260615", Applied: false},
		systemdState:   map[string]SystemdState{"ua-gateway.service": {Unit: "ua-gateway.service", Installed: true, Enabled: false, Active: false}},
		envState:       EnvFileState{Path: "/etc/***REMOVED***/gateway.env", PresentKeys: nil},
	}
	actor := &fakeActor{}

	result := Converge(target, probe, actor)

	// Binary already correct → must NOT be touched.
	if len(actor.binaryCalls) != 0 {
		t.Errorf("binary already at target but actor got %d binary calls: %v", len(actor.binaryCalls), actor.binaryCalls)
	}
	// Exactly the three gaps should have been acted on.
	wantCalls := []string{"start_postgres", "migrate_schema", "enable_systemd:ua-gateway.service", "write_env:/etc/***REMOVED***/gateway.env"}
	if !reflect.DeepEqual(actor.calls, wantCalls) {
		t.Errorf("actor calls = %v, want %v", actor.calls, wantCalls)
	}
	if result.Status != "ok" {
		t.Errorf("status = %q, want %q", result.Status, "ok")
	}
	for _, item := range result.Items {
		if item.Status != ItemJustConverged && item.Status != ItemAlreadyAtTarget {
			t.Errorf("item %q status = %q, want one of converged/already", item.Name, item.Status)
		}
	}
}

// TestConvergeRecordsFailureReasonOnActorError verifies fail-fast with a
// concrete reason per item — spec §5.2 "fail-fast + 给具体可操作的补救",
// and step 4 "失败+原因". A failing action must surface the error in that
// item's result, not abort the whole pass silently.
func TestConvergeRecordsFailureReasonOnActorError(t *testing.T) {
	target := TargetState{
		Postgres: PostgresTarget{ContainerName: "ua-pg", Image: "pgvector/pgvector:pg16"},
	}
	probe := &fakeProbe{
		postgresState: PostgresState{ContainerName: "ua-pg", Running: false},
	}
	actor := &fakeActor{failOn: "start_postgres", failErr: "port 5432 occupied by PID 1234"}

	result := Converge(target, probe, actor)

	if result.Status != "fail" {
		t.Fatalf("status = %q, want %q", result.Status, "fail")
	}
	var pgItem *ConvergeItem
	for i := range result.Items {
		if result.Items[i].Name == "postgres" {
			pgItem = &result.Items[i]
		}
	}
	if pgItem == nil {
		t.Fatalf("no postgres item in result: %+v", result.Items)
	}
	if pgItem.Status != ItemFailed {
		t.Errorf("postgres item status = %q, want %q", pgItem.Status, ItemFailed)
	}
	if pgItem.Error == "" {
		t.Errorf("postgres item error is empty, want the actor's failure reason")
	}
	if !strings.Contains(pgItem.Error, "port 5432") {
		t.Errorf("postgres item error = %q, want it to contain the actionable reason", pgItem.Error)
	}
}

// --- fakes ---

type fakeProbe struct {
	binaryState   BinaryState
	postgresState PostgresState
	schemaState   SchemaState
	schemaProbePG PostgresTarget // records the postgres connection target passed to ProbeSchema
	systemdState  map[string]SystemdState
	envState      EnvFileState
}

func (f *fakeProbe) ProbeBinary(BinaryTarget) BinaryState       { return f.binaryState }
func (f *fakeProbe) ProbePostgres(PostgresTarget) PostgresState { return f.postgresState }
func (f *fakeProbe) ProbeSchema(t SchemaTarget, pg PostgresTarget) SchemaState {
	f.schemaProbePG = pg
	return f.schemaState
}
func (f *fakeProbe) ProbeSystemd(t SystemdTarget) SystemdState {
	if f.systemdState == nil {
		return SystemdState{Unit: t.Unit}
	}
	return f.systemdState[t.Unit]
}
func (f *fakeProbe) ProbeEnvFile(EnvFileTarget) EnvFileState { return f.envState }

type fakeActor struct {
	calls          []string // ordered, human-readable record of every mutating call
	binaryCalls    []string
	schemaMigratePG PostgresTarget // records the postgres target passed to MigrateSchema
	failOn         string
	failErr        string
}

func (a *fakeActor) record(call string) error {
	a.calls = append(a.calls, call)
	if call == a.failOn {
		return fmt.Errorf("%s", a.failErr)
	}
	return nil
}

func (a *fakeActor) StartPostgres(t PostgresTarget) error {
	return a.record("start_postgres")
}
func (a *fakeActor) MigrateSchema(t SchemaTarget, pg PostgresTarget) error {
	a.schemaMigratePG = pg
	return a.record("migrate_schema")
}
func (a *fakeActor) InstallSystemdUnit(t SystemdTarget) error {
	return a.record("install_systemd:" + t.Unit)
}
func (a *fakeActor) EnableSystemdUnit(unit string) error {
	return a.record("enable_systemd:" + unit)
}
func (a *fakeActor) WriteEnvFile(t EnvFileTarget, missing []string) error {
	return a.record("write_env:" + t.Path)
}
