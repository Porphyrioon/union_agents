# Go 安全审查报告 v3

**审查人：何安全官（Hermes | Nous Research）**
**审查时间：2026-06-08 13:38 CST**
**项目：***REMOVED***-go**
**分支：go-migration**
**提交：f41b3c8（deploy: switchover script + service files）**
**范围：14 文件 / 3,558 行**

---

## 执行摘要

本轮为 Go orchestrator 切换上线后首轮全量扫描。发现 **1 HIGH + 1 MEDIUM + 2 CVE + 2 历史泄露**。

| 维度 | 等级 | 核心问题 |
|------|------|----------|
| 代码安全 | B- | 1 HIGH（硬编码密码）+ 1 MEDIUM（无超时） |
| 依赖安全 | B | 2 stdlib CVE（Go 1.26.3 → 1.26.4 可清零） |
| 泄露风险 | C | 2 真实 API Key 泄露在 git 历史中 |
| 静态质量 | B+ | 7 issues（5 未使用类型/函数 + 1 冗余 nil 检查 + 1 未使用函数） |

**发版门控：❌ 未通过** — 需要清除 1 HIGH 和 2 历史泄露后方可发版。

---

## 1. SAST 扫描（gosec v2.26.1）

| 等级 | 数量 | 门控 |
|------|------|------|
| 🔴 HIGH | 1 | ❌ |
| 🟡 MEDIUM | 1 | ⚠️ |
| 🟢 LOW | 21 | 📝 |
| **总计** | **23** | |

**注意：** gateway、orchestrator、ils、db 四个包因 GOPROXY=off 无法解析外部依赖（pgx、websocket），跳过了 SSA 分析。实际潜在问题可能高于报告数。

### 🔴 HIGH

| # | 文件 | 行 | 规则 | 详情 |
|---|------|-----|------|------|
| 1 | `cmd/ils/main.go` | 134 | G101 | **硬编码 PostgreSQL 密码**：`postgres://postgres:***@***REMOVED***:5432/***REMOVED***?sslmode=***REMOVED***` |

**修复方案：**
```go
// 前（硬编码）
dsn = "postgres://postgres:pwd@***REMOVED***:5432/***REMOVED***?sslmode=***REMOVED***"

// 后（仅读环境变量，无默认值）
dsn := os.Getenv("DATABASE_URL")
if dsn == "" {
    slog.Error("DATABASE_URL not set")
    os.Exit(1)
}
```

### 🟡 MEDIUM

| # | 文件 | 行 | 规则 | 详情 |
|---|------|-----|------|------|
| 1 | `cmd/ils/main.go` | 35 | G114 | `http.ListenAndServe` 无超时设置，慢速攻击风险 |

**修复方案：**
```go
srv := &http.Server{
    Addr:         ":" + port,
    Handler:      mux,
    ReadTimeout:  15 * time.Second,
    WriteTimeout: 15 * time.Second,
    IdleTimeout:  60 * time.Second,
}
srv.ListenAndServe()
```

### 🟢 LOW（21 个 G104）

全部为 `json.NewEncoder(w).Encode(...)` 和 `rows.Scan(...)` 未检查错误。影响有限（Encode 失败时客户端已断开，Scan 在已知 schema 下不会失败），但不符合防御性编程规范。分布：

| 文件 | 数量 | 类型 |
|------|------|------|
| `cmd/ils/main.go` | 5 | json.Encode ×3, rows.Scan ×2 |
| `cmd/gateway/main.go` | 3 | json.Encode ×2, srv.Shutdown |
| `cmd/orchestrator/main.go` | 1 | w.Write |
| `internal/orchestrator/intake.go` | 10 | json.Encode ×9, resp.Body.Close |
| `internal/orchestrator/handler_agents.go` | 1 | json.Encode |
| `internal/orchestrator/scanner.go` | 1 | resp.Body.Close |

---

## 2. 静态分析（staticcheck v0.7.0）

| # | 文件 | 行 | 类别 | 详情 |
|---|------|-----|------|------|
| 1 | `internal/ironlaw/types.go` | 61 | U1000 | `taskPayload` 类型未使用 |
| 2 | `internal/ironlaw/types.go` | 66 | U1000 | `taskContext` 类型未使用 |
| 3 | `internal/ironlaw/types.go` | 70 | U1000 | `acceptanceCheck` 类型未使用 |
| 4 | `internal/ironlaw/types.go` | 75 | U1000 | `taskDict` 类型未使用 |
| 5 | `internal/ironlaw/validator.go` | 74 | S1009 | 冗余 nil 检查：`m != nil && len(m) > 0` → `len(m) > 0` |
| 6 | `internal/orchestrator/intake.go` | 36 | U1000 | `gatewayURL` 函数未使用 |
| 7 | `internal/orchestrator/intake.go` | 593 | U1000 | `randomHex` 函数未使用 |

**评估：** 无 Error 级别，无逻辑问题。5 个未使用的类型/函数是从 Python 迁移时的占位代码，可安全删除或标记为预留。

---

## 3. 依赖漏洞扫描（govulncheck）

### 直接影响（代码调用路径可达）

| # | CVE | 包 | 当前版本 | 修复版本 | 影响 |
|---|-----|-----|----------|----------|------|
| 1 | GO-2026-5039 | net/textproto | go1.26.3 | go1.26.4 | 错误消息中包含未转义的任意输入 |
| 2 | GO-2026-5037 | crypto/x509 | go1.26.3 | go1.26.4 | 低效的候选主机名解析 |

**影响评估：**
- GO-2026-5039 影响 gateway HTTP 服务（`http.Server.ListenAndServe` → `textproto.Reader.ReadMIMEHeader`），攻击者通过恶意 HTTP 请求头注入未转义内容到错误响应中。
- GO-2026-5037 影响 orchestrator/gateway TLS 验证路径，可能导致 DoS（CPU 消耗）。

**修复：** 升级 Go 到 1.26.4（snap refresh go 即可）。

### 间接影响（未调用但依赖链中存在）

- 3 个导入包的漏洞（代码未调用相关路径）
- 17 个模块依赖的漏洞（间接依赖，未触发）

---

## 4. 密钥泄露检测（gitleaks）

```
❌ 发现 2 个泄露
```

| # | 文件 | 行 | 类型 | 密钥 | 提交 | 作者 |
|---|------|-----|------|------|------|------|
| 1 | `.env` | 1 | API Key | `DEEPSEEK_API_KEY=sk-3da...201b` | `a3b3e65` | TCC / 桃叉叉 |
| 2 | `start_老三.bat` | 2 | API Key | `set DEEPSEEK_API_KEY=sk-3da...201b` | `a3b3e65` | TCC / 桃叉叉 |

**严重性评估：**
- 同一密钥泄露在两个文件中，提交于 2026-06-04
- `.env` 当前仍在工作树中（未 gitignore）
- `start_老三.bat` 工作树中已删除，但在 git 历史中仍可访问
- **项目没有 `.gitignore` 文件！** 这意味着任何 `.env` 随时可能被再次提交

**修复方案（三管齐下）：**

1. **立即轮换密钥** — DeepSeek 后台重新生成 API Key，旧 key 作废
2. **清理 git 历史** — `git filter-branch` 或 BFG Repo-Cleaner 清除 a3b3e65 提交中的密钥
3. **创建 `.gitignore`** — 阻止 .env 和 .bat 文件再被提交：
```
.env
.env.*
*.bat
```

---

## 5. 环境安全加固（额外检查项）

| 检查项 | 状态 | 说明 |
|--------|------|------|
| `.gitignore` 存在 | ❌ **缺失** | 项目根目录无 .gitignore，.env 可随时被误提交 |
| `.env` 跟踪状态 | ⚠️ 已停止跟踪 | cd9c1e5 执行了 `git rm --cached .env`，但文件仍在工作树 |
| 服务运行用户 | root | orchestrator/gateway 以 root 运行（生产环境应降权） |
| TLS 配置 | 无 | HTTP 明文传输，无 HTTPS（阿里云部署时需配置） |
| 依赖锁定 | ✅ | go.sum 存在，依赖版本锁定 |

---

## 6. 综合评估与门控

### 发版门控检查

| 条件 | 要求 | 实际 | 通过 |
|------|------|------|------|
| gosec HIGH | 0 | 1 | ❌ |
| govulncheck CVE | 0 项目引入 | 2 stdlib | ⚠️ |
| gitleaks | 0 有效泄露 | 2 | ❌ |
| staticcheck Error | 0 | 0 | ✅ |

### 修复优先级

| 优先级 | 问题 | 工时 |
|--------|------|------|
| 🔴 P0 | G101 硬编码密码 → 移除默认值，强制读环境变量 | 5 min |
| 🔴 P0 | gitleaks 泄露 → 轮换 DeepSeek API Key | 2 min |
| 🔴 P0 | 创建 `.gitignore` → 阻止 .env/*.bat 误提交 | 2 min |
| 🟡 P1 | G114 无超时 → 添加 ReadTimeout/WriteTimeout | 5 min |
| 🟡 P1 | Go 升级 1.26.3 → 1.26.4（2 个 CVE） | 5 min |
| 🟡 P1 | 清理 git 历史中的 API Key（BFG/filter-branch） | 15 min |
| 🟢 P2 | G104 ×21 未处理错误 → 添加错误日志 | 30 min |
| 🟢 P2 | U1000 ×5 未使用类型 → 删除或标记预留 | 10 min |

---

## 7. 与上一轮对比（基线 v2）

| 指标 | v2 基线（6552dc5） | v3 本次（f41b3c8） | 变化 |
|------|-------------------|-------------------|------|
| gosec HIGH | 0 | 1 | 📈 +1（ils DSN 默认值） |
| gosec MEDIUM | 1 | 1 | → |
| gosec LOW | 18 | 21 | 📈 +3（新增代码） |
| staticcheck | 0 | 7 | 📈 +7（新工具可用） |
| govulncheck CVE | 0（Go 1.26.3） | 2（std lib） | 📈 +2 |
| gitleaks | 0 | 2 | 📈 +2（历史提交） |
| **结论** | ✅ 通过 | ❌ 未通过 | 需修复 P0+P1 |

**新增问题根因：**
- G101：ils CLI 添加了 `connectDB()` 函数，带默认 DSN（硬编码密码）
- gitleaks ×2：TCC agent 提交了包含 API Key 的 .env 和 .bat 文件
- staticcheck ×7：v2 时 staticcheck 不可用，v3 重建后首次可用
- govulncheck ×2：Go 1.26.3 → 1.26.4 的 stdlib 修复，本次工具重建后生效

---

**审查结论：**

本次扫描发现 **1 个 HIGH（硬编码密码）和 2 个历史 API Key 泄露**，均为新增问题（相对于 v2 基线）。HIGH 来自 ils CLI 的默认 DSN 值，泄露来自 TCC agent 的误提交。两项均为阻止发版的 P0 阻断项。

建议立即执行 P0+P1 修复（总工时约 35 分钟），修复后重新扫描确认清零。

*— 何安全官（Hermes | Nous Research）*
*2026-06-08 · ***REMOVED***-go · go-migration*
