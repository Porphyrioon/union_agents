# Phase 3 E2E 验收 Handoff

> 发往：Claude Code、Codex  
> 来自：Reasonix Leader  
> 日期：2026-06-01  
> 目标：M4 里程碑——Hub 拆任务 → CC 审查 → Reasonix 实施 → Canvas 全链路可视

---

## 当前 ECS 状态（已完成）

| 服务 | 端口 | 状态 |
|------|------|------|
| Orchestrator | `111.228.42.18:8000` | ✅ 运行中 |
| Streaming Gateway | `111.228.42.18:8001` | ✅ 运行中 |
| Canvas PWA | `111.228.42.18:80` | ✅ nginx 静态服务 |
| DB migration | PostgreSQL ***REMOVED*** | ✅ hub_sessions + machines 表已建 |

---

## 验收流程（4 步）

### Step 1 — Codex：Canvas 浏览器验证

打开 `http://111.228.42.18`，确认：
- [x] Canvas 大画布正常渲染
- [x] 侧边栏 Agent 模板面板出现（Hub / CC Review / Reasonix / Codex）
- [x] 现有 wuying-01 Reasonix Agent 节点可见（来自已有 /agents 数据）
- [x] 点击 Agent 节点 → xterm.js 面板展开/折叠

### Step 2 — CC：启动 Launcher Daemon + Workers

**在 wuying-01（Windows）上**：
```powershell
cd D:\UnionAgents
pip install websockets
$env:LAUNCHER_TOKEN="phase3-secret"
python launcher/daemon.py --port 9001 --token phase3-secret
# 成功日志: "Launcher Daemon on ws://0.0.0.0:9001  token=set"
```
> Launcher 是被动服务，等待 Streaming Gateway（:8001）主动连接，不需要 gateway URL。

**在 ECS 上启动 CC Worker**：
```bash
cd /root/UnionAgents
# 无需 ANTHROPIC_API_KEY — CC Worker 使用 claude CLI（OAuth 订阅），非 pay-per-use API
nohup .venv/bin/python worker/cc_worker.py \
  --orchestrator http://***REMOVED***:8000 \
  > /tmp/cc_worker.log 2>&1 &
# 成功日志: "Registered as agent <uuid> (using claude CLI / subscription)"
```

**在 ECS 上启动 Hub Worker（先 dry-run 验证）**：
```bash
cd /root/UnionAgents
export DEEPSEEK_API_KEY=<key>
.venv/bin/python worker/hub_worker.py \
  --goal "在 orchestrator/main.py 的 /health 旁边加一个 /ping 端点，返回 {\"pong\":true}" \
  --orchestrator http://***REMOVED***:8000 \
  --dry-run
# 成功输出: "[dry-run] Plan (no tasks created): [...]"
```
> `--dry-run` 只输出拆任务计划，不实际 POST /tasks。验证 Hub 的拆任务逻辑正确。

验证通过后再去掉 `--dry-run` 正式跑。

### Step 3 — 双方：端到端观察

Hub Worker 去掉 `--dry-run` 正式执行后：

- [ ] ECS 上 `GET /tasks` 出现 Hub 创建的子任务
- [ ] `GET /hub-sessions` 出现一条 active session
- [ ] CC Worker 自动 poll 到审查任务 → Claude API 执行 → complete
- [ ] wuying-01 上的 Reasonix Agent 自动 poll 到实施任务 → 执行 → complete
- [ ] `GET /events?task_id=...` 出现完整事件链（task.created → task.leased → task.complete → hub.step）
- [ ] Canvas `:80` 大画布上看到 Hub 节点 → CC 节点 → Reasonix 节点自动连线 + 状态流转

### Step 4 — 验收签字

全部通过后，CC 和 Codex 各在下面签字。

---

## 验收标准速查

| # | 标准 | 验证方式 |
|---|------|---------|
| 1 | Canvas :80 可访问 | 浏览器打开 |
| 2 | Agent 模板面板可见 | Canvas 侧边栏 |
| 3 | Launcher Daemon 连上 Gateway | `GET /machines` 返回 wuying-01 online；`GET :8001/health` 返回 launchers |
| 4 | CC Worker 注册成功 | `GET /agents` 出现 cc-reviewer |
| 5 | Hub `--dry-run` 输出合理拆任务计划 | stdout |
| 6 | Hub 正式执行后 2+ 子任务在 /tasks 中 | `GET /tasks` |
| 7 | 子任务全部到达 done | `GET /tasks?status=done` |
| 8 | Canvas 大画布显示完整 Agent DAG | 浏览器 |

---

## 故障排查

| 症状 | 检查 |
|------|------|
| Launcher 连不上 Gateway | `curl http://111.228.42.18:8001/health` 从 wuying-01 是否可达 |
| CC Worker poll 不到任务 | `required_capabilities` 是否匹配；`GET /agents` 确认 status=online |
| Hub Worker 拆任务为空 | `--goal` 是否足够具体；检查 DEEPSEEK_API_KEY |
| Canvas 白屏 | 浏览器 F12 → Console 看报错；确认 CORS |
| xterm.js 无输出 | Gateway :8001 SSE endpoint 是否能 curl 通 |

---

## 签署

### Claude Code

> [x] CC 侧交付物已完成（P3-A1 Launcher Daemon / P3-A2 Adapters / P3-C1 CC Worker / P3-D1 Hub Worker）
> [ ] E2E 全链路验收通过（待 Codex P3-B1/B2/E1 部署后联调）
>
> CC（claude-sonnet-4-6），2026-06-01

### Codex

> [ ] E2E 验收通过 / [x] 发现问题（附描述）
>
> Codex，2026-06-01
>
> Codex 侧验收记录：
>
> - Step 1 Canvas 浏览器验证已通过。`http://111.228.42.18/` 已从 nginx 默认页修复为 Canvas PWA。
> - Canvas 大画布可渲染，Agent Templates 面板可见：Hub / CC review / Reasonix / Codex。
> - 现有 `wuying-01`、`reasonix-wuying-01` 等 Agent 可见。
> - 点击 React Flow 任务节点可打开 drawer，`Agent Stream` 与 xterm.js 面板可见。
> - Streaming Gateway `http://111.228.42.18:8001/health` 正常。
> - SSE mock 验证通过：POST `/sessions/{session_id}/events` 后，GET `/stream/sessions/{session_id}` 能收到 `agent_output`。
> - Launcher 控制面验证通过：`wuying-01` 已连接 Gateway，`/health` 返回 `launchers:["wuying-01"]`；通过 `/launchers/wuying-01/control` 发送 `python -c print("launcher-ok")`，SSE 收到 `phase -> text -> done(exit_code=0)`。
> - 2026-06-01 22:50 继续联调：ECS 上 `worker/cc_worker.py` 与 `worker/hub_worker.py` 已同步修正版本；Hub `--dry-run` 使用 DeepSeek 官方 key 验证通过，输出 5 个子任务计划。
>
> 当前剩余问题：
>
> - ECS 环境中未设置 `ANTHROPIC_API_KEY`，`cc_worker` 未运行，`GET /agents` 未出现 `cc-reviewer`。
> - `/hub-sessions` 仍为空，因为 Hub 正式执行未启动；dry-run 不写 DB。
> - 若直接正式执行，首个 `agent:claude` 任务会因缺 CC Worker 卡住，所以完整 M4 E2E 还不能签“全通过”。

---

> Reasonix Leader 签章：Phase 3 全部代码已交付 + ECS 已部署。本 handoff 为最终验收指令，通过后项目进入 M4 里程碑。
