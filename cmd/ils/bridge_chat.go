package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// ── Bridge message formats ────────────────────────────────────

// bridgeInboxMsg is written by daemon to inbox.ndjson for each incoming chat.
type bridgeInboxMsg struct {
	EventID string `json:"event_id"`
	From    string `json:"from"`
	ConvID  string `json:"conv_id"`
	Text    string `json:"text"`
	Ts      string `json:"ts"`
}

// bridgeOutboxMsg is written by agent to outbox.ndjson as a reply.
// Daemon reads new lines and sends via sendGatewayChatReply.
type bridgeOutboxMsg struct {
	EventID string `json:"event_id"`
	Reply   string `json:"reply"`
	ConvID  string `json:"conv_id"`
	Ts      string `json:"ts"`
}

// ── Inbox (daemon writes, agent reads) ────────────────────────

var inboxMu sync.Mutex

func writeBridgeInbox(dir, eventID, from, convID, text string) error {
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("mkdir bridge dir: %w", err)
	}
	path := filepath.Join(dir, "inbox.ndjson")
	msg := bridgeInboxMsg{
		EventID: eventID,
		From:    from,
		ConvID:  convID,
		Text:    text,
		Ts:      time.Now().UTC().Format(time.RFC3339),
	}
	b, _ := json.Marshal(msg)

	inboxMu.Lock()
	defer inboxMu.Unlock()

	f, err := os.OpenFile(path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)
	if err != nil {
		return fmt.Errorf("open inbox: %w", err)
	}
	defer f.Close()

	if _, err := f.Write(append(b, '\n')); err != nil {
		return fmt.Errorf("write inbox: %w", err)
	}
	return nil
}

// ── Outbox watcher (daemon polls, agent writes) ───────────────

// outboxCursor tracks how many lines we've already read from outbox.ndjson.
// Persisted to cursor file so new daemon restarts don't re-send old replies.
type outboxState struct {
	mu     sync.Mutex
	dir    string
	lines  int // number of lines already consumed
	stopCh chan struct{}
}

func newOutboxState(dir string) *outboxState {
	return &outboxState{
		dir:    dir,
		stopCh: make(chan struct{}),
	}
}

func (s *outboxState) loadCursor() {
	path := filepath.Join(s.dir, ".outbox_cursor")
	data, err := os.ReadFile(path)
	if err != nil {
		s.lines = 0
		return
	}
	fmt.Sscanf(strings.TrimSpace(string(data)), "%d", &s.lines)
}

func (s *outboxState) saveCursor() {
	path := filepath.Join(s.dir, ".outbox_cursor")
	os.WriteFile(path, []byte(fmt.Sprintf("%d\n", s.lines)), 0644)
}

func (s *outboxState) pollOnce(cfg daemonCfg) {
	s.mu.Lock()
	defer s.mu.Unlock()

	path := filepath.Join(s.dir, "outbox.ndjson")
	f, err := os.Open(path)
	if err != nil {
		if !os.IsNotExist(err) {
			slog.Warn("bridge outbox open", "err", err)
		}
		return
	}
	defer f.Close()

	scanner := bufio.NewScanner(f)
	lineNum := 0
	for scanner.Scan() {
		lineNum++
		if lineNum <= s.lines {
			continue // already consumed
		}
		// New reply line
		var msg bridgeOutboxMsg
		if err := json.Unmarshal(scanner.Bytes(), &msg); err != nil {
			slog.Warn("bridge outbox parse", "err", err)
			continue
		}
		reply := strings.TrimSpace(msg.Reply)
		if reply == "" {
			continue
		}
		// Send the reply back through Gateway
		slog.Info("bridge outbox reply",
			"event_id", msg.EventID[:min(len(msg.EventID), 12)],
			"conv_id", msg.ConvID[:min(len(msg.ConvID), 12)],
			"reply_len", len(reply))

		// Default target is empty (broadcast to OB)
		sendGatewayChatReply(cfg, "bridge", msg.ConvID, reply)
	}
	s.lines = lineNum
	s.saveCursor()
}

func (s *outboxState) start(cfg daemonCfg) {
	s.loadCursor()
	slog.Info("bridge outbox watcher started", "dir", s.dir, "cursor_lines", s.lines)

	tick := time.NewTicker(2 * time.Second)
	defer tick.Stop()

	for {
		select {
		case <-s.stopCh:
			slog.Info("bridge outbox watcher stopped")
			return
		case <-tick.C:
			s.pollOnce(cfg)
		}
	}
}

func (s *outboxState) stop() {
	close(s.stopCh)
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}

// ── Global bridge watcher (singleton, started on first message) ──

var (
	globalOutboxState *outboxState
	globalOutboxMu    sync.Mutex
)

// startBridgeOutboxWatcher starts the outbox polling goroutine once.
// Subsequent calls are no-ops. Called from handleChatEvent on first bridge message.
func startBridgeOutboxWatcher(cfg daemonCfg) {
	globalOutboxMu.Lock()
	defer globalOutboxMu.Unlock()

	if globalOutboxState != nil {
		return // already running
	}

	dir := cfg.BridgeDir
	state := newOutboxState(dir)
	globalOutboxState = state
	go state.start(cfg)

	slog.Info("bridge outbox watcher launched", "dir", dir)
}