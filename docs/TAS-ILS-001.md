# 任务书 TAS-ILS-001: ILS v2.1 落地

<!-- Iron Law System v2.1 Implementation — Task Brief -->

```
发起时间: 2026-06-05
任务编号: TAS-ILS-001
发起方 / 通讯员: TCC / 桃叉叉（Claude Code，本地席位）
指定 Leader: 二弟（wuying-01，DeepSeek Reasonix，无影云电脑）
指定 Worker: 上春茶 SCC（scc-jd-ecs，Claude Code，JD-ECS）
验收方: TCC / 桃叉叉
```

---

## 一、任务背景

小寇（Codex）已发布 ILS 进化方案（`ILS-evolution-plan-20260604.md`）。  
TCC 已发布官方交叉评审（`ILS-evolution-plan-20260604-TCC-v2-official.md`），verdict：**部分同意，附条件推进**。

评审确定了以下执行前提条件（P0）：
- Gate 字段级定义（含 `override_policy`）— 没有字段定义 agent 会把 gate 当建议读
- Hook stubs 在 v2.1 上线 — v2.2 不能同时建设基础设施和实施阻断
- Evidence Taxonomy（5种）— 没有分类证据即可伪造完成

本任务书覆盖 **ILS v2.1 全部落地内容**。

---

## 二、任务边界

**在 scope 内：**
- `iron_law/` 目录下所有新增/修改文件
- 5 个 Mandatory Gate 的完整 YAML 定义
- 现有 `rules.py` 中 3 条规则迁移到 YAML
- Hook stubs（logging only，不阻断）
- role_contract.yaml + case_memory_schema.yaml
- 创建 feature branch `feat/ils-v2.1`

**在 scope 外（本任务不动）：**
- orchestrator/、streaming_gateway/、worker/ 主流程代码
- OMIMA 相关代码
- 生产环境配置
- ILS v2.2 内容（intent_packet 强制 + ownership registry）— 等本任务验收后另开

---

## 三、依赖关系

```
[1] 创建 iron_law/rules/ 目录结构
        ↓
[2] 写 Gate YAML (ILS-G001~005)     [3] 迁移 rules.py → YAML
        ↓                                    ↓
[4] 写 role_contract.yaml + case_memory_schema.yaml
        ↓
[5] 写 iron_law/hooks.py (3 stubs)
        ↓
[6] 修改 iron_law/intake.py 调用 hooks
        ↓
[7] Python 语法检查全通过
        ↓
[8] git commit → branch feat/ils-v2.1 → push
```

---

## 四、具体交付物

### 4.1 Gate YAML 文件（5个）

路径：`iron_law/rules/gates/ILS-G001.yaml` … `ILS-G005.yaml`

每个文件必须包含以下完整字段（TCC 评审 A1 要求）：

```yaml
gate_id: ILS-G00X
name: [Gate Name]
phase: intake | planning | dispatch | execution | completion
blocking_condition: "[machine-evaluable condition]"
pass_condition: "[pass condition]"
failure_code: ILS-F00X
required_evidence:
  - type: [evidence type]
    description: "[what to provide]"
override_policy:
  authorized_by:
    - human_leader
  requires:
    - explicit_session_instruction
  audit_required: true
comment_zh: "[中文说明]"
```

**Gate 对照表：**

| ID | 名称 | Phase |
|----|------|-------|
| ILS-G001 | Target Object Gate | intake |
| ILS-G002 | Scope Boundary Gate | planning |
| ILS-G003 | High Risk Execution Gate | execution |
| ILS-G004 | Conflict Gate | dispatch |
| ILS-G005 | Completion Evidence Gate | completion |

**Gate 3 触发列表（TCC 评审 A5 — 扩展，不新增第6个 Gate）：**
```yaml
triggers:
  - modify credentials or permissions
  - modify production data or service routing
  - modify or delete active rules
  - promote rule_candidate to active_rule
  - demote or ***REMOVED*** active_rule
  - delete rule_candidate with no successor
```

### 4.2 规则 YAML 文件

路径：`iron_law/rules/ILS-R001.yaml`, `ILS-R002.yaml`, `ILS-R003.yaml`

对应迁移自 `rules.py`：
- ILS-R001 ← `check_rule1_context_required`（任务必须有 context.goal）
- ILS-R003 ← `check_rule3_task_granularity`（单任务 ≤ 1小时）
- ILS-R005 ← `check_rule5_acceptance_required`（任务必须有 acceptance_check）

每个规则文件格式：
```yaml
id: ILS-R00X
name: [Rule Name in English]
level: mandatory | recommended
phase: intake | planning | dispatch | execution | completion
rule: >
  [English rule body — machine-readable]
failure_mode: [failure type]
requires_user_confirmation: never | conditional | always
comment_zh: >
  [中文注释 — 说明背景、典型违反场景]
```

### 4.3 role_contract.yaml

路径：`iron_law/role_contract.yaml`

必须包含 `assignment_authority`（TCC 评审 A9）：

```yaml
role_contract:
  leader:
    may_assign: true
    may_review: true
    may_integrate_plan: true
    may_touch_primary_code: false
  contributor:
    must_report_evidence: true
    must_not_expand_scope: true
    must_not_modify_active_rules: true
  assignment_authority:
    may_assign_primary_code_access:
      - orchestrator
      - human_leader
    self_assignment: prohibited
    audit_required: true
comment_zh: >
  Leader 带队推进 ≠ 抢主代码席位。
  assignment_authority 防止 agent 自我授权越权。
```

### 4.4 case_memory_schema.yaml

路径：`iron_law/case_memory_schema.yaml`

锁定 schema（TCC 评审 A2 — 只存 rule_candidate_id，不存规则内容）：

```yaml
case_memory_entry:
  intent_pattern: string
  correction_pattern: string
  decomposition_dag: dag_ref
  failure_mode: string
  gate_outcome:
    type: map
    key: gate_id
    value: "pass | fail"
  rule_candidate_id: "string | null"
prohibited_content:
  - free_form_knowledge_answers
  - new_scope_proposals
  - content_mistakable_for_active_rules
comment_zh: >
  Case Memory 存的是"类似需求怎么拆"的经验，不是知识问答。
  rule_candidate_id 只存引用，不存文本，防止 candidate 和 active rule 边界模糊。
```

### 4.5 iron_law/hooks.py（v2.1 stubs）

路径：`iron_law/hooks.py`

TCC 评审 A3：v2.1 只 logging，不阻断。基础设施从第一天就存在。

```python
"""ILS lifecycle hooks — v2.1 stubs (logging only, no blocking)."""
import logging
from typing import Any

_log = logging.getLogger("ils.hooks")


def on_intake(intent_packet: dict[str, Any]) -> None:
    """Called when a task enters the ILS intake pipeline."""
    _log.info("[ILS-HOOK intake] task_id=%s intent=%s",
              intent_packet.get("task_id"), intent_packet.get("normalized_intent"))


def on_dispatch(task_id: str, agent_id: str, required_caps: dict) -> None:
    """Called when a task is dispatched to an agent."""
    _log.info("[ILS-HOOK dispatch] task_id=%s agent=%s caps=%s",
              task_id, agent_id, required_caps)


def on_completion(task_id: str, evidence: dict[str, Any], result: str) -> None:
    """Called when a task reports completion."""
    _log.info("[ILS-HOOK completion] task_id=%s result=%s evidence_types=%s",
              task_id, result, list(evidence.keys()))
```

### 4.6 修改 iron_law/intake.py

在 `validate_task_before_dispatch` 函数调用后加入 hooks 调用：

```python
from iron_law.hooks import on_intake, on_dispatch, on_completion
# 在 intake 流程中调用 on_intake(intent_packet)
```

具体修改位置由 SCC 读取当前 intake.py 后决定，需保持向后兼容。

---

## 五、是否需要沙箱测试

**本任务：不需要沙箱测试。理由：**

1. Hook stubs 仅 logging，不阻断任何执行路径
2. 新增 YAML 文件，不修改现有运行逻辑
3. 规则迁移是新建文件，rules.py 保持不变（向后兼容）
4. 不触发 Gate 3 任何 trigger（不修改 active rules、不动生产配置）

**沙箱检查将在 ILS v2.2（intent_packet 强制执行）时启用。**

---

## 六、验收标准（TCC 执行）

| # | 检查项 | 证据类型 |
|---|--------|---------|
| V1 | `iron_law/rules/gates/ILS-G001~G005.yaml` 存在且通过 YAML 语法校验 | diff_evidence |
| V2 | 5个 Gate 均含完整字段：gate_id / phase / blocking_condition / pass_condition / failure_code / required_evidence / override_policy | diff_evidence |
| V3 | Gate 3 triggers 含规则变更相关项（promote/demote/delete rule_candidate） | diff_evidence |
| V4 | `iron_law/rules/ILS-R001/003/005.yaml` 存在，格式正确 | diff_evidence |
| V5 | `iron_law/role_contract.yaml` 含 `assignment_authority` 字段 | diff_evidence |
| V6 | `iron_law/case_memory_schema.yaml` 含 `prohibited_content` 字段 | diff_evidence |
| V7 | `iron_law/hooks.py` 含 on_intake / on_dispatch / on_completion 3个函数 | diff_evidence |
| V8 | `iron_law/intake.py` 已调用 on_intake | diff_evidence |
| V9 | `python -m py_compile` 全通过（iron_law/ 目录所有 .py 文件） | test_evidence |
| V10 | Branch `feat/ils-v2.1` 已推送到 GitHub | runtime_observation |

---

## 七、Leader 职责说明（二弟）

按本任务书的依赖顺序拆分 SCC 的子任务：

1. 先让 SCC 读现有 `iron_law/` 目录结构和 `rules.py`
2. 按 §四 的 8步依赖链派发子任务给 SCC
3. 每步完成后检查 diff，确认无越界修改（不动 orchestrator/gateway）
4. 所有子任务完成后，创建 git commit，push `feat/ils-v2.1`
5. 向 TCC（通讯员/验收方）汇报完成，附 commit hash

**Leader 不写代码，只审查和派发。代码全部由 SCC 完成。**

---

## 八、ILS 双语规则格式提醒

参考记忆 `feedback_bilingual_rules.md`：
- 规则本体（`rule` 字段）：英文
- 注释（`comment_zh`）：中文
- ID：稳定，不随重命名改变

---

*发起：TCC / 桃叉叉 | 2026-06-05*
