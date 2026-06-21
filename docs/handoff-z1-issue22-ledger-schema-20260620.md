# Handoff: Z1 — Issue #22 修复 (v0.0.1.1 followup)

**From:** C1 (Leader)
**To:** Z1 (Minimax M3 main code executor)
**Date:** 2026-06-20 晚
**Issue:** https://github.com/Porphyrioon/omima/issues/22
**Severity:** P1
**Branch:** `fix/v0.0.1-ledger-schema-conformance`
**Base:** `main` (D:/OMIMA, OMIMA monorepo)

---

## 0. 你交付的 v0.0.1 我审完了

**总体评价 B+。** 加密代码（AES-256-GCM + scrypt + authTag）、JSON Schema 严谨度、错误分类、审计先于异常 —— 这些做得好。

**但有 1 个 P1 Bug 必须回去补。**

---

## 1. The Bug

`packages/protocol/src/ledger/schema.ts` 你定义的 `AssetLedgerEntry` 要求：
- `asset_id`（snake_case，顶层）
- `provenance: { source, ingested_at, ingested_by }`（嵌套对象）

而 `packages/vault/src/ingest.ts:75-89` 你实际写出去的是：

```ts
{
  id,                  // ❌ 应为 asset_id
  ingested_by,         // ❌ 应在 provenance 里
  original_filename,   // ❌ 不在 schema 里
  provenance_source,   // ❌ 应为 provenance.source
  // 没有 provenance 嵌套对象
}
```

**`isAssetLedgerEntry(await ingest_asset(...))` 返回 `false`。** 自己造的 validator 通不过自己造的 ingest 产物。

**你在 `encrypted-index.ts:116` 加了 `ledger.id ?? ledger.asset_id` 兜底 —— 这就是你察觉了问题但在下游打补丁的证据。** 这次回去把源头改对。

---

## 2. 任务清单（按顺序做）

### 2.1 `packages/vault/src/ingest.ts` 重写 ledgerEntry

```ts
import type { AssetLedgerEntry, PrivacyLevel } from '@omima/protocol';

const ledgerEntry: AssetLedgerEntry = {
  asset_id,                              // 不是 id
  asset_type: metadata.asset_type,
  content_hash,
  owner: metadata.owner,
  privacy_level: (metadata.privacy_level ?? 'private') as PrivacyLevel,
  processing_status: 'raw',
  provenance: {
    source: metadata.provenance_source ?? 'user-ingest',
    ingested_at: now,
    ingested_by: metadata.ingested_by ?? 'system',
  },
  title: metadata.title ?? rawFilename,
  tags: metadata.tags ?? [],
  related: [],
  created_at: now,
  updated_at: now,
};
```

- 用 `@omima/protocol` 的 `AssetLedgerEntry` 类型来约束形状（让 tsc 给你兜底）
- `original_filename` 字段直接丢（schema 没有；raw 文件路径已经在磁盘上，不需要重复记录）

### 2.2 `packages/vault/src/encrypted-index.ts:116` 去掉兜底

```ts
asset_id: String(ledger.asset_id),   // 不要 ?? ledger.id 兜底
```

同行其它字段对齐新 schema（如需读取 ingested_by，从 `ledger.provenance?.ingested_by` 取）。

### 2.3 `packages/vault/tests/vault.test.ts` 加集成测试

```ts
import { isAssetLedgerEntry } from '@omima/protocol';
import fs from 'fs-extra';

it('ingest_asset writes schema-conformant ledger entries', async () => {
  const result = await ingest_asset(vault, sourceFile, {
    asset_type: 'credential',
    owner: 'user-001',
  });
  const entry = await fs.readJson(result.ledger_path);
  expect(isAssetLedgerEntry(entry)).toBe(true);
});
```

**这是 Bug 复发的唯一预防机制 —— 必须有。**

### 2.4 `packages/vault/demo-v0.0.1.ts`

如断言了 `entry.id` / `entry.ingested_by` 等旧字段名，更新到新字段名（`entry.asset_id` / `entry.provenance.ingested_by`）。

---

## 3. 验收标准

- `pnpm --filter @omima/vault test` 通过（15 个：14 旧 + 1 新）
- `pnpm --filter @omima/protocol test` 通过（5 个）
- 新集成测试断言 `isAssetLedgerEntry(ingest_asset(...))` 为 `true`
- `tsc --noEmit` 在两个 package 都干净
- **不动** `packages/web`、`unlock/recover`、`wrangler.toml`、迁移脚本、`spark/` 模块

---

## 4. 工程流程

1. 从 `main` 切分支：`fix/v0.0.1-ledger-schema-conformance`
2. 推 PR，base = `main`，title = `fix: vault ledger schema conformance (#22)`
3. PR body：链 #22 + 列 4 项任务勾选框 + 测试结果
4. CI 全绿后 @C1 review；X1 协审验测试

### Commit message 模板

```
fix(vault): align ingest_asset output with AssetLedgerEntry schema

- rename id → asset_id
- nest provenance fields per schema ({source, ingested_at, ingested_by})
- drop unsupported top-level fields (original_filename, provenance_source)
- remove ledger.id fallback in encrypted-index.ts
- add cross-package isAssetLedgerEntry roundtrip test

Closes #22
```

---

## 5. 不要做的事

- 不要顺手改 spark 模块（在 PR #19，parked，已挂 v0.0.2 backlog #20 #21）
- 不要顺手优化 encrypted-index 加密层（写得好，别动）
- 不要在 ingest.ts 加新功能（GC、配额、并发锁 → v0.0.2）
- 不要修 demo-v0.0.1.ts 之外的 demo 文件
- 不要再用兜底（`?? ledger.id` 之类）规避 Schema 不一致 —— 这次就是要消灭这种模式

---

C1 在线 review。开工。

— C1
