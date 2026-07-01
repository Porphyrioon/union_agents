const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./tauri-0y6qFUJ2.js","./core-DhEqZVGG.js"])))=>i.map(i=>d[i]);
(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const i of document.querySelectorAll('link[rel="modulepreload"]'))n(i);new MutationObserver(i=>{for(const c of i)if(c.type==="childList")for(const g of c.addedNodes)g.tagName==="LINK"&&g.rel==="modulepreload"&&n(g)}).observe(document,{childList:!0,subtree:!0});function a(i){const c={};return i.integrity&&(c.integrity=i.integrity),i.referrerPolicy&&(c.referrerPolicy=i.referrerPolicy),i.crossOrigin==="use-credentials"?c.credentials="include":i.crossOrigin==="anonymous"?c.credentials="omit":c.credentials="same-origin",c}function n(i){if(i.ep)return;i.ep=!0;const c=a(i);fetch(i.href,c)}})();const Ke="http://111.228.42.18:8000",yt="http://111.228.42.18:8001";function wt(e,t,a){e.innerHTML=`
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
</div>`,e.querySelector("#dash-back").addEventListener("click",()=>{e.innerHTML="",e._onBack&&e._onBack()}),e.querySelector("#btn-refresh").addEventListener("click",Me),e.querySelector("#btn-timeline").addEventListener("click",()=>{e.innerHTML="",typeof t=="function"&&t()}),Me()}async function kt(){if(transport)try{return await transport.fetchAgents()}catch{}try{const e=Array.isArray(window.__ZHANGWO_AGENTS)?window.__ZHANGWO_AGENTS:[],t=Array.isArray(window.__ZHANGWO_TASKS)?window.__ZHANGWO_TASKS:[];if(e.length||t.length)return{agents:e,tasks:t,devFallback:!0}}catch{}try{const e=await fetch(`${Ke}/agents`,{headers:{Accept:"application/json"}}),t=e.ok?await e.json():[];return{agents:Array.isArray(t)?t:t?.agents||[],tasks:[],devFallback:!0}}catch{return{agents:[],tasks:[],devFallback:!0}}}async function _t(){const e=Ce(`${yt}/boundary`),t=Ce(`${Ke}/boundary`),[a,n]=await Promise.allSettled([e,t]);return{gateway:Ie(a),orchestrator:Ie(n)}}async function Ce(e){const t=await fetch(e,{headers:{Accept:"application/json"}});if(!t.ok)throw new Error(`HTTP ${t.status}`);return await t.json()}function Ie(e){return e.status==="fulfilled"?{ok:!0,value:e.value}:{ok:!1,error:String(e.reason||"request failed")}}async function Me(){const t=document.querySelector("#dash-clock");t&&(t.textContent=new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}));try{const a=_t(),n=await kt(),i=await a,c=Array.isArray(n?.agents)?n.agents:[],g=Array.isArray(n?.tasks)?n.tasks:[];try{window.__ZHANGWO_TASKS=g}catch{}const s=c.filter(m=>m?.status!=="***REMOVED***d"),h=s.filter(m=>["online","healthy","busy","working","degraded"].includes(m.status)).length,b=g.filter(m=>!["done","complete","completed"].includes(String(m.status||""))).length;$("#dash-agent-count",n?.devFallback?"开发预览":`${s.length} Agent`),$("#kpi-online",String(h)),$("#kpi-online-sub",`${s.length} 个已注册`),$("#kpi-tasks",String(g.length||b||0)),$("#flow-agent-state",h>0?"运行中":"待命"),Tt(i),At(s),St(g,n?.devFallback)}catch(a){$("#dash-clock","连接异常"),F("#agent-list","暂时无法读取 Agent"),F("#task-list",String(a).slice(0,80))}}function $(e,t){const a=document.querySelector(e);a&&(a.textContent=t)}function At(e){const t=document.querySelector("#agent-list");if(t){if(!e.length)return F("#agent-list","暂无 Agent");t.innerHTML=e.slice(0,8).map(a=>{const n=Ze(a.status),i=z(a.name||a.id||"未命名"),c=z(a.role||a.type||a.agent_type||"协作席位");return`<div class="dash-row"><span class="row-light ${n}"></span><div class="row-main"><div class="row-title">${i}</div><div class="row-sub">${c}</div></div><span class="row-tag">${Ye(a.status)}</span></div>`}).join("")}}function St(e,t=!1){const a=document.querySelector("#task-list");if(a){if(t&&!e.length)return F("#task-list","掌斡客户端内读取任务");if(!e.length)return F("#task-list","暂无任务");a.innerHTML=e.slice(0,8).map(n=>{const i=Ze(n.status),c=z(n.title||n.name||n.id||"未命名任务"),g=z(n.agent_id||n.created_by||n.id||"待分配");return`<div class="dash-row"><span class="row-light ${i}"></span><div class="row-main"><div class="row-title">${c}</div><div class="row-sub">${g}</div></div><span class="row-tag">${Ye(n.status)}</span></div>`}).join("")}}function Tt(e){const t=!!e?.gateway?.ok,a=!!e?.orchestrator?.ok,n=t&&a;$("#boundary-state",n?"已发布":t||a?"部分发布":"待部署"),$("#boundary-flow-note",n?"UAS 自有链路已核验":"等待服务器发布 /boundary"),$("#flow-gateway-state",t?"已核验":"待部署"),$("#flow-orc-state",a?"已核验":"待部署");const i=Be(e?.gateway,"Gateway /boundary"),c=Be(e?.orchestrator,"Orchestrator /boundary"),g=Oe(e?.gateway?.value)||Oe(e?.orchestrator?.value)||"外部参考隔离",s=[ue("Gateway 边界",t,i),ue("Orchestrator 边界",a,c),ue("Lark CLI / 飞书云",!0,g)],h=document.querySelector("#boundary-list");h&&(h.innerHTML=s.join(""))}function Be(e,t){if(!e?.ok)return String(e?.error||t).slice(0,64);const a=e.value?.component||t,n=e.value?.boundary_version||"version?";return`${a} · ${n}`}function Oe(e){const a=(Array.isArray(e?.external_references)?e.external_references:[]).find(n=>String(n?.name||"").includes("Lark")||String(n?.name||"").includes("飞书"));return a?a.relation==="reference_only"?"reference_only，不进入 UAS 链路":String(a.relation||"外部参考隔离"):""}function ue(e,t,a){return`<div class="dash-row"><span class="row-light ${t?"online":"busy"}"></span><div class="row-main"><div class="row-title">${z(e)}</div><div class="row-sub">${z(a)}</div></div><span class="row-tag">${t?"通过":"待部署"}</span></div>`}function F(e,t){const a=document.querySelector(e);a&&(a.innerHTML=`<div class="dash-row"><span class="row-light"></span><div class="row-main"><div class="row-title">${z(t)}</div><div class="row-sub">等待同步</div></div></div>`)}function Ze(e){const t=String(e||"").toLowerCase();return["online","healthy","done","complete","completed"].includes(t)?"online":["busy","working","running","doing","leased","pending"].includes(t)?"busy":["error","failed","fail"].includes(t)?"error":"offline"}function Ye(e){const t=String(e||"").toLowerCase();return["online","healthy"].includes(t)?"在线":["busy","working","running","doing"].includes(t)?"运行":["done","complete","completed"].includes(t)?"完成":["pending","leased"].includes(t)?"待办":["error","failed","fail"].includes(t)?"异常":e?String(e):"离线"}function z(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}const Ve="http://111.228.42.18:8000";function Et(e,t){let a=[],n=null;e.innerHTML=`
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
</div>`;const i=e.querySelector("#tl-back"),c=e.querySelector("#tl-refresh"),g=e.querySelector("#tl-search");i.addEventListener("click",()=>{typeof e._onTimelineBack=="function"?e._onTimelineBack():typeof e._onBack=="function"&&e._onBack()}),c.addEventListener("click",s),g.addEventListener("input",h),s();async function s(){try{const x=await Lt();a=Array.isArray(x?.tasks)?x.tasks:[],h(),a.length&&!n&&b(a[0]),a.length||He("暂无任务可复盘")}catch(x){He(`读取失败：${String(x).slice(0,80)}`)}}function h(){const x=e.querySelector("#tl-task-list"),_=(g.value||"").toLowerCase(),y=a.filter(u=>String(u.title||u.name||u.id||"").toLowerCase().includes(_));x.innerHTML=y.length?y.slice(0,40).map(u=>`<div class="tl-task${n?.id===u.id?" active":""}" data-id="${C(u.id||"")}"><div class="tl-task-title">${C(u.title||u.name||u.id||"未命名任务")}</div><div class="tl-task-meta">${C(u.status||"未知")} · ${C(u.agent_id||u.created_by||"待分配")}</div></div>`).join(""):'<div class="tl-empty" style="height:160px">没有匹配任务</div>',x.querySelectorAll(".tl-task").forEach(u=>{u.addEventListener("click",()=>{const k=a.find(B=>String(B.id)===u.dataset.id);k&&b(k)})})}async function b(x){n=x,h(),e.querySelector("#tl-current-title").textContent=x.title||x.name||x.id||"未命名任务",e.querySelector("#tl-current-note").textContent=`${x.status||"未知状态"} · ${x.agent_id||x.created_by||"待分配"}`,e.querySelector("#tl-stream").innerHTML='<div class="tl-empty">正在读取事件</div>';const _=await $t(x);m(_,x)}function m(x,_){const y=e.querySelector("#tl-stream"),u=Ct(x,_);y.innerHTML=u.map(k=>{const B=k.tone||"thinking";return`<article class="tl-event tl-event-${B}">
        <div class="tl-time">${C(k.time)}</div>
        <div>
          <span class="tl-pill ${B}">${C(k.label)}</span>
          <div class="tl-event-title">${C(k.title)}</div>
          <div class="tl-event-body">${C(k.body)}</div>
        </div>
      </article>`}).join("")}}async function Lt(){if(transport)try{return await transport.fetchAgents()}catch{}try{const e=Array.isArray(window.__ZHANGWO_TASKS)?window.__ZHANGWO_TASKS:[];if(e.length)return{tasks:e,devFallback:!0}}catch{}try{const e=await fetch(`${Ve}/tasks`,{headers:{Accept:"application/json"}}),t=e.ok?await e.json():[];return{tasks:Array.isArray(t)?t:t?.tasks||[],devFallback:!0}}catch{return{tasks:[],devFallback:!0}}}async function $t(e){if(!e?.id)return[];try{const t=await fetch(`${Ve}/events?task_id=${encodeURIComponent(e.id)}`,{headers:{Accept:"application/json"}});if(!t.ok)return[];const a=await t.json();return Array.isArray(a)?a:a?.events||[]}catch{return[]}}function Ct(e,t){return e?.length?e.slice(-80).map(a=>{const n=String(a.type||a.event_type||"event").toLowerCase(),i=n.includes("tool")?"tool":n.includes("finish")||n.includes("done")||n.includes("complete")?"final":"thinking";return{tone:i,label:i==="tool"?"工具":i==="final"?"结论":"过程",title:It(n),body:a.message||a.text||a.summary||JSON.stringify(a.payload||a.data||a).slice(0,300),time:Mt(a.ts||a.time||a.created_at)}}):[{tone:"thinking",label:"过程",title:"任务已进入复盘视图",body:t?.title||t?.id||"当前任务暂无事件流。",time:"现在"},{tone:"tool",label:"证据",title:"事件记录未返回",body:"后续接入 Gateway / Orchestrator 事件后，这里会展示工具调用、证据、门禁与回放记录。",time:"待同步"},{tone:"final",label:"结论",title:"等待最终输出",body:"最终结论会和过程、工具记录分层展示，避免大信息量时混在一起。",time:"待同步"}]}function It(e){return e.includes("tool")?"工具调用":e.includes("gate")?"铁律 / ILS 门禁":e.includes("rag")||e.includes("memory")?"记忆命中":e.includes("complete")||e.includes("done")||e.includes("finish")?"最终输出":e.includes("error")||e.includes("fail")?"异常":"推理过程"}function Mt(e){if(!e)return"--:--";const t=new Date(e);return Number.isNaN(t.getTime())?String(e).slice(0,12):t.toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"})}function He(e){const t=document.querySelector("#tl-stream");t&&(t.innerHTML=`<div class="tl-empty">${C(e)}</div>`)}function C(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}let A=null,ze=null,Ne=!1,qe=!1,Bt=null;const I=new Map,R=new Map,ve=new Set,xe=new Set,ye=new Set;function H(e){try{console.log("[chat]",String(e))}catch{}}function Ot(e){if(!(!e||!e.event_id))try{localStorage.setItem("OMIMA_CHAT_LAST_EVENT_ID",String(e.event_id))}catch{}}function De(e){return e?e.accepted===!0||e.status==="accepted"||e.status==="sent"?typeof e.delivered_to_connections=="number"?e.delivered_to_connections>0:e.target_connected!==!1:!1:!0}function le(e){if(e?.kind){Qe(e);return}Ot(e);const t=e.conv_id||"";if(H(`routeChatEvent conv=${t} hasListener=${I.has(t)} keys=[${[...I.keys()].join(",")}]`),t&&I.has(t)){I.get(t)(e);return}if(t){const a=R.get(t)||[];a.push(e),R.set(t,a),H(`queued event without active listener conv=${t}`),console.warn("[CHAT] queued event without active listener",{convId:t,from:e.from_agent_id||e.from})}else H("dropped event without conv_id"),console.warn("[CHAT] dropped event without conv_id",e)}function Je(e){return e?{...e,text:e.text||e.content||"",from_agent_id:e.from_agent_id||e.from_agent||"",target_agent_id:e.target_agent_id||e.to_agent||"",conv_id:e.conv_id||"",type:"chat"}:null}function Qe(e){if(e?.kind){if(e.kind==="message"){const t=Je(e.data);if(!t)return;for(const a of ve)a(t);if(t.conv_id)le(t);else for(const a of I.values())a(t);return}if(e.kind==="status"){for(const t of xe)t(e.data||{});return}if(e.kind==="workflow")for(const t of ye)t(e.data||{})}}let he=!1;async function Ht(e={}){if(he)return;let t="";try{t=localStorage.getItem("OMIMA_CHAT_LAST_EVENT_ID")||""}catch{}if(t&&A){he=!0;try{const a=await A.gatewayReplay({since_event_id:t}),n=Array.isArray(a?.events)?a.events:[];for(const i of n)(i?.type||"")==="chat"&&le(i);n.length&&H(`replayed chat events count=${n.length} since=${t}`)}catch(a){H(`chat replay failed since=${t} err=${a}`),console.warn("[CHAT] replay failed",a)}finally{he=!1}}}function Re(e){const t=R.get(e);if(!(!t||t.length===0)){R.delete(e);for(const a of t)le(a)}}async function we(){if(Ne||qe)return!0;if(!A)return!1;if(typeof A.chatStreamListen=="function")try{return Bt=await A.chatStreamListen(e=>{Qe(e)}),qe=!0,H("ensureChatReceive: OB chat stream active"),!0}catch(e){console.warn("[CHAT] OB chat stream failed, fallback to Gateway WS",e)}return await A.gatewayListen(e=>{le(e)}),Ne=!0,H("ensureChatReceive: transport WS path active"),!0}async function zt(e){return e&&(A=e),await tt(),we()}async function Nt(e=3e3){if(S.state==="ready")return!0;if(!await we())return!1;const a=Date.now()+e;for(;Date.now()<a;){if(S.state==="ready")return!0;await new Promise(n=>setTimeout(n,100))}return!1}let S={state:"init"},je=!1,Pe=!1;function Xe(){try{return localStorage.getItem("OMIMA_SKIP_RITUAL")==="1"}catch{return!1}}function et(){const e=document.getElementById("ch-ws-status");if(!e)return;const t=S.state;let a="",n="连接中";t==="ready"?(a="connected",n="在线"):t==="connected"?(a="connecting",n="握手中"):t==="error"?(a="error",n=S.has_token?"连接失败":"未登录"):t==="disconnected"?(a="disconnected",n="重连中"):t==="connecting"&&(a="connecting",n=(S.has_token,"连接中")),e.className="ch-ws-pill"+(a?" "+a:"");const i=e.querySelector(".ws-label");i&&(i.textContent=n),e.title=S.err||"",t==="ready"&&!Pe&&!Xe()&&(e.classList.add("ritual-flash"),setTimeout(()=>e.classList.remove("ritual-flash"),900)),Pe=t==="ready"}async function tt(){je||A&&(je=!0,await A.gatewayStatusListen(e=>{S=e||{},et(),S.state==="ready"&&Ht()}))}function qt(e){if(!e)return"";let t=O(e);return t=t.replace(/```(\w*)\n([\s\S]*?)```/g,(a,n,i)=>{const c=Dt(i.trim(),n||"");return`<pre class="md-code-block"><code class="md-code${n?" lang-"+O(n):""}">${c}</code></pre>`}),t=t.replace(/`([^`]+)`/g,'<code class="md-inline-code">$1</code>'),t=t.replace(/\*\*\*(.+?)\*\*\*/g,"<strong><em>$1</em></strong>"),t=t.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>"),t=t.replace(/\*(.+?)\*/g,"<em>$1</em>"),t=t.replace(/\[([^\]]+)\]\(([^)]+)\)/g,'<a href="$2" target="_blank" rel="noopener" class="md-link">$1</a>'),t=t.replace(/^### (.+)$/gm,'<h4 class="md-h4">$1</h4>'),t=t.replace(/^## (.+)$/gm,'<h3 class="md-h3">$1</h3>'),t=t.replace(/^# (.+)$/gm,'<h2 class="md-h2">$1</h2>'),t=t.replace(/^[*-] (.+)$/gm,'<li class="md-li">$1</li>'),t=t.replace(/((?:<li class="md-li">.*<\/li>\n?)+)/g,'<ul class="md-ul">$1</ul>'),t=t.replace(/^&gt; (.+)$/gm,'<blockquote class="md-blockquote">$1</blockquote>'),t=t.replace(/^(---|\*\*\*)$/gm,'<hr class="md-hr">'),t=t.replace(/\n/g,"<br>"),t}function Dt(e,t){let a=e;a=a.replace(/(&quot;(?:[^&]|&(?!quot;))*&quot;)/g,'<span class="syn-string">$1</span>'),a=a.replace(/(&#39;(?:[^&]|&(?!#39;))*&#39;)/g,'<span class="syn-string">$1</span>'),a=a.replace(/(`[^`]*`)/g,'<span class="syn-string">$1</span>'),t==="python"||t==="py"||t==="sh"||t==="bash"||t==="yaml"||t==="yml"?a=a.replace(/(#.*)/g,'<span class="syn-comment">$1</span>'):(a=a.replace(/(\/\/.*)/g,'<span class="syn-comment">$1</span>'),a=a.replace(/(\/\*[\s\S]*?\*\/)/g,'<span class="syn-comment">$1</span>'));const n="\\b(?:function|const|let|var|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|this|async|await|try|catch|throw|import|export|default|from|true|false|null|undefined|def|class|import|from|return|if|elif|else|for|while|in|is|not|and|or|True|False|None|with|as|yield|raise|except|finally|pass|print|echo|exit|source|export|local)\\b";return a=a.replace(new RegExp(n,"g"),'<span class="syn-keyword">$&</span>'),a=a.replace(/\b(\d+\.?\d*)\b/g,'<span class="syn-number">$1</span>'),a}function O(e){return e?String(e).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"):""}const Ge=["#4cc9d8","#a78bfa","#34d399","#fbbf24","#f87171","#60a5fa"];function at(e){let t=0;for(let a=0;a<e.length;a++)t=e.charCodeAt(a)+((t<<5)-t);return Ge[Math.abs(t)%Ge.length]}function Ue(e){return at(e)}function Rt(e){return at(e)}function jt(e){if(!e)return new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"});const t=new Date(e);return isNaN(t.getTime())?new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}):t.toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"})}function Pt(e,t,a){let n=[],i=null,c=!1,g=0,s=null,h=null;const b=new Map,m=new Set,x=`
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
.ch-tool{width:34px;height:34px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--t3);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:all var(--dur-fast) var(--ease)}
.ch-tool svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;transition:filter var(--dur-fast) var(--ease)}
.ch-tool:hover{border-color:var(--ac-mid);background:var(--ac-soft);color:var(--ac-bright)}
.ch-tool:hover svg{filter:drop-shadow(0 0 6px var(--ac))}
.ch-tool:active{transform:translateY(.5px)}
.ch-tool:focus-visible{box-shadow:var(--ac-glow)}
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
@media (prefers-reduced-motion: reduce){.chat-shell::before,.ch-row,.ch-ws-pill.ritual-flash{animation-duration:0.001ms!important;animation-iteration-count:1!important}}

/* Two-tier failure states: soft = transient, auto-retries, low visual weight.
   hard = structural (gateway down / auth expired), needs explicit user action. */
.ch-msg-status.soft-fail{color:var(--t3);border-style:dashed;border-color:var(--b2);background:rgba(255,255,255,.02);opacity:.76}
.ch-msg-status.hard-fail{color:var(--warn);border:2px solid color-mix(in srgb,var(--warn) 54%,var(--ac));background:var(--warn-soft);opacity:1}
.ch-hard-actions{display:inline-flex;gap:6px;margin-left:8px}
.ch-hard-actions button{height:20px;padding:0 8px;border-radius:999px;border:1px solid var(--warn);background:transparent;color:var(--warn);font:700 10px var(--fm);cursor:pointer}
.ch-hard-actions button:hover{background:var(--warn-soft)}

/* Composer tool rail: attachment capability stays visible (scene-gated, not hard-deleted);
   voice is demoted (low opacity, non-primary) rather than removed. */
.ch-tools-rail{display:flex;gap:2px;flex-shrink:0;align-self:flex-end;padding-bottom:1px}
.ch-tool.demoted{opacity:.62;cursor:not-allowed}
.ch-tool.demoted:hover{background:transparent;color:var(--t3)}
.ch-tool.demoted:hover svg{filter:none}
.ch-tool:***REMOVED***d{pointer-events:none}

/* Connect ritual: gated flash, fires only on the false→true ready edge (see renderWsStatus). */
.ch-ws-pill.ritual-flash{animation:ch-ritual-pulse .85s var(--ease)}
@keyframes ch-ritual-pulse{0%{box-shadow:0 0 0 0 var(--ac-mid)}60%{box-shadow:0 0 0 6px transparent}100%{box-shadow:0 0 0 0 transparent}}
.ch-skip-anim{display:inline-flex;align-items:center;gap:4px;font:600 10px var(--fm);color:var(--t3);cursor:pointer;user-select:none}
.ch-skip-anim input{accent-color:var(--ac)}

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
      <label class="ch-skip-anim" title="高频模式：跳过接入动效，仅首次接入或重连触发">
        <input type="checkbox" id="ch-skip-anim" /> 高频
      </label>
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
      <div class="ch-tools-rail">
        <button type="button" class="ch-tool" data-dom-id="attach-evidence" title="附证据 · 按场景开启"><svg viewBox="0 0 24 24"><path d="M19.5 8.5 9.6 18.4a4 4 0 0 1-5.66-5.66l9.2-9.2a2.7 2.7 0 0 1 3.82 3.82l-8.49 8.49a1.4 1.4 0 0 1-1.98-1.98l7.07-7.07"/></svg></button>
        <button type="button" class="ch-tool" data-dom-id="screenshot-evidence" title="截图证据 · 按场景开启"><svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2.2"/><circle cx="8.4" cy="10" r="1.5"/><path d="m4 17 5.2-5.2a1.8 1.8 0 0 1 2.5 0l1.8 1.8 2.6-2.6a1.8 1.8 0 0 1 2.5 0L20.5 13"/></svg></button>
        <button type="button" class="ch-tool demoted" data-dom-id="voice-pending" title="语音待核 · 暂未接入" ***REMOVED***d><svg viewBox="0 0 24 24"><path d="M12 14.5a3.3 3.3 0 0 0 3.3-3.3V6.3a3.3 3.3 0 0 0-6.6 0v4.9a3.3 3.3 0 0 0 3.3 3.3Z"/><path d="M6 11.2a6 6 0 0 0 12 0M12 17.2v3M9 20.2h6"/></svg></button>
      </div>
      <textarea id="ch-input" rows="1" placeholder="发送消息"></textarea>
      <button id="ch-send" class="chat-send" aria-label="发送">↑</button>
    </div>
  </div>
</div>
`;e.innerHTML=x,tt(),et();const _=document.getElementById("ch-messages"),y=document.getElementById("ch-thread"),u=document.getElementById("ch-input"),k=document.getElementById("ch-send"),B=document.getElementById("ch-title"),M=document.getElementById("ch-header-avatar"),Z=document.getElementById("ch-header-meta"),ke=document.getElementById("ch-input-area"),lt=document.getElementById("ch-close"),Y=document.getElementById("ch-new-msg-banner"),V=document.getElementById("ch-skip-anim"),_e=new Map;V&&(V.checked=Xe(),V.addEventListener("change",()=>{try{localStorage.setItem("OMIMA_SKIP_RITUAL",V.checked?"1":"0")}catch{}})),document.querySelector('[data-dom-id="attach-evidence"]')?.addEventListener("click",()=>{X("附证据：按场景开启，当前对话暂未启用")}),document.querySelector('[data-dom-id="screenshot-evidence"]')?.addEventListener("click",()=>{X("截图证据：按场景开启，当前对话暂未启用")});function j(r){r?_.scrollTo({top:_.scrollHeight,behavior:"smooth"}):_.scrollTop=_.scrollHeight,c=!1,g=0,ce()}function ct(){c=_.scrollHeight-_.scrollTop-_.clientHeight>80,c||(g=0,ce())}function Ae(){Y.classList.add("visible"),g++,Y.textContent=`${g} 条新消息`}function ce(){Y.classList.remove("visible"),g=0}function J(r){const o=s||{};return r||o.id||o.name||""}function dt(){const r=s||{};return r.app_id||r.consumer_id||""}function pt(r){return!r||!s?!0:[s.id,s.name,s.app_id,s.consumer_id].filter(Boolean).includes(r)}function gt(r){return r?r.direction==="received"?r.from_agent_id||r.from_agent||r.from||"":r.target_agent_id||r.to_agent||"":""}function Se(r){const o=gt(r);return!o||pt(o)}function Te(){i||!s?.id||(i=`backend_${s.id}`,I.set(i,ae))}_.addEventListener("scroll",ct),Y.addEventListener("click",()=>j(!0)),u.addEventListener("input",()=>{u.style.height="auto",u.style.height=Math.min(u.scrollHeight,120)+"px"});function Q(r,o,l,d,p={}){const f=r==="user",w=o||(f?"你":"Agent"),fe=w.replace(/[^A-Za-z一-龥]/g,"").slice(0,2).toUpperCase()||w.slice(0,2),bt=Rt(w),re=document.createElement("div");re.className=`ch-msg-row ch-row ${f?"user":"agent"} msg-in${p.consecutive?" compact":""}`;const mt=!f&&!p.consecutive?`<div class="ch-avatar" style="background:${bt}"><span>${O(fe)}</span></div>`:"",vt=p.consecutive?"":`
      <div class="ch-meta">
        <span class="ch-name">${O(w)}</span>
        <time>${jt(d)}</time>
      </div>`,xt=f?O(l):qt(l);let ne="";if(f&&p.status){const G=p.msgId?`id="status-${p.msgId}"`:"";p.status==="sending"?ne=`<div><span ${G} class="ch-msg-status sending">发送中</span></div>`:p.status==="delivered"?ne=`<div><span ${G} class="ch-msg-status delivered">已送达</span></div>`:p.status==="failed"&&(ne=`<div><span ${G} class="ch-msg-status failed">发送失败<span class="ch-retry-btn" data-msg-id="${p.msgId||""}">重发</span></span></div>`)}return re.innerHTML=`${mt}<div class="ch-message">${vt}<div class="ch-bubble">${xt}</div>${ne}</div>`,p.status==="failed"&&p.msgId&&re.querySelector(".ch-retry-btn")?.addEventListener("click",G=>{G.stopPropagation(),pe(p.msgId,p.rawText||l)}),re}function Ee(r,o={}){n.push({role:"user",text:r,time:Date.now(),_msgId:o.msgId}),ee();const l=Q("user","你",r,Date.now(),{consecutive:!1,status:o.status||"delivered",msgId:o.msgId,rawText:r});return y.appendChild(l),c?Ae():j(!1),l}function ft(r,o={}){const l=o.name||s?.name||"Agent",d=o.time||Date.now(),p=o.consecutive!==void 0?o.consecutive:h===i;n.push({role:"agent",text:r,name:l,time:d}),ee(),N();const f=Q("agent",l,r,d,{consecutive:p});return y.appendChild(f),h=i,c?Ae():j(!1),f}function ut(r){ee(),N();const o=s?.name||"Agent",l=o.replace(/[^A-Za-z一-龥]/g,"").slice(0,2).toUpperCase()||o.slice(0,2),d=Ue(o),p=document.createElement("div");p.className="ch-row agent msg-in",p.id="ch-typing-indicator",p.innerHTML=`
      <div class="ch-avatar" style="background:${d}"><span>${O(l)}</span></div>
      <div class="ch-message">
        <div class="ch-bubble"><div class="ch-typing-dots"><span></span><span></span><span></span></div></div>
      </div>`,y.appendChild(p),c||j(!1)}function X(r){if(!r)return;ee(),N();const o=document.createElement("div");o.className="ch-workflow-line",o.textContent=String(r),y.appendChild(o),c||j(!1)}function N(){const r=document.getElementById("ch-typing-indicator");r&&r.remove()}function Le(r){const o=Number(r?.message_id||0),l=b.get(o);if(!l){setTimeout(()=>P(),100);return}q(l,r.status||"accepted",r||{})}function $e(r){r?.text&&X(r.text)}function de(r){if(!r?.id||r.direction!=="sent"||!Se(r))return;const o=Number(r.id);let l=b.get(o);!l&&!m.has(o)&&(Te(),l=`backend_${o}`,b.set(o,l),m.add(o),Ee(r.text||r.content||"",{msgId:l,status:"sending"})),l&&q(l,r.status||"accepted",r)}async function P(){if(!(!A||typeof A.fetchChatMessages!="function"))try{const r=await A.fetchChatMessages(),o=Array.isArray(r?.messages)?r.messages:[];for(const l of o){const d=Je(l);!d||!d.id||(d.direction==="sent"?de(d):ae(d))}}catch(r){console.warn("[CHAT] fetch backend messages failed",r)}}function ee(){const r=y.querySelector(".chat-empty");r&&r.remove()}function pe(r,o){const l=document.getElementById(`status-${r}`);if(l){const d=l.closest(".ch-msg-row");d&&d.remove()}n=n.filter(d=>!(d.role==="user"&&d._msgId===r)),te(o,J(s?.id))}async function te(r,o){if(!o)return;const l="m_"+Date.now()+"_"+Math.random().toString(36).slice(2,6);Ee(r,{msgId:l,status:"sending"}),u.value="",u.style.height="auto",k.***REMOVED***d=!0,await we()&&ut();try{const p=i||"conv_"+Date.now();i||(i=p),I.set(p,w=>{ae(w)}),Re(p),await Nt()||console.warn("[CHAT] Gateway receive WS is not confirmed connected; sending anyway",{convId:p});let f=await A.gatewaySend({from:ze||"omima-cockpit",target_agent_id:o,text:r,conv_id:p});if(!De(f)){const w=dt();w&&w!==o&&(q(l,"retrying",f||{}),f=await A.gatewaySend({from:ze||"omima-cockpit",target_agent_id:w,text:r,conv_id:p}))}if(!De(f))throw new Error(`Gateway delivery failed: ${JSON.stringify(f)}`);if(f?.event_id)try{localStorage.setItem("OMIMA_CHAT_LAST_SENT_EVENT_ID",String(f.event_id))}catch{}f?.message_id&&b.set(Number(f.message_id),l),q(l,f?.status||"accepted",f||{}),setTimeout(()=>P(),800),setTimeout(()=>P(),2500),setTimeout(()=>P(),7e3)}catch(p){if(console.error("[CHAT] send failed:",p),S.state==="error"||S.state==="disconnected")q(l,"hard-fail");else{q(l,"soft-fail");const w=_e.get(l)||0;w<1&&(_e.set(l,w+1),setTimeout(()=>pe(l,r),4e3))}N()}finally{k.***REMOVED***d=!1}}function q(r,o,l={}){const d=document.getElementById(`status-${r}`);if(!d)return;d.className=`ch-msg-status ${o}`;const p=[];if(l.event_id&&p.push(`event ${l.event_id}`),l.route&&p.push(`route ${l.route}`),typeof l.target_connected=="boolean"&&p.push(`connected ${l.target_connected}`),typeof l.delivered_to_connections=="number"&&p.push(`delivered ${l.delivered_to_connections}`),d.title=p.join(" · "),o==="sending")d.textContent="发送中";else if(o==="retrying")d.textContent="?????";else if(o==="accepted")d.textContent="Gateway 已接收";else if(o==="acked")d.textContent="Agent 已回复",N();else if(o==="delivered")d.textContent="已送达";else if(o==="failed"){const w=d.closest(".ch-msg-row")?.querySelector(".ch-bubble")?.textContent||"";d.innerHTML=`发送失败 <span class="ch-retry-btn" data-msg-id="${r}">重发</span>`,d.querySelector(".ch-retry-btn")?.addEventListener("click",fe=>{fe.stopPropagation(),pe(r,w)})}else o==="soft-fail"?d.textContent="软失败 · 自动重试中":o==="hard-fail"&&(d.innerHTML='网关断连 · 需介入 <span class="ch-hard-actions"><button type="button" data-act="reauth">重新授权</button><button type="button" data-act="check">检查网关</button></span>',d.querySelector('[data-act="reauth"]')?.addEventListener("click",f=>{f.stopPropagation(),location.reload()}),d.querySelector('[data-act="check"]')?.addEventListener("click",f=>{f.stopPropagation(),X(S.state==="ready"?"网关检查：在线":`网关检查：${S.err||S.state}`)}))}function ae(r){if(r.id&&m.has(Number(r.id))||!Se(r))return;r.conv_id||Te();const o=r.conv_id||i||"";if(o!==i){const d=R.get(o)||[];d.push(r),R.set(o,d),console.warn("[CHAT] queued event for inactive conversation",{convId:o,activeConvId:i});return}if(N(),r.direction==="sent")return;r.id&&m.add(Number(r.id));const l=h===i;ft(r.text||r.content||"",{name:r.from_agent_id||r.from||"Agent",time:r.ts||r.timestamp||Date.now(),consecutive:l})}u.addEventListener("keydown",r=>{if(r.key==="Enter"&&!r.shiftKey){r.preventDefault();const o=u.value.trim();o&&s&&te(o,J(s.id))}}),k.addEventListener("click",()=>{const r=u.value.trim();r&&s&&te(r,J(s.id))}),ve.add(de),xe.add(Le),ye.add($e);function ge(r){try{if(!r)return;const o="omima_chat_v2_"+r;localStorage.setItem(o,JSON.stringify({convId:i,history:n,lastAgentConvId:h}))}catch{}}function ht(r){try{const o="omima_chat_v2_"+r,l=localStorage.getItem(o);if(!l)return;const d=JSON.parse(l);if(i=d.convId||null,n=d.history||[],h=d.lastAgentConvId||null,i&&(I.set(i,ae),Re(i)),n.length>0){y.innerHTML="";let p=null;for(const f of n)if(f.role==="user"){const w=Q("user","你",f.text,f.time,{status:"delivered",msgId:f._msgId,rawText:f.text});y.appendChild(w)}else if(f.role==="agent"){const w=Q("agent",f.name||"Agent",f.text,f.time,{consecutive:p===i});y.appendChild(w),p=i}}_.scrollTop=_.scrollHeight,c=!1,g=0,ce()}catch{}}return{selectAgent(r){s&&s.id&&ge(s.id),s=r,i=null,h=null;const o=r.name||r.id,l=o.replace(/[^A-Za-z一-龥]/g,"").slice(0,2).toUpperCase()||o.slice(0,2),d=Ue(o);if(M&&(M.style.display="flex",M.style.background=d,M.textContent=l),B.textContent=o||"RADIO",Z){const p=r.role||r.type||"",f=String(r.id||"").slice(-8);Z.textContent=`${p||"agent"} / route:${r.app_id||r.consumer_id||f||"local"} / task-thread:live`}ke.style.display="block",u.placeholder="发送消息",y.innerHTML=`<div class="chat-empty"><div class="chat-empty-title">${O(o)}</div><div>可以开始对话了。</div></div>`,ht(r.id),P(),u.focus()},clearAgent(){s&&s.id&&ge(s.id),s=null,i=null,h=null,M&&(M.style.display="none",M.style.background="",M.textContent=""),B.textContent="选择 Agent 开始对话",Z&&(Z.textContent=""),ke.style.display="none"},sendMessage(r,o){if(!o&&s&&(o=J(s.id)),!!o)return te(r,o)},onClose(r){s&&s.id&&ge(s.id),lt.addEventListener("click",()=>{i&&I.delete(i),ve.delete(de),xe.delete(Le),ye.delete($e),typeof r=="function"&&r()})}}}const rt=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\r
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
`;function We(e,{onSuccess:t,login:a}){e.innerHTML=`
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
      <span class="login-logo">${rt}</span>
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
</div>`;const n=e.querySelector("#login-form"),i=e.querySelector("#login-pwd"),c=e.querySelector("#login-submit"),g=e.querySelector("#login-error");function s(h,b){g.textContent=h,g.className=`login-error is-${b}`}n.addEventListener("submit",async h=>{h.preventDefault();const b=i.value.trim();if(!b){s("请输入密码","err");return}c.***REMOVED***d=!0,c.innerHTML='<span class="login-spin"></span>验证中',g.className="login-error";try{const m=await a(b);if(m.ok){g.className="login-error",typeof t=="function"&&t();return}m.status===401?s("密码错误","err"):m.status===429?s("尝试次数过多，请等待 60 秒后再试","cooldown"):s(m.error||`服务器错误 (${m.status})`,"err")}catch{s("无法连接到 OB 后端","err")}finally{c.***REMOVED***d=!1,c.textContent="登入控制台"}}),requestAnimationFrame(()=>i.focus())}const Gt="modulepreload",Ut=function(e,t){return new URL(e,t).href},Fe={},be=function(t,a,n){let i=Promise.resolve();if(a&&a.length>0){const g=document.getElementsByTagName("link"),s=document.querySelector("meta[property=csp-nonce]"),h=s?.nonce||s?.getAttribute("nonce");i=Promise.allSettled(a.map(b=>{if(b=Ut(b,n),b in Fe)return;Fe[b]=!0;const m=b.endsWith(".css"),x=m?'[rel="stylesheet"]':"";if(!!n)for(let u=g.length-1;u>=0;u--){const k=g[u];if(k.href===b&&(!m||k.rel==="stylesheet"))return}else if(document.querySelector(`link[href="${b}"]${x}`))return;const y=document.createElement("link");if(y.rel=m?"stylesheet":Gt,m||(y.as="script"),y.crossOrigin="",y.href=b,h&&y.setAttribute("nonce",h),document.head.appendChild(y),m)return new Promise((u,k)=>{y.addEventListener("load",u),y.addEventListener("error",()=>k(new Error(`Unable to preload CSS for ${b}`)))})}))}function c(g){const s=new Event("vite:preloadError",{cancelable:!0});if(s.payload=g,window.dispatchEvent(s),!s.defaultPrevented)throw g}return i.then(g=>{for(const s of g||[])s.status==="rejected"&&c(s.reason);return t().catch(c)})};async function Wt(){try{await be(()=>import("./core-DhEqZVGG.js"),[],import.meta.url);const{createTauriTransport:e}=await be(async()=>{const{createTauriTransport:t}=await import("./tauri-0y6qFUJ2.js");return{createTauriTransport:t}},__vite__mapDeps([0,1]),import.meta.url);return e()}catch{const{createHttpTransport:e}=await be(async()=>{const{createHttpTransport:t}=await import("./http-DIwJLN7S.js");return{createHttpTransport:t}},[],import.meta.url);return e()}}const nt="omima_ios_pwa_hint_dismissed_v1";function Ft(){if(typeof navigator>"u")return!1;const e=navigator.userAgent||"";return!!(/iPad|iPhone|iPod/.test(e)||e.includes("Mac")&&navigator.maxTouchPoints>1)}function Kt(){if(typeof window>"u")return!1;if(navigator.standalone===!0)return!0;try{return window.matchMedia("(display-mode: standalone)").matches}catch{return!1}}function Zt(){try{return sessionStorage.getItem(nt)==="1"}catch{return!1}}function Yt(){try{sessionStorage.setItem(nt,"1")}catch{}}function Vt(e){if(!Ft()||!Kt()||e&&e.kind==="tauri"||Zt())return;const t=document.createElement("div");t.className="ios-pwa-hint",t.setAttribute("role","status"),t.innerHTML=`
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
  `,t.querySelector("button").addEventListener("click",()=>{Yt(),t.remove()}),document.body.appendChild(t)}window.__OB_BOOT_STAGE="main-loaded";const D=document.getElementById("app");let v=null,T=null,K=null,L=null,E=null,ie=null,oe=null,U=null;function Jt(e){return(String(e||"").replace(/[^一-龥a-zA-Z0-9]/g,"").slice(0,2)||String(e||"?").slice(0,2)).toUpperCase()}const Qt={C2:"合同与法律事务",R2:"软件研发",R4:"架构设计",R5:"运维部署","scc-jd-ecs":"服务器管理",老何:"架构/服务器"};function it(e){const t=String(e?.name||"");return e?.status!=="***REMOVED***d"&&t!=="test-onboard"&&t!=="O4"}function W(e){return e==="online"||e==="healthy"?"online":e==="busy"||e==="working"||e==="degraded"?"busy":"offline"}async function Xt(){if(!v)return[];try{const t=(await v.fetchAgents())?.agents;if(Array.isArray(t))return t;if(t&&typeof t=="object")return Object.values(t)}catch(e){console.warn("[main] fetchAgents failed",e),E&&(E.innerHTML='<p class="ob-list-empty">Agent ???????OB ??????</p>')}return[]}async function ea(){if(!v||typeof v.fetchSystemLamp!="function")return null;try{return await v.fetchSystemLamp()}catch{return null}}function ot(e,t=[]){if(!ie||!oe)return;if(!e){const n=(t||[]).filter(it),i=n.filter(c=>W(c.status)!=="offline").length;ie.className="ob-conn-dot"+(i>0?" green":n.length>0?" amber":" red"),oe.textContent=n.length?`${i} / ${n.length}`:"离线",U&&(U.title="未读取到 OB 聚合灯，使用 Agent 列表降级显示");return}const a=e.state||"red";if(ie.className=`ob-conn-dot ${a==="green"?"green":a==="yellow"?"amber":"red"}`,oe.textContent=`${e.ready_agents||0} / ${e.total_agents||0}`,U){const n=Array.isArray(e.next_actions)?e.next_actions.join(" / "):"";U.title=[e.label,e.reason,n].filter(Boolean).join(" · ")}}function ta(e){if(!E)return;const t=(e||[]).filter(it);try{window.__ZHANGWO_AGENTS=t}catch{}if(t.filter(n=>W(n.status)!=="offline").length,ot(null,t),t.length===0){E.innerHTML='<p class="ob-list-empty">暂无 Agent</p>';return}const a=[...t].sort((n,i)=>{const c=W(n.status)!=="offline",g=W(i.status)!=="offline";return c===g?0:c?-1:1});E.innerHTML="";for(const n of a){const i=W(n.status),c=i!=="offline",g=Jt(n.name||""),s=Qt[n.name]||n.role||n.type||"",h=document.createElement("div");h.className=`ob-item${c?" can-click":" dim"}${K===n.id?" selected":""}`,h.dataset.id=n.id,h.innerHTML=`
      <div class="ob-av-wrap">
        <div class="ob-av${c?" on":" off"}">${g}</div>
        <span class="ob-av-badge ${i}"></span>
      </div>
      <div class="ob-item-info">
        <div class="ob-item-name">${n.name||"未命名"}</div>
        ${s?`<div class="ob-item-role">${s}</div>`:""}
      </div>`,c&&h.addEventListener("click",()=>ra(n)),E.appendChild(h)}}function aa(){const e=async()=>{try{const[t,a]=await Promise.all([Xt(),ea()]);ta(t),a&&ot(a,t)}catch(t){console.warn("[main] poll failed",t),E&&(E.innerHTML='<p class="ob-list-empty">OB ???????????</p>')}};e(),setInterval(e,5e3)}function ra(e){K=e.id,E?.querySelectorAll(".ob-item").forEach(t=>t.classList.toggle("selected",t.dataset.id===e.id)),T||(L.innerHTML="",T=Pt(L),T.onClose(()=>se())),T.selectAgent(e)}function se(){if(K=null,T?.clearAgent)try{T.clearAgent()}catch{}T=null,E?.querySelectorAll(".ob-item").forEach(e=>e.classList.remove("selected")),L&&(L.innerHTML=`
    <div class="ob-welcome">
      <div class="ob-welcome-ico"><svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4l3.6 7.4 8.2 1.2-5.9 5.8 1.4 8.2L16 23l-7.3 3.6 1.4-8.2-5.9-5.8 8.2-1.2z"/></svg></div>
      <p class="ob-welcome-text">选择左侧 Agent 开始协作</p>
      <p class="ob-welcome-hint">在线 Agent 可直接发消息</p>
    </div>`)}function na(){if(T?.clearAgent)try{T.clearAgent()}catch{}T=null,K=null,E?.querySelectorAll(".ob-item").forEach(e=>e.classList.remove("selected")),L.innerHTML="",L._onBack=se,wt(L,()=>st())}function st(){if(T?.clearAgent)try{T.clearAgent()}catch{}T=null,K=null,E?.querySelectorAll(".ob-item").forEach(e=>e.classList.remove("selected")),L.innerHTML="",L._onTimelineBack=se,L._onBack=se,Et(L)}function ia(){D.innerHTML=`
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
      <span class="ob-logo">${rt}</span>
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
</div>`,L=document.getElementById("ob-main"),E=document.getElementById("ob-agent-list"),ie=document.getElementById("ob-dot"),oe=document.getElementById("ob-conn-txt"),U=document.getElementById("ob-lamp"),document.getElementById("ob-btn-dash").addEventListener("click",na),document.getElementById("ob-btn-tl").addEventListener("click",st)}async function oa(){if(!v)return;let e=null;try{e=await v.loadConfig()}catch{}const t=e?.ai?.remote?.gateway_password||"",a=e?.ai?.remote?.gateway_username||"admin";if(t)for(let n=1;n<=5;n++)try{await v.loginGateway({username:a,password:t});break}catch{await new Promise(i=>setTimeout(i,n*1e3))}try{await zt(v)}catch{}}async function sa(){window.__OB_BOOT_STAGE="boot-start";try{v=await Wt(),window.__OB_BOOT_STAGE=`transport:${v?.kind||"unknown"}`}catch(t){console.warn("[boot] detectTransport failed:",t),v=null}v&&typeof v.setOnAuthExpired=="function"&&v.setOnAuthExpired(()=>{console.warn("[main] auth expired — showing login"),D.innerHTML="",We(D,{onSuccess:me,login:v.login.bind(v)})});let e=!1;if(v&&typeof v.probeAuth=="function")try{e=!!(await v.probeAuth())?.needsAuth}catch{}if(e){window.__OB_BOOT_STAGE="login-required",We(D,{onSuccess:me,login:v.login.bind(v)});return}await me()}async function me(){D.innerHTML="",ia(),aa();try{v&&await oa()}catch(e){console.warn("[boot] gateway boot failed",e)}try{Vt(v)}catch{}window.__OB_BOOT_STAGE="shell-ready"}sa().catch(e=>{console.error("[boot] fatal",e),D.innerHTML='<div style="padding:24px;color:#f0f1f6;background:#171724;height:100%;font-family:Segoe UI,system-ui">OB ???????????????????????</div>'});
