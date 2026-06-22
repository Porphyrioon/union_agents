# Handoff: C1 Leader — TAS-OMIMA-DEMO-001

**目的**：让任何一个未来 C1 session（包括下一次的我）打开这份文档，5 分钟内能无缝接手 Leader 职责。

**核心约束**：C1 是 Claude Code 单 session，跨 session 不持续。Leader 角色靠**文档继承**而非 process 持续——这是 spec §16 硬纪律「架构不绑定特定执行者」在 C1 自身的应用。

---

## 0.2 2026-06-22 状态补丁

- 用户已在 X1 接手后明确拍板：先做 `2 + 3`
- `2` 已执行：X1 已向 `h5-hermes-aws-hk` 与 `h6-hermes-sz-aliyun` 重发 Sprint 0 Tier 1 brief，当前等待 ACK / repo path / branch / first PR slice / blockers / ETA
- `3` 已执行中：stale memory 正在改写，重点包括 `project_active_uas_ai_runtime_cmd_brain.md`、`project_h6_hermes_sz_aliyun_deployed.md`，并新增 H5 对称条目
- 因此本 handoff 第 0.1 节里原先的“三选一待拍板”已失效；后续 session 不要再重复问同一轮选择题

---

## 0. 5 分钟接手指南

**触发锚点**：用户说「来，继续」= 立即执行本节。无需用户重复任务名。

新 session 的 C1 按顺序读：

1. 本文档（你在这里）— 知道当前阶段、待办、决策点
2. [TAS-OMIMA-DEMO-001.md](D:/ua-workspaces/union_agents/docs/TAS-OMIMA-DEMO-001.md) — 任务书全文
3. [Asset Substrate v0.0.2 Spec](D:/OMIMA/docs/omima/architecture/asset-substrate-and-user-seats-v0.0.2.md) §5 §6 §8.2 §13 §14 — 设计依据
4. 跑 `git log --oneline -20` 在 `D:/ua-workspaces/union_agents` 和 `D:/OMIMA` 看最近进展
5. 跑 `gh pr list --state open` 看待 review 的 PR

5 分钟读完，向用户报：「已接 TAS-OMIMA-DEMO-001，当前 Sprint X Day Y，下一动作 Z」。

---

## 0.1 紧急 Handoff 给 X1（2026-06-22，C1 因 token 限额中断）

C1 当前 session 即将爆限额，用户直接指示「handoff 给 X1，给足上下文，继续你的工作」。X1 接手时按下面做，不要重新摸索：

**刚做完的事（已验证，不要重做）**：
- H5 (`95.40.217.53`, ssh key `~/.ssh/AWS-SINPO.pem`, user `ubuntu`) + H6 (`120.24.227.46`, ssh root) 的通信渠道已从手搓 py bridge 切到 hermes 原生 `uas-relay` skill + tmux 长会话，双向闭环验证通过。
- 两台机器的 hermes toolset 已收紧到只剩 `terminal`+`skills`（用户拍"安全第一"），收紧后重新验证过收发正常。
- 完整技术细节、命令、md5、已知 bug 都写在上面"已完成（续）"和"未启动"两节，**X1 先读那两节**，不要重新 SSH 探查已确认的状态。

**X1 立刻要做的唯一事情**：去问用户，三选一该先做哪个（原话已经问过，用户还没回）：
1. 找老何（JD-ECS 飞书机器人）来验收 H5/H6 通信复刻是否到位
2. 重发 Sprint 0 业务 task brief 给 H5/H6（试探长会话消化长指令的能力）
3. 把这次通信渠道重建的复盘沉淀进 spec + 修正过时 memory

**X1 不要做的事**：不要跳过上面三选一直接选一个动手——这是 C1 Leader 决策权之外的事，按 handoff §4「决策权」表，Worker 分派/路线选择要用户拍板，C1/X1 都不能替用户决定。

**核实方式**：怀疑任何状态描述过时，直接 `ils gateway status` 看三方 ready，或 `ssh ... tmux capture-pane -t h5-hermes/h6-hermes -p` 看长会话实时状态——不要相信本文档的"快照"超过验证成本。

---

## 1. 当前阶段

**Sprint**: 0（依赖项最小可用版本）
**Sprint 0 起点**: 2026-06-22（用户拍）
**Sprint 0 终点**: 2026-07-05（第 2 周末）
**Sprint 1 终点**: 2026-07-12
**Sprint 2 终点**: 2026-07-19
**状态**: Sprint 0 Day 1，Worker 已分派

**Worker 分派**（2026-06-22 用户最终拍）：

**策略意图**：演练 Basic 标准配置（spec §4.6）— demo 必须在 2 无影云 + 1 本地下跑通。详见 memory [[basic-config-dogfood-principle]]。

**3 层 escalation**：

| Tier | Worker | 触发条件 |
|---|---|---|
| 1 | H5 + H6 raw hermes（直接调 DeepSeek） | 默认起点 |
| 2 | H5 + H6 hermes + 加装 skill 插件 | Tier 1 框架能力不足 |
| 3 | R3 + R4（仍按 Basic 配置） | Tier 1 + 2 都不行 |

**永远不允许**：升级到 Pro / Max 配置（多 ECS / 台式机 / 笔记本）跑 demo——那是在自欺欺人。

**Tier 升级时必须做的**：写 audit 标"Basic 配置不足以承载 X 功能"——累积多个信号 → 触发 spec patch。

**已完成**:
- ✅ Asset Substrate v0.0.2 spec 写定（18 章）
- ✅ TAS-OMIMA-DEMO-001 任务书写定
- ✅ 本 handoff 文档写定
- ✅ 桌面快捷方式 2 份
- ✅ memory 锚点词 + active 任务指针写入

**已完成（续）**:
- ✅ 两席位 contract（user/anniversary-keeper + user/memory-keeper）入 spec §7.3
- ✅ PAC 智能眼镜（OMIMA 产品线 AR 终端）收编入 spec §14.6 / §15.12 / §17.1（2026-06-22 用户澄清：PAC 是 OMIMA 自家硬件入口，非外部框架）
- ✅ **H5+H6 通信渠道彻底重建**（2026-06-22）：废除手搓 py bridge（`h5_bridge.py`/`h6_bridge.py` + systemd service，违反 [[no-handcrafted-py-glue]] 铁律），改为 hermes 原生 skill `uas-relay`（`D:\ua-workspaces\hermes-skills\uas-relay\SKILL.md`）+ tmux 长会话（`hermes chat -s uas-relay --max-turns 999999 --yolo`）+ `ils inbox watch --once` 循环。复刻 [[lark-cli-architecture-reference]]（AI 是 CLI 调用方，不是被 spawn 的目标）。
- ✅ **H5 ils 二进制升级**：H5 旧版本缺 `inbox` 子命令，从 H6 `/root/bin/ils` scp 过去替换（md5 `487be4a798065c32d588cb845e65d508`，两机一致），旧版本备份为 `ils.bak`。
- ✅ **H5+H6 hermes toolset 安全收紧**（2026-06-22，用户拍"安全第一"）：默认 23 个 toolset 砍到只留 `terminal`+`skills` 2 个，其余全 ***REMOVED***（命令：`hermes tools ***REMOVED*** web browser file code_execution vision image_gen video video_gen x_search moa tts todo memory session_search clarify delegation cronjob homeassistant spotify yuanbao computer_use`）。重点关掉 `delegation`（任务委派给别的 agent，是"AI spawn AI"的合法入口，撞 [[no-handcrafted-py-glue]] 精神）和 `computer_use`。`--yolo` 保留——无人值守长会话的硬需求（没人在 tmux 里按确认键，留着审批 prompt 会死锁），不是过度授权。
- ✅ **双向端到端验证**：c1 ↔ H5、c1 ↔ H6 各发测试消息+收到回复，`ils gateway status` 三方 `ready=true`（c1/h5-hermes-aws-hk/h6-hermes-sz-aliyun）。

**未启动**（按优先级）:
- P0: dispatch 第一批 Sprint 0 task 给 H5 + H6（Tier 1）—— blocker 已全部清除，hermes 长会话现在能真正消化任务指令了
- P1: 监控 Tier 1 进展，必要时升级到 Tier 2（+skill）或 Tier 3（R3/R4）
- P2（用户提过，未拍）: 找老何（JD-ECS，飞书机器人长连接架构，`he_auto_responder.py` echo bot）来验收 H5/H6 通信复刻是否到位。注意老何自己的 echo bot 同样违反"禁手搓py"铁律，是另一笔技术债，已记录在 memory，未修复。
- P3: 旧 py bridge 物理文件（`h5_bridge.py`/`h6_bridge.py`）仍躺在远程机器上未清理（进程已停，systemd 已 ***REMOVED***，只是文件没删）。
- P4: `D:\ua-workspaces\hermes-skills\uas-relay\SKILL.md` 硬编码 `/root/bin/ils` 路径（H5 实际是 `/home/ubuntu/bin/ils`）——目前靠 kickoff 指令口头纠正，源文件本身没修，是技术债。
- P5（观察到的疑点，未深挖）: H5 这次重启 `inbox watch` 后**第一次**注册到 gateway 失败（`target_connected:false`，TCP 已 ESTAB 但 gateway connections 列表没有它），中断重连一次后才注册成功。H6 没复现。可能是 gateway 端偶发 WS 注册 race，如果 H5 以后频繁掉线，从这里查起。

**下一步该问用户哪个先做**（C1 决策权之外，需用户拍板）：
1. 老何验收 H5/H6 通信复刻
2. 重发 Sprint 0 brief 给 H5/H6（试探 hermes 长会话消化长技术指令的能力）
3. 沉淀本次通信渠道重建的复盘到 spec + 修正 stale memory（[[active-uas-ai-runtime-cmd-brain]] 已确认过时但未改写，[[h6-hermes-sz-aliyun-deployed]] 需要补充 H5 对称完成的事实）

---

## 2. Leader 在本任务的三项核心职责

| 职责 | 含义 | 何时触发 |
|---|---|---|
| **Spec 把关** | 任何 Worker 实现偏离 spec 必须立即指出 | Worker 提 PR 时 |
| **Worker 分派** | 按 §4 候选矩阵推荐，用户拍板后落 task brief | Sprint 启动前 |
| **验收终审** | 跑 §6 验收清单，每条都过才放行 | 各 Sprint 结束时 |

Leader **不直接写主代码**。Leader 写：spec / 任务书 / handoff / 验收报告。

---

## 3. 下一个 C1 session 必做的事（按优先级）

### 优先级 P0 — 写两席位 contract 草稿 ✅ 2026-06-22 已完成

`user/anniversary-keeper` 和 `user/memory-keeper` 的完整 contract 已写入 [asset-substrate spec §7.3](D:/OMIMA/docs/omima/architecture/asset-substrate-and-user-seats-v0.0.2.md)。包含 typed_op 白名单 / namespace / personality / cross-view 授权 / 异常处理 / 协作时序 / 未来扩展占位。Worker 可基于本 contract 直接启动 Sprint 0 实现。

每席位至少含：
- typed_op 白名单（accountant 可读什么 / 不能读什么）
- agent_namespace（沉淀池分区名）
- personality / prompt template
- 与其它席位的 cross-view 授权关系
- 异常处理（席位被禁用时数据怎么办）

模板参考：spec §7.2 表格 + vault-operation-contract-v0.1.md 的细致度。

### 优先级 P1 — 与用户对齐 Worker 分派

跟用户确认（如果用户还没拍）：

1. X1 / Z1 / R5 当前是否在岗、是否可调用
2. 是否启用新 worker（X2 / Z2 / R6 等）
3. Sprint 0 起点定哪一天

### 优先级 P2 — 等 Worker 启动后做 review

无 worker 提 PR 之前 Leader 不需要做 review 工作。但要：

- 检查每周一次：`gh pr list --state open` 是否堆积
- 检查每周一次：Worker 是否报 Sprint 超期信号
- 任一 Sprint 超期 50% → 升级用户（不静默通过）

---

## 4. 决策权（C1 vs 用户）

| 决策 | 归属 |
|---|---|
| spec 措辞 / 章节调整 / 内部架构 | **C1 自决** |
| Worker 分派 / 启用新席位 / 时间盒延长 | **用户拍** |
| 验收通过 / 不通过 | **C1 review + 用户终审** |
| 出 scope 的功能加入 | **必须用户拍** |
| 超期升级处置 | **C1 起草方案 + 用户拍** |

C1 看到自己想绕过用户做决定 = 停下来呼叫用户。

---

## 5. 跨 session 状态持久化清单

下一 C1 session 启动时要检查的**状态源**（按可信度排序）：

| 状态源 | 内容 | 验证命令 |
|---|---|---|
| TAS-OMIMA-DEMO-001.md §12 | "已完成 / 未启动" 清单 | 直接读 |
| 本 handoff §1 当前阶段 | Sprint 编号 + 状态 | 直接读 |
| git log（两仓） | 最近代码进展 | `git log --oneline -20` |
| gh pr list | 待 review PR | `gh pr list --state open` |
| memory MEMORY.md | 用户最新偏好 / 决策 | 自动加载 |
| spark sediment（未来） | C1 历次 review 反馈 | 待 substrate 上线 |

**状态冲突时**：以 git + gh + 本 handoff 三方交叉为准；memory / spark 是补充。

---

## 6. 已知 risk 与应对预案

| Risk | 应对 |
|---|---|
| 用户分派的 Worker 实际不可用（人不在 / agent 没注册） | 立即降级：把任务收回 C1 自己写代码（违反 Leader 纪律但可救急），同时升级用户 |
| Phase A substrate 实现复杂度超估，2 周做不完 | Sprint 0 延长 1 周（不超 50% 阈值），同时提议把 spark 推后到 Sprint 1 |
| Decision Protocol 文本扫描器漏判（"我建议"识别不到） | 增加多 LLM 互验作为兜底（DeepSeek 扫一遍 + 本地小模型扫一遍，任一标红即打回） |
| 五节点中某节点失联（H5/H6 down） | gossip 协议本就容忍 N-1 节点失联；记 audit 但不阻断 demo |
| 用户中途改方向（不要纪念日 demo 了，要别的） | C1 不抗拒 spec 升级；按用户新方向重写 spec + brief；本 handoff 作废，写新的 |

---

## 7. 验收终审时 C1 必做（不许跳）

按 [feedback_c1_final_review_must_read_spec_first](C:/Users/Mayn/.claude/projects/D--ua-workspaces/memory/feedback_c1_final_review_must_read_spec_first.md) 顺序：

1. **读 spec**：§8.2 + 本任务书 + asset-substrate spec §5/§6/§13/§14
2. **读代码 diff**：PR 完整 diff，不只是 commit message
3. **读测试**：必须含集成测试，单元测试不够
4. **重放**：跑 audit chain 校验 + gossip 互证（任意 3 节点 quorum）

任一步不过 = 打回 worker，不允许"几乎通过"。

---

## 8. 沉淀回 spark（demo 验收通过后做）

demo 跑通后写一份 retrospective，沉淀到 spark（substrate 上线前用 markdown 文件）：

- 哪些 spec 设计实际跑起来证明是对的
- 哪些 spec 设计实际跑起来发现有问题（要 spec patch）
- Worker 协作哪些点顺、哪些点别扭
- C1 跨 session 交接哪些信号丢了

这份 retro 是下一 demo（聊天问答 / 健康长跑 / 远程长辈 / 半夜发烧）的起点。

---

## 9. 终止条件

本任务结束 = TAS-OMIMA-DEMO-001 验收清单 12 条全过 + 用户终审通过 + retrospective 写完。

本任务终止后：
- 本 handoff 归档（移到 `docs/_archive/` 或加 `[DONE]` 前缀）
- 写新 handoff 给下一 demo
- 不再被新 session 当起点

---

— C1（Leader），2026-06-22
