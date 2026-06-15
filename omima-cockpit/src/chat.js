import { invoke } from "@tauri-apps/api/core";
import { listen as tauriListen } from "@tauri-apps/api/event";

/* eslint-***REMOVED*** no-undef */
const _GW_BASE = __GW_BASE__;

/**
 * Chat — Agent 互动对话面板（飞书 IM 级对话体验）
 * 对话走 Gateway 事件流，不经任务表。
 *
 * 协议：
 *   发送：POST /api/gateway/chat  { from, target_agent_id, text, conv_id }
 *   接收：Gateway WS 推 type:"chat"  { from, from_agent_id, text, conv_id, ts }
 */

// ═══════════════════════════════════════════════════════════
// Gateway receive — Rust WS (production) / browser WS (dev)
// ═══════════════════════════════════════════════════════════
let _gatewayWS = null;     // browser WS fallback (dev only)
let _gatewayToken = null;
let _clientAppID = null;
let _tauriReceiveReady = false;   // true once Rust WS + tauriListen are wired
let _browserReceiveReady = false;
const _chatListeners = new Map(); // convId → callback(event)
const _pendingChatEvents = new Map(); // convId -> events that arrived before UI was ready

function gwLog(msg) { try { invoke("gw_log", { msg: String(msg) }); } catch {} }

function rememberChatEvent(evt) {
  if (!evt || !evt.event_id) return;
  try {
    localStorage.setItem("OMIMA_CHAT_LAST_EVENT_ID", String(evt.event_id));
  } catch {}
}

function sendGatewayAck(evt) {
  if (!_gatewayWS || _gatewayWS.readyState !== WebSocket.OPEN || !evt?.event_id) return;
  try {
    _gatewayWS.send(JSON.stringify({
      type: "event:ack",
      event_key: "chat",
      event_id: evt.event_id,
      status: "ack",
      ts: new Date().toISOString(),
    }));
  } catch (e) {
    console.warn("[GW-dev] ack failed", e);
  }
}

function sendClientReady(evt) {
  if (!_gatewayWS || _gatewayWS.readyState !== WebSocket.OPEN || !evt?.connection_id) return;
  try {
    _gatewayWS.send(JSON.stringify({
      type: "client.ready",
      connection_id: evt.connection_id,
      ts: new Date().toISOString(),
    }));
    _browserReceiveReady = true;
    replayMissedChatEvents({ useRustReplay: false });
  } catch (e) {
    console.warn("[GW-dev] client.ready failed", e);
  }
}

function isGatewayDeliveryAccepted(result) {
  if (!result) return true; // legacy Gateway / older Tauri command
  const accepted = result.accepted === true || result.status === "accepted" || result.status === "sent";
  if (!accepted) return false;
  if (typeof result.delivered_to_connections === "number") {
    return result.delivered_to_connections > 0;
  }
  if (result.target_connected === false) return false;
  return true;
}

function routeChatEvent(evt) {
  rememberChatEvent(evt);
  sendGatewayAck(evt);
  const convId = evt.conv_id || "";
  gwLog(`routeChatEvent conv=${convId} hasListener=${_chatListeners.has(convId)} keys=[${[..._chatListeners.keys()].join(",")}]`);
  if (convId && _chatListeners.has(convId)) {
    _chatListeners.get(convId)(evt);
    return;
  }
  if (convId) {
    const pending = _pendingChatEvents.get(convId) || [];
    pending.push(evt);
    _pendingChatEvents.set(convId, pending);
    gwLog(`queued event without active listener conv=${convId}`);
    console.warn("[CHAT] queued event without active listener", { convId, from: evt.from_agent_id || evt.from });
  } else {
    gwLog("dropped event without conv_id");
    console.warn("[CHAT] dropped event without conv_id", evt);
  }
}

let _chatReplayInFlight = false;

async function replayMissedChatEvents({ useRustReplay = false } = {}) {
  if (_chatReplayInFlight) return;
  let sinceEventId = "";
  try {
    sinceEventId = localStorage.getItem("OMIMA_CHAT_LAST_EVENT_ID") || "";
  } catch {}
  if (!sinceEventId) return;

  _chatReplayInFlight = true;
  try {
    let result;
    if (useRustReplay) {
      result = await invoke("replay_gateway_chat_events", { since_event_id: sinceEventId });
    } else {
      const qs = new URLSearchParams({ event_key: "chat", since_event_id: sinceEventId });
      const resp = await fetch(`${_GW_BASE}/events/replay?${qs.toString()}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      result = await resp.json();
    }
    const events = Array.isArray(result?.events) ? result.events : [];
    for (const evt of events) {
      if ((evt?.type || "") === "chat") routeChatEvent(evt);
    }
    if (events.length) gwLog(`replayed chat events count=${events.length} since=${sinceEventId}`);
  } catch (e) {
    gwLog(`chat replay failed since=${sinceEventId} err=${e}`);
    console.warn("[CHAT] replay failed", e);
  } finally {
    _chatReplayInFlight = false;
  }
}

function flushPendingChatEvents(convId) {
  const pending = _pendingChatEvents.get(convId);
  if (!pending || pending.length === 0) return;
  _pendingChatEvents.delete(convId);
  for (const evt of pending) {
    routeChatEvent(evt);
  }
}

async function ensureChatReceive() {
  if (_tauriReceiveReady) return true;

  // ── Try Tauri Rust WS (bypasses WebView2 mixed-content policy) ──
  try {
    await invoke("listen_gateway_ws", { token: _gatewayToken || "" });
    await tauriListen("chat-message", (tauriEvent) => {
      gwLog("tauriListen chat-message FIRED");
      routeChatEvent(tauriEvent.payload || tauriEvent);
    });
    _tauriReceiveReady = true;
    gwLog("ensureChatReceive: Rust WS path active (listener registered)");
    console.log("[GW-Rust] WS listener active");
    return true;
  } catch (e) {
    gwLog(`ensureChatReceive: Rust path THREW ${e} → browser fallback`);
    console.warn("[GW] Tauri WS unavailable, falling back to browser WS:", e);
  }

  // ── Dev fallback: browser WebSocket ──
  if (_gatewayWS && _gatewayWS.readyState === WebSocket.OPEN) return true;

  try {
    const stored = localStorage.getItem("OMIMA_CLIENT_APP_ID");
    if (stored) {
      const id = JSON.parse(stored);
      _clientAppID = id.app_id;
      _gatewayToken = id.token || null;
    } else {
      _clientAppID = "omima-cockpit";
    }
  } catch {
    _clientAppID = "omima-cockpit";
  }

  const params = new URLSearchParams();
  if (_clientAppID) params.set("app_id", _clientAppID);
  if (_gatewayToken) params.set("token", _gatewayToken);
  const qs = params.toString();
  const wsURL = `ws://111.228.42.18:8001/ws${qs ? '?' + qs : ''}`;
  const ws = new WebSocket(wsURL);
  _gatewayWS = ws;

  ws.onopen = () => console.log("[GW-dev] WS connected");
  ws.onclose = () => { _gatewayWS = null; _browserReceiveReady = false; setTimeout(ensureChatReceive, 3000); };
  ws.onerror = (e) => console.warn("[GW-dev] WS error", e);
  ws.onmessage = (e) => {
    let evt;
    try { evt = JSON.parse(e.data); } catch { return; }
    if ((evt.type || "") === "server:welcome") sendClientReady(evt);
    if ((evt.type || "") === "chat") routeChatEvent(evt);
  };

  return new Promise((resolve) => {
    ws.onopen = async () => {
      console.log("[GW-dev] WS connected");
      resolve(true);
    };
    ws.onerror = () => resolve(false);
  });
}
// Eagerly open the Gateway receive WS. Call ONCE at app boot, AFTER login_gateway,
// so the WS is connected before any message is sent. Otherwise an agent's near-instant
// reply is broadcast (BroadcastToAllClients — fire-and-forget, no buffering) before OB's
// WS finishes connecting, and the reply is lost forever. This is the UAS persistent-receive
// model. Safe to call before login too: ws_chat_listener (Rust) re-reads the
// auth token on every reconnect, so it self-heals within the 3s retry window.
export async function initGatewayReceive() {
  await ensureWsStatusListener();
  return ensureChatReceive();
}

async function waitForGatewayReceiveConnected(timeoutMs = 3000) {
  if (_browserReceiveReady) return true;
  if (_wsStatus.state === "ready") return true;

  const started = await ensureChatReceive();
  if (!started) return false;

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (_browserReceiveReady) return true;
    if (_wsStatus.state === "ready") return true;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return false;
}

// ── WS connection-status indicator ──────────────────────────────
// Rust emits "gw-ws-status" {state, has_token, err} on every connect attempt.
// We surface it in the chat header so the user (and we) can see the live WS state
// instead of guessing whether a missing reply means "not connected" or "lost".
let _wsStatus = { state: "init" };
let _wsStatusListenerSet = false;
function renderWsStatus() {
  const el = document.getElementById("ch-ws-status");
  if (!el) return;
  const s = _wsStatus.state;
  let cls = "", label = "连接中";
  if (s === "ready")         { cls = "connected";    label = "在线"; }
  else if (s === "connected"){ cls = "connecting";   label = "握手中"; }
  else if (s === "error")    { cls = "error";        label = _wsStatus.has_token ? "连接失败" : "未登录"; }
  else if (s === "disconnected"){ cls = "disconnected"; label = "重连中"; }
  else if (s === "connecting"){ cls = "connecting";  label = _wsStatus.has_token ? "连接中" : "连接中"; }
  el.className = "ch-ws-pill" + (cls ? " " + cls : "");
  const labelEl = el.querySelector(".ws-label");
  if (labelEl) labelEl.textContent = label;
  el.title = _wsStatus.err || "";
}
async function ensureWsStatusListener() {
  if (_wsStatusListenerSet) return;
  _wsStatusListenerSet = true;
  try {
    await tauriListen("gw-ws-status", (e) => {
      _wsStatus = e.payload || e || {};
      renderWsStatus();
      if (_wsStatus.state === "ready") {
        replayMissedChatEvents({ useRustReplay: true });
      }
    });
  } catch { /* dev mode */ }
}

// ═══════════════════════════════════════════════════════════
// Lightweight Markdown renderer (no external deps)
// ═══════════════════════════════════════════════════════════
function renderMarkdown(text) {
  if (!text) return "";
  let html = escHtml(text);

  // Code blocks (```lang\n...\n```)
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const highlighted = highlightCode(code.trim(), lang || "");
    return `<pre class="md-code-block"><code class="md-code${lang ? ' lang-' + escHtml(lang) : ''}">${highlighted}</code></pre>`;
  });

  // Inline code (`...`)
  html = html.replace(/`([^`]+)`/g, '<code class="md-inline-code">$1</code>');

  // Bold / italic
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

  // Links [text](url)
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener" class="md-link">$1</a>');

  // Headers (### / ## / #)
  html = html.replace(/^### (.+)$/gm, '<h4 class="md-h4">$1</h4>');
  html = html.replace(/^## (.+)$/gm, '<h3 class="md-h3">$1</h3>');
  html = html.replace(/^# (.+)$/gm, '<h2 class="md-h2">$1</h2>');

  // Unordered lists
  html = html.replace(/^[*-] (.+)$/gm, '<li class="md-li">$1</li>');
  html = html.replace(/((?:<li class="md-li">.*<\/li>\n?)+)/g, '<ul class="md-ul">$1</ul>');

  // Blockquotes
  html = html.replace(/^&gt; (.+)$/gm, '<blockquote class="md-blockquote">$1</blockquote>');

  // Horizontal rules
  html = html.replace(/^(---|\*\*\*)$/gm, '<hr class="md-hr">');

  // Line breaks → <br>
  html = html.replace(/\n/g, '<br>');

  return html;
}

/** Minimal syntax highlight for code blocks */
function highlightCode(code, lang) {
  let h = code; // code is already HTML-escaped by renderMarkdown's outer escHtml()

  // Common patterns across languages
  // Strings (single/double quoted + backtick)
  h = h.replace(/(&quot;(?:[^&]|&(?!quot;))*&quot;)/g, '<span class="syn-string">$1</span>');
  h = h.replace(/(&#39;(?:[^&]|&(?!#39;))*&#39;)/g, '<span class="syn-string">$1</span>');
  h = h.replace(/(`[^`]*`)/g, '<span class="syn-string">$1</span>');

  // Comments
  if (lang === 'python' || lang === 'py' || lang === 'sh' || lang === 'bash' || lang === 'yaml' || lang === 'yml') {
    h = h.replace(/(#.*)/g, '<span class="syn-comment">$1</span>');
  } else {
    h = h.replace(/(\/\/.*)/g, '<span class="syn-comment">$1</span>');
    h = h.replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="syn-comment">$1</span>');
  }

  // Keywords
  const kw = '\\b(?:function|const|let|var|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|this|async|await|try|catch|throw|import|export|default|from|true|false|null|undefined|def|class|import|from|return|if|elif|else|for|while|in|is|not|and|or|True|False|None|with|as|yield|raise|except|finally|pass|print|echo|exit|source|export|local)\\b';
  h = h.replace(new RegExp(kw, 'g'), '<span class="syn-keyword">$&</span>');

  // Numbers
  h = h.replace(/\b(\d+\.?\d*)\b/g, '<span class="syn-number">$1</span>');

  return h;
}

function escHtml(s) {
  if (!s) return "";
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Curated palette — harmonious on dark backgrounds (same set as entry.js)
const _PALETTE = ['#4cc9d8','#a78bfa','#34d399','#fbbf24','#f87171','#60a5fa'];
function _paletteColor(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = str.charCodeAt(i) + ((h << 5) - h);
  return _PALETTE[Math.abs(h) % _PALETTE.length];
}
function stringToColor(str) { return _paletteColor(str); }
function avatarColor(name) { return _paletteColor(name); }

/** Format a timestamp like "14:32" */
function fmtTime(ts) {
  if (!ts) return new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  const d = new Date(ts);
  if (isNaN(d.getTime())) return new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}

// ═══════════════════════════════════════════════════════════
// Chat panel
// ═══════════════════════════════════════════════════════════
export function startChat(container, agentsMap) {
  let chatHistory = [];
  let activeConvId = null;
  let isUserScrolledUp = false;        // true when user scrolled up to read history
  let pendingNewMsgCount = 0;          // new messages arrived while user is scrolled up
  let selectedAgent = null;
  let lastAgentMsgConvId = null;       // track consecutive grouping

  const html = `
<style>
.chat-shell{height:100%;display:flex;flex-direction:column;background:radial-gradient(circle at 55% 18%,rgba(111,91,215,.16),transparent 36%),linear-gradient(180deg,#080817 0%,#070713 58%,#06050d 100%);color:#f0f1f6}
.chat-topbar{height:52px;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:0 16px;border-bottom:1px solid rgba(196,199,211,.10);background:rgba(10,10,24,.62);flex-shrink:0}
.chat-peer{display:flex;align-items:center;gap:10px;min-width:0}.chat-peer-avatar{width:34px;height:34px;border-radius:10px;display:none;align-items:center;justify-content:center;color:white;font-weight:750;font-size:12px;flex-shrink:0;box-shadow:inset 0 1px 0 rgba(255,255,255,.10)}.chat-peer-title{font-size:14px;font-weight:700;color:#f0f1f6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.chat-peer-meta{margin-top:2px;font:600 11px var(--font-mono);color:#696b78}
.chat-top-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}.ch-ws-pill{height:24px;display:inline-flex;align-items:center;gap:6px;padding:0 9px;border-radius:999px;border:1px solid rgba(196,199,211,.13);background:rgba(12,12,24,.56);color:#a4a5b2;font:700 11px var(--font-mono)}.ch-ws-pill .ws-dot{width:6px;height:6px;border-radius:999px;background:#696b78}.ch-ws-pill.connected{border-color:rgba(100,212,198,.20);background:rgba(100,212,198,.06);color:#64d4c6}.ch-ws-pill.connected .ws-dot{background:#64d4c6}.ch-ws-pill.error{border-color:rgba(229,109,103,.22);background:rgba(229,109,103,.07);color:#e56d67}.ch-ws-pill.error .ws-dot{background:#e56d67}.ch-ws-pill.disconnected{border-color:rgba(210,170,98,.24);background:rgba(210,170,98,.07);color:#d2aa62}.ch-ws-pill.disconnected .ws-dot{background:#d2aa62}
.chat-close{width:28px;height:28px;border-radius:8px;border:1px solid rgba(196,199,211,.12);background:transparent;color:#696b78;cursor:pointer;font-size:15px;transition:all .12s}.chat-close:hover{color:#f0f1f6;border-color:rgba(196,199,211,.22);background:rgba(12,12,24,.55)}
.chat-scroll{flex:1;min-height:0;overflow-y:auto;padding:18px 16px}.chat-scroll::-webkit-scrollbar{width:4px}.chat-scroll::-webkit-scrollbar-thumb{background:rgba(196,199,211,.12);border-radius:2px}.chat-thread{max-width:860px;margin:0 auto;min-height:100%;display:flex;flex-direction:column}.chat-empty{margin:auto;color:#696b78;text-align:center;font-size:14px}.chat-empty-title{color:#a4a5b2;font-size:15px;font-weight:700;margin-bottom:6px}
@keyframes msg-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:translateY(0)}}.msg-in{animation:msg-in .16s ease-out}.ch-row{display:flex;gap:10px;margin-top:14px;align-items:flex-start}.ch-row.user{justify-content:flex-end}.ch-row.agent{justify-content:flex-start}.ch-row.compact{margin-top:5px}.ch-avatar{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:white;font-weight:750;font-size:10px;flex-shrink:0}.ch-message{max-width:min(660px,78%);display:flex;flex-direction:column}.ch-row.user .ch-message{align-items:flex-end}.ch-meta{display:flex;gap:7px;align-items:center;margin-bottom:4px;font:600 11px var(--font-mono);color:#696b78}.ch-row.user .ch-meta{flex-direction:row-reverse}.ch-name{color:#a4a5b2}.ch-bubble{border-radius:10px;padding:10px 12px;font-size:14px;line-height:1.65;word-break:break-word;border:1px solid transparent}.ch-row.user .ch-bubble{background:rgba(146,120,242,.13);border-color:rgba(146,120,242,.26);color:#f0f1f6;border-top-right-radius:3px}.ch-row.agent .ch-bubble{background:rgba(207,211,221,.050);border-color:rgba(207,211,221,.10);color:#d9dbe5;border-top-left-radius:3px}
.ch-typing-dots span{display:inline-block;width:5px;height:5px;border-radius:50%;background:#64d4c6;margin:0 2px;animation:type-dot 1.4s infinite}@keyframes type-dot{0%,60%,100%{opacity:.25;transform:scale(.8)}30%{opacity:1;transform:scale(1.15)}}.ch-typing-dots span:nth-child(2){animation-delay:.2s}.ch-typing-dots span:nth-child(3){animation-delay:.4s}
.ch-bubble .md-code-block{background:rgba(6,6,15,.70);border:1px solid rgba(196,199,211,.14);border-left:2px solid rgba(100,212,198,.24);border-radius:7px;padding:10px 12px;margin:8px 0;overflow-x:auto;font-family:var(--font-mono);font-size:12px;line-height:1.6;white-space:pre}.ch-bubble .md-inline-code{background:rgba(6,6,15,.60);border:1px solid rgba(196,199,211,.12);border-radius:4px;padding:1px 5px;font-family:var(--font-mono);font-size:12px;color:#d2aa62}.ch-bubble .md-link{color:#64d4c6;text-decoration:none}.ch-bubble .md-link:hover{text-decoration:underline}.ch-bubble .md-h2{font-size:14px;font-weight:750;color:#f0f1f6;margin:10px 0 4px}.ch-bubble .md-h3{font-size:13.5px;font-weight:700;margin:8px 0 3px}.ch-bubble .md-ul{margin:4px 0;padding-left:18px}.ch-bubble .md-li{margin:2px 0}.ch-bubble .md-blockquote{border-left:2px solid rgba(100,212,198,.24);padding:3px 10px;margin:6px 0;color:#a4a5b2}.ch-bubble strong{font-weight:750}.ch-bubble em{font-style:italic;opacity:.85}.syn-keyword{color:#9278f2}.syn-string{color:#79d69d}.syn-comment{opacity:.4;font-style:italic}.syn-number{color:#d2aa62}
.ch-msg-status{margin-top:4px;font:700 11px var(--font-mono)}.ch-msg-status.sending{color:#696b78}.ch-msg-status.delivered{color:#79d69d}.ch-msg-status.failed{color:#e56d67;cursor:pointer}.ch-retry-btn{text-decoration:underline;cursor:pointer;margin-left:6px}
#ch-new-msg-banner{display:none;max-width:860px;margin:0 auto 8px;padding:6px 14px;border-radius:999px;border:1px solid rgba(100,212,198,.18);background:rgba(100,212,198,.06);color:#64d4c6;text-align:center;font-size:12px;font-weight:700;cursor:pointer}#ch-new-msg-banner.visible{display:block}
.chat-input-wrap{flex-shrink:0;padding:10px 12px 12px;border-top:1px solid rgba(196,199,211,.10);background:rgba(8,8,19,.70)}.chat-input-inner{max-width:860px;margin:0 auto;display:flex;align-items:flex-end;gap:10px;border:1px solid rgba(146,120,242,.78);background:rgba(25,23,40,.94);border-radius:14px;padding:9px 10px 9px 14px;transition:border-color .15s;box-shadow:0 0 0 1px rgba(255,255,255,.035) inset,0 0 24px rgba(146,120,242,.14)}.chat-input-inner:focus-within{border-color:rgba(146,120,242,.95)}#ch-input{flex:1;min-height:24px;max-height:120px;background:transparent;border:0;outline:0;resize:none;color:#f1f1f6;font-size:14px;line-height:1.55;font-family:var(--font-sans)}#ch-input::placeholder{color:#a4a5b2}.chat-send{width:32px;height:32px;border-radius:8px;border:0;background:linear-gradient(180deg,#9e86f3,#735fc6);color:white;font-size:17px;font-weight:800;cursor:pointer;flex-shrink:0;transition:all .12s}.chat-send:hover{filter:brightness(1.08)}.chat-send:***REMOVED***d{opacity:.3;cursor:not-allowed}
@media(max-width:760px){.chat-topbar{padding:0 14px}.chat-scroll{padding:14px}.chat-input-wrap{padding:8px 14px 14px}.ch-message{max-width:86%}}
</style>

<div class="chat-shell">
  <header class="chat-topbar">
    <div class="chat-peer">
      <div id="ch-header-avatar" class="chat-peer-avatar"></div>
      <div class="min-w-0">
        <div class="chat-peer-title" id="ch-title">选择 Agent 开始对话</div>
        <div class="chat-peer-meta" id="ch-header-meta"></div>
      </div>
    </div>
    <div class="chat-top-actions">
      <span id="ch-ws-status" class="ch-ws-pill">
        <span class="ws-dot"></span>
        <span class="ws-label">连接中</span>
      </span>
      <button id="ch-close" class="chat-close" aria-label="关闭">×</button>
    </div>
  </header>

  <div class="chat-scroll" id="ch-messages">
    <div class="chat-thread" id="ch-thread">
      <div class="chat-empty">
        <div class="chat-empty-title">请选择一个 Agent</div>
        <div>进入对话后，消息会在这里显示。</div>
      </div>
    </div>
  </div>

  <div id="ch-new-msg-banner">有新消息</div>

  <div id="ch-input-area" class="chat-input-wrap" style="display:none">
    <div class="chat-input-inner">
      <textarea id="ch-input" rows="1" placeholder="发送消息"></textarea>
      <button id="ch-send" class="chat-send" aria-label="发送">↑</button>
    </div>
  </div>
</div>
`;

  container.innerHTML = html;

  // Wire the WS status indicator (listener is idempotent) and paint current state.
  ensureWsStatusListener();
  renderWsStatus();

  const scrollEl = document.getElementById("ch-messages");
  const messagesEl = document.getElementById("ch-thread");
  const inputEl = document.getElementById("ch-input");
  const sendBtn = document.getElementById("ch-send");
  const titleEl = document.getElementById("ch-title");
  const headerAvatarEl = document.getElementById("ch-header-avatar");
  const headerMetaEl = document.getElementById("ch-header-meta");
  const inputArea = document.getElementById("ch-input-area");
  const closeBtn = document.getElementById("ch-close");
  const newMsgBanner = document.getElementById("ch-new-msg-banner");

  // ═══════════════════════════════════════════════════
  // Scroll management
  // ═══════════════════════════════════════════════════
  function scrollToBottom(smooth) {
    if (smooth) {
      scrollEl.scrollTo({ top: scrollEl.scrollHeight, behavior: "smooth" });
    } else {
      scrollEl.scrollTop = scrollEl.scrollHeight;
    }
    isUserScrolledUp = false;
    pendingNewMsgCount = 0;
    hideNewMsgBanner();
  }

  function checkIfUserScrolledUp() {
    const threshold = 80; // px from bottom to consider "at bottom"
    isUserScrolledUp = (scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight) > threshold;
    if (!isUserScrolledUp) {
      pendingNewMsgCount = 0;
      hideNewMsgBanner();
    }
  }

  function showNewMsgBanner() {
    newMsgBanner.classList.add("visible");
    pendingNewMsgCount++;
    newMsgBanner.textContent = `${pendingNewMsgCount} 条新消息`;
  }

  function hideNewMsgBanner() {
    newMsgBanner.classList.remove("visible");
    pendingNewMsgCount = 0;
  }

  scrollEl.addEventListener("scroll", checkIfUserScrolledUp);

  newMsgBanner.addEventListener("click", () => scrollToBottom(true));

  // ═══════════════════════════════════════════════════
  // Auto-resize textarea
  // ═══════════════════════════════════════════════════
  inputEl.addEventListener("input", () => {
    inputEl.style.height = "auto";
    inputEl.style.height = Math.min(inputEl.scrollHeight, 120) + "px";
  });

  // ═══════════════════════════════════════════════════
  // Message builders
  // ═══════════════════════════════════════════════════
  function createMsgRow(role, name, text, time, opts = {}) {
    const isUser = role === "user";
    const displayName = name || (isUser ? "你" : "Agent");
    const initials = displayName.replace(/[^A-Za-z一-龥]/g, "").slice(0, 2).toUpperCase() || displayName.slice(0, 2);
    const color = avatarColor(displayName);

    const row = document.createElement("div");
    row.className = `ch-msg-row ch-row ${isUser ? "user" : "agent"} msg-in${opts.consecutive ? " compact" : ""}`;

    const avatarHtml = (!isUser && !opts.consecutive)
      ? `<div class="ch-avatar" style="background:${color}"><span>${escHtml(initials)}</span></div>`
      : "";

    const metaHtml = opts.consecutive ? "" : `
      <div class="ch-meta">
        <span class="ch-name">${escHtml(displayName)}</span>
        <time>${fmtTime(time)}</time>
      </div>`;

    const bubbleContent = isUser ? escHtml(text) : renderMarkdown(text);

    let footerHtml = "";
    if (isUser && opts.status) {
      const id = opts.msgId ? `id="status-${opts.msgId}"` : "";
      if (opts.status === "sending") {
        footerHtml = `<div><span ${id} class="ch-msg-status sending">发送中</span></div>`;
      } else if (opts.status === "delivered") {
        footerHtml = `<div><span ${id} class="ch-msg-status delivered">已送达</span></div>`;
      } else if (opts.status === "failed") {
        footerHtml = `<div><span ${id} class="ch-msg-status failed">发送失败<span class="ch-retry-btn" data-msg-id="${opts.msgId || ""}">重发</span></span></div>`;
      }
    }

    row.innerHTML = `${avatarHtml}<div class="ch-message">${metaHtml}<div class="ch-bubble">${bubbleContent}</div>${footerHtml}</div>`;

    if (opts.status === "failed" && opts.msgId) {
      row.querySelector(".ch-retry-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        retryMessage(opts.msgId, opts.rawText || text);
      });
    }

    return row;
  }
  function addUserBubble(text, opts = {}) {
    // opts: { msgId, status }
    chatHistory.push({ role: "user", text, time: Date.now(), _msgId: opts.msgId });
    clearEmpty();

    const row = createMsgRow("user", "你", text, Date.now(), {
      consecutive: false,
      status: opts.status || 'delivered',
      msgId: opts.msgId,
      rawText: text,
    });
    messagesEl.appendChild(row);

    if (!isUserScrolledUp) {
      scrollToBottom(false);
    } else {
      showNewMsgBanner();
    }
    return row;
  }

  function addAgentBubble(text, opts = {}) {
    // opts: { name, time, consecutive }
    const name = opts.name || selectedAgent?.name || "Agent";
    const time = opts.time || Date.now();

    // Determine if consecutive (same agent as last message)
    const isConsecutive = opts.consecutive !== undefined
      ? opts.consecutive
      : (lastAgentMsgConvId === activeConvId);

    chatHistory.push({ role: "agent", text, name, time });

    clearEmpty();
    removeTypingIndicator();

    const row = createMsgRow("agent", name, text, time, { consecutive: isConsecutive });
    messagesEl.appendChild(row);
    lastAgentMsgConvId = activeConvId;

    if (!isUserScrolledUp) {
      scrollToBottom(false);
    } else {
      showNewMsgBanner();
    }
    return row;
  }

  function addTypingIndicator(name) {
    clearEmpty();
    removeTypingIndicator();

    const agentName = name || selectedAgent?.name || "Agent";
    const initials = agentName.replace(/[^A-Za-z一-龥]/g, "").slice(0, 2).toUpperCase() || agentName.slice(0, 2);
    const color = stringToColor(agentName);

    const row = document.createElement("div");
    row.className = "ch-row agent msg-in";
    row.id = "ch-typing-indicator";
    row.innerHTML = `
      <div class="ch-avatar" style="background:${color}"><span>${escHtml(initials)}</span></div>
      <div class="ch-message">
        <div class="ch-bubble"><div class="ch-typing-dots"><span></span><span></span><span></span></div></div>
      </div>`;
    messagesEl.appendChild(row);

    if (!isUserScrolledUp) {
      scrollToBottom(false);
    }
  }
  function removeTypingIndicator() {
    const el = document.getElementById("ch-typing-indicator");
    if (el) el.remove();
  }

  function clearEmpty() {
    const empty = messagesEl.querySelector(".chat-empty");
    if (empty) empty.remove();
  }

  // ═══════════════════════════════════════════════════
  // Retry failed message
  // ═══════════════════════════════════════════════════
  function retryMessage(msgId, text) {
    // Remove the failed message row
    const statusEl = document.getElementById(`status-${msgId}`);
    if (statusEl) {
      const row = statusEl.closest(".ch-msg-row");
      if (row) row.remove();
    }
    // Remove from history
    chatHistory = chatHistory.filter(m => !(m.role === "user" && m._msgId === msgId));
    // Re-send
    doSendMessage(text, selectedAgent?.id);
  }

  // ═══════════════════════════════════════════════════
  // Send message — Gateway chat protocol
  // ═══════════════════════════════════════════════════
  async function doSendMessage(text, agentId) {
    if (!agentId) return;

    const msgId = "m_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);

    // Show user bubble with "sending" status
    addUserBubble(text, { msgId, status: "sending" });

    inputEl.value = "";
    inputEl.style.height = "auto";
    sendBtn.***REMOVED***d = true;

    // Ensure receive channel (Tauri Rust WS or dev browser WS) is active
    const receiveReady = await ensureChatReceive();

    if (receiveReady) addTypingIndicator();

    try {
      const convId = activeConvId || ("conv_" + Date.now());
      if (!activeConvId) activeConvId = convId;

      // Register listener BEFORE sending — reply may arrive before fetch resolves.
      // Always overwrite: _chatListeners is module-level and survives startChat
      // re-creation, so a stale closure from a previous instance must not keep the slot.
      _chatListeners.set(convId, (evt) => {
        handleChatEvent(evt);
      });
      flushPendingChatEvents(convId);

      if (!(await waitForGatewayReceiveConnected())) {
        console.warn("[CHAT] Gateway receive WS is not confirmed connected; sending anyway", { convId });
      }

      // Tauri production: use invoke to bypass WebView mixed-content blocking
      // Dev mode (Vite proxy): invoke throws → fall back to fetch
      let delivery = null;
      try {
        delivery = await invoke("send_gateway_chat", {
          from: _clientAppID || "omima-cockpit",
          target_agent_id: agentId,
          text: text,
          conv_id: convId,
        });
      } catch (invokeErr) {
        const clientMessageId = `cmsg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        const resp = await fetch(`${_GW_BASE}/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event_type: "chat.message.created",
            client_message_id: clientMessageId,
            from: _clientAppID || "omima-cockpit",
            target_agent_id: agentId,
            text: text,
            conv_id: convId,
            source: {
              kind: "ob",
              client_id: _clientAppID || "omima-cockpit",
            },
            target: {
              kind: "agent",
              agent_id: agentId,
            },
            delivery: {
              attempt: 1,
              requires_ack: true,
            },
          }),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        delivery = await resp.json().catch(() => null);
      }
      if (!isGatewayDeliveryAccepted(delivery)) {
        throw new Error(`Gateway delivery failed: ${JSON.stringify(delivery)}`);
      }
      if (delivery?.event_id) {
        try { localStorage.setItem("OMIMA_CHAT_LAST_SENT_EVENT_ID", String(delivery.event_id)); } catch {}
      }

      // Mark as delivered — the actual reply comes via Gateway WS chat event
      updateMsgStatus(msgId, "delivered");
    } catch (e) {
      console.error("[CHAT] send failed:", e);
      updateMsgStatus(msgId, "failed");
      removeTypingIndicator();
    } finally {
      sendBtn.***REMOVED***d = false;
    }
  }

  function updateMsgStatus(msgId, status) {
    const statusEl = document.getElementById(`status-${msgId}`);
    if (!statusEl) return;
    statusEl.className = `ch-msg-status ${status}`;
    if (status === 'sending') {
      statusEl.textContent = '发送中';
    } else if (status === 'delivered') {
      statusEl.textContent = '已送达';
    } else if (status === 'failed') {
      // Need to find the text to enable retry
      const row = statusEl.closest(".ch-msg-row");
      const text = row?.querySelector(".ch-bubble")?.textContent || "";
      statusEl.innerHTML = `发送失败<span class="ch-retry-btn" data-msg-id="${msgId}">重发</span>`;
      statusEl.querySelector('.ch-retry-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        retryMessage(msgId, text);
      });
    }
  }

  function handleChatEvent(evt) {
    // evt: { type:"chat", from, from_agent_id, text, conv_id, ts }
    const convId = evt.conv_id || "";

    // Only handle if this is the active conversation
    if (convId !== activeConvId) {
      const pending = _pendingChatEvents.get(convId) || [];
      pending.push(evt);
      _pendingChatEvents.set(convId, pending);
      console.warn("[CHAT] queued event for inactive conversation", { convId, activeConvId });
      return;
    }

    removeTypingIndicator();

    // Track consecutive grouping
    const isConsecutive = (lastAgentMsgConvId === activeConvId);

    addAgentBubble(evt.text || "", {
      name: evt.from_agent_id || evt.from || "Agent",
      time: evt.ts || Date.now(),
      consecutive: isConsecutive,
    });
  }

  // ═══════════════════════════════════════════════════
  // Input handlers
  // ═══════════════════════════════════════════════════
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const text = inputEl.value.trim();
      if (text && selectedAgent) {
        doSendMessage(text, selectedAgent.id);
      }
    }
    // Shift+Enter is native: inserts newline
  });

  sendBtn.addEventListener("click", () => {
    const text = inputEl.value.trim();
    if (text && selectedAgent) {
      doSendMessage(text, selectedAgent.id);
    }
  });

  // ═══════════════════════════════════════════════════
  // Session persistence (per agent, structured JSON — no raw innerHTML)
  // ═══════════════════════════════════════════════════
  function saveSession(agentId) {
    try {
      if (!agentId) return;
      const key = "omima_chat_v2_" + agentId;
      localStorage.setItem(key, JSON.stringify({
        convId: activeConvId,
        history: chatHistory,
        lastAgentConvId: lastAgentMsgConvId,
      }));
    } catch {}
  }

  function loadSession(agentId) {
    try {
      const key = "omima_chat_v2_" + agentId;
      const saved = localStorage.getItem(key);
      if (!saved) return;
      const data = JSON.parse(saved);
      activeConvId = data.convId || null;
      chatHistory = data.history || [];
      lastAgentMsgConvId = data.lastAgentConvId || null;

      // Re-register chat listener — always overwrite so the live closure (this
      // startChat instance) owns the slot, not a stale one from a prior instance.
      if (activeConvId) {
        _chatListeners.set(activeConvId, handleChatEvent);
        flushPendingChatEvents(activeConvId);
      }

      // Rebuild DOM from structured history (no innerHTML injection)
      if (chatHistory.length > 0) {
        messagesEl.innerHTML = "";
        let rebuildLastConvId = null;
        for (const msg of chatHistory) {
          if (msg.role === "user") {
            const row = createMsgRow("user", "你", msg.text, msg.time, {
              status: "delivered",
              msgId: msg._msgId,
              rawText: msg.text,
            });
            messagesEl.appendChild(row);
          } else if (msg.role === "agent") {
            const row = createMsgRow("agent", msg.name || "Agent", msg.text, msg.time, {
              consecutive: rebuildLastConvId === activeConvId,
            });
            messagesEl.appendChild(row);
            rebuildLastConvId = activeConvId;
          }
        }
      }

      scrollEl.scrollTop = scrollEl.scrollHeight;
      isUserScrolledUp = false;
      pendingNewMsgCount = 0;
      hideNewMsgBanner();
    } catch {}
  }

  // ═══════════════════════════════════════════════════
  // Public API (same surface as before)
  // ═══════════════════════════════════════════════════
  return {
    selectAgent(agent) {
      // Save previous session
      if (selectedAgent && selectedAgent.id) saveSession(selectedAgent.id);
      selectedAgent = agent;
      activeConvId = null;
      lastAgentMsgConvId = null;

      const agentName = agent.name || agent.id;
      const initials = agentName.replace(/[^A-Za-z一-龥]/g, "").slice(0, 2).toUpperCase() || agentName.slice(0, 2);
      const color = stringToColor(agentName);
      if (headerAvatarEl) {
        headerAvatarEl.style.display = "flex";
        headerAvatarEl.style.background = color;
        headerAvatarEl.textContent = initials;
      }
      titleEl.textContent = agentName;
      if (headerMetaEl) {
        const role = agent.role || agent.type || "";
        const shortId = String(agent.id || "").slice(-8);
        headerMetaEl.textContent = role || `#${shortId}`;
      }

      inputArea.style.display = "block";
      inputEl.placeholder = "发送消息";

      messagesEl.innerHTML = `<div class="chat-empty"><div class="chat-empty-title">${escHtml(agentName)}</div><div>可以开始对话了。</div></div>`;
      loadSession(agent.id);
      inputEl.focus();
    },

    clearAgent() {
      if (selectedAgent && selectedAgent.id) saveSession(selectedAgent.id);
      selectedAgent = null;
      activeConvId = null;
      lastAgentMsgConvId = null;
      if (headerAvatarEl) {
        headerAvatarEl.style.display = "none";
        headerAvatarEl.style.background = "";
        headerAvatarEl.textContent = "";
      }
      titleEl.textContent = "选择 Agent 开始对话";
      if (headerMetaEl) headerMetaEl.textContent = "";
      inputArea.style.display = "none";
    },

    sendMessage(text, agentId) {
      if (!agentId && selectedAgent) agentId = selectedAgent.id;
      if (!agentId) return;
      return doSendMessage(text, agentId);
    },

    onClose(cb) {
      if (selectedAgent && selectedAgent.id) saveSession(selectedAgent.id);
      closeBtn.addEventListener("click", () => {
        // Clean up chat listener
        if (activeConvId) _chatListeners.delete(activeConvId);
        if (typeof cb === "function") cb();
      });
    }
  };
}
