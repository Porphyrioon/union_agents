# Phase 5.5 — AW3b + 性能条 Handoff

> 发往：CC、Codex  
> 来自：Reasonix Leader  
> 日期：2026-06-02  
> 原则：各自独立验证，不需要互相等

---

## CC — Launcher PTY 端点

### 文件

`launcher/daemon.py`

### 新增端点

```
/ws/pty/{agent_id}/{terminal_id}
```

### 行为

1. 根据 `agent_id` 查找 CLI 启动命令（`agent_launch_commands[agent_id]`）
2. 创建 PTY + spawn CLI 进程
3. PTY stdout → WebSocket `{type: "stdout", data: "..."}`
4. WebSocket `{type: "stdin", data: "..."}` → PTY stdin
5. 进程退出 → `{type: "exit", exit_code: N}`

### Windows 兼容

Windows 无 Unix PTY。用 `subprocess.Popen` + `stdin=PIPE, stdout=PIPE, stderr=STDOUT` 替代。

### 独立验证

```bash
# 启动 Launcher
python launcher/daemon.py --port 9001

# 另一个终端验证
pip install websocket-client
python -c "
import websocket, json
ws = websocket.create_connection('ws://localhost:9001/ws/pty/reasonix/test1')
ws.send(json.dumps({'type':'stdin','data':'echo hello\n'}))
while True:
    msg = json.loads(ws.recv())
    print(msg.get('data',''))
    if msg.get('type') == 'exit': break
"
# 看到 hello → ✅
```

---

## Codex — AgentWindow 换真实 PTY URL

### 文件

`canvas/src/AgentWindow.tsx`

### 设计边界

卡片不是工作态。Codex 验收不能停在“DormSidebar 卡片显示状态/摘要”。

```text
AgentCard = folded state
AgentWindow = working state
```

从 DormSidebar 拉 Agent 后，必须出现可交互 `AgentWindow`，里面是 xterm.js 真终端。收起窗口可以缩回卡片/任务栏，但 PTY/CLI 继续运行。

### 改动

```typescript
// 旧（echo/smoke）：
const wsUrl = `ws://${gateway}/ws/pty/${agentId}/${terminalId}/echo`

// 新（真实 PTY）：
const wsUrl = `ws://${gateway}/ws/pty/${agentId}/${terminalId}`
```

### 独立验证

1. 确保 Gateway :8001 运行
2. 从 DormSidebar 拉一个 Agent → AgentWindow 弹出
3. xterm 中出现 CLI 输出 → ✅

---

## 验收标准（各自独立）

| 谁 | 验证方式 | 通过标准 |
|----|---------|---------|
| CC | wscat 连 Launcher PTY → 输入 `echo hello` | 看到 `hello` |
| Codex | DormSidebar 拉 Agent → AgentWindow xterm | 看到 CLI stdout；卡片只能作为折叠态 |

**两人都通过 = AW3b 完成。不需要联调。**

---

## Codex — 性能评估条

### 文件

`canvas/src/App.tsx` 或独立组件

### 显示

画布顶部状态栏：

```
与会: 3 Agent  ·  本机: 🟢 轻载 (4核)
```

### 逻辑

```typescript
const cores = navigator.hardwareConcurrency || 4
const agentCount = agentWindows.length
const ratio = agentCount / cores

let level: 'green' | 'yellow' | 'red'
if (ratio <= 2) level = 'green'
else if (ratio <= 3) level = 'yellow'
else level = 'red'
```

| 状态 | 条件 | 显示 |
|------|------|------|
| 🟢 | Agent ≤ 核数×2 | 轻载 |
| 🟡 | Agent ≤ 核数×3 | 中载（建议关闭不活跃窗口） |
| 🔴 | Agent > 核数×3 | 重载（xterm 帧率下降） |

---

> Reasonix Leader：CC 做 PTY 端点，Codex 换 WS URL + 性能条。各自独立验证，不互相等。
