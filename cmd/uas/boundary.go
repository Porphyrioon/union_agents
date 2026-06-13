package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

func cmdBoundary(args []string) {
	if len(args) < 1 || args[0] != "status" {
		fmt.Fprintf(os.Stderr, "用法:\n  %s boundary status [--json]\n", os.Args[0])
		os.Exit(1)
	}

	fs := flag.NewFlagSet("boundary status", flag.ExitOnError)
	gatewayURL := fs.String("gateway-url", uasEnvOr("GATEWAY_URL", "ws://111.228.42.18:8001"), "UAS Gateway base URL")
	orchestratorURL := fs.String("orchestrator-url", uasEnvOr("ORCHESTRATOR_URL", "http://111.228.42.18:8000"), "UAS Orchestrator URL")
	jsonOutput := fs.Bool("json", true, "print JSON output")
	if err := fs.Parse(args[1:]); err != nil {
		fmt.Fprintf(os.Stderr, "parse flags: %v\n", err)
		os.Exit(2)
	}

	gatewayBoundary, gatewayOK := uasGetJSON(uasGatewayHTTPBase(*gatewayURL) + "/boundary")
	orchestratorBoundary, orchestratorOK := uasGetJSON(strings.TrimRight(*orchestratorURL, "/") + "/boundary")
	out := map[string]interface{}{
		"status":                uasOKStatus(gatewayOK && orchestratorOK),
		"gateway_url":           *gatewayURL,
		"orchestrator_url":      *orchestratorURL,
		"gateway_boundary":      gatewayBoundary,
		"orchestrator_boundary": orchestratorBoundary,
	}
	printBoundaryJSON(out, *jsonOutput)
	if !gatewayOK || !orchestratorOK {
		os.Exit(1)
	}
}

func printBoundaryJSON(v interface{}, jsonOutput bool) {
	_ = jsonOutput
	out, _ := json.MarshalIndent(v, "", "  ")
	fmt.Println(string(out))
}

func uasGetJSON(url string) (interface{}, bool) {
	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Get(url)
	if err != nil {
		return err.Error(), false
	}
	defer resp.Body.Close()
	out, err := io.ReadAll(resp.Body)
	if err != nil {
		return err.Error(), false
	}
	if resp.StatusCode >= 300 {
		return fmt.Sprintf("HTTP %d: %s", resp.StatusCode, string(out)), false
	}
	var decoded interface{}
	if err := json.Unmarshal(out, &decoded); err != nil {
		return string(out), true
	}
	return decoded, true
}

func uasGatewayHTTPBase(gatewayURL string) string {
	base := strings.Replace(gatewayURL, "ws://", "http://", 1)
	base = strings.Replace(base, "wss://", "https://", 1)
	if idx := strings.Index(base, "/ws"); idx > 0 {
		base = base[:idx]
	}
	return strings.TrimRight(base, "/")
}

func uasEnvOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func uasOKStatus(ok bool) string {
	if ok {
		return "ok"
	}
	return "fail"
}
