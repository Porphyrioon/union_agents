# Z1 Handoff — vault v0.0.2 + Memory Bridge

| 字段 | 内容 |
|---|---|
| 日期 | 2026-06-30 |
| 发布方 | C1 |
| 接收方 | Z1（TypeScript executor）|
| 权威规格 | `docs/specs/omima-memory-vault-integration-20260630.md` |
| 项目路径 | `D:\OMIMA\packages\vault` |
| 验收方 | C1 (`pnpm --filter @omima/vault test` 全过) |

**实施前：先运行 `pnpm --filter @omima/vault test` 确认当前 15 测试仍全过（基线），再动代码。**

---

## 0. 已有基础（不改动）

| 文件 | 提供什么 |
|---|---|
| `src/ingest.ts` | `ingest_asset(vaultRoot, source_path, metadata)` ← 修改：末尾加 bridge |
| `src/compile.ts` | `compile_okf_note(vaultRoot, asset_id)` ← 修改：末尾加 bridge |
| `src/ocr.ts` | `ocr_asset` stub，不改 |
| `src/provenance.ts` | `get_provenance`，不改 |
| `src/encrypted-index.ts` | 加密索引，不改 |
| `src/utils.ts` | `writeAudit`、`getVaultPaths`，不改 |
| `src/config.ts` | `getVaultRoot`、`getVaultPaths`，不改 |
| `src/errors.ts` | 错误类层次，新增 `SearchError` 和 `ArchiveError` |

---

## 1. 新文件

### 1.1 `src/memory-bridge.ts`

**此文件不 export（`src/index.ts` 不引用它），只供 ingest/compile/archive 内部 import。**

```typescript
import fs from 'fs-extra';
import path from 'path';
import os from 'os';

export interface MemoryNodePayload {
  title: string;
  content: string;
  tags: string[];
}

export async function notifyMemory(payload: MemoryNodePayload): Promise<void> {
  const url = process.env.OMIMA_ORCHESTRATOR_URL ?? process.env.ORCHESTRATOR_URL;
  if (!url) return; // 未配置 = 完全禁用

  try {
    const res = await fetch(`${url}/memory/nodes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch {
    // Fallback inbox — never throw
    try {
      const inboxDir = path.join(os.homedir(), '.omima', 'memory-inbox');
      await fs.ensureDir(inboxDir);
      await fs.writeJson(path.join(inboxDir, `${Date.now()}.json`), payload);
    } catch {
      // Silent: bridge errors must not surface to callers
    }
  }
}
```

**要求：** 使用 Node.js 18+ 内置 `fetch`。不加 `node-fetch` 依赖（`go.mod` 等效 = `package.json` 不增加 dependencies）。

---

### 1.2 `src/search.ts`

```typescript
import fs from 'fs-extra';
import path from 'path';
import { getVaultPaths } from './config.js';

export interface SearchVaultOptions {
  limit?: number;
  fields?: ('title' | 'tags' | 'okf')[];
}

export interface SearchVaultResult {
  asset_id: string;
  title: string;
  tags: string[];
  matched_in: 'title' | 'tags' | 'okf';
  snippet: string;
  processing_status: string;
  created_at: string;
}

export async function search_vault(
  vaultRoot: string,
  query: string,
  options: SearchVaultOptions = {},
): Promise<SearchVaultResult[]> {
  if (!query.trim()) return [];

  const limit = options.limit ?? 20;
  const fields = options.fields ?? ['title', 'tags', 'okf'];
  const paths = getVaultPaths(vaultRoot);
  const q = query.toLowerCase();
  const results: SearchVaultResult[] = [];

  if (!(await fs.pathExists(paths.ledger))) return [];

  const ledgerFiles = (await fs.readdir(paths.ledger)).filter(f => f.endsWith('.json'));

  for (const file of ledgerFiles) {
    const ledger = await fs.readJson(path.join(paths.ledger, file)).catch(() => null);
    if (!ledger) continue;

    const asset_id: string = ledger.asset_id;
    const title: string = ledger.title ?? '';
    const tags: string[] = Array.isArray(ledger.tags) ? ledger.tags : [];

    let matched_in: SearchVaultResult['matched_in'] | null = null;
    let snippet = '';

    if (fields.includes('title') && title.toLowerCase().includes(q)) {
      matched_in = 'title';
      snippet = title;
    } else if (fields.includes('tags') && tags.some(t => t.toLowerCase().includes(q))) {
      matched_in = 'tags';
      snippet = tags.join(', ');
    } else if (fields.includes('okf') && ledger.processing_status === 'derived') {
      const okfPath = path.join(paths.okf, `${asset_id}.md`);
      if (await fs.pathExists(okfPath)) {
        const lines = (await fs.readFile(okfPath, 'utf8')).split('\n');
        const idx = lines.findIndex(l => l.toLowerCase().includes(q));
        if (idx >= 0) {
          matched_in = 'okf';
          snippet = lines.slice(Math.max(0, idx - 1), idx + 2).join('\n');
        }
      }
    }

    if (matched_in) {
      results.push({
        asset_id,
        title,
        tags,
        matched_in,
        snippet,
        processing_status: ledger.processing_status ?? 'unknown',
        created_at: ledger.created_at ?? '',
      });
    }
  }

  const order: Record<string, number> = { title: 0, tags: 1, okf: 2 };
  results.sort((a, b) => order[a.matched_in] - order[b.matched_in]);

  return results.slice(0, limit);
}
```

---

### 1.3 `src/archive.ts`

```typescript
import fs from 'fs-extra';
import path from 'path';
import { getVaultPaths } from './config.js';
import { writeAudit } from './utils.js';
import { VaultError } from './errors.js';
import { notifyMemory } from './memory-bridge.js';

export class ArchiveError extends VaultError {
  constructor(message: string, code = 'ARCHIVE_ERROR', asset_id?: string) {
    super(message, code, asset_id);
    this.name = 'ArchiveError';
  }
}

export interface ArchiveResult {
  asset_id: string;
  previous_status: string;
}

export async function archive_asset(
  vaultRoot: string,
  asset_id: string,
  options: { by?: string } = {},
): Promise<ArchiveResult> {
  const paths = getVaultPaths(vaultRoot);
  const ledgerPath = path.join(paths.ledger, `${asset_id}.json`);

  if (!(await fs.pathExists(ledgerPath))) {
    throw new ArchiveError(`asset not found: ${asset_id}`, 'ASSET_NOT_FOUND', asset_id);
  }

  const ledger = await fs.readJson(ledgerPath);
  const previous_status: string = ledger.processing_status ?? 'unknown';

  ledger.processing_status = 'archived';
  ledger.updated_at = new Date().toISOString();
  await fs.writeJson(ledgerPath, ledger, { spaces: 2 });

  await writeAudit(vaultRoot, {
    event_type: 'archive_asset',
    asset_id,
    by: options.by ?? 'system',
    detail: { previous_status },
  });

  await notifyMemory({
    title: `[vault:archived] ${ledger.title ?? asset_id}`,
    content: `previous_status:${previous_status}`,
    tags: ['vault', 'vault:archived', `vault:${asset_id}`],
  });

  return { asset_id, previous_status };
}
```

---

## 2. 修改现有文件

### 2.1 `src/errors.ts` — 追加 2 个错误类

在文件末尾追加（不改现有内容）：

```typescript
export class SearchError extends VaultError {
  constructor(message: string, code = 'SEARCH_ERROR') {
    super(message, code);
    this.name = 'SearchError';
  }
}

export class ArchiveError extends VaultError {
  constructor(message: string, code = 'ARCHIVE_ERROR', asset_id?: string) {
    super(message, code, asset_id);
    this.name = 'ArchiveError';
  }
}
```

注：`archive.ts` 也内联定义了 `ArchiveError`——统一从 `errors.ts` 导出，`archive.ts` 改为 `import { ArchiveError } from './errors.js'`。

### 2.2 `src/ingest.ts` — 3 行改动

顶部追加 import：
```typescript
import { notifyMemory } from './memory-bridge.js';
```

在 `return { asset_id, content_hash, ledger_path };` **前**追加：
```typescript
await notifyMemory({
  title: `[vault:ingest] ${ledgerEntry.title}`,
  content: `asset_type:${metadata.asset_type} owner:${metadata.owner}`,
  tags: ['vault', 'vault:ingest', `vault:${asset_id}`, ...(metadata.tags ?? [])],
});
```

### 2.3 `src/compile.ts` — 3 行改动

顶部追加 import：
```typescript
import { notifyMemory } from './memory-bridge.js';
```

在 `return { asset_id, okf_path };` **前**追加（`okfContent` 是已有变量）：
```typescript
await notifyMemory({
  title: `[vault:compiled] ${ledger.title ?? asset_id}`,
  content: okfContent.slice(0, 800),
  tags: ['vault', 'vault:compiled', `vault:${asset_id}`, ...(ledger.tags ?? [])],
});
```

### 2.4 `src/index.ts` — 追加 3 行 export

在现有 exports 末尾追加：

```typescript
export { search_vault } from './search.js';
export type { SearchVaultOptions, SearchVaultResult } from './search.js';
export { archive_asset, ArchiveError } from './archive.js';
export type { ArchiveResult } from './archive.js';
export { SearchError } from './errors.js';
```

---

## 3. 新增测试 `tests/vault-v0.0.2.test.ts`

必须覆盖的 15 个场景（全部用 `tmpdir` 隔离）：

```typescript
// === search_vault ===
// T1: OKF 含关键词 → matched_in = 'okf'，snippet 含命中行
// T2: title 含关键词 → matched_in = 'title'
// T3: tags 含关键词 → matched_in = 'tags'
// T4: 无匹配 → []
// T5: query 空字符串 → []
// T6: limit=2, 3 个匹配 → 最多 2 条
// T7: title 命中优先于 okf 命中

// === archive_asset ===
// T8: 正常归档 → previous_status 正确，ledger.processing_status = 'archived'，audit 追加
// T9: asset 不存在 → throw ArchiveError，code = 'ASSET_NOT_FOUND'
// T10: 已归档再次归档 → 成功（幂等），previous_status = 'archived'

// === memory bridge ===
// T11: ingest_asset + OMIMA_ORCHESTRATOR_URL 指向 mock HTTP server
//      → mock server 收到 POST /memory/nodes，body.tags 含 'vault:ingest'
// T12: OMIMA_ORCHESTRATOR_URL 未设置 → ingest 成功，inbox 无新文件
// T13: compile_okf_note + OMIMA_ORCHESTRATOR_URL 指向 mock server
//      → body.tags 含 'vault:compiled'，body.content 是 OKF 前 800 chars
// T14: archive_asset + OMIMA_ORCHESTRATOR_URL 指向 mock server
//      → body.tags 含 'vault:archived'
// T15: OMIMA_ORCHESTRATOR_URL 指向不可达地址 → ingest 仍返回正常 IngestResult（bridge 不影响主操作）
```

**Mock HTTP server 建议用 Node.js 内置 `http.createServer`，listen 随机端口，测试结束关闭。**

---

## 4. 完整目录（实施完成后）

```
packages/vault/src/
  config.ts            ← 不改
  errors.ts            ← 改：+SearchError +ArchiveError
  index.ts             ← 改：+5行 export
  ingest.ts            ← 改：+3行
  compile.ts           ← 改：+3行
  ocr.ts               ← 不改
  provenance.ts        ← 不改
  encrypted-index.ts   ← 不改
  utils.ts             ← 不改
  search.ts            ← 新增
  archive.ts           ← 新增
  memory-bridge.ts     ← 新增

packages/vault/tests/
  vault.test.ts        ← 不改（原 15 测试必须继续通过）
  vault-v0.0.2.test.ts ← 新增
```

---

## 5. 验收命令

```bash
cd D:\OMIMA

# 基线
pnpm --filter @omima/vault test
# 期望：15 passed

# 实施后
pnpm --filter @omima/vault test
# 期望：30 passed (15 原有 + 15 新增)

# 类型检查
pnpm --filter @omima/vault typecheck
# 期望：无错误

# 提交信息格式
# feat(vault): add v0.0.2 ops (search, archive, memory-bridge)
```

---

## 6. 约束

1. `package.json` 的 `dependencies` 不增加新条目（Node 18+ 内置 fetch）
2. `notifyMemory` 任何失败路径不 throw
3. `OMIMA_ORCHESTRATOR_URL` 未设置 = 完全静默（不写 inbox）
4. `search_vault` 只用标准库（fs-extra + 字符串操作）
5. `vault.test.ts` 原有 15 测试不改，必须继续通过
6. 设计疑问以 `docs/specs/omima-memory-vault-integration-20260630.md` 为准
