use eframe::egui::{self, *};
use std::time::Instant;

fn main() -> eframe::Result {
    let opts = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([1440.0, 900.0])
            .with_min_inner_size([1024.0, 640.0])
            .with_title("UAS Canvas — 明线前端指挥舱"),
        ..Default::default()
    };
    eframe::run_native("UAS Canvas", opts, Box::new(|cc| {
        if let Ok(data) = std::fs::read("C:/Windows/Fonts/segoeui.ttf") {
            let mut fonts = FontDefinitions::default();
            fonts.font_data.insert("SegoeUI".into(), FontData::from_owned(data).into());
            fonts.families.get_mut(&FontFamily::Proportional).unwrap().insert(0, "SegoeUI".into());
            cc.egui_ctx.set_fonts(fonts);
        }
        Ok(Box::new(UasCanvas::default()))
    }))
}

// ═══════════════════ iOS PALETTE ═══════════════════
const BG:   Color32 = Color32::from_rgb(242,242,247);
const BG2:  Color32 = Color32::from_rgb(255,255,255);
const BLUE: Color32 = Color32::from_rgb(0,122,255);
const GRN:  Color32 = Color32::from_rgb(52,199,89);
const AMB:  Color32 = Color32::from_rgb(255,149,0);
const RD:   Color32 = Color32::from_rgb(255,59,48);
const GRY:  Color32 = Color32::from_rgb(142,142,147);
const GRY2: Color32 = Color32::from_rgb(99,99,102);
const TXT:  Color32 = Color32::from_rgb(28,28,30);
const SEP:  Color32 = Color32::from_rgb(198,198,200);

// ═══════════════════ DATA ═══════════════════
#[derive(Clone)] struct Ag {
    name: &'static str, tp: &'static str, loc: &'static str,
    dot: Color32, task: &'static str, seen: &'static str, act: bool,
}
fn roster() -> Vec<Ag> { vec![
    Ag{name:"老三",tp:"reasonix",loc:"aws-hk",dot:GRN,task:"UAS 暗线审计",seen:"12:33",act:true},
    Ag{name:"二弟",tp:"reasonix",loc:"wuying-01",dot:BLUE,task:"Canvas 明线前端",seen:"now",act:true},
    Ag{name:"老何",tp:"hermes",loc:"linux-vm",dot:GRY,task:"数据契约",seen:"—",act:false},
    Ag{name:"aws-hk",tp:"reasonix",loc:"aws-hk",dot:GRN,task:"运维值守",seen:"12:40",act:true},
    Ag{name:"SCC",tp:"claude_code",loc:"scc-jd-ecs",dot:AMB,task:"TCC 暗线",seen:"12:45",act:true},
    Ag{name:"小寇",tp:"human",loc:"off",dot:AMB,task:"前端交接完毕",seen:"12:00",act:false},
]}

struct Tk { id: &'static str, title: &'static str, who: &'static str, st: &'static str }
fn tasks() -> Vec<Tk> { vec![
    Tk{id:"56b7df7c...",title:"Canvas Rust 原生样机",who:"二弟",st:"doing"},
    Tk{id:"P2-HTML-review",title:"HTML v4 视觉审查",who:"小寇",st:"done"},
    Tk{id:"P3-ros-design",title:"数据契约 v2 终稿",who:"老何",st:"queued"},
    Tk{id:"P4-dl-verify",title:"暗线 SCC 集成",who:"SCC",st:"blocked"},
]}

static BLK: &[(&str,&str,Color32)] = &[
    ("SCC 暗线锁定","TCC 暗线系统建设中 — 明线不等待",RD),
    ("roster_key 未解析","老何 offline — 数据契约 v2 待确认",AMB),
    ("HTML v4 mock","小寇机器上有 — 待同步到仓库",AMB),
];

// ═══════════════════ APP ═══════════════════
struct UasCanvas {
    start: Instant,
    dorm_open: bool, tasks_open: bool, blockers_open: bool, cockpit_open: bool,
    sel: usize, safety: bool, gw: bool,
    msgs: Vec<(String,String,String)>,
    topic: String,
}
impl Default for UasCanvas { fn default() -> Self { Self {
    start: Instant::now(), dorm_open:true, tasks_open:true, blockers_open:true, cockpit_open:true,
    sel:1, safety:false, gw:true,
    topic: "UAS Canvas 明线建设 — 原生客户端第一屏".into(),
    msgs: vec![
        ("二弟".into(),"收到 handoff: UAS Canvas 明线前端，7区原生样机。".into(),"14:01".into()),
        ("二弟".into(),"v0.3.0: 折叠面板 + iOS 风格主题已集成。".into(),"18:30".into()),
        ("二弟".into(),"Launcher wuying-01 在线，Gateway 确认连通。".into(),"17:52".into()),
        ("小寇".into(),"HTML v4 样机在我机器，对齐即可。".into(),"12:00".into()),
        ("老三".into(),"aws-hk 暗线审计完成 — 明线不参与。".into(),"12:33".into()),
    ],
}}}

impl UasCanvas { fn up(&self) -> String { let s=self.start.elapsed().as_secs(); format!("{:02}:{:02}",s/3600,(s%3600)/60) } }

// ═══════════════════ COLLAPSE HEADER ═══════════════════
fn chdr(ui: &mut Ui, open: &mut bool, icon: &str, title: &str, hint: &str) {
    let chev = if *open {"▾"} else {"▸"};
    let txt = format!("{icon}  {title}    {chev} {hint}");
    let r = ui.add(Label::new(RichText::new(txt).size(12.0).color(GRY2)).sense(Sense::click()));
    if r.clicked() { *open = !*open; }
    ui.add_space(2.0);
}

fn card(ui: &mut Ui, f: impl FnOnce(&mut Ui)) {
    Frame::default().fill(BG2).stroke(Stroke::new(0.5,SEP)).corner_radius(8).inner_margin(10.0).shadow(Shadow{offset:[0,2].into(),blur:8,spread:0,color:Color32::from_black_alpha(12)}).show(ui, f);
}

// ═══════════════════ RENDER ═══════════════════
impl eframe::App for UasCanvas {
    fn update(&mut self, ctx: &Context, _frame: &mut eframe::Frame) {
        // apply iOS-like visuals
        let mut s = (*ctx.style()).clone();
        s.visuals.dark_mode = false;
        s.visuals.panel_fill = BG;
        s.visuals.window_fill = BG;
        s.visuals.override_text_color = Some(TXT);
        s.visuals.widgets.inactive.bg_fill = BG2;
        s.visuals.widgets.hovered.bg_fill = Color32::from_rgba_premultiplied(0,122,255,20);
        s.visuals.selection.bg_fill = Color32::from_rgba_premultiplied(0,122,255,30);
        s.spacing.item_spacing = [8.0, 6.0].into();
        ctx.set_style(s);

        // ── TOP BAR ──
        TopBottomPanel::top("tb").height_range(42.0..=48.0)
            .frame(Frame::default().fill(Color32::from_rgba_premultiplied(255,255,255,230)).inner_margin(Margin::symmetric(16,0)))
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(RichText::new("UAS Canvas").color(BLUE).size(16.0).strong());
                    ui.label(RichText::new("明线前端").color(GRY).size(12.0));
                    ui.add_space(12.0);
                    let d = if self.gw { "●" } else {"○"}; let c = if self.gw {GRN} else {RD};
                    ui.label(RichText::new(format!("{d} Gateway")).color(c).size(11.0));
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        ui.label(RichText::new(format!("⏱ {}",self.up())).color(GRY).size(11.0));
                        ui.label(RichText::new("wuying-01").color(TXT).size(11.0));
                        ui.label(RichText::new(chrono::Local::now().format("%m/%d %H:%M").to_string()).color(GRY).size(10.0));
                    });
                });
            });

        // ── LEFT DORM ──
        if self.dorm_open {
            SidePanel::left("dorm").resizable(false).min_width(200.0).default_width(210.0)
                .frame(Frame::default().fill(BG).inner_margin(8.0))
                .show(ctx, |ui| {
                    ui.horizontal(|ui| {
                        ui.label(RichText::new("🏠 Dorm").color(AMB).size(13.0).strong());
                        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                            if ui.small_button("◀").clicked() { self.dorm_open = false; }
                        });
                    });
                    ui.add_space(4.0);
                    ScrollArea::vertical().show(ui, |ui| {
                        for (i,a) in roster().iter().enumerate() {
                            let sel = i == self.sel;
                            let bd = if sel {Stroke::new(2.0,BLUE)} else {Stroke::new(0.5,SEP)};
                            let bg = if sel {Color32::from_rgba_premultiplied(0,122,255,15)} else {BG2};
                            Frame::default().fill(bg).stroke(bd).corner_radius(8).inner_margin(8.0).show(ui, |ui| {
                                ui.horizontal(|ui| {
                                    ui.label(RichText::new("●").color(a.dot).size(9.0));
                                    ui.label(RichText::new(a.name).size(13.0).strong());
                                    if a.act { ui.with_layout(Layout::right_to_left(Align::Center),|ui|{ui.label(RichText::new("☰").color(GRY).size(9.0));}); }
                                });
                                let r = ui.interact(ui.max_rect(), Id::new(format!("s{}",i)), Sense::click());
                                if r.clicked() { self.sel = i; }
                                ui.label(RichText::new(format!("{} · {}",a.tp,a.loc)).size(10.0).color(GRY));
                                ui.label(RichText::new(a.task).size(11.0));
                                ui.label(RichText::new(a.seen).size(9.0).color(GRY));
                            });
                            ui.add_space(2.0);
                        }
                    });
                });
        } else {
            SidePanel::left("dorm_closed").resizable(false).default_width(34.0).min_width(34.0).show(ctx, |ui| {
                ui.vertical_centered(|ui| {
                    if ui.add(Button::new(RichText::new("▶").color(BLUE).size(16.0)).fill(BG).frame(false)).clicked() { self.dorm_open = true; }
                    for a in roster() { ui.label(RichText::new("●").color(a.dot).size(7.0)); }
                });
            });
        }

        // ── RIGHT ──
        SidePanel::right("rp").resizable(false).min_width(260.0).default_width(270.0)
            .frame(Frame::default().fill(BG).inner_margin(8.0))
            .show(ctx, |ui| {
                chdr(ui, &mut self.tasks_open, "📋", "Task Flow", &format!("{} items",tasks().len()));
                if self.tasks_open {
                    for t in tasks() {
                        let (c,ic) = match t.st {"doing"=>(AMB,"●"),"done"=>(GRN,"✓"),"queued"=>(GRY,"○"),_=>(RD,"✗")};
                        Frame::default().fill(BG2).stroke(Stroke::new(0.5,SEP)).corner_radius(8).inner_margin(8.0).show(ui, |ui| {
                            ui.horizontal(|ui| { ui.label(RichText::new(format!("{} {}",ic,t.title)).size(12.0).color(c));
                                ui.with_layout(Layout::right_to_left(Align::Center),|ui|{ui.label(RichText::new(t.who).size(10.0).color(GRY));}); });
                            ui.label(RichText::new(t.id).size(9.0).color(GRY));
                        });
                        ui.add_space(2.0);
                    }
                }
                ui.add_space(4.0);
                let n = BLK.len();
                chdr(ui, &mut self.blockers_open, "🔒", "Blockers", &format!("{} items",n));
                if self.blockers_open {
                    for &(t,d,c) in BLK.iter() {
                        Frame::default().fill(BG2).stroke(Stroke::new(0.5,SEP)).corner_radius(8).inner_margin(7.0).show(ui, |ui| {
                            ui.label(RichText::new(t).size(11.0).color(c).strong());
                            ui.label(RichText::new(d).size(10.0).color(GRY));
                        });
                        ui.add_space(2.0);
                    }
                }
                ui.add_space(4.0);
                chdr(ui, &mut self.cockpit_open, "🕹", "Cockpit", "ds-v4-pro");
                if self.cockpit_open {
                    card(ui, |ui| {
                        ui.label(RichText::new("deepseek-pro").size(13.0).strong());
                        ui.label(RichText::new("deepseek-v4-pro").size(10.0).color(GRY));
                        ui.add_space(4.0);
                        ui.add(ProgressBar::new(0.62).desired_width(ui.available_width()).show_percentage());
                        ui.colored_label(GRY,"context 620k / 1M tokens");
                        ui.add_space(4.0);
                        ui.horizontal(|ui| {
                            ui.label(RichText::new("🎯 99.82%").color(GRN).size(12.0));
                            ui.label(RichText::new("cache-hit").color(GRY).size(10.0));
                            ui.with_layout(Layout::right_to_left(Align::Center),|ui|{ui.label(RichText::new("~0.3¥/turn").color(GRY).size(10.0));});
                        });
                        ui.separator();
                        ui.horizontal(|ui|{ui.label(RichText::new("planner:").size(10.0).color(GRY));ui.label(RichText::new("mimo-v2.5-pro").size(10.0));});
                    });
                }
            });

        // ── CENTER ──
        CentralPanel::default().frame(Frame::default().fill(BG).inner_margin(12.0)).show(ctx, |ui| {
            ui.horizontal(|ui| { ui.label(RichText::new("🏛 明线建设会议室").color(GRN).size(14.0).strong());
                ui.with_layout(Layout::right_to_left(Align::Center),|ui|{ui.label(RichText::new(&self.topic).color(GRY).size(11.0));}); });
            ui.add_space(6.0);
            ScrollArea::vertical().max_height(340.0).show(ui, |ui| {
                for (sp,tx,tm) in &self.msgs {
                    let co = match sp.as_str() {"二弟"=>BLUE,"小寇"=>GRN,"TCC"=>AMB,_=>GRY};
                    ui.horizontal(|ui|{ ui.colored_label(co,sp.as_str()); ui.label(RichText::new(tx).size(11.0));
                        ui.with_layout(Layout::right_to_left(Align::Center),|ui|{ui.colored_label(GRY,tm);}); });
                    ui.add_space(1.0);
                }
            });
            ui.add_space(10.0);
            ui.colored_label(AMB, RichText::new("🧠 Reasoning Summary").size(13.0).strong());
            ui.add_space(4.0);
            card(ui, |ui| {
                ui.colored_label(GRY,"[安全] No raw CoT · No real token · No SCC/TCC");
                ui.add_space(4.0);
                ui.colored_label(GRN,"▸ 二弟决策: v0.3.0 — iOS 主题 + 折叠面板 + agent 工作区最大化。");
                ui.colored_label(BLUE,"▸ 路由: deepseek-v4-pro (primary) · mimo-v2.5-pro (planner)");
                ui.colored_label(AMB,"▸ 阻塞: roster_key 缺失（老何 offline）→ 硬编码席位表");
                ui.colored_label(AMB,"▸ 待办: 展示截图 → 确认 iOS 风格 + 折叠逻辑 → 视觉验收。");
                ui.colored_label(GRY,"▸ 下步: 拿截图给用户确认审美方向。");
            });
            ui.add_space(6.0);
            ui.toggle_value(&mut self.safety, "🔍 Safety Audit");
            if self.safety {
                Frame::default().fill(Color32::from_rgba_premultiplied(52,199,89,10)).stroke(Stroke::new(1.0,GRN))
                    .corner_radius(8).inner_margin(8.0).show(ui, |ui| {
                        ui.colored_label(GRN,"✅ Safety Check");
                        ui.label("  • target_agent_id = wuying-01");
                        ui.label("  • No SCC/TCC · No raw CoT · No real token");
                    });
            }
        });

        // ── BOTTOM ──
        TopBottomPanel::bottom("bb").height_range(24.0..=28.0)
            .frame(Frame::default().fill(Color32::from_rgba_premultiplied(255,255,255,230)).inner_margin(Margin::symmetric(16,0)))
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.colored_label(BLUE, "● wuying-01");
                    ui.label("|");
                    ui.colored_label(GRY, "egui 0.31 · Rust 1.96");
                    ui.label("|");
                    ui.colored_label(GRY, format!("{} agents",roster().len()));
                    ui.label("|");
                    ui.colored_label(AMB, "1 blocked");
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        ui.colored_label(GRY, "v0.3.0 · 明线 · No raw CoT");
                    });
                });
            });
    }
}
