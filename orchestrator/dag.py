"""Task dependency graph — compute which tasks are ready to execute.

A task is *ready* when all task_ids in its `dependencies` list have status
`done`.  This is a point-in-time check against a snapshot of the tasks table
(typically fetched by the poll endpoint before the atomic lease).

Interface is deliberately side-effect-free so it can be unit-tested without
a database connection.
"""

from __future__ import annotations

from typing import Any


def ready_task_ids(all_tasks: list[dict[str, Any]]) -> list[str]:
    """Return the ids of tasks whose dependencies are all satisfied.

    *all_tasks* is a list of task dicts.  Each dict MUST include at least:
        - `id` (str or uuid)
        - `status` (str)
        - `dependencies` (list[str] — task ids this task depends on)

    A task is ready when:
        - its own status is `queued`, AND
        - every id in `dependencies` appears in *all_tasks* with status `done`.
    """
    # Build a lookup of every task in the snapshot
    status_map: dict[str, str] = {
        str(t["id"]): t["status"] for t in all_tasks
    }

    ready: list[str] = []
    for task in all_tasks:
        if task.get("status") != "queued":
            continue

        deps = task.get("dependencies") or []
        if not deps:
            ready.append(str(task["id"]))
            continue

        if all(status_map.get(str(dep_id)) == "done" for dep_id in deps):
            ready.append(str(task["id"]))

    return ready
