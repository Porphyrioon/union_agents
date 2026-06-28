package main

import (
	"bytes"
	"crypto/tls"
	"embed"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

//go:embed web/*
var webFS embed.FS

var (
	orchestratorURL string
	gatewayURL      string
	obAgentID       string
	obAppID         string
	httpClient      = &http.Client{
		Timeout: 10 * time.Second,
		Transport: &http.Transport{
			TLSClientConfig: &tls.Config{
				InsecureSkipVerify: true, // self-signed, internal use
			},
		},
	}

	// WS client (Feishu-style persistent channel)
	wsClient *WSClient

	// In-memory cache — updated by WS pushes, served by HTTP API
	cacheMut    sync.RWMutex
	agentCache  = make(map[string]any) // agentID -> agent info
	taskCache   = make(map[string]any) // taskID -> task info
	cacheLoaded bool

	// Chat message store — appended by WS chat:reply, served by /api/chat/messages
	chatMessages   []ChatMessage
	chatMsgMu      sync.Mutex
	chatMsgCounter int64

	// SSE broadcast — new messages pushed to all connected frontends
	sseClients    = make(map[chan []byte]struct{})
	sseClientsMu  sync.Mutex
	sseRegister   = make(chan chan []byte)
	sseUnregister = make(chan chan []byte)
	sseBroadcast  = make(chan []byte, 64)
)

// ChatMessage represents a single chat message in the conversation.
type ChatMessage struct {
	ID        int64  `json:"id"`
	Text      string `json:"text"`
	FromAgent string `json:"from_agent_id,omitempty"`
	ToAgent   string `json:"target_agent_id,omitempty"`
	Subtype   string `json:"subtype,omitempty"` // thinking / tool_call / tool_result (empty=normal)
	Status    string `json:"status,omitempty"`
	Timestamp int64  `json:"timestamp"`
	Direction string `json:"direction"` // "sent" or "received"

	EventID                string `json:"event_id,omitempty"`
	Route                  string `json:"route,omitempty"`
	TargetConnected        *bool  `json:"target_connected,omitempty"`
	DeliveredToConnections *int   `json:"delivered_to_connections,omitempty"`
	AckRequired            *bool  `json:"ack_required,omitempty"`
	RetryOf                int64  `json:"retry_of,omitempty"`
	RetryCount             int    `json:"retry_count,omitempty"`
	FailureReason          string `json:"failure_reason,omitempty"`

	LegacyFromAgent string `json:"from_agent,omitempty"`
	LegacyToAgent   string `json:"to_agent,omitempty"`
	LegacyContent   string `json:"content,omitempty"`
}

const (
	MessageStatusAccepted = "accepted"
	MessageStatusAcked    = "acked"
	MessageStatusFailed   = "failed"
	MessageStatusRetrying = "retrying"
)

func main() {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo})))

	orchestratorURL = envDefault("UA_ORCHESTRATOR_URL", "https://api.upser.pro")
	gatewayURL = envDefault("UA_GATEWAY_URL", "wss://api.upser.pro/ws")
	obAgentID = envDefault("UA_AGENT_ID", "ob-main")
	port := envDefault("UA_OB_PORT", envDefault("UA_DESKTOP_PORT", "19800"))

	slog.Info("OB (Operation Bridge) starting",
		"orchestrator", orchestratorURL,
		"gateway_ws", gatewayURL,
		"port", port)

	if err := initAuthConfig(); err != nil {
		slog.Error("auth config invalid", "err", err)
		os.Exit(1)
	}

	// ── Start WebSocket client (Feishu-style persistent channel) ──────
	token := os.Getenv("UA_AUTH_TOKEN")
	if token == "" {
		// Try login to get a token
		token = tryLogin()
	}

	// SSE hub: fan-out chat messages to all connected frontends
	go sseHub()

	wsClient = NewWSClient(WSClientConfig{
		ServerURL:     gatewayURL,
		Token:         token,
		AppID:         obAppID,
		AutoReconnect: true,
		OnMessage:     handleWSMessage,
		OnReconnecting: func() {
			slog.Warn("ob ws reconnecting...")
		},
		OnReconnected: func() {
			slog.Info("ob ws reconnected, refreshing cache")
			refreshCache()
		},
	})

	go func() {
		if err := wsClient.Connect(); err != nil {
			slog.Warn("ws initial connect failed, will retry", "err", err)
		}
	}()

	// ── HTTP server (serves frontend + API) ────────────────────────────
	mux := http.NewServeMux()

	// Static
	mux.Handle("GET /", staticHandler())

	// API
	mux.HandleFunc("POST /api/auth/login", handleAuthLogin)
	mux.HandleFunc("POST /api/auth/logout", handleAuthLogout)
	mux.HandleFunc("GET /api/agents", handleAgents)
	mux.HandleFunc("GET /api/tasks", handleTasks)
	mux.HandleFunc("GET /api/config", handleGetConfig)
	mux.HandleFunc("PUT /api/config", handlePutConfig)
	mux.HandleFunc("GET /api/health", handleHealth)
	mux.HandleFunc("GET /api/system/lamp", handleSystemLamp)
	mux.HandleFunc("POST /api/chat/send", handleChatSend)
	mux.HandleFunc("GET /api/chat/messages", handleChatMessages)
	mux.HandleFunc("GET /api/chat/stream", handleChatStream)

	// authMiddleware gates /api/* behind a session when OB_OPERATOR_PASSWORD
	// is set; loggingMiddleware stays outermost so 401/403 are logged too.
	handler := loggingMiddleware(authMiddleware(mux))
	server := &http.Server{
		Addr:         ":" + port,
		Handler:      handler,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 30 * time.Second,
	}

	slog.Info("OB ready", "url", "http://localhost:"+port)
	if err := server.ListenAndServe(); err != nil {
		slog.Error("server failed", "err", err)
		os.Exit(1)
	}
}

// ── Handlers ──────────────────────────────────────────────────────────

func staticHandler() http.Handler {
	sub, err := fs.Sub(webFS, "web")
	if err != nil {
		panic(err)
	}
	return http.FileServer(http.FS(sub))
}

// handleAgents returns active Gateway connections as chat targets, falling back
// to the old orchestrator/cache path only when Gateway status is unavailable.
func handleAgents(w http.ResponseWriter, r *http.Request) {
	if agents, ok := gatewayAgents(); ok {
		writeJSON(w, 200, map[string]any{
			"agents": agents,
			"source": "gateway_events_status",
		})
		return
	}

	cacheMut.RLock()
	loaded := cacheLoaded
	cacheMut.RUnlock()

	if loaded {
		cacheMut.RLock()
		data := agentCache
		cacheMut.RUnlock()
		writeJSON(w, 200, map[string]any{
			"agents": data,
			"source": "ws_cache",
		})
		return
	}

	// Fallback to HTTP proxy
	proxyToOrchestrator(w, "/agents")
}

type gatewayStatusSnapshot struct {
	Connections []gatewayConnection `json:"connections"`
}

type gatewayConnection struct {
	ConnectionID string `json:"connection_id"`
	ConsumerID   string `json:"consumer_id"`
	AppID        string `json:"app_id"`
	Kind         string `json:"kind"`
	AgentID      string `json:"agent_id"`
	AgentType    string `json:"agent_type"`
	Ready        bool   `json:"ready"`
	ReadyType    string `json:"ready_type"`
	ConnectedAt  string `json:"connected_at"`
	LastSeenAt   string `json:"last_seen_at"`
}

type systemLamp struct {
	State            string              `json:"state"`
	Label            string              `json:"label"`
	Reason           string              `json:"reason"`
	ReadyAgents      int                 `json:"ready_agents"`
	TotalAgents      int                 `json:"total_agents"`
	GatewayConnected bool                `json:"gateway_connected"`
	Sources          []string            `json:"sources"`
	NextActions      []string            `json:"next_actions,omitempty"`
	Agents           []gatewayConnection `json:"agents,omitempty"`
}

func fetchGatewayStatus() (gatewayStatusSnapshot, bool) {
	resp, err := httpClient.Get(gatewayHTTPBase() + "/events/status")
	if err != nil {
		slog.Warn("gateway status failed", "err", err)
		return gatewayStatusSnapshot{}, false
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		slog.Warn("gateway status non-2xx", "status", resp.StatusCode)
		return gatewayStatusSnapshot{}, false
	}
	var status gatewayStatusSnapshot
	if err := json.NewDecoder(resp.Body).Decode(&status); err != nil {
		slog.Warn("gateway status decode failed", "err", err)
		return gatewayStatusSnapshot{}, false
	}
	return status, true
}

func aggregateSystemLamp(status gatewayStatusSnapshot, gatewayConnected bool) systemLamp {
	lamp := systemLamp{
		State:            "green",
		Label:            "系统正常",
		Reason:           "至少两个 Agent ready，通信正常",
		GatewayConnected: gatewayConnected,
		Sources:          []string{"gateway_events_status", "ob_ws"},
	}
	for _, conn := range status.Connections {
		if conn.AgentID == "" || conn.AgentID == obAgentID {
			continue
		}
		lamp.TotalAgents++
		lamp.Agents = append(lamp.Agents, conn)
		if conn.Ready {
			lamp.ReadyAgents++
		}
	}
	if !gatewayConnected {
		lamp.State = "red"
		lamp.Label = "需要处理"
		lamp.Reason = "OB 到 Gateway 的连接不可用"
		lamp.NextActions = []string{"检查 Gateway 连接", "稍后重试", "查看详情"}
		return lamp
	}
	if lamp.ReadyAgents == 0 {
		lamp.State = "red"
		lamp.Label = "需要处理"
		lamp.Reason = "没有 ready Agent"
		lamp.NextActions = []string{"切换目标", "等待 Agent 恢复", "查看详情"}
		return lamp
	}
	if lamp.ReadyAgents < 2 {
		lamp.State = "yellow"
		lamp.Label = "部分退化"
		lamp.Reason = "ready Agent 少于两个"
		lamp.NextActions = []string{"可继续使用", "必要时切换目标", "查看详情"}
		return lamp
	}
	return lamp
}

func handleSystemLamp(w http.ResponseWriter, r *http.Request) {
	gatewayConnected := wsClient != nil && wsClient.IsConnected()
	status, ok := fetchGatewayStatus()
	if !ok {
		writeJSON(w, 200, systemLamp{
			State:            "red",
			Label:            "需要处理",
			Reason:           "无法读取 Gateway 状态",
			GatewayConnected: gatewayConnected,
			Sources:          []string{"gateway_events_status", "ob_ws"},
			NextActions:      []string{"检查 Gateway", "稍后重试", "查看详情"},
		})
		return
	}
	writeJSON(w, 200, aggregateSystemLamp(status, gatewayConnected))
}
func gatewayAgents() (map[string]any, bool) {
	status, ok := fetchGatewayStatus()
	if !ok {
		return nil, false
	}
	agents := make(map[string]any)
	for _, conn := range status.Connections {
		if conn.AgentID == "" || conn.AgentID == obAgentID {
			continue
		}
		if !conn.Ready {
			continue
		}
		agentType := conn.AgentType
		if agentType == "" {
			agentType = conn.Kind
		}
		agents[conn.AgentID] = map[string]any{
			"id":            conn.AgentID,
			"name":          conn.AgentID,
			"agent_name":    conn.AgentID,
			"agent_type":    agentType,
			"type":          conn.Kind,
			"status":        "online",
			"ready":         conn.Ready,
			"ready_type":    conn.ReadyType,
			"connection_id": conn.ConnectionID,
			"consumer_id":   conn.ConsumerID,
			"app_id":        conn.AppID,
			"connected_at":  conn.ConnectedAt,
			"last_seen_at":  conn.LastSeenAt,
		}
	}
	return agents, true
}

func gatewayHTTPBase() string {
	base := gatewayURL
	if strings.HasPrefix(base, "ws://") {
		base = "http://" + strings.TrimPrefix(base, "ws://")
	} else if strings.HasPrefix(base, "wss://") {
		base = "https://" + strings.TrimPrefix(base, "wss://")
	}
	return strings.TrimSuffix(base, "/ws")
}

// handleTasks returns task stats from WS cache, falling back to HTTP proxy.
func handleTasks(w http.ResponseWriter, r *http.Request) {
	cacheMut.RLock()
	loaded := cacheLoaded
	cacheMut.RUnlock()

	if loaded {
		cacheMut.RLock()
		data := taskCache
		cacheMut.RUnlock()
		writeJSON(w, 200, map[string]any{
			"tasks":  data,
			"source": "ws_cache",
		})
		return
	}

	proxyToOrchestrator(w, "/tasks/stats")
}

func handleGetConfig(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]any{
		"orchestrator_url": orchestratorURL,
		"gateway_url":      gatewayURL,
	})
}

func handlePutConfig(w http.ResponseWriter, r *http.Request) {
	var req map[string]string
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, 400, map[string]any{"error": "invalid body"})
		return
	}
	if u, ok := req["orchestrator_url"]; ok && u != "" {
		orchestratorURL = u
	}
	if g, ok := req["gateway_url"]; ok && g != "" {
		gatewayURL = g
	}
	writeJSON(w, 200, map[string]any{"status": "ok"})
}

func handleHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]any{
		"status":           "ok",
		"orchestrator_url": orchestratorURL,
		"gateway_url":      gatewayURL,
	})
}

// ── WebSocket message handler ─────────────────────────────────────────

func handleWSMessage(msg WSMessage) {
	switch msg.Type {
	case "server:welcome":
		slog.Info("ws welcome received, refreshing cache")
		refreshCache()

	case "agent:status", "agent:online", "agent:offline":
		var payload map[string]any
		if err := json.Unmarshal(msg.Payload, &payload); err == nil {
			cacheMut.Lock()
			if id, ok := payload["agent_id"].(string); ok {
				agentCache[id] = payload
				cacheLoaded = true
			}
			// Merge all agents if full list
			if agents, ok := payload["agents"]; ok {
				if agentMap, ok := agents.(map[string]any); ok {
					for k, v := range agentMap {
						agentCache[k] = v
					}
					cacheLoaded = true
				}
			}
			cacheMut.Unlock()
		}

	case "task:progress", "task:dispatched":
		var payload map[string]any
		if err := json.Unmarshal(msg.Payload, &payload); err == nil {
			cacheMut.Lock()
			if id, ok := payload["task_id"].(string); ok {
				taskCache[id] = payload
			}
			if tasks, ok := payload["tasks"]; ok {
				if taskMap, ok := tasks.(map[string]any); ok {
					for k, v := range taskMap {
						taskCache[k] = v
					}
				}
			}
			cacheMut.Unlock()
		}

	case "server:config":
		slog.Info("ws config update", "payload", string(msg.Payload))

	case "chat", "chat:reply":
		// Gateway sends type:"chat" with fields from/from_agent_id/text; legacy type:"chat:reply" used from_agent/content
		var chatReply struct {
			From        string `json:"from"`
			FromAgentID string `json:"from_agent_id"` // UUID — used by frontend to match selectedAgent
			FromAgent   string `json:"from_agent"`
			Text        string `json:"text"`
			Content     string `json:"content"`
			Subtype     string `json:"subtype"`
		}
		if err := json.Unmarshal(msg.Raw, &chatReply); err == nil {
			// Prefer UUID so frontend can match with selectedAgent
			fromAgent := chatReply.FromAgentID
			if fromAgent == "" {
				fromAgent = chatReply.FromAgent
			}
			if fromAgent == "" {
				fromAgent = chatReply.From
			}
			content := chatReply.Text
			if content == "" {
				content = chatReply.Content
			}
			if fromAgent != "" && content != "" {
				chatMsgMu.Lock()
				cm := appendChatMessage(ChatMessage{
					Text:            content,
					FromAgent:       fromAgent,
					Subtype:         chatReply.Subtype,
					Timestamp:       time.Now().UnixMilli(),
					Direction:       "received",
					LegacyFromAgent: fromAgent,
					LegacyContent:   content,
				})
				acked, ackedOK := markLatestSentAckedLocked(fromAgent)
				chatMsgMu.Unlock()

				if ackedOK {
					ackGatewayEvent(acked.EventID)
				}
				publishStreamEvent("message", cm)
				if ackedOK {
					publishStreamEvent("status", statusEvent{MessageID: acked.ID, Status: MessageStatusAcked, EventID: acked.EventID, Source: "agent_reply"})
				}
				slog.Info("chat reply stored", "from", chatReply.From, "agent_id", fromAgent, "subtype", chatReply.Subtype)
			}
		}

	default:
		slog.Debug("ws unhandled message", "type", msg.Type)
	}
}

// refreshCache fetches fresh data from the orchestrator to populate the cache.
func refreshCache() {
	if agents, ok := gatewayAgents(); ok {
		cacheMut.Lock()
		agentCache = agents
		cacheLoaded = true
		cacheMut.Unlock()
	}

	// Fetch agents
	resp, err := httpClient.Get(orchestratorURL + "/agents")
	if err != nil {
		slog.Warn("refresh agents failed", "err", err)
		return
	}
	defer resp.Body.Close()

	var agentsResp map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&agentsResp); err == nil {
		cacheMut.Lock()
		if rawAgents, ok := agentsResp["agents"]; ok {
			// Orchestrator returns agents as an array of objects: [{"id":"...","name":"C2"},...]
			// Convert to map for frontend lookup
			switch v := rawAgents.(type) {
			case []interface{}:
				newCache := make(map[string]any)
				for _, item := range v {
					if m, ok := item.(map[string]any); ok {
						if id, ok := m["id"].(string); ok {
							newCache[id] = m
						}
					}
				}
				agentCache = newCache
			case map[string]any:
				agentCache = v
			}
		} else {
			agentCache = agentsResp
		}
		cacheLoaded = true
		cacheMut.Unlock()
	}

	// Fetch task stats
	resp2, err := httpClient.Get(orchestratorURL + "/tasks/stats")
	if err != nil {
		slog.Warn("refresh tasks failed", "err", err)
		return
	}
	defer resp2.Body.Close()

	var tasksResp map[string]any
	if err := json.NewDecoder(resp2.Body).Decode(&tasksResp); err == nil {
		cacheMut.Lock()
		taskCache = tasksResp
		cacheMut.Unlock()
	}

	slog.Info("cache refreshed", "agents", len(agentCache))
}

// ── Task dispatch ──────────────────────────────────────────────────────

func buildTask(text string) map[string]any {
	taskType := detectTaskType(text)
	return map[string]any{
		"title":        truncate(text, 80),
		"description":  text,
		"task_type":    taskType,
		"context_goal": text,
		"priority":     50,
		"created_by":   "desktop",
		"payload": map[string]any{
			"context": map[string]any{
				"goal": text,
			},
		},
		"acceptance_check": map[string]any{
			"type": acceptanceType(taskType),
		},
		"required_capabilities": map[string]any{
			"source":     "desktop",
			"agent_type": agentTypeForTask(taskType),
		},
	}
}

func agentTypeForTask(taskType string) string {
	switch taskType {
	case "review", "audit", "analysis", "research":
		return "opencode"
	case "deployment":
		return "claude_code"
	default:
		return "generic"
	}
}

func acceptanceType(taskType string) string {
	switch taskType {
	case "coding", "deployment":
		return "command"
	default:
		return "describe"
	}
}

func detectTaskType(text string) string {
	lower := strings.ToLower(text)
	switch {
	case strings.Contains(lower, "审查") || strings.Contains(lower, "review"):
		return "review"
	case strings.Contains(lower, "修复") || strings.Contains(lower, "fix") || strings.Contains(lower, "bug"):
		return "coding"
	case strings.Contains(lower, "部署") || strings.Contains(lower, "deploy"):
		return "deployment"
	case strings.Contains(lower, "研究") || strings.Contains(lower, "research"):
		return "research"
	default:
		return "coding"
	}
}

// ── Chat API ──────────────────────────────────────────────────────────

type gatewayChatReceipt struct {
	Status                 string `json:"status"`
	EventID                string `json:"event_id"`
	Route                  string `json:"route"`
	TargetConnected        *bool  `json:"target_connected"`
	DeliveredToConnections *int   `json:"delivered_to_connections"`
	AckRequired            *bool  `json:"ack_required"`
}

func chatReceiptStatus(receipt gatewayChatReceipt) (string, string) {
	if receipt.TargetConnected != nil && !*receipt.TargetConnected {
		return MessageStatusFailed, "target_offline"
	}
	if receipt.DeliveredToConnections != nil && *receipt.DeliveredToConnections == 0 {
		return MessageStatusFailed, "target_offline"
	}
	if receipt.Status != "" {
		return receipt.Status, ""
	}
	return MessageStatusAccepted, ""
}

type streamEvent struct {
	Kind string `json:"kind"`
	Data any    `json:"data"`
}

type statusEvent struct {
	MessageID int64  `json:"message_id"`
	Status    string `json:"status"`
	EventID   string `json:"event_id,omitempty"`
	Source    string `json:"source"`
}

type workflowEvent struct {
	MessageID int64  `json:"message_id,omitempty"`
	Text      string `json:"text"`
	Source    string `json:"source"`
	Category  string `json:"category"`
}

func appendChatMessage(message ChatMessage) ChatMessage {
	chatMsgCounter++
	if message.ID == 0 {
		message.ID = chatMsgCounter
	}
	chatMessages = append(chatMessages, message)
	trimChatMessagesLocked()
	return message
}

func trimChatMessagesLocked() {
	const softLimit = 200
	const hardLimit = 250
	for len(chatMessages) > softLimit {
		removeIndex := -1
		for i, message := range chatMessages {
			if message.Status != MessageStatusFailed && message.Status != MessageStatusRetrying {
				removeIndex = i
				break
			}
		}
		if removeIndex == -1 {
			if len(chatMessages) <= hardLimit {
				return
			}
			removeIndex = 0
		}
		chatMessages = append(chatMessages[:removeIndex], chatMessages[removeIndex+1:]...)
	}
}

func publishStreamEvent(kind string, data any) {
	payload, err := json.Marshal(streamEvent{Kind: kind, Data: data})
	if err != nil {
		return
	}
	select {
	case sseBroadcast <- payload:
	default:
	}
}

func ackGatewayEvent(eventID string) {
	if eventID == "" {
		return
	}
	body, _ := json.Marshal(map[string]any{
		"event_id":    eventID,
		"event_key":   "chat",
		"consumer_id": obAgentID,
		"status":      "ack",
	})
	resp, err := httpClient.Post(gatewayHTTPBase()+"/events/ack", "application/json", bytes.NewReader(body))
	if err != nil {
		slog.Warn("gateway ack failed", "event_id", eventID, "err", err)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		slog.Warn("gateway ack non-2xx", "event_id", eventID, "status", resp.StatusCode)
	}
}
func markLatestSentAckedLocked(fromAgentID string) (ChatMessage, bool) {
	for i := len(chatMessages) - 1; i >= 0; i-- {
		message := chatMessages[i]
		if message.Direction != "sent" || message.Status == MessageStatusAcked {
			continue
		}
		if fromAgentID != "" && message.ToAgent != "" && message.ToAgent != fromAgentID {
			continue
		}
		chatMessages[i].Status = MessageStatusAcked
		return chatMessages[i], true
	}
	return ChatMessage{}, false
}

// handleChatSend sends a chat message to a target agent via Gateway WSS.
func handleChatSend(w http.ResponseWriter, r *http.Request) {
	var req struct {
		TargetAgentID string `json:"target_agent_id"`
		Text          string `json:"text"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.TargetAgentID == "" || req.Text == "" {
		writeJSON(w, 400, map[string]any{"error": "target_agent_id and text required"})
		return
	}

	if wsClient == nil || !wsClient.IsConnected() {
		writeJSON(w, 503, map[string]any{"error": "gateway not connected"})
		return
	}

	chatPayload := map[string]any{
		"from":            "老板",
		"from_agent_id":   obAgentID,
		"target_agent_id": req.TargetAgentID,
		"text":            req.Text,
		"conv_id":         obAgentID,
	}
	chatBody, _ := json.Marshal(chatPayload)
	resp, err := httpClient.Post(gatewayHTTPBase()+"/chat", "application/json", bytes.NewReader(chatBody))
	if err != nil {
		writeJSON(w, 502, map[string]any{"error": "gateway post failed: " + err.Error()})
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		writeJSON(w, 502, map[string]any{"error": fmt.Sprintf("gateway returned %d", resp.StatusCode)})
		return
	}

	var receipt gatewayChatReceipt
	if err := json.NewDecoder(resp.Body).Decode(&receipt); err != nil {
		writeJSON(w, 502, map[string]any{"error": "gateway receipt decode failed"})
		return
	}
	obStatus, failureReason := chatReceiptStatus(receipt)

	chatMsgMu.Lock()
	cm := appendChatMessage(ChatMessage{
		Text:                   req.Text,
		ToAgent:                req.TargetAgentID,
		Status:                 obStatus,
		Timestamp:              time.Now().UnixMilli(),
		Direction:              "sent",
		EventID:                receipt.EventID,
		Route:                  receipt.Route,
		TargetConnected:        receipt.TargetConnected,
		DeliveredToConnections: receipt.DeliveredToConnections,
		AckRequired:            receipt.AckRequired,
		FailureReason:          failureReason,
		LegacyToAgent:          req.TargetAgentID,
		LegacyContent:          req.Text,
	})
	messageID := cm.ID
	chatMsgMu.Unlock()

	publishStreamEvent("status", statusEvent{MessageID: messageID, Status: obStatus, EventID: receipt.EventID, Source: "gateway_receipt"})
	workflowText := "Gateway 已接收，等待目标 Agent..."
	if obStatus == MessageStatusFailed {
		workflowText = "Gateway 已接收，但目标 Agent 未在线或未投递"
	}
	publishStreamEvent("workflow", workflowEvent{MessageID: messageID, Text: workflowText, Source: "local_derived", Category: "comm"})

	slog.Info("chat accepted", "to", req.TargetAgentID, "event_id", receipt.EventID, "route", receipt.Route, "status", obStatus)
	writeJSON(w, 200, map[string]any{
		"status":                   obStatus,
		"event_id":                 receipt.EventID,
		"route":                    receipt.Route,
		"target_connected":         receipt.TargetConnected,
		"delivered_to_connections": receipt.DeliveredToConnections,
		"ack_required":             receipt.AckRequired,
		"failure_reason":           failureReason,
		"message_id":               messageID,
	})
}

// handleChatMessages returns new messages since a given ID for polling.
func handleChatMessages(w http.ResponseWriter, r *http.Request) {
	sinceStr := r.URL.Query().Get("since")
	var since int64
	if sinceStr != "" {
		fmt.Sscanf(sinceStr, "%d", &since)
	}

	chatMsgMu.Lock()
	var newMsgs []ChatMessage
	for _, m := range chatMessages {
		if m.ID > since {
			newMsgs = append(newMsgs, m)
		}
	}
	chatMsgMu.Unlock()

	if newMsgs == nil {
		newMsgs = []ChatMessage{}
	}
	writeJSON(w, 200, map[string]any{"messages": newMsgs})
}

// ── SSE (Server-Sent Events) ─────────────────────────────────────────

// sseHub fans out SSE broadcasts to all connected frontend clients.
func sseHub() {
	for {
		select {
		case client := <-sseRegister:
			sseClientsMu.Lock()
			sseClients[client] = struct{}{}
			sseClientsMu.Unlock()

		case client := <-sseUnregister:
			sseClientsMu.Lock()
			delete(sseClients, client)
			close(client)
			sseClientsMu.Unlock()

		case msg := <-sseBroadcast:
			sseClientsMu.Lock()
			for client := range sseClients {
				select {
				case client <- msg:
				default:
					// slow client, skip
				}
			}
			sseClientsMu.Unlock()
		}
	}
}

// handleChatStream is an SSE endpoint that pushes new chat messages in real-time.
func handleChatStream(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming not supported", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	// No Access-Control-Allow-Origin: the chat stream is same-origin in
	// production (served via reverse proxy). A wildcard here would let any
	// site the operator visits cross-origin read all agent comms. Origin
	// policy belongs in the auth layer (see ob-auth-layer spec), not here.

	// Register this client
	ch := make(chan []byte, 32)
	sseRegister <- ch

	ctx := r.Context()
	defer func() { sseUnregister <- ch }()

	// Send current state (last 20 messages)
	chatMsgMu.Lock()
	start := 0
	if len(chatMessages) > 20 {
		start = len(chatMessages) - 20
	}
	for _, m := range chatMessages[start:] {
		data, _ := json.Marshal(streamEvent{Kind: "message", Data: m})
		fmt.Fprintf(w, "data: %s\n\n", data)
	}
	chatMsgMu.Unlock()
	flusher.Flush()

	// Stream new messages
	for {
		select {
		case <-ctx.Done():
			return
		case msg, ok := <-ch:
			if !ok {
				return
			}
			fmt.Fprintf(w, "data: %s\n\n", msg)
			flusher.Flush()
		}
	}
}

// ── Auth ──────────────────────────────────────────────────────────────

// tryLogin attempts to get a JWT token from the gateway.
func tryLogin() string {
	username := envDefault("UA_AUTH_USERNAME", "admin")
	password := os.Getenv("UA_AUTH_PASSWORD")
	if password == "" {
		slog.Warn("no UA_AUTH_PASSWORD set, WS will connect unauthenticated")
		return ""
	}

	body, _ := json.Marshal(map[string]string{
		"username": username,
		"password": password,
		"name":     "OB Cockpit",
		"agent_id": obAgentID,
	})

	// Gateway URL from ws:// to http://
	httpGateway := strings.Replace(gatewayURL, "ws://", "http://", 1)
	httpGateway = strings.Replace(httpGateway, "wss://", "https://", 1)
	// Strip /ws path
	httpGateway = strings.Replace(httpGateway, "/ws", "", 1)

	resp, err := httpClient.Post(
		httpGateway+"/auth/login",
		"application/json",
		strings.NewReader(string(body)),
	)
	if err != nil {
		slog.Warn("login failed", "err", err)
		return ""
	}
	defer resp.Body.Close()

	var result map[string]string
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return ""
	}

	token := result["token"]
	obAppID = result["app_id"]
	slog.Info("login successful", "agent_id", obAgentID, "app_id", obAppID)
	return token
}

// ── Proxy fallback ────────────────────────────────────────────────────

func proxyToOrchestrator(w http.ResponseWriter, path string) {
	resp, err := httpClient.Get(orchestratorURL + path)
	if err != nil {
		writeJSON(w, 502, map[string]any{"error": "orchestrator unreachable"})
		return
	}
	defer resp.Body.Close()

	w.Header().Set("Content-Type", "application/json")
	io.Copy(w, resp.Body)
}

// ── Helpers ───────────────────────────────────────────────────────────

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func envDefault(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

// parseWSPayload safely extracts payload from a WS message (handles both string and object).
func parseWSPayload(raw json.RawMessage) map[string]any {
	var result map[string]any
	if err := json.Unmarshal(raw, &result); err != nil {
		// Try as a string-encoded JSON
		var s string
		if err2 := json.Unmarshal(raw, &s); err2 == nil {
			json.Unmarshal([]byte(s), &result)
		}
	}
	if result == nil {
		result = make(map[string]any)
	}
	return result
}

func truncate(s string, max int) string {
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	return string(runes[:max])
}

func loggingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Accept")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
		slog.Info("http",
			"method", r.Method,
			"path", r.URL.Path,
			"ms", time.Since(start).Milliseconds())
	})
}
