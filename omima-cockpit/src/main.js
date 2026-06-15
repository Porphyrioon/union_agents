import "./global.css";
import { startSplash } from "./splash.js";
import { startDashboard } from "./dashboard.js";
import { startWizard } from "./wizard.js";
import { startTimeline } from "./timeline.js";
import { startChat, initGatewayReceive } from "./chat.js";
import logoSvg from "../../icons/ob-glossy-glow.svg?raw";

/* eslint-***REMOVED*** no-undef */
const _ORC_BASE = __ORC_BASE__;

const app = document.getElementById("app");
let _invoke = null;
let _chatInst = null;
let _selectedId = null;
let _pollTimer = null;
let _mainEl = null;
let _listEl = null;
let _dotEl = null;
let _connTxtEl = null;

// ── palette & helpers ─────────────────────────────────────
const _PAL = ['#4cc9d8', '#6ee7ad', '#f87171', '#60a5fa', '#f2c96d'];
function pal(str) {
  let h = 0;
  for (let i = 0; i < String(str).length; i++) h = String(str).charCodeAt(i) + ((h << 5) - h);
  return _PAL[Math.abs(h) % _PAL.length];
}
function initials(name) {
  const c = String(name || '').replace(/[^一-龥a-zA-Z0-9]/g, '');
  return (c.slice(0, 2) || String(name || '?').slice(0, 2)).toUpperCase();
}
const ROLE = {
  C2: '合同与法律事务', R2: '软件研发', R4: '架构设计',
  R5: '运维部署', 'scc-jd-ecs': '服务器管理', '老何': '架构/服务器',
};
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
  try {
    if (_invoke) {
      try { const r = await _invoke('fetch_orchestrator_data'); return r.agents || []; } catch {}
    }
    const resp = await fetch(`${_ORC_BASE}/agents`, {
      headers: { Accept: 'application/json' }, mode: 'cors', credentials: 'omit',
    });
    if (!resp.ok) return [];
    const d = await resp.json();
    return Array.isArray(d) ? d : d?.agents ?? [];
  } catch { return []; }
}

// ── sidebar rendering ─────────────────────────────────────
function renderList(agents) {
  if (!_listEl) return;
  const vis = (agents || []).filter(isVisible);
  try { window.__ZHANGWO_AGENTS = vis; } catch {}
  const online = vis.filter(a => dotClass(a.status) !== 'offline').length;

  if (_dotEl) _dotEl.className = 'ob-conn-dot' + (online > 0 ? ' green' : vis.length > 0 ? ' amber' : '');
  if (_connTxtEl) _connTxtEl.textContent = vis.length ? `${online} / ${vis.length}` : '';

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
    const color = isOn ? pal(a.name || a.id || '') : '#2d3748';
    const ini = initials(a.name || '');
    const role = ROLE[a.name] || a.role || a.type || '';

    const el = document.createElement('div');
    el.className = `ob-item${isOn ? ' can-click' : ' dim'}${_selectedId === a.id ? ' selected' : ''}`;
    el.dataset.id = a.id;
    el.innerHTML = `
      <div class="ob-av-wrap">
        <div class="ob-av" style="background:${color}">${ini}</div>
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
  const load = async () => renderList(await fetchAgents());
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
    _chatInst = startChat(_mainEl, {});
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
      <div class="ob-welcome-ico">⚡</div>
      <p class="ob-welcome-text">选择左侧 Agent 开始协作</p>
      <p class="ob-welcome-hint">在线 Agent 可直接发消息</p>
    </div>`;
}

function openDashboard() {
  if (_chatInst?.clearAgent) try { _chatInst.clearAgent(); } catch {}
  _chatInst = null; _selectedId = null;
  _listEl?.querySelectorAll('.ob-item').forEach(el => el.classList.remove('selected'));
  _mainEl.innerHTML = '';
  _mainEl._onBack = clearMain;
  startDashboard(_mainEl, () => openTimeline());
}

function openTimeline() {
  if (_chatInst?.clearAgent) try { _chatInst.clearAgent(); } catch {}
  _chatInst = null; _selectedId = null;
  _listEl?.querySelectorAll('.ob-item').forEach(el => el.classList.remove('selected'));
  _mainEl.innerHTML = '';
  _mainEl._onTimelineBack = clearMain;
  _mainEl._onBack = clearMain;
  startTimeline(_mainEl);
}

// ── shell ─────────────────────────────────────────────────
function createShell() {
  app.innerHTML = `
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{
  --ob1:#05050a;--ob2:#080817;--ob3:#11101d;--ob5:#181628;
  --b1:rgba(196,199,211,.12);--b2:rgba(218,222,235,.22);
  --t1:#f0f1f6;--t2:#a4a5b2;--t3:#696b78;
  --ac:#9278f2;--cyan:#64d4c6;--gr:#79d69d;--am:#d2aa62;--er:#e56d67;
  --fs:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  --fm:"SF Mono","Cascadia Code","Fira Code","Consolas",monospace;
}
html,body,#app{height:100%;overflow:hidden}
.ob-shell{display:flex;height:100%;background:radial-gradient(circle at 42% 18%,rgba(111,91,215,.18),transparent 34%),linear-gradient(145deg,#05050a 0%,#080817 48%,#06050d 100%);color:var(--t1);font-family:var(--fs);-webkit-font-smoothing:antialiased}
/* sidebar */
.ob-sidebar{width:260px;flex-shrink:0;display:flex;flex-direction:column;background:rgba(8,8,23,.78);border-right:1px solid var(--b1);position:relative}
.ob-sidebar::before{content:'';position:absolute;inset:52px 0 0;background-image:linear-gradient(rgba(194,198,208,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.045) 1px,transparent 1px),linear-gradient(rgba(194,198,208,.020) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.020) 1px,transparent 1px);background-size:16px 16px,16px 16px,4px 4px,4px 4px;pointer-events:none;opacity:.55}
.ob-brand{height:52px;padding:0 14px;display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--b1);background:rgba(7,7,14,.72);flex-shrink:0;position:relative;z-index:1}
.ob-logo{width:22px;height:22px;display:flex;align-items:center;flex-shrink:0}.ob-logo svg{width:22px;height:22px}
.ob-brand-name{font-size:14px;font-weight:750;letter-spacing:-.01em;color:var(--t1)}
.ob-brand-tag{font:600 10px var(--fm);color:var(--t2)}
.ob-conn{margin-left:auto;display:flex;align-items:center;gap:4px}
.ob-conn-dot{width:6px;height:6px;border-radius:999px;background:var(--t3);flex-shrink:0}
.ob-conn-dot.green{background:var(--cyan);box-shadow:0 0 10px rgba(100,212,198,.24)}.ob-conn-dot.amber{background:var(--am)}
.ob-conn-txt{font:600 11px var(--fm);color:var(--t3);white-space:nowrap;overflow:hidden;max-width:52px;text-overflow:ellipsis}
.ob-agent-scroll{flex:1;min-height:0;overflow-y:auto;padding:8px;position:relative;z-index:1}
.ob-agent-scroll::-webkit-scrollbar{width:3px}
.ob-agent-scroll::-webkit-scrollbar-thumb{background:var(--b2);border-radius:2px}
.ob-list-empty{padding:20px 14px;color:var(--t3);font-size:12px;text-align:center}
.ob-item{display:flex;align-items:center;gap:9px;padding:8px 10px;position:relative;transition:background .12s,border-color .12s;user-select:none;border:1px solid transparent;border-radius:12px;background:rgba(12,12,22,.24);margin-bottom:6px}
.ob-item.can-click{cursor:pointer}
.ob-item.can-click:hover{background:rgba(24,22,40,.72);border-color:var(--b1)}
.ob-item.selected{background:rgba(146,120,242,.13);border-color:rgba(146,120,242,.30)}
.ob-item.selected::before{content:'';position:absolute;left:4px;top:9px;bottom:9px;width:3px;background:var(--ac);border-radius:999px}
.ob-av-wrap{position:relative;flex-shrink:0}
.ob-av{width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:750;font-size:11px;box-shadow:inset 0 1px 0 rgba(255,255,255,.10)}
.ob-av-badge{position:absolute;bottom:-1px;right:-1px;width:9px;height:9px;border-radius:999px;border:2px solid #080817}
.ob-av-badge.online{background:var(--cyan)}.ob-av-badge.busy{background:var(--am)}.ob-av-badge.offline{background:var(--t3)}
.ob-item-info{flex:1;min-width:0}
.ob-item-name{font-size:13px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--t1)}
.ob-item-role{font-size:11px;color:var(--t3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
.ob-item.dim .ob-av{opacity:.3}.ob-item.dim .ob-item-name,.ob-item.dim .ob-item-role{color:var(--t3)}
.ob-sidebar-nav{flex-shrink:0;border-top:1px solid var(--b1);padding:8px;position:relative;z-index:1;background:rgba(8,8,23,.70)}
.ob-nav-btn{width:100%;height:34px;padding:0 10px;border-radius:11px;border:1px solid var(--b1);background:rgba(12,12,22,.42);color:var(--t2);font:650 12px var(--fs);cursor:pointer;display:flex;align-items:center;gap:7px;transition:all .12s;margin-top:6px}
.ob-nav-btn:hover{background:rgba(146,120,242,.12);border-color:rgba(146,120,242,.25);color:var(--t1)}
/* main */
.ob-main{flex:1;min-width:0;display:flex;flex-direction:column;background-image:linear-gradient(rgba(194,198,208,.050) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.050) 1px,transparent 1px),linear-gradient(rgba(194,198,208,.022) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.022) 1px,transparent 1px),radial-gradient(circle at 52% 34%,rgba(111,91,215,.12),transparent 28%);background-size:16px 16px,16px 16px,4px 4px,4px 4px,auto;background-color:transparent}
.ob-welcome{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center}
.ob-welcome-ico{font-size:32px;color:var(--ac);opacity:.65}
.ob-welcome-text{font-size:14px;color:var(--t2)}
.ob-welcome-hint{font:600 11px var(--fm);color:var(--t3)}
.ob-spin{width:20px;height:20px;border-radius:50%;border:2px solid rgba(76,201,216,.15);border-top-color:var(--ac);animation:ob-spin .7s linear infinite;margin:16px auto}
@keyframes ob-spin{to{transform:rotate(360deg)}}
</style>
<div class="ob-shell">
  <aside class="ob-sidebar">
    <div class="ob-brand">
      <span class="ob-logo">${logoSvg}</span>
      <span class="ob-brand-name">掌斡</span>
      <span class="ob-brand-tag">omima中台</span>
      <div class="ob-conn">
        <span class="ob-conn-dot" id="ob-dot"></span>
        <span class="ob-conn-txt" id="ob-conn-txt"></span>
      </div>
    </div>
    <div class="ob-agent-scroll" id="ob-agent-list">
      <div><div class="ob-spin"></div></div>
    </div>
    <div class="ob-sidebar-nav">
      <button class="ob-nav-btn" id="ob-btn-dash">运行看板</button>
      <button class="ob-nav-btn" id="ob-btn-tl">事件复盘</button>
    </div>
  </aside>
  <div class="ob-main" id="ob-main">
    <div class="ob-welcome">
      <div class="ob-welcome-ico">⚡</div>
      <p class="ob-welcome-text">选择左侧 Agent 开始协作</p>
      <p class="ob-welcome-hint">左侧是工作区，右侧会进入任务发布与聊天流</p>
    </div>
  </div>
</div>`;

  _mainEl = document.getElementById('ob-main');
  _listEl = document.getElementById('ob-agent-list');
  _dotEl = document.getElementById('ob-dot');
  _connTxtEl = document.getElementById('ob-conn-txt');
  document.getElementById('ob-btn-dash').addEventListener('click', openDashboard);
  document.getElementById('ob-btn-tl').addEventListener('click', openTimeline);
}

// ── gateway boot ──────────────────────────────────────────
async function bootGateway() {
  if (!_invoke) return;
  let cfg = null;
  try { cfg = await _invoke('load_config'); } catch {}
  const pw = cfg?.ai?.remote?.gateway_password || '';
  const un = cfg?.ai?.remote?.gateway_username || 'admin';
  if (pw) {
    for (let i = 1; i <= 5; i++) {
      try { await _invoke('login_gateway', { username: un, password: pw }); break; }
      catch { await new Promise(r => setTimeout(r, i * 1000)); }
    }
  }
  try { await initGatewayReceive(); } catch {}
}

// ── start ─────────────────────────────────────────────────
startSplash(app, async () => {
  try {
    const mod = await import('@tauri-apps/api/core');
    _invoke = mod.invoke;
    const hasConfig = await _invoke('check_config_exists');
    if (hasConfig) {
      await bootGateway();
      createShell();
      startPoll();
    } else {
      app.innerHTML = '';
      startWizard(app, async () => { await bootGateway(); createShell(); startPoll(); });
    }
  } catch (e) {
    console.warn('[boot]', e);
    createShell();
    startPoll();
  }
});
