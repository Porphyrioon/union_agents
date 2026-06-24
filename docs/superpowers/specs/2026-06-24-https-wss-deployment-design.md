# HTTPS/WSS 部署设计 — Cloudflare + H6 TLS 前门反代 JD-ECS

**日期：** 2026-06-24
**状态：** DRAFT（v3 — 加 Cloudflare 层）
**决策：** Cloudflare 橙云 → H6 nginx (api.upser.pro, Let's Encrypt) → JD-ECS (111.228.42.18)

---

## §0 目标

让 cockpit PWA 和 Tauri 桌面端通过正式域名 + Let's Encrypt 证书 + Cloudflare 防护的链路访问 UnionAgents 服务。三层架构各司其职：

| 层 | 节点 | 职责 |
|----|------|------|
| L1 Cloudflare | 橙云代理 | DDoS 防护、WAF、速率限制、Bot 防护、隐藏 H6 真实 IP |
| L2 H6 nginx | `api.upser.pro` (120.24.227.46) | TLS termination (Let's Encrypt) + path-based 反代 |
| L3 JD-ECS | 111.228.42.18 | Gateway(8001) / Orchestrator(8000) / OB(19800) 业务服务 |

### 为什么三层而不是两层

- Cloudflare 隐藏 H6 真实 IP，JD-ECS 更深一层不直接暴露给用户
- Cloudflare 提供 WAF / 速率限制 / Bot 防护，H6 自己配太重
- 后续可加 Cloudflare Access 做管理路径登录门禁
- 不用 Cloudflare Tunnel（多引入 cloudflared 守护进程，当前最短闭环是橙云 + nginx）

### 为什么不迁服务到 H6

JD-ECS 上 Gateway/OB/Orchestrator/PostgreSQL 已稳定运行。迁移成本高且无收益。

## §1 架构

```
用户/OB/PWA/Tauri
    │
    │  HTTPS/WSS:443
    ▼
Cloudflare 橙云代理 (api.upser.pro)
    │  SSL: Full (strict)
    │  WAF + 速率限制 + Bot 防护
    │
    ▼  HTTPS:443
H6 Nginx (120.24.227.46, Let's Encrypt)
    │  TLS termination + path-based proxy
    │
    │  proxy_pass HTTP (公网明文, v4.0 接受)
    ▼
JD-ECS (111.228.42.18)
    ├─ :8001/ws      → Go Gateway WebSocket
    ├─ :8001/chat    → Go Gateway Chat
    ├─ :8001/auth    → Go Gateway Auth
    ├─ :8001/stream  → Streaming Gateway SSE
    ├─ :8000/api     → Orchestrator API
    ├─ :8000/memory  → Orchestrator Memory
    └─ :19800/       → OB Dashboard
```

所有客户端统一走 `https://api.upser.pro/` 和 `wss://api.upser.pro/...`。不暴露 8001/3389 等裸端口。

## §2 Cloudflare 配置

### DNS

| 记录 | 类型 | 值 | 代理 |
|------|------|-----|------|
| api.upser.pro | A | 120.24.227.46 | 橙云（Proxied） |

NS 当前是阿里云 `dns21/22.hichina.com`。需要把 `upser.pro` 的 NS 切到 Cloudflare 分配的 NS，然后在 Cloudflare 管理 DNS。

### SSL/TLS

| 设置 | 值 | 说明 |
|------|-----|------|
| 加密模式 | Full (strict) | Cloudflare 验证 H6 的 Let's Encrypt 证书 |
| 最低 TLS | 1.2 | |
| 自动 HTTPS 重写 | On | |
| HSTS | On | |

### WebSocket

Cloudflare 默认支持 WebSocket，无需额外配置。但 `proxy_read_timeout` 要注意：Cloudflare 免费版 WebSocket 空闲超时 100s，Pro 版 600s。Gateway 的 30s 心跳在免费版内安全。

### 防护（推荐先加）

| 功能 | 路径 | 说明 |
|------|------|------|
| WAF | 全局 | 托管规则集 |
| 速率限制 | `/api/*`, `/auth/*` | 防暴力破解 |
| Bot 防护 | 全局 | 免费版有基础 Bot Fight Mode |
| Cloudflare Access | `/auth/*` 管理路径 | 零信任登录门禁（后续加） |

## §3 H6 nginx 配置

H6 已有 `api.upser.pro` 443 配置 + Let's Encrypt 证书。增量添加 location 块。

```nginx
# ── http 上下文 ──
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

# Cloudflare 真实 IP 还原
set_real_ip_from 173.245.48.0/20;
set_real_ip_from 103.21.244.0/22;
set_real_ip_from 103.22.200.0/22;
set_real_ip_from 103.31.4.0/22;
set_real_ip_from 141.101.64.0/18;
set_real_ip_from 108.162.192.0/18;
set_real_ip_from 190.93.240.0/20;
set_real_ip_from 188.114.96.0/20;
set_real_ip_from 197.234.240.0/22;
set_real_ip_from 198.41.128.0/17;
set_real_ip_from 162.158.0.0/15;
set_real_ip_from 104.16.0.0/13;
set_real_ip_from 104.24.0.0/14;
set_real_ip_from 172.64.0.0/13;
set_real_ip_from 131.0.72.0/22;
real_ip_header CF-Connecting-IP;

server {
    listen 443 ssl;
    server_name api.upser.pro;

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

## §4 H6 安全组现状与加固

### 当前安全组规则（sg-wz9csdgs5847jhcilmen）

| 端口 | 协议 | 来源 | 说明 |
|------|------|------|------|
| 22 | TCP | 0.0.0.0/0 | SSH |
| 80 | TCP | 0.0.0.0/0 | HTTP |
| 443 | TCP | 0.0.0.0/0 | HTTPS |
| 3389 | TCP | 0.0.0.0/0 | RDP |
| 5000-5010 | TCP | 0.0.0.0/0 | CRM 等 |
| 8080 | TCP | 0.0.0.0/0 | 备用 |
| ICMP | - | 0.0.0.0/0 | - |

### 加固建议（Cloudflare 接入后）

80/443 的来源从 `0.0.0.0/0` 收紧为**仅 Cloudflare IP 段**。这样 H6 真实 IP 不被直接访问，所有流量必须经过 Cloudflare。

Cloudflare IP 段已在 nginx `set_real_ip_from` 中列出，安全组规则同步使用这些 CIDR。

22（SSH）和 3389（RDP）保持 `0.0.0.0/0` 或收紧为管理 IP，不在本次改动范围。

## §5 JD-ECS 前置条件

JD-ECS 上的服务必须监听 `0.0.0.0` 且安全组放行 H6 公网 IP (120.24.227.46)。

| 服务 | 端口 | 需确认 |
|------|------|--------|
| Go Gateway | 8001 | 监听 0.0.0.0 + JD-ECS 安全组放行 120.24.227.46 |
| Orchestrator | 8000 | 同上 |
| OB | 19800 | 同上 |

**待确认：** H5 正在尝试 SSH 到 JD-ECS 跑 `ss -tlnp | grep -E '8000|8001|19800'`。JD-ECS 是京东云 ECS，阿里云 accessKey 查不了它的安全组——需要京东云控制台或 SSH 确认。

理想状态：JD-ECS 安全组 8000/8001/19800 只放行 H6 IP (120.24.227.46)，不对公网开放。

## §6 H6 ↔ JD-ECS 后端连接

### v4.0：公网 HTTP（明文）

H6 nginx TLS termination 后到 JD-ECS 走公网明文 HTTP。

**风险：** H6↔JD-ECS 段流量在公网明文传输。

**为什么接受：**
- JD-ECS 服务当前已在公网裸跑，H6 反代不比现状更差
- 客户端到 Cloudflare 到 H6 段已加密
- JD-ECS 安全组收紧到只放行 H6 IP 后，攻击面大幅收窄

### v4.1 升级路径

| 方案 | 说明 |
|------|------|
| WireGuard 隧道 | H6↔JD-ECS 建立 WireGuard，后端走隧道，JD-ECS 只监听隧道 IP |
| JD-ECS 自签 + H6 验证 | `proxy_pass https://` + `proxy_ssl_verify` |

## §7 客户端改动

### Go 客户端（零改动）

env var 改为：`UA_GATEWAY_URL=wss://api.upser.pro/ws`

`InsecureSkipVerify` 留着无害（Let's Encrypt 证书不需要它，但留着不报错）。

### cockpit PWA（零改动）

`src/transport/http.js` 从 `window.location.protocol` 推导 WS 协议。部署到 `https://api.upser.pro/` 后自动走 wss。正式证书 + Cloudflare，无浏览器警告。

### Tauri Rust（小改动）

`listen_gateway_ws` 硬编码 `ws://{host}:8001/ws`，改为从配置推导 WS URL。Let's Encrypt 是系统信任证书，不需要 `danger_accept_invalid_certs`。

改动量：~10 行。

## §8 部署步骤

1. **Cloudflare 接入**：把 `upser.pro` NS 切到 Cloudflare，`api.upser.pro` A 记录指向 120.24.227.46 开橙云
2. **Cloudflare SSL**：设 Full (strict)
3. **H6 nginx 更新**：增量加 location 块 + Cloudflare 真实 IP 还原（§3）
4. **H6 验证**：`nginx -t && systemctl reload nginx`
5. **JD-ECS 确认**：服务监听 0.0.0.0 + 安全组放行 H6 IP（待 H5/SSH 确认）
6. **H6 安全组加固**：80/443 收紧到 Cloudflare IP 段
7. **客户端 env 更新**：`UA_GATEWAY_URL=wss://api.upser.pro/ws`
8. **端到端验证**：`curl https://api.upser.pro/api/health`

## §9 不做什么

- 不用 Cloudflare Tunnel（v4.0 用橙云代理，最短闭环）
- 不改 JD-ECS 上的服务代码
- 不在 JD-ECS 上装 nginx 或证书
- 不做 H6↔JD-ECS 段加密（v4.1 WireGuard）
- 不做客户端证书认证

## §10 验收标准

1. `curl https://api.upser.pro/` 返回 OB dashboard HTML
2. `curl https://api.upser.pro/api/health` 返回健康检查
3. `curl https://api.upser.pro/api/agents` 返回 agent 列表
4. cockpit PWA 访问 `https://api.upser.pro/` 无证书警告，建立 wss 连接
5. Tauri 桌面端通过 `wss://api.upser.pro/ws` 连接 Gateway
6. `http://api.upser.pro/` 自动 301 到 HTTPS（Cloudflare + H6 双层）
7. WebSocket 长连接稳定（Gateway 30s 心跳 < Cloudflare 100s 空闲超时）
8. H6 80/443 安全组仅放行 Cloudflare IP（直连 H6 IP 443 被拒）
9. JD-ECS 8000/8001/19800 仅放行 H6 IP（直连 JD-ECS 端口被拒）
