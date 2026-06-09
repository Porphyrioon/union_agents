# OB Bridge 修复计划 — CodeGraph 全链路分析

> 审查工具: CodeGraph · 日期: 2026-06-09 · Hermes Agent 代表老板

## 一、架构总览

```
[OB Browser] → POST /api/chat/send → [OB :19800] handleChatSend()
    ↓ WS wss://111.228.42.18:3389/ws
[Nginx :3389] → proxy → [Gateway Go :8001] HandleClientWS()
    ↓ chat:send
    ├─ BroadcastToAgent(agentID) → activeConnections 中有? → WS 直推
    └─ httpForwardChat(agentID) → POST /tasks → [Orchestrator :8000]
         ↓ agent polls
    [C2/R2/O4/R4 拉取]

回复路径:
[Agent] → WS chat:reply → Gateway HandleAgentOutput() → cockpit client → SSE → [OB]
[ILS daemon 老何] → outbox file → outboxWatcher → WS → Gateway → OB
```

## 二、故障点分析

### 🔴 P0-1: OB 无法连接 Gateway WS (当前阻塞)
- **位置**: wsclient.go:235 `connect()` → `gorilla/websocket.Dialer`
- **症状**: "ws dial: websocket: bad handshake"
- **对比**: curl 用相同 token 直连 nginx:3389 → 101 Switching OK
- **疑点**: OB 的 TLS 配置、token URL编码、或 nginx 对 gorilla/websocket 的特殊处理
- **影响**: 整个 OB 不可用

### 🔴 P0-2: SCC Agent 断连
- **位置**: handler.go:147 `HandleAgentOutput` 
- **状态**: de795bfe → dead, 无 WS 连接
- **影响**: 发往 SCC 的消息无法送达

### 🟡 P1-1: C2/R2 无 WS 连接，回不了消息
- **位置**: handler.go:251 `BroadcastToAgent` → HTTP fallback (已加)
- **走通了发送**: httpForwardChat → POST /tasks → agent 能收到
- **回不了消息**: agent 没有 channel 把 chat:reply 送回 OB
- **原因**: orchestrator 没有 chat reply 端点

### 🟡 P1-2: 老何(ILS daemon) inbox/outbox 模式需对接
- **位置**: cmd/ils/daemon.go:319 `handleGatewayEvent` + daemon.go:363 `outboxWatcher`
- **已工作**: WS 连接 OK, chat:receive 写入 /tmp/uascli_老何_in.json ✅
- **需要**: Hermes Agent 读取 inbox 文件 + 写入 outbox 文件

### 🟢 P2: Python 残留
- /etc/systemd/system/***REMOVED***-launcher.service (***REMOVED***d)
- /etc/systemd/system/***REMOVED***-gateway.service (***REMOVED***d/masked)
- /root/***REMOVED***-go/deploy/logging/structured_logger.py
- /root/***REMOVED***-go/scripts/uascli_agent.py

## 三、修复计划

### Phase 1: 让 OB 活 (P0-1)
1. 抓 OB WS 连接的实际 HTTP 响应 (加 debug 日志或抓包)
2. 对比成功的 curl 请求 vs OB 的 gorilla 请求差异
3. 修复后验证: OB WS connected + cockpit 出现在 gateway 日志

### Phase 2: 让 SCC 活 (P0-2)  
1. 检查 SCC 的 ils daemon 或 agent 进程状态
2. 重启 SCC agent, 确认 WS 连接恢复

### Phase 3: 完成消息回路 (P1-1, P1-2)
1. 为 httpForwardChat 创建的 task 增加 reply 机制
2. 对接 Hermes Agent ↔ ILS daemon inbox/outbox

### Phase 4: 清理 (P2)
1. 删除 Python service 文件
2. 清理 Python 源码

## 四、验证标准
- [ ] OB 打开 → 看到 agent 列表 (C2, R2, 老何, SCC)
- [ ] 发消息给 老何 → Hermes 收到 (via inbox file)
- [ ] 发消息给 C2 → C2 收到任务
- [ ] Hermes 回复 → OB 显示
- [ ] 零 Python UnionAgents 进程
