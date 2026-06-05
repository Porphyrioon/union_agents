# P61-L3: Decomposition DAG Engine + Case Memory Runtime Design

> Author: Claude Code (headless execution)
> Date: 2026-06-05
> Status: DESIGN
> Depends on: P61-L5 (deterministic routing), ILS v2.2/v2.3

---

## 0. Problem Statement

The current system has three disconnected decomposition/execution paths and no structured case memory runtime:

| Component | Location | Gap |
|-----------|----------|-----|
| orchestrator/dag.py | 47 lines, pure function | Only ready_task_ids(). No cycle detection, no orchestration, no re-planning. |
| iron_law/decomposer.py | 510 lines | Generates DAGs via LLM + vector matching. No lifecycle after creation. No feedback loop. |
| worker/hub_worker.py | 380 lines | Duplicates decomposer logic. No vector matching. No pattern reuse. |
| Case Memory | Split across RAG, decomposition_patterns, projects/, DB | No unified runtime. No structured retrieval. No learning. |

**Core missing pieces:**
1. DAG lifecycle management (create -> execute -> complete/fail -> learn)
2. Cycle detection and topological validation at creation time
3. Execution orchestration (active driving of ready tasks, not passive polling)
4. Re-planning when subtasks fail
5. Unified Case Memory runtime that closes the feedback loop

---

## 1. Architecture Overview

Two new modules:

- **Decomposition DAG Engine** (iron_law/dag_engine/) -- Plans, validates, and orchestrates task DAGs
- **Case Memory Runtime** (iron_law/case_memory/) -- Unified retrieval, recording, and learning

Data flow:
1. Goal arrives at Iron Law Intake
2. CaseMemory.retrieve_for_goal() assembles context from multiple sources
3. DAGPlanner.plan() generates DecompositionDAG (LLM + vector matching)
4. DAGValidator.validate() ensures acyclicity, granularity, acceptance checks
5. DAGOrchestrator.accept() creates tasks in DB with dependencies
6. Scanner ticks DAG progress, dispatching newly-ready tasks
7. On task complete/fail: CaseMemory records structured outcomes
8. On DAG complete/fail: Pattern quality scores updated

---

## 2. Decomposition DAG Engine

### 2.1 DAG Data Model

Two core dataclasses:

**DAGNode** -- A single node in the decomposition DAG:
- id (UUID), title, description, task_type
- payload (instruction, context), required_capabilities
- dependencies (list of predecessor node IDs)
- acceptance_check, estimated_hours, priority
- Runtime fields: task_id, status (pending/ready/dispatched/done/failed), result

**DecompositionDAG** -- Complete decomposition of a goal:
- dag_id (UUID), goal, project, intent_pattern
- nodes (list of DAGNode)
- source (fresh/adapted/cached), pattern_id, similarity
- status (active/completed/failed/replanned)
- parent_dag_id (for re-plans), replan_count

### 2.2 DAG Validator (iron_law/dag_engine/validator.py)

Replaces and extends orchestrator/dag.py. Pure functions, no DB dependency.

validate_dag() checks:
1. Cycle detection (DFS with gray/black coloring)
2. Dependency resolution (all deps exist in the DAG)
3. Granularity enforcement (ILS-R003: each node <= 1 hour)
4. Acceptance check presence (ILS-R005)
5. Root node existence (at least one node with no deps)
6. Connected graph (no orphan nodes)
7. Capability feasibility (required agent types exist in pool)

detect_cycles() uses DFS with three-color marking:
- white: unvisited
- gray: in current DFS path (cycle if revisited)
- black: fully explored

Returns list of cycles found. Empty list = no cycles.

### 2.3 DAG Planner (iron_law/dag_engine/planner.py)

Unified planning interface. Reuses existing decomposer.py functions.

plan(goal, project, context, force_fresh) -> DecompositionDAG:
1. Embed goal via SiliconFlow (existing embed_text)
2. Search decomposition_patterns for high-similarity match (>= 0.85)
3. If match: adapt pattern via LLM (existing _adapt_pattern)
4. If no match: generate fresh via LLM (existing _generate_fresh)
5. Normalize and validate
6. Return DecompositionDAG

re_plan(original_dag, failed_nodes, failure_context) -> DecompositionDAG:
1. Preserve completed nodes as-is
2. For failed nodes: ask LLM to generate alternatives
3. Re-wire dependencies to route around failures
4. Validate the resulting DAG

Key design decision: planner wraps existing decomposer.py, not replaces it.

### 2.4 DAG Orchestrator (iron_law/dag_engine/orchestrator.py)

Active execution driver -- turns a static DAG into a running workflow.

- accept(dag) -- Register DAG, create all tasks in DB with dependencies
- tick(dag_id) -- Called periodically by scanner:
  - Fetch current task statuses from DB
  - Update node statuses
  - Identify newly-ready nodes (all deps done)
  - Dispatch ready tasks (gateway notification)
  - Check for terminal state
- on_task_complete(dag_id, task_id, result) -- Called on task completion
- on_task_fail(dag_id, task_id, error) -- Called on failed_final

### 2.5 Scanner Integration

Add _scan_dag_progress() to orchestrator/scanner.py as a new scan step.
Queries active DAGs and calls tick() on each.

---

## 3. Case Memory Runtime

### 3.1 Current State Analysis

| Source | What it stores | Access pattern |
|--------|---------------|----------------|
| RAG service (port 8010) | Full case records with embeddings | HTTP search |
| decomposition_patterns | Intent patterns + DAG + embeddings | SQL cosine similarity |
| task_embeddings | Per-task goal embeddings | SQL lookup by task_id |
| iron_law/data/projects/*.json | Project-level config/constraints | File read |
| tasks + task_attempts | Failure history | SQL query by project |
| events | Audit trail | SQL query by time |

Problem: No unified retrieval. No structured outcome recording. No learning feedback loop.

### 3.2 Case Memory Runtime (iron_law/case_memory/runtime.py)

CaseMemoryRuntime -- Unified interface with three modes:

RETRIEVE:
- retrieve_for_goal(goal, project, top_k) -> CaseBundle
  Queries decomposition_patterns, RAG service, prior failures, project context.
- retrieve_for_task(task_id, task_type, project) -> TaskContext
  Lighter version for individual task execution.

RECORD:
- record_task_outcome(task_id, dag_id, outcome) -> writes case_memory_entries + updates RAG
- record_dag_outcome(dag_id, outcome) -> updates decomposition_patterns stats + stores trace

LEARN:
- update_pattern_quality(project) -> recalculates quality_score on decomposition_patterns

### 3.3 Data Models

CaseBundle -- Retrieved context for a goal:
- similar_patterns (from decomposition_patterns)
- rag_cases (from RAG service)
- prior_failures (from tasks/task_attempts)
- project_context (from project JSON)
- to_context_envelope() -- backward-compatible conversion

TaskOutcome -- Structured result of a single task:
- task_id, status, summary, error_message
- evidence (diff_evidence, test_evidence, etc.)
- artifacts, duration_seconds, agent_id, agent_type, attempt_no

DAGOutcome -- Structured result of an entire DAG:
- dag_id, goal, project, status
- node_outcomes (list of TaskOutcome)
- total_duration_seconds, replan_count, pattern_id, source

### 3.4 Feedback Loop

1. Goal arrives -> CaseMemory.retrieve_for_goal()
2. DAGPlanner.plan() uses similar_patterns from CaseBundle
3. DAGOrchestrator.accept() creates tasks in DB
4. Execution via existing orchestrator + workers
5. On task complete/fail: CaseMemory.record_task_outcome()
6. On DAG complete/fail: CaseMemory.record_dag_outcome()
7. Periodic (scanner): CaseMemory.update_pattern_quality()

---

## 4. DB Schema Changes

### 4.1 New Table: decomposition_dags

Tracks DAG instances (actual execution instances, not patterns).

Columns:
- id uuid PK, goal text, project text, intent_pattern text
- source text (fresh/adapted/cached)
- pattern_id uuid FK -> decomposition_patterns
- similarity double precision
- status text (active/completed/failed/replanned)
- parent_dag_id uuid FK -> decomposition_dags (for re-plans)
- nodes jsonb (DAGNode list), result jsonb (DAGOutcome)
- replan_count integer, created_at, updated_at, completed_at

Indexes: status, project, pattern_id

### 4.2 New Table: case_memory_entries

Structured case memory entries.

Columns:
- id uuid PK, task_id uuid FK -> tasks, dag_id uuid FK -> decomposition_dags
- project text, intent_pattern text
- outcome_status text (done/failed_final)
- summary text, error_message text
- evidence jsonb, artifacts jsonb
- duration_seconds double precision, agent_type text
- correction_pattern text (what went wrong / what to do differently)
- embedding double precision[], created_at

Indexes: project, task_id, dag_id, outcome_status

### 4.3 Alter: decomposition_patterns

Add: quality_score double precision DEFAULT 0.5
Index: (project, quality_score DESC)

### 4.4 Alter: tasks

Add: dag_id uuid FK -> decomposition_dags
Index: dag_id

---

## 5. File Layout

iron_law/dag_engine/__init__.py
iron_law/dag_engine/models.py          -- DecompositionDAG, DAGNode dataclasses
iron_law/dag_engine/validator.py        -- validate_dag, detect_cycles, check_granularity
iron_law/dag_engine/planner.py          -- DAGPlanner (wraps existing decomposer.py)
iron_law/dag_engine/orchestrator.py     -- DAGOrchestrator (drives execution)
iron_law/dag_engine/router.py           -- FastAPI router: /dag-engine/*
iron_law/case_memory/__init__.py
iron_law/case_memory/runtime.py          -- CaseMemoryRuntime
iron_law/case_memory/models.py           -- CaseBundle, TaskOutcome, DAGOutcome
iron_law/case_memory/quality.py          -- Pattern quality scoring
iron_law/decomposer.py                   -- (existing, unchanged)
iron_law/context.py                      -- (existing, enhanced)
iron_law/intake.py                       -- (existing, enhanced)

---

## 6. API Endpoints

### 6.1 DAG Engine (/dag-engine/)

- POST /plan -- plan + validate a decomposition DAG
- POST /accept -- create tasks in DB from a validated DAG
- GET /{dag_id} -- read DAG status and node states
- POST /{dag_id}/replan -- re-plan around failed nodes
- POST /plan-and-accept -- convenience combo of plan + accept

### 6.2 Case Memory (/case-memory/)

- POST /retrieve -- retrieve_for_goal, returns CaseBundle
- POST /record-task -- record structured task outcome
- POST /record-dag -- record structured DAG outcome
- POST /learn -- batch update pattern quality scores
- GET /quality/{project} -- read pattern quality scores

---

## 7. Integration with Existing System

### 7.1 Task Completion Hook

In POST /tasks/{id}/complete: if task has dag_id, call DAGOrchestrator.on_task_complete().
In POST /tasks/{id}/fail: if task has dag_id and failed_final, call on_task_fail().

### 7.2 Context Assembler

assemble_context() delegates to CaseMemoryRuntime.retrieve_for_goal().
Same external interface, richer internal sources.

### 7.3 Hub Worker

Replace inline decomposition with POST /dag-engine/plan-and-accept.
Old logic stays behind --use-dag-engine flag during transition.

---

## 8. Re-Planning Strategy

When a task reaches failed_final:

1. **Threshold:** If replan_count >= 2, mark DAG failed.
2. **Impact analysis:** Find transitive dependents of failed node.
3. **Re-plan:** LLM generates alternatives for failed + affected nodes.
4. **Validate:** Cycle check, granularity, acceptance checks.
5. **Execute:** Create new tasks, wire deps to completed nodes.

---

## 9. Quality Scoring

Pattern quality = 0.5 * success_rate + 0.3 * recency + 0.2 * popularity

- success_rate = success_count / (success_count + failure_count)
- recency = 1 / (1 + days_since_last_hit)
- popularity = log(1 + hit_count) / log(100)

Updated by CaseMemoryRuntime.update_pattern_quality(). Used to rank patterns.

---

## 10. Backward Compatibility

| Component | Change | Migration |
|-----------|--------|----------|
| orchestrator/dag.py | Kept as-is | No breaking change |
| iron_law/decomposer.py | Becomes dependency of DAGPlanner | No breaking change |
| iron_law/context.py | Delegates to CaseMemoryRuntime | No breaking change |
| iron_law/intake.py | New optional decompose flag | Additive |
| worker/hub_worker.py | New --use-dag-engine flag | Opt-in |
| RAG service | Wrapped by CaseMemoryRuntime | No breaking change |
| decomposition_patterns | New quality_score column | Additive migration |

---

## 11. Implementation Priority

| Phase | Scope | Effort |
|-------|-------|--------|
| L3.1 | dag_engine/models.py + validator.py | 1 day |
| L3.2 | dag_engine/planner.py | 1 day |
| L3.3 | case_memory/runtime.py | 1 day |
| L3.4 | DB migration | 0.5 day |
| L3.5 | dag_engine/orchestrator.py | 2 days |
| L3.6 | Scanner integration + hooks | 1 day |
| L3.7 | API routers + integration | 1 day |
| L3.8 | Hub worker migration | 0.5 day |
| L3.9 | Quality scoring + learning | 0.5 day |
| **Total** | | **~8.5 days** |

---

## 12. Design Invariants

1. **DAG acyclicity:** Every validated DAG MUST be a DAG (no cycles).
2. **Idempotent accept:** accept() twice with same dag_id must not duplicate tasks.
3. **Completion atomicity:** DAG -> completed only when ALL nodes are terminal.
4. **Case memory write-once:** Each task outcome produces exactly one case_memory_entries row.
5. **Pattern quality eventual consistency:** Quality scores may be stale for up to 60s.
6. **Backward compatibility:** All existing endpoints unchanged. New functionality is additive.
