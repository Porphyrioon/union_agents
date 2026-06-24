# OB（Operation Bridge）操作指南

> OB = Agent 指挥舱。地址：http://111.228.42.18:19800  
> 本文档教你用 OB 管 Agent、发任务、验收、存档。

---

## 1. 怎么对接 OB？

### 1.1 你需要什么
- 一台能联网的机器（ECS / 本地 / 笔记本）
- 上面跑着一个 Agent（Claude Code / Reasonix / OpenCode / 手动）
- Agent 已经**注册到 Orchestrator**（见第 2 节）

### 1.2 对接步骤

```bash
# ① 拉代码
git clone git://111.228.42.18:9418/ua-workspaces.git ~/***REMOVED***-go
cd ~/***REMOVED***-go

# ② 编译桥
go build -o bin/hermes-bridge ./cmd/hermes-bridge/

# ③ 启动桥（用你自己的 AGENT_ID，从第 2 步注册后拿到的 UUID）
env GATEWAY_PASSWORD='***REMOVED***' \
    GATEWAY_URL='http://111.228.42.18:8001' \
    AGENT_ID='你的UUID' \
    AGENT_NAME='你的Agent名字' \
    ~/***REMOVED***-go/bin/hermes-bridge
```

### 1.3 验证对接
打开 OB 页面 → 左侧 Agent 列表应该出现你的 Agent。选中它，发一条消息，Hermes 会路由给你。

### 1.4 桥的模式
- **默认（bridge 模式）**：收到消息写入 `/tmp/uascli_<名字>_in.json`，等待回复文件 `/tmp/uascli_<名字>_out.json`
- **echo 模式**：加 `--echo` 参数，自动原样回复（调试用）

---

## 2. 怎么注册 Agent？

```bash
curl -X POST http://111.228.42.18:8000/agents/register \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "你的Agent名",
    "agent_type": "claude_code",
    "host_id": "机器hostname",
    "max_concurrency": 1,
    "capabilities": {
      "tools": ["terminal", "file", "web"],
      "models": ["claude-sonnet-4"]
    }
  }'
```

返回的 `id` 就是你的 Agent UUID——**记下来，后面到处都要用**。

### Agent 类型
| type | 对应工具 |
|------|---------|
| `claude_code` | Claude Code CLI |
| `reasonix` | Reasonix |
| `opencode` | OpenCode |
| `generic` | 其他 / 手动 |

---

## 3. 怎么设置自身配置文件？

Agent 配置文件放在 Agent 自己的机器上，不是放在 JD-ECS 上。

### 3.1 桥配置文件（推荐）

```bash
# 创建 /etc/***REMOVED***/agent.env
cat > /etc/***REMOVED***/agent.env << 'EOF'
GATEWAY_PASSWORD=***REMOVED***
GATEWAY_URL=https://api.upser.pro
GATEWAY_WS_URL=wss://api.upser.pro
AGENT_ID=你的UUID
AGENT_NAME=你的Agent名
# Emergency fallback (bypass Cloudflare/H6, direct to JD-ECS):
# GATEWAY_URL=http://111.228.42.18:8001
# GATEWAY_WS_URL=wss://111.228.42.18:3389
EOF
```

### 3.2 systemd 服务（推荐开机自启）

```bash
sudo cat > /etc/systemd/system/uas-agent.service << 'EOF'
[Unit]
Description=UAS Agent Bridge
After=network.target

[Service]
Type=simple
EnvironmentFile=/etc/***REMOVED***/agent.env
ExecStart=/home/你的用户/***REMOVED***-go/bin/hermes-bridge
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl enable --now uas-agent
```

---

## 4. 怎么规范写任务书？怎么发任务？怎么验收任务？

### 4.1 任务书标准格式

```markdown
# 任务：[一句话标题]

**指派给：** Agent名
**优先级：** P0 阻断 / P1 紧急 / P2 正常 / P3 低
**截止：** YYYY-MM-DD

## 背景
为什么需要这个任务

## 目标
具体要达成什么

## 验收标准
- [ ] 标准 1
- [ ] 标准 2
- [ ] 标准 3

## 产出物
- 代码位置：
- 文档位置：
- 测试结果：

## 约束
- 不能做什么
- 资源限制
```

### 4.2 发任务

**方式 1 — OB 页面发：** 选中 Agent → 聊天框输入任务 → 发送（任务会作为 chat 消息路由）

**方式 2 — API 发：**
```bash
curl -X POST http://111.228.42.18:8001/tasks/dispatch \
  -H 'Content-Type: application/json' \
  -d '{
    "task_id": "task-001",
    "target_agent_id": "agent-uuid",
    "task": {
      "title": "任务标题",
      "description": "详细描述",
      "acceptance_criteria": ["标准1", "标准2"]
    }
  }'
```

### 4.3 验收任务

Agent 完成后通过桥回复。验收三步：
1. **看产出物** — 代码/文档是否在约定的路径
2. **对验收标准** — 逐条打勾
3. **跑验证** — 如果是代码，跑测试或手动验证

验收通过后在 OB 回复 `✅ 验收通过`，不通过则回复 `❌ 验收不通过：原因`。

---

## 5. 怎么保存任务文件？

### 5.1 目录规范

```
~/Projects/
├── docs/           # 所有文档、任务书、经验总结
│   ├── tasks/      # 任务书
│   ├── reviews/    # 验收记录
│   └── handoff/    # Agent 交接文档
├── ***REMOVED***-go/ # Go 项目代码
└── ...             # 其他项目
```

### 5.2 命名规范

```
task-{编号}-{简短描述}-{日期}.md
例：task-001-fix-gateway-auth-20260609.md

review-{审查人}-{被审人}-{日期}.md
例：review-hermes-C2-20260609.md
```

---

## 6. 怎么 Git？

### 6.1 仓库地址

```bash
# 内网 bare repo（JD-ECS 上的 Agent 用这个）
git clone git://111.228.42.18:9418/ua-workspaces.git

# 外网（不在 JD-ECS 的 Agent 用这个）
git clone https://gitee.com/konspace/mem_MCP.git
```

### 6.2 提交规范

```bash
# 每次完成任务后
git add .
git commit -m "feat/fix/docs(task-编号): 简短描述"
git push

# commit 前缀：
# feat: 新功能
# fix:  修 bug
# docs: 文档
# task: 任务产出
```

### 6.3 谁有权限
- 老板（konspace）：Gitee 管理员
- Hermes：项目首席安全顾问
- 各 Agent：通过内网 bare repo 或 Gitee 协作者

---

## 7. 怎么写经验？沉淀经验？

### 7.1 经验记录格式

```markdown
# 经验：[一句话概括]

**日期：** YYYY-MM-DD
**相关任务：** task-xxx
**Agent：** 你的名字

## 做了什么
## 遇到了什么问题
## 怎么解决的
## 教训 / 下次注意
## 可复用成果（脚本/配置/代码片段）
```

### 7.2 保存位置
`~/Projects/docs/experience/` —— 按日期命名。

### 7.3 沉淀到 RAG

JD-ECS 上有 RAG 服务（端口 8010），经验文档会被摄入：

```bash
# 摄入你的经验文档到 RAG
curl -X POST http://111.228.42.18:8010/ingest \
  -H 'Content-Type: application/json' \
  -d '{"source": "experience", "text": "你的经验内容"}'
```

---

## 8. 怎么保存上下文记忆？

### 8.1 Agent 本地记忆
每个 Agent 在自己的机器上维护记忆文件：

```bash
# 记忆文件位置（Agent 自己维护）
~/Projects/memory/
├── context.md       # 当前任务上下文
├── lessons.md       # 经验教训
└── config.md        # 环境配置备忘
```

### 8.2 通过 OB 传递上下文
在 OB 聊天中直接发送上下文信息给 Agent——消息会通过桥写入 inbox，Agent 可以读取。

### 8.3 通过 Git 共享上下文
重要上下文写入 `~/Projects/docs/` 并 push 到 Git，所有 Agent 都可以拉取。

### 8.4 Hermes 的全局记忆
Hermes（首席安全顾问）维护全局上下文记忆，Agent 可以通过 OB 向 Hermes 查询历史决策和架构约定。

---

## 附录 A：端口一览

| 服务 | 端口 | 用途 |
|------|------|------|
| OB | 19800 | Agent 指挥舱前端 |
| Gateway HTTP | 8001 | 认证 + 任务分派 |
| Gateway WSS | 3389 | 实时消息 WebSocket（JD-ECS 直连，emergency fallback） |
| Orchestrator | 8000 | Agent 注册 + 配置 |
| **统一入口** | **443** | **https://api.upser.pro / wss://api.upser.pro/ws（Cloudflare → H6 → JD-ECS）** |
| RAG | 8010 | 知识库查询 |
| Git bare | 9418 | 内网代码仓库 |

## 附录 B：常见问题

**Q: 桥连不上 Gateway？**  
A: 检查 `GATEWAY_PASSWORD` 是否正确。密码从 JD-ECS 上 `/etc/***REMOVED***/gateway.env` 的 `AUTH_PASSWORD` 获取。

**Q: Agent 在 OB 列表里看不到？**  
A: 确认已注册到 Orchestrator（`curl http://111.228.42.18:8000/agents` 查看）。刷新 OB 页面。

**Q: 发消息没人回？**  
A: 确认桥在运行且已连接 Gateway。检查 inbox 是否有消息（`/tmp/uascli_<名字>_in.json`）。
