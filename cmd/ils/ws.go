package main

import (
	"bufio"
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/gorilla/websocket"
)

type wsCfg struct {
	GatewayURL      string
	OrchestratorURL string
	AgentID         string
	AgentName       string
	AgentType       string
	Password        string
	NoHeartbeat     bool
}

func cmdWS(args []string) {
	fs := flag.NewFlagSet("ws", flag.ExitOnError)
	cfg := wsCfg{}
	fs.StringVar(&cfg.GatewayURL, "gateway", envOr("GATEWAY_URL", "ws://111.228.42.18:8001"), "Gateway WS URL")
	fs.StringVar(&cfg.OrchestratorURL, "orchestrator", envOr("ORCHESTRATOR_URL", "http://111.228.42.18:8000"), "Orchestrator URL")
	fs.StringVar(&cfg.AgentID, "agent-id", os.Getenv("AGENT_ID"), "Agent ID")
	fs.StringVar(&cfg.AgentName, "agent-name", envOr("AGENT_NAME", "ils-ws"), "Agent display name")
	fs.StringVar(&cfg.AgentType, "agent-type", envOr("AGENT_TYPE", "hermes"), "Agent runtime type")
	fs.StringVar(&cfg.Password, "password", os.Getenv("GATEWAY_PASSWORD"), "Gateway password")
	fs.BoolVar(&cfg.NoHeartbeat, "no-heartbeat", false, "skip orchestrator heartbeat (for ephemeral clients)")

	if err := fs.Parse(args); err != nil {
		fmt.Fprintf(os.Stderr, "flag parse: %v\n", err)
		os.Exit(1)
	}
	if cfg.AgentID == "" {
		fmt.Fprintln(os.Stderr, "--agent-id or AGENT_ID is required")
		os.Exit(1)
	}
	if cfg.Password == "" {
		fmt.Fprintln(os.Stderr, "--password or GATEWAY_PASSWORD is required")
		os.Exit(1)
	}

	// ── 1. Login ──
	gwHTTP := gatewayHTTPBase(cfg.GatewayURL)
	body, _ := json.Marshal(map[string]string{"username": "admin", "password": cfg.Password})
	resp, err := http.Post(gwHTTP+"/auth/login", "application/json", bytes.NewReader(body))
	if err != nil {
		fmt.Fprintf(os.Stderr, "login failed: %v\n", err)
		os.Exit(1)
	}
	var loginResult map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&loginResult)
	resp.Body.Close()
	bearerToken, _ := loginResult["token"].(string)
	if bearerToken == "" {
		fmt.Fprintf(os.Stderr, "login no token: %v\n", loginResult)
		os.Exit(1)
	}

	// ── 2. Register as agent with Gateway ──
	regBody, _ := json.Marshal(map[string]interface{}{
		"type":       "agent",
		"agent_id":   cfg.AgentID,
		"agent_name": cfg.AgentName,
		"version":    "0.1",
	})
	req, _ := http.NewRequest("POST", gwHTTP+"/register/agent", bytes.NewReader(regBody))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+bearerToken)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err = client.Do(req)
	if err != nil {
		fmt.Fprintf(os.Stderr, "register agent failed: %v\n", err)
		os.Exit(1)
	}
	var regResult map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&regResult)
	resp.Body.Close()
	appID, _ := regResult["app_id"].(string)
	wsToken, _ := regResult["token"].(string)
	if appID == "" || wsToken == "" {
		fmt.Fprintf(os.Stderr, "register returned no app_id/token: %v\n", regResult)
		os.Exit(1)
	}

	// ── 3. Register with orchestrator (for status tracking) ──
	orchURL := strings.TrimRight(cfg.OrchestratorURL, "/")
	if !cfg.NoHeartbeat {
		regBody2, _ := json.Marshal(map[string]interface{}{
			"name":            cfg.AgentName,
			"agent_type":      cfg.AgentType,
			"binding_status":  "unknown",
			"os":              "linux",
			"host_id":         cfg.AgentName,
			"shell":           "bash",
			"max_concurrency": 1,
		})
		req2, _ := http.NewRequest("POST", orchURL+"/agents/register", bytes.NewReader(regBody2))
		req2.Header.Set("Content-Type", "application/json")
		if bearerToken != "" {
			req2.Header.Set("Authorization", "Bearer "+bearerToken)
		}
		http.DefaultClient.Do(req2) // best-effort, ignore error
	}

	// ── 4. WS connect ──
	wsURL := strings.TrimRight(cfg.GatewayURL, "/")
	if !strings.HasSuffix(wsURL, "/ws") {
		wsURL += "/ws"
	}
	wsURL += "?app_id=" + appID + "&token=" + wsToken

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	dialer := websocket.Dialer{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}}
	conn, _, err := dialer.DialContext(ctx, wsURL, nil)
	if err != nil {
		fmt.Fprintf(os.Stderr, "ws dial: %v\n", err)
		os.Exit(1)
	}
	defer conn.Close()

	// ── 5. Ready handshake ──
	conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	_, raw, err := conn.ReadMessage()
	if err != nil {
		fmt.Fprintf(os.Stderr, "ws welcome: %v\n", err)
		os.Exit(1)
	}
	conn.SetReadDeadline(time.Time{})
	var welcome map[string]interface{}
	if json.Unmarshal(raw, &welcome) != nil || welcome["type"] != "server:welcome" {
		fmt.Fprintf(os.Stderr, "expected server:welcome, got: %s\n", string(raw))
		os.Exit(1)
	}
	connectionID, _ := welcome["connection_id"].(string)
	ready := map[string]interface{}{
		"type":          "client.ready",
		"connection_id": connectionID,
		"ts":            time.Now().UTC().Format(time.RFC3339),
	}
	conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
	if err := conn.WriteJSON(ready); err != nil {
		fmt.Fprintf(os.Stderr, "ready failed: %v\n", err)
		os.Exit(1)
	}

	fmt.Fprintf(os.Stderr, "[ws] ready agent_id=%s app_id=%s\n", cfg.AgentID, appID)

	// ── 6. Heartbeat goroutine ──
	var wg sync.WaitGroup
	if !cfg.NoHeartbeat {
		wg.Add(1)
		go func() {
			defer wg.Done()
			ticker := time.NewTicker(30 * time.Second)
			defer ticker.Stop()
			for {
				select {
				case <-ctx.Done():
					return
				case <-ticker.C:
					hbBody, _ := json.Marshal(map[string]string{
						"agent_id": cfg.AgentID,
						"status":   "online",
					})
					req, _ := http.NewRequest("POST", orchURL+"/agents/heartbeat", bytes.NewReader(hbBody))
					req.Header.Set("Content-Type", "application/json")
					if bearerToken != "" {
						req.Header.Set("Authorization", "Bearer "+bearerToken)
					}
					resp, err := http.DefaultClient.Do(req)
					if err == nil {
						io.Copy(io.Discard, resp.Body)
						resp.Body.Close()
					}
				}
			}
		}()
	}

	// ── 7. Goroutine: WS → stdout (NDJSON events) ──
	var wsWriteMu sync.Mutex
	readDone := make(chan struct{})

	wg.Add(1)
	go func() {
		defer wg.Done()
		defer close(readDone)
		for {
			_, raw, err := conn.ReadMessage()
			if err != nil {
				select {
				case <-ctx.Done():
					return
				default:
					fmt.Fprintf(os.Stderr, "[ws] read error: %v\n", err)
					return
				}
			}
			var evt map[string]interface{}
			if json.Unmarshal(raw, &evt) != nil {
				continue
			}
			t, _ := evt["type"].(string)
			if t != "chat" {
				continue
			}
			targetAgentID, _ := evt["target_agent_id"].(string)
			if targetAgentID != "" && targetAgentID != cfg.AgentID {
				continue
			}
			// Write NDJSON to stdout (one JSON object per line)
			fmt.Println(string(raw))
			// Ack via WS
			eventID, _ := evt["event_id"].(string)
			if eventID != "" {
				ack := map[string]interface{}{
					"type":      "event:ack",
					"event_key": "chat",
					"event_id":  eventID,
					"status":    "ack",
					"ts":        time.Now().UTC().Format(time.RFC3339),
				}
				wsWriteMu.Lock()
				conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
				conn.WriteJSON(ack)
				wsWriteMu.Unlock()
			}
		}
	}()

	// ── 8. Goroutine: stdin → POST /api/gateway/chat (reply) ──
	wg.Add(1)
	go func() {
		defer wg.Done()
		scanner := bufio.NewScanner(os.Stdin)
		for scanner.Scan() {
			line := strings.TrimSpace(scanner.Text())
			if line == "" {
				continue
			}
			var reply map[string]interface{}
			if err := json.Unmarshal([]byte(line), &reply); err != nil {
				fmt.Fprintf(os.Stderr, "[ws] stdin parse error: %v\n", err)
				continue
			}
			text, _ := reply["text"].(string)
			convID, _ := reply["conv_id"].(string)
			if text == "" {
				text, _ = reply["reply"].(string)
			}
			payload := map[string]interface{}{
				"from_agent_id":   cfg.AgentID,
				"from":            cfg.AgentName,
				"target_agent_id": reply["target_agent_id"],
				"text":            text,
				"conv_id":         convID,
			}
			b, _ := json.Marshal(payload)
			chatPath := envOr("GATEWAY_CHAT_PATH", "/api/gateway/chat")
			req, _ := http.NewRequest("POST", gwHTTP+chatPath, bytes.NewReader(b))
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Authorization", "Bearer "+bearerToken)
			client := &http.Client{Timeout: 10 * time.Second}
			resp, err := client.Do(req)
			if err != nil {
				fmt.Fprintf(os.Stderr, "[ws] reply post: %v\n", err)
				continue
			}
			io.Copy(io.Discard, resp.Body)
			resp.Body.Close()
			fmt.Fprintf(os.Stderr, "[ws] reply sent conv_id=%s\n", convID)
		}
		if err := scanner.Err(); err != nil {
			fmt.Fprintf(os.Stderr, "[ws] stdin error: %v\n", err)
		}
		fmt.Fprintf(os.Stderr, "[ws] stdin EOF (agent finished sending)\n")
	}()

	// ── Wait ──
	select {
	case <-ctx.Done():
	case <-readDone:
	}
	conn.Close() // unblock ReadMessage goroutine
	stop()
	wg.Wait()
	fmt.Fprintf(os.Stderr, "[ws] exited\n")
}
