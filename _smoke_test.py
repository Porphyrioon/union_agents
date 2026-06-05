import subprocess
import json
import time

BASE = "http://111.228.42.18:8000"

def curl(method, path, data=None):
    cmd = ["curl.exe", "-sS", "-X", method, f"{BASE}{path}"]
    if data:
        cmd += ["-H", "Content-Type: application/json", "-d", json.dumps(data)]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=15)
    return result.stdout

# 1. CORS preflight
print("=== 1. CORS ===")
resp = subprocess.run(["curl.exe", "-i", "-X", "OPTIONS", f"{BASE}/health",
    "-H", "Origin: http://***REMOVED***:5173",
    "-H", "Access-Control-Request-Method: GET"],
    capture_output=True, text=True, timeout=10)
for line in resp.stdout.split("\n"):
    if "access-control" in line.lower() or "HTTP" in line:
        print(line)

# 2. Create TASK_A
print("\n=== 2. Create Task A ===")
task_a = curl("POST", "/tasks", {
    "title": "canvas smoke source",
    "description": "created by OpenCode smoke test",
    "task_type": "doc-update",
    "priority": 100,
    "dependencies": [],
    "required_capabilities": {},
    "acceptance_check": {"type": "manual"},
    "payload": {"instruction": "No-op smoke task"},
    "created_by": "opencode-test"
})
print(task_a)
task_a_id = json.loads(task_a)["id"]

# 3. Create TASK_B
print("\n=== 3. Create Task B ===")
task_b = curl("POST", "/tasks", {
    "title": "canvas smoke target",
    "description": "created by OpenCode smoke test",
    "task_type": "doc-update",
    "priority": 100,
    "dependencies": [],
    "required_capabilities": {},
    "acceptance_check": {"type": "manual"},
    "payload": {"instruction": "No-op smoke task 2"},
    "created_by": "opencode-test"
})
print(task_b)
task_b_id = json.loads(task_b)["id"]

# 4. Patch TASK_B depends on TASK_A
print("\n=== 4. Patch Dependencies ===")
patch = curl("PATCH", f"/tasks/{task_b_id}", {
    "dependencies": [task_a_id]
})
print(patch)

# 5. Get events
print("\n=== 5. Get Events ===")
events = curl("GET", f"/events?task_id={task_b_id}")
print(events)
events_data = json.loads(events)
print("\nEvent types found:", [e.get("event_type") for e in events_data])
