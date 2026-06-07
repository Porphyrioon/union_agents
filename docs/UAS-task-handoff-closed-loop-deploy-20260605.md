# UAS Task Handoff Closed Loop Deploy Note

Owner: 小寇  
Date: 2026-06-05

## 1. Purpose

Deploy the new task handoff logic:

```text
leader creates task -> worker standby polls -> worker submits artifacts -> leader watches by API
```

This removes Gateway/chat from the task handoff critical path.

## 2. Changed Files

```text
orchestrator/main.py
packages/agent/src/cli.ts
packages/agent/dist/cli.js
packages/agent/dist/cli.js.map
docs/UAS-task-handoff-closed-loop-rule-20260605.md
```

## 3. What Changed

### Orchestrator

- New task publish default:
  - `payload.handoff.dispatch_mode = "standby_poll"`
  - `payload.handoff.worker_submit_only = true`
  - `payload.handoff.leader_watch = true`
  - `payload.handoff.leader = created_by`
- Gateway task notification is now off by default.
- Gateway notification only runs when:

```json
{
  "payload": {
    "handoff": {
      "gateway_notify": true
    }
  }
}
```

- New leader watch endpoint:

```text
GET /tasks/watch?leader=<leader_name>
```

It reports:

- `not_leased`
- `lease_expired`
- `overdue`
- `needs_review`
- `missing_artifact`

### Agent CLI

`--mode standby` no longer connects to Gateway bedroom/WebSocket.

It enters the normal poll loop:

```text
register -> /tasks/poll -> lease -> heartbeat -> complete/fail
```

## 4. Verification Already Done Locally

```text
python -m py_compile orchestrator/main.py orchestrator/scanner.py
npm run build  # in packages/agent
```

Both passed.

## 5. Deploy Commands On JD-ECS

```bash
cd /root/UnionAgents
git pull origin master

# If these edits are delivered as patch/files instead of git:
# copy the changed files into the same paths listed above.

source .venv/bin/activate
python -m py_compile orchestrator/main.py orchestrator/scanner.py

cd packages/agent
npm run build
cd /root/UnionAgents

pkill -f "uvicorn orchestrator" || true
sleep 2
setsid .venv/bin/python -m uvicorn orchestrator.main:app \
  --host 0.0.0.0 --port 8000 \
  > /tmp/orchestrator.log 2>&1 < /dev/null &
sleep 5

curl -s http://***REMOVED***:8000/health
```

## 6. Smoke Test

Create a short-deadline task:

```bash
curl -s -X POST http://***REMOVED***:8000/tasks \
  -H 'Content-Type: application/json' \
  -d '{
    "title": "closed-loop smoke",
    "description": "verify standby poll handoff",
    "task_type": "implementation",
    "priority": 20,
    "created_by": "xiaokou",
    "required_capabilities": {"reasonix": true},
    "payload": {
      "instruction": "Write docs/closed-loop-smoke.md and finish with artifact.",
      "handoff": {"due_minutes": 5},
      "required_artifact_paths": ["docs/closed-loop-smoke.md"]
    },
    "acceptance_check": {
      "type": "manual",
      "required_artifacts": true
    }
  }'
```

Leader watch:

```bash
curl -s 'http://***REMOVED***:8000/tasks/watch?leader=xiaokou' | python3 -m json.tool
```

Expected:

- New task contains `payload.handoff.dispatch_mode = standby_poll`.
- No Gateway notification is required.
- A standby worker can pick it through `/tasks/poll`.
- Leader can see not leased / overdue / missing artifact states through `/tasks/watch`.

## 7. Rollback

If this breaks task intake:

- Revert `orchestrator/main.py`.
- Revert `packages/agent/src/cli.ts` and rebuild `packages/agent`.
- Restart Orchestrator.

No database migration is involved.
