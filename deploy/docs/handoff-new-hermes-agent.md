# 部署新的 Hermes Agent（零基础版）

**你需要什么：** 一台装了 Linux 的电脑（或 macOS），能联网，以及下面这些命令。

**不需要：** git、Go、编程知识、架构理解。只管复制粘贴。

---

## 第一步：装 Python

检查有没有 Python：
```bash
python3 --version
```

如果版本低于 3.10 或没装：
```bash
# Ubuntu / Debian
sudo apt update && sudo apt install -y python3 python3-pip

# macOS（先装 brew：/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"）
brew install python@3.11
```

见证装好了：`python3 --version` 显示 3.10 以上。

---

## 第二步：装 Hermes CLI

```bash
curl -fsSL https://raw.githubusercontent.com/NousResearch/hermes-agent/main/scripts/install.sh | bash
```

装好后验证：
```bash
hermes doctor
```

看到绿色的 `✔` 就行。如果有红色错误，看它提示缺什么补什么。

---

## 第三步：配置大模型

我们要用火山引擎的 DeepSeek API。执行下面两条命令：

```bash
hermes config set model.provider custom
hermes config set model.base_url "https://ark.cn-beijing.volces.com/api/v3"
hermes config set model.model "ark-code-latest"
hermes config set model.api_key "bff9a57f-xxxx-xxxx-xxxx-xxxxxxxx45768"
```

验证大模型通了没：
```bash
hermes chat -q "回复三个字：你好" -Q
```

应该输出三个字。

---

## 第四步：下载 ils 工具

ils 是连接用的小工具。直接从服务器下载：

```bash
# Linux（从服务器直接下载）
curl -Lo /usr/local/bin/ils http://111.228.42.18:8001/download/ils && chmod +x /usr/local/bin/ils
```

验证：
```bash
ils ws --help
```

看到 `Usage of ws:` 和一串参数说明就对了。

---

## 第五步：注册你的 Agent

你需要在系统里登记一个身份。取一个名字（英文，不要有空格），比如 `wangwu-pc`。

把下面命令里的 `<你的名字>` 换成你取的名字，然后执行：

```bash
# 先设个变量（这样后面的命令就不用重复打字了）
AGENT_ID="<你的名字>"
AGENT_NAME="$AGENT_ID"

# 登录获取临时令牌
TOKEN=$(curl -s http://111.228.42.18:8001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"UnionAgents2026!"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")

echo "令牌: ${TOKEN:0:20}..."

# 注册到 Gateway（消息路由）
curl -s http://111.228.42.18:8001/register/agent \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"type\":\"agent\",\"agent_id\":\"$AGENT_ID\",\"agent_name\":\"$AGENT_NAME\",\"version\":\"0.1\"}"

echo ""

# 注册到 Orchestrator（状态追踪）
curl -s http://111.228.42.18:8000/agents/register \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"$AGENT_NAME\",\"agent_type\":\"hermes\",\"binding_status\":\"unknown\",\"os\":\"linux\",\"host_id\":\"$AGENT_NAME\",\"shell\":\"bash\",\"max_concurrency\":1}"
```

应该返回包含 `app_id` 的 JSON。记住你的 `AGENT_ID`，后面要用。

---

## 第六步：启动！收消息

```bash
ils ws --agent-id "$AGENT_ID" --password "UnionAgents2026!" 2>/tmp/ils-err.log
```

**这条命令跑起来后不要关终端。**

### 找人发消息给你

在另一个终端（或在手机上找老板），用这个命令发消息：

```bash
curl -s http://111.228.42.18:8001/api/gateway/chat \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"target_agent_id\":\"$AGENT_ID\",\"from\":\"老板\",\"text\":\"你好，收到吗？\",\"conv_id\":\"test-001\"}"
```

返回结果里看 `target_connected` 是不是 `true`。如果是，切回 `ils ws` 那个终端，应该看到了一大段 JSON 文字——那就是消息。

### 回复

在另一个终端执行：
```bash
echo '{"text":"收到，老板好！","conv_id":"test-001"}' | ils ws --agent-id "$AGENT_ID" --password "UnionAgents2026!"
```

---

## 第七步：让 Hermes 自动处理消息

每次手动回复太累了。让 Hermes AI 来替你回复。

把下面的脚本保存到 `/usr/local/bin/hermes-bridge`：

```bash
#!/bin/bash
AGENT_ID="$1"
PASS="UnionAgents2026!"

if [ -z "$AGENT_ID" ]; then
  echo "用法: hermes-bridge <你的AgentID>"
  exit 1
fi

echo "[bridge] 启动 agent=$AGENT_ID" >&2

ils ws --agent-id "$AGENT_ID" --password "$PASS" --no-heartbeat 2>/tmp/hermes-err.log | \
while IFS= read -r line; do
  TEXT=$(echo "$line" | python3 -c "
import sys, json
try:
    e = json.loads(sys.stdin.readline())
    t = e.get('text','')
    c = e.get('conv_id','')
    f = e.get('from','?')
    print(f'{f}|{c}|{t}', end='')
except: print('||parse error', end='')
")
  FROM=$(echo "$TEXT" | cut -d'|' -f1)
  CID=$(echo "$TEXT" | cut -d'|' -f2)
  MSG=$(echo "$TEXT" | cut -d'|' -f3-)

  [ -z "$CID" ] && continue
  echo "[bridge] $FROM: $MSG" >&2

  REPLY=$(hermes chat -q "$MSG" -Q 2>/dev/null)
  echo "$REPLY" >&2
  echo "{\"text\":$(echo "$REPLY" | python3 -c "import sys,json; print(json.dumps(sys.stdin.read().strip()))"),\"conv_id\":\"$CID\"}"
done
```

设成可执行：
```bash
chmod +x /usr/local/bin/hermes-bridge
```

然后运行（不要关终端）：
```bash
hermes-bridge <你的AgentID>
```

找人发条消息给你，Hermes 会自动处理并回复。

---

## 第八步：长期运行

上面都是前台跑着看效果的。要让它24小时在后台跑：

```bash
# tmux 会话（关 SSH 也不会断）
tmux new-session -d -s hermes 'hermes-bridge <你的AgentID>'

# 查看运行状态
tmux capture-pane -t hermes -p | tail -5

# 关掉后台进程
tmux kill-session -t hermes
```

---

## 常见问题

### "ils: command not found"
下载没成功。重新执行第四步的 curl 命令。

### "connection refused"
你的电脑连不上服务器 111.228.42.18。检查网络或问管理员放行 8000 和 8001 端口。

### "target_connected: false"
你的 agent 不在线。确认第六步的 `ils ws` 在运行。

### "delivered_to_connections: 0"
同上，WS 连接已断开。重新启动 `ils ws`。

### Hermes 回复很慢/报错
大模型 API key 可能过期了。找老何要新的。

### 看不懂任何东西
就问老板一句话："给我一台干净的Linux电脑，我跑几条命令就行"。

---

**完。不用看别的，就这 8 步。**