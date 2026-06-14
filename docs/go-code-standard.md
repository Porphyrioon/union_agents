# UnionAgents Go 代码规范 v1.0

日期：2026-06-14  
状态：生效  
适用：`/root/***REMOVED***-go/` 和 `/root/***REMOVED***-desktop/` 下所有 Go 代码

---

## 1. 组件职责边界（不可越界）

### 1.1 Gateway（`:8001`）

**职责：**

- 身份认证（`POST /auth/login`，`POST /register/client`，`POST /register/agent`）
- 维护 WebSocket 长连接（`GET /ws`）
- 维护 `agent_id → 连接` 路由表
- 转发 chat / task 事件（`POST /chat`，`POST /api/gateway/chat`）
- 事件 replay 和 delivery 记录

**禁止：**

- 执行 Agent 业务逻辑
- 存储业务状态（任务状态、Agent 工作内容）
- 直接调用 Orchestrator 的内部接口（只允许接收注册 / 推送路由变更）

### 1.2 Orchestrator（`:8000`）

**职责：**

- Agent 注册 / 心跳 / 状态
- Task 生命周期管理（创建、分配、完成、失败）
- Agent lease / scanner

**禁止：**

- 直接向 Agent 推送消息（通过 Gateway 路由）
- 持有 WebSocket 连接

### 1.3 OB（`:19800`，`/root/***REMOVED***-desktop/`）

**职责：**

- 老板的通讯手台和看板
- 代理前端 HTTP 请求到 Orchestrator / Gateway
- 维护一条 WSS 长连接到 Gateway（client 身份）
- 接收 Gateway 推送的事件（`type: "chat"`）→ SSE 广播到浏览器
- 发送消息：`POST /api/chat/send` → HTTP POST 到 Gateway `/chat`

**禁止：**

- 直接执行 Agent 任务
- 通过 WS 发送 `chat:send` 类型消息（Gateway WS 只处理控制消息）
- 持有 Agent 状态（只做缓存，以 Orchestrator 为权威）

### 1.4 ILS CLI（`/root/***REMOVED***-go/cmd/ils/`）

**职责：**

- Agent 暗线通信入口
- `ils ws`：HTTP 登录 → Agent 注册 → WSS 长连接 → ready 握手 → 事件 stdout 输出
- `ils chat send`：一次性发送消息
- `ils check` / `ils status` / `ils doctor`：诊断原子命令

**禁止：**

- 包含业务逻辑（不判断 Agent 要做什么）
- 启动长期 bridge / socket / Python watcher 子进程
- 维护 `inbox.ndjson`、`outbox.ndjson`、`inbox.sock` 作为主流程

---

## 2. Chat 消息统一字段

所有经过 Gateway 的 chat 消息必须遵循以下字段：

### Gateway 广播格式（WS 推送到 OB / Agent）

```json
{
  "type": "chat",
  "event_id": "evt_xxx",
  "from": "老板",
  "from_agent_id": "",
  "text": "消息内容",
  "conv_id": "ob-main",
  "ts": "2026-06-14T13:00:00Z"
}
```

### OB → Gateway 发送格式（HTTP POST /chat）

```json
{
  "from": "老板",
  "from_agent_id": "",
  "target_agent_id": "1778e7c3-9e14-40fb-bba3-a0c675908657",
  "text": "消息内容",
  "conv_id": "ob-main"
}
```

### Agent → Gateway 回复格式（HTTP POST /api/gateway/chat）

```json
{
  "from": "老何",
  "from_agent_id": "1778e7c3-9e14-40fb-bba3-a0c675908657",
  "target_agent_id": "",
  "text": "回复内容",
  "conv_id": "ob-main"
}
```

**禁止字段：** `content`（用 `text`）、`from_agent`（用 `from_agent_id`）、`to_agent`（用 `target_agent_id`）

---

## 3. HTTP 端点合约

所有 HTTP 端点必须在代码注释或 `api-contracts.md` 中声明。

已固定端点：

| 服务 | 方法 | 路径 | 用途 |
|------|------|------|------|
| Gateway | POST | `/auth/login` | 获取 token |
| Gateway | POST | `/register/client` | OB 注册 |
| Gateway | POST | `/register/agent` | Agent 注册 |
| Gateway | GET | `/ws` | WSS 长连接（?token=...） |
| Gateway | POST | `/chat` | 外部发消息（OB / Agent 均可） |
| Gateway | POST | `/api/gateway/chat` | Agent 回复（daemon 兼容路径） |
| Orchestrator | GET | `/agents` | Agent 列表 |
| Orchestrator | GET | `/tasks` | Task 列表 |
| OB | POST | `/api/chat/send` | 前端发消息 |
| OB | GET | `/api/chat/messages` | 消息历史轮询 |
| OB | GET | `/api/chat/stream` | SSE 实时推送 |

---

## 4. 禁止的代码模式

```go
// ❌ 通过 WS 发 chat（Gateway WS 只处理控制消息）
conn.WriteMessage(1, []byte(`{"type":"chat:send",...}`))

// ✅ 通过 HTTP POST 发 chat
httpClient.Post(gatewayHTTP+"/chat", "application/json", body)
```

```go
// ❌ 只匹配旧的 chat:reply（Gateway 实际发 type:"chat"）
case "chat:reply":

// ✅ 同时匹配
case "chat", "chat:reply":
```

```go
// ❌ 依赖 bridge dir 的 socket 文件
writeBridgeInbox(cfg.BridgeDir, msg)

// ✅ 直接通过 WSS 向 Agent 推送
gateway.BroadcastToApp(appID, payload)
```

---

## 5. 代码文件组织

```text
cmd/
  gateway/main.go    — Gateway 主程序（只做路由/连接）
  orchestrator/      — Orchestrator 主程序（只做任务/注册）
  ils/
    main.go          — ILS CLI 入口
    ws.go            — ils ws 主线实现
    chat.go          — ils chat send
    bridge_chat.go   — legacy bridge（标记 deprecated）
    daemon.go        — legacy daemon（标记 deprecated）
```

legacy 文件必须在文件头注明：

```go
// DEPRECATED: legacy bridge mode. Do not use for new agent integrations.
// Will be removed after ils ws is validated in production.
```

---

## 6. 服务端部署规则

改动后必须执行：

```bash
cd /root/***REMOVED***-go && go build ./... # 验证编译
systemctl restart <unit>                  # 重启受影响单元
journalctl -u <unit> -n 20 --no-pager    # 确认启动正常
```

systemd 单元清单：

| 单元 | 对应进程 | 端口 |
|------|---------|------|
| `***REMOVED***-gateway.service` | Gateway | 8001 |
| `***REMOVED***-orchestrator.service` | Orchestrator | 8000 |
| `ua-ob.service` | OB | 19800 |
| `***REMOVED***-ils-daemon.service` | ILS daemon（legacy） | — |
| `hermes-auto-responder.service` | Python responder（legacy） | — |

---

*本文档由 CC / 老何 / 小寇署名前为草案，署名后生效。*
