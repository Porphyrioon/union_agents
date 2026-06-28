const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./tauri-0y6qFUJ2.js","./core-DhEqZVGG.js"])))=>i.map(i=>d[i]);
(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const i of document.querySelectorAll('link[rel="modulepreload"]'))n(i);new MutationObserver(i=>{for(const l of i)if(l.type==="childList")for(const g of l.addedNodes)g.tagName==="LINK"&&g.rel==="modulepreload"&&n(g)}).observe(document,{childList:!0,subtree:!0});function r(i){const l={};return i.integrity&&(l.integrity=i.integrity),i.referrerPolicy&&(l.referrerPolicy=i.referrerPolicy),i.crossOrigin==="use-credentials"?l.credentials="include":i.crossOrigin==="anonymous"?l.credentials="omit":l.credentials="same-origin",l}function n(i){if(i.ep)return;i.ep=!0;const l=r(i);fetch(i.href,l)}})();const Pe="http://111.228.42.18:8000",ht="http://111.228.42.18:8001";function mt(e,t,r){e.innerHTML=`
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
.flow-state{margin-top:12px;display:inline-flex;height:24px;align-items:center;padding:0 9px;border-radius:999px;border:1px solid var(--ac-mid);background:var(--ac-soft);color:var(--ac-text);font:750 11px var(--fm)}
.flow-state.ok{border-color:var(--ok-mid);background:var(--ok-soft);color:var(--ok)}
.flow-state.warn{border-color:var(--warn-soft);background:var(--warn-soft);color:var(--warn)}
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
</div>`,e.querySelector("#dash-back").addEventListener("click",()=>{e.innerHTML="",e._onBack&&e._onBack()}),e.querySelector("#btn-refresh").addEventListener("click",Le),e.querySelector("#btn-timeline").addEventListener("click",()=>{e.innerHTML="",typeof t=="function"&&t()}),Le()}async function vt(){if(transport)try{return await transport.fetchAgents()}catch{}try{const e=Array.isArray(window.__ZHANGWO_AGENTS)?window.__ZHANGWO_AGENTS:[],t=Array.isArray(window.__ZHANGWO_TASKS)?window.__ZHANGWO_TASKS:[];if(e.length||t.length)return{agents:e,tasks:t,devFallback:!0}}catch{}try{const e=await fetch(`${Pe}/agents`,{headers:{Accept:"application/json"}}),t=e.ok?await e.json():[];return{agents:Array.isArray(t)?t:t?.agents||[],tasks:[],devFallback:!0}}catch{return{agents:[],tasks:[],devFallback:!0}}}async function xt(){const e=$e(`${ht}/boundary`),t=$e(`${Pe}/boundary`),[r,n]=await Promise.allSettled([e,t]);return{gateway:Ee(r),orchestrator:Ee(n)}}async function $e(e){const t=await fetch(e,{headers:{Accept:"application/json"}});if(!t.ok)throw new Error(`HTTP ${t.status}`);return await t.json()}function Ee(e){return e.status==="fulfilled"?{ok:!0,value:e.value}:{ok:!1,error:String(e.reason||"request failed")}}async function Le(){const t=document.querySelector("#dash-clock");t&&(t.textContent=new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}));try{const r=xt(),n=await vt(),i=await r,l=Array.isArray(n?.agents)?n.agents:[],g=Array.isArray(n?.tasks)?n.tasks:[];try{window.__ZHANGWO_TASKS=g}catch{}const s=l.filter(m=>m?.status!=="***REMOVED***d"),b=s.filter(m=>["online","healthy","busy","working","degraded"].includes(m.status)).length,h=g.filter(m=>!["done","complete","completed"].includes(String(m.status||""))).length;E("#dash-agent-count",n?.devFallback?"开发预览":`${s.length} Agent`),E("#kpi-online",String(b)),E("#kpi-online-sub",`${s.length} 个已注册`),E("#kpi-tasks",String(g.length||h||0)),E("#flow-agent-state",b>0?"运行中":"待命"),kt(i),wt(s),yt(g,n?.devFallback)}catch(r){E("#dash-clock","连接异常"),W("#agent-list","暂时无法读取 Agent"),W("#task-list",String(r).slice(0,80))}}function E(e,t){const r=document.querySelector(e);r&&(r.textContent=t)}function wt(e){const t=document.querySelector("#agent-list");if(t){if(!e.length)return W("#agent-list","暂无 Agent");t.innerHTML=e.slice(0,8).map(r=>{const n=Fe(r.status),i=z(r.name||r.id||"未命名"),l=z(r.role||r.type||r.agent_type||"协作席位");return`<div class="dash-row"><span class="row-light ${n}"></span><div class="row-main"><div class="row-title">${i}</div><div class="row-sub">${l}</div></div><span class="row-tag">${Ue(r.status)}</span></div>`}).join("")}}function yt(e,t=!1){const r=document.querySelector("#task-list");if(r){if(t&&!e.length)return W("#task-list","掌斡客户端内读取任务");if(!e.length)return W("#task-list","暂无任务");r.innerHTML=e.slice(0,8).map(n=>{const i=Fe(n.status),l=z(n.title||n.name||n.id||"未命名任务"),g=z(n.agent_id||n.created_by||n.id||"待分配");return`<div class="dash-row"><span class="row-light ${i}"></span><div class="row-main"><div class="row-title">${l}</div><div class="row-sub">${g}</div></div><span class="row-tag">${Ue(n.status)}</span></div>`}).join("")}}function kt(e){const t=!!e?.gateway?.ok,r=!!e?.orchestrator?.ok,n=t&&r;E("#boundary-state",n?"已发布":t||r?"部分发布":"待部署"),E("#boundary-flow-note",n?"UAS 自有链路已核验":"等待服务器发布 /boundary"),E("#flow-gateway-state",t?"已核验":"待部署"),E("#flow-orc-state",r?"已核验":"待部署");const i=Ce(e?.gateway,"Gateway /boundary"),l=Ce(e?.orchestrator,"Orchestrator /boundary"),g=Ie(e?.gateway?.value)||Ie(e?.orchestrator?.value)||"外部参考隔离",s=[pe("Gateway 边界",t,i),pe("Orchestrator 边界",r,l),pe("Lark CLI / 飞书云",!0,g)],b=document.querySelector("#boundary-list");b&&(b.innerHTML=s.join(""))}function Ce(e,t){if(!e?.ok)return String(e?.error||t).slice(0,64);const r=e.value?.component||t,n=e.value?.boundary_version||"version?";return`${r} · ${n}`}function Ie(e){const r=(Array.isArray(e?.external_references)?e.external_references:[]).find(n=>String(n?.name||"").includes("Lark")||String(n?.name||"").includes("飞书"));return r?r.relation==="reference_only"?"reference_only，不进入 UAS 链路":String(r.relation||"外部参考隔离"):""}function pe(e,t,r){return`<div class="dash-row"><span class="row-light ${t?"online":"busy"}"></span><div class="row-main"><div class="row-title">${z(e)}</div><div class="row-sub">${z(r)}</div></div><span class="row-tag">${t?"通过":"待部署"}</span></div>`}function W(e,t){const r=document.querySelector(e);r&&(r.innerHTML=`<div class="dash-row"><span class="row-light"></span><div class="row-main"><div class="row-title">${z(t)}</div><div class="row-sub">等待同步</div></div></div>`)}function Fe(e){const t=String(e||"").toLowerCase();return["online","healthy","done","complete","completed"].includes(t)?"online":["busy","working","running","doing","leased","pending"].includes(t)?"busy":["error","failed","fail"].includes(t)?"error":"offline"}function Ue(e){const t=String(e||"").toLowerCase();return["online","healthy"].includes(t)?"在线":["busy","working","running","doing"].includes(t)?"运行":["done","complete","completed"].includes(t)?"完成":["pending","leased"].includes(t)?"待办":["error","failed","fail"].includes(t)?"异常":e?String(e):"离线"}function z(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}const We="http://111.228.42.18:8000";function _t(e,t){let r=[],n=null;e.innerHTML=`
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
</div>`;const i=e.querySelector("#tl-back"),l=e.querySelector("#tl-refresh"),g=e.querySelector("#tl-search");i.addEventListener("click",()=>{typeof e._onTimelineBack=="function"?e._onTimelineBack():typeof e._onBack=="function"&&e._onBack()}),l.addEventListener("click",s),g.addEventListener("input",b),s();async function s(){try{const x=await At();r=Array.isArray(x?.tasks)?x.tasks:[],b(),r.length&&!n&&h(r[0]),r.length||Me("暂无任务可复盘")}catch(x){Me(`读取失败：${String(x).slice(0,80)}`)}}function b(){const x=e.querySelector("#tl-task-list"),k=(g.value||"").toLowerCase(),w=r.filter(f=>String(f.title||f.name||f.id||"").toLowerCase().includes(k));x.innerHTML=w.length?w.slice(0,40).map(f=>`<div class="tl-task${n?.id===f.id?" active":""}" data-id="${L(f.id||"")}"><div class="tl-task-title">${L(f.title||f.name||f.id||"未命名任务")}</div><div class="tl-task-meta">${L(f.status||"未知")} · ${L(f.agent_id||f.created_by||"待分配")}</div></div>`).join(""):'<div class="tl-empty" style="height:160px">没有匹配任务</div>',x.querySelectorAll(".tl-task").forEach(f=>{f.addEventListener("click",()=>{const y=r.find(B=>String(B.id)===f.dataset.id);y&&h(y)})})}async function h(x){n=x,b(),e.querySelector("#tl-current-title").textContent=x.title||x.name||x.id||"未命名任务",e.querySelector("#tl-current-note").textContent=`${x.status||"未知状态"} · ${x.agent_id||x.created_by||"待分配"}`,e.querySelector("#tl-stream").innerHTML='<div class="tl-empty">正在读取事件</div>';const k=await St(x);m(k,x)}function m(x,k){const w=e.querySelector("#tl-stream"),f=Tt(x,k);w.innerHTML=f.map(y=>{const B=y.tone||"thinking";return`<article class="tl-event tl-event-${B}">
        <div class="tl-time">${L(y.time)}</div>
        <div>
          <span class="tl-pill ${B}">${L(y.label)}</span>
          <div class="tl-event-title">${L(y.title)}</div>
          <div class="tl-event-body">${L(y.body)}</div>
        </div>
      </article>`}).join("")}}async function At(){if(transport)try{return await transport.fetchAgents()}catch{}try{const e=Array.isArray(window.__ZHANGWO_TASKS)?window.__ZHANGWO_TASKS:[];if(e.length)return{tasks:e,devFallback:!0}}catch{}try{const e=await fetch(`${We}/tasks`,{headers:{Accept:"application/json"}}),t=e.ok?await e.json():[];return{tasks:Array.isArray(t)?t:t?.tasks||[],devFallback:!0}}catch{return{tasks:[],devFallback:!0}}}async function St(e){if(!e?.id)return[];try{const t=await fetch(`${We}/events?task_id=${encodeURIComponent(e.id)}`,{headers:{Accept:"application/json"}});if(!t.ok)return[];const r=await t.json();return Array.isArray(r)?r:r?.events||[]}catch{return[]}}function Tt(e,t){return e?.length?e.slice(-80).map(r=>{const n=String(r.type||r.event_type||"event").toLowerCase(),i=n.includes("tool")?"tool":n.includes("finish")||n.includes("done")||n.includes("complete")?"final":"thinking";return{tone:i,label:i==="tool"?"工具":i==="final"?"结论":"过程",title:$t(n),body:r.message||r.text||r.summary||JSON.stringify(r.payload||r.data||r).slice(0,300),time:Et(r.ts||r.time||r.created_at)}}):[{tone:"thinking",label:"过程",title:"任务已进入复盘视图",body:t?.title||t?.id||"当前任务暂无事件流。",time:"现在"},{tone:"tool",label:"证据",title:"事件记录未返回",body:"后续接入 Gateway / Orchestrator 事件后，这里会展示工具调用、证据、门禁与回放记录。",time:"待同步"},{tone:"final",label:"结论",title:"等待最终输出",body:"最终结论会和过程、工具记录分层展示，避免大信息量时混在一起。",time:"待同步"}]}function $t(e){return e.includes("tool")?"工具调用":e.includes("gate")?"铁律 / ILS 门禁":e.includes("rag")||e.includes("memory")?"记忆命中":e.includes("complete")||e.includes("done")||e.includes("finish")?"最终输出":e.includes("error")||e.includes("fail")?"异常":"推理过程"}function Et(e){if(!e)return"--:--";const t=new Date(e);return Number.isNaN(t.getTime())?String(e).slice(0,12):t.toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"})}function Me(e){const t=document.querySelector("#tl-stream");t&&(t.innerHTML=`<div class="tl-empty">${L(e)}</div>`)}function L(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}let A=null,Be=null,Oe=!1,He=!1,Lt=null;const C=new Map,D=new Map,be=new Set,he=new Set,me=new Set;function H(e){try{console.log("[chat]",String(e))}catch{}}function Ct(e){if(!(!e||!e.event_id))try{localStorage.setItem("OMIMA_CHAT_LAST_EVENT_ID",String(e.event_id))}catch{}}function ze(e){return e?e.accepted===!0||e.status==="accepted"||e.status==="sent"?typeof e.delivered_to_connections=="number"?e.delivered_to_connections>0:e.target_connected!==!1:!1:!0}function oe(e){if(e?.kind){Ze(e);return}Ct(e);const t=e.conv_id||"";if(H(`routeChatEvent conv=${t} hasListener=${C.has(t)} keys=[${[...C.keys()].join(",")}]`),t&&C.has(t)){C.get(t)(e);return}if(t){const r=D.get(t)||[];r.push(e),D.set(t,r),H(`queued event without active listener conv=${t}`),console.warn("[CHAT] queued event without active listener",{convId:t,from:e.from_agent_id||e.from})}else H("dropped event without conv_id"),console.warn("[CHAT] dropped event without conv_id",e)}function Ke(e){return e?{...e,text:e.text||e.content||"",from_agent_id:e.from_agent_id||e.from_agent||"",target_agent_id:e.target_agent_id||e.to_agent||"",conv_id:e.conv_id||"",type:"chat"}:null}function Ze(e){if(e?.kind){if(e.kind==="message"){const t=Ke(e.data);if(!t)return;for(const r of be)r(t);if(t.conv_id)oe(t);else for(const r of C.values())r(t);return}if(e.kind==="status"){for(const t of he)t(e.data||{});return}if(e.kind==="workflow")for(const t of me)t(e.data||{})}}let ge=!1;async function It(e={}){if(ge)return;let t="";try{t=localStorage.getItem("OMIMA_CHAT_LAST_EVENT_ID")||""}catch{}if(t&&A){ge=!0;try{const r=await A.gatewayReplay({since_event_id:t}),n=Array.isArray(r?.events)?r.events:[];for(const i of n)(i?.type||"")==="chat"&&oe(i);n.length&&H(`replayed chat events count=${n.length} since=${t}`)}catch(r){H(`chat replay failed since=${t} err=${r}`),console.warn("[CHAT] replay failed",r)}finally{ge=!1}}}function Ne(e){const t=D.get(e);if(!(!t||t.length===0)){D.delete(e);for(const r of t)oe(r)}}async function ve(){if(Oe||He)return!0;if(!A)return!1;if(typeof A.chatStreamListen=="function")try{return Lt=await A.chatStreamListen(e=>{Ze(e)}),He=!0,H("ensureChatReceive: OB chat stream active"),!0}catch(e){console.warn("[CHAT] OB chat stream failed, fallback to Gateway WS",e)}return await A.gatewayListen(e=>{oe(e)}),Oe=!0,H("ensureChatReceive: transport WS path active"),!0}async function Mt(e){return e&&(A=e),await Ve(),ve()}async function Bt(e=3e3){if(M.state==="ready")return!0;if(!await ve())return!1;const r=Date.now()+e;for(;Date.now()<r;){if(M.state==="ready")return!0;await new Promise(n=>setTimeout(n,100))}return!1}let M={state:"init"},qe=!1;function Ye(){const e=document.getElementById("ch-ws-status");if(!e)return;const t=M.state;let r="",n="连接中";t==="ready"?(r="connected",n="在线"):t==="connected"?(r="connecting",n="握手中"):t==="error"?(r="error",n=M.has_token?"连接失败":"未登录"):t==="disconnected"?(r="disconnected",n="重连中"):t==="connecting"&&(r="connecting",n=(M.has_token,"连接中")),e.className="ch-ws-pill"+(r?" "+r:"");const i=e.querySelector(".ws-label");i&&(i.textContent=n),e.title=M.err||""}async function Ve(){qe||A&&(qe=!0,await A.gatewayStatusListen(e=>{M=e||{},Ye(),M.state==="ready"&&It()}))}function Ot(e){if(!e)return"";let t=O(e);return t=t.replace(/```(\w*)\n([\s\S]*?)```/g,(r,n,i)=>{const l=Ht(i.trim(),n||"");return`<pre class="md-code-block"><code class="md-code${n?" lang-"+O(n):""}">${l}</code></pre>`}),t=t.replace(/`([^`]+)`/g,'<code class="md-inline-code">$1</code>'),t=t.replace(/\*\*\*(.+?)\*\*\*/g,"<strong><em>$1</em></strong>"),t=t.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>"),t=t.replace(/\*(.+?)\*/g,"<em>$1</em>"),t=t.replace(/\[([^\]]+)\]\(([^)]+)\)/g,'<a href="$2" target="_blank" rel="noopener" class="md-link">$1</a>'),t=t.replace(/^### (.+)$/gm,'<h4 class="md-h4">$1</h4>'),t=t.replace(/^## (.+)$/gm,'<h3 class="md-h3">$1</h3>'),t=t.replace(/^# (.+)$/gm,'<h2 class="md-h2">$1</h2>'),t=t.replace(/^[*-] (.+)$/gm,'<li class="md-li">$1</li>'),t=t.replace(/((?:<li class="md-li">.*<\/li>\n?)+)/g,'<ul class="md-ul">$1</ul>'),t=t.replace(/^&gt; (.+)$/gm,'<blockquote class="md-blockquote">$1</blockquote>'),t=t.replace(/^(---|\*\*\*)$/gm,'<hr class="md-hr">'),t=t.replace(/\n/g,"<br>"),t}function Ht(e,t){let r=e;r=r.replace(/(&quot;(?:[^&]|&(?!quot;))*&quot;)/g,'<span class="syn-string">$1</span>'),r=r.replace(/(&#39;(?:[^&]|&(?!#39;))*&#39;)/g,'<span class="syn-string">$1</span>'),r=r.replace(/(`[^`]*`)/g,'<span class="syn-string">$1</span>'),t==="python"||t==="py"||t==="sh"||t==="bash"||t==="yaml"||t==="yml"?r=r.replace(/(#.*)/g,'<span class="syn-comment">$1</span>'):(r=r.replace(/(\/\/.*)/g,'<span class="syn-comment">$1</span>'),r=r.replace(/(\/\*[\s\S]*?\*\/)/g,'<span class="syn-comment">$1</span>'));const n="\\b(?:function|const|let|var|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|this|async|await|try|catch|throw|import|export|default|from|true|false|null|undefined|def|class|import|from|return|if|elif|else|for|while|in|is|not|and|or|True|False|None|with|as|yield|raise|except|finally|pass|print|echo|exit|source|export|local)\\b";return r=r.replace(new RegExp(n,"g"),'<span class="syn-keyword">$&</span>'),r=r.replace(/\b(\d+\.?\d*)\b/g,'<span class="syn-number">$1</span>'),r}function O(e){return e?String(e).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"):""}const De=["#4cc9d8","#a78bfa","#34d399","#fbbf24","#f87171","#60a5fa"];function Je(e){let t=0;for(let r=0;r<e.length;r++)t=e.charCodeAt(r)+((t<<5)-t);return De[Math.abs(t)%De.length]}function je(e){return Je(e)}function zt(e){return Je(e)}function Nt(e){if(!e)return new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"});const t=new Date(e);return isNaN(t.getTime())?new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}):t.toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"})}function qt(e,t,r){let n=[],i=null,l=!1,g=0,s=null,b=null;const h=new Map,m=new Set,x=`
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
.chat-peer-meta .meta-status{color:var(--ok-text)}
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
.ch-typing-dots span{display:inline-block;width:5px;height:5px;border-radius:50%;background:#64d4c6;margin:0 2px;animation:type-dot 1.4s infinite}@keyframes type-dot{0%,60%,100%{opacity:.25;transform:scale(.8)}30%{opacity:1;transform:scale(1.15)}}.ch-typing-dots span:nth-child(2){animation-delay:.2s}.ch-typing-dots span:nth-child(3){animation-delay:.4s}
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
        <div class="chat-peer-meta" id="ch-header-meta">
          <span class="meta-status" id="ch-meta-status">未选择</span>
          <span class="meta-sep"></span>
          <span id="ch-meta-sub">选择后查看模型与状态</span>
        </div>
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
`;e.innerHTML=x,Ve(),Ye();const k=document.getElementById("ch-messages"),w=document.getElementById("ch-thread"),f=document.getElementById("ch-input"),y=document.getElementById("ch-send"),B=document.getElementById("ch-title"),I=document.getElementById("ch-header-avatar"),Z=document.getElementById("ch-header-meta"),xe=document.getElementById("ch-input-area"),at=document.getElementById("ch-close"),Y=document.getElementById("ch-new-msg-banner");function j(a){a?k.scrollTo({top:k.scrollHeight,behavior:"smooth"}):k.scrollTop=k.scrollHeight,l=!1,g=0,se()}function nt(){l=k.scrollHeight-k.scrollTop-k.clientHeight>80,l||(g=0,se())}function we(){Y.classList.add("visible"),g++,Y.textContent=`${g} 条新消息`}function se(){Y.classList.remove("visible"),g=0}function V(a){const o=s||{};return a||o.id||o.name||""}function it(){const a=s||{};return a.app_id||a.consumer_id||""}function ot(a){return!a||!s?!0:[s.id,s.name,s.app_id,s.consumer_id].filter(Boolean).includes(a)}function st(a){return a?a.direction==="received"?a.from_agent_id||a.from_agent||a.from||"":a.target_agent_id||a.to_agent||"":""}function ye(a){const o=st(a);return!o||ot(o)}function ke(){i||!s?.id||(i=`backend_${s.id}`,C.set(i,ee))}k.addEventListener("scroll",nt),Y.addEventListener("click",()=>j(!0)),f.addEventListener("input",()=>{f.style.height="auto",f.style.height=Math.min(f.scrollHeight,120)+"px"});function J(a,o,c,p,d={}){const u=a==="user",_=o||(u?"你":"Agent"),de=_.replace(/[^A-Za-z一-龥]/g,"").slice(0,2).toUpperCase()||_.slice(0,2),gt=zt(_),te=document.createElement("div");te.className=`ch-msg-row ch-row ${u?"user":"agent"} msg-in${d.consecutive?" compact":""}`;const ft=!u&&!d.consecutive?`<div class="ch-avatar" style="background:${gt}"><span>${O(de)}</span></div>`:"",ut=d.consecutive?"":`
      <div class="ch-meta">
        <span class="ch-name">${O(_)}</span>
        <time>${Nt(p)}</time>
      </div>`,bt=u?O(c):Ot(c);let re="";if(u&&d.status){const P=d.msgId?`id="status-${d.msgId}"`:"";d.status==="sending"?re=`<div><span ${P} class="ch-msg-status sending">发送中</span></div>`:d.status==="delivered"?re=`<div><span ${P} class="ch-msg-status delivered">已送达</span></div>`:d.status==="failed"&&(re=`<div><span ${P} class="ch-msg-status failed">发送失败<span class="ch-retry-btn" data-msg-id="${d.msgId||""}">重发</span></span></div>`)}return te.innerHTML=`${ft}<div class="ch-message">${ut}<div class="ch-bubble">${bt}</div>${re}</div>`,d.status==="failed"&&d.msgId&&te.querySelector(".ch-retry-btn")?.addEventListener("click",P=>{P.stopPropagation(),Te(d.msgId,d.rawText||c)}),te}function _e(a,o={}){n.push({role:"user",text:a,time:Date.now(),_msgId:o.msgId}),Q();const c=J("user","你",a,Date.now(),{consecutive:!1,status:o.status||"delivered",msgId:o.msgId,rawText:a});return w.appendChild(c),l?we():j(!1),c}function lt(a,o={}){const c=o.name||s?.name||"Agent",p=o.time||Date.now(),d=o.consecutive!==void 0?o.consecutive:b===i;n.push({role:"agent",text:a,name:c,time:p}),Q(),N();const u=J("agent",c,a,p,{consecutive:d});return w.appendChild(u),b=i,l?we():j(!1),u}function ct(a){Q(),N();const o=s?.name||"Agent",c=o.replace(/[^A-Za-z一-龥]/g,"").slice(0,2).toUpperCase()||o.slice(0,2),p=je(o),d=document.createElement("div");d.className="ch-row agent msg-in",d.id="ch-typing-indicator",d.innerHTML=`
      <div class="ch-avatar" style="background:${p}"><span>${O(c)}</span></div>
      <div class="ch-message">
        <div class="ch-bubble"><div class="ch-typing-dots"><span></span><span></span><span></span></div></div>
      </div>`,w.appendChild(d),l||j(!1)}function dt(a){if(!a)return;Q(),N();const o=document.createElement("div");o.className="ch-workflow-line",o.textContent=String(a),w.appendChild(o),l||j(!1)}function N(){const a=document.getElementById("ch-typing-indicator");a&&a.remove()}function Ae(a){const o=Number(a?.message_id||0),c=h.get(o);if(!c){setTimeout(()=>R(),100);return}G(c,a.status||"accepted",a||{})}function Se(a){a?.text&&dt(a.text)}function le(a){if(!a?.id||a.direction!=="sent"||!ye(a))return;const o=Number(a.id);let c=h.get(o);!c&&!m.has(o)&&(ke(),c=`backend_${o}`,h.set(o,c),m.add(o),_e(a.text||a.content||"",{msgId:c,status:"sending"})),c&&G(c,a.status||"accepted",a)}async function R(){if(!(!A||typeof A.fetchChatMessages!="function"))try{const a=await A.fetchChatMessages(),o=Array.isArray(a?.messages)?a.messages:[];for(const c of o){const p=Ke(c);!p||!p.id||(p.direction==="sent"?le(p):ee(p))}}catch(a){console.warn("[CHAT] fetch backend messages failed",a)}}function Q(){const a=w.querySelector(".chat-empty");a&&a.remove()}function Te(a,o){const c=document.getElementById(`status-${a}`);if(c){const p=c.closest(".ch-msg-row");p&&p.remove()}n=n.filter(p=>!(p.role==="user"&&p._msgId===a)),X(o,V(s?.id))}async function X(a,o){if(!o)return;const c="m_"+Date.now()+"_"+Math.random().toString(36).slice(2,6);_e(a,{msgId:c,status:"sending"}),f.value="",f.style.height="auto",y.***REMOVED***d=!0,await ve()&&ct();try{const d=i||"conv_"+Date.now();i||(i=d),C.set(d,_=>{ee(_)}),Ne(d),await Bt()||console.warn("[CHAT] Gateway receive WS is not confirmed connected; sending anyway",{convId:d});let u=await A.gatewaySend({from:Be||"omima-cockpit",target_agent_id:o,text:a,conv_id:d});if(!ze(u)){const _=it();_&&_!==o&&(G(c,"retrying",u||{}),u=await A.gatewaySend({from:Be||"omima-cockpit",target_agent_id:_,text:a,conv_id:d}))}if(!ze(u))throw new Error(`Gateway delivery failed: ${JSON.stringify(u)}`);if(u?.event_id)try{localStorage.setItem("OMIMA_CHAT_LAST_SENT_EVENT_ID",String(u.event_id))}catch{}u?.message_id&&h.set(Number(u.message_id),c),G(c,u?.status||"accepted",u||{}),setTimeout(()=>R(),800),setTimeout(()=>R(),2500),setTimeout(()=>R(),7e3)}catch(d){console.error("[CHAT] send failed:",d),G(c,"failed"),N()}finally{y.***REMOVED***d=!1}}function G(a,o,c={}){const p=document.getElementById(`status-${a}`);if(!p)return;p.className=`ch-msg-status ${o}`;const d=[];if(c.event_id&&d.push(`event ${c.event_id}`),c.route&&d.push(`route ${c.route}`),typeof c.target_connected=="boolean"&&d.push(`connected ${c.target_connected}`),typeof c.delivered_to_connections=="number"&&d.push(`delivered ${c.delivered_to_connections}`),p.title=d.join(" · "),o==="sending")p.textContent="发送中";else if(o==="retrying")p.textContent="?????";else if(o==="accepted")p.textContent="Gateway 已接收";else if(o==="acked")p.textContent="Agent 已回复",N();else if(o==="delivered")p.textContent="已送达";else if(o==="failed"){const _=p.closest(".ch-msg-row")?.querySelector(".ch-bubble")?.textContent||"";p.innerHTML=`发送失败 <span class="ch-retry-btn" data-msg-id="${a}">重发</span>`,p.querySelector(".ch-retry-btn")?.addEventListener("click",de=>{de.stopPropagation(),Te(a,_)})}}function ee(a){if(a.id&&m.has(Number(a.id))||!ye(a))return;a.conv_id||ke();const o=a.conv_id||i||"";if(o!==i){const p=D.get(o)||[];p.push(a),D.set(o,p),console.warn("[CHAT] queued event for inactive conversation",{convId:o,activeConvId:i});return}if(N(),a.direction==="sent")return;a.id&&m.add(Number(a.id));const c=b===i;lt(a.text||a.content||"",{name:a.from_agent_id||a.from||"Agent",time:a.ts||a.timestamp||Date.now(),consecutive:c})}f.addEventListener("keydown",a=>{if(a.key==="Enter"&&!a.shiftKey){a.preventDefault();const o=f.value.trim();o&&s&&X(o,V(s.id))}}),y.addEventListener("click",()=>{const a=f.value.trim();a&&s&&X(a,V(s.id))}),be.add(le),he.add(Ae),me.add(Se);function ce(a){try{if(!a)return;const o="omima_chat_v2_"+a;localStorage.setItem(o,JSON.stringify({convId:i,history:n,lastAgentConvId:b}))}catch{}}function pt(a){try{const o="omima_chat_v2_"+a,c=localStorage.getItem(o);if(!c)return;const p=JSON.parse(c);if(i=p.convId||null,n=p.history||[],b=p.lastAgentConvId||null,i&&(C.set(i,ee),Ne(i)),n.length>0){w.innerHTML="";let d=null;for(const u of n)if(u.role==="user"){const _=J("user","你",u.text,u.time,{status:"delivered",msgId:u._msgId,rawText:u.text});w.appendChild(_)}else if(u.role==="agent"){const _=J("agent",u.name||"Agent",u.text,u.time,{consecutive:d===i});w.appendChild(_),d=i}}k.scrollTop=k.scrollHeight,l=!1,g=0,se()}catch{}}return{selectAgent(a){s&&s.id&&ce(s.id),s=a,i=null,b=null;const o=a.name||a.id,c=o.replace(/[^A-Za-z一-龥]/g,"").slice(0,2).toUpperCase()||o.slice(0,2),p=je(o);if(I&&(I.style.display="flex",I.style.background=p,I.textContent=c),B.textContent=o||"RADIO",Z){const d=a.role||a.type||"",u=String(a.id||"").slice(-8);Z.textContent=`${d||"agent"} / route:${a.app_id||a.consumer_id||u||"local"} / task-thread:live`}xe.style.display="block",f.placeholder="发送消息",w.innerHTML=`<div class="chat-empty"><div class="chat-empty-title">${O(o)}</div><div>可以开始对话了。</div></div>`,pt(a.id),R(),f.focus()},clearAgent(){s&&s.id&&ce(s.id),s=null,i=null,b=null,I&&(I.style.display="none",I.style.background="",I.textContent=""),B.textContent="选择 Agent 开始对话",Z&&(Z.textContent=""),xe.style.display="none"},sendMessage(a,o){if(!o&&s&&(o=V(s.id)),!!o)return X(a,o)},onClose(a){s&&s.id&&ce(s.id),at.addEventListener("click",()=>{i&&C.delete(i),be.delete(le),he.delete(Ae),me.delete(Se),typeof a=="function"&&a()})}}}const Qe=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\r
  <defs>\r
    <linearGradient id="g5" x1="0" y1="0" x2="1" y2="1">\r
      <stop offset="0%" stop-color="#ec4899"/>\r
      <stop offset="50%" stop-color="#8b5cf6"/>\r
      <stop offset="100%" stop-color="#3b82f6"/>\r
    </linearGradient>\r
    <linearGradient id="g5r" x1="1" y1="1" x2="0" y2="0">\r
      <stop offset="0%" stop-color="#3b82f6"/>\r
      <stop offset="50%" stop-color="#8b5cf6"/>\r
      <stop offset="100%" stop-color="#ec4899"/>\r
    </linearGradient>\r
    <filter id="shadow5">\r
      <feDropShadow dx="0" dy="8" stdDeviation="16" flood-color="#8b5cf6" flood-opacity="0.4"/>\r
    </filter>\r
  </defs>\r
\r
  <style>\r
    @keyframes pulse {\r
      0%,100% { opacity:0.4; r:190 }\r
      50% { opacity:0.7; r:198 }\r
    }\r
    @keyframes spin {\r
      0% { transform:rotate(0deg); transform-origin:256px 256px }\r
      100% { transform:rotate(360deg); transform-origin:256px 256px }\r
    }\r
    @keyframes spin-reverse {\r
      0% { transform:rotate(360deg); transform-origin:256px 256px }\r
      100% { transform:rotate(0deg); transform-origin:256px 256px }\r
    }\r
    @keyframes orb-breathe {\r
      0%,100% { r:55 }\r
      50% { r:62 }\r
    }\r
    @keyframes highlight {\r
      0%,100% { opacity:0.2; cx:236; cy:238 }\r
      50% { opacity:0.4; cx:240; cy:235 }\r
    }\r
    @keyframes float1 {\r
      0%,100% { transform:translate(0,0) }\r
      25% { transform:translate(4px,-6px) }\r
      50% { transform:translate(8px,0) }\r
      75% { transform:translate(2px,4px) }\r
    }\r
    @keyframes float2 {\r
      0%,100% { transform:translate(0,0) }\r
      25% { transform:translate(-6px,-4px) }\r
      50% { transform:translate(-8px,2px) }\r
      75% { transform:translate(-2px,6px) }\r
    }\r
    @keyframes float3 {\r
      0%,100% { transform:translate(0,0) }\r
      25% { transform:translate(6px,4px) }\r
      50% { transform:translate(4px,-6px) }\r
      75% { transform:translate(-2px,-2px) }\r
    }\r
    @keyframes float4 {\r
      0%,100% { transform:translate(0,0) }\r
      25% { transform:translate(-4px,6px) }\r
      50% { transform:translate(-6px,-2px) }\r
      75% { transform:translate(4px,-4px) }\r
    }\r
    @keyframes path-dash {\r
      0% { stroke-dashoffset:120 }\r
      100% { stroke-dashoffset:0 }\r
    }\r
    .ring-outer { animation: pulse 3s ease-in-out infinite; }\r
    .ring-mid   { animation: spin 12s linear infinite; }\r
    .ring-mid2  { animation: spin-reverse 8s linear infinite; }\r
    .orb        { animation: orb-breathe 2s ease-in-out infinite; }\r
    .hl         { animation: highlight 2s ease-in-out infinite; }\r
    .n1 { animation: float1 4s ease-in-out infinite; }\r
    .n2 { animation: float2 3.5s ease-in-out infinite; }\r
    .n3 { animation: float3 4.5s ease-in-out infinite; }\r
    .n4 { animation: float4 3.8s ease-in-out infinite; }\r
    .arc { stroke-dasharray:120; animation: path-dash 3s linear infinite; }\r
  </style>\r
\r
  <!-- Outer ring -->\r
  <circle cx="256" cy="256" r="190" fill="#1e1b4b" stroke="url(#g5)" stroke-width="12" filter="url(#shadow5)" class="ring-outer"/>\r
  <!-- Inner gradient rings -->\r
  <circle cx="256" cy="256" r="130" fill="none" stroke="url(#g5)" stroke-width="24" opacity="0.5" class="ring-mid"/>\r
  <circle cx="256" cy="256" r="160" fill="none" stroke="url(#g5r)" stroke-width="3" opacity="0.3" stroke-dasharray="30 20" class="ring-mid2"/>\r
  <!-- Center orb -->\r
  <circle cx="256" cy="256" r="55" fill="url(#g5)" class="orb"/>\r
  <circle cx="236" cy="238" r="16" fill="#fff" opacity="0.3" class="hl"/>\r
  <!-- Floating nodes -->\r
  <g class="n1"><circle cx="386" cy="156" r="20" fill="#ec4899" opacity="0.8"/></g>\r
  <g class="n2"><circle cx="126" cy="156" r="20" fill="#3b82f6" opacity="0.8"/></g>\r
  <g class="n3"><circle cx="386" cy="356" r="20" fill="#8b5cf6" opacity="0.8"/></g>\r
  <g class="n4"><circle cx="126" cy="356" r="20" fill="#ec4899" opacity="0.6"/></g>\r
  <!-- Arcs with dash animation -->\r
  <path d="M366,176 Q316,140 256,236" fill="none" stroke="url(#g5)" stroke-width="4" opacity="0.4" class="arc"/>\r
  <path d="M146,176 Q196,140 256,236" fill="none" stroke="url(#g5r)" stroke-width="4" opacity="0.4" class="arc" style="animation-delay:0.5s"/>\r
  <path d="M366,336 Q316,372 256,276" fill="none" stroke="url(#g5)" stroke-width="4" opacity="0.4" class="arc" style="animation-delay:1s"/>\r
  <path d="M146,336 Q196,372 256,276" fill="none" stroke="url(#g5r)" stroke-width="4" opacity="0.4" class="arc" style="animation-delay:1.5s"/>\r
</svg>\r
`;function Re(e,{onSuccess:t,login:r}){e.innerHTML=`
<style>
.login-shell{height:100%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 42% 18%,var(--ac-soft),transparent 34%),linear-gradient(145deg,var(--bg-1) 0%,var(--bg-2) 54%,var(--bg-1) 100%);color:var(--t1);font-family:var(--fs)}
.login-card{width:360px;max-width:calc(100vw - 32px);border:1px solid var(--b1);border-radius:var(--r-lg);background:var(--bg-translucent-soft);padding:32px 28px 28px;box-shadow:0 24px 80px rgba(0,0,0,.42);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
.login-brand{display:flex;align-items:center;gap:10px;margin-bottom:24px}
.login-logo{width:28px;height:28px;display:flex;align-items:center}.login-logo svg{width:28px;height:28px}
.login-title{font-family:var(--fd);font-size:18px;font-weight:750;color:var(--t1);letter-spacing:-.01em}
.login-tag{font:600 10px var(--fm);color:var(--t3);letter-spacing:.06em;text-transform:uppercase}
.login-field{margin-bottom:16px}
.login-label{display:block;font:650 11px var(--fs);color:var(--t2);margin-bottom:6px}
.login-input{width:100%;height:40px;padding:0 14px;border-radius:var(--r-md);border:1px solid var(--b1);background:rgba(5,5,10,.72);color:var(--t1);font:650 13px var(--fs);outline:none;transition:border-color var(--dur-fast) var(--ease)}
.login-input::placeholder{color:var(--t3)}
.login-input:focus-visible{border-color:var(--ac);box-shadow:0 0 0 3px var(--ac-soft);outline-offset:0}
.login-error{padding:10px 14px;border-radius:var(--r-sm);font:600 11px var(--fs);margin-bottom:16px;display:none}
.login-error.is-err{display:block;background:var(--err-soft);border:1px solid var(--err-soft);color:var(--err)}
.login-error.is-cooldown{display:block;background:var(--warn-soft);border:1px solid var(--warn-soft);color:var(--warn)}
.login-actions{display:flex;justify-content:flex-end}
.login-btn{height:36px;padding:0 20px;border-radius:var(--r-md);border:1px solid var(--ac-mid);background:var(--ac-soft);color:var(--ac-bright);font:650 13px var(--fs);cursor:pointer;transition:all var(--dur-fast) var(--ease)}
.login-btn:hover{background:var(--ac-mid);color:var(--t1);box-shadow:var(--ac-glow)}
.login-btn:active{transform:translateY(1px)}
.login-btn[***REMOVED***d]{opacity:.4;pointer-events:none}
.login-spin{width:16px;height:16px;border-radius:50%;border:2px solid var(--ac-soft);border-top-color:var(--ac);animation:login-spin .7s linear infinite;display:inline-block;vertical-align:middle;margin-right:6px}
@keyframes login-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.login-spin{animation-duration:1.5s}}
</style>
<div class="login-shell">
  <form class="login-card" id="login-form" autocomplete="off">
    <div class="login-brand">
      <span class="login-logo">${Qe}</span>
      <div>
        <div class="login-title">掌斡</div>
        <div class="login-tag">omima中台 · 操作员登录</div>
      </div>
    </div>
    <div id="login-error" class="login-error"></div>
    <div class="login-field">
      <label class="login-label" for="login-pwd">操作密码</label>
      <input class="login-input" id="login-pwd" type="password" placeholder="输入 OB 操作员密码" autocomplete="current-password" />
    </div>
    <div class="login-actions">
      <button class="login-btn" id="login-submit" type="submit">登入控制台</button>
    </div>
  </form>
</div>`;const n=e.querySelector("#login-form"),i=e.querySelector("#login-pwd"),l=e.querySelector("#login-submit"),g=e.querySelector("#login-error");function s(b,h){g.textContent=b,g.className=`login-error is-${h}`}n.addEventListener("submit",async b=>{b.preventDefault();const h=i.value.trim();if(!h){s("请输入密码","err");return}l.***REMOVED***d=!0,l.innerHTML='<span class="login-spin"></span>验证中',g.className="login-error";try{const m=await r(h);if(m.ok){g.className="login-error",typeof t=="function"&&t();return}m.status===401?s("密码错误","err"):m.status===429?s("尝试次数过多，请等待 60 秒后再试","cooldown"):s(m.error||`服务器错误 (${m.status})`,"err")}catch{s("无法连接到 OB 后端","err")}finally{l.***REMOVED***d=!1,l.textContent="登入控制台"}}),requestAnimationFrame(()=>i.focus())}const Dt="modulepreload",jt=function(e,t){return new URL(e,t).href},Ge={},fe=function(t,r,n){let i=Promise.resolve();if(r&&r.length>0){const g=document.getElementsByTagName("link"),s=document.querySelector("meta[property=csp-nonce]"),b=s?.nonce||s?.getAttribute("nonce");i=Promise.allSettled(r.map(h=>{if(h=jt(h,n),h in Ge)return;Ge[h]=!0;const m=h.endsWith(".css"),x=m?'[rel="stylesheet"]':"";if(!!n)for(let f=g.length-1;f>=0;f--){const y=g[f];if(y.href===h&&(!m||y.rel==="stylesheet"))return}else if(document.querySelector(`link[href="${h}"]${x}`))return;const w=document.createElement("link");if(w.rel=m?"stylesheet":Dt,m||(w.as="script"),w.crossOrigin="",w.href=h,b&&w.setAttribute("nonce",b),document.head.appendChild(w),m)return new Promise((f,y)=>{w.addEventListener("load",f),w.addEventListener("error",()=>y(new Error(`Unable to preload CSS for ${h}`)))})}))}function l(g){const s=new Event("vite:preloadError",{cancelable:!0});if(s.payload=g,window.dispatchEvent(s),!s.defaultPrevented)throw g}return i.then(g=>{for(const s of g||[])s.status==="rejected"&&l(s.reason);return t().catch(l)})};async function Rt(){try{await fe(()=>import("./core-DhEqZVGG.js"),[],import.meta.url);const{createTauriTransport:e}=await fe(async()=>{const{createTauriTransport:t}=await import("./tauri-0y6qFUJ2.js");return{createTauriTransport:t}},__vite__mapDeps([0,1]),import.meta.url);return e()}catch{const{createHttpTransport:e}=await fe(async()=>{const{createHttpTransport:t}=await import("./http-DIwJLN7S.js");return{createHttpTransport:t}},[],import.meta.url);return e()}}const Xe="omima_ios_pwa_hint_dismissed_v1";function Gt(){if(typeof navigator>"u")return!1;const e=navigator.userAgent||"";return!!(/iPad|iPhone|iPod/.test(e)||e.includes("Mac")&&navigator.maxTouchPoints>1)}function Pt(){if(typeof window>"u")return!1;if(navigator.standalone===!0)return!0;try{return window.matchMedia("(display-mode: standalone)").matches}catch{return!1}}function Ft(){try{return sessionStorage.getItem(Xe)==="1"}catch{return!1}}function Ut(){try{sessionStorage.setItem(Xe,"1")}catch{}}function Wt(e){if(!Gt()||!Pt()||e&&e.kind==="tauri"||Ft())return;const t=document.createElement("div");t.className="ios-pwa-hint",t.setAttribute("role","status"),t.innerHTML=`
    <style>
      .ios-pwa-hint {
        position: fixed; left: 12px; right: 12px; bottom: 12px; z-index: 9999;
        background: rgba(8,8,23,.94); color: var(--t1, #dfecf3);
        border: 1px solid rgba(232,195,106,.55);
        border-radius: 12px; padding: 10px 14px;
        display: flex; gap: 10px; align-items: center;
        font: 600 12px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        box-shadow: 0 12px 32px rgba(0,0,0,.45);
        backdrop-filter: blur(6px);
      }
      .ios-pwa-hint .dot {
        width: 8px; height: 8px; border-radius: 50%;
        background: #e8c36a; flex-shrink: 0;
        box-shadow: 0 0 8px rgba(232,195,106,.55);
      }
      .ios-pwa-hint .body { flex: 1; min-width: 0; }
      .ios-pwa-hint .title { font-size: 12px; font-weight: 700; color: #e8c36a; margin-bottom: 2px; }
      .ios-pwa-hint .msg { font-size: 11px; color: #b8c5cd; }
      .ios-pwa-hint button {
        flex-shrink: 0; background: transparent; border: 1px solid rgba(255,255,255,.18);
        color: #b8c5cd; font: 600 11px inherit; padding: 4px 10px;
        border-radius: 6px; cursor: pointer;
      }
    </style>
    <span class="dot" aria-hidden="true"></span>
    <div class="body">
      <div class="title">iOS PWA 后台限制</div>
      <div class="msg">切到后台后约 30 秒会冻结进程，Agent 推送的消息会丢失。保持掌斡前台运行，或使用桌面 Tauri 版。</div>
    </div>
    <button type="button" aria-label="关闭提示">知道了</button>
  `,t.querySelector("button").addEventListener("click",()=>{Ut(),t.remove()}),document.body.appendChild(t)}window.__OB_BOOT_STAGE="main-loaded";const q=document.getElementById("app");let v=null,S=null,K=null,$=null,T=null,ae=null,ne=null,F=null;function Kt(e){return(String(e||"").replace(/[^一-龥a-zA-Z0-9]/g,"").slice(0,2)||String(e||"?").slice(0,2)).toUpperCase()}const Zt={C2:"合同与法律事务",R2:"软件研发",R4:"架构设计",R5:"运维部署","scc-jd-ecs":"服务器管理",老何:"架构/服务器"};function et(e){const t=String(e?.name||"");return e?.status!=="***REMOVED***d"&&t!=="test-onboard"&&t!=="O4"}function U(e){return e==="online"||e==="healthy"?"online":e==="busy"||e==="working"||e==="degraded"?"busy":"offline"}async function Yt(){if(!v)return[];try{const t=(await v.fetchAgents())?.agents;if(Array.isArray(t))return t;if(t&&typeof t=="object")return Object.values(t)}catch(e){console.warn("[main] fetchAgents failed",e),T&&(T.innerHTML='<p class="ob-list-empty">Agent ???????OB ??????</p>')}return[]}async function Vt(){if(!v||typeof v.fetchSystemLamp!="function")return null;try{return await v.fetchSystemLamp()}catch{return null}}function tt(e,t=[]){if(!ae||!ne)return;if(!e){const n=(t||[]).filter(et),i=n.filter(l=>U(l.status)!=="offline").length;ae.className="ob-conn-dot"+(i>0?" green":n.length>0?" amber":" red"),ne.textContent=n.length?`${i} / ${n.length}`:"离线",F&&(F.title="未读取到 OB 聚合灯，使用 Agent 列表降级显示");return}const r=e.state||"red";if(ae.className=`ob-conn-dot ${r==="green"?"green":r==="yellow"?"amber":"red"}`,ne.textContent=`${e.ready_agents||0} / ${e.total_agents||0}`,F){const n=Array.isArray(e.next_actions)?e.next_actions.join(" / "):"";F.title=[e.label,e.reason,n].filter(Boolean).join(" · ")}}function Jt(e){if(!T)return;const t=(e||[]).filter(et);try{window.__ZHANGWO_AGENTS=t}catch{}if(t.filter(n=>U(n.status)!=="offline").length,tt(null,t),t.length===0){T.innerHTML='<p class="ob-list-empty">暂无 Agent</p>';return}const r=[...t].sort((n,i)=>{const l=U(n.status)!=="offline",g=U(i.status)!=="offline";return l===g?0:l?-1:1});T.innerHTML="";for(const n of r){const i=U(n.status),l=i!=="offline",g=Kt(n.name||""),s=Zt[n.name]||n.role||n.type||"",b=document.createElement("div");b.className=`ob-item${l?" can-click":" dim"}${K===n.id?" selected":""}`,b.dataset.id=n.id,b.innerHTML=`
      <div class="ob-av-wrap">
        <div class="ob-av${l?" on":" off"}">${g}</div>
        <span class="ob-av-badge ${i}"></span>
      </div>
      <div class="ob-item-info">
        <div class="ob-item-name">${n.name||"未命名"}</div>
        ${s?`<div class="ob-item-role">${s}</div>`:""}
      </div>`,l&&b.addEventListener("click",()=>Xt(n)),T.appendChild(b)}}function Qt(){const e=async()=>{try{const[t,r]=await Promise.all([Yt(),Vt()]);Jt(t),r&&tt(r,t)}catch(t){console.warn("[main] poll failed",t),T&&(T.innerHTML='<p class="ob-list-empty">OB ???????????</p>')}};e(),setInterval(e,5e3)}function Xt(e){K=e.id,T?.querySelectorAll(".ob-item").forEach(t=>t.classList.toggle("selected",t.dataset.id===e.id)),S||($.innerHTML="",S=qt($),S.onClose(()=>ie())),S.selectAgent(e)}function ie(){if(K=null,S?.clearAgent)try{S.clearAgent()}catch{}S=null,T?.querySelectorAll(".ob-item").forEach(e=>e.classList.remove("selected")),$&&($.innerHTML=`
    <div class="ob-welcome">
      <div class="ob-welcome-ico"><svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4l3.6 7.4 8.2 1.2-5.9 5.8 1.4 8.2L16 23l-7.3 3.6 1.4-8.2-5.9-5.8 8.2-1.2z"/></svg></div>
      <p class="ob-welcome-text">选择左侧 Agent 开始协作</p>
      <p class="ob-welcome-hint">在线 Agent 可直接发消息</p>
    </div>`)}function er(){if(S?.clearAgent)try{S.clearAgent()}catch{}S=null,K=null,T?.querySelectorAll(".ob-item").forEach(e=>e.classList.remove("selected")),$.innerHTML="",$._onBack=ie,mt($,()=>rt())}function rt(){if(S?.clearAgent)try{S.clearAgent()}catch{}S=null,K=null,T?.querySelectorAll(".ob-item").forEach(e=>e.classList.remove("selected")),$.innerHTML="",$._onTimelineBack=ie,$._onBack=ie,_t($)}function tr(){q.innerHTML=`
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html,body,#app{height:100%;overflow:hidden}
.ob-shell{display:flex;height:100%;background:radial-gradient(circle at 42% 18%,var(--ac-soft),transparent 34%),linear-gradient(145deg,var(--bg-1) 0%,var(--bg-2) 48%,var(--bg-1) 100%);color:var(--t1);font-family:var(--fs);-webkit-font-smoothing:antialiased}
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
.ob-sidebar-nav{flex-shrink:0;border-top:1px solid var(--b1);padding:8px;position:relative;z-index:1;background:rgba(8,8,23,.70)}
.ob-nav-btn{width:100%;height:34px;padding:0 10px;border-radius:var(--r-md);border:1px solid var(--b1);background:rgba(12,12,22,.42);color:var(--t2);font:650 12px var(--fs);cursor:pointer;display:flex;align-items:center;gap:7px;transition:all var(--dur-fast) var(--ease);margin-top:6px}
.ob-nav-btn:hover{background:var(--ac-soft);border-color:var(--ac-mid);color:var(--t1)}
.ob-main{flex:1;min-width:0;display:flex;flex-direction:column;background:radial-gradient(circle at 52% 34%,var(--ac-soft),transparent 28%)}
.ob-welcome{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;padding:40px}
.ob-welcome-ico{width:48px;height:48px;display:flex;align-items:center;justify-content:center;color:var(--ac);opacity:.7;margin-bottom:4px}
.ob-welcome-ico svg{width:100%;height:100%}
.ob-welcome-text{font-family:var(--fd);font-size:16px;font-weight:600;color:var(--t1);letter-spacing:-0.01em}
.ob-welcome-hint{font:600 11px var(--fm);color:var(--t3);letter-spacing:0.04em}
.ob-spin{width:20px;height:20px;border-radius:50%;border:2px solid var(--ac-soft);border-top-color:var(--ac);animation:ob-spin .7s linear infinite;margin:16px auto}
@keyframes ob-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion: reduce){.ob-spin{animation-duration:1.5s}}

/* OB M1 final: unmanned communication cockpit shell */
.ob-shell{position:relative;overflow:hidden;background:radial-gradient(circle at 42% 18%,var(--ac-soft),transparent 34%),linear-gradient(145deg,var(--bg-1) 0%,var(--bg-2) 48%,var(--bg-1) 100%)}
.ob-shell::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(5,5,10,.62),rgba(8,8,18,.44) 30%,rgba(8,8,18,.20) 62%,rgba(5,5,10,.58)),url('/cockpit-map-no-seat.png') center/cover no-repeat;opacity:.72;filter:saturate(.92) contrast(1.06) brightness(1.16);transform:scale(1.02);pointer-events:none}
.ob-shell::after{content:"";position:absolute;inset:0;background:radial-gradient(circle at 62% 12%,rgba(146,120,242,.16),transparent 26%),radial-gradient(circle at 74% 78%,rgba(146,120,242,.10),transparent 32%);pointer-events:none}
.ob-sidebar{background:rgba(12,12,24,.84);border-right:1px solid rgba(196,199,211,.20);z-index:1;backdrop-filter:blur(14px) saturate(1.08);-webkit-backdrop-filter:blur(14px) saturate(1.08);box-shadow:inset -1px 0 0 rgba(255,255,255,.065)}
.ob-brand{height:56px;background:linear-gradient(180deg,rgba(14,13,29,.82),rgba(8,8,23,.58))}
.ob-brand-tag{letter-spacing:.06em;text-transform:uppercase;color:var(--t3)}
.ob-conn{height:24px;padding:0 8px;gap:6px;border:1px solid var(--b1);border-radius:999px;background:rgba(12,12,22,.50)}
.ob-conn-dot{width:7px;height:7px}.ob-conn-dot.green{animation:ob-breathe 2.8s var(--ease) infinite}.ob-conn-txt{max-width:64px;color:var(--t2)}
.ob-item{background:rgba(12,12,22,.36);box-shadow:inset 0 1px 0 rgba(255,255,255,.035)}
.ob-main{position:relative;z-index:1;background:linear-gradient(180deg,rgba(8,8,20,.08),rgba(8,8,20,.24))}
.ob-welcome{animation:ob-panel-settle .36s var(--ease) both}.ob-welcome::before{content:"RADIO CONSOLE";font:700 11px var(--fm);letter-spacing:.16em;color:var(--ac-text);padding:7px 12px;border:1px solid var(--ac-mid);border-radius:999px;background:rgba(12,12,22,.54);box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
@keyframes ob-panel-settle{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:translateY(0)}}
@keyframes ob-breathe{0%,100%{opacity:.72;transform:scale(.92)}50%{opacity:1;transform:scale(1.08)}}
@media (prefers-reduced-motion: reduce){.ob-welcome,.ob-conn-dot.green{animation-duration:0.001ms!important;animation-iteration-count:1!important}}

</style>
<div class="ob-shell">
  <aside class="ob-sidebar">
    <div class="ob-brand">
      <span class="ob-logo">${Qe}</span>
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
    <div class="ob-sidebar-nav">
      <button class="ob-nav-btn" id="ob-btn-dash">运行看板</button>
      <button class="ob-nav-btn" id="ob-btn-tl">事件复盘</button>
    </div>
  </aside>
  <div class="ob-main" id="ob-main">
    <div class="ob-welcome">
      <div class="ob-welcome-ico"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4l3.6 7.4 8.2 1.2-5.9 5.8 1.4 8.2L16 23l-7.3 3.6 1.4-8.2-5.9-5.8 8.2-1.2z"/></svg></div>
      <p class="ob-welcome-text">选择左侧 Agent 开始协作</p>
      <p class="ob-welcome-hint">左侧是工作区 · 右侧会进入对话流</p>
    </div>
  </div>
</div>`,$=document.getElementById("ob-main"),T=document.getElementById("ob-agent-list"),ae=document.getElementById("ob-dot"),ne=document.getElementById("ob-conn-txt"),F=document.getElementById("ob-lamp"),document.getElementById("ob-btn-dash").addEventListener("click",er),document.getElementById("ob-btn-tl").addEventListener("click",rt)}async function rr(){if(!v)return;let e=null;try{e=await v.loadConfig()}catch{}const t=e?.ai?.remote?.gateway_password||"",r=e?.ai?.remote?.gateway_username||"admin";if(t)for(let n=1;n<=5;n++)try{await v.loginGateway({username:r,password:t});break}catch{await new Promise(i=>setTimeout(i,n*1e3))}try{await Mt(v)}catch{}}async function ar(){window.__OB_BOOT_STAGE="boot-start";try{v=await Rt(),window.__OB_BOOT_STAGE=`transport:${v?.kind||"unknown"}`}catch(t){console.warn("[boot] detectTransport failed:",t),v=null}v&&typeof v.setOnAuthExpired=="function"&&v.setOnAuthExpired(()=>{console.warn("[main] auth expired — showing login"),q.innerHTML="",Re(q,{onSuccess:ue,login:v.login.bind(v)})});let e=!1;if(v&&typeof v.probeAuth=="function")try{e=!!(await v.probeAuth())?.needsAuth}catch{}if(e){window.__OB_BOOT_STAGE="login-required",Re(q,{onSuccess:ue,login:v.login.bind(v)});return}await ue()}async function ue(){q.innerHTML="",tr(),Qt();try{v&&await rr()}catch(e){console.warn("[boot] gateway boot failed",e)}try{Wt(v)}catch{}window.__OB_BOOT_STAGE="shell-ready"}ar().catch(e=>{console.error("[boot] fatal",e),q.innerHTML='<div style="padding:24px;color:#f0f1f6;background:#171724;height:100%;font-family:Segoe UI,system-ui">OB ???????????????????????</div>'});
