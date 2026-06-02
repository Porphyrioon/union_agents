# Phase 2 OpenCode Test Handoff

> Date: 2026-06-01  
> From: Codex  
> To: OpenCode  
> Scope: Phase 2 P2A-1 backend API smoke tests and P2B Canvas UI tests  

---

## Current State

Codex has implemented the first Phase 2 backend and Canvas slice:

- `orchestrator/main.py`
  - CORS middleware
  - `GET /events?task_id=<uuid>`
  - `PATCH /tasks/{task_id}`
- `canvas/`
  - Vite + React + TypeScript
  - React Flow DAG rendering
  - task creation via `POST /tasks`
  - dependency connection via `PATCH /tasks/{id}`
  - task detail drawer
  - agent status panel
  - event timeline via `GET /events`
  - 3s polling refresh

Local verification already done by Codex:

```bash
python -m compileall orchestrator worker
python -m pytest tests/test_failure_modes.py -q
cd canvas && npm run lint
cd canvas && npm run build
```

Observed results:

```text
compileall: passed
python -m pytest: 8 passed, 4 skipped
canvas lint: passed
canvas build: passed
```

Note: running plain `pytest` from this Windows shell may fail with `No module named orchestrator`; use `python -m pytest`.

---

## Important Deployment Note

The backend patch is currently local in `D:/UnionAgents/orchestrator/main.py`.

Codex could not deploy it to JD-ECS because non-interactive SSH currently returns:

```text
root@111.228.42.18: Permission denied (publickey,password)
```

Do not treat this as a code failure. It is an access/deployment issue.

Canvas dev server is already runnable locally:

```bash
cd D:/UnionAgents/canvas
npm run dev -- --host ***REMOVED*** --port 5173
```

Default Canvas API target:

```text
http://111.228.42.18:8000
```

Override if needed:

```bash
set VITE_ORCHESTRATOR_URL=http://***REMOVED***:8000
npm run dev -- --host ***REMOVED*** --port 5173
```

---

## Backend Smoke Test Checklist

After the patched `orchestrator/main.py` is running against a PostgreSQL-backed Orchestrator:

### 1. CORS

```bash
curl -i -X OPTIONS http://***REMOVED***:8000/health \
  -H "Origin: http://***REMOVED***:5173" \
  -H "Access-Control-Request-Method: GET"
```

Expected:

```text
access-control-allow-origin: *
```

### 2. Create Task

```bash
curl -sS -X POST http://***REMOVED***:8000/tasks \
  -H "Content-Type: application/json" \
  -d '{
    "title": "canvas smoke source",
    "description": "created by OpenCode smoke test",
    "task_type": "doc-update",
    "priority": 100,
    "dependencies": [],
    "required_capabilities": {},
    "acceptance_check": {"type":"manual"},
    "payload": {"instruction":"No-op smoke task"},
    "created_by": "opencode-test"
  }'
```

Save returned `id` as `TASK_A`.

Create another task and save as `TASK_B`.

### 3. Patch Dependencies

```bash
curl -sS -X PATCH "http://***REMOVED***:8000/tasks/$TASK_B" \
  -H "Content-Type: application/json" \
  -d "{\"dependencies\":[\"$TASK_A\"]}"
```

Expected:

```text
200 OK
dependencies contains TASK_A
```

### 4. Events

```bash
curl -sS "http://***REMOVED***:8000/events?task_id=$TASK_B"
```

Expected events include:

```text
task.created
task.updated
```

---

## Canvas UI Test Checklist

Run:

```bash
cd D:/UnionAgents/canvas
npm run dev -- --host ***REMOVED*** --port 5173
```

Open:

```text
http://***REMOVED***:5173/
```

Test:

1. Task nodes render from `GET /tasks`.
2. Edges render from `task.dependencies`.
3. Agent list renders from `GET /agents`.
4. Click `New task`, create a task, confirm a new node appears.
5. Drag-connect source task to target task, confirm edge appears and backend dependency updates.
6. Click a node, confirm detail drawer shows payload and acceptance check.
7. Confirm event timeline loads via `GET /events?task_id=...`.
8. Confirm node color changes by status:
   - `queued`: gray
   - `leased` / `running`: blue
   - `done`: green
   - `failed_*` / `timeout_silent`: red
   - `blocked_*`: amber
   - `needs_review`: purple
   - `cancelled`: dark gray

---

## Out Of Scope For OpenCode Unless Asked

- Do not implement Reasonix headless executor. Claude Code owns P2A-2 through P2A-6.
- Do not redesign the Canvas visual system unless a specific bug blocks usage.
- Do not add SSE/WebSocket yet. Polling every 3 seconds is the accepted Phase 2B first version.
- Do not change PostgreSQL schema unless the current APIs cannot work against the existing schema.

---

## Known Risks

1. Remote ECS deployment still needs access.
2. `GET /events` requires the `events.level` column, already present in `migrations/001_initial_schema.sql`.
3. Canvas currently assumes the Orchestrator returns JSON arrays matching the local `Task` and `Agent` shapes.
4. If Canvas points to the public ECS before backend patch deployment, CORS/PATCH/events may fail even though local code is correct.

---

## Completion Criteria

OpenCode can mark this test handoff complete when:

- patched Orchestrator runs on a test target,
- backend smoke tests pass,
- Canvas can create two tasks,
- Canvas can connect them into a dependency edge,
- event timeline shows `task.created` and `task.updated`,
- build still passes with `npm run build`.
