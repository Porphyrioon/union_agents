package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"net/http"
	neturl "net/url"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

type memoryNodeJSON struct {
	ID        string   `json:"id"`
	Title     string   `json:"title"`
	Content   string   `json:"content"`
	Tags      []string `json:"tags"`
	CreatedAt string   `json:"created_at"`
}

func cmdMemoryCompile(args []string) {
	var (
		output    string
		days      int
		limit     int
		maxTokens int
		url       string
	)

	fs := flag.NewFlagSet("memory compile", flag.ExitOnError)
	home, _ := os.UserHomeDir()
	fs.StringVar(&output, "output", filepath.Join(home, ".omima", "shared-ctx.md"), "output markdown file")
	fs.IntVar(&days, "days", 7, "lookback days")
	fs.IntVar(&limit, "limit", 200, "max nodes to fetch")
	fs.IntVar(&maxTokens, "max-tokens", 2000, "max token budget")
	fs.StringVar(&url, "url", "", "orchestrator URL")
	fs.Parse(args)

	if url == "" {
		url = os.Getenv("ORCHESTRATOR_URL")
		if url == "" {
			url = "http://localhost:8080"
		}
	}

	// Fetch nodes. RFC3339 timestamps contain '+' in timezone offset which
	// Go's URL query parser decodes as space; use url.Values to encode properly.
	from := time.Now().Add(-time.Duration(days) * 24 * time.Hour).Format(time.RFC3339)
	params := neturl.Values{"from": {from}}
	resp, err := http.Get(url + "/memory/nodes?" + params.Encode())
	if err != nil {
		fmt.Fprintln(os.Stderr, "memory compile: fetch error:", err)
		os.Exit(1)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		fmt.Fprintf(os.Stderr, "memory compile: HTTP %d\n", resp.StatusCode)
		os.Exit(1)
	}

	var result struct {
		Nodes []memoryNodeJSON `json:"nodes"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		fmt.Fprintln(os.Stderr, "memory compile: parse error:", err)
		os.Exit(1)
	}

	nodes := result.Nodes
	if len(nodes) > limit {
		nodes = nodes[:limit]
	}

	// Bucket definitions.
	type bucket struct {
		name    string
		tags    []string
		max     int
		nodes   []memoryNodeJSON
	}

	buckets := []*bucket{
		{name: "里程碑 / 决策", tags: []string{"milestone", "decision"}, max: 10},
		{name: "最近部署", tags: []string{"deploy", "onnode"}, max: 8},
		{name: "铁律 / Handoff", tags: []string{"ironlaw", "handoff"}, max: 6},
		{name: "近期会话", tags: []string{"session"}, max: 5},
	}

	// Assign nodes to buckets (first match).
	for _, n := range nodes {
		assigned := false
		for _, b := range buckets {
			if hasAnyTag(n.Tags, b.tags) {
				b.nodes = append(b.nodes, n)
				assigned = true
				break
			}
		}
		if !assigned {
			// Tag "vault" nodes also go to a catch-all bucket (not in spec but useful).
			// Drop unmatched per spec.
		}
	}

	// Sort each bucket by CreatedAt descending.
	for _, b := range buckets {
		sort.Slice(b.nodes, func(i, j int) bool {
			return b.nodes[i].CreatedAt > b.nodes[j].CreatedAt
		})
		// Trim to max.
		if len(b.nodes) > b.max {
			b.nodes = b.nodes[:b.max]
		}
	}

	// Generate markdown.
	var sb strings.Builder
	totalWritten := 0
	for _, b := range buckets {
		totalWritten += len(b.nodes)
	}

	sb.WriteString(fmt.Sprintf("<!-- OMIMA Shared Memory Context — auto-generated %s nodes: %d -->\n\n",
		time.Now().Format(time.RFC3339), totalWritten))

	for _, b := range buckets {
		if len(b.nodes) == 0 {
			continue
		}
		sb.WriteString(fmt.Sprintf("## %s\n", b.name))
		for _, n := range b.nodes {
			date := n.CreatedAt
			if len(date) > 10 {
				date = date[:10]
			}
			tagStr := strings.Join(n.Tags, ", ")
			if b.name == "近期会话" {
				sb.WriteString(fmt.Sprintf("- `%s` %s [%s]\n", date, n.Title, tagStr))
			} else {
				sb.WriteString(fmt.Sprintf("- `%s` %s [%s]\n", date, n.Title, tagStr))
			}
		}
		sb.WriteString("\n")
	}

	// Token budget enforcement.
	outputText := sb.String()
	totalChars := len(outputText)
	estTokens := totalChars / 4

	if estTokens > maxTokens {
		// Trim session bucket first, then handoff bucket.
		for _, b := range buckets {
			if b.name == "近期会话" {
				for len(b.nodes) > 0 && estTokens > maxTokens {
					b.nodes = b.nodes[:len(b.nodes)-1]
					estTokens -= 40 // rough estimate per node
				}
			}
		}
		for _, b := range buckets {
			if b.name == "铁律 / Handoff" {
				for len(b.nodes) > 0 && estTokens > maxTokens {
					b.nodes = b.nodes[:len(b.nodes)-1]
					estTokens -= 80
				}
			}
		}
		// Regenerate after trimming.
		sb.Reset()
		totalWritten = 0
		for _, b := range buckets {
			totalWritten += len(b.nodes)
		}
		sb.WriteString(fmt.Sprintf("<!-- OMIMA Shared Memory Context — auto-generated %s nodes: %d -->\n\n",
			time.Now().Format(time.RFC3339), totalWritten))
		for _, b := range buckets {
			if len(b.nodes) == 0 {
				continue
			}
			sb.WriteString(fmt.Sprintf("## %s\n", b.name))
			for _, n := range b.nodes {
				date := n.CreatedAt
				if len(date) > 10 {
					date = date[:10]
				}
				tagStr := strings.Join(n.Tags, ", ")
				if b.name == "近期会话" {
					sb.WriteString(fmt.Sprintf("- `%s` %s [%s]\n", date, n.Title, tagStr))
				} else {
					sb.WriteString(fmt.Sprintf("- `%s` %s [%s]\n", date, n.Title, tagStr))
				}
			}
			sb.WriteString("\n")
		}
		outputText = sb.String()
	}

	// Atomic write.
	tmpPath := output + ".tmp"
	if err := os.MkdirAll(filepath.Dir(output), 0755); err != nil {
		fmt.Fprintln(os.Stderr, "memory compile: mkdir error:", err)
		os.Exit(1)
	}
	if err := os.WriteFile(tmpPath, []byte(outputText), 0644); err != nil {
		fmt.Fprintln(os.Stderr, "memory compile: write error:", err)
		os.Exit(1)
	}
	if err := os.Rename(tmpPath, output); err != nil {
		fmt.Fprintln(os.Stderr, "memory compile: rename error:", err)
		os.Exit(1)
	}

	fmt.Printf("memory compile: wrote %d nodes to %s (%d chars, ~%d tokens)\n",
		totalWritten, output, totalChars, totalChars/4)
}

func hasAnyTag(nodeTags []string, bucketTags []string) bool {
	for _, nt := range nodeTags {
		for _, bt := range bucketTags {
			if nt == bt {
				return true
			}
		}
	}
	return false
}
