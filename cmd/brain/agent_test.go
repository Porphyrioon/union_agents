package main

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"

	"github.com/konspace/***REMOVED***-go/internal/uasclient"
)

type fakeLLM struct {
	reply LLMReply
	err   error
	calls int
	last  struct {
		system   string
		messages []Message
	}
}

func (f *fakeLLM) Complete(ctx context.Context, system string, messages []Message) (LLMReply, error) {
	f.calls++
	f.last.system = system
	f.last.messages = append([]Message(nil), messages...)
	return f.reply, f.err
}

type fakeSender struct {
	mu    sync.Mutex
	calls []uasclient.Outgoing
	res   *uasclient.SendResult
	err   error
}

func (f *fakeSender) send(ctx context.Context, msg uasclient.Outgoing) (*uasclient.SendResult, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.calls = append(f.calls, msg)
	if f.res == nil {
		return &uasclient.SendResult{Status: "accepted", DeliveredToConnections: 1}, f.err
	}
	return f.res, f.err
}

func newTestAgent(llm *fakeLLM, sender *fakeSender, allowedPeers []string, allowAll bool) *Agent {
	return NewAgent(AgentConfig{
		AgentID:       "cc-c1-local",
		AgentName:     "C1",
		LLM:           llm,
		Send:          sender.send,
		MaxHistory:    32,
		MaxSessions:   64,
		AllowedPeers:  allowedPeers,
		AllowAllPeers: allowAll,
	})
}

func TestAgent_FullChainDispatchesReply(t *testing.T) {
	llm := &fakeLLM{reply: LLMReply{Text: "reply text", InputTokens: 10, OutputTokens: 5}}
	sender := &fakeSender{}
	a := newTestAgent(llm, sender, nil, true)

	err := a.HandleEvent(context.Background(), uasclient.Event{
		Type: "chat", ConvID: "cv-1", FromAgentID: "reasonix-r3-aws", Text: "ping?",
	})
	if err != nil {
		t.Fatalf("HandleEvent error: %v", err)
	}
	if llm.calls != 1 {
		t.Fatalf("expected 1 LLM call, got %d", llm.calls)
	}
	if len(sender.calls) != 1 {
		t.Fatalf("expected 1 send call, got %d", len(sender.calls))
	}
	got := sender.calls[0]
	if got.TargetAgentID != "reasonix-r3-aws" {
		t.Errorf("target: got %q", got.TargetAgentID)
	}
	if got.Text != "reply text" {
		t.Errorf("text: got %q", got.Text)
	}
	if got.ConvID != "cv-1" {
		t.Errorf("conv_id: got %q", got.ConvID)
	}
	if got.FromAgentID != "cc-c1-local" {
		t.Errorf("from_agent_id: got %q", got.FromAgentID)
	}
}

func TestAgent_DropsSelfMessages(t *testing.T) {
	llm := &fakeLLM{reply: LLMReply{Text: "x"}}
	sender := &fakeSender{}
	a := newTestAgent(llm, sender, nil, true)

	_ = a.HandleEvent(context.Background(), uasclient.Event{
		Type: "chat", ConvID: "cv-1", FromAgentID: "cc-c1-local", Text: "loopback",
	})
	if llm.calls != 0 || len(sender.calls) != 0 {
		t.Fatalf("self-message must not trigger LLM/send: llm=%d send=%d", llm.calls, len(sender.calls))
	}
}

func TestAgent_DropsDoneMarker(t *testing.T) {
	llm := &fakeLLM{reply: LLMReply{Text: "x"}}
	sender := &fakeSender{}
	a := newTestAgent(llm, sender, nil, true)

	_ = a.HandleEvent(context.Background(), uasclient.Event{
		Type: "chat", ConvID: "cv-1", FromAgentID: "reasonix-r3-aws", Text: "DONE.",
	})
	if llm.calls != 0 || len(sender.calls) != 0 {
		t.Fatalf("DONE. marker must not trigger LLM/send")
	}
}

func TestAgent_EnforcesAllowlist(t *testing.T) {
	llm := &fakeLLM{reply: LLMReply{Text: "ok"}}
	sender := &fakeSender{}
	a := newTestAgent(llm, sender, []string{"reasonix-r3-aws"}, false)

	_ = a.HandleEvent(context.Background(), uasclient.Event{
		Type: "chat", ConvID: "cv-1", FromAgentID: "stranger", Text: "hi",
	})
	if llm.calls != 0 {
		t.Fatalf("unauthorised peer must be dropped")
	}

	_ = a.HandleEvent(context.Background(), uasclient.Event{
		Type: "chat", ConvID: "cv-1", FromAgentID: "reasonix-r3-aws", Text: "hi",
	})
	if llm.calls != 1 || len(sender.calls) != 1 {
		t.Fatalf("allowed peer should pass: llm=%d send=%d", llm.calls, len(sender.calls))
	}
}

func TestAgent_SessionHistoryCapped(t *testing.T) {
	llm := &fakeLLM{reply: LLMReply{Text: "r"}}
	sender := &fakeSender{}
	a := NewAgent(AgentConfig{
		AgentID:       "cc-c1-local",
		AgentName:     "C1",
		LLM:           llm,
		Send:          sender.send,
		MaxHistory:    4,
		MaxSessions:   8,
		AllowAllPeers: true,
	})

	for i := 0; i < 6; i++ {
		_ = a.HandleEvent(context.Background(), uasclient.Event{
			Type: "chat", ConvID: "cv-1", FromAgentID: "reasonix-r3-aws", Text: fmt.Sprintf("m%d", i),
		})
	}
	a.mu.Lock()
	el := a.sessions["cv-1"]
	a.mu.Unlock()
	if el == nil {
		t.Fatal("session cv-1 missing")
	}
	s := el.Value.(*session)
	if len(s.messages) > 4 {
		t.Errorf("messages capped at MaxHistory=4, got %d", len(s.messages))
	}
}

func TestAgent_SessionLRUEviction(t *testing.T) {
	llm := &fakeLLM{reply: LLMReply{Text: "r"}}
	sender := &fakeSender{}
	a := NewAgent(AgentConfig{
		AgentID:       "cc-c1-local",
		AgentName:     "C1",
		LLM:           llm,
		Send:          sender.send,
		MaxHistory:    8,
		MaxSessions:   3,
		AllowAllPeers: true,
	})

	for i := 0; i < 5; i++ {
		_ = a.HandleEvent(context.Background(), uasclient.Event{
			Type: "chat", ConvID: fmt.Sprintf("cv-%d", i), FromAgentID: "reasonix-r3-aws", Text: "hi",
		})
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.lru.Len() != 3 {
		t.Fatalf("LRU should cap at 3, got %d", a.lru.Len())
	}
	if _, ok := a.sessions["cv-0"]; ok {
		t.Error("cv-0 should be evicted")
	}
	if _, ok := a.sessions["cv-1"]; ok {
		t.Error("cv-1 should be evicted")
	}
	if _, ok := a.sessions["cv-4"]; !ok {
		t.Error("cv-4 should be the newest, still present")
	}
}

func TestAgent_LLMErrorIsLoggedNotPropagated(t *testing.T) {
	llm := &fakeLLM{err: errors.New("boom")}
	sender := &fakeSender{}
	a := newTestAgent(llm, sender, nil, true)

	err := a.HandleEvent(context.Background(), uasclient.Event{
		Type: "chat", ConvID: "cv-1", FromAgentID: "reasonix-r3-aws", Text: "hi",
	})
	if err != nil {
		t.Fatalf("LLM error must be swallowed (logged), HandleEvent returned %v", err)
	}
	if len(sender.calls) != 0 {
		t.Fatalf("must not send when LLM failed")
	}
}
