import { invoke } from "@tauri-apps/api/core";

const ORC_FALLBACK = "http://111.228.42.18:8000";
const GW_FALLBACK = "http://111.228.42.18:8001";

export function startDashboard(container, onTimeline) {
  container.innerHTML = `
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{
  --ob1:#05050a;--ob2:#080817;--ob3:#11101d;--ob4:#151426;--ob5:#1b1930;
  --b1:rgba(196,199,211,.12);--b2:rgba(218,222,235,.22);--b3:rgba(232,235,244,.34);
  --t1:#f0f1f6;--t2:#a4a5b2;--t3:#696b78;
  --ac:#9278f2;--ac2:#6f5bd7;--cyan:#64d4c6;--gr:#79d69d;--am:#d2aa62;--er:#e56d67;
  --fs:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei UI",sans-serif;
  --fm:"SF Mono","Cascadia Code","Fira Code","Consolas",monospace;
}
.dash-page{height:100%;display:flex;flex-direction:column;color:var(--t1);font-family:var(--fs);background:radial-gradient(circle at 44% 20%,rgba(111,91,215,.16),transparent 34%),linear-gradient(145deg,#05050a 0%,#080817 54%,#06050d 100%);position:relative;overflow:hidden}
.dash-page::before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(194,198,208,.050) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.050) 1px,transparent 1px),linear-gradient(rgba(194,198,208,.022) 1px,transparent 1px),linear-gradient(90deg,rgba(194,198,208,.022) 1px,transparent 1px);background-size:16px 16px,16px 16px,4px 4px,4px 4px;opacity:.82;pointer-events:none}
.dash-top{height:54px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;border-bottom:1px solid var(--b1);background:rgba(8,8,23,.78);position:relative;z-index:1}
.dash-brand{display:flex;align-items:baseline;gap:10px;cursor:pointer}
.dash-back{font:700 12px var(--fm);color:var(--t3)}
.dash-title{font-size:15px;font-weight:780;color:var(--t1)}
.dash-subtitle{font:650 11px var(--fm);color:var(--t3)}
.dash-meta{display:flex;gap:14px;align-items:center;font:650 11px var(--fm);color:var(--t3)}
.dash-dot{width:6px;height:6px;border-radius:999px;background:var(--cyan);box-shadow:0 0 10px rgba(100,212,198,.24)}
.dash-body{position:relative;z-index:1;flex:1;min-height:0;display:grid;grid-template-columns:minmax(520px,1fr) 340px;gap:14px;padding:14px;overflow:hidden}
.dash-left,.dash-right{min-height:0;display:flex;flex-direction:column;gap:12px}
.dash-card{border:1px solid var(--b1);background:linear-gradient(180deg,rgba(24,22,40,.72),rgba(11,10,22,.66));box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 20px 60px rgba(0,0,0,.22);border-radius:14px;overflow:hidden}
.dash-card-head{height:42px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;border-bottom:1px solid var(--b1);background:rgba(255,255,255,.025)}
.dash-card-title{font-size:13px;font-weight:760;color:var(--t1)}
.dash-card-note{font:650 11px var(--fm);color:var(--t3)}
.dash-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.dash-kpi{min-height:92px;padding:14px;border:1px solid var(--b1);background:rgba(14,13,28,.72);border-radius:14px}
.dash-kpi-label{font-size:12px;font-weight:700;color:var(--t2)}
.dash-kpi-value{margin-top:10px;font:760 26px/1 var(--fm);color:var(--t1)}
.dash-kpi-foot{margin-top:8px;font:650 11px var(--fm);color:var(--t3)}
.dash-map{flex:1;min-height:320px;position:relative}
.dash-flow{height:100%;padding:18px;display:grid;grid-template-columns:repeat(4,minmax(128px,1fr));gap:14px;align-content:center}
.flow-node{min-height:112px;border-radius:14px;border:1px solid var(--b2);background:linear-gradient(145deg,rgba(31,28,52,.86),rgba(13,12,26,.88));padding:14px;position:relative}
.flow-node::after{content:"";position:absolute;top:50%;right:-15px;width:15px;border-top:1px dashed rgba(232,235,244,.28)}
.flow-node:last-child::after{display:none}
.flow-index{font:800 10px var(--fm);color:var(--t3)}
.flow-title{margin-top:10px;font-size:15px;font-weight:780;color:var(--t1)}
.flow-state{margin-top:12px;display:inline-flex;height:24px;align-items:center;padding:0 9px;border-radius:999px;border:1px solid rgba(146,120,242,.28);background:rgba(146,120,242,.12);color:#b8a8ff;font:750 11px var(--fm)}
.flow-state.ok{border-color:rgba(100,212,198,.28);background:rgba(100,212,198,.10);color:var(--cyan)}
.flow-state.warn{border-color:rgba(210,170,98,.30);background:rgba(210,170,98,.10);color:var(--am)}
.dash-list{padding:10px;display:flex;flex-direction:column;gap:8px;overflow:auto}
.dash-list::-webkit-scrollbar{width:3px}.dash-list::-webkit-scrollbar-thumb{background:var(--b2);border-radius:2px}
.dash-row{min-height:50px;border:1px solid var(--b1);background:rgba(12,12,22,.54);border-radius:12px;padding:10px 11px;display:flex;align-items:center;gap:10px}
.row-light{width:7px;height:7px;border-radius:999px;background:var(--t3);flex-shrink:0}
.row-light.online,.row-light.done{background:var(--cyan);box-shadow:0 0 10px rgba(100,212,198,.22)}
.row-light.busy,.row-light.running{background:var(--am)}
.row-light.error,.row-light.failed{background:var(--er)}
.row-main{min-width:0;flex:1}.row-title{font-size:13px;font-weight:720;color:var(--t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.row-sub{margin-top:3px;font:650 11px var(--fm);color:var(--t3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row-tag{height:24px;display:inline-flex;align-items:center;padding:0 9px;border-radius:999px;border:1px solid var(--b1);color:var(--t2);font:750 11px var(--fm)}
.dash-actions{display:flex;gap:8px;padding:10px;border-top:1px solid var(--b1)}
.dash-btn{height:34px;padding:0 12px;border-radius:11px;border:1px solid var(--b1);background:rgba(12,12,22,.58);color:var(--t2);font:750 12px var(--fs);cursor:pointer}
.dash-btn:hover{border-color:rgba(146,120,242,.30);background:rgba(146,120,242,.12);color:var(--t1)}
@media(max-width:1100px){.dash-body{grid-template-columns:1fr}.dash-right{display:grid;grid-template-columns:1fr 1fr}.dash-kpis{grid-template-columns:repeat(2,1fr)}.dash-flow{grid-template-columns:repeat(2,1fr)}.flow-node::after{display:none}}
</style>
<div class="dash-page">
  <header class="dash-top">
    <div class="dash-brand" id="dash-back"><span class="dash-back">返回</span><span class="dash-title">掌斡运行看板</span><span class="dash-subtitle">omima中台</span></div>
    <div class="dash-meta"><span class="dash-dot"></span><span id="dash-clock">同步中</span><span id="dash-agent-count">0 Agent</span></div>
  </header>
  <main class="dash-body">
    <section class="dash-left">
      <div class="dash-kpis">
        <div class="dash-kpi"><div class="dash-kpi-label">在线 Agent</div><div class="dash-kpi-value" id="kpi-online">-</div><div class="dash-kpi-foot" id="kpi-online-sub">读取中</div></div>
        <div class="dash-kpi"><div class="dash-kpi-label">任务</div><div class="dash-kpi-value" id="kpi-tasks">-</div><div class="dash-kpi-foot">简单任务队列</div></div>
        <div class="dash-kpi"><div class="dash-kpi-label">铁律 / ILS</div><div class="dash-kpi-value" id="kpi-ils">同步</div><div class="dash-kpi-foot">约束与引导入口</div></div>
        <div class="dash-kpi"><div class="dash-kpi-label">mem-mcp</div><div class="dash-kpi-value" id="kpi-mem">预留</div><div class="dash-kpi-foot">上下文记忆入口</div></div>
      </div>
      <section class="dash-card dash-map">
        <div class="dash-card-head"><div class="dash-card-title">UAS 通信链路</div><div class="dash-card-note" id="boundary-flow-note">边界待同步</div></div>
        <div class="dash-flow">
          <div class="flow-node"><div class="flow-index">01 客户端</div><div class="flow-title">OB 操作台</div><span class="flow-state ok">已接入</span></div>
          <div class="flow-node"><div class="flow-index">02 入口</div><div class="flow-title">JD-ECS Gateway</div><span class="flow-state warn" id="flow-gateway-state">待核验</span></div>
          <div class="flow-node"><div class="flow-index">03 调度</div><div class="flow-title">Orchestrator</div><span class="flow-state warn" id="flow-orc-state">待核验</span></div>
          <div class="flow-node"><div class="flow-index">04 执行</div><div class="flow-title">Agent Runtime</div><span class="flow-state warn" id="flow-agent-state">待命</span></div>
        </div>
      </section>
    </section>
    <aside class="dash-right">
      <section class="dash-card" style="min-height:0;flex:1">
        <div class="dash-card-head"><div class="dash-card-title">Agent 状态</div><div class="dash-card-note" id="agent-note">实时</div></div>
        <div class="dash-list" id="agent-list"></div>
      </section>
      <section class="dash-card" style="min-height:148px;flex:0 0 148px">
        <div class="dash-card-head"><div class="dash-card-title">边界清单</div><div class="dash-card-note" id="boundary-state">待同步</div></div>
        <div class="dash-list" id="boundary-list"></div>
      </section>
      <section class="dash-card" style="min-height:0;flex:1">
        <div class="dash-card-head"><div class="dash-card-title">近期任务</div><div class="dash-card-note">轻量待办</div></div>
        <div class="dash-list" id="task-list"></div>
        <div class="dash-actions"><button class="dash-btn" id="btn-timeline">打开事件复盘</button><button class="dash-btn" id="btn-refresh">刷新</button></div>
      </section>
    </aside>
  </main>
</div>`;

  container.querySelector("#dash-back").addEventListener("click", () => {
    container.innerHTML = "";
    if (container._onBack) container._onBack();
  });
  container.querySelector("#btn-refresh").addEventListener("click", refresh);
  container.querySelector("#btn-timeline").addEventListener("click", () => {
    container.innerHTML = "";
    if (typeof onTimeline === "function") onTimeline();
  });

  refresh();
}

async function readOrchestrator() {
  try {
    return await invoke("fetch_orchestrator_data");
  } catch {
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
}

async function readBoundary() {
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

async function refresh() {
  const root = document;
  const clock = root.querySelector("#dash-clock");
  if (clock) clock.textContent = new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });

  try {
    const boundaryPromise = readBoundary();
    const data = await readOrchestrator();
    const boundary = await boundaryPromise;
    const agents = Array.isArray(data?.agents) ? data.agents : [];
    const tasks = Array.isArray(data?.tasks) ? data.tasks : [];
    try { window.__ZHANGWO_TASKS = tasks; } catch {}
    const visibleAgents = agents.filter((a) => a?.status !== "***REMOVED***d");
    const online = visibleAgents.filter((a) => ["online", "healthy", "busy", "working", "degraded"].includes(a.status)).length;
    const pendingTasks = tasks.filter((t) => !["done", "complete", "completed"].includes(String(t.status || ""))).length;

    setText("#dash-agent-count", data?.devFallback ? "开发预览" : `${visibleAgents.length} Agent`);
    setText("#kpi-online", String(online));
    setText("#kpi-online-sub", `${visibleAgents.length} 个已注册`);
    setText("#kpi-tasks", String(tasks.length || pendingTasks || 0));
    setText("#flow-agent-state", online > 0 ? "运行中" : "待命");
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
    const role = escapeHtml(a.role || a.type || a.agent_type || "协作席位");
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
  setText("#boundary-flow-note", allOK ? "UAS 自有链路已核验" : "等待服务器发布 /boundary");
  setText("#flow-gateway-state", gatewayOK ? "已核验" : "待部署");
  setText("#flow-orc-state", orchestratorOK ? "已核验" : "待部署");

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
