package orchestrator

import (
	"testing"

	"github.com/konspace/***REMOVED***-go/packages/asset-substrate/lifememory"
)

func TestBuildMemoryContext_NoStore(t *testing.T) {
	orig := globalMemoryStore
	globalMemoryStore = nil
	defer func() { globalMemoryStore = orig }()

	if got := buildMemoryContext(); got != "" {
		t.Errorf("expected empty with no store, got %q", got)
	}
}

func TestBuildMemoryContext_MemStoreNotTimeline(t *testing.T) {
	// MemStore doesn't implement TimelineStore; buildMemoryContext should
	// return "" rather than panicking.
	orig := globalMemoryStore
	globalMemoryStore = lifememory.NewMemStore()
	defer func() { globalMemoryStore = orig }()

	if got := buildMemoryContext(); got != "" {
		t.Errorf("MemStore has no TimelineStore; expected empty, got %q", got)
	}
}

func TestTruncateMemory(t *testing.T) {
	cases := []struct {
		in   string
		max  int
		want string
	}{
		{"hello", 10, "hello"},
		{"hello world", 5, "hello…"},
		{"line1\nline2", 20, "line1 line2"},
		{"line1\nline2", 5, "line1…"},
	}
	for _, c := range cases {
		got := truncateMemory(c.in, c.max)
		if got != c.want {
			t.Errorf("truncateMemory(%q, %d) = %q, want %q", c.in, c.max, got, c.want)
		}
	}
}

func TestCompleteTaskRequest_MemoryNodesField(t *testing.T) {
	// Verify the struct field exists and is accessible.
	req := CompleteTaskRequest{}
	req.MemoryNodes = append(req.MemoryNodes, struct {
		Title   string   `json:"title"`
		Content string   `json:"content"`
		Tags    []string `json:"tags,omitempty"`
	}{Title: "test", Content: "body", Tags: []string{"milestone"}})

	if len(req.MemoryNodes) != 1 || req.MemoryNodes[0].Title != "test" {
		t.Error("MemoryNodes field not working as expected")
	}
}
