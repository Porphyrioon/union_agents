# OMIMA 完整记忆系统 — 设计规格

| 字段 | 内容 |
|---|---|
| 版本 | v1.0 |
| 日期 | 2026-06-30 |
| 状态 | APPROVED — 交付 R1 实施 |
| 验收方 | C1 (真机三轮验证) |

---

## 1. 背景与动机

OMIMA 目前有四种编排工具在用（Claude Code / Codex / Zcode / Reasonix），每种工具有独立的 session 隔离。现状：

- **上下文记忆**：完全依赖 LLM 窗口，无主动压缩/注入机制
- **跨会话记忆**：仅 C1 的 `~/.claude/projects/.../memory/*.md` 在工作，其他 agent 为零
- **多 agent 联合记忆**：`lifememory` + `handler_memory.go` 基础设施已有但没有电流——没有 agent 写入，没有 agent 读取

目标：**在不替换任何工具的前提下，把记忆做成基础设施层**，所有工具通过共享文件 + 共享 HTTP API 使用同一个记忆池。

---

## 2. 目标与非目标

**目标：**
- 任何工具（Claude Code / Codex / Zcode / Reasonix）在任意 session 都能读到"上次发生了什么"
- H5 / H6 / R1 等远端 agent 写的记忆，C1 下次启动能看到
- 记忆写入是自动触发的（hook），不依赖人工指令
- 记忆注入是被动的（编译成文件，工具启动时读），不需要工具支持特定 API
- OB cockpit 能实时显示新记忆节点（SSE 推送）

**非目标：**
- 不替换 lifememory 的存储层（Tag+SQL 路线已定）
- 不引入向量检索（pgvector 降级，本版不用）
- 不实现跨节点实时同步（inbox 缓冲已足够）
- 不修改现有 lifememory、pgstore、handler_memory 的代码（除新增 5 行 Publish 调用）

---

## 3. 架构总览

```
┌─────────────────────────────────────────────────────────────────┐
│  写入端（任意工具 / agent）                                       │
│                                                                   │
│  Claude Code ──→ Stop hook ──→ ils memory write                  │
│  Reasonix    ──→ post-task  ──→ ils memory write                 │
│  H5/H6/R1   ──→ task完成   ──→ POST /memory/nodes (orchestrator)│
│  任意工具   ──→ drop *.json ──→ ~/.omima/memory-inbox/           │
└────────────────────────────┬────────────────────────────────────┘
                             ↓
              ┌──────────────────────────────┐
              │  lifememory PostgreSQL Store  │  ← 已有，零改动
              │  (via orchestrator REST API)  │
              └──────────────┬───────────────┘
                             │
              ┌──────────────↓───────────────┐
              │  ils memory compile           │  ← 新增
              │  (cron / daemon trigger)      │
              └──────────────┬───────────────┘
                             ↓
              ┌──────────────────────────────┐
              │  ~/.omima/shared-ctx.md       │  ← 编译产物
              └──────┬──────────┬────────────┘
                     ↓          ↓
            CLAUDE.md        REASONIX.md       AGENTS.md
            @import          @import           @import
                     ↓
            任意工具启动时读入（被动注入）
                             │
              ┌──────────────↓───────────────┐
              │  GET /events/stream  (SSE)    │  ← 新增
              │  OB cockpit 实时订阅          │
              └──────────────────────────────┘
```

---

## 4. 组件规格

### 4.1 存储层（已有，零改动）

| 文件 | 作用 |
|---|---|
| `packages/asset-substrate/lifememory/lifememory.go` | MemoryNode 数据模型，Store/TimelineStore 接口 |
| `packages/asset-substrate/lifememory/pgstore.go` | PostgreSQL 实现 |
| `internal/orchestrator/handler_memory.go` | REST API：POST/GET/DELETE /memory/nodes |
| `internal/orchestrator/protocol_hooks.go` | HookRegistry，memory.created 已在 POST 时触发 |

**不动这些文件。**

---

### 4.2 写入层

#### 4.2.1 `ils memory write`

```
ils memory write \
  --title "H5 onnode apply: ils 3.1.0 全收敛" \
  --content "三轮幂等全部 already_at_target，Bug1/2/3 关闭" \
  --tags "deploy,onnode,h5,ils" \
  [--importance normal|high|critical]   # 默认 normal
  [--url http://orchestrator:8080]       # 覆盖 ORCHESTRATOR_URL
```

- 直接 POST 到 orchestrator `/memory/nodes`
- 使用 `ORCHESTRATOR_URL` 环境变量（与 daemon 共用，默认 `http://localhost:8080`）
- 写失败时：将 payload 写入 `~/.omima/memory-inbox/<unix_ns>.json` 作为缓冲，不 exit(1)
- stdout：`{"status":"ok","node_id":"mem_xxx"}` 或 `{"status":"buffered","path":"..."}`

#### 4.2.2 inbox daemon（`ils memory daemon` 的一部分）

监听目录：`~/.omima/memory-inbox/`（不存在则自动创建）

tick 周期：30s（`--interval` 覆盖）

对每个 `*.json` 文件：
1. 解析为 `memoryNodeRequest{Title, Content, Tags}`
2. POST 到 orchestrator `/memory/nodes`
3. 成功：移入 `.processed/<unix_ns>-<original_name>`
4. 失败：留在 inbox（重试计数写入 `.<name>.retry`），超 5 次后移入 `.dead/`

每次成功消费后触发一次 compile。

**inbox 文件格式：**
```json
{
  "title": "会话摘要：C1 停止",
  "content": "完成 onnode 三轮验证，Cognee 研究报告产出",
  "tags": ["session", "c1"]
}
```

---

### 4.3 编译层

#### `ils memory compile`

```
ils memory compile \
  [--output ~/.omima/shared-ctx.md]
  [--days 7]
  [--limit 200]
  [--max-tokens 2000]
  [--url http://localhost:8080]
```

**编译算法：**
1. `GET /memory/nodes?from=<RFC3339>` 取最近节点（`limit` param 在现有 handler 中是 reserved 未实现，客户端取前 `--limit` 条）
2. 按优先标签分桶（显示顺序）：
   - `milestone` / `decision` → 最多 10 条
   - `deploy` / `onnode` → 最多 8 条
   - `ironlaw` / `handoff` → 最多 6 条
   - `session` → 最多 5 条，每条仅保留 Title
3. 桶内按 CreatedAt 倒序（最新在上）
4. 估算 token（约 4 bytes/token），超预算时从 `session` 桶开始削减
5. 追加注释行：`<!-- generated: <RFC3339> nodes: <N> -->`
6. 输出幂等：相同数据库内容 → 相同文件内容

**输出示例：**

```markdown
<!-- OMIMA Shared Memory Context — auto-generated 2026-06-30T10:30:00Z nodes:23 -->

## 里程碑 / 决策
- `2026-06-27` OMIMA×UAS融合：Tag+SQL属性图，pgvector降级 [decision,storage]
- `2026-06-24` 4阶段功能代码全部完成 commit:058187e [milestone]

## 最近部署
- `2026-06-29` H5: ils 3.1.0 三轮幂等通过，Bug1/2/3关闭 [deploy,onnode,h5]
- `2026-06-21` H6 深圳: hermes v0.17.0+DeepSeek全通 [deploy,h6]

## 铁律 / Handoff
- `2026-06-28` R1 REASONIX.md 重写：过程约束版 [ironlaw,r1]

## 近期会话
- `2026-06-30` C1: Cognee深挖，记忆系统设计 [session,c1]
```

---

### 4.4 注入层

#### `ils memory inject`

```
ils memory inject [--tool all|claude|reasonix|codex|zcode]
```

- 扫描 `$PWD` 下对应工具的配置文件（`CLAUDE.md` / `REASONIX.md` / `AGENTS.md`）
- **Claude Code**（`CLAUDE.md`）：使用 `@~/.omima/shared-ctx.md` 懒加载（Claude Code 在启动时展开 `@` include）
  - 若末尾无注入标记则追加 `<!-- omima-memory-inject: do not remove -->\n@~/.omima/shared-ctx.md`
  - 幂等：检测注释行，不重复追加
- **Reasonix / Codex / Zcode**（`REASONIX.md` / `AGENTS.md`）：这些工具直接读 markdown，不支持 `@` 展开，需要内联嵌入
  - 首次注入：在文件末尾追加 sentinel block
  - 再次注入（daemon 触发 compile 后）：替换 sentinel block 内的内容（正则替换两个哨兵之间的内容）
  - Sentinel 格式：
    ```
    <!-- omima-memory-block-start -->
    [编译内容在此]
    <!-- omima-memory-block-end -->
    ```
- 若 `~/.omima/shared-ctx.md` 不存在，先自动 run compile

---

### 4.5 广播层（SSE）

新增 `GET /events/stream`，让 OB cockpit 实时订阅。

**接口：**
```
GET /events/stream
Accept: text/event-stream
```

**事件格式：**
```
event: memory.created
data: {"node_id":"mem_xxx","title":"...","tags":["deploy","h5"]}

event: task.completed
data: {"task_id":"t_xxx","agent_id":"h5","status":"done"}
```

**实现要点（`handler_sse.go`）：**
- `SSEBus` struct：fan-out broadcaster，channel per subscriber，缓冲大小 32
- `Subscribe() chan Event` / `Unsubscribe(ch)` / `Publish(eventType, data)`
- `handler_memory.go` 的 `createMemoryNode` 在 `globalHooks.Fire()` 之后追加 `globalSSEBus.Publish(...)`（5 行以内改动）
- `main.go` 注册路由 `GET /events/stream` + `SetSSEBus(bus)`
- SSEBus 不持久化；重启后断连客户端须重新订阅

---

### 4.6 多 agent 层（配置）

远端 agent（H5/H6/R1）通过环境变量写入 C1 orchestrator：

```bash
ORCHESTRATOR_URL=http://<c1-local-ip>:8080
```

`ils memory write` 在远端节点执行时：
1. 优先使用 `ORCHESTRATOR_URL`
2. 若不通：缓冲至本地 `~/.omima/memory-inbox/`（C1 daemon 启动时消费）

---

## 5. 新增文件清单

```
cmd/ils/
  memory_cmd.go        # dispatch write/compile/daemon/query/inject
  memory_write.go      # write 子命令
  memory_compile.go    # compile 子命令
  memory_daemon.go     # daemon（inbox watcher + compile trigger）
  memory_inject.go     # inject 子命令
  memory_query.go      # query（列表/简单搜索）

internal/orchestrator/
  handler_sse.go       # SSEBus + GET /events/stream
  handler_sse_test.go  # SSEBus 单测
```

**修改（最小改动）：**
- `internal/orchestrator/handler_memory.go`：追加 5 行 `globalSSEBus.Publish` 调用
- `cmd/orchestrator/main.go`：新增 `case "memory":` + 注册 `/events/stream` + `SetSSEBus`
- `cmd/ils/main.go`：新增 `case "memory": cmdMemory(os.Args[2:])` 一行

---

## 6. 验收标准

由 C1 真机执行：

| # | 场景 | 通过条件 |
|---|---|---|
| V1 | `ils memory write --title "test" --tags "test"` | exit:0，node 出现在 `/memory/nodes` |
| V2 | inbox 写入 JSON，daemon 一个 tick 后 | 文件进 .processed，节点可查 |
| V3 | `ils memory compile` | 生成 `~/.omima/shared-ctx.md`，含 V1 节点 |
| V4 | `ils memory inject` | CLAUDE.md 末尾有 import 行，重复执行幂等 |
| V5 | orchestrator 不可达时 `write` | 写入 inbox，不 panic，exit:0 |
| V6 | `GET /events/stream` + `write` | SSE 客户端收到 `memory.created` |
| V7 | 全流程后新开 Claude Code session | CLAUDE.md 中可见 V1 标题 |
| V8 | `ils memory daemon` 运行 5 分钟 | pprof 无 goroutine 泄漏，无 panic |

---

## 7. 硬性约束

- **不改** `lifememory/lifememory.go`、`pgstore.go`
- **不改** `handler_memory.go` 超过 5 行（只加 Publish 调用）
- **不改** `cmd/ils/main.go` 超过 1 行（只加 `case "memory":...`）
- **不引入新外部依赖**（标准库 + 现有模块足够）
- compile 输出幂等
- SSEBus 不持久化
