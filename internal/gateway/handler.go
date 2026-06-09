package gateway

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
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

	// agentNameToID maps agent name → UUID for chat routing
	agentNameToID sync.Map // string -> string

	// clientConns tracks Cockpit client connections by stable client ID.
	clientConns sync.Map // clientID -> *websocket.Conn

	// clientIDByConn maps connection pointer to stable client ID for cleanup.
	clientIDByConn sync.Map // *websocket.Conn -> clientID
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

	// Register name → UUID mapping for chat routing by name
	if name := r.URL.Query().Get("name"); name != "" {
		agentNameToID.Store(name, agentID)
		slog.Info("ws name mapping stored", "name", name, "id", agentID)
	}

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

			// Parse message — if it's a chat:reply, route to Cockpit client
			var parsed map[string]interface{}
			if json.Unmarshal(msg, &parsed) == nil {
				msgType, _ := parsed["type"].(string)
				if msgType == "chat:reply" {
					replyTo, _ := parsed["reply_to"].(string)
					if replyTo != "" {
						if clientConn, ok := clientConns.Load(replyTo); ok {
							c := clientConn.(*websocket.Conn)
							// Send reply to Cockpit client, pass through subtype
							replyMsg := map[string]interface{}{
								"type":       "chat:reply",
								"from_agent": agentID,
								"content":    parsed["content"],
							}
							if st, ok := parsed["subtype"].(string); ok && st != "" {
								replyMsg["subtype"] = st
							}
							replyJSON, _ := json.Marshal(replyMsg)
							c.SetWriteDeadline(time.Now().Add(10 * time.Second))
							if err := c.WriteMessage(websocket.TextMessage, replyJSON); err != nil {
								slog.Warn("reply write error", "to", replyTo, "err", err)
							}
							slog.Info("chat reply routed", "from", agentID, "to", replyTo)
						} else {
							slog.Warn("chat:reply target client not found", "reply_to", replyTo)
						}
					}
				} else if msgType == "agent:register" {
					if name, ok := parsed["name"].(string); ok && name != "" {
						agentNameToID.Store(name, agentID)
						slog.Info("agent name registered", "name", name, "id", agentID)
					}
				} else {
					slog.Debug("ws message", "agent", agentID, "type", msgType)
				}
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

// BroadcastToAgent sends a message to all WebSocket connections for an agent.
// Returns true if delivered via WS, false if agent not connected.
func BroadcastToAgent(agentID string, message []byte) bool {
	conns, ok := activeConnections.Load(agentID)
	if !ok {
		return false
	}
	delivered := false
	for _, c := range conns.([]*websocket.Conn) {
		c.SetWriteDeadline(time.Now().Add(10 * time.Second))
		if err := c.WriteMessage(websocket.TextMessage, message); err != nil {
			slog.Warn("ws write error", "agent", agentID, "err", err)
		} else {
			delivered = true
		}
	}
	return delivered
}

// httpForwardChat forwards a chat message to the orchestrator as a task
// when the target agent is not WS-connected.
func httpForwardChat(agentID string, content string, fromClient string) {
	orchURL := "http://***REMOVED***:8000"
	body, _ := json.Marshal(map[string]interface{}{
		"title":            "Chat from OB",
		"description":      content,
		"task_type":        "chat",
		"priority":         0,
		"target_agent_id":  agentID,
		"created_by":       "ob",
		"max_attempts":     1,
		"payload": map[string]interface{}{
			"context": map[string]interface{}{
				"goal": content,
			},
			"chat_meta": map[string]interface{}{
				"from":    fromClient,
				"type":    "chat:receive",
			},
		},
	})
	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Post(orchURL+"/tasks", "application/json", bytes.NewReader(body))
	if err != nil {
		slog.Warn("http chat forward failed", "agent", agentID, "err", err)
		return
	}
	defer resp.Body.Close()
	slog.Info("chat forwarded via HTTP", "agent", agentID, "status", resp.StatusCode)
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

	// Also clean up client routing maps
	if clientID, ok := clientIDByConn.Load(conn); ok {
		cid := clientID.(string)
		clientConns.Delete(cid)
		clientIDByConn.Delete(conn)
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

	clientID := "cockpit-" + fmt.Sprintf("%x", time.Now().UnixNano()%1000000)
	clientConns.Store(clientID, conn)
	clientIDByConn.Store(conn, clientID)

	slog.Info("client ws connected", "id", clientID)

	// Send welcome message with client ID so Cockpit knows its identity
	welcome, _ := json.Marshal(map[string]string{
		"type":      "server:welcome",
		"client_id": clientID,
	})
	conn.WriteMessage(websocket.TextMessage, welcome)

	// Read loop — parse messages and route to target agents
	go func() {
		defer func() {
			conn.Close()
			clientConns.Delete(clientID)
			clientIDByConn.Delete(conn)
			slog.Info("client ws disconnected", "id", clientID)
		}()

		conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		conn.SetPongHandler(func(string) error {
			conn.SetReadDeadline(time.Now().Add(60 * time.Second))
			return nil
		})

		for {
			_, raw, err := conn.ReadMessage()
			if err != nil {
				if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseNormalClosure) {
					slog.Warn("client ws read error", "id", clientID, "err", err)
				}
				return
			}

			// Parse message and route to target agent
			var msg map[string]interface{}
			if json.Unmarshal(raw, &msg) != nil {
				continue
			}

			msgType, _ := msg["type"].(string)
			if msgType == "chat:send" {
				toAgent, _ := msg["to_agent"].(string)
				if toAgent == "" {
					slog.Warn("chat:send missing to_agent", "client", clientID)
					continue
				}
				// Resolve name → UUID if needed
				if resolved, ok := agentNameToID.Load(toAgent); ok {
					toAgent = resolved.(string)
				} else {
					// Try to resolve from Orchestrator in real time
					if id := resolveAgentName(toAgent); id != "" {
						agentNameToID.Store(toAgent, id)
						toAgent = id
					}
				}
				// Forward to target agent, including sender client ID
				forward := map[string]interface{}{
					"type":    "chat:receive",
					"from":    clientID,
					"content": msg["content"],
				}
				fwdJSON, _ := json.Marshal(forward)
				if BroadcastToAgent(toAgent, fwdJSON) {
					slog.Info("chat routed via WS", "from", clientID, "to", toAgent)
				} else {
					// Agent not WS-connected — fall back to orchestrator HTTP
					content, _ := msg["content"].(string)
					go httpForwardChat(toAgent, content, clientID)
					slog.Info("chat routed via HTTP fallback", "from", clientID, "to", toAgent)
				}
			} else if msgType == "task:dispatch" {
				toAgent, _ := msg["to_agent"].(string)
				if toAgent != "" {
					BroadcastToAgent(toAgent, raw)
					slog.Info("task dispatched via WS", "from", clientID, "to", toAgent)
				}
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
func BroadcastToAllAgents(message []byte) {
	activeConnections.Range(func(key, value interface{}) bool {
		conns := value.([]*websocket.Conn)
		for _, c := range conns {
			c.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := c.WriteMessage(websocket.TextMessage, message); err != nil {
				slog.Debug("ws agent broadcast write error", "err", err)
			}
		}
		return true
	})
}

// BroadcastToAllClients sends a message to all connected OB/Cockpit clients.
func BroadcastToAllClients(message []byte) {
	count := 0
	clientConns.Range(func(key, value interface{}) bool {
		conn := value.(*websocket.Conn)
		conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
		if err := conn.WriteMessage(websocket.TextMessage, message); err != nil {
			slog.Warn("ws client broadcast write error", "client", key, "err", err)
		}
		count++
		return true
	})
	if count == 0 {
		slog.Warn("ws client broadcast: no clients connected")
	}
}

// SyncAgentNameCache fetches agent names from Orchestrator and populates name→ID map.
// SyncAgentNameCache fetches agent names from Orchestrator and populates name→ID map.

// resolveAgentName queries Orchestrator API to resolve agent name → UUID in real time.
func resolveAgentName(name string) string {
	client := &http.Client{Timeout: 3 * time.Second}
	resp, err := client.Get("http://***REMOVED***:8000/agents")
	if err != nil {
		return ""
	}
	defer resp.Body.Close()
	var result struct {
		Agents []struct {
			ID   string `json:"id"`
			Name string `json:"name"`
		} `json:"agents"`
	}
	if json.NewDecoder(resp.Body).Decode(&result) != nil {
		return ""
	}
	for _, a := range result.Agents {
		if a.Name == name {
			return a.ID
		}
	}
	return ""
}

func SyncAgentNameCache(ctx context.Context, orchestratorURL string) {
	tick := time.NewTicker(60 * time.Second)
	defer tick.Stop()

	client := &http.Client{Timeout: 5 * time.Second}
	fetch := func() {
		resp, err := client.Get(orchestratorURL + "/agents")
		if err != nil {
			return
		}
		defer resp.Body.Close()
		var result struct {
			Agents []struct {
				ID   string `json:"id"`
				Name string `json:"name"`
			} `json:"agents"`
		}
		if json.NewDecoder(resp.Body).Decode(&result) != nil {
			return
		}
		for _, a := range result.Agents {
			agentNameToID.Store(a.Name, a.ID)
		}
	}

	fetch() // initial load
	for {
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
			fetch()
		}
	}
}
