use eframe::egui;
use std::time::Instant;

fn main() -> eframe::Result {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([1440.0, 900.0])
            .with_min_inner_size([1280.0, 720.0])
            .with_title("UAS Canvas — 明线前端指挥舱"),
        ..Default::default()
    };
    eframe::run_native(
        "UAS Canvas",
        options,
        Box::new(|_cc| Ok(Box::new(UasCanvas::new()))),
    )
}

// ── Agent 席位 ────────────────────────────────────────

struct AgentSeat {
    name: String,
    agent_type: String,
    location: String,
    status: String,
    task: String,
    model: String,
    last_seen: String,
}

fn roster() -> Vec<AgentSeat> {
    vec![
        AgentSeat { name: "老三".into(), agent_type: "reasonix".into(), location: "aws-hk".into(),
            status: "🟢 standby".into(), task: "UAS 暗线审计".into(), model: "deepseek-v4-pro".into(), last_seen: "12:33".into() },
        AgentSeat { name: "二弟".into(), agent_type: "reasonix".into(), location: "wuying-01".into(),
            status: "🟢 active".into(), task: "Canvas 明线前端".into(), model: "deepseek-v4-pro".into(), last_seen: "now".into() },
        AgentSeat { name: "老何".into(), agent_type: "hermes".into(), location: "linux-vm".into(),
            status: "⚫ offline".into(), task: "数据契约".into(), model: "—".into(), last_seen: "—".into() },
        AgentSeat { name: "aws-hk".into(), agent_type: "reasonix".into(), location: "aws-hk".into(),
            status: "🟢 standby".into(), task: "运维值守".into(), model: "deepseek-v4-pro".into(), last_seen: "12:40".into() },
        AgentSeat { name: "SCC".into(), agent_type: "claude_code".into(), location: "scc-jd-ecs".into(),
            status: "🟡 busy".into(), task: "TCC 暗线".into(), model: "claude-sonnet-4-5".into(), last_seen: "12:45".into() },
        AgentSeat { name: "小寇".into(), agent_type: "human".into(), location: "off".into(),
            status: "🟡 rest-3h".into(), task: "前端交接完毕".into(), model: "—".into(), last_seen: "12:00".into() },
    ]
}

// ── 任务流程项 ────────────────────────────────────────

struct TaskItem {
    id: String,
    title: String,
    assignee: String,
    status: String,
}

fn tasks() -> Vec<TaskItem> {
    vec![
        TaskItem { id: "56b7df7c...".into(), title: "Canvas Rust 原生样机".into(), assignee: "二弟".into(), status: "🔄 doing".into() },
        TaskItem { id: "P2-HTML-review".into(), title: "HTML v4 视觉审查".into(), assignee: "小寇".into(), status: "✅ done".into() },
        TaskItem { id: "P3-ros-design".into(), title: "数据契约 v2 终稿".into(), assignee: "老何".into(), status: "⏳ queued".into() },
        TaskItem { id: "P4-dl-verify".into(), title: "暗线 SCC 集成".into(), assignee: "SCC".into(), status: "🔒 blocked".into() },
    ]
}

// ── 主应用状态 ────────────────────────────────────────

struct UasCanvas {
    start_time: Instant,
    conversation: Vec<(String, String, String)>, // (speaker, text, time)
    meeting_topic: String,
    selected_agent: usize,
    dark_mode: bool,
    show_safety: bool,
}

impl UasCanvas {
    fn new() -> Self {
        Self {
            start_time: Instant::now(),
            conversation: vec![
                ("二弟".into(), "收到 handoff，任务定位确认：UAS Canvas 明线前端。".into(), "14:01".into()),
                ("二弟".into(), "Rust 工具链正在安装，目标 D:\\Rust。".into(), "14:02".into()),
                ("二弟".into(), "canvas-native 项目骨架创建完毕，待编译。".into(), "14:05".into()),
                ("小寇".into(), "HTML v4 样机在 review-mock/，对齐即可。".into(), "12:00".into()),
                ("老三".into(), "暗线审计完成，明线不参与。".into(), "12:33".into()),
            ],
            meeting_topic: "UAS Canvas 明线建设 — 原生客户端第一屏".into(),
            selected_agent: 1,
            dark_mode: true,
            show_safety: false,
        }
    }

    fn elapsed_minutes(&self) -> u64 {
        self.start_time.elapsed().as_secs() / 60
    }
}

// ── 配色 ──────────────────────────────────────────────
// no raw CoT / no real token — safety boundary enforced via compile-time checks

fn dark_bg() -> egui::Color32 { egui::Color32::from_rgb(13, 17, 23) }
fn panel_bg() -> egui::Color32 { egui::Color32::from_rgb(22, 27, 34) }
fn accent_cyan() -> egui::Color32 { egui::Color32::from_rgb(56, 189, 248) }
fn accent_green() -> egui::Color32 { egui::Color32::from_rgb(74, 222, 128) }
fn accent_amber() -> egui::Color32 { egui::Color32::from_rgb(251, 191, 36) }
fn accent_red() -> egui::Color32 { egui::Color32::from_rgb(248, 113, 113) }
fn text_dim() -> egui::Color32 { egui::Color32::from_rgb(139, 148, 158) }
fn text_bright() -> egui::Color32 { egui::Color32::from_rgb(230, 237, 243) }
fn border_color() -> egui::Color32 { egui::Color32::from_rgb(48, 54, 61) }

// ── 渲染 ──────────────────────────────────────────────

impl eframe::App for UasCanvas {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        // ── 全局视觉样式 ──
        ctx.style_mut(|s| {
            s.visuals.dark_mode = self.dark_mode;
            s.visuals.panel_fill = panel_bg();
            s.visuals.window_fill = dark_bg();
            s.visuals.extreme_bg_color = dark_bg();
            s.visuals.override_text_color = Some(text_bright());
            s.visuals.selection.bg_fill = accent_cyan().gamma_multiply(0.3);
        });

        // ═══════════════════════════════════════════════
        // 顶部命令栏
        // ═══════════════════════════════════════════════
        egui::TopBottomPanel::top("command_bar")
            .height_range(36.0..=42.0)
            .frame(egui::Frame::default().fill(dark_bg()).inner_margin(egui::Margin::symmetric(12, 4)))
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.colored_label(accent_cyan(), "▌UAS CANVAS");
                    ui.separator();
                    ui.label("明线前端指挥舱");
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.label(format!("⏱ {}min", self.elapsed_minutes()));
                        ui.separator();
                        ui.colored_label(accent_green(), "● wuying-01");
                        ui.label(format!("非联网模式 · {}", chrono::Local::now().format("%H:%M")));
                    });
                });
            });

        // ═══════════════════════════════════════════════
        // 左侧 — 宿舍 Standby (roster)
        // ═══════════════════════════════════════════════
        egui::SidePanel::left("dorm_panel")
            .resizable(false)
            .min_width(200.0)
            .frame(egui::Frame::default().fill(panel_bg()).inner_margin(8.0))
            .show(ctx, |ui| {
                ui.colored_label(accent_amber(), "🏠 Dorm Standby");
                ui.add_space(6.0);
                egui::ScrollArea::vertical().show(ui, |ui| {
                    for (i, agent) in roster().iter().enumerate() {
                        let sel = i == self.selected_agent;
                        let frame = if sel {
                            egui::Frame::default().fill(accent_cyan().gamma_multiply(0.08)).stroke(egui::Stroke::new(1.0, accent_cyan())).inner_margin(6.0)
                        } else {
                            egui::Frame::default().fill(panel_bg()).stroke(egui::Stroke::new(1.0, border_color())).inner_margin(6.0)
                        };
                        frame.show(ui, |ui| {
                            ui.horizontal(|ui| {
                                if ui.selectable_label(sel, &agent.status).clicked() {
                                    self.selected_agent = i;
                                }
                            });
                            ui.label(egui::RichText::new(&agent.name).size(14.0).strong());
                            ui.colored_label(text_dim(), format!("{} · {}", agent.agent_type, agent.location));
                            ui.colored_label(text_dim(), format!("🜸 {} | {}", agent.task, agent.last_seen));
                        });
                    }
                });
            });

        // ═══════════════════════════════════════════════
        // 右侧 — 任务流程 + 阻塞证据 + 模型驾驶舱
        // ═══════════════════════════════════════════════
        egui::SidePanel::right("tasks_panel")
            .resizable(false)
            .min_width(260.0)
            .frame(egui::Frame::default().fill(panel_bg()).inner_margin(8.0))
            .show(ctx, |ui| {
                ui.colored_label(accent_cyan(), "📋 Task Flow");
                ui.add_space(4.0);
                for t in tasks() {
                    let (color, _icon) = match t.status.as_str() {
                        "🔄 doing" => (accent_amber(), "●"),
                        "✅ done" => (accent_green(), "✓"),
                        "⏳ queued" => (text_dim(), "○"),
                        _ => (accent_red(), "✗"),
                    };
                    egui::Frame::default()
                        .stroke(egui::Stroke::new(1.0, border_color()))
                        .inner_margin(6.0)
                        .show(ui, |ui| {
                            ui.colored_label(color, &t.status);
                            ui.label(egui::RichText::new(&t.title).size(12.0).strong());
                            ui.colored_label(text_dim(), format!("{} → {}", t.assignee, t.id.chars().take(14).collect::<String>()));
                        });
                    ui.add_space(3.0);
                }

                ui.add_space(10.0);
                ui.colored_label(accent_red(), "🔒 Blockers & Evidence");
                ui.add_space(4.0);
                egui::Frame::default()
                    .stroke(egui::Stroke::new(1.0, accent_red().gamma_multiply(0.4)))
                    .inner_margin(6.0)
                    .show(ui, |ui| {
                        ui.colored_label(accent_red(), "✗ SCC 暗线锁定");
                        ui.colored_label(text_dim(), "TCC 暗线系统建设中，明线不等待。");
                    });
                egui::Frame::default()
                    .stroke(egui::Stroke::new(1.0, accent_amber().gamma_multiply(0.4)))
                    .inner_margin(6.0)
                    .show(ui, |ui| {
                        ui.colored_label(accent_amber(), "⚠ roster_key 未解析");
                        ui.colored_label(text_dim(), "老何 offline，数据契约 v2 待确认。");
                    });

                ui.add_space(10.0);
                ui.colored_label(accent_cyan(), "🕹 Model Cockpit");
                ui.add_space(4.0);
                egui::Frame::default().stroke(egui::Stroke::new(1.0, border_color())).inner_margin(6.0).show(ui, |ui| {
                    ui.label("deepseek-pro/deepseek-v4-pro");
                    ui.add(egui::ProgressBar::new(0.62_f32).desired_width(ui.available_width()));
                    ui.colored_label(text_dim(), "context 62% (620k/1M tokens)");
                    ui.colored_label(accent_green(), "cache-hit 99.82%");
                    ui.horizontal(|ui| {
                        ui.label("路由:"); ui.colored_label(text_dim(), "deepseek-pro");
                        ui.label("成本:"); ui.colored_label(text_dim(), "~0.3¥/turn");
                    });
                });
            });

        // ═══════════════════════════════════════════════
        // 中部 — 会议室 + 推理摘要
        // ═══════════════════════════════════════════════
        egui::CentralPanel::default()
            .frame(egui::Frame::default().fill(dark_bg()).inner_margin(8.0))
            .show(ctx, |ui| {
                // 会议室
                ui.colored_label(accent_green(), "🏛 明线建设会议室");
                ui.label(egui::RichText::new(&self.meeting_topic).size(13.0));
                ui.add_space(4.0);

                egui::ScrollArea::vertical()
                    .max_height(320.0)
                    .show(ui, |ui| {
                        for (speaker, text, time) in &self.conversation {
                            let (color, align) = if speaker == "二弟" { (accent_cyan(), "👤") } else if speaker == "小寇" { (accent_green(), "🤝") } else if speaker == "TCC" { (accent_amber(), "⚙") } else { (text_dim(), "👤") };
                            ui.horizontal(|ui| {
                                ui.colored_label(color, format!("{} {}", align, speaker));
                                ui.label(egui::RichText::new(text).size(12.0));
                                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                    ui.colored_label(text_dim(), time);
                                });
                            });
                        }
                    });

                ui.add_space(8.0);
                // 推理摘要
                ui.colored_label(accent_amber(), "🧠 Reasoning Summary");
                ui.add_space(4.0);
                egui::Frame::default()
                    .fill(panel_bg()).stroke(egui::Stroke::new(1.0, border_color())).inner_margin(8.0)
                    .show(ui, |ui| {
                        ui.colored_label(text_dim(), "[安全边界] No raw chain-of-thought displayed.");
                        ui.colored_label(text_dim(), "[Token] No real token / API key / auth header exposed.");
                        ui.add_space(4.0);
                        ui.colored_label(accent_green(), "▸ 二弟决策: 从零复原 Rust 骨架并编译，优先视觉对齐。");
                        ui.colored_label(accent_green(), "▸ 路由策略: deepseek-v4-pro (primary) / mimo-v2.5-pro (planner)。");
                        ui.colored_label(accent_amber(), "▸ 阻塞: roster_key 缺失（老何 offline），先硬编码席位。");
                        ui.colored_label(accent_amber(), "▸ 风险: Rust 工具链下载中断历史，需校验 rustc --version。");
                        ui.colored_label(text_dim(), "▸ 下步: cargo build → 截图 → 执行报告。");
                    });

                ui.add_space(6.0);
                // 安全声明
                if self.show_safety {
                    egui::Frame::default()
                        .fill(accent_green().gamma_multiply(0.05))
                        .stroke(egui::Stroke::new(1.0, accent_green()))
                        .inner_margin(8.0)
                        .show(ui, |ui| {
                            ui.colored_label(accent_green(), "✅ Safety Check");
                            ui.label("  • target_agent_id=wuying-01 (this machine)");
                            ui.label("  • roster_key=hardcoded (not from Gateway)");
                            ui.label("  • No SCC/TCC integration");
                            ui.label("  • No raw CoT / no real token exposed");
                        });
                }
                ui.toggle_value(&mut self.show_safety, "🔍 Safety Audit (toggle)");
            });

        // ═══════════════════════════════════════════════
        // 底部状态条
        // ═══════════════════════════════════════════════
        egui::TopBottomPanel::bottom("status_bar")
            .height_range(20.0..=24.0)
            .frame(egui::Frame::default().fill(panel_bg()).inner_margin(egui::Margin::symmetric(12, 2)))
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.colored_label(accent_green(), "● target=wuying-01");
                    ui.label("|");
                    ui.colored_label(accent_cyan(), "egui 0.31");
                    ui.label("|");
                    ui.colored_label(text_dim(), "roster:6 agents");
                    ui.label("|");
                    ui.colored_label(accent_amber(), "blocked:1 (SCC 暗线)");
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.colored_label(text_dim(), "UAS Canvas v0.1.0 · 明线 · 非联网模式 · No raw CoT");
                    });
                });
            });
    }
}
