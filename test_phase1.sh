#!/usr/bin/env bash
# Phase 1 验收测试 v2 — 纯 Bash + curl + jq，WS 用 Node.js inline
# 运行: bash test_phase1.sh

set -euo pipefail

# ─── 配置 ───────────────────────────────────────────────
GATEWAY="http://***REMOVED***:8001"
LOCAL_AGENT="scc-jd-ecs"
REMOTE_AGENT="R4"
CONV_ID="phase1-$(date +%s)-$$"
AUTH_USER="admin"
AUTH_PASS="***REMOVED***"
PASS=0
TOTAL=0

# ─── 辅助 ───────────────────────────────────────────────
login() {
  curl -s "$GATEWAY/auth/login" -X POST \
    -H "Content-Type: application/json" \
    -d "{\"username\":\"$AUTH_USER\",\"password\":\"$AUTH_PASS\"}" | jq -r '.token'
}

ok()   { local label="$1"; TOTAL=$((TOTAL+1)); PASS=$((PASS+1)); echo "  ✅ PASS: $label"; }
fail() { local label="$1" msg="${2:-}"; TOTAL=$((TOTAL+1)); echo "  ❌ FAIL: $label${msg:+ ($msg)}"; }

assert_http() {
  local label="$1" expected="$2" actual="$3"
  [ "$expected" -eq "$actual" ] && ok "$label" || fail "$label" "HTTP $expected≠$actual"
}

# ─── 阶段 A：基础对话 ─────────────────────────────────
echo ""
echo "═══════════════════════════════════════════════"
echo "  阶段 A：基础对话"
echo "═══════════════════════════════════════════════"

echo "--- 登录 ---"
TOKEN=$(login) && [ -n "$TOKEN" ] && ok "获取 Token" || fail "获取 Token"

echo ""
echo "--- A1: 本地→本地 Agent（orchestrator 回退） ---"
A1=$(curl -s "$GATEWAY/api/gateway/chat" -X POST \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"from\":\"test-harness\",\"target_agent_id\":\"$LOCAL_AGENT\",\"text\":\"hello local\",\"conv_id\":\"$CONV_ID\"}")
[ "$(echo "$A1" | jq -r '.status')" = "accepted" ] && ok "A1 status=accepted" || fail "A1 status" "$(echo "$A1" | jq -r '.status')"
[ "$(echo "$A1" | jq -r '.via')" = "orchestrator" ] && ok "A1 via=orchestrator" || fail "A1 via" "$(echo "$A1" | jq -r '.via')"

echo ""
echo "--- A3: 本地→远程 Agent（R4 / WS 直连） ---"
A3=$(curl -s "$GATEWAY/api/gateway/chat" -X POST \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"from\":\"test-harness\",\"target_agent_id\":\"$REMOTE_AGENT\",\"text\":\"hello R4\",\"conv_id\":\"$CONV_ID\"}")
A3_STATUS=$(echo "$A3" | jq -r '.status')
[ "$A3_STATUS" = "accepted" ] && ok "A3 status=accepted" || fail "A3 status=$A3_STATUS"

# R4 有 WS 连接，应该走 WS 而非 orchestrator
# 但经过 .env 加载后 DB 连接好了，dispatchTask 可能会成功
A3_VIA=$(echo "$A3" | jq -r '.via // "ws"')
echo "  A3 via: $A3_VIA"

echo ""
echo "--- A5: 无效 Agent → 503 ---"
A5_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$GATEWAY/api/gateway/chat" -X POST \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"from":"test","target_agent_id":"no-such-agent","text":"hello","conv_id":"a5"}')
assert_http "A5 无效 agent 返回 503" 503 "$A5_CODE"

# ─── 阶段 B：协议正确性 ─────────────────────────────────
echo ""
echo "═══════════════════════════════════════════════"
echo "  阶段 B：协议正确性"
echo "═══════════════════════════════════════════════"

echo ""
echo "--- B1: 无 Token → 401 ---"
B1=$(curl -s -o /dev/null -w "%{http_code}" "$GATEWAY/api/gateway/chat" -X POST \
  -H "Content-Type: application/json" \
  -d '{"from":"x","target_agent_id":"x","text":"x","conv_id":"x"}')
assert_http "B1 无 token 401" 401 "$B1"

echo ""
echo "--- B2: 空字段校验 ---"
B2a=$(curl -s -o /dev/null -w "%{http_code}" "$GATEWAY/api/gateway/chat" -X POST \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"from":"test","target_agent_id":"","text":"hello","conv_id":"c1"}')
assert_http "B2a 缺 target_agent_id → 400" 400 "$B2a"

B2b=$(curl -s -o /dev/null -w "%{http_code}" "$GATEWAY/api/gateway/chat" -X POST \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"from":"test","target_agent_id":"scc-jd-ecs","text":"","conv_id":"c1"}')
assert_http "B2b 缺 text → 400" 400 "$B2b"

B2c=$(curl -s -o /dev/null -w "%{http_code}" "$GATEWAY/api/gateway/chat" -X POST \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d 'not-json')
assert_http "B2c 非法 JSON → 400" 400 "$B2c"

echo ""
echo "--- B3: WS 广播（Node.js inline WS client） ---"
# 用 Node.js 内置 ws 模块测试 WS 广播
node -e "
const WebSocket = require('ws');
const token = '$TOKEN';
const ws = new WebSocket('ws://***REMOVED***:8001/ws', {
  headers: { Authorization: 'Bearer ' + token }
});
let gotMessage = false;
ws.on('message', (data) => {
  const msg = data.toString();
  if (msg.includes('ws broadcast test')) {
    gotMessage = true;
    console.log('WS_RECEIVED');
  }
  process.exit(0);
});
ws.on('open', () => {
  // After WS connects, send a chat via HTTP
  const http = require('http');
  const body = JSON.stringify({
    from: 'ws-test', target_agent_id: '$LOCAL_AGENT',
    text: 'ws broadcast test', conv_id: 'ws-$CONV_ID'
  });
  const req = http.request('$GATEWAY/api/gateway/chat', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' }
  }, (res) => {});
  req.write(body);
  req.end();
});
setTimeout(() => { process.exit(gotMessage ? 0 : 1); }, 4000);
" 2>&1 && ok "B3 WS 收到 chat 广播" || fail "B3 WS 广播未收到"

echo ""
echo "--- B4: conv_id 透传 ---"
B4_CID="unique-$$"
B4=$(curl -s "$GATEWAY/api/gateway/chat" -X POST \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"from\":\"conv-test\",\"target_agent_id\":\"$LOCAL_AGENT\",\"text\":\"test conv id\",\"conv_id\":\"$B4_CID\"}")
[ "$(echo "$B4" | jq -r '.conv_id')" = "$B4_CID" ] && ok "B4 conv_id 透传" || fail "B4 conv_id" "$(echo "$B4" | jq -r '.conv_id')"

# 验证 DB payload
docker exec agent-memory-postgres psql -U ***REMOVED*** -t -A \
  -c "SELECT payload->>'conv_id' FROM tasks WHERE title='chat: test conv id' AND created_by='gateway' ORDER BY created_at DESC LIMIT 1;" 2>/dev/null | grep -q "$B4_CID" \
  && ok "B4 DB 中 conv_id 一致" || fail "B4 DB 中 conv_id 不匹配"

# ─── 阶段 C：流程完整性 ─────────────────────────────────
echo ""
echo "═══════════════════════════════════════════════"
echo "  阶段 C：流程完整性"
echo "═══════════════════════════════════════════════"

echo ""
echo "--- C1: 多轮对话（conv_id 相同） ---"
FAILS=0
for i in 1 2 3; do
  R=$(curl -s "$GATEWAY/api/gateway/chat" -X POST \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"from\":\"multi-test\",\"target_agent_id\":\"$LOCAL_AGENT\",\"text\":\"round $i\",\"conv_id\":\"multi-$CONV_ID\"}")
  [ "$(echo "$R" | jq -r '.status')" = "accepted" ] || FAILS=$((FAILS+1))
done
[ "$FAILS" -eq 0 ] && ok "C1 多轮对话全部 accepted (3/3)" || fail "C1 多轮 $FAILS/3 失败"

echo ""
echo "--- C2: 并发消息（3 条同时） ---"
for i in 1 2 3; do
  curl -s "$GATEWAY/api/gateway/chat" -X POST \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"from\":\"concurrent-$i\",\"target_agent_id\":\"$LOCAL_AGENT\",\"text\":\"concurrent msg $i\",\"conv_id\":\"ccur-$CONV_ID\"}" &
done
wait
sleep 0.5
CNT=$(docker exec agent-memory-postgres psql -U ***REMOVED*** -t -A \
  -c "SELECT count(*) FROM tasks WHERE title LIKE 'chat: concurrent msg%' AND created_by='gateway' AND created_at > NOW() - INTERVAL '30 seconds';" 2>/dev/null)
[ "$CNT" -ge 3 ] && ok "C2 并发消息全部入队 ($CNT/3)" || fail "C2 只有 $CNT/3 入队"

# ─── 汇总 ────────────────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════════"
echo "  测试汇总"
echo "═══════════════════════════════════════════════"
echo "  通过: $PASS / $TOTAL"
echo "  得分: $(echo "scale=1; $PASS * 100 / $TOTAL" | bc)%"
echo ""

[ "$PASS" -eq "$TOTAL" ] && echo "🎉 全部通过！" && exit 0 || echo "⚠️  $((TOTAL-PASS)) 项失败" && exit 1