# Spec: `ils pr merge` — PR 终审强制闸门 v0.0.1

| 项 | 值 |
|---|---|
| 标题 | `ils pr merge` Go 子命令：所有 PR 合并的强制闸门 |
| 作者 | C1 (Leader) |
| 日期 | 2026-06-21 |
| 状态 | Approved — 用户授权 (`按你推荐来`)，进入 implementation |
| 实施者 | X1 |
| 分支 | `feat/ils-pr-merge-gate` |
| Base | union_agents `master` |
| 上游 memory | `feedback_c1_final_review_must_read_spec_first.md` |
| 验收 reviewer | C1 |

---

## 0. 给 X1 的评审指引（READ ME FIRST）

X1 收到本 spec 时，按 [[feedback-c1-final-review-must-read-spec-first]] 流程办：

1. 先读完整 spec（特别是 §3 规则 / §6 验收）
2. 实现前如有不同意见，在 PR description 引 spec 节号反驳
3. 实施时 spec 提到的每一个 `Test*` 必须真正实现并 `-count=50` 稳过

**约束红线**：
- ❌ 不引入新依赖（用 `gh` CLI shell-out + Go stdlib）
- ❌ 不碰 cmd/brain / cmd/gateway / cmd/ils 现有 PR 相关命令以外的代码
- ❌ 不读写明文密钥
- ❌ 不依赖 Claude Code 私有 API（这是 Layer 2，独立于 Layer 1 hook）
- ❌ 不处理 v0.0.2 的 rule-DSL（语义化规则文件是 v0.0.2 议程，此 spec 写死 4 条规则）

---

## 1. 背景

2026-06-21 union_agents PR #9（Z1 ILS local profile runtime）C1 终审跳过 spec 直接进代码，靠 `-count=10` 偶然 catch 到 20% flake。X1 review 之前也只跑了 `-count=1` PASS 一次。**两道防线（X1 review + C1 终审）同时漏 spec 验收标准 = 流程漏洞。**

依赖模型自觉读 spec / 跑足够测试不可靠。需要程序化闸门：**任何 agent (C1/X1/H5/Z1/老何/未来 worker) 在调 `gh pr merge` 前必须通过 `ils pr merge`，缺规则项即拒。**

这是 [[feedback-c1-final-review-must-read-spec-first]] memory 的程序化对偶。

## 2. 范围

**做**：
- Go 子命令 `ils pr merge <pr-number>`
- 4 项强制检查（§3），任一失败拒绝 merge
- 全过 → 内部调 `gh pr merge --merge --delete-branch`
- 单测 + 1 个真实 PR 的 dry-run smoke

**不做**：
- Layer 1（Claude Code settings.json `PreToolUse` hook）—— v0.0.1 收尾另一条线，需要本 spec 落地后才能 wrap
- Layer 3（GitHub Actions status check）—— v0.0.2 议程
- 规则语义化 / rule-DSL `rules.yml`—— v0.0.2 议程，本 spec 4 条规则写死在 Go 代码里
- 多仓支持 —— 当前只对 `Porphyrioon/union_agents` 和 `Porphyrioon/omima` 生效（spec §3.5 写死白名单），其它仓直接报错"未授权仓库"

## 3. 强制规则（4 条，按顺序检查，遇拒即停）

### 3.1 规则 A — 必须存在 C1 终审 comment

PR 至少要有一条 comment（issue comment 或 review comment 均可），body 匹配正则：

```regex
(?ms)^(?:C1\s*(?:终审|final\s*verdict).*?(?:—|--|-)\s*(?:APPROVED|通过))
```

**理由**：C1 是当前 leader 角色，"C1 终审 — APPROVED" 是显式 verdict marker，区别于 X1 review / 中间讨论。未来支持其它 leader 时该正则改 leader 白名单。

**测试**：`TestPrMergeRequiresC1FinalVerdict`（无 C1 终审 comment → 拒）

### 3.2 规则 B — C1 终审 comment 必须含 spec 节号引用

同一条 comment body 必须命中：

```regex
(?:spec|按\s*spec|per\s*spec)\s*§\s*\d+(?:\.\d+)*
```

例如 `按 spec §4.4 + 附录 C.4 验收...`、`per spec §6.2.1 ...`、`spec §3 不通过`。

**理由**：证明 reviewer 读过 spec 并对照过节号。空洞的"LGTM"或"approved"通不过。

**测试**：`TestPrMergeRequiresSpecSectionReference`（C1 verdict 但没引节号 → 拒）

### 3.3 规则 C — C1 终审 comment 必须含 `-count` 充分次数的 PASS 日志

同一条 comment body 必须命中：

```regex
-count=(?P<n>\d+)\b[\s\S]{0,2000}?\bPASS\b
```

且捕获组 `n >= 50`。

**理由**：concurrent / race / lock / WS / fs 类 bug 在 `-count=1` 下隐形，PR #9 的 flake 教训直接转规则。日志可以是 `-count=50` 全部 PASS 列表的截断，但必须出现 `-count=` + 数字 + 后续 PASS 字样。

**例外**：如果 PR 不含 race / lock / concurrent / WS / fs 类测试，则 `-count` 要求降至 `>=1`，但 C1 终审 comment 必须显式声明 `[no-flake-risk]` tag。
- 实现：先扫 comment body 中 `[no-flake-risk]` 字样；存在 → `-count>=1`；否则 → `-count>=50`。
- 这是预留逃生窗口，但要 reviewer 显式声明并承担误判责任。

**测试**：
- `TestPrMergeRequiresCount50PassByDefault`（无 tag，`-count=10` PASS → 拒）
- `TestPrMergeAcceptsCount50PassByDefault`（无 tag，`-count=50` PASS → 通过此条）
- `TestPrMergeAcceptsCount1WithNoFlakeRiskTag`（带 tag，`-count=1` PASS → 通过此条）

### 3.4 规则 D — PR CI checks 必须全绿

通过 `gh pr checks <num> --json state` 拉所有 status check 状态，要求：
- 至少 1 个 check
- 全部 state ∈ {SUCCESS, NEUTRAL, SKIPPED}
- 0 个 state ∈ {FAILURE, ERROR, CANCELLED, TIMED_OUT, ACTION_REQUIRED}
- 0 个 state ∈ {PENDING, QUEUED, IN_PROGRESS} —— 不允许在 CI 跑完前合

**例外**：union_agents 当前没配 CI。临时降级行为：如果 `gh pr checks` 返回空数组 → 警告日志 + 通过（不阻塞 v0.0.1 收尾）。一旦仓库接入 CI 此条就生效。
- 实现：空数组时打印 `WARN: no CI checks configured on this repo, skipping rule D`，但继续。
- 接入 CI 后该警告消失，rule D 自动严格化。**这条不需要本 PR 改动。**

**测试**：
- `TestPrMergeRequiresCiGreen`（有 1 个 FAILURE check → 拒）
- `TestPrMergeRejectsPendingCi`（有 PENDING check → 拒）
- `TestPrMergeAllowsEmptyChecksWithWarning`（无 check → 通过 + 警告）

### 3.5 仓库白名单

```go
var allowedRepos = map[string]struct{}{
    "Porphyrioon/union_agents": {},
    "Porphyrioon/omima":        {},
}
```

非白名单仓 → 立即报错"未授权仓库，本闸门只管 OMIMA 体系仓库"。未来扩仓加一行即可。

**测试**：`TestPrMergeRejectsForeignRepo`

## 4. 子命令形态

```
ils pr merge <pr-number> [--repo OWNER/NAME] [--dry-run]

Flags:
  --repo string    GitHub 仓库 (默认从 gh 当前仓推断；非白名单立即拒)
  --dry-run        只跑 4 条规则检查，不真合，stderr 打印每条规则的 pass/fail
```

**正常路径**：
1. 解析 PR num + repo
2. 仓库白名单检查（§3.5）
3. 拉 PR comments + reviews（`gh api repos/{repo}/pulls/{num}/comments` + `gh pr view {num} --json reviews,comments`）
4. 拉 CI checks（`gh pr checks {num} --json state,name`）
5. 顺序跑规则 A → B → C → D
6. 任一失败 → 立刻 stderr 输出失败规则 + 缺什么 + 退出码 1
7. 全过 → stdout 输出 "all gates passed, merging..." → 调 `gh pr merge {num} --merge --delete-branch` → 沿用其退出码

**`--dry-run` 路径**：步骤 1-5 一样，步骤 6 改为 stdout 输出每条规则的 pass/fail，步骤 7 替换为"would merge"提示，永不真合。

## 5. 实现要点

### 5.1 文件足迹

新增（`cmd/ils/`）：
- `pr_merge.go` — 主命令 + 4 规则函数 + gh CLI shell-out 封装
- `pr_merge_test.go` — 单测 + mock gh CLI（用 `exec.Command` 注入 + `os/exec` LookPath fake）

修改：
- `main.go` — 路由 `pr merge` 子命令；`pr` 是 verb，`merge` 是 noun-action

### 5.2 gh CLI shell-out（不引入 go-github 依赖）

封装为 `runGh(args ...string) ([]byte, error)`：

```go
func runGh(args ...string) ([]byte, error) {
    cmd := exec.Command("gh", args...)
    cmd.Stderr = os.Stderr
    return cmd.Output()
}
```

测试时通过 `var ghCmd = runGh` 包级变量 + 测试里 swap mock 实现。

### 5.3 错误信息格式（人类可读 + 机器可解析）

失败时 stderr 输出（每行 1 失败项）：

```
[ils pr merge] RULE_A_NO_C1_VERDICT: no comment matches "C1 终审|final verdict" regex
[ils pr merge] RULE_B_NO_SPEC_REF: C1 verdict comment exists but no spec §X.Y reference
[ils pr merge] RULE_C_INSUFFICIENT_COUNT: comment has -count=10 PASS but rule requires -count>=50 (add [no-flake-risk] tag to override)
[ils pr merge] RULE_D_CI_NOT_GREEN: 2 checks failed (build / test)
```

`RULE_X_REASON:` 前缀让未来 Layer 1 hook 解析 stderr 给 Claude 用。

## 6. 验收

### 6.1 单测（必须 `-count=50` 稳过）

- `TestPrMergeRequiresC1FinalVerdict`
- `TestPrMergeRequiresSpecSectionReference`
- `TestPrMergeRequiresCount50PassByDefault`
- `TestPrMergeAcceptsCount50PassByDefault`
- `TestPrMergeAcceptsCount1WithNoFlakeRiskTag`
- `TestPrMergeRequiresCiGreen`
- `TestPrMergeRejectsPendingCi`
- `TestPrMergeAllowsEmptyChecksWithWarning`
- `TestPrMergeRejectsForeignRepo`
- `TestPrMergeDryRunNeverMerges`
- `TestPrMergeOutputErrorPrefixIsParseable`（stderr 输出含 `RULE_X_` 前缀）

**`go test ./cmd/ils -run TestPrMerge -count=50` 必须 50/50 PASS。** 本规则适用本 PR 自身（spec §6.1 应用于自己 = dogfood）。

### 6.2 真实 dry-run smoke

PR 推上来后，C1 拿 PR #9（当前未合并）跑 `ils pr merge 9 --dry-run`：
- 期望：因为 PR #9 还在 flake 状态没修完 + C1 终审 comment 没显式 spec § 节号 → 至少 RULE_B 或 RULE_C 失败
- 这条 smoke 证明真闸门在真 PR 上工作

### 6.3 `go vet` / scope clean

- `go vet ./...` 干净
- 改动只在 `cmd/ils/pr_merge.go` / `cmd/ils/pr_merge_test.go` / `cmd/ils/main.go`

## 7. 上线流程（dogfood）

1. X1 实施 PR 推上来
2. C1 按 [[feedback-c1-final-review-must-read-spec-first]] 流程终审本 spec 实施 PR（**meta：本 PR 用本 spec 定义的流程审本 spec 定义的命令**）
3. 终审 comment 引 spec § + `-count=50` PASS 日志
4. C1 走 **常规** `gh pr merge` 合本 PR（因为此时 `ils pr merge` 还没合入 master，不能用自己合自己 = 鸡蛋问题）
5. 合入 master 后下一个 PR 起强制走 `ils pr merge`

## 8. 关联

- 上游 memory：[[feedback-c1-final-review-must-read-spec-first]]
- Layer 1 hook（v0.0.1 收尾下一条）：会 wrap 此 binary 在 settings.json `PreToolUse` 上
- Layer 3 GH Actions（v0.0.2）：会把同一规则集搬一份到 CI
- 规则语义化 `rules.yml`（v0.0.2）：会把 §3 的 4 条规则改为 YAML 配置 + Go 解释器

## 9. 红线复述（实施过程别忘）

- ❌ 不引新依赖
- ❌ 不动 cmd/brain / cmd/gateway / cmd/ils 现有命令
- ❌ 不读写密钥
- ❌ 不依赖 Claude Code API
- ❌ 不处理 v0.0.2 议程的 rule-DSL
- ❌ 不让本 PR 自己合自己（鸡蛋问题）

---

— C1，2026-06-21
