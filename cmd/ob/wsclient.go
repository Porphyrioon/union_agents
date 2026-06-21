package main

import (
	"crypto/rand"
	"crypto/tls"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log/slog"
	"math"
	"net/http"
	"net/url"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// ── Message types (mirrors gateway.WSMessage) ──────────────────────────

type WSMessage struct {
	Type      string          `json:"type"`
	ID        string          `json:"id,omitempty"`
	Timestamp string          `json:"timestamp"`
	Payload   json.RawMessage `json:"payload,omitempty"`
	Raw       json.RawMessage `json:"-"` // original raw bytes for types without payload wrapper
}

// ── Callbacks ──────────────────────────────────────────────────────────

// OnMessageFunc is called for every non-control message received.
type OnMessageFunc func(msg WSMessage)

// OnReconnectFunc is called when the client starts/stops reconnecting.
type OnReconnectFunc func()

// ── Client ─────────────────────────────────────────────────────────────

// WSClient is a persistent WebSocket client that mirrors the lark_oapi
// pattern: handshake → connect → heartbeat → message loop → reconnect.
type WSClient struct {
	serverURL string // wss://host:8001/ws?token=xxx
	userAgent string

	conn   *websocket.Conn
	connMu sync.Mutex

	// Handlers
	onMessage      OnMessageFunc
	onReconnecting OnReconnectFunc
	onReconnected  OnReconnectFunc

	// Reconnect config
	reconnectInterval time.Duration // initial backoff (default 1s)
	maxBackoff        time.Duration // cap (default 60s)
	autoReconnect     bool

	// Request-response (RPC over WS)
	pending   map[string]chan WSMessage
	pendingMu sync.Mutex

	// Internal
	stopCh    chan struct{}
	stopped   bool
	stoppedMu sync.Mutex
}

// WSClientConfig holds configuration for the WS client.
type WSClientConfig struct {
	ServerURL         string        // wss://host:8001/ws
	Token             string        // JWT bearer token
	AppID             string        // optional app_id for identity-backed client routing
	UserAgent         string        // client identifier
	ReconnectInterval time.Duration // initial backoff (default 1s)
	MaxBackoff        time.Duration // cap (default 60s)
	AutoReconnect     bool          // enable reconnect (default true)
	OnMessage         OnMessageFunc
	OnReconnecting    OnReconnectFunc
	OnReconnected     OnReconnectFunc
}

// NewWSClient creates a new WebSocket client.
func NewWSClient(cfg WSClientConfig) *WSClient {
	if cfg.ReconnectInterval == 0 {
		cfg.ReconnectInterval = 1 * time.Second
	}
	if cfg.MaxBackoff == 0 {
		cfg.MaxBackoff = 60 * time.Second
	}
	if cfg.UserAgent == "" {
		cfg.UserAgent = "UAS-OB/1.0"
	}

	// Build full URL with token
	serverURL := cfg.ServerURL
	if cfg.Token != "" {
		u, err := url.Parse(serverURL)
		if err == nil {
			q := u.Query()
			q.Set("token", cfg.Token)
			if cfg.AppID != "" {
				q.Set("app_id", cfg.AppID)
			}
			u.RawQuery = q.Encode()
			serverURL = u.String()
		}
	}

	return &WSClient{
		serverURL:         serverURL,
		userAgent:         cfg.UserAgent,
		onMessage:         cfg.OnMessage,
		onReconnecting:    cfg.OnReconnecting,
		onReconnected:     cfg.OnReconnected,
		reconnectInterval: cfg.ReconnectInterval,
		maxBackoff:        cfg.MaxBackoff,
		autoReconnect:     cfg.AutoReconnect,
		pending:           make(map[string]chan WSMessage),
		stopCh:            make(chan struct{}),
	}
}

// IsConnected returns true if the WebSocket is currently connected.
func (c *WSClient) IsConnected() bool {
	c.connMu.Lock()
	defer c.connMu.Unlock()
	return c.conn != nil
}

// SendRequest sends a message and waits for a matching response (by msg ID).
// Returns the response or error if timed out. Only works when WS is connected.
func (c *WSClient) SendRequest(msgType string, payload interface{}, timeout time.Duration) (*WSMessage, error) {
	if !c.IsConnected() {
		return nil, fmt.Errorf("ws not connected")
	}

	reqID := generateRequestID()
	msg := WSMessage{
		Type: msgType,
		ID:   reqID,
	}
	if payload != nil {
		data, err := json.Marshal(payload)
		if err != nil {
			return nil, fmt.Errorf("marshal payload: %w", err)
		}
		msg.Payload = data
	}

	// Register pending response channel
	respCh := make(chan WSMessage, 1)
	c.pendingMu.Lock()
	c.pending[reqID] = respCh
	c.pendingMu.Unlock()

	defer func() {
		c.pendingMu.Lock()
		delete(c.pending, reqID)
		c.pendingMu.Unlock()
	}()

	// Send
	data, err := json.Marshal(msg)
	if err != nil {
		return nil, fmt.Errorf("marshal: %w", err)
	}

	c.connMu.Lock()
	conn := c.conn
	c.connMu.Unlock()

	if conn == nil {
		return nil, fmt.Errorf("ws disconnected")
	}

	conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
	if err := conn.WriteMessage(websocket.TextMessage, data); err != nil {
		return nil, fmt.Errorf("ws write: %w", err)
	}

	// Wait for response
	select {
	case resp := <-respCh:
		return &resp, nil
	case <-time.After(timeout):
		return nil, fmt.Errorf("request timeout")
	}
}

// resolveResponse routes an incoming message to a pending request if it has a matching ID.
func (c *WSClient) resolveResponse(msg WSMessage) {
	if msg.ID == "" {
		return
	}
	c.pendingMu.Lock()
	ch, ok := c.pending[msg.ID]
	c.pendingMu.Unlock()
	if ok {
		select {
		case ch <- msg:
		default:
		}
	}
}

func generateRequestID() string {
	b := make([]byte, 8)
	rand.Read(b)
	return hex.EncodeToString(b)
}

// Connect performs the initial connection and starts the message loop.
// Blocks until connected or unrecoverable error.
func (c *WSClient) Connect() error {
	if err := c.connect(); err != nil {
		return err
	}
	go c.pingLoop()
	go c.receiveLoop()
	return nil
}

// Close gracefully shuts down the client.
func (c *WSClient) Close() {
	c.stoppedMu.Lock()
	if c.stopped {
		c.stoppedMu.Unlock()
		return
	}
	c.stopped = true
	close(c.stopCh)
	c.stoppedMu.Unlock()

	c.disconnect()
}

// ── Internal ───────────────────────────────────────────────────────────

func (c *WSClient) connect() error {
	c.connMu.Lock()
	defer c.connMu.Unlock()

	if c.conn != nil {
		return nil // already connected
	}

	slog.Info("ws connecting", "url", c.serverURL)

	dialer := websocket.Dialer{
		HandshakeTimeout: 10 * time.Second,
		TLSClientConfig: &tls.Config{
			InsecureSkipVerify: true, // self-signed cert, desktop internal use
		},
	}

	headers := http.Header{}
	headers.Set("User-Agent", c.userAgent)

	conn, _, err := dialer.Dial(c.serverURL, headers)
	if err != nil {
		return fmt.Errorf("ws dial: %w", err)
	}

	c.conn = conn
	slog.Info("ws connected", "url", c.serverURL)
	return nil
}

func (c *WSClient) disconnect() {
	c.connMu.Lock()
	defer c.connMu.Unlock()

	if c.conn != nil {
		c.conn.Close()
		c.conn = nil
		slog.Info("ws disconnected")
	}
}

// pingLoop sends periodic pings. Mirrors lark _ping_loop but simpler —
// we use the gorilla PingMessage which the server already handles.
func (c *WSClient) pingLoop() {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-c.stopCh:
			return
		case <-ticker.C:
			c.connMu.Lock()
			conn := c.conn
			c.connMu.Unlock()

			if conn == nil {
				continue
			}

			conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				slog.Warn("ws ping failed", "err", err)
			}
		}
	}
}

// receiveLoop reads messages and dispatches to handlers.
// On disconnect, triggers reconnect if enabled. Mirrors lark _receive_message_loop.
func (c *WSClient) receiveLoop() {
	for {
		select {
		case <-c.stopCh:
			return
		default:
		}

		c.connMu.Lock()
		conn := c.conn
		c.connMu.Unlock()

		if conn == nil {
			// Disconnected — try reconnect
			if c.autoReconnect {
				c.reconnect()
				continue
			}
			return
		}

		// Set read deadline: 90s = 3x ping interval
		conn.SetReadDeadline(time.Now().Add(90 * time.Second))
		conn.SetPongHandler(func(string) error {
			conn.SetReadDeadline(time.Now().Add(90 * time.Second))
			return nil
		})

		_, msg, err := conn.ReadMessage()
		if err != nil {
			slog.Warn("ws read error, will reconnect", "err", err)
			c.disconnect()

			if c.autoReconnect {
				c.reconnect()
				continue
			}
			return
		}

		// Dispatch text messages
		var wsMsg WSMessage
		if err := json.Unmarshal(msg, &wsMsg); err != nil {
			slog.Warn("ws parse error", "err", err, "raw", string(msg[:min(len(msg), 200)]))
			continue
		}
		wsMsg.Raw = msg // preserve raw bytes for types without payload wrapper

		// Try to resolve as a pending request response first
		c.resolveResponse(wsMsg)

		if c.onMessage != nil {
			c.onMessage(wsMsg)
		}
	}
}

// reconnect attempts to re-establish the connection with exponential backoff.
// Mirrors lark _reconnect: random jitter → exponential backoff → infinite retry.
func (c *WSClient) reconnect() {
	// Fire onReconnecting callback
	if c.onReconnecting != nil {
		safeCall(c.onReconnecting)
	}

	// Random jitter for first attempt (mirrors lark _reconnect_nonce)
	initialJitter := time.Duration(float64(c.reconnectInterval) * (0.5 + float64(randomFloat())*0.5))
	time.Sleep(initialJitter)

	backoff := c.reconnectInterval
	attempt := 0

	for {
		select {
		case <-c.stopCh:
			return
		default:
		}

		attempt++
		slog.Info("ws reconnect attempt", "attempt", attempt, "backoff", backoff)

		if err := c.connect(); err == nil {
			slog.Info("ws reconnected", "attempt", attempt)
			if c.onReconnected != nil {
				safeCall(c.onReconnected)
			}
			return
		}

		// Exponential backoff
		time.Sleep(backoff)
		backoff = time.Duration(math.Min(float64(backoff)*2, float64(c.maxBackoff)))
	}
}

// ── Helpers ────────────────────────────────────────────────────────────

func randomFloat() float64 {
	b := make([]byte, 4)
	rand.Read(b)
	return float64(uint32(b[0])|uint32(b[1])<<8|uint32(b[2])<<16|uint32(b[3])<<24) / float64(1<<32)
}

func safeCall(fn func()) {
	defer func() {
		if r := recover(); r != nil {
			slog.Warn("callback panic recovered", "panic", r)
		}
	}()
	fn()
}

func generateClientID() string {
	b := make([]byte, 16)
	rand.Read(b)
	return hex.EncodeToString(b)
}
