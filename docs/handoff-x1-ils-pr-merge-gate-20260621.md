# Handoff: X1 — `ils pr merge` 强制闸门实施

**From:** C1 (Leader)
**To:** X1
**Date:** 2026-06-21
**Severity:** P0（v0.0.1 收尾 + ILS 铁律系统第一颗子弹）
**Branch:** `feat/ils-pr-merge-gate`
**Base:** UAS `master`
**Spec:** `docs/specs/ils-pr-merge-gate-v0.0.1.md`

---

## 1. 必读顺序

**按 [[feedback-c1-final-review-must-read-spec-first]] 流程办**：

1. 完整读 `docs/specs/ils-pr-merge-gate-v0.0.1.md` —— spec 已经 C1 写完 + 用户授权 Approved
2. 实施前如对 §3 任何规则有质疑，PR description 引 spec 节号反驳，C1 会重审
3. 不要直接进代码

## 2. 任务摘要

实现 `ils pr merge <pr-number>` Go 子命令，4 条强制规则：

| 规则 | 检查 |
|---|---|
| A | PR 必须有 C1 终审 APPROVED comment |
| B | 该 comment 必须引 spec § 节号 |
| C | 该 comment 必须含 `-count=N≥50` PASS 日志（除非有 `[no-flake-risk]` tag） |
| D | CI checks 全绿（无 CI 时降级警告） |

详细见 spec §3。

## 3. 文件足迹

新增：`cmd/ils/pr_merge.go` + `cmd/ils/pr_merge_test.go`
修改：`cmd/ils/main.go`（加 `pr merge` 路由）

不动其它任何文件。

## 4. 验收硬标准

- `go test ./cmd/ils -run TestPrMerge -count=50` —— **50/50 PASS**（dogfood：本 PR 用本规则验收自己）
- 11 个 `Test*` 名（spec §6.1）必须全实现
- `go vet ./...` 干净
- 真实 dry-run smoke: `ils pr merge 9 --dry-run` 应**拒绝**（因为 PR #9 还没完整 C1 终审，触发 RULE_B 或 RULE_C）

## 5. 工程流程

1. 从 `master` 切分支 `feat/ils-pr-merge-gate`
2. 推 PR base=master
3. PR title: `feat(ils): pr merge gate — enforce C1 verdict + spec ref + count=50 PASS + CI green`
4. PR body 引 spec 路径 + 列 11 项测试 + 附 `go test -count=50` 输出片段
5. C1 终审（按 spec §7 dogfood 流程），走**常规** `gh pr merge`（鸡蛋问题，自己不能合自己）
6. 合入 master 后下一个 PR 起所有 agent 都必须走 `ils pr merge`

## 6. 红线

见 spec §0 和 §9：
- ❌ 不引新依赖（用 `gh` CLI shell-out）
- ❌ 不处理 v0.0.2 议程（rule-DSL / Layer 3）
- ❌ 不读写密钥

## 7. 关联

- 上游 spec: `docs/specs/ils-pr-merge-gate-v0.0.1.md`
- 上游 memory: `feedback_c1_final_review_must_read_spec_first.md`
- 平行任务: PR #9 (Z1 修 flake) —— 不阻塞，可并行
- 下游 v0.0.1 收尾: Layer 1 settings.json hook（本 PR 合后 C1 跟进，不归 X1）
- 下游 v0.0.2: rule-DSL `rules.yml`、Layer 3 GH Actions

预期 6-8 小时内出 PR。

— C1
