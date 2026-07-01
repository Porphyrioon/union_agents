package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// resetAuthTestState saves and restores the package-level auth config so each
// test runs against a clean store, then re-clears on cleanup.
func resetAuthTestState(t *testing.T) {
	t.Helper()
	oldEnabled := authEnabled
	oldPublic := obPublicMode
	oldPass := obOperatorPassword
	oldOrigin := obAllowedOrigin
	oldTTL := obSessionTTL
	oldSecure := obSecureCookie

	sessionMu.Lock()
	sessions = make(map[string]time.Time)
	sessionMu.Unlock()
	loginAttemptMu.Lock()
	loginAttempts = make(map[string]*loginAttempt)
	loginAttemptMu.Unlock()

	obSessionTTL = time.Hour

	t.Cleanup(func() {
		authEnabled = oldEnabled
		obPublicMode = oldPublic
		obOperatorPassword = oldPass
		obAllowedOrigin = oldOrigin
		obSessionTTL = oldTTL
		obSecureCookie = oldSecure
		sessionMu.Lock()
		sessions = make(map[string]time.Time)
		sessionMu.Unlock()
		loginAttemptMu.Lock()
		loginAttempts = make(map[string]*loginAttempt)
		loginAttemptMu.Unlock()
	})
}

// protectedMux returns the auth middleware wrapping a trivial protected route.
func protectedMux() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/chat/messages", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"messages": []any{}})
	})
	mux.HandleFunc("POST /api/auth/login", handleAuthLogin)
	mux.HandleFunc("POST /api/auth/logout", handleAuthLogout)
	return authMiddleware(mux)
}

// A1: no session → protected route returns 401.
func TestAuthGatesProtectedRoutes(t *testing.T) {
	resetAuthTestState(t)
	authEnabled = true
	obOperatorPassword = "s3cret"

	rec := httptest.NewRecorder()
	protectedMux().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/chat/messages", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d, want 401", rec.Code)
	}
}

// A2: wrong password → 401 and no session cookie.
func TestAuthLoginRejectsBadPassword(t *testing.T) {
	resetAuthTestState(t)
	authEnabled = true
	obOperatorPassword = "s3cret"

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"password":"wrong"}`))
	handleAuthLogin(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d, want 401", rec.Code)
	}
	if len(rec.Result().Cookies()) != 0 {
		t.Fatalf("expected no cookie on failed login, got %d", len(rec.Result().Cookies()))
	}
}

// A3: correct password → 200 with HttpOnly; Secure; SameSite=Strict cookie.
func TestAuthLoginSetsSecureCookie(t *testing.T) {
	resetAuthTestState(t)
	authEnabled = true
	obOperatorPassword = "s3cret"
	obSecureCookie = true

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"password":"s3cret"}`))
	handleAuthLogin(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	cookies := rec.Result().Cookies()
	if len(cookies) != 1 {
		t.Fatalf("want 1 cookie, got %d", len(cookies))
	}
	c := cookies[0]
	if c.Name != sessionCookieName || c.Value == "" {
		t.Fatalf("bad cookie: %#v", c)
	}
	if !c.HttpOnly {
		t.Error("cookie not HttpOnly")
	}
	if !c.Secure {
		t.Error("cookie not Secure")
	}
	if c.SameSite != http.SameSiteStrictMode {
		t.Errorf("cookie SameSite=%v, want Strict", c.SameSite)
	}
}

// A4: valid session cookie grants access to the protected route.
func TestAuthSessionGrantsAccess(t *testing.T) {
	resetAuthTestState(t)
	authEnabled = true
	obOperatorPassword = "s3cret"
	h := protectedMux()

	// Log in.
	loginRec := httptest.NewRecorder()
	h.ServeHTTP(loginRec, httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"password":"s3cret"}`)))
	if loginRec.Code != http.StatusOK {
		t.Fatalf("login status=%d", loginRec.Code)
	}
	cookies := loginRec.Result().Cookies()
	if len(cookies) != 1 {
		t.Fatalf("want 1 cookie, got %d", len(cookies))
	}

	// Use the cookie.
	req := httptest.NewRequest(http.MethodGet, "/api/chat/messages", nil)
	req.AddCookie(cookies[0])
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("authed request status=%d, want 200", rec.Code)
	}
}

// A6: session IDs come from crypto/rand — 32 bytes base64url = 43 chars, unique.
func TestSessionIDIsRandom(t *testing.T) {
	seen := make(map[string]bool)
	for i := 0; i < 1000; i++ {
		id := newSessionID()
		if len(id) != 43 {
			t.Fatalf("sessionID len=%d, want 43 (32 raw bytes base64url)", len(id))
		}
		if seen[id] {
			t.Fatalf("duplicate sessionID at %d", i)
		}
		seen[id] = true
	}
}

// A7: 6th login attempt after 5 failures is rate-limited (429).
func TestAuthLoginRateLimit(t *testing.T) {
	resetAuthTestState(t)
	authEnabled = true
	obOperatorPassword = "s3cret"

	for i := 0; i < loginMaxFailures; i++ {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"password":"wrong"}`))
		req.RemoteAddr = "203.0.113.7:5555"
		handleAuthLogin(rec, req)
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("attempt %d status=%d, want 401", i+1, rec.Code)
		}
	}
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"password":"wrong"}`))
	req.RemoteAddr = "203.0.113.7:5555"
	handleAuthLogin(rec, req)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("6th attempt status=%d, want 429", rec.Code)
	}
}

// A8: mutating request with a disallowed Origin is rejected (403).
func TestAuthOriginCheckOnMutating(t *testing.T) {
	resetAuthTestState(t)
	authEnabled = true
	obOperatorPassword = "s3cret"
	obAllowedOrigin = "https://ob.example.com"
	h := protectedMux()

	req := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"password":"s3cret"}`))
	req.Header.Set("Origin", "https://evil.example.com")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("bad-origin status=%d, want 403", rec.Code)
	}

	// Allowed origin passes the origin gate (login then succeeds).
	req2 := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"password":"s3cret"}`))
	req2.Header.Set("Origin", "https://ob.example.com")
	rec2 := httptest.NewRecorder()
	h.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusOK {
		t.Fatalf("good-origin status=%d, want 200", rec2.Code)
	}
}

// A9: public mode without a password refuses to start (fail-closed).
func TestAuthFailClosedWithoutSecret(t *testing.T) {
	resetAuthTestState(t)
	t.Setenv("OB_BIND_PUBLIC", "1")
	t.Setenv("OB_OPERATOR_PASSWORD", "")
	if err := initAuthConfig(); err == nil {
		t.Fatal("expected initAuthConfig to fail when public mode has no password")
	}

	// With a password, public mode starts and enables auth.
	t.Setenv("OB_OPERATOR_PASSWORD", "s3cret")
	if err := initAuthConfig(); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !authEnabled {
		t.Fatal("auth should be enabled when password is set")
	}
}

// Auth ***REMOVED***d (no password, local) → middleware is fully open.
func TestAuthDisabledIsOpen(t *testing.T) {
	resetAuthTestState(t)
	authEnabled = false
	rec := httptest.NewRecorder()
	protectedMux().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/chat/messages", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d, want 200 when auth ***REMOVED***d", rec.Code)
	}
}
