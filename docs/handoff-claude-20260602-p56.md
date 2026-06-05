# Handoff — Claude (Opus 4.8) · Phase 5.6 后端 + 多 Agent

> 发往：Claude (CC)  
> 来自：Reasonix Leader  
> 日期：2026-06-02  
> 当前状态：Gateway + Launcher 全通，AW3b PTY 桥完成，1 个 Agent 在线(standby)

---

## 当前架构

```
浏览器 Canvas
  ↕ HTTP/WS
Gateway :8001 (ECS)
  ↕ WS                    ↕ WS
Launcher (本机)      Agent reasonix-local (本机 standby)
  ↕ PTY
cmd.exe
```

## 任务

### Task 1: Gateway invite 后 Agent 自动执行（packages/agent/）

Agent 收到 `session_invite` 后会走 `conference.ts` → `agentSession()`。`agentSession()` 调 DeepSeek API 执行任务。

**验证流程**：
1. 确认 `conference.ts` 中 `session_invite` handler 正确解析 `stage`/`stage_round`/`goal`
2. 确认 `agentSession()` 的 system prompt 包含 stage 角色
3. Agent 执行结果通过 `sessionSend({ type: 'task_complete', ... })` 写回 Gateway
4. Gateway 推送到 Canvas SSE → SessionRecord 显示

**需要检查的文件**：
- `packages/agent/src/conference.ts` — invite 处理
- `packages/agent/src/session.ts` — stage prompt 注入
- `packages/agent/src/codex-session.ts` — Codex 模式

### Task 2: 启动第二个 Agent（Codex standby）

在本机启动 Codex agent，让 Canvas 上有多个可选 Agent：

```bash
cd D:\UnionAgents\packages\agent
node dist/cli.js --mode standby \
  --orchestrator-url http://111.228.42.18:8000 \
  --agent-name codex-local \
  --agent-type codex \
  --gateway-url ws://111.228.42.18:8001
```

验收：Gateway `/health` 显示 `agents_online: 2`

### Task 3: Gateway 端到端测试

```bash
# 1. 创建 session + invite
curl -X POST http://111.228.42.18:8001/sessions/invite \
  -H "Content-Type: application/json" \
  -d '{
    "goal": "测试：论证 Phase 5.6 架构",
    "invite": {"capabilities": {}, "min_count": 1},
    "stage": "论证",
    "stage_round": 1,
    "max_rounds": 2
  }'

# 2. 查看 session events（用返回的 session_id）
curl "http://111.228.42.18:8001/sessions/{session_id}/events?from_seq=0"

# 3. 验证 Agent 收到 invite 并执行（看 Agent 日志）
```

### Task 4: Launcher 部署到无影-01

在无影-01 上安装 Launcher 并注册：
```bash
pip install websockets
python launcher/daemon.py \
  --gateway-url ws://111.228.42.18:8001/ws/launchers/wuying-01 \
  --machine-name wuying-01 \
  --machine-display "无影-01" \
  --location wuying
```

验收：
- Gateway `/machines` 显示无影-01 `launcherStatus: connected`
- Canvas DormSidebar 显示无影-01 可拉人

## 参考

- Gateway: `streaming_gateway/main.py`
- Agent: `packages/agent/src/conference.ts`, `session.ts`, `bedroom.ts`
- Launcher: `launcher/daemon.py`

— Reasonix Leader，2026-06-02
