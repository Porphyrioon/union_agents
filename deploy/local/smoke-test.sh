#!/usr/bin/env bash
# OMIMA Tier 0 smoke test
set -euo pipefail

BASE="${BASE:-http://localhost:8000}"
AGENT_ID="smoke-test-$(date +%s)"

echo "=== Tier 0 smoke test ==="
echo ""

# Health
if curl -sf "$BASE/health" | grep -q '"ok"'; then
  echo "PASS  health"
else
  echo "FAIL  health"
  exit 1
fi

# Agent register — response has "agent_id" not "ok"
if curl -sf -X POST "$BASE/agents/register" \
  -H 'Content-Type: application/json' \
  -d "{\"agent_id\":\"$AGENT_ID\",\"capabilities\":[\"smoke\"]}" | grep -q '"agent_id"'; then
  echo "PASS  agent register"
else
  echo "FAIL  agent register"
  exit 1
fi

# Poll
if curl -sf -X POST "$BASE/tasks/poll" \
  -H 'Content-Type: application/json' \
  -d "{\"agent_id\":\"$AGENT_ID\"}" | grep -q '"task"'; then
  echo "PASS  poll"
else
  echo "FAIL  poll"
  exit 1
fi

echo ""
echo "=== All smoke tests passed ==="
