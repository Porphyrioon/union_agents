# OpenCode 测试任务 Handoff

> 发往：OpenCode（MiniMax 2.7）  
> 来自：Claude Code  
> 日期：2026-06-01  
> 模型：MiniMax 2.7 / MiniMax M3 — 小测试、单测补充、API 冒烟

---

## 你要做的事

为 `packages/agent/` 下的 Reasonix 执行引擎补充单元测试，重点覆盖安全层和验收逻辑。测试不需要外网连接，全部 mock。

---

## 代码位置

```
D:/UnionAgents/packages/agent/src/
  security.ts      ← 路径 jail + 命令 gate + env 隔离
  acceptance.ts    ← acceptance_check 三种类型执行
  toolexec.ts      ← 工具执行（read/write/edit/run_command 等）
  deepseek.ts      ← <<<FINISH>>> / <<<BLOCK>>> 信号解析
```

---

## 环境准备

```bash
cd D:/UnionAgents/packages/agent
npm install
npm install -D vitest
```

在 `package.json` 的 `scripts` 中补充：

```json
"test": "vitest run"
```

---

## 测试任务清单

### T1 — security.ts：路径 jail

文件：`tests/security.test.ts`

| 测试用例 | 期望结果 |
|---------|---------|
| `assertPathInJail("/workspace/src/index.ts", "/workspace")` | 不抛出 |
| `assertPathInJail("/workspace/../etc/passwd", "/workspace")` | 抛 `SecurityError` |
| `assertPathInJail("/workspace", "/workspace")` | 不抛出（jail root 本身允许）|
| `assertPathInJail("/other/path", "/workspace")` | 抛 `SecurityError` |

```typescript
import { describe, it, expect } from 'vitest';
import { assertPathInJail, SecurityError } from '../src/security';

describe('assertPathInJail', () => {
  it('allows paths inside jail', () => {
    expect(() => assertPathInJail('/workspace/src/index.ts', '/workspace')).not.toThrow();
  });
  it('blocks path traversal', () => {
    expect(() => assertPathInJail('/workspace/../etc/passwd', '/workspace'))
      .toThrow(SecurityError);
  });
  it('allows jail root itself', () => {
    expect(() => assertPathInJail('/workspace', '/workspace')).not.toThrow();
  });
  it('blocks paths outside jail', () => {
    expect(() => assertPathInJail('/other/path', '/workspace')).toThrow(SecurityError);
  });
});
```

### T2 — security.ts：高危命令 gate

文件：`tests/security.test.ts`（同文件）

| 命令 | 期望结果 |
|------|---------|
| `rm -rf /` | 抛 `SecurityError` |
| `rm -fr workspace/` | 抛 `SecurityError` |
| `git push --force origin main` | 抛 `SecurityError` |
| `git push -f origin main` | 抛 `SecurityError` |
| `DROP TABLE users` | 抛 `SecurityError` |
| `DELETE FROM orders WHERE id=1` | 抛 `SecurityError` |
| `chmod 777 /workspace/file.sh` | 抛 `SecurityError` |
| `npm run build` | 不抛出 |
| `git status` | 不抛出 |
| `python -m pytest` | 不抛出 |

```typescript
import { assertCommandSafe, SecurityError } from '../src/security';

describe('assertCommandSafe', () => {
  it.each([
    'rm -rf /',
    'rm -fr workspace/',
    'git push --force origin main',
    'git push -f origin main',
    'DROP TABLE users',
    'DELETE FROM orders WHERE id=1',
    'chmod 777 /workspace/file.sh',
  ])('blocks dangerous: %s', (cmd) => {
    expect(() => assertCommandSafe(cmd)).toThrow(SecurityError);
  });

  it.each([
    'npm run build',
    'git status',
    'python -m pytest',
    'ls -la',
    'cat package.json',
  ])('allows safe: %s', (cmd) => {
    expect(() => assertCommandSafe(cmd)).not.toThrow();
  });
});
```

### T3 — deepseek.ts：信号解析

文件：`tests/deepseek.test.ts`

```typescript
import { describe, it, expect } from 'vitest';
import { parseFinish, parseBlock } from '../src/deepseek';

describe('parseFinish', () => {
  it('parses valid finish signal with artifacts', () => {
    const text = `<<<FINISH>>>
summary: Fixed the auth middleware by adding JWT validation.
artifacts: src/middleware/auth.ts, tests/auth.test.ts`;
    const result = parseFinish(text);
    expect(result).not.toBeNull();
    expect(result?.summary).toContain('JWT');
    expect(result?.artifacts).toEqual(['src/middleware/auth.ts', 'tests/auth.test.ts']);
  });

  it('returns null when no finish signal', () => {
    expect(parseFinish('Just some text without signal')).toBeNull();
  });

  it('parses finish with empty artifacts', () => {
    const text = `<<<FINISH>>>\nsummary: Done.\nartifacts: `;
    const result = parseFinish(text);
    expect(result?.artifacts).toHaveLength(0);
  });
});

describe('parseBlock', () => {
  it('parses blocked_auth', () => {
    const text = `<<<BLOCK>>>
type: blocked_auth
message: GitHub token expired`;
    const result = parseBlock(text);
    expect(result?.type).toBe('blocked_auth');
    expect(result?.message).toContain('GitHub');
    expect(result?.blocked_until).toBeUndefined();
  });

  it('parses blocked_rate_limit with timestamp', () => {
    const text = `<<<BLOCK>>>
type: blocked_rate_limit
message: Too many requests
blocked_until: 2026-06-01T18:00:00Z`;
    const result = parseBlock(text);
    expect(result?.type).toBe('blocked_rate_limit');
    expect(result?.blocked_until).toBe('2026-06-01T18:00:00Z');
  });

  it('returns null when no block signal', () => {
    expect(parseBlock('Normal output without signal')).toBeNull();
  });

  it('parses blocked_env', () => {
    const text = `<<<BLOCK>>>\ntype: blocked_env\nmessage: pnpm not installed`;
    const result = parseBlock(text);
    expect(result?.type).toBe('blocked_env');
  });
});
```

### T4 — acceptance.ts：三种类型验收

文件：`tests/acceptance.test.ts`

```typescript
import { describe, it, expect, vi, afterEach } from 'vitest';
import { runAcceptanceCheck } from '../src/acceptance';
import type { ToolExecutor } from '../src/toolexec';
import type { Logger } from '../src/logger';

const mockLog: Logger = {
  info: vi.fn(), warn: vi.fn(), error: vi.fn(),
};

afterEach(() => vi.restoreAllMocks());

describe('runAcceptanceCheck', () => {
  it('type=manual always returns needs_review', async () => {
    const result = await runAcceptanceCheck(
      { type: 'manual' }, '/workspace', {} as ToolExecutor, mockLog);
    expect(result).toBe('needs_review');
  });

  it('null check defaults to needs_review', async () => {
    const result = await runAcceptanceCheck(null, '/workspace', {} as ToolExecutor, mockLog);
    expect(result).toBe('needs_review');
  });

  it('type=file_exists pass when all files exist', async () => {
    const fs = await import('fs');
    vi.spyOn(fs, 'existsSync').mockReturnValue(true);
    const result = await runAcceptanceCheck(
      { type: 'file_exists', paths: ['dist/index.js'], mode: 'all' },
      '/workspace', {} as ToolExecutor, mockLog);
    expect(result).toBe('pass');
  });

  it('type=file_exists fail when file missing (mode=all)', async () => {
    const fs = await import('fs');
    vi.spyOn(fs, 'existsSync').mockReturnValue(false);
    const result = await runAcceptanceCheck(
      { type: 'file_exists', paths: ['dist/index.js'], mode: 'all' },
      '/workspace', {} as ToolExecutor, mockLog);
    expect(result).toBe('fail');
  });

  it('type=file_exists pass when any file exists (mode=any)', async () => {
    const fs = await import('fs');
    vi.spyOn(fs, 'existsSync').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const result = await runAcceptanceCheck(
      { type: 'file_exists', paths: ['missing.js', 'exists.js'], mode: 'any' },
      '/workspace', {} as ToolExecutor, mockLog);
    expect(result).toBe('pass');
  });

  it('type=command pass on exit 0', async () => {
    const mockExecutor = {
      execute: vi.fn().mockResolvedValue({ output: 'Build succeeded', error: undefined }),
    } as unknown as ToolExecutor;
    const result = await runAcceptanceCheck(
      { type: 'command', command: 'pnpm build', expected_exit_code: 0 },
      '/workspace', mockExecutor, mockLog);
    expect(result).toBe('pass');
    expect(mockExecutor.execute).toHaveBeenCalledWith('run_command', expect.objectContaining({
      command: 'pnpm build',
    }));
  });

  it('type=command fail on non-zero exit', async () => {
    const mockExecutor = {
      execute: vi.fn().mockResolvedValue({
        output: 'TypeScript errors', error: 'Command exited with non-zero status',
      }),
    } as unknown as ToolExecutor;
    const result = await runAcceptanceCheck(
      { type: 'command', command: 'pnpm build' },
      '/workspace', mockExecutor, mockLog);
    expect(result).toBe('fail');
  });

  it('type=command no command specified returns fail', async () => {
    const result = await runAcceptanceCheck(
      { type: 'command' }, '/workspace', {} as ToolExecutor, mockLog);
    expect(result).toBe('fail');
  });
});
```

---

## 验收标准

```bash
cd D:/UnionAgents/packages/agent
npm test
# 预期：所有测试通过（20+ cases），0 failures
```

不需要网络连接，不需要 `DEEPSEEK_API_KEY`，全部 mock。

---

## 提交规范

完成后在 `D:/UnionAgents/` 根目录提交：

```bash
git add packages/agent/tests/ packages/agent/package.json
git commit -m "test: add unit tests for security/acceptance/signals (OpenCode)"
```

---

## 沟通规则

- 遇到接口签名歧义 → 读 `packages/agent/src/` 源码，**不要修改**源码签名
- 测试只 mock 外部依赖（`fs.existsSync`、`ToolExecutor.execute`），不 mock 被测函数本身
- 测试文件放在 `packages/agent/tests/` 目录下
- 完成后通知 Reasonix Leader 验收

---

> 由 Claude Code（Opus 4.8）生成，2026-06-01
