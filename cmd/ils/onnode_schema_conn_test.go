package main

import (
	"testing"
)

// Bug 2 regression (C1 review): ProbeSchema/MigrateSchema connected to postgres
// via a bare `psql -U <user> -d <db>` with no host/port, defaulting to the local
// Unix socket. But StartPostgres runs postgres *in a Docker container* exposed
// via -p port:5432 — there is no host socket. So schema probe/migrate always
// failed with "connection to server on socket ... No such file or directory".
//
// The fix: schema probe/migrate must connect via the same container reality —
// `docker exec <container> psql ...`. That requires the schema step to know the
// postgres container name. This test pins the contract: Converge passes the
// PostgresTarget (carrying ContainerName) into ProbeSchema/MigrateSchema so the
// real implementation can `docker exec` into the right container.
func TestConvergePassesPostgresTargetToSchemaProbeAndMigrate(t *testing.T) {
	target := TargetState{
		Postgres: PostgresTarget{ContainerName: "ua-pg", Image: "pgvector/pgvector:pg16"},
		Schema:   SchemaTarget{Version: "20260615", MigrationFile: "deploy/schema.sql"},
	}
	probe := &fakeProbe{
		// schema reports not-applied so MigrateSchema is actually invoked.
		schemaState: SchemaState{Version: "", Applied: false},
	}
	actor := &fakeActor{}

	Converge(target, probe, actor)

	// The schema probe must have received the postgres target so it can
	// `docker exec ua-pg`. An empty postgres target means it would fall back
	// to the broken socket path.
	if probe.schemaProbePG.ContainerName != "ua-pg" {
		t.Errorf("ProbeSchema received postgres container %q, want %q (must know the container to docker exec into)",
			probe.schemaProbePG.ContainerName, "ua-pg")
	}
	// The schema migrate must have received it too — both probe and migrate
	// must target the same container or they'll disagree on applied-state.
	if actor.schemaMigratePG.ContainerName != "ua-pg" {
		t.Errorf("MigrateSchema received postgres container %q, want %q (probe and migrate must share the connection target)",
			actor.schemaMigratePG.ContainerName, "ua-pg")
	}
}
