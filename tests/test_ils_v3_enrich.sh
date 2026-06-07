#!/bin/bash
# ILS v3.0 Pre-Intake 全链路测试
# 测试 POST /iron-law/enrich 端点

BASE="http://***REMOVED***:8000"
PASS=0
FAIL=0

check() {
    local name="$1"
    local expected_risk="$2"
    local min_ambiguity="$3"
    local resp
    resp=$(curl -s -X POST "$BASE/iron-law/enrich" \
        -H "Content-Type: application/json" \
        -d "{\"raw_text\": \"$4\", \"user_id\": \"test\", \"project\": \"omima\"}")
    
    local actual_risk=$(echo "$resp" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['risk_level'])")
    local ambiguity_count=$(echo "$resp" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d['ambiguity_flags']))")
    local enriched=$(echo "$resp" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['enriched'])")
    
    if [ "$actual_risk" = "$expected_risk" ] && [ "$ambiguity_count" -ge "$min_ambiguity" ]; then
        echo "✅ $name — risk=$actual_risk, ambiguities=$ambiguity_count"
        PASS=$((PASS + 1))
    else
        echo "❌ $name — expected risk=$expected_risk (got $actual_risk), min_ambiguity=$min_ambiguity (got $ambiguity_count)"
        FAIL=$((FAIL + 1))
    fi
}

echo "=== ILS v3.0 Pre-Intake 全链路测试 ==="
echo ""

# Test 1: Vague pronoun
check "Vague pronoun" "low" 1 \
    "帮我把那个服务的端口改一下"

# Test 2: High risk + compound
check "High risk compound" "high" 2 \
    "把数据库删了重建，然后改一下那个端口，顺便把密码也换了"

# Test 3: Clear low-risk
check "Clear low-risk" "low" 0 \
    "创建一个 /health 端点返回 ok"

# Test 4: Missing target only
check "Missing target" "low" 1 \
    "帮我改一下"

# Test 5: High risk delete
check "High risk delete" "high" 1 \
    "把那个文件删了"

# Test 6: English vague
check "English vague" "low" 0 \
    "fix the port issue on that service"

# Test 7: Compound + risk (restart service is flagged as high risk)
check "Compound + restart risk" "high" 2 \
    "先改配置，然后重启服务，接着验证日志，最后通知用户"

# Test 8: Degraded mode (verify endpoint exists even without RAG)
check "Short message" "low" 0 \
    "ok"

echo ""
echo "=== Results: $PASS passed, $FAIL failed ==="
[ "$FAIL" -eq 0 ] && exit 0 || exit 1
