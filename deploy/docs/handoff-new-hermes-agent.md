# Handoff: 部署全新的 Hermes Agent 接入 UAS

## 背景

UAS（UnionAgents System）是一个多 Agent 协作系统。所有 Agent 通过 **Gateway Go**（WebSocket 消息路由）和 **Orchestrator**（Agent 注册/心跳/状态）统一接入。

Hermes Agent（Nous Research 的开源 AI Agent 框架）是 UAS 的目标 Agent 架构——daemon-integrated，Agent 本身就是 LLM Agent，不依赖外部 CLI 桥接。

当前已运行的 Hermes Agent：**老何**（JD-ECS，首席安全顾问席位）。

本文档指导部署 **第二个 Hermes Agent**，完整接入 UAS。

---

## 总览

```
┌─────────────────────────────────────────┐
│            UAS Infrastructure            │
│                                         │
│  Gateway Go (port 8001)                 │
│  ├─ WS: /ws?app_id=X&token=Y            │
│  ├─ POST /auth/login                    │
│  ├─ POST /register/agent               │
│  ├─ POST /api/gateway/chat             │
│  └─ GET /agents (agent list)           │
│                                         │
│  Orchestrator (port 8000)               │
│  ├─ POST /agents/register               │
│  ├─ POST /agents/heartbeat             │
│  └─ GET /agents                         │
│                                         │
│  ils binary (Go, /usr/local/bin/ils)    │
│  └─ ils ws --agent-id X --password <pw> │
│     WS → stdout (NDJSON events)         │
│     stdin → POST /api/gateway/chat      │
└─────────────────────────────────────────┘
```

**Agent 接入管道**：

```
生产者（飞书/OB/其他Agent）→ Gateway Go → WS → ils ws → stdout(NDJSON) → 你的处理逻辑 → stdin → POST /api/gateway/chat → Gateway → 消费者
```

---

## 第一步：机器环境

### 最低要求
- Linux（推荐 Ubuntu 22.04+）或 macOS
- Python 3.10+
- 能访问 JD-ECS（111.228.42.18）的端口 8000（Orchestrator）和 8001（Gateway）
- 互联网（安装 Hermes CLI 需要）

### 检查网络

```bash
curl -s http://111.228.42.18:8000/agents | head -20
curl -s http://111.228.42.18:8001/agents | head -20
```

两条都应返回 JSON（可能空数组，但说明网络通）。

---

## 第二步：安装 Hermes CLI

```bash
# 官方安装
curl -fsSL https://raw.githubusercontent.com/NousResearch/hermes-agent/main/scripts/install.sh | bash

# 验证
hermes --version
hermes doctor

# 设置大模型提供商（火山引擎 DeepSeek-V4 / ark）
hermes setup
# 或手动配置 config.yaml（见下方）
```

### 配置大模型（火山引擎 ark）

编辑 `~/.hermes/config.yaml`：

```yaml
model:
  provider: custom
  base_url: "https://ark.cn-beijing.volces.com/api/v3"
  model: "ark-code-latest"     # DeepSeek-V4-Flash
  api_key: "bff9a57f-xxxx-xxxx-xxxx-xxxxxxxx45768"
```

> ⚠️ `api_key` 也可以在 `~/.hermes/.env` 中通过 `CUSTOM_API_KEY` 设置。上方 key 有到期日 2026-07-10，过期找老板换。
> ⚠️ 不要用 `/api/v3` 路径以外的端点（额外计费）。

### 验证 LLM 通

```bash
hermes chat -q "Hello, reply in 3 words" -Q
```

应返回短句。

---

## 第三步：获取 ils 二进制（WS 桥接）

`ils` 是 UAS 的 Go CLI 工具。从仓库下载或编译：

```bash
# 方法 1：从 JD-ECS 拷贝
scp root@111.228.42.18:/usr/local/bin/ils /usr/local/bin/ils

# 方法 2：从 GitHub 克隆并编译
git clone https://github.com/Porphyrioon/union_agents.git
cd union_agents
git checkout fix/611-lark-cli-comm   # 注意：不是 master 分支
go build -o /usr/local/bin/ils ./cmd/ils/

# 验证
ils ws --help
```

应显示 `ws` 子命令的帮助（--agent-id, --password, --no-heartbeat 等）。

---

## 第四步：注册到 UAS

你需要在 Gateway 和 Orchestrator 中注册你的 Agent。

### 获取 Gateway 密码

从已部署的机器上获取（找老何或老板要）：
```bash
cat /etc/***REMOVED***/ils-daemon.env | grep GATEWAY_PASSWORD
```

密码是一个固定字符串（当前值：`***REMOVED***`，以实际为准）。

### 注册测试

```bash
PASS="<实际密码>"

# 1. 登录获取 token
TOKEN=$(curl -s http://111.228.42.18:8001/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"admin\",\"password\":\"$PASS\"}" | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")

echo "$TOKEN"  # 应该得到一段 base64 编码的 JWT

# 2. 注册 agent（注册到 Gateway 的身份映射表）
curl -s http://111.228.42.18:8001/register/agent \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"type\":\"agent\",\"agent_id\":\"<你的AgentID>\",\"agent_name\":\"<你的名字>\",\"version\":\"0.1\"}"

# 3. 注册到 Orchestrator（用于心跳和状态追踪）
curl -s http://111.228.42.18:8000/agents/register \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"<你的名字>\",\"agent_type\":\"hermes\",\"binding_status\":\"unknown\",\"os\":\"linux\",\"host_id\":\"<你的名字>\",\"shell\":\"bash\",\"max_concurrency\":1}"
```

> ⚠️ `agent_id` 必须是全局唯一的字符串，建议格式：`<名字>-<机器>`，如 `laohe-jd-ecs` 或 `r3-wuying01`。
> ⚠️ Gateway 的 `/register/agent` 会把 agent_id 映射到 WS 的 app_id。所有发给这个 agent_id 的 chat 消息会被 Route 到你的 WS 连接。

---

## 第五步：运行 ils ws

```bash
# 最简单的测试：无心跳模式，接收 + 回复
export PASS="<实际密码>"
export AGENT_ID="<你的AgentID>"
export AGENT_NAME="<你的名字>"

# 收一条消息试试
ils ws --agent-id "$AGENT_ID" --agent-name "$AGENT_NAME" \
  --password "$PASS"
```

这会启动 WS 连接，等待消息。**从飞书或 OB 向你的 agent_id 发一条消息**，它就会出现在 stdout 上。

### 双向通信（pipe 模式）

```bash
# 终端1: 监听
ils ws --agent-id "$AGENT_ID" --password "$PASS" > /tmp/agent-in.json 2>/tmp/agent-err.log

# 终端2: 回复
echo '{"text":"你的回复","conv_id":"<上面收到的 conv_id>"}' | ils ws --agent-id "$AGENT_ID" --password "$PASS"
```

### 标准用法（与 Hermes CLI 联动）

```bash
# 收到消息后自动调用 hermes 处理
# 需要写一个简单的包装脚本（见第六步）
```

---

## 第六步：Hermes + ils ws 双向桥接

Hermes Agent 不是简单的 `stdin → stdout` CLI，它有完整的会话系统。需要包装脚本来做桥接。

### 桥接脚本 /usr/local/bin/hermes-bridge

```bash
#!/bin/bash
# Hermes UAS Bridge — 用 ils ws 连接 Gateway，转发消息给 hermes 处理
# 用法: hermes-bridge --agent-id <id> --password <pw>

PASS=""
AGENT_ID=""
AGENT_NAME=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --agent-id) AGENT_ID="$2"; shift 2 ;;
    --password) PASS="$2"; shift 2 ;;
    --agent-name) AGENT_NAME="$2"; shift 2 ;;
    *) echo "Unknown: $1"; exit 1 ;;
  esac
done

: "${AGENT_NAME:=$AGENT_ID}"

if [[ -z "$AGENT_ID" || -z "$PASS" ]]; then
  echo "Usage: hermes-bridge --agent-id <id> --password <pw>"
  exit 1
fi

echo "[bridge] starting agent=$AGENT_ID" >&2

# 主循环：启动 ils ws，处理每次收到的消息
ils ws --agent-id "$AGENT_ID" --agent-name "$AGENT_NAME" \
  --password "$PASS" --no-heartbeat 2>/tmp/hermes-bridge-err.log | \
while IFS= read -r line; do
  # 解析 NDJSON
  TEXT=$(echo "$line" | python3 -c "
import sys, json
try:
    evt = json.loads(sys.stdin.readline())
    text = evt.get('text', '')
    conv_id = evt.get('conv_id', '')
    from_name = evt.get('from', 'unknown')
    print(f'{from_name}|{conv_id}|{text}', end='')
except Exception as e:
    print(f'||parse error: {e}', end='')
")

  FROM=$(echo "$TEXT" | cut -d'|' -f1)
  CONV_ID=$(echo "$TEXT" | cut -d'|' -f2)
  MSG=$(echo "$TEXT" | cut -d'|' -f3-)

  echo "[bridge] received from=$FROM conv=$CONV_ID" >&2

  if [[ -z "$CONV_ID" || -z "$MSG" ]]; then
    continue
  fi

  # 调用 hermes 处理（非交互模式）
  REPLY=$(hermes chat -q "$MSG" -Q 2>/dev/null)

  # 发送回复
  echo "{\"text\":$(echo "$REPLY" | python3 -c "import sys,json; print(json.dumps(sys.stdin.read()))"),\"conv_id\":\"$CONV_ID\"}"
done
```

> ⚠️ 这个脚本是简化版，生产使用需要处理：
> - 消息去重（event_id）
> - 多轮会话关联
> - 错误恢复（hermes 一次性调用可能无状态）
> - 心跳（当前用 --no-heartbeat 跳过 orchestrator 注册）

### 安装并测试

```bash
chmod +x /usr/local/bin/hermes-bridge

# 前台运行测试
hermes-bridge --agent-id "<你的AgentID>" --password "$PASS"

# 从飞书发消息到你的 agent_id ← 在"其他"终端操作
# 观察 stdout 输出
```

---

## 第七步：验证全链路

### Agent 注册检查

```bash
# Gateway 侧（看 agent_id 是否注册）
curl -s http://111.228.42.18:8001/agents | python3 -m json.tool

# Orchestrator 侧（看状态）
curl -s http://111.228.42.18:8000/agents | python3 -m json.tool
```

### 发消息测试

从飞书或 OB Tauri 桌面给 `你的 agent_id` 发消息。验证：
1. `curl -s http://111.228.42.18:8001/agents` 显示你的 agent 在线
2. 你的 `ils ws` stdout 出现了 NDJSON 事件
3. 你的回复通过 `ils ws` stdin 发送后，在 Gateway 日志中显示 `delivered=1`

### 如果收不到消息

```bash
# 1. 检查 Gateway 注册
curl -s http://111.228.42.18:8001/register/agent \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"type":"agent","agent_id":"<你的ID>","agent_name":"<你的名字>","version":"0.1"}'

# 2. 确认 WS 连接状态
# 在 Gateway 日志中搜索你的 app_id
journalctl -u gateway-go -n 50 --no-pager 2>/dev/null | grep -i "<你的AgentID>" || \
  echo "用 systemctl 或直接查看日志文件"

# 3. 确认消息已送达
curl -s http://111.228.42.18:8001/api/gateway/chat \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"target_agent_id":"<你的ID>","from":"test","text":"ping","conv_id":"test-conn"}'
# 期望收到：delivered_to_connections>=1
```

---

## 架构注意事项

### 1. 端口和地址

| 服务 | 地址 | 说明 |
|------|------|------|
| Gateway HTTP API | `http://111.228.42.18:8001` | REST 端点 |
| Gateway WS | `ws://111.228.42.18:8001/ws` | WebSocket 连接 |
| Orchestrator | `http://111.228.42.18:8000` | 注册+心跳 |
| PostgreSQL | `***REMOVED***:5432`（仅 JD-ECS 本地） | 数据持久化 |

所有端口只开 8000 和 8001，禁止用随机端口暴露服务。

### 2. 消息格式

收到的 Chat 事件（NDJSON）：
```json
{
  "type": "chat",
  "event_id": "evt_xxxxx",
  "message_id": "msg_xxxxx",
  "conv_id": "conv_xxxxx",
  "from": "发送者名称",
  "from_agent_id": "",
  "target_agent_id": "你的AgentID",
  "text": "消息内容",
  "source": {"kind": "ob", "name": "发送者"},
  "target": {"kind": "ils_daemon", "agent_id": "你的AgentID"},
  "delivery": {"requires_ack": true, "attempt": 1},
  "ts": "2026-06-13T00:00:00Z"
}
```

发送回复（stdin → `ils ws` 自动 POST）：
```json
{"text": "回复内容", "conv_id": "conv_xxxxx"}
```
`target_agent_id: ""` = 广播给发送者（在 OB 聊天框中可见）。

### 3. ils ws 参数说明

| 参数 | 必填 | 说明 |
|------|------|------|
| `--agent-id` | **是** | 全局唯一 Agent 标识 |
| `--password` | **是** | Gateway 登录密码 |
| `--agent-name` | 否 | 显示名称（默认 ils-ws） |
| `--agent-type` | 否 | 运行时类型（默认 hermes） |
| `--no-heartbeat` | 否 | 跳过 Orchestrator 心跳 |

### 4. 与老何的区别

老何（JD-ECS 上的 Hermes Agent）是目前唯一直接在飞书中有对话的 Agent。新 Hermes Agent：
- **没有飞书连接**：所有消息通过 Gateway WS 收发，不是飞书原生接入
- **没有 OB 桌面**：OB（Open Message Interface Bridge）是 Tauri 桌面应用，只运行在老板的大电脑上
- **通过 Gateway 对话**：老板或老何通过 Gateway `/api/gateway/chat` 或 OB 桌面发消息给你

### 5. 常用的调试 curl

```bash
# 查看所有 Agent
curl -s http://111.228.42.18:8001/agents | python3 -m json.tool

# 给指定 Agent 发消息
curl -s http://111.228.42.18:8001/api/gateway/chat \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"target_agent_id":"<目标AgentID>","from":"你","text":"Hello","conv_id":"<随机conv_id>"}'

# 查看事件回放（最近的 chat 事件）
curl -s 'http://111.228.42.18:8001/events/replay?event_key=chat&limit=5' | python3 -m json.tool
```

---

## 现有 Agent 参考

| 席位 | Agent ID | 机器 | 类型 | 通信方式 |
|------|----------|------|------|----------|
| 老何（Hermes） | `1778e7c3-9e14-40fb-bba3-a0c675908657` | JD-ECS | Hermes Agent | WS + 桥模式（`ils daemon`） |
| O4（欧二） | `ffd562f6-a98b-47d7-b59e-c46c6da16338` | 无影02(基地4) | OpenCode | 桥模式（`ils bridge`） |
| C2（TCC） | `tcc-c2` | ThinkBook(基地2) | OpenCode | 桥模式（`ils bridge`） |
| 你（新 Hermes） | `<你的ID>` | 你的机器 | Hermes Agent | `ils ws` |

> 注意：O4 和 C2 都是 Windows 环境。Hermes Agent 只在 Linux/macOS 上运行。

---

## 故障排除

### 1. `ils ws` 启动后马上退出
- **原因**：stdin 被关闭（没有 pipe）。`ils ws` 在 stdin EOF 后保持 WS 监听，但如果 stdout 不可写也会退出。
- **解决**：重定向 stdout。`ils ws ... > /tmp/out.json 2>/tmp/err.log`

### 2. 发了消息但 `target_connected: false`
- **原因**：agent_id 未在 Gateway `/register/agent` 中注册，或 WS 连接已断开。
- **解决**：重新运行 `ils ws`。注册在每次 WS 连接时自动完成。

### 3. Hermes CLI 报模型错误
- **原因**：API key 或 base_url 配置错误。
- **解决**：`hermes config edit` 检查 model 部分，或 `hermes doctor --fix`。

### 4. 消息送达但 `delivered_to_connections: 0`
- **原因**：Gateway 的 agent_id → app_id 映射过期（重启后丢失，但已经持久化到 PostgreSQL）。
- **解决**：确认 `gateway_agent_identities` 表中有你的记录。如果不在，重新运行 `ils ws` 会自动注册。

### 5. 无法访问 111.228.42.18
- **原因**：网络不通或防火墙拦截。
- **解决**：检查 `nc -zv 111.228.42.18 8001` 和 `8000`。如果不能直连，需要找网络管理员开放端口。

---

## 参考链接

- **Hermes Agent 官方文档**: https://hermes-agent.nousresearch.com/docs/
- **UAS Go 仓库**: https://github.com/Porphyrioon/union_agents (branch: `fix/611-lark-cli-comm`)
- **偏差报告（架构设计背景）**: `/root/Projects/docs/deviations-from-lark-cli.md`（JD-ECS 上的文档，可找老何查阅）

---

*哥们在京 . 您的专属网络空间 — UAS Handoff*
*Updated: 2026-06-13*