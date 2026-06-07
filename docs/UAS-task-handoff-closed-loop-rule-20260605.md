# UAS Task Handoff Closed Loop Rule

Owner: 小寇  
Date: 2026-06-05

## 1. New Rule

Task handoff is no longer chat-driven.

The system loop is:

```text
leader creates task -> worker standby polls -> worker leases task -> worker heartbeats -> worker submits summary/artifacts -> leader watches by time/status/artifacts
```

## 2. Worker Responsibility

Worker standby only does four things:

- Register identity and capabilities.
- Poll `/tasks/poll`.
- Lease and heartbeat active tasks.
- Submit through `/tasks/{task_id}/complete` or `/tasks/{task_id}/fail`.

Worker does not need a chat reply path.
Worker does not need Gateway notification to start task execution.
Worker does not negotiate with leader in conversation.

## 3. Leader Responsibility

Leader does not wait for chat replies.

Leader checks delivery state by API:

```text
GET /tasks/watch?leader=<leader_name>
```

Leader watches:

- `not_leased`
- `lease_expired`
- `overdue`
- `needs_review`
- `missing_artifact`

Leader then decides:

- accept delivery;
- issue a fix task;
- cancel stale task;
- reassign to another worker.

## 4. Task Publish Defaults

Every new task now receives default `payload.handoff` metadata:

```json
{
  "dispatch_mode": "standby_poll",
  "worker_submit_only": true,
  "leader_watch": true,
  "leader": "<created_by>",
  "check_interval_seconds": 60
}
```

If `payload.handoff.due_minutes` is provided, Orchestrator computes `due_at`.

Gateway notification is off by default.
Only this explicit flag enables it:

```json
{
  "handoff": {
    "gateway_notify": true
  }
}
```

## 5. Standby Change

Agent CLI `--mode standby` now enters the normal poll loop.

It no longer requires Gateway bedroom/WebSocket to receive tasks.

Gateway/conference can still exist as a separate UI/session system, but it is not the task handoff path.

## 6. Operational Commands

Create task:

```powershell
Invoke-RestMethod -Method Post http://111.228.42.18:8000/tasks `
  -ContentType 'application/json' `
  -Body (@{
    title = 'Example task'
    task_type = 'implementation'
    priority = 50
    created_by = 'xiaokou'
    required_capabilities = @{ reasonix = $true; coding = $true }
    payload = @{
      instruction = 'Do the work and submit artifacts.'
      handoff = @{ due_minutes = 30 }
      required_artifact_paths = @('docs/example-report.md')
    }
    acceptance_check = @{ type = 'manual'; required_artifacts = $true }
  } | ConvertTo-Json -Depth 10)
```

Leader watch:

```powershell
Invoke-RestMethod 'http://111.228.42.18:8000/tasks/watch?leader=xiaokou'
```

## 7. Why This Fixes The Broken Loop

Old behavior mixed task dispatch, Gateway notification, bedroom standby, session chat, and manual user forwarding.

New behavior separates them:

- Task execution is poll-based.
- Worker completion is artifact-based.
- Leader control is query-based.
- Chat is optional, not required for handoff.
