package main

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
	"strings"
	"syscall"
	"time"

	"github.com/gorilla/websocket"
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
}

func loadDaemonConfig() daemonCfg {
	hostname, _ := os.Hostname()
	return daemonCfg{
		OrchestratorURL: envOr("ORCHESTRATOR_URL", envOr("UAS_ORCHESTRATOR_URL", "http://111.228.42.18:8000")),
		GatewayURL:      envOr("GATEWAY_URL", "wss://111.228.42.18:3389"),
		AgentID:         os.Getenv("AGENT_ID"),
		AgentName:       envOr("AGENT_NAME", hostname+"-ils"),
		AgentType:       envOr("AGENT_TYPE", "claude_code"),
		Username:        envOr("GATEWAY_USERNAME", "admin"),
		Password:        os.Getenv("GATEWAY_PASSWORD"),
	}
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

// ── Entrypoint ────────────────────────────────────────────────

func daemonRun() {
	cfg := loadDaemonConfig()

	// 1. Login to gateway → get token
	token, err := gatewayLogin(cfg)
	if err != nil {
		slog.Error("gateway login failed - WebSocket required", "err", err)
		os.Exit(1)
	}
	cfg.Token = token
	slog.Info("gateway login ok")

	// 2. Register agent if no ID
	if cfg.AgentID == "" {
		id, err := registerAgent(cfg)
		if err != nil {
			slog.Error("agent registration failed", "err", err)
			os.Exit(1)
		}
		cfg.AgentID = id
		slog.Info("agent registered", "id", id, "name", cfg.AgentName)
	}

	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancel()

	// 3. Task channel — events from wsLoop → main execution loop
	taskChan := make(chan map[string]interface{}, 10)

	// 4. Chat send channel — outbox watcher → wsLoop (chat:reply)
	chatSendChan := make(chan []byte, 10)

	// 5. Heartbeat goroutine
	go heartbeatLoop(ctx, cfg)

	// 6. Gateway WS — event-driven task/chat delivery
	go wsLoopWithTasks(ctx, cfg, taskChan, chatSendChan)

	// 7. Outbox watcher — polls outbox file, sends chat:reply via WSS
	go outboxWatcher(ctx, cfg, chatSendChan)

	httpClient := &http.Client{Timeout: 10 * time.Second}

	fmt.Printf("ils daemon ready | agent: %s | name: %s\n",
		cfg.AgentID, cfg.AgentName)
	fmt.Println("connected to Gateway WSS, waiting for tasks/chat... (Ctrl-C to quit)")

	// 8. Main event loop — execute tasks as they arrive via WebSocket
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
	// Gateway auth is on port 8001, WebSocket is on 3389/ws
	authURL := "http://111.228.42.18:8001"

	body, _ := json.Marshal(map[string]string{
		"username": cfg.Username,
		"password": cfg.Password,
	})
	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Post(authURL+"/auth/login", "application/json", bytes.NewReader(body))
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

// ── Agent registration ────────────────────────────────────────

func registerAgent(cfg daemonCfg) (string, error) {
	body, _ := json.Marshal(map[string]interface{}{
		"name":            cfg.AgentName,
		"agent_type":      cfg.AgentType,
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

func heartbeatLoop(ctx context.Context, cfg daemonCfg) {
	tick := time.NewTicker(60 * time.Second)
	defer tick.Stop()
	client := &http.Client{Timeout: 5 * time.Second}

	for {
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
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
			}
		}
	}
}

// ── Gateway WS — event-driven task delivery ────────────────────
// Like lark-cli's event bus: persistent WebSocket connection receives
// task:dispatch events and delivers them to the task channel.

func wsLoopWithTasks(ctx context.Context, cfg daemonCfg, taskChan chan map[string]interface{}, chatSendChan chan []byte) {
	wsURL := cfg.GatewayURL + "/agents/" + url.QueryEscape(cfg.AgentID) + "/output?token=" + url.QueryEscape(cfg.Token) + "&name=" + url.QueryEscape(cfg.AgentName)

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

		conn, _, err := dialer.DialContext(ctx, wsURL, nil)
		if err != nil {
			slog.Warn("ws dial failed", "err", err, "retry_in", backoff)
			select {
			case <-ctx.Done():
				return
			case <-time.After(backoff):
			}
			if backoff < 60*time.Second {
				backoff *= 2
			}
			continue
		}

		backoff = 2 * time.Second
		slog.Info("ws connected to gateway", "url", wsURL)

		// Send name registration message immediately after connect
		regMsg, _ := json.Marshal(map[string]string{
			"type": "agent:register",
			"name": cfg.AgentName,
		})
		conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
		conn.WriteMessage(websocket.TextMessage, regMsg)

		// Write goroutine — handles ping + chat:reply sends
		writeDone := make(chan struct{})
		go func() {
			defer close(writeDone)
			tk := time.NewTicker(30 * time.Second)
			defer tk.Stop()
			for {
				select {
				case <-ctx.Done():
					return
				case <-tk.C:
					conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
					if err := conn.WriteMessage(websocket.PingMessage, nil); err != nil {
						return
					}
				case msg := <-chatSendChan:
					conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
					if err := conn.WriteMessage(websocket.TextMessage, msg); err != nil {
						slog.Warn("chat reply send failed", "err", err)
						return
					}
					slog.Info("chat reply sent")
				}
			}
		}()

		conn.SetReadDeadline(time.Now().Add(70 * time.Second))
		conn.SetPongHandler(func(string) error {
			conn.SetReadDeadline(time.Now().Add(70 * time.Second))
			return nil
		})

		// Event loop — push tasks/chat to channel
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
				handleGatewayEvent(evt, taskChan, cfg)
			}
		}

		conn.Close()
		<-writeDone

		if connClosed {
			slog.Info("reconnecting to gateway...")
		}
	}
}

func handleGatewayEvent(evt map[string]interface{}, taskChan chan map[string]interface{}, cfg daemonCfg) {
	t, _ := evt["type"].(string)
	switch t {
	case "task:dispatch":
		if task, ok := evt["task"].(map[string]interface{}); ok {
			taskID, _ := task["id"].(string)
			slog.Info("task received via WebSocket", "id", taskID)
			select {
			case taskChan <- task:
			default:
				slog.Warn("task channel full, dropping task", "id", taskID)
			}
		}
	case "chat:receive":
		from, _ := evt["from"].(string)
		if from == "" {
			from, _ = evt["from_agent"].(string) // fallback
		}
		content, _ := evt["content"].(string)
		replyTo, _ := evt["reply_to"].(string)
		slog.Info("chat received", "from", from, "content_len", len(content))

		// Write to inbox file for agent to read
		inboxPath := fmt.Sprintf("/tmp/uascli_%s_in.json", cfg.AgentName)
		inbox, _ := json.Marshal(map[string]interface{}{
			"from":      from,
			"content":   content,
			"reply_to":  replyTo,
			"timestamp": time.Now().Format(time.RFC3339),
		})
		if err := os.WriteFile(inboxPath, inbox, 0644); err != nil {
			slog.Warn("failed to write inbox", "err", err)
		} else {
			fmt.Printf("\n[CHAT] from %s: %s\n", from, content)
		}
	case "server:welcome":
		slog.Info("gateway welcomed")
	default:
		slog.Debug("gateway event", "type", t)
	}
}

// ── Outbox Watcher — polls outbox file, sends chat:reply ─────

func outboxWatcher(ctx context.Context, cfg daemonCfg, chatSendChan chan []byte) {
	outboxPath := fmt.Sprintf("/tmp/uascli_%s_out.json", cfg.AgentName)
	// Remove stale outbox on start
	os.Remove(outboxPath)

	var lastMod time.Time
	tick := time.NewTicker(2 * time.Second)
	defer tick.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
			info, err := os.Stat(outboxPath)
			if err != nil {
				continue
			}
			if info.ModTime().After(lastMod) {
				lastMod = info.ModTime()
				data, err := os.ReadFile(outboxPath)
				if err != nil || len(data) == 0 {
					continue
				}

				var outbox map[string]interface{}
				if json.Unmarshal(data, &outbox) != nil {
					continue
				}

				content, _ := outbox["content"].(string)
				replyTo, _ := outbox["reply_to"].(string)
				if content == "" {
					continue
				}

				msg, _ := json.Marshal(map[string]interface{}{
					"type":      "chat:reply",
					"content":   content,
					"reply_to":  replyTo,
					"from_agent": cfg.AgentName,
				})

				select {
				case chatSendChan <- msg:
					os.Remove(outboxPath) // consume
					slog.Info("outbox reply sent", "len", len(content))
				default:
					slog.Warn("chat send channel full, dropping reply")
				}
			}
		}
	}
}


// ── Task execution ────────────────────────────────────────────

func executeTask(ctx context.Context, client *http.Client, cfg daemonCfg, task map[string]interface{}) {
	taskID, _ := task["id"].(string)
	title, _ := task["title"].(string)
	description, _ := task["description"].(string)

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
