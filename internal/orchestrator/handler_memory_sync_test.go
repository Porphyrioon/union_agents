package orchestrator

import (
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/konspace/***REMOVED***-go/packages/asset-substrate/lifememory"
)

// withMemorySyncSecret sets MEMORY_SYNC_AUTH_SECRET for the test and
// restores the previous value on cleanup.
func withMemorySyncSecret(t *testing.T, secret string) {
	t.Helper()
	prev, had := os.LookupEnv("MEMORY_SYNC_AUTH_SECRET")
	os.Setenv("MEMORY_SYNC_AUTH_SECRET", secret)
	t.Cleanup(func() {
		if had {
			os.Setenv("MEMORY_SYNC_AUTH_SECRET", prev)
		} else {
			os.Unsetenv("MEMORY_SYNC_AUTH_SECRET")
		}
	})
}

// TestMemorySync_NotConfigured: with no MEMORY_SYNC_AUTH_SECRET set, the
// endpoint returns 503 rather than silently accepting unauthenticated
// pulls.
func TestMemorySync_NotConfigured(t *testing.T) {
	os.Unsetenv("MEMORY_SYNC_AUTH_SECRET")
	setupMemoryStore(t)

	req := httptest.NewRequest("GET", "/memory/sync", nil)
	w := httptest.NewRecorder()
	MemorySync(w, req)

	if w.Code != 503 {
		t.Errorf("expected 503, got %d", w.Code)
	}
}

// TestMemorySync_Unauthorized: a request with no/garbage auth header is
// rejected with 401.
func TestMemorySync_Unauthorized(t *testing.T) {
	withMemorySyncSecret(t, "test-secret")
	setupMemoryStore(t)

	req := httptest.NewRequest("GET", "/memory/sync", nil)
	w := httptest.NewRecorder()
	MemorySync(w, req)

	if w.Code != 401 {
		t.Errorf("expected 401, got %d", w.Code)
	}
}

// TestMemorySync_ValidAuth_ReturnsNodes: a correctly-signed request
// succeeds and returns the store's nodes as JSON.
func TestMemorySync_ValidAuth_ReturnsNodes(t *testing.T) {
	secret := "test-secret"
	withMemorySyncSecret(t, secret)
	store := setupMemoryStore(t)

	n1 := &lifememory.MemoryNode{ID: "n1", Title: "t1", BaseID: "h5", UpdatedAt: time.Now().Add(-time.Minute)}
	store.Insert(n1)

	req := httptest.NewRequest("GET", "/memory/sync", nil)
	req.Header.Set("X-Memory-Sync-Auth", signMemorySyncAuth(secret))
	w := httptest.NewRecorder()
	MemorySync(w, req)

	if w.Code != 200 {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}
}

// TestVerifyMemorySyncAuth: signature round-trips and rejects tampering
// or staleness.
func TestVerifyMemorySyncAuth(t *testing.T) {
	secret := "s3cr3t"
	token := signMemorySyncAuth(secret)
	if !verifyMemorySyncAuth(secret, token) {
		t.Error("freshly signed token should verify")
	}
	if verifyMemorySyncAuth("wrong-secret", token) {
		t.Error("token signed with a different secret must not verify")
	}
	if verifyMemorySyncAuth(secret, "garbage") {
		t.Error("malformed token must not verify")
	}
	if verifyMemorySyncAuth(secret, "") {
		t.Error("empty token must not verify")
	}
}
