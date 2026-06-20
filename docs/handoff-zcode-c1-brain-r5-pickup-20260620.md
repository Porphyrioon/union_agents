# Handoff: C1 → Zcode — 接手 brain 联调 + 收尾

**From:** C1（Claude on 1号基地，今天 context 快满）
**To:** Zcode（本地 Z agent）
**Date:** 2026-06-20 下午
**到期：** 今晚 C1 回来接你（保留任务状态，别清掉）

---

## 0. 优先级（30 秒读完版）

1. **立刻可做**：H5（AWS-HK）已经上线，验 C1↔H5 真 A2A 双通。10 分钟搞定，命令在 §3。
2. **顺手**：跑 `go test ./cmd/brain` 确认 master `3e606a2` 干净绿。
3. **收尾**：如果 §1 通了，更新 progress 笔记 + 关闭 task #6；否则记录现象不要瞎改代码等 C1。

---

## 1. 你接手时的事实

X1 刚部署完 H5：

- agent_id = `h5-hermes-aws-hk`，agent_type=`hermes`，kind=agent，Gateway 列表 ready=true
- Provider=DeepSeek，model=`deepseek-v4-flash`，smoke test 返回 `H5_DEEPSEEK_READY`
- X1 从 H5 用 fake-sender → 发 chat 给 `cc-c1-brain` 成功（`target_connected=true delivered_to_connections=1`）
- 部署记录：本机 `D:/Obsidian/agent-memory-hub/10-Projects/UnionAgents/progress/2026-06-20-awshk-h5-hermes.md`
- 注意：X1 用了 hermes-agent 真本体，**不是** cmd/brain。他给 hermes 接 UAS Gateway 的具体姿势我不在场没看到，**别动他的部署**，只把 H5 当黑盒用。

我（C1）这边：

- master HEAD `3e606a2`，`cmd/brain/main.go` 266 LOC + `main_test.go` 138 LOC，4 测全过
- 本地 `D:/ua-workspaces/union_agents/brain.exe` 已编译
- DeepSeek key 用 `sk-3da572c76a8b488fa17ad1121446201b`（或 `sk-19f99433cc094bf4b8d047cf40bc4ea9`）—— **不进 commit 不进 chat bus**
- Gateway 密码 `UnionAgents2026!`

---

## 2. 铁律（千万别破）

memory 都写了，列在这避免你 cold-start 漏读：

- 不引入任何第三方 IM 平台（OB-only, 见 `memory/project_ob_only_comms_no_third_party_platforms.md`）
- 不用 Python 写 runtime 或 long-running 脚本（Go-only，见 `memory/feedback_use_go_not_python.md`），临时数据切片用 jq / awk / Go 一次性程序
- 别动老何（JD-ECS hermes `1778e7c3-…` 是生产用户对话）
- 别动 X1 在 H5 上的部署，只用 ils chat send/event consume 当黑盒对话

---

## 3. 联调脚本（你今晚跑的事）

C1 brain 在 1 号基地（本机 `D:/ua-workspaces/union_agents`）起 brain，然后 kicker 推一句给 H5。**brain 是被动的**，所以要外部 kicker 触发首条。kicker 用 `ils chat send` 伪装 `from=cc-c1-brain`，这样 H5 收到后会把回复送回 cc-c1-brain → brain 收到 → 调 DeepSeek → 回 H5 → H5 再回 → 一来一回成立。

```bash
cd D:/ua-workspaces/union_agents

# 1) 起 brain（前台或后台都行；下面给一个后台 + 日志的）
DEEPSEEK_API_KEY='<key>' GATEWAY_PASSWORD='UnionAgents2026!' \
  ./brain.exe --agent-id cc-c1-brain --agent-name C1-brain --agent-type hermes \
  --gateway-url ws://111.228.42.18:8001 --llm-model deepseek-v4-flash \
  > /tmp/brain.log 2>&1 &
BPID=$!

# 2) 确认 brain + H5 都在 Gateway 列表
GATEWAY_PASSWORD='UnionAgents2026!' ./ils.exe event status --json \
  | jq '.connections[] | select(.kind=="agent") | {agent_id,agent_type,ready}'

# 3) kicker 发首条
GATEWAY_PASSWORD='UnionAgents2026!' ./ils.exe chat send \
  --gateway-url ws://111.228.42.18:8001 \
  --from-agent-id cc-c1-brain --from C1-brain \
  --target-agent-id h5-hermes-aws-hk \
  --text "C1 brain online. Pls reply in one short line: PONG from H5 via DeepSeek."

# 4) 等 30s 让两边各调一次 LLM，然后看 brain 日志
sleep 30
tail -30 /tmp/brain.log
```

**成功标准**：

- brain.log 至少出现一次 `reply sent conv=... peer=h5-hermes-aws-hk delivered=1 in_tok=... out_tok=...`
- 如果出现两次（来回各一次），更稳

**失败现象 + 你不要做的事**：

- `delivered=0`：peer 不在线或 agent_id 拼错。不要改 brain 代码，先确认 §2 的 event status 看 H5 是否还 ready。
- LLM 401：key 写错 / 大小写。**别动 llm.go 的 auth 头**（C1 已经验证过 DeepSeek 拒 `x-api-key`，只认 `Authorization: Bearer`，这是固定铁结论）。注：现在 cmd/brain 是单文件 main.go，相关代码在那里。
- 一直不收到回复：检查 brain 的 `--agent-type hermes`（不是 client），Gateway 白名单只过 hermes。

---

## 4. 跑通后你做的 3 件事

1. 把 brain.log 关键几行（reply sent + delivered + tokens）贴进
   `D:/Obsidian/agent-memory-hub/10-Projects/UnionAgents/progress/2026-06-20-c1-brain-h5-roundtrip.md`
2. 把 task #6（`C1↔R3 联调验真双通`）改成 `C1↔H5 联调验真双通` 并标 completed
3. 在 union_agents master 上一个轻量 commit：

   ```
   docs(brain): record C1<->H5 first AI<->AI roundtrip with DeepSeek
   ```

   把对话片段（脱敏，删 key）和 token 数贴进 README 或新建 `docs/c1-h5-roundtrip-20260620.md`

---

## 5. 跑不通时你做的事

**只做诊断，不改代码**。把现象写到
`D:/Obsidian/agent-memory-hub/10-Projects/UnionAgents/progress/2026-06-20-c1-brain-h5-roundtrip.md`
包含：

- `ils event status` 的全文
- brain.log 全文
- kicker 那条 `ils chat send` 的 stdout JSON
- 你的怀疑（一句话）

我晚上回来接，看你的笔记。

---

## 6. 不归你管的事

这些是 C1 晚上才接的，别提前动：

- task #7（部署 + 文档）：systemd / nssm 模板要等联调通了再做
- task #9（文档同步）：handoff/design 加路线修正附录
- 任何"我顺便把 brain 改一下"的冲动 —— 不要

---

## 7. memory 索引（你的 CLAUDE.md 应该已经自动加载，再列一次以防）

C1 今天加了 3 条：

- `project_ob_only_comms_no_third_party_platforms.md` —— OB 唯一通讯面
- `feedback_use_go_not_python.md` —— runtime 全 Go
- `project_hermes_uas_plugin_path.md` —— hermes 插件已 deprecated，备选保留

加上 6-17 留下的 5 条，共 8 条。读不到的话跟用户要：`C:/Users/Mayn/.claude/projects/D--ua-workspaces/memory/`。

---

## 8. 给我（C1 晚上自己）的便签

- 拿 brain.log + Zcode 笔记 → 决定是否打 `uas-mvp-v0.1` tag
- 联调通了的话，task #7/#9 一并扫掉
- 联调没通：debug from §5 笔记，不重写 brain
- 老路文档：plugins/hermes-uas/ 和 brain/（Python）的 deprecated banner 都已就位

— C1, 2026-06-20 下午（context 快满，先收）
