# OB M1 Cockpit V2 设计规格 — Reactive Communication Vessel

## 1. 设计判断

Trae 版本的问题不是“MineRadio 不适合 OB”，而是借鉴停留在表层：底图、深色、普通玻璃面板。V2 要迁移的是 MineRadio 的体验机制：启动仪式、背景分层、色差玻璃、低透明材质、状态呼吸、性能休眠。

OB 的目标不是音乐播放器，也不是游戏 HUD。OB 应该是一艘无人通信舰：它唤醒、监听、路由、确认、恢复、休眠。用户的主操作永远是通信，视觉奇观服务通信状态。

## 2. 体验模型

| 层级 | 名称 | 作用 | 当前实现 |
|---|---|---|---|
| L0 | Cockpit Base | 太空船驾驶舱底图，建立空间世界观 | `public/cockpit-map-no-seat.png` |
| L1 | Depth Scrim | 暗部景深、降低照片感 | `src/global.css` V2 shell overrides |
| L2 | Signal Field | 通信扫描线/路由流动，不是音乐粒子 | `.ob-signal-field` / `.chat-shell::before` |
| L3 | Orbit Field | 舰体状态呼吸、基地聚合灯外化 | `.ob-orbit-field` + `data-ob-signal` |
| L4 | Glass UI | 低透明色差玻璃面板 | `.ob-glass-chroma` / chat command core |
| L5 | Telemetry | Gateway 回执、消息状态、恢复动作 | `.ch-telemetry` + `updateMsgStatus()` |

## 3. 启动仪式

启动页必须让用户感到“进入系统”，不是加载一个品牌页。

已实现：
- 驾驶舱底图进入启动页。
- 舱体玻璃幕自上而下扫描。
- 信号场低频流动。
- 状态文案改为“舱体玻璃幕唤醒 / 通信链路监听 / Gateway 证据湾校准”。
- `bootAfterLogin()` 接入 `showBootRitual()`，首次会话必须点击进入。

后续可加强：
- 每一项状态可接真实探测结果，而不是静态文案。
- 进入时把玻璃幕扫描延续到主舱壳层。

## 4. 主舱壳层

主壳层不能只是背景图。它要像一个会响应状态的系统。

已实现：
- `.ob-scene-layer` 承载信号层、轨道层、噪声层、唤醒幕。
- `document.body.dataset.obSignal` 根据聚合灯切换 `ready / routing / offline`。
- `ob-quality-dock` 提供 `QUIET / STD / IMM` 三档视觉质量。
- `initRenderSleep()` 在页面不可见时暂停/隐藏高成本氛围层。

验收标准：
- 左侧 Agent 列表不是唯一状态源；整个舱体氛围会随聚合灯变化。
- 用户能一键降低视觉负载。
- 页面隐藏时不继续跑主要氛围动画。

## 5. 聊天主控

聊天是 Command Core，不是普通聊天卡片。

已实现：
- `.chat-shell` 升级为主屏玻璃舱。
- 顶栏、消息区、输入区形成一体化通信面板。
- 输入区变为 launch rail；发送按钮有低频旋转光。
- Gateway 证据从 `title` 提升为可见 telemetry chips。
- `retrying` 文案从乱码修为“重试路由中”。

验收标准：
- `accepted / acked / delivered` 不是普通小字，而是带遥测质感的状态条。
- `event_id / route / target_connected / delivered_to_connections` 靠近消息生命周期出现。
- 失败态保持灰度、可恢复，不红炸屏。

## 6. 性能与可访问性

已实现：
- `prefers-reduced-motion` 沿用全局规则。
- `body.ob-render-sleep` 暂停/隐藏氛围层。
- `data-ob-quality="quiet"` 可关闭信号场和噪声层。
- `data-ob-quality="standard"` 降低噪声强度。

后续可加强：
- Electron/Tauri 窗口最小化时同步进入 sleep。
- 质量档位进入设置页持久化展示。

## 7. 禁止回退

- 不要回到静态 cockpit wallpaper。
- 不要把聊天压到视觉奇观下面。
- 不要引入音乐粒子、歌词舞台、播放器中心化。
- 不要做照片热点式交互。
- 不要做强霓虹游戏 HUD。

## 8. 本轮落地文件

- `src/splash.js`：启动仪式。
- `src/main.js`：主壳层场景、质量档位、休眠、boot 接入。
- `src/global.css`：V2 token、色差玻璃、质量/休眠规则、主壳层覆盖。
- `src/chat.js`：聊天主屏、输入发射轨、可见 Gateway telemetry。
- `DESIGN.md`：追加 V2 方向约束。

## 9. 验证

- `node --check src/main.js`
- `node --check src/chat.js`
- `node --check src/splash.js`
- `npm run build`
- 视觉检查图：`ob-v2-splash-check.png`、`ob-v2-entry-check.png`

## 10. 本轮追加补强

- 主舱加入 `ob-vessel-hud`：左右结构脊线、底部 ROUTE BUS / GATEWAY / EVIDENCE BAY 仪表胶囊，让驾驶舱底图成为功能结构而不是贴图。
- 空态聊天主屏加入 `command-empty-grid`：LISTENING / ROUTE IDLE / EVIDENCE READY，进入时就能感知通信舰待命，而不是普通空聊天页。
- 构建产物已随 `npm run build` 更新到 `dist/assets/index-UJjLlYZF.js` 与 `dist/assets/index-ZC3nf16m.css`。

## 11. 已知验证边界

Headless Chrome 截图对首次启动仪式的等待不稳定，当前保留 `ob-v2-splash-check.png` 与 `ob-v2-entry-check.png` 作为人工视觉检查图。代码级验证以 `node --check` 和 `npm run build` 为准；交付前如需最终视觉签收，应在真实 Tauri/Chrome 可视窗口中检查启动仪式、主舱、聊天主控三屏。

## 12. 可视成品预览

为避免真实 Gateway / 登录 / Headless 点击流程影响视觉验收，新增静态成品预览：

- 预览页：`ob-m1-cockpit-v2-preview.html`
- 预览截图：`ob-v2-preview-check.png`

该预览页不是替代真实客户端，而是 V2 视觉目标样张：左侧目标舱壁、中央通信主屏、右侧证据湾、底部结构仪表、驾驶舱底图、扫描层、玻璃幕、遥测 chips 均在一屏内可见。真实客户端已把同类视觉 primitive 回填到 `src/global.css` / `src/main.js` / `src/chat.js`。

## 13. 真实聊天侧舱接入

本轮继续把静态预览的视觉结构回填真实客户端：

- `src/chat.js` 增加 `ch-target-bay`：选择 Agent 后显示目标名称、角色、状态、route、thread。
- `src/chat.js` 增加 `ch-evidence-bay`：发送后同步展示 `event_id`、`route`、`target_connected`、`delivered_to_connections`。
- `src/global.css` 增加 `Cockpit V2 live chat sidecars`：真实聊天态左右侧舱采用同一套低透明色差玻璃语言。

这一步让“右侧证据湾 / 左侧目标舱壁”不只存在于静态预览，也进入真实运行态。

## 14. 真实客户端设计演示模式

新增真实客户端演示入口：

- URL：`/?design=v2`
- 行为：跳过真实登录/Gateway 依赖，注入 design-demo transport，自动进入 `软件研发 Agent` 聊天态。
- 用途：让用户和设计验收可以直接查看真实客户端内的 V2 目标舱壁、通信主屏、证据湾、主舱 HUD，而不是只看静态 HTML。

已用 Headless DOM 验证：`?design=v2` 渲染出 `ob-vessel-hud`、`ch-target-bay`、`ch-evidence-bay`、`软件研发 Agent`、`Gateway 遥测`。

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
