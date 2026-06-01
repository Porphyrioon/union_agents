#!/usr/bin/env bash
# 分步手动验证 orchestrator + worker poll 流程

set -e
cd /root/UnionAgents
DB="postgresql://***REMOVED***:***REMOVED***@***REMOVED***:5432/***REMOVED***"
VENV=".venv/bin/python"

echo "=== 1. 停掉旧的 orchestrator ==="
pkill -f "uvicorn orchestrator.main" 2>/dev/null || true
sleep 1

echo "=== 2. 启动 orchestrator ==="
DATABASE_URL="$DB" $VENV -m uvicorn orchestrator.main:app \
    --host ***REMOVED*** --port 8000 > /tmp/orch_debug.log 2>&1 &
ORCH_PID=$!
echo "orchestrator pid=$ORCH_PID"
sleep 3

echo "=== 3. health check ==="
curl -sf http://***REMOVED***:8000/health || { echo "FAIL: orchestrator not up"; cat /tmp/orch_debug.log; kill $ORCH_PID; exit 1; }

echo ""
echo "=== 4. 注册 agent ==="
AGENT=$(curl -sf -X POST http://***REMOVED***:8000/agents/register \
    -H 'Content-Type: application/json' \
    -d '{"name":"dbg-worker","agent_type":"generic","host_id":"dbg-host","os":"linux","available_commands":["python3"],"workspace_root":"/root/UnionAgents","max_concurrency":1,"network_capabilities":[],"capabilities":{}}')
echo "$AGENT"
AGENT_ID=$(echo "$AGENT" | python3 -c "import sys,json; print(json.load(sys.stdin)['agent_id'])")
echo "agent_id=$AGENT_ID"

echo ""
echo "=== 5. 创建任务 ==="
TASK=$(curl -sf -X POST http://***REMOVED***:8000/tasks \
    -H 'Content-Type: application/json' \
    -d '{"title":"debug task","description":"manual debug","task_type":"demo","priority":100,"max_attempts":3,"dependencies":[],"required_capabilities":{},"acceptance_check":{"type":"command","command":["python3","-c","print(42)"]},"payload":{},"created_by":"debug"}')
echo "$TASK" | python3 -m json.tool 2>/dev/null | head -10
TASK_ID=$(echo "$TASK" | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
echo "task_id=$TASK_ID"

echo ""
echo "=== 6. poll 任务 ==="
POLL=$(curl -sf -X POST http://***REMOVED***:8000/tasks/poll \
    -H 'Content-Type: application/json' \
    -d "{\"agent_id\":\"$AGENT_ID\"}")
echo "$POLL" | python3 -m json.tool 2>/dev/null | head -20

echo ""
echo "=== 7. 任务当前状态 ==="
curl -sf "http://***REMOVED***:8000/tasks/$TASK_ID" | python3 -c "import sys,json; d=json.load(sys.stdin); print('status:', d['status'])"

echo ""
echo "=== orchestrator 日志 ==="
cat /tmp/orch_debug.log

kill $ORCH_PID 2>/dev/null || true
