// src/transport/ios-hint.js — iOS PWA degradation notice
//
// Per v0.2 §3 D4: iOS PWA installed to home screen runs WS in foreground
// only. Backgrounding the tab freezes the JS context within ~30s and the
// agent replies (broadcast via Gateway WS) are missed. The user must be
// told this — it is a real capability delta, not a polish issue.
//
// The hint is shown when:
//   1. iOS user agent detected (iPhone/iPad/iPod), AND
//   2. running as installed PWA (display-mode: standalone / navigator.standalone), AND
//   3. transport is httpTransport (not Tauri) — the Tauri shell is
//      unaffected by iOS background killing.
//
// The hint is dismissable and remembers the dismissal for the session.

const STORAGE_KEY = "omima_ios_pwa_hint_dismissed_v1";

function isIOS() {
  if (typeof navigator === "undefined") return false;
  // iPad on iOS 13+ reports as Mac. Use the touch-point heuristic.
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  if (ua.includes("Mac") && navigator.maxTouchPoints > 1) return true;
  return false;
}

function isInstalledPWA() {
  if (typeof window === "undefined") return false;
  // iOS Safari only sets navigator.standalone. Other browsers use
  // display-mode: standalone (CSS media query not always available
  // from JS — fall back to matchMedia).
  if (navigator.standalone === true) return true;
  try {
    return window.matchMedia("(display-mode: standalone)").matches;
  } catch {
    return false;
  }
}

function wasDismissed() {
  try { return sessionStorage.getItem(STORAGE_KEY) === "1"; }
  catch { return false; }
}

function markDismissed() {
  try { sessionStorage.setItem(STORAGE_KEY, "1"); } catch {}
}

/**
 * Show the iOS PWA hint if conditions are met and the user has not
 * dismissed it this session. Safe to call multiple times — it
 * idempotently no-ops once dismissed.
 */
export function maybeShowIosPwaHint(transport) {
  if (!isIOS() || !isInstalledPWA()) return;
  if (transport && transport.kind === "tauri") return;
  if (wasDismissed()) return;

  const el = document.createElement("div");
  el.className = "ios-pwa-hint";
  el.setAttribute("role", "status");
  el.innerHTML = `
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
  `;
  el.querySelector("button").addEventListener("click", () => {
    markDismissed();
    el.remove();
  });
  document.body.appendChild(el);
}
