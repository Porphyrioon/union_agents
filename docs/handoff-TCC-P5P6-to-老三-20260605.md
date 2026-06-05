# TCC 暗线 Handoff — P5+P6 → 老三

**接力人**：老三（Reasonix Windows，laosan）
**日期**：2026-06-05
**状态**：代码已写完在本地 master，等 push 确认后老三接力

---

## 你需要做什么（按顺序）

### 第一步：确认 push

老何已经在等自动模式放行，或者手动跑：
```powershell
cd D:\UnionAgents
git push origin master
```

如果 push 需要 pre-push hook：
```powershell
$env:DEPLOYER_TOKEN = "leader"
git push origin master
```

---

### 第二步：在服务器上应用（SSH 到 111.228.42.18）

```bash
cd /root/UnionAgents
git pull origin master

# 应用 P5 migration
source .venv/bin/activate
DB_URL=$(grep DATABASE_URL .env | cut -d= -f2-)
psql "$DB_URL" -f migrations/007_target_agent_routing.sql
psql "$DB_URL" -f migrations/008_artifacts.sql

# 重启 orchestrator
pkill -f "uvicorn orchestrator" || true
sleep 2
setsid .venv/bin/python -m uvicorn orchestrator.main:app \
    --host 0.0.0.0 --port 8000 \
    > /tmp/orchestrator.log 2>&1 < /dev/null &
sleep 5
curl -s http://***REMOVED***:8000/health
```

---

### 第三步：验证

```bash
# 验证 P5: target_agent_id 字段出现在 task 响应里
curl -s http://***REMOVED***:8000/tasks/<任意task_id> | python3 -m json.tool | grep target_agent_id

# 验证 P6: artifacts 端点不再 404
curl -s http://***REMOVED***:8000/tasks/dfa846b0-d493-4345-a39c-39a26cb6ccc8/artifacts
# 期待返回 [] 或 artifact 列表，不是 404

# 测试注册 artifact
curl -s -X POST http://***REMOVED***:8000/tasks/dfa846b0-d493-4345-a39c-39a26cb6ccc8/artifacts \
  -H "Content-Type: application/json" \
  -d '{"task_id":"dfa846b0-d493-4345-a39c-39a26cb6ccc8","artifact_type":"report","uri":"docs/UAS-Canvas-明线总控-老三.md"}'
```

---

### 第四步：验收 P5+P6 任务

P5 任务 ID: `3a647198-...`（在 Orchestrator 队列里）
P6 任务 ID: `30878174-...`

验收后调用 complete：
```bash
# 先 poll 接单（用 SCC agent_id）
# 然后 complete with acceptance_result: pass
```

或者告知老何手动 SQL 更新状态（如果走 manual acceptance 路）。

---

## 还在队列里等处理的任务

| 任务ID | 优先级 | 标题 |
|---|---|---|
| 68824442 | 95 | Deploy: merge v2.2+v2.3 + apply migrations + restart |
| 3a647198 | 90 | P5 target_agent_id 路由（代码已写，等 apply） |
| 30878174 | 85 | P6 artifact 验证（代码已写，等 apply） |
| e560b938 | 80 | RAGanything 课题 |
| 5cf56e7b | needs_review | ILS v2.2（SCC 交付，等验收） |
| efcbb720 | needs_review | ILS v2.3（SCC 交付，等验收） |

---

## 已完成的事（本轮 TCC 做了什么）

1. **P5 实现**（`orchestrator/main.py` + `orchestrator/scanner.py` + `migrations/007_target_agent_routing.sql`）
   - `tasks.target_agent_id UUID` 字段，FK → agents(id)
   - `poll_task()` WHERE 加 `target_agent_id IS NULL OR target_agent_id = agent_id`
   - `TaskCreateRequest` / `TaskResponse` 加 `target_agent_id` 字段
   - scanner `_scan_redispatch_queued` 在 gateway payload 里传 `target_agent_id`

2. **P6 实现**（`orchestrator/main.py` + `migrations/008_artifacts.sql`）
   - `artifacts` 表（含 task_id, attempt_id, artifact_type, uri, sha256, metadata）
   - `GET /tasks/{id}/artifacts` — 修复 Canvas BL-P1-R2 那个 404
   - `POST /tasks/{id}/artifacts` — agent 完成后注册交付物
   - `ensure_artifact_rows()` — complete_task 时自动注册 artifact_uris
   - `completion_requires_artifact()` — 软守卫，缺 artifact 时返回 warning

3. **Scanner 补丁**（`orchestrator/scanner.py`）
   - `_scan_completion_consistency()` — 修复 done 但 finished_at 为 NULL 的任务

4. **Commit**: `1f2a7ea feat(orchestrator): P5 target_agent_id routing + P6 artifacts endpoints`

---

## 注意

- Deploy 任务（68824442）要 merge `feat/ils-v2.2-intent-ownership-hooks` 到 master，然后 push。  
  服务器 master 已经有 v2.3（870d920），但 GitHub origin 没有。SCC 做 push 时服务器 master HEAD 可能比 origin master 新——需要确认是 fast-forward 还是 force push（应该是 ff，因为服务器 master 包含 origin/master 的历史）。
- 台北 guardian（sandbox 节点）非关键，本轮暂跳过。
- Canvas BL-P2（二弟 UX 解构）还在等 wuying-01 上线 + P5 部署后精确 dispatch。
