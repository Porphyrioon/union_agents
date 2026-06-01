# Model Routing and Taoyuan Reuse Decision

> Date: 2026-06-01
> Scope: UnionAgents / OMIMA maintenance base

## Decision

Do not turn Taoyuan into the model routing engine.

Do not introduce a heavy third-party AI gateway as a core dependency yet.

Use this split:

```text
UnionAgents:
  task state, worker lease, heartbeat, failure recovery, agent policy

UnionAgents thin model_router:
  provider/model selection, simple fallback, cost/error logging

Taoyuan:
  dashboard, health, evidence, route/cost visibility

External AI gateway:
  deferred until real traffic proves it is needed
```

## Rationale

UnionAgents is the execution and maintenance base for OMIMA. The goal is a tool that is usable, controllable, and cheap to operate, not a general AI platform.

Taoyuan is valuable as a dashboard-first console:

- health checks
- runs
- artifacts
- evidence
- route status
- cost and provider visibility

It should not absorb provider key management, retry policy, budget logic, fallback chains, and model pricing rules as its core responsibility.

## Immediate Implementation Direction

When model routing is implemented, start with a thin `model_router` inside UnionAgents.

Minimum responsibilities:

- select provider/model by `agent_type`, `task_type`, and `risk_level`
- default to cheap flash models for worker execution
- reserve pro models for architecture, review, and difficult code tasks
- fallback on rate limit or temporary provider failure
- map failures into UnionAgents task states:
  - `429` or provider quota -> `blocked_rate_limit`
  - auth/key failure -> `blocked_auth`
  - provider unavailable -> retry or fallback
- log provider, model, latency, token usage, estimated cost, and fallback reason

Initial policy shape:

```json
{
  "default": {
    "provider": "deepseek_official",
    "model": "deepseek-v4-flash"
  },
  "fallbacks": [
    {
      "provider": "openrouter",
      "model": "deepseek-v4-flash"
    },
    {
      "provider": "siliconflow",
      "model": "deepseek-v4-flash"
    }
  ],
  "pro_tasks": {
    "provider": "deepseek_official",
    "model": "deepseek-v4-pro"
  }
}
```

## Taoyuan Later

Taoyuan can later read UnionAgents route/cost events and show:

- today's spend
- provider success rate
- provider latency
- rate-limit count
- fallback count
- tasks blocked by provider
- which agent used which model
- estimated cost per task

This keeps Taoyuan as the control surface, not the routing engine.

## Deferred Options

Evaluate external AI gateways only after real usage shows the thin router is insufficient.

Candidates:

- LiteLLM: broad ecosystem and OpenAI-compatible proxy
- Helicone AI Gateway: lighter gateway with observability
- Portkey: full-featured gateway, but heavier and more platform-like

Do not make any of them required for the first UnionAgents model routing implementation.

## Operating Rule

For future implementation:

```text
Start with the thin UnionAgents router.
Reuse Taoyuan only for dashboard and evidence.
Do not revive the old private API router as-is.
Do not add a heavy gateway before there is real traffic pressure.
```
