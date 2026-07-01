package orchestrator

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/konspace/***REMOVED***-go/packages/asset-substrate/lifememory"
)

// Phase: cross-base memory sync (2026-07-01).
//
// MemorySync handles GET /memory/sync?since=RFC3339 — the pull endpoint
// peer orchestrators poll to fetch this base's newly created/updated
// life-memory nodes. It is the server side of memory_sync.go's
// MemorySyncEngine, which runs on the OTHER end as the puller.
//
// Auth: a shared-secret HMAC token in the X-Memory-Sync-Auth header,
// format "<unix-ts>.<hex-hmac-sha256(secret, ts)>". The secret
// (MEMORY_SYNC_AUTH_SECRET) is the whole trust boundary for v1 — anyone
// holding it can pull; there is no separate per-peer identity or IP
// whitelist. That's an intentional scope cut for v1 (see the grand-
// unification spec's P2 section), not an oversight.

// memorySyncAuthWindow bounds how old a signed timestamp may be before
// it's rejected as expired — same replay-window idea as the Gateway's
// token auth, sized generously since sync polls are infrequent (60s).
const memorySyncAuthWindow = 5 * time.Minute

// MemorySync handles GET /memory/sync?since=RFC3339.
func MemorySync(w http.ResponseWriter, r *http.Request) {
	secret := os.Getenv("MEMORY_SYNC_AUTH_SECRET")
	if secret == "" {
		http.Error(w, `{"error":"memory sync not configured"}`, http.StatusServiceUnavailable)
		return
	}
	if !verifyMemorySyncAuth(secret, r.Header.Get("X-Memory-Sync-Auth")) {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}

	store := globalMemoryStore
	syncable, ok := store.(lifememory.SyncableStore)
	if !ok {
		http.Error(w, `{"error":"memory store not initialized"}`, http.StatusServiceUnavailable)
		return
	}

	since := parseTimeQuery(r, "since")
	nodes, err := syncable.QueryUpdatedSince(orZero(since))
	if err != nil {
		http.Error(w, `{"error":"store error"}`, http.StatusInternalServerError)
		return
	}
	if nodes == nil {
		nodes = []*lifememory.MemoryNode{}
	}

	w.Header().Set("Content-Type", "application/json")
	writeJSON(w, map[string]interface{}{
		"nodes":       nodes,
		"server_time": time.Now().UTC().Format(time.RFC3339),
	})
}

// signMemorySyncAuth produces a fresh "<ts>.<sig>" token for the given
// secret — used by the sync-engine client side (memory_sync.go) to
// authenticate its pull requests.
func signMemorySyncAuth(secret string) string {
	ts := strconv.FormatInt(time.Now().Unix(), 10)
	return ts + "." + hmacSHA256Hex(secret, ts)
}

// verifyMemorySyncAuth checks a "<ts>.<sig>" token against secret and the
// replay window. Malformed tokens, expired timestamps, and signature
// mismatches all fail closed.
func verifyMemorySyncAuth(secret, token string) bool {
	parts := strings.SplitN(token, ".", 2)
	if len(parts) != 2 {
		return false
	}
	tsStr, sig := parts[0], parts[1]
	ts, err := strconv.ParseInt(tsStr, 10, 64)
	if err != nil {
		return false
	}
	age := time.Now().Unix() - ts
	if age < 0 || time.Duration(age)*time.Second > memorySyncAuthWindow {
		return false
	}
	expected := hmacSHA256Hex(secret, tsStr)
	return hmac.Equal([]byte(sig), []byte(expected))
}

func hmacSHA256Hex(secret, data string) string {
	h := hmac.New(sha256.New, []byte(secret))
	h.Write([]byte(data))
	return hex.EncodeToString(h.Sum(nil))
}
