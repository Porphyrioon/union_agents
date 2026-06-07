# UAS 用户指南 v1.0

> 给**人**看的，不是给 Agent。
> 如果你刚接触 UAS，从第一章开始读。如果你在选机器，直接跳第三章。

---

## 一、UAS 是什么，能干什么

UAS = Union Agent System。一句话：**用自然语言同时指挥多台机器上的多个 AI Agent 干活。**

和你熟悉的 AI 工具对比：

| 工具 | 模式 | 同时 Agent 数 | 跨机器 |
|------|------|:---:|:---:|
| ChatGPT / DeepSeek 网页版 | 一问一答 | 1 | ❌ |
| Cursor / Windsurf | 一个项目一个 AI | 1 | ❌ |
| Claude Code CLI | 一个终端一个 Claude | 1 | ❌ |
| **UAS Cockpit** | 指挥舱调度多个 Agent | **1~30** | ✅ |

### 典型场景

| 场景 | 怎么用 | 涉及 Agent |
|------|--------|-----------|
| **个人开发助手** | 打开 Cockpit → 选老三 → 说「帮我写个脚本」 | 1 个 |
| **代码审查** | 老三写代码，老何审查 | 2 个 |
| **多项目并行** | SCC 部署后端，O4 改 Go 代码，老何写文档 | 3 个 |
| **跨机器协作** | 老三在 Windows 编译，SCC 在 Linux 部署 | 2 台机器 |
| **自动化流水线** | TCC 发任务 → Agent 接单 → 完成 → 自动下一环 | N 个 |

---

## 二、Agent 选型：谁适合你

> 以下是基于实战踩坑的结论，不是纸面参数对比。

### 2.1 选型总表

| Agent | 适合谁 | 不适合谁 | 一句话评价 |
|-------|--------|---------|-----------|
| **🏆 Hermes Agent** | **所有人**。新手到老手 | — | 稳定、易用、功能强大。个人使用首选 |
| Reasonix | 老运动员：懂 prompt、懂规则、知道怎么治它 | 新手 | v4flash/Pro 狂暴模式会让新手砸电脑 |
| OpenCode | 项目规模大、需要深度 IDE 集成的团队 | 个人用户 | 太重了，装完要先配一堆东西 |
| ~~OpenClaw~~ | — | 所有人 | 垃圾，扔掉 |
| ~~Claude Code~~ | — | 个人用户 | 成本高、第三方认证麻烦、沙箱限制太操蛋 |

### 2.2 怎么选

```
你是个人用户？
  └─ 是 → Hermes Agent，别想了
  └─ 不是（团队/多机器）→ 继续往下

你有经验吗？（写过 prompt、调过 temperature、知道怎么训 Agent）
  └─ 有 → Hermes 主力 + Reasonix 辅助（推理任务）
  └─ 没有 → 只用 Hermes，别碰其他的

你需要跨语言大项目？（Go + Python + 前端，代码量 > 5 万行）
  └─ 是 → Hermes + OpenCode（忍着重）
  └─ 不是 → Hermes 够用
```

### 2.3 实战建议

| 场景 | 装什么 | 配置要点 |
|------|--------|---------|
| 日常写代码、改 bug | Hermes Agent ×1 | 装好就能用，不用调 |
| 复杂推理、架构分析 | Hermes + Reasonix | Reasonix 配 Pro 模型，别用 Flash |
| 多项目并行推进 | Hermes × N 台机器 | 每台机器一个 Hermes，Cockpit 统一管 |
| 运维 + 开发分离 | Hermes（开发）+ Hermes（部署） | 部署那台关掉代码修改权限 |
| Windows 桌面 + Linux 服务器 | Hermes（Win）+ Hermes（Linux） | 两种环境的好处都能吃到 |

> ⚠️ **不推荐的组合**：Claude Code + 任何东西。它在沙箱里会卡住 git pull、npm install 等常规操作，维护类任务基本做不了。

---

## 三、买什么机器

### 3.1 Agent 节点（跑 Agent 的机器）

Agent 本身不跑模型——模型调用走 API。所以 Agent 节点不需要 GPU，**廉价 VPS 就行**。

| 用途 | 推荐配置 | 月费参考 | 推荐机型 |
|------|---------|---------|---------|
| 个人开发 Agent | 2C4G，40G SSD | ¥30-60 | 腾讯云轻量、阿里云 ECS |
| 编译/构建 Agent | 4C8G，60G SSD | ¥80-150 | 同上 + 按量付费 |
| 轻量实验节点 | 1C2G，20G SSD | ¥15-30 | 任何 VPS 最低配 |
| 香港出口节点 | 1C1G，20G SSD | ¥30-50 | 腾讯云香港轻量 |

**具体型号建议：**

| 云厂商 | 机型 | 配置 | 月费 | 推荐场景 |
|--------|------|------|------|---------|
| 阿里云 | ecs.e-c1m2.large | 2C4G | ¥68 | Agent 主力节点 |
| 腾讯云 | 轻量应用服务器 | 2C4G 60G | ¥65 | Agent 主力节点 |
| 移动云 | 通用型 g1 | 2C4G | ¥55 | Agent 节点（有免费额度） |
| AWS Lightsail | $5 套餐 | 1C1G 20G | ~¥35 | 海外实验节点 |
| 腾讯云香港 | 轻量 HK | 1C1G 25G | ¥32 | 代理/出口节点 |

### 3.2 Orchestrator / Gateway（中枢服务器）

**只需要一台。** 所有 Agent 连它。

| 配置 | 说明 |
|------|------|
| **最低**：2C4G，40G SSD | 支持 5-10 个 Agent |
| **推荐**：4C8G，80G SSD | 支持 20-30 个 Agent + RAG + MCP |

当前生产环境：**阿里云 ECS，4C8G，111.228.42.18**。

### 3.3 要不要买 GPU 机器？

**不要。** Agent 调模型走 API（DeepSeek / Claude / GLM），不需要本地 GPU。除非你要：
- 本地跑开源模型（Llama、Qwen 等）→ 需要 GPU
- 训练/微调模型 → 需要 GPU

---

## 四、怎么添加一台新的 Agent 节点

### 4.1 准备工作

1. 买一台 VPS（参考上表）
2. 确保能 SSH 上去
3. 确保能访问 `111.228.42.18:8000`（Orchestrator）

### 4.2 安装 Agent

```bash
# SSH 到新机器
ssh root@<新机器IP>

# 安装 Hermes Agent（首选，稳定易用）
curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash

# 配置环境变量
cat > ~/.hermes/config.yaml << EOF
orchestrator_url: "http://111.228.42.18:8000"
agent_name: "新来的"
agent_type: "hermes"
EOF

# 配置模型（用 DeepSeek 性价比最高）
hermes config set model deepseek-v4-pro
hermes config set provider deepseek

# 启动 Agent
hermes agent start
```

> 💡 如果机子太弱跑不动 Hermes，再考虑 Reasonix：
> ```bash
> # 备选方案：Reasonix（仅老运动员）
> pip install reasonix && reasonix agent start
> ```

### 4.3 验证

```bash
# 在 Cockpit 里应该能看到新 Agent
# 或者用 API 查
curl http://111.228.42.18:8000/agents | grep "新来的"
```

### 4.4 配置 SSH Key（让 Agent 能提交代码）

```bash
# 在新机器上生成密钥
ssh-keygen -t ed25519 -C "new-agent@uas" -f ~/.ssh/id_ed25519

# 把公钥发给老何，让他加到服务器 authorized_keys
cat ~/.ssh/id_ed25519.pub
```

---

## 五、Cockpit 怎么用

### 5.1 打开方式

目前是 Tauri 桌面应用（Windows/Mac/Linux）。下载 `Omima Beside` 安装包，首次启动走 4 步向导。

### 5.2 主要界面

| 区域 | 功能 |
|------|------|
| 左侧 Agent 列表 | 看谁在线，点击选择对话对象 |
| 中间聊天面板 | 跟 Agent 对话（v0.3 规划中） |
| 右侧面板 | 「可信过程」看任务流，「对话」Tab 聊天 |
| 底部统一输入框 | 直接说人话，ILS 自动分析意图 |
| 底部按钮栏 | 进仪表盘 / 思维流 / Git 工作区 / 设计模式 |

### 5.3 常用操作

| 你想做的事 | 怎么做 |
|-----------|--------|
| 让老三写代码 | 点老三 → 输入「帮我写个 xxx」→ 回车 |
| 让老何审查代码 | 点老何 → 输入「review xxx.py」→ 回车 |
| 同时派多个任务 | 底部输入框 → 「让老三修 bug1，让 SCC 部署到服务器」→ ILS 自动拆解分配 |
| 看 Agent 在干什么 | 思维流 → 点任务 → 查看事件时序 |
| 看整体数据 | 仪表盘 → KPI + 图表 |
| 管理 Git | 底部「Git 工作区」→ 查看 worktree 列表 |

---

## 六、常见问题

### Q: Agent 离线了怎么办？
检查 Agent 机器上的 `poll.js` 进程是否在跑。重启 Agent 进程即可。

### Q: Agent 做任务一直不完成？
去思维流看事件。可能是 `needs_review` 导致重试循环——让 Agent 改用 `pass`。

### Q: 香港节点连不上 GitHub？
JD-ECS 上已有 v2ray 代理（SOCKS5 :10808），配好 `ProxyCommand` 即可。见 `/root/.ssh/config`。

### Q: 怎么添加新的 AI 模型？
修改 Agent 的环境变量，不同 Agent 类型配置方式不同：
- Hermes Agent：`hermes config set model <模型名>` + `hermes config set provider <提供商>`
- Reasonix：在 Agent 配置文件中指定 provider
- OpenCode：`OPENAI_API_KEY` + `OPENAI_BASE_URL` + `OPENAI_MODEL`（太重，不推荐个人用）

---

## 七、进阶：实验性多 Agent 协作网络

如果你想搭一个完整的「AI 团队」：

```
┌─────────────────────────────────────────────┐
│                Cockpit (你的桌面)             │
│           Tauri app, 统一指挥界面             │
└──────────────┬──────────────────────────────┘
               │
┌──────────────▼──────────────────────────────┐
│          Orchestrator (JD-ECS :8000)         │
│          + Gateway (:8001)                   │
│          + RAG (:8010)                       │
│          + MCP (:3000)                       │
└──────┬───────┬───────┬───────┬──────────────┘
       │       │       │       │
   ┌───▼──┐ ┌─▼───┐ ┌─▼───┐ ┌▼────┐
   │老三   │ │老何 │ │SCC  │ │ O4  │
   │Win    │ │ECS  │ │ECS  │ │VPS  │
   │Reason │ │Hermes│ │Hermes│ │Open │
   └───────┘ └─────┘ └─────┘ └─────┘
```

**机器清单：**

| 角色 | 机器 | 配置 | 月费 |
|------|------|------|------|
| 中枢 (Orch+GW+RAG+MCP) | 阿里云 ECS | 4C8G 80G | ¥200 |
| 老三 (推理分析) | Windows 笔记本 | 已有 | ¥0 |
| 老何 (审查部署) | 中枢上 co-locate | 已有 | ¥0 |
| SCC (运维) | 中枢上 co-locate | 已有 | ¥0 |
| O4 (Go 开发) | 移动云 g1 | 2C4G | ¥55 |
| 代理出口 | 腾讯云香港 | 1C1G | ¥32 |

**总月费：¥287 跑一个 5-Agent 团队。**
