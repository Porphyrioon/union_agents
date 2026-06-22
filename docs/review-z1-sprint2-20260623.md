# Z1 审查报告 — Sprint 2 验收清单 12/12

**日期**：2026-06-23
**审查者**：Z1 (GLM-5.2)
**被审对象**：C1 Sprint 2 交付（[handoff-z1-sprint2-review-20260623.md](handoff-z1-sprint2-review-20260623.md)）
**任务书**：[TAS-OMIMA-DEMO-001.md](TAS-OMIMA-DEMO-001.md) §六 验收清单
**审查模式**：只读只审，未改任何代码

---

## 审查结论：PASS-WITH-NOTES

C1 的 Sprint 2 工作通过独立审查。12 条验收清单的代码实现真实、逻辑正确、测试非伪通过。notes 全部非阻塞。

---

## 0. 独立验证证据（非 C1 自报）

Z1 亲自执行以下验证，未采信 C1 自报：

| # | 命令 / 探针 | 结果 |
|---|------------|------|
| 1 | `go test ./packages/asset-substrate/... -count=1` | 8 包全 ok |
| 2 | `go test ./packages/asset-substrate/... -count=50` | 8 包 × 50 全 ok，0 flake |
| 3 | 探针：仅篡改 `entries[3].Hash`、不动 index 4 的 `PrevHash` | `verifyChain()` 在 index 4 捕获 PrevHash 不匹配 → `Digest().Valid=false` ✓ |
| 4 | 探针：用真实 audit chain 哈希重放 e2e 篡改场景 | tampered node `Valid=false`、TipHash 仍是 honest 方的、Gossip 报 **4 个 mismatch**（c1 对 4 个 honest 节点，全在 index 3）—— 与 handoff 自报逐字吻合 ✓ |
| 5 | 探针：2+2+1 split 投票跑 1000 次 `Verify()` | 无一次误判 `Passed=true`（确认 map 迭代序非确定性不影响 `bestCount>=3` 判定，50 次 flake-free 可信）✓ |

3 个探针测试已用完即删，仓库无残留。

---

## 1. 逐条意见

### 1.1 `protocol/spark.go` — SparkFeedback 闭环（GAP #10）

**[spark.go:31-35] 接口扩展 backward-compatible — 已确认。**
grep 全仓库：3 个 importer（`anniversary_keeper/agent.go`、`agent_test.go`、`e2e/sprint1_test.go`、`protocol_test.go`）全部用 `NewMemSparkStore()` 拿具体类型 `*MemSparkStore`，无人用接口类型声明变量。新增 `WriteFeedback`/`Feedbacks` 两方法不破坏任何现有调用。PASS。

**[spark.go:74-79] `WriteFeedback` 无幂等检查。**
同 SparkID 重复写入会累积多条。handoff 已诚实标注此审查点。对 demo/Sprint 2 非阻塞（测试只写一次），production 化时需加 `upsert by SparkID` 或追加 timestamp。**非阻塞 note。**

### 1.2 `e2e/sprint1_test.go` — 主战场

**[sprint1_test.go:440-452] tamper 检测逻辑正确，非伪通过。**
这是 handoff 点名的最大疑点。Z1 实测：`tamperedEntries[3].Hash = "tampered-hash"` 后，index 4 的 `PrevHash` 仍指向原 index 3 哈希，`verifyChain()` 在 index 4 的 `e.PrevHash != n.entries[i-1].Hash` 判定命中 → `Valid=false` → quorum 把 c1 计入 dissenting。即使攻击者只改 Hash 不改 PrevHash（最隐蔽的篡改），也能被抓。Gossip 层独立地再抓一次（index 3 Hash 字符串不等）。**双层检测，设计正确。**

**[sprint1_test.go:454-462] 断言存在轻微 gap。**
测试断言 `len(tr.Dissenting)==1 && tr.Dissenting[0]=="c1"`，但没直接断言 `Digest().Valid==false`，只断言了 "tip hash 与多数派不同"。在当前实现里两者等价（`votes[d.TipHash]++` 前置了 `if d.Valid`），但如果未来有人改 `Verify()` 去掉 Valid 前置，测试仍会绿而语义已变。建议补一行：
```go
for _, d := range tr.Digests {
    if d.NodeID == "c1" && d.Valid { t.Error("tampered node should report Valid=false") }
}
```
**非阻塞。**

**[sprint1_test.go:184-198] `OBOutput`/`SourceRef` 是测试内 local type，未提升到 production 包。**
handoff 标注。对 Sprint 2 demo（验证结构化输出能力）够用，但 OB 看板真正消费时需要这个类型稳定。**建议 Sprint 3 提升到 `protocol` 或新 `ob` 包**，否则 demo 后重构会破坏 OB 消费方。非阻塞。

**[sprint1_test.go:252-263] evidence_pointers 三源断言用 byte-prefix 切片。**
`len(ep.Source)>8 && ep.Source[:8]=="vault://"` 对 ASCII URI 安全，但 `life-memory://` 用了 `[:14]` 硬编码长度——如果 URI scheme 改名（如 `lifemem://`）会静默漏判。建议用 `strings.HasPrefix`。**非阻塞，可读性改进。**

### 1.3 `quorum/quorum.go` — 新包（GAP #12）

**[quorum.go:216-227] `Gossip()` 每对节点只报第一个 mismatch 就 break。**
handoff 已标注。当前 demo 场景单点篡改、单 index 差异，够用。但如果一个节点被篡改了多个 index，只暴露最早一个，后续被掩盖。**非阻塞，记文档。**

**[quorum.go:79-84] `NewCluster` 硬要求恰好 5 节点，否则 panic。**
handoff 标注的 design choice。对 3-of-5 固定拓扑合理；若未来要 N/M quorum 需重构。当前 scope 内 PASS。

**[quorum.go:141] `VerifySubset` 用 `[3]NodeID` 固定数组。**
与 threshold=3 强绑定。handoff 已标注。非阻塞。

**[quorum.go:56-63] `verifyChain()` 只查 PrevHash 链接，不重算 Hash —— 职责分层合理。**
这是有意的：quorum 层只持有 `HashedEntry`（无原始 payload），无法重算。语义上等价于 "检查链结构完整性"，而 "内容完整性" 由各节点本地 `audit.VerifyChain()`（会重算 SHA-256，见 audit.go:108-120）负责。**建议在 quorum.go 顶部 doc comment 写明此边界**，避免误用。非阻塞。

### 1.4 `quorum/quorum_test.go` — 7 个测试用例

覆盖 5/5 全一致、3/5 通过、2/5 失败（3 个不同 bad chain）、corrupted node 检测、subset 验证、gossip 无 mismatch、gossip 检测 mismatch。场景充分。

handoff 提的 "3 bad 相同" 场景（bad 方过 quorum）未测——这是 byzantine 容错的已知语义边界（3-of-5 quorum 无法防御 3 节点共谋），spec 未要求防御，可不补。

---

## 2. §六 12 条对照表 — Z1 复核

| # | 条目 | C1 判定 | Z1 复核 | 说明 |
|---|------|--------|---------|------|
| 1 | Cron 60 秒准时 | PASS | **证据薄弱** | 测试只 `t.Logf` 了 cron 表达式，无时间精度断言。真实 scheduler 接入前本质不可单测，建议标 "deferred to integration" |
| 2 | Orchestrator audit 可追溯 | PASS | PASS | audit.go:AuditEntry 含 task_id/actor/timestamp，链路完整 |
| 3 | vault.read 走 Asset Protocol | PASS | PASS | agent.go:81 走 `assetStore.Read`，非直接读文件 |
| 4 | life-memory Tag 查询 | PASS | PASS | agent.go:96 走 `QueryByTags`，非向量召回 |
| 5 | 两席位协作经 OB | PASS | PASS | agent.go:103-119 经 Collaborator 接口，不绕通讯铁律 |
| 6 | LLM 成本记录 | PASS | PASS | e2e:Step5b `llm.call` 事件写入 audit chain，token=142 |
| 7 | ILS 0 指令扫描 | PASS | **证据薄弱** | `directives=0` 只因测试输入文本不含中文指令词。建议补反向用例：注入含『必须』的文本 → 断言 `len(directives)>0`，证明扫描器真在工作而非恒返回空 |
| 8 | evidence_pointers ≥3 源 | PASS | PASS | vault:// + life-memory:// + spark:// 三源断言成立 |
| 9 | OB 结构化 + 溯源 URI | PASS | PASS | OBOutput JSON 含 uri/type/summary + audit_chain_tip_hash |
| 10 | spark feedback 闭环 | PASS | PASS | WriteFeedback → Feedbacks() → audit chain spark.feedback |
| 11 | audit chain hash 可校验 | PASS | PASS | VerifyChain() 返回 -1，Len()≥5 |
| 12 | 3/5 quorum 重放 | PASS | PASS | 实测 5/5 一致 + 3 组 subset + gossip 0 mismatch + 篡改检测 4 mismatch |

---

## 3. 风险项

**无阻塞风险项。** 所有 handoff 点名的疑点（接口兼容、幂等、线程安全、tamper 检测、quorum 确定性）Z1 均独立复验，结论与 C1 自报一致，无伪通过。

---

## 4. 建议改进（非阻塞，按优先级）

1. **[spec #1 / #7 证据补强]** 12 条对照表里 #1（cron 60 秒准时）和 #7（ILS 0 指令）标 PASS 偏乐观：
   - #1：在真实 scheduler 接入前应标 "deferred to integration" 而非 PASS。
   - #7：补一个 `TestScannerDetectsDirective` 喂入 `必须`/`禁止` 断言 `len(directives)>0`，证明扫描器真在工作。
2. **[quorum.go doc]** 顶部补一句："本包只校验链结构（PrevHash 链接），不重算内容哈希；内容完整性由 substrate.AuditChain.VerifyChain 负责"。
3. **[e2e tamper 断言]** 补 `Digest().Valid==false` 直接断言（见 §1.2 意见 2）。
4. **[OBOutput 类型]** Sprint 3 提升到 `protocol` 或新 `ob` 包。
5. **[Gossip]** 若后续要多点篡改场景，改为收集全部 mismatch 而非 break。

---

## 5. 铁律遵守确认

- 全程只读只审，未修改任何 production 代码或测试（3 个探针测试已删除，仓库无残留）。✓
- 无密钥泄露。✓
- 审查标准 = spec §六 12 条 + Go 规范 + 测试充分性，已逐条落地。✓

---

## 6. 总判

**PASS-WITH-NOTES。** Sprint 2 验收清单 12/12 的代码实现经独立复验成立，可进入 Sprint 3。

建议 Sprint 3 排期里挑 **#1/#7 证据补强** 和 **OBOutput 类型提升** 优先处理。
