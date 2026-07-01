package orchestrator

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/konspace/***REMOVED***-go/packages/asset-substrate/lifememory"
)

// TestMemorySyncOnce_MergesPeerNodes spins up a fake peer (the real
// MemorySync handler backed by its own store) and confirms one poll
// cycle upserts the peer's nodes into the local store.
func TestMemorySyncOnce_MergesPeerNodes(t *testing.T) {
	secret := "shared-secret"

	// Peer side: a separate MemStore + the real handler, served over
	// httptest so fetchMemorySync exercises the actual HTTP contract.
	peerStore := lifememory.NewMemStore()
	peerStore.Insert(&lifememory.MemoryNode{ID: "peer-1", Title: "from peer", BaseID: "peer-base"})

	prevStore := globalMemoryStore
	defer func() { globalMemoryStore = prevStore }()
	globalMemoryStore = peerStore

	withMemorySyncSecret(t, secret)

	mux := http.NewServeMux()
	mux.HandleFunc("GET /memory/sync", MemorySync)
	srv := httptest.NewServer(mux)
	defer srv.Close()

	// Local side: a fresh store the sync loop merges into.
	localStore := lifememory.NewMemStore()

	cursor := newMemorySyncCursor()
	memorySyncOnce(context.Background(), localStore, []string{srv.URL}, secret, cursor, http.DefaultClient)

	got, err := localStore.GetByID("peer-1")
	if err != nil {
		t.Fatalf("expected peer-1 to be merged locally, got err: %v", err)
	}
	if got.Title != "from peer" {
		t.Errorf("title = %q, want %q", got.Title, "from peer")
	}
}

// TestMemorySyncOnce_PeerUnreachable_DoesNotPanic: a dead peer URL is
// logged and skipped, not a fatal error for the whole cycle.
func TestMemorySyncOnce_PeerUnreachable_DoesNotPanic(t *testing.T) {
	localStore := lifememory.NewMemStore()
	cursor := newMemorySyncCursor()
	memorySyncOnce(context.Background(), localStore, []string{"http://***REMOVED***:1"}, "secret", cursor, &http.Client{Timeout: 500 * time.Millisecond})
	// No assertion beyond "did not panic" — an unreachable peer is a
	// routine, expected condition (base offline, network blip).
}

// TestRunMemorySyncLoop_NoBaseID_IsNoOp: without BASE_ID the loop must
// return immediately rather than blocking forever on the select loop.
func TestRunMemorySyncLoop_NoBaseID_IsNoOp(t *testing.T) {
	t.Setenv("BASE_ID", "")
	done := make(chan struct{})
	go func() {
		RunMemorySyncLoop(context.Background())
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("RunMemorySyncLoop did not return with BASE_ID unset")
	}
}
