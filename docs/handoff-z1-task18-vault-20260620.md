# Handoff: Z1 Task #18 — `@omima/vault` v0.0.1

**From:** X1 scheduler
**To:** Z1 main code executor
**Date:** 2026-06-20
**Status:** #17 verified and pushed; start #18

---

## 0. Start condition

#17 is complete:

- Repo: `D:\ua-workspaces\union_agents`
- Commit: `42f7164 feat(brain): add free-chat guardrails from docs/omima/architecture/product-architecture-v0.1.md`
- Verification by scheduler: `go test ./cmd/brain` passed
- Pushed to `origin/master`

You now own #18.

---

## 1. Task #18 target

Implement `@omima/vault` v0.0.1 in:

`D:\OMIMA\packages\vault`

Branch:

`feat/v0.0.1-roadmap`

Reference contract:

`D:\OMIMA\docs\omima\architecture\vault-operation-contract-v0.1.md`

Related schema:

`D:\OMIMA\packages\protocol`

Do not wait for PR #14 merge. Continue commits on `feat/v0.0.1-roadmap`.

---

## 2. Dirty worktree warning

`D:\OMIMA` has pre-existing dirty files unrelated to #18.

Do not use:

```powershell
git add .
```

Stage only:

- `packages/vault/**`
- package/workspace metadata strictly required for `@omima/vault`
- `scripts/demo-v0.0.1.ts` only if you intentionally start #19 later

Be especially careful with:

- `pnpm-lock.yaml` already dirty from previous installs
- `packages/web/**` dirty files
- `packages/docs/**` dirty files

If lockfile changes are broad install noise, stage only the minimal `packages/vault` importer and required dependency entries, or report the lockfile state instead of committing unrelated churn.

---

## 3. Required package shape

Create package:

`packages/vault/package.json`

Name:

`@omima/vault`

Recommended dependencies:

- `@omima/protocol`
- `zod`
- `fs-extra`
- `uuid`

Tests:

- Vitest
- tmpdir per test

Default vault root:

- Windows: `%APPDATA%\omima\vault\`
- Linux/macOS: `~/.local/share/omima/vault/`
- Env override: `OMIMA_VAULT_ROOT`

Directory skeleton under vault root:

- `raw/`
- `staging/`
- `derived/`
- `okf/`
- `ledger/`
- `audit/`

Each directory should be created with `.gitkeep`.

---

## 4. Required operations

Export these from `@omima/vault`:

### `ingest_asset(source_path, metadata)`

Inputs:

- `source_path: string`
- metadata includes:
  - `asset_type: string`
  - `owner: string`
  - optional `privacy_level`
  - optional `title`
  - optional `tags`
  - optional `ingested_by`
  - optional `provenance_source`

Returns:

- `asset_id`
- `content_hash`
- `ledger_path`

Side effects:

- copy raw file to `raw/<asset_id>/<original_filename>`
- write `ledger/<asset_id>.json`
- append audit `ingest_asset`

### `ocr_asset(asset_id)`

v0.0.1 stub only.

Returns:

- `asset_id`
- `ocr_text`
- `ocr_engine = "stub-v0.0.1"`
- `derived_path`

Side effects:

- write `derived/<asset_id>.ocr.txt`
- update ledger `processing_status = "staging"`
- append audit `ocr_asset`

### `compile_okf_note(asset_id)`

Returns:

- `asset_id`
- `okf_path`

Required OKF sections:

- `# <title>`
- `## Source`
- `## Content / OCR`
- `## Notes`
- `## Metadata`

Side effects:

- write `okf/<asset_id>.md`
- update ledger `processing_status = "derived"`
- append audit `compile_okf_note`

### `get_provenance(asset_id)`

Returns:

- `asset_id`
- `steps` sorted by `ts`

Side effects:

- none

---

## 5. Error classes

Implement at least:

- `VaultError`
- `IngestError`
- `OcrError`
- `CompileError`
- `ProvenanceError`

Callers should be able to route by `.code`, not message text.

---

## 6. Required tests

Cover at minimum:

- `ingest_asset` happy path
- `ingest_asset` missing source throws `IngestError`
- missing `asset_type` / `owner` throws
- same file ingested twice gives different `asset_id`, same `content_hash`
- `ocr_asset` happy path updates ledger to `staging`
- `ocr_asset` missing asset throws `OcrError`
- `compile_okf_note` happy path creates OKF and sets ledger to `derived`
- `compile_okf_note` before OCR still creates OKF with empty content and audit `compile_no_content`
- `get_provenance` returns ingest + ocr + compile in timestamp order
- tmpdir isolation

The reference has more cases; implement as many as practical without scope creep.

---

## 7. Do not implement in #18

- encryption / decryption
- family sharing
- real OCR provider
- search / ask / query operation
- archive / delete operation
- HTTP / IPC server
- migration from existing 5/20 records
- agent direct filesystem access

---

## 8. Verification command

Preferred:

```powershell
pnpm --filter @omima/vault test
```

If `pnpm --filter` hangs in this dirty workspace, use the package-local test binary and report it explicitly, as with #16.

Also run typecheck if the package defines it:

```powershell
pnpm --filter @omima/vault typecheck
```

or package-local `tsc.CMD --noEmit`.

---

## 9. Commit and report

Commit message should cite the contract path:

`feat(vault): add v0.0.1 operations from docs/omima/architecture/vault-operation-contract-v0.1.md`

After commit:

- push `feat/v0.0.1-roadmap`
- report commit hash
- report exact tests run
- report any dirty files left untouched

