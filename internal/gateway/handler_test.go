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

func TestRetryUnackedEvents(t *testing.T) {
	// Clean up event state
	eventMu.Lock()
	eventDelivery = map[string]*eventDeliveryRecord{}
	eventBuffer = nil
	eventMu.Unlock()

	// Set up a connected client so BroadcastToApp has a target
	identity, token, err := RegisterClient("retry-test-client", "retry-test-agent")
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
		t.Fatalf("dial ws: %v", err)
	}
	defer conn.Close()

	var welcome map[string]interface{}
	if err := conn.ReadJSON(&welcome); err != nil {
		t.Fatalf("read welcome: %v", err)
	}
	connID, _ := welcome["connection_id"].(string)
	if err := conn.WriteJSON(map[string]interface{}{
		"type":          "client.ready",
		"connection_id": connID,
	}); err != nil {
		t.Fatalf("write ready: %v", err)
	}

	eventID := "evt_retry_test_001"
	payload, _ := json.Marshal(map[string]interface{}{
		"type":     "chat",
		"event_id": eventID,
		"text":     "RETRY-TEST",
	})

	// Simulate: message delivered to 1 connection, stored, but never acked
	appID := identity.AppID
	BroadcastToApp(appID, payload)
	StoreEventForReplay(eventID, "chat", payload)
	RecordEventDeliveryRouted(eventID, "chat", 1, appID, "agent_app")

	// Drain the first message from WS
	conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	var firstMsg map[string]interface{}
	if err := conn.ReadJSON(&firstMsg); err != nil {
		t.Fatalf("read first message: %v", err)
	}

	// Verify event record exists with Pending > 0
	eventMu.Lock()
	rec := eventDelivery[eventID]
	if rec == nil {
		eventMu.Unlock()
		t.Fatal("event record not found")
	}
	if rec.Pending != 1 {
		eventMu.Unlock()
		t.Fatalf("expected Pending=1, got %d", rec.Pending)
	}
	// Force LastUpdated to 31s ago to trigger retry
	rec.LastUpdated = time.Now().UTC().Add(-31 * time.Second)
	eventMu.Unlock()

	// Run retry logic
	retryUnackedEvents()

	// Read the retried message from WS
	conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	var retried map[string]interface{}
	if err := conn.ReadJSON(&retried); err != nil {
		t.Fatalf("read retried message: %v", err)
	}
	if retried["text"] != "RETRY-TEST" {
		t.Fatalf("unexpected retried payload: %#v", retried)
	}

	// Verify retry count incremented
	eventMu.Lock()
	if rec.RetryCount != 1 {
		eventMu.Unlock()
		t.Fatalf("expected RetryCount=1, got %d", rec.RetryCount)
	}
	eventMu.Unlock()
}

func TestRetryStopsAfterMaxRetries(t *testing.T) {
	eventMu.Lock()
	eventDelivery = map[string]*eventDeliveryRecord{}
	eventBuffer = nil
	eventMu.Unlock()

	eventID := "evt_retry_max_test"
	payload, _ := json.Marshal(map[string]interface{}{"text": "MAX-RETRY"})

	StoreEventForReplay(eventID, "chat", payload)

	eventMu.Lock()
	eventDelivery[eventID] = &eventDeliveryRecord{
		EventID:     eventID,
		EventKey:    "chat",
		Delivered:   4,
		Acked:       0,
		Pending:     4,
		RetryCount:  3,
		MaxRetries:  3,
		Route:       "ob_clients",
		LastUpdated: time.Now().UTC().Add(-31 * time.Second),
		CreatedAt:   time.Now().UTC().Add(-2 * time.Minute),
		Consumers:   map[string]string{},
	}
	eventMu.Unlock()

	retryUnackedEvents()

	eventMu.Lock()
	rec := eventDelivery[eventID]
	if rec.RetryCount != 3 {
		eventMu.Unlock()
		t.Fatalf("expected RetryCount=3 (no more retries), got %d", rec.RetryCount)
	}
	eventMu.Unlock()
}

func TestRetryPayloadExpired(t *testing.T) {
	eventMu.Lock()
	eventDelivery = map[string]*eventDeliveryRecord{}
	eventBuffer = nil
	eventMu.Unlock()

	eventID := "evt_expired_payload"

	eventMu.Lock()
	eventDelivery[eventID] = &eventDeliveryRecord{
		EventID:     eventID,
		EventKey:    "chat",
		Delivered:   1,
		Acked:       0,
		Pending:     1,
		RetryCount:  0,
		MaxRetries:  3,
		Route:       "ob_clients",
		LastUpdated: time.Now().UTC().Add(-31 * time.Second),
		CreatedAt:   time.Now().UTC().Add(-6 * time.Minute),
		Consumers:   map[string]string{},
	}
	eventMu.Unlock()

	retryUnackedEvents()

	eventMu.Lock()
	rec := eventDelivery[eventID]
	if rec.RetryCount != rec.MaxRetries {
		eventMu.Unlock()
		t.Fatalf("expected RetryCount=%d (payload expired), got %d", rec.MaxRetries, rec.RetryCount)
	}
	eventMu.Unlock()
}

func TestLookupEventPayload(t *testing.T) {
	eventMu.Lock()
	eventBuffer = nil
	eventMu.Unlock()

	payload := json.RawMessage(`{"text":"lookup-test"}`)
	StoreEventForReplay("evt_lookup", "chat", payload)

	got := lookupEventPayload("evt_lookup")
	if got == nil {
		t.Fatal("expected to find payload, got nil")
	}
	if string(got) != `{"text":"lookup-test"}` {
		t.Fatalf("unexpected payload: %s", string(got))
	}

	got2 := lookupEventPayload("evt_nonexistent")
	if got2 != nil {
		t.Fatalf("expected nil for nonexistent event, got: %s", string(got2))
	}
}
