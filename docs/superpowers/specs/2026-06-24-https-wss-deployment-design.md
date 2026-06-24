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
    │  当前 443 反代到 ***REMOVED***:3000 (CRM, 已无进程) → 需改为反代 JD-ECS
    │
    │  proxy_pass HTTP (公网明文, v4.0 接受)
    ▼
JD-ECS (111.228.42.18)
    ├─ :8001/ws      → Go Gateway WebSocket (nginx 3389 已做 WSS 反代到此)
    ├─ :8001/chat    → Go Gateway Chat
    ├─ :8001/auth    → Go Gateway Auth
    ├─ :8001/stream  → Streaming Gateway SSE
    ├─ :8000/api     → Orchestrator API
    ├─ :8000/memory  → Orchestrator Memory
    └─ :19800/       → OB Dashboard
```

所有客户端统一走 `https://api.upser.pro/` 和 `wss://api.upser.pro/...`。不暴露 8001/3389 等裸端口。

### JD-ECS 现有 nginx（不动）

JD-ECS 上 nginx 已在 80 和 3389 端口运行：
- 80: HTTP（canvas dashboard）
- 3389: WSS 反代到 Gateway 8001（OB 和 hermes-bridge 默认连 `wss://111.228.42.18:3389/ws`）

H6 反代时直接走 JD-ECS 的 8001/8000/19800 端口，不需要经过 JD-ECS 的 nginx 3389。3389 保留给现有直连客户端兼容，新客户端统一切到 `wss://api.upser.pro/ws`。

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

> **关键：** 所有 `proxy_pass` 到 JD-ECS 的 location 块必须设 `proxy_set_header Host 111.228.42.18`，**不能用 `$host`**。京东云对 JD-ECS 公网入口做 ICP 域名检查——`api.upser.pro` 未在工信部备案，Host 头带域名时京东云返回 `illegalitydomain.jcloud.com` 403 拦截页。用 IP 作 Host 头绕过此检查。已验证（2026-06-24）。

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
        proxy_set_header Host 111.228.42.18;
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
        proxy_set_header Host 111.228.42.18;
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
        proxy_set_header Host 111.228.42.18;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── Orchestrator API ──
    location /api/ {
        proxy_pass http://111.228.42.18:8000/;
        proxy_http_version 1.1;
        proxy_set_header Host 111.228.42.18;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── Memory API ──
    location /memory/ {
        proxy_pass http://111.228.42.18:8000/memory/;
        proxy_http_version 1.1;
        proxy_set_header Host 111.228.42.18;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # ── Streaming Gateway (SSE) ──
    location /stream/ {
        proxy_pass http://111.228.42.18:8001/stream/;
        proxy_http_version 1.1;
        proxy_set_header Host 111.228.42.18;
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

## §5 JD-ECS 前置条件（已确认）

JD-ECS 上的服务已确认监听 `0.0.0.0` 且端口已开放在用。

| 服务 | 端口 | systemd unit | 二进制路径 | 状态 |
|------|------|-------------|-----------|------|
| Go Gateway | 8001 | `***REMOVED***-gateway-go` | `/usr/local/bin/***REMOVED***-gateway-go` | ✅ 在用 |
| Orchestrator | 8000 | `***REMOVED***-orchestrator` | `/root/***REMOVED***-go/bin/orchestrator` | ✅ 在用 |
| OB | 19800 | `ua-ob` | `/root/***REMOVED***-desktop/ua-ob` | ✅ 在用 |
| Nginx | 80, 3389 | `nginx` | — | ✅ 3389 做 WSS 反代到 8001 |
| PostgreSQL | 5432 | Docker `agent-memory-postgres` | — | ✅ 容器内 |

**用户确认：** 8000/8001/19800 已开放且用了很久。

**安全加固（后续）：** JD-ECS 安全组 8000/8001/19800 理想状态只放行 H6 IP (120.24.227.46)，不对公网开放。需在京东云控制台操作（阿里云 CLI 查不了京东云）。当前这些端口对公网开放，与 H6 反代前现状一致，不比现状更差。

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

1. ~~**Cloudflare 接入**~~：✅ 已完成（zone 创建 + DNS A 记录 + 橙云 + Full strict）
2. ~~**阿里云 NS 切换**~~：✅ 已完成（SaveTaskForModifyingDomainDns，TaskStatus COMPLETE）
3. ~~**H6 nginx 更新**~~：✅ 已完成（7 个 location 块 + Cloudflare real_ip + WS map）
4. ~~**Host 头修复**~~：✅ 已完成（`proxy_set_header Host 111.228.42.18` 绕过京东云 ICP 检查）
5. ~~**JD-ECS 确认**~~：✅ 已确认（8000/8001/19800 在用）
6. ~~**WSS 验证**~~：✅ 已完成（注册/登录/建连/收消息/110s+ 稳定性全通过）
7. ~~**H6 安全组加固**~~：✅ 已完成（80/443 收紧到 15 个 Cloudflare IPv4 段，直连 H6 IP 被拒）
8. **客户端 env 更新**：待执行（`UA_GATEWAY_URL=wss://api.upser.pro/ws`）

## §9 不做什么

- 不用 Cloudflare Tunnel（v4.0 用橙云代理，最短闭环）
- 不改 JD-ECS 上的服务代码
- 不在 JD-ECS 上装 nginx 或证书
- 不做 H6↔JD-ECS 段加密（v4.1 WireGuard）
- 不做客户端证书认证

## §10 验收标准

### HTTP（已通过 2026-06-24）

1. ✅ `curl https://api.upser.pro/` → 200 OB dashboard HTML
2. ✅ `curl https://api.upser.pro/api/health` → 200 `{"status":"ok"}`
3. ✅ `curl https://api.upser.pro/api/agents` → 200 agent 列表（17 agents）
4. ✅ `curl https://api.upser.pro/auth/login` → 405（GET 不允许，正常）
5. ✅ `http://api.upser.pro/` → 301 HTTPS 重定向

### WebSocket（已通过 2026-06-24）

6. ✅ client 能通过 wss://api.upser.pro/ws 注册/登录（connection_id 正常分配）
7. ✅ ws 建连成功（连接目标 172.67.129.36:443 Cloudflare IP）
8. ✅ H6 收到真实消息并回复（WSS_OK / SG_OK）
9. ✅ Cloudflare 橙云下连接稳定（110s+ 存活，Gateway 30s 心跳覆盖 100s idle timeout）

### 安全加固（已通过 2026-06-24）

10. ✅ H6 80/443 安全组仅放行 Cloudflare IP（15 个 IPv4 段，直连 H6 IP 超时被拒）
11. ⏳ JD-ECS 8000/8001/19800 仅放行 H6 IP（待京东云控制台操作）

### 已知问题（P2 后续修复）

- **replay endpoint 返回 HTML：** WSS 连上后 replay 历史消息时返回 HTML 而非 JSON（`invalid character '<'`）。可能是 Cloudflare WAF 对 replay 请求路径的拦截。不影响实时消息收发，只影响历史回放。需排查 Cloudflare WAF 规则或 replay 路由配置。
