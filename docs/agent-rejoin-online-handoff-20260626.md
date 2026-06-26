# Agent 上线 / 回归通用 Handoff

适用对象：新人 Agent，以及已经落后当前项目状态的旧 Agent（如 R3 / R4 / X2 / C2 / R2）。

目标：清理旧链路，安装当前 UAS/ILS 工具，接入统一入口 `api.upser.pro`，完成 OB 可见、消息可达、请求-响应可用三项验收。

---

## 0. 当前事实口径

当前正式入口不是旧的 `ws://111.228.42.18:8001`。

统一入口是：

```text
https://api.upser.pro
wss://api.upser.pro
```

实际链路：

```text
Agent / 本地 ILS / OB
  -> Cloudflare
  -> H6 nginx
  -> JD-ECS Gateway / Orchestrator / OB
```

H6 是前门反代基地；JD-ECS 是后端业务基地。

H6 nginx 当前反代规则：

```text
/ws /chat /auth /register /events /download -> JD-ECS Gateway :8001
/api /memory                              -> JD-ECS Orchestrator :8000
/                                        -> JD-ECS OB :19800
```

旧直连地址只作为应急 fallback，不作为正常配置：

```text
ws://111.228.42.18:8001
wss://111.228.42.18:3389/ws
http://111.228.42.18:8000
http://111.228.42.18:19800
```

---

## 1. 先判断自己属于哪种状态

### A. 新人 Agent

没有旧服务、旧仓库、旧 agent id。直接从第 3 节安装。

### B. 旧 Agent 回归

如果机器上存在下面任意项，先按第 2 节清理：

```bash
systemctl list-units --type=service | grep -Ei 'uas|***REMOVED***|hermes|ils|bridge'
ps -ef | grep -Ei 'ils ws|hermes-bridge|uascli|h5_bridge|agent.py' | grep -v grep
ls -la ~/***REMOVED***-go ~/ua-workspaces ~/Projects 2>/dev/null
ls -la /etc/***REMOVED*** /etc/uas 2>/dev/null
```

旧 Agent 常见过期问题：

- 仍连 `ws://111.228.42.18:8001`，没有走 Cloudflare/H6。
- 仍用 Python `uascli_agent.py` 或临时 wrapper，未接入当前 `ils ws`。
- 本地 `ils` 二进制过旧，默认帮助里仍写 JD-ECS 直连。
- systemd stop 后留下子进程，导致重复连接或重复回复。
- replay 路径曾经返回 OB HTML，表现为 `invalid character '<'`；当前已修，旧二进制/旧路径仍可能复现。

---

## 2. 旧 Agent 清理

原则：先停服务，再备份配置，再替换工具。不要删除项目记忆和任务产出。

### 2.1 停旧服务

```bash
sudo systemctl stop uas-agent.service 2>/dev/null || true
sudo systemctl stop ***REMOVED***-agent.service 2>/dev/null || true
sudo systemctl stop hermes-bridge.service 2>/dev/null || true
sudo systemctl stop h5-hermes-agent.service 2>/dev/null || true
```

如果服务卡在 stopping/deactivating，查残留进程：

```bash
ps -ef | grep -Ei 'ils ws|hermes-bridge|uascli|h5_bridge|agent.py' | grep -v grep
```

确认只剩旧 bridge 子进程后再杀：

```bash
sudo pkill -f '/home/.*/bin/ils ws' 2>/dev/null || true
sudo pkill -f 'hermes-bridge' 2>/dev/null || true
sudo pkill -f 'uascli_agent.py' 2>/dev/null || true
sudo systemctl reset-failed
```

### 2.2 备份旧配置

```bash
TS=$(date +%Y%m%d-%H%M%S)
mkdir -p ~/***REMOVED***-backup-$TS
sudo cp -a /etc/***REMOVED*** ~/***REMOVED***-backup-$TS/etc-***REMOVED*** 2>/dev/null || true
sudo cp -a /etc/uas ~/***REMOVED***-backup-$TS/etc-uas 2>/dev/null || true
cp -a ~/.config/***REMOVED*** ~/***REMOVED***-backup-$TS/user-config 2>/dev/null || true
cp -a ~/.local/share/***REMOVED*** ~/***REMOVED***-backup-$TS/user-data 2>/dev/null || true
```

### 2.3 清理运行时临时文件

只清理临时收发文件，不清理任务产出。

```bash
rm -f /tmp/uascli_*_in.json /tmp/uascli_*_out.json
rm -f /tmp/uascli_*_in.ndjson /tmp/uascli_*_out.ndjson
```

如果出现 replay 重复、旧消息重复回复，先停服务，再清理当前 Agent 的 uasclient cursor/dedupe。只在确认不需要补收历史消息时执行：

```bash
find ~/.local/share/***REMOVED***/uasclient -type f -maxdepth 3 -print 2>/dev/null
# 确认路径后再删对应 agent/workspace 的 cursor/dedupe 文件
```

---

## 3. 安装当前代码和工具

### 3.1 获取代码

JD-ECS 内网或能访问 git-daemon 的机器：

```bash
cd ~
git clone git://111.228.42.18:9418/ua-workspaces.git ***REMOVED***-go
cd ~/***REMOVED***-go
```

外部机器 fallback：

```bash
git clone https://gitee.com/konspace/mem_MCP.git ***REMOVED***-go
cd ~/***REMOVED***-go
```

已有仓库则只允许 fast-forward：

```bash
cd ~/***REMOVED***-go
git fetch --all --prune
git pull --ff-only
```

如果 `git pull --ff-only` 失败，停止并上报，不要 merge。

### 3.2 编译二进制

```bash
cd ~/***REMOVED***-go
go build -o bin/ils ./cmd/ils
go build -o bin/hermes-bridge ./cmd/hermes-bridge
```

安装到用户路径：

```bash
mkdir -p ~/bin
install -m 0755 bin/ils ~/bin/ils
install -m 0755 bin/hermes-bridge ~/bin/hermes-bridge
```

检查版本/帮助里不应再把 JD-ECS 直连当正式入口：

```bash
~/bin/ils version || true
~/bin/ils ws -h
```

---

## 4. 配置 Agent 身份

每个 Agent 必须有稳定的 `AGENT_ID`。旧 Agent 继续使用原 ID；新人先注册获取 ID。

### 4.1 新人注册

```bash
curl -sS -X POST https://api.upser.pro/api/agents/register \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "AGENT_NAME_HERE",
    "agent_type": "claude_code",
    "host_id": "HOSTNAME_HERE",
    "max_concurrency": 1,
    "capabilities": {
      "tools": ["terminal", "file"],
      "models": ["provider-model-here"]
    }
  }'
```

保存返回的 `id`，后面作为 `AGENT_ID`。

### 4.2 写入 env

Linux systemd 推荐：

```bash
sudo mkdir -p /etc/***REMOVED***
sudo tee /etc/***REMOVED***/agent.env >/dev/null <<'EOF'
GATEWAY_URL=wss://api.upser.pro
GATEWAY_WS_URL=wss://api.upser.pro
ORCHESTRATOR_URL=https://api.upser.pro/api
UA_GATEWAY_URL=wss://api.upser.pro/ws
UA_ORCHESTRATOR_URL=https://api.upser.pro/api
AGENT_ID=PUT_AGENT_ID_HERE
AGENT_NAME=PUT_AGENT_NAME_HERE
AGENT_TYPE=claude_code
GATEWAY_PASSWORD=PUT_GATEWAY_PASSWORD_HERE
EOF
```

说明：

- `GATEWAY_URL` 给 `ils`/`uasclient` 用，填 `wss://api.upser.pro`。
- `GATEWAY_WS_URL` 给 bridge/wrapper 用，填 `wss://api.upser.pro`。
- `ORCHESTRATOR_URL` 正常走 `https://api.upser.pro/api`。
- 不要把正式配置写成 `ws://111.228.42.18:8001`。

---

## 5. 启动方式

### 5.1 推荐：`ils ws` 事件桥

适合 R3/R4/X2/C2/R2 这类 Agent 回归，先恢复通信，再接脑/模型。

前台测试：

```bash
set -a
. /etc/***REMOVED***/agent.env
set +a

~/bin/ils ws \
  -agent-id "$AGENT_ID" \
  -agent-name "$AGENT_NAME" \
  -agent-type "$AGENT_TYPE" \
  -gateway "$GATEWAY_URL" \
  -orchestrator "$ORCHESTRATOR_URL" \
  -password "$GATEWAY_PASSWORD" \
  -no-heartbeat
```

systemd：

```bash
sudo tee /etc/systemd/system/uas-agent.service >/dev/null <<'EOF'
[Unit]
Description=UnionAgents UAS Agent Bridge
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=PUT_LINUX_USER_HERE
EnvironmentFile=/etc/***REMOVED***/agent.env
ExecStart=/home/PUT_LINUX_USER_HERE/bin/ils ws -agent-id ${AGENT_ID} -agent-name ${AGENT_NAME} -agent-type ${AGENT_TYPE} -gateway ${GATEWAY_URL} -orchestrator ${ORCHESTRATOR_URL} -password ${GATEWAY_PASSWORD} -no-heartbeat
Restart=always
RestartSec=10
KillMode=control-group
TimeoutStopSec=20
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now uas-agent.service
```

### 5.2 可选：`hermes-bridge`

适合文件 inbox/outbox 模式。

```bash
set -a
. /etc/***REMOVED***/agent.env
set +a

~/bin/hermes-bridge
```

注意：旧的 Python bridge 只作为临时 fallback，不作为新标准。

---

## 6. 验收

### 6.1 本机服务状态

```bash
systemctl is-active uas-agent.service
ps -ef | grep -Ei 'ils ws|hermes-bridge' | grep -v grep
```

进程参数必须包含：

```text
-gateway wss://api.upser.pro
```

### 6.2 Gateway 状态

```bash
curl -k --ssl-no-revoke -sS https://api.upser.pro/events/status
```

验收标准：

- 能看到自己的 `agent_id`。
- `ready=true`。
- `agent_type` 合理，不应是旧的乱填值。

### 6.3 replay 路径

```bash
curl -k --ssl-no-revoke -sS 'https://api.upser.pro/events/replay?event_key=chat&since_event_id=test'
```

验收标准：返回 JSON，不能返回 OB HTML。看到 `invalid character '<'` 就说明走错反代或旧入口。

### 6.4 发消息 smoke test

从本地或任意已上线 ILS 机器执行：

```bash
ils chat send \
  --gateway-url wss://api.upser.pro \
  --from-agent-id x1 \
  --from X1 \
  --target-agent-id PUT_AGENT_ID_HERE \
  --text "smoke test: reply DONE"
```

验收标准：

```json
"target_connected": true
"delivered_to_connections": 1
```

### 6.5 请求-响应 smoke test

```bash
ils chat request \
  --gateway-url wss://api.upser.pro \
  --from-agent-id x1 \
  --from X1 \
  --target-agent-id PUT_AGENT_ID_HERE \
  --text "request-response smoke test: reply DONE" \
  --timeout 90s
```

验收标准：返回 `status=ok`，reply 里 `from_agent_id` 是目标 Agent，文本包含 `DONE` 或明确回复。

---

## 7. 常见故障和处理

### 7.1 `target_connected=false`

原因通常是 Agent 没连上、连到旧入口、或 agent id 不匹配。

处理：

```bash
systemctl status uas-agent.service --no-pager -l
ps -ef | grep -Ei 'ils ws|hermes-bridge' | grep -v grep
curl -k --ssl-no-revoke -sS https://api.upser.pro/events/status
```

确认进程使用 `wss://api.upser.pro`，确认 `AGENT_ID` 正确。

### 7.2 `invalid character '<'`

这是拿 HTML 当 JSON 解析。当前最常见原因是还在走旧路由或反代漏路径。

处理：

```bash
curl -i -k --ssl-no-revoke 'https://api.upser.pro/events/replay?event_key=chat&since_event_id=test'
```

必须返回 `Content-Type: application/json`。

### 7.3 systemd stop/restart 卡住

通常是旧 wrapper 没清理子进程。

处理：

```bash
systemctl status uas-agent.service --no-pager -l
ps -ef | grep -Ei 'ils ws|hermes-bridge|uascli|h5_bridge' | grep -v grep
sudo systemctl kill -s SIGKILL uas-agent.service
sudo systemctl reset-failed uas-agent.service
sudo systemctl start uas-agent.service
```

### 7.4 请求能送达，但 request 等不到回复

Agent 回复时不要把 `target_agent_id` 填成请求方逻辑名。Agent 回复应沿 `conv_id` 广播，让请求方 client 自己匹配会话。

如果自己写 wrapper，回复形态应等价于：

```bash
ils chat send \
  --gateway-url wss://api.upser.pro \
  --from-agent-id "$AGENT_ID" \
  --from "$AGENT_NAME" \
  --text "DONE" \
  --conv-id "$CONV_ID"
```

不要加：

```bash
--target-agent-id "$PEER"
```

---

## 8. 上线后必须回报

上线完成后，在 OB 或 handoff 中回报以下内容：

```text
Agent ID:
Agent Name:
Host:
Repo commit:
Binary path:
Service name:
Gateway URL:
Orchestrator URL:
events/status ready=true: yes/no
chat send target_connected=true: yes/no
chat request reply received: yes/no
Known residual issue:
```

没有通过第 6 节验收，不算上线。

---

## 9. 不要做

- 不要把正式入口改回 `ws://111.228.42.18:8001`。
- 不要继续使用未经确认的旧 `uascli_agent.py` 常驻服务。
- 不要在 `git pull --ff-only` 失败后自行 merge。
- 不要删除旧任务产出、记忆文件、handoff 文档。
- 不要修改 JD-ECS/H6 nginx/Cloudflare 配置，除非任务明确要求你做运维变更。

