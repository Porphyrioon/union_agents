use eframe::egui::{self, *};
use std::env;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use serde::Deserialize;

const DEFAULT_ORCHESTRATOR_URL: &str = "http://111.228.42.18:8000";

// ── Orchestrator REST models ──
#[derive(Debug, Clone, Deserialize)]
struct AgData {
    name: Option<String>, agent_type: Option<String>,
    status: Option<String>, os: Option<String>,
}
#[derive(Debug, Clone, Deserialize)]
struct TkData {
    id: String, title: Option<String>, status: Option<String>,
}

// ── Shared state ──
struct Shared { agents: Vec<AgData>, tasks: Vec<TkData>, fetch_ok: bool, fetch_ms: u64 }

fn orchestrator_url() -> String {
    env::var("UAS_ORCHESTRATOR_URL")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| DEFAULT_ORCHESTRATOR_URL.to_string())
        .trim_end_matches('/')
        .to_string()
}

fn fetch_data(base_url: &str) -> Shared {
    let t0 = Instant::now();
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(8)).build().unwrap_or_default();
    let agents = client.get(format!("{base_url}/agents")).send()
        .and_then(|r| r.json::<Vec<AgData>>()).unwrap_or_default();
    let tasks = client.get(format!("{base_url}/tasks")).send()
        .and_then(|r| r.json::<Vec<TkData>>()).unwrap_or_default();
    let ok = !agents.is_empty() || !tasks.is_empty();
    Shared { agents, tasks, fetch_ok: ok, fetch_ms: t0.elapsed().as_millis() as u64 }
}

fn color(s: &str) -> Color32 { match s {"online"|"done"=>Color32::from_rgb(52,199,89),"busy"|"doing"=>Color32::from_rgb(255,149,0), "queued"=>Color32::from_rgb(142,142,147), _=>Color32::from_rgb(255,59,48)} }

// ═══════════════════ APP ═══════════════════
struct UasCanvas { start: Instant, shared: Arc<Mutex<Shared>>,
    dorm_open: bool, tasks_open: bool, sel: usize,
    msgs: Vec<(String,String)> }
impl UasCanvas {
    fn new(s: Arc<Mutex<Shared>>)->Self{ Self{ start:Instant::now(), shared:s, dorm_open:true, tasks_open:true, sel:0,
        msgs:vec![("二弟".into(),concat!("Canvas v0.5.2 — Orchestrator REST 可配置，启动立即拉取").into()),
                  ("二弟".into(),concat!("安全: 只读 REST / 无 token / 无 CoT").into())]}}
    fn up(&self)->String{let s=self.start.elapsed().as_secs();format!("{:02}:{:02}",s/3600,(s%3600)/60)}
}

fn card(ui: &mut Ui, f: impl FnOnce(&mut Ui)) {
    Frame::default().fill(Color32::from_rgb(255,255,255)).stroke(Stroke::new(0.5,Color32::from_rgb(198,198,200)))
        .corner_radius(8).inner_margin(10.0).shadow(Shadow{offset:[0,2].into(),blur:8,spread:0,color:Color32::from_black_alpha(12)}).show(ui,f);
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
        let mut s = (*ctx.style()).clone(); s.visuals.dark_mode=false; s.visuals.panel_fill=Color32::from_rgb(242,242,247);
        s.visuals.window_fill=Color32::from_rgb(242,242,247); s.visuals.override_text_color=Some(Color32::from_rgb(28,28,30));
        s.spacing.item_spacing=[8.0,6.0].into(); ctx.set_style(s);

        let sh = self.shared.lock().unwrap();
        let online = sh.agents.iter().filter(|a|a.status.as_deref()==Some("online")).count();
        let fetch_state = if sh.fetch_ok {(Color32::from_rgb(52,199,89),format!("● {}ms",sh.fetch_ms))} else {(Color32::from_rgb(255,59,48),"✗ offline".into())};

        // TOP BAR
        TopBottomPanel::top("tb").height_range(42.0..=48.0)
            .frame(Frame::default().fill(Color32::from_rgba_premultiplied(255,255,255,230)).inner_margin(Margin::symmetric(16,0)))
            .show(ctx, |ui|{ui.horizontal(|ui|{
                ui.label(RichText::new("UAS Canvas").color(Color32::from_rgb(0,122,255)).size(16.0).strong());
                ui.label(RichText::new("明线前端").color(Color32::from_rgb(142,142,147)).size(12.0));
                ui.add_space(8.0);
                ui.label(RichText::new(format!("{} agents {} online",sh.agents.len(),online)).size(11.0));
                ui.label(RichText::new(format!("{} tasks",sh.tasks.len())).size(11.0));
                ui.with_layout(Layout::right_to_left(Align::Center),|ui|{
                    ui.label(RichText::new(format!("OP:{}",fetch_state.1)).color(fetch_state.0).size(10.0));
                    ui.label(RichText::new(format!("⏱ {}",self.up())).color(Color32::from_rgb(142,142,147)).size(11.0));
                });
            });});

        // LEFT: Agent roster
        if self.dorm_open {
            SidePanel::left("dorm").resizable(false).min_width(220.0).default_width(230.0)
                .frame(Frame::default().fill(Color32::from_rgb(242,242,247)).inner_margin(8.0))
                .show(ctx,|ui|{
                    ui.horizontal(|ui|{ui.label(RichText::new("🤖 Agents").color(Color32::from_rgb(255,149,0)).size(13.0).strong());
                        ui.with_layout(Layout::right_to_left(Align::Center),|ui|{if ui.small_button("◀").clicked(){self.dorm_open=false;}});});
                    ui.add_space(4.0);
                    ScrollArea::vertical().show(ui,|ui|{
                        let agents: Vec<_>=sh.agents.iter().map(|a|(a.name.clone().unwrap_or_default(),a.agent_type.clone().unwrap_or_default(),a.status.clone().unwrap_or_default(),a.os.clone().unwrap_or("?".into()))).collect();
                        for (i,(name,tp,st,os)) in agents.iter().enumerate() {
                            let sel=i==self.sel;
                            let bd=if sel{Stroke::new(2.0,Color32::from_rgb(0,122,255))}else{Stroke::new(0.5,Color32::from_rgb(198,198,200))};
                            let bg=if sel{Color32::from_rgba_premultiplied(0,122,255,15)}else{Color32::from_rgb(255,255,255)};
                            Frame::default().fill(bg).stroke(bd).corner_radius(8).inner_margin(8.0).show(ui,|ui|{
                                ui.horizontal(|ui|{ui.label(RichText::new("●").color(color(st)).size(9.0));ui.label(RichText::new(name).size(13.0).strong());});
                                if ui.interact(ui.max_rect(),Id::new(format!("a{}",i)),Sense::click()).clicked(){self.sel=i;}
                                ui.label(RichText::new(format!("{} · {} · {}",tp,os,st)).size(10.0).color(Color32::from_rgb(142,142,147)));
                            });ui.add_space(2.0);
                        }
                    });
                });
        } else {
            SidePanel::left("dorm_cl").resizable(false).default_width(34.0).min_width(34.0).show(ctx,|ui|{
                ui.vertical_centered(|ui|{
                    if ui.add(Button::new(RichText::new("▶").color(Color32::from_rgb(0,122,255)).size(16.0)).fill(Color32::from_rgb(242,242,247)).frame(false)).clicked(){self.dorm_open=true;}
                    for a in &sh.agents { ui.label(RichText::new("●").color(color(a.status.as_deref().unwrap_or(""))).size(7.0)); }
                });
            });
        }

        // RIGHT: Tasks
        SidePanel::right("rp").resizable(false).min_width(280.0).default_width(290.0)
            .frame(Frame::default().fill(Color32::from_rgb(242,242,247)).inner_margin(8.0))
            .show(ctx,|ui|{
                let q=sh.tasks.iter().filter(|t|t.status.as_deref()==Some("queued")).count();
                chdr(ui, &mut self.tasks_open, "📋", "Tasks", &format!("{}Q/{}T",q,sh.tasks.len()));
                if self.tasks_open {
                    ScrollArea::vertical().show(ui,|ui|{
                        for t in &sh.tasks {
                            let title=t.title.clone().unwrap_or_default(); let st=t.status.clone().unwrap_or_default();
                            let c=color(&st); let ic=match st.as_str(){"done"=>"✓","running"=>"●","queued"=>"○",_=>"✗"};
                            let id_short: String = t.id.chars().take(12).collect();
                            Frame::default().fill(Color32::from_rgb(255,255,255)).stroke(Stroke::new(0.5,Color32::from_rgb(198,198,200))).corner_radius(8).inner_margin(6.0).show(ui,|ui|{
                                ui.label(RichText::new(format!("{} {}",ic,title)).size(12.0).color(c));
                                ui.label(RichText::new(format!("{} · {}",st,id_short)).size(9.0).color(Color32::from_rgb(142,142,147)));
                            });ui.add_space(2.0);
                        }
                    });
                }
            });
        drop(sh);

        // CENTER
        CentralPanel::default().frame(Frame::default().fill(Color32::from_rgb(242,242,247)).inner_margin(12.0)).show(ctx,|ui|{
            ui.label(RichText::new("🏛 明线建设会议室").color(Color32::from_rgb(52,199,89)).size(14.0).strong());
            ui.add_space(4.0);
            ScrollArea::vertical().max_height(340.0).show(ui,|ui|{
                for (sp,tx) in &self.msgs { ui.horizontal(|ui|{ui.colored_label(Color32::from_rgb(0,122,255),sp);ui.label(RichText::new(tx).size(11.0));});ui.add_space(1.0);}
            });
            ui.add_space(10.0);
            ui.colored_label(Color32::from_rgb(255,149,0),RichText::new("🧠 Strategy").size(13.0).strong());
            ui.add_space(4.0);
            card(ui,|ui|{
                ui.colored_label(Color32::from_rgb(142,142,147),"[Safe] 只读 Orchestrator REST · 无 token · 无 CoT · 不连 Gateway");
                ui.add_space(3.0);
                ui.colored_label(Color32::from_rgb(52,199,89),"v0.5.2: 环境变量配置 Orchestrator URL + 首次立即拉取 + 8s timeout。");
                ui.colored_label(Color32::from_rgb(0,122,255),concat!("Launcher: daemon wuying-01 · 任务 2d52...queued → SCC 待领取"));
            });
        });

        TopBottomPanel::bottom("bb").height_range(20.0..=26.0)
            .frame(Frame::default().fill(Color32::from_rgba_premultiplied(255,255,255,230)).inner_margin(Margin::symmetric(16,0)))
            .show(ctx,|ui|{ui.horizontal(|ui|{
                ui.colored_label(Color32::from_rgb(0,122,255),"● wuying-01");
                ui.label("|");ui.label("v0.5.2 · REST-only · No Gateway · No token");
            });});

        ctx.request_repaint_after(Duration::from_secs(5));
    }
}

fn main() -> eframe::Result {
    let shared = Arc::new(Mutex::new(Shared { agents:vec![], tasks:vec![], fetch_ok:false, fetch_ms:0 }));
    let base_url = orchestrator_url();
    let s2=shared.clone();
    std::thread::spawn(move || loop {
        if let Ok(mut d)=s2.lock() { *d = fetch_data(&base_url); }
        std::thread::sleep(Duration::from_secs(5));
    });
    eframe::run_native("UAS Canvas", eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default().with_inner_size([1440.0,900.0]).with_min_inner_size([1024.0,640.0]).with_title("UAS Canvas — 明线前端指挥舱"),
        ..Default::default()
    }, Box::new(|_cc| Ok(Box::new(UasCanvas::new(shared)))))
}
