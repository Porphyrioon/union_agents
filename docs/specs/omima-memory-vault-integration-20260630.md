# OMIMA 记忆 × Vault 大补丁规格

| 字段 | 内容 |
|---|---|
| 版本 | v1.0 |
| 日期 | 2026-06-30 |
| 状态 | APPROVED |
| 关联文档 | `docs/specs/omima-memory-system-complete-20260630.md`（memory 系统基础规格，本文是扩展） |

---

## 1. 背景

两件事同时完成：

| 项目 | 现状 | 要做 |
|---|---|---|
| `@omima/vault` v0.0.1 | TS 包，15 测试通过，Z1 完成 | 补 v0.0.2：search + archive + memory bridge |
| OMIMA memory system | Go spec 已写，R1 待实施 | 补 Cognee 借鉴：FTS + session summary 约定 + vault tag |
| 两者集成 | 完全孤立 | vault 操作 → 自动写入 memory |

**Cognee 借鉴选择：**
- ✅ 借：file-level 全文搜索（Cognee CHUNKS_LEXICAL → vault search OKF 文件）
- ✅ 借：node-level tag+time 搜索（Cognee graph traversal → memory tag 索引）
- ✅ 借：操作结束后自动生成摘要节点（Cognee summarize → vault compile → memory node）
- ❌ 不借：LLM 实体抽取（太重，OMIMA 是 Tag+SQL 路线）
- ❌ 不借：向量检索（pgvector 已降级）
- ❌ 不借：N+1 图谱构建

---

## 2. 整体架构

```
┌──────────────────────────────────────────────────────────────────┐
│ vault 写入端                                                       │
│                                                                    │
│  ingest_asset(file)  → notifyMemory(title, tags:[vault,vault:ID]) │
│  compile_okf_note()  → notifyMemory(okf_summary, tags:[vault,okf])│
│  archive_asset()     → notifyMemory(title, tags:[vault,archived]) │
└───────────────────────────────┬──────────────────────────────────┘
                                ↓ POST /memory/nodes
              ┌─────────────────────────────────┐
              │  lifememory PostgreSQL Store     │  ← 存储层（已有）
              └─────────────────┬───────────────┘
                                ↓ compile
              ┌─────────────────────────────────┐
              │  ~/.omima/shared-ctx.md          │  ← 跨工具注入
              │  含 vault 节点（tag:vault）       │
              └─────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────┐
│ 查询端（两层混合检索，Cognee 混合搜索的 Tag+SQL 适配版）            │
│                                                                    │
│  search_vault(query)   → OKF 文件全文（file-level）               │
│  +                                                                 │
│  GET /memory/nodes?q=  → memory 节点全文（node-level）            │
└──────────────────────────────────────────────────────────────────┘
```

---

## 3. Vault v0.0.2 新增操作

### 3.1 `search_vault`

```typescript
async function search_vault(
  vaultRoot: string,
  query: string,
  options?: {
    limit?: number;   // 默认 20
    fields?: ('title' | 'tags' | 'okf')[];  // 默认 all
  }
): Promise<SearchVaultResult[]>

interface SearchVaultResult {
  asset_id: string;
  title: string;
  tags: string[];
  matched_in: 'title' | 'tags' | 'okf';
  snippet: string;           // 命中行 ±1 行，最多 3 行
  processing_status: string;
  created_at: string;
}
```

**搜索算法（不引入新依赖）：**
1. 扫 `ledger/*.json`，对 title + tags 做 case-insensitive 字符串包含匹配
2. 对每个 `processing_status === 'derived'` 的资产，读 `okf/<asset_id>.md` 逐行扫描
3. 排序：title 命中 > tags 命中 > okf 内容命中
4. 截取 snippet（命中行 ± 1 行）
5. 返回前 `limit` 条

### 3.2 `archive_asset`

```typescript
async function archive_asset(
  vaultRoot: string,
  asset_id: string,
  options?: { by?: string }
): Promise<ArchiveResult>

interface ArchiveResult {
  asset_id: string;
  previous_status: string;
}
```

**副作用：**
1. 读 ledger，验证存在
2. `processing_status → 'archived'`，`updated_at = now()`
3. 写 audit `archive_asset` with `detail: { previous_status }`
4. 调用 `notifyMemory`

### 3.3 Memory Bridge（内部模块，不 export）

新文件 `src/memory-bridge.ts`：

```typescript
interface MemoryNodePayload {
  title: string;
  content: string;
  tags: string[];
}

async function notifyMemory(payload: MemoryNodePayload): Promise<void>
```

**行为：**
1. 读 `OMIMA_ORCHESTRATOR_URL` 或 `ORCHESTRATOR_URL` 环境变量
2. 若未设置：**静默返回**（memory bridge 完全禁用）
3. POST 到 `<url>/memory/nodes`，超时 5s，使用 Node.js 内置 `fetch`（Node 18+）
4. 失败（网络/超时/非 2xx）：写入 `~/.omima/memory-inbox/<unix_ms>.json`，**静默返回，不 throw**

**调用位置和 payload：**

| 操作 | title | content | tags |
|---|---|---|---|
| `ingest_asset` | `[vault:ingest] <ledger.title>` | `asset_type:<type> owner:<owner>` | `["vault","vault:ingest","vault:<id>"] + ledger.tags` |
| `compile_okf_note` | `[vault:compiled] <ledger.title>` | OKF 内容前 800 chars | `["vault","vault:compiled","vault:<id>"] + ledger.tags` |
| `archive_asset` | `[vault:archived] <ledger.title>` | `previous_status:<prev>` | `["vault","vault:archived","vault:<id>"]` |

---

## 4. Memory 系统 Cognee 增强

### 4.1 Session Summary 约定（Claude Code stop hook）

在 `~/.claude/settings.json` 中加 stop hook：

```json
{
  "hooks": {
    "stop": [
      {
        "type": "command",
        "command": "ils memory write --title \"C1 session end: $(date +%Y-%m-%d)\" --tags \"session,c1\" --content \"session completed\" 2>/dev/null || true"
      }
    ]
  }
}
```

这是**约定**，不是新 Go feature。`ils memory write` 失败不中断 hook（`|| true`）。

### 4.2 Vault Tag 格式约定

| tag | 含义 | 查询示例 |
|---|---|---|
| `vault` | 来自 vault 的节点 | `--tag vault` |
| `vault:ingest` | 文件被 ingest | `--tag vault:ingest` |
| `vault:compiled` | OKF 已编译 | `--tag vault:compiled` |
| `vault:archived` | 资产已归档 | `--tag vault:archived` |
| `vault:<asset_id>` | 精确反向查询 | `--tag vault:01HXYZ-abc` |

### 4.3 `ils memory search` 新子命令

```bash
ils memory search "kubernetes deploy" [--days 7] [--limit 20]
```

v0.0.1 实现：只调用 `GET /memory/nodes?q=<query>`，返回格式化结果。vault 文件层搜索通过独立 `search_vault` API 调用，不在 `ils` 侧做跨语言调用。

---

## 5. 新增文件清单

### TypeScript (`D:\OMIMA\packages\vault\src\`)

```
src/search.ts               # 新增：search_vault
src/archive.ts              # 新增：archive_asset
src/memory-bridge.ts        # 新增：notifyMemory（内部，不 export）
src/index.ts                # 修改：+export search_vault, archive_asset
src/ingest.ts               # 修改：末尾加 notifyMemory 调用
src/compile.ts              # 修改：末尾加 notifyMemory 调用
tests/vault-v0.0.2.test.ts  # 新增测试
```

### Go (`D:\ua-workspaces\union_agents\`)

同 `docs/handoff-memory-system-r1-20260630.md` 原始清单，新增：
```
cmd/ils/memory_search.go    # `ils memory search` 子命令
```

---

## 6. 验收标准

### Vault v0.0.2

| # | 场景 | 通过条件 |
|---|---|---|
| VV1 | `search_vault(root, "keyword")`，OKF 含 keyword | 返回含该 asset 的结果 |
| VV2 | `search_vault(root, "xyz_nonexistent")` | 返回 `[]` |
| VV3 | `archive_asset(root, id)` | ledger `processing_status = 'archived'`，audit 有记录 |
| VV4 | `compile_okf_note` 且 `OMIMA_ORCHESTRATOR_URL` 已设置 | memory-inbox 或 orchestrator 中有对应节点 |
| VV5 | `ingest_asset` 且 `OMIMA_ORCHESTRATOR_URL` 未设置 | 不报错，不写 inbox，exit:0 |
| VV6 | `pnpm --filter @omima/vault test` | 全部通过（含新测试） |

### Memory 系统（原 V1-V8 不变，新增）

| # | 场景 | 通过条件 |
|---|---|---|
| VM1 | `ils memory query --tag vault:compiled` | 返回 VV4 中写入的节点 |
| VM2 | `ils memory search "keyword"` | 返回相关 memory 节点 |

---

## 7. 约束

- vault `notifyMemory`：**失败必须静默**，vault 操作本身不能因 orchestrator 不可达而失败
- `OMIMA_ORCHESTRATOR_URL` 未设置 = memory bridge 完全禁用，不写 inbox，不报错
- `search_vault`：不引入新 npm 依赖（fs + 字符串操作）
- Node.js 版本要求：≥18（使用内置 fetch，不加 node-fetch 依赖）
- memory `ils memory search` v0.0.1 只走 memory 节点搜索，不做跨语言调用
