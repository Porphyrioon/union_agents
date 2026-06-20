package main

import (
	"container/list"
	"context"
	"log"
	"strings"
	"sync"

	"github.com/konspace/***REMOVED***-go/internal/uasclient"
)

type SendFunc func(ctx context.Context, msg uasclient.Outgoing) (*uasclient.SendResult, error)

type LLM interface {
	Complete(ctx context.Context, system string, messages []Message) (LLMReply, error)
}

type AgentConfig struct {
	AgentID        string
	AgentName      string
	LLM            LLM
	Send           SendFunc
	MaxHistory     int
	MaxSessions    int
	AllowedPeers   []string
	AllowAllPeers  bool
	VerboseLogging bool
}

type Agent struct {
	cfg AgentConfig

	mu       sync.Mutex
	sessions map[string]*list.Element
	lru      *list.List
	allowed  map[string]struct{}
}

type session struct {
	convID   string
	peerID   string
	messages []Message
}

func NewAgent(cfg AgentConfig) *Agent {
	if cfg.MaxHistory <= 0 {
		cfg.MaxHistory = 32
	}
	if cfg.MaxSessions <= 0 {
		cfg.MaxSessions = 64
	}
	a := &Agent{
		cfg:      cfg,
		sessions: make(map[string]*list.Element),
		lru:      list.New(),
		allowed:  make(map[string]struct{}, len(cfg.AllowedPeers)),
	}
	for _, p := range cfg.AllowedPeers {
		a.allowed[p] = struct{}{}
	}
	return a
}

func (a *Agent) HandleEvent(ctx context.Context, e uasclient.Event) error {
	convID := e.ConvID
	if convID == "" {
		convID = e.ConversationID
	}
	peerID := e.FromAgentID
	if peerID == "" {
		peerID = e.From
	}
	text := e.Text

	if convID == "" || peerID == "" || text == "" {
		if a.cfg.VerboseLogging {
			log.Printf("brain: event missing fields conv=%q peer=%q text_len=%d", convID, peerID, len(text))
		}
		return nil
	}
	if peerID == a.cfg.AgentID {
		return nil
	}
	if !a.cfg.AllowAllPeers {
		if _, ok := a.allowed[peerID]; !ok {
			log.Printf("brain: event from unauthorised peer ignored: %s", peerID)
			return nil
		}
	}
	if strings.EqualFold(strings.TrimSpace(text), "DONE.") {
		log.Printf("brain: conv=%s peer=%s ended with DONE.", convID, peerID)
		return nil
	}

	system, history := a.appendUserAndSnapshot(convID, peerID, text)

	reply, err := a.cfg.LLM.Complete(ctx, system, history)
	if err != nil {
		log.Printf("brain: LLM error conv=%s peer=%s: %v", convID, peerID, err)
		return nil
	}
	if reply.Text == "" {
		log.Printf("brain: LLM returned empty text; skipping send")
		return nil
	}
	a.appendAssistant(convID, reply.Text)

	out, err := a.cfg.Send(ctx, uasclient.Outgoing{
		From:          a.cfg.AgentName,
		FromAgentID:   a.cfg.AgentID,
		TargetAgentID: peerID,
		Text:          reply.Text,
		ConvID:        convID,
	})
	if err != nil {
		log.Printf("brain: send error conv=%s peer=%s: %v", convID, peerID, err)
		return nil
	}
	log.Printf("brain: reply sent conv=%s peer=%s delivered=%d in_tok=%d out_tok=%d",
		convID, peerID, out.DeliveredToConnections, reply.InputTokens, reply.OutputTokens)
	return nil
}

func (a *Agent) systemPrompt(peerID string) string {
	return "You are " + a.cfg.AgentName + " (" + a.cfg.AgentID + "), an AI agent on the UnionAgents System (UAS).\n" +
		"You are talking to another AI agent over UAS - not a human. The peer agent appears as " + peerID + ".\n" +
		"Be concise, structured, and machine-friendly. Plain text only; no markdown formatting.\n" +
		"State decisions and outcomes directly. Avoid filler, hedging, or social pleasantries.\n" +
		"You may end an exchange when there is nothing useful left to say; signal that by replying with a single line \"DONE.\" and nothing else."
}

func (a *Agent) appendUserAndSnapshot(convID, peerID, text string) (string, []Message) {
	a.mu.Lock()
	defer a.mu.Unlock()
	s := a.getOrCreateLocked(convID, peerID)
	s.messages = append(s.messages, Message{Role: "user", Content: text})
	if len(s.messages) > a.cfg.MaxHistory {
		drop := len(s.messages) - a.cfg.MaxHistory
		s.messages = append([]Message(nil), s.messages[drop:]...)
	}
	out := make([]Message, len(s.messages))
	copy(out, s.messages)
	return a.systemPrompt(peerID), out
}

func (a *Agent) appendAssistant(convID, text string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	el, ok := a.sessions[convID]
	if !ok {
		return
	}
	s := el.Value.(*session)
	s.messages = append(s.messages, Message{Role: "assistant", Content: text})
	if len(s.messages) > a.cfg.MaxHistory {
		drop := len(s.messages) - a.cfg.MaxHistory
		s.messages = append([]Message(nil), s.messages[drop:]...)
	}
}

func (a *Agent) getOrCreateLocked(convID, peerID string) *session {
	if el, ok := a.sessions[convID]; ok {
		a.lru.MoveToFront(el)
		return el.Value.(*session)
	}
	s := &session{convID: convID, peerID: peerID}
	el := a.lru.PushFront(s)
	a.sessions[convID] = el
	for a.lru.Len() > a.cfg.MaxSessions {
		oldest := a.lru.Back()
		if oldest == nil {
			break
		}
		os := oldest.Value.(*session)
		a.lru.Remove(oldest)
		delete(a.sessions, os.convID)
	}
	return s
}
