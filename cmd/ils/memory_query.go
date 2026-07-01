package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"
)

func cmdMemoryQuery(args []string) {
	var (
		tag   []string
		days  int
		limit int
		url   string
	)

	fs := flag.NewFlagSet("memory query", flag.ExitOnError)
	fs.Func("tag", "filter by tag (repeatable)", func(s string) error {
		tag = append(tag, s)
		return nil
	})
	fs.IntVar(&days, "days", 7, "lookback days")
	fs.IntVar(&limit, "limit", 20, "max results")
	fs.StringVar(&url, "url", "", "orchestrator URL")
	fs.Parse(args)

	if url == "" {
		url = os.Getenv("ORCHESTRATOR_URL")
		if url == "" {
			url = "http://localhost:8080"
		}
	}

	from := time.Now().Add(-time.Duration(days) * 24 * time.Hour).Format(time.RFC3339)
	resp, err := http.Get(url + "/memory/nodes?from=" + from)
	if err != nil {
		fmt.Fprintf(os.Stderr, "memory query: fetch error: %v\n", err)
		os.Exit(1)
	}
	defer resp.Body.Close()

	var result struct {
		Nodes []memoryNodeJSON `json:"nodes"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		fmt.Fprintf(os.Stderr, "memory query: parse error: %v\n", err)
		os.Exit(1)
	}

	// Filter by tags if specified.
	var filtered []memoryNodeJSON
	for _, n := range result.Nodes {
		if len(tag) > 0 {
			if !hasAnyTag(n.Tags, tag) {
				continue
			}
		}
		filtered = append(filtered, n)
	}

	// Client-side limit.
	if len(filtered) > limit {
		filtered = filtered[:limit]
	}

	// Print table.
	fmt.Printf("%-20s  %-36s  %s\n", "DATE", "TITLE", "TAGS")
	for _, n := range filtered {
		date := n.CreatedAt
		if len(date) > 20 {
			date = date[:19] + "Z"
		}
		title := n.Title
		if len(title) > 36 {
			title = title[:33] + "..."
		}
		tagStr := strings.Join(n.Tags, ",")
		if len(tagStr) > 40 {
			tagStr = tagStr[:37] + "..."
		}
		fmt.Printf("%-20s  %-36s  %s\n", date, title, tagStr)
	}
}
