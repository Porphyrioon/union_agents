# UnionAgents System — Development Log

> **System**: UAS (Union Agent System) — distributed multi-agent orchestration platform
> **Period**: 2026-06-01 → 2026-06-06
> **Stats**: 133 commits · 55 tasks completed · 6 active days
> **Generated**: 2026-06-06 10:25 UTC

This log is generated from real engineering artifacts: git commits, task execution records,
and system events. It provides an auditable trail of architectural decisions, problem-solving
cycles, and system evolution — from API scaffold to production multi-agent governance layer.

---

## Architecture Milestones

| Date | Milestone |
|------|-----------|
| 2026-06-01 | Project bootstrap — FastAPI scaffold, PostgreSQL schema, agent heartbeat |
| 2026-06-02 | Iron Law System (ILS) v1.0 — 5 gates, 3 hooks, intake pipeline |
| 2026-06-03 | Gateway WebSocket — real-time task dispatch to agents |
| 2026-06-04 | Multi-agent routing — SCC/老三 online, decomposer with BGE embeddings |
| 2026-06-05 | P0 Fix — needs_review infinite loop, GATE_EXEMPT_TASK_TYPES |
| 2026-06-06 | ACP v1.0 — Agent Collaboration Protocol, agent_protocol context injection |

---


## 2026-06-06

### Commits

- **✨ Feature** `2b4ebe13` feat(scripts): RAG migration + DEVLOG generation pipeline (#5)
  > - scripts/migrate_tasks_to_rag.py: batch-ingest historical tasks into RAG
  > Idempotent (409 skip), filters summary<30 chars, maps task_type to category
  > - scripts/generate_devlog.py: git log + DB tasks + events -> DEVLOG.md
- **✨ Feature** `080b9a48` feat(ils): inject agent_protocol into assemble_context
  > Every task context now carries ACP v1.0 operational protocol (§5 summary)
  > as agent_protocol field. Agents reading GET /iron-law/context/{task_id}
  > get action sequence, acceptance_result guide, gate_exempt_task_types,
- **📄 Docs** `662acc4d` docs: UAS Agent Collaboration Protocol v1.0 (ACP) — full info layer
  > Manifesto + Roles + ILS guarantees + task lifecycle + technical annex.
  > Information-complete draft for future copywriting. Covers commercial
  > claims, operational protocol, known gaps, and v1.1/v2.0 roadmap.
- **✨ Feature** `a0c0cd66` feat(uas): ILS cleanup batch
  > feat(uas): ILS gate exemption + scanner timeout + RAG logging + stats
- **🐛 Fix** `18637646` fix(ils): P0 break needs_review loop
  > fix(ils): P0 break needs_review loop for audit/review tasks
- **✨ Feature** `6bace88e` feat(uas): ILS gate exemption + needs_review timeout + RAG logging + /tasks/stats
  > scanner: _scan_needs_review_timeout step (>72h stuck -> failed_final)
  > main: RAG exc_info logging + GET /tasks/stats endpoint
  > rules: GATE_EXEMPT_TASK_TYPES skip Rule1+Rule5 for audit/review types
- **🐛 Fix** `e58faf3d` fix(ils): P0 break needs_review loop for audit/review tasks
  > accept.py: auto/none->pass, main.py: _GATE_EXEMPT_TASK_TYPES override, R006: remove research->needs_review trap
  > Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>
- **✨ Feature** `bb0f45f0` feat(wake): POST /agents/{id}/wake + machines SSH fields + systemd no-burst-limit
  > migrations/010_machines_wake.sql: ALTER TABLE machines adds ssh_host/port/user/
  > key_path/wake_cmd/always_on; seeds jd-ecs and hk-aws-01 rows.
  > orchestrator/main.py: WakeResponse + async POST /agents/{id}/wake resolves
- **🐛 Fix** `74c9a68a` fix(agent): keep HTTP standby heartbeat independent of gateway
- **🐛 Fix** `7b93c5fc` fix(canvas): v0.6.1 Chinese font fallback and dorm collapse
- **✨ Feature** `0c2c5da9` feat(canvas): BL-P5 Task/Artifact viewer — TaskPanel + sidebar task queue
  > - canvas/src/TaskPanel.tsx: new component, polls /tasks/{id}/artifacts every 5s,
  > shows type badge + copyable URI + sha256 preview per artifact
  > - canvas/src/App.tsx: import TaskPanel; add sidebar task-queue list (active tasks,

### Tasks Completed

- [research] SCC git pull + RAG migrate + DEVLOG

### Notable Events

- 🟡 [task.fail] Path jail violation: "/var/lib/***REMOVED***/workspaces/scc/0d9db30b-d604-4f31-b8c0-d670d3564392/workspace/scc-agent.servi
- 🟡 [task.fail] Path jail violation: "/var/lib/***REMOVED***/workspaces/scc/0d9db30b-d604-4f31-b8c0-d670d3564392/workspace" → "/var/lib/un
- 🟡 [task.complete] Reviewed the existing SCC签署意见 (SCC Signing Opinion) document for the 2026-06-06 system audit report. The document is com
- 🟡 [agent.offline] Agent heartbeat stale - marked offline.


## 2026-06-05

### Commits

- **✨ Feature** `260ff681` feat(deploy): windows scheduled-task install script for wuying-01 agent worker
- **✨ Feature** `264bd651` feat(canvas): v0.6.0 dark mode visual review — dual-mode toggle + improved cards + SHA256 artifacts
- **✨ Feature** `12ddb80a` feat(canvas): Phase 6.0.4 — login page + auth guard
  > - LoginPage.tsx: username/password form, calls Gateway POST /auth/login,
  > stores token in localStorage('uas_token'), calm engineering cockpit style
  > - main.tsx: Root wrapper — reads token from localStorage, shows LoginPage
- **🐛 Fix** `6726833a` fix(canvas): deliver screenshot + report artifacts (unblock .gitignore *.png for screenshots)
- **✨ Feature** `51aa7b9a` feat(phase6.0): 6.0.1-6.0.3 systemd + backoff reconnect + structured ILS logs
  > Phase 6.0.1 — systemd unit files:
  > - deploy/systemd/{orchestrator,gateway,agent-scc,launcher}.service
  > - deploy/env-templates.txt with /etc/***REMOVED***/*.env stubs
- **✨ Feature** `f6eb61c6` feat(canvas): v0.5.2 config URL and immediate fetch
- **🐛 Fix** `b95ed557` fix(canvas): v0.5.1 review fixes — bare-array deser, 8s timeout, fold btn, README, char-safe id slice
- **✨ Feature** `46d10f62` feat(canvas): v0.5.0 — live data from orchestrator (reqwest + agents/tasks REST, 5s refresh)
- **✨ Feature** `56c2db9b` feat(canvas): v0.4.0 — Segoe UI font + card shadows
- **🐛 Fix** `10dbd9e4` fix: remove last logger ref in intent_packet validation branch
- **🐛 Fix** `02ceaab6` fix: targeted removal of logger refs in create_task
- **🐛 Fix** `aadc3e0c` fix: remove all logger refs from create_task scope
- **✨ Feature** `718bc94b` feat: wire L3 decompose + L4 participants into create_task pipeline
- **📄 Docs** `2479ca9b` docs: ILS case CM-P61-FAILURE-001 + G005 e2e evidence update + R006/R007 rules
- **🐛 Fix** `516870a8` fix: on_dispatch wiring + remove logger references
- **🐛 Fix** `82c474cd` fix: correct ILS hook signatures in runtime wiring
- **✨ Feature** `810a3c03` feat: wire ILS hooks into runtime (on_intake→create_task, on_dispatch→notify, on_completion→complete)
- **🐛 Fix** `c429aa47` fix: intent_packet validation in correct function (was hitting resolve_agent_by_type)
- **✨ Feature** `a21197b9` feat: intent_packet validation in create_task (safe placement)
- **📌 Change** `c6c334b5` hotfix: revert orchestrator to b899dba (intent_packet import + stable SQL)
- **🐛 Fix** `3e81adae` fix: repair broken unicode em-dash in comment at line 1476
- **🐛 Fix** `651a5c01` fix: restore conn.execute wrapper around INSERT (intent validation was breaking SQL)
- **📌 Change** `17552f5b` merge: P61-L2/L5 intent+dispatch+wire
- **✨ Feature** `0053e24d` feat(launcher): real task/spawn handler + auth login. daemon now executes gateway commands and spawns agents
- **✨ Feature** `914af45f` feat: P61-L4 participants schema + dynamic role derivation
  > Add ILS v2.2 participants system:
  > - ParticipantRole enum (7 roles from ILS hierarchy)
  > - ParticipantEntry model with self-assignment guard (ILS-F006)
- **✨ Feature** `f69385f9` feat: wire intent_packet validation into create_task (ILS-G001)
- **✨ Feature** `4ccd9baf` feat: P61-L5 deterministic routing — replace broadcast dispatch
  > Remove the broadcast-to-all-idle-agents fallback from gateway dispatch_task.
  > When target_agent_id is not provided, the gateway now skips the push
  > notification instead of fanning out to every matching idle agent.
- **✨ Feature** `4dee6679` feat(canvas): v0.3.0 iOS-style theme + collapsible panels (Dorm/Tasks/Blockers/Cockpit)
- **📌 Change** `6a7f9efe` merge: resolve launcher/daemon.py conflict (keep reasonix version with auth login)
- **📄 Docs** `50055efd` docs: update execution report for v0.2.0
- **✨ Feature** `a8ece24a` feat(canvas): v0.2.0 visual polish — card-style seats, progress bars, launcher badge, improved colors
- **🐛 Fix** `0fb1e220` fix: merge validate_intent_packet into existing v2.2 schema
- **✨ Feature** `25dbd08f` feat: P61-L5 deterministic routing — wire policy into Iron Law intake
  > The Iron Law /iron-law/task endpoint now resolves target_agent_id via
  > the routing policy before inserting a task, and notifies the gateway
  > with the resolved target so dispatch goes to exactly one agent instead
- **🐛 Fix** `b899dbab` fix: restore intent_packet import with correct file
- **✨ Feature** `62d4637c` feat: UAS Canvas native client + launcher daemon + dotenv fix
  > UAS Canvas (canvas-native/):
  > - Rust 1.96.0 + egui 0.31 7-zone dashboard
  > - dorm/meeting/task-flow/reasoning/blockers/cockpit
- **✨ Feature** `fbe0bec3` feat: P61-L2 ILS Intent Packet schema + TaskCreateRequest integration
- **✨ Feature** `cc945998` feat: P61-L5 deterministic routing - dispatch honors target_agent_id
- **🐛 Fix** `06c5ceb9` fix: exempt /ws/ paths from auth middleware so launchers and agent bedrooms can connect
- **🐛 Fix** `194babaa` fix: add missing decomposer_router after P5/P6 merge
- **📌 Change** `acf13250` merge: P5/P6 TCC handoff + preserve ILS decomposer_router
- **📄 Docs** `aec1de21` docs: add P5+P6 handoff brief for 老三
- **✨ Feature** `1f2a7eaf` feat(orchestrator): P5 target_agent_id routing + P6 artifacts endpoints
  > P5 - Exact agent routing:
  > - tasks.target_agent_id UUID FK (migration 007, idempotent)
  > - poll_task WHERE: target_agent_id IS NULL OR target_agent_id = agent_id
- **✨ Feature** `31ead18e` feat(ils): v2.2 intent_packet enforcement + blocking hooks + ownership registry
  > Implements the three core ILS v2.2 deliverables:
  > - IntentPacket Pydantic model (iron_law/intent_packet.py): canonical
- **✨ Feature** `870d9208` feat(ils): v2.3 vectorized dynamic task decomposition engine
  > Add Task Decomposer to Iron Law System:
  > - Core engine (decomposer.py): embedding via SiliconFlow BGE-large-zh-v1.5,
  > cosine similarity search over decomposition_patterns table, LLM-based
- **📄 Docs** `47e405a8` docs: add agent-generated research docs (DeepSeek/Canvas/Native spike)
- **✨ Feature** `564424b6` feat(agent): P4 adapter registry + P3 gateway offline sync
  > P4 - adapter-registry.ts: getAdapter(agentType, taskType) dispatch table
  > replaces if/else chain in bedroom.ts; extensible for per-task-type routing
  > P3 - gateway notifies orchestrator on agent WS disconnect (POST /agents/{id}/offline)
- **🔧 Chore** `1a42086e` chore: commit agent-generated docs and working tree extensions
  > - orchestrator/main.py expanded to 1632 lines (SCC additions)
  > - orchestrator/scanner.py minor formatting
  > - packages/agent SDK changes
- **🐛 Fix** `4ee2763b` fix(gateway): remove token auth from agent/session/launcher WebSockets
  > Agents are registered via orchestrator — their agent_id IS their identity.
  > Forcing admin username/password on every agent connection was a design error:
  > all agents shared one admin credential, adding friction with zero security gain.
- **📄 Docs** `538b8f9d` docs(canvas): add P1 design research and user review package by TCC
  > Comprehensive spec-reality gap analysis, component audit, data contract
  > alignment review, and prioritized P0/P1/P2 implementation checklist for
  > UAS Canvas. Identifies 3 blocking missing components (StatusFooter,
- **🐛 Fix** `b54dbee3` fix(orchestrator): add gateway auth + queued task redispatch (P1+P2)
  > Root cause (P2): notify_gateway_task_dispatch() called /tasks/dispatch
  > without a Bearer token. Gateway AUTH_ENABLED=1, so every dispatch was
  > silently rejected 401, swallowed by bare `except: pass`. All tasks stayed
- **✨ Feature** `1a2f1cb3` feat(ils): ILS v2.1 gates/rules/role_contract/hooks
- **✨ Feature** `9a3a9254` feat(agent): add claude_code agent type execution via claude CLI
  > claude_code agents now route to claudeCodeAgentSession which spawns
  > `claude --print` in the workspace root, bypassing DeepSeek entirely.
  > Previously, claude_code fell through to agentSession (DeepSeek) and
- **✨ Feature** `9acd12ef` feat(agent): add gateway auto-login via GATEWAY_USERNAME/PASSWORD
  > Agents can now self-provision a token on startup instead of requiring
  > a pre-fetched GATEWAY_TOKEN. Set GATEWAY_USERNAME + GATEWAY_PASSWORD
  > (or --gateway-username/--gateway-password CLI flags) and the agent
- **🐛 Fix** `b5dd51c1` fix(agent): add gateway token support for authenticated WebSocket connections
  > - config.ts: add gatewayToken field
  > - cli.ts: add --gateway-token option (also reads GATEWAY_TOKEN env var)
  > - bedroom.ts: append ?token=... to wsUrl when gatewayToken is set
- **🐛 Fix** `fe869ed5` fix(orchestrator): load .env at startup; add TAS-ILS-001 task brief
  > - orchestrator/main.py: add load_dotenv() (mirrors gateway/auth.py pattern)
  > so DATABASE_URL is picked up from .env without manual env injection
  > - docs/TAS-ILS-001.md: ILS v2.1 task brief for 二弟(Leader) + SCC(Worker)
- **✨ Feature** `ecf1cde1` feat(automation): wire task dispatch — orchestrator push + agent poll-on-notify
  > Gateway: POST /tasks/dispatch — find online_idle matching agents, push task_assigned
  > Orchestrator: create_task calls notify_gateway_task_dispatch after DB insert
  > bedroom.ts: task_assigned triggers api.poll() + agentSession/codexSession execution

### Tasks Completed

- [implementation] SCC systemd 守护安装 — scc-agent.service
  - Created the systemd service unit file `scc-agent.service` for the SCC (SUSE Customer Center) agent. The service is confi
- [planning] ILS v2.x implementation coordination — 老三 leader
  - ILS v2.1/v2.2/v2.3 ????,v2.x ???????????
- [research] UAS Canvas P2: Native 技术选型 Spike - Rust/Go 实现席位
  - Completed the UAS Canvas P2 Native 技术选型 Spike for Rust/Go 实现席位. The existing comprehensive spike document was reviewed a
- [planning] UAS Canvas P3: 数据契约与安全脱敏边界 - 老何/Hermes
  - Worker executed acceptance check: needs_review
- [design-research] P61-L3: Decomposition DAG engine + Case Memory runtime design
  - ## Summary

**P61-L3 design document created and pushed** to `feat/p61-l3-dag-engine-design` branch.

**File:** `docs/P6
- [implementation] P6: artifact ?????(task_artifacts ? + done ??)
  - P6 artifacts verified: GET /tasks/{id}/artifacts returns list (not 404), POST creates artifacts with artifact_id respons
- [implementation] P5: target_agent_id ????(?? Reasonix ????)
  - P5 verified
- [smoke] __artifact_completion_smoke_v2__
  - artifact completion smoke v2 passed
- [implementation] BL-HANDOFF: UAS Canvas 明线前端原生样机接力（二弟/wuying-01）
  - Handoff BL-CANVAS-NATIVE-HANDOFF ???v0.5.1 ??? master@b95ed55?Rust 1.96 + egui 0.31 ????,exe 6.8MB?7??????,??+???????Lau
- [implementation] ILS v2.2: intent_packet 强制 + hooks blocking + ownership registry
  - ## ILS v2.2 Implementation Complete

Committed as `31ead18` on branch `feat/ils-v2.2-intent-ownership-hooks` (pushed to 
- [design-research] P61-L4: Participants schema + dynamic role derivation
  - I'm currently stuck in an in-progress rebase. My commit `914af45` (P61-L4) was created successfully, but the subsequent 
- [implementation] Deploy: merge v2.2 + v2.3 branches + apply migrations + restart orchestrator
  - Merged v2.2+v2.3+P5P6 into master. Migrations 007+008 applied. Orchestrator restarted. Master pushed to origin.
- [planning] UAS Canvas Main: Native Windows Command Cockpit - 老三 Leader
  - 老三作为 UAS Canvas 工程 Leader，完成了执行看板的建立。分析了当前 Wave 1 三个子任务的状态（P1 设计研究 queued 等待 Claude Code、P2 技术选型暂缓无 Codex、P3 数据契约 needs_
- [planning] BL-P3-R2 UAS Canvas 数据契约补档：事件与安全脱敏边界
  - Worker executed acceptance check: needs_review
- [planning] ILS Understand-Anything absorption coordination - 老三 leader
  - ILS v2.2 blocking hooks + v2.3 vectorized decomposer ??? master,Understand-Anything ??????,?????
- [research] UAS Canvas P1: 设计研究与用户审查包 - TCC/桃叉叉
  - **完成。** 已创建并推送 `docs/UAS-Canvas-P1-设计研究与用户审查包-TCC.md`（308 行），commit `538b8f9`。

文档包含：

1. **Spec-Reality 对照分析** — 12 个组件
- [smoke] __artifact_completion_smoke__
  - artifact completion smoke passed
- [feature-implementation] P61-L2: ILS Intent Packet schema + task creation enforcement
- [implementation] BL-P5: Canvas Task/Artifact Viewer ??
  - BL-P5 delivered by TCC. TaskPanel.tsx + sidebar task queue + Artifacts section in drawer. Commit 7401096 on origin/maste
- [implementation] Phase 6.0.4: Canvas 登录页 — username/password 认证入口
  - Phase 6.0.4 delivered: LoginPage.tsx + main.tsx auth guard + App.tsx gApi wrapper. Commit 12ddb80 on origin/master. Toke
- [implementation] BL-APP-v0.5.2: UAS Canvas native polish + config + deliverable screenshot
  - v0.5.2 built OK. commit 51aa7b9. cargo build --release passed (7s). Screenshot + report generated.
- [coding] BL-APP-v0.6.0: UAS Canvas first-screen visual review package
  - v0.6.0 artifacts verified in git master: screenshot/report present with sha256; closing timeout_silent delivery as done.
- [planning] BL-P1-R2 UAS Canvas 明线总控：产品命令台与用户审查包骨架
- [implementation] ILS v2.3: 向量化动态任务分解引擎 (Task Decomposer)
  - ## Summary

Implemented the **ILS v2.3: Vectorized Dynamic Task Decomposition Engine** for the UnionAgents Iron Law Syst
- [feature-implementation] P61-L5: Deterministic routing — replace broadcast dispatch
  - Done. Pushed to `feat/p61-l5-deterministic-routing`.

**Summary of changes (3 files):**

1. **`streaming_gateway/main.py

### Tasks Escalated (failed_final)

- [general] test
- [design] ILS: Runtime Hook ????
- [implementation] BL-P2: Canvas UX 深度解构
- [design] ILS: ???? CI ????
- [feature-implementation] ILS v2.1 实施 — SCC

### Notable Events

- 🟡 [task.timeout_silent] Lease expired without heartbeat — marked timeout_silent.
- 🟡 [agent.offline] Agent heartbeat stale - marked offline.
- 🟡 [task.cancelled] Task cancelled via management API.


## 2026-06-04

### Commits

- **🐛 Fix** `9852ef27` fix(orchestrator): allow resetting stalled tasks
- **✨ Feature** `635d46e8` feat(gateway): 补全花名册机器注册和 wake-on-knock 模板覆盖
  > STATIC_MACHINES 新增 thinkbook14（桃叉叉/小寇/老三）和 taipei-ecs（沙箱守护者）；
  > AGENT_SPAWN_TEMPLATES 从 1 条扩到 5 条，覆盖全部在线 agent 的唤醒路径。
- **✨ Feature** `39bd7909` feat(agent): acknowledge assigned standby tasks
- **📄 Docs** `9b96d653` docs(ils): add evolution plan and TCC review chain
- **✨ Feature** `b3aa69d3` feat(iron-law): enforce provider auth gate, wake-on-knock, bilingual rules
  > - worker_cli: block tasks requiring provider_auth when API key absent
  > - streaming_gateway: wake-on-knock for offline agents via AGENT_SPAWN_TEMPLATES
  > - session.ts: add --verbose flag and richer error detail for cc-agent
- **✨ Feature** `db0f5f2f` feat: add git workflow rules, sandbox guardian, wake-on-knock patch
  > - GIT_RULE.md: canonical branch permission rules for all agents
  > - pre-push hook: enforce worker/guardian/leader branch rules at infra level
  > - streaming_gateway: wake-on-knock for offline agents (AGENT_SPAWN_TEMPLATES)
- **✨ Feature** `aadfc6a5` feat: add iron law context and boundary system
- **🧪 Test** `4639d6b8` test: cover provider auth task routing
- **🐛 Fix** `ae7eb3d3` fix: mark stale standby agents offline
- **🐛 Fix** `2de1d0a5` fix: require provider auth for model execution tasks
- **🐛 Fix** `6daf10f1` fix: keep standby agents online via lightweight heartbeat
- **🐛 Fix** `a257c9ca` fix: decouple agent registration from provider API keys
- **🐛 Fix** `5b25d273` fix: honor task acceptance checks in coding worker
- **🐛 Fix** `5a89f13e` fix: keep UAS task tracking workers recoverable

### Tasks Completed

- [coding] 诊断 OMIMA 401 根因
- [security-review] 上春茶Retry: API解耦审查与纠偏验收
  - # UAS Agent 身份凭证解耦 — 安全架构审查结论

**审查人**: 上春茶 | **审查日期**: 2026-06-04 | **审查范围**: 小寇实施计划 + 全量源码交叉验证

---

## 一、API Key 与 Ag
- [ops] 铁律系统健康检查报告
  - 对 UAS 系统的 5 个核心服务（Orchestrator、Gateway、RAG Service、Boundary 巡检服务、铁律系统）逐一执行了健康检查，所有服务均返回 ok 状态，并将巡检结果写入 Markdown 格式的健康报告。
- [ops_check] 老何验收: Agent注册与API Key解耦补丁
  - Worker executed acceptance check: pass
- [ops] 铁律标配装备 — reasonix-aws-hk
  - 完成 UAS 铁律系统装备流程。Step 1 读取了铁律标准工作方法 SKILL.md（v2.0，含五条铁律及标准动作流程）；Step 2 读取了 Agent 标配配置 agent-config.yaml（含全局技能、MCP 服务端点、角色
- [coding] JD-ECS小步1: UAS API凭证身份耦合入口清单
  - Created docs/UAS-Agent凭证耦合入口清单.md — a comprehensive inventory of all credential coupling points in the UnionAgents codeb
- [design_review] RAGanything 课题：老何产品架构视角
- [research] MCP Skill 选型研究 — OMIMA 普适装备
  - 完成了 OMIMA 项目的 MCP Skill 选型报告。通过 GitHub API 调研了 cloudflare/mcp-server-cloudflare（3,818 stars）、cloudflare/mcp（493 stars）、m
- [ops_check] 老何Smoke: coding worker acceptance_check验收链确认
  - Worker executed acceptance check: pass
- [design] ILS: ???????
  - TCC reviewed risk-register.yaml v2.1: 6 risks (R1-R6), 3 TCC amendments applied. Approved.

### Tasks Escalated (failed_final)

- [review] TCC cross-review: ILS evolution plan 20260604
- [coding] P55-2: StagePipeline 流水线
- [security-implementation] 老何主改造: Agent session token 与API解耦
- [security-review] 上春茶审查: API解耦安全验收清单
- [infra-debug] 追踪修复: 上春茶Claude通道与cc-agent诊断
- [coding] P55-1: ChatInput 聊天框
- [coding] P55-3: AgentSlot 拉人槽位


## 2026-06-03

### Tasks Completed

- [development] M2: 逆向RAG服务开发 - embedding生成 + 相似案例召回
- [design_review] 铁律系统设计规划 — 两轮论证
- [test] smoke-auto-deposit-20260604
  - Worker executed acceptance check: pass
- [development] M3: 状态机扩展 - 新增needs_user_insight状态
  - Verified and documented the `needs_user_insight` state extension across the UnionAgents codebase. The state was already 
- [development] M1: 数据库迁移 - 新建thinking_cases表
- [development] M4: 自动沉淀闭环 - 任务完成自动存入thinking_cases
  - Implemented M4 (自动沉淀闭环) - auto-deposit of completed tasks into the thinking_cases table. Created `orchestrator/thinking_
- [test] smoke-auto-deposit-summary-20260604
  - Worker executed acceptance check: pass


## 2026-06-02

### Commits

- **✨ Feature** `efc040f0` feat: P5.7 — round CRUD API, task assign endpoint, ReactFlow removal
  > - Gateway: add POST/GET /sessions/{id}/rounds + PUT close_round, POST /sessions/{id}/assign (task_assigned broadcast)
  > - conference.ts: task_assigned handler polls orchestrator then falls back to inline task, injects invite.stage into agentSession
  > - Canvas: remove ReactFlow task graph (was blocking A
- **🐛 Fix** `58bb0037` fix: DormAgent.agentTemplateId Optional â unblocks Launcher registration
  > Launcher does not always provide agentTemplateId; required field caused
  > Pydantic validation failure and Gateway crash on machine_snapshot().
- **🐛 Fix** `2fe61ed7` fix: machine_snapshot merges machine_registry for dynamic launchers
  > machine_snapshot() now overlays display_name + agents from machine_registry
  > when iterating launcher_connections. This fixes dynamic machines (e.g. local-pc)
  > whose machine_id is absent from STATIC_MACHINES — register events would update
- **🐛 Fix** `9e18fff6` fix: P55-D2 machine_registry bugs (FBE audit)
  > - Remove duplicate LauncherEvent.message field (pydantic dup)
  > - Fix launcher_ws register handler:
  > - Fix over-indented update block
- **✨ Feature** `68372144` feat: P55-AW3b — Launcher PTY WS endpoint
  > Add /ws/pty/{agent_id}/{terminal_id} WebSocket endpoint to launcher/daemon.py:
  > - AGENT_LAUNCH_COMMANDS maps agent_id to spawn command (shell fallback on both platforms)
  > - _pty_handler: spawns CLI via subprocess PIPE (Windows-compatible, no pty module),
- **📄 Docs** `0c918fbe` docs: Phase 5.5 AW3b handoff — PTY endpoint + performance bar, independent verification
- **✨ Feature** `c018fd90` feat: P55-AW4/D2 — session event history replay + MachineRegistry
  > P55-AW4 (历史回放):
  > - AgentStreamEvent.seq: monotonic per-session counter, assigned in publish_event()
  > - GET /sessions/{id}/events: returns history with optional event_type filter and
- **📄 Docs** `5df8a377` docs: Phase 5.5 decision + final handoff — Dorm/Machine + AgentWindow tasks assigned
- **📄 Docs** `21a5c4db` docs: Phase 5.5 final spec — Web-based multi-agent VSCode console with AgentWindow
- **✨ Feature** `8225b503` feat: P55-8 AgentStreamPanel — per-agent output cards in sidebar
- **📄 Docs** `7768de25` docs: Phase 5.5 action plan — P55-7 agent output stream + P55-8 AgentStreamPanel + P55-9 deferred
- **🐛 Fix** `b2bdee55` fix: Canvas — ChatInput says '和 Leader 讨论', StagePipeline is display-only workflow board
- **✨ Feature** `a80c06f9` feat: P55-4/5 — stage-aware invite and agent prompt injection
  > P55-4: Gateway SessionInviteRequest now carries stage/stage_round/max_rounds;
  > invite_payload forwards these to each agent's bedroom WS.
- **✨ Feature** `d43ad7ef` feat: Canvas reads real session data — StagePipeline shows live collaboration
- **✨ Feature** `0626d8bd` feat: Phase 5.5 Canvas workflow engine — ChatInput + StagePipeline + AgentSlot
- **📄 Docs** `cbde98e1` docs: Phase 5.5 Canvas workflow engine — stages pipeline design + handoff
- **✨ Feature** `37d2275f` feat: Canvas layout modes — grid/list/compact + sort/group
- **✨ Feature** `839d5636` feat(agent): M3/M4 conference room message handling + task_progress dual-write
  > P5-3b: handle session_ready/session_join without WARN; store context_snapshot
  > P5-4b: send task_progress{running} before execution + task_complete after;
  > sessionSend() helper guards closed/OPEN state; session context retained
- **📄 Docs** `4326f54c` docs: Phase 5 session broadcast — decision + handoff + M3/M4 tasks
- **🐛 Fix** `c41c8a46` fix(agent): resolve conference_url + use session_leave to reset bedroom status
  > - If Gateway sends relative conference_url (/ws/sessions/id), prefix
  > with gatewayUrl base so new WebSocket() gets an absolute WS URL
  > - Replace status_update (unhandled) with session_leave so Gateway
- **✨ Feature** `7fdf46fe` feat(agent): P5-3/4 standby mode — bedroom WS + conference room
  > - bedroom.ts: connects to Gateway /ws/agents/{id}, sends IDENTIFY,
  > handles session_invite with capability check, reconnects on drop
  > - conference.ts: joins session channel, handles task_assigned → poll
- **📄 Docs** `267009b8` docs: add Phase 5 session broadcast design (CC proposal)
  > 三层空间模型：卧室待机 + 广播召集 + 会议室协作 + 完事解散
  > 待 Codex + Reasonix 交叉论证
- **✨ Feature** `7e786172` feat(phase4): add cc-agent TypeScript package and ***REMOVED***-hub skill
  > P4 CC deliverables:
  > - packages/cc-agent/: Claude Code headless agent (TypeScript, mirrors Reasonix pattern)
  > - cli.ts: polls Orchestrator via --orchestrator-url, --agent-name

### Tasks Completed

- [coding] Phase4 E2E: Reasonix — create hello.txt
  - Created file reasonix_ok.txt in the workspace with the text "Phase4-reasonix-done" as instructed.

### Tasks Escalated (failed_final)

- [coding] P55-4: Gateway stage invite
- [coding] P55-5: Agent stage prompt


## 2026-06-01

### Commits

- **♻️  Refactor** `081f4612` refactor(worker): cc_worker uses claude CLI subscription, removes Anthropic API dependency
  > Rewrites P3-C1 CC Worker to call `claude -p "..."` CLI (OAuth subscription)
  > instead of anthropic.Anthropic(api_key=...) (pay-per-use). No API key needed.
  > Also fixes handoff doc to remove ANTHROPIC_API_KEY instruction.
- **🐛 Fix** `d1ff24df` fix: map process.platform win32->windows for API compatibility
- **🐛 Fix** `f2e2fe04` fix: shell type error on Windows (true -> ComSpec)
- **📄 Docs** `aa39494c` docs: add OpenCode test handoff for packages/agent unit tests
  > Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>
- **✨ Feature** `2d63ba99` feat: add Reasonix headless agent mode (P2A-2 to P2A-6)
  > Implements the full Reasonix CLI --mode agent execution runtime as
  > packages/agent/ TypeScript package:
- **🐛 Fix** `79d892c9` fix: use shell=True for build commands on Windows
  > pnpm/npm on Windows are .CMD files; subprocess.run needs shell=True
  > to locate and execute them without FileNotFoundError.
- **✨ Feature** `5fedd466` feat: add /tasks/{id}/reset endpoint + strip markdown fences in executor
  > - POST /tasks/{id}/reset: force failed_retryable → queued (bypasses scanner backoff)
  > - CodingExecutor._apply(): strip ```lang ... ``` fences DeepSeek wraps output in
- **✨ Feature** `969364f5` feat: add DeepSeek CodingExecutor with resume support
- **✨ Feature** `df6e9ac8` feat: add capabilities routing, overseas workers, and orchestrator ops
- **📄 Docs** `f784fd49` docs: record model routing decision
- **📄 Docs** `79fe9892` docs: add wuyingyun worker setup handoff
- **✨ Feature** `755695c3` feat: add worker heartbeat and concurrency guard
- **✨ Feature** `ff0aa5e4` feat: add worker capability fingerprinting
- **✨ Feature** `9cc4017c` feat: add linux worker startup script
- **✨ Feature** `53fa0453` feat: add windows worker cli entrypoint
- **🔧 Chore** `c77f3511` chore: configure package discovery
- **✨ Feature** `d93ebac5` feat: add artifact metadata endpoint
- **✨ Feature** `cdab348d` feat: add task failure endpoint
- **✨ Feature** `be7dfcd5` feat: add task completion endpoint
- **✨ Feature** `6665de99` feat: add task heartbeat endpoint
- **✨ Feature** `824493dd` feat: add atomic task polling endpoint
- **✨ Feature** `cb1680f6` feat: add agent registration endpoint
- **✨ Feature** `0fc7e6bc` feat: add sql migration runner
- **✨ Feature** `f75aef3f` feat: add initial schema migration
- **🐛 Fix** `b372ce50` fix: align postgres schema review changes
- **🔧 Chore** `6554a081` chore: ignore local codewhale metadata
- **✨ Feature** `afb76f79` feat: add orchestrator api skeleton
- **✨ Feature** `51bf75d3` feat: draft mvp postgres schema
- **🔧 Chore** `91adc5e6` chore: capture initial architecture docs

### Tasks Completed

- [feature-implementation] Phase2 E2E wuying-01 final
  - Created `wuying_test.txt` in the workspace with the exact content "Phase2-E2E-OK". Verified the file exists and contains
- [coding] P1-T3: 文件上传类型和大小限制
  - Build passed. Files changed: packages/web/src/app/vault/import/ImportFileUpload.tsx, packages/web/src/app/vault/import/p
- [feature-implementation] Phase2: Add hello endpoint
  - Created orchestrator/main.py with a FastAPI application. Added the new GET /hello endpoint that returns {"message": "hel
- [coding] P1-T1: 启用 API 鉴权中间件
  - Build passed after 2 fix(es). Changed: packages/web/src/middleware.ts, package.json, package.json, src/index.ts
- [test] hk-aws-01 connectivity test
  - Worker executed acceptance check: pass
- [coding] P1-T2: 去除 RecordForm 类型选择 UI
  - Build passed. Files changed: packages/web/src/components/RecordForm.tsx
- [coding] P1-T5: 为 Vault 空状态添加引导 UI
  - Build passed. Files changed: packages/web/src/app/vault/page.tsx
- [demo] Demo: echo acceptance check
  - Worker executed acceptance check: pass
- [coding] P3 Final E2E: hub-hermes-reasonix chain
  - Created the file P3_E2E_OK.txt in the workspace root containing the text "Phase3-Complete".
- [coding] P1-T4: Vault 列表页添加搜索过滤
  - Build passed. Files changed: packages/web/src/app/vault/page.tsx
- [simple-edit] E2E: Reasonix Agent Test
  - Created the file hello.txt in the workspace with the content "hello world".

### Tasks Escalated (failed_final)

- [coding] Phase4 E2E: SCC — review reasonix task
- [coding] Create /health endpoint returning 200 OK
- [coding] Phase4 E2E: Codex — create codex_ok.txt
- [coding] Review existing orchestrator/main.py
- [coding] Review existing orchestrator/main.py


---
*Log generated by `scripts/generate_devlog.py` from live system data.*
