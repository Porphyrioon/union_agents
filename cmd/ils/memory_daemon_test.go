package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestMemoryDaemon_ConsumesFile(t *testing.T) {
	// Mock orchestrator.
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost && r.URL.Path == "/memory/nodes" {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusCreated)
			json.NewEncoder(w).Encode(map[string]string{"id": "mem_daemon_test"})
			return
		}
		if r.Method == http.MethodGet && r.URL.Path == "/memory/nodes" {
			w.Header().Set("Content-Type", "application/json")
			json.NewEncoder(w).Encode(map[string]interface{}{
				"nodes": []memoryNodeJSON{},
				"count": 0,
			})
			return
		}
		http.NotFound(w, r)
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	inboxDir := filepath.Join(tmpDir, "inbox")
	processedDir := filepath.Join(inboxDir, ".processed")
	deadDir := filepath.Join(inboxDir, ".dead")
	os.MkdirAll(inboxDir, 0700)
	os.MkdirAll(processedDir, 0700)
	os.MkdirAll(deadDir, 0700)

	// Write an inbox file.
	inboxFile := filepath.Join(inboxDir, "test.json")
	node := map[string]interface{}{
		"title":   "daemon-test",
		"content": "test content",
		"tags":    []string{"test"},
	}
	data, _ := json.Marshal(node)
	os.WriteFile(inboxFile, data, 0644)

	// Process one cycle.
	n := processInbox(inboxDir, processedDir, deadDir, srv.URL)
	if n != 1 {
		t.Fatalf("expected 1 consumed, got %d", n)
	}

	// Verify file moved to .processed.
	entries, err := os.ReadDir(processedDir)
	if err != nil || len(entries) == 0 {
		t.Fatal("expected file in .processed")
	}
	if !strings.Contains(entries[0].Name(), "test.json") {
		t.Fatalf("expected test.json in processed, got %s", entries[0].Name())
	}
}

func TestMemoryDaemon_FiveFailuresToDead(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Always return 500.
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	inboxDir := filepath.Join(tmpDir, "inbox")
	processedDir := filepath.Join(inboxDir, ".processed")
	deadDir := filepath.Join(inboxDir, ".dead")
	os.MkdirAll(inboxDir, 0700)
	os.MkdirAll(processedDir, 0700)
	os.MkdirAll(deadDir, 0700)

	// Write an inbox file.
	inboxFile := filepath.Join(inboxDir, "fail.json")
	node := map[string]interface{}{
		"title": "fail-test",
		"tags":  []string{"test"},
	}
	data, _ := json.Marshal(node)
	os.WriteFile(inboxFile, data, 0644)

	// Process 4 times — should still be in inbox with retry counter.
	for i := 0; i < 4; i++ {
		n := processInbox(inboxDir, processedDir, deadDir, srv.URL)
		if n != 0 {
			t.Fatalf("iteration %d: expected 0 consumed, got %d", i, n)
		}
		// Verify retry counter exists.
		retryFile := filepath.Join(inboxDir, ".fail.json.retry")
		if _, err := os.Stat(retryFile); os.IsNotExist(err) {
			t.Fatalf("iteration %d: expected retry file to exist", i)
		}
		// Re-create inbox file for next iteration (processInbox moves it? No, it stays since POST fails).
		// Actually, processInbox only moves on success, so the file stays. Let's re-read to check.
		if _, err := os.Stat(inboxFile); os.IsNotExist(err) {
			// File was moved — recreate.
			os.WriteFile(inboxFile, data, 0644)
		}
		time.Sleep(10 * time.Millisecond)
	}

	// 5th failure should move to dead.
	n := processInbox(inboxDir, processedDir, deadDir, srv.URL)
	if n != 0 {
		t.Fatalf("expected 0 consumed on 5th attempt, got %d", n)
	}

	deadEntries, err := os.ReadDir(deadDir)
	if err != nil || len(deadEntries) == 0 {
		t.Fatal("expected file in .dead after 5 failures")
	}
}
