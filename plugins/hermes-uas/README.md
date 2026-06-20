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
| M1 — Scaffold (this file) | done |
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
