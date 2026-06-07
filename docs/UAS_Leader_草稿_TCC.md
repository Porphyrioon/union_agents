# UAS Leader 架构设计草稿
# 作者: TCC（桃叉叉）· 待老何深度审阅后联署

版本: DRAFT-0.1
日期: 2026-06-06
状态: 草稿，提交老何 review

---

## 一、背景与问题

### 现状

UAS 系统目前的任务管道是这样运转的：

```
TCC 派任务 → Orchestrator 队列 → Agent 接单执行 → 完成
                                                      ↑
                                          [没有人在这里知道]
```

任务完成后，没有任何自动机制推动下一步。具体表现：
- SCC 完成了 pipeline fix，TCC 不知道，用户手动去问老何才发现
- 老安 Runbook 排队等着，TCC 不知道它是否被接单
- blocked_permission 卡死，没有人自动重试或告警
- 任务链（A1→A2→A3）靠人脑记住，而不是系统驱动

### 根本原因

Orchestrator 的 `/tasks/watch` 接口是为 **Leader 角色**设计的——
一个主动轮询、感知全局状态、按规则触发下一步的智能调度员。

这个角色一直缺席。

---

## 二、设计目标

老何（hermes，GLM-5.1）作为**永驻 JD-ECS 的 Leader**：

1. **全局感知**：持续轮询任务状态，知道每个任务的生死
2. **自动推进**：任务完成 → 自动派下一个任务，不需要 TCC 干预
3. **故障处理**：任务卡死/失败 → 自动重试或升级给 TCC
4. **状态汇报**：定期向 TCC 报告系统全局状态

**不是**：替代 TCC 做决策。策略由 TCC 定，老何负责执行。

---

## 三、架构

```
┌─────────────────────────────────────────────────────┐
│                   JD-ECS (111.228.42.18)            │
│                                                     │
│  ┌─────────────────────────────────┐                │
│  │  hermes-leader.service          │                │
│  │  ┌──────────────────────────┐   │                │
│  │  │  Leader Loop (Python)     │   │                │
│  │  │  · poll /tasks/watch      │   │                │
│  │  │  · evaluate state         │   │                │
│  │  │  · dispatch next tasks    │   │                │
│  │  │  · handle failures        │   │                │
│  │  │  · report to TCC          │   │                │
│  │  └──────────────────────────┘   │                │
│  │   uses GLM-5.1 for reasoning    │                │
│  └─────────────────────────────────┘                │
│                  ↕                                  │
│  ┌───────────────────────────────────────────────┐  │
│  │  Orchestrator (:8000)  Gateway (:8001)        │  │
│  └───────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────┘
              ↕ Cockpit (本地 ThinkBook)
```

---

## 四、Leader Loop 设计

### 4.1 轮询间隔

- 正常模式：每 **60 秒**轮询一次
- 活跃模式（有任务在 running/leased 状态）：每 **15 秒**
- 休眠模式（全部队列空）：每 **300 秒**

### 4.2 状态机处理逻辑

```python
def process_tasks(watch_result):
    for task in watch_result.tasks:
        match task.status:
            case "done":
                on_task_done(task)
            case "blocked_permission":
                on_blocked_permission(task)
            case "failed_final":
                on_failed_final(task)
            case "needs_review":
                on_needs_review(task)
            case "leased" if is_overdue(task):
                on_overdue(task)
```

### 4.3 任务完成处理 (on_task_done)

```python
def on_task_done(task):
    # 1. 检查任务 payload 里有没有显式的 next_tasks 声明
    next_specs = task.payload.get("next_tasks", [])
    
    # 2. 如果没有显式声明，用 LLM 推理（老何的核心价值）
    if not next_specs:
        next_specs = llm_infer_next_tasks(task, project_context)
    
    # 3. 检查这些任务是否已经存在（防重复派发）
    for spec in next_specs:
        if not task_already_exists(spec):
            dispatch_task(spec, created_by="hermes-leader")
    
    # 4. 记录到系统日志
    log_leader_action("task_done_processed", task.id, next_specs)
```

### 4.4 LLM 推理 next_tasks（关键能力）

这是老何作为"智能管家"而非"机械调度器"的核心差异。

老何不只是读配置文件，他读懂任务内容后，**用 GLM-5.1 判断下一步**：

```
输入：
  - 任务标题/描述/摘要
  - 任务类型
  - 当前系统状态（哪些任务在跑/完成/排队）
  - UAS 项目上下文（Roadmap、当前 Sprint 目标）

输出：
  - 下一步任务列表（可以是空）
  - 推理理由（写入 leader 日志）
  - 是否需要升级给 TCC（如果不确定）
```

这解决了"静态规则配置"的脆弱性——任务描述会变，但老何的理解能力不会过时。

### 4.5 失败处理

| 状态 | 策略 | 升级条件 |
|------|------|---------|
| `blocked_permission` | 等待 30min 后尝试重置并重派 | 重试 3 次仍 blocked → 升级 TCC |
| `failed_final` | 分析错误类型，决定是否重派 | unrecoverable → 升级 TCC |
| `needs_review` | 暂停该链路，通知 TCC 审批 | 始终升级 TCC |
| `leased` 超时 | 心跳超时 → 强制释放，重新入队 | 同一任务超时 3 次 → 升级 TCC |

### 4.6 升级通知 TCC

短期方案（现在可以做）：
- 向 Orchestrator 创建一个 `task_type: "report"` 的任务
- 标题包含告警内容
- TCC 在 Cockpit 里看到这个任务就知道需要介入

中期方案（大画布完成后）：
- Gateway push `leader.alert` 事件
- Cockpit 顶栏出现告警 badge，TCC 看到就知道

---

## 五、任务链声明格式

为了支持显式的任务链，在任务 payload 里加 `next_tasks` 字段：

```json
{
  "title": "[SCC] Fix pipeline",
  "task_type": "analysis",
  "description": "...",
  "context": { "goal": "修复 3 个 pipeline bug" },
  "acceptance_check": { "type": "manual" },
  "payload": {
    "next_tasks": [
      {
        "title": "[老何] Deploy + restart orchestrator",
        "task_type": "deployment",
        "description": "git pull + systemctl restart，验证 orchestrator 正常响应",
        "required_capabilities": { "hermes": true },
        "context": { "goal": "把 SCC 的改动部署到生产" }
      }
    ]
  }
}
```

好处：
- TCC 派根任务时就声明好链路
- 老何 Leader 读 `next_tasks`，任务完成就自动连锁触发
- 不依赖 LLM 推理，100% 可预测

---

## 六、hermes-leader.service 实现规划

### 6.1 文件结构

```
/root/UnionAgents/
  hermes_leader/
    __init__.py
    leader.py          # 主 loop
    task_chain.py      # next_tasks 解析 + 防重复检查
    llm_advisor.py     # GLM-5.1 推理 next_tasks
    escalation.py      # 升级通知逻辑
    config.yaml        # leader 行为配置
  
/etc/systemd/system/
  hermes-leader.service
```

### 6.2 leader.py 骨架

```python
"""UAS Leader — 持续轮询并推进任务链。"""
import time, logging
from datetime import datetime, timezone
from orchestrator_client import OrchestratorClient
from task_chain import resolve_next_tasks, task_exists
from escalation import escalate_to_tcc

POLL_INTERVAL_ACTIVE = 15
POLL_INTERVAL_NORMAL = 60
POLL_INTERVAL_IDLE = 300

processed_done: set[str] = set()  # 防止重复处理

def main():
    client = OrchestratorClient()
    logger = logging.getLogger("hermes.leader")
    
    while True:
        try:
            watch = client.get("/tasks/watch")
            tasks = watch["tasks"]
            
            active = any(t["status"] in ("leased","running") for t in tasks)
            idle = all(t["status"] in ("done","cancelled","failed_final") for t in tasks)
            interval = POLL_INTERVAL_ACTIVE if active else (
                POLL_INTERVAL_IDLE if idle else POLL_INTERVAL_NORMAL
            )
            
            for task in tasks:
                process_task(task, client, logger)
            
        except Exception as e:
            logger.error("leader loop error: %s", e)
        
        time.sleep(interval)

def process_task(task, client, logger):
    tid = str(task["id"])
    status = task["status"]
    
    if status == "done" and tid not in processed_done:
        processed_done.add(tid)
        next_tasks = resolve_next_tasks(task)
        for spec in next_tasks:
            if not task_exists(client, spec):
                client.post("/tasks", spec)
                logger.info("leader dispatched next task: %s", spec["title"])
    
    elif status == "blocked_permission":
        handle_blocked(task, client, logger)
    
    elif status == "failed_final":
        escalate_to_tcc(task, client, "任务最终失败，需人工介入")
    
    elif status == "needs_review":
        escalate_to_tcc(task, client, "任务需要人工审查")
```

### 6.3 hermes-leader.service

```ini
[Unit]
Description=UAS Leader — Hermes Task Chain Manager
After=network.target ***REMOVED***-orchestrator.service
Wants=***REMOVED***-orchestrator.service

[Service]
Type=simple
WorkingDirectory=/root/UnionAgents
ExecStart=/root/UnionAgents/.venv/bin/python -m hermes_leader.leader
Restart=always
RestartSec=30
Environment=ORCHESTRATOR_URL=http://***REMOVED***:8000
Environment=HERMES_API_KEY=37784047-634d-4a69-b97e-b5f712c96ff5
Environment=HERMES_BASE_URL=https://ark.cn-beijing.volces.com/api/coding/v3
Environment=HERMES_MODEL=glm-5.1
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
```

---

## 七、风险与问题——请老何回答

这是 TCC 的盲区，需要老何从 agent 视角深度解答：

**R1. 老何的 GLM-5.1 推理能力**
- 给你一个任务完成摘要 + 系统状态，你能可靠地判断"下一步是什么"吗？
- 你会在什么情况下判断失误？有没有需要加护栏的场景？

**R2. hermes-gateway vs hermes-leader 的共存**
- 你现在跑着 hermes-gateway.service，作为 Gateway 的 agent 节点
- Leader loop 是加到同一个进程里，还是独立 service？各自的利弊？

**R3. 防止 Leader 失控**
- 如果 Leader 误判，连锁触发了错误的任务链，怎么叫停？
- 需要一个"紧急刹车"机制——建议怎么设计？

**R4. LLM 推理的 Token 消耗**
- 每次任务完成都调用 GLM-5.1 推理，60秒一轮，月账单怎么算？
- 什么情况下该用 LLM 推理，什么情况下应该纯规则？

**R5. 老何自己的可靠性**
- 你自己挂了怎么办？谁来监控 Leader 的健康？
- hermes-leader.service 崩了，有没有自检恢复机制？

**R6. 与 TCC 的权限边界**
- 哪些决策老何可以自主做？哪些必须等 TCC 点头？
- 建议给出一个权限矩阵

**R7. 首次部署顺序**
- 从零开始部署 hermes-leader，你建议的最小可用版本（MVP）是哪几个功能？
- 哪些可以之后迭代？

---

## 八、期望产出

老何审阅本草稿后，补充以下内容，TCC 汇总为 v1.0 正式规划：

1. 对上述设计的修改意见（架构/接口/逻辑）
2. 七个风险问题的详细解答
3. Leader MVP 的完整实现方案（含代码骨架）
4. 部署 Checklist
5. 与现有 hermes-gateway.service 的集成方案

---

*TCC · 2026-06-06 · DRAFT-0.1*
*待老何联署后升级为 v1.0*
