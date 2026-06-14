# UnionAgents 开发规范 v1.0

日期：2026-06-14  
状态：生效  
适用：所有参与 UnionAgents 开发的 Agent 和开发者

---

## 1. 核心约束（不可违反）

### 1.1 先读决策文档，再动代码

任何修改前必须先读：

- `docs/channel-protocol-standard.md`（通信协议）
- `docs/go-code-standard.md`（组件边界）
- 当前 phase 的决策文档

不得依据个人理解、外部参考或上一会话记忆直接写代码。

### 1.2 禁止手搓 Python 脚本作为主线修复方案

Python 版本已放弃。以下形式一律禁止进入主线：

- Python bridge / Python watcher / Python glue
- 任何写 `outbox.ndjson`、`inbox.sock`、`inbox.ndjson` 的 Python 常驻脚本
- `systemd` 单元里 `ExecStart=/usr/bin/python3 ...` 的长期服务

例外：一次性数据迁移、本地调试工具，且必须明确标注 `# debug only`。

### 1.3 禁止随意打补丁

补丁必须满足：

1. 说明补丁解决的具体问题（不是现象，是根因）
2. 说明补丁在完整链路中的位置
3. 说明补丁影响的 systemd 单元
4. 说明回滚方式

不满足以上任一项的补丁必须撤销。

### 1.4 禁止并行保留多条等价主线

某一功能只允许一条主线实现路径。当多条路径同时存在时，必须：

- 明确标记哪条是主线（active）
- 明确标记哪条是 legacy（将删除）
- 立即停止向 legacy 路径添加新功能

当前已确认 legacy 的路径：

| 命令/模式 | 状态 |
|---------|------|
| `ils daemon` | legacy，不作为新接入主线 |
| `ils bridge` / `ils bridge listen` | legacy/debug |
| `ils event consume` | legacy/debug |
| `/root/hermes-bridge/` Python 脚本 | legacy，临时存在 |

### 1.5 禁止通过长期子进程解决通信问题

Agent 通信必须由 Agent 本体进程承担。

**不允许：** 为每个 Agent 启动一个长期伴随的 bridge / daemon / watcher 子进程。

**允许：** Agent 本体进程内嵌 ILS 通信库，或调用 `ils ws` 作为同进程通信循环。

### 1.6 不得引入未经老板确认的新架构层名

以下架构层名已固定：

- `Gateway`（连接/路由层）
- `Orchestrator`（任务/Agent 注册层）
- `OB`（运营看板/通讯手台）
- `ILS CLI`（Agent 暗线入口）
- `Agent Runtime`（执行层）

新增任何架构层名前必须先经过老板口头确认。

### 1.7 不得把待论证问题写成已决策方案

文档标题含 `草案`、`建议`、`proposed` 的文档不得当作执行依据。

论证未完成前，描述应使用「建议」「待确认」「候选」，不得使用「已决策」「当前方案」「标准」。

---

## 2. 新功能开发流程

```text
1. 读相关决策文档
2. 写验收命令（先写验收，再写代码）
3. 说明影响哪些 systemd 单元
4. 实现
5. 运行验收命令确认通过
6. 更新 DEVLOG.md
```

验收命令必须是可直接执行的 shell 命令，不接受「打开浏览器手动验证」作为唯一验收方式。

---

## 3. 服务端改动规则

每次改动 JD-ECS 上的服务，必须说明：

- 改了哪个文件（绝对路径）
- 影响哪个 systemd 单元
- 用什么命令验证改动生效
- 如何回滚（`systemctl restart xxx` 或 `git checkout xxx`）

---

## 4. 禁止事项速查

| 禁止 | 原因 |
|------|------|
| 手搓 Python 常驻脚本 | Python 版本已放弃，增加维护复杂度 |
| 未说明根因直接打补丁 | 补丁叠补丁，根因永不解决 |
| 并行维护多条等价主线 | 导致 Agent 接入时不知道按哪套工作 |
| 为每个 Agent 启动长期子进程通信代理 | ECS 资源不可控，故障面随 Agent 数量线性放大 |
| 引入未确认的新架构层名 | 概念混乱是当前所有偏移的根源 |
| 把外部方案直接套用为内部决策 | 飞书/Lark CLI 是借鉴对象，不是照搬对象 |

---

*本文档由 CC / 老何 / 小寇署名前为草案，署名后生效。*
