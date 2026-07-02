// src/transport/tauri.js — Tauri implementation of the Transport interface
//
// Wraps @tauri-apps/api/core invoke() and @tauri-apps/api/event listen().
// This is the "full" transport: every method works, including testSshConnection
// (raw TCP via the Rust command) and config persistence via app_config_dir.
//
// All UI modules consume the returned `transport` object — they do not
// import @tauri-apps/* directly. This file is the only place those
// imports live.

import { invoke } from "@tauri-apps/api/core";
import { listen as tauriListen } from "@tauri-apps/api/event";

const OB_LOCAL_ORIGIN = "http://***REMOVED***:19800";

function normalizeAgentsPayload(data) {
  if (Array.isArray(data)) return data;
  const agents = data?.agents;
  if (Array.isArray(agents)) return agents;
  if (agents && typeof agents === "object") return Object.values(agents);
  return [];
}

async function obFetchJSON(path, options = {}) {
  const resp = await fetch(`${OB_LOCAL_ORIGIN}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.headers || {}),
    },
  });
  if (!resp.ok) throw new Error(`OB HTTP ${resp.status}`);
  return await resp.json().catch(() => null);
}

/**
 * @returns {import("./index.js").Transport}
 */
export function createTauriTransport() {
  return {
    kind: "tauri",

    // ── Gateway / chat ─────────────────────────────────
    async gatewaySend({ from, target_agent_id, text, conv_id }) {
      try {
        return await obFetchJSON("/api/chat/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ from, target_agent_id, text, conv_id }),
        });
      } catch (e) {
        console.warn("[transport:tauri] OB gatewaySend fallback to invoke:", e);
      }
      try {
        return await invoke("send_gateway_chat", {
          from, target_agent_id, text, conv_id,
        });
      } catch (e) {
        console.warn("[transport:tauri] gatewaySend failed:", e);
        return null;
      }
    },

    async fetchChatMessages({ since } = {}) {
      try {
        const qs = since ? `?since=${encodeURIComponent(String(since))}` : "";
        const data = await obFetchJSON(`/api/chat/messages${qs}`);
        return { messages: Array.isArray(data?.messages) ? data.messages : [] };
      } catch (e) {
        console.warn("[transport:tauri] fetchChatMessages failed:", e);
        return { messages: [] };
      }
    },

    async chatStreamListen(onEvent) {
      if (typeof EventSource === "undefined") return () => {};
      let es = null;
      try {
        es = new EventSource(`${OB_LOCAL_ORIGIN}/api/chat/stream`);
      } catch (e) {
        console.warn("[transport:tauri] chatStreamListen failed:", e);
        return () => {};
      }
      es.onmessage = (event) => {
        try {
          const envelope = JSON.parse(event.data);
          if (envelope?.kind) onEvent(envelope);
        } catch {}
      };
      es.onerror = (event) => {
        console.warn("[transport:tauri] chat stream error", event);
      };
      return () => {
        try { es.close(); } catch {}
      };
    },

    async gatewayReplay({ since_event_id }) {
      try {
        return await invoke("replay_gateway_chat_events", { since_event_id });
      } catch (e) {
        console.warn("[transport:tauri] gatewayReplay failed:", e);
        return { events: [] };
      }
    },

    async gatewayListen(onEvent) {
      // Ensure the Rust WS listener is running (idempotent in Rust).
      try {
        await invoke("listen_gateway_ws", { token: "" });
      } catch (e) {
        console.warn("[transport:tauri] listen_gateway_ws failed:", e);
        return () => {};
      }
      const unlisten = await tauriListen("chat-message", (tauriEvent) => {
        onEvent(tauriEvent.payload || tauriEvent);
      });
      return unlisten;
    },

    async gatewayStatusListen(onStatus) {
      let stopped = false;
      const pushSnapshot = async () => {
        if (stopped) return;
        try {
          const lamp = await obFetchJSON("/api/system/lamp");
          onStatus({ state: lamp?.gateway_connected ? "ready" : "disconnected", source: "ob_lamp" });
        } catch {
          onStatus({ state: "disconnected", source: "ob_lamp" });
        }
      };
      await pushSnapshot();
      const timer = setInterval(pushSnapshot, 5000);
      return () => { stopped = true; clearInterval(timer); };
    },

    // ── Orchestrator ────────────────────────────────────
    async fetchAgents() {
      try {
        const data = await obFetchJSON("/api/agents");
        return { agents: normalizeAgentsPayload(data) };
      } catch (e) {
        console.warn("[transport:tauri] OB fetchAgents fallback to invoke:", e);
      }
      try {
        return await invoke("fetch_orchestrator_data");
      } catch (e) {
        console.warn("[transport:tauri] fetchAgents failed:", e);
        return { agents: [] };
      }
    },

    async confirmGateTask({ task_id, step_id, confirmed_by } = {}) {
      if (!task_id) throw new Error("task_id is required");
      const config = await obFetchJSON("/api/config");
      const orchestratorURL = String(config?.orchestrator_url || "").replace(/\/$/, "");
      if (!orchestratorURL) throw new Error("orchestrator_url is not configured");
      const resp = await fetch(`${orchestratorURL}/tasks/${encodeURIComponent(task_id)}/confirm`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
          step_id: step_id || "",
          confirmed_by: confirmed_by || "omima-cockpit",
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok) throw new Error(data?.error || `confirm failed: HTTP ${resp.status}`);
      return data;
    },

    async fetchSystemLamp() {
      try {
        return await obFetchJSON("/api/system/lamp");
      } catch (e) {
        console.warn("[transport:tauri] fetchSystemLamp failed:", e);
        return null;
      }
    },

    // ── Config ──────────────────────────────────────────
    async checkConfig() {
      try {
        return await invoke("check_config_exists");
      } catch (e) {
        console.warn("[transport:tauri] checkConfig failed:", e);
        return false;
      }
    },

    async loadConfig() {
      try {
        return await invoke("load_config");
      } catch (e) {
        console.warn("[transport:tauri] loadConfig failed:", e);
        return null;
      }
    },

    async saveConfig(config) {
      try {
        await invoke("save_config", { config });
      } catch (e) {
        console.warn("[transport:tauri] saveConfig failed:", e);
      }
    },

    async setOrchestratorUrl(url) {
      try {
        await invoke("set_orchestrator_url", { url });
      } catch (e) {
        console.warn("[transport:tauri] setOrchestratorUrl failed:", e);
      }
    },

    async loginGateway({ username, password }) {
      // Caller is responsible for retry/backoff; we surface the error.
      return await invoke("login_gateway", { username, password });
    },

    // ── SSH (Tauri-only) ───────────────────────────────
    async testSshConnection({ hostname, port }) {
      try {
        return await invoke("test_ssh_connection", { hostname, port });
      } catch (e) {
        return "error: " + String(e);
      }
    },
  };
}
