package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/konspace/***REMOVED***-go/internal/db"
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

	orchestrator.SetPool(pool)

	// ── Scanner background loop ──────────────────────────────────
	scannerCtx, scannerCancel := context.WithCancel(context.Background())
	defer scannerCancel()
	go orchestrator.RunScanLoop(scannerCtx, pool)

	// ── HTTP Router (chi) ────────────────────────────────────────
	r := chi.NewRouter()
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(60 * time.Second))

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"status":"ok","service":"***REMOVED***-go-orchestrator"}`))
	})

	r.Post("/tasks", orchestrator.CreateTask)
	r.Post("/tasks/poll", orchestrator.PollTask)
	r.Post("/tasks/{taskID}/complete", orchestrator.CompleteTask)
	r.Get("/tasks/stats", orchestrator.TaskStats)
	r.Post("/agents/register", orchestrator.AgentRegister)
	r.Post("/agents/{agentID}/heartbeat", orchestrator.Heartbeat)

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

	log.Printf("Orchestrator (Go) listening on :%s", port)
	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("Orchestrator failed: %v", err)
	}
}
