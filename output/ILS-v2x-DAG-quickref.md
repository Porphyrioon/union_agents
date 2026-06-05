# ILS v2.x 落地任务 DAG（简明版）

## 依赖图

```
Phase A (v2.0)          Phase B (v2.1)          Phase C (v2.2)          Phase D (v2.4)
─────────────           ─────────────           ─────────────           ─────────────

A1: Gate Schema ──────→ B1: Ownership Reg ────→ C1: Gate3 Trigger ───→ D1: Full Hooks
     (TCC)                    (老何)                   (TCC)                   (TCC)

A2: Evidence Taxo ─────→ B2: Role Authority ───→ C2: ASR Detection ──→ D2: 沙箱测试
     (TCC)                    (老何)                   (TCC)                   (TCC)

A3: Case Mem Lock ─────→ B3: Hooks v2.1 ──────→ C3: Hooks v2.2
     (老何)                    (TCC)                   (TCC)
```

## 并行规则

- Phase A: A1/A2/A3 可并行
- Phase B: B1/B2 可并行，B3 依赖 A 完成
- Phase C: C1/C2 可并行，C3 依赖 B 完成
- Phase D: D1/D2 可并行，依赖 C 完成

## 负责人速查

| 工作包 | 负责人 | 预计天数 |
|--------|--------|---------|
| A1 Gate Schema | TCC | 2 |
| A2 Evidence Taxonomy | TCC | 2 |
| A3 Case Memory Lock | 老何 | 2 |
| B1 Ownership Registry | 老何 | 2 |
| B2 Role Assignment Authority | 老何 | 2 |
| B3 Runtime Hooks v2.1 | TCC | 2 |
| C1 Gate 3 Trigger 扩展 | TCC | 2 |
| C2 ASR Noise Detection | TCC | 1 |
| C3 Runtime Hooks v2.2 | TCC | 2 |
| D1 Runtime Hooks v2.4 | TCC | 3 |
| D2 沙箱测试 | TCC | 2 |

## 关键里程碑

- v2.0 Foundation: Week 1 Day 3
- v2.1 Ownership & Logging: Week 2 Day 5
- v2.2 Gate Logic & Blocking: Week 3 Day 5
- v2.4 Full Runtime: Week 4 Day 5
