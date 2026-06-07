package main

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/konspace/***REMOVED***-go/internal/db"
	"github.com/konspace/***REMOVED***-go/internal/gateway"
)

func main() {
	log.SetFlags(log.LstdFlags | log.Lshortfile)
	log.Println("UnionAgents Go — Gateway starting...")

	// ── Auth init ────────────────────────────────────────────────
	gateway.InitAuth()

	// ── Database (optional — gateway can work without) ──────────
	var pool *pgxpool.Pool

	p, err := db.Connect(context.Background())
	if err != nil {
		log.Printf("WARNING: db connect failed (gateway will run without token persistence): %v", err)
	} else {
		pool = p
		defer pool.Close()
		db.RunMigrations(context.Background())
	}

	// ── HTTP Router ──────────────────────────────────────────────
	r := chi.NewRouter()
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.RealIP)
	r.Use(middleware.Timeout(60 * time.Second))
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"*"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
		AllowCredentials: true,
		MaxAge:           300,
	}))
	r.Use(gateway.AuthMiddleware(pool))

	// ── Routes ───────────────────────────────────────────────────
	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{
			"status":  "ok",
			"service": "***REMOVED***-go-gateway",
			"time":    time.Now().UTC().Format(time.RFC3339),
		})
	})

	// Auth
	r.Post("/auth/login", func(w http.ResponseWriter, r *http.Request) {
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

	r.Post("/auth/logout", func(w http.ResponseWriter, r *http.Request) {
		token := gateway.ExtractToken(r)
		gateway.Logout(r.Context(), pool, token)
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	// Agent output WebSocket
	r.Get("/agents/{agentID}/output", func(w http.ResponseWriter, r *http.Request) {
		agentID := chi.URLParam(r, "agentID")
		gateway.HandleAgentOutput(w, r, pool, agentID)
	})

	// Dispatch endpoint (internal)
	r.Post("/tasks/dispatch", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			TaskID     string                 `json:"task_id"`
			TargetAgentID *string             `json:"target_agent_id"`
			Task       map[string]interface{} `json:"task"`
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

	// ── Start HTTP server ────────────────────────────────────────
	port := os.Getenv("GATEWAY_PORT")
	if port == "" {
		port = "8001"
	}

	srv := &http.Server{
		Addr:         ":" + port,
		Handler:      r,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 60 * time.Second,
		IdleTimeout:  120 * time.Second,
	}

	go func() {
		sigCh := make(chan os.Signal, 1)
		signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
		<-sigCh
		log.Println("Shutting down...")
		shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer shutdownCancel()
		srv.Shutdown(shutdownCtx)
	}()

	log.Printf("Gateway listening on :%s", port)
	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("server: %v", err)
	}
	log.Println("Gateway stopped.")
}

func writeJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}
