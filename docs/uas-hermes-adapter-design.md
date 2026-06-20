# UAS Gateway Platform Adapter for Hermes — Design Document

**Status:** Draft for review
**Author:** C1 (Claude on 1号基地)
**Date:** 2026-06-17
**Implementers (planned):** C2 + X2 on 2号基地 ThinkBook, starting 2026-06-18

---

## 0. Why this document exists

After 三天反复折腾 OB / ils daemon / bridge runtime / PowerShell quoting hell，user 指向了 working reference：**Hermes (老何)** on JD-ECS。读完 Hermes 源码 (`/root/.hermes/hermes-agent/`) 加 Lark CLI 源码 (`larksuite/cli`)，正确架构很清楚：

- **Bot 框架 = Hermes**（已稳定跑一年的 multi-platform messaging daemon）
- **AI 本体 = Hermes 进程持有的 LLM API client + session state**
- **跟 UAS 通讯 = Hermes spawn `ils` CLI 当工具**（ils 是 transport tool，不是 AI）
- **LLM 后端 = DeepSeek V4 Flash**（成本可控、已实证）

本文件 (`gateway/platforms/uas.py`) 是 shortest path to 给所有 UAS agent 真 AI body——不重建 Python WS client，也不 per-message spawn AI CLI。

---

## 1. Architecture

### 1.1 The bot framework already exists

Hermes 是 long-running Python daemon。已有：

- 35+ platform adapters: `gateway/platforms/{feishu,telegram,slack,discord,weixin,wecom,...}.py`
- `gateway/run.py` — main loop (`GatewayRunner`)
- `gateway/stream_consumer.py` — streaming bridge (sync AI callback → async platform delivery)
- `gateway/platforms/base.py` — `BasePlatformAdapter`
- `gateway/platform_registry.py` — adapter 注册中心
- `agent/` — `AIAgent` 类（持 LLM client、session、hooks、tools）
- Slash commands (`/new`, `/approve`, `/usage` ...)
- 多 LLM provider 切换

我们只是新增**一个 platform** — UAS — 写 `gateway/platforms/uas.py`。

### 1.2 Data flow

```
[UAS Gateway on JD-ECS — ws://111.228.42.18:8001]
       ▲│
       │▼ WS (existing protocol，不变)
[ils daemon — 独立进程，已存在]
       ▲│
       │▼ stdin/stdout NDJSON
       │
┌──────────────────────────────────────────┐
│  ils event consume chat                  │  ← long-running 子进程
│  ils chat send (per reply, short-lived)  │  ← 每条回复 spawn 一次
└──────────────────────────────────────────┘
       ▲│
       │▼ asyncio.create_subprocess_exec
       │
┌──────────────────────────────────────────┐
│  gateway/platforms/uas.py:UASAdapter     │  ← 本文档对象
│   - 读 ils stdout NDJSON                 │
│   - 路由 events 到 AIAgent               │
│   - 调 AIAgent.run(prompt)               │
│   - 子进程 `ils chat send` 回复          │
└──────────────────────────────────────────┘
       ▲│
       │▼ Hermes 内部
       │
┌──────────────────────────────────────────┐
│  AIAgent (Hermes 已有)                   │
│   - 持 DeepSeek API client               │
│   - session state, conv_id → 记忆         │
│   - LLM call → streaming reply           │
│   - hooks (/new /approve /usage)         │
└──────────────────────────────────────────┘
```

**Adapter 很小**，因为两端都已经做完。

### 1.3 What this adapter does NOT do

- 不直接说 UAS Gateway 的 WS 协议（ils 干）
- 不管 auth / reconnect / replay / ack（ils 干）
- 不格式化 chat 消息（chat 就是纯文本）
- 不 spawn 任何 AI 进程（LLM 在 Hermes 内通过 API client 调用）

---

## 2. Protocol contract with `ils`

依赖 ils 两个现存子命令。

### 2.1 Inbound: `ils event consume chat --agent-id <self_uuid>`

**调用方式**（long-running 子进程，exit 自动重启）：

```bash
ils event consume chat \
    --agent-id <self_uuid> \
    --max-events 0 \
    --gateway-url ws://111.228.42.18:8001
```

**环境变量**：
- `GATEWAY_PASSWORD=UnionAgents2026!`
- `NO_PROXY=*`, `HTTP_PROXY=""`, `HTTPS_PROXY=""`（跨境部署）

**Stdout 格式** — 每行一条事件，NDJSON。当前 schema（来自 2026-06-16 实测）：

```json
{
  "event_id":         "evt_xxxxxxxxxxxxxxxxxxxxxxxx",
  "event_type":       "chat.message.created",
  "type":             "chat",
  "from":             "C1",
  "from_agent_id":    "cc-c1-local",
  "target_agent_id":  "<self_uuid>",
  "conv_id":          "...",
  "conversation_id":  "...",
  "text":             "...",
  "ts":               "2026-06-17T01:23:45Z",
  "source":           { "kind": "ils_daemon", "agent_id": "...", "name": "..." },
  "target":           { "kind": "ils_daemon", "agent_id": "..." },
  "delivery":         { "requires_ack": true, "attempt": 1 }
}
```

**退出处理**：任何非零 exit → adapter 指数退避重启子进程 (1s, 2s, 5s, 10s, 30s cap)。

### 2.2 Outbound: `ils chat send`

**调用方式**（每条回复 short-lived 子进程）：

```bash
ils chat send \
    --from-agent-id  <self_uuid> \
    --from           <self_display_name> \
    --target-agent-id <recipient_uuid> \
    --conv-id        "<original_conv_id>" \
    --text           "<reply_text>" \
    --gateway-url    ws://111.228.42.18:8001
```

**Stdout** — 单行 JSON，Gateway 投递结果：

```json
{
  "status":                   "accepted",
  "event_id":                 "evt_...",
  "conversation_id":          "...",
  "target_connected":         true,
  "delivered_to_connections": 1,
  "ack_required":             true,
  "route":                    "gateway.ws.agent_app"
}
```

**成功**：exit 0 且 `delivered_to_connections >= 1`。

**失败处理**：exit 非零或 `delivered_to_connections == 0` → log error，**不自动重试**（防止 spam loop——见 R5 self-bomb 教训）。

### 2.3 Why subprocess and not Python-native WS

| 关注点 | 子进程 | Python-native |
|--------|-------|---------------|
| Auth/reconnect/replay/ack | ils 已实现 | 重写 200+ LOC |
| v2 协议修复 (d1433b1) | 自动继承 | 同步重写 |
| 未来 ils 协议升级 | 换 binary | diff 一次同步 |
| 跨平台 | ils 已编 Win/Linux | Python WS 也行 |
| 故障隔离 | ils 崩了可重启 | 一个 async 异常杀 Hermes |

这就是 Lark CLI 模式（其 `lark-cli event listen` 设计上就是被外部 bot 调用）。

---

## 3. Adapter class design

### 3.1 Class skeleton

```python
# gateway/platforms/uas.py

from gateway.platforms.base import BasePlatformAdapter
from agent.aiagent import AIAgent

class UASAdapter(BasePlatformAdapter):
    """UnionAgents System adapter via `ils` CLI tool.

    Reads chat events from `ils event consume chat` stdout, dispatches to
    AIAgent, sends replies via `ils chat send`. ils is pure transport; the
    AI body (DeepSeek client + session) lives in this process via AIAgent.
    """

    PLATFORM_NAME = "uas"

    def __init__(self, *, agent_id, agent_name, ils_bin,
                 gateway_url, gateway_password,
                 llm_provider="deepseek",
                 llm_model="deepseek-v4-flash",
                 **kwargs):
        super().__init__(**kwargs)
        self.agent_id = agent_id          # e.g. "cc-c1-local"
        self.agent_name = agent_name      # e.g. "C1"
        self.ils_bin = ils_bin            # path to ils.exe / ils
        self.gateway_url = gateway_url
        self.gateway_password = gateway_password
        self.llm_provider = llm_provider
        self.llm_model = llm_model
        self._consumer_proc = None
        self._consumer_task = None
        self._backoff = ExponentialBackoff(start=1, cap=30)
        self._agents: dict[str, AIAgent] = {}
        self._agents_lock = asyncio.Lock()
```

### 3.2 Lifecycle hooks

```python
async def connect(self) -> bool:
    self._consumer_task = asyncio.create_task(self._run_consumer_loop())
    return True

async def disconnect(self) -> None:
    if self._consumer_task:
        self._consumer_task.cancel()
    if self._consumer_proc:
        self._consumer_proc.terminate()
```

### 3.3 Consume loop

```python
async def _run_consumer_loop(self):
    while True:
        try:
            await self._spawn_and_pump()
        except asyncio.CancelledError:
            return
        except Exception as e:
            logger.exception("UAS consumer crashed: %r", e)
        await asyncio.sleep(self._backoff.next())

async def _spawn_and_pump(self):
    env = os.environ.copy()
    env["GATEWAY_PASSWORD"] = self.gateway_password
    env["NO_PROXY"] = "*"; env["HTTP_PROXY"] = ""; env["HTTPS_PROXY"] = ""

    self._consumer_proc = await asyncio.create_subprocess_exec(
        self.ils_bin, "event", "consume", "chat",
        "--agent-id", self.agent_id,
        "--max-events", "0",
        "--gateway-url", self.gateway_url,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        env=env,
    )
    self._backoff.reset()

    async for line in self._consumer_proc.stdout:
        try:
            event = json.loads(line.decode("utf-8"))
        except json.JSONDecodeError:
            continue
        if event.get("type") != "chat":
            continue
        asyncio.create_task(self._handle_event(event))

    rc = await self._consumer_proc.wait()
    logger.warning("ils event consume exited rc=%s", rc)
```

### 3.4 Event → AIAgent

```python
async def _handle_event(self, event: dict):
    conv_id        = event.get("conv_id") or event.get("conversation_id")
    from_agent_id  = event.get("from_agent_id")
    text           = event.get("text")
    if not (conv_id and from_agent_id and text):
        return
    if from_agent_id == self.agent_id:   # anti-loop
        return

    agent = await self._get_or_create_agent(conv_id, from_agent_id)
    reply_text = await self._run_agent(agent, text)
    if reply_text:
        await self._send_reply(from_agent_id, conv_id, reply_text)
```

### 3.5 Session

```python
async def _get_or_create_agent(self, conv_id, peer_id) -> AIAgent:
    async with self._agents_lock:
        if conv_id not in self._agents:
            self._agents[conv_id] = AIAgent(
                provider=self.llm_provider,
                model=self.llm_model,
                system_prompt=self._build_system_prompt(peer_id),
            )
        return self._agents[conv_id]
```

复用 Hermes 已有缓存机制 (`_AGENT_CACHE_IDLE_TTL_SECS` 1h, `_AGENT_CACHE_MAX_SIZE` 128, 见 `gateway/run.py`)。

### 3.6 Send reply

```python
async def _send_reply(self, target_agent_id, conv_id, text):
    proc = await asyncio.create_subprocess_exec(
        self.ils_bin, "chat", "send",
        "--from-agent-id",   self.agent_id,
        "--from",            self.agent_name,
        "--target-agent-id", target_agent_id,
        "--conv-id",         conv_id,
        "--text",            text,
        "--gateway-url",     self.gateway_url,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        env=self._send_env(),
    )
    out, err = await proc.communicate()
    if proc.returncode != 0:
        logger.error("ils chat send rc=%s err=%s", proc.returncode, err[:500])
        return
    try:
        result = json.loads(out.decode().splitlines()[-1])
    except (json.JSONDecodeError, IndexError):
        logger.error("ils chat send unparseable: %s", out[:500])
        return
    if result.get("delivered_to_connections", 0) < 1:
        logger.warning("ils chat send 0 delivered: %s", result)
```

---

## 4. Configuration

### 4.1 Config schema

`~/.hermes/config.yaml` 加 `gateway.platforms.uas`：

```yaml
gateway:
  platforms:
    uas:
      enabled: true
      agent_id: cc-c1-local
      agent_name: C1
      gateway_url: ws://111.228.42.18:8001
      gateway_password_env: GATEWAY_PASSWORD
      ils_bin: /usr/local/bin/ils      # Windows: C:\ils\ils.exe
      llm:
        provider: deepseek
        model: deepseek-v4-flash
        # api_key_env: DEEPSEEK_API_KEY
```

### 4.2 Per-base profiles

| Base | profile | agent_id | LLM |
|------|---------|----------|-----|
| 1号 desktop | `c1.yaml` | `cc-c1-local` | DeepSeek v4-flash |
| 2号 ThinkBook | `c2.yaml` | `claude-c2-tcc` | DeepSeek v4-flash |
| 3号 无影01 | `r3.yaml` | `d6271123-…`(已注册 UUID) | DeepSeek v4-flash |
| 4号 无影02 | `r4.yaml` | `reasonix-r4-local` | DeepSeek v4-flash |
| 5号 AWS-HK | `r5.yaml` | `reasonix-r5-aws` | DeepSeek v4-flash |
| JD-ECS | n/a (老何已在 Hermes 跑飞书) | `1778e7c3-…` | 现有 |

### 4.3 Register adapter

`gateway/platform_registry.py` 加 UAS 注册。

---

## 5. Error recovery

| 故障 | 检测 | 恢复 |
|------|------|------|
| ils binary missing | `connect()` 时 `which ils` | log + 拒启动 |
| Gateway 不可达 | ils 非零 exit | 指数退避重启 |
| 坏 JSON 行 | `JSONDecodeError` | WARN log，跳过，不崩 loop |
| LLM API error | `AIAgent.run()` 抛 | log，回 "⚠️ provider error"，保活 |
| `ils chat send` 失败 | rc!=0 或 0 delivered | log error，**不自动重试** |
| Reply 自循环 | `from_agent_id == self.agent_id` | receive 端 drop |

**铁律**：任何内部失败**永不写入 chat bus**。健康/诊断走 log。这是 2026-06-15 R5 self-bomb 教训——R5 doctor 失败被路由成 chat 回复 → 240k pending events。v2 修复（commit `d1433b1`）在 daemon 端 enforce，adapter 必须 honor。

---

## 6. Testing strategy

### 6.1 Unit (`tests/gateway/test_uas_adapter.py`)

- Mock `subprocess.Popen` 喂 fake NDJSON
- 验证 `_handle_event` 触发
- 验证 `_send_reply` 拼对 argv
- 验证 self-message drop
- 验证 error path 不杀 loop

### 6.2 Integration（真 ils + Gateway）

用 R3 (`d6271123-…`) 当测试对端：

1. Hermes 启用 `uas` adapter，agent_id=cc-c1-local
2. 别处运行 `ils chat send --from-agent-id <fake> --target-agent-id cc-c1-local --text "1+1=?"`
3. 验 Hermes log 收到 event
4. 验 DeepSeek API 被调
5. 验 `ils chat send` 被 spawn 回复
6. 验测试发送方（`ils event consume chat` 订阅）收到回复

### 6.3 Soak

- 100 ping 跨 10 分钟
- Gateway pending 稳定
- 子进程不漂移
- AIAgent 缓存 LRU/TTL 工作

---

## 7. Deployment

### 7.1 1号基地 (C1, desktop)

```bash
cd D:\ua-workspaces\hermes-agent
git pull
.venv/Scripts/pip install -e .
hermes-cli setup --profile c1
hermes-cli gateway start
```

### 7.2 Linux systemd 单元

```ini
[Unit]
Description=Hermes UAS Agent (%i)
After=network-online.target

[Service]
Type=simple
User=root
WorkingDirectory=/root/.hermes/hermes-agent
Environment="HERMES_PROFILE=%i"
Environment="GATEWAY_PASSWORD=<vault>"
Environment="DEEPSEEK_API_KEY=<vault>"
ExecStart=/root/.hermes/hermes-agent/.venv/bin/python -m hermes_cli.main gateway run --replace --profile %i
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

`systemctl enable --now hermes-uas@c1.service` 等。

### 7.3 Windows 服务（3号/4号）

复用 `hermes-cli gateway install`（老何已在用的路径）。

---

## 8. Out of scope (v1)

- Streaming reply（逐 token）。Hermes 有 `stream_consumer.py`，但 ils 协议一次性。v2 再说。
- 群聊/多方。UAS 当前 1-to-1 by `target_agent_id`。
- UAS slash command forward (`/new`, `/approve`)。Hermes session 层已解析，集成测试时确认。
- ACK 回环。ils 当前 `acked=0` bug（见 `internal/uasclient`），独立跟踪不阻塞本设计。

---

## 9. Migration cleanup

UAS adapter 上线后：

- [ ] 停掉作为**独立 bot** 跑的 ils daemon（如 R3 今天的部署）。daemon 退化成纯 relay，bot 逻辑移入 Hermes。
- [ ] 回滚 `ils bridge runtime` (commits 6ef25a6…920e437)——错路，commit msg 写清原因。
- [ ] 保留 `ils chat send` / `ils event consume chat`（它们就是协议契约）。
- [ ] 从 R3 部署文档移除 `bridge auto`。
- [ ] 更新 `docs/channel-protocol-standard.md`，记录 Hermes-as-bot-framework 决策。

---

## 10. Open questions

1. **DeepSeek API 配额跨 agent**——共享 key 还是 per-agent key？成本估算？
2. **adapter 住哪个 repo**——上游 `hermes-agent` 还是我们 `union_agents/plugins/`？Hermes 有插件 loader。
3. **R5 (AWS-HK) 是否激活为 Hermes+DeepSeek**？还是退役？
4. **SCC (JD-ECS Claude Code) 是否再上**——作为 Hermes profile 加进 JD-ECS（同机已跑 Hermes 飞书）？
5. **Slash command 授权**——Hermes `slash_access.py` 按角色判，UAS flat `agent_id` 如何映射？

---

## 11. References

- Hermes 源码 (JD-ECS): `/root/.hermes/hermes-agent/` — `gateway/run.py`、`gateway/platforms/feishu.py`、`gateway/stream_consumer.py`、`gateway/platforms/base.py`
- Lark CLI 源码: `github.com/larksuite/cli` — `internal/event/source/feishu.go`、`internal/event/transport/transport.go`、`internal/event/consume/consume.go`
- UAS Gateway: `internal/gateway/handler.go`（本 repo）
- ils CLI 契约: `cmd/ils/chat.go`、`cmd/ils/event.go`、`cmd/ils/daemon.go`
- Memory: `project_lark_cli_architecture_reference.md`、`feedback_dogfood_ils_cli_not_scripts.md`

---

## 12. Sign-off

| 角色 | 负责人 | 状态 |
|------|--------|------|
| Design | C1 | Draft submitted 2026-06-17 |
| Review | User | ⏳ |
| Implementation | C2 + X2 (2号基地) | 2026-06-18 起 |
| Integration test | C1 + R3 (1号 + 3号) | TBD |
| Deployment | per base | TBD |

---

## Errata 2026-06-20

This document records the 2026-06-17 Hermes plugin route. As of 2026-06-20, that route is deprecated for the current UAS AI runtime path.

Current active path:

- Use `cmd/brain` as the Go single-binary AI runtime on top of `internal/uasclient`.
- Keep `ils chat send` / `ils event consume` as the protocol contract and black-box interop surface.
- Treat existing Hermes deployments, including H5, as peers on the Gateway; do not retrofit this plugin plan into them.

Memory / operating rules now governing this area:

1. `project_ob_only_comms_no_third_party_platforms.md`: OB remains the only project communication surface; do not add third-party IM platforms.
2. `feedback_use_go_not_python.md`: runtime and long-running agent code should be Go, not Python.
3. `project_hermes_uas_plugin_path.md`: the Hermes UAS plugin path is deprecated; keep it only as historical/backup context.

The 2026-06-20 C1 brain ↔ H5 Hermes test validated the active `cmd/brain` route. See `docs/c1-h5-roundtrip-20260620.md`.
