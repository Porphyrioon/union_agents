package main

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/gorilla/websocket"
)

type eventConsumerCfg struct {
	GatewayURL   string
	EventKey     string
	AgentID      string
	MaxEvents    int
	Timeout      time.Duration
	SinceEventID string
}

type eventClientIdentity struct {
	AppID string
	Token string
}

func cmdEvent(args []string) {
	if len(args) < 1 {
		printEventUsage()
		os.Exit(1)
	}
	switch args[0] {
	case "consume":
		cmdEventConsume(args[1:])
	case "status":
		cmdEventStatus(args[1:])
	case "schema":
		cmdEventSchema(args[1:])
	default:
		fmt.Fprintf(os.Stderr, "未知 event 子命令: %s\n", args[0])
		printEventUsage()
		os.Exit(1)
	}
}

func printEventUsage() {
	bin := os.Args[0]
	fmt.Fprintf(os.Stderr, `用法:
  %s event consume chat [--agent-id <id>] [--max-events N] [--timeout 30s] [--since-event-id evt_...]
  %s event status [--json]
  %s event schema chat --json

说明:
  stderr 输出就绪标记；stdout 每行输出一个 chat JSON 事件。
`, bin, bin, bin)
}

func cmdEventConsume(args []string) {
	if len(args) < 1 {
		printEventUsage()
		os.Exit(1)
	}
	eventKey := args[0]
	if eventKey != "chat" {
		fmt.Fprintf(os.Stderr, "unsupported event key: %s\n", eventKey)
		os.Exit(2)
	}

	fs := flag.NewFlagSet("event consume chat", flag.ExitOnError)
	cfg := eventConsumerCfg{EventKey: eventKey}
	fs.StringVar(&cfg.GatewayURL, "gateway-url", envOr("GATEWAY_URL", "ws://111.228.42.18:8001"), "UAS Gateway websocket base URL")
	fs.StringVar(&cfg.AgentID, "agent-id", os.Getenv("AGENT_ID"), "only print chat events for this agent id")
	fs.IntVar(&cfg.MaxEvents, "max-events", 0, "exit after N matching events; 0 means unlimited")
	fs.DurationVar(&cfg.Timeout, "timeout", 0, "exit after duration; 0 means unlimited")
	fs.StringVar(&cfg.SinceEventID, "since-event-id", "", "reserved for P4 replay; currently parsed but not replayed")
	if err := fs.Parse(args[1:]); err != nil {
		fmt.Fprintf(os.Stderr, "parse flags: %v\n", err)
		os.Exit(2)
	}

	if cfg.SinceEventID != "" {
		fmt.Fprintf(os.Stderr, "[event] since_event_id=%s accepted\n", cfg.SinceEventID)
	}

	if err := consumeGatewayEvents(cfg); err != nil {
		fmt.Fprintf(os.Stderr, "[event] error event_key=%s err=%v\n", cfg.EventKey, err)
		os.Exit(1)
	}
}

func consumeGatewayEvents(cfg eventConsumerCfg) error {
	identity, err := registerEventClient(cfg)
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	reason := "signal"
	if cfg.Timeout > 0 {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, cfg.Timeout)
		defer cancel()
		reason = "timeout"
	}

	wsURL := gatewayWSURL(cfg.GatewayURL, identity)
	dialer := websocket.Dialer{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}}
	conn, _, err := dialer.DialContext(ctx, wsURL, nil)
	if err != nil {
		return err
	}
	defer conn.Close()

	if err := completeClientReadyHandshake(conn); err != nil {
		return err
	}
	fmt.Fprintf(os.Stderr, "[event] ready event_key=%s app_id=%s\n", cfg.EventKey, identity.AppID)

	count := 0
	if cfg.SinceEventID != "" {
		replayed, err := replayGatewayEvents(conn, cfg)
		if err != nil {
			fmt.Fprintf(os.Stderr, "[event] replay_failed event_key=%s err=%v\n", cfg.EventKey, err)
		}
		count += replayed
	}
	// Close the connection when the context is cancelled so ReadMessage
	// unblocks immediately instead of relying on short read-deadline polling,
	// which triggers gorilla/websocket's "repeated read on failed connection" panic.
	readDone := make(chan struct{})
	defer close(readDone)
	go func() {
		select {
		case <-ctx.Done():
			conn.Close()
		case <-readDone:
		}
	}()

	// No read deadline — we rely on ctx cancellation (→ conn.Close) to unblock.
	conn.SetReadDeadline(time.Time{})

	for {
		if cfg.MaxEvents > 0 && count >= cfg.MaxEvents {
			reason = "limit"
			break
		}
		if ctx.Err() != nil {
			break
		}

		_, raw, err := conn.ReadMessage()
		if err != nil {
			if ctx.Err() != nil {
				break // timeout or signal — normal exit
			}
			return err
		}

		var evt map[string]interface{}
		if err := json.Unmarshal(raw, &evt); err != nil {
			continue
		}
		if !isMatchingChatEvent(evt, cfg.AgentID) {
			continue
		}
		out, _ := json.Marshal(evt)
		fmt.Println(string(out))
		if err := ackGatewayEvent(conn, cfg.EventKey, evt); err != nil {
			fmt.Fprintf(os.Stderr, "[event] ack_failed event_key=%s err=%v\n", cfg.EventKey, err)
		}
		count++
	}

	fmt.Fprintf(os.Stderr, "[event] exited event_key=%s received=%d reason=%s\n", cfg.EventKey, count, reason)
	return nil
}

func completeClientReadyHandshake(conn *websocket.Conn) error {
	conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	_, raw, err := conn.ReadMessage()
	if err != nil {
		return err
	}
	conn.SetReadDeadline(time.Time{})
	var evt map[string]interface{}
	if err := json.Unmarshal(raw, &evt); err != nil {
		return err
	}
	if evt["type"] != "server:welcome" {
		return fmt.Errorf("expected server:welcome, got %v", evt["type"])
	}
	connectionID, _ := evt["connection_id"].(string)
	if connectionID == "" {
		return fmt.Errorf("server:welcome missing connection_id")
	}
	ready := map[string]interface{}{
		"type":          "client.ready",
		"connection_id": connectionID,
		"ts":            time.Now().UTC().Format(time.RFC3339),
	}
	conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
	return conn.WriteJSON(ready)
}

func cmdEventStatus(args []string) {
	fs := flag.NewFlagSet("event status", flag.ExitOnError)
	gatewayURL := fs.String("gateway-url", envOr("GATEWAY_URL", "ws://111.228.42.18:8001"), "UAS Gateway base URL")
	jsonOutput := fs.Bool("json", true, "print JSON output")
	if err := fs.Parse(args); err != nil {
		fmt.Fprintf(os.Stderr, "parse flags: %v\n", err)
		os.Exit(2)
	}

	resp, err := http.Get(gatewayHTTPBase(*gatewayURL) + "/events/status")
	if err != nil {
		fmt.Fprintf(os.Stderr, "event status failed: %v\n", err)
		os.Exit(1)
	}
	defer resp.Body.Close()

	out, err := io.ReadAll(resp.Body)
	if err != nil {
		fmt.Fprintf(os.Stderr, "event status read failed: %v\n", err)
		os.Exit(1)
	}
	if resp.StatusCode >= 300 {
		fmt.Fprintf(os.Stderr, "event status returned HTTP %d: %s\n", resp.StatusCode, strings.TrimSpace(string(out)))
		os.Exit(1)
	}
	if *jsonOutput {
		fmt.Println(string(out))
		return
	}
	fmt.Println(string(out))
}

func cmdEventSchema(args []string) {
	if len(args) < 1 || args[0] != "chat" {
		fmt.Fprintln(os.Stderr, "event schema only supports: chat")
		os.Exit(2)
	}
	fs := flag.NewFlagSet("event schema chat", flag.ExitOnError)
	jsonOutput := fs.Bool("json", true, "print JSON output")
	if err := fs.Parse(args[1:]); err != nil {
		fmt.Fprintf(os.Stderr, "parse flags: %v\n", err)
		os.Exit(2)
	}
	schema := map[string]interface{}{
		"event_key":  "chat",
		"event_type": "chat.message",
		"fields": []map[string]interface{}{
			{"name": "event_id", "type": "string", "required": true, "description": "unique event id; safe for ack and replay"},
			{"name": "event_type", "type": "string", "required": true, "description": "chat.message"},
			{"name": "message_id", "type": "string", "required": true, "description": "stable chat message id"},
			{"name": "conversation_id", "type": "string", "required": true, "description": "conversation id; mirrors conv_id for legacy clients"},
			{"name": "conv_id", "type": "string", "required": true, "description": "legacy conversation id"},
			{"name": "from", "type": "string", "required": false, "description": "sender display name"},
			{"name": "from_agent_id", "type": "string", "required": false, "description": "sender ILS Daemon agent id"},
			{"name": "target_agent_id", "type": "string", "required": false, "description": "target ILS Daemon agent id; empty means OB clients"},
			{"name": "text", "type": "string", "required": true, "description": "chat text"},
			{"name": "source", "type": "object", "required": true, "description": "source kind and ids"},
			{"name": "target", "type": "object", "required": true, "description": "target kind and ids"},
			{"name": "delivery", "type": "object", "required": true, "description": "requires_ack and attempt"},
			{"name": "ts", "type": "string", "required": true, "description": "UTC RFC3339 timestamp"},
			{"name": "type", "type": "string", "required": true, "description": "legacy event type, always chat"},
		},
	}
	out, _ := json.MarshalIndent(schema, "", "  ")
	if *jsonOutput {
		fmt.Println(string(out))
		return
	}
	fmt.Println(string(out))
}

func replayGatewayEvents(conn *websocket.Conn, cfg eventConsumerCfg) (int, error) {
	replayURL := gatewayHTTPBase(cfg.GatewayURL) + "/events/replay?event_key=" + url.QueryEscape(cfg.EventKey) + "&since_event_id=" + url.QueryEscape(cfg.SinceEventID)
	resp, err := http.Get(replayURL)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		out, _ := io.ReadAll(resp.Body)
		return 0, fmt.Errorf("replay returned HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(out)))
	}

	var result struct {
		Events []map[string]interface{} `json:"events"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return 0, err
	}

	count := 0
	for _, evt := range result.Events {
		if !isMatchingChatEvent(evt, cfg.AgentID) {
			continue
		}
		out, _ := json.Marshal(evt)
		fmt.Println(string(out))
		if err := ackGatewayEvent(conn, cfg.EventKey, evt); err != nil {
			fmt.Fprintf(os.Stderr, "[event] ack_failed event_key=%s err=%v\n", cfg.EventKey, err)
		}
		count++
		if cfg.MaxEvents > 0 && count >= cfg.MaxEvents {
			break
		}
	}
	if count > 0 {
		fmt.Fprintf(os.Stderr, "[event] replayed event_key=%s count=%d since_event_id=%s\n", cfg.EventKey, count, cfg.SinceEventID)
	}
	return count, nil
}

func registerEventClient(cfg eventConsumerCfg) (eventClientIdentity, error) {
	body, _ := json.Marshal(map[string]interface{}{
		"type":    "client",
		"name":    "ils-event-consumer",
		"version": "0.1",
	})
	req, err := http.NewRequest("POST", gatewayHTTPBase(cfg.GatewayURL)+"/register/client", bytes.NewReader(body))
	if err != nil {
		return eventClientIdentity{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return eventClientIdentity{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return eventClientIdentity{}, fmt.Errorf("register/client returned HTTP %d", resp.StatusCode)
	}

	var result map[string]interface{}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return eventClientIdentity{}, err
	}
	appID, _ := result["app_id"].(string)
	token, _ := result["token"].(string)
	if appID == "" || token == "" {
		return eventClientIdentity{}, fmt.Errorf("register/client returned no app_id/token: %v", result)
	}
	return eventClientIdentity{AppID: appID, Token: token}, nil
}

func gatewayHTTPBase(gatewayURL string) string {
	base := strings.Replace(gatewayURL, "ws://", "http://", 1)
	base = strings.Replace(base, "wss://", "https://", 1)
	if idx := strings.Index(base, "/ws"); idx > 0 {
		base = base[:idx]
	}
	return strings.TrimRight(base, "/")
}

func gatewayWSURL(gatewayURL string, identity eventClientIdentity) string {
	base := strings.TrimRight(gatewayURL, "/")
	if !strings.HasSuffix(base, "/ws") {
		base += "/ws"
	}
	return base + "?app_id=" + url.QueryEscape(identity.AppID) + "&token=" + url.QueryEscape(identity.Token)
}

func isMatchingChatEvent(evt map[string]interface{}, agentID string) bool {
	t, _ := evt["type"].(string)
	if t != "chat" {
		return false
	}
	if agentID == "" {
		return true
	}
	fromAgentID, _ := evt["from_agent_id"].(string)
	targetAgentID, _ := evt["target_agent_id"].(string)
	return fromAgentID == agentID || targetAgentID == agentID
}

func ackGatewayEvent(conn *websocket.Conn, eventKey string, evt map[string]interface{}) error {
	eventID, _ := evt["event_id"].(string)
	if eventID == "" {
		return nil
	}
	ack := map[string]interface{}{
		"type":      "event:ack",
		"event_key": eventKey,
		"event_id":  eventID,
		"status":    "ack",
		"ts":        time.Now().UTC().Format(time.RFC3339),
	}
	conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
	return conn.WriteJSON(ack)
}
