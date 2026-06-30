package main

// OB auth layer — operator → OB session authentication for the public PWA form.
//
// Spec: docs/specs/ob-auth-layer-20260627.md
//
// Contract (refined from spec §3.1 — explicit public signal instead of
// implicit "HTTP public form"):
//   - OB_OPERATOR_PASSWORD set  → auth enabled, all /api/* gated.
//   - OB_OPERATOR_PASSWORD unset → auth ***REMOVED***d (open). Frictionless for
//     local / Tauri use, where the Go HTTP port never leaves the machine.
//   - OB_BIND_PUBLIC=1 without a password → refuse to start (fail-closed):
//     a public deployment must never run unauthenticated.
//
// The Tauri desktop form talks to the frontend over Rust IPC and does not
// use this HTTP server's gated API, so it is unaffected.

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"
)

const (
	sessionCookieName    = "ob_session"
	loginMaxFailures     = 5
	loginCooldownSeconds = 60
)

var (
	authEnabled        bool
	obPublicMode       bool
	obSecureCookie     bool // true only when OB_SECURE_COOKIE=1 (behind TLS proxy)
	obOperatorPassword string
	obAllowedOrigin    string
	obSessionTTL       time.Duration

	sessionMu sync.Mutex
	sessions  = make(map[string]time.Time) // sessionID -> expiry

	loginAttemptMu sync.Mutex
	loginAttempts  = make(map[string]*loginAttempt) // client IP -> attempt state

	// Paths reachable without a session: login, health, logout (idempotent).
	// Non-/api paths (the static SPA bundle) are also open so the login page
	// can load; that is handled in authMiddleware, not this map.
	authPublicPaths = map[string]bool{
		"/api/auth/login":  true,
		"/api/auth/logout": true,
		"/api/health":      true,
	}
)

type loginAttempt struct {
	failures      int
	cooldownUntil time.Time
}

// initAuthConfig reads auth env and validates the fail-closed invariant.
// Returns an error (not os.Exit) so it is unit-testable; main() exits on it.
func initAuthConfig() error {
	obPublicMode = os.Getenv("OB_BIND_PUBLIC") == "1"
	obSecureCookie = os.Getenv("OB_SECURE_COOKIE") == "1"
	obOperatorPassword = os.Getenv("OB_OPERATOR_PASSWORD")
	obAllowedOrigin = os.Getenv("OB_ALLOWED_ORIGIN")

	obSessionTTL = 7 * 24 * time.Hour
	if v := os.Getenv("OB_SESSION_TTL"); v != "" {
		if d, err := time.ParseDuration(v); err == nil && d > 0 {
			obSessionTTL = d
		}
	}

	if obPublicMode && obOperatorPassword == "" {
		return fmt.Errorf("OB_BIND_PUBLIC=1 requires OB_OPERATOR_PASSWORD: refusing to run a public OB unauthenticated")
	}

	authEnabled = obOperatorPassword != ""
	if authEnabled {
		slog.Info("OB auth enabled", "public_mode", obPublicMode, "origin_allowlist", obAllowedOrigin != "")
	} else {
		slog.Warn("OB auth DISABLED — no OB_OPERATOR_PASSWORD set; safe only for local/Tauri use, never public")
	}
	return nil
}

// authMiddleware gates every /api/* route behind a valid session cookie when
// auth is enabled, and enforces an Origin allowlist on mutating requests.
func authMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !authEnabled {
			next.ServeHTTP(w, r)
			return
		}

		// Origin allowlist applies to mutating requests regardless of session
		// (defense-in-depth against cross-site POSTs, incl. login CSRF).
		if isMutating(r.Method) && !originAllowed(r) {
			writeJSON(w, http.StatusForbidden, map[string]any{"error": "origin not allowed"})
			return
		}

		// Static SPA bundle (non-/api) is open so the login page can load.
		if !strings.HasPrefix(r.URL.Path, "/api/") || authPublicPaths[r.URL.Path] {
			next.ServeHTTP(w, r)
			return
		}

		c, err := r.Cookie(sessionCookieName)
		if err != nil || !sessionValid(c.Value) {
			writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "unauthorized"})
			return
		}
		next.ServeHTTP(w, r)
	})
}

func handleAuthLogin(w http.ResponseWriter, r *http.Request) {
	if obOperatorPassword == "" {
		writeJSON(w, http.StatusServiceUnavailable, map[string]any{"error": "auth not configured"})
		return
	}
	ip := clientIP(r)
	if loginCooledDown(ip) {
		writeJSON(w, http.StatusTooManyRequests, map[string]any{"error": "too many attempts, try later"})
		return
	}

	var req struct {
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Password == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "password required"})
		return
	}
	if subtle.ConstantTimeCompare([]byte(req.Password), []byte(obOperatorPassword)) != 1 {
		recordLoginFailure(ip)
		writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "invalid password"})
		return
	}
	resetLoginFailures(ip)

	id := newSessionID()
	setSession(id)
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    id,
		Path:     "/",
		HttpOnly: true,
		Secure:   obSecureCookie,
		SameSite: http.SameSiteStrictMode,
		MaxAge:   int(obSessionTTL.Seconds()),
	})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func handleAuthLogout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(sessionCookieName); err == nil {
		deleteSession(c.Value)
	}
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   obSecureCookie,
		SameSite: http.SameSiteStrictMode,
		MaxAge:   -1,
	})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

// ── session store ────────────────────────────────────────────────────

func newSessionID() string {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		// crypto/rand.Read never returns a short read on supported platforms;
		// a failure here means the OS CSPRNG is unavailable — fail loud.
		panic("crypto/rand unavailable: " + err.Error())
	}
	return base64.RawURLEncoding.EncodeToString(b)
}

func setSession(id string) {
	sessionMu.Lock()
	sessions[id] = time.Now().Add(obSessionTTL)
	sessionMu.Unlock()
}

func sessionValid(id string) bool {
	if id == "" {
		return false
	}
	sessionMu.Lock()
	defer sessionMu.Unlock()
	exp, ok := sessions[id]
	if !ok {
		return false
	}
	if time.Now().After(exp) {
		delete(sessions, id)
		return false
	}
	sessions[id] = time.Now().Add(obSessionTTL) // sliding expiry
	return true
}

func deleteSession(id string) {
	sessionMu.Lock()
	delete(sessions, id)
	sessionMu.Unlock()
}

// ── login rate limiting ──────────────────────────────────────────────

func loginCooledDown(ip string) bool {
	loginAttemptMu.Lock()
	defer loginAttemptMu.Unlock()
	a := loginAttempts[ip]
	if a == nil {
		return false
	}
	return a.failures >= loginMaxFailures && time.Now().Before(a.cooldownUntil)
}

func recordLoginFailure(ip string) {
	loginAttemptMu.Lock()
	defer loginAttemptMu.Unlock()
	a := loginAttempts[ip]
	if a == nil {
		a = &loginAttempt{}
		loginAttempts[ip] = a
	}
	a.failures++
	if a.failures >= loginMaxFailures {
		a.cooldownUntil = time.Now().Add(loginCooldownSeconds * time.Second)
	}
}

func resetLoginFailures(ip string) {
	loginAttemptMu.Lock()
	delete(loginAttempts, ip)
	loginAttemptMu.Unlock()
}

// ── helpers ──────────────────────────────────────────────────────────

func isMutating(method string) bool {
	switch method {
	case http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
		return true
	}
	return false
}

// originAllowed enforces the Origin/Referer allowlist on mutating requests.
// When OB_ALLOWED_ORIGIN is unset (local dev) the check is skipped.
func originAllowed(r *http.Request) bool {
	if obAllowedOrigin == "" {
		return true
	}
	o := r.Header.Get("Origin")
	if o == "" {
		o = refererOrigin(r.Header.Get("Referer"))
	}
	if o == "" {
		return false
	}
	return o == obAllowedOrigin
}

func refererOrigin(ref string) string {
	if ref == "" {
		return ""
	}
	u, err := url.Parse(ref)
	if err != nil || u.Scheme == "" || u.Host == "" {
		return ""
	}
	return u.Scheme + "://" + u.Host
}

func clientIP(r *http.Request) string {
	host := r.RemoteAddr
	if i := strings.LastIndex(host, ":"); i != -1 {
		host = host[:i]
	}
	return host
}
