package main

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/konspace/***REMOVED***-go/internal/db"
	"github.com/konspace/***REMOVED***-go/internal/gateway"
)

func main() {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo})))
	slog.Info("UnionAgents Go — Gateway starting...")

	// Auth init
	gateway.InitAuth()

	// Database (optional)
	var pool *pgxpool.Pool
	p, err := db.Connect(context.Background())
	if err != nil {
		slog.Warn("db connect failed (gateway will run without token persistence)", "err", err)
	} else {
		pool = p
		defer pool.Close()
		db.RunMigrations(context.Background())
	}

	mux := http.NewServeMux()

	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{
			"status":  "ok",
			"service": "***REMOVED***-go-gateway",
			"time":    time.Now().UTC().Format(time.RFC3339),
		})
	})

	mux.HandleFunc("POST /auth/login", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Username string `json:"username"`
			Password string `json:"password"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid body"})
			return
		}
		token, err := gateway.Login(req.Username, req.Password)
		if err != nil {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"token": token})
	})

	mux.HandleFunc("POST /auth/logout", func(w http.ResponseWriter, r *http.Request) {
		token := gateway.ExtractToken(r)
		gateway.Logout(r.Context(), pool, token)
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	// Client WebSocket (for OB / Cockpit / Launchers)
	mux.HandleFunc("GET /ws", func(w http.ResponseWriter, r *http.Request) {
		token := gateway.ExtractToken(r)
		if !gateway.VerifyToken(r.Context(), pool, token) {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		gateway.HandleClientWS(w, r)
	})

	mux.HandleFunc("GET /agents/{agentID}/output", func(w http.ResponseWriter, r *http.Request) {
		agentID := r.PathValue("agentID")
		gateway.HandleAgentOutput(w, r, pool, agentID)
	})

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

	// Broadcast endpoint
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
		// Broadcast to agents (task dispatch, completion)
		gateway.BroadcastToAllAgents(payload)
		// Also broadcast to OB/Cockpit clients (chat:reply, task events)
		gateway.BroadcastToAllClients(payload)
		slog.Info("broadcast event", "type", eventType, "task", taskID)
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	// Start agent name → UUID cache (for chat routing by name)
	go gateway.SyncAgentNameCache(context.Background(), "http://***REMOVED***:8000")

	// Middleware chain
	var handler http.Handler = mux
	handler = gateway.AuthMiddleware(pool)(handler)
	handler = corsMiddleware(handler)
	handler = recoverMiddleware(handler)
	handler = loggingMiddleware(handler)
	handler = wsTimeoutMiddleware(handler)

	port := os.Getenv("GATEWAY_PORT")
	if port == "" {
		port = "8001"
	}

	srv := &http.Server{
		Addr:         ":" + port,
		Handler:      handler,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 60 * time.Second,
		IdleTimeout:  120 * time.Second,
	}

	go func() {
		sigCh := make(chan os.Signal, 1)
		signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
		<-sigCh
		slog.Info("Shutting down...")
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

// wsTimeoutMiddleware applies http.TimeoutHandler only to non-WebSocket requests.
// This preserves http.Hijacker for WebSocket upgrades (broken by TimeoutHandler).
func wsTimeoutMiddleware(next http.Handler) http.Handler {
	timeout := http.TimeoutHandler(next, 60*time.Second, "")
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.EqualFold(r.Header.Get("Upgrade"), "websocket") {
			next.ServeHTTP(w, r)
			return
		}
		timeout.ServeHTTP(w, r)
	})
}
