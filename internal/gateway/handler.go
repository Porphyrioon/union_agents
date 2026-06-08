package gateway

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strconv"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	upgrader = websocket.Upgrader{
		ReadBufferSize:  1024,
		WriteBufferSize: 1024,
		CheckOrigin:     func(r *http.Request) bool { return true },
	}

	TokenTTL = 86400 // 24 hours

	// authEnabled controls whether authentication is enforced.
	authEnabled  bool
	authUsername string
	authPassword string
	authSecret   string

	// activeConnections tracks open WebSocket connections by agent ID.
	activeConnections sync.Map // agentID -> []*websocket.Conn
)

// InitAuth reads auth configuration from environment variables.
func InitAuth() {
	authEnabled = os.Getenv("AUTH_ENABLED") != "0"
	authUsername = envDefault("AUTH_USERNAME", "admin")
	authPassword = os.Getenv("AUTH_PASSWORD")
	authSecret = os.Getenv("AUTH_SECRET")

	if authEnabled && (authPassword == "" || authSecret == "") {
		slog.Error("AUTH_ENABLED=1 but AUTH_PASSWORD or AUTH_SECRET is not set")
		os.Exit(1)
	}
}

// Login verifies credentials and returns a signed token.
func Login(username, password string) (string, error) {
	if !authEnabled {
		return generateToken(), nil
	}
	if username == authUsername && password == authPassword {
		return generateToken(), nil
	}
	return "", fmt.Errorf("invalid credentials")
}

// VerifyToken checks a token against HMAC signature and DB persistence.
func VerifyToken(ctx context.Context, pool *pgxpool.Pool, token string) bool {
	if token == "" {
		return false
	}

	if !verifyHMAC(token) {
		return false
	}

	if pool == nil {
		return true
	}

	// Check/refresh in DB
	expiresAt := time.Now().UTC().Add(time.Duration(TokenTTL) * time.Second)
	_, err := pool.Exec(ctx,
		`INSERT INTO active_tokens (token, expires_at) VALUES ($1, $2)
		 ON CONFLICT (token) DO UPDATE SET expires_at = $2, updated_at = now()`,
		token, expiresAt)
	if err != nil {
		slog.Warn("token db insert", "err", err)
	}

	// Cleanup expired tokens periodically
	pool.Exec(ctx, `SELECT cleanup_expired_tokens()`)

	return true
}

// Logout revokes a token.
func Logout(ctx context.Context, pool *pgxpool.Pool, token string) {
	if pool != nil {
		pool.Exec(ctx, `DELETE FROM active_tokens WHERE token = $1`, token)
	}
}

// ExtractToken pulls a Bearer token from the request.
func ExtractToken(r *http.Request) string {
	auth := r.Header.Get("Authorization")
	if len(auth) > 7 && auth[:7] == "Bearer " {
		return auth[7:]
	}
	return r.URL.Query().Get("token")
}

// AuthMiddleware is an HTTP middleware that enforces token authentication.
func AuthMiddleware(pool *pgxpool.Pool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if !authEnabled {
				next.ServeHTTP(w, r)
				return
			}

			path := r.URL.Path
			// Allow internal broadcast and health checks without token
			if path == "/auth/login" || path == "/health" || path == "/broadcast" || r.Method == "OPTIONS" {
				next.ServeHTTP(w, r)
				return
			}

			token := ExtractToken(r)
			if !VerifyToken(r.Context(), pool, token) {
				http.Error(w, `{"detail":"Missing or invalid token"}`, http.StatusUnauthorized)
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

// HandleAgentOutput handles WebSocket upgrades for agent output streaming.
func HandleAgentOutput(w http.ResponseWriter, r *http.Request, pool *pgxpool.Pool, agentID string) {
	if authEnabled {
		token := ExtractToken(r)
		if !verifyHMAC(token) {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		slog.Error("ws upgrade", "agent", agentID, "err", err)
		return
	}

	// Track connection
	conns, _ := activeConnections.LoadOrStore(agentID, []*websocket.Conn{})
	connList := conns.([]*websocket.Conn)
	connList = append(connList, conn)
	activeConnections.Store(agentID, connList)

	slog.Info("ws connected", "agent", agentID, "total", len(connList))

	// Read loop — keep connection alive and handle incoming messages
	go func() {
		defer func() {
			conn.Close()
			removeConnection(agentID, conn)
		}()

		conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		conn.SetPongHandler(func(string) error {
			conn.SetReadDeadline(time.Now().Add(60 * time.Second))
			return nil
		})

		for {
			_, msg, err := conn.ReadMessage()
			if err != nil {
				if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseNormalClosure) {
					slog.Warn("ws read error", "agent", agentID, "err", err)
				}
				return
			}
			slog.Info("ws message", "agent", agentID, "msg", string(msg))
		}
	}()

	// Send ping every 30 seconds
	go func() {
		ticker := time.NewTicker(30 * time.Second)
		defer ticker.Stop()
		for range ticker.C {
			if err := conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}()
}

// BroadcastToAgent sends a message to all WebSocket connections for an agent.
func BroadcastToAgent(agentID string, message []byte) {
	conns, ok := activeConnections.Load(agentID)
	if !ok {
		return
	}
	for _, c := range conns.([]*websocket.Conn) {
		c.SetWriteDeadline(time.Now().Add(10 * time.Second))
		if err := c.WriteMessage(websocket.TextMessage, message); err != nil {
			slog.Warn("ws write error", "agent", agentID, "err", err)
		}
	}
}

// DispatchTask notifies an agent about a new task via WebSocket.
func DispatchTask(agentID string, taskData map[string]interface{}) error {
	conns, ok := activeConnections.Load(agentID)
	if !ok {
		return fmt.Errorf("agent %s not connected", agentID)
	}

	// payload, _ := json.Marshal(taskData)
	// BroadcastToAgent handles the write
	list := conns.([]*websocket.Conn)
	if len(list) == 0 {
		return fmt.Errorf("agent %s has no active connections", agentID)
	}

	for _, c := range list {
		c.SetWriteDeadline(time.Now().Add(10 * time.Second))
		if err := c.WriteJSON(taskData); err != nil {
			slog.Warn("ws dispatch error", "agent", agentID, "err", err)
		}
	}
	return nil
}

func removeConnection(agentID string, conn *websocket.Conn) {
	conns, ok := activeConnections.Load(agentID)
	if !ok {
		return
	}
	list := conns.([]*websocket.Conn)
	for i, c := range list {
		if c == conn {
			list = append(list[:i], list[i+1:]...)
			break
		}
	}
	if len(list) == 0 {
		activeConnections.Delete(agentID)
	} else {
		activeConnections.Store(agentID, list)
	}
	slog.Info("ws disconnected", "agent", agentID, "remaining", len(list))
}

// ── Token utilities ────────────────────────────────────────────────────

func generateToken() string {
	ts := strconv.FormatInt(time.Now().Unix(), 10)
	sig := hmacSHA256(authSecret, ts)[:16]
	return fmt.Sprintf("%s:%s", ts, sig)
}

func verifyHMAC(token string) bool {
	parts := splitToken(token)
	if len(parts) != 2 {
		return false
	}
	tsStr, sig := parts[0], parts[1]
	ts, err := strconv.ParseInt(tsStr, 10, 64)
	if err != nil {
		return false
	}
	if time.Now().Unix()-ts > int64(TokenTTL) {
		return false
	}
	expected := hmacSHA256(authSecret, tsStr)[:16]
	return hmac.Equal([]byte(sig), []byte(expected))
}

func hmacSHA256(key, data string) string {
	h := hmac.New(sha256.New, []byte(key))
	h.Write([]byte(data))
	return hex.EncodeToString(h.Sum(nil))
}

func splitToken(token string) []string {
	for i := 0; i < len(token); i++ {
		if token[i] == ':' {
			return []string{token[:i], token[i+1:]}
		}
	}
	return []string{token}
}

func envDefault(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

// HandleClientWS handles WebSocket connections from OB/Cockpit clients.
func HandleClientWS(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		slog.Error("ws upgrade (client)", "err", err)
		return
	}

	clientID := "client-" + fmt.Sprintf("%p", conn)
	conns, _ := activeConnections.LoadOrStore(clientID, []*websocket.Conn{})
	connList := conns.([]*websocket.Conn)
	connList = append(connList, conn)
	activeConnections.Store(clientID, connList)

	slog.Info("client ws connected", "id", clientID)

	// Send welcome message
	conn.WriteMessage(websocket.TextMessage, []byte(`{"type":"server:welcome"}`))

	// Read loop — keep connection alive
	go func() {
		defer func() {
			conn.Close()
			removeConnection(clientID, conn)
			slog.Info("client ws disconnected", "id", clientID)
		}()

		conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		conn.SetPongHandler(func(string) error {
			conn.SetReadDeadline(time.Now().Add(60 * time.Second))
			return nil
		})

		for {
			_, _, err := conn.ReadMessage()
			if err != nil {
				if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseNormalClosure) {
					slog.Warn("client ws read error", "id", clientID, "err", err)
				}
				return
			}
		}
	}()

	// Send ping every 30 seconds
	go func() {
		ticker := time.NewTicker(30 * time.Second)
		defer ticker.Stop()
		for range ticker.C {
			if err := conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}()
}

// BroadcastToAllClients sends a message to all connected WebSocket clients.
func BroadcastToAllClients(message []byte) {
	activeConnections.Range(func(key, value interface{}) bool {
		conns := value.([]*websocket.Conn)
		for _, c := range conns {
			c.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := c.WriteMessage(websocket.TextMessage, message); err != nil {
				slog.Debug("ws broadcast write error", "err", err)
			}
		}
		return true
	})
}
