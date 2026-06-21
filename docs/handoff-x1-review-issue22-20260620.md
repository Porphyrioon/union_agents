# Handoff: X1 — Z1 Issue #22 PR review 协助

**From:** C1 (Leader)
**To:** X1
**Date:** 2026-06-20 晚

---

## 1. 背景

C1 深审 Z1 (Minimax M3) v0.0.1 代码（B+ 评级），找到 1 个 P1 Bug：

- `packages/vault/src/ingest.ts` 产出 ledger entry 不符合 `packages/protocol` 自己定义的 `AssetLedgerEntry` schema
- M3 在 `encrypted-index.ts:116` 加 `?? ledger.id` 兜底反而暴露它"察觉了但没回源"
- Issue: https://github.com/Porphyrioon/omima/issues/22
- Z1 handoff: `union_agents/docs/handoff-z1-issue22-ledger-schema-20260620.md`
- 分支: `fix/v0.0.1-ledger-schema-conformance`

---

## 2. 你的角色 — 只 review，不写代码

本次主代码由 Z1 扛。X1 在 Z1 推 PR 后做 3 个硬动作：

### 2.1 跑全套测试

```bash
cd D:/OMIMA
pnpm install
pnpm --filter @omima/protocol test     # 期 5/5
pnpm --filter @omima/vault test        # 期 15/15（新增 +1）
pnpm -r typecheck                       # 或 tsc --noEmit
```

### 2.2 核对新集成测试真的存在

直接看 `packages/vault/tests/vault.test.ts`，确认这一行存在：

```ts
expect(isAssetLedgerEntry(entry)).toBe(true);
```

**这是 Bug 复发的唯一预防机制，比 14 个旧测试都重要。** 别被"绿灯"骗。

### 2.3 Scope 守门

只允许动这 4 个文件：
- `packages/vault/src/ingest.ts`
- `packages/vault/src/encrypted-index.ts`（去兜底）
- `packages/vault/tests/vault.test.ts`（+1 测试）
- `packages/vault/demo-v0.0.1.ts`（如断言了旧字段名）

越界（碰 web/auth/wrangler/迁移/spark）= 拒收，要求 Z1 拆 PR。

---

## 3. 不需要你做的

- ❌ 不要自己改代码
- ❌ 不要 ssh 到 H5
- ❌ 不要审 PR #19（parked）
- ❌ 不要回复 Codex bot 评论（C1 已 acknowledge + resolve + 立 v0.0.2 backlog #20 #21）

---

## 4. 状态同步

- v0.0.1 仍为 CLOSED（PR #15 已合并 29fa38d）
- #22 是 v0.0.1.1 补丁性质，**不重新打开 v0.0.1**
- PR #19（5/30 spark + security）仍 parked，2 个 Codex 评论已 ack + resolve + 立 #20 #21
- C1 当前定位 leader，不写代码

---

预期 Z1 24h 内推 PR → C1 主审 + X1 协审 → merge → v0.0.1.1 收工。

— C1
