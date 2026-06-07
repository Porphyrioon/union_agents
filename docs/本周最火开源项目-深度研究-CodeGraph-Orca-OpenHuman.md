# 抖音「GitHub 星探」本周最火开源项目 — 深度研究

> 来源：抖音 @GitHub星探 「本周 GitHub 17 个最火开源项目，全被 AI...」
> 聚焦三个重点：CodeGraph · Orca · OpenHuman
> 日期：2026-06-06

---

## 一、CodeGraph — 代码知识图谱

**仓库**：[colbymchenry/codegraph](https://github.com/colbymchenry/codegraph)
**Stars**：40.8k · **周增长**：+10,553 · **许可**：MIT

### 一句话
> 给 Claude Code / Codex / OpenCode / Hermes 等 AI 编码 Agent 装一个「预索引代码知识图谱」，减少 47% Token 消耗、58% 的工具调用次数。

### 核心原理
AI Agent 编码时最大的开销不是写代码，而是「探索代码库」—— grep 搜文件、read_file 读代码、再 grep 再读，反复循环。CodeGraph 提前把整个代码库解析成知识图谱（SQLite 存储），Agent 用 `codegraph_explore` 一次调用拿到：符号关系、调用链、代码片段，跳过盲搜阶段。

### 关键数据
- **47% 更少 Token**（实测 VS Code Django Tokio 等 7 个仓库）
- **58% 更少工具调用**
- **22% 更快**
- **16% 更便宜**
- 支持 20+ 语言（TypeScript Python Go Rust Java C# Swift 等）
- **100% 本地**：数据不出机器，SQLite 数据库
- 原生文件监听器自动同步（inotify/FSEvents）

### 安装
```bash
# 一行安装（自带 Node.js，无需预装）
curl -fsSL https://raw.githubusercontent.com/colbymchenry/codegraph/main/install.sh | sh

# 初始化项目
codegraph init -i
```

### 支持平台
Claude Code · Cursor · Codex CLI · OpenCode · Hermes Agent · Gemini CLI · Antigravity · Kiro

### 对 UnionAgents 的启示
- 🟢 **直接可用**：SCC 是 claude_code agent，装上 CodeGraph 立即减少 Token 消耗
- 🟢 **Hermes 也支持**：老何作为 Leader 也可以用 CodeGraph 理解代码库
- 🟡 **跟 Understand-Anything 互补**：CodeGraph 解决「代码在哪里」，Understand-Anything 解决「代码怎么连起来的」

---

## 二、Orca — 多 Agent 并行 IDE

**仓库**：[stablyai/orca](https://github.com/stablyai/orca)
**网站**：onOrca.dev · **Stars**：增长中（本周热门）· **许可**：开源

### 一句话
> 「AI 编码 Agent 的操作系统」— 一个桌面 IDE，同时跑多个 AI Agent（Claude Code / Codex / Hermes / OpenCode 等），每个都在独立的 Git worktree 里并行工作。

### 核心能力
| 功能 | 说明 |
|------|------|
| **并行 Worktree** | 多个 Agent 在不同 Git worktree 里同时改代码，互不干扰 |
| **终端分屏** | Ghostty 级终端面板，每个 Agent 一个窗口 |
| **嵌入式浏览器** | Design Mode，Agent 改完前端实时预览 |
| **GitHub + Linear 集成** | 任务流程直接在 Orca 里完成 |
| **SSH Worktree** | 连接到远程机器跑 Agent |
| **拖拽文件** | 直接拖图片/文件到 Agent 对话里 |
| **AI Diff 标注** | 审查和标注 AI 生成的改动 |
| **Orca CLI** | 命令行控制 IDE，可脚本化 |
| **移动端** | 手机 App 控制 Agent |

### 支持的 Agent（部分）
Claude Code · Codex · GitHub Copilot CLI · Hermes Agent · OpenCode · Gemini · Cursor · Qwen Code · Cline · Grok · Kiro · Goose · 等 **30+ 个 CLI Agent 全支持**

### 安装
- macOS/Linux/Windows 直接下载：[onOrca.dev](https://onOrca.dev)
- `brew install --cask orca`（macOS）
- Arch: `yay -S orca-bin`

### 对 UnionAgents 的启示
- 🔴 **竞合关系**：Orca 是「Agent 的 IDE」，UnionAgents 是「Agent 的调度系统」
- 🟢 **可以互补**：Orca 管人机交互界面（TCC 用 Orca 操作多个 Agent），UnionAgents 管后台任务链
- 🟡 **关键差异**：Orca 是 Electron 桌面应用，UnionAgents 是纯后端服务。Orca 解决「人怎么管 Agent」，UnionAgents 解决「Agent 之间怎么协作」

---

## 三、OpenHuman — 个人 AI 超级智能

**仓库**：[tinyhumansai/openhuman](https://github.com/tinyhumansai/openhuman)
**Stars**：30k · **周增长**：+2,225 · **许可**：GNU

### 一句话
> 「你的个人 AI 超级智能」— 本地优先记忆 + 118+ 第三方集成 + 桌面 Mascot + 托管服务可选。对标 ChatGPT/Claude 的 UI 体验，但跑在你自己的硬件上。

### 核心卖点

| 模块 | 能力 |
|------|------|
| **Chat** | 接任何模型（vLLM / Ollama / OpenRouter / OpenAI），跟 ChatGPT 一样用 |
| **Agent** | 基于 OpenCode，给工具让它自主完成任务 |
| **Cookbook** | 硬件感知模型推荐：扫描你的 GPU，推荐最佳模型（按 VRAM / GGUF / FP8 等），一键下载部署 |
| **Deep Research** | 多步研究：搜集 → 阅读 → 综合 → 可视化报告 |
| **Compare** | 并排比较多个模型的回答，盲测消除偏见 |
| **Documents** | Markdown/HTML/CSV 编辑器，AI 辅助修改 |
| **Memory/Skills** | ChromaDB + fastembed (ONNX)，向量 & 关键词检索 |
| **Email** | IMAP/SMTP 收件箱，AI 分类/摘要/自动回复草稿 |
| **Notes & Tasks** | 笔记 + 待办 + 定时任务，Agent 可执行 |
| **Calendar** | 本地日历 CalDAV 同步 |
| **Mobile** | PWA，手机可用 |

### 记忆系统
- **Memory Tree**：分层摘要树，SQLite 本地存储
- **Obsidian Wiki**：所有知识 ≤3k Token Markdown 块，Obsidian 兼容
- **自动拉取**：每 20 分钟同步一次三方集成数据
- **支持 agentmemory 作为后端**

### 特色：TokenJuice 压缩
- 每次工具调用/邮件/搜索结果都在发给 LLM 前压缩
- HTML→Markdown、去重、摘要
- 声称 **最高 80% 成本降低**

### 安装
```bash
git clone https://github.com/tinyhumansai/openhuman.git
cd openhuman
docker compose up -d
# 打开 http://localhost:7000
```

### 对 UnionAgents 的启示
- 🟢 **参考价值高**：本地优先 + 记忆系统 + 技能系统的设计模式跟我们很像
- 🟡 **不同定位**：OpenHuman 是「个人助手」，UnionAgents 是「多 Agent 协作框架」
- 🔴 **注意差异**：OpenHuman 带 UI（桌面 App + Mascot），花了大量精力在交互上；UnionAgents 更偏系统工程

---

## 四、横向对比 & UnionAgents 定位

| 维度 | CodeGraph | Orca | OpenHuman | UnionAgents |
|------|-----------|------|-----------|-------------|
| **定位** | 代码理解层 | Agent IDE | 个人 AI 助手 | Agent 调度框架 |
| **用户** | 开发者 | 开发者 | 普通用户 + 开发者 | 系统管理员/老板 |
| **界面** | MCP Server | Electron 桌面 | Web + 桌面 Mascot | Cockpit（在建） |
| **Agent 支持** | 通过 MCP | 原生集成 30+ | 内置 OpenCode | 自有 Worker 体系 |
| **记忆** | 无 | 无 | ChromaDB + SQLite | mem-MCP + RAG |
| **部署** | npm 安装 | 桌面下载 | Docker | systemd 服务 |
| **与我们互补？** | ✅ 技术组件 | ⚠️ 竞合 | ✅ 参考对象 | — |

---

## 五、建议采纳

| 优先级 | 行动 | 理由 |
|--------|------|------|
| **P0** | SCC 装 CodeGraph | 直接减少 47% Token，ROI 极高 |
| **P1** | 研究 OpenHuman 的记忆系统设计 | 我们也在做 mem-MCP + 经验案例解构，OpenHuman 的 Memory Tree + Obsidian Wiki 模式值得参考 |
| **P2** | 关注 Orca，评估是否作为 TCC 前端 | Orca 可以管多个 Agent，TCC 用 Orca 操作 SCC + 老何 + 欧二，但需要评估是否需要额外桌面软件 |
| **P3** | TokenJuice 压缩思路 | 我们的 Agent 也在消耗大量 Token（特别是 SCC 的 search/read 循环），Headroom 或 TokenJuice 的思路可以用于减少开销 |

---

*老何 · 2026-06-06 · 基于 OpenGithubs 周榜/日榜 + GitHub README 深度提取*
