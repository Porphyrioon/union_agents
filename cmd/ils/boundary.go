package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"strings"
)

func cmdBoundary(args []string) {
	if len(args) < 1 || args[0] != "status" {
		fmt.Fprintf(os.Stderr, "用法:\n  %s boundary status [--json]\n", os.Args[0])
		os.Exit(1)
	}
	fs := flag.NewFlagSet("boundary status", flag.ExitOnError)
	gatewayURL := fs.String("gateway-url", envOr("GATEWAY_URL", "ws://111.228.42.18:8001"), "UAS Gateway base URL")
	orchestratorURL := fs.String("orchestrator-url", envOr("ORCHESTRATOR_URL", "http://111.228.42.18:8000"), "UAS Orchestrator URL")
	jsonOutput := fs.Bool("json", true, "print JSON output")
	if err := fs.Parse(args[1:]); err != nil {
		fmt.Fprintf(os.Stderr, "parse flags: %v\n", err)
		os.Exit(2)
	}

	gatewayBoundary, gatewayOK := doctorGetJSON(gatewayHTTPBase(*gatewayURL) + "/boundary")
	orchestratorBoundary, orchestratorOK := doctorGetJSON(strings.TrimRight(*orchestratorURL, "/") + "/boundary")
	out := map[string]interface{}{
		"status":                okStatus(gatewayOK && orchestratorOK),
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
