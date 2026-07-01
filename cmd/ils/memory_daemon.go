package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"
)

type inboxNode struct {
	Title   string   `json:"title"`
	Content string   `json:"content"`
	Tags    []string `json:"tags"`
}

func cmdMemoryDaemon(args []string) {
	var (
		inboxDir string
		interval int
		url      string
	)

	home, _ := os.UserHomeDir()
	fs := flag.NewFlagSet("memory daemon", flag.ExitOnError)
	fs.StringVar(&inboxDir, "inbox", filepath.Join(home, ".omima", "memory-inbox"), "inbox directory")
	fs.IntVar(&interval, "interval", 30, "poll interval in seconds")
	fs.StringVar(&url, "url", "", "orchestrator URL")
	fs.Parse(args)

	if url == "" {
		url = os.Getenv("ORCHESTRATOR_URL")
		if url == "" {
			url = "http://localhost:8080"
		}
	}

	processedDir := filepath.Join(inboxDir, ".processed")
	deadDir := filepath.Join(inboxDir, ".dead")

	for _, d := range []string{inboxDir, processedDir, deadDir} {
		if err := os.MkdirAll(d, 0700); err != nil {
			log.Fatalf("memory daemon: cannot create %s: %v", d, err)
		}
	}

	// Graceful shutdown.
	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)

	ticker := time.NewTicker(time.Duration(interval) * time.Second)
	defer ticker.Stop()

	log.Printf("memory daemon: watching %s every %ds, posting to %s", inboxDir, interval, url)

	for {
		select {
		case <-sigCh:
			log.Println("memory daemon: shutting down")
			return
		case <-ticker.C:
			consumed := processInbox(inboxDir, processedDir, deadDir, url)
			if consumed > 0 {
				log.Printf("memory daemon: consumed %d files, triggering compile", consumed)
				// Trigger compile by running the core logic.
				doCompile(url)
			}
		}
	}
}

func processInbox(inboxDir, processedDir, deadDir, url string) int {
	pattern := filepath.Join(inboxDir, "*.json")
	files, err := filepath.Glob(pattern)
	if err != nil {
		log.Printf("memory daemon: glob error: %v", err)
		return 0
	}

	consumed := 0
	for _, f := range files {
		base := filepath.Base(f)
		// Skip hidden files (like .retry files).
		if strings.HasPrefix(base, ".") {
			continue
		}

		data, err := os.ReadFile(f)
		if err != nil {
			log.Printf("memory daemon: read %s: %v", base, err)
			continue
		}

		var node inboxNode
		if err := json.Unmarshal(data, &node); err != nil {
			log.Printf("memory daemon: parse %s: %v", base, err)
			moveToDead(f, deadDir, base)
			continue
		}

		// POST to orchestrator.
		payload := map[string]interface{}{
			"title":   node.Title,
			"content": node.Content,
			"tags":    node.Tags,
		}
		body, _ := json.Marshal(payload)
		client := &http.Client{Timeout: 10 * time.Second}
		resp, err := client.Post(url+"/memory/nodes", "application/json", bytes.NewReader(body))

		if err == nil && resp.StatusCode >= 200 && resp.StatusCode < 300 {
			resp.Body.Close()
			// Success: move to processed.
			ts := strconv.FormatInt(time.Now().UnixNano(), 10)
			dest := filepath.Join(processedDir, ts+"-"+base)
			if err := os.Rename(f, dest); err != nil {
				log.Printf("memory daemon: move to processed: %v", err)
			}
			// Remove retry counter if any.
			retryFile := filepath.Join(inboxDir, "."+base+".retry")
			os.Remove(retryFile)
			consumed++
		} else {
			if resp != nil {
				resp.Body.Close()
			}
			// Increment retry counter.
			retryFile := filepath.Join(inboxDir, "."+base+".retry")
			retryCount := readRetryCount(retryFile) + 1
			if retryCount >= 5 {
				moveToDead(f, deadDir, base)
				os.Remove(retryFile)
				log.Printf("memory daemon: %s failed %d times, moved to dead", base, retryCount)
			} else {
				writeRetryCount(retryFile, retryCount)
				log.Printf("memory daemon: %s failed (attempt %d/5)", base, retryCount)
			}
		}
	}
	return consumed
}

func moveToDead(path, deadDir, base string) {
	ts := strconv.FormatInt(time.Now().UnixNano(), 10)
	dest := filepath.Join(deadDir, ts+"-"+base)
	if err := os.Rename(path, dest); err != nil {
		log.Printf("memory daemon: move to dead: %v", err)
	}
}

func readRetryCount(path string) int {
	data, err := os.ReadFile(path)
	if err != nil {
		return 0
	}
	n, err := strconv.Atoi(strings.TrimSpace(string(data)))
	if err != nil {
		return 0
	}
	return n
}

func writeRetryCount(path string, count int) {
	os.WriteFile(path, []byte(strconv.Itoa(count)), 0644)
}

// doCompile runs the compile logic directly (same as `ils memory compile`).
func doCompile(url string) {
	home, _ := os.UserHomeDir()
	output := filepath.Join(home, ".omima", "shared-ctx.md")

	// Fetch nodes from last 7 days.
	from := time.Now().Add(-7 * 24 * time.Hour).Format(time.RFC3339)
	resp, err := http.Get(url + "/memory/nodes?from=" + from)
	if err != nil {
		log.Printf("memory daemon: compile fetch error: %v", err)
		return
	}
	defer resp.Body.Close()

	var result struct {
		Nodes []memoryNodeJSON `json:"nodes"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		log.Printf("memory daemon: compile parse error: %v", err)
		return
	}

	nodes := result.Nodes
	if len(nodes) > 200 {
		nodes = nodes[:200]
	}

	// Quick compile: all nodes in a simple markdown.
	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("<!-- OMIMA Shared Memory Context — auto-generated %s nodes: %d -->\n\n",
		time.Now().Format(time.RFC3339), len(nodes)))

	// Group by first tag category.
	type bucket struct {
		name  string
		nodes []memoryNodeJSON
	}
	buckets := []bucket{
		{name: "最近"},
	}
	for _, n := range nodes {
		buckets[0].nodes = append(buckets[0].nodes, n)
	}

	if len(buckets[0].nodes) > 0 {
		sb.WriteString("## 最近记忆\n")
		for _, n := range buckets[0].nodes {
			date := n.CreatedAt
			if len(date) > 10 {
				date = date[:10]
			}
			tagStr := strings.Join(n.Tags, ", ")
			sb.WriteString(fmt.Sprintf("- `%s` %s [%s]\n", date, n.Title, tagStr))
		}
		sb.WriteString("\n")
	}

	outputText := sb.String()
	tmpPath := output + ".tmp"
	os.MkdirAll(filepath.Dir(output), 0755)
	if err := os.WriteFile(tmpPath, []byte(outputText), 0644); err != nil {
		log.Printf("memory daemon: compile write error: %v", err)
		return
	}
	os.Rename(tmpPath, output)
	log.Printf("memory daemon: compiled %d nodes to %s", len(nodes), output)
}
