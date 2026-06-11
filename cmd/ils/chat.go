package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

type chatSendCfg struct {
	GatewayURL    string
	From          string
	FromAgentID   string
	TargetAgentID string
	Text          string
	ConvID        string
}

func cmdChat(args []string) {
	if len(args) < 1 {
		printChatUsage()
		os.Exit(1)
	}
	switch args[0] {
	case "send":
		cmdChatSend(args[1:])
	default:
		fmt.Fprintf(os.Stderr, "未知 chat 子命令: %s\n", args[0])
		printChatUsage()
		os.Exit(1)
	}
}

func printChatUsage() {
	bin := os.Args[0]
	fmt.Fprintf(os.Stderr, `用法:
  %s chat send --target-agent-id <id> --text "ping" [--conv-id conv_...]
  %s chat send --from-agent-id <id> --from <name> --text "reply"

说明:
  stdout 输出 UAS Gateway 的真实投递字段 JSON。
`, bin, bin)
}

func cmdChatSend(args []string) {
	fs := flag.NewFlagSet("chat send", flag.ExitOnError)
	cfg := chatSendCfg{}
	hostname, _ := os.Hostname()
	fs.StringVar(&cfg.GatewayURL, "gateway-url", envOr("GATEWAY_URL", "ws://111.228.42.18:8001"), "UAS Gateway base URL")
	fs.StringVar(&cfg.From, "from", envOr("AGENT_NAME", hostname+"-ils-cli"), "sender display name")
	fs.StringVar(&cfg.FromAgentID, "from-agent-id", os.Getenv("AGENT_ID"), "sender agent id for agent replies")
	fs.StringVar(&cfg.TargetAgentID, "target-agent-id", "", "target agent id; empty broadcasts to OB clients")
	fs.StringVar(&cfg.Text, "text", "", "message text")
	fs.StringVar(&cfg.ConvID, "conv-id", "", "conversation id")
	if err := fs.Parse(args); err != nil {
		fmt.Fprintf(os.Stderr, "parse flags: %v\n", err)
		os.Exit(2)
	}
	if cfg.Text == "" && fs.NArg() > 0 {
		cfg.Text = strings.Join(fs.Args(), " ")
	}
	if cfg.Text == "" {
		fmt.Fprintln(os.Stderr, "chat send requires --text or trailing message text")
		os.Exit(2)
	}

	out, err := sendGatewayChat(cfg)
	if err != nil {
		fmt.Fprintf(os.Stderr, "chat send failed: %v\n", err)
		os.Exit(1)
	}
	fmt.Println(string(out))
}

func sendGatewayChat(cfg chatSendCfg) ([]byte, error) {
	body, _ := json.Marshal(map[string]interface{}{
		"from":            cfg.From,
		"from_agent_id":   cfg.FromAgentID,
		"target_agent_id": cfg.TargetAgentID,
		"text":            cfg.Text,
		"conv_id":         cfg.ConvID,
	})
	client := &http.Client{Timeout: 10 * time.Second}
	req, err := http.NewRequest("POST", gatewayHTTPBase(cfg.GatewayURL)+"/chat", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	out, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("gateway returned HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(out)))
	}
	return out, nil
}
