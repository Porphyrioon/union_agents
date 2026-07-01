package orchestrator

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strconv"
	"sync"
	"time"

	"github.com/konspace/***REMOVED***-go/packages/asset-substrate/lifememory"
)

// Phase: cross-base memory sync (2026-07-01), implementing the DRAFT
// design in docs/superpowers/specs/2026-06-24-memory-sync-design.md.
//
// This is the puller: it polls each peer's GET /memory/sync?since=...
// and merges what comes back into the local SyncableStore via Upsert
// (Last-Write-Wins on UpdatedAt). handler_memory_sync.go is the other
// end — the endpoint peers call on THIS base.
//
// Deliberately out of scope for v1 (see the grand-unification spec):
// tombstone/delete propagation, a separate peer identity/IP whitelist
// beyond the shared HMAC secret, and audit logging. Deletes made on one
// base simply don't propagate yet — additive memory (the common case)
// is what this ships.

// defaultMemorySyncInterval is how often each peer is polled, absent
// MEMORY_SYNC_INTERVAL.
const defaultMemorySyncInterval = 60 * time.Second

// memorySyncCursor tracks, per peer URL, the last server_time we
// successfully merged — the "since" for the next poll.
type memorySyncCursor struct {
	mu   sync.Mutex
	last map[string]time.Time
}

func newMemorySyncCursor() *memorySyncCursor {
	return &memorySyncCursor{last: map[string]time.Time{}}
}

func (c *memorySyncCursor) get(peer string) time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.last[peer]
}

func (c *memorySyncCursor) set(peer string, t time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.last[peer] = t
}

// memorySyncResponse mirrors the JSON handler_memory_sync.go writes.
type memorySyncResponse struct {
	Nodes      []*lifememory.MemoryNode `json:"nodes"`
	ServerTime string                   `json:"server_time"`
}

// fetchMemorySync pulls one peer's changes since the cursor and returns
// the decoded response. The caller merges nodes and advances the cursor.
func fetchMemorySync(ctx context.Context, hc *http.Client, peerURL, secret string, since time.Time) (*memorySyncResponse, error) {
	url := peerURL + "/memory/sync"
	if !since.IsZero() {
		url += "?since=" + since.UTC().Format(time.RFC3339)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("X-Memory-Sync-Auth", signMemorySyncAuth(secret))

	resp, err := hc.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("peer %s returned HTTP %d", peerURL, resp.StatusCode)
	}
	var body memorySyncResponse
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		return nil, fmt.Errorf("peer %s decode: %w", peerURL, err)
	}
	return &body, nil
}

// mergeMemorySyncNodes upserts every node from a peer response into
// store. A per-node failure is logged and does not abort the batch —
// one bad row shouldn't block the rest of the peer's changes.
func mergeMemorySyncNodes(store lifememory.SyncableStore, peerURL string, nodes []*lifememory.MemoryNode) {
	for _, n := range nodes {
		if err := store.Upsert(n); err != nil {
			slog.Warn("memory sync upsert failed", "peer", peerURL, "node_id", n.ID, "err", err)
		}
	}
}

// memorySyncOnce runs one poll cycle across all peers.
func memorySyncOnce(ctx context.Context, store lifememory.SyncableStore, peers []string, secret string, cursor *memorySyncCursor, hc *http.Client) {
	for _, peer := range peers {
		since := cursor.get(peer)
		resp, err := fetchMemorySync(ctx, hc, peer, secret, since)
		if err != nil {
			slog.Warn("memory sync fetch failed", "peer", peer, "err", err)
			continue
		}
		mergeMemorySyncNodes(store, peer, resp.Nodes)
		if st, err := time.Parse(time.RFC3339, resp.ServerTime); err == nil {
			cursor.set(peer, st)
		}
		slog.Info("memory sync ok", "peer", peer, "nodes", len(resp.Nodes))
	}
}

// RunMemorySyncLoop is the background goroutine that keeps this base's
// life-memory store in sync with its peers. It is a no-op in three
// cases, each logged distinctly so a missing sync isn't a silent
// surprise: no BASE_ID (single-base mode — nothing to tag as ours),
// no PEER_ORCHESTRATORS (no one to sync with), or no
// MEMORY_SYNC_AUTH_SECRET (peers would reject us anyway).
func RunMemorySyncLoop(ctx context.Context) {
	baseID := os.Getenv("BASE_ID")
	if baseID == "" {
		slog.Info("memory sync ***REMOVED***d (BASE_ID unset) — single-base mode")
		return
	}
	peers := parsePeerOrchestrators(os.Getenv("PEER_ORCHESTRATORS"))
	if len(peers) == 0 {
		slog.Info("memory sync ***REMOVED***d (PEER_ORCHESTRATORS unset)")
		return
	}
	secret := os.Getenv("MEMORY_SYNC_AUTH_SECRET")
	if secret == "" {
		slog.Warn("memory sync ***REMOVED***d (MEMORY_SYNC_AUTH_SECRET unset)")
		return
	}
	store, ok := globalMemoryStore.(lifememory.SyncableStore)
	if !ok {
		slog.Warn("memory sync ***REMOVED***d (store does not support sync)")
		return
	}

	interval := defaultMemorySyncInterval
	if raw := os.Getenv("MEMORY_SYNC_INTERVAL"); raw != "" {
		if secs, err := strconv.Atoi(raw); err == nil && secs > 0 {
			interval = time.Duration(secs) * time.Second
		}
	}

	slog.Info("memory sync started", "base_id", baseID, "peers", peers, "interval", interval)
	cursor := newMemorySyncCursor()
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	memorySyncOnce(ctx, store, peers, secret, cursor, http.DefaultClient)
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			memorySyncOnce(ctx, store, peers, secret, cursor, http.DefaultClient)
		}
	}
}
