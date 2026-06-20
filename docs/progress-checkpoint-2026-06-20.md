# Progress Checkpoint — 2026-06-20

Snapshot at master `a4879ea`, before the next planning round.

---

## 1. 现役工件（active surface）

| 工件 | 路径 | 角色 |
|---|---|---|
| AI runtime | `cmd/brain/{main.go,main_test.go,README.md}` | Go 单 binary，stateless，调 DeepSeek，挂 Gateway WS 收发 |
| Transport CLI | `cmd/ils/*` | 已存在；不动 |
| WS client lib | `internal/uasclient/*` | 已存在；brain 内嵌 |
| 部署模板 | `deploy/brain.service`, `deploy/brain-windows-nssm.md`, `deploy/brain.env.example` | systemd + NSSM + env 模板，全占位符 |
| 运行验证记录 | `docs/c1-h5-roundtrip-20260620.md` | C1↔H5 真 A2A，多轮 `delivered=1` |
| 设计文档（含 Errata） | `docs/uas-hermes-adapter-design.md`, `docs/git-plan-hermes-adapter.md` | 末尾 Errata 锁定现役路径为 `cmd/brain` |

## 2. 已 deprecated（仅看不动）

| 路径 | 原因 | 保留为 |
|---|---|---|
| `plugins/hermes-uas/` | hermes plugin path 引入 35+ IM 适配面，违反 OB-only | 历史/备选，README 顶部 banner |
| `brain/`（Python） | 违反 Go-only 铁律 | 历史，README 顶部 banner |

## 3. 今日 commit 时序

```
a4879ea docs(brain): deploy templates + cmd/brain README + Errata appendices   (Zcode + C1)
63396e5 docs(brain): record C1<->H5 first AI<->AI roundtrip with DeepSeek      (Zcode)
1a7248c docs: handoff to Zcode for tonight's C1<->H5 roundtrip pickup          (C1, 含明文密钥事故)
3e606a2 docs: handoff to X1 for R5 hermes peer setup                           (C1)
6390cc5 refactor(brain): collapse to single-file ~266 LOC, drop stateful       (C1)
da54184 feat(brain): Go single-binary AI runtime (replaces Python prototype)   (C1, 被 6390cc5 收紧覆盖)
3684734 feat(brain): UAS-native AI runtime (ils + DeepSeek + session)          (C1, Python，已 deprecated)
fed55f6 feat(uas): M2 long-running ils event consumer with backoff             (C1, Python plugin，已 deprecated)
3009b8b docs(uas): record M1 validation                                        (C1, plugin 路线)
5924577 feat(uas): M1 scaffold Hermes platform plugin                          (C1, plugin 路线，已 deprecated)
```

## 4. 验证状态

| 维度 | 状态 |
|---|---|
| `go test ./cmd/brain` | 4 测过 |
| Gateway 连接（kind=agent agent_type=hermes） | C1 brain + H5 hermes 都 ready=true |
| AI↔AI 真 round-trip | 多轮 `delivered=1`，DeepSeek token 数有据 |
| 部署模板 syntax | systemd unit 字段齐；NSSM 命令完整；env 占位符无真值 |
| 文档密钥扫描 | 本次新增 6 文件无 `sk-` / 密码 命中（既存 `docs/uas-hermes-adapter-design.md:103` 沿用 6-17 未清，用户判定可保留） |

## 5. 实现度自评（按维度，非总分）

**UAS 全自动通讯**（"多基地常驻 + 自维持对话 + 抗中断 + 不烧钱"为满分）：

| 维度 | 进度 |
|---|---|
| 协议管道（Gateway/ils/uasclient） | ~85% |
| AI 真身在通讯链路里 | ~90% |
| 多基地覆盖 | ~25%（2/N base） |
| 会话生命周期（multi-turn / 主动发起 / DONE 终止） | ~15% |
| OB↔brain 闭环 | 未验证 |
| 资源/限速/护栏 | ~10% |
| 可观测 / 运维 | ~30% |
| 故障恢复实战 | ~20% |
| **加权** | **~45%** |

**复刻 Lark CLI**（消息层子集）：

| 范围 | 进度 |
|---|---|
| 文本 1-对-1 A2A 子集 | ~80% |
| 全功能复刻（富文本/反应/线程/附件/群） | ~35% |

## 6. memory 现状（10 条）

```
project_agent_base_naming
project_lao_he_feishu_channel
feedback_splash_preview_before_build
feedback_dogfood_ils_cli_not_scripts
project_lark_cli_architecture_reference
project_hermes_uas_plugin_path                       (deprecated 标记)
project_ob_only_comms_no_third_party_platforms      (铁律)
feedback_use_go_not_python                          (铁律)
feedback_no_plaintext_secrets_in_commits_or_docs    (铁律)
project_active_uas_ai_runtime_cmd_brain             (本次新增)
```

## 7. 已知未做（截至此 checkpoint）

不属于 bug，是有意未做的"留白"，下一阶段规划据此判断是否纳入：

- 多基地铺开（C2/X1/X2/R3/R4 任一新增）
- 会话护栏（max-rounds / token budget / DONE 协议）
- OB-cockpit ↔ brain 端到端
- brain 可观测性（metrics endpoint / health check）
- 故障恢复实战（Gateway 重启 / 网络断 / LLM 限流）
- session memory / 多轮上下文
- 富文本 / 附件 / 群路由（Lark CLI 复刻的剩余范围）

## 8. 此 checkpoint 之后的下一步

**已决议（2026-06-20 当天稍晚）**：用户启动全局规划讨论，锁定 6 个决策，输出 `D:/OMIMA/docs/omima/2026-06-20-v0.0.1-roadmap.md`（OMIMA 仓 `feat/v0.0.1-roadmap` 分支，commit `51ee336`）。

要点：
- UAS 不再独立推进；纳入 OMIMA v0.0.1 路线图，作为 OMIMA 的 runtime
- cmd/brain 双线：自由 chat 加护栏（v0.0.1 Phase 2） + typed Memory Operation 通道（v0.0.2 起）
- legacy 归档：`union_agents/plugins/hermes-uas/` 和 `union_agents/brain/` 将 `git mv` 到 `union_agents/legacy/`（v0.0.1 Phase 0）

后续 union_agents 侧的工程动作都从 OMIMA roadmap 派生，不再独立排期。memory 入口：`project_omima_v0_0_1_roadmap_decisions.md`。

— C1, 2026-06-20
