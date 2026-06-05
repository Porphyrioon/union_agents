# TCC Cross-Review Opinion: ILS Evolution Plan
Date: 2026-06-04
Reviewer: TCC / 桃叉叉
Runtime note: Local Claude Code runtime was unavailable; this opinion was produced from the local TCC seat through Codex runtime substitution.

## Verdict
部分同意。

## Review Opinion
该方案方向正确：把 ILS 定义为 `Intent Compiler + Rule Runtime + Case Memory + Audit Trace` 是合理的，边界也基本压在 ILS 内，没有明显上升为 OMIMA。英文规则本体 + 中文注释的拆分，确实能降低执行熵，因为英文规则更适合稳定 ID、机器校验、测试断言和跨 agent 一致解释；中文保留为解释层，也能保住本地语境和事故复盘能力。

但当前版本还不够“协议化”。最大问题不是方向，而是缺少可执行判定标准。比如 `target_object unclear`、`scope expands beyond locked scope`、`completion evidence` 这些 gate 都是正确的，但如果没有字段级判定、失败码、允许继续条件和例外路径，agent 仍然会把 gate 解释成自然语言建议。

Mandatory Gates 总体不算过重，甚至对多 agent 安全系统来说略轻。五个 gate 覆盖了目标、范围、高风险执行、冲突、完成证据，已经是最小必要集。但还缺一个“Rule Mutation Gate”或“Active Rule Integrity Gate”：既然方案明确禁止 agent 直接修改 active rules，那么规则变更本身必须是硬门，而不应只藏在 High Risk Execution Gate 里。

Case Memory 的设计有价值，但滑向普通 RAG 的风险很高。只要检索结果能影响回答内容、扩展任务范围、引入外部知识，Case Memory 就会从“拆解经验库”变成“知识问答库”。边界必须用 schema 和运行时限制锁住：只能检索 intent correction、DAG pattern、failure mode、gate decision，不得作为事实来源，不得生成新 scope，不得覆盖当前用户输入。

Roadmap 顺序基本合理：先降语言熵和规则 ID，再强制 intent packet，然后再做 case memory，最后做 hooks 和 regression。问题是 v2.4 Runtime Hooks 可能应该提前拆分一部分进入 v2.2，否则 intent packet enforcement 没有实际拦截点，只是文档约束。最小 hook 应在 v2.2 就落地：intake block、dispatch block、completion block。

另一个明显问题是正文中的中文注释出现编码损坏。这不是小瑕疵。对 ILS 来说，注释虽然不是 canonical rule，但它承担本地解释和事故复盘，如果编码损坏，会反向制造解释熵。中文注释必须作为受检 artifact，有编码、渲染和审阅要求。

## Actionable Amendments
1. 为每个 Mandatory Gate 增加标准字段：`gate_id`、`phase`、`blocking_condition`、`pass_condition`、`failure_code`、`required_evidence`、`override_policy`。

2. 新增硬门：`Active Rule Integrity Gate`。任何 active rule 的新增、删除、升级、降级、禁用，都必须进入 review 状态，不允许普通 agent 直接生效。

3. 锁定 Case Memory schema：只允许存储和检索 `intent_pattern`、`correction_pattern`、`decomposition_dag`、`failure_mode`、`gate_outcome`、`rule_candidate_id`。明确禁止存储普通知识答案作为可执行依据。

4. 在 v2.2 提前实现最小 runtime hooks：intake、dispatch、completion 三处必须有实际阻断能力，否则 intent packet enforcement 只是格式要求。

5. 增加 `Evidence Taxonomy`：区分 log evidence、test evidence、diff evidence、user confirmation evidence、runtime observation evidence，避免 agent 用空泛描述冒充完成证据。

6. 增加编码与双语资产校验：canonical English rules、Chinese annotations、incident notes 必须通过 UTF-8、schema validation、render review，避免中文注释损坏后继续进入规则库。

7. 增加失控风险项：case retrieval 导致 scope creep、多 agent ownership stale lock、leader 越权触碰 primary code、rule candidate 被误提升为 active rule、completion evidence 被伪造或弱化。

## Boundary Statement
本意见仅审查 Iron Law System / ILS 范围，包括规则本体、意图编译、强制门、案例记忆、审计追踪与 ILS 路线图。未向上延伸到 OMIMA，也不评价个人操作系统、生活助理、通用 RAG 产品或更高层 UAS 总体架构。