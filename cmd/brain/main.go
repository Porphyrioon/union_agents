// Command brain is the UAS AI runtime — a Go single binary that runs an
// LLM-backed agent body on top of internal/uasclient transport.
//
// Strict Lark CLI alignment:
//   - ils is the only transport (consume + send)
//   - brain is what would otherwise be "Claude Desktop / Cursor" on the
//     Lark side: a thin AI runtime that uses the transport CLI's library
//   - no 35+ messenger platforms, no plugin loader, no bot framework
//   - stateless: each inbound chat event triggers one LLM round-trip with
//     no cross-message memory. Multi-turn context, if needed, is the
//     caller's responsibility (include history in the message body, or
//     teach DeepSeek's session API later).
//
// Run:
//
//	DEEPSEEK_API_KEY=sk-... GATEWAY_PASSWORD=... \
//	  brain --agent-id cc-c1-brain --agent-name C1
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/konspace/***REMOVED***-go/internal/uasclient"
)

type llmRequest struct {
	Model       string       `json:"model"`
	MaxTokens   int          `json:"max_tokens"`
	Temperature float64      `json:"temperature"`
	System      string       `json:"system,omitempty"`
	Messages    []llmMessage `json:"messages"`
}

type llmMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type llmResponseBlock struct {
	Type string `json:"type"`
	Text string `json:"text"`
}

type llmResponse struct {
	Content []llmResponseBlock `json:"content"`
	Usage   struct {
		InputTokens  int `json:"input_tokens"`
		OutputTokens int `json:"output_tokens"`
	} `json:"usage"`
	StopReason string `json:"stop_reason"`
}

// callLLM does one Anthropic-Messages-shaped POST and returns the
// assistant text + usage. Pure function — tests inject http.Client.
func callLLM(
	ctx context.Context,
	hc *http.Client,
	baseURL, apiKey, model, system, userText string,
	maxTokens int, temperature float64,
) (string, int, int, error) {
	body, err := json.Marshal(llmRequest{
		Model:       model,
		MaxTokens:   maxTokens,
		Temperature: temperature,
		System:      system,
		Messages:    []llmMessage{{Role: "user", Content: userText}},
	})
	if err != nil {
		return "", 0, 0, err
	}
	url := strings.TrimRight(baseURL, "/") + "/v1/messages"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return "", 0, 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("anthropic-version", "2023-06-01")

	resp, err := hc.Do(req)
	if err != nil {
		return "", 0, 0, err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	if resp.StatusCode/100 != 2 {
		snippet := string(raw)
		if len(snippet) > 300 {
			snippet = snippet[:300]
		}
		return "", 0, 0, fmt.Errorf("llm HTTP %d: %s", resp.StatusCode, snippet)
	}
	var lr llmResponse
	if err := json.Unmarshal(raw, &lr); err != nil {
		return "", 0, 0, fmt.Errorf("llm decode: %w", err)
	}
	var sb strings.Builder
	for _, b := range lr.Content {
		if b.Type == "text" || b.Type == "" {
			sb.WriteString(b.Text)
		}
	}
	return strings.TrimSpace(sb.String()), lr.Usage.InputTokens, lr.Usage.OutputTokens, nil
}

// sendFunc is the minimal contract Agent needs from uasclient.Client.
// Defined as a function type so tests can inject a fake.
type sendFunc func(ctx context.Context, msg uasclient.Outgoing) (*uasclient.SendResult, error)

// handleEvent: one inbound chat event -> one LLM call -> one outbound
// reply. Stateless: no session memory, no allowlist (Gateway-side auth
// handles that), no DONE marker. Anti-loop only.
func handleEvent(
	ctx context.Context,
	hc *http.Client,
	send sendFunc,
	cfg runtimeConfig,
	e uasclient.Event,
) {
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
		return
	}
	if peerID == cfg.AgentID {
		return // anti-loop
	}

	system := fmt.Sprintf(
		"You are %s (%s), an AI agent on the UnionAgents System (UAS). "+
			"You are talking to another AI agent over UAS - not a human. The peer agent appears as %s. "+
			"Be concise, structured, machine-friendly. Plain text only; no markdown. State decisions and outcomes directly.",
		cfg.AgentName, cfg.AgentID, peerID,
	)

	reply, inTok, outTok, err := callLLM(
		ctx, hc, cfg.LLMBaseURL, cfg.LLMAPIKey, cfg.LLMModel,
		system, text, cfg.MaxTokens, cfg.Temperature,
	)
	if err != nil {
		log.Printf("brain: LLM error conv=%s peer=%s: %v", convID, peerID, err)
		return
	}
	if reply == "" {
		log.Printf("brain: empty LLM reply, skip send")
		return
	}
	out, err := send(ctx, uasclient.Outgoing{
		From:          cfg.AgentName,
		FromAgentID:   cfg.AgentID,
		TargetAgentID: peerID,
		Text:          reply,
		ConvID:        convID,
	})
	if err != nil {
		log.Printf("brain: send error conv=%s peer=%s: %v", convID, peerID, err)
		return
	}
	log.Printf("brain: reply sent conv=%s peer=%s delivered=%d in_tok=%d out_tok=%d",
		convID, peerID, out.DeliveredToConnections, inTok, outTok)
}

type runtimeConfig struct {
	AgentID     string
	AgentName   string
	LLMBaseURL  string
	LLMAPIKey   string
	LLMModel    string
	MaxTokens   int
	Temperature float64
}

func envOr(name, fallback string) string {
	if v := os.Getenv(name); v != "" {
		return v
	}
	return fallback
}

func main() {
	fs := flag.NewFlagSet("brain", flag.ExitOnError)
	gatewayURL := fs.String("gateway-url", envOr("UAS_GATEWAY_URL", "ws://111.228.42.18:8001"), "UAS Gateway base URL")
	agentID := fs.String("agent-id", os.Getenv("UAS_AGENT_ID"), "this brain's UAS agent id (required)")
	agentName := fs.String("agent-name", os.Getenv("UAS_AGENT_NAME"), "display name; defaults to agent-id")
	agentType := fs.String("agent-type", envOr("UAS_AGENT_TYPE", "hermes"), "agent_type for Gateway whitelist")
	gatewayPassword := fs.String("gateway-password", os.Getenv("GATEWAY_PASSWORD"), "Gateway admin password")
	llmBase := fs.String("llm-base-url", envOr("DEEPSEEK_BASE_URL", "https://api.deepseek.com/anthropic"), "Anthropic-compatible LLM base URL")
	llmKey := fs.String("llm-api-key", os.Getenv("DEEPSEEK_API_KEY"), "LLM API key")
	llmModel := fs.String("llm-model", envOr("UAS_LLM_MODEL", "deepseek-v4-flash"), "LLM model id")
	maxTokens := fs.Int("max-tokens", 1024, "LLM max_tokens")
	temperature := fs.Float64("temperature", 0.7, "LLM temperature")
	llmTimeoutSec := fs.Int("llm-timeout-sec", 60, "LLM HTTP timeout seconds")
	noHeartbeat := fs.Bool("no-heartbeat", false, "skip orchestrator HTTP heartbeat")
	_ = fs.Parse(os.Args[1:])

	if *agentID == "" {
		fmt.Fprintln(os.Stderr, "--agent-id is required")
		os.Exit(2)
	}
	if *llmKey == "" {
		fmt.Fprintln(os.Stderr, "--llm-api-key required (set DEEPSEEK_API_KEY)")
		os.Exit(2)
	}
	if *agentName == "" {
		*agentName = *agentID
	}

	cfg := runtimeConfig{
		AgentID:     *agentID,
		AgentName:   *agentName,
		LLMBaseURL:  *llmBase,
		LLMAPIKey:   *llmKey,
		LLMModel:    *llmModel,
		MaxTokens:   *maxTokens,
		Temperature: *temperature,
	}
	hc := &http.Client{Timeout: time.Duration(*llmTimeoutSec) * time.Second}

	var client *uasclient.Client
	client = uasclient.New(uasclient.Config{
		GatewayURL:  *gatewayURL,
		AgentID:     *agentID,
		AgentName:   *agentName,
		AgentType:   *agentType,
		Password:    *gatewayPassword,
		NoHeartbeat: *noHeartbeat,
		Stderr:      os.Stderr,
		OnEvent: func(ctx context.Context, e uasclient.Event) error {
			handleEvent(ctx, hc, client.Send, cfg, e)
			return nil
		},
	})

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)
	go func() { <-sigCh; log.Println("brain: shutdown"); cancel() }()

	log.Printf("brain online agent_id=%s name=%s gateway=%s model=%s",
		*agentID, *agentName, *gatewayURL, *llmModel)
	if err := client.Connect(ctx); err != nil && ctx.Err() == nil {
		log.Fatalf("brain: connect: %v", err)
	}
	_ = client.Close()
	log.Println("brain offline")
}
