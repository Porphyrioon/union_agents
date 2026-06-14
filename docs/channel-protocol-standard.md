# UnionAgents 通信协议规范 v1.0

日期：2026-06-14  
状态：生效  
适用：OB、Gateway、ILS CLI、Agent Runtime 之间的所有通信

---

## 1. 通信主线（唯一合法路径）

```text
                    ┌─────────────────────────────────────────┐
                    │              Gateway :8001               │
                    │  auth / connection / routing / replay    │
                    └────────┬────────────────┬───────────────┘
                             │ WSS            │ WSS
                    ┌────────▼──────┐ ┌───────▼──────────────┐
                    │   OB :19800   │ │  Agent Runtime        │
                    │  (client 身份) │ │  (agent 身份)         │
                    │  通讯手台/看板 │ │  ILS ws 通信循环内嵌  │
                    └───────────────┘ └──────────────────────┘
```

**生产态规则：** Agent 本体进程持有通信循环，不允许为每个 Agent 额外启动长期子进程。

---

## 2. 注册握手流程

### 2.1 OB / Client 注册

```
OB → POST /auth/login
     Body: {"username":"admin","password":"..."}
     Response: {"token":"1781443564:253376ae5f..."}

OB → GET /ws?token=<token>
     Upgrade: WebSocket

Gateway → OB: {"type":"welcome","app_id":"xxx","message":"..."}

OB → Gateway: {"type":"client.ready"}

Gateway → OB: {"type":"server:config",...}
```

### 2.2 Agent 注册

```
Agent → POST /auth/login
        Body: {"username":"admin","password":"..."}
        Response: {"token":"..."}

Agent → GET /ws?token=<token>
        Upgrade: WebSocket

Gateway → Agent: {"type":"welcome","app_id":"xxx","message":"..."}

Agent → Gateway: {
  "type": "agent.ready",
  "agent_id": "1778e7c3-9e14-40fb-bba3-a0c675908657",
  "agent_name": "老何",
  "agent_type": "hermes"
}
```

握手完成后 Gateway 将该连接注册到路由表 `agent_id → conn`。

---

## 3. Chat 事件 Schema

### 3.1 OB 发消息给 Agent

**触发：** 老板在 OB 浏览器发送消息

```
OB Frontend → POST /api/chat/send
              Body: {"to_agent":"<agent_uuid>","content":"消息内容"}

OB Backend → POST http://gateway:8001/chat
             Body: {
               "from":            "老板",
               "from_agent_id":   "",
               "target_agent_id": "<agent_uuid>",
               "text":            "消息内容",
               "conv_id":         "ob-main"
             }

Gateway 广播 → Agent WSS:
{
  "type":          "chat",
  "event_id":      "evt_a71010507569c0f8c0ec7c2f",
  "from":          "老板",
  "from_agent_id": "",
  "text":          "消息内容",
  "conv_id":       "ob-main",
  "ts":            "2026-06-14T13:25:00Z"
}
```

### 3.2 Agent 回复给 OB

**触发：** Agent 处理完消息后回复

```
Agent → POST http://gateway:8001/api/gateway/chat
        Body: {
          "from":            "老何",
          "from_agent_id":   "1778e7c3-9e14-40fb-bba3-a0c675908657",
          "target_agent_id": "",
          "text":            "回复内容",
          "conv_id":         "ob-main"
        }

Gateway 广播 → 所有连接（BroadcastToAll，因 target_agent_id 为空）:
{
  "type":          "chat",
  "event_id":      "evt_xxx",
  "from":          "老何",
  "from_agent_id": "1778e7c3-9e14-40fb-bba3-a0c675908657",
  "text":          "回复内容",
  "conv_id":       "ob-main",
  "ts":            "2026-06-14T13:25:02Z"
}

OB WSS handler case "chat" → SSE → 浏览器显示
```

### 3.3 A2A（Agent 发消息给 Agent）

```
Agent A → POST http://gateway:8001/chat
          Body: {
            "from":            "C2",
            "from_agent_id":   "<C2_uuid>",
            "target_agent_id": "<R3_uuid>",
            "text":            "ping",
            "conv_id":         "a2a-c2-r3"
          }

Gateway → BroadcastToApp(<R3_app_id>):
{
  "type":          "chat",
  "event_id":      "evt_xxx",
  "from":          "C2",
  "from_agent_id": "<C2_uuid>",
  "text":          "ping",
  "conv_id":       "a2a-c2-r3"
}

Agent R3 收到后回复（同 3.2，target_agent_id 填 C2_uuid）
```

---

## 4. ILS CLI 调试态协议

**仅用于本地调试和单 Agent 验证，不得作为生产运行方式。**

### 4.1 启动

```bash
ils ws --agent-id <uuid> --agent-name <name> [--agent-type <type>]
```

### 4.2 stdout（事件输出）

每条事件为一行 NDJSON：

```json
{"type":"chat","event_id":"evt_xxx","from":"老板","from_agent_id":"","text":"消息","conv_id":"ob-main","ts":"..."}
```

只输出业务事件，不输出握手过程、心跳、日志。

### 4.3 stderr（状态和日志）

握手过程、连接状态、错误信息输出到 stderr：

```
[ils ws] connecting to ws://localhost:8001/ws
[ils ws] connected, agent_id=1778e7c3-...
[ils ws] ready
[ils ws] disconnected, reconnecting in 3s
```

### 4.4 stdin（回复输入，调试态专用）

Agent 通过 stdin 输入回复（NDJSON 一行一条）：

```json
{"type":"chat:reply","reply_to":"evt_xxx","text":"pong","conv_id":"ob-main"}
```

`ils ws` 将其转换为 `POST /api/gateway/chat` 发送。

**生产态禁止使用 stdin pipe 作为 Agent 回复入口。**

---

## 5. 心跳 / 断线重连

- 心跳间隔：30 秒，由 Gateway 主动发 `{"type":"ping"}`
- 客户端响应：`{"type":"pong"}`
- 断线重连：指数退避，1s → 2s → 4s → ... → 60s 封顶
- 重连后必须重新执行完整握手（`agent.ready` / `client.ready`）

---

## 6. 事件 Ack / Replay

```
接收方处理完事件后发 ack：
{"type":"event:ack","event_id":"evt_xxx"}

处理失败发 nack：
{"type":"event:nack","event_id":"evt_xxx","reason":"..."}

Gateway 记录 delivery 状态，支持对未 ack 事件做 replay（通过 /events/replay 接口）
```

---

## 7. 禁止的通信模式

| 模式 | 状态 | 替代 |
|------|------|------|
| 通过 WS 发 `type:"chat:send"` | **禁止** | HTTP POST `/chat` |
| 通过 Unix socket `inbox.sock` 传消息 | **legacy** | WSS 直推 |
| `inbox.ndjson` / `outbox.ndjson` 文件轮询 | **legacy** | WSS 直推 + POST 回复 |
| Python 脚本作为 Agent 回复代理 | **legacy** | Agent 本体进程直接 POST |
| 每个 Agent 配一个长期 bridge 子进程 | **禁止** | Agent 本体进程持有通信循环 |
| `ils daemon` 作为新接入方式 | **legacy** | `ils ws` |

---

## 8. 当前已验证的链路（2026-06-14）

以下链路已在 JD-ECS 上端到端验证：

```text
OB浏览器 POST /api/chat/send
  → OB backend HTTP POST /chat → Gateway :8001
  → route=gateway.ws.agent_app, target_connected=true
  → 老何 WSS daemon → bridge inbox.sock（legacy，待替换）
  → he_auto_responder.py → outbox.ndjson
  → daemon outbox watcher → POST /api/gateway/chat
  → Gateway BroadcastToAll
  → OB WSS case "chat" → SSE → 浏览器显示
```

**遗留 legacy 部分**（`bridge inbox.sock` + Python responder）需在 `ils ws` 生产形态验收后替换。

---

## 9. 下一步待实现

| # | 内容 | 当前状态 |
|---|------|---------|
| P1 | `ils ws` 替代 `ils daemon` + bridge，老何直接用 `ils ws` 接入 | 未完成 |
| P2 | Agent 本体进程内嵌通信循环（C2/O4/R2/R4） | 未完成 |
| P3 | A2A 消息通过 Gateway 路由到目标 Agent | 未完成 |
| P4 | 清理 `daemon`、`bridge`、Python responder | 待 P1-P3 通过后执行 |

---

*本文档由 CC / 老何 / 小寇署名前为草案，署名后生效。*
