package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"

	"github.com/konspace/***REMOVED***-go/internal/ironlaw"
)

func main() {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo})))

	if len(os.Args) > 1 {
		cliDispatch(os.Args[1:])
		return
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/iron-law/enrich", handleEnrich)
	mux.HandleFunc("/iron-law/health", handleHealth)

	port := os.Getenv("ILS_PORT")
	if port == "" {
		port = "8003"
	}

	srv := &http.Server{
		Addr:         ":" + port,
		Handler:      mux,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 30 * time.Second,
		IdleTimeout:  60 * time.Second,
	}
	slog.Info("ILS server starting", "port", port)
	if err := srv.ListenAndServe(); err != nil {
		slog.Error("ILS server failed", "err", err)
		os.Exit(1)
	}
}

func handleEnrich(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req ironlaw.EnrichRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}
	if req.RawText == "" {
		http.Error(w, `{"error":"raw_text is required"}`, http.StatusBadRequest)
		return
	}
	if req.UserID == "" {
		req.UserID = "user"
	}
	if req.Project == "" {
		req.Project = "omima"
	}

	packet := ironlaw.Enrich(req.RawText, req.UserID, req.Project)

	resp := ironlaw.EnrichResponse{
		Enriched:       true,
		SimilarCases:   packet.SimilarCases,
		AmbiguityFlags: packet.AmbiguityFlags,
		RiskLevel:      packet.RiskLevel,
		RiskReasons:    packet.RiskReasons,
		HermesGuidance: packet.HermesGuidance,
		ProcessingMs:   packet.ProcessingMs,
	}

	w.Header().Set("Content-Type", "application/json")
	if err := json.NewEncoder(w).Encode(resp); err != nil {
		slog.Warn("handleEnrich encode", "err", err)
	}
}

func handleHealth(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if err := json.NewEncoder(w).Encode(map[string]string{
		"status":  "ok",
		"service": "iron-law-go",
	}); err != nil {
		slog.Warn("handleHealth encode", "err", err)
	}
}

func cliDispatch(args []string) {
	if len(args) == 0 {
		fmt.Println("Usage: ils <command> [args]")
		fmt.Println("  enrich <text>         run enrichment on text")
		fmt.Println("  check <task-id>       validate a task against ILS rules")
		fmt.Println("  stats                 show ILS task/risk statistics")
		fmt.Println("  case add <title> <f>  add a case (not yet implemented)")
		return
	}

	switch args[0] {
	case "enrich":
		if len(args) < 2 {
			fmt.Println("Usage: ils enrich <text>")
			return
		}
		text := strings.Join(args[1:], " ")
		packet := ironlaw.Enrich(text, "cli-user", "omima")
		b, _ := json.MarshalIndent(packet, "", "  ")
		fmt.Println(string(b))

	case "check":
		if len(args) < 2 {
			fmt.Println("Usage: ils check <task-id>")
			return
		}
		ilsCheck(args[1])

	case "stats":
		ilsStats()

	case "case":
		if len(args) < 3 || args[1] != "add" {
			fmt.Println("Usage: ils case add <title> <file>")
			return
		}
		fmt.Printf("case add %s: case storage not yet wired (requires mem-mcp)\n", args[2])

	default:
		fmt.Printf("unknown command: %s\n", args[0])
		cliDispatch(nil)
	}
}

func connectDB() (*sql.DB, error) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		return nil, fmt.Errorf("DATABASE_URL env var is required")
	}
	return sql.Open("pgx", dsn)
}

func ilsCheck(taskID string) {
	db, err := connectDB()
	if err != nil {
		fmt.Println("db connect:", err)
		return
	}
	defer db.Close()

	var id, title, taskStatus, taskType string
	var payloadRaw []byte
	err = db.QueryRow(
		"SELECT id, title, status, task_type, payload FROM tasks WHERE id = $1",
		taskID,
	).Scan(&id, &title, &taskStatus, &taskType, &payloadRaw)
	if err != nil {
		fmt.Println("task not found:", taskID)
		return
	}

	var payloadMap map[string]interface{}
	if payloadRaw != nil {
		json.Unmarshal(payloadRaw, &payloadMap)
	}
	taskMap := map[string]interface{}{
		"title":     title,
		"task_type": taskType,
		"payload":   payloadMap,
	}

	warnings, ilsErr := ironlaw.ValidateTaskBeforeDispatch(taskMap)

	fmt.Printf("Task:   %s\nStatus: %s\n", title, taskStatus)
	if ilsErr != nil {
		fmt.Println("ILS: BLOCK:", ilsErr)
	} else if len(warnings) > 0 {
		for _, w := range warnings {
			fmt.Println("ILS: WARN:", w)
		}
	} else {
		fmt.Println("ILS: PASS")
	}
}

func ilsStats() {
	db, err := connectDB()
	if err != nil {
		fmt.Println("db connect:", err)
		return
	}
	defer db.Close()

	rows, err := db.Query(
		"SELECT status, count(*) FROM tasks GROUP BY status ORDER BY count(*) DESC",
	)
	if err != nil {
		fmt.Println("query tasks:", err)
		return
	}
	defer rows.Close()

	fmt.Println("=== Task Status ===")
	for rows.Next() {
		var status string
		var count int
		rows.Scan(&status, &count)
		fmt.Printf("  %-15s %d\n", status, count)
	}

	rows2, err := db.Query(
		"SELECT COALESCE(payload->>'risk_level', 'unknown') AS risk, count(*) FROM events WHERE event_type = 'ils.warning' GROUP BY 1 ORDER BY 2 DESC",
	)
	if err != nil {
		fmt.Println("query events:", err)
		return
	}
	defer rows2.Close()

	fmt.Println("\n=== ILS Risk Distribution ===")
	hasRows := false
	for rows2.Next() {
		hasRows = true
		var risk string
		var count int
		rows2.Scan(&risk, &count)
		fmt.Printf("  %-10s %d\n", risk, count)
	}
	if !hasRows {
		fmt.Println("  (no ILS events yet)")
	}
}
