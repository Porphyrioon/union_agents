package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"

	"github.com/konspace/***REMOVED***-go/internal/ironlaw"
)

func main() {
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

	log.Printf("ILS server starting on :%s", port)
	if err := http.ListenAndServe(":"+port, mux); err != nil {
		log.Fatalf("ILS server failed: %v", err)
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
	json.NewEncoder(w).Encode(resp)
}

func handleHealth(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{
		"status":  "ok",
		"service": "iron-law-go",
	})
}

func cliDispatch(args []string) {
	if len(args) == 0 {
		fmt.Println("Usage: ils <command> [args]")
		fmt.Println("  enrich <text>         run enrichment on text")
		fmt.Println("  check <task-id>       validate a task (not yet implemented)")
		fmt.Println("  stats                 show iron law statistics (not yet implemented)")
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
		fmt.Printf("check %s: task validation requires orchestrator DB access (not yet wired)\n", args[1])

	case "stats":
		fmt.Println("stats: iron law statistics not yet wired (requires DB)")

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
