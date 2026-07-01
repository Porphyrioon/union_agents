package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

func cmdMemoryWrite(args []string) {
	var (
		title      string
		content    string
		tagsStr    string
		importance string
		url        string
	)

	fs := flag.NewFlagSet("memory write", flag.ExitOnError)
	fs.StringVar(&title, "title", "", "node title (required)")
	fs.StringVar(&content, "content", "", "node content")
	fs.StringVar(&tagsStr, "tags", "", "comma-separated tags")
	fs.StringVar(&importance, "importance", "normal", "importance: normal|high|critical")
	fs.StringVar(&url, "url", "", "orchestrator URL")
	fs.Parse(args)

	if title == "" {
		fmt.Fprintln(os.Stderr, "ils memory write: --title is required")
		os.Exit(1)
	}

	if url == "" {
		url = os.Getenv("ORCHESTRATOR_URL")
		if url == "" {
			url = "http://localhost:8080"
		}
	}

	// Apply importance prefix to content.
	finalContent := content
	switch importance {
	case "high":
		finalContent = "[HIGH] " + content
	case "critical":
		finalContent = "[CRITICAL] " + content
	}

	// Parse tags.
	var tags []string
	if tagsStr != "" {
		for _, t := range strings.Split(tagsStr, ",") {
			t = strings.TrimSpace(t)
			if t != "" {
				tags = append(tags, t)
			}
		}
	}

	// POST to orchestrator.
	payload := map[string]interface{}{
		"title":   title,
		"content": finalContent,
		"tags":    tags,
	}
	body, _ := json.Marshal(payload)

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Post(url+"/memory/nodes", "application/json", bytes.NewReader(body))
	if err == nil && resp.StatusCode >= 200 && resp.StatusCode < 300 {
		defer resp.Body.Close()
		var result struct {
			ID string `json:"id"`
		}
		respBody, _ := io.ReadAll(resp.Body)
		json.Unmarshal(respBody, &result)
		out, _ := json.Marshal(map[string]string{"status": "ok", "node_id": result.ID})
		fmt.Println(string(out))
		return
	}
	if resp != nil {
		resp.Body.Close()
	}

	// Fallback: write to inbox.
	home, err := os.UserHomeDir()
	if err != nil {
		fmt.Fprintln(os.Stderr, "memory write: cannot determine home dir for inbox fallback")
		os.Exit(1)
	}
	inboxDir := filepath.Join(home, ".omima", "memory-inbox")
	if err := os.MkdirAll(inboxDir, 0700); err != nil {
		fmt.Fprintln(os.Stderr, "memory write: cannot create inbox dir:", err)
		os.Exit(1)
	}

	inboxPayload := map[string]interface{}{
		"title":   title,
		"content": finalContent,
		"tags":    tags,
	}
	inboxBody, _ := json.Marshal(inboxPayload)
	inboxFile := filepath.Join(inboxDir, strconv.FormatInt(time.Now().UnixMilli(), 10)+".json")
	if err := os.WriteFile(inboxFile, inboxBody, 0644); err != nil {
		fmt.Fprintln(os.Stderr, "memory write: cannot write inbox file:", err)
		os.Exit(1)
	}

	out, _ := json.Marshal(map[string]string{"status": "buffered", "path": inboxFile})
	fmt.Println(string(out))
}
