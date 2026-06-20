# Handoff: Z1 Task #19 — OMIMA v0.0.1 H5 cold-clone demo

**From:** X1 scheduler
**To:** Z1 main code executor
**Date:** 2026-06-20
**Status:** queued; start only after #18 typecheck fix is pushed

---

## 0. Gate before starting

Do **not** start #19 until #18 is truly accepted.

Current #18 state at handoff creation:

- Repo: `D:\OMIMA`
- Branch: `feat/v0.0.1-roadmap`
- Local commit: `ea7c075 feat(vault): add v0.0.1 operations from docs/omima/architecture/vault-operation-contract-v0.1.md`
- `vitest`: 12 / 12 passed
- `tsc --noEmit`: failed in `packages/vault/src/index.ts`

Required first:

1. Fix type-only re-exports in `packages/vault/src/index.ts` with `export type`.
2. Re-run:

```powershell
& 'D:\OMIMA\packages\vault\node_modules\.bin\vitest.cmd' run --pool=forks --minWorkers=1 --maxWorkers=1
& 'D:\OMIMA\packages\vault\node_modules\.bin\tsc.cmd' --noEmit
```

3. Do not commit `packages/vault/package-lock.json`.
4. Push `feat/v0.0.1-roadmap`.

Only after that, start #19.

---

## 1. Worker correction

Use **H5**, not R5.

H5 identity:

- Base: AWS-HK / 5号基地 / `95.40.217.53`
- Agent id: `h5-hermes-aws-hk`
- Agent name: `H5`
- Service: `h5-hermes-agent.service`
- Deployed by X1/Codex

Historical docs may mention R5. Treat those references as stale for this demo.

---

## 2. Task #19 target

Run an end-to-end OMIMA v0.0.1 demo on H5 from a clean clone, then record the walkthrough.

Repo:

- Remote: `https://github.com/Porphyrioon/omima.git`
- Branch: `feat/v0.0.1-roadmap`

Local report target:

- `D:\OMIMA\docs\omima\demos\2026-06-20-v0.0.1-h5-walkthrough.md`

Demo script target:

- `D:\OMIMA\scripts\demo-v0.0.1.ts`

If the script does not exist yet, create it in #19.

---

## 3. Required demo script behavior

`scripts/demo-v0.0.1.ts` must:

1. Create a tmpdir vault root.
2. Set `OMIMA_VAULT_ROOT` to that tmpdir.
3. Write a sample markdown file, for example `sample.md`.
4. Run:
   - `ingest_asset`
   - `ocr_asset`
   - `compile_okf_note`
   - `get_provenance`
5. Print each result to stdout.
6. Write a copy of the same output to `scripts/demo-output-v0.0.1.log`.
7. Print or record:
   - generated `asset_id`
   - `content_hash`
   - `okf_path`
   - audit JSONL lines
   - provenance result
   - OKF Markdown excerpt

Do not use real OCR. v0.0.1 OCR must remain stub.

---

## 4. H5 execution constraints

H5 must run the demo in a clean throwaway directory only.

Do not:

- modify H5 production Hermes service
- install global npm/pnpm packages
- run systemctl / ufw / deployment commands
- touch existing production directories
- write secrets into repo/docs/logs

Allowed H5 working directory:

- `~/omima-demo`

If `~/omima-demo` exists, remove or rename only that directory after checking it is exactly under the ubuntu home path.

---

## 5. H5 command plan

Send H5 this exact task text, adapted only if the package manager command is unavailable:

```text
任务: 在 ~/omima-demo 目录跑 OMIMA v0.0.1 demo 脚本，把输出整理回来。
约束（强制）：
- 只在 ~/omima-demo 工作，不动任何已有目录
- 不安装到全局，pnpm 用本地 node_modules
- 不要部署、不要起后台服务、不要 ufw、不要 systemctl
- 跑完把 stdout/stderr、生成的 OKF Markdown 内容、audit JSONL 内容贴回来
- 5 分钟没完成就停手报告状态
- 不要修改 OMIMA 代码，只跑脚本
具体步骤：
1) git clone -b feat/v0.0.1-roadmap https://github.com/Porphyrioon/omima.git omima-demo
2) cd omima-demo && pnpm install --no-frozen-lockfile
3) pnpm --filter @omima/vault test
4) pnpm tsx scripts/demo-v0.0.1.ts > /tmp/omima-v001-demo.log 2>&1
5) cat /tmp/omima-v001-demo.log
6) find /tmp -path '*omima*' -name '*.md' -o -name '*.jsonl' 2>/dev/null | head -20
7) 全部贴回来，包括失败步骤的报错
```

If `pnpm` is not installed on H5, report that exact blocker first. Do not install global tools without user approval.

---

## 6. Walkthrough doc requirements

After H5 returns output, create:

`docs/omima/demos/2026-06-20-v0.0.1-h5-walkthrough.md`

Must include:

- H5 identity: `h5-hermes-aws-hk`
- commit hash tested on H5
- exact commands run
- whether each operation succeeded:
  - ingest
  - OCR stub
  - compile OKF
  - provenance
- generated OKF Markdown excerpt
- audit JSONL excerpt
- provenance JSON excerpt
- known limitations

No secrets.

---

## 7. Local verification before final push

Run locally in `D:\OMIMA`:

```powershell
& 'D:\OMIMA\packages\vault\node_modules\.bin\vitest.cmd' run --pool=forks --minWorkers=1 --maxWorkers=1
& 'D:\OMIMA\packages\vault\node_modules\.bin\tsc.cmd' --noEmit
```

If demo script adds dependencies, document them and stage only necessary package metadata.

---

## 8. Commit

Suggested commit message:

`test(demo): add H5 v0.0.1 walkthrough from docs/omima/architecture/vault-operation-contract-v0.1.md`

Push:

```powershell
git push origin feat/v0.0.1-roadmap
```

Report:

- commit hash
- H5 result
- local test result
- dirty files left untouched

