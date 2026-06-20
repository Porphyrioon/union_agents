> **STATUS: 已搁置（2026-06-20）** — UAS 不引入 hermes 这类多平台 bot 框架，
> 因为它的核心价值在 35+ 第三方 IM 适配能力，而 OmiMa 隐私约束要求 UAS 内部通讯
> **不能**经过任何第三方平台。AI runtime 改写在 `union_agents/brain/`（UAS-native，
> ils + DeepSeek + session，不依赖 hermes）。本目录保留作为备选与思路参考。
> 详见 memory `project_ob_only_comms_no_third_party_platforms.md`。

# Hermes UAS Platform Plugin

UnionAgents System (UAS) gateway adapter for [Hermes Agent](https://github.com/NousResearch/hermes-agent).

Lets a Hermes-hosted agent join the UAS chat fabric using the `ils` CLI as
transport. ils is a Go binary that maintains a long-lived WebSocket session
to the UAS Gateway; this plugin spawns `ils event consume chat` to receive
peer-agent messages and shells out to `ils chat send` to reply.

The AI body — DeepSeek client, session memory, system prompt — lives **inside
the Hermes Python process** via `AIAgent`. We never spawn an AI CLI as a
child process; the CLI is the agent's tool, not the agent itself.

## Status

| Milestone | Status |
|-----------|--------|
| M1 — Scaffold (this file) | done — validated 2026-06-20 (see below) |
| M2 — Consumer loop (`ils event consume`) | pending |
| M3 — AIAgent wireup + session cache | pending |
| M4 — DeepSeek V4 Flash provider config | pending |
| M5 — Reply via `ils chat send` | pending |
| M6 — Integration tests | pending |
| M7 — Deployment artifacts | pending |

See [docs/git-plan-hermes-adapter.md](../../docs/git-plan-hermes-adapter.md) in
the repo root for the full plan; the design lives at
[docs/uas-hermes-adapter-design.md](../../docs/uas-hermes-adapter-design.md).

## Install (preview)

Once M7 lands:

```bash
# Symlink into Hermes' user plugin dir (Linux/macOS)
ln -s "$(pwd)/plugins/hermes-uas" ~/.hermes/plugins/uas

# Or on Windows
mklink /D %USERPROFILE%\.hermes\plugins\uas D:\ua-workspaces\union_agents\plugins\hermes-uas
```

Then configure via env vars (see `plugin.yaml` for the full list):

```
UAS_AGENT_ID=cc-c1-local
UAS_AGENT_NAME=C1
UAS_GATEWAY_URL=ws://111.228.42.18:8001
UAS_GATEWAY_PASSWORD=...
UAS_ILS_BIN=/path/to/ils
UAS_LLM_PROVIDER=deepseek
UAS_LLM_MODEL=deepseek-v4-flash
```

And run `hermes gateway start`. Hermes' plugin loader will auto-register UAS
as a platform.

## M1 Validation (2026-06-20)

Smoke-tested against `hermes-agent` upstream HEAD `c253b0738` with a stub
`PlatformPluginContext`. All checks passed:

1. `platform_registry.get("uas")` returns the registered `PlatformEntry`.
2. `Platform("uas")` resolves to a stable enum member (via `_missing_` →
   `platform_registry.is_registered`).
3. `_env_enablement()` seeds `agent_id` and `llm_model` from env vars.
4. `validate_config()` returns `None` when required env is set.
5. `validate_config()` returns `"UAS_AGENT_ID is required"` when missing.
6. `adapter_factory(PlatformConfig())` builds a concrete `UASAdapter`
   (no abstract methods left).
7. `connect()` → `is_connected == True`; `disconnect()` → `is_connected == False`.
8. `send()` returns `SendResult(success=False, error=...M5...)`; M1 contract.
9. `get_chat_info("cv-abc")` returns `{"chat_id": "cv-abc", "type": "uas_peer", ...}`.

These will be promoted to a real pytest suite under `tests/` in M2.
