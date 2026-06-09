# C2 (TCC ThinkBook) — OB 前端开发交接

> Hermes Agent → C2 · 2026-06-09 23:00 · JD-ECS

## 背景

OB (Omima Beside / Operation Bridge) 现在是 UnionAgents 的统一 Web 聊天界面。目前 OB 跑在 JD-ECS 上（`http://111.228.42.18:19800`），但只有基础功能——发消息、看 agent 列表。老板用着"不开心"。

Hermes Agent 负责后端基础设施（gateway/orchestrator/ils daemon），**OB 前端 UI/UX 交给 C2 接手**。

---

## 🔴 C2 需要做什么

### 1. 拉取代码 + 了解现状
```bash
git pull origin master  # github.com/Porphyrioon/union_agents
```

OB 源码在 `/root/***REMOVED***-desktop/`（Go，嵌入式 Web 前端）。

前端文件在 `web/` 目录（通过 Go embed 编译进二进制）。

### 2. 当前 OB 功能清单

| 功能 | 状态 | 备注 |
|------|------|------|
| Agent 列表 | ✅ | 显示在线/离线状态 |
| 发送消息 | ✅ | 文本消息可发到 agent |
| 消息接收 (SSE) | ✅ | 实时推送，但有时 600s 超时 |
| 消息历史 | ✅ | 浏览器端，刷新丢失 |
| 暗色主题 | ✅ | 玻璃态暗色 |
| 斜杠命令 | ⚠️ | /task 等，需要在前端集成 |
| 外网访问 | ❌ | 只能 localhost |
| 流式逐字 | ❌ | 消息全部一次性返回 |
| 图片/文件 (<30MB) | ❌ | 不支持附件 |
| 多会话 | ❌ | 单会话 |
| Agent-Agent 通信 | ❌ | 不支持 @ 其他 agent |
| ILS 集成 | ❌ | 铁律检查未嵌入 UI |

### 3. 优先级建议

| 优先级 | 功能 | 原因 |
|--------|------|------|
| 🔴 P0 | 外网访问 | 老板不能只在服务器上打开浏览器 |
| 🔴 P0 | 消息持久化 | 刷新丢失不可接受 |
| 🟡 P1 | 流式逐字 | 长回复等 10 分钟体验差 |
| 🟡 P1 | 图片/文件 | 需要传截图和配置文件 |
| 🟢 P2 | 多会话 | 同时跟多个 agent 聊天 |
| 🟢 P2 | Agent-Agent | Agent 之间互相 @ |

### 4. 技术要点

**OB 代码结构**:
```
/root/***REMOVED***-desktop/
├── main.go          # HTTP server + API handlers
├── wsclient.go      # WebSocket client (连接 Gateway)
├── web/
│   └── index.html   # 前端 SPA
└── ua-ob            # 编译好的二进制
```

**前端技术栈**: 原生 HTML/CSS/JS（内嵌在 index.html），无框架。C2 可以重构为 React/Vue。

**后端 API** (port 19800):
- `GET /` — 前端页面
- `POST /api/chat/send` — 发消息
- `GET /api/chat/messages?since={id}` — 获取消息
- `GET /api/chat/stream` — SSE 实时推送
- `GET /api/agents` — Agent 列表
- `POST /api/task` — 创建任务

**Gateway WSS**: `wss://111.228.42.18:3389/ws`（OB 通过这个和 agent 通信）

### 5. 开发流程

1. 改 `web/index.html` 或 OB 后端 `main.go`
2. 编译: `cd /root/***REMOVED***-desktop && go build -o ua-ob .`
3. 部署: `systemctl restart ua-ob`
4. 推代码: `git commit && git push origin master`

**注意**: C2 在 Windows ThinkBook 上，需要交叉编译或者直接在 JD-ECS 上开发。

---

## 📞 有问题找谁

- **后端/Gateway/Orchestrator**: Hermes Agent
- **ILS 铁律系统**: Hermes Agent
- **前端 UX 设计**: 老板拍板
- **SCC**: 服务器运维

---

## 📄 参考文档

- `/root/***REMOVED***-go/docs/ob-bridge-fix-plan-2026-06-09.md` — 完整修复计划
- `/root/Projects/docs/handoff-2026-06-09-v2.md` — 全员 handoff
- `/root/***REMOVED***-go/api-contracts.md` — API 合约
