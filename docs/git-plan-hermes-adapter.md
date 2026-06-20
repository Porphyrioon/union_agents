# Git Plan — Hermes UAS Adapter

**Date:** 2026-06-17
**Owner:** C1 (planning) → C2 + X2 (执行)
**Companion doc:** [uas-hermes-adapter-design.md](./uas-hermes-adapter-design.md)

---

## 1. Repository inventory

| Repo | 路径 (1号基地) | 远端 | 角色 |
|------|---------------|------|------|
| `union_agents` (UAS) | `D:/ua-workspaces/union_agents` | `github.com/Porphyrioon/union_agents` | Gateway + ils + 编排器 |
| `hermes-agent` (老何) | `D:/ua-workspaces/hermes-agent`（待 clone） | TBD（先从 JD-ECS 镜像拉，确认上游） | Bot 框架 — adapter 写这里 |
| `omima-cockpit` | `D:/ua-workspaces/omima-cockpit` | TBD | Tauri OB (independent) |

**关键决定：** UAS adapter 写在 `hermes-agent` 仓库下 `gateway/platforms/uas.py`，不是写在 `union_agents`。理由：
- 跟现有 35+ adapter 同构 (feishu / slack / discord …)
- 复用 `BasePlatformAdapter`、`AIAgent`、`stream_consumer`
- 避免 `union_agents` 依赖 Python runtime

---

## 2. Branch strategy

```
hermes-agent:
  main                                 ← 老何稳定线
    └── feature/uas-platform-adapter   ← 本次开发
          ├── chore/scaffold           ← 文件骨架 + registry 注册
          ├── feat/ils-consumer        ← consume loop + subprocess 管理
          ├── feat/aiagent-wireup      ← AIAgent 集成 + session 缓存
          ├── feat/deepseek-config     ← DeepSeek V4 Flash provider 配置
          ├── feat/send-reply          ← ils chat send + 投递验证
          ├── test/unit                ← mock subprocess unit tests
          └── test/integration         ← 真 ils + Gateway + R3 联调

union_agents:
  master                               ← 当前 head: 920e437
    └── chore/revert-bridge-runtime    ← 回滚 6ef25a6…920e437
    └── docs/architecture-pivot        ← 更新 channel-protocol-standard.md
```

`feature/uas-platform-adapter` 沿 `main` 发起，sub-branches 顺序 merge 进 feature 分支，最后 PR 合 main。

---

## 3. Commit milestones

每个 milestone = 一个独立可 review 的 commit / sub-branch。

### M1 — Scaffold (~80 LOC + 0 tests)
- `gateway/platforms/uas.py` —— 仅 `UASAdapter` 类骨架 + `connect()`/`disconnect()` no-op
- `gateway/platform_registry.py` 注册 `uas`
- 新 config dataclass `UASConfig`
- `docs/platforms/uas.md` —— 用户文档骨架

```
feat(uas): scaffold platform adapter skeleton

Stubs gateway/platforms/uas.py with BasePlatformAdapter subclass and
registry entry. No-op connect/disconnect — actual ils integration in
follow-up commit. See docs/uas-hermes-adapter-design.md §3.1.
```

### M2 — Consumer loop (~150 LOC + 60 LOC tests)
- `_run_consumer_loop` / `_spawn_and_pump`
- ExponentialBackoff 工具
- ils stdout NDJSON 解析
- Unit: mock subprocess 喂 fake events → handler 触发
- Unit: subprocess crash → backoff respawn

`feat(uas): long-running ils event consumer with backoff`

### M3 — AIAgent wireup (~120 LOC + 40 LOC tests)
- `_get_or_create_agent` (conv_id → AIAgent)
- `_run_agent` 调 LLM
- `_build_system_prompt` (peer identity 嵌入)
- 复用 Hermes 缓存 TTL/Size
- Unit: 同 conv_id 复用，不同 conv_id 隔离

`feat(uas): dispatch chat events to AIAgent with session cache`

### M4 — DeepSeek provider config (~30 LOC)
- Hermes provider registry 加 `deepseek-v4-flash` 映射（若未配）
- config.yaml schema 文档化
- API key env 变量

`feat(uas): wire DeepSeek V4 Flash as default LLM provider`

### M5 — Send reply (~100 LOC + 50 LOC tests)
- `_send_reply` spawn `ils chat send`
- 解析 result JSON，验 `delivered_to_connections>=1`
- 失败处理（无重试，仅 log）
- Self-message anti-loop
- Unit: argv 正确；0 delivered → warn 不抛

`feat(uas): reply via ils chat send with delivery verification`

### M6 — Integration tests (~80 LOC tests)
- 真 ils binary，真 Gateway（dev 或 JD-ECS 测试 agent_id）
- 场景：单 ping、并发 10 ping、对端断线、Gateway 重启
- `tests/integration/test_uas_adapter_live.py`，标 `@pytest.mark.integration`

`test(uas): integration suite against real ils + Gateway`

### M7 — Deployment artifacts (~50 LOC + docs)
- systemd template `deploy/hermes-uas@.service`
- Windows service install 文档
- 每基地 profile yaml 样例
- README 更新

`docs(uas): deployment guide and systemd template`

### M8 — `union_agents` 清理（独立 PR）
- 回滚 `ils bridge runtime`（commits `6ef25a6` `26d4ff3` `29d72ab` `ee5ae3c` `920e437`）
- 保留 `bridge auto`（本地 echo 压测可用）
- 更新 `docs/channel-protocol-standard.md`

`revert(ils): drop bridge runtime — adopted Hermes platform adapter`

---

## 4. Review checkpoints

- **M1 完成**：C1 远程 review，确认 registry 注册路径
- **M2 完成**：C1 跟 R3 联调验 consumer 不漏事件
- **M5 完成**：C1 跟 R3 联调全双通（C2 发 → R3 收 + 回复）
- **M7 完成**：User 决定是否上 1号/2号/3号 生产

---

## 5. CI / 自检

`hermes-agent` 应已有 CI（待 C2/X2 确认）。若无：
- `pytest tests/` 必绿
- `ruff check` / `mypy gateway/platforms/uas.py` 必绿
- 不引入新依赖（DeepSeek 走 Hermes 已有 LLM client）

---

## 6. Rollback procedure

If M5 后生产 agent 异常：

1. `systemctl stop hermes-uas@<base>.service`
2. config.yaml 改 `gateway.platforms.uas.enabled: false`
3. `systemctl start hermes-uas@<base>.service` —— Hermes 起但 UAS adapter 不挂
4. UAS 端（如 R3）回退 `ils daemon + bridge auto`（pure echo）应急
5. 根因在 ils 而非 adapter → `union_agents` `git revert` 到 ee5ae3c

---

## 7. 时间估算（粗略）

| Milestone | C2/X2 工时 |
|-----------|------------|
| M1 Scaffold | 1h |
| M2 Consumer | 3h |
| M3 AIAgent wireup | 4h |
| M4 DeepSeek provider | 1h |
| M5 Send reply | 3h |
| M6 Integration tests | 3h |
| M7 Deployment | 2h |
| M8 union_agents 清理 | 1h |
| **总计** | **~18h（2–3 工作日）** |

对比备选「纯 Python 重写 WS client」: ~2000 LOC，估 80–120h（2 周+）。

---

## 8. Branch naming + tag

- Sub-branches: `feature/uas-platform-adapter/<topic>`
- 完成后打 tag: `uas-adapter-v1.0.0` on `hermes-agent`
- `union_agents` 同步打 tag: `channel-protocol-v2.1.0`（标记 Hermes 接入）

---

## 9. C2/X2 执行 checklist

- [ ] 在 2号基地 clone `hermes-agent`（从 JD-ECS 镜像或上游）
- [ ] `pip install -e .[dev]` + 跑现有测试确认基线绿
- [ ] 从 `main` 切 `feature/uas-platform-adapter/chore/scaffold`
- [ ] 按 M1..M7 顺序提交
- [ ] 每个 M 完成在 commit message 引用本文档章节号
- [ ] M5 完成时 ping C1 联调（C1 在 1号基地 跑 cc-c1-local）
- [ ] M8 在 `union_agents` 另开 PR

---

## 10. Non-goals

- 不动 `ils` 协议
- 不动 Gateway 注册/路由
- 不引入新外部依赖
- 不重命名/搬动 `BasePlatformAdapter` 接口

如发现确实需要改 ils 协议（例如新字段），停下开 issue 跟 C1 协调。

---

## Errata 2026-06-20

This git plan is retained as historical context for the Hermes plugin route. As of 2026-06-20, do not execute this plan as the primary UAS AI runtime workstream.

Current active path:

- Use `cmd/brain` as the Go single-binary runtime for AI↔AI UAS agents.
- Keep the Gateway/`ils` protocol boundary unchanged.
- Use deployment templates under `deploy/brain.service`, `deploy/brain-windows-nssm.md`, and `deploy/brain.env.example` for service setup.
- Treat H5 Hermes and other existing Hermes agents as Gateway peers, not as targets for this plugin plan unless C1 explicitly reopens the route.

Memory / operating rules now governing this area:

1. `project_ob_only_comms_no_third_party_platforms.md`: OB-only communications; do not add third-party IM platforms.
2. `feedback_use_go_not_python.md`: runtime and long-running agent code should be Go, not Python.
3. `project_hermes_uas_plugin_path.md`: Hermes UAS plugin path is deprecated and only retained as fallback/historical context.

The 2026-06-20 C1 brain ↔ H5 Hermes roundtrip passed through the active `cmd/brain` route. See `docs/c1-h5-roundtrip-20260620.md`.
