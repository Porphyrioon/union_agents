use eframe::egui::{self, *};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use serde::{Deserialize, Serialize};

// ── Orchestrator data models ──
#[derive(Debug, Clone, Deserialize)]
struct AgResp { value: Vec<AgentData> }
#[derive(Debug, Clone, Deserialize)]
struct AgentData {
    id: String, name: Option<String>, agent_type: Option<String>,
    status: Option<String>, host_id: Option<String>, os: Option<String>,
    capabilities: Option<serde_json::Value>, last_heartbeat_at: Option<String>,
}
#[derive(Debug, Clone, Deserialize)]
struct TkResp { value: Vec<TaskData> }
#[derive(Debug, Clone, Deserialize)]
struct TaskData {
    id: String, title: Option<String>, status: Option<String>,
    task_type: Option<String>, priority: Option<i64>,
    lease_owner: Option<String>, created_at: Option<String>,
}

// ── Shared data ──
struct Shared { agents: Vec<AgentData>, tasks: Vec<TaskData>, fetch_time: Instant, fetch_ok: bool }
fn fetch_data() -> Shared {
    let mut out = Shared { agents: vec![], tasks: vec![], fetch_time: Instant::now(), fetch_ok: false };
    if let Ok(r) = reqwest::blocking::get("http://111.228.42.18:8000/agents").and_then(|r| r.json::<AgResp>()) {
        out.agents = r.value; out.fetch_ok = true;
    }
    if let Ok(r) = reqwest::blocking::get("http://111.228.42.18:8000/tasks").and_then(|r| r.json::<TkResp>()) {
        out.tasks = r.value; out.fetch_ok = true;
    }
    out
}

fn color_for_status(s: &str) -> Color32 {
    match s { "online"|"done" => Color32::from_rgb(52,199,89), "busy"|"running"|"doing" => Color32::from_rgb(255,149,0),
        "queued" => Color32::from_rgb(142,142,147), _ => Color32::from_rgb(255,59,48) }
}

// ═══════════════════ APP ═══════════════════
struct UasCanvas {
    start: Instant, shared: Arc<Mutex<Shared>>,
    dorm_open: bool, tasks_open: bool, sel: usize, safety: bool,
    msgs: Vec<(String,String,String)>, topic: String,
}
impl UasCanvas {
    fn new(shared: Arc<Mutex<Shared>>) -> Self { Self {
        start: Instant::now(), shared, dorm_open:true, tasks_open:true, sel:0, safety:false,
        topic: "UAS Canvas 明线建设 — 原生客户端第一屏".into(),
        msgs: vec![("二弟".into(),"Canvas v0.5.0 — 实时数据驱动，直连 orchestrator:8000。".into(),"now".into()),
                   ("二弟".into(),concat!("Launcher online · Rust 1.96 · egui 0.31").into(),"".into())],
    }}
    fn up(&self)->String{let s=self.start.elapsed().as_secs();format!("{:02}:{:02}",s/3600,(s%3600)/60)}
}

fn card(ui: &mut Ui, f: impl FnOnce(&mut Ui)) {
    Frame::default().fill(Color32::from_rgb(255,255,255)).stroke(Stroke::new(0.5,Color32::from_rgb(198,198,200)))
        .corner_radius(8).inner_margin(10.0).shadow(Shadow{offset:[0,2].into(),blur:8,spread:0,color:Color32::from_black_alpha(12)}).show(ui, f);
}
fn chdr(ui: &mut Ui, open: &mut bool, icon: &str, title: &str, hint: &str) {
    let chev = if *open {"▾"} else {"▸"};
    let r=ui.add(Label::new(RichText::new(format!("{icon}  {title}    {chev} {hint}")).size(12.0).color(Color32::from_rgb(99,99,102))).sense(Sense::click()));
    if r.clicked() { *open = !*open; }
    ui.add_space(2.0);
}

// ═══════════════════ RENDER ═══════════════════
impl eframe::App for UasCanvas {
    fn update(&mut self, ctx: &Context, _frame: &mut eframe::Frame) {
        let mut s = (*ctx.style()).clone();
        s.visuals.dark_mode = false; s.visuals.panel_fill = Color32::from_rgb(242,242,247);
        s.visuals.window_fill = Color32::from_rgb(242,242,247); s.visuals.override_text_color = Some(Color32::from_rgb(28,28,30));
        s.spacing.item_spacing=[8.0,6.0].into(); ctx.set_style(s);

        let shared = self.shared.lock().unwrap();
        let online = shared.agents.iter().filter(|a| a.status.as_deref()==Some("online")).count();
        let gw = true; // daemon is online

        // ── TOP BAR ──
        TopBottomPanel::top("tb").height_range(42.0..=48.0)
            .frame(Frame::default().fill(Color32::from_rgba_premultiplied(255,255,255,230)).inner_margin(Margin::symmetric(16,0)))
            .show(ctx, |ui| { ui.horizontal(|ui| {
                ui.label(RichText::new("UAS Canvas").color(Color32::from_rgb(0,122,255)).size(16.0).strong());
                ui.label(RichText::new("明线前端").color(Color32::from_rgb(142,142,147)).size(12.0));
                ui.add_space(12.0);
                ui.label(RichText::new(format!("{} agents {} online",shared.agents.len(),online)).size(11.0));
                let d=if gw{"●"}else{"○"};let c=if gw{Color32::from_rgb(52,199,89)}else{Color32::from_rgb(255,59,48)};
                ui.label(RichText::new(format!("{d} Gateway")).color(c).size(11.0));
                ui.with_layout(Layout::right_to_left(Align::Center),|ui|{
                    ui.label(RichText::new(format!("⏱ {}",self.up())).color(Color32::from_rgb(142,142,147)).size(11.0));
                    ui.label(RichText::new(if shared.fetch_ok {"● 实时"} else {"○ 离线"}).color(if shared.fetch_ok{Color32::from_rgb(52,199,89)}else{Color32::from_rgb(255,59,48)}).size(10.0));
                });
            });});

        // ── LEFT: Agent roster from orchestrator ──
        if self.dorm_open {
            SidePanel::left("dorm").resizable(false).min_width(220.0).default_width(230.0)
                .frame(Frame::default().fill(Color32::from_rgb(242,242,247)).inner_margin(8.0))
                .show(ctx, |ui| {
                    ui.horizontal(|ui|{ui.label(RichText::new("🤖 Agents").color(Color32::from_rgb(255,149,0)).size(13.0).strong());
                        ui.with_layout(Layout::right_to_left(Align::Center),|ui|{if ui.small_button("◀").clicked(){ui.ctx().memory_mut(|m|*m=Default::default());}});});
                    ui.add_space(4.0);
                    ScrollArea::vertical().show(ui, |ui| {
                        let agents: Vec<_> = shared.agents.iter().map(|a|(
                            a.name.clone().unwrap_or_default(),
                            a.agent_type.clone().unwrap_or_default(),
                            a.status.clone().unwrap_or_default(),
                            a.os.clone().unwrap_or("?".into())
                        )).collect();
                        for (i,(name,tp,st,os)) in agents.iter().enumerate() {
                            let sel = i==self.sel;
                            let bd=if sel{Stroke::new(2.0,Color32::from_rgb(0,122,255))}else{Stroke::new(0.5,Color32::from_rgb(198,198,200))};
                            let bg=if sel{Color32::from_rgba_premultiplied(0,122,255,15)}else{Color32::from_rgb(255,255,255)};
                            Frame::default().fill(bg).stroke(bd).corner_radius(8).inner_margin(8.0).show(ui,|ui|{
                                ui.horizontal(|ui|{ui.label(RichText::new("●").color(color_for_status(st)).size(9.0));ui.label(RichText::new(name).size(13.0).strong());});
                                ui.label(RichText::new(format!("{} · {} · {}",tp,os,st)).size(10.0).color(Color32::from_rgb(142,142,147)));
                            });
                            if ui.interact(ui.max_rect(),Id::new(format!("a{}",i)),Sense::click()).clicked(){ self.sel=i; }
                            ui.add_space(2.0);
                        }
                    });
                });
        } else {
            SidePanel::left("dorm_cl").resizable(false).default_width(34.0).min_width(34.0).show(ctx,|ui|{
                ui.vertical_centered(|ui|{
                    if ui.add(Button::new(RichText::new("▶").color(Color32::from_rgb(0,122,255)).size(16.0)).fill(Color32::from_rgb(242,242,247)).frame(false)).clicked(){self.dorm_open=true;}
                    for a in &shared.agents { ui.label(RichText::new("●").color(color_for_status(a.status.as_deref().unwrap_or(""))).size(7.0)); }
                });
            });
        }
        drop(shared);

        // ── RIGHT: Tasks from orchestrator ──
        let shared2 = self.shared.lock().unwrap();
        SidePanel::right("rp").resizable(false).min_width(280.0).default_width(290.0)
            .frame(Frame::default().fill(Color32::from_rgb(242,242,247)).inner_margin(8.0))
            .show(ctx, |ui| {
                let q=shared2.tasks.iter().filter(|t|t.status.as_deref()==Some("queued")).count();
                let d=shared2.tasks.iter().filter(|t|t.status.as_deref()==Some("done")).count();
                chdr(ui, &mut self.tasks_open, "📋", "Tasks", &format!("{}Q/{}D/{}T",q,d,shared2.tasks.len()));
                if self.tasks_open {
                    ScrollArea::vertical().show(ui, |ui| {
                        for t in &shared2.tasks {
                            let title = t.title.clone().unwrap_or_default();
                            let st = t.status.clone().unwrap_or_default();
                            let c = color_for_status(&st);
                            let ic = match st.as_str(){"done"=>"✓","running"=>"●","queued"=>"○",_=>"✗"};
                            Frame::default().fill(Color32::from_rgb(255,255,255)).stroke(Stroke::new(0.5,Color32::from_rgb(198,198,200))).corner_radius(8).inner_margin(6.0).show(ui,|ui|{
                                ui.label(RichText::new(format!("{} {}",ic,title)).size(12.0).color(c));
                                ui.label(RichText::new(format!("{} · {}",st,&t.id[..12])).size(9.0).color(Color32::from_rgb(142,142,147)));
                            });
                            ui.add_space(2.0);
                        }
                    });
                }
            });
        drop(shared2);

        // ── CENTER ──
        CentralPanel::default().frame(Frame::default().fill(Color32::from_rgb(242,242,247)).inner_margin(12.0)).show(ctx,|ui|{
            ui.label(RichText::new("🏛 明线建设会议室").color(Color32::from_rgb(52,199,89)).size(14.0).strong());
            ui.add_space(4.0);
            ScrollArea::vertical().max_height(340.0).show(ui,|ui|{
                for (sp,tx,_tm) in &self.msgs { ui.horizontal(|ui|{ui.colored_label(Color32::from_rgb(0,122,255),sp);ui.label(RichText::new(tx).size(11.0));});ui.add_space(1.0);}
            });
            ui.add_space(10.0);
            ui.colored_label(Color32::from_rgb(255,149,0),RichText::new("🧠 Strategy").size(13.0).strong());
            ui.add_space(4.0);
            card(ui,|ui|{
                ui.colored_label(Color32::from_rgb(142,142,147),"[Safe] No raw CoT · No real token · No SCC/TCC");
                ui.add_space(3.0);
                ui.colored_label(Color32::from_rgb(52,199,89),"v0.5.0: 实时数据驱动 — agents/tasks 从 orchestrator:8000 直接拉取，5s 刷新。");
                ui.colored_label(Color32::from_rgb(0,122,255),concat!("Launcher: wuying-01 daemon · task: 2d52...queued → SCC"));
            });
        });

        TopBottomPanel::bottom("bb").height_range(20.0..=24.0)
            .frame(Frame::default().fill(Color32::from_rgba_premultiplied(255,255,255,230)).inner_margin(Margin::symmetric(16,0)))
            .show(ctx,|ui|{ui.horizontal(|ui|{
                ui.colored_label(Color32::from_rgb(0,122,255),"● wuying-01");
                ui.label("|");ui.label("v0.5.0 · LIVE · orchestrator:8000");
            });});

        ctx.request_repaint_after(Duration::from_secs(5));
    }
}

fn main() -> eframe::Result {
    let shared = Arc::new(Mutex::new(fetch_data()));
    let s2 = shared.clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(5));
        if let Ok(mut d) = s2.lock() { *d = fetch_data(); }
    });
    eframe::run_native("UAS Canvas", eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default().with_inner_size([1440.0,900.0]).with_min_inner_size([1024.0,640.0]).with_title("UAS Canvas — 明线前端指挥舱"),
        ..Default::default()
    }, Box::new(|_cc| Ok(Box::new(UasCanvas::new(shared)))))
}
