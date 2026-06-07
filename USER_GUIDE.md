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

---

## 附录：AI Coding CLI 全图横评

> 2026 年市场上 30+ 款 AI 编程 CLI 工具。以下分**国内可用**（无需魔法）和**国外需魔法**两类对比。
> 标 ⚡ 的是老板亲自踩过坑的。

### A. 国内可用（无 VPN，直连）

| 工具 | 产地 | 类型 | 月费 | 模型支持 | 实战判词 |
|------|------|------|:---:|---------|---------|
| 🏆 **Hermes Agent** ⚡ | Nous Research | CLI | ¥0（BYOK） | 任意 | **个人首选。** 稳定、易用、功能强大。新手到老手通用 |
| **Reasonix** ⚡ | 国内 | CLI | ¥0（BYOK） | 任意 | 老运动员专用。v4flash 狂暴模式会让新手砸电脑 |
| **Qwen Code** | 阿里 | CLI | **免费 API** | Qwen 系列 | Apache 2.0 开源。阿里补贴期，薅羊毛正当时 |
| **iFlow CLI** | 阿里心流 | CLI | ¥0（开源） | GLM-5/Kimi/MiniMax 等 | 迭代极快，每周发版。终端玩家和极客最爱 |
| **Kimi Code CLI** | 月之暗面 | CLI | ¥0（BYOK） | Kimi K2.5 | 支持 100 Agent 群集模式，野心大 |
| **OpenCode** | 国内开源 | CLI | ¥0（BYOK） | **75+ 提供商** | 模型自由度高，本地优先。MIT 许可。但太重，个人用费劲 |
| **腾讯 CodeBuddy** | 腾讯 | CLI+IDE | 免费 | 混元+DeepSeek | 85% 腾讯程序员在用。企业级，微信生态深度集成 |
| **通义灵码** | 阿里 | IDE 插件 | 免费 | Qwen 系列 | 工号 AI001。云原生场景最强，Java/Go 断层优势 |
| **Trae** | 字节 | IDE | **永久免费** | Claude/GPT 等 | 字节版 Cursor 平替，中文适配 9.8 分 |

### B. 国外（需 VPN + 美元支付，个人不推荐）

| 工具 | 产地 | 月费 | 亮点 | 为什么不推荐 |
|------|------|:---:|------|-------------|
| ~~Claude Code~~ ⚡ | Anthropic | $17-200 | SWE-bench 80.9%，1M 上下文 | **沙箱操蛋。** git pull 都卡。第三方认证流程反人类。成本高 |
| ~~Codex CLI~~ | OpenAI | $20（Plus） | GPT-5 系列，云沙箱 | 得先有 ChatGPT Plus。OpenAI 封号风险 |
| ~~Gemini CLI~~ | Google | 免费 1000 次/天 | Gemini 2.5 Pro，1M 上下文 | Google 账号注册需要海外手机号 |
| ~~GitHub Copilot CLI~~ | Microsoft | $10/月 | 深度 GitHub 集成 | GitHub 时不时抽风。50 次/月免费不够用 |
| ~~Aider~~ | 开源 | $0 + API 费 | Git 原生，成熟 | 需要自己配模型 API，入门门槛高 |
| ~~Cline~~ | 开源 | $0 + API 费 | 500 万安装量 | VS Code 插件形态，不是独立 CLI |
| ~~Windsurf~~ | Codeium | $20/月 | Flow 持久上下文 | IDE 形态，重。个人用户杀鸡用牛刀 |
| ~~Cursor~~ | Anysphere | $16/月 | 最好用的 Tab 补全 | IDE 形态。国内支付麻烦 |
| ~~OpenClaw~~ ⚡ | 开源 | $0 + API 费 | 接国产模型 | **垃圾。** 已实测，扔掉 |
| ~~Goose~~ | Block | $0 + API 费 | Apache 2.0，MCP 原生 | 配置 MCP server 门槛高 |

### C. 快速决策：你到底该用哪个

```
你是个人开发者，在中国大陆？
  │
  ├─ 是 → Hermes Agent。装好就能用，配个 DeepSeek API 月费不到 ¥50
  │      如果想试试别的：Qwen Code（免费 API 薅羊毛）> iFlow CLI（极客）
  │
  └─ 不是 → 看预算
            ├─ $0 预算 → Gemini CLI（免费 1000 次/天）
            ├─ $20/月 → Claude Code（最强但沙箱烦）
            └─ $200/月 → Claude Code Max + Cursor + Aider 全家桶

你是小团队（3-10 人），有服务器？
  │
  ├─ 国内云 → Hermes Agent × N 台 + UAS Orchestrator 统一调度
  └─ 海外云 → Claude Code（主力）+ Aider（辅助审查）

你是企业（100+ 人），对安全有要求？
  │
  ├─ 国内 → 腾讯 CodeBuddy 企业版 / OpenCode 私有部署
  └─ 海外 → Augment Code / Amazon Q Developer
```

### D. 开销速算

| 方案 | 月费 | 包含 |
|------|:---:|------|
| **最低配（个人）** | **¥30-50** | Hermes Agent + DeepSeek API |
| 标准配（个人进阶） | ¥50-100 | Hermes + 移动云 g1 VPS 跑第二个 Agent |
| 小团队（3 Agent） | ¥200-300 | Hermes ×3 + ECS 中枢 + DeepSeek API |
| 薅羊毛配 | ¥0-20 | Qwen Code 免费 API + VSCode |
| 国外全家桶 | $50-200 | Claude Code + Cursor + Copilot + VPN 月费

---

## 附录二：IDE 选型横评

> Agent CLI 负责干活，IDE 负责你看着它干活。以下按**轻→重**排列。
> 标 ⚡ 的是老板亲自踩过坑的。

### A. 通用 IDE（个人开发）

| IDE | 体重 | 月费 | 判词 |
|-----|:---:|:---:|------|
| **Zed** | 🪶 最轻 | ¥0（开源） | Rust 原生，秒开。极简主义首选。但插件生态还在发育 |
| 🥇 **VSCode** | 🏋️ 适中 | ¥0 | **最朴素的选择。** 插件全、社区大、不折腾。不订阅任何官方服务也能用得很舒服 |
| Cursor ⚡ | 🏋️ 适中 | $16/月 | VSCode 魔改版。Tab 补全最好。但不付费=阉割版，没法用 |
| Windsurf ⚡ | 🏋️‍♂️ 偏重 | $20/月 | Flow 持久上下文。但不付费=阉割版，没法用 |
| Antigravity | 🐘 最重 | $20-250/月 | Google 出品。内置 Chrome、并行 Agent。太重了，个人杀鸡用牛刀 |

> 💡 **结论**：不订阅官方服务 → 用 VSCode。阉割版 IDE 都是半成品，别碰。

### B. 国产 IDE

| IDE | 厂商 | 判词 |
|-----|------|------|
| 🏆 **华为 CodeArts（云码道）** | 华为 | **绝对最强！薅羊毛最香，没有之一！** 纯粹为工程而生，产品逻辑无出其右。专业性最强、约束最强、指向性最强。企业开发工作流专用。其他家（阿里/百度）只是引流工具，和真正的 IDE 差了十万八千里 |
| ~~Trae~~ ⚡ | 字节/火山引擎 | **垃圾。** 太重、偷数据、仅允许单点登录、处处限制用户、极不友好。火山引擎全系骗子——尤其 Coze，产品逻辑极其粗糙，对个人用户灾难级 |
| ~~腾讯 CodeBuddy~~ | 腾讯 | **垃圾中的战斗机。** 每天爆几百个僵尸进程，谁电脑扛得住？ |
| ~~通义灵码~~ | 阿里 | 引流工具，不是真正的 IDE。产品力跟云码道没法比 |
| ~~百度 Comate~~ | 百度 | 同上。引流用的，别当真 |

> ⚠️ **远离火山引擎全系产品**：Trae、Coze、以及任何挂火山引擎牌子的东西。
> 
> ⚠️ **远离腾讯 CodeBuddy**：僵尸进程制造机。
> 
> 💡 **国产 IDE 只看云码道。** 其他家都是为了给自己的云服务引流，只有云码道是在认真做 IDE。

---

## 附录三：API 和模型选型

> 大模型 API 是 Agent 的发动机。选错模型 = 给法拉利加 92 号油。

### A. API 购买

| 平台 | 推荐度 | 判词 |
|------|:---:|------|
| 🥇 **DeepSeek 官方** | ⭐⭐⭐⭐⭐ | **按量计费首选。** 性价比之王，国内直连，不折腾 |
| 阿里云百炼 | ⭐⭐⭐⭐ | Qwen 系列 API 最稳。Qwen Code 甚至有免费 API |
| 移动云 | ⭐⭐⭐ | 模型多（GLM/DeepSeek/Qwen），有免费额度。GLM5.1 月度配额常耗尽 |
| ~~火山引擎~~ | ❌ | 骗子。远离 |
| ~~小米 MIMO~~ | ❌ | token plan 仅 MiMo 系列，锁死没得选 |
| ~~百度千帆~~ | ❌ | token plan 套路多 |
| ~~京东云~~ | ❌ | 别碰 |
| ~~MiniMax~~ | ❌ | 铁律禁用 |

### B. 模型选择

| 场景 | 模型 | 原因 |
|------|------|------|
| 🥇 **全场景通用** | **Kimi K2.5** | 国内大模型首选。推理强，中文理解深 |
| 🥈 开发/编程项目 | **DeepSeek V4 / V3** | 代码能力最强，性价比最高 |
| 超长上下文 | Kimi K2.5 | 长文本理解无人能敌 |
| 免费薅羊毛 | Qwen Code（阿里免费 API） | 补贴期，不用白不用 |
| ~~MiniMax~~ | — | 铁律禁用 |

---

## 结语：vibe coding 之后

> 这份指南评测了 19 款 CLI、9 款 IDE、12 个 API 平台。
> 但它们都是**过渡产品**。

**CLI 没有错。** CLI 是工具，工具好不好用看谁来用。**Agent 操作 CLI 就很合理**——机器对机器，高效、精确、可组合。CLI 天生就是给 Agent 设计的接口。

**人应该用聊天框。** 黑乎乎的命令行对普通用户是劝退器，复杂的 GUI 桌面端也是中间态。用户体验的终局，**其实就一个聊天框**——最简单、最方便、最全能。你对聊天框说一句话，Agent 网络在背后通过 CLI 干活，结果回到聊天框。

```
谁          用什么          为什么
──────────────────────────────────────────
Agent  →   CLI           机器对机器，高效精确
人     →   聊天框         最简单最方便最全能
人     →   Desktop GUI   过渡产物，最终消亡
```

**vibe coding 必然被淘汰。** 因为它的核心假设是「人描述 → AI 执行」，但人描述需求本身就是瓶颈。真正的未来不是人指挥 AI 写代码，而是**意图驱动**——你只需要表达「要什么」，系统自己拆解、分配、验证、交付。

**Omima 就是这个聊天框。** 它不是又一个 Agent CLI，不是又一个 IDE，不是又一个 GUI。它是一个**意图入口**——UnionAgents 的统一语义输入框。你不再「写代码」，你只是在表达意图。Agent 网络通过 CLI 干活，结果回到你的聊天框。

**暗世界才是 Agent 的舞台。** 用户只看到一个聊天框。但在看不见的地方——orchestrator 在调度任务，ILS 在向量化解构意图，RAG 在沉积经验，多个 Agent 在并行执行，boundary 在安全护栏内验证交付。这一切，用户不需要知道，也不需要看见。

**暗世界，才是真正实现的产品形态。** 这不是抽象概念——是字面意义。

手机、聊天框、电脑、IDE、GUI——这些都是**表世界**。表世界是皮。

暗世界是引擎。orchestrator 调度，ILS 解构意图，RAG 沉积经验，多 Agent 并行，boundary 护栏——这些是暗世界的运行时。

但暗世界不止于此。**Omima 的存储本身就是暗世界。** 用户的私密照片存进 Omima，会被打碎成碎片，分散存储在全球 330 台服务器中。任何一台服务器上只有无意义的碎片。拖库攻击？拖出来的是一堆拼不回去的碎片。数据不存在于任何「一台」服务器上——它存在于「一片」网络中。

这就是暗世界的一角：分布式、碎片化、去中心化。表世界只负责呈现，功能和安全全在暗世界。Omima 是一个暗世界产品。

```
vibe coding 时代           Omima 时代
─────────────────────    ─────────────────────
人 → 描述需求             人 → 聊天框说一句
  → AI 写代码               → ILS 向量化解构
  → 人在 IDE/CLI 里看       → Agent 通过 CLI 执行
  → 人调试                   → 自动验证交付
  → 人提交                   → RAG 沉淀经验
                             → 结果回到聊天框
```

你现在看到的 CLI 横评、IDE 横评、API 横评——这些是当下的工具箱。Omima 是工具箱变成无人车间之后，你手里只剩的那个聊天框。
