import logoSvg from "../../icons/ob-glossy-glow.svg?raw";

/* eslint-***REMOVED*** no-undef */

export function startEntry(container, onDashboard, onTimeline, onChat, transport) {
  container.innerHTML = `
<style>
.entry-shell{height:100%;display:flex;flex-direction:column;background:radial-gradient(circle at 42% 18%,var(--ac-soft),transparent 34%),linear-gradient(145deg,var(--bg-1) 0%,var(--bg-2) 54%,var(--bg-1) 100%);color:var(--t1)}
.entry-topbar{height:56px;display:flex;align-items:center;justify-content:space-between;padding:0 28px;border-bottom:1px solid var(--b1);background:var(--bg-translucent)}
.entry-brand{display:flex;align-items:center;gap:12px;min-width:0}
.entry-logo{width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center}
.entry-title{font-family:var(--fd);font-size:15px;font-weight:750;letter-spacing:0}
.entry-version{font:600 11px var(--fm);color:var(--t3);margin-left:4px}
.entry-status{display:flex;align-items:center;gap:8px;font:600 12px var(--fm);color:var(--t2)}
.entry-dot{width:7px;height:7px;border-radius:999px;background:var(--t3)}
.entry-dot.green{background:var(--ok)}.entry-dot.amber{background:var(--warn)}.entry-dot.dim{background:var(--t3)}
.entry-main{flex:1;min-height:0;overflow:auto;padding:30px 36px 34px}
.entry-wrap{max-width:1180px;margin:0 auto}
.entry-toolbar{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin-bottom:22px}
.entry-kicker{font:700 11px var(--fm);letter-spacing:.14em;text-transform:uppercase;color:var(--ac);margin-bottom:8px}
.entry-heading{font-family:var(--fd);font-size:28px;line-height:1.1;font-weight:750;letter-spacing:0;color:var(--t1)}
.entry-sub{margin-top:8px;color:var(--t2);font-size:13px}
.entry-actions{display:flex;gap:10px;align-items:center;flex-shrink:0}
.entry-action{height:34px;padding:0 13px;border-radius:var(--r-md);border:1px solid var(--b1);background:var(--bg-translucent-soft);color:var(--t2);font-size:12px;font-weight:650;cursor:pointer;transition:all var(--dur-fast) var(--ease)}
.entry-action:hover{border-color:var(--ac-mid);color:var(--t1);background:var(--ac-soft)}
.agent-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}
.agent-card{height:126px;border-radius:var(--r-md);border:1px solid var(--b1);background:var(--bg-translucent-soft);padding:16px;display:flex;flex-direction:column;justify-content:space-between;transition:border-color .16s,background .16s,transform .16s}
.agent-card.online{cursor:pointer}
.agent-card.online:hover{border-color:var(--ac-mid);background:rgba(24,22,40,.74);transform:translateY(-1px)}
.agent-card.offline{opacity:.44}
.agent-main{display:flex;gap:12px;min-width:0}
.agent-avatar{width:44px;height:44px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:760;font-size:14px;letter-spacing:.02em;flex-shrink:0;transition:background var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}
.agent-avatar.on{background:var(--bg-3);color:var(--t1);box-shadow:inset 0 1px 0 rgba(255,255,255,.10),inset 0 -1px 0 rgba(0,0,0,.20)}
.agent-avatar.off{background:rgba(255,255,255,.04);color:var(--t3);box-shadow:inset 0 1px 0 rgba(255,255,255,.04)}
.agent-copy{min-width:0;flex:1}.agent-name{font-size:15px;font-weight:750;color:var(--t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.agent-type-tag{display:inline-block;margin-left:6px;padding:1px 6px;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--ac-bright);background:var(--ac-soft);border:1px solid var(--ac-mid);border-radius:4px;vertical-align:middle}.agent-role{margin-top:4px;font-size:12px;color:var(--t2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.agent-id{margin-top:5px;font:600 10px var(--fm);color:var(--t3)}
.agent-foot{display:flex;align-items:center;justify-content:space-between;gap:10px}
.agent-badge{height:24px;padding:0 9px;border-radius:var(--r-pill);display:inline-flex;align-items:center;font-size:12px;font-weight:700;border:1px solid transparent}
.agent-badge.online{color:var(--ok-text);background:var(--ok-soft);border-color:var(--ok-mid)}
.agent-badge.busy{color:var(--warn);background:var(--warn-soft);border-color:var(--warn-soft)}
.agent-badge.offline{color:#8b5f63;background:var(--err-soft);border-color:var(--err-soft)}
.agent-open{font-size:12px;font-weight:750;color:var(--ac-bright)}
.entry-empty{height:340px;border:1px dashed rgba(148,163,184,.18);border-radius:var(--r-sm);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#7b8b98;text-align:center}
.entry-spinner{width:26px;height:26px;border-radius:50%;border:2px solid var(--ac-soft);border-top-color:var(--ac);animation:entry-spin .75s linear infinite}
@keyframes entry-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion: reduce){.entry-spinner{animation-duration:1.5s}}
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

  // Single-tone avatar — status shown by badge, not fill. Trae-style.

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
      const statusText = sc === "online" ? "在线" : sc === "busy" ? "工作中" : "离线";
      const shortId = String(a.id || "").slice(-8) || "-";

      const card = document.createElement("article");
      card.className = `agent-card ${isOnline ? "online" : "offline"}`;
      const typeLabel = (a.agent_type || "").replace(/_/g, " ");
      card.innerHTML = `
        <div class="agent-main">
          <div class="agent-avatar ${isOnline ? "on" : "off"}">${esc(avatarInitials(name))}</div>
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
      if (transport) {
        const result = await transport.fetchAgents();
        agents = result.agents || [];
      } else {
        const resp = await fetch(`/api/orchestrator/agents`, {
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
