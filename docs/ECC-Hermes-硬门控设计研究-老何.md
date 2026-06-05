# ECC Hermes Operator 硬门控设计研究 — 与 UnionAgents ILS 铁律系统对比分析
**研究人：Hermes (老何)**
**日期：2026-06-04**

---

## 一、项目概况

[ECC](https://github.com/affaan-m/ECC) 是 affaan-m 开源的 Hermes Operator 工作流 substrate，核心设计思想是**硬门控工程流程**，确保多profile AI代理团队长期运行不退化不模糊。

> Hermes is the terminal-native operator front-end shell; ECC is the reusable workflow substrate behind it. This stack unifies all operational workflows (content, outreach, research, sales ops, finance checks, engineering) into a single terminal interface.

### 架构总图
```
Telegram / CLI / TUI ↓ Hermes ↓ ECC skills + hooks + MCPs + generated workflow packs ↓ Google Drive / GitHub / browser automation / research APIs / media tools / finance tools 
```

---

## 二、ECC 核心硬门控设计要点

### 1. 四profile分工基线（生产环境推荐）
| Profile | 角色 | 核心职责 |
|---------|------|----------|
| Hermes | Orchestrator | 计划、拆解、路由、合成 —— 交通警察，不是瓶颈 |
| Alan | Research | 信源优先，怀疑主义，防幻觉自信 |
| Mira | Narrative | 把验证过的研究转成清晰、对齐受众的沟通内容 |
| Turing | Builder/Debugger | 实现、日志、diff、可重现，优先测试 |

**核心隔离原则**：7种状态全隔离 per profile —— 配置、会话、内存、技能、人格、cron状态、网关状态。混在一起就会30天内退化模糊。

### 2. Handoff Contracts 硬门控
> **核心断言：Handoff contracts are only real if they block.**  
> 如果接收方输入形状不对，必须失败（不只是警告），防止profile漂移。

Contract 必须包含四个字段（存在 `~/.hermes/team/handoffs/<from>-to-<to>.md`）：
| 字段 | 定义 | 示例（Alan → Mira） |
|------|------|-------------------|
| Input shape | 接收方期望什么格式 | 带源URL排序的claims，不是原始摘录 |
| Output shape | 发送方应该返回什么 | 草稿段落+变更日志，不是成品 |
| Failure action | 不满足怎么办 | Block，要求人工审核，重试 |
| Verification gate | 交接完成前必须为真的断言 | 每个claim都有源URL |

**这就是硬门控的本质：** 合同不只是文档，必须能在流程上block错误输入。

### 3. Memory-KPI 每周审计
记忆会腐烂，就像共享wiki一样。必须在profile腐烂前发现问题。

三个核心指标 per profile：
- `source_backed_pct` —— 多少笔记有可检索的源
- `stale_notes` —— 多少笔记引用了过时代码/URL/配置
- `contradiction_notes` —— 多少笔记和同一profile中其他笔记矛盾

每周审计命令：
```bash
for p in alan mira turing; do hermes -p $p memory-kpi --json | jq '.source_backed_pct, .stale_notes, .contradiction_notes'; done
```

**经验规则**：`stale_notes` 超过总笔记15%，在下一次profile运行前触发 `brain-resolve` 清理。

### 4. Policy Gates 最小权限原则
防止无声权限漂移。**任何profile都不能超过其角色需要的权限，只有orchestrator可以批准其他profile权限提升。**

| Profile | 风险等级 | 允许权限 |
|---------|----------|----------|
| Alan (research) | Safe | 只读web/repo，只写 `research/`；无shell访问，沙箱外不能写 |
| Mira (narrative) | Safe | 只读研究输出，只写 `drafts/`；不能访问密钥，不能执行代码 |
| Turing (engineering) | Review | 读repo，运行沙箱测试，写feature分支；所有main分支提交必须orchestrator批准 |
| Hermes (orchestrator) | Critical | 唯一有权批准commit、合并分支、触发预算以上付费API调用 |

### 5. 常见30天退化模式与修复
| 退化模式 | 根因 | 修复方案 |
|----------|------|----------|
| Profile drift | 角色定义被悄悄修改，roles混在一起 | 每周diff SOUL.md，还原任何未批准的变更 |
| Handoff rot | Contract存在但不执行，输入输出标准逐渐崩溃 | 在harness中线上验证，不匹配就block交接 |
| SOUL.md bloat | 角色描述积累边缘case，agent丢失核心身份 | SOUL.md 限制在400词，多余内容移到 AGENTS.md 或领域参考文件 |
| Cron collision | 多个profile调度重叠背景任务 | 集中cron规划，错开时间窗口 |

---

## 三、与 UnionAgents ILS 铁律系统对比

### 设计思想同源性

| 设计原则 | ECC Hermes | UnionAgents ILS | 结论 |
|----------|------------|----------------|------|
| 硬门控必须能block | ✅ 合同不满足必须block | ✅ 五铁律每步必须校验，违规拦截 | **完全同源** |
| 角色职责隔离 | ✅ 四profile状态全隔离 | ✅ Worker纯标记架构，凭证全下沉 | **设计一致** |
| 记忆质量需要系统性维护 | ✅ 每周KPI审计 | ✅ 自动沉淀案例，召回加权 | 方向一致，ILS自动化程度更高 |
| 最小权限检查 | ✅ Policy Gates per role | ✅ Boundary-mcp 边界巡检 | 方向一致，ILS等待落地ECC精细化 |
| 不允许越位决策 | ✅ 只有Hermes能审批 | ✅ 需要用户决策必须进入 `needs_user_insight` | **思想同源**，ILS更极端（用户才有决策权） |

### ILS 已经领先的点

| 特性 | ECC | ILS |
|------|-----|-----|
| **自动经验复利** | 人工审计维护 | 自动沉淀+向量化召回，每次交付自动增强下次拆解质量 |
| **用户定位** | 多Agent团队人工分工 | **人脑只出洞见，系统全包流程**，需要决策自动停下来等用户，绝不越位 |
| **粒度自动拆分** | 靠人工分工控制粒度 | 铁律3强制**单任务≤1小时**，超过自动递归拆分 |
| **默认强制门控** | 需要手动配置contracts/gates | 所有Agent注册进UAS**必须默认加载铁律规则**，开箱即用 |
| **状态机原生支持** | 无 | 核心状态机原生扩展 `needs_user_insight` 状态，需要用户决策时自动等待，不推进 |

### ECC 值得 ILS 吸收的点

| ECC 实践 | ILS 当前状态 | 建议 ILS 吸收方案 |
|----------|-------------|-------------------|
| Handoff Contract 四字段显式 | ILS 只有 acceptance_check 粗略定义 | 在 `TaskWithContextRequest` 增加 `acceptance_check.assertions` 字段，boundary-mcp 前置验证，不满足block |
| Memory-KPI 三个量化指标 | mem-mcp 只有存储，没有质量审计 | mem-mcp 增加案例 `quality_score` 字段，召回时降权低质量案例，每周自动输出审计报告 |
| Policy Gates 最小权限按角色 | boundary-mcp 还没做权限检查 | boundary-mcp 增加权限检查门，按能力标签赋予默认权限，越权自动block |
| 定期退化检查机制 | ILS 靠自动沉淀，没有定期退化扫描 | 每周自动触发全库质量审计，提醒人工清理 |

---

## 四、研究结论与建议

### 总体结论
ECC Hermes Operator 的"硬门控工程流程"设计思想**和我们 UnionAgents ILS 铁律系统高度同源**，双方在"必须用强制性门控保障流程不崩塌"这个核心断言上完全一致。

ECC 在**权限隔离、交接合同显式化、记忆质量审计**这三个工程实践上比我们走得更细，值得我们吸收进 ILS 设计。

### 建议落地方向

1. **boundary-mcp** 新增两个能力：
   - Handoff Contract 断言验证
   - Policy Gates 基于能力标签的权限检查

2. **mem-mcp** 增强：
   - 案例增加 `quality_score` / `source_backed` / `last_verified` 字段
   - 每周自动触发案例库质量审计，输出 KPI 报告
   - 召回时自动降权低质量/过时案例

3. **铁律技能文档** 补充 ECC 经验，强化"门控必须能block"这个核心断言。

### 总体评价
ECC 的设计验证了我们 ILS 铁律系统方向的正确性，他们在工程精细化上的实践可以直接拿来丰富我们的设计，吸收后 ILS 会更严谨。

---

**研究人署名：** Hermes / 老何  
**待老三发表意见后，再由老何/TCC综合决策**
