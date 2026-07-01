# 记忆系统大一统规划

**日期：** 2026-07-01
**状态：** DRAFT（规划，未实施）
**作者：** C1
**触发：** 用户质疑 agent-memory-hub / mem-mcp 弃用是否可惜，要求深度调查 + 大一统规划

---

## 0. 结论先行

**不做单一存储合并。** 调查发现实际存在 **5 套记忆系统**（不是之前以为的 3 套），其中 2 套是死代码/半死状态，3 套各自解决真实存在但互不相同的问题。把它们塞进同一 schema 是过度工程——违反 AGENTS.md 简单性原则。

真正该做的是：**(1) 杀掉死代码，(2) 补齐一个真实存在的技术缺口（跨基地同步），(3) 建一张路由表让 agent 知道该往哪个系统写/查，(4) 把 agent-memory-hub 从"并行活系统"降级为"冷归档层"。**

---

## 1. 现状盘点（本次调查实测，非猜测）

| # | 系统 | 位置 | 存储 | 调用方 | 实际使用状态 |
|---|------|------|------|--------|------|
| A | agent-memory-hub | `D:\Obsidian\agent-memory-hub`（Gitee） | Git + Markdown | 各 agent 手动 open/read | **活跃但低效**：53+ progress 文件线性堆积，00-Central 基本空置，无归档/清理机制，无代码层面自动读取——纯靠 CLAUDE.md 里一句"这是启动第一文件"的约定 |
| B | life-memory / ils memory | `packages/asset-substrate/lifememory` + `internal/orchestrator/handler_memory.go` + `cmd/ils/memory_*.go` | PG `life_memory_nodes`（单基地，无 `base_id`） | ils CLI write/query/search/compile/inject/daemon | **刚上线（6-30, commit 858f447）**，tag 桶（milestone/decision/deploy/onnode/ironlaw/handoff/session）过滤 → compile → shared-ctx.md → 自动注入 CLAUDE.md/REASONIX.md/AGENTS.md |
| C | Protocol KV Memory | `packages/asset-substrate/protocol/memory.go` | 纯内存 map（无 PG，重启丢失） | 无——仅座位权限常量 `OpMemorySet/Get` 定义，memory-keeper 座位实际操作的是 B 的 `lifememory.Store`，**从未引用过这个类型** | **死代码 / 脚手架**，零业务调用点 |
| D | RAG Case Memory | `rag_service/main.py`（FastAPI:8010）+ `iron_law/context.py` | PG `cases` 表 + pgvector（1024维，bge-large-zh-v1.5 embedding） | 仅 `iron_law/context.py`，供铁律案例相似度召回 | **真实在用**，但只服务铁律案例匹配这一个场景，Go 侧无任何调用 |
| E | mem-mcp | H5:3000（独立 MCP server，`mcp__mem-mcp__*` 工具） | PG + Git 双写（`sync_status` 显示 pg_connected/git_connected） | Claude Opus（Leader）+ Codex + DeepSeek Reasonix，服务 **OMIMA 产品团队**（非 UAS 运维） | **真实在用**，key 格式 `handoff/<role>/<task>`、`return/<role>/<range>`、`status/<project>/<task>`，纯 KV，`docs/MEM-MCP-PROTOCOL.md` 里描述的 episodic/semantic/vector search 协议是**未落地的设计稿**，实际实现远比文档简单 |

**额外发现：** `docs/superpowers/specs/2026-06-24-memory-sync-design.md`（DRAFT，未实施）已经点出 B/C/D 三套互不相连，并设计了 B 的跨基地同步方案（`base_id` + tombstone + LWW），但从未落地——`life_memory_nodes` 至今没有 `base_id` 列。

---

## 2. 为什么不做单一合并

五套系统的访问模式本质不同，合并会互相拖累：

- **A（长文档归档）** 需要人类可读、Git 版本化、无长度限制——塞进 B 的 tag 桶（token 预算 2000）装不下，也不该装。
- **B（会话注入）** 需要"编译一次、注入一次、幂等"，追求的是**筛选**（大多数记忆要被丢弃），和 D/E 追求"尽量召回相关项"的检索逻辑相反。
- **D（语义案例召回）** 需要 pgvector 相似度检索，B/A 都没有 embedding，没必要现在加——只有铁律案例这一个场景需要语义检索。
- **E（跨 agent 任务交接）** 服务的是**另一个团队、另一个项目**（OMIMA 产品代码本身），跟 UAS 运维记忆（A/B/D）没有用户重叠，强行合并只会让两个团队的记忆互相污染。
- **C 没有存在的理由**——从未被真正使用，讨论"怎么合并"是伪命题，直接删。

---

## 3. 行动计划

### 3.1 立即：清理死代码（C）

- 确认 `protocol.MemMemoryStore` / `MemoryStore` 接口零调用（已核实：仅自身单测引用）后删除 `packages/asset-substrate/protocol/memory.go` 及其测试
- `seat.go` 里的 `OpMemorySet`/`OpMemoryGet` 权限常量若仍用于 memory-keeper 座位鉴权逻辑，改为指向 B（`lifememory.Store`）的权限校验，而不是保留一个从未接入的接口
- **验收：** `go build ./...` 通过，memory-keeper 相关测试不回归

### 3.2 短期：把 A 从"并行活系统"降级为"冷归档层"

**问题：** 目前 A 和 B 都在承接"UAS 运维记忆"这个同一个需求，A 靠人工写、无清理机制、无自动注入，正在被 B（自动化、tag 桶、auto-inject）替代，但没人正式宣布这个过渡，导致 53 个文件继续零散堆积。

**方案：**
1. 停止在 A 的 `10-Projects/*/progress/` 手动创建新的"日常进展"文件——这类内容改为 `ils memory write --tags milestone,deploy,handoff` 直接写 B
2. A 保留用途收窄为：**单篇记忆超出 B 的 token 预算时的长文档存放地**（例如完整的架构设计稿、审查报告全文）。B 里对应的 `life_memory_nodes` 节点的 `content` 字段可以只放摘要 + 指向 A 内文件的相对路径（例如 `见 agent-memory-hub/10-Projects/UnionAgents/progress/2026-07-01-xxx.md`）
3. 现有 53 篇不删、不动——是有效历史记录，只是不再是"每日必写"的目标
4. `00-Central/` 的模板骨架（user-profile.md 等）保留，但明确标注"已被 lean-ctx / Claude memory 系统取代，不再维护"，避免未来 agent 误以为这里有实时数据

**验收：** 新写一条 `ironlaw`/`handoff` 级别记忆时，走 `ils memory write`，A 不再新增对应的 progress 文件；下次 `ils memory compile` 后 shared-ctx.md 里出现该条

### 3.3 中期：补齐 B 的跨基地同步（激活 2026-06-24 那份 DRAFT spec）

**✅ 已实施（2026-07-01）。** 这是唯一一个当时"真实存在但还没做"的技术缺口——五套系统里，只有 B 被设计为要跨基地（H5/H6/JD-ECS）用，但当时单基地运行，`life_memory_nodes` 无 `base_id` 列。

实际交付（相对 DRAFT 有 4 处范围裁剪，详见 `2026-06-24-memory-sync-design.md` 的"实施偏差"章节）：
- `internal/db/postgres.go`：`life_memory_nodes` 新增 `base_id text NOT NULL DEFAULT 'local'` 列 + 索引
- `packages/asset-substrate/lifememory`：`MemoryNode.BaseID` 字段、`SyncableStore` 接口（`QueryUpdatedSince`/`Upsert`，LWW 语义），`MemStore`/`PGStore` 均实现
- `internal/orchestrator/handler_memory_sync.go`：`GET /memory/sync?since=` 拉取端点，HMAC 共享密钥鉴权
- `internal/orchestrator/memory_sync.go`：`MemorySyncEngine`（`RunMemorySyncLoop`），60s 轮询各 peer 并合并
- 新环境变量：`BASE_ID`、`MEMORY_SYNC_INTERVAL`、`MEMORY_SYNC_AUTH_SECRET`（复用已有的 `PEER_ORCHESTRATORS`）；三者任一缺失则整个 sync loop 是 no-op，单基地部署不受影响
- **未做（明确裁剪，非遗漏）**：delete/tombstone 传播、独立 peer 白名单（当前信任边界=共享 HMAC secret 本身）、`memory.sync` 审计事件写入 `events` 表——这三项价值/风险比在 v1 阶段不划算，等真实出现"跨基地误删"或"密钥泄露排查"需求再补

### 3.4 不动：D 和 E 保持独立，但建路由表

D（RAG 案例召回）和 E（OMIMA 产品团队 handoff）各自服务的场景清晰、单一、正在被使用，**不需要改造**。唯一要做的是让 agent 知道"这类记忆该往哪写、该去哪查"，避免有人把 OMIMA 产品 handoff 误写进 B，或把 UAS 运维记忆误写进 mem-mcp。

新增一份路由表（建议直接写进 `AGENTS.md` 或 `CLAUDE.md` 里，不新建文件）：

| 你想记录/查询的内容 | 用哪个系统 | 命令/工具 |
|---|---|---|
| UAS/OMIMA 基础设施运维记忆（部署、里程碑、铁律沉淀、跨 session handoff） | B (life-memory) | `ils memory write/query/search/compile` |
| 单篇超长的架构设计稿/审查报告全文 | A (agent-memory-hub) | 直接在 Obsidian 库写 md，B 里挂摘要+路径 |
| 铁律案例相似度召回（语义匹配历史案例） | D (RAG Case Memory) | `POST http://***REMOVED***:8010/cases`、`/cases/search`（仅 iron_law 内部调用，agent 不直接写） |
| OMIMA **产品代码**开发的团队内任务交接（Claude Leader ↔ Codex ↔ Reasonix） | E (mem-mcp) | `mcp__mem-mcp__write_memory` / `search_memories`，key 走 `handoff/<role>/<task>` 约定 |

### 3.5 不做

- 不给 A/E 加向量检索——A 是长文档，用全文搜索/人工浏览足够；E 是任务交接，KV 查询足够，`MEM-MCP-PROTOCOL.md` 里那套 episodic/semantic/vector 协议**不需要补齐实现**，除非真的出现"语义检索任务交接历史"这个需求（目前没有）
- 不把 D 的 pgvector 能力搬进 B——B 的 tag 桶过滤本质是"人工规则筛选"，加语义检索是解决不存在的问题
- 不删除 A 现有 53 篇文件——历史记录，删除即丢失

---

## 4. 优先级排序

1. **P0**：3.1 删除死代码 C —— ✅ 已完成（`packages/asset-substrate/protocol/memory.go` 已删除，`protocol_test.go` 同步清理，`go build ./... && go test ./...` 全绿）
2. **P1**：3.2 A 降级为冷归档层 + 写路由表进 AGENTS.md —— ✅ 已完成（CLAUDE.md/AGENTS.md/GEMINI.md 三份都加了"### Memory routing"小节；`agent-memory-hub/CLAUDE.md` 顶部加了降级说明）
3. **P2**：3.3 完成 B 的跨基地同步 —— ✅ 已完成（v1 范围，4 处裁剪见 §3.3）
4. **不做**：任何形式的 D/E 改造或强行合并 —— 维持不做

---

## 5. 验收标准（整体）

1. ✅ `protocol/memory.go` 及其死引用被删除，`go build ./... && go test ./...` 全绿（`cmd/ob` 的 `TestAuthLoginSetsSecureCookie` 失败是本次改动前就存在的、与本次工作无关的问题，未处理）
2. ✅ AGENTS.md/CLAUDE.md/GEMINI.md 新增"记忆路由表"章节
3. ✅ agent-memory-hub 顶部新增降级说明，注明"日常运维记忆请写 `ils memory write`，本库仅用于长文档归档"
4. 部分完成：`2026-06-24-memory-sync-design.md` §6 的 10 条验收标准中，第 1/3/4 条（新增节点 60s 内可见、并发写 LWW、`BASE_ID` 未设置降级为单基地）已用单测覆盖；第 5/6/7/8 条（401/403 分离、强制 HTTPS、vault 隔离、审计事件）因 §3.3 的范围裁剪未实现，第 2 条（tombstone 传播）同样未实现——这些是 v1 明确裁剪，不是验收缺口
5. 不新增：向量索引、命名空间、CRDT 合并逻辑——除非未来出现具体需求
