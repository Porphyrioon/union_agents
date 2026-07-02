# Omima Cockpit 中文化对照表

> 中文界面设计 · 2026-06-06
>
> 当前状态：dashboard 标签大多已是中文，entry/splash 和所有交互文案仍是英文。
> 本文列出每处界面文字的英文原文 + 建议中文 + 说明。

---

## Splash

| 原文 | 建议中文 | 说明 |
|------|----------|------|
| System Booting | 系统初始化 | 或"系统引导中" |
| Agents Handshake | Agent 握手 | 或"Agent 接入中" |
| Iron Law Loading | 铁律加载 | 专有名词保留 English |
| ENTER COCKPIT | 进入指挥舱 | 全大写 → 中文保持简洁 |

---

## Entry — Topbar

| 原文 | 建议中文 | 说明 |
|------|----------|------|
| OMIMA BESIDE / UAS Cockpit | OMIMA BESIDE / UAS 指挥舱 | 或"协驾舱"？ |
| System Ready | 系统就绪 | |
| Agents Standby | N 台 Agent 待命 | 动态拼接数字 |
| Iron Law Active | 铁律守护中 | |

---

## Entry — Center

| 原文 | 建议中文 | 说明 |
|------|----------|------|
| Mode: Companion | 模式：协同 | Companion 意译 |
| Mode: Standard | 模式：标准 | |
| Mode: Silent | 模式：静默 | |
| Agents Online | 在线 Agent | |
| Active Tasks | 活跃任务 | |
| Review Gates | 审查门禁 | |

---

## Entry — Right Panel

| 原文 | 建议中文 | 说明 |
|------|----------|------|
| Iron Law Coverage | 铁律覆盖率 | |
| （已有）可信过程证明 | — | ✓ 已中文 |

---

## Entry — Agent Detail Panel

| 原文 | 建议中文 | 说明 |
|------|----------|------|
| ID | 标识符 | 或保留"ID"——UUID 太长，中文反而不自然 |
| Status | 状态 | |
| Type | 类型 | |
| Host | 主机 | |
| OS | 操作系统 | |
| Shell | 终端 | 或"命令行" |
| Concurrency | 并发数 | |
| Heartbeat | 心跳 | |
| Capabilities | 能力 | |
| just now | 刚刚 | |
| Nm ago | N 分钟前 | |
| Nh ago | N 小时前 | |
| never | 无记录 | heartbeat 从未发送过 |

---

## Entry — Dispatch Panel

| 原文 | 建议中文 | 说明 |
|------|----------|------|
| Dispatch Task | 下发任务 | |
| Task type: Coding | 任务类型：编程 | |
| Task type: Deployment | 任务类型：部署 | |
| Task title... | 任务标题... | placeholder |
| Task description (optional)... | 任务描述（选填）... | |
| Send Task | 发送 | |
| Cancel | 取消 | |
| Agent offline — dispatch unavailable | Agent 离线，无法下发 | |
| Please enter a task title | 请输入任务标题 | |
| Dispatching... | 下发中... | |
| Task dispatched: | 任务已下发： | |
| Error: | 错误： | |

---

## Entry — Status Messages

| 原文 | 建议中文 | 说明 |
|------|----------|------|
| System Running | 系统运行中 · N 在线 · Nms | |
| Degraded: | 降级： | |
| No agents online | 无在线 Agent | |
| Orchestrator unreachable | 编排器无响应 | |
| Orchestrator offline | 编排器离线 | |
| Checking... | 检测中... | |
| No agents connected | 无 Agent 连接 | |
| No active tasks | 无活跃任务 | |
| No blockers | 无阻塞 | |
| All tasks running or completed | 所有任务运行中或已完成 | |
| N blockers | N 项阻塞 | |

---

## Entry — Bottom Bar

| 原文 | 建议中文 | 说明 |
|------|----------|------|
| Enter Cockpit | 进入指挥舱 | |
| Companion | 协同 | 或保留 English？Companion 是调度策略术语 |
| Standard | 标准 | |
| Silent | 静默 | |
| System Health | 系统健康 | |
| Dashboard → | 仪表盘 → | |
| Last Session → | 最近会话 → | |

---

## Dashboard

| 原文 | 建议中文 | 说明 |
|------|----------|------|
| OMIMA BESIDE / Dashboard | OMIMA BESIDE / 仪表盘 | |
| System Running | 系统运行中 | |
| Dashboard | 仪表盘 | |
| Today | 今天 | |
| Week | 本周 | |
| Month | 本月 | |
| Export Report | 导出报告 | |
| ← Cockpit | ← 指挥舱 | |
| N working / N online | N 工作中 / N 在线 | |
| N done / N run | N 完成 / N 运行 | |
| Session · N agents | 会话 · N Agent | |
| No agents | 无 Agent | |
| Report export — coming in v0.2 | 报告导出 — v0.2 开放 | |

---

## 待讨论

| # | 问题 | 选项 |
|---|------|------|
| 1 | "Cockpit" 中文翻译统一用哪个？ | A) 指挥舱（军事感） B) 协驾舱（伙伴感） C) 驾驶舱（中性） |
| 2 | "Companion" / "Standard" / "Silent" 保留 English 还是翻译？ | A) 翻译（协同/标准/静默） B) 保留 English（调度术语，翻译反而迷惑） |
| 3 | Detail panel 里的 "ID" / "OS" / "Shell" 标签翻译吗？ | A) 翻译 B) 保留 English（技术术语） C) 大部分翻译，ID/OS 保留 |
| 4 | 品牌名 "Omima Beside" 中文化吗？ | A) 不翻译 B) "欧米玛·伴行" C) "Omima 伴行" |
