# R1 Handoff — OMIMA 记忆系统实施

| 字段 | 内容 |
|---|---|
| 日期 | 2026-06-30 |
| 发布方 | C1 |
| 接收方 | R1 (Reasonix) |
| 权威规格 | `docs/specs/omima-memory-system-complete-20260630.md` |
| 验收方 | C1 真机三轮验证 |

**实施前必读完整规格文档。本 handoff 是任务清单，不是完整设计说明。**

---

## 0. 已有基础设施（不改动）

这些文件已存在且可用，不要重写：

| 文件 | 提供什么 |
|---|---|
| `packages/asset-substrate/lifememory/lifememory.go` | `MemoryNode` struct，`Store`/`TimelineStore` 接口 |
| `packages/asset-substrate/lifememory/pgstore.go` | PostgreSQL 实现 |
| `internal/orchestrator/handler_memory.go` | `POST /memory/nodes`，`GET /memory/nodes`，`DELETE /memory/nodes/{id}`，`memory.created` hook 触发 |
| `internal/orchestrator/protocol_hooks.go` | `HookRegistry`，`Fire(eventType, payload)` |
| `cmd/ils/main.go` | `switch` dispatch 模式，现有子命令列表 |
| `cmd/orchestrator/main.go` | 路由注册，`SetMemoryStore()` 已有 |

**禁止改动：** `lifememory.go`、`pgstore.go`。

---

## 1. 修改现有文件（最小改动）

### 1.1 `cmd/ils/main.go` — 加一行

在 `switch os.Args[1]` 的 `case` 列表末尾（`case "help":` 之前）加：

```go
case "memory":
    cmdMemory(os.Args[2:])
```

函数 `cmdMemory` 在新文件 `memory_cmd.go` 中定义。

### 1.2 `internal/orchestrator/handler_memory.go` — 加 4 行

在 `createMemoryNode` 函数中，`globalHooks.Fire("memory.created", node)` 这行之后追加：

```go
if globalSSEBus != nil {
    globalSSEBus.Publish("memory.created", map[string]interface{}{
        "node_id": node.ID, "title": node.Title, "tags": node.Tags,
    })
}
```

不改动该函数的任何其他部分。

### 1.3 `cmd/orchestrator/main.go` — 加 3 行

在路由注册区（`mux.Handle("/memory/nodes"...` 附近）追加：

```go
sseBus := newSSEBus()
SetSSEBus(sseBus)
mux.HandleFunc("/events/stream", sseBus.ServeHTTP)
```

`newSSEBus`、`SetSSEBus` 定义在新文件 `handler_sse.go`。

---

## 2. 新建文件

### 2.1 `internal/orchestrator/handler_sse.go`

```go
package orchestrator

import (
    "encoding/json"
    "fmt"
    "net/http"
    "sync"
)

type sseEvent struct {
    EventType string
    Data      map[string]interface{}
}

type SSEBus struct {
    mu          sync.Mutex
    subscribers map[chan sseEvent]struct{}
}

var globalSSEBus *SSEBus

func newSSEBus() *SSEBus {
    return &SSEBus{subscribers: make(map[chan sseEvent]struct{})}
}

func SetSSEBus(b *SSEBus) { globalSSEBus = b }

func (b *SSEBus) Publish(eventType string, data map[string]interface{}) {
    b.mu.Lock()
    defer b.mu.Unlock()
    ev := sseEvent{EventType: eventType, Data: data}
    for ch := range b.subscribers {
        select {
        case ch <- ev:
        default:
        }
    }
}

func (b *SSEBus) ServeHTTP(w http.ResponseWriter, r *http.Request) {
    w.Header().Set("Content-Type", "text/event-stream")
    w.Header().Set("Cache-Control", "no-cache")
    w.Header().Set("Connection", "keep-alive")

    ch := make(chan sseEvent, 32)
    b.mu.Lock()
    b.subscribers[ch] = struct{}{}
    b.mu.Unlock()

    defer func() {
        b.mu.Lock()
        delete(b.subscribers, ch)
        b.mu.Unlock()
    }()

    flusher, ok := w.(http.Flusher)
    if !ok {
        http.Error(w, "streaming unsupported", http.StatusInternalServerError)
        return
    }

    fmt.Fprintf(w, ": connected\n\n")
    flusher.Flush()

    for {
        select {
        case ev := <-ch:
            data, _ := json.Marshal(ev.Data)
            fmt.Fprintf(w, "event: %s\ndata: %s\n\n", ev.EventType, data)
            flusher.Flush()
        case <-r.Context().Done():
            return
        }
    }
}
```

### 2.2 `internal/orchestrator/handler_sse_test.go`

```go
package orchestrator

import (
    "testing"
    "time"
)

func TestSSEBus_PublishDelivers(t *testing.T) {
    bus := newSSEBus()
    ch := make(chan sseEvent, 8)
    bus.mu.Lock()
    bus.subscribers[ch] = struct{}{}
    bus.mu.Unlock()

    bus.Publish("memory.created", map[string]interface{}{"node_id": "mem_1"})

    select {
    case ev := <-ch:
        if ev.EventType != "memory.created" {
            t.Fatalf("got %q", ev.EventType)
        }
    case <-time.After(time.Second):
        t.Fatal("timeout")
    }
}

func TestSSEBus_PublishNoSubscribers(t *testing.T) {
    bus := newSSEBus()
    bus.Publish("memory.created", map[string]interface{}{}) // must not panic
}
```

---

### 2.3 `cmd/ils/memory_cmd.go`

```go
package main

import (
    "fmt"
    "os"
)

func cmdMemory(args []string) {
    if len(args) == 0 {
        fmt.Fprintln(os.Stderr, "usage: ils memory <write|compile|daemon|inject|query|search>")
        os.Exit(1)
    }
    switch args[0] {
    case "write":
        cmdMemoryWrite(args[1:])
    case "compile":
        cmdMemoryCompile(args[1:])
    case "daemon":
        cmdMemoryDaemon(args[1:])
    case "inject":
        cmdMemoryInject(args[1:])
    case "search":
        cmdMemorySearch(args[1:])
    case "query":
        cmdMemoryQuery(args[1:])
    default:
        fmt.Fprintf(os.Stderr, "unknown memory subcommand: %s\n", args[0])
        os.Exit(1)
    }
}
```

---

### 2.4 `cmd/ils/memory_write.go`

实现 `cmdMemoryWrite(args []string)`。

**flag：**
- `--title` (required)
- `--content` (default "")
- `--tags` (comma-separated，default "")
- `--importance` (normal|high|critical，default "normal")
- `--url` (default `$ORCHESTRATOR_URL`，再默认 `http://localhost:8080`)

**逻辑：**
1. 若 `--importance` 为 `high`，content 前加 `[HIGH] `；为 `critical` 加 `[CRITICAL] `
2. 将 tags 字符串按 `,` split 成 `[]string`
3. POST JSON `{"title":"...","content":"...","tags":["..."]}` 到 `<url>/memory/nodes`，超时 10s
4. 成功（HTTP 2xx）：打印 `{"status":"ok","node_id":"<id from response>"}` exit:0
5. 失败（网络错误或非 2xx）：
   - 构造 inbox 文件路径 `~/.omima/memory-inbox/<unix_nano>.json`
   - 写入 `{"title":"...","content":"...","tags":[...]}`
   - 打印 `{"status":"buffered","path":"<path>"}` exit:0

**关键：失败必须 exit:0，不能中断调用方的 hook 流程。**

---

### 2.5 `cmd/ils/memory_compile.go`

实现 `cmdMemoryCompile(args []string)`。

**flag：**
- `--output` (default `$HOME/.omima/shared-ctx.md`)
- `--days` (default 7)
- `--limit` (default 200)
- `--max-tokens` (default 2000)
- `--url`

**逻辑：**
1. `GET <url>/memory/nodes?from=<RFC3339>`，解析响应为 `[]MemoryNode`
   ⚠️ `limit` query param 在现有 handler 中是 reserved 未实现——**客户端** 取前 `--limit` 条（`nodes[:min(limit, len(nodes))]`）
2. 定义桶优先级和上限：

   ```
   桶1 "里程碑 / 决策"  → tags 含 milestone 或 decision → 最多10条
   桶2 "最近部署"       → tags 含 deploy 或 onnode     → 最多8条
   桶3 "铁律 / Handoff" → tags 含 ironlaw 或 handoff   → 最多6条
   桶4 "近期会话"       → tags 含 session              → 最多5条
   ```

   每个节点归入第一个匹配的桶。不匹配任何桶的节点丢弃（不显示）。

3. 每桶内按 `CreatedAt` 倒序排列
4. 生成 markdown：
   - 首行注释：`<!-- OMIMA Shared Memory Context — auto-generated <RFC3339> nodes: <total_written> -->`
   - 每桶：`## <桶标题>` + 每条 `- \`<date>\` <title> [<tags>]`
   - session 桶只写 title+date，不写 content
5. 估算 token（`totalChars / 4`），超 `--max-tokens` 时先从 session 桶删最老条目，再从 handoff 桶删，直至合规
6. 原子写：先写 `<output>.tmp`，再 `os.Rename`

---

### 2.6 `cmd/ils/memory_daemon.go`

实现 `cmdMemoryDaemon(args []string)`。

**flag：**
- `--inbox` (default `$HOME/.omima/memory-inbox`)
- `--interval` (default 30，秒)
- `--url`

**主循环：**
1. 创建 inbox 目录（`os.MkdirAll`），创建 `.processed` 和 `.dead` 子目录
2. 监听 `os.Interrupt` + `syscall.SIGTERM`，收到信号后 return（优雅退出）
3. 每 tick（`time.NewTicker`）：
   a. `filepath.Glob(inbox + "/*.json")`
   b. 对每个文件：
      - 读取并解析为 `struct{ Title, Content string; Tags []string }`
      - POST 到 `/memory/nodes`（超时 10s）
      - 成功：`os.Rename` 到 `.processed/<unix_nano>-<basename>`，删除对应 `.retry` 文件
      - 失败：读取 `inbox/.<basename>.retry`（默认 0），+1 写回；若计数 >= 5，move 到 `.dead/`，删除 `.retry`
      - 单文件错误只 `log.Printf`，不 break 循环
   c. 若本 tick 消费了任意文件，调用 `cmdMemoryCompile` 的核心逻辑（或直接 exec `ils memory compile`）

---

### 2.7 `cmd/ils/memory_inject.go`

实现 `cmdMemoryInject(args []string)`。

**flag：**
- `--tool` (default "all"，可选 all|claude|reasonix|codex|zcode)

**配置文件映射（相对 `$PWD`）：**
```
claude   → CLAUDE.md
reasonix → REASONIX.md
codex    → AGENTS.md
zcode    → AGENTS.md
```

**逻辑：**
1. 若 `~/.omima/shared-ctx.md` 不存在，先调用 `cmdMemoryCompile`
2. 对每个目标文件（若在 `$PWD` 存在），根据工具类型执行不同注入：

**A. Claude Code（`CLAUDE.md`）**：使用 `@` include，Claude Code 启动时自动展开
- 检测文件是否含 `<!-- omima-memory-inject: do not remove -->`
- 无则在末尾追加：
  ```
  
  <!-- omima-memory-inject: do not remove -->
  @~/.omima/shared-ctx.md
  ```
- 有则跳过（懒加载，无需每次更新文件内容）

**B. Reasonix / Codex / Zcode（`REASONIX.md` / `AGENTS.md`）**：这些工具不支持 `@` 展开，直接读 markdown，需内联嵌入
- 首次：检测是否含 `<!-- omima-memory-block-start -->`
  - 无则在末尾追加 sentinel block（内嵌 shared-ctx.md 当前内容）
- 再次（--force 或 daemon 触发）：用正则替换两个哨兵之间的内容
- Sentinel 格式：
  ```
  <!-- omima-memory-block-start -->
  [读取 ~/.omima/shared-ctx.md 的全部内容写在此处]
  <!-- omima-memory-block-end -->
  ```

3. 打印 `[injected] <file>` 或 `[updated] <file>` 或 `[skip] <file>`

---

### 2.8 `cmd/ils/memory_query.go`

实现 `cmdMemoryQuery(args []string)`。

**flag：**
- `--tag` (可多次，过滤)
- `--days` (default 7)
- `--limit` (default 20)
- `--url`

**逻辑：** `GET /memory/nodes?from=<RFC3339>`（limit 客户端截取），按 `--tag` 过滤（节点 tags 包含任意一个指定 tag 则保留），打印：

```
DATE                 TITLE                               TAGS
2026-06-30T10:00Z    H5 onnode apply: ils 3.1.0 全收敛   deploy,onnode,h5
```

---

### 2.9 `cmd/ils/memory_search.go`（新增，Cognee FTS 适配）

实现 `cmdMemorySearch(args []string)`。

**flag：**
- `--days` (default 14，比 query 更宽)
- `--limit` (default 30)
- `--url`
- 非 flag 参数：搜索关键词（必填，多个词用空格合并）

**逻辑：**
1. 将非 flag 参数拼成 query 字符串
2. `GET /memory/nodes?q=<query>` — handler 已实现全文搜索（Search 方法）
3. 格式化输出，vault 相关节点（tags 含 `vault`）前置显示，加 `[vault]` 标记：

```
[vault] 2026-06-30T10:00Z  [vault:compiled] project-spec.pdf  [vault,vault:compiled,vault:01H...]
        2026-06-30T09:00Z  H5 deploy: ils 3.1.0               [deploy,onnode,h5]
```

**测试：** `memory_search_test.go`，用 `httptest.NewServer` mock `?q=` 返回，验证输出中 vault 节点前置。

---

## 3. 目录结构（实施完成后）

```
cmd/ils/
  main.go           ← 改: +1行
  memory_cmd.go     ← 新
  memory_write.go   ← 新
  memory_compile.go ← 新
  memory_daemon.go  ← 新
  memory_inject.go  ← 新
  memory_query.go   ← 新
  memory_search.go  ← 新

internal/orchestrator/
  handler_memory.go    ← 改: +4行
  handler_sse.go       ← 新
  handler_sse_test.go  ← 新

cmd/orchestrator/
  main.go          ← 改: +3行
```

---

## 4. 测试要求

| 文件 | 必须覆盖的场景 |
|---|---|
| `handler_sse_test.go` | Publish 送达订阅者；无订阅者不 panic |
| `memory_write_test.go` | 成功 POST 返回 ok；服务器不可达时写入 inbox，exit:0 |
| `memory_compile_test.go` | 空列表只输出注释行；桶排序正确；token 超限时 session 桶被削减 |
| `memory_daemon_test.go` | 文件被消费后进入 .processed；超 5 次失败进入 .dead |
| `memory_inject_test.go` | Claude 模式：首次追加 @include，重复执行不重复追加；Reasonix 模式：首次嵌入 sentinel block，再次执行替换 block 内容而非追加 |

全部使用 Go 标准 `testing`，HTTP 依赖用 `httptest.NewServer`，文件系统用 `t.TempDir()`。

---

## 5. 验收清单（C1 执行）

```bash
# V1
ORCHESTRATOR_URL=http://localhost:8080 \
ils memory write --title "r1-handoff-test" --tags "test,handoff" --content "验证"
# stdout 含 "ok"

# V2
echo '{"title":"inbox-test","content":"daemon验证","tags":["test"]}' \
  > ~/.omima/memory-inbox/test.json
sleep 35  # 等一个 tick
ls ~/.omima/memory-inbox/.processed/ | grep test.json
ils memory query --tag test | grep inbox-test

# V3
ils memory compile
grep "r1-handoff-test" ~/.omima/shared-ctx.md

# V4a Claude 模式幂等（@include）
ils memory inject --tool claude
grep -c "omima-memory-inject" CLAUDE.md   # 应为 1
ils memory inject --tool claude
grep -c "omima-memory-inject" CLAUDE.md   # 仍为 1，不重复追加

# V4b Reasonix 模式（sentinel embed）
ils memory inject --tool reasonix
grep -c "omima-memory-block-start" REASONIX.md   # 应为 1
OLD_CONTENT=$(grep -A1 "omima-memory-block-start" REASONIX.md | tail -1)
ils memory compile  # 触发内容更新
ils memory inject --tool reasonix
grep -c "omima-memory-block-start" REASONIX.md   # 仍为 1（更新非追加）

# V5 fallback
ORCHESTRATOR_URL=http://localhost:19999 \
ils memory write --title "fallback-test" --tags "test"
# exit:0, stdout 含 "buffered"

# V6 SSE
curl -sN http://localhost:8080/events/stream &
PID=$!
sleep 1
ils memory write --title "sse-test" --tags "test"
sleep 1
kill $PID 2>/dev/null
# curl 输出含 "memory.created"

# V7 新 session（人工）
# 关当前 Claude Code session，新开，确认 CLAUDE.md import 生效

# V8 daemon 5 分钟
ils memory daemon &
DPID=$!
sleep 300
kill $DPID
# 无 panic 日志
```

全部 V1-V6 自动通过，V7 人工确认，V8 无 panic。

---

## 6. 约束

1. **不引入新外部 module**（`go.mod` 不增加 require 行，标准库足够）
2. **实施前运行** `go vet ./cmd/ils/... ./internal/orchestrator/...`，无错误
3. `ils memory write` 网络失败时必须 exit:0
4. compile 输出必须幂等（相同输入 → 相同文件内容）
5. daemon 单文件错误只 log，不中断主循环
6. 设计有疑问：以 `docs/specs/omima-memory-system-complete-20260630.md` 为准，不自行发挥
