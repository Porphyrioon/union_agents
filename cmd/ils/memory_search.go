package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

// cmdMemorySearch implements `ils memory search <keywords>`.
// It queries the orchestrator's full-text search endpoint (?q=)
// and formats results with vault-tagged nodes displayed first.
func cmdMemorySearch(args []string) {
	var (
		days  int
		limit int
		orURL string
	)

	fs := flag.NewFlagSet("memory search", flag.ExitOnError)
	fs.IntVar(&days, "days", 14, "lookback days")
	fs.IntVar(&limit, "limit", 30, "max results")
	fs.StringVar(&orURL, "url", "", "orchestrator URL")
	fs.Parse(args)

	// Remaining args are the search query.
	query := strings.Join(fs.Args(), " ")
	if query == "" {
		fmt.Fprintln(os.Stderr, "memory search: search keywords required")
		os.Exit(1)
	}

	if orURL == "" {
		orURL = os.Getenv("ORCHESTRATOR_URL")
		if orURL == "" {
			orURL = "http://localhost:8080"
		}
	}

	// Build request: use ?q= for full-text search.
	reqURL := fmt.Sprintf("%s/memory/nodes?q=%s", orURL, url.QueryEscape(query))
	resp, err := http.Get(reqURL)
	if err != nil {
		fmt.Fprintf(os.Stderr, "memory search: fetch error: %v\n", err)
		os.Exit(1)
	}
	defer resp.Body.Close()

	var result struct {
		Nodes []memoryNodeJSON `json:"nodes"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		fmt.Fprintf(os.Stderr, "memory search: parse error: %v\n", err)
		os.Exit(1)
	}

	// Client-side limit.
	nodes := result.Nodes
	if len(nodes) > limit {
		nodes = nodes[:limit]
	}

	// Separate vault-tagged nodes and others.
	var vaultNodes, otherNodes []memoryNodeJSON
	for _, n := range nodes {
		if hasVaultTag(n.Tags) {
			vaultNodes = append(vaultNodes, n)
		} else {
			otherNodes = append(otherNodes, n)
		}
	}

	// Print vault nodes first, then others.
	fmt.Printf("%-8s %-20s  %-36s  %s\n", "SOURCE", "DATE", "TITLE", "TAGS")
	for _, n := range vaultNodes {
		printSearchRow("[vault]", n)
	}
	for _, n := range otherNodes {
		printSearchRow("", n)
	}
}

func hasVaultTag(tags []string) bool {
	for _, t := range tags {
		if t == "vault" || strings.HasPrefix(t, "vault:") {
			return true
		}
	}
	return false
}

func printSearchRow(source string, n memoryNodeJSON) {
	date := n.CreatedAt
	if len(date) > 20 {
		date = date[:19] + "Z"
	} else if len(date) > 16 {
		date = date[:16]
	}

	title := n.Title
	if len(title) > 36 {
		title = title[:33] + "..."
	}

	tagStr := strings.Join(n.Tags, ",")
	if len(tagStr) > 40 {
		tagStr = tagStr[:37] + "..."
	}

	if source == "" {
		fmt.Printf("%-8s %-20s  %-36s  %s\n", "", date, title, tagStr)
	} else {
		fmt.Printf("%-8s %-20s  %-36s  %s\n", source, date, title, tagStr)
	}
}

// Ensure time import is used (required for RFC3339 references in the file).
var _ = time.RFC3339
