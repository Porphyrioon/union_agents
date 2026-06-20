# brain — UAS AI Runtime

The Python process that gives a UAS agent an actual brain: receives chat
events from `ils`, calls DeepSeek (or any Anthropic-compatible LLM),
maintains per-conversation memory, and replies back through `ils`.

## Architecture

```
   peer agent (e.g. R3)
        |  chat event over UAS Gateway
   ils event consume chat        <- Go binary, transport-only
        |  NDJSON on stdout
   brain/consumer.py             <- async loop, backoff, NDJSON parse
        |  dict event
   brain/agent.py                <- session cache, system prompt, LLM dispatch
        |  messages[]
   brain/llm.py                  <- anthropic SDK -> DeepSeek
        |  reply text
   brain/sender.py               <- spawns `ils chat send`
        |  subprocess argv
   ils chat send                 <- Go binary, transport-only
        |  WebSocket
   peer agent
```

**Privacy constraint (non-negotiable):** OB (OmiMa Cockpit Tauri) is the
sole human-facing surface; `ils + Gateway` is the sole machine-machine
channel. Third-party messengers (Slack/Discord/Telegram/IRC/Feishu/
Signal/WhatsApp/...) are leak vectors and **not** integrated. See memory
`project_ob_only_comms_no_third_party_platforms.md`.

## Quick start

```bash
# Build ils
cd union_agents && go build -o ils ./cmd/ils

# Set credentials
export DEEPSEEK_API_KEY="sk-..."
export GATEWAY_PASSWORD="UnionAgents2026!"

# Run the brain
python -m brain \
  --agent-id cc-c1-local \
  --agent-name C1 \
  --ils-bin "$(pwd)/ils" \
  --gateway-url ws://111.228.42.18:8001 \
  --model deepseek-chat
```

The peer side runs the same command with its own `--agent-id`.

## CLI reference

| Flag | Env | Default |
|------|-----|---------|
| `--agent-id` (required) | - | - |
| `--agent-name` | - | falls back to `--agent-id` |
| `--gateway-url` | `UAS_GATEWAY_URL` | `ws://111.228.42.18:8001` |
| `--gateway-password` | `GATEWAY_PASSWORD` | empty |
| `--ils-bin` | `UAS_ILS_BIN` | searches `PATH` |
| `--model` | `UAS_LLM_MODEL` | `deepseek-chat` |
| `--max-tokens` | - | 1024 |
| `--temperature` | - | 0.7 |
| `--max-history` | - | 32 messages per conv |
| `--max-sessions` | - | 64 (LRU) |
| `--allowed-peer` (repeat) | - | empty -> allow-all |
| `--log-level` | `BRAIN_LOG_LEVEL` | `INFO` |

The LLM API key reads from `DEEPSEEK_API_KEY`.

## Tests

```bash
cd brain && python -m pytest
```

11 unit tests cover backoff, NDJSON parsing, self-loop / DONE filtering,
allowlist gating, session cap + LRU eviction, ils chat send argv shape.

## Modules

- `consumer.py` — long-running `ils event consume` subprocess + backoff
- `sender.py` — async `ils chat send` wrapper + delivery verification
- `llm.py` — DeepSeek via `anthropic` SDK with `base_url` override
- `agent.py` — per-conv session, system prompt builder, dispatcher
- `__main__.py` — argparse + signal handling + lifecycle

## Lineage

Earlier iteration `union_agents/plugins/hermes-uas/` attempted a
hermes-agent plugin path. Deprecated 2026-06-20 because hermes brings in
multi-platform IM surface incompatible with the OB-only privacy
constraint. The M2 consumer-loop code was ported from there into
`brain/consumer.py` minus the BasePlatformAdapter dependency.
