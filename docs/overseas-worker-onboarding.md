# 海外 Worker 接入指南

> 适用节点：台北、东京、香港、新加坡等境外 ECS。  
> 首次落地：台北节点（2026-06-01）。  
> **Reasonix 只能使用 DeepSeek 官方 API**（`api.deepseek.com`），不走 OpenRouter / 硅基流动。

---

## 架构定位

```
JD-ECS (111.228.42.18)
  ├── Orchestrator  :8000   ← 任务队列，境外 worker 的注册/poll 目标
  └── PostgreSQL    :5432   ← 仅本机访问

台北 ECS  ──┐
东京 ECS  ──┤── 注册 capabilities={international,cloudflare,gcp,...}
香港 ECS  ──┤   只接收匹配自身能力的任务
新加坡 ECS─┘
```

Orchestrator 通过 `required_capabilities` 字段路由任务：创建任务时指定
`"required_capabilities": {"international": true}`，则只有境外 worker 可以接单。

---

## 前提

| 项目 | 要求 |
|------|------|
| Python | 3.11+ |
| Git | 任意版本 |
| 网络 | 能访问 `111.228.42.18:8000`（orchestrator）和 `api.deepseek.com`（Reasonix） |
| DeepSeek API Key | 官方控制台申请，格式 `sk-xxxxxxxx` |

---

## 步骤 1：拉代码 & 建虚拟环境

```bash
git clone <repo-url> /opt/UnionAgents
cd /opt/UnionAgents
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
```

---

## 步骤 2：验证 Orchestrator 可达

```bash
curl http://111.228.42.18:8000/health
# 期望：{"status":"ok","service":"orchestrator","time":"..."}
```

若连接拒绝，检查 JD-ECS 安全组是否已开放入站 TCP 8000。

---

## 步骤 3：配置环境变量

在节点上创建 `/etc/***REMOVED***-worker.env`：

```bash
cat > /etc/***REMOVED***-worker.env << 'EOF'
ORCHESTRATOR_URL=http://111.228.42.18:8000
AGENT_TYPE=reasonix
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxx
WORKER_CAPABILITIES={"international":true,"cloudflare":true,"gcp":true}
MAX_CONCURRENCY=1
POLL_INTERVAL=5
EOF
chmod 600 /etc/***REMOVED***-worker.env
```

> **各节点 capabilities 建议：**
>
> | 节点 | WORKER_CAPABILITIES |
> |------|---------------------|
> | 台北 | `{"international":true,"cloudflare":true,"gcp":true}` |
> | 东京 | `{"international":true,"cloudflare":true,"gcp":true}` |
> | 香港 | `{"international":true,"cloudflare":true,"gcp":true}` |
> | 新加坡 | `{"international":true,"cloudflare":true,"gcp":true}` |
>
> 未来可细化，例如香港加 `"cn_gateway":true`，新加坡加 `"sea_region":true`。

---

## 步骤 4：手动测试启动（确认可用后再配 systemd）

```bash
source /etc/***REMOVED***-worker.env
cd /opt/UnionAgents
source .venv/bin/activate

python -m worker.worker_cli \
  --orchestrator-url "$ORCHESTRATOR_URL" \
  --name "taipei-01" \
  --host-id "taipei-01" \
  --agent-type "$AGENT_TYPE" \
  --capabilities "$WORKER_CAPABILITIES" \
  --max-concurrency "$MAX_CONCURRENCY" \
  --poll-interval "$POLL_INTERVAL" \
  run
```

看到如下日志表示注册成功：

```
INFO worker registered agent_id=<uuid> max_concurrency=1
```

---

## 步骤 5：在 Orchestrator 端验证注册

```bash
curl http://111.228.42.18:8000/agents | python3 -m json.tool
```

确认输出中包含该节点（`name`、`agent_type: "reasonix"`、`capabilities: {...}`）。

---

## 步骤 6：连通测试任务

```bash
TASK=$(curl -sf -X POST http://111.228.42.18:8000/tasks \
  -H "Content-Type: application/json" \
  -d '{
    "title": "taipei connectivity test",
    "task_type": "test",
    "priority": 100,
    "max_attempts": 1,
    "dependencies": [],
    "required_capabilities": {"international": true},
    "acceptance_check": {"type": "command", "command": ["python3", "-c", "print(42)"]},
    "payload": {},
    "created_by": "onboarding"
  }')
echo "$TASK"
TASK_ID=$(echo "$TASK" | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")

# 轮询状态（最多 60s）
for i in $(seq 1 12); do
  STATUS=$(curl -sf "http://111.228.42.18:8000/tasks/$TASK_ID" | python3 -c "import sys,json; print(json.load(sys.stdin)['status'])")
  echo "[$i] $STATUS"
  [ "$STATUS" = "done" ] && echo "PASS" && break
  sleep 5
done
```

输出 `PASS` 表示端到端闭环验证通过。

---

## 步骤 7：systemd 持久化

```bash
cat > /etc/systemd/system/***REMOVED***-worker.service << 'EOF'
[Unit]
Description=UnionAgents Worker (Reasonix)
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/UnionAgents
EnvironmentFile=/etc/***REMOVED***-worker.env
ExecStart=/opt/UnionAgents/.venv/bin/python -m worker.worker_cli \
  --name "taipei-01" \
  --host-id "taipei-01" \
  run
Restart=always
RestartSec=15
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable ***REMOVED***-worker
systemctl start ***REMOVED***-worker
systemctl status ***REMOVED***-worker
```

查看日志：

```bash
journalctl -u ***REMOVED***-worker -f
```

---

## 常见问题

| 现象 | 原因 | 解决 |
|------|------|------|
| `Connection refused` 连 8000 | 安全组未开放或 orchestrator 未启动 | 检查 JD 安全组 + `ss -tlnp \| grep 8000` |
| worker 注册成功但任务永远 `queued` | `required_capabilities` 不匹配 | 确认任务的 `required_capabilities` ⊆ worker 的 `capabilities` |
| Reasonix 报 API 错误 | 使用了非官方端点 | 确认 `DEEPSEEK_API_KEY` 来自 `platform.deepseek.com`，base_url 为 `https://api.deepseek.com` |
| 任务 `failed` 超时 | 网络延迟高 | 适当增大任务 `timeout_seconds` |

---

## 新增节点快速 checklist

- [ ] Python 3.11+ & Git 已安装
- [ ] `curl http://111.228.42.18:8000/health` 返回 200
- [ ] `/etc/***REMOVED***-worker.env` 已创建，`DEEPSEEK_API_KEY` 已填写（官方 key）
- [ ] 手动启动测试通过（步骤 4-5）
- [ ] 连通测试任务状态 `done`（步骤 6）
- [ ] systemd 服务已启用（步骤 7）
- [ ] `curl /agents` 确认在线
