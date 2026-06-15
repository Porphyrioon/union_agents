# UnionAgents Communication Hardening Spec

Date: 2026-06-15
Status: implementation spec

## Goal

Bring the ILS CLI + OB + Gateway communication path close to Lark Bot reliability for the current plain-text 1:1 chat use case, without expanding into rich cards, group chat, or a heavy gateway product.

Success means:

- OB can send a message to one online Agent and display the reply.
- `ils ws` can register, connect, receive `chat` events, ACK them, and send replies.
- Disconnected Agents are not shown as live forever.
- Reconnect/replay can recover buffered chat events.
- Cross-region HTTP calls use configurable timeouts instead of fixed short defaults.

## Active Agent Boundary

O4 and SCC are removed from forward plans and validation targets.

Server-side capacity rule: one server/ECS/cloud-host runs one active Agent.

| Base | Active Agent | Runtime | Notes |
| --- | --- | --- | --- |
| 3-wuying-01 | R3 | reasonix | Keep one Agent only. |
| 4-wuying-02 | R4 | reasonix | O4 is uninstalled and excluded. |
| 5-aws-hk | R5 | reasonix | Cross-region timeout must be configurable. |
| jd-ecs | He | hermes | SCC is uninstalled and excluded. |

Local Windows development seats such as C1/X1/C2/X2 are control/dev seats, not ECS production capacity.

## Main Protocol

The only forward communication mainline is:

```text
OB -> Gateway /api/gateway/chat -> Gateway WS route -> ils ws / Agent runtime
Agent runtime -> Gateway /api/gateway/chat -> OB WS
```

`daemon`, `bridge`, and `event consume` remain legacy/debug paths. They must not be used as the new multi-Agent production shape.

## P0 Identity and Agent Type

`agent_type` is not a hard-coded product whitelist. It is a runtime label supplied by the Agent and must pass only a small format check.

Rules:

- Required.
- Lowercase letters, digits, `_`, and `-`.
- 1 to 64 characters.
- Examples: `reasonix`, `hermes`, `codex`, `claude_code`, `custom-worker`.

Gateway registration accepts `agent_type` and returns it in the identity response.

## P1 Chat Delivery

`POST /api/gateway/chat` accepts:

- `from`
- `from_agent_id`
- `target_agent_id`
- `text`
- `conv_id`

When `target_agent_id` is set, Gateway routes to that Agent's app identity or legacy Agent connection. When it is empty, Gateway broadcasts the Agent reply to OB clients.

The response must include:

- `status`
- `event_id`
- `conversation_id`
- `target_connected`
- `connection_count`
- `delivered_to_connections`
- `failed_writes`
- `ack_required`
- `route`

## P2 Timeout Policy

ILS HTTP calls use:

- `ILS_HTTP_TIMEOUT_SECONDS`, default `30`.
- `ILS_SHORT_HTTP_TIMEOUT_SECONDS`, default `10`.

Cross-region paths such as R5 to JD-ECS should raise `ILS_HTTP_TIMEOUT_SECONDS` instead of recompiling.

## P3 ACK and Replay

Gateway stores recent chat events in memory for replay.

Rules:

- Live delivery records `delivered`.
- `event:ack` records `acked`.
- `event:nack` records `nacked`.
- Pending is `delivered - acked - nacked`, never below zero.
- `GET /events/replay?event_key=chat&since_event_id=<id>` returns buffered events after that id.
- Replay counts as a delivery attempt and must be ACKed by the consumer.

This is minimum in-memory reliability. Durable replay is out of scope for this slice.

## P4 Zombie Connection Cleanup

Gateway must track:

- `connected_at`
- `ready_at`
- `last_seen_at`
- `kind`
- `agent_id`
- `app_id`

Gateway must close and remove connections whose `last_seen_at` is older than `GATEWAY_CONNECTION_STALE_SECONDS` seconds. Default: `180`.

Pong frames update `last_seen_at`, so idle but healthy WS clients stay online.

## Validation Targets

Required before delivery:

- `go test ./...`
- `go build ./cmd/gateway`
- `go build ./cmd/ils`
- Static self-review of O4/SCC forward references in active config/tests.

Live server validation, when credentials/network are available:

```bash
ils doctor --gateway-url ws://<gateway>:8001
ils ws --agent-id R4 --agent-name R4 --agent-type reasonix
ils chat send --target-agent-id R4 --text "ping"
curl http://<gateway>:8001/events/status
```

