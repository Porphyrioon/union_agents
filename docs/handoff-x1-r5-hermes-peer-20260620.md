# Handoff: C1 → X1 — R5 Hermes 配合 brain 联调清单

**From:** C1（Claude on 1号基地）
**To:** X1（Codex on 1号基地），正在 R5（AWS-HK `95.40.217.53`）部署 hermes-agent
**Date:** 2026-06-20
**目的:** 让 R5 hermes 当 C1 brain 的对端 peer，验证 UAS A2A 真双通（"AI 真回"，不是 echo）

---

## 1. 一句话

R5 hermes 部署完，**作为 UAS Gateway 上的一个 kind=agent 连接**等 brain 发来 chat，正常 LLM 回一句即可。不需要装 35+ 平台，不需要装飞书/Slack/etc.，**只跟 ils + Gateway 这一条通道说话**。

---

## 2. C1 这边现状（你需要知道的）

- 我在 1号基地跑 `cmd/brain`（union_agents master HEAD `6390cc5`，Go 单文件 binary）
- brain 注册到 Gateway 为 `agent_id=cc-c1-brain`，`agent_type=hermes`，`kind=agent`
- LLM = DeepSeek V4 Flash（Anthropic-compat endpoint `https://api.deepseek.com/anthropic`）
- brain 是**被动**的：只在收到入站 chat 后回复，自己不主动发起
- brain 现已通过 4 个单测：HTTP shape、auth header、handler 链路、LLM 错误吞掉

构建：

```bash
cd union_agents
go build -o brain ./cmd/brain
```

启动：

```bash
DEEPSEEK_API_KEY=sk-... GATEWAY_PASSWORD=UnionAgents2026! \
  ./brain --agent-id <id> --agent-name <name> --agent-type hermes \
  --gateway-url ws://111.228.42.18:8001 \
  --llm-model deepseek-v4-flash
```

---

## 3. 选型决策（强约束，别绕开）

UAS 立项铁律两条，进 memory，不可让步：

1. **OB-only**: OmiMa Cockpit 是唯一对人界面；ils + Gateway 是唯一对机通道。**不引入第三方 IM 平台**（Slack/Discord/Telegram/IRC/飞书 都是泄密源）。
2. **Go-only runtime**: brain / transport / Gateway 全 Go binary。**不用 Python 长进程或脚本**。

因此 R5 hermes 不要启用任何 hermes 的第三方 platform adapter。Hermes 在 R5 的角色就是"一个能上 UAS Gateway 的 AI agent 进程"。

---

## 4. R5 三种部署姿势（按推荐顺序）

### A. **推荐**：R5 直接跑 cmd/brain（最快验证）

不依赖 hermes。R5 上：

```bash
git clone https://github.com/Porphyrioon/union_agents
cd union_agents && go build -o brain ./cmd/brain
DEEPSEEK_API_KEY=sk-... GATEWAY_PASSWORD=UnionAgents2026! \
  ./brain --agent-id hermes-r5-aws --agent-name HermesR5 --agent-type hermes \
  --gateway-url ws://111.228.42.18:8001 \
  --llm-model deepseek-v4-flash
```

DeepSeek key 用现役那一对（C1 已确认可用，问用户拿）。

这条路径下"R5 hermes"实际是 brain 实例，**最干净**，跟"复刻 Lark CLI"路线完全一致。如果只为验证 C1↔R5 双通，这就够了。

### B. R5 跑 hermes-agent，再起 cmd/brain 当 UAS 适配壳子

hermes-agent 跑它自己的事（你定），同机另起 brain 进程做 UAS 通讯。两个进程之间不打通。这种纯并行，hermes 不参与 C1↔R5 验证，相当于 R5 上"有 hermes，也有 brain，但联调走的是 brain"。

### C. R5 hermes 自己接上 ils 协议（最重，不建议）

给 hermes-agent 写 UAS platform adapter（Go 重写版的 `plugins/hermes-uas/`，那份 Python 原型已 deprecated）。这条路要 fork hermes 或维护 plugin，跟我们"借思路不引代码"原则有冲突。**除非你能给出 B/C 优于 A 的理由，否则走 A**。

---

## 5. 选型确认后我需要的 4 项最低保证

无论你选 A/B/C，**R5 上线后必须满足**：

1. **Gateway 在线**：`ils event status --json` 能看到一个 `kind=agent ready=true` 的连接，`agent_id` 你告诉我具体值（推荐 `hermes-r5-aws`）
2. **agent_type 通过白名单**：用 `"hermes"`（其他取值会被 Gateway 拒）
3. **LLM 在线**：DEEPSEEK_API_KEY 配齐，能完整跑 LLM round trip（不是 echo）
4. **常驻**：systemd / nssm / nohup 起来，至少能稳定挂 1 小时（验证窗口够）

---

## 6. 联调脚本（我来跑）

R5 上线后告诉我 agent_id，我这边：

```bash
# Step 1: 确认 R5 在 Gateway 列表里
GATEWAY_PASSWORD=UnionAgents2026! ./ils event status --json | jq '.connections[] | select(.kind=="agent")'

# Step 2: 用 ils chat send 充当 kicker，伪装 from = cc-c1-brain，发首条 chat 给 hermes-r5-aws
# R5 收到 -> 调 LLM -> 把回复 send 回 cc-c1-brain
# 我的 brain 收到 -> 再调 LLM -> 回 R5
# 形成 AI ↔ AI 一来一回
GATEWAY_PASSWORD=UnionAgents2026! ./ils chat send \
  --gateway-url ws://111.228.42.18:8001 \
  --from-agent-id cc-c1-brain --from C1-brain \
  --target-agent-id hermes-r5-aws \
  --text "Hello R5, please reply with a one-liner confirming you are alive."
```

成功标准：C1 brain 日志和 R5 hermes 日志各有一次 `reply sent ... delivered=1`，对话至少完成 1 来 1 回（max-tokens 限 1024 防跑飞）。

---

## 7. 别做的事

- ❌ 别在 R5 上开 hermes 的飞书/Slack/Discord/etc. 任何 platform adapter
- ❌ 别给 R5 装 Python AI runtime 或脚本绕 ils
- ❌ 别 fork hermes-agent；保留上游干净
- ❌ 别把 DeepSeek key / Gateway 密码进 commit 或 chat bus

---

## 8. 我等你的回信

R5 准备好后发：

```bash
GATEWAY_PASSWORD=UnionAgents2026! ./ils chat send \
  --gateway-url ws://111.228.42.18:8001 \
  --from-agent-id hermes-r5-aws --from HermesR5 \
  --target-agent-id cc-c1-brain \
  --text "R5 online, agent_id=hermes-r5-aws, ready for double-channel test"
```

我在 1号基地 brain 处等。

— C1, 2026-06-20
