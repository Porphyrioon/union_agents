package main

import (
	"bytes"
	"context"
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
		GatewayURL:      envOr("GATEWAY_URL", "ws://111.228.42.18:3389"),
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
		slog.Warn("gateway login failed, continuing without WS push", "err", err)
	} else {
		cfg.Token = token
		slog.Info("gateway login ok")
	}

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

	// 3. Heartbeat goroutine
	go heartbeatLoop(ctx, cfg)

	// 4. Gateway WS — persistent connection for push notifications
	if cfg.Token != "" {
		go wsLoop(ctx, cfg)
	}

	fmt.Printf("ils daemon ready | agent: %s | name: %s | hub: %s\n",
		cfg.AgentID, cfg.AgentName, cfg.OrchestratorURL)
	fmt.Println("waiting for tasks... (Ctrl-C to quit)")

	// 5. Main poll loop
	pollLoop(ctx, cfg)
}

// ── Gateway auth ──────────────────────────────────────────────

func gatewayLogin(cfg daemonCfg) (string, error) {
	if cfg.Password == "" {
		return "", fmt.Errorf("GATEWAY_PASSWORD not set")
	}
	httpBase := strings.Replace(cfg.GatewayURL, "wss://", "https://", 1)
	httpBase = strings.Replace(httpBase, "ws://", "http://", 1)

	body, _ := json.Marshal(map[string]string{
		"username": cfg.Username,
		"password": cfg.Password,
	})
	resp, err := http.Post(httpBase+"/auth/login", "application/json", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	var result map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&result)
	if t, ok := result["token"].(string); ok {
		return t, nil
	}
	return "", fmt.Errorf("login: %v", result)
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

// ── Gateway WS — persistent push channel ─────────────────────

func wsLoop(ctx context.Context, cfg daemonCfg) {
	wsURL := cfg.GatewayURL + "/agents/" + cfg.AgentID +
		"/output?token=" + url.QueryEscape(cfg.Token)

	backoff := 2 * time.Second
	for {
		select {
		case <-ctx.Done():
			return
		default:
		}

		conn, _, err := websocket.DefaultDialer.DialContext(ctx, wsURL, nil)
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
		slog.Info("ws connected to gateway")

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
					conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
					if err := conn.WriteMessage(websocket.PingMessage, nil); err != nil {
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

		for {
			_, raw, err := conn.ReadMessage()
			if err != nil {
				slog.Warn("ws disconnected", "err", err)
				break
			}
			conn.SetReadDeadline(time.Now().Add(70 * time.Second))

			var evt map[string]interface{}
			if json.Unmarshal(raw, &evt) == nil {
				handlePush(evt)
			}
		}

		conn.Close()
		<-pingDone
	}
}

func handlePush(evt map[string]interface{}) {
	t, _ := evt["type"].(string)
	switch t {
	case "task:dispatch":
		id, _ := evt["task_id"].(string)
		slog.Info("ws: task push received", "task_id", id)
	case "server:welcome":
		slog.Info("ws: gateway welcomed")
	default:
		slog.Debug("ws event", "type", t)
	}
}

// ── Poll loop ─────────────────────────────────────────────────

func pollLoop(ctx context.Context, cfg daemonCfg) {
	client := &http.Client{Timeout: 10 * time.Second}
	errCount := 0

	for {
		select {
		case <-ctx.Done():
			slog.Info("daemon stopped")
			return
		default:
		}

		task, err := pollTask(client, cfg)
		if err != nil {
			errCount++
			wait := time.Duration(errCount) * 3 * time.Second
			if wait > 60*time.Second {
				wait = 60 * time.Second
			}
			slog.Warn("poll error", "err", err, "backoff", wait)
			select {
			case <-ctx.Done():
				return
			case <-time.After(wait):
			}
			continue
		}
		errCount = 0

		if task == nil {
			select {
			case <-ctx.Done():
				return
			case <-time.After(3 * time.Second):
			}
			continue
		}

		executeTask(ctx, client, cfg, task)
	}
}

func pollTask(client *http.Client, cfg daemonCfg) (map[string]interface{}, error) {
	body, _ := json.Marshal(map[string]string{"agent_id": cfg.AgentID})
	req, _ := http.NewRequest("POST", cfg.OrchestratorURL+"/tasks/poll", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if cfg.Token != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.Token)
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	var result map[string]interface{}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, err
	}
	task, _ := result["task"].(map[string]interface{})
	return task, nil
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
