import { invoke } from "@tauri-apps/api/core";
import logoSvg from "../../icons/ob-glossy-glow.svg?raw";

/* eslint-***REMOVED*** no-undef */
const _ORC_BASE = __ORC_BASE__;

export function startEntry(container, onDashboard, onTimeline, onChat) {
  container.innerHTML = `
<style>
.entry-shell{height:100%;display:flex;flex-direction:column;background:radial-gradient(circle at 42% 18%,rgba(111,91,215,.16),transparent 34%),linear-gradient(145deg,#05050a 0%,#080817 54%,#06050d 100%);color:#f0f1f6}
.entry-topbar{height:56px;display:flex;align-items:center;justify-content:space-between;padding:0 28px;border-bottom:1px solid rgba(196,199,211,.12);background:rgba(8,8,23,.78)}
.entry-brand{display:flex;align-items:center;gap:12px;min-width:0}
.entry-logo{width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center}
.entry-title{font-size:15px;font-weight:750;letter-spacing:0}
.entry-version{font:600 11px var(--font-mono);color:#696b78;margin-left:4px}
.entry-status{display:flex;align-items:center;gap:8px;font:600 12px var(--font-mono);color:#a4a5b2}
.entry-dot{width:7px;height:7px;border-radius:999px;background:#696b78}
.entry-dot.green{background:#64d4c6}.entry-dot.amber{background:#d2aa62}.entry-dot.dim{background:#696b78}
.entry-main{flex:1;min-height:0;overflow:auto;padding:30px 36px 34px}
.entry-wrap{max-width:1180px;margin:0 auto}
.entry-toolbar{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin-bottom:22px}
.entry-kicker{font:700 11px var(--font-mono);letter-spacing:.14em;text-transform:uppercase;color:#9278f2;margin-bottom:8px}
.entry-heading{font-size:28px;line-height:1.1;font-weight:750;letter-spacing:0;color:#f8fafc}
.entry-sub{margin-top:8px;color:#a4a5b2;font-size:13px}
.entry-actions{display:flex;gap:10px;align-items:center;flex-shrink:0}
.entry-action{height:34px;padding:0 13px;border-radius:11px;border:1px solid rgba(196,199,211,.12);background:rgba(12,12,22,.58);color:#a4a5b2;font-size:12px;font-weight:650;cursor:pointer}
.entry-action:hover{border-color:rgba(146,120,242,.30);color:#f0f1f6;background:rgba(146,120,242,.12)}
.agent-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}
.agent-card{height:126px;border-radius:12px;border:1px solid rgba(196,199,211,.12);background:rgba(12,12,22,.58);padding:16px;display:flex;flex-direction:column;justify-content:space-between;transition:border-color .16s,background .16s,transform .16s}
.agent-card.online{cursor:pointer}
.agent-card.online:hover{border-color:rgba(146,120,242,.34);background:rgba(24,22,40,.74);transform:translateY(-1px)}
.agent-card.offline{opacity:.44}
.agent-main{display:flex;gap:12px;min-width:0}
.agent-avatar{width:44px;height:44px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:white;font-weight:750;font-size:14px;flex-shrink:0}
.agent-copy{min-width:0;flex:1}.agent-name{font-size:15px;font-weight:750;color:#f0f1f6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.agent-type-tag{display:inline-block;margin-left:6px;padding:1px 6px;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#b8a8ff;background:rgba(146,120,242,.10);border:1px solid rgba(146,120,242,.20);border-radius:4px;vertical-align:middle}.agent-role{margin-top:4px;font-size:12px;color:#a4a5b2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.agent-id{margin-top:5px;font:600 10px var(--font-mono);color:#696b78}
.agent-foot{display:flex;align-items:center;justify-content:space-between;gap:10px}
.agent-badge{height:24px;padding:0 9px;border-radius:999px;display:inline-flex;align-items:center;font-size:12px;font-weight:700;border:1px solid transparent}
.agent-badge.online{color:#6ee7ad;background:rgba(56,201,139,.10);border-color:rgba(56,201,139,.22)}
.agent-badge.busy{color:#f2c96d;background:rgba(217,164,65,.10);border-color:rgba(217,164,65,.22)}
.agent-badge.offline{color:#8b5f63;background:rgba(239,125,125,.07);border-color:rgba(239,125,125,.13)}
.agent-open{font-size:12px;font-weight:750;color:#b8a8ff}
.entry-empty{height:340px;border:1px dashed rgba(148,163,184,.18);border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#7b8b98;text-align:center}
.entry-spinner{width:26px;height:26px;border-radius:50%;border:2px solid rgba(146,120,242,.16);border-top-color:#9278f2;animation:entry-spin .75s linear infinite}
@keyframes entry-spin{to{transform:rotate(360deg)}}
@media(max-width:760px){.entry-topbar{padding:0 16px}.entry-main{padding:22px 16px}.entry-toolbar{align-items:flex-start;flex-direction:column}.entry-actions{width:100%}.entry-action{flex:1}.agent-grid{grid-template-columns:1fr}}
</style>

<div class="entry-shell">
  <header class="entry-topbar">
    <div class="entry-brand">
      <span class="entry-logo">${logoSvg}</span>
      <span class="entry-title">掌斡</span>
      <span class="entry-version">v0.3</span>
    </div>
    <div class="entry-status">
      <span id="conn-dot" class="entry-dot"></span>
      <span id="conn-label">连接中</span>
    </div>
  </header>

  <main class="entry-main">
    <div class="entry-wrap">
      <section class="entry-toolbar">
        <div>
          <div class="entry-kicker">omima中台</div>
          <h1 class="entry-heading">选择协作席位</h1>
          <p class="entry-sub" id="hero-sub">正在读取已注册 Agent。</p>
        </div>
        <div class="entry-actions">
          <button id="btn-dashboard" class="entry-action">运行看板</button>
          <button id="btn-timeline" class="entry-action">事件复盘</button>
        </div>
      </section>
      <div id="agent-area" class="entry-empty">
        <div class="entry-spinner"></div>
        <div>正在扫描 Agent</div>
      </div>
    </div>
  </main>
</div>`;

  const area = container.querySelector("#agent-area");
  const connDot = container.querySelector("#conn-dot");
  const connLabel = container.querySelector("#conn-label");
  const heroSub = container.querySelector("#hero-sub");
  let pollTimer = null;
  let lastAgents = [];

  function esc(s) {
    if (!s) return "-";
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function avatarInitials(name) {
    if (!name) return "?";
    const cleaned = String(name).replace(/[^一-龥a-zA-Z0-9]/g, "");
    if (cleaned.length >= 2) return cleaned.slice(0, 2).toUpperCase();
    return (cleaned[0] || name[0] || "?").toUpperCase();
  }

  const _PALETTE = ["#4cc9d8", "#6ee7ad", "#f87171", "#60a5fa", "#f2c96d"];
  function stringToColor(str) {
    let h = 0;
    for (let i = 0; i < String(str).length; i++) h = String(str).charCodeAt(i) + ((h << 5) - h);
    return _PALETTE[Math.abs(h) % _PALETTE.length];
  }

  function statusClass(s) {
    if (s === "online" || s === "healthy") return "online";
    if (s === "busy" || s === "working" || s === "degraded") return "busy";
    return "offline";
  }

  function isVisibleAgent(agent) {
    const name = String(agent?.name || "");
    const atype = String(agent?.agent_type || "");
    const bstat = String(agent?.binding_status || "ready"); // backward compat: missing = assume ready
    return agent?.status !== "***REMOVED***d"
      && name !== "test-onboard"
      && name !== "O4"
      && atype !== "generic"
      && atype !== "shell"
      && bstat !== "failed";  // hide agents whose binding check failed
  }

  const ROLE_MAP = {
    C2: "合同与法律事务",
    R2: "软件研发与代码审查",
    R4: "架构设计与技术方案",
    R5: "运维部署与基础设施",
    "scc-jd-ecs": "远程开发与服务器管理",
    老何: "远程开发与服务器管理",
  };

  function agentRole(name, agent) {
    return ROLE_MAP[name] || agent.role || agent.type || "协作席位";
  }

  function renderAgents(agents) {
    const visible = (agents || []).filter(isVisibleAgent);
    if (visible.length === 0) {
      area.className = "entry-empty";
      area.innerHTML = `
        <div>暂无可用 Agent</div>
        <button id="retry-btn" class="entry-action">重新扫描</button>`;
      area.querySelector("#retry-btn").addEventListener("click", () => loadAgents());
      return;
    }

    area.className = "agent-grid";
    area.innerHTML = "";

    for (const a of visible) {
      const sc = statusClass(a.status);
      const isOnline = sc === "online" || sc === "busy";
      const name = a.name || "未命名";
      const color = isOnline ? stringToColor(name || a.id || "agent") : "#334155";
      const statusText = sc === "online" ? "在线" : sc === "busy" ? "工作中" : "离线";
      const shortId = String(a.id || "").slice(-8) || "-";

      const card = document.createElement("article");
      card.className = `agent-card ${isOnline ? "online" : "offline"}`;
      const typeLabel = (a.agent_type || "").replace(/_/g, " ");
      card.innerHTML = `
        <div class="agent-main">
          <div class="agent-avatar" style="background:${color}">${esc(avatarInitials(name))}</div>
          <div class="agent-copy">
            <div class="agent-name">${esc(name)}<span class="agent-type-tag">${esc(typeLabel)}</span></div>
            <div class="agent-role">${esc(agentRole(name, a))}</div>
            <div class="agent-id">#${esc(shortId)}</div>
          </div>
        </div>
        <div class="agent-foot">
          <span class="agent-badge ${sc}">${statusText}</span>
          ${isOnline ? `<span class="agent-open">对话</span>` : `<span class="agent-id">offline</span>`}
        </div>`;

      if (isOnline) {
        card.addEventListener("click", () => {
          clearPoll();
          if (typeof onChat === "function") onChat(a);
        });
      }
      area.appendChild(card);
    }
  }

  async function loadAgents() {
    try {
      let agents;
      try {
        const result = await invoke("fetch_orchestrator_data");
        agents = result.agents || [];
      } catch {
        const resp = await fetch(`${_ORC_BASE}/agents`, {
          method: "GET",
          headers: { Accept: "application/json" },
          mode: "cors",
          credentials: "omit",
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
        const data = await resp.json();
        agents = Array.isArray(data) ? data : (data?.agents ?? []);
      }

      lastAgents = agents;
      const visibleAgents = agents.filter(isVisibleAgent);
      const onlineCount = visibleAgents.filter((a) => ["online", "healthy", "busy", "working", "degraded"].includes(a.status)).length;

      connDot.className = `entry-dot ${onlineCount > 0 ? "green" : visibleAgents.length > 0 ? "amber" : "dim"}`;
      connLabel.textContent = visibleAgents.length > 0 ? `${onlineCount} 在线 · ${visibleAgents.length} 已注册` : "已连接 · 无 Agent";
      heroSub.textContent = visibleAgents.length > 0
        ? `${onlineCount} 个在线，${visibleAgents.length} 个已注册。`
        : "暂无已注册 Agent。";

      renderAgents(visibleAgents);
    } catch (e) {
      connDot.className = "entry-dot amber";
      connLabel.textContent = "编排器离线";
      if (!lastAgents || lastAgents.length === 0) {
        area.className = "entry-empty";
        area.innerHTML = `
          <div>无法读取 Agent</div>
          <div style="font:600 11px var(--font-mono);color:#64748b">${esc(String(e).slice(0, 80))}</div>
          <button id="retry-btn" class="entry-action">重试</button>`;
        area.querySelector("#retry-btn").addEventListener("click", () => loadAgents());
      }
    }
  }

  function startPoll() {
    loadAgents();
    pollTimer = setInterval(loadAgents, 5000);
  }

  function clearPoll() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  container.querySelector("#btn-dashboard").addEventListener("click", () => {
    clearPoll();
    if (typeof onDashboard === "function") onDashboard();
  });

  container.querySelector("#btn-timeline").addEventListener("click", () => {
    clearPoll();
    if (typeof onTimeline === "function") onTimeline();
  });

  startPoll();
  return { clearPoll };
}
