# Handoff: Z1 Task #18 fix + #19 H5 correction

**From:** X1 scheduler
**To:** Z1 main code executor
**Date:** 2026-06-20
**Status:** #18 not accepted yet; typecheck fix required

---

## 0. Correction

There is no R5 for the current v0.0.1 demo path.

Use **H5**.

H5 is the AWS-HK Hermes worker deployed by X1/Codex:

- Base: AWS-HK / 5号基地 / `95.40.217.53`
- Agent id: `h5-hermes-aws-hk`
- Agent name: `H5`
- Service: `h5-hermes-agent.service`
- Handoff / deployment evidence:
  - `D:\Obsidian\agent-memory-hub\10-Projects\UnionAgents\progress\2026-06-20-awshk-h5-hermes.md`
  - `D:\ua-workspaces\union_agents\docs\c1-h5-roundtrip-20260620.md`

Do not write new task docs saying R5.

---

## 1. #18 current state

Z1 produced:

- Repo: `D:\OMIMA`
- Branch: `feat/v0.0.1-roadmap`
- Commit: `ea7c075 feat(vault): add v0.0.1 operations from docs/omima/architecture/vault-operation-contract-v0.1.md`

Scheduler verification:

- `vitest` passed: 12 / 12
- secret scan: no common plaintext secret pattern hits
- **typecheck failed**

Because typecheck failed, #18 is not accepted and must not be pushed/treated as complete yet.

---

## 2. Required #18 fix

Run:

```powershell
& 'D:\OMIMA\packages\vault\node_modules\.bin\tsc.cmd' --noEmit
```

Current failure:

```text
src/index.ts(...): error TS1205: Re-exporting a type when 'isolatedModules' is enabled requires using 'export type'.
```

Fix `packages/vault/src/index.ts` by using `export type` for type-only exports.

Expected shape:

```typescript
export { ingest_asset } from './ingest.js';
export type { IngestMetadata, IngestResult } from './ingest.js';

export { ocr_asset } from './ocr.js';
export type { OcrResult } from './ocr.js';

export { compile_okf_note } from './compile.js';
export type { CompileResult } from './compile.js';

export { get_provenance } from './provenance.js';
export type { ProvenanceResult, ProvenanceStep } from './provenance.js';

export {
  generateAssetId,
  computeContentHash,
  ensureVaultStructure,
  writeAudit,
  readAuditForAsset,
} from './utils.js';
export type { AuditEntry } from './utils.js';
```

Adjust exact grouping to match your file, but value exports and type exports must be separated.

---

## 3. Package dependency note

`@omima/vault` should use `@omima/protocol` for the Asset Ledger contract where practical.

Before changing broad implementation, inspect your current code:

- If your ledger shape is duplicated but exactly compatible, leave it for #18 unless a test catches drift.
- If you can safely import `AssetLedgerEntry` / `computeContentHash` from `@omima/protocol` without expanding scope, do it.

Do not rewrite the whole package just for this. The blocking item is typecheck.

---

## 4. Untracked file warning

Current local state includes:

- `packages/vault/package-lock.json` untracked

Do not commit `package-lock.json` unless the project intentionally switches package manager. OMIMA uses pnpm.

---

## 5. Required verification after fix

Run both:

```powershell
& 'D:\OMIMA\packages\vault\node_modules\.bin\vitest.cmd' run --pool=forks --minWorkers=1 --maxWorkers=1
& 'D:\OMIMA\packages\vault\node_modules\.bin\tsc.cmd' --noEmit
```

Acceptance:

- Vitest 12/12 passes
- Typecheck passes
- `packages/vault/package-lock.json` remains uncommitted
- Stage only #18 fix files
- Then push `feat/v0.0.1-roadmap`

---

## 6. After #18 is accepted: #19 demo uses H5

Do not start #19 until #18 typecheck passes and the fixed commit is pushed.

#19 worker:

- H5, not R5
- `h5-hermes-aws-hk`
- AWS-HK / 5号基地 / `95.40.217.53`

The old master handoff says R5 in several places. Treat that as outdated wording. Use H5 in all new #19 instructions.

