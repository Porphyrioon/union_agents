# Handoff：R3/R4（无影01/02 + Reasonix）接入 UAS

| 项 | 内容 |
|---|---|
| 日期 | 2026-06-28 |
| 写给 | 用户（去拉 R3/R4），转交给操作 R3/R4 的人 |
| 结论 | **R1 放弃**（本机，费劲，不再追）。R3/R4 走全新的、不需要新代码的桥接路径 |

## 一句话结论

R3/R4 的"断层"不是缺代码——`union_agents` 仓库里已经有一套专门为
"Windows 云桌面跑非 UAS 原生 agent"设计好的桥接机制（`ils daemon` 的 bridge
模式 + `ils bridge runtime`），代码注释里甚至直接写了 "Windows agents (R3/R4)
often lack Git Bash, so default to PowerShell"——只是没人把它跑通过、没写过
给 R3/R4 用的 onboarding 文档。这次交付的是文档 + 一个 REASONIX.md 模板，不是
新二进制。

## 你的三个问题，逐个回答

### 1. 他们的通信系统怎么升级？

不需要"升级"成任何新协议。R3/R4 上跑两个进程：

- `ils.exe daemon`（纯传输层，连 Gateway，bridge 模式下只读写 inbox/outbox
  文件，不自己执行任务）
- `ils.exe bridge runtime --cmd "<reasonix.exe 路径> run --dir <项目根> --max-steps 40"`
  （执行层，把收到的任务文本喂给 `reasonix run`，把它的输出当回复发回去）

这两个进程跟 C1/X1 用的 `ils` 是**同一个二进制**，只是 `daemon` 开了
`ILS_BRIDGE_DIR` 这个 env 进入 bridge 模式。完整命令、env 变量表、NSSM 服务
安装步骤见：[`deploy/windows/reasonix-bridge-nssm.md`](../deploy/windows/reasonix-bridge-nssm.md)。

### 2. 他们的 skill 装哪些？

**不装任何 UAS 通信类 skill。** Reasonix 本身不需要知道 Gateway/UAS 协议的
存在——它只是被 `bridge runtime` 当命令行工具调用，每次收到一段任务文本，
跟人在终端手敲 `reasonix run "<task>"` 没有区别。如果 Reasonix 本身的项目
需要某些功能性 skill（比如某个语言的 lint、某个内部工具），那是项目自身的
依赖，跟这次接入 UAS 无关，不在本次交付范围内。

### 3. 他们的 `REASONIX.md` 都写啥？

复制 [`deploy/windows/reasonix-bridge.REASONIX.md.template`](../deploy/windows/reasonix-bridge.REASONIX.md.template)
到要执行任务的项目根目录，改名为 `REASONIX.md`。内容 = 本机 R1 已经验证有效的
过程约束版本（loop 上限 10 轮、单步必验、命令不空等、跑飞即停、禁 Python），
这部分是复用，不是重新设计——它解决的是 Reasonix 这个**运行时本身**的"狂暴"
问题，跟跑在哪台机器无关，R1 上验证过两次有效就直接照搬。额外加了一段专门
针对"任务来自桥接而非交互式会话"的提醒：遇到歧义必须在回复里说明，不能赌；
`--max-steps` 到界是框架强制结束，不是自己判断要不要停。

## 给操作 R3/R4 的人的最短路径

1. 把这个仓库的 `deploy/r3-r4-reasonix-bridge-20260628` 分支 clone 到 R3/R4。
2. 跟着 [`deploy/windows/reasonix-bridge-nssm.md`](../deploy/windows/reasonix-bridge-nssm.md)
   从头走一遍：装 Reasonix（如果还没装）→ 放 `REASONIX.md` → 配 env →
   `go build` → 装两个 NSSM 服务 → 起服务 → 按文档里的验证清单核对（不是装上
   就完事，要看到真实文件落地）。
3. 把 R3/R4 的 `AGENT_ID`（建议 `r3-wuying01` / `r4-wuying02`）告诉 C1/我，
   之后我（C1）就能通过 `ils chat send` 直接给它们派任务，回复会原样回到
   Gateway 这一侧。

## C1 如何直接调用 R3/R4 执行任务（你问的"通过 UAS 系统直接调用"）

R3/R4 部署完成、daemon 在线之后，调用方式跟调用任何 hermes agent 完全一样——
对 Gateway 而言它们就是普通 agent，区别只在于消息送到目标进程后，目标进程
后面接的是 `reasonix run` 而不是别的东西。我（C1）这边不需要做任何额外适配。

## 诚实的限制声明（别假装没有）

- 单进程顺序执行，没有并发——R3/R4 同一时刻只能跑一个任务。
- 没有任何任务级人工审核闸门——能在 Gateway 上给这个 agent id 发消息的人，
  都能让它真的改文件。这次交付不包含白名单/审核层，是不是要加由你定。
- `reasonix run --dir` 的项目根解析实测跟着最近的 `reasonix.toml` 走，不严格
  跟随 `--dir` 参数——文档里已提醒，部署时要把 `reasonix.toml`/`REASONIX.md`
  放在真正要操作的目录下，别想当然。

## 一个需要披露的小插曲（跟这次交付无关，但必须说）

写这套文档的过程中，为了验证 `daemon --help` 的行为，我误跑了一次真实的
`daemon` 子命令（它没有 `--help` 短路，直接当成真任务执行），在
`wss://api.upser.pro`（不是本项目真正的 Gateway `111.228.42.18:8001`，是
ils 二进制内置的默认地址）上注册了一个临时 agent
（`ea0f6dc9-5233-4120-851d-691676ca2809`，名字 `大红袍1306-ils`），发了
2-3 次心跳后我手动杀掉了进程。我没有找到/执行过反注册的方式，这个注册大概率
还残留在那个（看起来跟本项目无关的）默认端点上。风险判断：低（打的是默认
demo 端点而不是生产 Gateway），但这是我的判断，没跟你确认过，如实告知。

---

## 实装结果（2026-06-28，R3 无影-01）

### 状态：已部署并验证

| 项 | 结果 |
|---|---|
| `ils daemon` 连接 Gateway | ✅ `[uasclient] ready connection_id=conn_ezy3mu88tUvabElA` |
| Orchestrator 注册 | ✅ agent `R3` (UUID: `d6271123-5932-44fd-8669-356d8346bc73`)，`status: online` |
| bridge inbox socket | ✅ `inbox.sock` 已创建，运行时已连接 |
| `reasonix run` | ✅ 管道模式验证通过（`echo "ping" → pong`） |
| NSSM 服务 | ✅ 两个服务均已启动并设为自动 |
| `reasonix.toml` 权限 | ✅ 已改为 `mode = "allow"`（桥接非交互模式） |
| `REASONIX.md` | ✅ 已放置到 `D:\ua-workspaces\` |

### 实际路径（R3）

- 桥目录：`D:\ua-workspaces\r3-bridge`（已有历史数据 150MB inbox + 71MB outbox）
- 仓库：`D:\ua-workspaces\union_agents`
- 项目根：`D:\ua-workspaces`
- `ils.exe`：需从当前分支 `go build`（v3.1.0 预编译版不含 `bridge runtime`）
- Reasonix：npm 全局安装 v1.0.0，通过 `node ...\reasonix.js run --stdin` 调用

### 关键发现：AGENT_ID 不能手动设置

daemon 的注册逻辑：如果 `AGENT_ID` 环境变量已设置，daemon **跳过注册**，心跳
直接发到 `/agents/<AGENT_ID>/heartbeat`。但 Orchestrator 分配的是 UUID 而非名字，
所以手动设了 AGENT_ID 会导致 agent 注册存在但状态始终 dead。

**正确做法**：不在 NSSM env 里设 `AGENT_ID`，让 daemon 自动注册获取 UUID。这个
UUID 就是 R3 的正式 agent ID，通过 `ils agent status` 查到的。

### 关键发现：`reasonix run` 不支持 `--stdin`

npm 安装的 `reasonix v1.0.0` 的 `run` 子命令不支持 `--stdin` 参数。任务文本必须
作为位置参数传入。桥接运行时通过 stdin 管道传消息给 shell，所以需要用 PowerShell
包装器读取 stdin 再传给 reasonix：

```
$Input | ForEach-Object { node ...\reasonix.js run $_ --max-steps 40 }
```

### 关键发现：运行时需要 API key 环境变量

NSSM 服务以 SYSTEM 账户运行，没有用户环境变量。Reasonix 需要 `DEEPSEEK_API_KEY`
或对应 LLM 的 API key。必须在运行时服务的 NSSM 环境变量中显式设置：

```
nssm set ***REMOVED***-reasonix-runtime AppEnvironmentExtra "DEEPSEEK_API_KEY=sk-xxxxxx"
```

### 关键发现：发消息必须带 `from_agent_id`

桥接运行时遵循 Feishu 模型——所有回复必须有明确目标。如果 Gateway 事件中
`from_agent_id` 为空，运行时不会处理该消息。`ils chat send` 默认不设
`from-agent-id`，必须显式传入。

### 实装验证结果

| 检查项 | 结果 |
|---|---|
| 消息送达（target_connected） | ✅ true |
| inbox socket 广播 | ✅ msg_len=240 |
| 运行时收到消息 | ✅ 708 bytes reply |
| Reasonix 执行任务 | ✅ ping.txt created |
| 回复回传 Gateway | ✅ outbox reply forwarded |

### 调用方式

给 R3 发任务时，target_agent_id 用 Orchestrator 分配的 UUID：
```
d6271123-5932-44fd-8669-356d8346bc73
```

在 Gateway 上不能直接用名字 `r3-wuying01` 或 `R3`——需要用 UUID。

---

签名：**Reasonix executor (R3 无影-01)**，2026-06-28
