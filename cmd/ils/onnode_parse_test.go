package main

import (
	"reflect"
	"testing"
)

// TestParseTargetStateYAML verifies the declared target-state format that the
// user approved (YAML, the field set listed in the handoff). A real
// onnode-state.yaml must round-trip into the TargetState the engine consumes.
func TestParseTargetStateYAML(t *testing.T) {
	yamlInput := []byte(`
binary:
  path: /usr/local/bin/ils
  version: "0.9.0"
postgres:
  container_name: ua-pg
  image: pgvector/pgvector:pg16
  port: 5432
schema:
  version: "20260615"
  migration_file: deploy/schema.sql
systemd:
  - unit: ua-gateway.service
    enabled: true
env_file:
  path: /etc/***REMOVED***/gateway.env
  required_keys:
    - GATEWAY_PASSWORD
    - ORCHESTRATOR_URL
`)
	got, err := ParseTargetState(yamlInput)
	if err != nil {
		t.Fatalf("ParseTargetState: %v", err)
	}
	want := TargetState{
		Binary:   BinaryTarget{Path: "/usr/local/bin/ils", Version: "0.9.0"},
		Postgres: PostgresTarget{ContainerName: "ua-pg", Image: "pgvector/pgvector:pg16", Port: 5432},
		Schema:   SchemaTarget{Version: "20260615", MigrationFile: "deploy/schema.sql"},
		Systemd:  []SystemdTarget{{Unit: "ua-gateway.service", Enabled: true}},
		EnvFile:  EnvFileTarget{Path: "/etc/***REMOVED***/gateway.env", RequiredKeys: []string{"GATEWAY_PASSWORD", "ORCHESTRATOR_URL"}},
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("ParseTargetState mismatch:\n got  %#v\n want %#v", got, want)
	}
}

// TestParseTargetStateRejectsEmptyInput: handoff requires fail-fast, never
// proceed on ambiguous/empty input. Empty input must error, not silently
// produce an all-zero target that would then "converge" to nothing.
func TestParseTargetStateRejectsEmptyInput(t *testing.T) {
	if _, err := ParseTargetState([]byte("")); err == nil {
		t.Fatal("expected error on empty input, got nil")
	}
	if _, err := ParseTargetState([]byte("   \n\n")); err == nil {
		t.Fatal("expected error on whitespace-only input, got nil")
	}
}
