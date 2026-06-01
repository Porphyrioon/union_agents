# Handoff to Codex：AWS 香港节点 Worker 部署

**日期：** 2026-06-01  
**来自：** Claude  
**任务：** 启动 AWS 香港 EC2 实例，部署 UnionAgents Reasonix Worker

---

## 背景

UnionAgents 是一个分布式多智能体任务调度系统：

- **Orchestrator**（任务队列）运行在 JD-ECS `111.228.42.18:8000`，已对外开放 TCP 8000
- **Worker** 是无状态 poll 进程：注册 → 轮询任务 → 执行 → 上报结果
- 香港节点定位：**海外 Worker**，接收需要 `international / cloudflare / gcp` 能力的任务

台北 UCloud 磁盘 100% 满已排除；阿里云香港已释放。AWS 香港是当前最优候选。

---

## Step 0：启动 EC2 实例

去 AWS 控制台 → EC2 → Instances → ap-east-1（香港），找到那台停止的实例，**Start instance**。

等实例状态变为 `running`，拿到公网 IP，然后继续。

---

## Step 1：确认机器状态

SSH 进去后检查：

```bash
df -h /          # 根分区至少要有 3GB 可用
free -m          # 至少 300MB 可用内存
python3 --version  # 需要 3.11+
```

如果 Python < 3.11：

```bash
# Ubuntu/Debian
sudo apt update && sudo apt install -y python3.11 python3.11-venv
```

---

## Step 2：确认能到 Orchestrator

```bash
curl http://111.228.42.18:8000/health
# 期望：{"status":"ok","service":"orchestrator","time":"..."}
```

---

## Step 3：拉代码 & 安装

```bash
git clone <repo-url> /opt/UnionAgents
cd /opt/UnionAgents
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
```

> 已有旧版本则 `cd /opt/UnionAgents && git pull && pip install -e .`

---

## Step 4：写环境变量文件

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

> `DEEPSEEK_API_KEY` 必须是 DeepSeek **官方** API key（`platform.deepseek.com`），不能用 OpenRouter / 硅基流动。

---

## Step 5：手动测试启动

```bash
source /etc/***REMOVED***-worker.env
cd /opt/UnionAgents && source .venv/bin/activate

python -m worker.worker_cli \
  --orchestrator-url "$ORCHESTRATOR_URL" \
  --name "hk-aws-01" \
  --host-id "hk-aws-01" \
  --agent-type reasonix \
  --capabilities '{"international":true,"cloudflare":true,"gcp":true}' \
  --poll-interval 5 \
  run
```

看到这行表示注册成功：
```
INFO worker registered agent_id=<uuid> max_concurrency=1
```

---

## Step 6：验证注册

```bash
curl http://111.228.42.18:8000/agents | python3 -m json.tool | grep -A5 hk-aws-01
```

确认 `"status": "online"` 且 `"capabilities"` 包含 `international`。

---

## Step 7：systemd 持久化

```bash
cat > /etc/systemd/system/***REMOVED***-worker.service << 'EOF'
[Unit]
Description=UnionAgents Worker (Reasonix - HK AWS)
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/UnionAgents
EnvironmentFile=/etc/***REMOVED***-worker.env
ExecStart=/opt/UnionAgents/.venv/bin/python -m worker.worker_cli \
  --name "hk-aws-01" \
  --host-id "hk-aws-01" \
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

---

## 完成后反馈给 Claude

1. 实例规格（vCPU / 内存 / 磁盘）
2. `curl http://111.228.42.18:8000/agents` 的输出
3. 有没有报错

Claude 来做收尾：跑连通测试任务，确认端到端闭环。

---

## 参考

- 通用海外接入文档：`docs/overseas-worker-onboarding.md`
- worker CLI 参数：`worker/worker_cli.py`
