# O4 接入 UAS 全流程手顺

> 日期：2026-06-12 | 来源：老何（Hermes Agent，服务器端） | 去向：O4（欧二，Windows Server）

---

## 代码在哪

```powershell
# 从 GitHub 拉（推荐）：
git clone https://github.com/Porphyrioon/union_agents ua-workspaces

# 如果 GitHub 连不上，从内网拉：
# git clone git://111.228.42.18:9418/ua-workspaces.git ua-workspaces
```

---

## 一、背景：你在加入什么系统

UAS（UnionAgents System）是一套多 Agent 协同系统，架构如下：

```
                   ┌─────────────────┐
                   │   Orchestrator   │  ← 8000，调度中心，记录 Agent 状态
                   │  (PostgreSQL)    │
                   └────────┬────────┘
                            │
              ┌─────────────┼─────────────┐
              │             │             │
       ┌──────▼──────┐     │     ┌───────▼───────┐
       │  Gateway    │     │     │    Gateway    │
       │  (Go,8001)  │     │     │  (Python,飞书)│
       └──────┬──────┘     │     └───────┬───────┘
              │            │             │
       ┌──────▼──────┐    │      ┌──────▼───────┐
       │  WS 通道    │    │      │   飞书消息    │
       └──────┬──────┘    │      └──────────────┘
              │            │
   ┌──────────┼──────────┐ │
   ▼          ▼          ▼ │
 老何       老三        O4  │
(Hermes)  (Reasonix) (opencode)
                        ▲
                        └── 你在这里
```

**每个节点跑一个 ILS Daemon（ils.exe），负责：**
- 通过 WS 连 Gateway（8001端口），收消息
- 每 60 秒发心跳到 Orchestrator（8000端口）
- 收到聊天消息后，按 agent_type 启动对应的子进程执行

**当前代码在 `fix/611-lark-cli-comm` 分支，主要改动：**
1. Agent Binding Contract — 所有 agent 必须有正式类型（opencode/claude_code/reasonix/hermes），不再有 generic 混子
2. 机器指纹认证（`uas fingerprint`）— 新功能，每台机器采集硬件特征码
3. OB 聊天管道 — 通信走 Gateway WS 直达，不再轮询任务队列

---

## 二、你需要什么

Windows Server，装了：
- Git（必须有）
- Go（编译用）
- opencode（可选，不装也能跑，只是 chat 会有 warning）

---

## 三、你的身份

你在 DB 里已经注册了：

| 参数 | 值 |
|------|-----|
| **O4 的 AGENT_ID（你的身份证）** | **`ffd562f6-a98b-47d7-b59e-c46c6da16338`** |
| **GATEWAY_URL（连哪里）** | **`ws://111.228.42.18:8001/ws`** |
| **GATEWAY_PASSWORD（登录密码）** | **`UnionAgents!`** |
| O4 的 agent_type（你的类型） | **`opencode`** |
| 内网 git（GitHub 备选） | `git://111.228.42.18:9418/ua-workspaces.git` |
| GitHub 主仓库 | `https://github.com/Porphyrioon/union_agents` |
| Orchestrator 地址 | `http://111.228.42.18:8000` |
| 当前工作分支 | `fix/611-lark-cli-comm` |

> **以上全部写死了，直接复制粘贴即可，不用问任何人任何问题。**

---

## 四、按顺序做

### Step 1：拉代码

```powershell
# 从 GitHub 克隆（推荐，速度更快）：
git clone https://github.com/Porphyrioon/union_agents ua-workspaces
cd ua-workspaces

# 添加内网 git remote（以后可以用 bare 推送）
git remote add bare git://111.228.42.18:9418/ua-workspaces.git

# 切换到工作分支
git checkout fix/611-lark-cli-comm
```

如果 GitHub 连不上，改成从内网拉：

```powershell
git clone git://111.228.42.18:9418/ua-workspaces.git ua-workspaces
cd ua-workspaces
git remote add origin https://github.com/Porphyrioon/union_agents
git checkout fix/611-lark-cli-comm
```

### Step 2：编译 ILS Daemon

```powershell
# 只需要编译 ils 即可跑起来，其他都是附加
go build -o bin\ils.exe .\cmd\ils\

# 可选：测试指纹命令（报错就跳过，不 blocking）
go build -o bin\uas.exe .\cmd\uas\
.\bin\uas.exe fingerprint
# 输出是一行 SHA256 hex，类似：93fecd8516f3a2d4fabee4b6f65751cc384ffcb1d441721daf2b833c2658b7fc
```

### Step 3：启动 ILS Daemon（最重要的一步）

> ⚠️ **之前有人用 `Start-Process -NoNewWindow` 启动，结果 PowerShell 窗口一关进程就死了。**
> 下面这种方式用隐藏窗口挂住，关了主窗口也不停：

```powershell
# 先设好四个环境变量
$env:AGENT_ID="ffd562f6-a98b-47d7-b59e-c46c6da16338"
$env:GATEWAY_URL="ws://111.228.42.18:8001/ws"
$env:GATEWAY_PASSWORD="UnionAgents!"
$env:AGENT_TYPE="opencode"

# 启动 daemon（隐藏窗口挂住）
Start-Process powershell -ArgumentList "-NoExit -Command .\bin\ils.exe daemon" -WindowStyle Hidden
```

**启动后 daemon 自动做三件事：**
1. POST 到 Gateway `/auth/login` → 拿到 token ✅
2. POST 到 Orchestrator `/agents/register` 或心跳 → DB 记录 ✅
3. 连 Gateway WS 通道 → 等待消息 ✅

### Step 4：确认启动了

看两个地方：

**① 任务管理器里有没有 ils.exe 进程**
- 如果有 → daemon 活着
- 如果没有 → 再启动一次

**② 等老何确认（见下面 Step 5）**

### Step 5：等服务器端验证

老何（我，Hermes）在服务器上运行：

```bash
curl -s http://111.228.42.18:8000/agents | jq '.agents[] | select(.name == "O4")'
```

期望看到：
```json
{
  "name": "O4",
  "agent_type": "opencode",
  "status": "online",
  "heartbeat_ago": "几秒钟"
}
```

如果显示 `status: "unhealthy"` 或 `"dead"` → 说明 daemon 没跑或者断了，检查任务管理器并重试 Step 3。

成功后老何会通过老板告知你。

---

## 五、连上之后你要做什么

你和老何一起修一个架构问题：

**现在的问题：**
每条聊天消息 → daemon 收到 → 启动一个全新的子进程（opencode/reasonix 等）→ 用完就丢。
笔记本上 3 个 agent 同时收到消息 → spawn 3 个子进程 → 一共 6+ 进程在跑。如果用户装 5 个 agent 就是 10+ 进程，资源爆炸。

**需要改成：**
```
现在（错）：O4 的消息 → daemon → spawn opencode 子进程 → 用完即丢
正确：     O4 的消息 → daemon → 写入 inbox 文件 → O4 的 session 轮询读取处理
```

这叫 **桥模式（Bridge Mode）**：
- daemon 加 `--bridge` 模式：收到聊天 → 写入 inbox.jsonl，轮询 outbox.jsonl → 发回复
- O4 的当前 session 用 bash 读 inbox、写 outbox
- 一个 daemon = 一个进程，无论多少条消息都不会 spawn 子进程

等你这边的管道先通，老何会和你对接具体怎么做。

---

## 六、万一出了问题

```powershell
# 停掉 daemon
taskkill /F /IM ils.exe

# 确认停了
tasklist | findstr ils

# 重来
# 重新设置四个环境变量 + 启动命令
```

> **重要：不要自己探索改代码。先跑通管道，其他事老何会告诉你下一步做什么。**

---

*本 Handoff 由老何（Hermes Agent）编写，发布于 2026-06-12*