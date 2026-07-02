export function startWizard(container, onComplete, transport) {
  // ── State ──
  let step = 0;
  const TOTAL_STEPS = 4;

  // SSH hosts list (dynamic)
  let sshHosts = [];
  // Scenario tags
  let selectedScenarios = [];

  const form = {
    local: { install_cli: false, enable_dark_line: false, workspace_root: "" },
    remote: { ssh_configs: [] },
    ai: {
      local: { provider: "openai_compatible", model: "", api_key: "", base_url: "", temperature: 0.7, max_tokens: 4096, extra: "{}" },
      remote: { provider: "openai_compatible", model: "", api_key: "", base_url: "", temperature: 0.7, max_tokens: 4096, public_ip: "", hua_name: "", gateway_url: "", orchestrator_url: "", gateway_username: "", gateway_password: "", agent_name: "", agent_type: "reasonix", extra: "{}" },
    },
    scenarios: [],
  };

  // ── Render ──

  const steps = [
    { title: "本地配置", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20M8 16v4M16 16v4"/></svg>`, desc: "CLI 安装与暗线功能" },
    { title: "远程配置", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/></svg>`, desc: "SSH 连接与远程主机" },
    { title: "AI 配置", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12"/><circle cx="12" cy="12" r="4"/></svg>`, desc: "本地 & 远程 AI 引擎" },
    { title: "应用场景", icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>`, desc: "你的使用场景偏好" },
  ];

  container.innerHTML = `
<style>*,*::before,*::after{margin:0;padding:0;box-sizing:border-box}
html,body{height:100%;overflow:hidden;background:var(--bg-1);font-family:var(--fs);color:var(--t1);-webkit-font-smoothing:antialiased}
.ambient-wiz{position:fixed;inset:0;pointer-events:none;z-index:0;background:radial-gradient(ellipse 40% 35% at 50% 40%,var(--ac-soft) 0%,transparent 60%),radial-gradient(ellipse 25% 40% at 75% 55%,rgba(168,140,242,0.05) 0%,transparent 55%)}

.wiz-page{position:relative;z-index:1;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;padding:32px 32px 24px;gap:20px}

/* header */
.wiz-header{width:100%;max-width:800px;text-align:center}
.wiz-header .wordmark{font-family:var(--fd);font-size:22px;font-weight:700;letter-spacing:-0.01em}
.wiz-header .wordmark .accent{color:var(--ac)}
.wiz-header .lead{font-size:12px;color:var(--t2);margin-top:4px}

/* progress */
.progress-bar{width:100%;max-width:800px;display:flex;gap:0;position:relative}
.progress-bar .seg{flex:1;height:3px;background:var(--b1);border-radius:2px;transition:background 0.5s}
.progress-bar .seg.done{background:var(--ac);box-shadow:0 0 6px var(--ac-mid)}
.progress-bar .seg.current{background:var(--ac-mid)}
.progress-steps{width:100%;max-width:800px;display:flex;justify-content:space-between;margin-top:-8px}
.progress-steps .ps{font-size:10px;color:var(--t3);text-align:center;width:80px;transition:color 0.3s;display:flex;flex-direction:column;align-items:center;gap:3px}
.progress-steps .ps.active{color:var(--ac);font-weight:600}
.progress-steps .ps.done{color:var(--ok-text)}
.progress-steps .ps .ps-icon{width:18px;height:18px;display:flex;align-items:center;justify-content:center;color:currentColor}
.progress-steps .ps .ps-icon svg{width:100%;height:100%}

/* card */
.wiz-card{width:100%;max-width:800px;flex:1;min-height:0;background:rgba(12,12,22,0.62);backdrop-filter:blur(18px) saturate(1.2);-webkit-backdrop-filter:blur(18px) saturate(1.2);border:1px solid var(--b1);border-radius:var(--r-lg);box-shadow:0 4px 32px rgba(0,0,0,0.28),0 1px 0 rgba(255,255,255,0.03);padding:28px 32px;display:flex;flex-direction:column;gap:18px;overflow:hidden;position:relative}
.wiz-card::after{content:'';position:absolute;top:0;left:8%;right:8%;height:1px;background:linear-gradient(90deg,transparent,rgba(255,255,255,0.06),transparent);pointer-events:none}
.wiz-card .step-title{font-family:var(--fd);font-size:15px;font-weight:600;color:var(--ac);display:flex;align-items:center;gap:8px}
.wiz-card .step-title .st-icon{width:20px;height:20px;display:flex;align-items:center;justify-content:center;color:var(--ac)}
.wiz-card .step-title .st-icon svg{width:100%;height:100%}
.wiz-card .step-desc{font-size:11px;color:var(--t3);margin-top:-12px}

.wiz-card .scroll-body{flex:1;overflow-y:auto;padding-right:4px;display:flex;flex-direction:column;gap:14px}
.wiz-card .scroll-body::-webkit-scrollbar{width:3px}
.wiz-card .scroll-body::-webkit-scrollbar-thumb{background:var(--b2);border-radius:3px}

/* form elements */
.wiz-label{font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:var(--t3)}
.wiz-input{width:100%;padding:10px 12px;background:var(--bg-1);border:1px solid var(--b1);border-radius:var(--r-sm);color:var(--t1);font-family:var(--fs);font-size:12px;outline:none;transition:border-color var(--dur-fast) var(--ease),box-shadow var(--dur-fast) var(--ease)}
.wiz-input::placeholder{color:var(--t3)}
.wiz-input.mono{font-family:var(--fm);font-size:11px}
.wiz-textarea{width:100%;min-height:80px;padding:10px 12px;background:var(--bg-1);border:1px solid var(--b1);border-radius:var(--r-sm);color:var(--t1);font-family:var(--fm);font-size:11px;outline:none;resize:vertical;transition:border-color var(--dur-fast) var(--ease),box-shadow var(--dur-fast) var(--ease)}
.wiz-select{width:100%;padding:10px 12px;background:var(--bg-1);border:1px solid var(--b1);border-radius:var(--r-sm);color:var(--t1);font-family:var(--fs);font-size:12px;outline:none;cursor:pointer;transition:border-color var(--dur-fast) var(--ease)}
.wiz-row{display:flex;gap:12px}
.wiz-row .wiz-col{flex:1;display:flex;flex-direction:column;gap:5px}

/* toggle */
.wiz-toggle-row{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:var(--bg-translucent-soft);border:1px solid var(--b1);border-radius:var(--r-sm)}
.wiz-toggle-row .t-info{display:flex;flex-direction:column;gap:2px}
.wiz-toggle-row .t-label{font-size:13px;font-weight:500}
.wiz-toggle-row .t-desc{font-size:10px;color:var(--t3)}
.wiz-switch{position:relative;width:46px;height:26px;flex-shrink:0}
.wiz-switch input{opacity:0;width:0;height:0}
.wiz-switch .slider{position:absolute;cursor:pointer;inset:0;background:var(--bg-3);border:1px solid var(--b1);border-radius:13px;transition:0.3s}
.wiz-switch .slider::before{content:'';position:absolute;height:18px;width:18px;left:3px;bottom:3px;background:var(--t3);border-radius:50%;transition:0.3s}
.wiz-switch input:checked+.slider{background:var(--ac-soft);border-color:var(--ac-mid)}
.wiz-switch input:checked+.slider::before{background:var(--ac);transform:translateX(20px);box-shadow:0 0 8px var(--ac-mid)}

/* SSH host card */
.ssh-card{background:var(--bg-translucent-soft);border:1px solid var(--b1);border-radius:var(--r-sm);padding:14px 16px;display:flex;flex-direction:column;gap:8px}
.ssh-card .ssh-header{display:flex;align-items:center;justify-content:space-between}
.ssh-card .ssh-label{font-size:12px;font-weight:600;color:var(--ac)}
.ssh-card .ssh-remove{font-size:10px;color:var(--err);cursor:pointer;padding:2px 8px;border:1px solid var(--err-soft);border-radius:4px;background:transparent;font-family:var(--fs);transition:background var(--dur-fast) var(--ease)}
.ssh-card .ssh-remove:hover{background:var(--err-soft)}
.ssh-card .ssh-test{font-size:10px;color:var(--ac);cursor:pointer;padding:2px 8px;border:1px solid var(--ac-mid);border-radius:4px;background:transparent;font-family:var(--fs);transition:background var(--dur-fast) var(--ease)}
.ssh-card .ssh-test:hover{background:var(--ac-soft)}
.ssh-card .ssh-test:***REMOVED***d{opacity:0.4;cursor:not-allowed}

/* scenario chips */
.chips-grid{display:flex;flex-wrap:wrap;gap:8px}
.chip{font-size:12px;padding:8px 16px;border-radius:var(--r-sm);border:1px solid var(--b2);background:var(--bg-translucent-soft);color:var(--t2);cursor:pointer;transition:all 0.25s;user-select:none;font-family:var(--fs)}
.chip:hover{border-color:var(--ac-mid);color:var(--ac)}
.chip.selected{border-color:var(--ac);background:var(--ac-soft);color:var(--ac);box-shadow:0 0 10px var(--ac-soft)}

/* scenario prompt */
.scenario-prompt{font-size:12px;color:var(--t3);line-height:1.8;background:var(--bg-translucent-soft);border:1px solid var(--b1);border-radius:var(--r-sm);padding:16px 18px}
.scenario-prompt em{color:var(--ac);font-style:normal;font-weight:500}

/* natural-language hint */
.nl-hint{font-size:10px;color:var(--t3);text-align:center;padding-top:8px;border-top:1px solid var(--b1);margin-top:4px;line-height:1.6}

/* footer */
.wiz-footer{width:100%;max-width:800px;height:48px;flex-shrink:0;display:flex;align-items:center;justify-content:space-between;padding:0 4px}
.wiz-btn{padding:10px 24px;border-radius:var(--r-sm);font-size:13px;font-weight:600;cursor:pointer;font-family:var(--fs);border:1px solid var(--b2);background:var(--bg-translucent-soft);color:var(--t2);transition:all 0.25s;white-space:nowrap}
.wiz-btn:hover{background:var(--ac-soft);border-color:var(--ac-mid);color:var(--ac)}
.wiz-btn.primary{background:var(--ac-soft);border-color:var(--ac-mid);color:var(--ac-bright);box-shadow:0 0 12px var(--ac-soft)}
.wiz-btn.primary:hover{background:var(--ac-mid);box-shadow:0 0 24px var(--ac-mid)}
.wiz-btn.primary:***REMOVED***d{opacity:0.35;cursor:not-allowed;box-shadow:none}
.wiz-footer .step-indicator{font:600 11px var(--fm);color:var(--t3)}

@media (prefers-reduced-motion: reduce){.chip,.wiz-btn{transition:none}}
</style>
<div class="ambient-wiz"></div>
<div class="wiz-page">
  <div class="wiz-header">
    <div class="wordmark">Omima <span class="accent">Beside</span></div>
    <div class="lead">首次设置向导 — 约 3 分钟完成配置</div>
  </div>
  <div class="progress-bar" id="progress-bar">
    ${[0,1,2,3].map(() => '<div class="seg"></div>').join("")}
  </div>
  <div class="progress-steps" id="progress-steps">
    ${steps.map((s,i) => '<div class="ps" data-si="'+i+'"><span class="ps-icon">'+s.icon+'</span>'+s.title+'</div>').join("")}
  </div>
  <div class="wiz-card" id="wiz-card"></div>
  <div class="wiz-footer">
    <button class="wiz-btn" id="wiz-prev">← 上一步</button>
    <span class="step-indicator" id="step-indicator">1 / 4</span>
    <button class="wiz-btn primary" id="wiz-next">下一步 →</button>
  </div>
</div>
`;

  const card = document.getElementById("wiz-card");
  const btnPrev = document.getElementById("wiz-prev");
  const btnNext = document.getElementById("wiz-next");
  const stepInd = document.getElementById("step-indicator");
  const progressBar = document.getElementById("progress-bar");
  const progressSteps = document.getElementById("progress-steps");

  function updateProgress() {
    // Progress bar
    const segs = progressBar.querySelectorAll(".seg");
    segs.forEach((s, i) => {
      s.className = "seg";
      if (i < step) s.classList.add("done");
      if (i === step) s.classList.add("current");
    });
    // Steps
    const ps = progressSteps.querySelectorAll(".ps");
    ps.forEach((s, i) => {
      s.className = "ps";
      if (i < step) s.classList.add("done");
      if (i === step) s.classList.add("active");
    });
    stepInd.textContent = (step + 1) + " / " + TOTAL_STEPS;
  }

  function renderStep() {
    updateProgress();
    btnPrev.style.visibility = step === 0 ? "hidden" : "visible";
    btnNext.textContent = step === TOTAL_STEPS - 1 ? "完成" : "下一步 →";

    switch (step) {
      case 0: renderLocal(); break;
      case 1: renderRemote(); break;
      case 2: renderAi(); break;
      case 3: renderScenarios(); break;
    }
  }

  // ═══════════════════════════════════════════
  // STEP 0: 本地配置
  // ═══════════════════════════════════════════
  function renderLocal() {
    card.innerHTML = `
      <div class="step-title"><span class="st-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20M8 16v4M16 16v4"/></svg></span> 本地配置</div>
      <div class="step-desc">配置本地 CLI 工具链与暗线（全面加密通信）功能</div>
      <div class="scroll-body">
        <div class="wiz-toggle-row">
          <div class="t-info"><span class="t-label">安装 CLI 工具链</span><span class="t-desc">安装 omima CLI 到本地，启用命令行全面控制能力</span></div>
          <label class="wiz-switch"><input type="checkbox" id="loc-install-cli" ${form.local.install_cli ? "checked" : ""}><span class="slider"></span></label>
        </div>
        <div class="wiz-toggle-row">
          <div class="t-info"><span class="t-label">启用暗线功能</span><span class="t-desc">端到端加密通信隧道，Agent 间全链路保密（安装后默认开启）</span></div>
          <label class="wiz-switch"><input type="checkbox" id="loc-dark-line" ${form.local.enable_dark_line ? "checked" : ""}><span class="slider"></span></label>
        </div>
        <div id="dark-line-extra" style="display:${form.local.enable_dark_line ? '' : 'none'};display:flex;flex-direction:column;gap:14px">
          <div style="font-size:11px;color:var(--t3);line-height:1.6;background:rgba(168,140,242,0.06);border:1px solid rgba(168,140,242,0.12);border-radius:var(--r-sm);padding:12px 14px">
            <span style="color:var(--ac-text);font-weight:600">[LOCK] 暗线功能说明</span><br>
            暗线 = All-Dark Communication Layer。启动后：<br>
            • 所有 Agent 间 WebSocket 流量走端到端加密<br>
            • Gateway 不可解密通信内容<br>
            • Orchestrator 调度指令签名验证<br>
            • 本地 workspace 文件访问审计日志（仅本地可见）<br>
            <span style="color:var(--warn)">[!] 暗线与 CLI 绑定，未安装 CLI 则暗线功能不可用</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px">
          <span class="wiz-label">工作区根路径</span>
          <input class="wiz-input mono" id="loc-workspace" value="${escAttr(form.local.workspace_root)}" placeholder="D:\\ua-workspaces（留空使用默认）">
        </div>
        <div class="nl-hint">[i] 装好 AI + CLI 后，说一句「帮我换工作区到 xxx」就能改。</div>
      </div>
    `;
    // Bind toggle events
    document.getElementById("loc-install-cli").addEventListener("change", e => {
      form.local.install_cli = e.target.checked;
      if (!e.target.checked) {
        form.local.enable_dark_line = false;
        document.getElementById("loc-dark-line").checked = false;
      }
    });
    document.getElementById("loc-dark-line").addEventListener("change", e => {
      form.local.enable_dark_line = e.target.checked;
      const extra = document.getElementById("dark-line-extra");
      if (extra) extra.style.display = e.target.checked ? "" : "none";
      if (e.target.checked) {
        form.local.install_cli = true;
        document.getElementById("loc-install-cli").checked = true;
      }
    });
  }

  // ═══════════════════════════════════════════
  // STEP 1: 远程配置
  // ═══════════════════════════════════════════
  function renderRemote() {
    const hostCards = sshHosts.map((h, i) => `
      <div class="ssh-card" data-si="${i}">
        <div class="ssh-header">
          <span class="ssh-label">Host: ${escHtml(h.host || '(new)')}</span>
          <div style="display:flex;gap:6px;align-items:center">
            <button class="ssh-test" data-si="${i}" title="测试 TCP 连通性">Test</button>
            <span class="ssh-test-result" data-si="${i}" style="font:600 10px var(--fm);color:var(--t3)"></span>
            <button class="ssh-remove" data-si="${i}">移除</button>
          </div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Host 别名</span><input class="wiz-input" data-fi="host" data-si="${i}" value="${escAttr(h.host)}" placeholder="my-server"></div>
          <div class="wiz-col"><span class="wiz-label">主机名 / IP</span><input class="wiz-input mono" data-fi="hostname" data-si="${i}" value="${escAttr(h.hostname)}" placeholder="192.168.1.100"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">用户名</span><input class="wiz-input" data-fi="user" data-si="${i}" value="${escAttr(h.user)}" placeholder="root"></div>
          <div class="wiz-col"><span class="wiz-label">端口</span><input class="wiz-input mono" data-fi="port" data-si="${i}" value="${h.port || 22}" placeholder="22" type="number" min="1" max="65535"></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px">
          <span class="wiz-label">身份文件路径</span>
          <input class="wiz-input mono" data-fi="identity_file" data-si="${i}" value="${escAttr(h.identity_file)}" placeholder="~/.ssh/id_ed25519">
        </div>
      </div>
    `).join("");

    card.innerHTML = `
      <div class="step-title"><span class="st-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/></svg></span> 远程配置</div>
      <div class="step-desc">配置 SSH 远程主机连接（等同于 ~/.ssh/config 内容）</div>
      <div class="scroll-body">
        <div id="ssh-list">${hostCards || '<div style="font-size:11px;color:var(--t3);text-align:center;padding:20px">暂无远程主机 — 点击「添加主机」开始</div>'}</div>
        <button class="wiz-btn" id="ssh-add" style="align-self:flex-start">+ 添加主机</button>
        <div class="nl-hint">[i] 接上 AI 后，说「加一台 Tokyo 的机器」就能注册远程 Agent。</div>
      </div>
    `;

    function bindSshEvents() {
      card.querySelectorAll(".wiz-input").forEach(inp => {
        inp.addEventListener("input", () => {
          const idx = parseInt(inp.dataset.si);
          const field = inp.dataset.fi;
          if (!isNaN(idx) && sshHosts[idx]) {
            sshHosts[idx][field] = field === "port" ? parseInt(inp.value) || 22 : inp.value;
          }
        });
      });
      card.querySelectorAll(".ssh-remove").forEach(btn => {
        btn.addEventListener("click", () => {
          const idx = parseInt(btn.dataset.si);
          sshHosts.splice(idx, 1);
          renderRemote();
        });
      });
      card.querySelectorAll(".ssh-test").forEach(btn => {
        btn.addEventListener("click", async () => {
          const idx = parseInt(btn.dataset.si);
          const h = sshHosts[idx] || {};
          const hostname = h.hostname || "";
          const port = h.port || 22;
          const resultEl = card.querySelector(`.ssh-test-result[data-si="${idx}"]`);
          if (!hostname) { if (resultEl) resultEl.textContent = "请先填主机名"; return; }
          btn.***REMOVED***d = true;
          if (resultEl) { resultEl.textContent = "…"; resultEl.style.color = "var(--t3)"; }
          try {
            const result = await transport.testSshConnection({ hostname, port });
            if (resultEl) {
              resultEl.textContent = result;
              resultEl.style.color = result.startsWith("OK") ? "var(--ok-text)" : "var(--err)";
            }
          } catch (e) {
            if (resultEl) { resultEl.textContent = "ERR: " + String(e).slice(0, 50); resultEl.style.color = "var(--err)"; }
          }
          btn.***REMOVED***d = false;
        });
      });
    }

    document.getElementById("ssh-add").addEventListener("click", () => {
      sshHosts.push({ host: "", hostname: "", user: "", port: 22, identity_file: "" });
      renderRemote();
    });

    bindSshEvents();
    // Natural-language hint already in HTML
  }

  // ═══════════════════════════════════════════
  // STEP 2: AI 配置
  // ═══════════════════════════════════════════
  function renderAi() {
    const ai = form.ai;
    card.innerHTML = `
      <div class="step-title"><span class="st-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12"/><circle cx="12" cy="12" r="4"/></svg></span> AI 引擎配置</div>
      <div class="step-desc">配置本地 AI 和远程 AI 引擎参数</div>
      <div class="scroll-body">
        <!-- Local AI -->
        <div style="font-size:12px;font-weight:600;color:var(--ok-text);display:flex;align-items:center;gap:6px"><span class="st-icon" style="width:14px;height:14px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/></svg></span> 本地 AI（个人使用）</div>
        <div style="font-size:10px;color:var(--t3);margin-top:-10px">参考 Hermes / Opencode setting.yaml 配置格式</div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Provider</span>
            <select class="wiz-select" id="lai-provider">
              <option value="openai_compatible" ${ai.local.provider === "openai_compatible" ? "selected" : ""}>OpenAI Compatible</option>
              <option value="deepseek" ${ai.local.provider === "deepseek" ? "selected" : ""}>DeepSeek</option>
              <option value="siliconflow" ${ai.local.provider === "siliconflow" ? "selected" : ""}>SiliconFlow</option>
              <option value="groq" ${ai.local.provider === "groq" ? "selected" : ""}>Groq</option>
              <option value="anthropic" ${ai.local.provider === "anthropic" ? "selected" : ""}>Anthropic</option>
              <option value="openai" ${ai.local.provider === "openai" ? "selected" : ""}>OpenAI</option>
            </select>
          </div>
          <div class="wiz-col"><span class="wiz-label">Model</span><input class="wiz-input mono" id="lai-model" value="${escAttr(ai.local.model)}" placeholder="deepseek-chat"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">API Key</span><input class="wiz-input mono" id="lai-apikey" value="${escAttr(ai.local.api_key)}" type="password" placeholder="sk-..."></div>
          <div class="wiz-col"><span class="wiz-label">Base URL</span><input class="wiz-input mono" id="lai-baseurl" value="${escAttr(ai.local.base_url)}" placeholder="https://api.deepseek.com/v1"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Temperature</span><input class="wiz-input mono" id="lai-temp" value="${ai.local.temperature}" type="number" min="0" max="2" step="0.1"></div>
          <div class="wiz-col"><span class="wiz-label">Max Tokens</span><input class="wiz-input mono" id="lai-maxtok" value="${ai.local.max_tokens}" type="number" min="256" max="131072" step="256"></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px">
          <span class="wiz-label">Extra JSON（可选，合并到 setting）</span>
          <textarea class="wiz-textarea" id="lai-extra" placeholder='{"max_retries": 3, "timeout_ms": 120000}'>${escHtml(ai.local.extra)}</textarea>
        </div>

        <div style="height:1px;background:var(--b1);margin:4px 0"></div>

        <!-- Remote AI -->
        <div style="font-size:12px;font-weight:600;color:var(--ac);display:flex;align-items:center;gap:6px"><span class="st-icon" style="width:14px;height:14px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10a6 6 0 00-12 0M2 18a10 10 0 0120 0M7 18a5 5 0 0110 0M12 22v-2"/></svg></span> 远程 AI（UAS Agent 注册）</div>
        <div style="font-size:10px;color:var(--t3);margin-top:-10px">远程 Agent 注册到 UAS 编排器所需的额外参数</div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Provider</span>
            <select class="wiz-select" id="rai-provider">
              <option value="openai_compatible" ${ai.remote.provider === "openai_compatible" ? "selected" : ""}>OpenAI Compatible</option>
              <option value="deepseek" ${ai.remote.provider === "deepseek" ? "selected" : ""}>DeepSeek</option>
              <option value="siliconflow" ${ai.remote.provider === "siliconflow" ? "selected" : ""}>SiliconFlow</option>
              <option value="groq" ${ai.remote.provider === "groq" ? "selected" : ""}>Groq</option>
              <option value="anthropic" ${ai.remote.provider === "anthropic" ? "selected" : ""}>Anthropic</option>
            </select>
          </div>
          <div class="wiz-col"><span class="wiz-label">Model</span><input class="wiz-input mono" id="rai-model" value="${escAttr(ai.remote.model)}" placeholder="deepseek-chat"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">API Key</span><input class="wiz-input mono" id="rai-apikey" value="${escAttr(ai.remote.api_key)}" type="password" placeholder="sk-..."></div>
          <div class="wiz-col"><span class="wiz-label">Base URL</span><input class="wiz-input mono" id="rai-baseurl" value="${escAttr(ai.remote.base_url)}" placeholder="https://api.deepseek.com/v1"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Temperature</span><input class="wiz-input mono" id="rai-temp" value="${ai.remote.temperature}" type="number" min="0" max="2" step="0.1"></div>
          <div class="wiz-col"><span class="wiz-label">Max Tokens</span><input class="wiz-input mono" id="rai-maxtok" value="${ai.remote.max_tokens}" type="number" min="256" max="131072" step="256"></div>
        </div>

        <div style="font-size:11px;font-weight:600;color:var(--ac-text);margin-top:4px">[LINK] UAS 注册参数（远程 Agent 接入必填）</div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">公网 IP</span><input class="wiz-input mono" id="rai-ip" value="${escAttr(ai.remote.public_ip)}" placeholder="123.45.67.89"></div>
          <div class="wiz-col"><span class="wiz-label">花名</span><input class="wiz-input mono" id="rai-hua" value="${escAttr(ai.remote.hua_name)}" placeholder="老三 / 老何 / SCC"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Agent 名称</span><input class="wiz-input mono" id="rai-agentname" value="${escAttr(ai.remote.agent_name)}" placeholder="老三"></div>
          <div class="wiz-col"><span class="wiz-label">Agent 类型</span>
            <select class="wiz-select" id="rai-agenttype">
              <option value="reasonix" ${ai.remote.agent_type === "reasonix" ? "selected" : ""}>Reasonix</option>
              <option value="claude_code" ${ai.remote.agent_type === "claude_code" ? "selected" : ""}>Claude Code</option>
              <option value="opencode" ${ai.remote.agent_type === "opencode" ? "selected" : ""}>Opencode</option>
              <option value="hermes" ${ai.remote.agent_type === "hermes" ? "selected" : ""}>Hermes</option>
            </select>
          </div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Gateway URL</span><input class="wiz-input mono" id="rai-gateway" value="${escAttr(ai.remote.gateway_url)}" placeholder="ws://111.228.42.18:8001"></div>
          <div class="wiz-col"><span class="wiz-label">Orchestrator URL</span><input class="wiz-input mono" id="rai-orch" value="${escAttr(ai.remote.orchestrator_url)}" placeholder="http://111.228.42.18:8000"></div>
        </div>
        <div class="wiz-row">
          <div class="wiz-col"><span class="wiz-label">Gateway 用户名</span><input class="wiz-input mono" id="rai-gwuser" value="${escAttr(ai.remote.gateway_username)}" placeholder="admin"></div>
          <div class="wiz-col"><span class="wiz-label">Gateway 密码</span><input class="wiz-input mono" id="rai-gwpass" value="${escAttr(ai.remote.gateway_password)}" type="password" placeholder="****"></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px">
          <span class="wiz-label">Extra JSON（可选）</span>
          <textarea class="wiz-textarea" id="rai-extra" placeholder='{"skill_path": "/path/to/SKILL.md"}'>${escHtml(ai.remote.extra)}</textarea>
        </div>
        <div class="nl-hint">[i] 接上 AI 后，说「把模型换到 Groq llama」就能切引擎。</div>
      </div>
    `;
  }

  // ═══════════════════════════════════════════
  // STEP 3: 应用场景
  // ═══════════════════════════════════════════
  const scenarioOpts = [
    { id: "weekly-report",   label: "创作工作周报",         prompt: "你可以提供：本周完成事项、下周计划、遇到的问题、需要的资源支持" },
    { id: "short-video",     label: "创作短视频",           prompt: "你可以提供：视频主题、目标受众、时长要求、参考风格、关键信息点" },
    { id: "make-software",   label: "制作软件",             prompt: "你可以提供：功能需求、技术栈偏好、目标平台、UI 参考、时间节点" },
    { id: "fix-code",        label: "修正代码",             prompt: "你可以提供：出错的代码片段、报错信息、期望行为、运行环境" },
    { id: "mini-program",    label: "写个小程序",           prompt: "你可以提供：小程序类型（微信/支付宝）、核心功能、UI 参考、后端需求" },
    { id: "online-store",    label: "验证开网店的想法",     prompt: "你可以提供：产品品类、目标市场、预算范围、竞争对手参考、已有资源" },
    { id: "startup",         label: "创业规划",             prompt: "你可以提供：创业方向、团队情况、资金现状、目标里程碑、最担心的风险" },
    { id: "anniversary",     label: "记住纪念日并到期提醒", prompt: "你可以提供：纪念日名称、日期、提醒提前天数、庆祝方式偏好" },
    { id: "api-expiry",      label: "记住免费 API 及期限",  prompt: "你可以提供：API 名称（如 Groq）、获取日期、免费期限、API Key（加密存储）" },
    { id: "carrier-pwd",     label: "记住运营商密码",       prompt: "你可以提供：运营商名称、账号、密码（加密存储）、套餐到期日" },
    { id: "doc-proofread",   label: "文档校对与润色",       prompt: "你可以提供：原始文档、目标语气、字数限制、需要保留的关键信息" },
    { id: "data-analyze",    label: "数据分析",             prompt: "你可以提供：数据文件（CSV/Excel）、分析目标、关心的维度、输出格式" },
    { id: "schedule-planner",label: "日程规划",             prompt: "你可以提供：待办事项、优先级、时间约束、参与人、偏好时段" },
    { id: "knowledge-qa",    label: "知识问答",             prompt: "你可以提供：问题领域、具体问题、已有知识、期望答案深度" },
    { id: "creative-write",  label: "创意写作",             prompt: "你可以提供：文体类型、主题、字数、风格参考、关键元素" },
    { id: "translate",       label: "翻译润色",             prompt: "你可以提供：原文、目标语言、风格要求（正式/口语）、术语表" },
  ];

  function renderScenarios() {
    const chips = scenarioOpts.map(s => {
      const sel = selectedScenarios.includes(s.id) ? " selected" : "";
      return `<span class="chip${sel}" data-sid="${s.id}">${s.label}</span>`;
    }).join("");

    const selectedPrompts = scenarioOpts
      .filter(s => selectedScenarios.includes(s.id))
      .map(s => `<div style="margin-bottom:10px"><em>${s.label}：</em>${s.prompt}</div>`)
      .join("");

    card.innerHTML = `
      <div class="step-title"><span class="st-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg></span> 应用场景配置</div>
      <div class="step-desc">选择你常用的场景，Omima Beside 会针对性优化工作流</div>
      <div class="scroll-body">
        <div style="font-size:11px;color:var(--t2)">点击选择你最常用的场景（可多选）</div>
        <div class="chips-grid" id="chips-grid">${chips}</div>
        ${selectedPrompts ? `
        <div style="font-size:11px;font-weight:600;color:var(--ac);margin-top:8px">[i] 已选场景引导</div>
        <div class="scenario-prompt">${selectedPrompts}</div>
        ` : '<div style="font-size:11px;color:var(--t3);text-align:center;padding:24px">↑ 上方点击选择你感兴趣的场景，查看引导提示</div>'}
        <div style="font-size:10px;color:var(--t3);line-height:1.7;margin-top:4px">
          <span style="color:var(--ac-bright)">[*] 你的专属 AI 助手已就绪。</span> 选好场景后，Omima Beside 会在对应模式下启动最佳 Agent 组合，自动匹配任务类型与你选择的偏好。你可以随时说：<br>
          "老三，帮我写周报" / "老何，review 这段代码" / "上春茶，帮我想个创意"
        </div>
        <div class="nl-hint">[i] 随时说「我改主意了，新的场景是 xxx」就能调整偏好。</div>

        <div style="background:var(--ok-soft);border:1px solid var(--ok-mid);border-radius:var(--r-sm);padding:14px 16px;margin-top:8px">
          <div style="font-size:12px;font-weight:600;color:var(--ok-text);margin-bottom:6px">[NEW] 这是你最后一次填表单</div>
          <div style="font-size:11px;color:var(--t2);line-height:1.7">
            一旦本地 AI 和 CLI 就绪，<span style="color:var(--ac)">自然语言就是你唯一的配置界面</span>。<br><br>
            想改任何设置？直接说话：<br>
            <span style="color:var(--t3)">"加一台新加坡服务器"</span>　→　SSH config 自动写入<br>
            <span style="color:var(--t3)">"把 AI 换成 Groq，模型 llama-3.3-70b"</span>　→　引擎切换<br>
            <span style="color:var(--t3)">"记住我妈生日，提前三天提醒"</span>　→　场景自动注册<br>
            <span style="color:var(--t3)">"帮我把工作区改到 D:\\projects"</span>　→　路径更新<br><br>
            表单只是初始布线。从点击「完成」那一刻起，对话即配置。
          </div>
        </div>
      </div>
    `;

    // Bind chip clicks
    document.querySelectorAll("#chips-grid .chip").forEach(chip => {
      chip.addEventListener("click", () => {
        const sid = chip.dataset.sid;
        if (selectedScenarios.includes(sid)) {
          selectedScenarios = selectedScenarios.filter(s => s !== sid);
        } else {
          selectedScenarios.push(sid);
        }
        renderScenarios();
      });
    });
  }

  // ═══════════════════════════════════════════
  // Navigation
  // ═══════════════════════════════════════════

  function collectStep() {
    switch (step) {
      case 0: {
        form.local.install_cli = document.getElementById("loc-install-cli")?.checked || false;
        form.local.enable_dark_line = document.getElementById("loc-dark-line")?.checked || false;
        form.local.workspace_root = document.getElementById("loc-workspace")?.value || "";
        break;
      }
      case 1: {
        form.remote.ssh_configs = [...sshHosts];
        break;
      }
      case 2: {
        // Local AI
        form.ai.local.provider = document.getElementById("lai-provider")?.value || "openai_compatible";
        form.ai.local.model = document.getElementById("lai-model")?.value || "";
        form.ai.local.api_key = document.getElementById("lai-apikey")?.value || "";
        form.ai.local.base_url = document.getElementById("lai-baseurl")?.value || "";
        form.ai.local.temperature = parseFloat(document.getElementById("lai-temp")?.value) || 0.7;
        form.ai.local.max_tokens = parseInt(document.getElementById("lai-maxtok")?.value) || 4096;
        form.ai.local.extra = document.getElementById("lai-extra")?.value || "{}";
        // Remote AI
        form.ai.remote.provider = document.getElementById("rai-provider")?.value || "openai_compatible";
        form.ai.remote.model = document.getElementById("rai-model")?.value || "";
        form.ai.remote.api_key = document.getElementById("rai-apikey")?.value || "";
        form.ai.remote.base_url = document.getElementById("rai-baseurl")?.value || "";
        form.ai.remote.temperature = parseFloat(document.getElementById("rai-temp")?.value) || 0.7;
        form.ai.remote.max_tokens = parseInt(document.getElementById("rai-maxtok")?.value) || 4096;
        form.ai.remote.public_ip = document.getElementById("rai-ip")?.value || "";
        form.ai.remote.hua_name = document.getElementById("rai-hua")?.value || "";
        form.ai.remote.gateway_url = document.getElementById("rai-gateway")?.value || "";
        form.ai.remote.orchestrator_url = document.getElementById("rai-orch")?.value || "";
        form.ai.remote.gateway_username = document.getElementById("rai-gwuser")?.value || "";
        form.ai.remote.gateway_password = document.getElementById("rai-gwpass")?.value || "";
        form.ai.remote.agent_name = document.getElementById("rai-agentname")?.value || "";
        form.ai.remote.agent_type = document.getElementById("rai-agenttype")?.value || "reasonix";
        form.ai.remote.extra = document.getElementById("rai-extra")?.value || "{}";
        break;
      }
      case 3: {
        form.scenarios = [...selectedScenarios];
        break;
      }
    }
  }

  async function finish() {
    collectStep();

    // Build the config for Rust backend
    const config = {
      local: form.local,
      remote: { ssh_configs: form.remote.ssh_configs },
      ai: {
        local: { ...form.ai.local },
        remote: { ...form.ai.remote },
      },
      scenarios: form.scenarios,
    };

    try {
      await transport.saveConfig(config);

      // Apply orchestrator URL immediately so Cockpit connects without restart
      const orchUrl = form.ai.remote.orchestrator_url;
      if (orchUrl) {
        try { await transport.setOrchestratorUrl(orchUrl); } catch {}
      }

      // Signal CLI badge to entry screen
      if (form.local.install_cli) {
        localStorage.setItem("omima_cli_pending_install", "1");
      }
    } catch (e) {
      console.error("Wizard: save failed", e);
    }

    if (typeof onComplete === "function") onComplete();
  }

  btnPrev.addEventListener("click", () => {
    collectStep();
    if (step > 0) { step--; renderStep(); }
  });

  btnNext.addEventListener("click", () => {
    collectStep();
    if (step < TOTAL_STEPS - 1) {
      step++;
      renderStep();
    } else {
      finish();
    }
  });

  // Keyboard: Enter to advance
  document.addEventListener("keydown", function wizardKey(e) {
    if (e.key === "Enter" && !e.target.closest("textarea")) {
      e.preventDefault();
      btnNext.click();
    }
  });

  // ── Start ──
  renderStep();

  // Helpers
  function escHtml(s) {
    if (!s) return "";
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function escAttr(s) {
    if (!s) return "";
    return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }
}
