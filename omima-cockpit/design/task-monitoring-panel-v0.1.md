# Task Monitoring Panel — 功能设计

> Omima Cockpit 任务监控面板 | 设计阶段 | 2026-06-06
> 
> ILS 契约未定型，本设计**不依赖 ILS Gate 状态**，只消费 orchestrator
> 现有 `/tasks` 和 `/tasks/:id` 端点数据。

---

## 1. 数据来源

### 1.1 Orchestrator 已有字段（已验证）

| 字段 | 示例值 | 用途 |
|------|--------|------|
| `id` | UUID | 唯一标识 |
| `title` | "[X1] Fix orchestrator poll..." | 列表展示 |
| `description` | 多行文本 | 详情面板 |
| `status` | queued / running / done / failed_final / cancelled / needs_review / blocked_permission / timeout_silent | 核心维度 |
| `task_type` | coding / deployment | 分类过滤 |
| `priority` | 1-5 | 排序 |
| `target_agent_id` | UUID 或 null | 指定 agent |
| `lease_owner` | UUID 或 null | 当前认领 agent |
| `lease_expires_at` | ISO 8601 或 null | lease 过期时间 |
| `created_at` | ISO 8601 | 创建时间 |
| `updated_at` | ISO 8601 | 最后活动 |
| `finished_at` | ISO 8601 或 null | 完成/失败时间 |
| `attempt_no` | null / 1 / 2 / 3 | 当前尝试次数 |
| `max_attempts` | 3 | 最大重试 |
| `dependencies` | [task_id, ...] | 前置任务 |
| `blocked_until` | ISO 8601 或 null | 阻塞到何时 |
| `created_by` | "system" / agent name | 创建者 |
| `required_capabilities` | {"agent_type": "generic"} | 能力要求 |
| `payload.handoff` | {leader, dispatch_mode, ...} | 分发策略 |

### 1.2 API 端点

| 方法 | 路径 | 返回 |
|------|------|------|
| GET | `/tasks` | 任务列表（全量，当前约 100 条）|
| GET | `/tasks/:id` | 单任务详情 |
| GET | `/agents` | Agent 列表（关联 lease_owner → agent name） |
| — | `/tasks/stats` | 422 不可用 → 客户端统计 |

### 1.3 状态机（目前已观察到的实际流转）

```
queued ──→ running ──→ done
  │           │
  │           ├──→ failed_final (max_attempts 耗尽)
  │           ├──→ needs_review (等待人工审查)
  │           ├──→ timeout_silent (agent 无响应)
  │           └──→ cancelled
  │
  └──→ blocked_permission (权限/ILS 拦截)
```

---

## 2. 页面布局

### 2.1 整体结构

```
┌─ Topbar ──────────────────────────────────────────────┐
│ OMIMA BESIDE / Task Monitor    [任务数] [在线 Agent]  │
├────────────────────────────────────────────────────────┤
│ ┌─ Status Summary Bar ───────────────────────────────┐│
│ │ done:30  running:0  queued:3  failed:9  needs:4   ││
│ │ blocked:5  cancelled:43  timeout:6                 ││
│ └────────────────────────────────────────────────────┘│
│ ┌─ Filters ──────────────────────────────────────────┐│
│ │ [Status ▼] [Type ▼] [Agent ▼] [Search...] [刷新]  ││
│ └────────────────────────────────────────────────────┘│
│ ┌─ Task Table ───────────────────────────────────────┐│
│ │ # │ 标题                    │状态│类型│Agent│时间   ││
│ │ 1 │ [X1] Fix orchestrator..│queued│dpy│—  │12:41  ││
│ │ 2 │ UAS Canvas P3...       │done  │dpy│Herm│06-05 ││
│ │ ...                                                ││
│ └────────────────────────────────────────────────────┘│
│ ┌─ Detail Panel (slide-in / 展开) ───────────────────┐│
│ │ ...选中任务的完整信息 + 时间线...                    ││
│ └────────────────────────────────────────────────────┘│
├─ Console Bar ────────────────────────────────────────┤
│ [← Cockpit]  [Manual Refresh]  [Auto: 10s ▼]        │
└─────────────────────────────────────────────────────┘
```

### 2.2 视觉风格约束

- 延续现有 cockpit 设计语言：glass card + dark theme + accent cyan (#4cc9d8)
- 状态用颜色编码（和 entry.js 一致）：
  - done → green (#7ddc9a)
  - running → cyan (#4cc9d8)
  - queued → amber (#e8c36a)
  - failed_final / timeout_silent → red (#ef7d7d)
  - needs_review / blocked_permission → violet (#a88cf2)
  - cancelled → dim (#4b6d7e)

---

## 3. 组件分解

### 3.1 Status Summary Bar

**功能**: 一行显示各状态任务数量，点击可快速过滤

**数据**: 客户端 group by `status`

**交互**:
- 每个数字是可点击的 chip → 设置 filter 为该状态
- 当前激活的 chip 高亮
- 总数显示在右侧

### 3.2 筛选器

| 筛选项 | 类型 | 选项来源 |
|--------|------|----------|
| Status | 多选 chips | 客户端去重所有 status |
| Task Type | 下拉 | coding / deployment |
| Target Agent | 下拉 + 搜索 | GET /agents → online agents |
| 时间范围 | 快捷按钮 | 今天 / 本周 / 全部 |
| 关键词 | 输入框 | 模糊搜索 title |

**去抖**: 关键词输入 300ms 去抖

### 3.3 Task Table

**列定义**:

| 列 | 宽度 | 内容 | 排序 |
|----|------|------|------|
| 状态指示 | 8px | 色点 | — |
| 标题 | flex | title（截断+tooltip），新任务（<1h）加 "NEW" 标记 | ✓ |
| 状态 | 80px | 中文状态标签 chip | ✓ |
| 类型 | 60px | task_type chip | ✓ |
| Agent | 100px | lease_owner → agent name（关联 agents 数据） | ✓ |
| 优先级 | 50px | ★ 图标 (P1-P5) | ✓ |
| 创建时间 | 120px | 相对时间（"2h ago"）+ hover 显示精确时间 | ✓ |

**交互**:
- 点击行 → 打开详情面板
- 列头点击 → 排序
- 默认排序：status（活跃在前）+ created_at desc
- 虚拟滚动（任务可能超过 100 条）

### 3.4 Task Detail Panel

**触发**: 点击表格行

**展示**: 滑入式面板（从右侧）或展开式卡片（在表格下方）

**内容分区**:

```
┌─ Detail Header ──────────────────────────────────────┐
│ [状态 chip]  [X1] Fix orchestrator poll...     [×]   │
├─ Meta Grid (2列) ────────────────────────────────────┤
│ ID          │ 8d8b281b-...c263895                     │
│ Task Type   │ deployment                              │
│ Priority    │ P1                                      │
│ Created     │ 2026-06-06 20:41 CST                    │
│ Created By  │ system                                  │
│ Target      │ hermes-jd-ecs (指定 agent)              │
│ Lease       │ hermes-jd-ecs · 过期 21:31              │
│ Attempt     │ 1 / 3                                   │
│ Finished    │ — (未完成)                              │
│ Blocked     │ —                                       │
├─ Dependencies ────────────────────────────────────────┤
│ 无前置依赖                                            │
├─ Description ─────────────────────────────────────────┤
│ 当前任务分发有两个核心 bug...                          │
│ (完整 markdown 文本，折叠 > 5 行)                     │
├─ Timeline (简易) ─────────────────────────────────────┤
│ ● 20:41:42  创建 (system)                             │
│ ○ 21:01:28  lease 获取 (hermes-jd-ecs)                │
│ ○ ... (待续)                                         │
└──────────────────────────────────────────────────────┘
```

**时间线数据来源**: 当前 orchestrator 没有 `/tasks/:id/attempts` 或事件日志端点，所以时间线只能用 `created_at` / `lease_expires_at` / `updated_at` / `finished_at` 拼出 2-4 个节点。后续如有 event log 再丰富。

---

## 4. 数据流

```
Entry (已有的 agent pool 视图)
  │
  ├── btn "Task Monitor" 或 Dashboard → Task Monitor
  │
  ▼
startTaskMonitor(container)
  │
  ├── invoke("fetch_orchestrator_data")  // 复用已有 Rust command
  │   返回: { agents, tasks, fetch_ms, error }
  │
  ├── 客户端处理:
  │   - tasks 按 status group → Summary Bar
  │   - tasks 按 filter 筛选 → Table rows
  │   - agents 用于 lease_owner UUID → name 映射
  │
  ├── 选中 task → 展开 Detail Panel
  │   - 复用 tasks 已有数据（不额外请求）
  │   - 如需最新 lease 状态 → invoke 轮询
  │
  └── 自动刷新: setInterval 10s (可调)
```

---

## 5. Rust 后端变更

**不需要新增 command**——当前 `fetch_orchestrator_data` 已经返回 agents + tasks 全量数据，监控面板纯前端消费即可。

如果后续任务超过 500 条需要分页，再加 `fetch_tasks_page(page, size, filters)`。

---

## 6. 实施范围

### 6.1 本阶段做

| 功能 | 优先级 | 说明 |
|------|--------|------|
| Task Table（含排序） | P0 | 核心视图 |
| Status Summary Bar（可点击过滤） | P0 | 快速导航 |
| 基本筛选（status + type） | P0 | 减少噪点 |
| Task Detail Panel（metas + description） | P0 | 信息完整 |
| 10s 自动刷新 + 清理 | P0 | 实时性 |
| Agent name 映射 | P0 | 易读性 |

### 6.2 后续做

| 功能 | 优先级 | 前置条件 |
|------|--------|----------|
| 关键词搜索 | P1 | — |
| 时间筛选（今天/本周/全部） | P1 | — |
| 简易时间线 | P2 | — |
| 详情面板 → 取消/重试任务 | P2 | 需 POST `/tasks/:id/cancel` 等端点 |
| 虚拟滚动 | P2 | 任务 > 200 条时 |
| 分页 | P2 | orchestrator 支持分页参数 |
| WebSocket 实时推送 | P3 | Gateway 支持 |

---

## 7. 待确认项

| # | 问题 | 影响 |
|---|------|------|
| 1 | `/tasks` 目前全量返回 100 条——后续上限是多少？什么时候需要分页？ | 决定是否现在就做虚拟滚动 |
| 2 | 是否需要在监控面板里操作任务？（取消/重试/改优先级） | 决定 Detail Panel 是否加操作按钮 |
| 3 | orchestrator 是否有计划加 event log 端点？ | 决定时间线能做多细 |
