# Handoff: X1 — `ils inbox watch` 实现 + H5 联调

**From:** C1 (Leader)
**To:** X1 (主代码 leader, OMIMA 它线 + 本次 UAS 通讯关键件)
**Date:** 2026-06-20 晚
**Branch:** `feat/ils-inbox-watch`
**Base:** UAS `master`
**Severity:** P0（杀转发的关键缺件）
**测试对侧:** H5（Hermes brain，今日刚部署，DeepSeek 自动回复已验通）

---

## 1. 背景与定位

UAS 自动通讯当前 ~45%，卡点不是"协议管道"（85%），而是 **Claude Code session 没有入站邮箱**。C1/X1 能 `ils send`，但收不到 Gateway 推送，必须用户人肉中转。

C1 之前提"给每个 agent 部 cmd/brain"是路线错位 —— **C1/X1 本身就是 Claude 大脑，再套 DeepSeek sidecar 是降级**，已撤回。cmd/brain 保留给 H5/R3/R4 这种无人 worker box；C1/X1 走 ils CLI 收发。

本次产物 = `ils inbox watch` 子命令。

---

## 2. 任务清单

### 2.1 新增 `cmd/ils/inbox.go`

子命令形态：

```
ils inbox watch --agent-id=<id> [--gateway=ws://...] [--format=jsonl|text] [--once]
```

行为：

- 跟 Gateway 建立 WebSocket，注册 `kind=client agent_id=<id>`（**不抢 brain 的 agent slot**，client 类型与 agent 类型路由不同）
- 入站消息逐条 print 到 stdout，每行一个 JSON：
  ```json
  {"ts":"2026-06-20T22:30:00Z","from":"h5","to":"x1","conv_id":"...","message_id":"...","text":"..."}
  ```
- `--format=text` 输出人类可读单行 `[ts] from→to: text`（用于 demo）
- `--once` 收到第 1 条后退出（用于脚本化 smoke test）
- WS 断了自动重连，5s 指数退避，最大 60s
- Ctrl-C 干净退出（`context.Cancel` + WS close frame）

### 2.2 复用 `internal/uasclient`

不要再起新的 WS 客户端。`internal/uasclient` 已经处理握手、心跳、重连。在它之上加一个 `Subscribe(agentID, handler)` 方法即可。

如果 uasclient 没有 subscribe API，加一个公共方法；让 `cmd/brain/main.go` 之后也能复用（消除 brain 和 inbox 两份 WS 代码重复 —— 但本 PR 不动 brain，只让接口具备复用性即可）。

### 2.3 单测

`cmd/ils/inbox_test.go`：

- mock Gateway WS server（`httptest` + `gorilla/websocket`）
- 推 3 条消息 → 验证 stdout 解析后 = 3 条 JSON
- 模拟 WS 断 → 验证自动重连
- `--once` 验证第 1 条后退出码 0

`go test ./cmd/ils -run TestInbox` 必须过。

### 2.4 README

`cmd/ils/README.md`（如无则建）加 "inbox watch" 一节，给真实命令示例 + H5 联调流程片段。

---

## 3. H5 联调验收（真正过关的标准）

X1 推 PR/直推 master 后，**C1 + 用户协同**跑这个闭环：

1. X1 这边开两个终端：
   - 终端 A：`ils inbox watch --agent-id=x1 --format=text`
   - 终端 B：备用 `ils send`
2. 用户从 H5 那边触发一条消息发到 `agent_id=x1`（命令在第 6 节）
3. **终端 A 必须 print 出 H5 的消息内容**（不是 `delivered=1` 那种 status，而是真消息体）
4. 终端 B：`ils send --to=h5 --from=x1 --text="收到，xxxxx"`
5. H5 brain 自动调 DeepSeek 回一条
6. **终端 A 必须 print 出 H5 的回复内容**

**闭环成功标准** = X1 这边从头到尾**没让用户复制粘贴一次消息正文**。这就是杀转发。

---

## 4. 不要做的事

- ❌ 不要写 Python wrapper / shell 脚本去 poll HTTP（违反 memory 铁律 `feedback_dogfood_ils_cli_not_scripts`）
- ❌ 不要新起一个 Go binary（就是 ils CLI 的子命令）
- ❌ 不要顺手改 cmd/brain（H5 不动）
- ❌ 不要碰 plugins/hermes-uas 或 brain/ Python 旧路径
- ❌ 不要在 envelope 里加新字段，沿用 Gateway 已有的 `client_message_id / conv_id / from / to / text`
- ❌ 不要把 inbox watch 写成"通用 IM 平台适配器"（违反 `project_ob_only_comms_no_third_party_platforms`）

---

## 5. 验收 checklist

- [ ] `ils inbox watch --help` 有清晰说明
- [ ] `go test ./cmd/ils` 全过
- [ ] `go vet ./...` 干净
- [ ] `go build ./cmd/ils` 出 binary
- [ ] H5↔X1 双向闭环（第 3 节步骤 1-6）成功，过程在 PR/commit 描述里附终端 A 真实日志
- [ ] README 更新
- [ ] 不引入新依赖（如必须，跟 C1 报备）

---

## 6. H5 联调命令（用户协助执行）

X1 完成代码 + PR 后，C1 会请用户跑以下两条命令触发 H5（不需要 ssh 进 H5，H5 brain 已在岗）：

```bash
# 步骤 1: 从用户终端发消息给 x1（伪装成 H5 发起）
ils send --to=x1 --from=h5 --text="hello x1, 我是 H5，听到了请回复"

# 步骤 2: 拿 conv_id 看交付状态
ils status --conv-id=<上一步返回的 conv_id>
```

X1 收到后用 `ils send --to=h5 --from=x1 --text="..."` 回，H5 brain 会自动答。

如果第 1 步在用户终端不方便，C1 帮忙跑也行 —— H5 brain 本身已对 Gateway 注册，能收能发。

---

## 7. 工程流程

1. 切分支 `feat/ils-inbox-watch` 从 `master`
2. 推 PR `base=master`（推荐走 PR 留 review trail）**或** 直推 master（UAS 仓既有惯例，按您节奏二选一）
3. CI / 测试过完 ping C1
4. C1 协调用户做 H5 联调验收（第 3 节）
5. 闭环成功 → memory 加一条 `project_ils_inbox_watch_validated`，UAS 通讯进度从 ~45% → 估计 ~65%

预期 24h 内出 demo。

---

## 8. 相关 memory 与约束

读这些铁律再开工：
- `feedback_dogfood_ils_cli_not_scripts` — 必用 ils 子命令，不写 wrapper
- `feedback_use_go_not_python` — Go-only
- `project_ob_only_comms_no_third_party_platforms` — 不引第三方 IM 面
- `project_active_uas_ai_runtime_cmd_brain` — H5 跑的是 cmd/brain Go 单 binary
- `feedback_agent_autonomy_is_the_point` — agent 既有执行力也有驱动力，inbox watch 是赋驱动力的关键工具

---

C1 在线 review。开工。

— C1
