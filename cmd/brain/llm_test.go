package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestLLM_Complete_RequestShapeAndParseResponse(t *testing.T) {
	var captured apiRequest
	var capturedHeaders http.Header

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		capturedHeaders = r.Header.Clone()
		body, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(body, &captured)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(200)
		_, _ = w.Write([]byte(`{
			"id": "msg_1",
			"type": "message",
			"role": "assistant",
			"content": [{"type":"text","text":"hello back"}],
			"model": "deepseek-v4-flash",
			"stop_reason": "end_turn",
			"usage": {"input_tokens": 12, "output_tokens": 3}
		}`))
	}))
	defer server.Close()

	c := NewLLMClient(LLMConfig{
		BaseURL:     server.URL,
		APIKey:      "sk-test",
		Model:       "deepseek-v4-flash",
		MaxTokens:   500,
		Temperature: 0.2,
		Timeout:     5 * time.Second,
	})

	out, err := c.Complete(context.Background(), "sys prompt",
		[]Message{{Role: "user", Content: "ping"}})
	if err != nil {
		t.Fatalf("Complete error: %v", err)
	}

	if out.Text != "hello back" {
		t.Errorf("text: got %q", out.Text)
	}
	if out.InputTokens != 12 || out.OutputTokens != 3 {
		t.Errorf("usage: got in=%d out=%d", out.InputTokens, out.OutputTokens)
	}
	if out.StopReason != "end_turn" {
		t.Errorf("stop_reason: got %q", out.StopReason)
	}

	if captured.Model != "deepseek-v4-flash" {
		t.Errorf("request model: got %q", captured.Model)
	}
	if captured.MaxTokens != 500 {
		t.Errorf("max_tokens: got %d", captured.MaxTokens)
	}
	if captured.System != "sys prompt" {
		t.Errorf("system: got %q", captured.System)
	}
	if len(captured.Messages) != 1 || captured.Messages[0].Content != "ping" {
		t.Errorf("messages: got %+v", captured.Messages)
	}

	if got := capturedHeaders.Get("x-api-key"); got != "sk-test" {
		t.Errorf("x-api-key header: got %q", got)
	}
	if got := capturedHeaders.Get("Authorization"); got != "Bearer sk-test" {
		t.Errorf("Authorization header: got %q", got)
	}
	if got := capturedHeaders.Get("anthropic-version"); got != "2023-06-01" {
		t.Errorf("anthropic-version header: got %q", got)
	}
}

func TestLLM_Complete_HTTPErrorReturnedAsError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(401)
		_, _ = w.Write([]byte(`{"error":"unauthorized"}`))
	}))
	defer server.Close()

	c := NewLLMClient(LLMConfig{
		BaseURL: server.URL,
		APIKey:  "bad",
		Model:   "deepseek-v4-flash",
		Timeout: 5 * time.Second,
	})

	_, err := c.Complete(context.Background(), "sys",
		[]Message{{Role: "user", Content: "ping"}})
	if err == nil {
		t.Fatal("expected error on 401")
	}
	if !strings.Contains(err.Error(), "401") {
		t.Errorf("error should mention status code, got: %v", err)
	}
}

func TestLLM_Complete_EmptyMessagesRejected(t *testing.T) {
	c := NewLLMClient(LLMConfig{BaseURL: "http://example", APIKey: "k", Model: "m"})
	_, err := c.Complete(context.Background(), "sys", nil)
	if err == nil {
		t.Fatal("expected error on empty messages")
	}
}
