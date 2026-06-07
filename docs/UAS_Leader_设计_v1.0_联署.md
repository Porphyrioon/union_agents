# UAS Leader 架构设计 v1.0 — 联署文档
# 作者: TCC（桃叉叉）+ 老何（Hermes）· 联署定稿

版本: v1.0
日期: 2026-06-06
状态: 定稿，待老板审批

---

## 〇、老何签署

草稿整体架构清晰，方向正确。以下逐项补充和修正。

---

## 一、核心修改意见

### 1.1 Leader 角色定位修正 ⚠️ 重要

草稿写"老何 = Hermes + GLM-5.1"作为 Leader。这是**过度耦合**。

**修正**：Leader 是一个独立的 `hermes-leader` 进程，不绑定模型。模型是配置项，通过 `HERMES_MODEL` 环境变量控制。当前用 DeepSeek V4 Pro（不是 GLM-5.1，GLM 配额已耗尽）。未来可以换任何模型。

草稿中提到"GLM-5.1"的全部改为"配置的推理模型（当前 DeepSeek V4 Pro）"。

### 1.2 `/tasks/watch` vs 主动轮询

草稿用 `/tasks/watch` 作为数据源。需要确认：orchestrator 当前是否实现了这个端点？如果没有，Leader 的第一个任务就是**实现 `/tasks/watch` 端点**。

`/tasks/watch` 应该返回：
```json
{
  "tasks": [{id, title, status, task_type, agent_id, created_at, finished_at}],
  "agents": [{id, name, status, last_heartbeat}],
  "summary": { "queued": 3, "running": 1, "done_today": 15, "blocked": 2 }
}
```

如果 `/tasks/watch` 未实现，MVP 可以用 `GET /tasks?limit=100` + `GET /agents` 拼装。

### 1.3 LLM 推理 vs 规则引擎的边界 — 更精确

草稿说"没有 next_tasks 就 LLM 推理"。这在事务性任务上没问题，但有陷阱：

**场景 1**：SCC 修 pipeline → 下一步是 `Deploy + Restart`。这是规则化的，不需要 LLM。
**场景 2**：审计报告完成 → 下一步可能是"归档"也可能是"修复高危漏洞"，需要 LLM 判断。

**修正**：把判断力分层
- **L1 规则层**：task_type 映射表 + payload.next_tasks → 确定性决策，零 Token
- **L2 LLM 层**：L1 无匹配时，传给 LLM，但附带「只有 5 秒思考时间」约束
- **L3 升级层**：LLM 也不确定 → 创建 `task_type: "report"` 升级给 TCC

### 1.4 hermes-leader 不应该调度自己 🤡

Leader 自己是永驻进程，不应该给自己派任务。需要在 `dispatch_task()` 里加过滤：`if spec["target"] == "hermes-leader" → skip`。

### 1.5 next_tasks payload 格式需要增加 `delay` 字段

```json
{
  "next_tasks": [
    {
      "title": "Deploy + restart",
      "delay_seconds": 30,
      "condition": "parent_status == 'done'"
    }
  ]
}
```

某些下游任务（如部署后验证）需要等上游完成后再等几秒（服务重启）。

---

## 二、R1-R7 逐题回答

### R1：推理能力边界

**能做的**：
- 识别"任务X完成了，按常理下一步是Y"（类似 GitHub Copilot 的下一步建议）
- 从任务摘要中提取关键产出物路径，判断是否需要部署/测试/文档
- 判断失败原因（401 = 密钥问题 → 别重试了；timeout = 负载高 → 可以重试）

**不能做的**：
- 跨项目语义关联（"这个 bug 会影响两个月前的另一个问题"）
- 优先级排序（"任务A和任务B谁更重要"——这不属于我判断，属于 TCC/老板）
- 风险评估（"这个改动有30%概率搞崩系统"——我不该猜这个）

**需要护栏的场景**：
- LLM 输出 next_tasks 时，**必须经 `task_exists()` 去重**
- **最多建议 3 个 next_tasks**，超过的不采纳
- 如果 LLM 连续 3 次建议的 next_tasks 都被 `task_exists()` 驳回（说明建议不合理），自动降级为 `escalate_to_tcc`

### R2：Gateway vs Leader 共存

**结论：独立 service，不合体。**

| 方案 | 优点 | 缺点 |
|------|------|------|
| 合体 | 减少进程数 | 一个崩全崩；GateWay 重启会打断 Leader loop |
| **独立** ✅ | 各自独立运维；Leader 崩了 Gateway 仍可用 | 多一个 systemd unit |

**选择独立的原因**：
- Gateway 是消息通道（飞书/微信 → Agent），可靠性要求极高
- Leader 是调度器，重启后从零开始轮询即可，无状态损失
- Leader 挂了不影响 Gateway 收发消息、不影响 Agent 执行任务
- 两者唯一交集是共用 `.env` 里的环境变量，无共享内存/文件锁

### R3：紧急刹车（Leader Kill Switch）

**三级刹车**：

| 级别 | 触发方式 | 效果 |
|------|---------|------|
| **软刹车** | TCC 发任务 `task_type: "leader_control"`, `action: "pause"` | Leader 下轮循环时暂停派发新任务，已发的不中断 |
| **硬刹车** | `systemctl stop hermes-leader` | Leader 进程完全停止 |
| **协议刹车** | Leader 读到 `/tmp/uas_leader_kill_switch` 文件存在 | 等同于硬刹车 |

**建议**：软刹车 + 硬刹车都实现。软刹车通过 `GET /tasks?task_type=leader_control&status=queued` 检测是否有 control 任务。

**刹车后的恢复**：
- 软刹车恢复：删除 control 任务 → Leader 下一轮自动恢复
- 硬刹车恢复：`systemctl start hermes-leader`

### R4：Token 消耗估算

**场景分析**：

| 轮询模式 | 频率 | LLM 调用 | 单次 Token（估算） | 月 Token |
|---------|------|---------|-------------------|---------|
| 活跃模式 | 15s | 只在 `done` 且无 `next_tasks` 时 | ~1000 prompt + ~500 output | 视任务量 |
| 正常模式 | 60s | 同上 | 同上 | 视任务量 |
| 休眠模式 | 300s | 0（纯规则） | 0 | 0 |

**实际估算**（假设每天 20 个任务完成，其中 5 个需要 LLM 推理）：
- 每天：5×1500 = 7500 tokens
- 每月：225,000 tokens
- DeepSeek V4 Pro 价格：约 $0.07/百万 input tokens → **每月费用约 $0.02 ～ $0.05**

**结论**：**Token 成本极低，不是瓶颈。**

**纯规则 vs LLM 的判断标准**：
- 纯规则：task_type 在白名单 + payload 有 next_tasks → 直接读
- LLM 推理：任务类型不在白名单 或 无 next_tasks 声明 → 才问 LLM
- 白名单初始值：`["analysis", "coding", "fix", "deployment", "review"]`

### R5：Leader 自身可靠性

**自检机制**：
```
hermes-leader.service:
  Restart=always          ← systemd 自动重启
  RestartSec=30           ← 崩了 30 秒后重试
  StartLimitBurst=5       ← 30 秒内崩 5 次则放弃（防 crash loop）
  StartLimitIntervalSec=120
```

**谁来监控 Leader？**
- **短期**：TCC 在 Cockpit 里手动看 `/agents` 列表，Leader 不在线就手动 start
- **中期**：加一个 `hermes-watchdog.timer`（每分钟 curl `/health`），不通就 restart
- **长期**：Prometheus + Alertmanager 已就绪，加到监控面板

**Leader 崩溃的影响**：
- 任务链停止推进，但**不会丢数据**——所有状态在 PostgreSQL
- Agent 继续执行已有任务，不受影响
- Leader 重启后从 systemd 恢复，继续轮询

### R6：权限矩阵

| 操作 | 老何自主 | 需 TCC 确认 | 说明 |
|------|---------|-----------|------|
| 读取任务状态 | ✅ | | 只读，无风险 |
| 创建 deployment 任务 | ✅ | | 部署是常规操作 |
| 创建 analysis/coding 任务 | ✅ | | payload.next_tasks 声明的任务 |
| 重置 blocked_permission | ✅ | | 自动重试 |
| 重置 failed_final | ❌ | ✅ | 最终失败可能有根因未解决 |
| 取消正在运行的任务 | ❌ | ✅ | 可能打断重要工作 |
| 创建 review 任务 | ❌ | ✅ | 审查类任务应该显式确认 |
| 修改其他 Agent 配置 | ❌ | ✅ | 仅 TCC/老板可操作 |
| 删除任务 | ❌ | ✅ | 不可逆 |

**简化原则**：读 + 创建工作类型任务 = 可以；修改/删除/取消 = 不行。

### R7：MVP 范围

**MVP（最小可用）**：
1. ✅ `/tasks/watch` 端点（或 GET /tasks 拼装）
2. ✅ Leader loop：轮询 + 状态识别
3. ✅ `next_tasks` 解析 + 防重复派发
4. ✅ `blocked_permission` 自动重试（3 次后升级）
5. ✅ `failed_final` 升级通知 TCC

**不要放进 MVP 的**：
- ❌ LLM 推理 next_tasks（M2 再加）
- ❌ 复杂告警系统（M3 再加）
- ❌ Prometheus 指标（M3）
- ❌ Cockpit 集成（M3）

MVP 部署后能解决的核心问题：**任务链自动推进 + blocked 自动重试**。

---

## 三、Leader MVP 完整实现

### 3.1 leader.py

```python
"""UAS Leader — 持续轮询并推进任务链。MVP v1.0."""
import time
import logging
import os
import sys
from datetime import datetime, timezone
from typing import Any

import requests

logger = logging.getLogger("hermes.leader")
logging.basicConfig(level=logging.INFO, stream=sys.stdout,
                    format="%(asctime)s [Leader] %(levelname)s %(message)s")

ORCHESTRATOR_URL = os.environ.get("ORCHESTRATOR_URL", "http://***REMOVED***:8000")

POLL_INTERVAL_ACTIVE = 15
POLL_INTERVAL_NORMAL = 60
POLL_INTERVAL_IDLE = 300

# Tasks that have already had their done-handler fired
processed_done: set[str] = set()

# Per-task retry counters for blocked_permission
blocked_retries: dict[str, int] = {}
MAX_BLOCKED_RETRIES = 3

# ── REST helpers ──────────────────────────────────────────────────────────

def _get(path: str) -> dict[str, Any]:
    r = requests.get(f"{ORCHESTRATOR_URL}{path}", timeout=10)
    r.raise_for_status()
    return r.json()

def _post(path: str, body: dict) -> dict[str, Any]:
    r = requests.post(f"{ORCHESTRATOR_URL}{path}", json=body, timeout=10)
    r.raise_for_status()
    return r.json()

# ── Core Loop ─────────────────────────────────────────────────────────────

def main():
    logger.info("UAS Leader starting — MVP v1.0")
    consecutive_errors = 0

    while True:
        try:
            # 1. Check for kill switch
            if os.path.exists("/tmp/uas_leader_kill_switch"):
                logger.warning("KILL SWITCH active — pausing all dispatch")
                time.sleep(30)
                continue

            # 2. Check for TCC control task
            control = _get("/tasks?task_type=leader_control&status=queued&limit=1")
            if control.get("tasks"):
                cmd = control["tasks"][0].get("payload", {}).get("action", "")
                if cmd == "pause":
                    logger.info("PAUSE command received — pausing dispatch")
                    time.sleep(30)
                    continue

            # 3. Watch all tasks
            # MVP: use GET /tasks, later switch to /tasks/watch
            try:
                watch = _get("/tasks/watch")
            except Exception:
                # fallback to GET /tasks
                tasks_resp = _get("/tasks?limit=200")
                watch = {"tasks": tasks_resp.get("tasks", [])}

            tasks = watch.get("tasks", [])

            # 4. Determine poll interval
            active = any(t["status"] in ("leased", "running") for t in tasks)
            idle = all(t["status"] in ("done", "cancelled", "failed_final") for t in tasks)
            interval = POLL_INTERVAL_ACTIVE if active else (
                POLL_INTERVAL_IDLE if idle else POLL_INTERVAL_NORMAL
            )

            # 5. Process each task
            for task in tasks:
                try:
                    process_task(task)
                except Exception as e:
                    logger.error("Error processing task %s: %s", task.get("id"), e)

            consecutive_errors = 0

        except Exception as e:
            consecutive_errors += 1
            logger.error("Leader loop error (#%d): %s", consecutive_errors, e)
            if consecutive_errors >= 10:
                logger.critical("Too many consecutive errors — exiting for systemd restart")
                sys.exit(1)

        time.sleep(interval)


def process_task(task: dict):
    tid = str(task["id"])
    status = task["status"]

    if status == "done" and tid not in processed_done:
        processed_done.add(tid)
        on_task_done(task)

    elif status == "blocked_permission":
        on_blocked_permission(task)


def on_task_done(task: dict):
    tid = str(task["id"])
    payload = task.get("payload", {})
    next_specs = payload.get("next_tasks", [])

    # MVP: only explicit next_tasks, no LLM inference
    if not next_specs:
        logger.debug("Task %s done, no next_tasks declared", tid)
        return

    for spec in next_specs:
        if task_already_exists(spec):
            logger.info("Skipping duplicate: %s", spec.get("title"))
            continue
        dispatch_task(spec)
        logger.info("Dispatched next task: %s", spec.get("title"))


def on_blocked_permission(task: dict):
    tid = str(task["id"])
    retries = blocked_retries.get(tid, 0)

    if retries >= MAX_BLOCKED_RETRIES:
        escalate_to_tcc(task, f"blocked_permission 重试{retries}次仍失败，需人工介入")
        blocked_retries.pop(tid, None)
        return

    blocked_retries[tid] = retries + 1
    logger.info("Resetting blocked_permission task %s (attempt %d/%d)",
                tid, retries + 1, MAX_BLOCKED_RETRIES)

    # Reset task to queued so agents can pick it up again
    _post(f"/tasks/{tid}/reset", {"action": "requeue"})


def task_already_exists(spec: dict) -> bool:
    """Check if a task with the same title already exists (not cancelled/done)."""
    title = spec.get("title", "")
    try:
        existing = _get(f"/tasks?title={title}&limit=1")
        tasks = existing.get("tasks", [])
        return any(
            t["status"] not in ("done", "cancelled")
            for t in tasks
        )
    except Exception:
        return False


def dispatch_task(spec: dict):
    """Create a new task via the orchestrator."""
    body = {
        "title": spec["title"],
        "description": spec.get("description", ""),
        "task_type": spec.get("task_type", "coding"),
        "priority": spec.get("priority", 50),
        "required_capabilities": spec.get("required_capabilities", {}),
        "context": spec.get("context", {}),
        "acceptance_check": spec.get("acceptance_check", {"type": "manual"}),
        "payload": spec.get("payload", {}),
        "created_by": "hermes-leader",
    }

    # Honour explicit target_agent_id
    if spec.get("target_agent_id"):
        body["target_agent_id"] = spec["target_agent_id"]

    # Delay support
    delay = spec.get("delay_seconds", 0)
    if delay:
        time.sleep(delay)

    _post("/tasks", body)


def escalate_to_tcc(task: dict, reason: str):
    """Create a report task so TCC sees it in Cockpit."""
    spec = {
        "title": f"[告警] {reason[:80]}",
        "task_type": "report",
        "priority": 1,
        "description": (
            f"源任务: {task.get('title', 'unknown')} ({task.get('id', '?')[:8]})\n"
            f"原因: {reason}\n"
            f"时间: {datetime.now(timezone.utc).isoformat()}"
        ),
        "created_by": "hermes-leader",
    }
    dispatch_task(spec)
    logger.warning("ESCALATED to TCC: %s — %s", task.get("title"), reason)


if __name__ == "__main__":
    main()
```

### 3.2 hermes-leader.service

```ini
[Unit]
Description=UAS Leader — Hermes Task Chain Manager (MVP v1.0)
After=network.target ***REMOVED***-orchestrator.service
Wants=***REMOVED***-orchestrator.service

[Service]
Type=simple
WorkingDirectory=/root/UnionAgents
ExecStart=/usr/bin/python3 /root/UnionAgents/hermes_leader/leader.py
Restart=always
RestartSec=30
StartLimitBurst=5
StartLimitIntervalSec=120
Environment=ORCHESTRATOR_URL=http://***REMOVED***:8000
StandardOutput=journal
StandardError=journal
SyslogIdentifier=hermes-leader

[Install]
WantedBy=multi-user.target
```

---

## 四、部署 Checklist

| # | 步骤 | 命令 | 验证 |
|---|------|------|------|
| 1 | 创建目录 | `mkdir -p /root/UnionAgents/hermes_leader` | `ls /root/UnionAgents/hermes_leader/` |
| 2 | 创建 leader.py | 复制 3.1 代码 | `wc -l /root/UnionAgents/hermes_leader/leader.py` |
| 3 | 创建 systemd unit | 复制 3.2 配置 | `systemctl cat hermes-leader` |
| 4 | 重载 systemd | `systemctl daemon-reload` | 无输出 = OK |
| 5 | 安装依赖 | `pip install requests` | `python3 -c "import requests"` |
| 6 | 启动 | `systemctl start hermes-leader` | `systemctl status hermes-leader` |
| 7 | 验证日志 | `journalctl -u hermes-leader -f` | 看到 "UAS Leader starting" |
| 8 | 开机会自启 | `systemctl enable hermes-leader` | `systemctl is-enabled hermes-leader` |
| 9 | 端到端测试 | 创建一个带 `next_tasks` 的任务，观察 Leader 是否自动派下游 | 下游任务出现在队列里 |

---

## 五、与 hermes-gateway.service 共存

```
JD-ECS (111.228.42.18)
├── hermes-gateway.service   ← 消息通道（飞书/微信）
├── ***REMOVED***-orchestrator.service  ← 任务调度核心
├── hermes-leader.service    ← 任务链推进（新增）
├── scc-agent.service        ← SCC Worker
└── hermes-jd-ecs (手动)     ← 老何 Worker
```

**无冲突原因**：
- 端口不重叠：Leader 不监听端口，只做 HTTP client
- 无共享文件锁
- 独立的 systemd unit，各自 `Restart=always`
- `.env` 只读，不写

---

## 六、后续迭代计划

| 里程碑 | 内容 | 预计 |
|--------|------|------|
| **M1（本次）** | MVP：poll + next_tasks + blocked 重试 | 1 天 |
| **M2** | LLM 推理 next_tasks（非白名单任务类型） | 2-3 天 |
| **M3** | 全面监控（Prometheus）+ 告警升级 + Watchdog | 2 天 |
| **M4** | Cockpit 集成（leader.alert push） | 大画布完成后 |

---

*TCC + 老何 · 2026-06-06 · v1.0*
*提交老板审批*
