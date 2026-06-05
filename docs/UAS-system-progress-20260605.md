# UAS System Progress - 2026-06-05

Author: 小寇 / Codex
Scope: task automation, standby routing, Canvas work package status.

## Current Completion Estimate

| Module | Completion | Status |
|---|---:|---|
| Infrastructure: Orchestrator / Gateway / DB / RAG | 88% | Health endpoints OK. Main gap: systemd production deployment discipline. |
| Agent SDK / Standby | 82% | Gateway token removed from agent/session/launcher standby paths. SCC auto-standby verified. |
| Task Dispatch Automation | 68% | Queued redispatch exists and gateway route is usable. Capability routing should stay minimal. |
| Task Completion Automation | 62% | `complete` works. 2026-06-05 patch adds artifact registration from agent finish signals. |
| Multi-Agent Collaboration | 65% | Bedroom/meeting base works. Missing adapter registry and artifact callback alignment. |
| Git Safety Infrastructure | 80% | Hooks and guardian path mostly ready. Runtime ownership conflict checks still need pressure testing. |
| ILS | 32% | v2.1 Layer 1 landed. Runtime hooks and Layer 2-5 enforcement remain. |
| Dispatcher / 明线 Interface | 0% | Not started. |
| Overall | ~53% | Core link runs; completion evidence and role adapters are still the main construction line. |

## Changes Landed Today

1. Gateway standby friction was reduced by TCC:
   - `/ws/agents/*`, `/ws/sessions/*`, and `/ws/launchers/*` no longer require token.
   - `/ws/pty/*` still requires token.
   - SCC startup no longer needs gateway username/password.

2. Agent artifact closure was patched by 小寇:
   - Added `OrchestratorApi.createArtifact(...)` in `packages/agent/src/api.ts`.
   - Added finish-artifact URI normalization and registration in `packages/agent/src/session.ts`.
   - Added Orchestrator-side artifact creation from `/tasks/{task_id}/complete.artifact_uris`.
   - Added scanner repair for `status=done AND finished_at IS NULL`.
   - Built successfully with `npm run build`.
   - Synced source and dist files to JD-ECS.
   - Fixed a rogue uvicorn process that was occupying port 8000 and preventing systemd takeover.
   - Restarted Orchestrator under systemd and restarted SCC standby agent.
   - Smoke verified: completion created `status=done`, `finished_at`, and one artifact row.

## Canvas Task Status

| Task | Owner | Status | Artifact |
|---|---|---|---|
| Main execution board | 老三 | done | `/root/UnionAgents/docs/UAS-Canvas-执行看板-老三.md` |
| Design research / user review package | SCC / TCC | done | `/root/UnionAgents/docs/UAS-Canvas-P1-设计研究与用户审查包-TCC.md` |
| Data contract and redaction boundary | 老何 / Hermes | done | `/root/UnionAgents/docs/UAS-Canvas-数据契约-老何.md` |
| Native Rust/Go spike | 老三 + 小寇审定 | done | `/root/UnionAgents/docs/UAS-Canvas-Native技术选型Spike.md` |

## Remaining Automation Blockers

1. Adapter registry is still missing.
   - The system treats all online agents too similarly.
   - Hermes gateway and generic `worker_cli` have different execution abilities.
   - Required fix: `agent_id -> execution_adapter -> completion_callback` registry.

2. Completion callback is still partial.
   - Agent SDK now registers artifacts when it controls execution.
   - External/human/gateway agents still need a standard way to submit artifact paths and mark task done.
   - New finding: artifact URI is not enough; the system must verify the referenced file exists.

3. `finished_at` consistency needs cleanup.
   - Some tasks show `status=done` but `finished_at=null`.
   - Required fix: completion repair scanner or stricter status transition endpoint.

4. Duplicate task hygiene needs a guard.
   - Re-dispatch is fine; re-create is dangerous.
   - Required fix: task idempotency key based on `task_code + parent_task_id + intended_assignee`.

5. Capability routing must stay minimal.
   - Agent ability is broadly balanced.
   - Seat responsibility belongs in `description`, `payload`, and acceptance criteria.
   - `required_capabilities` should usually be only `{"agent": "<family>"}` or empty when any seat can handle it.

## Next Build Order

1. P0: Completion repair scanner
   - Scan `status=done AND finished_at IS NULL`.
   - Set `finished_at=updated_at`.
   - Log `task.completion_repaired`.

2. P1: External artifact callback endpoint
   - Allow trusted gateway/manual agents to submit:
     - `task_id`
     - `agent_id`
     - `summary`
     - `artifact_uris`
     - `acceptance_result`
   - It must create artifact records and close the task consistently.

3. P2: Adapter registry
   - Define `agent.execution_adapter`:
     - `node_agent`
     - `hermes_gateway`
     - `reasonix_gateway`
     - `sandbox_guardian`
     - `manual`
   - Dispatch and completion behavior follows adapter, not just `agent_type`.

4. P3: Idempotent task creation
   - Add `task_code` uniqueness guard in payload-level policy first.
   - DB unique index can come later after legacy tasks are cleaned.

5. P4: Canvas Native Spike
   - Spike document is now available.
   - Do not start full native prototype before user approves the design review package.

6. P5: Artifact existence verifier
   - For `file://` and repo-relative artifact URIs, verify file existence before allowing `done`.
   - Missing files should force `needs_review`.
