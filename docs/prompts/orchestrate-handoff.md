# Orchestrate 结构化 Handoff 规范
来源：Cursor 官方插件 `orchestrate` (MIT) — 提取 planner→worker→verifier 三角格式
适用：UAS 任务创建模板，结构化 task handoff 字段
核心理念：Worker 之间不直接对话，通过结构化 handoff 向上汇报。Planner 只看 handoff 做决策。

---

## 五种节点角色

| 节点 | 是否跑循环？ | 职责范围 | 产出 |
|------|:----------:|---------|------|
| **Planner（规划者）** | 是 | 整个用户目标 | 面向用户的消息 + 可选 PR |
| **Subplanner（子规划者）** | 是 | 父规划者范围的一个切片 | 向父规划者提交 Handoff |
| **Worker（工作者）** | 否 | 一个具体任务 | 向生成它的规划者提交 Handoff |
| **Verifier（验证者）** | 否 | 一个目标的验收标准 | 向生成它的规划者提交判决 Handoff |
| **Git** | N/A | 共享媒介 | 分支（代码）+ handoffs/（语义） |

---

## 六条核心原则

1. **规划者拥有范围并发布任务，不做编码。**
   写 plan.json、读 handoff、决定下一步是规划者的工作。
   编辑文件、运行 git merge、解决冲突不是。
   如果规划者想写代码，改为发布一个任务给 Worker。

2. **规划者不知道谁接了任务。**
   系统将每个任务路由给 agent。规划者的心智模型停留在任务层面。

3. **Worker 之间完全隔离。**
   一个任务、一个 repo 克隆、不跟任何其他 agent 通信。
   完成后提交一份 Handoff。

4. **Subplanner 是递归规划者。**
   规划者发布"子规划这个切片"任务；子规划者完全拥有该切片并交回聚合 Handoff。

5. **通过 Handoff 持续运动。**
   一个认为已完成的规划者可以收到迟到的 Handoff 并重新规划。
   没有"已完成"状态，直到规划者决定停止发布任务。

6. **传播，不同步。**
   兄弟节点之间没有交叉对话。层级之间没有共享状态。
   每个层级只看到其直接子节点的 Handoff。

---

## Handoff 结构定义

```json
{
  "handoff_version": "1.0",
  "task_id": "uuid-of-original-task",
  "worker_id": "agent-name-or-id",
  "status": "success|partial|failed",
  "summary": "一句话总结完成的工作",
  "artifacts": [
    {
      "type": "file|branch|commit|doc|decision",
      "path": "相对路径或绝对标识",
      "description": "这个产出是什么"
    }
  ],
  "decisions": [
    {
      "id": "D01",
      "description": "做了什么设计决策",
      "alternatives_considered": ["方案A", "方案B"],
      "chosen": "方案C",
      "rationale": "为什么选这个"
    }
  ],
  "blockers": [
    {
      "type": "need_input|permission|external_dep|ambiguous_spec",
      "description": "阻塞原因",
      "proposed_resolution": "建议的解决方案"
    }
  ],
  "verification": {
    "self_check": "Worker 自己验证的结果",
    "test_results": "测试输出摘要",
    "unresolved_concerns": ["担心但无法解决的事项"]
  },
  "next_steps": [
    "建议的后续步骤（如有）"
  ],
  "context_for_next": "传递给接下一个任务的 agent 的上下文",
  "completed_at": "ISO8601 timestamp"
}
```

---

## 集成到 UAS TaskWithContextRequest

在 `TaskWithContextRequest` 中添加以下可选字段：

```python
handoff_schema: str = "1.0"          # Handoff 版本
handoff_artifacts: list[str] = []     # 期望的产出物列表
handoff_verifier: str | None = None   # 验证者 agent_id（可选）
handoff_parent_task: str | None = None # 父任务 ID（Subplanner 模式）
```

Agent 完成任务后，按上述 Handoff JSON 格式提交结果，
存储在 `task.handoff` 字段中，供 Planner 读取决策。

---

## 简化的最小 Handoff（应急）

当不需要完整结构时，可以使用最小格式：

```json
{
  "status": "success|partial|failed",
  "summary": "...",
  "artifacts": ["file1", "file2"],
  "self_check": "pass|fail",
  "completed_at": "ISO8601"
}
```

---

## 与现有 UAS 的映射

| UAS 概念 | Orchestrate 对应 |
|---------|----------------|
| orchestrator/main.py | Root Planner |
| scanner.py 的 redispatch | 持续运动原则 |
| target_agent_id 精确路由 | 规划者不知谁接任务 |
| agent 独立 workspace | Worker 完全隔离 |
| ILS 案例沉淀 | Handoff.decisions 留存 |
| acceptance_check | Verifier 角色 |
