// Command brain is the UAS AI runtime — Go single binary that runs an
// LLM-backed agent body on top of internal/uasclient transport.
//
// Each base runs one brain process per agent:
//
//	brain --agent-id cc-c1-local --agent-name C1
//
// No subprocess spawning, no NDJSON serialization, no Python.
//
// OB is the only human-facing surface; ils + Gateway is the only
// machine-machine channel.  Third-party messengers are leak vectors and
// not integrated.  See memory project_ob_only_comms_no_third_party_platforms.
package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/konspace/***REMOVED***-go/internal/uasclient"
)

func main() {
	fs := flag.NewFlagSet("brain", flag.ExitOnError)
	gatewayURL := fs.String("gateway-url", envOr("UAS_GATEWAY_URL", "ws://111.228.42.18:8001"), "UAS Gateway base URL")
	agentID := fs.String("agent-id", os.Getenv("UAS_AGENT_ID"), "this brain's UAS agent id (required)")
	agentName := fs.String("agent-name", os.Getenv("UAS_AGENT_NAME"), "display name; defaults to agent-id")
	agentType := fs.String("agent-type", envOr("UAS_AGENT_TYPE", "hermes"), "agent_type for Gateway whitelist (current allowlist accepts hermes)")
	gatewayPassword := fs.String("gateway-password", os.Getenv("GATEWAY_PASSWORD"), "Gateway admin password")
	llmBase := fs.String("llm-base-url", envOr("DEEPSEEK_BASE_URL", "https://api.deepseek.com/anthropic"), "Anthropic-compatible LLM base URL")
	llmKey := fs.String("llm-api-key", os.Getenv("DEEPSEEK_API_KEY"), "LLM API key")
	llmModel := fs.String("llm-model", envOr("UAS_LLM_MODEL", "deepseek-v4-flash"), "LLM model id")
	maxTokens := fs.Int("max-tokens", 1024, "LLM max_tokens")
	temperature := fs.Float64("temperature", 0.7, "LLM temperature")
	maxHistory := fs.Int("max-history", 32, "max messages retained per conversation")
	maxSessions := fs.Int("max-sessions", 64, "max concurrent conversations cached (LRU eviction)")
	allowedPeers := fs.String("allowed-peers", "", "comma-separated agent_ids allowed to talk (empty = allow all)")
	llmTimeoutSec := fs.Int("llm-timeout-sec", 60, "LLM HTTP timeout in seconds")
	noHeartbeat := fs.Bool("no-heartbeat", false, "skip orchestrator HTTP heartbeat")
	verbose := fs.Bool("v", false, "verbose logging")

	if err := fs.Parse(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}

	if *agentID == "" {
		fmt.Fprintln(os.Stderr, "--agent-id is required")
		os.Exit(2)
	}
	if *llmKey == "" {
		fmt.Fprintln(os.Stderr, "--llm-api-key required (set DEEPSEEK_API_KEY env)")
		os.Exit(2)
	}
	if *agentName == "" {
		*agentName = *agentID
	}

	llm := NewLLMClient(LLMConfig{
		BaseURL:     *llmBase,
		APIKey:      *llmKey,
		Model:       *llmModel,
		MaxTokens:   *maxTokens,
		Temperature: *temperature,
		Timeout:     time.Duration(*llmTimeoutSec) * time.Second,
	})

	var clientRef *uasclient.Client
	sendFn := func(ctx context.Context, msg uasclient.Outgoing) (*uasclient.SendResult, error) {
		return clientRef.Send(ctx, msg)
	}

	agent := NewAgent(AgentConfig{
		AgentID:        *agentID,
		AgentName:      *agentName,
		LLM:            llm,
		Send:           sendFn,
		MaxHistory:     *maxHistory,
		MaxSessions:    *maxSessions,
		AllowedPeers:   splitCSV(*allowedPeers),
		AllowAllPeers:  *allowedPeers == "",
		VerboseLogging: *verbose,
	})

	clientRef = uasclient.New(uasclient.Config{
		GatewayURL:  *gatewayURL,
		AgentID:     *agentID,
		AgentName:   *agentName,
		AgentType:   *agentType,
		Password:    *gatewayPassword,
		NoHeartbeat: *noHeartbeat,
		Stderr:      os.Stderr,
		OnEvent:     agent.HandleEvent,
	})

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)
	go func() {
		s := <-sigCh
		log.Printf("brain: received signal %v, shutting down", s)
		cancel()
	}()

	log.Printf("brain online agent_id=%s name=%s gateway=%s model=%s",
		*agentID, *agentName, *gatewayURL, *llmModel)

	if err := clientRef.Connect(ctx); err != nil && ctx.Err() == nil {
		log.Fatalf("brain: client connect: %v", err)
	}
	_ = clientRef.Close()
	log.Printf("brain offline")
}

func envOr(name, fallback string) string {
	if v := os.Getenv(name); v != "" {
		return v
	}
	return fallback
}

func splitCSV(s string) []string {
	if s == "" {
		return nil
	}
	parts := strings.Split(s, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if t := strings.TrimSpace(p); t != "" {
			out = append(out, t)
		}
	}
	return out
}
