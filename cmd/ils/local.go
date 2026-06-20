package main

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/konspace/***REMOVED***-go/internal/uasclient"
)

// inboxRecord is one persisted line in a profile's inbox.ndjson.
// Field set matches the spec (Rev C §7.2): event_id, conversation_id,
// from_agent_id, target_agent_id, text, ts, and the raw event payload.
type inboxRecord struct {
	EventID        string                 `json:"event_id"`
	ConversationID string                 `json:"conversation_id"`
	FromAgentID    string                 `json:"from_agent_id"`
	TargetAgentID  string                 `json:"target_agent_id"`
	Text           string                 `json:"text"`
	Ts             string                 `json:"ts"`
	Raw            map[string]interface{} `json:"raw"`
}

// inboxAppender is a thread-safe append-only writer to one profile's
// inbox.ndjson. One instance per profile (guarded by its own mutex).
type inboxAppender struct {
	mu   sync.Mutex
	path string
}

func newInboxAppender(path string) *inboxAppender {
	return &inboxAppender{path: path}
}

// append writes one inboxRecord as a JSON line. MkdirAll on the dir
// first; O_APPEND|O_CREATE|O_WRONLY (same pattern as writeBridgeInbox
// in bridge_chat.go:48-82, but NO socket broadcast — local daemon is
// file-only).
func (a *inboxAppender) append(rec inboxRecord) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	if err := os.MkdirAll(filepath.Dir(a.path), 0o755); err != nil {
		return err
	}
	b, err := json.Marshal(rec)
	if err != nil {
		return err
	}
	f, err := os.OpenFile(a.path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	defer f.Close()
	if _, err := f.Write(append(b, '\n')); err != nil {
		return err
	}
	return nil
}

// eventToInboxRecord maps a uasclient.Event to an inboxRecord addressed
// to agentID. Broadcasts (empty target_agent_id) are NOT written — the
// caller filters them. Raw retains the full original event payload.
func eventToInboxRecord(e uasclient.Event, agentID string) inboxRecord {
	convID := e.ConversationID
	if convID == "" {
		convID = e.ConvID
	}
	from := e.FromAgentID
	if from == "" {
		from = e.From
	}
	to := e.TargetAgentID
	if to == "" {
		to = agentID
	}
	ts := e.Timestamp
	if ts == "" {
		ts = time.Now().UTC().Format(time.RFC3339)
	}
	return inboxRecord{
		EventID:        e.EventID,
		ConversationID: convID,
		FromAgentID:    from,
		TargetAgentID:  to,
		Text:           e.Text,
		Ts:             ts,
		Raw:            e.Raw,
	}
}

// persistingInboxHandler returns an OnEvent callback that appends each
// event addressed to agentID to the given inbox file. Broadcasts (empty
// target_agent_id) are dropped — they are for OB/Cockpit, not agents
// (same Feishu-bot-model filter as daemon.go handleChatEvent).
func persistingInboxHandler(inboxPath, agentID string) func(ctx context.Context, e uasclient.Event) error {
	app := newInboxAppender(inboxPath)
	return func(ctx context.Context, e uasclient.Event) error {
		if e.TargetAgentID != "" && e.TargetAgentID != agentID {
			return nil
		}
		if e.TargetAgentID == "" {
			return nil // drop broadcasts
		}
		return app.append(eventToInboxRecord(e, agentID))
	}
}
