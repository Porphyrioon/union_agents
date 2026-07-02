/* eslint-***REMOVED*** no-undef */

/**
 * Chat — Agent 互动对话面板（飞书 IM 级对话体验）
 * 对话走 Gateway 事件流，不经任务表。
 *
 * 协议：
 *   发送：POST /api/gateway/chat  { from, target_agent_id, text, conv_id }
 *   接收：Gateway WS 推 type:"chat"  { from, from_agent_id, text, conv_id, ts }
 *
 * Transport: this module no longer imports @tauri-apps/* directly. It
 * receives a `transport` object (see src/transport/*) that exposes
 * gatewaySend / gatewayReplay / gatewayListen / gatewayStatusListen.
 * startChat() takes the transport as its 3rd arg; initGatewayReceive()
 * as its 1st arg. Both are set by main.js after detectTransport().
 */

let _transport = null; // injected by startChat / initGatewayReceive

// ═══════════════════════════════════════════════════════════
// Gateway receive — Rust WS (production) / browser WS (dev)
// ═══════════════════════════════════════════════════════════
let _gatewayWS = null;     // browser WS fallback (dev only)
let _gatewayToken = null;
let _clientAppID = null;
let _tauriReceiveReady = false;   // true once transport.gatewayListen resolved
let _tauriUnlisten = null;       // unsubscribe function returned by transport
let _chatStreamReady = false;
let _chatStreamUnlisten = null;
let _browserReceiveReady = false;
const _chatListeners = new Map(); // convId → callback(event)
const _pendingChatEvents = new Map(); // convId -> events that arrived before UI was ready
const _messageListeners = new Set();
const _statusListeners = new Set();
const _workflowListeners = new Set();

// gwLog was previously invoke("gw_log", { msg }). The transport
// interface does not expose a dedicated log sink; route through
// console.log. Best-effort — failures are silently swallowed.
function gwLog(msg) { try { console.log("[chat]", String(msg)); } catch {} }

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
  if (evt?.kind) {
    routeChatStreamEvent(evt);
    return;
  }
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

function normalizeChatMessage(message) {
  if (!message) return null;
  return {
    ...message,
    text: message.text || message.content || "",
    from_agent_id: message.from_agent_id || message.from_agent || "",
    target_agent_id: message.target_agent_id || message.to_agent || "",
    conv_id: message.conv_id || "",
    type: "chat",
  };
}

export function normalizeEscortWorkflow(envelope) {
  if (envelope?.kind !== "message") return null;
  const message = normalizeChatMessage(envelope.data);
  if (!message || message.subtype !== "ironlaw_escort") return null;
  const escort = message.escort || {};
  return {
    type: "ironlaw_escort",
    stage: escort.stage,
    rule_ids: Array.isArray(escort.rule_ids) ? escort.rule_ids : [],
    message: escort.message || message.text || "",
    timestamp: escort.timestamp || message.timestamp,
  };
}

export function normalizeGateBlockedWorkflow(envelope) {
  const data = envelope?.data || envelope;
  const type = data?.type || data?.event_type || data?.event || data?.subtype;
  if (type !== "task:gate_blocked" && type !== "gate_blocked") return null;
  const payload = data.payload || data.escort || data;
  return {
    type: "gate_blocked",
    task_id: data.task_id || payload.task_id || payload.taskID || "",
    step_id: payload.step_id || payload.stepID || "",
    step_name: payload.step_name || payload.stepName || "不可逆步骤",
    check_cmd: payload.check_cmd || payload.checkCmd || "",
    exit_code: payload.exit_code ?? payload.exitCode ?? "",
    stdout: payload.stdout || "",
    stderr: payload.stderr || "",
    mechanical_worse: payload.mechanical_worse ?? payload.mechanicalWorse ?? "",
    risk_desc: payload.risk_desc || payload.riskDesc || payload.message || "不可逆步骤被门禁拦截",
  };
}

function routeChatStreamEvent(envelope) {
  if (!envelope?.kind) return;
  const gateBlockedWorkflow = normalizeGateBlockedWorkflow(envelope);
  if (gateBlockedWorkflow) {
    for (const listener of _workflowListeners) listener(gateBlockedWorkflow);
    return;
  }
  if (envelope.kind === "message") {
    const message = normalizeChatMessage(envelope.data);
    if (!message) return;
    const escortWorkflow = normalizeEscortWorkflow(envelope);
    if (escortWorkflow) {
      for (const listener of _workflowListeners) listener(escortWorkflow);
      return;
    }
    for (const listener of _messageListeners) listener(message);
    if (message.conv_id) {
      routeChatEvent(message);
    } else {
      for (const listener of _chatListeners.values()) listener(message);
    }
    return;
  }
  if (envelope.kind === "status") {
    for (const listener of _statusListeners) listener(envelope.data || {});
    return;
  }
  if (envelope.kind === "workflow") {
    for (const listener of _workflowListeners) listener(envelope.data || {});
  }
}

let _chatReplayInFlight = false;

async function replayMissedChatEvents(_opts = {}) {
  if (_chatReplayInFlight) return;
  let sinceEventId = "";
  try {
    sinceEventId = localStorage.getItem("OMIMA_CHAT_LAST_EVENT_ID") || "";
  } catch {}
  if (!sinceEventId) return;
  if (!_transport) return;

  _chatReplayInFlight = true;
  try {
    // Transport abstracts the difference: tauriTransport replays via
    // the Rust listener's dedupe state, httpTransport hits the
    // /events/replay HTTP endpoint. The caller no longer needs to
    // pick a path.
    const result = await _transport.gatewayReplay({ since_event_id: sinceEventId });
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
  if (_chatStreamReady) return true;
  if (!_transport) return false;

  if (typeof _transport.chatStreamListen === "function") {
    try {
      _chatStreamUnlisten = await _transport.chatStreamListen((evt) => {
        routeChatStreamEvent(evt);
      });
      _chatStreamReady = true;
      gwLog("ensureChatReceive: OB chat stream active");
      return true;
    } catch (e) {
      console.warn("[CHAT] OB chat stream failed, fallback to Gateway WS", e);
    }
  }

  // The transport abstracts the Tauri-vs-browser split:
  //   - tauriTransport  → invoke("listen_gateway_ws") + listen("chat-message")
  //   - httpTransport   → browser WebSocket with internal auto-reconnect
  // chat.js just subscribes; it doesn't care which one is active.
  const unlisten = await _transport.gatewayListen((evt) => {
    routeChatEvent(evt);
  });
  _tauriUnlisten = unlisten;
  _tauriReceiveReady = true;
  gwLog("ensureChatReceive: transport WS path active");
  return true;
}
// Eagerly open the Gateway receive WS. Call ONCE at app boot, AFTER login_gateway,
// so the WS is connected before any message is sent. Otherwise an agent's near-instant
// reply is broadcast (BroadcastToAllClients — fire-and-forget, no buffering) before OB's
// WS finishes connecting, and the reply is lost forever. This is the UAS persistent-receive
// model. Safe to call before login too: ws_chat_listener (Rust) re-reads the
// auth token on every reconnect, so it self-heals within the 3s retry window.
export async function initGatewayReceive(transport) {
  if (transport) _transport = transport;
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
  if (!_transport) return;
  _wsStatusListenerSet = true;
  await _transport.gatewayStatusListen((status) => {
    _wsStatus = status || {};
    renderWsStatus();
    if (_wsStatus.state === "ready") {
      replayMissedChatEvents();
    }
  });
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
export function startChat(container, agentsMap, transport) {
  if (transport) _transport = transport;
  let chatHistory = [];
  let activeConvId = null;
  let isUserScrolledUp = false;        // true when user scrolled up to read history
  let pendingNewMsgCount = 0;          // new messages arrived while user is scrolled up
  let selectedAgent = null;
  let lastAgentMsgConvId = null;       // track consecutive grouping
  const backendToLocalMsg = new Map();
  const renderedBackendMessages = new Set();
  const pendingGateBlocks = new Map();

  const html = `
<style>
.chat-shell{height:100%;display:flex;flex-direction:column;background:radial-gradient(circle at 55% 18%,rgba(111,91,215,.16),transparent 36%),linear-gradient(180deg,#080817 0%,#070713 58%,#06050d 100%);color:#f0f1f6}
/* Topbar — refined: top accent line + display title + better status pill + icon buttons */
.chat-topbar{position:relative;height:60px;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:0 18px;border-bottom:1px solid rgba(196,199,211,.10);background:linear-gradient(180deg,rgba(15,14,30,.78),rgba(10,10,24,.55));flex-shrink:0;backdrop-filter:blur(10px) saturate(1.2);-webkit-backdrop-filter:blur(10px) saturate(1.2)}
.chat-topbar::after{content:"";position:absolute;left:18px;right:18px;top:0;height:1px;background:linear-gradient(90deg,transparent,var(--ac-mid) 50%,transparent);opacity:.6}
.chat-peer{display:flex;align-items:center;gap:11px;min-width:0}
.chat-peer-avatar{width:34px;height:34px;border-radius:10px;display:none;align-items:center;justify-content:center;font-weight:760;font-size:12px;letter-spacing:.02em;flex-shrink:0;background:var(--bg-3);color:var(--t1);box-shadow:inset 0 1px 0 rgba(255,255,255,.10),inset 0 -1px 0 rgba(0,0,0,.20);position:relative}
.chat-peer-avatar::after{content:"";position:absolute;inset:-3px;border-radius:12px;border:1px solid var(--ac-mid);opacity:0;transition:opacity var(--dur-base) var(--ease)}
.chat-peer-avatar.has-agent{display:flex}
.chat-peer-avatar.has-agent::after{opacity:.7}
.chat-peer-title{font-family:var(--fd);font-size:15px;font-weight:700;letter-spacing:-.01em;color:var(--t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.1}
.chat-peer-meta{display:inline-flex;align-items:center;gap:6px;margin-top:3px;font:600 10.5px var(--fm);color:var(--t3);letter-spacing:.02em}
.chat-peer-meta .meta-sep{width:2px;height:2px;border-radius:50%;background:var(--t3);opacity:.6}
.chat-top-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}
.ch-ws-pill{height:24px;display:inline-flex;align-items:center;gap:6px;padding:0 10px;border-radius:999px;border:1px solid rgba(196,199,211,.13);background:rgba(12,12,24,.56);color:var(--t2);font:700 10.5px var(--fm);letter-spacing:.02em;transition:all var(--dur-fast) var(--ease)}
.ch-ws-pill .ws-dot{width:6px;height:6px;border-radius:999px;background:var(--t3);box-shadow:0 0 0 0 transparent}
.ch-ws-pill.connected{border-color:var(--ok-mid);background:var(--ok-soft);color:var(--ok)}
.ch-ws-pill.connected .ws-dot{background:var(--ok);box-shadow:0 0 6px var(--ok)}
.ch-ws-pill.error{border-color:var(--err-soft);background:var(--err-soft);color:var(--err)}
.ch-ws-pill.error .ws-dot{background:var(--err)}
.ch-ws-pill.disconnected{border-color:var(--warn-soft);background:var(--warn-soft);color:var(--warn)}
.ch-ws-pill.disconnected .ws-dot{background:var(--warn)}
.ch-icon-btn{width:30px;height:30px;border-radius:9px;border:1px solid transparent;background:transparent;color:var(--t3);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all var(--dur-fast) var(--ease)}
.ch-icon-btn:hover{background:var(--ac-soft);color:var(--ac-bright);border-color:var(--ac-mid)}
.ch-icon-btn:active{transform:translateY(0.5px)}
.chat-scroll{flex:1;min-height:0;overflow-y:auto;padding:18px 16px}.chat-scroll::-webkit-scrollbar{width:4px}.chat-scroll::-webkit-scrollbar-thumb{background:rgba(196,199,211,.12);border-radius:2px}.chat-thread{max-width:860px;margin:0 auto;min-height:100%;display:flex;flex-direction:column}.chat-empty{margin:auto;color:var(--t3);text-align:center;font-size:14px}.chat-empty-title{color:var(--t1);font-family:var(--fd);font-size:16px;font-weight:600;margin-bottom:6px;letter-spacing:-.01em}
@keyframes msg-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:translateY(0)}}.msg-in{animation:msg-in .16s ease-out}.ch-row{display:flex;gap:10px;margin-top:14px;align-items:flex-start}.ch-row.user{justify-content:flex-end}.ch-row.agent{justify-content:flex-start}.ch-row.compact{margin-top:5px}.ch-avatar{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:760;font-size:10px;flex-shrink:0;background:var(--bg-3);color:var(--t1);box-shadow:inset 0 1px 0 rgba(255,255,255,.10)}.ch-message{max-width:min(660px,78%);display:flex;flex-direction:column}.ch-row.user .ch-message{align-items:flex-end}.ch-meta{display:flex;gap:7px;align-items:center;margin-bottom:4px;font:600 11px var(--font-mono);color:#696b78}.ch-row.user .ch-meta{flex-direction:row-reverse}.ch-name{color:#a4a5b2}.ch-bubble{border-radius:10px;padding:10px 12px;font-size:14px;line-height:1.65;word-break:break-word;border:1px solid transparent}.ch-row.user .ch-bubble{background:radial-gradient(circle,rgba(168,154,251,.06) 1px,transparent 1.4px) 0 0/12px 12px,rgba(146,120,242,.13);border-color:rgba(146,120,242,.26);color:#f0f1f6;border-top-right-radius:3px}.ch-row.agent .ch-bubble{background:radial-gradient(circle,rgba(196,199,211,.04) 1px,transparent 1.4px) 0 0/12px 12px,rgba(207,211,221,.050);border-color:rgba(207,211,211,.10);color:#d9dbe5;border-top-left-radius:3px}
.ch-bubble .md-code-block{background:rgba(6,6,15,.70);border:1px solid rgba(196,199,211,.14);border-left:2px solid rgba(100,212,198,.24);border-radius:7px;padding:10px 12px;margin:8px 0;overflow-x:auto;font-family:var(--font-mono);font-size:12px;line-height:1.6;white-space:pre}.ch-bubble .md-inline-code{background:rgba(6,6,15,.60);border:1px solid rgba(196,199,211,.12);border-radius:4px;padding:1px 5px;font-family:var(--font-mono);font-size:12px;color:#d2aa62}.ch-bubble .md-link{color:#64d4c6;text-decoration:none}.ch-bubble .md-link:hover{text-decoration:underline}.ch-bubble .md-h2{font-size:14px;font-weight:750;color:#f0f1f6;margin:10px 0 4px}.ch-bubble .md-h3{font-size:13.5px;font-weight:700;margin:8px 0 3px}.ch-bubble .md-ul{margin:4px 0;padding-left:18px}.ch-bubble .md-li{margin:2px 0}.ch-bubble .md-blockquote{border-left:2px solid rgba(100,212,198,.24);padding:3px 10px;margin:6px 0;color:#a4a5b2}.ch-bubble strong{font-weight:750}.ch-bubble em{font-style:italic;opacity:.85}.syn-keyword{color:#9278f2}.syn-string{color:#79d69d}.syn-comment{opacity:.4;font-style:italic}.syn-number{color:#d2aa62}
.ch-msg-status{margin-top:4px;font:700 11px var(--font-mono)}.ch-msg-status.sending{color:#696b78}.ch-msg-status.delivered{color:#79d69d}.ch-msg-status.failed{color:#e56d67;cursor:pointer}.ch-retry-btn{text-decoration:underline;cursor:pointer;margin-left:6px}
#ch-new-msg-banner{display:none;max-width:860px;margin:0 auto 8px;padding:6px 14px;border-radius:999px;border:1px solid rgba(100,212,198,.18);background:rgba(100,212,198,.06);color:#64d4c6;text-align:center;font-size:12px;font-weight:700;cursor:pointer}#ch-new-msg-banner.visible{display:block}
/* Composer — Trae-style: pill with [+] tools, input, [model] [mic] [send] */
.chat-input-wrap{flex-shrink:0;padding:12px 16px 14px;border-top:1px solid rgba(196,199,211,.10);background:linear-gradient(180deg,rgba(8,8,19,.40),rgba(8,8,19,.85))}
.chat-input-inner{max-width:860px;margin:0 auto;display:flex;align-items:flex-end;gap:6px;border:1px solid rgba(196,199,211,.14);background:rgba(15,14,30,.92);border-radius:24px;padding:8px 8px 8px 8px;transition:border-color var(--dur-fast) var(--ease),box-shadow var(--dur-fast) var(--ease);box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 6px 24px rgba(0,0,0,.30)}
.chat-input-inner:focus-within{border-color:var(--ac-mid);box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 6px 24px rgba(0,0,0,.30),0 0 0 3px var(--ac-soft)}
.ch-tool{width:34px;height:34px;border-radius:10px;border:0;background:transparent;color:var(--t3);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:all var(--dur-fast) var(--ease)}
.ch-tool:hover{background:var(--ac-soft);color:var(--ac-bright)}
.ch-tool:active{transform:translateY(.5px)}
.ch-model{height:30px;padding:0 11px;border-radius:15px;border:1px solid var(--b1);background:transparent;color:var(--t2);font:600 11px var(--fm);letter-spacing:.01em;display:inline-flex;align-items:center;gap:5px;cursor:pointer;flex-shrink:0;transition:all var(--dur-fast) var(--ease)}
.ch-model:hover{background:var(--ac-soft);border-color:var(--ac-mid);color:var(--ac-bright)}
.ch-model .caret{width:8px;height:8px;display:inline-flex;align-items:center;justify-content:center;opacity:.6}
#ch-input{flex:1;min-height:24px;max-height:140px;background:transparent;border:0;outline:0;resize:none;color:var(--t1);font-size:14px;line-height:1.55;font-family:var(--fs);padding:7px 6px}
#ch-input::placeholder{color:var(--t3)}
.chat-send{width:36px;height:36px;border-radius:50%;border:0;background:linear-gradient(180deg,#9e86f3,#6b54c8);color:#fff;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;transition:all var(--dur-fast) var(--ease);box-shadow:0 0 0 1px rgba(255,255,255,.05) inset,0 4px 14px rgba(146,120,242,.35)}
.chat-send:hover{filter:brightness(1.10);box-shadow:0 0 0 1px rgba(255,255,255,.08) inset,0 4px 18px rgba(146,120,242,.5)}
.chat-send:active{transform:translateY(.5px)}
.chat-send:***REMOVED***d{opacity:.3;cursor:not-allowed;box-shadow:0 0 0 1px rgba(255,255,255,.05) inset}
.ch-workflow-line{margin:6px 0 8px 46px;color:var(--t3);font:600 11px var(--fm);opacity:.86;letter-spacing:.01em}
.ch-workflow-line::before{content:"";display:inline-block;width:5px;height:5px;margin-right:7px;border-radius:999px;background:var(--ac);box-shadow:0 0 8px var(--ac-soft);vertical-align:1px}
@media(max-width:760px){.chat-topbar{padding:0 14px}.chat-scroll{padding:14px}.chat-input-wrap{padding:8px 12px 12px}.ch-message{max-width:86%}.ch-model .caret{display:none}}

/* OB M1 final: chat-primary communication radio */
.chat-shell{position:relative;overflow:hidden;background:linear-gradient(180deg,rgba(8,8,19,.78),rgba(7,7,15,.90)),radial-gradient(circle at 56% 0%,rgba(146,120,242,.18),transparent 34%)}
.chat-shell::before{content:"";position:absolute;left:18px;right:18px;top:0;height:42px;border-top:1px solid rgba(146,120,242,.36);background:linear-gradient(180deg,rgba(146,120,242,.10),transparent);pointer-events:none;animation:chat-glass-drop .42s var(--ease) both}
.chat-topbar{height:68px;margin:14px 16px 0;border:1px solid rgba(196,199,211,.13);border-radius:16px;background:linear-gradient(180deg,rgba(19,18,36,.74),rgba(10,10,24,.52));box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 18px 46px rgba(0,0,0,.22)}
.chat-topbar::after{left:18px;right:18px;opacity:.78}.chat-peer-title{font-size:17px}.chat-peer-title::before{content:"RADIO";display:block;margin-bottom:3px;font:700 10px var(--fm);letter-spacing:.18em;color:var(--ac-text);text-transform:uppercase}.chat-peer-meta{min-height:14px}.chat-peer-meta::before{content:"agent / base / task-thread";color:var(--t3)}
.chat-scroll{padding:18px 18px 10px}.chat-thread{max-width:980px}.ch-row{animation:msg-in .18s var(--ease) both}.ch-message{max-width:min(740px,80%)}
.ch-row.agent .ch-bubble{background:rgba(13,14,25,.62);border-color:rgba(196,199,211,.12);box-shadow:inset 0 1px 0 rgba(255,255,255,.055)}
.ch-row.user .ch-bubble{background:linear-gradient(180deg,rgba(146,120,242,.20),rgba(146,120,242,.11));border-color:rgba(146,120,242,.30);box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.chat-input-wrap{padding:12px 18px 18px;background:linear-gradient(180deg,transparent,rgba(5,5,12,.72) 32%,rgba(5,5,12,.92));border-top:0}.chat-input-wrap::before{content:"";display:block;max-width:980px;height:1px;margin:0 auto 10px;background:linear-gradient(90deg,transparent,rgba(146,120,242,.34),transparent)}
.chat-input-inner{max-width:980px;gap:9px;border-radius:16px;border-color:rgba(146,120,242,.24);background:rgba(11,11,23,.82);backdrop-filter:blur(18px) saturate(1.18);-webkit-backdrop-filter:blur(18px) saturate(1.18);box-shadow:inset 0 1px 0 rgba(255,255,255,.09),inset 0 -1px 0 rgba(0,0,0,.22),0 18px 48px rgba(0,0,0,.32)}
.chat-input-inner::before{content:"command rail";align-self:stretch;display:flex;align-items:center;padding:0 8px 0 2px;border-right:1px solid var(--b1);font:700 10px var(--fm);letter-spacing:.14em;text-transform:uppercase;color:var(--t3)}
#ch-input{min-height:38px;font-size:14px}.ch-send{height:38px;min-width:64px;border-radius:12px}.ch-msg-status{display:inline-flex;align-items:center;gap:6px;margin-top:6px;padding:4px 8px;border:1px solid var(--b1);border-radius:999px;background:rgba(12,12,22,.42);font:700 10px var(--fm);letter-spacing:.02em}.ch-msg-status.accepted,.ch-msg-status.delivered{color:var(--ac-text);border-color:var(--ac-mid);background:var(--ac-soft)}.ch-msg-status.acked{color:var(--ok);border-color:var(--ok-mid);background:var(--ok-soft)}.ch-msg-status.failed{color:var(--t3);border-color:var(--b2);background:rgba(255,255,255,.035)}.ch-retry-btn{color:var(--t2);text-decoration:none;border-bottom:1px solid var(--b2);margin-left:4px}.ch-workflow-line{max-width:980px;margin:8px auto 8px 46px;color:rgba(164,165,178,.72);font:600 11px var(--fm);letter-spacing:.02em}.ch-workflow-line::before{background:var(--t3);box-shadow:none}.chat-empty{border:1px solid var(--b1);border-radius:16px;padding:28px;background:rgba(8,8,23,.42);backdrop-filter:blur(12px)}
.ch-gate-entry{position:absolute;z-index:4;top:88px;right:22px;height:30px;padding:0 12px;border-radius:999px;border:1px solid var(--b1);background:rgba(12,12,24,.72);color:var(--t2);font:800 10px var(--fm);letter-spacing:.12em}.ch-gate-entry[data-state="blocked"]{color:#ffd9a8;border-color:rgba(210,170,98,.42);background:rgba(210,170,98,.12)}.ch-gate-card{max-width:980px;margin:14px auto;padding:15px;border:1px solid rgba(210,170,98,.24);border-radius:18px;background:linear-gradient(145deg,rgba(28,22,12,.58),rgba(8,8,18,.82));box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 18px 52px rgba(0,0,0,.28);color:var(--t2)}.gate-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px}.gate-card-head span{color:#d2aa62;font:900 10px var(--fm);letter-spacing:.16em}.gate-card-head strong{color:var(--t1);font:800 14px var(--fd);letter-spacing:-.01em}.gate-risk{margin:0 0 10px;color:#e4d8c8;font-size:13px;line-height:1.55}.gate-meta{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}.gate-meta span{padding:4px 8px;border:1px solid var(--b1);border-radius:999px;background:rgba(255,255,255,.035);font:700 10px var(--fm);color:var(--t3)}.gate-meta b{color:var(--t1);font-weight:800}.gate-evidence{border-top:1px solid var(--b1);padding-top:10px}.gate-evidence summary{cursor:pointer;color:var(--t2);font:800 11px var(--fm);letter-spacing:.08em}.gate-evidence div{display:grid;grid-template-columns:58px minmax(0,1fr);gap:8px;margin-top:7px}.gate-evidence b{color:#d2aa62;font:800 10px var(--fm);letter-spacing:.08em}.gate-evidence code,.gate-evidence pre{margin:0;white-space:pre-wrap;word-break:break-word;border:1px solid var(--b1);border-radius:10px;background:rgba(5,5,12,.54);padding:7px 9px;color:#d9dbe5;font:600 11px var(--fm);line-height:1.45}.gate-actions{display:flex;align-items:center;gap:8px;margin-top:12px}.gate-actions button,.gate-list-items button{border:1px solid var(--b1);border-radius:12px;background:rgba(255,255,255,.055);color:var(--t1);font:800 12px var(--fm);padding:8px 12px}.gate-actions button:***REMOVED***d{opacity:.45}.gate-confirm{border-color:rgba(121,214,157,.38)!important;background:rgba(121,214,157,.10)!important}.gate-reject{border-color:rgba(229,109,103,.30)!important}.gate-state{color:var(--t3);font:700 11px var(--fm)}.ch-gate-card[data-state="confirmed"]{border-color:rgba(121,214,157,.34)}.ch-gate-card[data-state="rejected"],.ch-gate-card[data-state="failed"]{border-color:rgba(229,109,103,.30)}.gate-list-items{display:grid;gap:8px}.gate-list-items button{text-align:left;display:flex;flex-direction:column;gap:4px}.gate-list-items b{color:var(--t1)}.gate-list-items span{color:var(--t3);font-size:11px;line-height:1.45}
@keyframes chat-glass-drop{from{opacity:0;transform:translateY(-16px)}to{opacity:1;transform:translateY(0)}}
@media(max-width:760px){.chat-topbar{margin:10px 10px 0;height:64px}.chat-input-inner::before{display:none}.chat-thread{max-width:100%}.ch-message{max-width:88%}}
@media (prefers-reduced-motion: reduce){.chat-shell::before,.ch-row{animation-duration:0.001ms!important;animation-iteration-count:1!important}}

</style>

<div class="chat-shell">
  <header class="chat-topbar">
    <div class="chat-peer">
      <div id="ch-header-avatar" class="chat-peer-avatar"></div>
      <div class="min-w-0">
        <div class="chat-peer-title" id="ch-title">选择 Agent 开始对话</div>
        <div class="chat-peer-meta" id="ch-header-meta">选择后查看模型与状态</div>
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

  <div class="ch-command-island" id="ch-command-island" data-state="idle"><i></i><strong id="ch-command-title">ROUTE IDLE</strong><span id="ch-command-meta">select target to arm the vessel bus</span></div>
  <button class="ch-gate-entry" id="ch-gate-entry" type="button">GATES 0</button>
  <div class="ch-route-pulse" id="ch-route-pulse" aria-hidden="true"><span></span></div>
  <aside class="ch-sidecar ch-target" id="ch-target-bay"><div class="ch-bay-kicker">TARGET BAY</div><strong>No target selected</strong><span>Waiting for Agent link</span><div class="ch-bay-grid"><i>STATUS</i><b>STANDBY</b><i>ROUTE</i><b>LOCAL</b></div></aside>
  <aside class="ch-sidecar ch-evidence" id="ch-evidence-bay" data-state="idle"><div class="ch-bay-kicker">EVIDENCE BAY</div><strong id="ch-evidence-summary">WAITING FOR ROUTE</strong><span>Gateway receipt stream</span><div class="ch-bay-grid"><i>EVENT</i><b id="ch-ev-event">-</b><i>ROUTE</i><b id="ch-ev-route">-</b><i>LINK</i><b id="ch-ev-connected">-</b><i>DELIVERED</i><b id="ch-ev-delivered">-</b></div></aside>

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
  const targetBayEl = document.getElementById("ch-target-bay");
  const evidenceBayEl = document.getElementById("ch-evidence-bay");
  const commandIslandEl = document.getElementById("ch-command-island");
  const commandTitleEl = document.getElementById("ch-command-title");
  const commandMetaEl = document.getElementById("ch-command-meta");
  const gateEntryEl = document.getElementById("ch-gate-entry");
  const routePulseEl = document.getElementById("ch-route-pulse");
  const evidenceSummaryEl = document.getElementById("ch-evidence-summary");
  const evidenceEventEl = document.getElementById("ch-ev-event");
  const evidenceRouteEl = document.getElementById("ch-ev-route");
  const evidenceConnectedEl = document.getElementById("ch-ev-connected");
  const evidenceDeliveredEl = document.getElementById("ch-ev-delivered");

  // ═══════════════════════════════════════════════════
  // Scroll management
  // ═══════════════════════════════════════════════════
  function setCommandIsland(status = "idle", detail = {}) {
    const route = detail.route || selectedAgent?.app_id || selectedAgent?.consumer_id || "gateway/local";
    const eventId = detail.event_id ? `event ${detail.event_id}` : "no event yet";
    const state = status === "sending" || status === "retrying" ? "routing" : status === "hard-fail" ? "offline" : status === "idle" ? "idle" : "ready";
    if (commandIslandEl) commandIslandEl.dataset.state = state;
    if (routePulseEl) {
      routePulseEl.dataset.state = state;
      if (status === "accepted" || status === "delivered" || status === "acked") {
        routePulseEl.classList.remove("is-firing");
        void routePulseEl.offsetWidth;
        routePulseEl.classList.add("is-firing");
      }
    }
    if (evidenceBayEl) evidenceBayEl.dataset.state = state;
    if (commandTitleEl) {
      commandTitleEl.textContent = status === "sending" ? "ROUTE FIRING"
        : status === "retrying" ? "ROUTE RETRY"
        : status === "accepted" ? "GATEWAY LOCKED"
        : status === "acked" ? "AGENT RETURN"
        : status === "delivered" ? "DELIVERY CONFIRMED"
        : status === "soft-fail" ? "AUTO RECOVERY"
        : status === "hard-fail" ? "GATEWAY BREAK"
        : "ROUTE IDLE";
    }
    if (commandMetaEl) commandMetaEl.textContent = `${route} / ${eventId}`;
    if (document?.body?.dataset) document.body.dataset.obSignal = state === "routing" ? "routing" : state === "offline" ? "offline" : "ready";
  }

  function updateEvidenceBay(detail = {}, status = "idle") {
    setCommandIsland(status, detail);
    if (evidenceSummaryEl) evidenceSummaryEl.textContent = status === "idle" ? "WAITING FOR ROUTE" : `STATUS ${status}`;
    if (evidenceEventEl) evidenceEventEl.textContent = detail.event_id ? String(detail.event_id) : "-";
    if (evidenceRouteEl) evidenceRouteEl.textContent = detail.route ? String(detail.route) : "-";
    if (evidenceConnectedEl) evidenceConnectedEl.textContent = typeof detail.target_connected === "boolean" ? String(detail.target_connected) : "-";
    if (evidenceDeliveredEl) evidenceDeliveredEl.textContent = typeof detail.delivered_to_connections === "number" ? String(detail.delivered_to_connections) : "-";
  }

  function refreshGateEntry() {
    if (!gateEntryEl) return;
    const count = pendingGateBlocks.size;
    gateEntryEl.textContent = `GATES ${count}`;
    gateEntryEl.dataset.state = count ? "blocked" : "idle";
    gateEntryEl.title = count ? "查看待人工确认的门禁任务" : "当前没有待确认门禁任务";
  }

  function showPendingGateList() {
    clearEmpty();
    removeTypingIndicator();
    const row = document.createElement("div");
    row.className = "ch-gate-card ch-gate-list msg-in";
    const items = [...pendingGateBlocks.values()];
    row.innerHTML = items.length ? `
      <div class="gate-card-head"><span>MANUAL TAKEOVER</span><strong>待确认门禁任务</strong></div>
      <div class="gate-list-items">
        ${items.map((item) => `<button type="button" data-task-id="${escHtml(item.task_id)}"><b>${escHtml(item.step_name || item.task_id || "gate blocked")}</b><span>${escHtml(item.risk_desc || "等待人工确认")}</span></button>`).join("")}
      </div>` : `
      <div class="gate-card-head"><span>MANUAL TAKEOVER</span><strong>暂无待确认门禁任务</strong></div>
      <p class="gate-risk">当前 OB 尚未收到未确认的 gate_blocked 事件。</p>`;
    row.querySelectorAll("button[data-task-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const payload = pendingGateBlocks.get(button.dataset.taskId);
        if (payload) renderGateConfirmCard(payload.task_id, payload);
      });
    });
    messagesEl.appendChild(row);
    if (!isUserScrolledUp) scrollToBottom(false);
    else showNewMsgBanner();
  }

  function updateTargetBay(agent = null) {
    if (!targetBayEl) return;
    if (!agent) {
      targetBayEl.dataset.state = "idle";
      targetBayEl.innerHTML = '<div class="ch-bay-kicker">TARGET BAY</div><strong>No target selected</strong><span>Waiting for Agent link</span><div class="ch-bay-grid"><i>STATUS</i><b>STANDBY</b><i>ROUTE</i><b>LOCAL</b></div>';
      return;
    }
    const name = escHtml(agent.name || agent.id || "Agent");
    const status = escHtml(agent.status || "unknown");
    const role = escHtml(agent.agent_type || agent.type || agent.capabilities?.join?.(" / ") || agent.role || "agent");
    const route = escHtml(agent.app_id || agent.consumer_id || String(agent.id || "local").slice(-8));
    targetBayEl.innerHTML = `<div class="ch-bay-kicker">TARGET BAY</div><strong>${name}</strong><span>${role}</span><div class="ch-bay-grid"><i>STATUS</i><b>${status}</b><i>ROUTE</i><b>${route}</b><i>THREAD</i><b>LIVE</b></div>`;
    targetBayEl.dataset.state = status === "offline" ? "offline" : "ready";
  }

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


  function selectedAgentPrimaryTargetID(fallbackId) {
    const agent = selectedAgent || {};
    return fallbackId || agent.id || agent.name || "";
  }

  function selectedAgentFallbackTargetID() {
    const agent = selectedAgent || {};
    return agent.app_id || agent.consumer_id || "";
  }

  function isSelectedAgentTarget(target) {
    if (!target || !selectedAgent) return true;
    return [selectedAgent.id, selectedAgent.name, selectedAgent.app_id, selectedAgent.consumer_id]
      .filter(Boolean)
      .includes(target);
  }

  function messagePeerID(message) {
    if (!message) return "";
    if (message.direction === "received") return message.from_agent_id || message.from_agent || message.from || "";
    return message.target_agent_id || message.to_agent || "";
  }

  function shouldShowBackendMessage(message) {
    const peerID = messagePeerID(message);
    return !peerID || isSelectedAgentTarget(peerID);
  }

  function ensureActiveBackendConversation() {
    if (activeConvId || !selectedAgent?.id) return;
    activeConvId = `backend_${selectedAgent.id}`;
    _chatListeners.set(activeConvId, handleChatEvent);
  }

  scrollEl.addEventListener("scroll", checkIfUserScrolledUp);

  newMsgBanner.addEventListener("click", () => scrollToBottom(true));
  gateEntryEl?.addEventListener("click", showPendingGateList);
  refreshGateEntry();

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

  function addTypingIndicator() {
    clearEmpty();
    removeTypingIndicator();

    const row = document.createElement("div");
    row.className = "ch-workflow-line";
    row.id = "ch-typing-indicator";
    row.textContent = "生成中，等待 Gateway 回执";
    messagesEl.appendChild(row);

    if (!isUserScrolledUp) {
      scrollToBottom(false);
    }
  }

  function addWorkflowLine(text) {
    if (!text) return;
    clearEmpty();
    removeTypingIndicator();
    const row = document.createElement("div");
    row.className = "ch-workflow-line";
    row.textContent = String(text);
    messagesEl.appendChild(row);
    if (!isUserScrolledUp) scrollToBottom(false);
  }

  function shortBlock(text, fallback = "-") {
    const value = String(text || "").trim();
    if (!value) return escHtml(fallback);
    return escHtml(value.length > 420 ? `${value.slice(0, 420)}…` : value);
  }

  function renderGateConfirmCard(taskId, payload = {}) {
    clearEmpty();
    removeTypingIndicator();
    if (taskId) pendingGateBlocks.set(taskId, { ...payload, task_id: taskId });
    refreshGateEntry();
    const row = document.createElement("div");
    row.className = "ch-gate-card msg-in";
    row.dataset.taskId = taskId || "";
    row.dataset.stepId = payload.step_id || "";
    row.innerHTML = `
      <div class="gate-card-head">
        <span>IRREVERSIBLE GATE</span>
        <strong>${escHtml(payload.step_name || "不可逆步骤确认")}</strong>
      </div>
      <p class="gate-risk">${escHtml(payload.risk_desc || "不可逆步骤被门禁拦截，需要人工确认。")}</p>
      <div class="gate-meta">
        <span>task <b>${escHtml(taskId || "-")}</b></span>
        <span>step <b>${escHtml(payload.step_id || "-")}</b></span>
        <span>worse <b>${escHtml(payload.mechanical_worse || "-")}</b></span>
      </div>
      <details class="gate-evidence" open>
        <summary>证据摘要</summary>
        <div><b>check</b><code>${shortBlock(payload.check_cmd)}</code></div>
        <div><b>exit</b><code>${escHtml(payload.exit_code === "" ? "-" : payload.exit_code)}</code></div>
        <div><b>stdout</b><pre>${shortBlock(payload.stdout)}</pre></div>
        <div><b>stderr</b><pre>${shortBlock(payload.stderr)}</pre></div>
      </details>
      <div class="gate-actions">
        <button class="gate-confirm" type="button">确认放行</button>
        <button class="gate-reject" type="button">拒绝</button>
        <span class="gate-state">等待人工确认</span>
      </div>`;
    const stateEl = row.querySelector(".gate-state");
    row.querySelector(".gate-confirm")?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      button.***REMOVED***d = true;
      stateEl.textContent = "确认中…";
      try {
        if (!_transport || typeof _transport.confirmGateTask !== "function") throw new Error("confirmGateTask transport is unavailable");
        await _transport.confirmGateTask({
          task_id: taskId,
          step_id: payload.step_id || "",
          confirmed_by: "omima-cockpit",
        });
        row.dataset.state = "confirmed";
        stateEl.textContent = "已确认，继续执行中";
        if (taskId) pendingGateBlocks.delete(taskId);
        refreshGateEntry();
        row.querySelector(".gate-reject")?.setAttribute("***REMOVED***d", "");
      } catch (error) {
        button.***REMOVED***d = false;
        row.dataset.state = "failed";
        stateEl.textContent = `确认失败：${error?.message || error}`;
      }
    });
    row.querySelector(".gate-reject")?.addEventListener("click", (event) => {
      event.currentTarget.***REMOVED***d = true;
      row.dataset.state = "rejected";
      stateEl.textContent = "已拒绝，本地已标记";
      if (taskId) pendingGateBlocks.delete(taskId);
      refreshGateEntry();
      row.querySelector(".gate-confirm")?.setAttribute("***REMOVED***d", "");
    });
    messagesEl.appendChild(row);
    if (!isUserScrolledUp) scrollToBottom(false);
    else showNewMsgBanner();
  }

  function removeTypingIndicator() {
    const el = document.getElementById("ch-typing-indicator");
    if (el) el.remove();
  }

  function handleStatusEvent(data) {
    const backendID = Number(data?.message_id || 0);
    const localID = backendToLocalMsg.get(backendID);
    if (!localID) {
      setTimeout(() => loadBackendMessages(), 100);
      return;
    }
    updateMsgStatus(localID, data.status || "accepted", data || {});
  }

  function handleWorkflowEvent(data) {
    if (data?.type === "gate_blocked") {
      renderGateConfirmCard(data.task_id, data);
      return;
    }
    if (data?.type === "ironlaw_escort") {
      const ruleIds = Array.isArray(data.rule_ids) && data.rule_ids.length ? ` [${data.rule_ids.join(", ")}]` : "";
      const stage = data.stage ? `${data.stage}: ` : "";
      addWorkflowLine(`${stage}${data.message || "铁律护航事件"}${ruleIds}`);
      return;
    }
    if (data?.text) addWorkflowLine(data.text);
  }

  function rememberBackendMessage(message) {
    if (!message?.id || message.direction !== "sent") return;
    if (!shouldShowBackendMessage(message)) return;
    const backendID = Number(message.id);
    let localID = backendToLocalMsg.get(backendID);
    if (!localID && !renderedBackendMessages.has(backendID)) {
      ensureActiveBackendConversation();
      localID = `backend_${backendID}`;
      backendToLocalMsg.set(backendID, localID);
      renderedBackendMessages.add(backendID);
      addUserBubble(message.text || message.content || "", {
        msgId: localID,
        status: "sending",
      });
    }
    if (localID) updateMsgStatus(localID, message.status || "accepted", message);
  }

  async function loadBackendMessages() {
    if (!_transport || typeof _transport.fetchChatMessages !== "function") return;
    try {
      const result = await _transport.fetchChatMessages();
      const messages = Array.isArray(result?.messages) ? result.messages : [];
      for (const raw of messages) {
        const message = normalizeChatMessage(raw);
        if (!message || !message.id) continue;
        if (message.direction === "sent") rememberBackendMessage(message);
        else handleChatEvent(message);
      }
    } catch (e) {
      console.warn("[CHAT] fetch backend messages failed", e);
    }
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
    doSendMessage(text, selectedAgentPrimaryTargetID(selectedAgent?.id));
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

      // Tauri / PWA: gatewaySend abstracts both — tauriTransport
      // invokes the Rust send, httpTransport POSTs to /chat. No
      // try/catch dance needed here.
      let delivery = await _transport.gatewaySend({
        from: _clientAppID || "omima-cockpit",
        target_agent_id: agentId,
        text: text,
        conv_id: convId,
      });
      if (!isGatewayDeliveryAccepted(delivery)) {
        const fallbackTarget = selectedAgentFallbackTargetID();
        if (fallbackTarget && fallbackTarget !== agentId) {
          updateMsgStatus(msgId, "retrying", delivery || {});
          delivery = await _transport.gatewaySend({
            from: _clientAppID || "omima-cockpit",
            target_agent_id: fallbackTarget,
            text: text,
            conv_id: convId,
          });
        }
      }
      if (!isGatewayDeliveryAccepted(delivery)) {
        throw new Error(`Gateway delivery failed: ${JSON.stringify(delivery)}`);
      }
      if (delivery?.event_id) {
        try { localStorage.setItem("OMIMA_CHAT_LAST_SENT_EVENT_ID", String(delivery.event_id)); } catch {}
      }
      if (delivery?.message_id) {
        backendToLocalMsg.set(Number(delivery.message_id), msgId);
      }

      // Mark as delivered — the actual reply comes via Gateway WS chat event
      updateMsgStatus(msgId, delivery?.status || "accepted", delivery || {});
      setTimeout(() => loadBackendMessages(), 800);
      setTimeout(() => loadBackendMessages(), 2500);
      setTimeout(() => loadBackendMessages(), 7000);
    } catch (e) {
      console.error("[CHAT] send failed:", e);
      updateMsgStatus(msgId, "failed");
      removeTypingIndicator();
    } finally {
      sendBtn.***REMOVED***d = false;
    }
  }

  function updateMsgStatus(msgId, status, detail = {}) {
    const statusEl = document.getElementById(`status-${msgId}`);
    if (!statusEl) return;
    statusEl.className = `ch-msg-status ${status}`;
    const evidence = [];
    if (detail.event_id) evidence.push(`event ${detail.event_id}`);
    if (detail.route) evidence.push(`route ${detail.route}`);
    if (typeof detail.target_connected === "boolean") evidence.push(`connected ${detail.target_connected}`);
    if (typeof detail.delivered_to_connections === "number") evidence.push(`delivered ${detail.delivered_to_connections}`);
    statusEl.title = evidence.join(" / ");
    updateEvidenceBay(detail, status);
    const applyTelemetry = () => {
      statusEl.querySelector('.ch-telemetry')?.remove();
      if (!evidence.length) return;
      const telemetry = document.createElement('span');
      telemetry.className = 'ch-telemetry';
      telemetry.innerHTML = evidence.map((item) => `<span>${escHtml(item)}</span>`).join('');
      statusEl.appendChild(telemetry);
    };
    if (status === 'sending') {
      statusEl.textContent = '正在路由';
      applyTelemetry();
    } else if (status === 'retrying') {
      statusEl.textContent = 'Route retrying';
      applyTelemetry();
    } else if (status === 'accepted') {
      statusEl.textContent = 'Gateway 已接收';
      applyTelemetry();
    } else if (status === 'acked') {
      statusEl.textContent = 'Agent 已回执';
      applyTelemetry();
      removeTypingIndicator();
    } else if (status === 'delivered') {
      statusEl.textContent = '已送达';
      applyTelemetry();
    } else if (status === 'failed') {
      const row = statusEl.closest(".ch-msg-row");
      const text = row?.querySelector(".ch-bubble")?.textContent || "";
      statusEl.innerHTML = `发送失败 <span class="ch-retry-btn" data-msg-id="${msgId}">重试</span>`;
      statusEl.querySelector('.ch-retry-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        retryMessage(msgId, text);
      });
    }
  }

  function handleChatEvent(evt) {
    // evt: { type:"chat", from, from_agent_id, text, conv_id, ts }
    if (evt.id && renderedBackendMessages.has(Number(evt.id))) return;
    if (!shouldShowBackendMessage(evt)) return;
    if (!evt.conv_id) ensureActiveBackendConversation();
    const convId = evt.conv_id || activeConvId || "";

    // Only handle if this is the active conversation
    if (convId !== activeConvId) {
      const pending = _pendingChatEvents.get(convId) || [];
      pending.push(evt);
      _pendingChatEvents.set(convId, pending);
      console.warn("[CHAT] queued event for inactive conversation", { convId, activeConvId });
      return;
    }

    removeTypingIndicator();

    if (evt.direction === "sent") return;
    if (evt.id) renderedBackendMessages.add(Number(evt.id));

    // Track consecutive grouping
    const isConsecutive = (lastAgentMsgConvId === activeConvId);

    addAgentBubble(evt.text || evt.content || "", {
      name: evt.from_agent_id || evt.from || "Agent",
      time: evt.ts || evt.timestamp || Date.now(),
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
        doSendMessage(text, selectedAgentPrimaryTargetID(selectedAgent.id));
      }
    }
    // Shift+Enter is native: inserts newline
  });

  sendBtn.addEventListener("click", () => {
    const text = inputEl.value.trim();
    if (text && selectedAgent) {
      doSendMessage(text, selectedAgentPrimaryTargetID(selectedAgent.id));
    }
  });

  _messageListeners.add(rememberBackendMessage);
  _statusListeners.add(handleStatusEvent);
  _workflowListeners.add(handleWorkflowEvent);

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
      titleEl.textContent = agentName || "RADIO";
      if (headerMetaEl) {
        const role = agent.agent_type || agent.type || agent.capabilities?.join?.(" / ") || agent.role || "";
        const shortId = String(agent.id || "").slice(-8);
        headerMetaEl.textContent = `${role || "agent"} / route:${agent.app_id || agent.consumer_id || shortId || "local"} / task-thread:live`;
      }

      inputArea.style.display = "block";
      inputEl.placeholder = "发送消息";
      updateTargetBay(agent);
      updateEvidenceBay({}, "idle");

      messagesEl.innerHTML = `<div class="chat-empty command-empty"><div class="chat-empty-title">${escHtml(agentName)}</div><div>中央通信主屏待命。消息、Gateway 回执和恢复动作会进入这条通信轨道。</div><div class="command-empty-grid"><span>LISTENING</span><span>ROUTE IDLE</span><span>EVIDENCE READY</span></div></div>`;
      loadSession(agent.id);
      loadBackendMessages();
      inputEl.focus();
      if (new URLSearchParams(location.search).get("design") === "v2" && !window.__OB_V21_DEMO_SENT) {
        window.__OB_V21_DEMO_SENT = true;
        setTimeout(() => doSendMessage("Launch V2.1 command-vessel check", selectedAgentPrimaryTargetID(agent.id)), 900);
      }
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
      updateTargetBay(null);
      updateEvidenceBay({}, "idle");
      inputArea.style.display = "none";
    },

    sendMessage(text, agentId) {
      if (!agentId && selectedAgent) agentId = selectedAgentPrimaryTargetID(selectedAgent.id);
      if (!agentId) return;
      return doSendMessage(text, agentId);
    },

    onClose(cb) {
      if (selectedAgent && selectedAgent.id) saveSession(selectedAgent.id);
      closeBtn.addEventListener("click", () => {
        // Clean up chat listener
        if (activeConvId) _chatListeners.delete(activeConvId);
        _messageListeners.delete(rememberBackendMessage);
        _statusListeners.delete(handleStatusEvent);
        _workflowListeners.delete(handleWorkflowEvent);
        if (typeof cb === "function") cb();
      });
    }
  };
}
