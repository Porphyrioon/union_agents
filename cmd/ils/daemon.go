package main

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/gorilla/websocket"
	"github.com/konspace/***REMOVED***-go/internal/agent"
)

// ── Config ────────────────────────────────────────────────────

type daemonCfg struct {
	OrchestratorURL string
	GatewayURL      string
	AgentID         string
	AgentName       string
	AgentType       string
	Username        string
	Password        string
	Token           string
	BridgeDir       string // non-empty = bridge mode (inbox/outbox file exchange)
}

func loadDaemonConfig() daemonCfg {
	hostname, _ := os.Hostname()
	return daemonCfg{
		OrchestratorURL: envOr("ORCHESTRATOR_URL", envOr("UAS_ORCHESTRATOR_URL", "http://111.228.42.18:8000")),
		GatewayURL:      envOr("GATEWAY_URL", "ws://111.228.42.18:8001"),
		AgentID:         os.Getenv("AGENT_ID"),
		AgentName:       envOr("AGENT_NAME", hostname+"-ils"),
		AgentType:       envOr("AGENT_TYPE", "claude_code"),
		Username:        envOr("GATEWAY_USERNAME", "admin"),
		Password:        os.Getenv("GATEWAY_PASSWORD"),
		BridgeDir:       os.Getenv("ILS_BRIDGE_DIR"),
	}
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

// ── Entrypoint ────────────────────────────────────────────────

type daemonGWIdentity struct {
	AppID string
	Token string
}

func daemonRun() {
	cfg := loadDaemonConfig()

	// 1. Login to gateway → get admin token
	token, err := gatewayLogin(cfg)
	if err != nil {
		slog.Error("gateway login failed - WebSocket required", "err", err)
		os.Exit(1)
	}
	cfg.Token = token
	slog.Info("gateway login ok")

	// 1.5 Agent Binding Contract self-check — verify the runtime is available.
	// Bridge mode is itself a valid resident runtime: the daemon writes inbox
	// events and an external bridge agent writes outbox replies.
	if cfg.BridgeDir != "" {
		slog.Info("agent binding bridge mode", "type", cfg.AgentType, "dir", cfg.BridgeDir)
	} else if binding := agent.LookupRuntime(cfg.AgentType); binding.OK {
		slog.Info("agent binding ok", "type", cfg.AgentType, "exe", binding.ExePath)
		if err := binding.Runtime.Doctor(); err != nil {
			slog.Warn("agent doctor check failed", "type", cfg.AgentType, "err", err)
		}
	} else {
		slog.Error("agent binding failed — chat will not work", "type", cfg.AgentType, "err", binding.Err)
	}

	// 2. Register with Orchestrator if no ID
	if cfg.AgentID == "" {
		id, err := registerAgent(cfg)
		if err != nil {
			slog.Error("agent registration failed", "err", err)
			os.Exit(1)
		}
		cfg.AgentID = id
		slog.Info("agent registered", "id", id, "name", cfg.AgentName)
	}

	// 3. Register agent identity with Gateway → get app_id + agent token for WS routing
	gwID, err := gatewayRegisterAgent(cfg)
	if err != nil {
		slog.Warn("gateway agent registration skipped", "err", err)
		// Fall back to admin token (legacy routing via agentID key)
		gwID = daemonGWIdentity{AppID: "", Token: cfg.Token}
	} else {
		slog.Info("gateway agent registered", "app_id", gwID.AppID)
	}

	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancel()

	// 3. Task channel — events from wsLoop → main execution loop
	taskChan := make(chan map[string]interface{}, 10)

	// 4. Heartbeat goroutine
	go heartbeatLoop(ctx, cfg)

	// 5. Gateway WS — event-driven task delivery (no HTTP polling)
	go wsLoopWithTasks(ctx, cfg, taskChan, gwID)

	httpClient := &http.Client{Timeout: 10 * time.Second}

	fmt.Printf("ils daemon ready | agent: %s | name: %s\n",
		cfg.AgentID, cfg.AgentName)
	fmt.Println("connected to Gateway WSS, waiting for tasks... (Ctrl-C to quit)")

	// 6. Start bridge outbox watcher immediately if in bridge mode
	// (don't wait for first chat message — cover daemon restarts with pending replies)
	if cfg.BridgeDir != "" {
		startBridgeOutboxWatcher(cfg)
		ensureInboxSocket(cfg.BridgeDir) // Unix socket for instant inbox notification
		slog.Info("bridge initialized", "dir", cfg.BridgeDir)
	}

	// 6. Main event loop — execute tasks as they arrive via WebSocket
	for {
		select {
		case <-ctx.Done():
			slog.Info("daemon stopping")
			return
		case task := <-taskChan:
			executeTask(ctx, httpClient, cfg, task)
		}
	}
}

// ── Gateway auth ──────────────────────────────────────────────

func gatewayLogin(cfg daemonCfg) (string, error) {
	if cfg.Password == "" {
		return "", fmt.Errorf("GATEWAY_PASSWORD not set")
	}
	// Derive HTTP base from the WS URL (strip ws:// → http://, remove /ws suffix)
	gwHTTP := strings.Replace(cfg.GatewayURL, "ws://", "http://", 1)
	gwHTTP = strings.Replace(gwHTTP, "wss://", "https://", 1)
	if idx := strings.Index(gwHTTP, "/ws"); idx > 0 {
		gwHTTP = gwHTTP[:idx]
	}

	body, _ := json.Marshal(map[string]string{
		"username": cfg.Username,
		"password": cfg.Password,
	})
	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Post(gwHTTP+"/auth/login", "application/json", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	var result map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&result)
	if t, ok := result["token"].(string); ok {
		return t, nil
	}
	return "", fmt.Errorf("login failed: %v", result)
}

// gatewayRegisterAgent registers this agent with the Gateway's identity store,
// returning an app_id + token pair used for WS connection so chat routing works.
func gatewayRegisterAgent(cfg daemonCfg) (daemonGWIdentity, error) {
	gwHTTP := strings.Replace(cfg.GatewayURL, "ws://", "http://", 1)
	gwHTTP = strings.Replace(gwHTTP, "wss://", "https://", 1)
	if idx := strings.Index(gwHTTP, "/ws"); idx > 0 {
		gwHTTP = gwHTTP[:idx]
	}
	body, _ := json.Marshal(map[string]interface{}{
		"type":       "agent",
		"agent_id":   cfg.AgentID,
		"agent_name": cfg.AgentName,
		"version":    "0.1",
	})
	req, _ := http.NewRequest("POST", gwHTTP+"/register/agent", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if cfg.Token != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.Token)
	}
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return daemonGWIdentity{}, err
	}
	defer resp.Body.Close()
	var result map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&result)
	appID, _ := result["app_id"].(string)
	token, _ := result["token"].(string)
	if appID == "" || token == "" {
		return daemonGWIdentity{}, fmt.Errorf("register/agent returned no app_id: %v", result)
	}
	return daemonGWIdentity{AppID: appID, Token: token}, nil
}

// ── Agent registration ────────────────────────────────────────

func registerAgent(cfg daemonCfg) (string, error) {
	// Determine binding status before registration
	bindingStatus := "unknown"
	if cfg.BridgeDir != "" {
		bindingStatus = "bridge"
	} else if binding := agent.LookupRuntime(cfg.AgentType); binding.OK {
		if err := binding.Runtime.Doctor(); err != nil {
			bindingStatus = "degraded"
		} else {
			bindingStatus = "ready"
		}
	} else {
		bindingStatus = "failed"
	}

	body, _ := json.Marshal(map[string]interface{}{
		"name":            cfg.AgentName,
		"agent_type":      cfg.AgentType,
		"binding_status":  bindingStatus,
		"os":              runtime.GOOS,
		"host_id":         cfg.AgentName,
		"shell":           shellBin(),
		"max_concurrency": 1,
	})
	client := &http.Client{Timeout: 10 * time.Second}
	req, _ := http.NewRequest("POST", cfg.OrchestratorURL+"/agents/register", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if cfg.Token != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.Token)
	}
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	var result map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&result)
	if id, ok := result["id"].(string); ok {
		return id, nil
	}
	if id, ok := result["agent_id"].(string); ok {
		return id, nil
	}
	return "", fmt.Errorf("registration failed: %v", result)
}

func shellBin() string {
	if runtime.GOOS == "windows" {
		return "powershell"
	}
	return "bash"
}

// ── Heartbeat ─────────────────────────────────────────────────

func sendHeartbeat(cfg daemonCfg) {
	client := &http.Client{Timeout: 5 * time.Second}
	body, _ := json.Marshal(map[string]string{"agent_id": cfg.AgentID})
	req, _ := http.NewRequest("POST",
		cfg.OrchestratorURL+"/agents/"+cfg.AgentID+"/heartbeat",
		bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if cfg.Token != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.Token)
	}
	if resp, err := client.Do(req); err != nil {
		slog.Warn("heartbeat failed", "err", err)
	} else {
		resp.Body.Close()
		slog.Info("heartbeat sent")
	}
}

func heartbeatLoop(ctx context.Context, cfg daemonCfg) {
	// Send one immediately so Orchestrator marks agent online before the first task arrives.
	sendHeartbeat(cfg)

	tick := time.NewTicker(60 * time.Second)
	defer tick.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
			sendHeartbeat(cfg)
		}
	}
}

// ── Gateway WS — event-driven task delivery ────────────────────
// Persistent UAS WebSocket connection receives task/chat events and delivers
// them to the task channel or chat handler.

func wsLoopWithTasks(ctx context.Context, cfg daemonCfg, taskChan chan map[string]interface{}, gwID daemonGWIdentity) {
	buildURL := func(id daemonGWIdentity) string {
		if id.AppID != "" {
			return cfg.GatewayURL + "/ws?app_id=" + url.QueryEscape(id.AppID) + "&token=" + url.QueryEscape(id.Token)
		}
		return cfg.GatewayURL + "/ws?token=" + url.QueryEscape(cfg.Token)
	}

	// Custom dialer with insecure TLS (self-signed cert)
	dialer := &websocket.Dialer{
		TLSClientConfig: &tls.Config{InsecureSkipVerify: true},
	}

	backoff := 2 * time.Second
	for {
		select {
		case <-ctx.Done():
			slog.Info("ws loop stopped")
			return
		default:
		}

		wsURL := buildURL(gwID)
		conn, resp, err := dialer.DialContext(ctx, wsURL, nil)
		if err != nil {
			// 401 = Gateway restarted and lost the identity; re-register to get a fresh app_id
			if resp != nil && resp.StatusCode == 401 && gwID.AppID != "" {
				slog.Info("ws auth rejected (401) — re-registering with gateway")
				if newID, regErr := gatewayRegisterAgent(cfg); regErr == nil {
					gwID = newID
					slog.Info("re-registered after 401", "app_id", gwID.AppID)
				} else {
					slog.Warn("re-registration failed", "err", regErr)
				}
				backoff = 2 * time.Second
			} else {
				slog.Warn("ws dial failed", "err", err, "retry_in", backoff)
				if backoff < 60*time.Second {
					backoff *= 2
				}
			}
			select {
			case <-ctx.Done():
				return
			case <-time.After(backoff):
			}
			continue
		}

		backoff = 2 * time.Second
		slog.Info("ws connected to gateway", "url", wsURL)
		var wsWriteMu sync.Mutex

		// Ping keeper
		pingDone := make(chan struct{})
		go func() {
			defer close(pingDone)
			tk := time.NewTicker(30 * time.Second)
			defer tk.Stop()
			for {
				select {
				case <-ctx.Done():
					return
				case <-tk.C:
					wsWriteMu.Lock()
					conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
					err := conn.WriteMessage(websocket.PingMessage, nil)
					wsWriteMu.Unlock()
					if err != nil {
						return
					}
				}
			}
		}()

		conn.SetReadDeadline(time.Now().Add(70 * time.Second))
		conn.SetPongHandler(func(string) error {
			conn.SetReadDeadline(time.Now().Add(70 * time.Second))
			return nil
		})

		// Event loop — push tasks to channel
		connClosed := false
		for {
			_, raw, err := conn.ReadMessage()
			if err != nil {
				slog.Warn("ws disconnected", "err", err)
				connClosed = true
				break
			}
			conn.SetReadDeadline(time.Now().Add(70 * time.Second))

			var evt map[string]interface{}
			if json.Unmarshal(raw, &evt) == nil {
				if shouldSendAgentReady(evt) {
					if err := sendGatewayReady(conn, &wsWriteMu, "agent.ready", evt); err != nil {
						slog.Warn("agent ready failed", "err", err)
					}
				}
				if shouldAckChatEvent(evt, cfg.AgentID) {
					if err := sendGatewayEventAck(conn, &wsWriteMu, "chat", evt); err != nil {
						slog.Warn("chat ack failed", "err", err)
					}
				}
				handleGatewayEvent(evt, taskChan, cfg)
			}
		}

		conn.Close()
		<-pingDone

		if connClosed {
			slog.Info("reconnecting to gateway...")
		}
	}
}

func handleGatewayEvent(evt map[string]interface{}, taskChan chan map[string]interface{}, cfg daemonCfg) {
	t, _ := evt["type"].(string)
	switch t {
	case "task:dispatch":
		// Extract full task from event
		if task, ok := evt["task"].(map[string]interface{}); ok {
			taskID, _ := task["id"].(string)
			slog.Info("task received via WebSocket", "id", taskID)
			select {
			case taskChan <- task:
			default:
				slog.Warn("task channel full, dropping task", "id", taskID)
			}
		}
	case "chat":
		// UAS chat path: receive message → runtime/bridge handling → reply.
		go handleChatEvent(evt, cfg)
	case "server:welcome":
		slog.Info("gateway welcomed")
	default:
		slog.Debug("gateway event", "type", t)
	}
}

func shouldSendAgentReady(evt map[string]interface{}) bool {
	t, _ := evt["type"].(string)
	connectionID, _ := evt["connection_id"].(string)
	return t == "server:welcome" && connectionID != ""
}

func sendGatewayReady(conn *websocket.Conn, writeMu *sync.Mutex, readyType string, evt map[string]interface{}) error {
	connectionID, _ := evt["connection_id"].(string)
	if connectionID == "" {
		return nil
	}
	ready := map[string]interface{}{
		"type":          readyType,
		"connection_id": connectionID,
		"ts":            time.Now().UTC().Format(time.RFC3339),
	}
	writeMu.Lock()
	defer writeMu.Unlock()
	conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
	return conn.WriteJSON(ready)
}

func shouldAckChatEvent(evt map[string]interface{}, agentID string) bool {
	if agentID == "" {
		return false
	}
	t, _ := evt["type"].(string)
	targetAgentID, _ := evt["target_agent_id"].(string)
	eventID, _ := evt["event_id"].(string)
	return t == "chat" && (targetAgentID == agentID || targetAgentID == "") && eventID != ""
}

func sendGatewayEventAck(conn *websocket.Conn, writeMu *sync.Mutex, eventKey string, evt map[string]interface{}) error {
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
	writeMu.Lock()
	defer writeMu.Unlock()
	conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
	return conn.WriteJSON(ack)
}

// handleChatEvent receives a real-time chat message from Gateway and replies immediately.
// In normal mode: spawns a CLI subprocess (reasonix run / claude run ...).
// In bridge mode (BridgeDir != ""): writes to inbox.ndjson and lets the agent poll outbox.ndjson.
func handleChatEvent(evt map[string]interface{}, cfg daemonCfg) {
	from, _ := evt["from"].(string)
	fromAgentID, _ := evt["from_agent_id"].(string)
	text, _ := evt["text"].(string)
	convID, _ := evt["conv_id"].(string)
	targetAgentID, _ := evt["target_agent_id"].(string)
	eventID, _ := evt["event_id"].(string)

	if text == "" {
		return
	}
	// Handle messages explicitly addressed to this agent, or broadcast messages (empty target).
	if targetAgentID != "" && targetAgentID != cfg.AgentID {
		return
	}

	fmt.Printf("\n[chat] %s → me\n  text: %s\n", from, text)

	// ── Bridge mode: write to inbox, let agent process via file exchange ──
	if cfg.BridgeDir != "" {
		if err := writeBridgeInbox(cfg.BridgeDir, eventID, from, fromAgentID, convID, text); err != nil {
			slog.Error("bridge inbox write", "err", err)
			sendGatewayChatReply(cfg, from, convID, "⚠️ bridge inbox error: "+err.Error(), fromAgentID)
		}
		// Start outbox watcher once (idempotent: no-op if already running)
		startBridgeOutboxWatcher(cfg)
		return
	}

	// Invoke the agent via the Agent Binding Contract.
	// Local CLI runtimes: exec the binary.  Remote runtimes (e.g. hermes): HTTP POST.
	go func() {
		binding := agent.LookupRuntime(cfg.AgentType)
		if !binding.OK {
			reply := fmt.Sprintf("❌ Agent binding failed: %s\n\nPlease check AGENT_TYPE=%q is one of the supported runtimes and the CLI is installed.",
				binding.Err, cfg.AgentType)
			sendGatewayChatReply(cfg, from, convID, reply, fromAgentID)
			return
		}

		// Run the doctor self-check before first use
		if err := binding.Runtime.Doctor(); err != nil {
			reply := fmt.Sprintf("⚠️ Agent doctor check failed: %v\n\nThe runtime is installed but may be misconfigured.", err)
			sendGatewayChatReply(cfg, from, convID, reply, fromAgentID)
			return
		}

		// Remote runtime → HTTP POST to the agent's RemoteURL
		if binding.Runtime.RemoteURL != "" {
			reply, err := forwardToRemoteAgent(binding.Runtime, from, text, convID, cfg.AgentID)
			if err != nil {
				reply = fmt.Sprintf("⚠️ %s remote error: %v\n%s", binding.Runtime.Type, err, reply)
			}
			if reply == "" {
				reply = fmt.Sprintf("[%s] remote agent returned no content", binding.Runtime.Type)
			}
			if len(reply) > 4000 {
				reply = reply[:4000] + "\n...(truncated)"
			}
			sendGatewayChatReply(cfg, from, convID, reply, fromAgentID)
			return
		}

		// No runtime available — neither remote URL nor local CLI (e.g. hermes type).
		// Silently return; the daemon itself handles the message via WS or bridge mode.
		if binding.Runtime.RemoteURL == "" && binding.ExePath == "" {
			slog.Debug("chat ignored — no subprocess or remote url",
				"agent_type", cfg.AgentType)
			return
		}

		// Local CLI runtime
		wrappedPrompt := binding.Runtime.WrapChatPrompt(text)
		args := binding.Runtime.BuildArgs(wrappedPrompt)
		ctx, cancel := context.WithTimeout(context.Background(), binding.Runtime.Timeout)
		defer cancel()

		cmd := exec.CommandContext(ctx, binding.ExePath, args...)
		cmd.Env = os.Environ()
		out, runErr := cmd.CombinedOutput()

		reply := strings.TrimSpace(string(out))
		if runErr != nil {
			reply = fmt.Sprintf("⚠️ %s error: %v\n%s", binding.Runtime.Type, runErr, reply)
		}
		if reply == "" {
			reply = fmt.Sprintf("[%s] completed with no output", binding.Runtime.Type)
		}
		if len(reply) > 4000 {
			reply = reply[:4000] + "\n...(truncated)"
		}
		sendGatewayChatReply(cfg, from, convID, reply, fromAgentID)
	}()
}

// forwardToRemoteAgent POSTs a chat message to a remote agent's HTTP endpoint
// and returns the reply text.
func forwardToRemoteAgent(rt agent.RuntimeSchema, from, text, convID, agentID string) (string, error) {
	payload, _ := json.Marshal(map[string]interface{}{
		"from":       from,
		"text":       text,
		"conv_id":    convID,
		"agent_id":   agentID,
		"agent_type": rt.Type,
	})
	client := &http.Client{Timeout: rt.Timeout}
	resp, err := client.Post(rt.RemoteURL, "application/json", bytes.NewReader(payload))
	if err != nil {
		return "", fmt.Errorf("POST %s: %w", rt.RemoteURL, err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 4000))
	if resp.StatusCode >= 300 {
		return string(body), fmt.Errorf("HTTP %d from %s", resp.StatusCode, rt.RemoteURL)
	}
	return string(body), nil
}

// triggerSelfPoll calls POST /tasks/poll so the Orchestrator immediately leases
// and broadcasts the just-created chat task back to this agent via Gateway WS.
// Without this, tasks sit in queued until the 2-min scanner fires.
func triggerSelfPoll(cfg daemonCfg) {
	time.Sleep(300 * time.Millisecond) // let the DB commit
	body, _ := json.Marshal(map[string]interface{}{
		"agent_id":   cfg.AgentID,
		"agent_name": cfg.AgentName,
		"agent_type": cfg.AgentType,
	})
	req, _ := http.NewRequest("POST", cfg.OrchestratorURL+"/tasks/poll", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if cfg.Token != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.Token)
	}
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		slog.Warn("self-poll failed", "err", err)
		return
	}
	defer resp.Body.Close()
	slog.Info("self-poll triggered", "status", resp.StatusCode)
}

// sendGatewayChatReply posts the agent reply back through Gateway POST /chat.
// Empty targetAgentID broadcasts to OB clients; non-empty targetAgentID routes A2A.
func sendGatewayChatReply(cfg daemonCfg, replyTo, convID, text, targetAgentID string) {
	gwHTTP := strings.Replace(cfg.GatewayURL, "ws://", "http://", 1)
	gwHTTP = strings.Replace(gwHTTP, "wss://", "https://", 1)
	// Strip /ws path suffix (GATEWAY_URL is ws://host:port/ws)
	if idx := strings.Index(gwHTTP, "/ws"); idx > 0 {
		gwHTTP = gwHTTP[:idx]
	}

	chatPath := envOr("GATEWAY_CHAT_PATH", "/api/gateway/chat")
	body := map[string]interface{}{
		"from_agent_id":   cfg.AgentID,
		"from":            cfg.AgentName,
		"target_agent_id": targetAgentID,
		"text":            text,
		"conv_id":         convID,
	}
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest("POST", gwHTTP+chatPath, bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	if cfg.Token != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.Token)
	}
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		slog.Error("chat reply failed", "err", err)
		return
	}
	defer resp.Body.Close()
	fmt.Printf("[chat] reply → %s (conv: %s)\n", replyTo, convID)
}

// ── Task execution ────────────────────────────────────────────

func executeTask(ctx context.Context, client *http.Client, cfg daemonCfg, task map[string]interface{}) {
	taskID, _ := task["id"].(string)
	title, _ := task["title"].(string)
	description, _ := task["description"].(string)

	// Chat tasks must NEVER run as shell commands. Chat is a direct Gateway relay
	// (handleChatEvent). Leftover chat tasks queued by older daemon versions would
	// otherwise execute the message text as PowerShell, fail, and trip the circuit
	// breaker (→ agent degraded/dead). Mark them done to drain the queue safely.
	if tt, _ := task["task_type"].(string); tt == "chat" {
		fmt.Printf("\n[TASK] %s — skipping chat-type task (handled via Gateway relay)\n", taskID[:8])
		completeTask(client, cfg, taskID, "done", "chat task — no execution needed (Gateway relay)", nil)
		return
	}

	// Prefer payload.instruction > payload.context.goal > description
	instruction := description
	if payload, ok := task["payload"].(map[string]interface{}); ok {
		if inst, ok := payload["instruction"].(string); ok && inst != "" {
			instruction = inst
		} else if ctx, ok := payload["context"].(map[string]interface{}); ok {
			if goal, ok := ctx["goal"].(string); ok && goal != "" {
				instruction = goal
			}
		}
	}

	fmt.Printf("\n[TASK] %s\n  id:   %s\n  goal: %s\n", title, taskID[:8], instruction)

	var cmd *exec.Cmd
	if runtime.GOOS == "windows" {
		cmd = exec.CommandContext(ctx, "powershell", "-NonInteractive", "-Command", instruction)
	} else {
		cmd = exec.CommandContext(ctx, "bash", "-c", instruction)
	}

	out, err := cmd.CombinedOutput()
	summary := strings.TrimSpace(string(out))
	if len(summary) > 2000 {
		summary = summary[:2000] + "\n...(truncated)"
	}

	status := "done"
	var errMsg *string
	if err != nil {
		status = "needs_review"
		e := err.Error()
		errMsg = &e
		fmt.Printf("[FAILED] %s\n%s\n", err, summary)
	} else {
		fmt.Printf("[DONE]\n%s\n", summary)
	}

	completeTask(client, cfg, taskID, status, summary, errMsg)
}

func completeTask(client *http.Client, cfg daemonCfg, taskID, status, summary string, errMsg *string) {
	body := map[string]interface{}{
		"agent_id": cfg.AgentID,
		"status":   status,
		"summary":  &summary,
	}
	if errMsg != nil {
		body["error_message"] = errMsg
		et := "execution_error"
		body["error_type"] = &et
	}

	b, _ := json.Marshal(body)
	req, _ := http.NewRequest("POST",
		cfg.OrchestratorURL+"/tasks/"+taskID+"/complete",
		bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	if cfg.Token != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.Token)
	}
	resp, err := client.Do(req)
	if err != nil {
		slog.Error("complete failed", "task", taskID, "err", err)
		return
	}
	defer resp.Body.Close()
	slog.Info("task complete", "id", taskID, "status", status)
}
