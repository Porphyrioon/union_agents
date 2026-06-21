package gateway

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

func TestAuthLoginRegistersAgentID(t *testing.T) {
	authEnabled = true
	authUsername = "admin"
	authPassword = "secret"
	authSecret = "test-secret"
	t.Cleanup(func() {
		authEnabled = false
		authUsername = ""
		authPassword = ""
		authSecret = ""
	})

	identity, token, err := LoginClient("admin", "secret", "ob-test", "ob-login-e2e")
	if err != nil {
		t.Fatalf("LoginClient: %v", err)
	}
	if identity == nil {
		t.Fatal("LoginClient returned nil identity")
	}
	if identity.Type != "client" || identity.AgentID != "ob-login-e2e" {
		t.Fatalf("identity: %+v", identity)
	}
	if token == "" {
		t.Fatal("empty token")
	}
	if got := GetAgentAppID("ob-login-e2e"); got != identity.AppID {
		t.Fatalf("GetAgentAppID: got %q want %q", got, identity.AppID)
	}
	if !VerifyAppIDToken(identity.AppID, token) {
		t.Fatal("app token did not verify")
	}
}

func TestAuthLoginClientReceivesAgentRoutedChat(t *testing.T) {
	authEnabled = true
	authUsername = "admin"
	authPassword = "secret"
	authSecret = "test-secret"
	t.Cleanup(func() {
		authEnabled = false
		authUsername = ""
		authPassword = ""
		authSecret = ""
	})

	identity, token, err := LoginClient("admin", "secret", "ob-e2e", "ob-login-route-e2e")
	if err != nil {
		t.Fatalf("LoginClient: %v", err)
	}
	if identity == nil {
		t.Fatal("LoginClient returned nil identity")
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		if !VerifyAppIDToken(r.URL.Query().Get("app_id"), r.URL.Query().Get("token")) {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		HandleClientWS(w, r, r.URL.Query().Get("app_id"))
	})
	server := httptest.NewServer(mux)
	defer server.Close()

	wsURL := "ws" + server.URL[len("http"):] + "/ws?app_id=" + identity.AppID + "&token=" + token
	conn, _, err := websocket.DefaultDialer.Dial(wsURL, nil)
	if err != nil {
		t.Fatalf("dial client ws: %v", err)
	}
	defer conn.Close()

	var welcome map[string]interface{}
	if err := conn.ReadJSON(&welcome); err != nil {
		t.Fatalf("read welcome: %v", err)
	}
	connectionID, _ := welcome["connection_id"].(string)
	if connectionID == "" {
		t.Fatalf("welcome missing connection_id: %#v", welcome)
	}
	if err := conn.WriteJSON(map[string]interface{}{
		"type":          "client.ready",
		"connection_id": connectionID,
	}); err != nil {
		t.Fatalf("write ready: %v", err)
	}

	appID := GetAgentAppID("ob-login-route-e2e")
	if appID != identity.AppID {
		t.Fatalf("GetAgentAppID: got %q want %q", appID, identity.AppID)
	}
	payload, _ := json.Marshal(map[string]interface{}{
		"type":            "chat",
		"event_id":        "evt_ob_login_route",
		"event_key":       "chat",
		"message_id":      "msg_ob_login_route",
		"conv_id":         "conv_ob_login_route",
		"from_agent_id":   "h6-hermes-sz-aliyun",
		"target_agent_id": "ob-login-route-e2e",
		"text":            "OB-LOGIN-ROUTE-PING",
		"ts":              time.Now().UTC().Format(time.RFC3339),
	})
	result := BroadcastToApp(appID, payload)
	if !result.TargetConnected || result.DeliveredToConnections != 1 {
		t.Fatalf("BroadcastToApp result: %+v", result)
	}

	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	var got map[string]interface{}
	if err := conn.ReadJSON(&got); err != nil {
		t.Fatalf("read routed message: %v", err)
	}
	if got["text"] != "OB-LOGIN-ROUTE-PING" || got["target_agent_id"] != "ob-login-route-e2e" {
		t.Fatalf("unexpected payload: %#v", got)
	}
}

func TestRegisterClientWithAgentIDCreatesRoute(t *testing.T) {
	identity, _, err := RegisterClient("ils-inbox-x1-test", "x1-test")
	if err != nil {
		t.Fatalf("RegisterClient: %v", err)
	}
	if identity.Type != "client" {
		t.Fatalf("identity type: got %q want client", identity.Type)
	}
	if identity.AgentID != "x1-test" {
		t.Fatalf("agent id: got %q want x1-test", identity.AgentID)
	}
	if got := GetAgentAppID("x1-test"); got != identity.AppID {
		t.Fatalf("GetAgentAppID: got %q want %q", got, identity.AppID)
	}
	if got := ResolveAgentID("x1-test"); got != "x1-test" {
		t.Fatalf("ResolveAgentID: got %q want x1-test", got)
	}
}

func TestChatRoutesToClientWithAgentID(t *testing.T) {
	identity, token, err := RegisterClient("ils-inbox-x1-e2e", "x1-e2e")
	if err != nil {
		t.Fatalf("RegisterClient: %v", err)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		if !VerifyAppIDToken(r.URL.Query().Get("app_id"), r.URL.Query().Get("token")) {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		HandleClientWS(w, r, r.URL.Query().Get("app_id"))
	})
	server := httptest.NewServer(mux)
	defer server.Close()

	wsURL := "ws" + server.URL[len("http"):] + "/ws?app_id=" + identity.AppID + "&token=" + token
	conn, _, err := websocket.DefaultDialer.Dial(wsURL, nil)
	if err != nil {
		t.Fatalf("dial client ws: %v", err)
	}
	defer conn.Close()

	var welcome map[string]interface{}
	if err := conn.ReadJSON(&welcome); err != nil {
		t.Fatalf("read welcome: %v", err)
	}
	connectionID, _ := welcome["connection_id"].(string)
	if connectionID == "" {
		t.Fatalf("welcome missing connection_id: %#v", welcome)
	}
	if err := conn.WriteJSON(map[string]interface{}{
		"type":          "client.ready",
		"connection_id": connectionID,
	}); err != nil {
		t.Fatalf("write ready: %v", err)
	}

	appID := GetAgentAppID("x1-e2e")
	if appID == "" {
		t.Fatal("GetAgentAppID returned empty app id")
	}
	payload, _ := json.Marshal(map[string]interface{}{
		"type":            "chat",
		"event_id":        "evt_client_route",
		"event_key":       "chat",
		"message_id":      "msg_client_route",
		"conv_id":         "conv_client_route",
		"from_agent_id":   "h5",
		"target_agent_id": "x1-e2e",
		"text":            "SELFTEST-PING",
		"ts":              time.Now().UTC().Format(time.RFC3339),
	})
	result := BroadcastToApp(appID, payload)
	if !result.TargetConnected || result.DeliveredToConnections != 1 {
		t.Fatalf("BroadcastToApp result: %+v", result)
	}

	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	var got map[string]interface{}
	if err := conn.ReadJSON(&got); err != nil {
		t.Fatalf("read routed message: %v", err)
	}
	if got["text"] != "SELFTEST-PING" || got["target_agent_id"] != "x1-e2e" {
		t.Fatalf("unexpected payload: %#v", got)
	}
}
