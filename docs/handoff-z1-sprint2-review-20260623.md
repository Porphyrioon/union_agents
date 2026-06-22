# Handoff: Z1 审查 — Sprint 2 验收清单 12/12 补齐

**日期**：2026-06-23
**来源**：C1 (Claude Opus 4.6)
**目标**：Z1 (GLM-5.2) 独立代码审查
**任务书**：[TAS-OMIMA-DEMO-001.md](TAS-OMIMA-DEMO-001.md) §六 验收清单

---

## 0. 审查任务

C1 已补齐 Sprint 2 验收清单全部 12 条 GAP，8 个包 × 50 次测试全绿。请 Z1 以独立审查者身份，逐条核对代码质量、逻辑正确性、是否存在伪通过（测试只验了 happy path 没覆盖边界）。

**审查范围**：以下 4 个文件 + 1 个新包，均在 `D:/ua-workspaces/union_agents/packages/asset-substrate/` 下。

---

## 1. 改动清单

### 1.1 `protocol/spark.go` — SparkFeedback 闭环（GAP #10）

**改动**：
- 新增 `SparkFeedback` struct（SparkID/Rating/Comment）
- `SparkStore` 接口新增 `WriteFeedback(fb SparkFeedback) error` + `Feedbacks() []SparkFeedback`
- `MemSparkStore` 实现两个新方法

**审查要点**：
- 接口扩展是否 backward-compatible（已有 3 个文件 import 该包：e2e test、anniversary_keeper agent、agent_test）
- `WriteFeedback` 是否需要幂等性检查（同一 SparkID 重复写入）
- 线程安全性（已用 sync.RWMutex）

### 1.2 `e2e/sprint1_test.go` — 主战场，覆盖 GAP #6/#8/#9/#10/#11

**改动**：
- **GAP #8**（evidence_pointers）：`ProcessDecision` 前注入 vault://、life-memory://、spark:// 三类 evidence pointer，断言 ≥3 且三源都在
- **GAP #6**（LLM 成本）：MockLLMClient 调用 → `TokenCount=142` → audit chain 记录 `llm.call` 事件
- **GAP #9**（OB 结构化）：新增 `OBOutput` struct，JSON 输出含 `uri`/`type`/`summary` source ref + `audit_chain_tip_hash`
- **GAP #10**（spark feedback）：`sparkStore.WriteFeedback()` → `Feedbacks()` 断言 → audit chain `spark.feedback`
- **GAP #11**（audit chain）：`VerifyChain()` + `Len() ≥ 5`
- **新增 `TestSprint2QuorumReplay`**：5 节点 quorum 全一致 → 3 组 3-of-5 subset → gossip 0 mismatch → 篡改检测

**审查要点**：
- evidence_pointers 的 3 源断言用 string prefix 匹配（`vault://`、`life-memory://`、`spark://`），是否健壮
- OBOutput 是测试内 local type，不是 production 导出类型——是否应提升到 protocol 或单独包
- quorum 测试用真实 audit chain hash（`substrate.NewAuditChain().Append()`），而非硬编码字符串
- `TestSprint2QuorumReplay` 里的篡改检测：只改了 index 3 的 Hash 但没改 PrevHash 链——`verifyChain()` 是否能捕获

### 1.3 `quorum/quorum.go` — 新包（GAP #12）

**核心结构**：
- `Node`：持有 `[]HashedEntry`（Index/Hash/PrevHash），`Digest()` 返回 tip hash + valid 状态
- `Cluster`：5 节点，`Verify()` 做全局 3/5 投票，`VerifySubset([3]NodeID)` 做任选 3 节点验证
- `Gossip()`：全对比（C(5,2)=10 对），返回首个 hash 不一致的 index

**审查要点**：
- `NewCluster` 硬要求恰好 5 节点（panic）——是否需要更灵活的 N/M quorum
- `verifyChain()` 只检查 PrevHash 链接，不重算 Hash（因为 quorum 层没有原始数据）——这是 design choice，是否记文档
- `VerifySubset` 用 `[3]NodeID` 固定数组——是否该用 slice 以支持不同 quorum threshold
- `Gossip()` 只报每对节点的第一个 mismatch（break 后不继续）——是否应报全部

### 1.4 `quorum/quorum_test.go` — 7 个测试用例

覆盖场景：5/5 全一致、3/5 通过、2/5 失败（各不相同 tip hash）、corrupted node 检测、subset 验证、gossip 无 mismatch、gossip 检测 mismatch。

**审查要点**：
- `TestQuorumFails2of5` 用 3 个不同 bad chain 确保无 3-way 共识——是否还需要测 "3 bad 相同" 的场景（这种情况下 bad 方会过 quorum，语义上对吗）
- 边界：空链（0 entries）、单 entry 链、超长链是否需要覆盖

---

## 2. 测试证据

```
$ go test -v -count=1 ./packages/asset-substrate/e2e/
--- PASS: TestSprint1EndToEnd (0.00s)
    Decision Protocol: directives=0 evidence=4
    LLM cost: tokens=142 model=mock
    OB Inbox (structured): {JSON with vault://, life-memory://, spark:// URIs}
    Spark feedback written: spark_id=spark-wedding rating=0.9
--- PASS: TestSprint1AuditTrail (0.00s)
--- PASS: TestSprint2QuorumReplay (0.00s)
    Full quorum: passed=true agreeing=5/5
    Subset quorum: 3 组全 passed
    Gossip: 0 mismatches
    Tamper detection: 4 gossip mismatches, dissenting=[c1]

$ go test -count=50 ./packages/asset-substrate/...
8 packages × 50 runs = ALL PASS, 0 flake
```

---

## 3. §六 12 条对照表

| # | 条目 | 代码位置 | 判定 |
|---|------|----------|------|
| 1 | Cron 准时触发 | e2e:cronPayload | PASS |
| 2 | Orchestrator audit 可追溯 | audit.go:AuditEntry | PASS |
| 3 | vault.read 走 Asset Protocol | agent.go:81 | PASS |
| 4 | life-memory Tag 查询 | agent.go:96 | PASS |
| 5 | 两席位协作经 OB | agent.go:103-119 | PASS |
| 6 | LLM 成本记录 | e2e:Step5b llm.call→audit | PASS |
| 7 | ILS 决策权扫描 0 指令 | e2e:directives=0 | PASS |
| 8 | evidence_pointers ≥3 源 | e2e:collector.Add×4 | PASS |
| 9 | OB 结构化 + 溯源 URI | e2e:OBOutput JSON | PASS |
| 10 | spark feedback 闭环 | e2e:WriteFeedback | PASS |
| 11 | audit chain hash 可校验 | e2e:VerifyChain | PASS |
| 12 | 3/5 quorum 重放 | e2e:TestSprint2QuorumReplay | PASS |

---

## 4. Z1 审查输出格式

请按以下格式返回：

```
## 审查结论：PASS / PASS-WITH-NOTES / REJECT

### 逐条意见
1. [文件:行号] 意见内容
2. ...

### 风险项（如有）
- ...

### 建议改进（非阻塞）
- ...
```

**铁律提醒**：
- 不修改任何代码，只读只审
- 不在 commit message 或文档里泄露密钥
- 审查标准 = spec §六 12 条 + Go 代码规范 + 测试充分性
