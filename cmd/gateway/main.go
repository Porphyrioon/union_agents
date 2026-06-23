package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/konspace/***REMOVED***-go/internal/boundary"
	"github.com/konspace/***REMOVED***-go/internal/db"
	"github.com/konspace/***REMOVED***-go/internal/gateway"
)

func main() {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo})))
	slog.Info("UnionAgents Go — Gateway starting...")

	// ── Auth init ────────────────────────────────────────────────
	gateway.InitAuth()
	sweeperCtx, sweeperCancel := context.WithCancel(context.Background())
	defer sweeperCancel()
	gateway.StartConnectionSweeper(
		sweeperCtx,
		time.Duration(envInt("GATEWAY_CONNECTION_SWEEP_SECONDS", 30))*time.Second,
		time.Duration(envInt("GATEWAY_CONNECTION_STALE_SECONDS", 180))*time.Second,
	)
	gateway.StartRetryLoop(sweeperCtx)

	// ── Database (optional — gateway can work without) ──────────
	var pool *pgxpool.Pool

	p, err := db.Connect(context.Background())
	if err != nil {
		slog.Warn("db connect failed (gateway will run without token persistence)", "err", err)
	} else {
		pool = p
		defer pool.Close()
		db.RunMigrations(context.Background())
		gateway.InitPool(pool)
		gateway.LoadIdentitiesFromDB(context.Background())
	}

	// ── HTTP Router (stdlib) ─────────────────────────────────────
	mux := http.NewServeMux()

	// health
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{
			"status":  "ok",
			"service": "***REMOVED***-go-gateway",
			"time":    time.Now().UTC().Format(time.RFC3339),
		})
	})

	mux.HandleFunc("GET /boundary", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, boundary.NewSnapshot(
			"uas-gateway",
			"UAS-owned JD-ECS HTTP/WS relay for chat delivery, ready/ack/replay, and event status.",
		))
	})

	// Auth
	mux.HandleFunc("POST /auth/login", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Username string `json:"username"`
			Password string `json:"password"`
			Name     string `json:"name"`
			AgentID  string `json:"agent_id"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid body"})
			return
		}
		identity, token, err := gateway.LoginClient(req.Username, req.Password, req.Name, req.AgentID)
		if err != nil {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
			return
		}
		resp := map[string]string{"token": token}
		if identity != nil {
			resp["app_id"] = identity.AppID
			resp["expires_at"] = identity.ExpiresAt.Format(time.RFC3339)
		}
		writeJSON(w, http.StatusOK, resp)
	})

	mux.HandleFunc("POST /auth/logout", func(w http.ResponseWriter, r *http.Request) {
		token := gateway.ExtractToken(r)
		gateway.Logout(r.Context(), pool, token)
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	// Register client (for OB/Cockpit)
	mux.HandleFunc("POST /register/client", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Type    string `json:"type"`
			Name    string `json:"name"`
			AgentID string `json:"agent_id"`
			Version string `json:"version"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid body"})
			return
		}

		identity, token, err := gateway.RegisterClient(req.Name, req.AgentID)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		writeJSON(w, http.StatusOK, map[string]interface{}{
			"app_id":     identity.AppID,
			"secret":     identity.Secret,
			"expires_at": identity.ExpiresAt.Format(time.RFC3339),
			"token":      token,
		})
	})

	// Register agent (for UAS-CLI)
	mux.HandleFunc("POST /register/agent", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Type      string `json:"type"`
			AgentType string `json:"agent_type"`
			AgentID   string `json:"agent_id"`
			AgentName string `json:"agent_name"`
			Version   string `json:"version"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid body"})
			return
		}

		agentType := req.AgentType
		if agentType == "" && req.Type != "agent" {
			agentType = req.Type
		}
		identity, token, err := gateway.RegisterAgent(req.AgentID, req.AgentName, agentType)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}

		writeJSON(w, http.StatusOK, map[string]interface{}{
			"app_id":     identity.AppID,
			"secret":     identity.Secret,
			"agent_type": identity.AgentType,
			"expires_at": identity.ExpiresAt.Format(time.RFC3339),
			"token":      token,
		})
	})

	// Client WebSocket (for OB / Cockpit) — authenticates with app_id + token
	mux.HandleFunc("GET /ws", func(w http.ResponseWriter, r *http.Request) {
		appID := r.URL.Query().Get("app_id")
		token := r.URL.Query().Get("token")

		if appID != "" {
			// New app_id-based authentication (agents and registered clients)
			if !gateway.VerifyAppIDToken(appID, token) {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
		} else {
			// Legacy: admin JWT token in query param or Authorization header
			if token == "" {
				token = gateway.ExtractToken(r)
			}
			if !gateway.VerifyToken(r.Context(), pool, token) {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
		}

		gateway.HandleClientWS(w, r, appID)
	})

	// Agent output WebSocket
	mux.HandleFunc("GET /agents/{agentID}/output", func(w http.ResponseWriter, r *http.Request) {
		agentID := r.PathValue("agentID")
		gateway.HandleAgentOutput(w, r, pool, agentID)
	})

	// Dispatch endpoint (internal)
	mux.HandleFunc("POST /tasks/dispatch", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			TaskID        string                 `json:"task_id"`
			TargetAgentID *string                `json:"target_agent_id"`
			Task          map[string]interface{} `json:"task"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid body"})
			return
		}

		if req.TargetAgentID == nil || *req.TargetAgentID == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "target_agent_id is required"})
			return
		}

		if err := gateway.DispatchTask(*req.TargetAgentID, req.Task); err != nil {
			writeJSON(w, http.StatusOK, map[string]string{
				"status":  "queued",
				"message": err.Error(),
			})
			return
		}

		writeJSON(w, http.StatusOK, map[string]string{"status": "dispatched"})
	})

	// Broadcast endpoint — receives events from orchestrator, routes by event type
	mux.HandleFunc("POST /broadcast", func(w http.ResponseWriter, r *http.Request) {
		var evt map[string]interface{}
		if err := json.NewDecoder(r.Body).Decode(&evt); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid body"})
			return
		}

		taskID, _ := evt["task_id"].(string)
		eventType, _ := evt["type"].(string)

		if taskID == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "task_id required"})
			return
		}

		payload, _ := json.Marshal(evt)

		// Route by event type
		if eventType == "task:dispatch" {
			// Send to target Agent via app_id mapping
			agentID, _ := evt["agent_id"].(string)
			if agentID == "" {
				agentID, _ = evt["target_agent_id"].(string)
			}
			if agentID != "" {
				// Try new identity-based routing first
				appID := gateway.GetAgentAppID(agentID)
				if appID != "" {
					gateway.BroadcastToApp(appID, payload)
					slog.Info("broadcast task:dispatch to agent (via app_id)", "agent", agentID, "app_id", appID, "task", taskID)
				} else {
					// Fallback to old connection-based routing for backward compatibility
					gateway.BroadcastToAgent(agentID, payload)
					slog.Info("broadcast task:dispatch to agent (legacy)", "agent", agentID, "task", taskID)
				}
			}
		} else {
			// task:complete, task:failed, etc. — send to all OB clients
			gateway.BroadcastToAllClients(payload)
			slog.Info("broadcast event to clients", "type", eventType, "task", taskID)
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	mux.HandleFunc("GET /events/status", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, gateway.EventStatusSnapshot())
	})

	mux.HandleFunc("GET /events/replay", func(w http.ResponseWriter, r *http.Request) {
		eventKey := r.URL.Query().Get("event_key")
		sinceEventID := r.URL.Query().Get("since_event_id")
		events := gateway.ReplayEventsSince(eventKey, sinceEventID)
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"status":         "ok",
			"event_key":      eventKey,
			"since_event_id": sinceEventID,
			"events":         events,
		})
	})

	mux.HandleFunc("POST /events/ack", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			EventID    string `json:"event_id"`
			EventKey   string `json:"event_key"`
			ConsumerID string `json:"consumer_id"`
			Status     string `json:"status"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid body"})
			return
		}
		if req.EventID == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "event_id is required"})
			return
		}
		if req.EventKey == "" {
			req.EventKey = "chat"
		}
		if req.ConsumerID == "" {
			req.ConsumerID = "http-replay-consumer"
		}
		if req.Status == "" {
			req.Status = "ack"
		}
		gateway.RecordEventConsumerStatus(req.EventID, req.EventKey, req.ConsumerID, req.Status)
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"status":   "ok",
			"event_id": req.EventID,
		})
	})

	// Chat endpoint — real-time conversation relay (event-stream model, like lark event bus).
	// Bypasses the Orchestrator task table entirely: a message in → routed straight to the
	// target consumer's live WebSocket. target_agent_id set → push to that agent;
	// empty (an agent's reply) → broadcast to all OB clients.
	chatHandler := func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			EventType       string                 `json:"event_type"`
			ClientMessageID string                 `json:"client_message_id"`
			From            string                 `json:"from"`            // sender display name (user, or agent codename)
			FromAgentID     string                 `json:"from_agent_id"`   // set by an agent when replying
			TargetAgentID   string                 `json:"target_agent_id"` // set by OB when addressing an agent
			Text            string                 `json:"text"`
			ConvID          string                 `json:"conv_id"` // optional conversation id for multi-session routing
			Source          map[string]interface{} `json:"source"`
			Target          map[string]interface{} `json:"target"`
			Delivery        map[string]interface{} `json:"delivery"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid body"})
			return
		}
		if req.Text == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "text is required"})
			return
		}

		now := time.Now().UTC()
		eventID := newPrefixedID("evt")
		messageID := newPrefixedID("msg")
		convID := req.ConvID
		if convID == "" {
			convID = newPrefixedID("conv")
		}

		if req.EventType == "" {
			req.EventType = "chat.message.created"
		}
		source := req.Source
		if source == nil {
			source = map[string]interface{}{
				"kind":     chatSourceKind(req.FromAgentID),
				"agent_id": req.FromAgentID,
				"name":     req.From,
			}
		}
		target := req.Target
		if target == nil {
			target = map[string]interface{}{
				"kind":     chatTargetKind(req.TargetAgentID),
				"agent_id": req.TargetAgentID,
			}
		}
		deliveryMeta := req.Delivery
		if deliveryMeta == nil {
			deliveryMeta = map[string]interface{}{
				"requires_ack": true,
				"attempt":      1,
			}
		}
		deliveryMeta["requires_ack"] = true

		msg := map[string]interface{}{
			"type":              "chat",
			"event_id":          eventID,
			"event_type":        req.EventType,
			"message_id":        messageID,
			"client_message_id": req.ClientMessageID,
			"conversation_id":   convID,
			"from":              req.From,
			"from_agent_id":     req.FromAgentID,
			"target_agent_id":   req.TargetAgentID,
			"text":              req.Text,
			"conv_id":           convID,
			"ts":                now.Format(time.RFC3339),
			"source":            source,
			"target":            target,
			"delivery":          deliveryMeta,
		}
		// Resolve target_agent_id to canonical UUID if it's a name.
		// This ensures isReplyFor matching works: the delivered message
		// carries the UUID, and the agent's reply from_agent_id matches.
		resolvedTargetID := req.TargetAgentID
		if resolvedTargetID != "" {
			if uuid := gateway.ResolveAgentID(resolvedTargetID); uuid != "" {
				resolvedTargetID = uuid
				// Update the message payload with the resolved UUID
				msg["target_agent_id"] = resolvedTargetID
			}
		}
		payload, _ := json.Marshal(msg)

		var delivery gateway.DeliveryResult
		route := "gateway.ws.clients"
		retryRoute := "ob_clients"
		retryAppID := ""
		if req.TargetAgentID != "" {
			// OB → Agent: stream straight to the target agent's live connection.
			appID := gateway.GetAgentAppID(resolvedTargetID)
			if appID == "" && req.TargetAgentID != resolvedTargetID {
				appID = gateway.GetAgentAppID(req.TargetAgentID)
			}
			slog.Info("chat route lookup", "target_agent_id", req.TargetAgentID, "resolved", resolvedTargetID, "found_app_id", appID)
			if appID != "" {
				delivery = gateway.BroadcastToApp(appID, payload)
				route = "gateway.ws.agent_app"
				retryRoute = "agent_app"
				retryAppID = appID
				slog.Info("chat → agent (via app_id)", "agent", req.TargetAgentID, "resolved", resolvedTargetID, "app_id", appID, "event_id", eventID, "delivered", delivery.DeliveredToConnections)
			} else {
				delivery = gateway.BroadcastToAgent(resolvedTargetID, payload)
				route = "gateway.ws.agent_legacy"
				retryRoute = "agent_legacy"
				slog.Info("chat → agent (legacy)", "agent", req.TargetAgentID, "resolved", resolvedTargetID, "event_id", eventID, "delivered", delivery.DeliveredToConnections)
			}
		} else {
			// Agent → OB: broadcast the reply to connected OB/Cockpit clients only.
			// Do NOT broadcast to agents — they only receive targeted messages.
			// Broadcasting to agents caused R5 to spam error replies to every
			// message, flooding the Gateway and breaking other agents' comms.
			delivery = gateway.BroadcastToAllClients(payload)
			slog.Info("chat → ob_clients", "from_agent", req.FromAgentID, "event_id", eventID, "delivered", delivery.DeliveredToConnections)
		}
		gateway.StoreEventForReplay(eventID, "chat", payload)
		gateway.RecordEventDeliveryRouted(eventID, "chat", delivery.DeliveredToConnections, retryAppID, retryRoute)
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"status":                   "accepted",
			"accepted":                 true,
			"event_id":                 eventID,
			"event_type":               req.EventType,
			"message_id":               messageID,
			"client_message_id":        req.ClientMessageID,
			"conversation_id":          convID,
			"conv_id":                  convID,
			"target_connected":         delivery.TargetConnected,
			"connection_count":         delivery.ConnectionCount,
			"delivered_to_connections": delivery.DeliveredToConnections,
			"failed_writes":            delivery.FailedWrites,
			"ack_required":             true,
			"route":                    route,
		})
	}
	mux.HandleFunc("POST /chat", chatHandler)
	mux.HandleFunc("POST /api/gateway/chat", chatHandler) // alias for legacy clients

	// Binary download (no auth needed — public)
	mux.HandleFunc("GET /download/ils", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", "attachment; filename=ils")
		http.ServeFile(w, r, "/usr/local/bin/ils")
	})

	// Middleware chain: CORS → auth → recover → log → timeout
	// WebSocket paths MUST bypass TimeoutHandler — http.TimeoutHandler wraps ResponseWriter
	// and prevents http.Hijacker, which breaks WebSocket upgrades entirely.
	var handler http.Handler = mux
	handler = gateway.AuthMiddleware(pool)(handler)
	handler = corsMiddleware(handler)
	handler = recoverMiddleware(handler)
	handler = loggingMiddleware(handler)

	// Apply timeout only to non-WS paths
	withTimeout := http.TimeoutHandler(handler, 60*time.Second, "")
	rootHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/ws") || strings.HasPrefix(r.URL.Path, "/agents/") {
			handler.ServeHTTP(w, r)
		} else {
			withTimeout.ServeHTTP(w, r)
		}
	})

	// ── Start HTTP server ────────────────────────────────────────
	port := os.Getenv("GATEWAY_PORT")
	if port == "" {
		port = "8001"
	}

	srv := &http.Server{
		Addr:         ":" + port,
		Handler:      rootHandler,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 0, // 0 = no timeout for WebSocket connections
		IdleTimeout:  120 * time.Second,
	}

	go func() {
		sigCh := make(chan os.Signal, 1)
		signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
		<-sigCh
		slog.Info("Shutting down...")
		sweeperCancel()
		shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer shutdownCancel()
		srv.Shutdown(shutdownCtx)
	}()

	slog.Info("Gateway listening", "port", port)
	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		slog.Error("gateway failed", "err", err)
		os.Exit(1)
	}
	slog.Info("Gateway stopped.")
}

func writeJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(data); err != nil {
		slog.Warn("writeJSON encode", "err", err)
	}
}

func newPrefixedID(prefix string) string {
	var b [12]byte
	if _, err := rand.Read(b[:]); err != nil {
		return prefix + "_" + strconv.FormatInt(time.Now().UnixNano(), 36)
	}
	return prefix + "_" + hex.EncodeToString(b[:])
}

func chatSourceKind(fromAgentID string) string {
	if fromAgentID != "" {
		return "ils_daemon"
	}
	return "ob"
}

func chatTargetKind(targetAgentID string) string {
	if targetAgentID != "" {
		return "ils_daemon"
	}
	return "ob"
}

func envInt(key string, fallback int) int {
	raw := os.Getenv(key)
	if raw == "" {
		return fallback
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n <= 0 {
		return fallback
	}
	return n
}

// corsMiddleware adds permissive CORS headers (replaces chi/cors).
func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Accept, Authorization, Content-Type")
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		w.Header().Set("Access-Control-Max-Age", "300")

		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// loggingMiddleware logs every request.
func loggingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		slog.Info("http",
			"method", r.Method,
			"path", r.URL.Path,
			"duration_ms", time.Since(start).Milliseconds(),
		)
	})
}

// recoverMiddleware recovers from panics in handlers.
func recoverMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rv := recover(); rv != nil {
				slog.Error("handler panic", "path", r.URL.Path, "panic", rv)
				http.Error(w, `{"error":"internal server error"}`, http.StatusInternalServerError)
			}
		}()
		next.ServeHTTP(w, r)
	})
}
