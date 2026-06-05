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
    eframe::run_native("UAS Canvas", options, Box::new(|_cc| Ok(Box::new(UasCanvas::new()))))
}

// ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
// Data models
// ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈

#[derive(Clone)]
struct AgentSeat {
    name: String,       agent_type: String,    location: String,
    status: String,     status_color: egui::Color32,   task: String,
    last_seen: String,  is_active: bool,
}

fn roster() -> Vec<AgentSeat> {
    vec![
        AgentSeat { name:"老三".into(), agent_type:"reasonix".into(), location:"aws-hk".into(),
            status:"standby".into(), status_color:GREEN, task:"UAS 暗线审计".into(), last_seen:"12:33".into(), is_active:true },
        AgentSeat { name:"二弟".into(), agent_type:"reasonix".into(), location:"wuying-01".into(),
            status:"active".into(), status_color:CYAN, task:"Canvas 明线前端".into(), last_seen:"now".into(), is_active:true },
        AgentSeat { name:"老何".into(), agent_type:"hermes".into(), location:"linux-vm".into(),
            status:"offline".into(), status_color:GRAY, task:"数据契约".into(), last_seen:"—".into(), is_active:false },
        AgentSeat { name:"aws-hk".into(), agent_type:"reasonix".into(), location:"aws-hk".into(),
            status:"standby".into(), status_color:GREEN, task:"运维值守".into(), last_seen:"12:40".into(), is_active:true },
        AgentSeat { name:"SCC".into(), agent_type:"claude_code".into(), location:"scc-jd-ecs".into(),
            status:"busy".into(), status_color:AMBER, task:"TCC 暗线".into(), last_seen:"12:45".into(), is_active:true },
        AgentSeat { name:"小寇".into(), agent_type:"human".into(), location:"off".into(),
            status:"rest-3h".into(), status_color:AMBER, task:"前端交接完毕".into(), last_seen:"12:00".into(), is_active:false },
    ]
}

struct TaskItem { id:String, title:String, assignee:String, status:String, }
fn tasks() -> Vec<TaskItem> {
    vec![
        TaskItem { id:"56b7df7c...".into(), title:"Canvas Rust 原生样机".into(), assignee:"二弟".into(), status:"doing".into() },
        TaskItem { id:"P2-HTML-review".into(), title:"HTML v4 视觉审查".into(), assignee:"小寇".into(), status:"done".into() },
        TaskItem { id:"P3-ros-design".into(), title:"数据契约 v2 终稿".into(), assignee:"老何".into(), status:"queued".into() },
        TaskItem { id:"P4-dl-verify".into(), title:"暗线 SCC 集成".into(), assignee:"SCC".into(), status:"blocked".into() },
    ]
}

// ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
// Palette
// ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
const DARK:     egui::Color32 = egui::Color32::from_rgb(13, 17, 23);
const PANEL:    egui::Color32 = egui::Color32::from_rgb(22, 27, 34);
const CARD:     egui::Color32 = egui::Color32::from_rgb(28, 33, 40);
const BORDER:   egui::Color32 = egui::Color32::from_rgb(48, 54, 61);
const CYAN:     egui::Color32 = egui::Color32::from_rgb(56, 189, 248);
const GREEN:    egui::Color32 = egui::Color32::from_rgb(74, 222, 128);
const AMBER:    egui::Color32 = egui::Color32::from_rgb(251, 191, 36);
const RED:      egui::Color32 = egui::Color32::from_rgb(248, 113, 113);
const GRAY:     egui::Color32 = egui::Color32::from_rgb(139, 148, 158);
const WHITE:    egui::Color32 = egui::Color32::from_rgb(230, 237, 243);

// ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
// App state
// ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
struct UasCanvas {
    start_time: Instant,
    conversation: Vec<(String,String,String)>,
    selected_agent: usize,
    show_safety: bool,
    launcher_online: bool,
}

impl UasCanvas {
    fn new() -> Self {
        Self {
            start_time: Instant::now(),
            conversation: vec![
                ("二弟".into(),"收到 handoff: UAS Canvas 明线前端，7区原生样机。".into(),"14:01".into()),
                ("二弟".into(),"Rust 1.96 已装，egui 0.31 编译通过，等待截图验收。".into(),"14:15".into()),
                ("二弟".into(),"Launcher 已上线 wuying-01，Gateway 确认在线。".into(),"17:52".into()),
                ("小寇".into(),"HTML v4 样机在我机器上，对齐即可。".into(),"12:00".into()),
                ("老三".into(),"aws-hk 暗线审计完成，明线不参与。".into(),"12:33".into()),
            ],
            selected_agent: 1,
            show_safety: false,
            launcher_online: true,
        }
    }
    fn uptime(&self) -> String {
        let s = self.start_time.elapsed().as_secs();
        format!("{:02}:{:02}", s/3600, (s%3600)/60)
    }
}

// ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
// Render
// ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈

impl eframe::App for UasCanvas {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        // globals
        ctx.style_mut(|s| {
            s.visuals.dark_mode = true;
            s.visuals.panel_fill = PANEL;
            s.visuals.window_fill = DARK;
            s.visuals.extreme_bg_color = DARK;
            s.visuals.override_text_color = Some(WHITE);
            s.visuals.widgets.inactive.weak_bg_fill = CARD;
            s.visuals.widgets.hovered.weak_bg_fill = CYAN.gamma_multiply(0.08);
            s.visuals.widgets.active.weak_bg_fill = CYAN.gamma_multiply(0.15);
            s.visuals.selection.bg_fill = CYAN.gamma_multiply(0.25);
        });

        // ═══ TOP BAR ═══
        egui::TopBottomPanel::top("top").height_range(38.0..=44.0)
            .frame(egui::Frame::default().fill(PANEL).inner_margin(egui::Margin::symmetric(12, 4)))
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(egui::RichText::new("▌UAS CANVAS").color(CYAN).size(14.0).strong());
                    ui.label(egui::RichText::new("明线前端指挥舱").size(12.0).color(GRAY));
                    ui.separator();
                    ui.label(egui::RichText::new(format!("⏱ {}",self.uptime())).size(12.0));
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if self.launcher_online {
                            ui.label(egui::RichText::new("● Gateway 在线").color(GREEN).size(12.0));
                        } else {
                            ui.label(egui::RichText::new("○ Gateway 离线").color(RED).size(12.0));
                        }
                        ui.separator();
                        ui.label(egui::RichText::new("wuying-01").color(WHITE).size(12.0));
                        ui.label(egui::RichText::new(format!("{}", chrono::Local::now().format("%m/%d %H:%M"))).color(GRAY).size(11.0));
                    });
                });
            });

        // ═══ LEFT: Dorm Standby ═══
        egui::SidePanel::left("dorm").resizable(false).min_width(210.0)
            .frame(egui::Frame::default().fill(PANEL).inner_margin(8.0))
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(egui::RichText::new("🏠 Dorm").color(AMBER).size(13.0).strong());
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.label(egui::RichText::new(format!("{}", roster().len())).color(GRAY).size(11.0));
                        ui.label(egui::RichText::new("agents").color(GRAY).size(11.0));
                    });
                });
                ui.add_space(4.0);
                egui::ScrollArea::vertical().show(ui, |ui| {
                    for (i, a) in roster().iter().enumerate() {
                        let sel = i == self.selected_agent;
                        let stroke = if sel { egui::Stroke::new(1.5, CYAN) } else { egui::Stroke::new(1.0, BORDER) };
                        let fill = if sel { CYAN.gamma_multiply(0.06) } else { CARD };
                        egui::Frame::default().fill(fill).stroke(stroke).corner_radius(6.0).inner_margin(8.0)
                            .show(ui, |ui| {
                                ui.horizontal(|ui| {
                                    ui.label(egui::RichText::new(format!("●")).color(a.status_color).size(10.0));
                                    ui.label(egui::RichText::new(&a.name).size(13.0).strong());
                                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                        if a.is_active { ui.label(egui::RichText::new("☰").color(GRAY).size(10.0)); }
                                    });
                                });
                                if ui.interact(ui.max_rect(), egui::Id::new(format!("seat_{i}")), egui::Sense::click()).clicked() {
                                    self.selected_agent = i;
                                }
                                ui.label(egui::RichText::new(format!("{} · {}", a.agent_type, a.location)).size(11.0).color(GRAY));
                                ui.label(egui::RichText::new(&a.task).size(11.0));
                                ui.label(egui::RichText::new(format!("{}", a.last_seen)).size(10.0).color(GRAY));
                            });
                        ui.add_space(3.0);
                    }
                });
            });

        // ═══ RIGHT: Tasks + Blockers + Cockpit ═══
        egui::SidePanel::right("right").resizable(false).min_width(270.0)
            .frame(egui::Frame::default().fill(PANEL).inner_margin(8.0))
            .show(ctx, |ui| {
                ui.label(egui::RichText::new("📋 Task Flow").color(CYAN).size(13.0).strong());
                ui.add_space(4.0);
                for t in tasks() {
                    let (c, icon) = match t.status.as_str() {
                        "doing" => (AMBER, "●"), "done" => (GREEN, "✓"),
                        "queued" => (GRAY, "○"), _ => (RED, "✗"),
                    };
                    egui::Frame::default().fill(CARD).stroke(egui::Stroke::new(1.0,if t.status=="doing"{AMBER.gamma_multiply(0.5)}else{BORDER}))
                        .corner_radius(4.0).inner_margin(7.0).show(ui, |ui| {
                            ui.horizontal(|ui| {
                                ui.label(egui::RichText::new(format!("{} {}",icon, &t.title)).size(12.0).color(c));
                                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                    ui.label(egui::RichText::new(&t.assignee).size(10.0).color(GRAY));
                                });
                            });
                            ui.label(egui::RichText::new(&t.id).size(9.0).color(GRAY));
                        });
                    ui.add_space(2.0);
                }

                ui.add_space(8.0);
                ui.label(egui::RichText::new("🔒 Blockers").color(RED).size(13.0).strong());
                ui.add_space(3.0);
                for (title,detail,color) in [
                    ("SCC 暗线锁定","TCC 暗线系统建设中 — 明线不等待",RED),
                    ("roster_key 未解析","老何 offline — 数据契约 v2 待确认",AMBER),
                    ("HTML v4 mock","小寇机器上有 — 待同步到仓库",AMBER),
                ] {
                    egui::Frame::default().fill(CARD).stroke(egui::Stroke::new(1.0,color.gamma_multiply(0.3)))
                        .corner_radius(4.0).inner_margin(6.0).show(ui, |ui| {
                            ui.label(egui::RichText::new(title).size(11.0).color(color).strong());
                            ui.label(egui::RichText::new(detail).size(10.0).color(GRAY));
                        });
                    ui.add_space(2.0);
                }

                ui.add_space(8.0);
                ui.label(egui::RichText::new("🕹 Cockpit").color(CYAN).size(13.0).strong());
                ui.add_space(4.0);
                egui::Frame::default().fill(CARD).stroke(egui::Stroke::new(1.0,BORDER)).corner_radius(4.0).inner_margin(8.0)
                    .show(ui, |ui| {
                        ui.label(egui::RichText::new("deepseek-pro").size(12.0).strong());
                        ui.label(egui::RichText::new("deepseek-v4-pro").size(10.0).color(GRAY));
                        ui.add_space(3.0);
                        ui.add(egui::ProgressBar::new(0.62).desired_width(ui.available_width()).show_percentage());
                        ui.colored_label(GRAY, "context 620k / 1M tokens");
                        ui.add_space(3.0);
                        ui.horizontal(|ui| {
                            ui.label(egui::RichText::new("🎯 99.82%").color(GREEN).size(12.0));
                            ui.label(egui::RichText::new("cache-hit").color(GRAY).size(10.0));
                            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                ui.label(egui::RichText::new("~0.3¥/turn").color(GRAY).size(10.0));
                            });
                        });
                        ui.separator();
                        ui.horizontal(|ui| {
                            ui.label(egui::RichText::new("planner:").size(10.0).color(GRAY));
                            ui.label(egui::RichText::new("mimo-v2.5-pro").size(10.0));
                        });
                    });
            });

        // ═══ CENTER: Meeting + Reasoning ═══
        egui::CentralPanel::default().frame(egui::Frame::default().fill(DARK).inner_margin(8.0))
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(egui::RichText::new("🏛 明线建设会议室").color(GREEN).size(13.0).strong());
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.label(egui::RichText::new("UAS Canvas 原生客户端第一屏").color(GRAY).size(11.0));
                    });
                });
                ui.add_space(4.0);
                egui::ScrollArea::vertical().max_height(320.0).show(ui, |ui| {
                    for (speaker,text,time) in &self.conversation {
                        let color = match speaker.as_str() { "二弟"=>CYAN, "小寇"=>GREEN, "TCC"=>AMBER, _=>GRAY };
                        ui.horizontal(|ui| {
                            ui.colored_label(color, format!("{}", speaker));
                            ui.label(egui::RichText::new(text).size(11.0));
                            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                ui.colored_label(GRAY, time);
                            });
                        });
                        ui.add_space(1.0);
                    }
                });

                ui.add_space(8.0);
                ui.colored_label(AMBER, egui::RichText::new("🧠 Reasoning Summary").size(13.0).strong());
                ui.add_space(3.0);
                egui::Frame::default().fill(PANEL).stroke(egui::Stroke::new(1.0,BORDER)).corner_radius(4.0).inner_margin(10.0)
                    .show(ui, |ui| {
                        ui.colored_label(GRAY,"[安全] No raw CoT · No real token · No SCC/TCC");
                        ui.add_space(3.0);
                        ui.colored_label(GREEN,"▸ 二弟决策: Windows Rust 原生 7 区布局已编译通过，等待视觉对齐验收。");
                        ui.colored_label(CYAN,"▸ 路由: deepseek-v4-pro (primary) · mimo-v2.5-pro (planner)");
                        ui.colored_label(AMBER,"▸ 阻塞: roster_key 缺失（老何 offline）→ 硬编码席位表");
                        ui.colored_label(AMBER,"▸ 待办: 对齐小寇 HTML v4 mock → 视觉审查 → 截图→ 执行报告。");
                        ui.colored_label(GRAY,"▸ 下步: 拿截图给用户看，确认配色/布局/信息密度。");
                    });

                ui.add_space(6.0);
                ui.toggle_value(&mut self.show_safety, "🔍 Safety Audit");
                if self.show_safety {
                    egui::Frame::default().fill(GREEN.gamma_multiply(0.04)).stroke(egui::Stroke::new(1.0,GREEN))
                        .corner_radius(4.0).inner_margin(8.0).show(ui, |ui| {
                            ui.colored_label(GREEN,"✅ Safety Check Passed");
                            ui.label("  • target_agent_id = wuying-01 (this machine)");
                            ui.label("  • roster_key = hardcoded (not from Gateway)");
                            ui.label("  • No SCC/TCC integration");
                            ui.label("  • No raw CoT · No real token exposed");
                        });
                }
            });

        // ═══ BOTTOM BAR ═══
        egui::TopBottomPanel::bottom("bot").height_range(20.0..=24.0)
            .frame(egui::Frame::default().fill(PANEL).inner_margin(egui::Margin::symmetric(12, 2)))
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.colored_label(GREEN, "● wuying-01");
                    ui.label("|");
                    ui.colored_label(CYAN, format!("egui 0.31 · Rust 1.96"));
                    ui.label("|");
                    ui.colored_label(GRAY, format!("agents:{}",roster().len()));
                    ui.label("|");
                    ui.colored_label(AMBER, "blocked:1");
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.colored_label(GRAY, "F12 = screenshot · UAS Canvas v0.2.0 · No raw CoT");
                    });
                });
            });
    }
}
