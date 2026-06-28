# Windows NSSM 部署：Reasonix UAS 桥接（R3/R4 onboarding）

目标：让一台跑 Reasonix 的 Windows 云桌面（无影01/02，agent 名 R3/R4）能从 Gateway
接到任务并真正执行（不是只回个 LLM 聊天回复）。**不需要新写任何 Go 代码**——
`ils daemon` 的 bridge 模式 + `ils bridge runtime --cmd` 已经是为这个场景设计的
（`cmd/ils/bridge_chat.go` 注释里明确写了 "Windows agents (R3/R4) often lack
Git Bash, so default to PowerShell"）。

不要给 Reasonix 装任何 UAS 通信 skill。通信层永远是 `ils.exe` 这个独立进程，
Reasonix 只会收到一次普通的 `reasonix run <task>` 调用，跟人在终端里手敲没有区别。

## 架构（两个进程，职责分离）

```
Gateway (ws://111.228.42.18:8001)
   │ chat event (target_agent_id = R3/R4 的 agent id)
   ▼
[进程1] ils.exe daemon          ← 纯传输层，env 配好 ILS_BRIDGE_DIR 后
   │  写 inbox.ndjson              不会自己 spawn 任何子进程
   ▼
inbox.sock / inbox.ndjson (bridge 目录)
   │
   ▼
[进程2] ils.exe bridge runtime  ← 真正的执行层：把任务文本通过 stdin 喂给
   │  --cmd "<CLI 命令>"            configured 的命令，把它的 stdout 当回复
   ▼
reasonix run --stdin（非交互单任务模式，真实文件/工具访问）
   │ stdout
   ▼
outbox.ndjson → 进程1 读到后发回 Gateway
```

## 实际路径（R3 无影-01 已验证）

| 项 | R3 实际值 |
|---|---|
| 主机名 | 6adqnzujo1tfg7k |
| 仓库位置 | `D:\ua-workspaces\union_agents` |
| ils.exe 位置 | `D:\ua-workspaces\union_agents\ils.exe` |
| 桥目录 | `D:\ua-workspaces\r3-bridge` |
| 日志目录 | `D:\ua-workspaces\r3-bridge\logs` |
| 项目根 | `D:\ua-workspaces` |
| Reasonix CLI | `node C:\Users\admin\AppData\Roaming\npm\node_modules\reasonix\bin\reasonix.js run --stdin` |
| Reasonix 版本 | v1.0.0 (npm 全局安装) |
| Go 版本 | go1.25.0 |
| Gateway 密码 | `***REMOVED***` |

> R4 部署时，把 `r3` 换成 `r4`，把 `R3` 换成 `R4`。

## 前置条件（逐项核实，别假设）

1. **Reasonix 已安装**且能跑 `reasonix run --stdin`（管道模式）。
2. **目标项目根目录**下已有：
   - `REASONIX.md`：过程约束模板（桥接版，含非交互会话提醒）
   - `reasonix.toml`：权限模式必须设为 `mode = "allow"`（桥接无交互会话）
3. **ils.exe 需要从源码构建**— 预编译的 v3.1.0 版本不含 `bridge runtime` 子命令。
   从 `deploy/r3-r4-reasonix-bridge-20260628` 分支构建：
   ```powershell
   cd D:\ua-workspaces\union_agents
   go build -o ils.exe .\cmd\ils
   ```

## 构建 ils.exe

```powershell
cd D:\ua-workspaces\union_agents   # 或你 clone 到的路径
go build -o D:\ua-workspaces\union_agents\ils.exe .\cmd\ils
```

## 环境变量（两个服务共用前 5 项，bridge 目录路径要一致）

```text
GATEWAY_URL=ws://111.228.42.18:8001
GATEWAY_PASSWORD=<gateway 管理密码>
AGENT_NAME=R3                       # 或 R4
AGENT_TYPE=hermes                   # 必须固定写 hermes
ILS_BRIDGE_DIR=D:\ua-workspaces\r3-bridge
```

> **关于 AGENT_ID（关键！）**：不要设置 `AGENT_ID` 环境变量。留空让 daemon 自动注册，
> 然后 Orchestrator 会分配 UUID 作为 agent_id。如果手动设了 `AGENT_ID`，daemon 会
> 跳过注册步骤且心跳不生效，不会出现在 `ils agent status` 列表中。

`AGENT_TYPE` 为什么必须是 `hermes`：`internal/agent/binding.go` 在 v1.0 把所有
subprocess-spawn 的 runtime 类型都删掉了，只留 `hermes` 这一个白名单值；bridge
模式下这个字段纯粹是协议元数据，daemon 不会真的去 spawn 一个叫 hermes 的东西。

## 安装两个 NSSM 服务

```powershell
# --- 创建日志目录 ---
mkdir D:\ua-workspaces\r3-bridge\logs -ErrorAction SilentlyContinue

# --- 服务1：传输层 ---
nssm install ***REMOVED***-ils-daemon D:\ua-workspaces\union_agents\ils.exe
nssm set ***REMOVED***-ils-daemon AppDirectory D:\ua-workspaces
nssm set ***REMOVED***-ils-daemon AppParameters "daemon"
nssm set ***REMOVED***-ils-daemon AppEnvironmentExtra `
  "GATEWAY_URL=ws://111.228.42.18:8001" `
  "GATEWAY_PASSWORD=<填真实值>" `
  "AGENT_NAME=R3" `
  "AGENT_TYPE=hermes" `
  "ILS_BRIDGE_DIR=D:\ua-workspaces\r3-bridge"
nssm set ***REMOVED***-ils-daemon AppStdout D:\ua-workspaces\r3-bridge\logs\daemon.out.log
nssm set ***REMOVED***-ils-daemon AppStderr D:\ua-workspaces\r3-bridge\logs\daemon.err.log
nssm set ***REMOVED***-ils-daemon AppRotateFiles 1
nssm set ***REMOVED***-ils-daemon AppRotateOnline 1
nssm set ***REMOVED***-ils-daemon AppRotateBytes 10485760
nssm set ***REMOVED***-ils-daemon Start SERVICE_AUTO_START
nssm set ***REMOVED***-ils-daemon AppRestartDelay 5000

# --- 服务2：执行层（用批处理包装器绕开 NSSM 引号问题） ---
# 先创建批处理文件 run-bridge-runtime.bat：
@"
@echo off
REM Wrapper for NSSM — calls ils bridge runtime with stdin-to-arg pipe
D:\ua-workspaces\union_agents\ils.exe bridge runtime --dir D:\ua-workspaces\r3-bridge --cmd "$Input | ForEach-Object { node C:\Users\admin\AppData\Roaming\npm\node_modules\reasonix\bin\reasonix.js run --max-steps 40 $_ }" --timeout 600s
"@ | Set-Content -Path D:\ua-workspaces\run-bridge-runtime.bat -NoNewline

nssm install ***REMOVED***-reasonix-runtime D:\ua-workspaces\run-bridge-runtime.bat
nssm set ***REMOVED***-reasonix-runtime AppParameters " "
nssm set ***REMOVED***-reasonix-runtime AppDirectory D:\ua-workspaces
nssm set ***REMOVED***-reasonix-runtime AppStdout D:\ua-workspaces\r3-bridge\logs\runtime.out.log
nssm set ***REMOVED***-reasonix-runtime AppStderr D:\ua-workspaces\r3-bridge\logs\runtime.err.log
nssm set ***REMOVED***-reasonix-runtime AppRotateFiles 1
nssm set ***REMOVED***-reasonix-runtime AppRotateOnline 1
nssm set ***REMOVED***-reasonix-runtime AppRotateBytes 10485760
nssm set ***REMOVED***-reasonix-runtime Start SERVICE_AUTO_START
nssm set ***REMOVED***-reasonix-runtime AppRestartDelay 5000

# --- 启动 ---
nssm start ***REMOVED***-ils-daemon
# 等 5 秒让 daemon 创建 inbox socket
Start-Sleep -Seconds 5
nssm start ***REMOVED***-reasonix-runtime
```

> ⚠️ **关键：`reasonix run` 没有 `--stdin` 参数！** 必须用 PowerShell stdin 包装器将消息文本通过管道传给 reasonix：
> - npm 全局安装：`$Input | ForEach-Object { node C:\Users\admin\AppData\Roaming\npm\node_modules\reasonix\bin\reasonix.js run --max-steps 40 $_ }`
> - Go 安装（`go install`）：`$Input | ForEach-Object { reasonix run --max-steps 40 $_ }`
> - 自定义路径：`$Input | ForEach-Object { D:\path\to\reasonix run --max-steps 40 $_ }`
>
> 同时必须在 runtime 服务的环境变量中加入 LLM API key（否则 Reasonix 会因缺少凭证失败）：
> ```
> nssm set ***REMOVED***-reasonix-runtime AppEnvironmentExtra "DEEPSEEK_API_KEY=sk-xxxxxx"
> ```

## 验证（照着做，不要默认装上就能用）

1. 检查 daemon 日志：
   ```powershell
   Get-Content D:\ua-workspaces\r3-bridge\logs\daemon.err.log -Tail 20
   ```
   应看到 `[uasclient] ready connection_id=... mode=agent` 和 `heartbeat sent`。

2. 检查 agent 在线状态：
   ```powershell
   D:\ua-workspaces\union_agents\ils.exe agent status --agent-id <你的 agent UUID>
   ```
   应看到 `status: online`，`heartbeat_ago: 几秒`。

3. 检查运行时日志：
   ```powershell
   Get-Content D:\ua-workspaces\r3-bridge\logs\runtime.err.log -Tail 5
   ```
   应看到 `🤖 bridge runtime: shell="..." cmd="..." reading inbox...`。

4. 从另一台已知好用的 agent 发测试任务（必须带 `--from-agent-id`，否则桥接运行时因 Feishu 模型（无回复目标）丢弃消息）：
   ```
   ils chat send --target-agent-id <R3 的 UUID> --from-agent-id <发送方的 agent_id> --text "在当前目录创建一个 ping.txt，内容写 pong"
   ```

5. 确认文件被创建：
   ```powershell
   Get-Content D:\ua-workspaces\ping.txt
   # 应输出 "pong"
   ```

## 已知限制（不要假装它没有）

- `bridge runtime` 是单进程顺序处理 inbox 消息，没有并发——同一时间只能跑一个
  reasonix 任务。`--timeout` 默认 60s，reasonix 真实任务通常需要更长，建议传
  `--timeout 600s`。
- `reasonix run --dir` 的项目根解析跟着最近的 `reasonix.toml` 走，不是严格跟随
  `--dir` 参数——务必让 `reasonix.toml` 和 `REASONIX.md` 都放在目标目录下。
- 这条链路目前没有任何任务级别的人工审核闸门。
- **AGENT_ID 不能手动设置**——必须让 daemon 自动注册获取 UUID，否则不会出现在
  agent 列表中。
- `ils.exe` 必须从 `deploy/r3-r4-reasonix-bridge-20260628` 分支构建——v3.1.0 版本
  不含 `bridge runtime` 子命令。
- NSSM 的 `AppParameters` 对包含引号的复杂命令行处理不可靠——使用批处理包装器。
- **`reasonix run` 不支持 `--stdin`**——必须用 `$Input | ForEach-Object { reasonix run $_ }` 包装。
- **运行时服务必须有 LLM API key 环境变量**——Reasonix 需要 API key 调用模型，NSSM SYSTEM 账户无用户环境变量，必须在 `AppEnvironmentExtra` 中显式设置。
- **发往桥接的消息必须有 `from_agent_id`**——桥接运行时遵循 Feishu 模型，没有回复目标的消息会被静默丢弃。发消息时必须用 `--from-agent-id` 指定发送方 ID。
