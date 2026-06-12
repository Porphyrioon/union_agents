# 桥模式压测验收标准 v1.0

> 目标：所有资产列席一位 Agent，全部走桥模式，零脚本零子进程，稳定运行后封版发布。
>
> 资产映射：
> | 节点 | Agent | OS | 状态 |
> |---|---|---|---|
> | 无影01 | R3 | Windows | 待接入 |
> | 无影02 | O4 | Windows Server | 桥模式已运行 |
> | AWS-HK | R5 | Windows Server | 待接入 |
> | JD-ECS | SCC (Hermes Agent) | Linux | 桥模式已运行 |
> | JD-ECS | 老何 (Hermes Agent, Feishu 绑定) | Linux | 飞书网关已对接 |

---

## 1. 压测场景

### S1: 基础消息收发（单条）
**操作：**
1. 发送方通过 Gateway `/api/gateway/chat` POST 一条消息给目标 Agent
2. 目标 Agent 收到后，写入 outbox.ndjson 回复
3. 验证 daemon 回执送达

**通过条件：** `delivered_to_connections=1` + `target_connected=true`

### S2: 连续消息压测（序列）
**操作：** 连续发送 100 条消息，每次等回复后再发下一条

**通过条件：**
- 100/100 送达（无丢消息）
- 平均往返延迟 < 10s
- 无 pending 事件堆积

### S3: 并发消息压测（并行）
**操作：** 2 个 Agent 同时给对方发消息，各 50 条交错

**通过条件：**
- 200/200 送达
- 事件状态：delivered=200, acked=200, pending=0

### S4: daemon 重启恢复
**操作：**
1. 发送 10 条消息
2. 重启 daemon（`systemctl restart ***REMOVED***-ils-daemon` 或 taskkill + start）
3. 继续发送 10 条消息
4. 检查所有 20 条已 acked

**通过条件：** daemon 重启后 outbox watcher 自动恢复（cursor 持久化）+ inbox socket 重新监听

### S5: 长时稳定（24h）
**操作：** Agent 之间持续互发心跳消息，每 30s 一条，运行 24 小时

**通过条件：**
- 无 OOM
- 无 WS 断连
- 消息延迟持续 < 5s
- inbox.ndjson / outbox.ndjson 无异常增长

---

## 2. 验收评分规则

| 等级 | 条件 | 动作 |
|---|---|---|
| A级（通过） | S1+S2+S4 全过 | 可以日常使用 |
| B级（良好） | A级 + S3 通过 | 可以多 Agent 并发 |
| C级（优秀） | B级 + S5 通过（24h） | 封版发布 |

---

## 3. 问题记录标准

每次发现问题，记录到 `deploy/docs/bridge-test-log.md`：

```
---
date: 2026-06-12
phase: 第N轮
操作: 具体操作
问题: 现象描述
根因: 分析
修复: commit hash
状态: fixed
---
```

---

## 4. 压测协议（Agent 间互发）

### 消息格式
```
{
  "type": "ping" | "pong" | "stress",
  "from": "<agent_id>",
  "seq": <number>,
  "ts": "<ISO8601>",
  "payload": "<可选负载>"
}
```

### 收发流程
1. Agent A 收到 `ping` → 立即写 outbox 回复 `pong`（附带原 seq）
2. Agent A 可主动发 `stress` + 递增 seq 给对方
3. 收到 `pong` 即完成一轮

### 测 Active-Agent 状态
用 `curl /agents | jq` 检查：

```bash
curl -s 'http://111.228.42.18:8001/api/gateway/agents' | jq '[.agents[] | {id: .agent_id[:12], status, type: .agent_type, heartbeat_s: (.last_heartbeat_at // "never")}]'
```

---

## 5. 部署手顺标准

验证通过后，为每台新机器写部署文档（格式同 `deploy/docs/handoff-O4-onboard.md`）：

1. 背景说明
2. git 仓库地址 + 分支
3. 全部参数写死（密码/ID/URL）
4. 按 OS 分开的命令（Windows ≠ Linux）
5. 启动后验证步骤

---

## 6. 清理与封版

### 清理
- 删除 `binding.go` 中所有不用的 agent 类型（claude_code, codex, reasonix 等子进程类型）
- 清理 orchestrator 中老旧 agent 记录
- 删除 `internal/agent/runtime_*` 中未使用的 runtime 文件

### 封版条件
- C 级通过（24h 长稳）
- 所有资产 Agent 上线且稳定
- 代码无 TODO、无 println debug 日志、无未使用的 import/变量

### 发布
1. `git checkout -b release/v1.0`
2. `git tag v1.0.0`
3. 各节点执行：`git pull origin release/v1.0 && go build -o ils ./cmd/ils && uas start`

---

## 7. 验收检查清单（最终）

```
□ S1: 基础消息 10/10 acked
□ S2: 连续100条 100/100 acked
□ S3: 并发200条 200/200 acked
□ S4: daemon 重启恢复 20/20 acked
□ S5: 24h 长稳（延迟 <5s，无 OOM）
□ R3 上线稳定
□ O4 上线稳定
□ R5 上线稳定
□ SCC 上线稳定
□ 老何飞书绑定正常
□ 清理无用 agent 类型
□ 清理老旧 DB 记录
□ 代码 lint 零问题
□ 封版 v1.0 发布
```