package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

var testSSEHubOnce sync.Once

func ensureTestSSEHub() {
	testSSEHubOnce.Do(func() { go sseHub() })
}

// miniGateway simulates a Gateway for wsclient reconnect tests. It does
// not require a /register handshake — the OB wsclient passes token + app_id
// as query string params, so the server only needs to validate those.
type miniGateway struct {
	mu       sync.Mutex
	appID    string
	token    string
	conns    []*websocket.Conn
	connNum  int32
	server   *httptest.Server
	upgrader websocket.Upgrader
}

func newMiniGateway() *miniGateway {
	mg := &miniGateway{
		appID: "ob_test_app",
		token: "ob_test_token",
		upgrader: websocket.Upgrader{
			CheckOrigin: func(r *http.Request) bool { return true },
		},
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("app_id") != mg.appID ||
			r.URL.Query().Get("token") != mg.token {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		conn, err := mg.upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		num := atomic.AddInt32(&mg.connNum, 1)
		_ = conn.WriteJSON(map[string]interface{}{
			"type":          "server:welcome",
			"connection_id": fmt.Sprintf("conn_test_%d", num),
		})

		mg.mu.Lock()
		mg.conns = append(mg.conns, conn)
		mg.mu.Unlock()

		// Echo every message back as a reply (so SendRequest gets a response
		// when the test expects one). Real Gateway would inspect msg.Type.
		for {
			_, raw, err := conn.ReadMessage()
			if err != nil {
				break
			}
			var req struct {
				ID   string          `json:"id"`
				Type string          `json:"type"`
				Pyld json.RawMessage `json:"payload"`
			}
			if jerr := json.Unmarshal(raw, &req); jerr != nil || req.ID == "" {
				continue
			}
			resp, _ := json.Marshal(map[string]interface{}{
				"type":      req.Type + ":reply",
				"id":        req.ID,
				"timestamp": time.Now().UTC().Format(time.RFC3339),
				"payload":   req.Pyld,
			})
			_ = conn.WriteMessage(websocket.TextMessage, resp)
		}

		mg.mu.Lock()
		for i, c := range mg.conns {
			if c == conn {
				mg.conns = append(mg.conns[:i], mg.conns[i+1:]...)
				break
			}
		}
		mg.mu.Unlock()
	})
	mg.server = httptest.NewServer(mux)
	return mg
}

func (mg *miniGateway) close() {
	mg.mu.Lock()
	for _, c := range mg.conns {
		_ = c.Close()
	}
	mg.conns = nil
	mg.mu.Unlock()
	mg.server.Close()
}

func (mg *miniGateway) dropConns() {
	mg.mu.Lock()
	conns := append([]*websocket.Conn(nil), mg.conns...)
	mg.conns = nil
	mg.mu.Unlock()
	for _, c := range conns {
		_ = c.Close()
	}
}

func (mg *miniGateway) connCount() int {
	mg.mu.Lock()
	defer mg.mu.Unlock()
	return len(mg.conns)
}

func (mg *miniGateway) wsURL() string {
	return "ws" + mg.server.URL[len("http"):]
}

func newTestClient(mg *miniGateway) *WSClient {
	return NewWSClient(WSClientConfig{
		ServerURL:         mg.wsURL() + "/ws",
		Token:             mg.token,
		AppID:             mg.appID,
		AutoReconnect:     true,
		ReconnectInterval: 100 * time.Millisecond,
		MaxBackoff:        500 * time.Millisecond,
	})
}

func waitForConnected(t *testing.T, c *WSClient, timeout time.Duration) {
	t.Helper()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		if c.IsConnected() {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Fatal("timeout waiting for IsConnected")
}

func waitForConnCount(t *testing.T, mg *miniGateway, want int, timeout time.Duration) {
	t.Helper()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		if mg.connCount() == want {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Fatalf("timeout waiting for connCount=%d, got %d", want, mg.connCount())
}

// TestReconnect_BackoffResetsAfterSuccess: connect, reach ready, drop,
// verify auto-reconnect happens and a second ready is reached.
func TestReconnect_BackoffResetsAfterSuccess(t *testing.T) {
	mg := newMiniGateway()
	defer mg.close()

	client := newTestClient(mg)
	defer client.Close()

	if err := client.Connect(); err != nil {
		t.Fatalf("Connect: %v", err)
	}
	waitForConnected(t, client, 2*time.Second)
	waitForConnCount(t, mg, 1, 2*time.Second)

	// Drop the connection — supervisor should reconnect.
	mg.dropConns()
	waitForConnected(t, client, 2*time.Second)
	waitForConnCount(t, mg, 1, 2*time.Second)
}

// TestSendRequest_DisconnectedReturnsImmediately: register a SendRequest
// against a no-reply server, drop the conn while it's waiting, expect
// "ws disconnected" error (not a timeout).
func TestSendRequest_DisconnectedReturnsImmediately(t *testing.T) {
	mg := newMiniGateway()
	defer mg.close()

	// Replace the echo handler with a silent one — never replies so
	// SendRequest stays parked in the select until we drop the conn.
	mg.server.Close()
	mg.mu.Lock()
	mg.conns = nil
	mg.mu.Unlock()
	mux := http.NewServeMux()
	mux.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		conn, err := mg.upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		_ = conn.WriteJSON(map[string]interface{}{
			"type": "server:welcome", "connection_id": "slow",
		})
		mg.mu.Lock()
		mg.conns = append(mg.conns, conn)
		mg.mu.Unlock()
		for {
			if _, _, err := conn.ReadMessage(); err != nil {
				return
			}
		}
	})
	mg.server = httptest.NewServer(mux)

	client := newTestClient(mg)
	defer client.Close()
	if err := client.Connect(); err != nil {
		t.Fatalf("Connect: %v", err)
	}
	waitForConnected(t, client, 2*time.Second)
	waitForConnCount(t, mg, 1, 2*time.Second)

	// Start a SendRequest in a goroutine. It will register a pending
	// channel and wait for a response that never comes.
	errCh := make(chan error, 1)
	go func() {
		_, err := client.SendRequest("echo", map[string]any{"hello": "world"}, 30*time.Second)
		errCh <- err
	}()

	// Give it a moment to register + write.
	time.Sleep(200 * time.Millisecond)

	// Drop the conn — the pending SendRequest should wake up immediately
	// with "ws disconnected" instead of waiting 30s for the timeout.
	start := time.Now()
	mg.dropConns()
	select {
	case err := <-errCh:
		elapsed := time.Since(start)
		if elapsed > 2*time.Second {
			t.Fatalf("SendRequest took too long to return after disconnect: %v (err=%v)", elapsed, err)
		}
		if err == nil {
			t.Fatal("expected error from SendRequest, got nil")
		}
		// Acceptable errors: "ws disconnected" (primary) or
		// "ws not connected" (supervisor's reconnect raced us and
		// the new conn is mid-install). Anything else is a bug.
		if err.Error() != "ws disconnected" && err.Error() != "ws not connected" {
			t.Fatalf("unexpected error: %v", err)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("SendRequest did not return after disconnect")
	}
}

// TestClose_UnblocksPending: register a SendRequest against a no-reply
// server, then call Close. All pending requests must return with an
// error (not block forever).
func TestClose_UnblocksPending(t *testing.T) {
	mg := newMiniGateway()
	defer mg.close()

	// Replace the echo handler with a silent one — never replies to
	// any request so SendRequest stays parked in the select.
	mg.server.Close()
	mg.mu.Lock()
	mg.conns = nil
	mg.mu.Unlock()
	mux := http.NewServeMux()
	mux.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		conn, err := mg.upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		_ = conn.WriteJSON(map[string]interface{}{
			"type": "server:welcome", "connection_id": "silent",
		})
		mg.mu.Lock()
		mg.conns = append(mg.conns, conn)
		mg.mu.Unlock()
		// Read forever, never reply.
		for {
			if _, _, err := conn.ReadMessage(); err != nil {
				return
			}
		}
	})
	mg.server = httptest.NewServer(mux)

	client := newTestClient(mg)
	if err := client.Connect(); err != nil {
		t.Fatalf("Connect: %v", err)
	}
	waitForConnected(t, client, 2*time.Second)
	waitForConnCount(t, mg, 1, 2*time.Second)

	// Two pending SendRequest calls — neither will get a reply.
	errCh1 := make(chan error, 1)
	errCh2 := make(chan error, 1)
	go func() {
		_, err := client.SendRequest("slow", map[string]any{"a": 1}, 30*time.Second)
		errCh1 <- err
	}()
	go func() {
		_, err := client.SendRequest("slow", map[string]any{"a": 2}, 30*time.Second)
		errCh2 <- err
	}()

	time.Sleep(200 * time.Millisecond)

	// Close — both must return promptly with an error.
	start := time.Now()
	client.Close()
	elapsed := time.Since(start)
	if elapsed > 2*time.Second {
		t.Fatalf("Close() took too long: %v", elapsed)
	}

	for i, ch := range []chan error{errCh1, errCh2} {
		select {
		case err := <-ch:
			if err == nil {
				t.Fatalf("pending #%d: expected error, got nil", i+1)
			}
		case <-time.After(2 * time.Second):
			t.Fatalf("pending #%d: did not return after Close()", i+1)
		}
	}

	// Close is idempotent.
	client.Close()
}

func resetChatTestState(t *testing.T) {
	t.Helper()
	chatMsgMu.Lock()
	chatMessages = nil
	chatMsgCounter = 0
	chatMsgMu.Unlock()

	oldGatewayURL := gatewayURL
	oldObAgentID := obAgentID
	oldWSClient := wsClient
	oldHTTPClient := httpClient
	t.Cleanup(func() {
		gatewayURL = oldGatewayURL
		obAgentID = oldObAgentID
		wsClient = oldWSClient
		httpClient = oldHTTPClient
		chatMsgMu.Lock()
		chatMessages = nil
		chatMsgCounter = 0
		chatMsgMu.Unlock()
	})
}

type stubConnectedWSClient struct{}

func setupChatSendTestClient(t *testing.T, gateway *httptest.Server) {
	t.Helper()
	gatewayURL = "ws" + strings.TrimPrefix(gateway.URL, "http") + "/ws"
	obAgentID = "ob-main"
	mg := newMiniGateway()
	t.Cleanup(mg.close)
	client := newTestClient(mg)
	if err := client.Connect(); err != nil {
		t.Fatalf("Connect: %v", err)
	}
	waitForConnected(t, client, 2*time.Second)
	wsClient = client
}

func TestChatSendAcceptsGatewayReceipt(t *testing.T) {
	resetChatTestState(t)

	var gotPayload map[string]any
	gateway := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/chat" {
			t.Fatalf("unexpected path: %s", r.URL.Path)
		}
		if err := json.NewDecoder(r.Body).Decode(&gotPayload); err != nil {
			t.Fatalf("decode gateway payload: %v", err)
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":                   "accepted",
			"event_id":                 "evt_test_1",
			"route":                    "gateway.ws.agent_app",
			"target_connected":         true,
			"delivered_to_connections": 1,
			"ack_required":             true,
		})
	}))
	defer gateway.Close()

	setupChatSendTestClient(t, gateway)

	body := strings.NewReader(`{"target_agent_id":"agent-1","text":"hello"}`)
	req := httptest.NewRequest(http.MethodPost, "/api/chat/send", body)
	rec := httptest.NewRecorder()
	handleChatSend(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var resp map[string]any
	if err := json.NewDecoder(rec.Body).Decode(&resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if resp["status"] != "accepted" || resp["event_id"] != "evt_test_1" {
		t.Fatalf("unexpected response: %#v", resp)
	}
	if gotPayload["target_agent_id"] != "agent-1" || gotPayload["text"] != "hello" {
		t.Fatalf("gateway payload used non-canonical fields: %#v", gotPayload)
	}

	chatMsgMu.Lock()
	defer chatMsgMu.Unlock()
	if len(chatMessages) != 1 {
		t.Fatalf("len(chatMessages)=%d", len(chatMessages))
	}
	msg := chatMessages[0]
	if msg.Status != MessageStatusAccepted || msg.EventID != "evt_test_1" || msg.Route != "gateway.ws.agent_app" {
		t.Fatalf("message missing receipt: %#v", msg)
	}
	if msg.TargetConnected == nil || *msg.TargetConnected != true {
		t.Fatalf("target_connected not preserved as explicit true: %#v", msg.TargetConnected)
	}
	if msg.DeliveredToConnections == nil || *msg.DeliveredToConnections != 1 {
		t.Fatalf("delivered_to_connections not preserved as explicit one: %#v", msg.DeliveredToConnections)
	}
}

func TestChatSendOfflineTargetFailed(t *testing.T) {
	resetChatTestState(t)

	gateway := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{
			"status":                   "accepted",
			"event_id":                 "evt_offline",
			"route":                    "gateway.ws.agent_legacy",
			"target_connected":         false,
			"delivered_to_connections": 0,
			"ack_required":             true,
		})
	}))
	defer gateway.Close()
	setupChatSendTestClient(t, gateway)

	req := httptest.NewRequest(http.MethodPost, "/api/chat/send", strings.NewReader(`{"target_agent_id":"offline-agent","text":"hello"}`))
	rec := httptest.NewRecorder()
	handleChatSend(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var resp map[string]any
	if err := json.NewDecoder(rec.Body).Decode(&resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if resp["status"] != MessageStatusFailed || resp["failure_reason"] != "target_offline" {
		t.Fatalf("unexpected response: %#v", resp)
	}

	chatMsgMu.Lock()
	defer chatMsgMu.Unlock()
	if len(chatMessages) != 1 {
		t.Fatalf("len(chatMessages)=%d", len(chatMessages))
	}
	msg := chatMessages[0]
	if msg.Status != MessageStatusFailed || msg.FailureReason != "target_offline" {
		t.Fatalf("offline target not marked failed: %#v", msg)
	}
	if msg.EventID != "evt_offline" || msg.TargetConnected == nil || *msg.TargetConnected || msg.DeliveredToConnections == nil || *msg.DeliveredToConnections != 0 {
		t.Fatalf("offline evidence not preserved: %#v", msg)
	}
}

func TestChatSendNilDeliveryFallsBackAccepted(t *testing.T) {
	resetChatTestState(t)

	gateway := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{
			"status":   "accepted",
			"event_id": "evt_nil_delivery",
			"route":    "gateway.ws.agent_app",
		})
	}))
	defer gateway.Close()
	setupChatSendTestClient(t, gateway)

	req := httptest.NewRequest(http.MethodPost, "/api/chat/send", strings.NewReader(`{"target_agent_id":"agent-1","text":"hello"}`))
	rec := httptest.NewRecorder()
	handleChatSend(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var resp map[string]any
	if err := json.NewDecoder(rec.Body).Decode(&resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if resp["status"] != MessageStatusAccepted || resp["failure_reason"] != "" {
		t.Fatalf("unexpected response: %#v", resp)
	}

	chatMsgMu.Lock()
	defer chatMsgMu.Unlock()
	if len(chatMessages) != 1 {
		t.Fatalf("len(chatMessages)=%d", len(chatMessages))
	}
	msg := chatMessages[0]
	if msg.Status != MessageStatusAccepted || msg.FailureReason != "" || msg.TargetConnected != nil || msg.DeliveredToConnections != nil {
		t.Fatalf("nil delivery should fall back to accepted: %#v", msg)
	}
}

func TestChatSendValidation(t *testing.T) {
	resetChatTestState(t)
	wsClient = nil

	req := httptest.NewRequest(http.MethodPost, "/api/chat/send", strings.NewReader(`{"to_agent":"old","content":"old"}`))
	rec := httptest.NewRecorder()
	handleChatSend(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestChatSendWSNotConnected(t *testing.T) {
	resetChatTestState(t)
	wsClient = nil

	req := httptest.NewRequest(http.MethodPost, "/api/chat/send", strings.NewReader(`{"target_agent_id":"agent-1","text":"hello"}`))
	rec := httptest.NewRecorder()
	handleChatSend(rec, req)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestHandleWSMessageReceivedDoesNotMarkAcked(t *testing.T) {
	resetChatTestState(t)

	raw := json.RawMessage(`{"type":"chat","from_agent_id":"agent-1","text":"reply"}`)
	handleWSMessage(WSMessage{Type: "chat", Raw: raw})

	chatMsgMu.Lock()
	defer chatMsgMu.Unlock()
	if len(chatMessages) != 1 {
		t.Fatalf("len(chatMessages)=%d", len(chatMessages))
	}
	msg := chatMessages[0]
	if msg.Direction != "received" {
		t.Fatalf("direction=%q", msg.Direction)
	}
	if msg.Status != "" {
		t.Fatalf("received message status=%q, want empty", msg.Status)
	}
}

func TestChatMessagesIncludesReceipt(t *testing.T) {
	resetChatTestState(t)
	connected := false
	delivered := 0
	ackRequired := true
	chatMsgMu.Lock()
	appendChatMessage(ChatMessage{
		Text:                   "hello",
		ToAgent:                "agent-1",
		Status:                 MessageStatusAccepted,
		Direction:              "sent",
		Timestamp:              time.Now().UnixMilli(),
		EventID:                "evt_test_1",
		Route:                  "gateway.ws.agent_app",
		TargetConnected:        &connected,
		DeliveredToConnections: &delivered,
		AckRequired:            &ackRequired,
	})
	chatMsgMu.Unlock()

	req := httptest.NewRequest(http.MethodGet, "/api/chat/messages", nil)
	rec := httptest.NewRecorder()
	handleChatMessages(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var resp struct {
		Messages []ChatMessage `json:"messages"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if len(resp.Messages) != 1 {
		t.Fatalf("len(messages)=%d", len(resp.Messages))
	}
	msg := resp.Messages[0]
	if msg.EventID != "evt_test_1" || msg.Route != "gateway.ws.agent_app" || msg.Status != MessageStatusAccepted {
		t.Fatalf("message missing receipt: %#v", msg)
	}
	if msg.TargetConnected == nil || *msg.TargetConnected != false {
		t.Fatalf("target_connected not preserved: %#v", msg.TargetConnected)
	}
	if msg.DeliveredToConnections == nil || *msg.DeliveredToConnections != 0 {
		t.Fatalf("delivered_to_connections not preserved: %#v", msg.DeliveredToConnections)
	}
}

func TestChatMessagesSince(t *testing.T) {
	resetChatTestState(t)
	chatMsgMu.Lock()
	appendChatMessage(ChatMessage{Text: "one", Direction: "sent", Timestamp: 1})
	appendChatMessage(ChatMessage{Text: "two", Direction: "sent", Timestamp: 2})
	appendChatMessage(ChatMessage{Text: "three", Direction: "sent", Timestamp: 3})
	chatMsgMu.Unlock()

	req := httptest.NewRequest(http.MethodGet, "/api/chat/messages?since=2", nil)
	rec := httptest.NewRecorder()
	handleChatMessages(rec, req)
	var resp struct {
		Messages []ChatMessage `json:"messages"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if len(resp.Messages) != 1 || resp.Messages[0].ID != 3 {
		t.Fatalf("unexpected messages: %#v", resp.Messages)
	}
}

func TestChatMessagesEvictionKeepsFailed(t *testing.T) {
	resetChatTestState(t)
	chatMsgMu.Lock()
	appendChatMessage(ChatMessage{Text: "failed", Direction: "sent", Status: MessageStatusFailed, Timestamp: 1})
	for i := 0; i < 205; i++ {
		appendChatMessage(ChatMessage{Text: fmt.Sprintf("ok-%d", i), Direction: "sent", Status: MessageStatusAccepted, Timestamp: int64(i + 2)})
	}
	chatMsgMu.Unlock()

	chatMsgMu.Lock()
	defer chatMsgMu.Unlock()
	foundFailed := false
	for _, msg := range chatMessages {
		if msg.Status == MessageStatusFailed && msg.Text == "failed" {
			foundFailed = true
			break
		}
	}
	if !foundFailed {
		t.Fatal("failed evidence was evicted")
	}
	if len(chatMessages) > 200 {
		t.Fatalf("len(chatMessages)=%d, want <=200", len(chatMessages))
	}
}

func TestSSEInitialMessagesUseEnvelope(t *testing.T) {
	ensureTestSSEHub()
	resetChatTestState(t)
	chatMsgMu.Lock()
	appendChatMessage(ChatMessage{Text: "hello", Direction: "sent", Status: MessageStatusAccepted, Timestamp: time.Now().UnixMilli()})
	chatMsgMu.Unlock()

	req := httptest.NewRequest(http.MethodGet, "/api/chat/stream", nil)
	ctx, cancel := context.WithCancel(req.Context())
	req = req.WithContext(ctx)
	rec := httptest.NewRecorder()
	done := make(chan struct{})
	go func() {
		handleChatStream(rec, req)
		close(done)
	}()
	time.Sleep(100 * time.Millisecond)
	cancel()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("stream did not close")
	}
	body := rec.Body.String()
	if !strings.Contains(body, `"kind":"message"`) || !strings.Contains(body, `"text":"hello"`) {
		t.Fatalf("unexpected SSE body: %s", body)
	}
}

func TestSSEAckedTransition(t *testing.T) {
	ensureTestSSEHub()
	resetChatTestState(t)
	ackCh := make(chan map[string]any, 1)
	gateway := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/events/ack" {
			t.Fatalf("unexpected path: %s", r.URL.Path)
		}
		var payload map[string]any
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			t.Fatalf("decode ack payload: %v", err)
		}
		ackCh <- payload
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
	}))
	defer gateway.Close()
	gatewayURL = "ws" + strings.TrimPrefix(gateway.URL, "http") + "/ws"
	obAgentID = "ob-main"

	chatMsgMu.Lock()
	appendChatMessage(ChatMessage{Text: "out", Direction: "sent", Status: MessageStatusAccepted, EventID: "evt_sent", Timestamp: 1})
	chatMsgMu.Unlock()

	ch := make(chan []byte, 8)
	sseClientsMu.Lock()
	sseClients[ch] = struct{}{}
	sseClientsMu.Unlock()
	defer func() {
		sseClientsMu.Lock()
		delete(sseClients, ch)
		sseClientsMu.Unlock()
	}()

	raw := json.RawMessage(`{"type":"chat","from_agent_id":"agent-1","text":"reply"}`)
	handleWSMessage(WSMessage{Type: "chat", Raw: raw})

	var gotMessage bool
	var gotAcked bool
	deadline := time.After(2 * time.Second)
	for !gotMessage || !gotAcked {
		select {
		case data := <-ch:
			var evt streamEvent
			if err := json.Unmarshal(data, &evt); err != nil {
				t.Fatalf("decode stream event: %v", err)
			}
			if evt.Kind == "message" {
				gotMessage = true
			}
			if evt.Kind == "status" {
				encoded, _ := json.Marshal(evt.Data)
				if strings.Contains(string(encoded), `"status":"acked"`) && strings.Contains(string(encoded), `"event_id":"evt_sent"`) {
					gotAcked = true
				}
			}
		case <-deadline:
			t.Fatalf("missing events: message=%v acked=%v", gotMessage, gotAcked)
		}
	}

	select {
	case payload := <-ackCh:
		if payload["event_id"] != "evt_sent" || payload["event_key"] != "chat" || payload["consumer_id"] != "ob-main" || payload["status"] != "ack" {
			t.Fatalf("unexpected ack payload: %#v", payload)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("gateway ack was not called")
	}

	chatMsgMu.Lock()
	defer chatMsgMu.Unlock()
	if chatMessages[0].Status != MessageStatusAcked {
		t.Fatalf("sent status=%q", chatMessages[0].Status)
	}
	if chatMessages[1].Status != "" {
		t.Fatalf("received status=%q", chatMessages[1].Status)
	}
}

func TestSSEAckedTransitionMatchesReplyAgent(t *testing.T) {
	ensureTestSSEHub()
	resetChatTestState(t)
	ackCh := make(chan map[string]any, 1)
	gateway := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var payload map[string]any
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			t.Fatalf("decode ack payload: %v", err)
		}
		ackCh <- payload
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
	}))
	defer gateway.Close()
	gatewayURL = "ws" + strings.TrimPrefix(gateway.URL, "http") + "/ws"
	obAgentID = "ob-main"

	chatMsgMu.Lock()
	appendChatMessage(ChatMessage{Text: "to A", ToAgent: "agent-a", Direction: "sent", Status: MessageStatusAccepted, EventID: "evt_a", Timestamp: 1})
	appendChatMessage(ChatMessage{Text: "to B", ToAgent: "agent-b", Direction: "sent", Status: MessageStatusAccepted, EventID: "evt_b", Timestamp: 2})
	chatMsgMu.Unlock()

	raw := json.RawMessage(`{"type":"chat","from_agent_id":"agent-a","text":"reply from A"}`)
	handleWSMessage(WSMessage{Type: "chat", Raw: raw})

	select {
	case payload := <-ackCh:
		if payload["event_id"] != "evt_a" {
			t.Fatalf("acked wrong event: %#v", payload)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("gateway ack was not called")
	}

	chatMsgMu.Lock()
	defer chatMsgMu.Unlock()
	if chatMessages[0].Status != MessageStatusAcked {
		t.Fatalf("agent-a sent status=%q", chatMessages[0].Status)
	}
	if chatMessages[1].Status != MessageStatusAccepted {
		t.Fatalf("agent-b sent status=%q", chatMessages[1].Status)
	}
}

func TestAggregateSystemLampStates(t *testing.T) {
	resetChatTestState(t)
	obAgentID = "ob-main"
	status := gatewayStatusSnapshot{Connections: []gatewayConnection{
		{AgentID: "agent-a", Ready: true},
		{AgentID: "agent-b", Ready: true},
	}}
	green := aggregateSystemLamp(status, true)
	if green.State != "green" || green.Label != "系统正常" || green.ReadyAgents != 2 {
		t.Fatalf("green lamp mismatch: %#v", green)
	}

	yellow := aggregateSystemLamp(gatewayStatusSnapshot{Connections: []gatewayConnection{{AgentID: "agent-a", Ready: true}}}, true)
	if yellow.State != "yellow" || yellow.Label != "部分退化" || len(yellow.NextActions) == 0 {
		t.Fatalf("yellow lamp mismatch: %#v", yellow)
	}

	red := aggregateSystemLamp(status, false)
	if red.State != "red" || red.Label != "需要处理" || len(red.NextActions) == 0 {
		t.Fatalf("red lamp mismatch: %#v", red)
	}
}

func TestHandleSystemLampUsesGatewayStatus(t *testing.T) {
	resetChatTestState(t)
	gateway := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/events/status" {
			t.Fatalf("unexpected path: %s", r.URL.Path)
		}
		writeJSON(w, http.StatusOK, map[string]any{"connections": []map[string]any{
			{"agent_id": "agent-a", "ready": true, "kind": "agent"},
			{"agent_id": "agent-b", "ready": true, "kind": "agent"},
		}})
	}))
	defer gateway.Close()
	gatewayURL = "ws" + strings.TrimPrefix(gateway.URL, "http") + "/ws"
	mg := newMiniGateway()
	defer mg.close()
	client := newTestClient(mg)
	if err := client.Connect(); err != nil {
		t.Fatalf("Connect: %v", err)
	}
	waitForConnected(t, client, 2*time.Second)
	wsClient = client

	req := httptest.NewRequest(http.MethodGet, "/api/system/lamp", nil)
	rec := httptest.NewRecorder()
	handleSystemLamp(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var lamp systemLamp
	if err := json.NewDecoder(rec.Body).Decode(&lamp); err != nil {
		t.Fatalf("decode lamp: %v", err)
	}
	if lamp.State != "green" || lamp.ReadyAgents != 2 || !lamp.GatewayConnected {
		t.Fatalf("unexpected lamp: %#v", lamp)
	}
}

// TestCancelAllPending_NoDoubleClose proves the TOCTOU fix from R1-001:
// concurrent goroutines calling cancelAllPending on the same WSClient
// must not double-close discSignal. The test spawns 20 goroutines that
// each call cancelAllPending once; after they all return, discSignal
// must be closed and the test must pass under -race.
func TestCancelAllPending_NoDoubleClose(t *testing.T) {
	client := NewWSClient(WSClientConfig{})
	defer client.Close()

	var wg sync.WaitGroup
	n := 20
	wg.Add(n)
	for i := 0; i < n; i++ {
		go func() {
			defer wg.Done()
			client.cancelAllPending()
		}()
	}
	wg.Wait()

	// discSignal must be closed after cancelAllPending returns.
	// A receive on a closed channel returns immediately (zero value).
	select {
	case <-client.discSignal:
	default:
		t.Fatal("discSignal was not closed after cancelAllPending")
	}
}
