#!/usr/bin/env python3
"""老何 agent poll loop — Hermes 接入 UnionAgents 任务管道"""
import json, os, sys, time, urllib.request

ORCHESTRATOR = os.environ.get("ORCHESTRATOR_URL", "http://localhost:8000")
AGENT_ID = os.environ.get("AGENT_ID", "d9c67970-bfec-4e82-a7de-9422b225787e")
POLL_INTERVAL = int(os.environ.get("POLL_INTERVAL", "30"))
MAX_CONCURRENT = 1

def api(method, path, data=None):
    url = f"{ORCHESTRATOR}{path}"
    body = json.dumps(data).encode() if data else None
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"}, method=method)
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read())

def heartbeat():
    try:
        api("POST", f"/agents/{AGENT_ID}/heartbeat")
        return True
    except Exception as e:
        print(f"[heartbeat] fail: {e}")
        return False

def poll():
    try:
        return api("POST", "/tasks/poll", {
            "agent_id": AGENT_ID,
            "agent_capabilities": {
                "agent": "generic", "generic": True,
                "review": True, "audit": True, "planning": True
            },
            "max_concurrency": MAX_CONCURRENT
        })
    except urllib.error.HTTPError as e:
        if e.code == 404 or e.code == 409:
            return None
        print(f"[poll] HTTP {e.code}: {e.read().decode()[:200]}")
        return None
    except Exception as e:
        print(f"[poll] fail: {e}")
        return None

def main():
    print(f"老何 agent poll loop started. agent_id={AGENT_ID} interval={POLL_INTERVAL}s")
    while True:
        heartbeat()
        task = poll()
        if task and task.get("task"):
            t = task["task"]
            print(f"[task] {t.get('id','?')[:8]} | {t.get('title','')[:60]} | status={t.get('status')}")
            # TODO: actual task execution via Hermes
        time.sleep(POLL_INTERVAL)

if __name__ == "__main__":
    main()
