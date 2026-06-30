package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestMemoryCompile_EmptyNodes(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"nodes": []memoryNodeJSON{},
			"count": 0,
		})
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	output := filepath.Join(tmpDir, "shared-ctx.md")

	args := []string{"--url", srv.URL, "--output", output, "--days", "365"}
	cmdMemoryCompile(args)

	data, err := os.ReadFile(output)
	if err != nil {
		t.Fatalf("expected output file, got error: %v", err)
	}
	content := string(data)
	if !strings.Contains(content, "OMIMA Shared Memory Context") {
		t.Fatalf("expected header comment, got: %s", content)
	}
	if !strings.Contains(content, "nodes: 0") {
		t.Fatalf("expected nodes: 0, got: %s", content)
	}
}

func TestMemoryCompile_BucketSorting(t *testing.T) {
	nodes := []memoryNodeJSON{
		{ID: "1", Title: "first deploy", Tags: []string{"deploy"}, CreatedAt: "2026-06-30T10:00:00Z"},
		{ID: "2", Title: "milestone reached", Tags: []string{"milestone"}, CreatedAt: "2026-06-29T10:00:00Z"},
		{ID: "3", Title: "session note", Tags: []string{"session"}, CreatedAt: "2026-06-28T10:00:00Z"},
		{ID: "4", Title: "old deploy", Tags: []string{"deploy"}, CreatedAt: "2026-06-27T10:00:00Z"},
	}

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"nodes": nodes,
			"count": len(nodes),
		})
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	output := filepath.Join(tmpDir, "shared-ctx.md")

	args := []string{"--url", srv.URL, "--output", output, "--days", "365"}
	cmdMemoryCompile(args)

	data, err := os.ReadFile(output)
	if err != nil {
		t.Fatalf("expected output file, got error: %v", err)
	}
	content := string(data)

	// milestone should appear before deploy (buckets ordered: milestone, deploy, ironlaw/handoff, session)
	idxMilestone := strings.Index(content, "里程碑 / 决策")
	idxDeploy := strings.Index(content, "最近部署")
	if idxMilestone < 0 || idxDeploy < 0 {
		t.Fatalf("expected both buckets, got: %s", content)
	}
	if idxMilestone > idxDeploy {
		t.Fatal("milestone bucket should appear before deploy bucket")
	}
}

func TestMemoryCompile_TokenBudgetTrim(t *testing.T) {
	// Create many nodes, set low token budget to trigger trimming.
	var nodes []memoryNodeJSON
	for i := 0; i < 20; i++ {
		nodes = append(nodes, memoryNodeJSON{
			ID:        "n" + string(rune('0'+i)),
			Title:     "session " + string(rune('0'+i)),
			Tags:      []string{"session"},
			CreatedAt: "2026-06-30T10:00:00Z",
		})
	}
	// Also add some handoff nodes.
	for i := 0; i < 10; i++ {
		nodes = append(nodes, memoryNodeJSON{
			ID:        "h" + string(rune('0'+i)),
			Title:     "handoff note",
			Tags:      []string{"handoff"},
			CreatedAt: "2026-06-30T10:00:00Z",
		})
	}

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"nodes": nodes,
			"count": len(nodes),
		})
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	output := filepath.Join(tmpDir, "shared-ctx.md")

	// Very low token budget forces trimming.
	args := []string{"--url", srv.URL, "--output", output, "--days", "365", "--max-tokens", "50"}
	cmdMemoryCompile(args)

	data, err := os.ReadFile(output)
	if err != nil {
		t.Fatalf("expected output file, got error: %v", err)
	}
	content := string(data)

	// Should still have the header.
	if !strings.Contains(content, "OMIMA Shared Memory Context") {
		t.Fatal("expected header in output")
	}
	// Session bucket should be trimmed, so total chars should be low.
	if len(content) > 500 {
		t.Fatalf("expected trimmed output (<500 chars), got %d: %s", len(content), content)
	}
}
