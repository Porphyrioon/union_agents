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
	"github.com/konspace/***REMOVED***-go/internal/db"
	"github.com/konspace/***REMOVED***-go/internal/models"
	"github.com/konspace/***REMOVED***-go/internal/orchestrator"
)

func main() {
	log.SetFlags(log.LstdFlags | log.Lshortfile)
	log.Println("UnionAgents Go — Orchestrator starting...")

	// ── Database ──────────────────────────────────────────────────
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	pool, err := db.Connect(ctx)
	if err != nil {
		log.Fatalf("db connect: %v", err)
	}
	defer pool.Close()

	if err := db.RunMigrations(context.Background()); err != nil {
		log.Printf("WARNING: migrations: %v", err)
	}

	// ── Scanner background loop ──────────────────────────────────
	scannerCtx, scannerCancel := context.WithCancel(context.Background())
	defer scannerCancel()
	go orchestrator.RunScanLoop(scannerCtx, pool)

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
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	// ── Routes ───────────────────────────────────────────────────
	r.Get("/health", healthHandler)

	// Agent endpoints
	r.Post("/agents/{agentID}/heartbeat", func(w http.ResponseWriter, r *http.Request) {
		agentID := chi.URLParam(r, "agentID")
		if err := orchestrator.AgentHeartbeat(r.Context(), pool, agentID); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	// Task endpoints
	r.Post("/tasks/poll", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			AgentID string `json:"agent_id"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid body"})
			return
		}
		if req.AgentID == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "agent_id is required"})
			return
		}

		task, err := orchestrator.PollTaskJSON(r.Context(), pool, req.AgentID)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		if task == nil {
			writeJSON(w, http.StatusOK, map[string]interface{}{"task": nil, "message": "no tasks available"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{"task": task})
	})

	r.Post("/tasks", func(w http.ResponseWriter, r *http.Request) {
		var req orchestrator.CreateTaskRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid body"})
			return
		}
		if req.Title == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "title is required"})
			return
		}
		if req.MaxAttempts <= 0 {
			req.MaxAttempts = orchestrator.DefaultMaxAttempts
		}
		if req.Priority <= 0 {
			req.Priority = 50
		}
		if req.CreatedBy == "" {
			req.CreatedBy = "api"
		}

		task, err := orchestrator.CreateTask(r.Context(), pool, req)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusCreated, task)
	})

	r.Post("/tasks/{taskID}/complete", func(w http.ResponseWriter, r *http.Request) {
		taskID := chi.URLParam(r, "taskID")
		var req orchestrator.CompleteTaskRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid body"})
			return
		}
		if err := orchestrator.CompleteTask(r.Context(), pool, taskID, req); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	r.Get("/tasks/{taskID}", func(w http.ResponseWriter, r *http.Request) {
		taskID := chi.URLParam(r, "taskID")
		task, err := orchestrator.GetTask(r.Context(), pool, taskID)
		if err != nil {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, task)
	})

	r.Get("/tasks", func(w http.ResponseWriter, r *http.Request) {
		status := r.URL.Query().Get("status")
		tasks, err := orchestrator.ListTasks(r.Context(), pool, status, 50)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		if tasks == nil {
			tasks = []models.Task{}
		}
		writeJSON(w, http.StatusOK, tasks)
	})

	// ── Start HTTP server ────────────────────────────────────────
	port := os.Getenv("ORCHESTRATOR_PORT")
	if port == "" {
		port = "8000"
	}

	srv := &http.Server{
		Addr:         ":" + port,
		Handler:      r,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 60 * time.Second,
		IdleTimeout:  120 * time.Second,
	}

	// Graceful shutdown
	go func() {
		sigCh := make(chan os.Signal, 1)
		signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
		<-sigCh
		log.Println("Shutting down...")
		shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer shutdownCancel()
		srv.Shutdown(shutdownCtx)
	}()

	log.Printf("Orchestrator listening on :%s", port)
	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("server: %v", err)
	}
	log.Println("Orchestrator stopped.")
}

// Ensure imports are used
var _ = models.Task{}

func healthHandler(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{
		"status":  "ok",
		"service": "***REMOVED***-go-orchestrator",
		"time":    time.Now().UTC().Format(time.RFC3339),
	})
}

func writeJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}
