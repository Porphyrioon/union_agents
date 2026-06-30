package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestMemoryWrite_Success(t *testing.T) {
	// Mock orchestrator that returns a created node.
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost && r.URL.Path == "/memory/nodes" {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusCreated)
			json.NewEncoder(w).Encode(map[string]string{"id": "mem_test123"})
			return
		}
		http.NotFound(w, r)
	}))
	defer srv.Close()

	// Capture stdout.
	oldStdout := os.Stdout
	r, w, _ := os.Pipe()
	os.Stdout = w

	// Simulate: ils memory write --title test --url <srv> --tags a,b
	args := []string{"--title", "test-node", "--url", srv.URL, "--tags", "a,b"}
	cmdMemoryWrite(args)

	w.Close()
	os.Stdout = oldStdout

	data, _ := io.ReadAll(r)
	output := strings.TrimSpace(string(data))

	if !strings.Contains(output, `"status":"ok"`) {
		t.Fatalf("expected ok status, got: %s", output)
	}
	if !strings.Contains(output, `mem_test123`) {
		t.Fatalf("expected node_id mem_test123, got: %s", output)
	}
}

func TestMemoryWrite_FallbackToInbox(t *testing.T) {
	// Point to a non-existent server.
	oldOrchURL := os.Getenv("ORCHESTRATOR_URL")
	os.Setenv("ORCHESTRATOR_URL", "http://***REMOVED***:19999")
	defer os.Setenv("ORCHESTRATOR_URL", oldOrchURL)

	// Use temp home for inbox.
	tmpHome := t.TempDir()
	oldHome := os.Getenv("HOME")
	oldUserProfile := os.Getenv("USERPROFILE")
	os.Setenv("HOME", tmpHome)
	os.Setenv("USERPROFILE", tmpHome)
	defer func() {
		os.Setenv("HOME", oldHome)
		os.Setenv("USERPROFILE", oldUserProfile)
	}()

	oldStdout := os.Stdout
	r, w, _ := os.Pipe()
	os.Stdout = w

	os.Args = []string{"ils", "memory", "write", "--title", "fallback-test", "--tags", "test"}
	// Don't call main() since it would os.Exit. Instead test the function directly.
	// We test via cmdMemoryWrite with minimal args.
	args := []string{"--title", "fallback-test", "--tags", "test"}
	cmdMemoryWrite(args)

	w.Close()
	os.Stdout = oldStdout

	data, _ := io.ReadAll(r)
	output := strings.TrimSpace(string(data))

	if !strings.Contains(output, `"status":"buffered"`) {
		t.Fatalf("expected buffered status, got: %s", output)
	}

	// Verify inbox file was written.
	inboxDir := filepath.Join(tmpHome, ".omima", "memory-inbox")
	entries, err := os.ReadDir(inboxDir)
	if err != nil || len(entries) == 0 {
		t.Fatal("expected inbox file to be created")
	}
}
