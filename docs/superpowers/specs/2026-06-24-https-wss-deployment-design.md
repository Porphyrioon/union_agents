# HTTPS/WSS 部署设计 — JD-ECS 全站加密

**日期：** 2026-06-24
**状态：** DRAFT
**决策：** nginx 反向代理 + 自签证书（无域名）

---

## §0 目标

JD-ECS (111.228.42.18) 全站 HTTPS/WSS，使 cockpit PWA 和 Tauri 桌面端通过加密链路通信。Go/Python 后端服务保持 plain HTTP 不动，TLS termination 统一在 nginx 层。

## §1 架构

```
浏览器/PWA ──HTTPS:443──▶ nginx (self-signed cert)
                              │
                              ├─ /ws/*          → http://***REMOVED***:8001/ws/*     (Go Gateway)
                              ├─ /chat          → http://***REMOVED***:8001/chat     (Go Gateway)
                              ├─ /auth/*        → http://***REMOVED***:8001/auth/*   (Go Gateway)
                              ├─ /register/*    → http://***REMOVED***:8001/register/*(Go Gateway)
                              ├─ /download/*    → http://***REMOVED***:8001/download/*(Go Gateway)
                              ├─ /api/*         → http://***REMOVED***:8000/*         (Orchestrator)
                              ├─ /memory/*      → http://***REMOVED***:8000/memory/*  (Orchestrator)
                              ├─ /stream/*      → http://***REMOVED***:8001/stream/*  (Streaming GW)
                              └─ /              → http://***REMOVED***:19800/         (OB dashboard)

Tauri 桌面端 ──WSS:443──▶ nginx ──WS:8001──▶ Go Gateway
```

原 80 端口 HTTP 全量 301 重定向到 443。

## §2 证书

### 生成（一次性）

```bash
# 生成 10 年自签证书（必须带 SAN，现代浏览器只看 SAN 不看 CN）
cat > /etc/nginx/ssl/server.cnf <<'EOF'
[req]
distinguished_name = req_distinguished_name
x509_extensions = v3_req
prompt = no

[req_distinguished_name]
CN = 111.228.42.18
O  = UnionAgents
C  = CN

[v3_req]
subjectAltName = IP:111.228.42.18
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
EOF

openssl req -x509 -nodes -days 3650 \
  -newkey rsa:2048 \
  -keyout /etc/nginx/ssl/server.key \
  -out /etc/nginx/ssl/server.crt \
  -config /etc/nginx/ssl/server.cnf
```

> **注意：** 自 2017 年起 Chrome/Edge/Firefox 只校验 SAN，忽略 CN。证书必须带 `subjectAltName = IP:111.228.42.18`，否则 PWA/WebView 直接拒绝连接（不是弹警告，是连接失败）。

### 客户端信任

- **Go 客户端**：已有 `InsecureSkipVerify: true`（`cmd/ob/main.go`, `cmd/ob/wsclient.go`, `internal/uasclient/client.go`），自签证书直接通过。
- **cockpit PWA**：浏览器会弹证书警告，用户手动接受一次后 PWA 正常运行。Tauri WebView2 同理。
- **Tauri Rust 端**：`reqwest` 默认用系统证书存储。自签证书需要在 Rust 侧加 `danger_accept_invalid_certs(true)`，或在系统级导入自签 CA。

### 存放

| 文件 | 路径 |
|------|------|
| 证书 | `/etc/nginx/ssl/server.crt` |
| 私钥 | `/etc/nginx/ssl/server.key` |

## §3 nginx 配置

替换 `deploy/canvas-nginx.conf` 为：

```nginx
# ── http 上下文（map 指令只能在 http 块，不能在 server 块）──
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

# HTTP → HTTPS redirect
server {
    listen 80;
    server_name _;
    return 301 https://$host$request_uri;
}

# HTTPS termination
server {
    listen 443 ssl;
    server_name _;

    ssl_certificate     /etc/nginx/ssl/server.crt;
    ssl_certificate_key /etc/nginx/ssl/server.key;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;

    # ── OB Dashboard (root) ──
    location / {
        proxy_pass http://***REMOVED***:19800;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── Gateway: WebSocket ──
    location /ws {
        proxy_pass http://***REMOVED***:8001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }

    # ── Gateway: Chat / Auth / Register / Download ──
    location ~ ^/(chat|auth|register|download) {
        proxy_pass http://***REMOVED***:8001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── Orchestrator API ──
    location /api/ {
        proxy_pass http://***REMOVED***:8000/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── Memory API ──
    location /memory/ {
        proxy_pass http://***REMOVED***:8000/memory/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── Streaming Gateway (SSE) ──
    location /stream/ {
        proxy_pass http://***REMOVED***:8001/stream/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_cache off;
    }
}
```

## §4 客户端改动

### Go 客户端（零改动）

| 组件 | 当前状态 | 改动 |
|------|---------|------|
| `cmd/ob/wsclient.go` | `InsecureSkipVerify: true`，支持 wss:// | 无 |
| `cmd/ob/main.go` | HTTP client with InsecureSkipVerify | 无 |
| `internal/uasclient/client.go` | InsecureSkipVerify | 无 |

只需改 env var：`UA_GATEWAY_URL=wss://111.228.42.18/ws`（原 `wss://111.228.42.18:3389/ws`）。

### cockpit PWA（零改动）

`src/transport/http.js` 已从 `window.location.protocol` 推导 WS 协议：
- `https:` → `wss:`
- `http:` → `ws:` + 警告

部署到 HTTPS 后自动走 wss。

### Tauri Rust（小改动）

`src-tauri/src/lib.rs` 的 `listen_gateway_ws` 命令当前硬编码 `ws://{host}:8001/ws`。需要：

1. 从 orchestrator URL 配置推导 WS URL（而非硬编码端口）
2. 加 `danger_accept_invalid_certs(true)` 支持自签证书

改动量：~10 行。

## §5 部署步骤

1. SSH 到 JD-ECS
2. 生成自签证书（§2）
3. 替换 `/etc/nginx/conf.d/canvas.conf`（从 `deploy/canvas-nginx.conf` 同步）
4. `nginx -t && systemctl reload nginx`
5. 更新 OB env：`UA_GATEWAY_URL=wss://111.228.42.18/ws`
6. 验证：`curl -k https://111.228.42.18/` 返回 OB dashboard

## §6 不做什么

- 不改 Go/Python 服务代码（除 Tauri Rust 小改动）
- 不引入 certbot/Let's Encrypt（无域名）
- 不做客户端证书认证
- 不做 certificate pinning

## §7 验收标准

1. `curl -k https://111.228.42.18/` 返回 OB dashboard HTML
2. `curl -k https://111.228.42.18/api/health` 返回健康检查
3. cockpit PWA 浏览器访问 `https://111.228.42.18/` 建立 wss 连接
4. Tauri 桌面端通过 wss 连接 Gateway
5. 原 80 端口自动 301 到 443
