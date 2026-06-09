# UnionAgents Runbook — 故障应急手册

> 最后更新: 2026-06-10  
> 维护者: Hermes Agent  
> 服务器: JD-ECS (111.228.42.18)

---

## 1. 服务清单

| 服务 | systemd unit | 端口 | 健康检查 |
|------|-------------|------|---------|
| Orchestrator | `***REMOVED***-orchestrator` | 8000 | `curl http://***REMOVED***:8000/health` |
| Gateway | `***REMOVED***-gateway-go` | 8001 | `curl http://***REMOVED***:8001/health` |
| OB (Operation Bridge) | `ua-ob` | 19800 | `curl http://***REMOVED***:19800/health` |
| PostgreSQL | Docker `agent-memory-postgres` | 5432 | `docker exec agent-memory-postgres pg_isready` |
| ILS Daemon | `ils daemon` 进程 | — | `ps aux | grep "ils daemon"` |
| Git Daemon | `git-daemon` | 9418 | `git ls-remote git://***REMOVED***:9418/ua-workspaces.git` |
| Prometheus | Docker `agent-memory-prometheus` | 9090 | `curl http://***REMOVED***:9090/-/healthy` |
| Nginx | `nginx` | 80, 3389 | `curl http://***REMOVED***/` |

## 2. 常用命令

### 全部重启
```bash
systemctl restart ***REMOVED***-orchestrator ***REMOVED***-gateway-go ua-ob nginx
```

### 看日志
```bash
# orchestrator
journalctl -u ***REMOVED***-orchestrator -f

# gateway
journalctl -u ***REMOVED***-gateway-go -f

# OB
journalctl -u ua-ob -f
```

### 数据库直连
```bash
docker exec agent-memory-postgres psql -U ***REMOVED*** -d ***REMOVED***
```

## 3. 故障场景

### 3.1 OB 页面打不开 (19800)
```bash
systemctl status ua-ob
curl http://***REMOVED***:19800/health
# 如果挂了: systemctl restart ua-ob
```

### 3.2 Agent 不上线
```bash
# 查看 agent 列表
curl http://***REMOVED***:8000/agents

# 看 orchestrator 日志里的 heartbeat
journalctl -u ***REMOVED***-orchestrator | grep heartbeat | tail -20

# 如果 agent 状态是 offline 且有 circuit breaker 警告:
# agent 需要重启 ils daemon 或 node agent
```

### 3.3 OB 发消息无回复
```bash
# 1. 检查 gateway 是否连接
journalctl -u ***REMOVED***-gateway-go | grep "ws disconnected\|ws connected" | tail -10

# 2. 检查任务是否创建
curl http://***REMOVED***:8000/tasks/stats
# 如果 queued 堆积 → agent 没拉取

# 3. 检查 chat:reply 是否触发
journalctl -u ***REMOVED***-orchestrator | grep "chat:reply"

# 4. 重启服务
systemctl restart ***REMOVED***-orchestrator ***REMOVED***-gateway-go ua-ob
```

### 3.4 Gateway 返回 401
```bash
# 密码在 OB systemd 环境变量里
systemctl cat ua-ob | grep UA_AUTH_PASSWORD
```

### 3.5 磁盘满了
```bash
df -h /
# 清理 docker 垃圾: docker system prune -a
# 清理 journal: journalctl --vacuum-size=500M
```

## 4. 编译部署

### 编译
```bash
cd /root/***REMOVED***-go
go build -o bin/orchestrator ./cmd/orchestrator/
go build -o bin/gateway ./cmd/gateway/
go build -o bin/ils ./cmd/ils/
```

### 部署
```bash
systemctl stop ***REMOVED***-orchestrator ***REMOVED***-gateway-go
cp bin/orchestrator /root/***REMOVED***-go/bin/orchestrator
cp bin/gateway /usr/local/bin/***REMOVED***-gateway-go
systemctl start ***REMOVED***-orchestrator ***REMOVED***-gateway-go
```

## 5. 监控

- Prometheus: `http://111.228.42.18:9090`
- Metrics: `http://***REMOVED***:8000/metrics` (orchestrator)

### 手动检查指标
```bash
curl http://***REMOVED***:8000/metrics
# ua_tasks_total — 各状态任务数
# ua_agents_total / ua_agents_online — agent 数量
```

### 添加 Prometheus scrape target
编辑 Prometheus 配置（需要在容器内）：
```yaml
- job_name: "***REMOVED***_orchestrator"
  metrics_path: "/metrics"
  static_configs:
    - targets: ["host.docker.internal:8000"]
```

## 6. 关键路径

```
OB (19800) → Gateway WS (8001/3389) → HTTP fallback → Orchestrator (8000)
                                                              ↓
Agent ← poll ← Orchestrator DB ← task created
   ↓
Agent 执行 → complete task → Orchestrator
   ↓
chat:reply broadcast → Gateway → OB WS → OB 页面显示
```

## 7. 告警阈值

| 指标 | 正常 | 警告 | 严重 |
|------|------|------|------|
| queued tasks | 0-5 | >10 | >50 |
| agents online | 3+ | 1-2 | 0 |
| task completion time | <2min | 2-5min | >10min |
| 磁盘使用 | <80% | >85% | >95% |
