# UnionAgents MVP — 交付摘要

> 交付日期：2026-06  
> 验收人：Claude Code（T19 端到端）  
> 实施：Codex（T01-T21 代码）+ Reasonix（Sprint 3-4 Leader 调度）

---

## 验收结果

| 验收项 | 结果 |
|--------|------|
| `python examples/run_demo.py` | ✅ DEMO PASSED — 完整生命周期 `queued → leased → running → done` |
| `pytest tests/test_failure_modes.py -v` | ✅ 12 passed, 0 failed |

---

## 系统架构

```
┌─────────────┐     REST API      ┌──────────────────┐
│  Worker      │ ◄──────────────► │  Orchestrator     │
│  (任意机器)   │   poll/heartbeat  │  (ECS 中心节点)   │
│  worker_cli  │   complete/fail   │  FastAPI + PG     │
└─────────────┘                   └──────────────────┘
       │                                  │
       │ pull-based (穿透内网)              │ 60s Scanner
       ▼                                  ▼
  执行任务 + 验收                   超时检测 / 限流解除 / 重试排队
```

---

## 部署拓扑

| 组件 | 位置 | 说明 |
|------|------|------|
| PostgreSQL | ECS agent-memory-postgres 容器 | 复用现有容器，新建 `***REMOVED***` 库 |
| Orchestrator | ECS `/root/UnionAgents` | FastAPI :8000，systemd 管理 |
| Worker (codewhile) | 对应云主机 | `worker_cli run --agent-type codewhile` |
| Worker (reasonix) | 对应云主机 | `worker_cli run --agent-type reasonix` |
| Worker (wuying) | 无影云 | pull-based，天然穿透内网隔离 |
| OpenCode | 仅路由策略配置 | 2026-06-08 到期后自动 fallback codewhile |

---

## 文件清单

```
UnionAgents/
├── config/
│   └── routing_policy.json          # OpenCode 路由策略（含过期时间）
├── docs/
│   ├── mvp-architecture-confirmed.md # 架构基准文档（状态机/API/分工）
│   ├── reasonix-handoff.md           # Leader 接管文档（本文档的输入）
│   ├── runbook.md                    # 运行手册
│   └── mvp-delivery-summary.md       # 本文档
├── examples/
│   ├── demo_task.json                # 端到端 Demo 任务定义
│   └── run_demo.py                   # 端到端自动验证脚本
├── migrations/
│   ├── 001_initial_schema.sql        # 5 表完整 DDL
│   └── apply_migrations.py           # Migration runner
├── orchestrator/
│   ├── main.py                       # FastAPI 应用（Worker API + 管理 API）
│   ├── scanner.py                    # 后台扫描（超时/限流/重试）
│   ├── state_machine.py             # 13 状态合法转移表
│   ├── dag.py                        # 任务依赖图计算
│   ├── acceptance.py                 # 验收执行器（command/file/manual）
│   └── policy.py                     # 路由策略加载器
├── worker/
│   ├── worker_cli.py                 # Worker CLI（register + run）
│   ├── heartbeat.py                  # 心跳守护线程（30s）
│   ├── fingerprint.py                # 能力指纹收集器
│   ├── start_windows.ps1             # Windows 启动脚本
│   └── start_linux.sh               # Linux 启动脚本
└── tests/
    └── test_failure_modes.py         # 12 个测试（故障模拟 + 单元测试）
```

---

## 状态机快查

```
queued → leased → running → done          ← 正常路径
                            → failed_retryable → queued (退避)
                            → blocked_* → queued (解除后)
                            → timeout_silent → queued (Scanner)
                            → needs_review → queued / cancelled
任意状态 → cancelled
done / failed_final / cancelled = 终态
```

---

## 生产化待办（Reasonix 主导）

- [ ] Orchestrator 做成 systemd 服务（`/etc/systemd/system/***REMOVED***-orchestrator.service`）
- [ ] codewhile Worker 在对应机器上启动 `worker_cli run`
- [ ] reasonix Worker 在对应机器上启动 `worker_cli run`
- [ ] 无影云 Worker 接入（pull-based，无需额外网络配置）
- [ ] 监控：Scanner 日志 + Worker 心跳丢失告警

---

## Claude Code 介入条件

仅在以下情况需要 Claude Code 重新介入：
- 架构边界无法决策（如新增 agent 类型、跨系统协议变更）
- 下一个大功能设计（如多租户、任务优先级队列重构）
- 日常调度和运维均由 Reasonix 负责
