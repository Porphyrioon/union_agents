const ORC_FALLBACK = "http://111.228.42.18:8000";
const GW_FALLBACK = "http://111.228.42.18:8001";

export function startDashboard(container, _onTimeline, transport) {
  container.innerHTML = `
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
.dash-page{height:100%;display:flex;flex-direction:column;color:var(--t1);font-family:var(--fs);background:radial-gradient(circle at 44% 20%,var(--ac-soft),transparent 34%),linear-gradient(145deg,var(--bg-1) 0%,var(--bg-2) 54%,var(--bg-1) 100%);position:relative;overflow:hidden}
/* Low-pixel dot matrix — coarse 28px grid, brand-tinted 1px dots, masked to vignette. */
.dash-page::before{content:"";position:absolute;inset:0;background-image:radial-gradient(circle,rgba(168,154,251,.10) 1px,transparent 1.4px);background-size:28px 28px;background-position:0 0;-webkit-mask-image:radial-gradient(ellipse 80% 65% at 50% 30%,#000 25%,transparent 100%);mask-image:radial-gradient(ellipse 80% 65% at 50% 30%,#000 25%,transparent 100%);pointer-events:none;z-index:0}
.dash-top{height:54px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;border-bottom:1px solid var(--b1);background:var(--bg-translucent);position:relative;z-index:1}
.dash-brand{display:flex;align-items:baseline;gap:10px;cursor:pointer}
.dash-back{font:700 12px var(--fm);color:var(--t3)}
.dash-title{font-size:15px;font-weight:780;color:var(--t1)}
.dash-subtitle{font:650 11px var(--fm);color:var(--t3)}
.dash-meta{display:flex;gap:14px;align-items:center;font:650 11px var(--fm);color:var(--t3)}
.dash-dot{width:6px;height:6px;border-radius:999px;background:var(--ok);box-shadow:0 0 10px var(--ok-mid)}
.dash-body{position:relative;z-index:1;flex:1;min-height:0;display:grid;grid-template-columns:minmax(520px,1fr) 340px;gap:14px;padding:14px;overflow:hidden}
.dash-left,.dash-right{min-height:0;display:flex;flex-direction:column;gap:12px}
.dash-card{position:relative;border:1px solid var(--b1);background:radial-gradient(circle,rgba(168,154,251,.045) 1px,transparent 1.4px) 0 0/14px 14px,linear-gradient(180deg,rgba(24,22,40,.72),rgba(11,10,22,.66));box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 20px 60px rgba(0,0,0,.22);border-radius:14px;overflow:hidden}
.dash-card::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,8,23,.30),transparent 30%,transparent 70%,rgba(8,8,23,.45));pointer-events:none;z-index:0}
.dash-card>*{position:relative;z-index:1}
.dash-card-head{height:42px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;border-bottom:1px solid var(--b1);background:linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,0));position:relative;z-index:1}
.dash-card-title{font-size:13px;font-weight:760;color:var(--t1)}
.dash-card-note{font:650 11px var(--fm);color:var(--t3)}
.dash-list{padding:10px;display:flex;flex-direction:column;gap:8px;overflow:auto}
.dash-list::-webkit-scrollbar{width:3px}.dash-list::-webkit-scrollbar-thumb{background:var(--b2);border-radius:2px}
.dash-row{min-height:50px;border:1px solid var(--b1);background:rgba(12,12,22,.54);border-radius:12px;padding:10px 11px;display:flex;align-items:center;gap:10px}
.row-light{width:7px;height:7px;border-radius:999px;background:var(--t3);flex-shrink:0}
.row-light.online,.row-light.done{background:var(--ok);box-shadow:0 0 10px var(--ok-mid)}
.row-light.busy,.row-light.running{background:var(--warn)}
.row-light.error,.row-light.failed{background:var(--err)}
.row-main{min-width:0;flex:1}.row-title{font-size:13px;font-weight:720;color:var(--t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.row-sub{margin-top:3px;font:650 11px var(--fm);color:var(--t3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row-tag{height:24px;display:inline-flex;align-items:center;padding:0 9px;border-radius:999px;border:1px solid var(--b1);color:var(--t2);font:750 11px var(--fm)}
.dash-actions{display:flex;gap:8px;padding:10px;border-top:1px solid var(--b1)}
.dash-btn{height:34px;padding:0 12px;border-radius:11px;border:1px solid var(--b1);background:rgba(12,12,22,.58);color:var(--t2);font:750 12px var(--fs);cursor:pointer}
.dash-btn:hover{border-color:rgba(146,120,242,.30);background:rgba(146,120,242,.12);color:var(--t1)}
@media(max-width:1100px){.dash-body{grid-template-columns:1fr}.dash-right{display:grid;grid-template-columns:1fr 1fr}}
</style>
<div class="dash-page">
  <header class="dash-top">
    <div class="dash-brand" id="dash-back"><span class="dash-back">返回</span><span class="dash-title">掌斡运行看板</span><span class="dash-subtitle">omima中台</span></div>
    <div class="dash-meta"><span class="dash-dot"></span><span id="dash-clock">同步中</span><span id="dash-agent-count">0 Agent</span></div>
  </header>
  <main class="dash-body">
    <section class="dash-left">
      <section class="dash-card" style="min-height:0;flex:1">
        <div class="dash-card-head"><div class="dash-card-title">Agent 状态</div><div class="dash-card-note" id="agent-note">实时</div></div>
        <div class="dash-list" id="agent-list"></div>
      </section>
    </section>
    <aside class="dash-right">
      <section class="dash-card" style="min-height:148px;flex:0 0 148px">
        <div class="dash-card-head"><div class="dash-card-title">边界清单</div><div class="dash-card-note" id="boundary-state">待同步</div></div>
        <div class="dash-list" id="boundary-list"></div>
      </section>
      <section class="dash-card" style="min-height:0;flex:1">
        <div class="dash-card-head"><div class="dash-card-title">近期任务</div><div class="dash-card-note">轻量待办</div></div>
        <div class="dash-list" id="task-list"></div>
        <div class="dash-actions"><button class="dash-btn" id="btn-refresh">刷新</button></div>
      </section>
    </aside>
  </main>
</div>`;

  container.querySelector("#dash-back").addEventListener("click", () => {
    container.innerHTML = "";
    if (container._onBack) container._onBack();
  });
  container.querySelector("#btn-refresh").addEventListener("click", () => refresh(transport));

  refresh(transport);
}

async function readOrchestrator(transport) {
  if (transport) {
    try {
      return await transport.fetchAgents();
    } catch {}
  }
  try {
    const cachedAgents = Array.isArray(window.__ZHANGWO_AGENTS) ? window.__ZHANGWO_AGENTS : [];
    const cachedTasks = Array.isArray(window.__ZHANGWO_TASKS) ? window.__ZHANGWO_TASKS : [];
    if (cachedAgents.length || cachedTasks.length) return { agents: cachedAgents, tasks: cachedTasks, devFallback: true };
  } catch {}
  try {
    const resp = await fetch(`${ORC_FALLBACK}/agents`, { headers: { Accept: "application/json" } });
    const agents = resp.ok ? await resp.json() : [];
    return { agents: Array.isArray(agents) ? agents : agents?.agents || [], tasks: [], devFallback: true };
  } catch {
    return { agents: [], tasks: [], devFallback: true };
  }
}

async function readBoundary(transport) {
  if (transport?.kind === 'design-demo') return { gateway: { ok: true, value: { state: 'ready' } }, orchestrator: { ok: true, value: { state: 'ready' } } };
  const gateway = fetchJSON(`${GW_FALLBACK}/boundary`);
  const orchestrator = fetchJSON(`${ORC_FALLBACK}/boundary`);
  const [gatewayResult, orchestratorResult] = await Promise.allSettled([gateway, orchestrator]);
  return {
    gateway: settleValue(gatewayResult),
    orchestrator: settleValue(orchestratorResult),
  };
}

async function fetchJSON(url) {
  const resp = await fetch(url, { headers: { Accept: "application/json" } });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return await resp.json();
}

function settleValue(result) {
  if (result.status === "fulfilled") return { ok: true, value: result.value };
  return { ok: false, error: String(result.reason || "request failed") };
}

async function refresh(transport) {
  const root = document;
  const clock = root.querySelector("#dash-clock");
  if (clock) clock.textContent = new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });

  try {
    const boundaryPromise = readBoundary(transport);
    const data = await readOrchestrator(transport);
    const boundary = await boundaryPromise;
    const agents = Array.isArray(data?.agents) ? data.agents : [];
    const tasks = Array.isArray(data?.tasks) ? data.tasks : [];
    try { window.__ZHANGWO_TASKS = tasks; } catch {}
    const visibleAgents = agents.filter((a) => a?.status !== "***REMOVED***d");

    setText("#dash-agent-count", data?.devFallback ? "开发预览" : `${visibleAgents.length} Agent`);
    renderBoundary(boundary);
    renderAgents(visibleAgents);
    renderTasks(tasks, data?.devFallback);
  } catch (e) {
    setText("#dash-clock", "连接异常");
    renderEmpty("#agent-list", "暂时无法读取 Agent");
    renderEmpty("#task-list", String(e).slice(0, 80));
  }
}

function setText(selector, text) {
  const el = document.querySelector(selector);
  if (el) el.textContent = text;
}

function renderAgents(agents) {
  const list = document.querySelector("#agent-list");
  if (!list) return;
  if (!agents.length) return renderEmpty("#agent-list", "暂无 Agent");
  list.innerHTML = agents.slice(0, 8).map((a) => {
    const cls = statusClass(a.status);
    const name = escapeHtml(a.name || a.id || "未命名");
    const role = escapeHtml(a.agent_type || a.type || a.capabilities?.join?.(" / ") || a.role || "协作席位");
    return `<div class="dash-row"><span class="row-light ${cls}"></span><div class="row-main"><div class="row-title">${name}</div><div class="row-sub">${role}</div></div><span class="row-tag">${statusLabel(a.status)}</span></div>`;
  }).join("");
}

function renderTasks(tasks, devFallback = false) {
  const list = document.querySelector("#task-list");
  if (!list) return;
  if (devFallback && !tasks.length) return renderEmpty("#task-list", "掌斡客户端内读取任务");
  if (!tasks.length) return renderEmpty("#task-list", "暂无任务");
  list.innerHTML = tasks.slice(0, 8).map((t) => {
    const cls = statusClass(t.status);
    const title = escapeHtml(t.title || t.name || t.id || "未命名任务");
    const sub = escapeHtml(t.agent_id || t.created_by || t.id || "待分配");
    return `<div class="dash-row"><span class="row-light ${cls}"></span><div class="row-main"><div class="row-title">${title}</div><div class="row-sub">${sub}</div></div><span class="row-tag">${statusLabel(t.status)}</span></div>`;
  }).join("");
}

function renderBoundary(boundary) {
  const gatewayOK = !!boundary?.gateway?.ok;
  const orchestratorOK = !!boundary?.orchestrator?.ok;
  const allOK = gatewayOK && orchestratorOK;
  setText("#boundary-state", allOK ? "已发布" : gatewayOK || orchestratorOK ? "部分发布" : "待部署");

  const gatewayDetail = boundaryDetail(boundary?.gateway, "Gateway /boundary");
  const orchestratorDetail = boundaryDetail(boundary?.orchestrator, "Orchestrator /boundary");
  const externalRelation = findExternalRelation(boundary?.gateway?.value) || findExternalRelation(boundary?.orchestrator?.value) || "外部参考隔离";
  const rows = [
    boundaryRow("Gateway 边界", gatewayOK, gatewayDetail),
    boundaryRow("Orchestrator 边界", orchestratorOK, orchestratorDetail),
    boundaryRow("Lark CLI / 飞书云", true, externalRelation),
  ];
  const list = document.querySelector("#boundary-list");
  if (list) list.innerHTML = rows.join("");
}

function boundaryDetail(entry, fallback) {
  if (!entry?.ok) return String(entry?.error || fallback).slice(0, 64);
  const component = entry.value?.component || fallback;
  const version = entry.value?.boundary_version || "version?";
  return `${component} · ${version}`;
}

function findExternalRelation(snapshot) {
  const refs = Array.isArray(snapshot?.external_references) ? snapshot.external_references : [];
  const lark = refs.find((ref) => String(ref?.name || "").includes("Lark") || String(ref?.name || "").includes("飞书"));
  if (!lark) return "";
  return lark.relation === "reference_only" ? "reference_only，不进入 UAS 链路" : String(lark.relation || "外部参考隔离");
}

function boundaryRow(title, ok, detail) {
  return `<div class="dash-row"><span class="row-light ${ok ? "online" : "busy"}"></span><div class="row-main"><div class="row-title">${escapeHtml(title)}</div><div class="row-sub">${escapeHtml(detail)}</div></div><span class="row-tag">${ok ? "通过" : "待部署"}</span></div>`;
}

function renderEmpty(selector, text) {
  const el = document.querySelector(selector);
  if (el) el.innerHTML = `<div class="dash-row"><span class="row-light"></span><div class="row-main"><div class="row-title">${escapeHtml(text)}</div><div class="row-sub">等待同步</div></div></div>`;
}

function statusClass(status) {
  const s = String(status || "").toLowerCase();
  if (["online", "healthy", "done", "complete", "completed"].includes(s)) return "online";
  if (["busy", "working", "running", "doing", "leased", "pending"].includes(s)) return "busy";
  if (["error", "failed", "fail"].includes(s)) return "error";
  return "offline";
}

function statusLabel(status) {
  const s = String(status || "").toLowerCase();
  if (["online", "healthy"].includes(s)) return "在线";
  if (["busy", "working", "running", "doing"].includes(s)) return "运行";
  if (["done", "complete", "completed"].includes(s)) return "完成";
  if (["pending", "leased"].includes(s)) return "待办";
  if (["error", "failed", "fail"].includes(s)) return "异常";
  return status ? String(status) : "离线";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
