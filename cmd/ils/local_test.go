package main

import (
	"bufio"
	"context"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func startMockGateway(t *testing.T, events []map[string]interface{}) *inboxMockGateway {
	t.Helper()
	return newInboxMockGateway(t, [][]map[string]interface{}{events})
}

func TestRunProfileClientPersistsInbox(t *testing.T) {
	gw := startMockGateway(t, []map[string]interface{}{
		chatEvent("evt_l1", "msg_l1", "conv_l1", "h5", "x1", "hello-x1"),
		chatEvent("evt_l2", "msg_l2", "conv_l1", "h5", "x1", "second"),
	})
	inboxPath := filepath.Join(t.TempDir(), "inbox.ndjson")
	ws := t.TempDir()

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	// runProfileClient starts a goroutine that calls cl.Close() when ctx
	// fires, which unblocks the WS ReadMessage on both sides. Events are
	// persisted before the connection closes.
	_ = runProfileClient(ctx, profileClientOptions{
		GatewayURL:  gw.wsURL(),
		AgentID:     "x1",
		AgentName:   "ils-local-x1",
		Workspace:   ws,
		NoHeartbeat: true,
		Stderr:      io.Discard,
		OnEvent:     persistingInboxHandler(inboxPath, "x1"),
	})

	lines := readInboxFile(t, inboxPath)
	if len(lines) != 2 {
		t.Fatalf("inbox lines: got %d want 2", len(lines))
	}
	var first inboxRecord
	if err := json.Unmarshal([]byte(lines[0]), &first); err != nil {
		t.Fatalf("parse first: %v", err)
	}
	if first.EventID != "evt_l1" || first.FromAgentID != "h5" || first.TargetAgentID != "x1" || first.Text != "hello-x1" {
		t.Fatalf("first record: %+v", first)
	}
	if first.ConversationID != "conv_l1" {
		t.Fatalf("conversation_id: got %q want conv_l1", first.ConversationID)
	}
	if first.Raw == nil || first.Raw["event_id"] != "evt_l1" {
		t.Fatalf("raw payload missing event_id: %+v", first.Raw)
	}
}

func readInboxFile(t *testing.T, path string) []string {
	t.Helper()
	f, err := os.Open(path)
	if err != nil {
		t.Fatalf("open inbox: %v", err)
	}
	defer f.Close()
	var lines []string
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		if s := strings.TrimSpace(sc.Text()); s != "" {
			lines = append(lines, s)
		}
	}
	return lines
}
