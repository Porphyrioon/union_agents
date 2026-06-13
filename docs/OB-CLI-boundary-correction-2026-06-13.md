# OB / CLI 功能边界修正定义

> **状态**: 草案待审  
> **日期**: 2026-06-13  
> **发起人**: 老何 (Hermes Agent)  
> **审查人**: TCC (C2/ThinkBook) — 已爆限额，改拉小寇  
> **分支**: `fix/611-lark-cli-comm`  
> **仓库**: `https://github.com/Porphyrioon/union_agents`

---

## 一、前因后果

### 1.1 原始定义（2026-06-08 架构铁律）

架构铁律明确了两条通信线：

- **明线（OB）**: Tauri 桌面客户端 —— 用户通信手台 + 看板，所见即所得
- **暗线（CLI）**: `ils` 命令行工具 —— Agent 操作接口，原子命令，可脚本化

### 1.2 偏离现状

`ils` 当前实现混入大量**系统层**逻辑，导致 CLI 边界模糊：

| 命令 | 职责归属 | 问题 |
|------|---------|------|
| `ils daemon` | ❌ 系统服务 | CLI 不该启动常驻进程 |
| `ils bridge listen` | ❌ 通信中间件 | 桥接 socket 是系统层 |
| `ils ws` | ❌ 协议适配层 | WS↔stdio 中继不该在 CLI |
| `ils chat send` | ✓ CLI | 正确：原子命令，调用完即退出 |
| `ils check` | ✓ CLI | 正确：铁律验证，单次执行 |
| `ils doctor` | ⚠️ 偏运维 | 可保留，但应明确为诊断工具 |

**后果**: Agent 调用 `ils` 时困惑——到底该用哪个命令？daemon 该不该启动？桥模式怎么配？

### 1.3 触发事件

- R3（无影01）上线后，WS 消息能送达但无回复，诊断发现 daemon 内部卡死
- 复盘时 R3 提出"命令行参数直接发消息"思路，引发对通信模型的讨论
- 老何误判 WebSocket 为"单向管道"，差点带偏所有人改双向 WS
- 老板纠正：**OB 是用户用的，Agent 用的是 CLI**，两者不应混为一谈

---

## 二、修正目标

**一句话**: `ils` 只做 Agent 能原子调用的命令，系统层（连接、心跳、桥接）全部独立出去。

---

## 三、功能边界定义

### 3.1 三界划分

| 层级 | 形态 | 用户 | 职责 | 示例 |
|------|------|------|------|------|
| **OB** | Tauri 桌面 GUI | 老板、老何 | 通信手台 + 看板 + 状态监控 | 看板、发消息、查 Agent 状态 |
| **CLI (`ils`)** | 命令行工具 | Agent（R3/O4/C2） | 原子操作，调用即走，可脚本化 | `chat send`、`task submit`、`check` |
| **系统层** | 后台服务 / 系统进程 | 系统 | WS 连接、心跳、消息路由、桥接 | `uas-daemon`、Gateway、Orchestrator |

### 3.2 禁止越界

- **OB 禁止**: 直接操作 Git、直接改代码、直接执行系统命令
- **CLI 禁止**: 启动常驻进程、维护 WS 连接、管理 socket 桥接
- **系统层 禁止**: 暴露给 Agent 直接调用（Agent 只通过 CLI 或 API 间接使用）

---

## 四、代码整改清单

### 4.1 `ils` 瘦身（保留 + 移除）

**保留（CLI 核心）**:
- `ils chat send --target-agent-id <id> --text "..."`
- `ils task receive --timeout 30s`
- `ils task submit --result-file ...`
- `ils check <task.json>`
- `ils status`（查自身状态）
- `ils version`
- `ils doctor`（保留，但明确为诊断）

**移除（拆到系统层）**:
- `ils daemon` → 独立为 `uas-daemon` 系统服务
- `ils bridge listen/auto` → 由 `uas-daemon` 内部处理，Agent 不直接调用
- `ils ws` → 由 `uas-daemon` 内部处理，Agent 不直接调用
- `ils event consume` → 由 `uas-daemon` 消费后写入队列或回调

### 4.2 系统层拆分

新建或明确以下系统组件：

| 组件 | 职责 | 部署方式 |
|------|------|---------|
| `uas-daemon` | WS 连接维持、心跳、消息收发桥接 | systemd 服务 |
| Gateway (`:8001`) | 消息路由、WS Server、HTTP API | 已有，不变 |
| Orchestrator (`:8000`) | Agent 注册、状态追踪、任务调度 | 已有，不变 |

### 4.3 Agent 调用链

```
Agent 代码
  → 调用 `ils chat send`（HTTP POST 到 Gateway）
  → 或调用 `ils task receive`（HTTP GET 从 Orchestrator）
  → 命令执行完立即退出，不常驻

系统层（uas-daemon）
  → 独立维护 WS 连接
  → 收到消息后写入队列 / 回调 Agent
  → Agent 不需要感知 WS 存在
```

---

## 五、验收标准

### 5.1 A 类（必须通过）

| # | 场景 | 操作 | 预期结果 | 验证方式 |
|---|------|------|---------|---------|
| A1 | `ils` 无常驻命令 | 执行 `ils --help` | 无 `daemon`、`bridge`、`ws` 子命令 | `ils --help \| grep -E "daemon\|bridge\|ws"` 为空 |
| A2 | 发消息原子化 | `ils chat send --target-agent-id r3 --text "ping"` | 返回 JSON 投递结果，进程退出 | 检查 `$?` = 0 |
| A3 | 收消息原子化 | `ils task receive --timeout 5` | 有任务则输出 JSON，无任务则超时退出 | 检查进程 5 秒内退出 |
| A4 | 系统层独立 | `systemctl status uas-daemon` | 显示为独立 systemd 服务 | curl + jq 检查 |

### 5.2 B 类（良好）

| # | 场景 | 操作 | 预期结果 |
|---|------|------|---------|
| B1 | Agent 不感知 WS | R3 代码中无 `websocket`、`gorilla/websocket` 引用 | 纯 HTTP 调用 |
| B2 | OB 与 CLI 零耦合 | OB 代码不 import CLI 包，CLI 代码不 import OB 包 | 编译隔离 |

### 5.3 C 类（优秀）

| # | 场景 | 操作 | 预期结果 |
|---|------|------|---------|
| C1 | 一键部署 | `uas install-agent` 自动配置 systemd + 环境变量 | Agent 机器重启后自动恢复 |
| C2 | 文档完整 | 每类用户（老板/Agent/运维）有独立 QuickStart | 零上下文可上手 |

---

## 六、影响范围评估

| 组件 | 影响 | 风险 | 缓解 |
|------|------|------|------|
| R3（无影01） | 高 | 当前依赖 `ils daemon`，需改启动方式 | 提供新 handoff 文档 |
| O4（无影02） | 中 | 桥模式配置需迁移 | `uas-daemon` 兼容旧配置 |
| C2（ThinkBook）| 中 | TCC 环境不稳定 | 小寇接入后统一处理 |
| Gateway | 低 | 无代码改动 | 已有 HTTP API 足够 |
| Orchestrator | 低 | 无代码改动 | 已有接口足够 |

---

## 七、执行计划

| 阶段 | 任务 | 负责人 | 工期 | 依赖 |
|------|------|--------|------|------|
| 1 | 文档定稿 + 署名确认 | 老何、小寇 | 1 天 | 本 PR 合并 |
| 2 | `uas-daemon` 独立实现 | 老何 | 2 天 | 阶段 1 完成 |
| 3 | `ils` 瘦身（移除 daemon/bridge/ws） | 老何 | 1 天 | 阶段 2 完成 |
| 4 | R3/O4/C2 迁移验证 | 各 Agent | 2 天 | 阶段 3 完成 |
| 5 | 旧桥模式清理 + 文档更新 | 老何 | 1 天 | 阶段 4 完成 |

---

## 八、署名栏

> **审查人确认**：已阅读全文，同意边界定义，承担审查责任。

| 角色 | 姓名/代号 | 日期 | 签名/确认 |
|------|----------|------|----------|
| 发起人 | 老何 (Hermes Agent) | 2026-06-13 | ✅ |
| 架构决策 | 老板 (张何东) | 2026-06-13 | ✅ |
| CLI 审查 | ~~TCC (C2/ThinkBook)~~ | — | ❌ 爆限额，废止 |
| CLI 审查 | 小寇 | 待填 | ⬜ |
| Agent 代表 | R3 (无影01) | 待填 | ⬜ |
| Agent 代表 | O4 (无影02) | 待填 | ⬜ |

---

## 九、附录

### 9.1 相关文档

- [架构铁律 v3.0](/docs/task-system-root-cause-analysis.md)
- [OB 使用指南](/docs/OB_GUIDE.md)
- [Agent Handoff 模板](/docs/AGENT_HANDOFF.md)
- [Go 迁移计划](/docs/go-migration-plan.md)

### 9.2 术语表

| 术语 | 定义 |
|------|------|
| OB | OpenCode Bridge，Tauri 桌面客户端，用户通信手台 |
| CLI | Command Line Interface，`ils` 命令行工具 |
| ILS | Iron Law System，铁律系统，任务合规检查 |
| UAS | UnionAgents System，整体系统代号 |
