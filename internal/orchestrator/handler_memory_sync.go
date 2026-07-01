package orchestrator

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"net"
	"net/http"
	"net/url"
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

	// Peer IP whitelist (Z1-002): defense-in-depth on top of the shared
	// secret. Only requests from IPs listed in PEER_ORCHESTRATORS are
	// accepted. When PEER_ORCHESTRATORS is unset (single-base deployments)
	// the check is skipped — the secret remains the sole trust boundary,
	// preserving backward compatibility.
	allowedPeers := parsePeerOrchestrators(os.Getenv("PEER_ORCHESTRATORS"))
	if len(allowedPeers) > 0 && !isAllowedPeer(r, allowedPeers) {
		http.Error(w, `{"error":"forbidden"}`, http.StatusForbidden)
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

// isAllowedPeer checks whether the request's real TCP source IP matches
// any host in allowedURLs. Uses r.RemoteAddr (the actual TCP peer address)
// and deliberately ignores X-Forwarded-For / X-Real-IP — those headers are
// client-controlled and cannot be trusted for a security decision.
//
// For each allowed URL the host is extracted via url.Parse. If the host is
// an IP literal it is compared directly; if it's a hostname it is resolved
// via net.LookupHost and any matching A/AAAA record passes. DNS failures
// for one peer don't block others.
func isAllowedPeer(r *http.Request, allowedURLs []string) bool {
	reqIP, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		// No port in RemoteAddr — treat the whole string as the IP.
		reqIP = r.RemoteAddr
	}

	for _, raw := range allowedURLs {
		u, err := url.Parse(raw)
		if err != nil {
			continue
		}
		host := u.Hostname()
		if host == "" {
			continue
		}

		// Fast path: host is already an IP literal.
		if net.ParseIP(host) != nil {
			if host == reqIP {
				return true
			}
			continue
		}

		// Hostname: resolve and check if reqIP is among the results.
		addrs, err := net.LookupHost(host)
		if err != nil {
			continue
		}
		for _, addr := range addrs {
			if addr == reqIP {
				return true
			}
		}
	}
	return false
}
