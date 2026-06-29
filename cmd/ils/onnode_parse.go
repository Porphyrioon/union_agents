package main

import (
	"bytes"
	"fmt"

	"gopkg.in/yaml.v3"
)

// onnode_parse.go — parse the declared target-state YAML into TargetState.
//
// The format is the one the user approved (handoff step 3 / question 2):
// YAML, fields binary/postgres/schema/systemd/env_file. Empty or
// whitespace-only input is rejected — fail-fast, never converge toward an
// all-zero target that would "succeed" by doing nothing.

// ParseTargetState decodes a YAML target-state document. It rejects empty
// input so an accidental empty file can't be mistaken for "converge nothing".
func ParseTargetState(data []byte) (TargetState, error) {
	var ts TargetState
	if bytes.TrimSpace(data) == nil {
		return ts, fmt.Errorf("empty target state: refusing to converge toward an all-zero target")
	}
	if err := yaml.Unmarshal(data, &ts); err != nil {
		return ts, fmt.Errorf("parse target state yaml: %w", err)
	}
	if ts.Binary.Path == "" && ts.Postgres.ContainerName == "" && len(ts.Systemd) == 0 && ts.EnvFile.Path == "" {
		return ts, fmt.Errorf("target state has no actionable fields (no binary/postgres/systemd/env_file) — refusing to proceed")
	}
	return ts, nil
}
