// src/login.js — OB operator login page
//
// Rendered when the OB backend requires authentication (probeAuth returns
// 401) or when the transport layer fires onAuthExpired (session expired).
// Submits POST /api/auth/login; on 200 proceeds via onSuccess callback.
// Differentiates 401 (bad password) and 429 (rate-limited) server responses
// per auth.go handleAuthLogin contract.
//
// Style: consumes global.css design tokens (--bg-*, --t*, --ac*, --err).
// No external CSS file needed.

import logoSvg from "../../icons/ob-glossy-glow.svg?raw";

export function startLogin(container, { onSuccess, login }) {
  container.innerHTML = `
<style>
.login-shell{height:100%;position:relative;display:grid;grid-template-columns:minmax(280px,.9fr) minmax(360px,520px);align-items:center;gap:clamp(24px,5vw,86px);padding:clamp(28px,6vw,86px);overflow:hidden;background:linear-gradient(90deg,rgba(3,4,10,.86),rgba(8,8,18,.48) 34%,rgba(8,8,18,.20) 66%,rgba(3,4,10,.82)),url('/cockpit-map-no-seat.png') center/cover no-repeat;color:var(--t1);font-family:var(--fs)}
.login-shell::before{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(90deg,rgba(205,211,255,.035) 0 1px,transparent 1px 76px),repeating-linear-gradient(0deg,rgba(205,211,255,.025) 0 1px,transparent 1px 42px),linear-gradient(115deg,rgba(255,255,255,.06),transparent 24%,rgba(100,212,198,.045) 68%,transparent);mask-image:radial-gradient(ellipse 74% 62% at 58% 54%,#000 18%,transparent 82%);opacity:.50}
.login-shell::after{content:"";position:absolute;left:6%;right:6%;bottom:9%;height:1px;pointer-events:none;background:linear-gradient(90deg,transparent,rgba(100,212,198,.30),rgba(146,120,242,.22),transparent);box-shadow:0 0 38px rgba(100,212,198,.10);animation:login-route 4.8s var(--ease) infinite}
.login-copy{position:relative;z-index:1;max-width:560px;padding-bottom:9vh}.login-kicker{color:var(--vessel-cyan);font:900 11px var(--fm);letter-spacing:.18em;text-transform:uppercase;margin-bottom:18px}.login-headline{font-family:var(--fd);font-size:clamp(34px,5vw,68px);font-weight:820;line-height:.95;letter-spacing:-.055em;color:var(--t1);max-width:9ch}.login-desc{margin-top:18px;max-width:46ch;color:rgba(205,211,255,.70);font:600 14px/1.75 var(--fs)}.login-rail{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:26px;max-width:440px}.login-rail span{height:30px;display:grid;place-items:center;border:1px solid rgba(205,211,255,.11);border-radius:999px;background:rgba(255,255,255,.026);color:rgba(205,211,255,.68);font:850 9px var(--fm);letter-spacing:.12em}
.login-card{position:relative;z-index:1;width:100%;max-width:calc(100vw - 32px);border:1px solid rgba(205,211,255,.14);border-radius:30px;background:linear-gradient(145deg,rgba(14,14,32,.66),rgba(6,7,16,.40));padding:34px 32px 30px;box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 32px 96px rgba(0,0,0,.36);backdrop-filter:blur(22px) saturate(1.16);-webkit-backdrop-filter:blur(22px) saturate(1.16);overflow:hidden}.login-card::before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(110deg,rgba(255,255,255,.09),transparent 34%,rgba(146,120,242,.08)),linear-gradient(90deg,rgba(100,212,198,.11),transparent 28%,rgba(146,120,242,.12));mix-blend-mode:screen;opacity:.42}.login-card>*{position:relative;z-index:1}
.login-brand{display:flex;align-items:center;gap:10px;margin-bottom:24px}.login-logo{width:28px;height:28px;display:flex;align-items:center}.login-logo svg{width:28px;height:28px}.login-title{font-family:var(--fd);font-size:18px;font-weight:750;color:var(--t1);letter-spacing:-.01em}.login-tag{font:600 10px var(--fm);color:var(--t3);letter-spacing:.06em;text-transform:uppercase}.login-field{margin-bottom:16px}.login-label{display:block;font:650 11px var(--fs);color:var(--t2);margin-bottom:6px}.login-input{width:100%;height:42px;padding:0 14px;border-radius:14px;border:1px solid rgba(205,211,255,.13);background:rgba(5,5,10,.56);color:var(--t1);font:650 13px var(--fs);outline:none;transition:border-color var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease)}.login-input::placeholder{color:var(--t3)}.login-input:focus-visible{border-color:var(--ac);box-shadow:0 0 0 3px var(--ac-soft);outline-offset:0;background:rgba(5,5,10,.70)}
.login-error{padding:10px 14px;border-radius:var(--r-sm);font:600 11px var(--fs);margin-bottom:16px;display:none}.login-error.is-err{display:block;background:var(--err-soft);border:1px solid var(--err-soft);color:var(--err)}.login-error.is-cooldown{display:block;background:var(--warn-soft);border:1px solid var(--warn-soft);color:var(--warn)}.login-actions{display:flex;justify-content:flex-end}.login-btn{height:38px;padding:0 20px;border-radius:14px;border:1px solid var(--ac-mid);background:var(--ac-soft);color:var(--ac-bright);font:700 13px var(--fs);cursor:pointer;transition:transform var(--dur-fast) var(--ease),background var(--dur-fast) var(--ease),color var(--dur-fast) var(--ease)}.login-btn:hover{background:var(--ac-mid);color:var(--t1)}.login-btn:active{transform:translateY(1px)}.login-btn[***REMOVED***d]{opacity:.4;pointer-events:none}.login-spin{width:16px;height:16px;border-radius:50%;border:2px solid var(--ac-soft);border-top-color:var(--ac);animation:login-spin .7s linear infinite;display:inline-block;vertical-align:middle;margin-right:6px}@keyframes login-spin{to{transform:rotate(360deg)}}@keyframes login-route{0%,100%{transform:translateX(-1.5%);opacity:.34}50%{transform:translateX(1.8%);opacity:.82}}@media(prefers-reduced-motion:reduce){.login-spin,.login-shell::after{animation-duration:.001ms!important;animation-iteration-count:1!important}}@media(max-width:860px){.login-shell{grid-template-columns:1fr;padding:28px}.login-copy{padding-bottom:0}.login-headline{font-size:36px}.login-rail{grid-template-columns:1fr}.login-shell::after{display:none}}
</style>
<div class="login-shell">
  <section class="login-copy" aria-hidden="true">
    <div class="login-kicker">ACCESS AIRLOCK</div>
    <div class="login-headline">Command vessel handoff</div>
    <p class="login-desc">&#x8FDB;&#x5165; OB &#x63A7;&#x5236;&#x8231;&#x524D;&#x5148;&#x9501;&#x5B9A;&#x64CD;&#x4F5C;&#x5458;&#x8EAB;&#x4EFD;&#x3002;&#x8BA4;&#x8BC1;&#x901A;&#x8FC7;&#x540E;&#xFF0C;Agent &#x901A;&#x4FE1;&#x3001;Gateway &#x56DE;&#x6267;&#x548C;&#x4E8B;&#x4EF6;&#x590D;&#x76D8;&#x4F1A;&#x63A5;&#x5165;&#x540C;&#x4E00;&#x6761;&#x8230;&#x5185;&#x94FE;&#x8DEF;&#x3002;</p>
    <div class="login-rail"><span>AUTH LINK</span><span>ROUTE SAFE</span><span>EVIDENCE LOCK</span></div>
  </section>
  <form class="login-card" id="login-form" autocomplete="off">
    <div class="login-brand">
      <span class="login-logo">${logoSvg}</span>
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
</div>`;

  const form = container.querySelector("#login-form");
  const pwdInput = container.querySelector("#login-pwd");
  const submitBtn = container.querySelector("#login-submit");
  const errorEl = container.querySelector("#login-error");

  function showError(msg, kind) {
    errorEl.textContent = msg;
    errorEl.className = `login-error is-${kind}`;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pwd = pwdInput.value.trim();
    if (!pwd) {
      showError("请输入密码", "err");
      return;
    }

    submitBtn.***REMOVED***d = true;
    submitBtn.innerHTML = '<span class="login-spin"></span>验证中';
    errorEl.className = "login-error";

    try {
      const result = await login(pwd);

      if (result.ok) {
        errorEl.className = "login-error";
        if (typeof onSuccess === "function") onSuccess();
        return;
      }

      if (result.status === 401) {
        showError("密码错误", "err");
      } else if (result.status === 429) {
        showError("尝试次数过多，请等待 60 秒后再试", "cooldown");
      } else {
        showError(result.error || `服务器错误 (${result.status})`, "err");
      }
    } catch {
      showError("无法连接到 OB 后端", "err");
    } finally {
      submitBtn.***REMOVED***d = false;
      submitBtn.textContent = "登入控制台";
    }
  });

  // Focus the password field on render.
  requestAnimationFrame(() => pwdInput.focus());
}
