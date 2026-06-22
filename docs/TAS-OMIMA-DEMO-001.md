# 任务书 TAS-OMIMA-DEMO-001：v0.0.2 纪念日 Loop 首发 Demo

```
发起时间: 2026-06-22
任务编号: TAS-OMIMA-DEMO-001
发起方:   用户（OMIMA 产品负责人）
Leader:   C1（Claude Code，唯一 Leader，跨 session 继承）
Worker:   Tier 1: H5 + H6 raw hermes（默认起点）
          Tier 2: H5 + H6 + skill 加装（Tier 1 不够时）
          Tier 3: R3 + R4（仍 Basic 配置）
          策略：演练 Basic 标配可行性；永不升级到 Pro/Max（见 memory basic-config-dogfood-principle）
验收方:   用户 + C1 联合
时间盒:   4 周（Sprint 0 + 1 + 2）
状态:     Sprint 0 Day 1（2026-06-22 启动）；Sprint 0 终点 2026-07-05
```

**Anchor**：[Asset Substrate v0.0.2 Spec §8.2](D:/OMIMA/docs/omima/architecture/asset-substrate-and-user-seats-v0.0.2.md)（本 brief 是 §8.2 的可执行展开版）

---

## 0.1 2026-06-22 dispatch status patch

- 用户已明确选择由 H5/H6 先接 Sprint 0 Tier 1，不再等待新的 worker 分派拍板
- X1 已向 H5/H6 发出第一轮 brief
- 当前等待两边回：repo path、branch/worktree、first PR slice、blockers、ETA
- 本文 Sprint 0 的责任划分以第 4 节 `Tier 1` 分工为准：H5 主做 substrate + Asset/Memory/Spark/Seat，H6 主做 Life-Memory + Orchestrator

---

## 一、任务定位

v0.0.2 整套架构的**端到端最小完整闭环**验证。一次跑通这一个 demo，等于一次性验证：

1. Orchestrator 现役状态（跨节点 dispatch）
2. 五节点通讯（C1 + X1 + Z1 + H5 + H6 全互通的实战检验）
3. ILS 四边界（安全 / 隐私 / 决策权 / 资源，§5.4）
4. 三 view substrate 雏形（vault + spark + life-memory）
5. user/\* 席位真实落地（首个 user/\* 席位 + 两席位协作）
6. 定时型 loop pattern（§5.3 新增六种 pattern 之一）
7. Decision Protocol（§13.3 草案，文本扫描 + evidence_pointers + 不替决策）

**为什么挑这个**：纪念日提醒不涉及人命 / 财务 / 医疗，**零风险冷启动**；同时是 §15.8「超人爸爸」叙事第 8 条，跑通即对外 demo 视频素材。

---

## 二、任务边界

### 在 scope 内

- Phase A substrate 骨架的**最小可用子集**（仅够支撑本 demo，不追求完整）
  - envelope encryption + audit chain + 元数据 PG
  - 向量层、replication 协议、隐私按钮 UI 全部不要求
- Asset Protocol：`vault.read` 一个 op
- Memory Protocol：`memory.set` / `memory.get` 两个 op
- Life-Memory Protocol：`memory_node` + `memory_tag` 表 + 简单 SQL 查询
- Spark Protocol：`spark.recall` 一个 op
- Decision Protocol：能接 LLM + 文本扫描器拒"我建议/你应该"等措辞
- Seat Protocol：能声明 `user/anniversary-keeper` + `user/memory-keeper` 两席位 + typed op 白名单
- 定时型 loop pattern 调度器：接 Orchestrator，cron 表达式即可
- 端到端时序见 §6

### 在 scope 外

- 自动订花 / 自动订餐 / 自动联系餐厅（决策权边界禁止；只递依据，用户自己点）
- 妻子 / 家庭成员的"反向通知"（隐私边界禁止；只通知发起方）
- 多个纪念日的批量处理（demo 阶段单纪念日即可）
- OB 看板 UI 美化（功能跑通即可，UI 留 Phase D）
- 真实 cron 多 timezone 支持（demo 阶段单时区即可）
- 任何 v0.0.2 Phase A 完整版功能（向量层 / replication / 隐私按钮）

### 越界即停

任何 worker 看到自己想加 scope 外的功能 = **停下来呼叫 C1**。这是 ILS 决策权边界在工程纪律上的体现。

---

## 三、依赖关系

```
                  Phase A 最小子集
                 ┌─────────────────┐
                 │ - encryption    │
                 │ - audit chain   │
                 │ - PG meta layer │
                 └────────┬────────┘
                          │
        ┌─────────────────┼─────────────────┐
        ▼                 ▼                 ▼
  Asset Protocol    Memory Protocol   Life-Memory Protocol
  (vault.read)      (set/get)         (node + tag + SQL)
        │                 │                 │
        └─────────────────┼─────────────────┘
                          ▼
                Spark Protocol (recall)
                          │
                          ▼
              Decision Protocol（含文本扫描）
                          │
                          ▼
              Seat Protocol（两席位 contract）
                          │
                          ▼
          定时型 loop pattern 调度器 ← Orchestrator
                          │
                          ▼
              端到端纪念日 demo 链路
                          │
                          ▼
                  验收清单逐条 pass
```

**关键**：Phase A 不需要全部完成。本任务书显式定义"最小可用版本"，避免 Phase A 团队过度交付。

---

## 四、Worker 分派（2026-06-22 用户最终拍）

### 4.1 策略意图

**演练 Basic 标配可行性**：demo 必须在 2 无影云 + 1 本地下跑通。用最受限的节点跑通，才证明产品对普通用户可达。详见 memory [[basic-config-dogfood-principle]]。

### 4.2 3 层 escalation

| Tier | Worker 形态 | 触发条件 | 节点位置 |
|---|---|---|---|
| **Tier 1** | H5 + H6 raw hermes 直接调 DeepSeek | 默认起点 | AWS-HK + Aliyun-SZ |
| **Tier 2** | H5 + H6 hermes + skill 插件加装 | Tier 1 框架能力不足 | 同上 |
| **Tier 3** | R3 + R4（仍 Basic 配置） | Tier 1+2 都不行 | 待用户告知 R3/R4 部署位置 |

### 4.3 全模块 Tier 1 起步分派

| 模块 | Tier 1 Worker | 备份 |
|---|---|---|
| substrate 骨架（encryption + audit + PG） | H5 hermes（DeepSeek 完成 Go 代码） | H6 hermes / Tier 3 R3 |
| Asset / Memory / Spark / Seat Protocol | H5 hermes | H6 hermes / Tier 3 R3 |
| Life-Memory Protocol（SQL，无向量） | H6 hermes（地理近，PG 操作更顺） | H5 hermes / Tier 3 R4 |
| Decision Protocol + 文本扫描器 | H5 hermes（与 LLM 同节点，prompt 调优快） | H6 hermes |
| 定时型 loop 调度器（Orchestrator 扩展） | H6 hermes（Orchestrator 在 JD-ECS，H6 网络近） | H5 hermes |
| 验收脚本 + audit 重放 | C1（Leader 本地） | — |

### 4.4 升级规则

Tier N → Tier N+1 升级时：
1. C1 必须先 audit 标"Tier N 在 X 任务上失败原因 = ..."
2. 累积 3 个以上"失败原因相同"信号 → 触发 spec patch（要么简化任务，要么重审 Basic 标配规格）
3. 永远不允许跨级升到 Pro / Max 配置

---

## 五、Sprint 计划（4 周时间盒）

### Sprint 0（第 1-2 周）— 依赖项最小可用版本就位

| Worker | 任务 | 验收信号 |
|---|---|---|
| X1 | 在 `D:/OMIMA/packages/asset-substrate/` 新建 Go 包，实现 encryption + audit chain + PG meta（最小） | 单元测试 100% pass |
| X1 | 实现 Asset Protocol + Memory Protocol + Spark Protocol + Seat Protocol（最小 op 子集） | 跨 protocol 集成测试 pass |
| Z1 | 实现 Life-Memory Protocol（node + tag + SQL 查询） | 能塞入 10 条 fixture + 按 tag 查回 |
| Z1 | Orchestrator 加定时型 loop 调度器（cron 表达式 → task:dispatch） | cron 触发 task 落 audit |
| X1 + R5 | Decision Protocol：LLM 调用 + 文本扫描器 + evidence_pointers 装配 | 测试扫描器能识别 10 种指令性措辞 |
| C1 | 锁定两席位 contract（user/anniversary-keeper + user/memory-keeper），写入 spec | spec 更新 + 用户审 |

**Sprint 0 验收（C1 review）**：所有 worker 提交各自 PR；C1 用 §六 验收清单对照（按 spec §10 兼容性 checklist）。

### Sprint 1（第 3 周）— 端到端链路打通

| Worker | 任务 | 验收信号 |
|---|---|---|
| X1 | user/anniversary-keeper agent 实现：消费 vault.read + spark.recall + life-memory.query + 协作请求 user/memory-keeper | 跨两席位单次完整调用链 |
| X1 | user/memory-keeper agent 实现：响应协作请求，返回相关 life-memory 节点子图 | 单元测试 + 集成测试 |
| Z1 | 端到端串联：Orchestrator cron → user/anniversary-keeper → user/memory-keeper → Decision Protocol → OB inbox | 跨 5 节点任意 3 节点 quorum 可重放 audit |
| C1 | 审议输出文本是否过 ILS 决策权边界 | 文本扫描 0 处指令性措辞 |

**Sprint 1 验收**：fixture 数据塞入 + cron 设置成"T-1 分钟"（不等 7 天），跑通完整链路。

### Sprint 2（第 4 周）— 验收清单 + Demo 视频

| Worker | 任务 | 验收信号 |
|---|---|---|
| C1 | 跑 §六 12 条验收清单 | 全过 |
| C1 | 录制 30 秒 demo 视频（terminal + OB inbox 截屏） | 视频可作为对外营销素材 |
| C1 | 写验收报告 + handoff 给下一 demo | report + handoff doc 进 docs/ |
| 用户 | 终审 + 拍下一 demo（聊天问答 / 健康长跑 / 远程长辈 / 半夜发烧 候选） | 用户决策 |

---

## 六、验收清单（12 条，必须全过）

- [ ] T-7 天 09:00 准时触发，时差 < 60 秒
- [ ] Orchestrator 派发 audit 可追溯（含 task_id / 节点路径 / 时间戳）
- [ ] vault.read 走 Asset Protocol（不是直接读文件）
- [ ] life-memory 查询命中至少 1 条关联节点（通过 Tag，**不是向量召回**）
- [ ] 两席位协作经 OB 完成，**不绕过通讯铁律**
- [ ] LLM operator 调用记录成本（验证资源边界 hook 可见）
- [ ] 输出文本经 ILS 决策权边界扫描，**0 处**指令性措辞
- [ ] 输出文本包含 `evidence_pointers` 字段，至少 3 个引用源（vault / life-memory / spark 各一）
- [ ] OB 看板能展示完整决策依据 + 引用源可点击溯源
- [ ] 用户反馈写回 spark feedback 表（routing 闭环验证）
- [ ] 全程 audit chain 完整，hash 链可校验
- [ ] 在 5 节点中任选 3 节点 quorum 可重放 audit（gossip 互证验证）

**部分 pass = 不通过**。任一条挂掉重做该 Sprint。

---

## 七、端到端时序

```
T-7天 09:00      Orchestrator 定时型 loop 调度器触发 cron
                 ↓
                 派发 task:dispatch 给 user/anniversary-keeper
                 ↓
                 user/anniversary-keeper.start()
                   │
                   ├─ vault.read(asset_type="anniversary")
                   │   → 取出"结婚纪念日 = MM-DD"
                   │
                   ├─ life-memory.query(tag="结婚纪念日")
                   │   → 取去年怎么过的 / 哪家餐厅 / 花费 / 妈妈反应
                   │
                   ├─ spark.recall(pattern="纪念日方案")
                   │   → 取历史类似决策模式
                   │
                   └─ OB.send_to(user/memory-keeper, "查最近 2 周妈妈情绪 / 健康 / 偏好变化")
                       ↓
                       user/memory-keeper 响应
                       ├─ life-memory.query(tag="妈妈" & time_window="2w")
                       └─ 返回子图给 anniversary-keeper
                 ↓
                 Decision Protocol 装配:
                   variables = { intent: "纪念日提醒", days_ahead: 7 }
                   constants = { vault事实 + life-memory子图 + spark模式 }
                 ↓
                 LLM operator (DeepSeek via H6 hermes) 生成"决策依据"文本
                 ↓
                 ILS 决策权边界扫描（拒"我建议/你应该/最好选X"等措辞）
                 ↓
                 出境检查官（虽然内部，仍跑一遍验证组件）
                 ↓
                 OB inbox 推送给用户
                 ↓
                 用户回应（保留/调整/忽略）
                 ↓
                 spark.feedback(decision_id, outcome)
                 ↓
                 audit chain 写入终态
```

---

## 八、超期纪律

任一 Sprint 超期 50%（即超过 1 周）：

1. 停下，不允许"再赶赶"
2. Worker 写状态报告
3. C1 review 并升级给用户拍下一步

这是 spec §5.2 Loop 终止条件（max_retries）和 §5.4 决策权边界（不静默通过）在元层面的应用。**Leader 也受 Loop 终止条件约束**。

---

## 九、C1 review 时的对照清单

C1 给 PR 终审时按以下顺序（[feedback_c1_final_review_must_read_spec_first](C:/Users/Mayn/.claude/projects/D--ua-workspaces/memory/feedback_c1_final_review_must_read_spec_first.md)）：

1. spec（§8.2 + 本任务书 + asset-substrate spec §5/§6/§13/§14）
2. 代码 diff（PR 内容）
3. 测试（必须含集成测试，不只是单元）
4. 重放（gossip 互证 + audit chain 校验）

任一步不过 = 打回 worker。

---

## 十、Phase A 不在本任务书追求的部分（X1 不要顺手做）

- 向量层（life-memory 用 Tag + SQL，不引 pgvector）
- multi-ECS replication 协议（demo 单节点跑即可）
- 隐私按钮 UI（spec §9 拍单条+席位+全清，但 demo 不实现）
- vault 加密的硬件密钥（用主密码即可）
- Decision Protocol 完整版（demo 只需 LLM 调用 + 文本扫描，不需要 trade_offs 多维评分）
- 其他 user/\* 席位（只做 anniversary-keeper + memory-keeper，accountant / stylist / health-coach 全部留下一 demo）

---

## 十一、跑通后的下一步候选（用户拍）

按风险递增排序：

1. **聊天历史问答**（即时型 loop）：你昨天问妈妈喜欢吃什么，今天再问 OMIMA → 即时召回
2. **健康长跑监控**（永续型 + 反应型 loop）：手环数据接入 + 心率异常预警
3. **远程长辈守护**（永续型 + 反应型 loop，跨设备）：WiFi 信号分析爷爷奶奶在家活动
4. **半夜发烧应急响应**（反应型 + 协作型 loop，高风险）：跨 user/health-coach + user/accountant 准备药 / 就诊 / 出行 / 支付方案

**Demo 即营销，营销即架构验证。** 每个 demo 跑通即对外素材。

---

## 十二、立即可做的 Sprint 0 第一动作（不等用户分派也能启动）

C1 在本 session 内即可独立完成：

- [x] 写本任务书（TAS-OMIMA-DEMO-001.md）
- [x] 写 Leader 交接文档（handoff-c1-leader-demo-001.md）
- [x] 桌面落 2 个快捷方式
- [x] 起草两席位 contract 草稿（user/anniversary-keeper + user/memory-keeper）入 spec §7.3

等用户分派 Worker 后才能启动：

- [ ] Phase A 最小子集 PR（X1）
- [ ] Orchestrator 定时调度器扩展 PR（Z1）
- [ ] Life-Memory Protocol 实现 PR（Z1）
- [ ] Decision Protocol 实现 PR（X1 + R5）

---

— C1（Leader），2026-06-22
