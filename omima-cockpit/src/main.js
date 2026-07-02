import "./global.css";
import { startSplash } from "./splash.js";
import { startWizard } from "./wizard.js";
import { startChat, initGatewayReceive } from "./chat.js";
import { startLogin } from "./login.js";
import { detectTransport } from "./transport/detect.js";
import { maybeShowIosPwaHint } from "./transport/ios-hint.js";
import logoSvg from "../../icons/ob-glossy-glow.svg?raw";

/* eslint-***REMOVED*** no-undef */

window.__OB_BOOT_STAGE = "main-loaded";
const app = document.getElementById("app");
let _transport = null; // set by detectTransport() in startSplash callback
let _chatInst = null;
let _selectedId = null;
let _pollTimer = null;
let _mainEl = null;
let _listEl = null;
let _dotEl = null;
let _connTxtEl = null;
let _lampEl = null;

function isDesignDemo() {
  try { return new URLSearchParams(location.search).get("design") === "v2"; } catch { return false; }
}

// ── palette & helpers ─────────────────────────────────────
// Avatars: single-tone, status is shown by the dot — Trae-style. No rainbow.
function initials(name) {
  const c = String(name || '').replace(/[^一-龥a-zA-Z0-9]/g, '');
  return (c.slice(0, 2) || String(name || '?').slice(0, 2)).toUpperCase();
}
function isVisible(a) {
  const n = String(a?.name || '');
  return a?.status !== '***REMOVED***d' && n !== 'test-onboard' && n !== 'O4';
}
function dotClass(s) {
  if (s === 'online' || s === 'healthy') return 'online';
  if (s === 'busy' || s === 'working' || s === 'degraded') return 'busy';
  return 'offline';
}

// ── agent data ────────────────────────────────────────────
async function fetchAgents() {
  if (!_transport) return [];
  try {
    const r = await _transport.fetchAgents();
    const agents = r?.agents;
    if (Array.isArray(agents)) return agents;
    if (agents && typeof agents === "object") return Object.values(agents);
  } catch (e) {
    console.warn("[main] fetchAgents failed", e);
    if (_listEl) _listEl.innerHTML = '<p class="ob-list-empty">Agent list unavailable / check OB connection</p>';
  }
  return [];
}

async function fetchSystemLamp() {
  if (!_transport || typeof _transport.fetchSystemLamp !== 'function') return null;
  try { return await _transport.fetchSystemLamp(); } catch { return null; }
}

function renderSystemLamp(lamp, fallbackAgents = []) {
  if (!_dotEl || !_connTxtEl) return;
  if (!lamp) {
    const vis = (fallbackAgents || []).filter(isVisible);
    const online = vis.filter(a => dotClass(a.status) !== 'offline').length;
    _dotEl.className = 'ob-conn-dot' + (online > 0 ? ' green' : vis.length > 0 ? ' amber' : ' red');
    _connTxtEl.textContent = vis.length ? `${online} / ${vis.length}` : 'offline';
    if (_lampEl) _lampEl.title = 'OB aggregate lamp unavailable / using agent list fallback';
    return;
  }
  const state = lamp.state || 'red';
  _dotEl.className = `ob-conn-dot ${state === 'green' ? 'green' : state === 'yellow' ? 'amber' : 'red'}`;
  _connTxtEl.textContent = `${lamp.ready_agents || 0} / ${lamp.total_agents || 0}`;
  if (_lampEl) {
    const actions = Array.isArray(lamp.next_actions) ? lamp.next_actions.join(' / ') : '';
    _lampEl.title = [lamp.label, lamp.reason, actions].filter(Boolean).join(' ? ');
  }
}

function renderList(agents) {
  if (!_listEl) return;
  const vis = (agents || []).filter(isVisible);
  try { window.__ZHANGWO_AGENTS = vis; } catch {}
  const online = vis.filter(a => dotClass(a.status) !== 'offline').length;

  renderSystemLamp(null, vis);

  if (vis.length === 0) {
    _listEl.innerHTML = '<p class="ob-list-empty">暂无 Agent</p>';
    return;
  }

  const sorted = [...vis].sort((a, b) => {
    const da = dotClass(a.status) !== 'offline';
    const db = dotClass(b.status) !== 'offline';
    return da === db ? 0 : da ? -1 : 1;
  });

  _listEl.innerHTML = '';
  for (const a of sorted) {
    const ds = dotClass(a.status);
    const isOn = ds !== 'offline';
    const ini = initials(a.name || '');
    const role = a.agent_type || a.type || a.capabilities?.join?.(' / ') || a.role || '';

    const el = document.createElement('div');
    el.className = `ob-item${isOn ? ' can-click' : ' dim'}${_selectedId === a.id ? ' selected' : ''}`;
    el.dataset.id = a.id;
    el.innerHTML = `
      <div class="ob-av-wrap">
        <div class="ob-av${isOn ? ' on' : ' off'}">${ini}</div>
        <span class="ob-av-badge ${ds}"></span>
      </div>
      <div class="ob-item-info">
        <div class="ob-item-name">${a.name || '未命名'}</div>
        ${role ? `<div class="ob-item-role">${role}</div>` : ''}
      </div>`;

    if (isOn) el.addEventListener('click', () => openAgent(a));
    _listEl.appendChild(el);
  }
}

function startPoll() {
  const load = async () => {
    try {
      const [agents, lamp] = await Promise.all([fetchAgents(), fetchSystemLamp()]);
      renderList(agents);
      if (lamp) renderSystemLamp(lamp, agents);
    } catch (e) {
      console.warn("[main] poll failed", e);
      if (_listEl) _listEl.innerHTML = '<p class="ob-list-empty">OB connection unavailable / retry later</p>';
    }
  };
  load();
  _pollTimer = setInterval(load, 5000);
}

// ── navigation ────────────────────────────────────────────
function openAgent(agent) {
  _selectedId = agent.id;
  _listEl?.querySelectorAll('.ob-item').forEach(el =>
    el.classList.toggle('selected', el.dataset.id === agent.id));

  if (!_chatInst) {
    _mainEl.innerHTML = '';
    _chatInst = startChat(_mainEl, { transport: _transport });
    _chatInst.onClose(() => clearMain());
  }
  _chatInst.selectAgent(agent);
}

function clearMain() {
  _selectedId = null;
  if (_chatInst?.clearAgent) try { _chatInst.clearAgent(); } catch {}
  _chatInst = null;
  _listEl?.querySelectorAll('.ob-item').forEach(el => el.classList.remove('selected'));
  if (_mainEl) _mainEl.innerHTML = `
    <div class="ob-welcome">
      <div class="ob-welcome-ico" aria-hidden="true"><span></span><i></i><b></b></div>
      <p class="ob-welcome-text">通信主屏待命</p>
      <p class="ob-welcome-hint">选择左侧 Agent 后，消息、回执和证据流会接入中央航道</p>
      <div class="ob-welcome-status" aria-hidden="true"><span>AGENT BUS</span><span>GATEWAY</span><span>EVIDENCE</span></div>
    </div>`;
}

// ── shell ─────────────────────────────────────────────────
function createShell() {
  app.innerHTML = `
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html,body,#app{height:100%;overflow:hidden}
.ob-shell{display:flex;height:100%;background:linear-gradient(145deg,var(--bg-1) 0%,var(--bg-2) 52%,var(--bg-1) 100%);color:var(--t1);font-family:var(--fs);-webkit-font-smoothing:antialiased}
.ob-sidebar{width:260px;flex-shrink:0;display:flex;flex-direction:column;background:var(--bg-translucent);border-right:1px solid var(--b1);position:relative}
.ob-brand{height:52px;padding:0 14px;display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--b1);background:rgba(7,7,14,.72);flex-shrink:0;position:relative;z-index:1}
.ob-logo{width:22px;height:22px;display:flex;align-items:center;flex-shrink:0}.ob-logo svg{width:22px;height:22px}
.ob-brand-name{font-size:14px;font-weight:750;letter-spacing:-.01em;color:var(--t1)}
.ob-brand-tag{font:600 10px var(--fm);color:var(--t2)}
.ob-conn{margin-left:auto;display:flex;align-items:center;gap:4px}
.ob-conn-dot{width:6px;height:6px;border-radius:999px;background:var(--t3);flex-shrink:0}
.ob-conn-dot.green{background:var(--ok);box-shadow:0 0 10px var(--ok-soft)}.ob-conn-dot.amber{background:var(--warn)}.ob-conn-dot.red{background:var(--err)}
.ob-conn-txt{font:600 11px var(--fm);color:var(--t3);white-space:nowrap;overflow:hidden;max-width:52px;text-overflow:ellipsis}
.ob-agent-scroll{flex:1;min-height:0;overflow-y:auto;padding:8px;position:relative;z-index:1}
.ob-agent-scroll::-webkit-scrollbar{width:3px}
.ob-agent-scroll::-webkit-scrollbar-thumb{background:var(--b2);border-radius:2px}
.ob-list-empty{padding:20px 14px;color:var(--t2);font-size:12px;text-align:center;line-height:1.6}
.ob-item{display:flex;align-items:center;gap:9px;padding:8px 10px;position:relative;transition:background var(--dur-fast) var(--ease),border-color var(--dur-fast) var(--ease);user-select:none;border:1px solid transparent;border-radius:var(--r-md);background:rgba(12,12,22,.24);margin-bottom:6px}
.ob-item.can-click{cursor:pointer}
.ob-item.can-click:hover{background:rgba(24,22,40,.72);border-color:var(--b1)}
.ob-item.selected{background:var(--ac-soft);border-color:var(--ac-mid)}
.ob-item.selected::before{content:'';position:absolute;left:4px;top:9px;bottom:9px;width:3px;background:var(--ac);border-radius:999px}
.ob-av-wrap{position:relative;flex-shrink:0}
.ob-av{width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:760;font-size:11px;letter-spacing:.02em;flex-shrink:0;transition:background var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.ob-av.on{background:var(--bg-3);color:var(--t1);box-shadow:inset 0 1px 0 rgba(255,255,255,.10),inset 0 -1px 0 rgba(0,0,0,.20)}
.ob-av.off{background:rgba(255,255,255,.035);color:var(--t3);box-shadow:inset 0 1px 0 rgba(255,255,255,.04)}
.ob-item.selected .ob-av.on{background:var(--ac-mid);color:var(--t1);box-shadow:inset 0 1px 0 rgba(255,255,255,.10),0 0 12px var(--ac-soft)}
.ob-av-badge{position:absolute;bottom:-1px;right:-1px;width:9px;height:9px;border-radius:999px;border:2px solid var(--bg-2)}
.ob-av-badge.online{background:var(--ok)}.ob-av-badge.busy{background:var(--warn)}.ob-av-badge.offline{background:var(--t3)}
.ob-item-info{flex:1;min-width:0}
.ob-item-name{font-size:13px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--t1)}
.ob-item-role{font-size:11px;color:var(--t3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
.ob-item.dim .ob-av{opacity:.3}.ob-item.dim .ob-item-name,.ob-item.dim .ob-item-role{color:var(--t3)}
.ob-main{flex:1;min-width:0;display:flex;flex-direction:column;background:linear-gradient(180deg,rgba(8,8,23,.46),rgba(5,5,10,.62));border-left:1px solid var(--b1);backdrop-filter:blur(18px) saturate(1.12);-webkit-backdrop-filter:blur(18px) saturate(1.12)}
.ob-welcome{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:13px;text-align:center;padding:40px}
.ob-welcome-ico{position:relative;width:68px;height:44px;display:grid;place-items:center;margin-bottom:2px;color:var(--ac-text);opacity:.92}
.ob-welcome-ico span{position:absolute;width:52px;height:28px;border:1px solid rgba(100,212,198,.34);border-radius:999px;background:linear-gradient(90deg,rgba(100,212,198,.06),rgba(205,211,255,.045));box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.ob-welcome-ico i{position:absolute;width:7px;height:7px;border-radius:50%;background:var(--vessel-cyan);box-shadow:0 0 16px rgba(100,212,198,.36);animation:ob-breathe 2.8s var(--ease) infinite}
.ob-welcome-ico b{position:absolute;left:7px;right:7px;height:1px;background:linear-gradient(90deg,transparent,rgba(100,212,198,.50),rgba(205,211,255,.34),transparent);transform:skewY(-8deg)}
.ob-welcome-text{font-family:var(--fd);font-size:17px;font-weight:720;color:var(--t1);letter-spacing:-0.015em}
.ob-welcome-hint{max-width:430px;font:600 12px/1.65 var(--fs);color:var(--t2);letter-spacing:0}
.ob-welcome-status{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:6px}
.ob-welcome-status span{height:28px;display:grid;place-items:center;padding:0 12px;border:1px solid rgba(205,211,255,.11);border-radius:999px;color:rgba(164,165,178,.72);background:rgba(255,255,255,.025);font:900 9px var(--fm);letter-spacing:.14em}
.ob-spin{width:20px;height:20px;border-radius:50%;border:2px solid var(--ac-soft);border-top-color:var(--ac);animation:ob-spin .7s linear infinite;margin:16px auto}
@keyframes ob-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion: reduce){.ob-spin{animation-duration:1.5s}}

.ob-shell{position:relative;overflow:hidden}
.ob-shell::before{content:"";position:absolute;inset:12px;border:1px solid var(--b1);border-radius:22px;pointer-events:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
.ob-sidebar{background:rgba(12,12,24,.84);border-right:1px solid rgba(196,199,211,.20);z-index:1;backdrop-filter:blur(18px) saturate(1.12);-webkit-backdrop-filter:blur(18px) saturate(1.12);box-shadow:inset -1px 0 0 rgba(255,255,255,.065)}
.ob-brand{height:56px;background:linear-gradient(180deg,rgba(14,13,29,.82),rgba(8,8,23,.58))}
.ob-brand-tag{letter-spacing:.06em;text-transform:uppercase;color:var(--t3)}
.ob-conn{height:24px;padding:0 8px;gap:6px;border:1px solid var(--b1);border-radius:999px;background:rgba(12,12,22,.50)}
.ob-conn-dot{width:7px;height:7px}.ob-conn-dot.green{animation:ob-breathe 2.8s var(--ease) infinite}.ob-conn-txt{max-width:64px;color:var(--t2)}
.ob-item{background:rgba(12,12,22,.36);box-shadow:inset 0 1px 0 rgba(255,255,255,.035)}
.ob-main{position:relative;z-index:1;background:linear-gradient(180deg,rgba(8,8,20,.08),rgba(8,8,20,.24))}
.ob-welcome{animation:ob-panel-settle .28s var(--ease) both}.ob-welcome::before{content:"COMMAND CHANNEL";font:800 10px var(--fm);letter-spacing:.16em;color:var(--ac-text);padding:7px 12px;border:1px solid var(--b2);border-radius:999px;background:var(--bg-translucent-soft);box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
@keyframes ob-panel-settle{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:translateY(0)}}
@keyframes ob-breathe{0%,100%{opacity:.72;transform:scale(.92)}50%{opacity:1;transform:scale(1.08)}}
@media (prefers-reduced-motion: reduce){.ob-welcome,.ob-conn-dot.green{animation-duration:0.001ms!important;animation-iteration-count:1!important}}

</style>
<div class="ob-shell">
  <aside class="ob-sidebar">
    <div class="ob-brand">
      <span class="ob-logo">${logoSvg}</span>
      <span class="ob-brand-name">掌斡</span>
      <span class="ob-brand-tag">omima中台</span>
      <div class="ob-conn" id="ob-lamp">
        <span class="ob-conn-dot" id="ob-dot"></span>
        <span class="ob-conn-txt" id="ob-conn-txt"></span>
      </div>
    </div>
    <div class="ob-agent-scroll" id="ob-agent-list">
      <div><div class="ob-spin"></div></div>
    </div>
  </aside>
  <div class="ob-main" id="ob-main">
    <div class="ob-welcome">
      <div class="ob-welcome-ico" aria-hidden="true"><span></span><i></i><b></b></div>
      <p class="ob-welcome-text">通信主屏待命</p>
      <p class="ob-welcome-hint">选择左侧 Agent 后，消息、回执和证据流会接入中央航道</p>
      <div class="ob-welcome-status" aria-hidden="true"><span>AGENT BUS</span><span>GATEWAY</span><span>EVIDENCE</span></div>
    </div>
  </div>
</div>`;

  _mainEl = document.getElementById('ob-main');
  _listEl = document.getElementById('ob-agent-list');
  _dotEl = document.getElementById('ob-dot');
  _connTxtEl = document.getElementById('ob-conn-txt');
  _lampEl = document.getElementById('ob-lamp');
  openDesignDemoAgent();
}

function openDesignDemoAgent() {
  if (!isDesignDemo()) return;
  const agent = { id: 'r2-demo', name: '\u8f6f\u4ef6\u7814\u53d1 Agent', agent_type: 'software', status: 'online', app_id: 'gateway/chat' };
  setTimeout(() => openAgent(agent), 350);
}

// ── gateway boot ──────────────────────────────────────────
async function bootGateway() {
  if (!_transport) return;
  let cfg = null;
  try { cfg = await _transport.loadConfig(); } catch {}
  const pw = cfg?.ai?.remote?.gateway_password || '';
  const un = cfg?.ai?.remote?.gateway_username || 'admin';
  if (pw) {
    for (let i = 1; i <= 5; i++) {
      try { await _transport.loginGateway({ username: un, password: pw }); break; }
      catch { await new Promise(r => setTimeout(r, i * 1000)); }
    }
  }
  try { await initGatewayReceive(_transport); } catch {}
}

// ── start ─────────────────────────────────────────────────
async function bootMain() {
  window.__OB_BOOT_STAGE = "boot-start";
  if (isDesignDemo()) {
    _transport = createDesignDemoTransport();
    sessionStorage.setItem("OMIMA_BOOT_RITUAL_DONE", "1");
    await bootAfterLogin();
    return;
  }

  if (new URLSearchParams(location.search).has("auditSplash")) {
    const auditRitualDone = (() => { try { return sessionStorage.getItem("OMIMA_BOOT_RITUAL_DONE") === "1"; } catch { return false; } })();
    if (!auditRitualDone) {
      startSplash(app, () => {
        sessionStorage.setItem("OMIMA_BOOT_RITUAL_DONE", "1");
        bootMain();
      });
      return;
    }
  }
  try {
    _transport = await detectTransport();
    window.__OB_BOOT_STAGE = `transport:${_transport?.kind || "unknown"}`;
  } catch (e) {
    console.warn('[boot] detectTransport failed:', e);
    _transport = null;
  }

  // Register auth-expired callback so the transport layer can signal
  // "session expired / not authenticated" back to the shell.
  if (_transport && typeof _transport.setOnAuthExpired === "function") {
    _transport.setOnAuthExpired(() => {
      console.warn("[main] auth expired — showing login");
      app.innerHTML = "";
      startLogin(app, { onSuccess: bootAfterLogin, login: _transport.login.bind(_transport) });
    });
  }

  // Probe OB backend for auth requirement before rendering the shell.
  let needsAuth = false;
  if (_transport && typeof _transport.probeAuth === "function") {
    try {
      const r = await _transport.probeAuth();
      needsAuth = !!r?.needsAuth;
    } catch { /* proceed without auth */ }
  }

  if (needsAuth) {
    window.__OB_BOOT_STAGE = "login-required";
    startLogin(app, { onSuccess: bootAfterLogin, login: _transport.login.bind(_transport) });
    return;
  }

  const ritualDone = (() => { try { return sessionStorage.getItem("OMIMA_BOOT_RITUAL_DONE") === "1"; } catch { return false; } })();
  if (!ritualDone) {
    startSplash(app, () => {
      try { sessionStorage.setItem("OMIMA_BOOT_RITUAL_DONE", "1"); } catch {}
      bootAfterLogin();
    });
    return;
  }

  await bootAfterLogin();
}


function createDesignDemoTransport() {
  const demoAgents = [
    { id: 'r2-demo', name: '\u8f6f\u4ef6\u7814\u53d1 Agent', agent_type: 'software', status: 'online', app_id: 'gateway/chat' },
    { id: 'r5-demo', name: '\u8fd0\u7ef4\u90e8\u7f72 Agent', agent_type: 'ops', status: 'busy', app_id: 'gateway/deploy' },
    { id: 'c2-demo', name: '\u5408\u540c\u5ba1\u9605 Agent', agent_type: 'legal', status: 'online', app_id: 'gateway/review' },
  ];
  const demoTasks = [
    { id: 'ob-v23-route-proof', title: '\u901a\u4fe1\u8230 V2.3 \u8fd0\u884c\u6001\u9a8c\u6536', status: 'working', agent_id: 'r2-demo' },
    { id: 'ob-gateway-evidence', title: 'Gateway \u56de\u6267\u4e0e\u8bc1\u636e\u6e7e\u6821\u51c6', status: 'review', agent_id: 'r5-demo' },
    { id: 'ob-design-boundary', title: 'MineRadio \u8fc1\u79fb\u8fb9\u754c\u590d\u6838', status: 'complete', agent_id: 'c2-demo' },
  ];
  return {
    kind: 'design-demo',
    async fetchAgents() { return { agents: demoAgents, tasks: demoTasks }; },
    async fetchSystemLamp() { return { state: 'green', label: 'Gateway ready', ready_agents: 7, total_agents: 9, reason: 'design demo' }; },
    async loadConfig() { return {}; },
    async loginGateway() { return { ok: true }; },
    gatewayStatusListen(cb) { cb({ state: 'ready', has_token: true }); return () => {}; },
    gatewayListen(cb) { setTimeout(() => cb({ type: 'chat', from_agent_id: '\u8f6f\u4ef6\u7814\u53d1 Agent', text: 'V2.3 \u6307\u6325\u8230\u901a\u4fe1\u94fe\u8def\u5df2\u4e0a\u7ebf\u3002\u76ee\u6807\u8231\u3001\u8bc1\u636e\u6e7e\u548c Gateway \u56de\u6267\u6b63\u5728\u540c\u6b65\u3002', conv_id: 'backend_r2-demo', ts: Date.now() }), 900); return () => {}; },
    async gatewaySend({ text, conv_id }) { return { accepted: true, status: 'accepted', event_id: Math.floor(1800 + Math.random() * 900), route: 'gateway/chat', target_connected: true, delivered_to_connections: 1, conv_id, echo: text }; },
    async gatewayReplay() { return []; },
    async fetchChatMessages() { return []; },
    async fetchTaskEvents(task) {
      return [
        { type: 'route', message: `${task.title || task.id} / route bus armed`, ts: Date.now() - 90000 },
        { type: 'tool', message: 'Gateway accepted event and evidence rail updated', ts: Date.now() - 52000 },
        { type: 'complete', message: 'Command screen, target bay, evidence bay verified in cockpit runtime', ts: Date.now() - 12000 },
      ];
    },
    async probeAuth() { return { needsAuth: false }; },
    setOnAuthExpired() {},
  };
}

async function bootAfterLogin() {
  // Clear any previous app content (login page DOM).
  // If we came from startLogin, the container is already cleared by
  // createShell below which sets app.innerHTML. If we came directly
  // (no auth needed), app.innerHTML is still the fallback.
  app.innerHTML = "";

  createShell();
  startPoll();

  try {
    if (_transport) await bootGateway();
  } catch (e) {
    console.warn('[boot] gateway boot failed', e);
  }

  try { maybeShowIosPwaHint(_transport); } catch {}
  window.__OB_BOOT_STAGE = "shell-ready";
}

bootMain().catch((e) => {
  console.error('[boot] fatal', e);
  app.innerHTML = '<div style="padding:24px;color:#f0f1f6;background:#171724;height:100%;font-family:Segoe UI,system-ui">OB boot failed / check client logs and retry</div>';
});
