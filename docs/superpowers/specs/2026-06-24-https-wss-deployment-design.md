# HTTPS/WSS 部署设计 — H6 TLS 前门反代 JD-ECS

**日期：** 2026-06-24
**状态：** DRAFT（v2 — 拓扑修正）
**决策：** H6 (`api.upser.pro`) 做 HTTPS 前门，反代 JD-ECS (111.228.42.18) 现有服务

---

## §0 目标

让 cockpit PWA 和 Tauri 桌面端通过正式域名 + Let's Encrypt 证书的加密链路访问 UnionAgents 服务。TLS termination 在 H6 nginx，后端服务（Gateway/OB/Orchestrator）保持在 JD-ECS 不动。

### 为什么不用 JD-ECS 自签证书

H6 有正式域名 `api.upser.pro` + Let's Encrypt 证书（有效期到 2026-08-07），比 JD-ECS 自签证书强得多：
- 浏览器无证书警告，PWA 直接可用
- Tauri Rust 端不需要 `danger_accept_invalid_certs`
- Let's Encrypt 自动续签，无长期维护成本

### 为什么不迁服务到 H6

JD-ECS 上 Gateway/OB/Orchestrator/PostgreSQL 已稳定运行。迁移成本高且无收益。只把入口层从"裸 IP:端口"升级为"域名 + 正式证书 + nginx TLS"。

## §1 架构

```
浏览器/PWA ──HTTPS:443──▶ H6 nginx (api.upser.pro, Let's Encrypt)
                              │
                              │  proxy_pass to JD-ECS (公网 HTTP)
                              │
                              ├─ /ws            → http://111.228.42.18:8001/ws      (Go Gateway WS)
                              ├─ /chat          → http://111.228.42.18:8001/chat    (Go Gateway)
                              ├─ /auth/*        → http://111.228.42.18:8001/auth/*  (Go Gateway)
                              ├─ /register/*    → http://111.228.42.18:8001/register/*(Go Gateway)
                              ├─ /download/*    → http://111.228.42.18:8001/download/*(Go Gateway)
                              ├─ /api/*         → http://111.228.42.18:8000/*        (Orchestrator)
                              ├─ /memory/*      → http://111.228.42.18:8000/memory/* (Orchestrator)
                              ├─ /stream/*      → http://111.228.42.18:8001/stream/* (Streaming GW)
                              └─ /              → http://111.228.42.18:19800/        (OB dashboard)

Tauri 桌面端 ──WSS:443──▶ H6 nginx ──WS:8001──▶ JD-ECS Gateway
```

H6 已有 80→443 重定向。客户端统一走 `https://api.upser.pro/`。

## §2 H6 ↔ JD-ECS 后端连接

### 当前路径：公网 HTTP（明文）

H6 nginx 做 TLS termination 后，到 JD-ECS 走公网明文 HTTP。

**风险：** H6↔JD-ECS 段流量在公网明文传输。包含 auth token、chat 内容、memory 数据。

**为什么 v4.0 接受这个风险：**
- JD-ECS 服务当前已经在公网裸跑（111.228.42.18:8000/8001/19800 无 TLS），H6 反代不比现状更差
- 客户端到 H6 段已加密，token 不会被中间人截获
- H6↔JD-ECS 段是服务器到服务器，攻击面远小于客户端到服务器

### v4.1 升级路径（不在本次范围）

| 方案 | 说明 |
|------|------|
| WireGuard 隧道 | H6↔JD-ECS 建立 WireGuard，后端走隧道 IP，JD-ECS 服务改为只监听隧道 IP |
| JD-ECS 自签 + H6 验证 | JD-ECS 上自签证书，H6 `proxy_pass https://` + `proxy_ssl_verify` |
| JD-ECS 也用 Let's Encrypt | JD-ECS 需要域名指向它（目前只有 IP） |

## §3 前置条件

JD-ECS 上的服务必须监听 `0.0.0.0`（或至少对 H6 公网 IP 开放），否则 H6 从公网连不上。

| 服务 | 端口 | 当前监听 | 需要确认 |
|------|------|---------|---------|
| Go Gateway | 8001 | 需确认 | 必须 `0.0.0.0:8001` |
| Orchestrator | 8000 | 需确认 | 必须 `0.0.0.0:8000` |
| OB | 19800 | 需确认 | 必须 `0.0.0.0:19800` |

**待 H6 确认：** JD-ECS 防火墙/安全组是否放行 8000/8001/19800 给 H6 的公网 IP。如果只开了 22/80/443，需要在 JD-ECS 安全组加规则。

## §4 H6 nginx 配置

在 H6 现有 nginx（已有 `api.upser.pro` 443 配置）上增加 location 块。不替换现有配置，增量添加。

```nginx
# ── http 上下文（map 指令只能在 http 块）──
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 443 ssl;
    server_name api.upser.pro;

    # 现有 Let's Encrypt 证书（H6 已配好，不动）
    ssl_certificate     /etc/letsencrypt/live/api.upser.pro/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.upser.pro/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;

    # ── OB Dashboard (root) ──
    location / {
        proxy_pass http://111.228.42.18:19800;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── Gateway: WebSocket ──
    location /ws {
        proxy_pass http://111.228.42.18:8001;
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
        proxy_pass http://111.228.42.18:8001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── Orchestrator API ──
    location /api/ {
        proxy_pass http://111.228.42.18:8000/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── Memory API ──
    location /memory/ {
        proxy_pass http://111.228.42.18:8000/memory/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── Streaming Gateway (SSE) ──
    location /stream/ {
        proxy_pass http://111.228.42.18:8001/stream/;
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

## §5 客户端改动

### Go 客户端（零改动）

| 组件 | 当前状态 | 改动 |
|------|---------|------|
| `cmd/ob/wsclient.go` | `InsecureSkipVerify: true` | 无（Let's Encrypt 证书不需要 InsecureSkipVerify，但留着无害） |
| `cmd/ob/main.go` | HTTP client | 无 |
| `internal/uasclient/client.go` | InsecureSkipVerify | 无 |

env var 改为：`UA_GATEWAY_URL=wss://api.upser.pro/ws`

### cockpit PWA（零改动）

`src/transport/http.js` 已从 `window.location.protocol` 推导 WS 协议。部署到 `https://api.upser.pro/` 后自动走 wss。正式证书无浏览器警告，PWA 正常安装。

### Tauri Rust（小改动）

`src-tauri/src/lib.rs` 的 `listen_gateway_ws` 当前硬编码 `ws://{host}:8001/ws`。需要：

1. 从 orchestrator URL 配置推导 WS URL
2. Let's Encrypt 证书是系统信任的，不需要 `danger_accept_invalid_certs`（比自签方案少一步）

改动量：~10 行。

## §6 部署步骤

1. **H6 确认前置条件**：JD-ECS 服务监听 `0.0.0.0` + 安全组放行 H6 IP
2. **H6 更新 nginx**：在 `api.upser.pro` 的 443 server 块中增加 location（§4）
3. **H6 验证**：`nginx -t && systemctl reload nginx`
4. **更新客户端 env**：`UA_GATEWAY_URL=wss://api.upser.pro/ws`
5. **端到端验证**：`curl https://api.upser.pro/api/health`

## §7 不做什么

- 不改 JD-ECS 上的 Go/Python 服务代码
- 不在 JD-ECS 上装 nginx 或证书
- 不做 H6↔JD-ECS 段加密（v4.1 WireGuard）
- 不做客户端证书认证
- 不迁服务到 H6

## §8 验收标准

1. `curl https://api.upser.pro/` 返回 OB dashboard HTML
2. `curl https://api.upser.pro/api/health` 返回健康检查
3. `curl https://api.upser.pro/api/agents` 返回 agent 列表
4. cockpit PWA 访问 `https://api.upser.pro/` 无证书警告，建立 wss 连接
5. Tauri 桌面端通过 `wss://api.upser.pro/ws` 连接 Gateway
6. `http://api.upser.pro/` 自动 301 到 `https://api.upser.pro/`（H6 已有）
7. WebSocket 长连接稳定（`proxy_read_timeout 86400s` 生效）
