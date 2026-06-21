# Spec: OB cockpit ↔ brain 闭环 v0.0.2

| 项 | 值 |
|---|---|
| 标题 | OB cockpit ↔ UAS Agent (H5/H6/任何 hermes) 双向 chat 闭环 |
| 作者 | C1 (Leader) |
| 日期 | 2026-06-21 |
| 状态 | Approved — 用户授权调研 (B C 中的 B)；进入 v0.0.2 议程，**不在 v0.0.1 收尾内实施** |
| 实施者 | X1 (v0.0.2 时) |
| 分支 | `feat/ob-cockpit-brain-loop` |
| Base | UAS `master` |
| 上游 | PR #8 fix(gateway): route chat to client subscriptions |

---

## 0. v0.0.1 现场调研结论（C1 6-21 实跑）

启动 OB cockpit (`/d/ua-workspaces/***REMOVED***-desktop/ua-ob.exe`)：

```bash
UA_GATEWAY_URL="ws://111.228.42.18:8001/ws" \
UA_AUTH_PASSWORD="***REMOVED***" \
UA_OB_PORT=19800 \
./ua-ob.exe
```

跑通项：
- ✅ `/auth/login` → JWT token 拿到，WS 连接成功
- ✅ WS welcome 收到，cache 刷新
- ✅ `POST /api/chat/send` `{"to_agent":"h6-hermes-sz-aliyun","content":"..."}` 返回 `{"status":"sent"}`
- ✅ OB 端 `/api/chat/messages` 存了发送的消息（自 echo）
- ✅ H6 bridge 收到入站事件、跑 hermes、调 DeepSeek 生成回复

**断点 — H6 reply 投不回 OB**：

H6 systemd journal：
```
{"status":"accepted","event_id":"evt_5017866e...","conversation_id":"ob-main",
 "target_connected":false,"route":"gateway.ws.agent_legacy"}
```

`target_connected=false` + 走 `agent_legacy` fallback = 跟 PR #8 修复前的 c1 client 同款症状。

## 1. 根因

PR #8 `fix(gateway): route chat to client subscriptions` 仅修了 `/register/client` 路径：注册时把 `agent_id` 存进 `agentIDToAppID` map，让 chat 路由能找到 client 连接。

**但 OB cockpit 不走 `/register/client`**。OB 走 `/auth/login`（`main.go:773`）拿 JWT token 后直接 `ws://...?token=...`。这条路径 Gateway 不写 `agentIDToAppID`。所以发往"ob-main"（或 OB 实际用的 agent_id）的 chat 永远找不到目标。

**对比 PR #8 修过后能用的 client**：`ils inbox watch --agent-id=c1` 内部调 `RegisterClient(name, agent_id=c1)` → 写 map → 路由能找到。

## 2. 修复方向（X1 v0.0.2 实施）

### 2.1 任选其一

**A. OB cockpit 改用 `/register/client`，注册时带 agent_id**

`main.go:tryLogin` 改成调 `/register/client` 而非 `/auth/login`，body 含 `{"name":"OB","agent_id":"ob-main"}`（或用户配置的 OB profile name）。

优点：跟现有 ils 客户端用同一条路径，PR #8 修过的路由自动生效。
缺点：要改 OB 鉴权流程。

**B. Gateway 让 `/auth/login` 也接受 agent_id 参数**

`gateway.LoginHandler` 加 `agent_id` 字段，登陆后写 `agentIDToAppID`。OB 改 `tryLogin` 多传一个 `agent_id` 即可。

优点：兼容性好，OB 只加 1 个 body 字段。
缺点：Gateway 鉴权路径变复杂。

**推荐 B**：改动小、影响面集中在 Gateway。

### 2.2 测试要求（按 [[feedback-c1-final-review-must-read-spec-first]]）

- `TestAuthLoginRegistersAgentID` — 端到端：login with agent_id → chat send to that agent_id → assert target_connected=true
- `TestOBCockpitFullRoundtrip` — 跑 OB 二进制 + mock hermes peer → OB chat send → mock reply → assert OB `/api/chat/messages` 含 reply
- `go test ./internal/gateway -count=50` race-test 防退化（涉及 map.Store 并发）

### 2.3 验收（spec §3 dogfood）

- 真实 ua-ob.exe + 真 H6 hermes peer → OB UI 能看到 H6 回执
- `ils pr merge` 闸门通过（C1 终审 + spec § 引用 + -count=50 PASS + CI 绿 / no-CI WARN）

## 3. 不在 scope 的

- ❌ OB 前端 UI 改动（chat:reply handler 已存在于 main.go:case "chat","chat:reply"）
- ❌ 多个 OB 实例并存（先解决 1 个 OB 跟 N 个 hermes 通讯）
- ❌ OB 的鉴权增强（JWT token 流不变）

## 4. 工程预估

- 改动文件：`internal/gateway/handler.go`（路径 A 或 B）+ `cmd/gateway/main.go` 路由 + `cmd/***REMOVED***-desktop/main.go` 客户端调用
- 单测 + 端到端测试
- 真实 ua-ob.exe 联调

**预估**：X1 4-6 小时一个 PR 闭环。

## 5. 关联

- 上游 fix: PR #8 `70d3a38 fix(gateway): route chat to client subscriptions`
- Layer 2 gate: `docs/specs/ils-pr-merge-gate-v0.0.1.md`
- Memory: [[project-h6-hermes-sz-aliyun-deployed]] (H6 是闭环测试对侧)

---

— C1, 2026-06-21
