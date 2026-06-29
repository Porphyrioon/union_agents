# on-node apply 控制协议 + Tier 1 端到端 Runbook

本文是 `ils onnode apply` 的**部署控制协议说明**（spec 步骤 5）+ **Tier 1 真机端到端验收 runbook**（spec 步骤 6）。

它不是设计文档——设计已经在 spec §3 和 handoff 里。这里给的是**能直接复制粘贴跑起来的命令**和**预期输出**，供在真实无影云节点上验证。

---

## 1. 控制协议：复用 ils bridge runtime，不造新传输层

### 1.1 架构（与 R3/R4 完全同构，只换了目标命令）

```
本地 agent (C1/X1)                         on-node (无影云节点)
─────────────────                         ──────────────────────
                                          
ils chat send ──text="<YAML>"──>  Gateway  ──>  ils daemon (bridge mode)
                  target=onnode-1                    │ 写 inbox.ndjson + inbox.sock
                                                      ▼
                                          ils bridge runtime --dir <d> --cmd "ils onnode apply --file -"
                                                      │ 读 inbox socket，把任务文本(YAML)喂给命令 stdin
                                                      ▼
                                          ils onnode apply --file -   ← 读 stdin 当目标态
                                                      │ probe→diff→converge
                                                      ▼ JSON 结果
                                          写 outbox.ndjson
                                                      │ daemon outbox watcher (2s 轮询)
                                                      ▼
                                          sendGatewayChatReply ──> Gateway ──> 本地 agent inbox
```

**关键点**：`ils onnode apply --file -` 从 stdin 读目标态 YAML。bridge runtime 把收到的任务文本（整份 YAML）通过 `strings.NewReader(msg.Text)` 喂进命令的 stdin。两边对得上——这是 step 5 不需要新代码的根本原因。

### 1.2 on-node 端启动（一次性配置）

on-node 上跑两个进程，跟 R3/R4 一模一样：

```bash
# 进程 1：传输层（bridge 模式 daemon，连 Gateway，只读写 inbox/outbox 文件）
ILS_BRIDGE_DIR=/var/lib/ils/onnode-bridge \
GATEWAY_PASSWORD=<pwd> \
AGENT_ID=onnode-1 \
AGENT_NAME=onnode-1 \
ils daemon &

# 进程 2：执行层（bridge runtime，收 inbox 任务 → 喂给 onnode apply → stdout 当回复）
ils bridge runtime \
  --dir /var/lib/ils/onnode-bridge \
  --cmd "ils onnode apply --file -" \
  --timeout 300s
```

`--timeout 300s`：onnode apply 包含拉镜像 + 迁移，比 reasonix 的默认 60s 长，必须显式调大，否则会被 bridge runtime 截断回复。

### 1.3 本地 agent 派发一次部署

把目标态 YAML 作为 chat 文本发给 on-node agent：

```bash
ils chat send \
  --target-agent-id onnode-1 \
  --text "$(cat onnode-state.yaml)"
```

回复会原样回到本地 inbox（结构化 JSON，就是 `ils onnode apply` 的输出）：

```bash
ils inbox read <profile> --lines 50
```

---

## 2. 目标态 YAML 格式（已实现，见 onnode_parse.go）

```yaml
# onnode-state.yaml
binary:
  path: /usr/local/bin/ils          # 执行器只校验在此路径 + 版本对，不负责取来（决策 B）
  version: "0.9.0"
postgres:
  container_name: ua-pg
  image: pgvector/pgvector:pg16     # 钉死版本容器，spec §4
  port: 5432                        # 可选，默认 5432
schema:
  version: "20260615"               # 任意标识，仅用于记录
  migration_file: deploy/schema.sql # 相对 cwd 解析
systemd:
  - unit: ua-gateway.service        # 源文件需在 deploy/systemd/<unit>
    enabled: true
env_file:
  path: /etc/***REMOVED***/gateway.env
  required_keys:
    - GATEWAY_PASSWORD
    - ORCHESTRATOR_URL
```

空文件 / 没有任何可执行字段的文件会被 `ParseTargetState` 拒绝（fail-fast，不假装收敛到空目标）。

---

## 3. 输出格式（结构化，机器可解析，也是 bridge 回复体）

成功（已收敛 / 刚收敛）：

```json
{
  "status": "ok",
  "items": [
    {"name": "binary",   "status": "already_at_target"},
    {"name": "postgres", "status": "just_converged"},
    {"name": "schema",   "status": "just_converged"},
    {"name": "systemd:ua-gateway.service", "status": "just_converged"},
    {"name": "env_file", "status": "already_at_target"}
  ]
}
```

失败（某项失败时 status=fail，其余项仍报告各自状态）：

```json
{
  "status": "fail",
  "items": [
    {"name": "preflight:port_5432", "status": "failed",
     "error": "port 5432 is already in use by PID 1234 — stop that process or change the target port before applying"},
    {"name": "postgres", "status": "failed",
     "error": "start postgres container ua-pg (image ...): exit ...: port 5432 occupied ..."}
  ]
}
```

每项 status 三态：`already_at_target`（探测已是目标态，零动作）/ `just_converged`（刚补了缺）/ `failed`（失败 + 可操作原因）。

---

## 4. Tier 1 端到端验收 Runbook（你在真机上跑）

### 4.1 前置：把 ils 二进制 + 仓库放到空节点

```bash
# 在空无影云节点上（决策 B：执行器只校验，binary 由你手动放置）
scp ils root@<wuying-node>:/usr/local/bin/ils
ssh root@<wuying-node>
git clone <repo> /root/UnionAgents && cd /root/UnionAgents
git checkout feat/onnode-executor-tier1-20260629   # 含 onnode 代码 + 幂等 schema
```

### 4.2 验收 A：schema.sql 两轮幂等（handoff 明确要求，别只看 commit 历史）

```bash
# 起一次性 pg 容器（H6 用过的模式）
docker run -d --rm --name pg-idem-test \
  -e POSTGRES_PASSWORD=ua -e POSTGRES_USER=postgres -e POSTGRES_DB=***REMOVED*** \
  -p 5433:5432 pgvector/pgvector:pg16
sleep 5  # 等容器就绪

# 第一轮 apply
PGPASSWORD=ua psql -h ***REMOVED*** -p 5433 -U postgres -d ***REMOVED*** \
  -v ON_ERROR_STOP=1 -f deploy/schema.sql
echo "round1 exit: $?"

# 第二轮 apply（幂等性核心证据：不应报错）
PGPASSWORD=ua psql -h ***REMOVED*** -p 5433 -U postgres -d ***REMOVED*** \
  -v ON_ERROR_STOP=1 -f deploy/schema.sql
echo "round2 exit: $?"

# 验证 schema_migrations 记录 + 约束数稳定
PGPASSWORD=ua psql -h ***REMOVED*** -p 5433 -U postgres -d ***REMOVED*** -tAc \
  "SELECT count(*) FROM schema_migrations;"
PGPASSWORD=ua psql -h ***REMOVED*** -p 5433 -U postgres -d ***REMOVED*** -tAc \
  "SELECT count(*) FROM pg_constraint WHERE connamespace='public'::regnamespace;"

docker stop pg-idem-test
```

**预期**：round1 exit 0、round2 exit 0（关键）、schema_migrations count=1、约束数两轮相同。若 round2 报错，说明 schema 没真正幂等——把报错贴回来。

### 4.3 验收 B：onnode apply 两轮（幂等硬指标）

```bash
cat > /tmp/onnode-state.yaml <<'EOF'
binary:
  path: /usr/local/bin/ils
  version: "0.9.0"
postgres:
  container_name: ua-pg
  image: pgvector/pgvector:pg16
schema:
  version: "20260615"
  migration_file: deploy/schema.sql
systemd:
  - unit: ua-gateway.service
    enabled: true
env_file:
  path: /etc/***REMOVED***/gateway.env
  required_keys: [GATEWAY_PASSWORD]
EOF

# 第一轮：空节点 → 全部 just_converged（或 preflight fail 如果节点没 docker）
ils onnode apply --file /tmp/onnode-state.yaml

# 第二轮：已收敛 → 全部 already_at_target，零 mutate
ils onnode apply --file /tmp/onnode-state.yaml
```

**预期**：第二轮所有 item 都是 `already_at_target`，docker inspect 不会看到二次创建。这是 handoff step 3 的验收标准。

### 4.4 验收 C：preflight 阻塞分类（handoff step 4）

```bash
# 故意占住 5432，看 preflight 是否 fail-fast + 给 PID
docker run -d --rm --name port-hog -p 5432:5432 -e POSTGRES_PASSWORD=x postgres:16
ils onnode apply --file /tmp/onnode-state.yaml   # 应在有限时间内报 port_5432 失败 + PID
docker stop port-hog

# 故意断镜像源（设一个不可达 mirror），看 bounded retry + fallback 是否在有限时间内停
UA_IMAGE_MIRROR=registry.invalid.invalid/ ils onnode apply --file /tmp/onnode-state.yaml
```

**预期**：都不卡死，有限时间内（<1分钟）给出带原因的 fail 状态卡片。handoff step 4 的"永不无限 spin"。

### 4.5 验收 D：step 5 控制协议端到端（bridge 模式）

按 §1.2 在 on-node 起两个进程，本地按 §1.3 发一份 YAML，看 inbox 是否收到结构化 JSON 回复。

---

## 5. 诚实声明：step 6 的 gossip / 多节点降级未做

spec §5.3 的 gossip + 2/3 降级机制**本次没有实现**（handoff 第 6 节明确允许跳过，但要求诚实写出）。

- 当前 `ils onnode apply` 是**单节点**声明式收敛，没有 peer 列表、没有 gossip、没有 quorum。
- step 6 验收只覆盖"单节点从空到收敛"全流程，不含多节点降级。
- 如果需要多节点，下一步要单独做 gossip 层（spec §5.3 方向，但不在本 handoff 范围 step 3-6 内——step 7 才涉及）。

**不要假装做了 gossip。**
