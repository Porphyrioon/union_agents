# UnionAgents 运行手册

> MVP v0.1.0 — 环境搭建、启动、创建任务、查看状态的完整操作手册。

---

## 1. 环境要求

| 组件 | 版本/说明 |
|------|----------|
| Python | 3.11+ |
| PostgreSQL | 15+（需 `pgcrypto` 扩展） |
| pip | 最新版 |

---

## 2. 数据库初始化

### 2.1 创建数据库

```bash
createdb ***REMOVED***
```

或通过 `psql`：

```sql
CREATE DATABASE ***REMOVED***;
```

### 2.2 执行 Migration

```bash
cd UnionAgents
python migrations/apply_migrations.py
```

这会执行 `migrations/001_initial_schema.sql`，创建 5 张表：

- `agents` — Worker 注册信息
- `tasks` — 任务定义与状态
- `task_attempts` — 每次执行尝试记录
- `artifacts` — 产物元数据
- `events` — 事件日志

### 2.3 设置环境变量

```bash
# Linux / macOS
export DATABASE_URL="postgresql://user:password@localhost:5432/***REMOVED***"

# Windows PowerShell
$env:DATABASE_URL="postgresql://user:password@localhost:5432/***REMOVED***"
```

---

## 3. 启动 Orchestrator

```bash
cd UnionAgents
python -m uvicorn orchestrator.main:app --host 0.0.0.0 --port 8000
```

验证健康检查：

```bash
curl http://***REMOVED***:8000/health
# {"status":"ok","service":"orchestrator","time":"..."}
```

Orchestrator 启动后会自动运行后台 Scanner（每 60s 扫描一次过期租约/限流解除/重试排队）。

---

## 4. 启动 Worker

### 4.1 注册 Worker（获取 agent_id）

```bash
python -m worker.worker_cli register \
  --orchestrator-url http://***REMOVED***:8000 \
  --name worker-01 \
  --agent-type generic
```

输出示例：

```json
{
  "agent_id": "a1b2c3d4-..."
}
```

### 4.2 启动 Poll 循环

```bash
python -m worker.worker_cli run \
  --orchestrator-url http://***REMOVED***:8000 \
  --name worker-01 \
  --agent-type generic \
  --max-concurrency 1 \
  --poll-interval 5
```

Worker 会持续轮询 `/tasks/poll`，领取任务后自动启动心跳守护线程，执行结束后报告验收结果。

---

## 5. 创建任务

```bash
curl -X POST http://***REMOVED***:8000/tasks \
  -H "Content-Type: application/json" \
  -d '{
    "title": "运行单元测试",
    "description": "对项目运行 pytest 并检查结果",
    "task_type": "test",
    "priority": 100,
    "max_attempts": 3,
    "acceptance_check": {
      "type": "command",
      "command": ["python", "-m", "pytest", "-q"],
      "expected_exit_code": 0,
      "timeout_seconds": 120
    }
  }'
```

返回完整的 task 对象（含 `id` 和 `status: "queued"`）。

### 5.1 Acceptance Check 类型

| type | 说明 | 配置 |
|------|------|------|
| `command` | 执行命令，检查 exit code | `command: [list]`, `expected_exit_code`, `cwd`, `timeout_seconds` |
| `file_exists` | 检查文件/glob 存在 | `paths: [list]`, `mode: "all"\|"any"` |
| `manual` | 人工验收 | 无需额外配置，直接进入 `needs_review` |

---

## 6. 查看任务状态

### 6.1 单个任务

```bash
curl http://***REMOVED***:8000/tasks/{task_id}
```

### 6.2 任务列表（按状态过滤）

```bash
# 所有排队中的任务
curl "http://***REMOVED***:8000/tasks?status=queued"

# 所有已完成的任务
curl "http://***REMOVED***:8000/tasks?status=done"
```

### 6.3 查看注册的 Worker

```bash
curl http://***REMOVED***:8000/agents
```

---

## 7. 取消任务

```bash
curl -X POST http://***REMOVED***:8000/tasks/{task_id}/cancel
```

终态（`done` / `failed_final` / `cancelled`）的任务不可取消，会返回 409。

---

## 8. 端到端 Demo

```bash
python examples/run_demo.py
```

脚本自动完成：启动 Orchestrator → 注册 Worker → 创建 Demo 任务 → Worker 领取执行 → 验收通过 → 确认 `done`。

---

## 9. 运行测试

```bash
# 单元测试（无需数据库）
pytest tests/test_failure_modes.py -v -k "not (blocked_auth or blocked_rate_limit or timeout_silent)"

# 集成测试（需要 DATABASE_URL + 运行中的 Orchestrator）
pytest tests/test_failure_modes.py -v
```

---

## 10. 状态速查

| 状态 | 含义 | 下一步 |
|------|------|--------|
| `queued` | 等待 Worker 领取 | Worker poll → `leased` |
| `leased` | Worker 已领取 | heartbeat → `running` |
| `running` | 执行中 | complete → `done` 或 fail → 各种 blocked |
| `blocked_auth` | 认证失败 | 更新密钥后 Scanner → `queued` |
| `blocked_rate_limit` | 限流 | `blocked_until` 到达后 Scanner → `queued` |
| `timeout_silent` | Worker 掉线 | Scanner 确认后 → `queued` |
| `failed_retryable` | 可重试失败 | Scanner 退避后 → `queued` |
| `needs_review` | 需人工判定 | 人工 → `queued` 或 `cancelled` |
| `done` | ✅ 终态 | — |
| `failed_final` | ❌ 终态 | — |
| `cancelled` | ❌ 终态 | — |
