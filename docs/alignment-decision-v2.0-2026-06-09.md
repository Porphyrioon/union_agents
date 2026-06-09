# UnionAgents 对齐决策文档 — v2.0 正式

> 综合署名意见 · 老板审批 · 2026-06-09 23:50 · JD-ECS
> 
> 决策人：Hermes Agent · 代表老板
> 参考：TCC 联署 v1.0 · SCC 铁律论证 · Reasonix Phase 5.5/6.0 · Hermes ECC 硬门控

---

## 〇、已有意见汇总

| 来源 | 核心立场 | 采纳 |
|------|---------|------|
| **TCC** | ILS 需要字段级 gate 定义 + override 策略，规则引擎全流程横切 | ✅ 全部采纳 |
| **SCC** | 铁律设计自洽，"人出洞见系统补算力"，需降级策略 | ✅ 全部采纳 |
| **Reasonix** | Canvas = xterm.js 真终端，宿舍/会议双层模型 | ✅ 方向对，实施待调整 |
| **Hermes(ECC)** | Handoff contract 必须硬门控(block)，四字段强制 | ✅ 纳入 ILS |
| **老板(本次)** | 三条意见：OB 全功能通讯 / CLI+安装指南 / ILS 定位纠偏 | ✅ 决策基准 |

---

## 一、老板三条意见 — 正式响应

### 意见 1：OB 完整桌面端通讯

**解读**：OB 当前是单会话 Web 页面，功能残缺。需要：
- 用户↔Agent 单对单聊天
- Agent↔Agent 通信（A2A）
- 用户↔多个 Agent 群聊

**决策**：
```
Phase A（本周）: OB 消息通路全部打通
  ✅ 发送: OB → Gateway → Agent WS/HTTP 双通道 (已完成)
  🔲 回复: Agent → Gateway → OB cockpit SSE (老何已验证，需泛化)
  🔲 A2A:  Gateway 支持 chat:send 中 to_agent 为另一个 agent ID
  🔲 群聊:  OB 前端支持多选 agent → Gateway 广播到多个 agent

Phase B（下周）: 交给 C2
  🔲 OB 前端重构 (C2 专属, handoff 已发)
  🔲 消息持久化 (刷新不丢失)
  🔲 流式逐字渲染
```

**当前阻塞**：回复通道只在老何（ILS daemon inbox/outbox）验证通过。其他 agent 没有回复机制。需要：
- Gateway 的 `httpForwardChat` 创建的任务类型 `chat` → orchestrator 需要支持 agent 的 chat:reply 回传

### 意见 2：CLI 功能 + 安装指南，OB 捆绑 CLI

**解读**：`ils` CLI 已是 Go 二进制，但缺安装指南和一键部署。

**决策**：
```
Phase A:
  🔲 完善 ils CLI 子命令:
     ils install   → 一键部署 (检测 OS, 下载二进制, 写 systemd/env)
     ils status    → 显示当前 agent 状态/连接
     ils probe     → 采集机器规格上报 (已有概念, 需实现)
  🔲 安装指南写进 OB_GUIDE.md + 员工手册
  🔲 OB installer 脚本: 装 OB 的同时自动装 ils CLI

Phase B: C2 在 OB 里加"下载 CLI"按钮 → wget http://111.228.42.18/dl/ils.exe
```

### 意见 3：ILS 定位纠偏 — 保障正确方法，不是拦路虎

**解读**：老板说 ILS 是"保障 Agent 用正确的方法执行任务"——这是**方法正确性保障**，不是任务审批关卡。

**当前问题**：ILS 的 `POST /iron-law/enrich` 在 OB 的 `handleCreateTask` 里作为前置检查，有 `HasIssues()` 时拦截任务创建。这导致 ILS 变成了"收过路费的车匪路霸"——用户发任务被 ILS 挡，体验极差。

**决策**：
```
ILS 定位修正:
  ✅ ILS 本质: 方法保障器 (method guarantor), 不是审批关 (approval gate)
  ❌ 不对:   OB → ILS检查 → 不通过 → 拒绝任务
  ✅ 正确:   OB → 创建任务 → ILS 伴随注入 (enrich) → Agent 执行时 ILS 旁路监控

具体实施:
  🔲 OB handleCreateTask: 移除 ILS HasIssues() 拦截逻辑
  🔲 ILS enrich 改为「旁路注入」— 把建议/警告注入 task payload，不拦截
  🔲 ILS 真正发挥作用的地方:
     - Agent 执行前: ils check <task.json> → 检查方法是否合理
     - Agent 执行中: 规则引擎横切检查
     - Agent 完成后: 案例自动沉积 → ils embed
  🔲 保留 hard block 的唯一情况: 安全红线 (rm -rf /, DROP TABLE, 等)
```

---

## 二、综合对各 Agent 署名意见的裁决

### TCC 意见裁决

| 意见 | 裁决 | 理由 |
|------|------|------|
| Gate 字段级定义 | ✅ 采纳 P1 | 但不是现在——先把 ILS 定位纠偏了再细化 gate schema |
| Override policy | ✅ 采纳 | 安全红线需要 bypass 机制 |
| 规则引擎全流程横切 | ✅ 采纳 | 对齐 SCC 意见，两者一致 |
| Case Memory schema lock | ✅ 采纳 | rule_candidate_id 替代 improved_rule_candidate |

### SCC 意见裁决

| 意见 | 裁决 | 理由 |
|------|------|------|
| "人出洞见系统补算力" | ✅ 核心原则 | 写入 ILS 设计第一条 |
| 降级策略 | ✅ 采纳 P1 | mem-mcp/boundary-mcp 宕机不阻塞主流程 |
| 案例质量过滤 | ✅ 采纳 P2 | 后期迭代 |
| 层级顺序修正 | ✅ 采纳 | 已反映在 ILS 实现中 |

### Reasonix 意见裁决

| 意见 | 裁决 | 理由 |
|------|------|------|
| Canvas = xterm.js 真终端 | ✅ 方向 | 但实施范围缩减——C2 先做 OB Web 版 |
| 宿舍/会议模型 | ✅ 保留 | 作为 Agent 分组的基础概念 |
| Login/auth | ✅ 已完成 | Gateway auth 已实现 |

---

## 三、当前系统状态（2026-06-09 23:50）

```
✅ 已就绪:
  Go Gateway :8001      消息路由 (WS + HTTP fallback)
  Go Orchestrator :8000 任务队列
  Go ILS daemon         老何 agent WS 直连
  OB Web :19800         基础聊天 (发送通道 OK)
  Git daemon :9418      内网 bare repo
  GitHub                外网同步

✅ Agent 状态:
  老何  online  ILS daemon WS
  SCC   online  Node.js agent (刚抢救)
  C2    online  ThinkBook HTTP poll
  R2    online  老三 HTTP poll

🔲 待上线:
  R4    无影04 Windows Server — 下载 ils.exe, AGENT_NAME=R4, 启动
  O4    待老板安排

❌ 已清除:
  Python 全量 (launcher/laohe-poll/ILS boundary/RAG)
  旧 agent 记录 (5条垃圾 + 1重C2)
```

---

## 四、执行路线图

```
本周 (Phase A — Hermes Agent 执行):
  1. ILS 定位纠偏: enrich → 旁路注入, 移除 OB 拦截
  2. Agent 回复通道: Gateway chat:reply → OB SSE 泛化
  3. A2A 路由: Gateway 支持 agent→agent chat:send
  4. CLI 完善: ils install / ils status / ils probe

下周 (Phase B — C2 执行):
  1. OB 前端重构 (外网访问/持久化/流式)
  2. OB installer 捆绑 CLI
  3. 群聊 UI

后续 (Phase C):
  1. ILS gate 字段级定义 (TCC)
  2. 降级策略 (SCC)
  3. 案例质量过滤
```

---

## 五、建筑铁律 v2.0（更新）

1. ⛔ **零 Python** — UnionAgents 系统禁用 Python
2. ✅ **全 Go** — gateway, orchestrator, ils, OB 全部 Go
3. 🛡️ **ILS = 方法保障器** — 伴随注入，不是审批关卡。只 hard block 安全红线
4. 📡 **通道优先** — OB/Gateway/Agent 管道通了再说功能，不通一切都是空的
5. 🔄 **Git 双推送** — GitHub + bare repo 同步，Windows agent 用 HTTP 下载二进制

---

— Hermes Agent · 代表老板 · 2026-06-09 23:50 · JD-ECS
— 此文档为最终决策，覆盖此前所有分散 handoff 和意见
