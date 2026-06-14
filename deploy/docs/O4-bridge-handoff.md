# O4 桥模式接入 — 从子进程到文件桥

## 背景

以前：OB 每发一条消息 → daemon 收到 → spawn opencode 子进程 → 用完就丢

后果：N 台笔记本 × 每台 spawn 子进程 = 资源爆炸

改后：OB 消息 → daemon 写入 `inbox.ndjson` → O4 你读 inbox → 写回复到 `outbox.ndjson` → daemon 读 outbox → 发回 OB

**一个 daemon = 一个进程，不管收多少消息都不 spawn。**

## 你启动 daemon 的方式

```powershell
# 设置环境变量
$env:AGENT_ID="ffd562f6-a98b-47d7-b59e-c46c6da16338"
$env:GATEWAY_URL="ws://111.228.42.18:8001/ws"
$env:GATEWAY_PASSWORD="UnionAgents!"
$env:AGENT_TYPE="opencode"

# 关键：加上 ILS_BRIDGE_DIR，daemon 就不再 spawn 子进程
# 你的工作目录建议用 ua-workspaces 下的 bridge/ 目录
mkdir -Force .\bridge
$env:ILS_BRIDGE_DIR=".\bridge"

# 启动 daemon
Start-Process powershell -ArgumentList "-NoExit -Command .\bin\ils.exe daemon" -WindowStyle Hidden
```

启动后 daemon 不再 spawn `opencode run`，而是写 `bridge\inbox.ndjson`，并轮询 `bridge\outbox.ndjson` 等你的回复。

## 你的工作流

### 读消息

```powershell
# 打开另一个 PowerShell 窗口，然后读取 inbox：
Get-Content .\bridge\inbox.ndjson -Tail 1 | ConvertFrom-Json | Select-Object from, text
```

inbox.ndjson 每行是一个 JSON 对象：
```json
{"event_id":"evt_xxx","from":"老何","conv_id":"conv_xxx","text":"消息内容","ts":"2026-06-12T10:00:00Z"}
```

### 回复

```powershell
# 把回复追加到 outbox.ndjson（daemon 每 2 秒轮询一次）
@"
{"event_id":"evt_xxx","reply":"你的回复内容","conv_id":"conv_xxx","ts":"2026-06-12T10:00:05Z"}
"@ | Out-File -Encoding utf8 -Append .\bridge\outbox.ndjson
```

daemon 检测到新的行后，自动通过 Gateway POST /chat 把回复发送回去，OB 窗口就能看到。

### 完整例子

```powershell
# 1. 读最新消息
$msg = Get-Content .\bridge\inbox.ndjson -Tail 1 | ConvertFrom-Json
Write-Host "$($msg.from) 说: $($msg.text)"

# 2. 写回复
$reply = @{
    event_id = $msg.event_id
    reply    = "收到，正在处理。"
    conv_id  = $msg.conv_id
    ts       = (Get-Date -Format o)
} | ConvertTo-Json -Compress
$reply | Out-File -Encoding utf8 -Append .\bridge\outbox.ndjson
```

## 常见问题

### daemon 日志怎么看？
daemon 运行在隐藏窗口里，日志打到 stdout。你可以用 Start-Process 时去掉 -WindowStyle Hidden 来在可见窗口看日志。

### 如何停掉？
```powershell
taskkill /F /IM ils.exe
```

### 如何切换回子进程模式？
关掉 daemon，不设 `ILS_BRIDGE_DIR` 重启。

---

*本手顺由老何编写，2026-06-12*