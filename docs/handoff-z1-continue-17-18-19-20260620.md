# Handoff: Z1 takes over X1 code lane — OMIMA v0.0.1 #17/#18/#19

**From:** X1 acting as scheduler after C1 quota limit
**To:** Z1, new main code executor
**Date:** 2026-06-20
**Status:** #13 / #12 / #16 done; #17 is next

---

## 0. Your role

Z1 replaces X1 as the main code executor for the OMIMA v0.0.1 code lane.

X1 stops direct implementation and handles coordination / task split only. You continue from the current pushed state, not from C1 live review.

---

## 1. Current pushed state

### UnionAgents repo

Path: `D:\ua-workspaces\union_agents`

Branch: `master`

Current pushed HEAD:

- `77323f8 feat(protocol): add Asset Ledger Go binding from docs/omima/architecture/asset-ledger-reference-v0.1.md`

Completed:

- #13 legacy archive:
  - `D:\UnionAgents` archived to `D:\backups\UnionAgents-legacy-2026-06-20.tar.gz`
  - original moved to `D:\backups\UnionAgents-legacy-2026-06-20-source`
  - deprecated `plugins/hermes-uas/` -> `legacy/hermes-uas-plugin/`
  - deprecated root `brain/` -> `legacy/brain-python/`
- #16 Go binding:
  - `internal/protocol/ledger.go`
  - `internal/protocol/ledger_test.go`
  - `internal/protocol/testdata/schema.json`
  - same fixtures as OMIMA protocol package
  - `go test ./internal/protocol/` passed

### OMIMA repo

Path: `D:\OMIMA`

Branch: `feat/v0.0.1-roadmap`

Current pushed HEAD:

- `4e149af feat(protocol): add Asset Ledger schema from docs/omima/architecture/asset-ledger-reference-v0.1.md`

PR:

- https://github.com/Porphyrioon/omima/pull/14

Completed:

- #12 identity expansion:
  - top-level description / README / CLAUDE.md / AGENTS.md updated
- #16 protocol package:
  - `packages/protocol`
  - `AssetLedgerEntry` TypeScript type
  - draft-2020-12 JSON Schema
  - AJV 2020-12 validator via `isAssetLedgerEntry`
  - `computeContentHash`
  - legacy RecordEnvelope bridge stub
  - 4 fixtures and Vitest tests

Verification already run:

- `D:\OMIMA\packages\protocol\node_modules\.bin\vitest.CMD run --pool=forks --minWorkers=1 --maxWorkers=1`
- `D:\OMIMA\packages\protocol\node_modules\.bin\tsc.CMD --noEmit`
- `go test ./internal/protocol/`

Important local warning:

- `D:\OMIMA` has pre-existing dirty files unrelated to #16.
- Do not bulk `git add .`.
- Stage only files belonging to your task.
- `pnpm-lock.yaml` is dirty locally because install touched unrelated workspace packages; do not commit broad lockfile noise.

---

## 2. Source docs you must read first

In `D:\ua-workspaces\union_agents`:

- `docs/handoff-x1-v0.0.1-master-20260620.md`
- `docs/handoff-x1-unlock-16-17-18-20260620.md`

In `D:\OMIMA`:

- `docs/omima/architecture/README.md`
- `docs/omima/architecture/product-architecture-v0.1.md`
- `docs/omima/architecture/asset-ledger-reference-v0.1.md`
- `docs/omima/architecture/vault-operation-contract-v0.1.md`

Memory rule files:

- `C:\Users\Mayn\.claude\projects\D--ua-workspaces\memory\feedback_agent_autonomy_is_the_point.md`
- `C:\Users\Mayn\.claude\projects\D--ua-workspaces\memory\project_uas_is_omima_multi_agent_layer.md`
- `C:\Users\Mayn\.claude\projects\D--ua-workspaces\memory\project_ob_only_comms_no_third_party_platforms.md`
- `C:\Users\Mayn\.claude\projects\D--ua-workspaces\memory\feedback_use_go_not_python.md`
- `C:\Users\Mayn\.claude\projects\D--ua-workspaces\memory\feedback_no_plaintext_secrets_in_commits_or_docs.md`
- `C:\Users\Mayn\.claude\projects\D--ua-workspaces\memory\project_active_uas_ai_runtime_cmd_brain.md`

---

## 3. Task assignment

### Z1 immediate task: #17 cmd/brain 5-flag guardrails

Repo: `D:\ua-workspaces\union_agents`

Files likely touched:

- `cmd/brain/main.go`
- `cmd/brain/main_test.go`
- possible small helper files under `cmd/brain/` only if the existing style justifies it

Do not touch:

- `legacy/`
- `brain/`
- `plugins/hermes-uas/`
- OMIMA packages

Required flags:

- `--max-turns-per-conv int` default `0`
- `--max-tokens-per-conv int` default `0`
- `--max-wall-time-per-conv duration` default `0`
- `--allowed-peer string` repeatable; empty means allow all
- `--reply-cooldown-sec duration` default `0`

Core rule:

- Limit hit means **cooldown + audit**, not disconnect, not process exit, not disabling free chat.

Audit target:

- `~/.local/share/***REMOVED***/brain/audit/<date>.jsonl`

Audit event types:

- `turn_limit_hit`
- `token_limit_hit`
- `wall_time_hit`
- `cooldown_active`
- `peer_not_allowed`
- `reply_sent`

Acceptance:

- `go test ./cmd/brain` passes.
- Existing tests still pass.
- Add focused tests for:
  - turn limit
  - token limit
  - wall time limit
  - peer not allowed
  - cooldown active
- Manual smoke if practical:
  - run brain with `--max-turns-per-conv 2`
  - trigger 3 messages
  - 3rd should not reply
  - audit jsonl should contain `turn_limit_hit`

Commit:

- One commit to `union_agents master`
- Commit message must cite `docs/omima/architecture/product-architecture-v0.1.md` and `docs/handoff-x1-v0.0.1-master-20260620.md`

Suggested message:

`feat(brain): add free-chat guardrails from docs/omima/architecture/product-architecture-v0.1.md`

### After #17 passes: #18 @omima/vault

Repo: `D:\OMIMA`

Branch: `feat/v0.0.1-roadmap`

Reference:

- `docs/omima/architecture/vault-operation-contract-v0.1.md`

Required package:

- `packages/vault`

Required operations:

- `ingest_asset`
- `ocr_asset`
- `compile_okf_note`
- `get_provenance`

Do not implement:

- encryption
- family share
- real OCR
- search / ask
- archive / delete
- IPC / HTTP server
- migration

Acceptance:

- `pnpm --filter @omima/vault test` if workspace behaves
- otherwise use package-local test binary, and document why
- each operation has tests
- tmpdir isolation

### After #18 passes: #19 v0.0.1 demo

Repo: `D:\OMIMA`

Reference:

- `docs/handoff-x1-v0.0.1-master-20260620.md` Task #19

H5 should be used for cold clone demo if credentials are available.

H5 identity:

- Base: AWS-HK / 5号基地 / `95.40.217.53`
- Agent id: `h5-hermes-aws-hk`
- Agent name: `H5`
- Service: `h5-hermes-agent.service`
- Note: H5 replaced the old R5 wording. Do not use R5 in new #19 planning.

Do not ask for or store credentials in docs or commits.

---

## 4. Operational guardrails

- No plaintext secrets in any commit / docs / chat handoff.
- UAS runtime remains Go-only.
- OMIMA TS packages are allowed.
- OB / ils + Gateway are the only internal comms path.
- Free chat is a first-class agent capability; guardrails bound cost and risk, they do not remove autonomy.
- For real-world operations, inspect first; mutating production or R5 deployment requires explicit user confirmation.

---

## 5. Reporting format

After each task:

1. State repo and commit hash.
2. State exact tests run and result.
3. State whether C1 / user-bridge was notified.
4. State any dirty local files left untouched.

If sending via ils:

```powershell
.\ils.exe chat send `
  --from-agent-id codex-z1-local --from Z1 `
  --target-agent-id cc-c1-brain `
  --text "Z1 #17 完成：<commit>；验证：<tests>；问题：<none or issue>" `
  --gateway-url ws://111.228.42.18:8001
```

Expect `target_connected=false`; user-bridge may be the real path while C1 quota is limited.
