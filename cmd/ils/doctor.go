package main

import (
	"crypto/tls"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/gorilla/websocket"
)

func cmdDoctor(args []string) {
	fs := flag.NewFlagSet("doctor", flag.ExitOnError)
	gatewayURL := fs.String("gateway-url", envOr("GATEWAY_URL", "ws://111.228.42.18:8001"), "UAS Gateway base URL")
	orchestratorURL := fs.String("orchestrator-url", envOr("ORCHESTRATOR_URL", "http://111.228.42.18:8000"), "UAS Orchestrator URL")
	jsonOutput := fs.Bool("json", true, "print JSON output")
	if err := fs.Parse(args); err != nil {
		fmt.Fprintf(os.Stderr, "parse flags: %v\n", err)
		os.Exit(2)
	}

	result := map[string]interface{}{
		"status":           "ok",
		"gateway_url":      *gatewayURL,
		"orchestrator_url": *orchestratorURL,
		"checks":           []map[string]interface{}{},
	}
	checks := make([]map[string]interface{}, 0)
	ok := true

	addCheck := func(name string, passed bool, detail interface{}) {
		if !passed {
			ok = false
		}
		checks = append(checks, map[string]interface{}{
			"name":   name,
			"ok":     passed,
			"detail": detail,
		})
	}

	health, healthOK := doctorGetJSON(gatewayHTTPBase(*gatewayURL) + "/health")
	addCheck("gateway_health", healthOK, health)

	status, statusOK := doctorGetJSON(gatewayHTTPBase(*gatewayURL) + "/events/status")
	addCheck("event_status", statusOK, status)

	gatewayBoundary, gatewayBoundaryOK := doctorGetJSON(gatewayHTTPBase(*gatewayURL) + "/boundary")
	addCheck("gateway_boundary", gatewayBoundaryOK, gatewayBoundary)

	orchestratorBoundary, orchestratorBoundaryOK := doctorGetJSON(strings.TrimRight(*orchestratorURL, "/") + "/boundary")
	addCheck("orchestrator_boundary", orchestratorBoundaryOK, orchestratorBoundary)

	identity, err := registerEventClient(eventConsumerCfg{GatewayURL: *gatewayURL})
	addCheck("register_client", err == nil, doctorIdentityDetail(err, identity))

	wsOK := false
	wsDetail := interface{}("skipped because register_client failed")
	if err == nil {
		wsOK, wsDetail = doctorCheckWS(*gatewayURL, identity)
	}
	addCheck("ws_ready", wsOK, wsDetail)

	if !ok {
		result["status"] = "fail"
	}
	result["checks"] = checks

	out, _ := json.MarshalIndent(result, "", "  ")
	if *jsonOutput {
		fmt.Println(string(out))
	} else {
		fmt.Println(string(out))
	}
	if !ok {
		os.Exit(1)
	}
}

func doctorGetJSON(url string) (interface{}, bool) {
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

func doctorCheckWS(gatewayURL string, identity eventClientIdentity) (bool, interface{}) {
	dialer := websocket.Dialer{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}}
	conn, _, err := dialer.Dial(gatewayWSURL(gatewayURL, identity), nil)
	if err != nil {
		return false, err.Error()
	}
	defer conn.Close()

	conn.SetReadDeadline(time.Now().Add(3 * time.Second))
	_, raw, err := conn.ReadMessage()
	if err != nil {
		return false, err.Error()
	}
	var evt map[string]interface{}
	if err := json.Unmarshal(raw, &evt); err != nil {
		return false, string(raw)
	}
	connectionID, _ := evt["connection_id"].(string)
	if evt["type"] != "server:welcome" || connectionID == "" {
		return false, evt
	}
	ready := map[string]interface{}{
		"type":          "client.ready",
		"connection_id": connectionID,
		"ts":            time.Now().UTC().Format(time.RFC3339),
	}
	conn.SetWriteDeadline(time.Now().Add(3 * time.Second))
	if err := conn.WriteJSON(ready); err != nil {
		return false, err.Error()
	}
	evt["client_ready_sent"] = true
	return true, evt
}

func doctorIdentityDetail(err error, identity eventClientIdentity) interface{} {
	if err != nil {
		return err.Error()
	}
	return map[string]interface{}{
		"app_id":         identity.AppID,
		"token_received": identity.Token != "",
	}
}
