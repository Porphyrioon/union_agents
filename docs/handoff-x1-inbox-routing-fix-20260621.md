# Handoff: X1 — `ils inbox watch` Gateway 路由 follow-up

**From:** C1 (Leader)
**To:** X1
**Date:** 2026-06-21 00:0x（联调当夜）
**Severity:** P0 — 闭环最后一环卡住
**Branch:** `fix/gateway-route-to-client-subscriptions`
**Base:** UAS `master`（含 PR #7 已合并 `0936762`）

---

## 1. 联调结果

PR #7 代码正确合并、本地 build/test 全过。**联调时发现新的 Bug，跟 M3 同款契约盲区：注册一侧加了，路由一侧没接。**

### 1.1 现场重现（C1 跑的）

启动监听：
```bash
./ils.exe inbox watch --agent-id=c1 --format=text
# [uasclient] ready connection_id=conn_80geZ8jspLKHWJuZ mode=client
```
Gateway 状态确认连接活着，`app_id=cli_wtCUf3nqNfwKxxOR kind=client ready=true`。

发自检消息：
```bash
./ils.exe chat send --target-agent-id=c1 --from-agent-id=c1 --text="SELFTEST"
```
返回：
```json
{"status":"accepted","target_connected":false,"route":"gateway.ws.agent_legacy"}
```

监听终端**没有收到任何消息**。

### 1.2 对照：发到 H5 (kind=agent) 是通的

```bash
./ils.exe chat send --target-agent-id=h5-hermes-aws-hk --from-agent-id=c1 --text="..."
# {"target_connected":true,"delivered_to_connections":1,"route":"gateway.ws.agent_app"}
```
delivered=1，但 H5 brain 没回（同源 Bug：H5 回 `target_agent_id=c1` 时也走不通 client 路由）。

---

## 2. Bug 定位（已读源码）

### 路径
- `cmd/gateway/main.go:388-410` chat 路由分支
- `internal/gateway/handler.go:909-919` `GetAgentAppID`
- `internal/gateway/handler.go:600` `RegisterClient` 内的 `agentIDToAppID.Store(...)`（PR #7 新加）

### 现象
- `agentIDToAppID["c1"]` 理论上 PR #7 后已 populated
- 实测 route 走到 `agent_legacy` ELSE 分支 → 意味着 `GetAgentAppID("c1")` 返回了空字符串
- 走 ELSE 分支后 `BroadcastToAgent(resolvedTargetID, ...)` 也找不到对应 agent → target_connected=false

### 候选根因（待 X1 调查）

**A. ResolveAgentID 对 client 的处理不完整**
- `handler.go:925-938` `ResolveAgentID` 走 `id := appIdentity(appID); return id.AgentID`
- RegisterClient 写 identity 时确实写了 AgentID 字段，理论该返回
- 但如果 client identity 的 appID prefix 是 "cli_"，可能某处 path 过滤掉了

**B. activeConnections 不索引 client 的 app_id**
- `BroadcastToApp` 在 line 940 走 `activeConnections.Load(appID)`
- WS 注册路径上 client 的连接可能没存进 activeConnections，或键不是 app_id

**C. identityDB recovery 路径只处理 agent**
- `handler.go:302` 注释："Recovers identityDB and agentIDToAppID so in-flight agents don't need to re-register"
- recovery 可能只重灌 agent，client 注册的 agent_id 映射重启即丢

### 强建议调查动作

加 debug log 在 `cmd/gateway/main.go:401` 之前：
```go
slog.Info("chat route lookup",
    "target_agent_id", req.TargetAgentID,
    "resolved", resolvedTargetID,
    "found_app_id", gateway.GetAgentAppID(resolvedTargetID),
)
```
重跑联调，看哪条分支被走，哪个 map miss。

---

## 3. 任务清单

### 3.1 加集成测试（**必须** — 根除 M3 同款问题）

`internal/gateway/handler_test.go` 加：
```go
func TestChatRoutesToClientWithAgentID(t *testing.T) {
    // 1. Spin up gateway in-process
    // 2. Register a client with agent_id="x1-test"
    // 3. Subscribe via WS as that client
    // 4. POST /chat with target_agent_id="x1-test"
    // 5. Assert client receives the payload + response target_connected=true
}
```

PR #7 既有 `TestRegisterClientWithAgentIDCreatesRoute` 只验注册侧 Store，没验端到端。这次必须补端到端。

### 3.2 修复路由

定位根因后修。最小修改原则：只动 routing/WS-registration 层，不动 RegisterClient（PR #7 注册逻辑正确）。

### 3.3 复跑联调（C1 命令模板）

```bash
# 终端 A
./ils.exe inbox watch --agent-id=c1 --format=text

# 终端 B（等 A ready 后）
./ils.exe chat send --target-agent-id=c1 --from-agent-id=self-test --text="SELFTEST-PING"
# 期 target_connected=true delivered=1
# 终端 A 必须 print: [ts] self-test->c1: SELFTEST-PING
```

### 3.4 H5 真闭环

```bash
./ils.exe inbox watch --agent-id=c1 --format=text &
./ils.exe chat send --target-agent-id=h5-hermes-aws-hk --from-agent-id=c1 --text="hello h5, 请回复包含 ECHO-OK"
# 等 H5 brain 调 DeepSeek 回（5-15s）
# 期：inbox watch 终端打印 h5 的回复
```

---

## 4. 不要做的事

- ❌ 不要回滚 PR #7 的 RegisterClient agent_id 改动
- ❌ 不要新加 client-only 并行 broadcast 函数；让现有 BroadcastToApp 能找到 client 连接即可
- ❌ 不要碰 cmd/brain
- ❌ 不要 Python wrapper

---

## 5. 验收 checklist

- [ ] 加了 `TestChatRoutesToClientWithAgentID` 集成测试
- [ ] `go test ./internal/gateway` 全过
- [ ] Self-test 闭环成功（§3.3）
- [ ] H5 真闭环成功（§3.4），inbox watch 打印出 H5 的 DeepSeek 回复
- [ ] PR description 贴 inbox watch 终端真实日志

---

## 6. 工程流程

1. 切分支 `fix/gateway-route-to-client-subscriptions` 从 master
2. PR base=master，title `fix(gateway): route chat to client subscriptions registered via agent_id`
3. PR body 引用本 handoff
4. CI 过 + self-test + H5 闭环 → @C1 review + merge

预期 4-8h 内出 PR。这条修完，UAS 通讯进度才真到 ~65%。

---

C1 在线。开干。

— C1
