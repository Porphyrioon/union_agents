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
   │  --cmd "reasonix.exe run        configured 的命令，把它的 stdout 当回复
   │   --dir <项目根> --max-steps 40"
   ▼
reasonix.exe run（非交互单任务模式，真实文件/工具访问）
   │ stdout
   ▼
outbox.ndjson → 进程1 读到后发回 Gateway
```

## 前置条件（在 R3/R4 上逐项核实，别假设）

1. Reasonix 已安装且能跑 `reasonix run --dir <X> --max-steps N "<task>"`
   （非交互单任务模式，已在本机 R1 用同样命令实测验证过：能真实写文件，不会卡在权限确认上）。
   记下 `reasonix.exe` 的实际安装路径——不同机器不一定一样。
2. 目标项目根目录（要执行任务的那个目录）下已经有：
   - `REASONIX.md`：复制本目录下的 `reasonix-bridge.REASONIX.md.template`，
     改名为 `REASONIX.md` 放进项目根。这是已经在 R1 上修过两次"狂暴"问题后
     验证有效的过程约束版本，不是权限门禁——R3/R4 不需要重新发明。
   - `reasonix.toml`：跑一次 `reasonix setup` 生成，按需配 LLM key（走环境变量
     `api_key_env`，不要把 key 写进 toml 明文——参考本机 `reasonix.toml` 的反例，
     那个文件里有一条历史命令把 key 硬编码进了 allow 列表，不要重复这个错误）。
3. 本仓库能在 R3/R4 上构建（装 Go 1.x，`git clone` 这个仓库，或者直接从已构建好的
   release 里拿 `ils.exe`）。

## 构建 ils.exe

```powershell
cd C:\UnionAgents\union_agents   # 或你 clone 到的路径
go build -o C:\UnionAgents\ils.exe .\cmd\ils
```

## 环境变量（两个服务共用前 5 项，bridge 目录路径要一致）

```text
GATEWAY_URL=ws://111.228.42.18:8001
GATEWAY_PASSWORD=<gateway 管理密码，找 C1 或老何要>
AGENT_ID=r3-wuying01           # R4 用 r4-wuying02，跟 agent 命名表对齐
AGENT_NAME=R3                  # 或 R4
AGENT_TYPE=hermes              # 必须固定写 hermes ——这是 Gateway 白名单要求的
                                # 协议层标签，跟实际跑的是 Reasonix 无关，改了
                                # 别的值会在 internal/agent/binding.go 校验直接报错
ILS_BRIDGE_DIR=C:\UnionAgents\bridge
```

`AGENT_TYPE` 为什么必须是 `hermes`：`internal/agent/binding.go` 在 v1.0 把所有
subprocess-spawn 的 runtime 类型（reasonix/claude_code/codex/opencode）都删掉了，
只留 `hermes` 这一个白名单值；bridge 模式下这个字段纯粹是协议元数据，daemon 不会
真的去 spawn 一个叫 hermes 的东西，但传别的值会在校验层直接拒绝。

## 安装两个 NSSM 服务

```powershell
mkdir C:\UnionAgents\bridge -ErrorAction SilentlyContinue
mkdir C:\UnionAgents\logs -ErrorAction SilentlyContinue

# 服务1：传输层
nssm install ***REMOVED***-ils-daemon C:\UnionAgents\ils.exe
nssm set ***REMOVED***-ils-daemon AppDirectory C:\UnionAgents
nssm set ***REMOVED***-ils-daemon AppParameters "daemon"
nssm set ***REMOVED***-ils-daemon AppEnvironmentExtra `
  "GATEWAY_URL=ws://111.228.42.18:8001" `
  "GATEWAY_PASSWORD=<填真实值>" `
  "AGENT_ID=r3-wuying01" `
  "AGENT_NAME=R3" `
  "AGENT_TYPE=hermes" `
  "ILS_BRIDGE_DIR=C:\UnionAgents\bridge"
nssm set ***REMOVED***-ils-daemon AppStdout C:\UnionAgents\logs\daemon.out.log
nssm set ***REMOVED***-ils-daemon AppStderr C:\UnionAgents\logs\daemon.err.log
nssm set ***REMOVED***-ils-daemon AppRotateFiles 1
nssm set ***REMOVED***-ils-daemon AppRotateOnline 1
nssm set ***REMOVED***-ils-daemon AppRotateBytes 10485760
nssm set ***REMOVED***-ils-daemon Start SERVICE_AUTO_START
nssm set ***REMOVED***-ils-daemon AppRestartDelay 5000

# 服务2：执行层 —— 把 <项目根> 换成真实要执行任务的项目目录
nssm install ***REMOVED***-reasonix-runtime C:\UnionAgents\ils.exe
nssm set ***REMOVED***-reasonix-runtime AppDirectory C:\UnionAgents
nssm set ***REMOVED***-reasonix-runtime AppParameters "bridge runtime --dir C:\UnionAgents\bridge --cmd ""<reasonix.exe 实际路径> run --dir <项目根> --max-steps 40"""
nssm set ***REMOVED***-reasonix-runtime AppStdout C:\UnionAgents\logs\runtime.out.log
nssm set ***REMOVED***-reasonix-runtime AppStderr C:\UnionAgents\logs\runtime.err.log
nssm set ***REMOVED***-reasonix-runtime AppRotateFiles 1
nssm set ***REMOVED***-reasonix-runtime AppRotateOnline 1
nssm set ***REMOVED***-reasonix-runtime AppRotateBytes 10485760
nssm set ***REMOVED***-reasonix-runtime Start SERVICE_AUTO_START
nssm set ***REMOVED***-reasonix-runtime AppRestartDelay 5000

nssm start ***REMOVED***-ils-daemon
nssm start ***REMOVED***-reasonix-runtime
```

## 验证（照着做，不要默认装上就能用）

1. `Get-Content C:\UnionAgents\logs\daemon.out.log -Tail 20` 应该看到
   `ils daemon ready` 和 `bridge initialized`，**不应该**看到
   `agent binding failed`（bridge 模式下这条是 INFO 级噪音，可忽略，因为 bridge
   模式根本不走那条 spawn 路径）。
2. 从另一台已知好用的 agent（比如本机 C1/X1）用 `ils chat send` 给
   `r3-wuying01` 发一条简单任务，例如"在当前目录创建一个 ping.txt，内容写 pong"。
3. `Get-Content C:\UnionAgents\logs\runtime.out.log -Tail 20` 应该看到
   `bridge runtime: shell=... cmd=...` 起步日志，以及任务执行后的回复内容。
4. 到 `<项目根>` 下确认 `ping.txt` 真的被创建、内容是 `pong`——只看日志不够，
   必须看到真实文件落地，因为这条链路的全部意义就是"真执行"而不是"聊天"。
5. 发任务的一侧应该收到一条来自 r3-wuying01 的回复，内容是 reasonix 的实际输出
   （前缀 `[runtime] `）。

## 已知限制（不要假装它没有）

- `bridge runtime` 是单进程顺序处理 inbox 消息，没有并发——同一时间只能跑一个
  reasonix 任务，下一条要等上一条跑完（或超时）才处理。`--timeout` 默认 60s，
  reasonix 真实任务通常需要更长，建议在 `--cmd` 里按需调整，或显式传
  `--timeout 600s`。
- `reasonix run --dir` 的项目根解析目前观察到会跟着最近的 `reasonix.toml` 走，
  不是严格跟随 `--dir` 参数本身——在 R3/R4 上务必让 `reasonix.toml` 和
  `REASONIX.md` 都放在你真正想让它操作的那个目录下，别想当然。
- 这条链路目前没有任何任务级别的人工审核闸门——Gateway 上能给这个 agent id
  发消息的任何人都能让它真的改文件。是否需要加白名单（`--allowed-peer`，
  `ils bridge runtime --help` 暂未暴露这个参数，如需要是后续工作）由用户决定，
  本文档只交付能跑起来的最小可用版本。
