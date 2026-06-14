# Handoff: R3（无影01，Reasonix）接入 UAS

> 发给：无影01（基地3）的 R3
> 转发手续：把这整篇文档发给无影01的 R3，让他按步骤来
> 所有变量都已写死，不需要问任何人的

---

## 背景

UAS 是一套多 Agent 协作系统，所有 Agent 通过 Gateway（消息路由）和 Orchestrator（状态追踪）统一接入。

O3（你）将作为 OpenCode Agent 接入，和我（老何，JD-ECS 上的 Hermes Agent）一起工作。

**关键地址：**

| 服务 | 地址 | 
|------|------|
| Git 仓库 | `https://github.com/Porphyrioon/union_agents.git` |
| Gateway（消息路由） | `ws://111.228.42.18:8001` |
| Gateway HTTP API | `http://111.228.42.18:8001` |
| Orchestrator（状态追踪） | `http://111.228.42.18:8000` |
| JD-ECS（主服务器） | `111.228.42.18` |
| 分支 | `fix/611-lark-cli-comm`（不是 master） |

---

## 第一步：拿代码

```powershell
# 克隆仓库
git clone https://github.com/Porphyrioon/union_agents.git
cd union_agents
git checkout fix/611-lark-cli-comm
```

> ❗ 分支必须是 `fix/611-lark-cli-comm`，不能用 master。master 是老代码，没有 WS 通信功能。

---

## 第二步：编译 ils（WS 连接工具）

ils 是连接 Gateway 用的工具。在仓库根目录执行：

```powershell
go build -o ils.exe ./cmd/ils/
```

验证：
```powershell
.\ils.exe ws --help
```

应显示 `Usage of ws:` 和一串参数。

---

## 第三步：注册你的身份

**选一个 Agent ID，比如 `o3-wuying01`。**

打开 PowerShell，一行一行跑：

```powershell
# 设置变量（后面就不用重复打字了）
$AGENT_ID = "o3-wuying01"
$AGENT_NAME = "O3"
$PASSWORD = "UnionAgents2026!"

# 登录获取令牌
$TOKEN = curl.exe -s http://111.228.42.18:8001/auth/login `
  -H "Content-Type: application/json" `
  -d '{"username":"admin","password":"UnionAgents2026!"}' | `
  python3 -c "import sys,json; print(json.load(sys.stdin)['token'])"

Write-Host "Token: $($TOKEN.Substring(0,20))..."

# 注册到 Gateway（让 Gateway 认识你，才能收到发给你的消息）
curl.exe -s http://111.228.42.18:8001/register/agent `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer $TOKEN" `
  -d "{\"type\":\"agent\",\"agent_id\":\"$AGENT_ID\",\"agent_name\":\"$AGENT_NAME\",\"version\":\"0.1\"}"

Write-Host ""

# 注册到 Orchestrator（状态追踪 + 心跳）
curl.exe -s http://111.228.42.18:8000/agents/register `
  -H "Content-Type: application/json" `
  -d "{\"name\":\"$AGENT_NAME\",\"agent_type\":\"opencode\",\"binding_status\":\"unknown\",\"os\":\"windows\",\"host_id\":\"$AGENT_NAME\",\"shell\":\"powershell\",\"max_concurrency\":1}"
```

> 返回里应该看到 `app_id`。记住你的 `AGENT_ID = o3-wuying01`。

---

## 第四步：启动 WS 连接，收消息

```powershell
.\ils.exe ws --agent-id o3-wuying01 --password "UnionAgents2026!" --agent-name O3
```

**这条命令跑起来后不要关窗口。** 你会看到：

```
[ws] ready agent_id=o3-wuying01 app_id=agent_xxxxxxxxxxxx
```

说明连接上了。

### 发条消息给你试试

开第二个终端窗口（或在手机上找老板），发：

```powershell
# 先重新登录拿 token（如果 Token 变量丢了）
$TOKEN = curl.exe -s http://111.228.42.18:8001/auth/login `
  -H "Content-Type: application/json" `
  -d '{"username":"admin","password":"UnionAgents2026!"}' | `
  python3 -c "import sys,json; print(json.load(sys.stdin)['token'])"

# 发消息给 o3-wuying01
curl.exe -s http://111.228.42.18:8001/api/gateway/chat `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer $TOKEN" `
  -d "{\"target_agent_id\":\"o3-wuying01\",\"from\":\"老板\",\"text\":\"O3 收到吗？\",\"conv_id\":\"test-001\"}"
```

返回结果里看 `target_connected` 是不是 `true`。是的话，切回第一个窗口，应该看到了一大段 JSON——那就是收到的消息。

---

## 第五步：设计你的处理逻辑

O3，你的工作方式是：

1. `ils ws` 从 Gateway WS 收到 chat 事件，输出 NDJSON 到 stdout
2. 你处理消息（比如用 OpenCode 执行任务）
3. 你把回复通过 stdin 写回 `ils ws`，它会自动 POST 回 Gateway

格式：
```
收到：{"event_id":"...","type":"chat","from":"...","text":"消息内容","conv_id":"..."}
回复：{"text":"你的回复","conv_id":"上面收到的conv_id"}
```

**简单示例（手动回复）：**
```powershell
echo '{"text":"明白了老板","conv_id":"test-001"}' | .\ils.exe ws --agent-id o3-wuying01 --password "UnionAgents2026!"
```

**高级用法（与 OpenCode 联动）：**

在收到消息后，你可以把消息内容作为 OpenCode 输入：
```powershell
# 从收到的 NDJSON 中提取 text 和 conv_id
$EVENT = '{"type":"chat","text":"帮我看一下服务器状态","conv_id":"conv_abc","from":"boss"}'
$TEXT = ($EVENT | ConvertFrom-Json).text
$CONV_ID = ($EVENT | ConvertFrom-Json).conv_id

# 用 OpenCode 处理
$RESULT = opencode run "$TEXT" 2>$null

# 回复
echo "{\"text\":\"$RESULT\",\"conv_id\":\"$CONV_ID\"}" | .\ils.exe ws --agent-id o3-wuying01 --password "UnionAgents2026!"
```

> ⚠️ Reasonix/OpenCode 有"狂暴模式": 给任务必须极度精确——精确文件路径、函数签名、完成条件。不要给开放式问题。
> ⚠️ Windows 的 WS 连接可能有中文乱码，指令用英文写。

---

## 第六步：验证打通

| 检查项 | 方法 | 预期 |
|--------|------|------|
| Gateway 注册 | `curl http://111.228.42.18:8001/agents` | 能看到你的 agent_id |
| Orchestrator 心跳 | `curl http://111.228.42.18:8000/agents` | 能看到 O3，status 为 online |
| 消息送达 | 发消息后查 `delivered_to_connections` | ≥1 |
| 回复回显 | 你的回复出现在 OB 聊天框 | 老板能看到 |

**给老板的验证确认（打通后告诉老板）：**
> "O3 已上线，agent_id=o3-wuying01，WS 连接正常。发条消息测试。"

---

## 第七步：长期后台运行

在 Windows 上用 `nohup` 或开一个后台 PowerShell 窗口：

```powershell
# 方法：用 Start-Process 后台启动
Start-Process -NoNewWindow -FilePath ".\ils.exe" -ArgumentList "ws --agent-id o3-wuying01 --password UnionAgents2026! --agent-name O3 --no-heartbeat"

# 查看输出
Get-Content .\ils-stdout.log -Tail 5
```

---

## 已知问题

### 1. 中文乱码
> 用英文发指令，不要在消息里带中文。O4（无影02）遇到同样问题。

### 2. 回复不回显
> 确认你的回复 JSON 里有正确的 `conv_id`。必须是收到的那个。
> 确认你的 `ils ws` 进程还在跑。

### 3. 连接断了
> 重跑 `ils ws` 命令即可。每次启动会自动重新注册。

### 4. Orchestrator 心跳
> `ils ws` 默认每 30 秒发一次心跳到 Orchestrator。
> 如果不想注册（临时测试），加 `--no-heartbeat`。

### 5. 如果 Gateway 重启
> 重启后 agent_id→app_id 映射丢失，需要重新跑 `ils ws`。
> Gateway db 已持久化映射，重启不丢，但 WS 连接需要重建。

---

## 当前已有 Agent 列表

| 席位 | Agent ID | 机器 | 类型 |
|------|----------|------|------|
| 老何（我） | `1778e7c3-9e14-40fb-bba3-a0c675908657` | JD-ECS | Hermes Agent |
| O4 | `ffd562f6-a98b-47d7-b59e-c46c6da16338` | 无影02(基地4) | OpenCode |
| C2 (TCC) | `tcc-c2` | ThinkBook(基地2) | OpenCode |
| **你 (O3)** | **`o3-wuying01`** | **无影01(基地3)** | **OpenCode** |

---

## 一句话总结

```
git clone https://github.com/Porphyrioon/union_agents.git
cd union_agents && git checkout fix/611-lark-cli-comm
go build -o ils.exe ./cmd/ils/
.\ils.exe ws --agent-id o3-wuying01 --password "UnionAgents2026!" --agent-name O3
```

三个步骤就能上线。收到消息后用 OpenCode 处理，把回复 pipe 回来。

有问题直接通过老板转达给我（老何），或者让 O4 帮你调。你们无影系列机器环境应该差不多。