# UAS Canvas Native 技术选型 Spike

作者：小寇 / Codex
日期：2026-06-05
范围：UAS Canvas Windows 原生客户端技术选型，不进入完整 prototype。

## 结论

首选：Rust + egui/eframe。

理由：UAS Canvas 的关键不是“像传统表单软件”，而是大画布、实时状态、会议流、任务流、Agent 对话、可视化调度与安全边界提示。egui/eframe 的 immediate-mode 模型更适合高频刷新、可视化面板、图节点、调试控制台和轻量工程迭代。官方仓库说明 egui 可原生运行，也可通过 eframe 支持 Windows/macOS/Linux/Web 等目标；Rerun 这类复杂可视化工具也建立在 egui/eframe 生态上，证明它能承载高密度可视化场景。

备选：Rust + Slint。

Slint 更适合精致、声明式、组件化 UI，官方说明支持 Windows 10/11、macOS、Linux，且运行时内存占用很低。它适合作为后续“精美外壳/设置面板/登录器/轻量工具窗”的候选，但对 UAS Canvas 的大画布与复杂实时可视化，不如 egui/eframe 直接。

暂不推荐主线：Go + Fyne。

Fyne 上手简单，Go 工程维护成本低，官方/GitHub 定位是跨平台 GUI toolkit。但它的审美上限、复杂画布能力、Rust 可视化生态借力都弱于 egui/eframe。可以作为小工具或运维面板备选，不适合作为战略级 Canvas 主客户端。

## 评分

| 方案 | 轻量 | 稳定 | Windows 体验 | 大画布能力 | 审美上限 | 维护成本 | 综合 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Rust egui/eframe | 5 | 4 | 3 | 5 | 4 | 4 | 4.3 |
| Rust Slint | 5 | 4 | 4 | 3 | 5 | 3 | 4.0 |
| Go Fyne | 4 | 4 | 3 | 2 | 3 | 5 | 3.5 |
| Rerun-style egui/wgpu reference | 4 | 4 | 3 | 5 | 4 | 3 | 4.0 |

## 实施建议

1. P0 技术 mock：用 egui/eframe 做 1 个窗口，验证大画布平移/缩放、节点框、连线、状态刷新。
2. P1 设计审查后：按用户确认的视觉方向做 Canvas Shell，而不是提前做完整功能。
3. P2 数据接入：消费老何定义的结构化 event schema，不抓日志。
4. P3 安全边界：客户端只显示脱敏后的 route/event/reasoning 摘要，不持有真实 token。
5. P4 备选验证：若 egui 审美难达标，再用 Slint 做一版静态视觉样张对照。

## 关键边界

- 不使用 Web 技术栈作为主客户端。
- 不在用户审查设计方向前开完整 native prototype。
- 不显示原始私密思维链，只显示安全摘要、阶段标签、证据和可审计事件。
- 不让客户端持有高敏感凭证。
- 不让 Canvas 依赖日志抓取，应消费结构化事件。

## 参考来源

- egui GitHub: https://github.com/emilk/egui
- Slint desktop docs: https://docs.slint.dev/latest/docs/slint/guide/platforms/desktop/
- Slint official site: https://slint.rs/
- Fyne GitHub: https://github.com/fyne-io/fyne
- Rerun official site: https://rerun.io/
- Rerun Rust SDK docs: https://rerun.io/docs/getting-started/install-rerun/rust
- Rerun custom visualization docs: https://rerun.io/docs/howto/visualization/extend-ui

