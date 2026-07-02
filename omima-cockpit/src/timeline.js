const ORC_FALLBACK = "http://111.228.42.18:8000";

export function startTimeline(container, transport) {
  let tasks = [];
  let selectedTask = null;

  container.innerHTML = `
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
.tl-page{height:100%;display:flex;flex-direction:column;color:var(--t1);font-family:var(--fs);background:radial-gradient(circle at 43% 18%,var(--ac-soft),transparent 34%),linear-gradient(145deg,var(--bg-1) 0%,var(--bg-2) 54%,var(--bg-1) 100%);position:relative;overflow:hidden}
.tl-top{height:54px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;border-bottom:1px solid var(--b1);background:var(--bg-translucent);position:relative;z-index:1}
.tl-brand{display:flex;align-items:baseline;gap:10px;cursor:pointer}.tl-back{font:700 12px var(--fm);color:var(--t3)}.tl-title{font-family:var(--fd);font-size:15px;font-weight:780}.tl-subtitle{font:650 11px var(--fm);color:var(--t3)}
.tl-actions{display:flex;align-items:center;gap:8px}.tl-btn{height:32px;padding:0 12px;border-radius:var(--r-md);border:1px solid var(--b1);background:var(--bg-translucent-soft);color:var(--t2);font:750 12px var(--fs);cursor:pointer;transition:all var(--dur-fast) var(--ease)}
.tl-btn:hover{border-color:var(--ac-mid);background:var(--ac-soft);color:var(--t1)}
.tl-body{position:relative;z-index:1;flex:1;min-height:0;display:grid;grid-template-columns:320px minmax(0,1fr);gap:0;overflow:hidden}
.tl-side{border-right:1px solid var(--b1);background:rgba(8,8,23,.58);display:flex;flex-direction:column;min-height:0}
.tl-search{padding:12px;border-bottom:1px solid var(--b1)}.tl-input{width:100%;height:34px;border-radius:var(--r-md);border:1px solid var(--b1);background:rgba(5,5,10,.72);color:var(--t1);padding:0 12px;outline:none;font:650 12px var(--fs);transition:border-color var(--dur-fast) var(--ease)}
.tl-task-list{flex:1;min-height:0;overflow:auto;padding:10px}.tl-task-list::-webkit-scrollbar,.tl-stream::-webkit-scrollbar{width:3px}.tl-task-list::-webkit-scrollbar-thumb,.tl-stream::-webkit-scrollbar-thumb{background:var(--b2);border-radius:2px}
.tl-task{border:1px solid var(--b1);background:var(--bg-translucent-soft);border-radius:var(--r-md);padding:11px;margin-bottom:8px;cursor:pointer;transition:all var(--dur-fast) var(--ease)}
.tl-task:hover{border-color:var(--b2);background:rgba(24,22,40,.70)}
.tl-task.active{border-color:var(--ac-mid);background:var(--ac-soft)}
.tl-task-title{font-size:13px;font-weight:740;color:var(--t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tl-task-meta{margin-top:5px;font:650 11px var(--fm);color:var(--t3)}
.tl-main{min-width:0;display:flex;flex-direction:column;min-height:0}
.tl-head{height:58px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;border-bottom:1px solid var(--b1);background:rgba(8,8,23,.34)}
.tl-head-title{font-family:var(--fd);font-size:14px;font-weight:760}.tl-head-note{margin-top:4px;font:650 11px var(--fm);color:var(--t3)}
.tl-stream{flex:1;min-height:0;overflow:auto;padding:16px 18px;display:flex;flex-direction:column;gap:10px}
.tl-event{display:grid;grid-template-columns:90px 1fr;gap:14px;border:1px solid var(--b1);background:linear-gradient(180deg,rgba(24,22,40,.66),rgba(11,10,22,.58));border-radius:var(--r-md);padding:13px 14px}
.tl-time{font:700 11px var(--fm);color:var(--t3);padding-top:2px}.tl-event-title{font-size:13px;font-weight:760;color:var(--t1)}.tl-event-body{margin-top:6px;font-size:12px;line-height:1.65;color:var(--t2);word-break:break-word}.tl-event-tool{border-color:var(--warn-soft)}.tl-event-thinking{border-color:var(--ac-mid)}.tl-event-final{border-color:var(--ok-mid)}
.tl-pill{display:inline-flex;height:22px;align-items:center;padding:0 8px;border-radius:var(--r-pill);border:1px solid var(--b1);font:750 10px var(--fm);color:var(--t3);margin-right:7px}.tl-pill.thinking{color:var(--ac-bright);border-color:var(--ac-mid);background:var(--ac-soft)}.tl-pill.tool{color:var(--warn);border-color:var(--warn-soft);background:var(--warn-soft)}.tl-pill.final{color:var(--ok-text);border-color:var(--ok-mid);background:var(--ok-soft)}
.tl-empty{height:100%;display:flex;align-items:center;justify-content:center;text-align:center;color:var(--t3);font:650 13px var(--fs)}
@media(max-width:980px){.tl-body{grid-template-columns:1fr}.tl-side{display:none}.tl-event{grid-template-columns:1fr}}
</style>
<div class="tl-page">
  <header class="tl-top">
    <div class="tl-brand" id="tl-back"><span class="tl-back">返回</span><span class="tl-title">事件复盘</span><span class="tl-subtitle">经验、证据、回放</span></div>
    <div class="tl-actions"><button class="tl-btn" id="tl-refresh">刷新</button></div>
  </header>
  <main class="tl-body">
    <aside class="tl-side">
      <div class="tl-search"><input class="tl-input" id="tl-search" placeholder="搜索任务"></div>
      <div class="tl-task-list" id="tl-task-list"></div>
    </aside>
    <section class="tl-main">
      <div class="tl-head"><div><div class="tl-head-title" id="tl-current-title">选择任务查看复盘</div><div class="tl-head-note" id="tl-current-note">AI 推理、工具调用、最终输出会分层展示</div></div></div>
      <div class="tl-stream" id="tl-stream"><div class="tl-empty">正在读取任务与事件</div></div>
    </section>
  </main>
</div>`;

  const backBtn = container.querySelector("#tl-back");
  const refreshBtn = container.querySelector("#tl-refresh");
  const searchInput = container.querySelector("#tl-search");

  backBtn.addEventListener("click", () => {
    if (typeof container._onTimelineBack === "function") container._onTimelineBack();
    else if (typeof container._onBack === "function") container._onBack();
  });
  refreshBtn.addEventListener("click", loadTasks);
  searchInput.addEventListener("input", renderTasks);

  loadTasks();

  async function loadTasks() {
    try {
      const data = await readOrchestrator(transport);
      tasks = Array.isArray(data?.tasks) ? data.tasks : [];
      renderTasks();
      if (tasks.length && !selectedTask) selectTask(tasks[0]);
      if (!tasks.length) renderEmpty("暂无任务可复盘");
    } catch (e) {
      renderEmpty(`读取失败：${String(e).slice(0, 80)}`);
    }
  }

  function renderTasks() {
    const list = container.querySelector("#tl-task-list");
    const q = (searchInput.value || "").toLowerCase();
    const visible = tasks.filter((t) => String(t.title || t.name || t.id || "").toLowerCase().includes(q));
    list.innerHTML = visible.length ? visible.slice(0, 40).map((t) => {
      const active = selectedTask?.id === t.id ? " active" : "";
      return `<div class="tl-task${active}" data-id="${escapeHtml(t.id || "")}"><div class="tl-task-title">${escapeHtml(t.title || t.name || t.id || "未命名任务")}</div><div class="tl-task-meta">${escapeHtml(t.status || "未知")} · ${escapeHtml(t.agent_id || t.created_by || "待分配")}</div></div>`;
    }).join("") : `<div class="tl-empty" style="height:160px">没有匹配任务</div>`;

    list.querySelectorAll(".tl-task").forEach((el) => {
      el.addEventListener("click", () => {
        const task = tasks.find((t) => String(t.id) === el.dataset.id);
        if (task) selectTask(task);
      });
    });
  }

  async function selectTask(task) {
    selectedTask = task;
    renderTasks();
    container.querySelector("#tl-current-title").textContent = task.title || task.name || task.id || "未命名任务";
    container.querySelector("#tl-current-note").textContent = `${task.status || "未知状态"} · ${task.agent_id || task.created_by || "待分配"}`;
    container.querySelector("#tl-stream").innerHTML = `<div class="tl-empty">正在读取事件</div>`;
    const events = await readEvents(task, transport);
    renderEvents(events, task);
  }

  function renderEvents(events, task) {
    const stream = container.querySelector("#tl-stream");
    const normalized = normalizeEvents(events, task);
    stream.innerHTML = normalized.map((evt) => {
      const tone = evt.tone || "thinking";
      return `<article class="tl-event tl-event-${tone}">
        <div class="tl-time">${escapeHtml(evt.time)}</div>
        <div>
          <span class="tl-pill ${tone}">${escapeHtml(evt.label)}</span>
          <div class="tl-event-title">${escapeHtml(evt.title)}</div>
          <div class="tl-event-body">${escapeHtml(evt.body)}</div>
        </div>
      </article>`;
    }).join("");
  }
}

async function readOrchestrator(transport) {
  if (transport) {
    try {
      return await transport.fetchAgents();
    } catch {}
  }
  try {
    const cachedTasks = Array.isArray(window.__ZHANGWO_TASKS) ? window.__ZHANGWO_TASKS : [];
    if (cachedTasks.length) return { tasks: cachedTasks, devFallback: true };
  } catch {}
  try {
    const resp = await fetch(`${ORC_FALLBACK}/tasks`, { headers: { Accept: "application/json" } });
    const tasks = resp.ok ? await resp.json() : [];
    return { tasks: Array.isArray(tasks) ? tasks : tasks?.tasks || [], devFallback: true };
  } catch {
    return { tasks: [], devFallback: true };
  }
}

async function readEvents(task, transport) {
  if (!task?.id) return [];
  if (transport?.kind === 'design-demo' && typeof transport.fetchTaskEvents === 'function') {
    try { return await transport.fetchTaskEvents(task); } catch {}
  }
  try {
    const resp = await fetch(`${ORC_FALLBACK}/events?task_id=${encodeURIComponent(task.id)}`, { headers: { Accept: "application/json" } });
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data) ? data : data?.events || [];
  } catch {
    return [];
  }
}

function normalizeEvents(events, task) {
  if (events?.length) {
    return events.slice(-80).map((evt) => {
      const type = String(evt.type || evt.event_type || "event").toLowerCase();
      const tone = type.includes("tool") ? "tool" : type.includes("finish") || type.includes("done") || type.includes("complete") ? "final" : "thinking";
      return {
        tone,
        label: tone === "tool" ? "工具" : tone === "final" ? "结论" : "过程",
        title: labelForType(type),
        body: evt.message || evt.text || evt.summary || JSON.stringify(evt.payload || evt.data || evt).slice(0, 300),
        time: formatTime(evt.ts || evt.time || evt.created_at),
      };
    });
  }
  return [
    { tone: "thinking", label: "过程", title: "任务已进入复盘视图", body: task?.title || task?.id || "当前任务暂无事件流。", time: "现在" },
    { tone: "tool", label: "证据", title: "事件记录未返回", body: "后续接入 Gateway / Orchestrator 事件后，这里会展示工具调用、证据、门禁与回放记录。", time: "待同步" },
    { tone: "final", label: "结论", title: "等待最终输出", body: "最终结论会和过程、工具记录分层展示，避免大信息量时混在一起。", time: "待同步" },
  ];
}

function labelForType(type) {
  if (type.includes("tool")) return "工具调用";
  if (type.includes("gate")) return "铁律 / ILS 门禁";
  if (type.includes("rag") || type.includes("memory")) return "记忆命中";
  if (type.includes("complete") || type.includes("done") || type.includes("finish")) return "最终输出";
  if (type.includes("error") || type.includes("fail")) return "异常";
  return "推理过程";
}

function formatTime(value) {
  if (!value) return "--:--";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 12);
  return d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}

function renderEmpty(text) {
  const stream = document.querySelector("#tl-stream");
  if (stream) stream.innerHTML = `<div class="tl-empty">${escapeHtml(text)}</div>`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
