// src/transport/http.js — HTTP / WebSocket / IndexedDB implementation of Transport
//
// Used in browser / PWA mode (no Tauri runtime). Mirrors the chat.js
// dev-fallback that lived there before Phase 1, but centralizes the
// shape: every method has the same return contract as tauriTransport.
//
// Endpoints:
//   - Gateway WebSocket:   ws(s)://<host>/ws
//   - Gateway HTTP /chat:  http(s)://<host>/chat
//   - Orchestrator:        http(s)://<host>/api/agents, /api/tasks/stats
//
// Host defaults: in Vite dev, /api/* is proxied to localhost:8000/8001
// (see vite.config.ts). In a PWA build, the host is the same origin
// (the deployment front is expected to reverse-proxy /api and /ws).

import { idbGet, idbPut, idbHas } from "./indexeddb.js";

function deriveOrigin() {
  if (typeof window === "undefined") return { http: "", ws: "" };
  const loc = window.location;
  const proto = loc.protocol === "https:" ? "https:" : "http:";
  const wsProto = loc.protocol === "https:" ? "wss:" : "ws:";
  if (loc.protocol === "http:") {
    // PWA on plain http: many browsers will block wss:// WS upgrades
    // and refuse to install the service worker. Log once; the iOS
    // degradation hint (Phase 2.5) surfaces this to the user.
    console.warn(
      "[transport:http] page is http:// — PWA install + wss:// WS " +
      "require https://. Deploy behind an HTTPS reverse proxy."
    );
  }
  return {
    http: `${proto}//${loc.host}`,
    ws: `${wsProto}//${loc.host}`,
  };
}

const ORIGIN = deriveOrigin();
const OB_DEV_ORIGIN = "http://***REMOVED***:19800";

let _onAuthExpired = null;

/**
 * Set a callback invoked when any OB HTTP request receives 401.
 * The transport layer does NOT redirect or show UI — it only fires
 * this callback so the app shell can react (e.g. show login page).
 */
function _setOnAuthExpired(fn) {
  _onAuthExpired = fn;
}

function _fireAuthExpired() {
  if (typeof _onAuthExpired === "function") {
    try { _onAuthExpired(); } catch {}
  }
}

/**
 * @returns {import("./index.js").Transport}
 */
export function createHttpTransport() {
  function normalizeAgentsPayload(data) {
  if (Array.isArray(data)) return data;
  const agents = data?.agents;
  if (Array.isArray(agents)) return agents;
  if (agents && typeof agents === "object") return Object.values(agents);
  return [];
}

let _storedToken = null;
  let _storedAppId = null;
  try {
    const stored = localStorage.getItem("OMIMA_CLIENT_APP_ID");
    if (stored) {
      const id = JSON.parse(stored);
      _storedAppId = id.app_id || null;
      _storedToken = id.token || null;
    }
  } catch {}

  function _gwURL(path) {
    return `${ORIGIN.http}${path}`;
  }
  function _obURL(path) {
    if (ORIGIN.http && !/localhost:1420$|127\.0\.0\.1:1420$/.test(ORIGIN.http)) {
      return `${ORIGIN.http}${path}`;
    }
    return `${OB_DEV_ORIGIN}${path}`;
  }
  function _orcURL(path) {
    return _obURL(`/api/orchestrator${path}`);
  }
  function _wsURL() {
    const params = new URLSearchParams();
    if (_storedAppId) params.set("app_id", _storedAppId);
    if (_storedToken) params.set("token", _storedToken);
    const qs = params.toString();
    return `${ORIGIN.ws}/ws${qs ? "?" + qs : ""}`;
  }

  return {
    kind: "http",

    // ── Gateway / chat ─────────────────────────────────
    async gatewaySend({ from, target_agent_id, text, conv_id }) {
      try {
        const resp = await fetch(_obURL("/api/chat/send"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            from, target_agent_id, text, conv_id,
          }),
        });
        if (resp.status === 401) _fireAuthExpired();
        if (!resp.ok) return null;
        return await resp.json().catch(() => null);
      } catch (e) {
        console.warn("[transport:http] gatewaySend failed:", e);
        return null;
      }
    },

    async gatewayReplay({ since_event_id }) {
      try {
        const url = `${_gwURL("/events/replay")}?event_key=chat&since_event_id=${encodeURIComponent(since_event_id || "")}`;
        const resp = await fetch(url, { headers: { Accept: "application/json" } });
        if (!resp.ok) return { events: [] };
        const data = await resp.json().catch(() => ({ events: [] }));
        return { events: data.events || [] };
      } catch (e) {
        console.warn("[transport:http] gatewayReplay failed:", e);
        return { events: [] };
      }
    },

    async fetchChatMessages({ since } = {}) {
      try {
        const qs = since ? `?since=${encodeURIComponent(String(since))}` : "";
        const resp = await fetch(_obURL(`/api/chat/messages${qs}`), { headers: { Accept: "application/json" }, credentials: "include" });
        if (resp.status === 401) _fireAuthExpired();
        if (!resp.ok) return { messages: [] };
        const data = await resp.json().catch(() => ({ messages: [] }));
        return { messages: Array.isArray(data.messages) ? data.messages : [] };
      } catch (e) {
        console.warn("[transport:http] fetchChatMessages failed:", e);
        return { messages: [] };
      }
    },

    async chatStreamListen(onEvent) {
      if (typeof EventSource === "undefined") return () => {};
      let es = null;
      try {
        es = new EventSource(_obURL("/api/chat/stream"), { withCredentials: true });
      } catch (e) {
        console.warn("[transport:http] chatStreamListen failed:", e);
        return () => {};
      }
      es.onmessage = (event) => {
        try {
          const envelope = JSON.parse(event.data);
          if (envelope?.kind) onEvent(envelope);
        } catch {}
      };
      es.onerror = (event) => {
        console.warn("[transport:http] chat stream error", event);
      };
      return () => {
        try { es.close(); } catch {}
      };
    },

    async gatewayListen(onEvent) {
      // Browser-side WebSocket. Auto-reconnect on close (mirrors the
      // chat.js dev fallback that lived here before Phase 1).
      let stopped = false;
      let ws = null;
      let retryDelay = 1000;

      const connect = () => {
        if (stopped) return;
        try {
          ws = new WebSocket(_wsURL());
        } catch (e) {
          console.warn("[transport:http] WS construct failed:", e);
          scheduleReconnect();
          return;
        }
        ws.onopen = () => {
          retryDelay = 1000;
        };
        ws.onerror = (e) => {
          console.warn("[transport:http] WS error", e);
        };
        ws.onclose = () => {
          if (!stopped) scheduleReconnect();
        };
        ws.onmessage = (e) => {
          let evt;
          try { evt = JSON.parse(e.data); } catch { return; }
          if (evt && evt.type === "chat") onEvent(evt);
        };
      };

      const scheduleReconnect = () => {
        setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 30000);
      };

      connect();

      return () => {
        stopped = true;
        if (ws) {
          try { ws.close(); } catch {}
        }
      };
    },

    async gatewayStatusListen(onStatus) {
      // PWA mode cannot introspect the underlying WS state cheaply; we
      // emit a synthetic "ready" after the WS opens (via gatewayListen)
      // and "disconnected" on close. For richer state the UI should
      // use gatewayListen + its own status derivation. We emit a single
      // snapshot to keep the API surface uniform.
      onStatus({ state: "ready" });
      return () => {};
    },

    // ── Orchestrator ────────────────────────────────────
    async fetchAgents() {
      try {
        const [agentsResp, statsResp] = await Promise.all([
          fetch(_obURL("/api/agents"), { headers: { Accept: "application/json" }, credentials: "include" }).catch(() => null),
          fetch(_orcURL("/tasks/stats"), { headers: { Accept: "application/json" }, credentials: "include" }).catch(() => null),
        ]);
        if (agentsResp && agentsResp.status === 401) _fireAuthExpired();
        if (statsResp && statsResp.status === 401) _fireAuthExpired();
        const agents = agentsResp && agentsResp.ok
          ? await agentsResp.json().then(normalizeAgentsPayload)
          : [];
        const task_stats = statsResp && statsResp.ok
          ? await statsResp.json().catch(() => ({}))
          : {};
        return { agents, task_stats };
      } catch (e) {
        console.warn("[transport:http] fetchAgents failed:", e);
        return { agents: [] };
      }
    },

    async confirmGateTask({ task_id, step_id, confirmed_by } = {}) {
      if (!task_id) throw new Error("task_id is required");
      const resp = await fetch(_orcURL(`/tasks/${encodeURIComponent(task_id)}/confirm`), {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          step_id: step_id || "",
          confirmed_by: confirmed_by || "omima-cockpit",
        }),
      });
      if (resp.status === 401) _fireAuthExpired();
      const data = await resp.json().catch(() => null);
      if (!resp.ok) throw new Error(data?.error || `confirm failed: HTTP ${resp.status}`);
      return data;
    },

    // ── Config (IndexedDB, with localStorage fallback) ──
    async fetchSystemLamp() {
      try {
        const resp = await fetch(_obURL("/api/system/lamp"), { headers: { Accept: "application/json" }, credentials: "include" });
        if (resp.status === 401) _fireAuthExpired();
        if (!resp.ok) return null;
        return await resp.json().catch(() => null);
      } catch (e) {
        console.warn("[transport:http] fetchSystemLamp failed:", e);
        return null;
      }
    },

    async checkConfig() {
      return await idbHas();
    },

    async loadConfig() {
      return await idbGet();
    },

    async saveConfig(config) {
      await idbPut(config);
    },

    async setOrchestratorUrl(url) {
      // The PWA serves from a fixed origin; orchestrator URL is part of
      // the persisted config. We rewrite the config in place and persist.
      const cur = (await idbGet()) || { local: {}, remote: {}, ai: {}, scenarios: [] };
      cur.ai = cur.ai || {};
      cur.ai.remote = cur.ai.remote || {};
      cur.ai.remote.orchestrator_url = url;
      await idbPut(cur);
    },

    async loginGateway({ username, password }) {
      const resp = await fetch(_gwURL("/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, name: "omima-cockpit-pwa", agent_id: "omima-cockpit-pwa" }),
      });
      if (!resp.ok) throw new Error(`login HTTP ${resp.status}`);
      const data = await resp.json().catch(() => ({}));
      const token = data.token;
      const appId = data.app_id || "omima-cockpit-pwa";
      if (token) {
        _storedToken = token;
        _storedAppId = appId;
        try { localStorage.setItem("OMIMA_CLIENT_APP_ID", JSON.stringify({ app_id: appId, token })); } catch {}
      }
      return token || "";
    },

    // ── SSH (Tauri-only capability; PWA has no raw TCP) ──
    async testSshConnection({ hostname, port }) {
      // Per v0.2 §3 D4 capability matrix: PWA cannot do raw TCP probes.
      // Surface the limitation as a stable, parseable string.
      return `unreachable: pwa-no-raw-tcp (${hostname}:${port})`;
    },

    // ── Auth ─────────────────────────────────────────
    setOnAuthExpired(fn) {
      _setOnAuthExpired(fn);
    },

    /**
     * Login to the OB backend with operator password.
     * Calls POST /api/auth/login through _obURL so URL resolution
     * is consistent with all other OB requests (dev origin fallback, etc.).
     * Returns { ok: true } on success, { error: string, status: number } on failure.
     */
    async login(password) {
      try {
        const resp = await fetch(_obURL("/api/auth/login"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ password }),
        });
        if (resp.status === 200) return { ok: true };
        const data = await resp.json().catch(() => ({}));
        return { ok: false, error: data.error || `server error`, status: resp.status };
      } catch {
        return { ok: false, error: "network error", status: 0 };
      }
    },

    /**
     * Probe whether the OB backend requires authentication.
     * Hits a gated endpoint with credentials:include; returns
     * { needsAuth: true } on 401, { needsAuth: false } otherwise.
     */
    async probeAuth() {
      try {
        const resp = await fetch(_obURL("/api/system/lamp"), {
          headers: { Accept: "application/json" },
          credentials: "include",
        });
        if (resp.status === 401) return { needsAuth: true };
        return { needsAuth: false };
      } catch {
        return { needsAuth: false };
      }
    },
  };
}
