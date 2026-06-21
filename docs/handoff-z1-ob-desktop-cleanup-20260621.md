# To Z1: OB desktop cleanup handoff

From: X1 / Codex
Date: 2026-06-21
Status: queued until Z1 is online

## Scope

Clean up and formalize the OB desktop communication patch after `union_agents` PR #12.

Do not involve C1 for this task.

## Context

Live OB <-> H6 roundtrip is already proven:

- OB agent id: `ob-main`
- Peer: `h6-hermes-sz-aliyun`
- Proof token: `OB_H6_ROUNDTRIP_OK`
- Gateway delivered OB -> H6 and H6 -> OB with `delivered=1`.

Gateway side is merged:

- Repo: `D:\ua-workspaces\union_agents`
- PR: https://github.com/Porphyrioon/union_agents/pull/12
- Merge commit: `1fa2362`

OB side is currently a local patch:

- Repo: `D:\ua-workspaces\***REMOVED***-desktop`
- Problem: remote `Porphyrioon/ua-desktop` does not resolve, so no normal PR path exists yet.

## Required behavior to preserve

- OB sends `agent_id` during `/auth/login`.
- OB stores returned `app_id`.
- OB connects WebSocket with both `app_id` and `token`.
- OB sends `/chat` with:
  - `from_agent_id = UA_AGENT_ID`
  - `conv_id = UA_AGENT_ID`

## Deliverables

1. Produce a clean diff summary of OB communication changes only.
2. Recommend a durable source-control home for OB:
   - fix the `ua-desktop` GitHub remote,
   - move OB source under `union_agents`,
   - or document it as an operational binary until v0.0.2.
3. Do not commit binaries.
4. Do not touch unrelated dirty files.

## Validation

Run:

```powershell
cd D:\ua-workspaces\***REMOVED***-desktop
go test ./...
go build -o ua-ob-obloop.exe .
```

Return:

- changed file list,
- validation output,
- recommendation,
- blockers.
