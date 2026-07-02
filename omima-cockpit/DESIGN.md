# 掌斡 (omima-cockpit) — DESIGN.md

> Design tokens & component spec, single source of truth.
> Generated from `src/global.css`. Do not edit values here — edit `global.css` and re-export.

## 0. Design Intent

| | |
|---|---|
| Product | 掌斡 (Zhangwo) — 协作驾驶舱 / Cockpit for the omima multi-agent mesh |
| Audience | Operators running 6–10 agents on a daily basis |
| Surface | Tauri desktop (Windows) + browser preview, both reading the same token file |
| Mood | Dark, restrained, **single-accent (violet)**. Information density over decoration. |

---

## 1. Brand & State Colors

| Role | Token | Value | Use |
|---|---|---|---|
| **Brand accent** | `--ac` | `#9278f2` | The **only** accent. CTAs, active state, focus, brand wordmark. |
| Accent soft | `--ac-soft` | `rgba(146,120,242,.12)` | Selected row background, chip fill |
| Accent mid | `--ac-mid` | `rgba(146,120,242,.22)` | Selected border, glow halo |
| Accent bright | `--ac-bright` | `#a99afb` | Hover text on dark |
| Accent text | `--ac-text` | `#b8a8ff` | Body text in violet context |
| Accent glow | `--ac-glow` | `0 0 18px rgba(146,120,242,.22)` | Box-shadow on primary buttons |

**Lock rule.** Violet is the only brand color. Cyan, green, amber, red are *state* colors, never branding.

| State | Token | Value | Use |
|---|---|---|---|
| Online / healthy | `--ok` | `#64d4c6` | Online badge, success pill, ready flow-node |
| Online text | `--ok-text` | `#79d69d` | "Done" / "Healthy" labels |
| Online soft | `--ok-soft` / `--ok-mid` | `.12` / `.22` | Background / border for status pills |
| Busy / warn | `--warn` | `#d2aa62` | Busy dot, degraded flow-node |
| Warn soft | `--warn-soft` | `rgba(210,170,98,.12)` | Warn pill background |
| Error | `--err` | `#e56d67` | Offline, failed, error |
| Err soft | `--err-soft` | `rgba(229,109,103,.12)` | Error pill background |

> Anti-slop rule: never paint a row/card with state color *and* brand accent at the same time. State = row indicator only.

---

## 2. Surface (5-step dark scale)

| Token | Value | Use |
|---|---|---|
| `--bg-1` | `#05050a` | Page background, deepest |
| `--bg-2` | `#080817` | Card body, base panel |
| `--bg-3` | `#11101d` | Raised (hover, selected) |
| `--bg-4` | `#151426` | Elevated (popover) |
| `--bg-5` | `#1b1930` | Topmost (modal) |
| `--bg-translucent` | `rgba(8,8,23,.78)` | Topbar, sidebar shell |
| `--bg-translucent-soft` | `rgba(12,12,22,.58)` | Card surface, list row |

> Anti-slop rule: no more 5 different hard-coded greys per screen. Always use the scale.

---

## 3. Text (3-step, AA contrast on `--bg-1`)

| Token | Value | Use |
|---|---|---|
| `--t1` | `#f0f1f6` | Primary text, headings, numbers |
| `--t2` | `#a4a5b2` | Body, labels |
| `--t3` | `#696b78` | Meta, placeholder, captions |

> Forbidden: random greys. If you need a fourth tone, propose a new token.

---

## 4. Borders (3 steps)

| Token | Value | Use |
|---|---|---|
| `--b1` | `rgba(196,199,211,.10)` | Hairline (default) |
| `--b2` | `rgba(196,199,211,.18)` | Visible (cards in stack) |
| `--b3` | `rgba(196,199,211,.32)` | Emphasized (focus ring inset) |

---

## 5. Typography

| Role | Token | Stack |
|---|---|---|
| Sans (body) | `--fs` | `"Inter", "Segoe UI", "Microsoft YaHei UI", system-ui, -apple-system, sans-serif` |
| Display (titles) | `--fd` | `"Cabinet Grotesk", "Inter Tight", "Inter", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif` |
| Mono | `--fm` | `"JetBrains Mono", "Cascadia Code", "Fira Code", "Consolas", "SF Mono", monospace` |

| Class | Size / weight | Use |
|---|---|---|
| `.ob-h1` | 28 / 750 | Page hero, splash wordmark |
| `.ob-h2` | 18 / 700 | Section title (e.g. "UAS 通信链路") |
| `.ob-h3` | 14 / 700 | Card title |
| `.ob-body` | 12 / 400 | Body copy |
| `.ob-meta` | 11 / 600 mono | Meta line under title |
| `.ob-kicker` | 10 / 700 mono uppercase | Kicker / eyebrow |

> Anti-slop rule: never use emoji as icon. Use SVG from `icons/`, or inline 1.6-stroke line art.

---

## 6. Geometry

| Token | Value | Use |
|---|---|---|
| `--r-sm` | `8px` | Inline (input, chip) |
| `--r-md` | `12px` | Card, list row, button |
| `--r-lg` | `16px` | Large card, modal |
| `--r-pill` | `999px` | Pill, badge, dot |

> All radii are even integers. No `9px` or `13px` arbitrary values.

---

## 7. Motion

| Token | Value | Use |
|---|---|---|
| `--ease` | `cubic-bezier(.22,.61,.36,1)` | Default ease-out |
| `--dur-fast` | `120ms` | Hover, color shift |
| `--dur-base` | `180ms` | Border / background change |
| `--dur-slow` | `280ms` | Slide / fade-in |

> **a11y:** every transition is neutralized by `@media (prefers-reduced-motion: reduce)` to `0.001ms`. Required.

---

## 8. Component Primitives

All defined in `src/global.css`. Per-screen CSS adds **layout only**, never color.

### Button

| Variant | Class | Background | Border | Text |
|---|---|---|---|---|
| Default | `.ob-btn` | `--bg-translucent-soft` | `--b1` | `--t2` |
| Hover | `.ob-btn:hover` | `--ac-soft` | `--ac-mid` | `--t1` |
| Primary | `.ob-btn-primary` | `--ac-soft` | `--ac-mid` | `--ac-bright` |
| Ghost | `.ob-btn-ghost` | transparent | transparent | `--t2` |

Height `32px`, radius `--r-md`, font `650 12px var(--fs)`.

### Input

`.ob-input` — `34px` height, `--bg-1` 72% fill, `--b1` border, radius `--r-md`. Focus-visible: `--ac` border + 3px `--ac-soft` halo.

### Card

`.ob-card` — `--bg-translucent-soft` + `--b1` border + `--r-md`. Hover or `.is-active`: border → `--ac-mid`, bg → `--ac-soft`.

### Pill

| Variant | Token trio |
|---|---|
| `.ob-pill.is-accent` | `--ac-bright` / `--ac-mid` / `--ac-soft` |
| `.ob-pill.is-ok` | `--ok-text` / `--ok-mid` / `--ok-soft` |
| `.ob-pill.is-warn` | `--warn` / `--warn-soft` / `--warn-soft` |
| `.ob-pill.is-err` | `--err` / `--err-soft` / `--err-soft` |

### Status dot

`.ob-dot.is-ok / .is-warn / .is-err / .is-ac` — `7px` filled circle, `0 0 8px` glow with the same color.

---

## 9. Accessibility (P0)

| Concern | Rule |
|---|---|
| Focus | `*:focus-visible` shows a `2px solid var(--ac)` ring with `2px` offset, `4px` radius. Inputs override with a `3px var(--ac-soft)` halo. |
| Reduced motion | All animations/transitions collapse to `0.001ms` under `prefers-reduced-motion: reduce`. |
| Contrast | `--t1` on `--bg-1` is **AA** (≥ 7:1). `--t2` on `--bg-1` is **AA** (≥ 4.5:1). State colors on `--bg-1` are **AA Large** (≥ 3:1). |
| Selection | `::selection` is `--ac-mid` background, `--t1` text. |

---

## 10. Anti-Slop Rules (enforced)

These are the rules that **killed** items in the audit. New code must not reintroduce them.

1. **No duplicate `:root`.** Every per-screen CSS uses `var(--*)` only. The only `:root` lives in `src/global.css`.
2. **No 4-layer CSS line grid.** The old `.dash-page::before` with two `linear-gradient` * 2 + `opacity:.82` was a designer crutch — removed. A **single** low-pixel dot matrix (`radial-gradient(circle, brand 1px, transparent 1.4px)` at `28px 28px`, masked to a vignette) is the only allowed surface texture. Sparse, brand-tinted, fades at the edges.
3. **No emoji as icon.** Replaced with 1.6-stroke SVG line art in `wizard.js`.
4. **Single accent.** Violet is brand. Cyan is online-state only. Amber is busy-state only. Red is error-state only.
5. **No hard-coded colors in screen CSS.** Every color must come from `--*` or `rgba` of a token.
6. **No arbitrary radii.** 8 / 12 / 16 / 999 only.
7. **No motion without reduced-motion fallback.**

---

## 11. Screen Inventory (7 screens)

| # | Screen | File | Viewport behavior |
|---|---|---|---|
| 1 | Splash | `src/splash.js` | Centered, single column |
| 2 | Entry (agent picker) | `src/entry.js` | Topbar + card grid (`auto-fill, minmax(260px,1fr)`); collapses to 1-col < 760px |
| 3 | Wizard | `src/wizard.js` | Centered, 4 steps, progress bar + step list, max-width 800 |
| 4 | Shell + Welcome | `src/main.js` | Sidebar 260px + main; sidebar collapses nav, never the list |
| 5 | Chat | `src/chat.js` | Full main; thread max-width 860px, input fixed at bottom |
| 6 | Dashboard | `src/dashboard.js` | Topbar 54px + grid `minmax(520px,1fr) 340px`; collapses to 1-col < 1100px |
| 7 | Timeline | `src/timeline.js` | `320px` task list + main; side hides < 980px |

---

## 12. File Map

```
d:\omima_beside\omima-cockpit\
├── index.html              ← links to global.css + display font
├── preview.html            ← static mock of all 7 screens
├── DESIGN.md               ← this file
└── src\
    ├── global.css          ← CANONICAL TOKENS (do not duplicate :root anywhere)
    ├── main.js             ← shell + welcome
    ├── entry.js            ← agent picker
    ├── wizard.js           ← 4-step setup
    ├── splash.js           ← boot
    ├── chat.js             ← chat panel
    ├── dashboard.js        ← run board
    ├── timeline.js         ← event replay
    └── terminal-panel.js   ← xterm (uses tokens for theme)
```

---

## 13. What changed in this redesign (audit → fix)

| # | Found in | Anti-slop | Fix |
|---|---|---|---|
| 1 | `index.html` | own `:root` defining `--bg-base`, `--accent`, etc. — drift source | Linked `src/global.css`, removed inline `:root` |
| 2 | `wizard.js`, `dashboard.js`, `index.html` | own `:root` blocks per file | All deleted, only `src/global.css` keeps `:root` |
| 3 | `dashboard.js` | `::before` with **4-layer linear-gradient grid** + `opacity:.82` (designer crutch) | Replaced with a **single low-pixel dot matrix** (28px grid, brand-tinted 1px dots, masked to vignette) |
| 4 | `wizard.js`, `entry.js` | emoji as icon (🖥️ 🌐 🤖 🎯) | Replaced with 1.6-stroke SVG line art |
| 5 | `dashboard.js`, `wizard.js`, `chat.js` | violet + cyan + green + amber + red all used interchangeably as accent | Locked: violet = brand, cyan/green = online state, amber = busy, red = error |
| 6 | All screens | no `focus-visible` ring | Global `*:focus-visible { outline: 2px solid var(--ac) }` + input halo |
| 7 | All screens | no `prefers-reduced-motion` | Global `@media` block neutralizes all transitions |
| 8 | `splash.js` | wordmark `46px` with two `--text-shadow` halos = visual noise | Softened to single brand-glow, font tightened to `38px` |
| 9 | `dashboard.js` | `var(--cyan)`, `var(--am)`, `var(--er)` shadow names that don't exist in `global.css` | Mapped to canonical `--ok`, `--warn`, `--err` |
| 10 | `chat.js` | inline literal `rgba(146,120,242,.13)` for user bubble | Routed to `--ac-soft` and a 26% alpha border derived from `--ac` |

---

_Last updated: 2026-06-22 — design freeze, ready for the next iteration._


## OB M1 Final UI Direction - 2026-06-27

OB M1 UI direction: unmanned sci-fi communication cockpit + chat-primary control surface. Chat is the primary user operation area; surrounding cockpit panels are secondary. No sofa / coffee table / seat / file cabinet metaphors. No photo hotspots. No neon HUD. Gateway receipt evidence, message lifecycle, aggregate base lamp, and grey workflow text must stay visible without breaking transport / Gateway / WSS / SSE.
## OB M1 Cockpit V2 Direction - 2026-07-01

This revision rejects the shallow “cockpit wallpaper + glass panels” approach. OB must feel like a living unmanned communication vessel: the shell wakes, listens, routes, confirms, recovers, and sleeps.

### Design Thesis

- Cockpit is a reactive spatial operating system, not a background image.
- Chat remains the command core and highest visual priority.
- Gateway evidence becomes visible telemetry near the send path, not hidden admin metadata.
- MineRadio influence is translated as ritual boot, layered depth, chromatic glass, low-transparent controls, status breathing, and performance sleep.
- External advanced references are used by principle: spatial depth from WebGL/three.js culture, spring-like motion discipline, shader-style scan/noise/chromatic treatment, and runtime visual quality controls.

### Implemented V2 Primitives

- `src/splash.js`: cockpit-backed ritual boot with glass curtain scan, signal field, and explicit click-to-enter.
- `src/main.js`: reactive scene layer behind the shell, vessel signal/orbit/noise fields, visual quality dock, visibility sleep.
- `src/global.css`: shared cockpit V2 tokens, chromatic glass primitive, render sleep rules, quality modes.
- `src/chat.js`: central command core styling, signal scan main screen, launch-rail composer, visible Gateway telemetry chips.

### Non-Negotiables

- Do not revert to a static wallpaper cockpit.
- Do not bury chat under visual spectacle.
- Do not add music visualizer, lyrics stage, or player-centric UI.
- Do not add neon game HUD clutter or photo hotspots.
- Keep quiet failure recovery: gray/degraded states, retry, gateway check, and reauth.

## 15. V2.1 通信舰运行态补强

本轮针对“只像贴了 cockpit 壁纸、酷感不足”的问题继续增强真实客户端，而不是只更新静态预览：

- `src/main.js` 增加 `hud-island`：聚合灯不再只改变左上角数字，也驱动顶部 COMMAND VESSEL 状态岛。
- `src/global.css` 增加 `ob-depth-grid` / `ob-route-beam`：驾驶舱底图获得透视景深网格和低透明路线载波。
- `src/chat.js` 增加 `ch-command-island` / `ch-route-pulse`：聊天主控在发送、接收、重试、失败时呈现 ROUTE FIRING / GATEWAY LOCKED / DELIVERY CONFIRMED 等运行态。
- `ch-target-bay` / `ch-evidence-bay` 增加 `data-state`：目标舱与证据湾可随 ready / routing / offline 变换边线和折射状态。
- 所有新增动效仍走 transform / opacity，且继承 `quiet` 质量档、`prefers-reduced-motion`、`ob-render-sleep`。

V2.1 不引入音乐粒子、歌词舞台、播放器中心化或照片热点；借鉴点限定为 MineRadio 的启动仪式、背景分层、色差玻璃、低透明材质、状态呼吸和性能休眠。

## 16. V2.1 验证

- `node --check src/main.js`：通过。
- `node --check src/chat.js`：通过。
- `node --check src/splash.js`：通过。
- `npm run build`：通过，产物曾包含 `dist/assets/index-el8AKv8D.js` 与 `dist/assets/index-CJqWxbYn.css`。
- Headless Chrome 真实入口截图：`ob-v2-live-demo-v21-check.png`，尺寸 1600x1000，非黑屏，DOM 中存在 `hud-island`、`ch-command-island`、`ob-depth-grid`、`ob-route-beam`、`软件研发 Agent`。

## 17. V2.2 真实运行态验收补强

本轮继续修复 V2.1 后的交付级问题：

- 修复 `src/main.js` / `src/chat.js` 中会渲染到 UI 的乱码、问号文案，保留中文用户体验。
- 修复 `?design=v2` 演示态 Agent 名称和自动回复内容。
- 在演示态自动发送一条 `启动 V2.1 通信舰检查`，让真实入口截图直接展示 Gateway 回执、telemetry chips、`GATEWAY LOCKED` 动态岛和证据湾数据，而不是静态待命页。
- 保持 MineRadio 迁移边界：只迁移仪式感、分层、色差玻璃、低透明材质、状态呼吸、休眠，不迁移歌曲驱动视觉。

验证证据：

- `node --check src/main.js` / `node --check src/chat.js` / `node --check src/splash.js` 通过。
- `npm run build` 通过，当前 JS 产物为 `dist/assets/index-f31CA2jK.js`。
- Headless Chrome DOM 证明 `?design=v2` 包含 `hud-island`、`ch-command-island`、`软件研发 Agent`、`GATEWAY LOCKED`、`Gateway 已接收`、`event / route / connected / delivered` 遥测。
- 最终截图：`ob-v2-live-demo-v22-check.png`，1600x1000，非黑屏。

## 18. V2.3 Command Screen / Evidence Rail delivery

This round finishes the real runtime cockpit chain instead of adding another static design note:

- `src/chat.js` restores the real `ch-evidence-bay` DOM, so the evidence rail is no longer a dead reference. It now shows `event_id`, `route`, `target_connected`, and `delivered_to_connections` after send.
- `src/chat.js` changes the selected-Agent empty state into a command-screen standby state with `LISTENING / ROUTE IDLE / EVIDENCE READY` status cells.
- `src/chat.js` replaces visible question-mark status placeholders with clear send, accept, ack, delivered, and retry labels.
- `src/global.css` adds the `Cockpit V2.3` command-screen depth layer: low-opacity grid, chromatic glass edge, evidence rail, and telemetry chips.
- `src/main.js` restores the `?design=v2` demo agents and auto reply to OB context via JS unicode escapes, avoiding Windows console re-encoding.

Verification evidence:

- `node --check src/main.js` / `node --check src/chat.js` / `node --check src/splash.js` passed.
- `npm run build` passed. Current assets: `dist/assets/index-DJLxoRIF.js` and `dist/assets/index-pJ2y-ts_.css`.
- Headless Chrome screenshot: `ob-v2-live-demo-v26-check.png`, 1600x1000, 959447 bytes.
- CDP runtime proof for `?design=v2`: `#ch-command-island` is `GATEWAY LOCKED`, `#ch-evidence-bay` is ready, telemetry chip count is 4, and markers include `event`, `route gateway/chat`, `connected true`, `delivered 1`, and `Gateway accepted`.

The migration boundary remains unchanged: borrow MineRadio's startup ritual, layered background, chromatic glass, low-opacity material, status breathing, and performance sleep; do not borrow music particles, lyric stage, player-centered layout, neon HUD clutter, or photo-hotspot interaction.

## 19. V2.4 Full-Surface Runtime Parity

This round moves the redesign from a strong chat cockpit into a broader client-level cockpit system:

- Fixed the dashboard and timeline runtime bug where module-level helpers referenced `transport` outside the `startDashboard` / `startTimeline` scope.
- `src/main.js` design-demo transport now provides demo tasks and replay events, so dashboard and timeline have meaningful cockpit data instead of empty/error states.
- `src/global.css` adds `Cockpit V2.4` parity styling for dashboard and timeline: low-opacity command grid, chromatic glass panels, inner refraction, route line, and evidence-style timeline markers.
- Dashboard, timeline, and chat now verify under the same `?design=v2` runtime path, which keeps the cockpit bottom map, command HUD, quality dock, target/evidence semantics, and performance sleep model consistent.

Verification evidence:

- `node --check src/main.js` / `node --check src/chat.js` / `node --check src/dashboard.js` / `node --check src/timeline.js` / `node --check src/splash.js` passed.
- `npm run build` passed. Current assets: `dist/assets/index-B2IafsTI.js` and `dist/assets/index-ChK8itmU.css`.
- Final screenshots: `ob-v2-final-v24-chat.png`, `ob-v2-final-v24-dashboard.png`, `ob-v2-final-v24-timeline.png`.
- CDP runtime proof: chat has `GATEWAY LOCKED`, ready evidence bay, 4 telemetry chips; dashboard has no runtime error and shows 3 agents / 3 tasks; timeline has no runtime error and shows 3 tasks / 3 events.

## 20. V2.5 Access Airlock and Hygiene Pass

This round closes two client-level gaps left after V2.4:

- `src/login.js` is no longer a generic centered login card. It is now an access-airlock screen over the cockpit map, with asymmetric command copy, route/evidence safety chips, chromatic glass, and reduced-motion handling.
- `src/terminal-panel.js` no longer emits emoji labels in agent output formatting; event labels now use cockpit-compatible text tags such as `TOOL`, `RESULT`, `WARN`, and `DONE`.
- The login page was validated independently through dynamic module rendering, while chat/dashboard/timeline were validated through the same `?design=v2` runtime path.

Verification evidence:

- `node --check src/main.js` / `node --check src/chat.js` / `node --check src/dashboard.js` / `node --check src/timeline.js` / `node --check src/splash.js` / `node --check src/login.js` / `node --check src/terminal-panel.js` passed.
- `npm run build` passed. Current JS asset: `dist/assets/index-TwSp5DKo.js`; CSS asset remains `dist/assets/index-ChK8itmU.css`.
- Final screenshots: `ob-v2-final-v25-login.png`, `ob-v2-final-v25-chat.png`, `ob-v2-final-v25-dashboard.png`, `ob-v2-final-v25-timeline.png`.
- CDP runtime proof: login has cockpit map background and no bad `??` text; chat has `GATEWAY LOCKED`, ready evidence bay, 4 telemetry chips; dashboard has 3 agents / 3 tasks and no runtime error; timeline has 3 tasks / 3 events and no runtime error.

## 21. V2.6 Boot Ritual and Responsive Completion Audit

This round fixes the final audit gap: the cockpit boot ritual existed in code but was not connected to the real non-demo entry path.

- `src/main.js` now routes first non-demo launch through `startSplash`, stores `OMIMA_BOOT_RITUAL_DONE`, and then enters the real shell. The `?auditSplash=1` path verifies the ritual without getting stuck in a loop.
- `src/splash.js` now returns a cleanup function and cancels animation frame, timeout, and resize listeners when entering the app.
- Responsive audit verifies mobile chat at 390px width with no horizontal overflow.

Verification evidence:

- `node --check src/main.js` / `node --check src/chat.js` / `node --check src/dashboard.js` / `node --check src/timeline.js` / `node --check src/splash.js` / `node --check src/login.js` / `node --check src/terminal-panel.js` passed.
- `npm run build` passed. Current JS asset: `dist/assets/index-Ddkaq8PH.js`; CSS asset: `dist/assets/index-ChK8itmU.css`.
- Final screenshots: `ob-v2-final-v26-splash.png`, `ob-v2-final-v26-chat.png`, `ob-v2-final-v26-dashboard.png`, `ob-v2-final-v26-timeline.png`, `ob-v2-final-v26-mobile-chat.png`.
- CDP runtime proof: splash has cockpit background/canvas/enter cue and transitions into shell-ready; chat telemetry is OK with 4 chips; dashboard has 3 agents / 3 tasks and no runtime error; timeline has 3 tasks / 3 events and no runtime error; mobile chat has no horizontal overflow.
