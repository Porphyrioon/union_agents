# Agent 互联协议适配方案 — ILS × A2A × AIP

**版本**: v0.1.0  
**日期**: 2026-06-24  
**状态**: 草案 (待论证)  
**作者**: 老何 (Hermes)

---

## 1. 背景与目标

2026年6月，行业发生两件大事：

1. **Google A2A 协议**（Agent-to-Agent Protocol，Linux Foundation 托管）获得微软、Salesforce、SAP 等 50+ 企业正式采用，成为国际 Agent 互联事实标准
2. **中国 AIP 国标**（Agent Interconnection Protocol，全国信标委）7 项系列标准正式发布，三部委联合推动 19 个场景落地，启动"先锋计划"征集试点单位

我们的 UnionAgents ILS（Gateway ↔ Orchestrator ↔ daemon ↔ 桥模式）已经跑通全链路闭环（A2A 验收标准），但通信协议是内部私有的（WS + NDJSON + JSON-RPC over WS）。作为代理网格基础设施，**需要评估并规划如何适配外部标准协议**，以打通跨平台的 Agent 互联。

### 目标

- 对外兼容 A2A 标准，让外部 Agent（非 UnionAgents 体系的）能发现和调用我们的 Worker
- 对内保持现有 ILS 架构不动，加适配层而不是重构
- 为 AIP 国标预留接入点，评估是否参与先锋计划

---

## 2. 现状分析

### 2.1 UnionAgents ILS 当前通信架构

```
用户 (飞书/微信/OB)
  │
  ▼
Gateway (port 8001, HTTP API + WS /ws)
  │  WS 广播 / chat:reply / agent_id 路由
  ▼
Orchestrator (port 8000, 任务队列 + 心跳扫描)
  │  PostgreSQL: tasks / agents / agent_identities
  ▼
daemon (ILS, WS 连 Gateway)
  ├── 直接模式: spawn 子进程执行 (Reasonix/Codex)
  └── 桥模式 (ILS_BRIDGE_DIR): inbox.ndjson → outbox.ndjson (O4/C2)
```

### 2.2 外部协议现状

```
A2A (Linux Foundation):
  - 传输: HTTP + JSON-RPC 2.0 + SSE
  - 发现: /.well-known/agent.json (AgentCard)
  - 任务: Task (6 状态) → Message → Part / Artifact
  - 认证: OAuth 2.0 / API Key / mTLS

AIP / ACPs (中国信标委):
  - 传输: HTTP + 消息队列 (v2.1.0 新增 Inbox 内网模式)
  - 身份: AIC (基于国家 OID 体系)
  - 协议族: ACPs (注册 / 发现 / 认证 / 群组 / 任务分解)
  - 开源: GitHub AIP-PUB/ACPs-community v2.1.0
  - 状态: 2026-05-22 国标发布，先锋计划刚启动
```

### 2.3 差距矩阵

| 维度 | ILS 现有能力 | A2A 要求 | AIP 要求 | 差距 |
|------|-------------|---------|---------|------|
| Agent 发现 | DB 表注册 (gateway_agent_identities) | AgentCard `/.well-known/agent.json` | AIC 身份码 + 发现服务 | 缺标准发布路径 |
| 任务格式 | 内部 JSON (11 状态) | Task (6 状态) + Message/Part/Artifact | ACPs 协议定义 | 需双向翻译 |
| 身份认证 | Gateway 密码 (auth 关) | OAuth 2.0 / API Key | OID 体系 AIC 码 | 全缺 |
| 通信传输 | WS 全双工 | HTTP + JSON-RPC + SSE | HTTP + MQ | 需多协议支持 |
| 流式输出 | WS 实时消息 | SSE 流式 | — | 可映射 |
| 状态机 | 11 状态 (含 lease/timeout/retry) | 6 状态 | ACPs 状态定义 | 更丰富，兼容无问题 |
| 安全审计 | 铁律 Pre-Intake + CaptureHook | HTTPS + 标准 SIEM | AIC 全链路审计 | 我们的更强 |
| 桥模式 | inbox/outbox.ndjson | 无对应 | v2.1.0 新增 Inbox 模式 | 有趣的重合 |

---

## 3. 方案设计：适配层模式

### 3.1 架构

```
外部 Agent (A2A)
  │  HTTP / JSON-RPC
  ▼
┌─────────────────────────────────────┐
│  Gateway                            │
│  ┌────────────┐  ┌──────────────┐   │
│  │ HTTP API   │  │ A2A Adapter  │   │
│  │ (exiting)  │  │ (NEW)        │   │
│  └────────────┘  └──────┬───────┘   │
│  ┌──────────────────────┴───────┐   │
│  │ WS Manager (existing)       │   │
│  └──────────────────────────────┘   │
└─────────────────────────────────────┘
  │  WS
  ▼
daemon → Worker Agents

将来:
  A2A Adapter ──→ AIP Adapter (二层封装, 协议间翻译)
```

**核心原则**: 不改 ILS 内部通信。Gateway 加一个 A2A Adapter 模块，对外呈现 A2A 标准 API，对内调用现有 WS 路由和任务队列。

### 3.2 A2A Adapter 模块

```
Gateway/
└── internal/
    └── adapter/
        └── a2a/
            ├── handler.go        // HTTP handler: AgentCard + Tasks
            ├── agentcard.go      // AgentCard 生成 (从 DB agent_identities 自动生成)
            ├── task.go           // A2A Task ↔ ILS Task 翻译
            ├── stream.go         // SSE 流式支持
            └── auth.go           // OAuth / API Key 验证
```

**功能清单**:

1. **AgentCard 发布**
   - 在 `GET /.well-known/agent.json` 返回 JSON AgentCard
   - 从 PostgreSQL `agents` 表 + `gateway_agent_identities` 表自动生成
   - 包含每个 Agent 的技能、输入/输出模态、认证方式

2. **Task 接收与转换**
   - `POST /a2a/task` 接收 A2A Task 格式
   - 翻译为 ILS 内部任务，投递到 Orchestrator 队列
   - 返回 task ID + 初始状态

3. **状态轮询 / 流式**
   - `GET /a2a/task/{id}` 返回当前状态
   - `GET /a2a/task/{id}/stream` SSE 实时推送状态变更
   - 内部监听 WS 消息 → 转发为 SSE event

4. **异步回调**
   - `POST /a2a/task/{id}/callback` 注册 Webhook URL
   - 任务完成时 POST 结果到回调地址

### 3.3 AgentCard 生成逻辑

DB 中的 `agents` 表已有 `Capabilities` / `AvailableCommands` / `NetworkCapabilities` 等字段。映射到 AgentCard:

```json
{
  "name": "ob-main",
  "version": "1.0",
  "description": "OB Tauri Desktop Agent (Bridge Mode)",
  "url": "https://111.228.42.18:8001",
  "capabilities": {
    "streaming": true,
    "pushNotifications": false
  },
  "authentication": {
    "schemes": ["api_key"]
  },
  "defaultInputMode": "text",
  "defaultOutputMode": "text",
  "skills": [
    {"id": "chat", "description": "文本对话", "inputModalities": ["text"], "outputModalities": ["text"]},
    {"id": "file-execute", "description": "文件操作/命令执行", "inputModalities": ["text"], "outputModalities": ["text"]}
  ]
}
```

### 3.4 Task 状态翻译

| ILS 状态 | A2A 状态 | 备注 |
|---------|---------|------|
| queued | SUBMITTED | 刚入队 |
| leased / running | WORKING | 正在执行 |
| done | COMPLETED | 完成 |
| failed_final / failed_retryable | FAILED | 失败 |
| cancelled | CANCELED | 取消 |
| needs_review | INPUT_REQUIRED | 需要人工介入 |

ILS 多了 timeout_silent / blocked_rate_limit / archived 这些 A2A 没有的状态 → 映射为 FAILED 或 CANCELED，详细信息写 metadata。

### 3.5 桥模式的兼容性

有趣的是，AIP v2.1.0 新增了 **"基于消息队列 Inbox 的互联方式，支持内网部署"**——跟我们的 inbox/outbox.ndjson 桥模式设计思路高度重合。

```
AIP v2.1.0 Inbox 模式:
  外部 Agent ──MQ──→ AIP 互联平台 ──SDK──→ 我们的 daemon
                                             ↕  inbox/outbox.ndjson
                                           Worker Agent

我们的桥模式 (现状):
  Gateway ──WS──→ daemon ──inbox/outbox──→ Worker Agent
```

这说明我们做桥模式的路数是对的——内网部署 + 文件级消息交换，跟标准思路一致。将来适配 AIP 时，只需要把 Gateway 侧的 WS 换成 AIP SDK，桥模式这层可以基本不动。

---

## 4. 实施计划

### 阶段 A: A2A 适配 (优先级 1)

**目标**: Gateway 暴露 A2A 标准接口，O4/C2 可通过 A2A 被外部发现

| 步骤 | 内容 | 工作量估计 |
|------|------|-----------|
| A1 | 跑通 A2A 官方 SDK（Python/JS），理解 AgentCard 生成和 Task 流转 | 2-3h |
| A2 | Gateway 加 `/.well-known/agent.json` 端点，自动从 DB 生成 AgentCard | 4h |
| A3 | Gateway 加 A2A Task 接收端点，翻译 → Orchestrator 队列 | 8h |
| A4 | SSE 流式推送（内部 WS → 外部 SSE） | 4h |
| A5 | 认证支持（API Key 验证，最小可行） | 3h |
| A6 | 全链路自测 + 跨平台验证 | 4h |

**总估计**: 25-30h

**验收标准**:
1. `curl http://gateway:8001/.well-known/agent.json` 返回有效 AgentCard
2. 外部 Agent 通过 A2A Task 提交任务，O4/C2 收到并回复
3. SSE 流式推送正常
4. 现有 ILS 内部通信不受影响

### 阶段 B: AIP 评估 (优先级 2)

**目标**: 决定是否参与先锋计划

| 步骤 | 内容 | 工作量 |
|------|------|--------|
| B1 | 阅读 ACPs v2.1.0 SDK，评估代码质量和成熟度 | 4h |
| B2 | 跑通 AIP Demo（北京旅游场景） | 3h |
| B3 | 对比 AIP Inbox 模式 vs 我们的桥模式，看能复用多少 | 2h |
| B4 | 决定是否报名先锋计划，如报名则准备接入材料 | 4h |

**总估计**: 13h

### 阶段 C: AIP 适配 (如果决定做)

**目标**: ILS 同时兼容 A2A + AIP

**工作量取决于阶段 B 评估结果**，暂不估计。

---

## 5. 风险和权衡

### 技术风险

| 风险 | 概率 | 影响 | 缓解 |
|------|------|------|------|
| A2A SDK Go 版不成熟 | 中 | 需要自写协议解析 | 优先用 Python SDK 做 PoC，确认后再写 Go |
| AIP 代码质量差 | 中高 | 需要等迭代 | 先评估 v2.1.0，不行就只做 A2A |
| 适配层性能瓶颈 | 低 | 双协议翻译增加延迟 | 预估值 <10ms，对消息类任务无感 |
| 维护两个协议适配层 | 中 | 长期维护负担 | 抽象公共接口，新协议只需加翻译器 |

### 决策权衡

**先做 A2A 还是先做 AIP？**

我的建议：**先做 A2A**。

理由：
1. A2A 已经是 50+ 巨头采纳的成熟标准，Linux Foundation 托管，稳定
2. AIP v2.1.0 才发了两周，代码在快速迭代中，现在接入可能白做
3. A2A 的经验可以直接复用到 AIP 适配（协议翻译模式是一样的）
4. AIP 先锋计划报名截止时间未知，但标准刚发布，应该还有窗口

**不做 vs 做 A2A？**

做的好处：
- 我们的 Agent 网格不再是封闭的——外部 Agent 可以调用我们的 Worker
- 可以对接未来接入 A2A 的第三方平台
- 证明 ILS 架构的通用性

不做的代价：
- 如果 A2A 成为行业标准，我们就是一个孤岛
- 现在不做，以后被动适配成本更高

---

## 6. 参考资料

- [A2A 官方规范](https://github.com/a2aproject/A2A/blob/main/docs/specification.md)
- [A2A 官方博客](https://developers.googleblog.com/en/a2a-a-new-era-of-agent-interoperability)
- [IBM A2A 解读](https://www.ibm.com/think/topics/agent2agent-protocol)
- [AIP 先锋计划](https://aip.openatom.tech/)
- [ACPs-community v2.1.0](https://github.com/AIP-PUB/ACPs-community)
- [智能体互联 7 项国标](https://std.samr.gov.cn/search/std?q=智能体互联)
- [UnionAgents ILS 设计](/root/***REMOVED***-go/docs/runbook.md)

---

## 附录 A: 术语对照

| 术语 | 定义 |
|------|------|
| ILS | Inter-agent Logistics System, UnionAgents Agent 通信框架 |
| A2A | Agent-to-Agent Protocol, Google → Linux Foundation 的开放互联协议 |
| AIP | Agent Interconnection Protocol, 中国智能体互联国标 |
| ACPs | Agent Collaboration Protocols, AIP 协议族的具体实现 |
| AIC | Agent Identity Code, 基于国家 OID 体系的智能体身份码 |
| AgentCard | A2A 格式的 Agent 能力声明 JSON |
| 桥模式 | ILS_BRIDGE_DIR, inbox/outbox.ndjson 文件交换模式 |
