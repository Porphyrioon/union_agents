# 无影云 Worker 接入指令

> 在每台无影云机器上依次执行以下步骤。

---

## 前提

- 机器能访问 ECS Orchestrator 地址（确认网络可达）
- Python 3.11+ 已安装
- Git 已安装

---

## 步骤 1：拉代码

```bash
git clone <repo-url> /opt/UnionAgents
cd /opt/UnionAgents
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e .
```

---

## 步骤 2：验证 Orchestrator 可达

```bash
curl http://<ECS-IP>:8000/health
# 期望：{"status":"ok","service":"orchestrator","time":"..."}
```

---

## 步骤 3：注册 + 启动 Worker

把 `<WORKER_NAME>` 替换成这台机器的标识（如 `wuying-sh-01`），`<AGENT_TYPE>` 替换成 `reasonix` 或 `codewhile`：

```bash
export ORCHESTRATOR_URL=http://<ECS-IP>:8000
export DATABASE_URL=postgresql://***REMOVED***:***REMOVED***@<ECS-IP>:5432/***REMOVED***
export AGENT_TYPE=<AGENT_TYPE>

python -m worker.worker_cli run \
  --orchestrator-url "$ORCHESTRATOR_URL" \
  --name "<WORKER_NAME>" \
  --agent-type "$AGENT_TYPE" \
  --max-concurrency 1 \
  --poll-interval 5
```

---

## 步骤 4：验证注册成功

在任意可访问 Orchestrator 的机器上：

```bash
curl http://<ECS-IP>:8000/agents | python -m json.tool
```

确认输出中包含刚注册的 Worker（`name` + `agent_type` + `status: "online"`）。

---

## 步骤 5：验证心跳

等待 30s 后再次查看 agents，确认 `last_heartbeat_at` 时间在 30s 以内。

```bash
curl http://<ECS-IP>:8000/agents | python -m json.tool | grep last_heartbeat_at
```

---

## 步骤 6（可选）：发一个测试任务验证闭环

```bash
curl -X POST http://<ECS-IP>:8000/tasks \
  -H "Content-Type: application/json" \
  -d '{
    "title": "wuying connectivity test",
    "task_type": "test",
    "acceptance_check": {"type": "command", "command": ["python", "-c", "print(1)"]}
  }'
```

然后用返回的 `task_id` 轮询状态：

```bash
curl http://<ECS-IP>:8000/tasks/<task_id> | python -m json.tool | grep status
```

期望最终出现 `"status": "done"`。

---

## systemd 持久化（生产必备）

```bash
sudo tee /etc/systemd/system/***REMOVED***-worker.service << 'EOF'
[Unit]
Description=UnionAgents Worker
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/UnionAgents
Environment="ORCHESTRATOR_URL=http://<ECS-IP>:8000"
Environment="AGENT_TYPE=<AGENT_TYPE>"
ExecStart=/opt/UnionAgents/.venv/bin/python -m worker.worker_cli run \
  --name "<WORKER_NAME>" \
  --agent-type "<AGENT_TYPE>" \
  --max-concurrency 1 \
  --poll-interval 5
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable ***REMOVED***-worker
sudo systemctl start ***REMOVED***-worker
sudo systemctl status ***REMOVED***-worker
```
