use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use tauri::{Emitter, Manager, State};

const DEFAULT_ORCHESTRATOR_URL: &str = "http://111.228.42.18:8000";

// ── Shared data types ─────────────────────────────────────────

#[derive(Debug, Clone, Deserialize)]
struct AgentsResponse {
    agents: Vec<AgData>,
}

#[derive(Debug, Clone, Deserialize)]
struct TaskStatsResponse {
    total: Option<u32>,
    queued: Option<u32>,
    running: Option<u32>,
    done: Option<u32>,
    failed: Option<u32>,
}

#[derive(Debug, Clone, Deserialize, serde::Serialize)]
pub struct AgData {
    pub id: Option<String>,
    pub name: Option<String>,
    pub agent_type: Option<String>,
    pub status: Option<String>,
    pub os: Option<String>,
    pub host_id: Option<String>,
    pub shell: Option<String>,
    pub last_heartbeat_at: Option<String>,
    pub max_concurrency: Option<u32>,
    pub capabilities: Option<serde_json::Value>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct SharedData {
    pub ok: bool,
    pub agents: Vec<AgData>,
    pub task_stats: serde_json::Value,
    pub fetch_ms: u64,
    pub orchestrator_url: String,
    pub error: Option<String>,
}

pub struct AppState {
    pub orchestrator_url: Mutex<String>,
    pub auth_token: Arc<Mutex<Option<String>>>,
    pub http_client: reqwest::Client,
    pub ws_listener_started: std::sync::atomic::AtomicBool,
}

impl AppState {
    fn new(orchestrator_url: String) -> Self {
        Self {
            orchestrator_url: Mutex::new(orchestrator_url),
            auth_token: Arc::new(Mutex::new(None)),
            http_client: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(10))
                .build()
                .expect("failed to build HTTP client"),
            ws_listener_started: std::sync::atomic::AtomicBool::new(false),
        }
    }

    fn url(&self) -> String {
        self.orchestrator_url.lock().unwrap().clone()
    }

    // Build request with optional auth token
    fn get(&self, url: &str) -> reqwest::RequestBuilder {
        let req = self.http_client.get(url);
        if let Some(token) = self.auth_token.lock().unwrap().as_deref() {
            req.header("Authorization", format!("Bearer {}", token))
        } else {
            req
        }
    }

    fn post(&self, url: &str) -> reqwest::RequestBuilder {
        let req = self.http_client.post(url);
        if let Some(token) = self.auth_token.lock().unwrap().as_deref() {
            req.header("Authorization", format!("Bearer {}", token))
        } else {
            req
        }
    }
}

// ── Tauri commands ────────────────────────────────────────────

#[tauri::command]
fn get_orchestrator_url(state: State<AppState>) -> String {
    state.url()
}

#[tauri::command]
fn set_orchestrator_url(state: State<AppState>, url: String) -> String {
    let clean = url.trim_end_matches('/').to_string();
    if !clean.is_empty() {
        *state.orchestrator_url.lock().unwrap() = clean.clone();
    }
    clean
}

#[tauri::command]
fn set_auth_token(state: State<AppState>, token: String) {
    let t = if token.is_empty() { None } else { Some(token) };
    *state.auth_token.lock().unwrap() = t;
}

#[tauri::command]
async fn fetch_orchestrator_data(state: State<'_, AppState>) -> Result<SharedData, String> {
    let t0 = std::time::Instant::now();
    let base = state.url();

    let agents_req = state.get(&format!("{}/agents", base));
    let stats_req = state.get(&format!("{}/tasks/stats", base));
    let (agents_res, stats_res) = tokio::join!(agents_req.send(), stats_req.send());

    let mut error: Option<String> = None;

    let mut agents: Vec<AgData> = match agents_res {
        Ok(r) => r
            .json::<AgentsResponse>()
            .await
            .map(|w| w.agents)
            .unwrap_or_else(|e| {
                error = Some(format!("agents decode: {}", e));
                Vec::new()
            }),
        Err(e) => {
            error = Some(format!("agents: {}", e));
            Vec::new()
        }
    };

    let task_stats: serde_json::Value = match stats_res {
        Ok(r) => r.json().await.unwrap_or(serde_json::json!({})),
        Err(_) => serde_json::json!({}),
    };

    agents.sort_by(|a, b| {
        let a_on = a.status.as_deref() == Some("online");
        let b_on = b.status.as_deref() == Some("online");
        b_on.cmp(&a_on).then_with(|| a.name.cmp(&b.name))
    });

    Ok(SharedData {
        ok: error.is_none(),
        agents,
        task_stats,
        fetch_ms: t0.elapsed().as_millis() as u64,
        orchestrator_url: base,
        error,
    })
}

#[tauri::command]
async fn dispatch_task(
    state: State<'_, AppState>,
    agent_id: String,
    task_type: String,
    title: String,
    description: String,
) -> Result<serde_json::Value, String> {
    let url = state.url();
    let tt = if task_type.is_empty() {
        "coding".to_string()
    } else {
        task_type
    };
    let goal = if description.is_empty() {
        title.clone()
    } else {
        description.clone()
    };

    let body = serde_json::json!({
        "target_agent_id": agent_id,
        "task_type": tt,
        "title": title,
        "description": description,
        "required_capabilities": {},
        "acceptance_check": {
            "type": "manual",
            "description": format!("任务完成：{}", title)
        },
        "payload": {
            "context": { "goal": goal },
            "instruction": description,
        },
    });

    state
        .post(&format!("{}/tasks", url))
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("request failed: {}", e))?
        .json()
        .await
        .map_err(|e| format!("parse error: {}", e))
}

#[tauri::command]
async fn fetch_task_events(
    state: State<'_, AppState>,
    task_id: String,
) -> Result<serde_json::Value, String> {
    let url = state.url();
    state
        .get(&format!("{}/tasks/{}/events", url, task_id))
        .send()
        .await
        .map_err(|e| format!("request: {}", e))?
        .json()
        .await
        .map_err(|e| format!("parse: {}", e))
}

#[tauri::command]
async fn send_gateway_chat(
    state: State<'_, AppState>,
    from: String,
    target_agent_id: String,
    text: String,
    conv_id: String,
) -> Result<serde_json::Value, String> {
    let base = state.url();
    // same host as orchestrator, port 8001
    let gw_base = base.split(':').take(2).collect::<Vec<_>>().join(":") + ":8001";
    let client_message_id = format!(
        "cmsg_{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    );
    let body = serde_json::json!({
        "event_type": "chat.message.created",
        "client_message_id": client_message_id,
        "from": from,
        "target_agent_id": target_agent_id,
        "text": text,
        "conv_id": conv_id,
        "source": {
            "kind": "ob",
            "client_id": "omima-cockpit",
        },
        "target": {
            "kind": "agent",
            "agent_id": target_agent_id,
        },
        "delivery": {
            "attempt": 1,
            "requires_ack": true,
        },
    });
    state
        .http_client
        .post(format!("{}/chat", gw_base))
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("request failed: {}", e))?
        .json()
        .await
        .map_err(|e| format!("parse error: {}", e))
}

#[tauri::command]
async fn replay_gateway_chat_events(
    state: State<'_, AppState>,
    since_event_id: String,
) -> Result<serde_json::Value, String> {
    let since_event_id = since_event_id.trim().to_string();
    if since_event_id.is_empty() {
        return Ok(serde_json::json!({"status": "skip", "events": []}));
    }

    let base = state.url();
    let gw_base = base.split(':').take(2).collect::<Vec<_>>().join(":") + ":8001";
    let result: serde_json::Value = state
        .get(&format!("{}/events/replay", gw_base))
        .query(&[
            ("event_key", "chat"),
            ("since_event_id", since_event_id.as_str()),
        ])
        .send()
        .await
        .map_err(|e| format!("request failed: {}", e))?
        .json()
        .await
        .map_err(|e| format!("parse error: {}", e))?;

    if let Some(events) = result["events"].as_array() {
        for evt in events {
            if let Some(event_id) = evt["event_id"].as_str() {
                let ack = serde_json::json!({
                    "event_id": event_id,
                    "event_key": "chat",
                    "consumer_id": "omima-cockpit-rust-replay",
                    "status": "ack",
                });
                let _ = state
                    .post(&format!("{}/events/ack", gw_base))
                    .json(&ack)
                    .send()
                    .await;
            }
        }
    }

    Ok(result)
}

#[tauri::command]
async fn login_gateway(
    state: State<'_, AppState>,
    username: String,
    password: String,
) -> Result<String, String> {
    // Gateway auth at orchestrator host, port 8001
    let base = state.url();
    let gw_http = base.split(':').take(2).collect::<Vec<_>>().join(":") + ":8001";

    let body = serde_json::json!({"username": username, "password": password});
    let resp = state
        .http_client
        .post(&format!("{}/auth/login", gw_http))
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("login request: {}", e))?;

    let data: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("login parse: {}", e))?;

    let token = data["token"]
        .as_str()
        .ok_or_else(|| format!("no token in response: {}", data))?
        .to_string();

    *state.auth_token.lock().unwrap() = Some(token.clone());
    gwlog("[LOGIN] ok, token stored");
    Ok(token)
}

#[tauri::command]
async fn fetch_task_status(
    state: State<'_, AppState>,
    task_id: String,
) -> Result<serde_json::Value, String> {
    let url = state.url();
    state
        .get(&format!("{}/tasks/{}", url, task_id))
        .send()
        .await
        .map_err(|e| format!("request: {}", e))?
        .json()
        .await
        .map_err(|e| format!("parse: {}", e))
}

#[tauri::command]
async fn nudge_creator(
    state: State<'_, AppState>,
    task_id: String,
    task_title: String,
    created_by: String,
    nudge_message: String,
) -> Result<serde_json::Value, String> {
    let base = state.url();
    let gw_base = base.split(':').take(2).collect::<Vec<_>>().join(":") + ":8001";
    let body = serde_json::json!({
        "event_type": "chat.message.created",
        "from": "omima-cockpit",
        "target_agent_id": created_by,
        "text": format!("[提醒] 任务已完成，请验收: {}\n任务: {}\n{}", task_title, task_id, nudge_message),
        "conv_id": format!("task_nudge_{}", task_id),
        "source": {
            "kind": "ob",
            "client_id": "omima-cockpit",
        },
        "target": {
            "kind": "agent",
            "agent_id": created_by,
        },
        "delivery": {
            "attempt": 1,
            "requires_ack": true,
        },
    });
    state
        .post(&format!("{}/chat", gw_base))
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("request: {}", e))?
        .json()
        .await
        .map_err(|e| format!("parse: {}", e))
}

// ── Diagnostic log file (so the agent can read OB runtime behavior directly) ──
fn gw_log_path() -> PathBuf {
    std::env::temp_dir().join("ob_gateway.log")
}

fn gwlog(msg: &str) {
    use std::io::Write;
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let line = format!("{} {}\n", ts, msg);
    if let Ok(mut f) = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(gw_log_path())
    {
        let _ = f.write_all(line.as_bytes());
    }
}

// Lets the frontend write to the same diagnostic log, so we can confirm the JS
// receive/display path end-to-end (Rust emit → JS listen → routeChatEvent → bubble).
#[tauri::command]
fn gw_log(msg: String) {
    gwlog(&format!("[JS] {}", msg));
}

// ── Gateway WebSocket receive (bypasses WebView2 mixed-content blocking) ────────────────

#[tauri::command]
async fn listen_gateway_ws(
    app_handle: tauri::AppHandle,
    state: State<'_, AppState>,
    token: String,
) -> Result<(), String> {
    use std::sync::atomic::Ordering;
    if state.ws_listener_started.swap(true, Ordering::SeqCst) {
        return Ok(()); // listener already running, no-op
    }

    // If an explicit token was provided, store it immediately so the WS loop picks it up.
    if !token.is_empty() {
        *state.auth_token.lock().unwrap() = Some(token);
    }

    let base = state.url();
    let host = base
        .trim_start_matches("http://")
        .trim_start_matches("https://")
        .split(':')
        .next()
        .unwrap_or("111.228.42.18")
        .to_string();

    // Pass an Arc of the token so ws_chat_listener re-reads it on every reconnect.
    // This avoids baking a no-auth URL when login_gateway hasn't returned yet.
    let token_arc = Arc::clone(&state.auth_token);
    tokio::spawn(async move {
        ws_chat_listener(app_handle, host, token_arc).await;
    });
    Ok(())
}

async fn ws_chat_listener(
    app_handle: tauri::AppHandle,
    host: String,
    token: Arc<Mutex<Option<String>>>,
) {
    use futures_util::{SinkExt, StreamExt};
    use tokio_tungstenite::{connect_async, tungstenite::Message};

    loop {
        // Re-read token on every connect attempt — login_gateway may have completed
        // since the last try (fixes race: listener spawned before login returns).
        let resolved = token.lock().unwrap().clone().unwrap_or_default();
        let has_token = !resolved.is_empty();
        let ws_url = if resolved.is_empty() {
            format!("ws://{}:8001/ws", host)
        } else {
            format!("ws://{}:8001/ws?token={}", host, resolved)
        };

        let _ = app_handle.emit(
            "gw-ws-status",
            serde_json::json!({"state": "connecting", "has_token": has_token}),
        );
        gwlog(&format!(
            "[WS] connecting has_token={} url=ws://{}:8001/ws",
            has_token, host
        ));

        match connect_async(&ws_url).await {
            Ok((mut ws_stream, _)) => {
                eprintln!("[GW-WS] connected (token={})", has_token);
                gwlog("[WS] connected");
                let _ = app_handle.emit("gw-ws-status", serde_json::json!({"state": "connected"}));
                while let Some(msg) = ws_stream.next().await {
                    match msg {
                        Ok(Message::Text(text)) => {
                            if let Ok(evt) = serde_json::from_str::<serde_json::Value>(&text) {
                                let mt = evt["type"].as_str().unwrap_or("");
                                gwlog(&format!(
                                    "[WS] recv text type={} conv={}",
                                    mt,
                                    evt["conv_id"].as_str().unwrap_or("")
                                ));
                                if mt == "server:welcome" {
                                    if let Some(connection_id) = evt["connection_id"].as_str() {
                                        let ready = serde_json::json!({
                                            "type": "client.ready",
                                            "connection_id": connection_id,
                                        });
                                        match ws_stream.send(Message::Text(ready.to_string())).await
                                        {
                                            Ok(_) => {
                                                gwlog(&format!(
                                                    "[WS] client.ready connection_id={}",
                                                    connection_id
                                                ));
                                                let _ = app_handle.emit(
                                                    "gw-ws-status",
                                                    serde_json::json!({"state": "ready", "connection_id": connection_id}),
                                                );
                                            }
                                            Err(e) => {
                                                gwlog(&format!("[WS] client.ready ERR {}", e))
                                            }
                                        }
                                    }
                                } else if mt == "chat" {
                                    match app_handle.emit("chat-message", &evt) {
                                        Ok(_) => gwlog("[WS] emit chat-message OK"),
                                        Err(e) => {
                                            gwlog(&format!("[WS] emit chat-message ERR {}", e))
                                        }
                                    }
                                    if let Some(event_id) = evt["event_id"].as_str() {
                                        let ack = serde_json::json!({
                                            "type": "event:ack",
                                            "event_key": "chat",
                                            "event_id": event_id,
                                            "status": "ack",
                                        });
                                        match ws_stream.send(Message::Text(ack.to_string())).await {
                                            Ok(_) => {
                                                gwlog(&format!("[WS] ack event_id={}", event_id))
                                            }
                                            Err(e) => gwlog(&format!("[WS] ack ERR {}", e)),
                                        }
                                    }
                                }
                            } else {
                                gwlog("[WS] recv text (non-json)");
                            }
                        }
                        // Keepalive: the Gateway pings every 30s and closes the connection
                        // after 60s without a Pong. Reply explicitly so we stay connected.
                        Ok(Message::Ping(data)) => {
                            let _ = ws_stream.send(Message::Pong(data)).await;
                        }
                        Ok(Message::Close(c)) => {
                            gwlog(&format!("[WS] close frame {:?}", c));
                            break;
                        }
                        Err(e) => {
                            gwlog(&format!("[WS] read err {}", e));
                            break;
                        }
                        _ => {}
                    }
                }
                gwlog("[WS] disconnected");
                let _ =
                    app_handle.emit("gw-ws-status", serde_json::json!({"state": "disconnected"}));
            }
            Err(e) => {
                eprintln!("[GW-WS] connect failed: {}", e);
                gwlog(&format!("[WS] connect failed: {}", e));
                let _ = app_handle.emit(
                    "gw-ws-status",
                    serde_json::json!({"state": "error", "has_token": has_token, "err": e.to_string()}),
                );
            }
        }
        tokio::time::sleep(std::time::Duration::from_secs(3)).await;
    }
}

// ── SSH connectivity test (non-HTTP, stays sync/spawn_blocking) ──

#[tauri::command]
async fn test_ssh_connection(hostname: String, port: u16) -> String {
    // Validate: only allow explicitly known hosts (whitelist)
    let allowed_suffixes = ["111.228.42.18", "localhost", "***REMOVED***"];
    let h = hostname.trim();
    if !allowed_suffixes
        .iter()
        .any(|s| h == *s || h.ends_with(&format!(".{}", s)))
    {
        return "blocked: hostname not in whitelist".to_string();
    }

    let addr = format!("{}:{}", h, port);
    tokio::task::spawn_blocking(move || {
        let timeout = std::time::Duration::from_secs(5);
        let t0 = std::time::Instant::now();
        match std::net::TcpStream::connect_timeout(
            &addr
                .parse()
                .unwrap_or_else(|_| "0.0.0.0:0".parse().unwrap()),
            timeout,
        ) {
            Ok(_) => format!("reachable ({}ms)", t0.elapsed().as_millis()),
            Err(e) => {
                let kind = match e.kind() {
                    std::io::ErrorKind::TimedOut => "timeout".to_string(),
                    std::io::ErrorKind::ConnectionRefused => "refused".to_string(),
                    _ => e.kind().to_string(),
                };
                format!("unreachable: {}", kind)
            }
        }
    })
    .await
    .unwrap_or_else(|e| format!("task error: {}", e))
}

// ── Config ────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OmimaConfig {
    pub local: LocalConfig,
    pub remote: RemoteConfig,
    pub ai: AiConfig,
    pub scenarios: Vec<String>,
}

impl Default for OmimaConfig {
    fn default() -> Self {
        Self {
            local: LocalConfig::default(),
            remote: RemoteConfig::default(),
            ai: AiConfig::default(),
            scenarios: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalConfig {
    pub install_cli: bool,
    pub enable_dark_line: bool,
    pub workspace_root: String,
    pub shell: String,
}

impl Default for LocalConfig {
    fn default() -> Self {
        Self {
            install_cli: false,
            enable_dark_line: false,
            workspace_root: String::new(),
            shell: if cfg!(windows) {
                "powershell".into()
            } else {
                "bash".into()
            },
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RemoteConfig {
    pub ssh_configs: Vec<SshHost>,
}

impl Default for RemoteConfig {
    fn default() -> Self {
        Self {
            ssh_configs: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SshHost {
    pub host: String,
    pub hostname: String,
    pub user: String,
    pub port: u16,
    pub identity_file: String,
}

impl Default for SshHost {
    fn default() -> Self {
        Self {
            host: String::new(),
            hostname: String::new(),
            user: String::new(),
            port: 22,
            identity_file: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiConfig {
    pub local: LocalAi,
    pub remote: RemoteAi,
}

impl Default for AiConfig {
    fn default() -> Self {
        Self {
            local: LocalAi::default(),
            remote: RemoteAi::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalAi {
    pub provider: String,
    pub model: String,
    #[serde(skip_serializing_if = "String::is_empty", default)]
    pub api_key: String,
    pub base_url: String,
    pub temperature: f64,
    pub max_tokens: u32,
    pub extra: serde_json::Value,
}

impl Default for LocalAi {
    fn default() -> Self {
        Self {
            provider: "openai_compatible".into(),
            model: String::new(),
            api_key: String::new(),
            base_url: String::new(),
            temperature: 0.7,
            max_tokens: 4096,
            extra: serde_json::json!({}),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RemoteAi {
    pub provider: String,
    pub model: String,
    #[serde(skip_serializing_if = "String::is_empty", default)]
    pub api_key: String,
    pub base_url: String,
    pub temperature: f64,
    pub max_tokens: u32,
    pub public_ip: String,
    pub hua_name: String,
    pub gateway_url: String,
    pub orchestrator_url: String,
    pub gateway_username: String,
    #[serde(skip_serializing_if = "String::is_empty", default)]
    pub gateway_password: String,
    pub agent_name: String,
    pub agent_type: String,
    pub extra: serde_json::Value,
}

impl Default for RemoteAi {
    fn default() -> Self {
        Self {
            provider: "openai_compatible".into(),
            model: String::new(),
            api_key: String::new(),
            base_url: String::new(),
            temperature: 0.7,
            max_tokens: 4096,
            public_ip: String::new(),
            hua_name: String::new(),
            gateway_url: String::new(),
            orchestrator_url: String::new(),
            gateway_username: String::new(),
            gateway_password: String::new(),
            agent_name: String::new(),
            agent_type: "reasonix".into(),
            extra: serde_json::json!({}),
        }
    }
}

fn config_path(app_handle: &tauri::AppHandle) -> PathBuf {
    let mut p = app_handle
        .path()
        .app_config_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    fs::create_dir_all(&p).ok();
    p.push("omima_config.json");
    p
}

#[tauri::command]
fn check_config_exists(app_handle: tauri::AppHandle) -> bool {
    config_path(&app_handle).exists()
}

#[tauri::command]
fn load_config(app_handle: tauri::AppHandle) -> Result<OmimaConfig, String> {
    let p = config_path(&app_handle);
    let raw = fs::read_to_string(&p).map_err(|e| format!("read config: {}", e))?;
    serde_json::from_str(&raw).map_err(|e| format!("parse config: {}", e))
}

#[tauri::command]
fn save_config(app_handle: tauri::AppHandle, config: OmimaConfig) -> Result<(), String> {
    let p = config_path(&app_handle);
    let json = serde_json::to_string_pretty(&config).map_err(|e| format!("serialize: {}", e))?;
    fs::write(&p, &json).map_err(|e| format!("write config: {}", e))
}

// ── Git Worktree ──────────────────────────────────────────────

use std::process::Command;

#[derive(Debug, Clone, Serialize)]
struct WorktreeInfo {
    path: String,
    head: String,
    branch: String,
}

#[tauri::command]
fn git_worktree_list(repo_path: String) -> Result<Vec<WorktreeInfo>, String> {
    let output = Command::new("git")
        .args(["worktree", "list", "--porcelain"])
        .current_dir(&repo_path)
        .output()
        .map_err(|e| format!("git: {}", e))?;
    if !output.status.success() {
        return Err(format!(
            "git worktree list failed: {}",
            String::from_utf8_lossy(&output.stderr)
        ));
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut worktrees = Vec::new();
    let mut cur: Option<(String, String)> = None;
    for line in stdout.lines() {
        if let Some(path) = line.strip_prefix("worktree ") {
            if let Some((p, h)) = cur.take() {
                worktrees.push(WorktreeInfo {
                    path: p,
                    head: h,
                    branch: String::new(),
                });
            }
            cur = Some((path.to_string(), String::new()));
        } else if let Some(head) = line.strip_prefix("HEAD ") {
            if let Some(ref mut c) = cur {
                c.1 = head.to_string();
            }
        } else if let Some(branch) = line.strip_prefix("branch ") {
            let branch = branch
                .strip_prefix("refs/heads/")
                .unwrap_or(branch)
                .to_string();
            if let Some((p, h)) = cur.take() {
                worktrees.push(WorktreeInfo {
                    path: p,
                    head: h,
                    branch,
                });
            }
        }
    }
    if let Some((p, h)) = cur {
        worktrees.push(WorktreeInfo {
            path: p,
            head: h,
            branch: String::new(),
        });
    }
    Ok(worktrees)
}

#[tauri::command]
fn git_worktree_add(
    repo_path: String,
    branch: String,
    target_path: String,
) -> Result<String, String> {
    let output = Command::new("git")
        .args(["worktree", "add", &target_path, &branch])
        .current_dir(&repo_path)
        .output()
        .map_err(|e| format!("git: {}", e))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        if stderr.contains("already exists") || stderr.contains("already checked out") {
            return Ok(format!("already exists: {}", target_path));
        }
        return Err(format!("git worktree add failed: {}", stderr));
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

#[tauri::command]
fn git_worktree_remove(repo_path: String, target_path: String) -> Result<String, String> {
    let output = Command::new("git")
        .args(["worktree", "remove", &target_path])
        .current_dir(&repo_path)
        .output()
        .map_err(|e| format!("git: {}", e))?;
    if !output.status.success() {
        return Err(format!(
            "git worktree remove failed: {}",
            String::from_utf8_lossy(&output.stderr)
        ));
    }
    Ok(format!("removed: {}", target_path))
}

// ── Design Mode window ────────────────────────────────────────

static DESIGN_WINDOW_COUNT: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);

#[tauri::command]
fn open_design_window(
    app_handle: tauri::AppHandle,
    url: String,
    title: String,
) -> Result<String, String> {
    use tauri::WebviewWindowBuilder;

    // Only allow known safe URL prefixes
    let allowed = ["http://111.228.42.18", "http://localhost", "https://"];
    if !allowed.iter().any(|p| url.starts_with(p)) {
        return Err(format!("blocked: URL not in whitelist: {}", url));
    }

    let idx = DESIGN_WINDOW_COUNT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let label = format!("design-{}", idx);
    let label_clone = label.clone();
    WebviewWindowBuilder::new(
        &app_handle,
        &label,
        tauri::WebviewUrl::External(url.parse().map_err(|e| format!("bad url: {}", e))?),
    )
    .title(&title)
    .inner_size(1024.0, 700.0)
    .min_inner_size(600.0, 400.0)
    .build()
    .map_err(|e| format!("webview: {}", e))?;
    Ok(label_clone)
}

// ── App entry ─────────────────────────────────────────────────

pub fn run() {
    let orchestrator_url = std::env::var("UAS_ORCHESTRATOR_URL")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| DEFAULT_ORCHESTRATOR_URL.to_string())
        .trim_end_matches('/')
        .to_string();

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(AppState::new(orchestrator_url))
        .invoke_handler(tauri::generate_handler![
            get_orchestrator_url,
            set_orchestrator_url,
            set_auth_token,
            fetch_orchestrator_data,
            dispatch_task,
            send_gateway_chat,
            replay_gateway_chat_events,
            listen_gateway_ws,
            login_gateway,
            gw_log,
            fetch_task_events,
            fetch_task_status,
            nudge_creator,
            test_ssh_connection,
            check_config_exists,
            load_config,
            save_config,
            git_worktree_list,
            git_worktree_add,
            git_worktree_remove,
            open_design_window,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Omima Cockpit");
}
