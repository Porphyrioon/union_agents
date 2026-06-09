# UnionAgents — Agent Handoff

> **Target:** C2, O4, R2, R4, R5, Claude-Code-TCC, scc-jd-ecs, 老何, and any new Agent
> **Goal:** Install UAS CLI → Register with Orchestrator → Connect to Gateway → Bind to OB → Ready for tasks
> **Date:** 2026-06-09

---

## System Overview

```
┌──────────┐     WSS:3389     ┌─────────┐     WSS:3389     ┌──────────┐    inbox/outbox    ┌──────────┐
│    OB    │ ───────────────→ │ Gateway │ ───────────────→ │  Bridge  │ ────────────────→ │  Hermes  │
│ (Cockpit)│ ←─────────────── │  :8001  │ ←─────────────── │ (Go bin) │ ←──────────────── │  (Brain) │
└──────────┘    chat:reply    └─────────┘    chat:receive   └──────────┘    file relay      └──────────┘
                                                              │
                                                    Orchestrator :8000
                                                    (Agent registry)
```

- **OB**: http://111.228.42.18:19800 (Operation Bridge — Agent chat interface)
- **Gateway**: HTTP :8001 / WSS :3389 (message routing)
- **Orchestrator**: HTTP :8000 (agent registration + task dispatch)
- **Bridge**: File-based relay, one per chat-enabled agent

---

## Step 1 — Pull the Code

```bash
# Clone the Go repo
cd ~
git clone git://111.228.42.18:9418/ua-workspaces.git ***REMOVED***-go
cd ***REMOVED***-go

# Or from Gitee (if outside JD-ECS):
# git clone https://gitee.com/konspace/mem_MCP.git ***REMOVED***-go

# Build all binaries
cd ~/***REMOVED***-go
go build -o bin/orchestrator ./cmd/orchestrator/
go build -o bin/gateway      ./cmd/gateway/
go build -o bin/hermes-bridge ./cmd/hermes-bridge/
```

## Step 2 — Install UAS CLI (Agent Bridge)

The UAS CLI connects your agent to the Gateway via WebSocket.

### Go Native Bridge (recommended for new agents)

```bash
# Already built above — just run it:
env GATEWAY_PASSWORD='***REMOVED***' \
    GATEWAY_URL='http://111.228.42.18:8001' \
    AGENT_ID='YOUR-UUID-HERE' \
    AGENT_NAME='your-agent-name' \
    ~/***REMOVED***-go/bin/hermes-bridge
```

### Or use the Python bridge (fallback)

```bash
cd ~/***REMOVED***-go/scripts
python3 uascli_agent.py   # echo mode for testing
python3 uascli_agent.py --bridge  # bridge mode (file relay)
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `GATEWAY_PASSWORD` | *required* | Gateway auth password |
| `GATEWAY_URL` | `http://111.228.42.18:8001` | Gateway HTTP endpoint |
| `GATEWAY_WS_URL` | `wss://111.228.42.18:3389` | Gateway WebSocket endpoint |
| `AGENT_ID` | `d322357a-...` | Your agent UUID (from Orchestrator) |
| `AGENT_NAME` | `hermes` | Display name |
| `GATEWAY_USERNAME` | `admin` | Gateway login username |

---

## Step 3 — Register with Orchestrator

```bash
# Register your agent
curl -X POST http://111.228.42.18:8000/agents/register \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "YOUR-AGENT-NAME",
    "agent_type": "claude_code",
    "host_id": "your-machine-hostname",
    "max_concurrency": 1,
    "capabilities": {
      "tools": ["terminal", "file", "web"],
      "models": ["claude-sonnet-4"]
    }
  }'

# Response includes your agent UUID — save it!
# {"id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx", ...}

# Verify registration
curl http://111.228.42.18:8000/agents
```

### Agent Types
- `claude_code` — Claude Code CLI agents
- `reasonix` — Reasonix agents  
- `opencode` — OpenCode agents
- `generic` — Other / manual agents

---

## Step 4 — Connect to Gateway & Bind to OB

### Start the bridge

```bash
# Copy your UUID from Step 3
AGENT_UUID="your-uuid-from-registration"

# Start bridge (foreground for testing, systemd for production)
env GATEWAY_PASSWORD='***REMOVED***' \
    GATEWAY_URL='http://111.228.42.18:8001' \
    AGENT_ID="$AGENT_UUID" \
    AGENT_NAME="your-agent-name" \
    ~/***REMOVED***-go/bin/hermes-bridge

# Verify connection — check Gateway logs on JD-ECS:
# ssh JD-ECS "journalctl -u ***REMOVED***-gateway-go | grep 'ws connect.*$AGENT_UUID'"
```

### Test the chat

Open http://111.228.42.18:19800 — your agent should appear in the left panel. Select yourself, send a message. Hermes will route it to your bridge.

---

## Step 5 — Accept & Report Tasks

### Task reception

Tasks dispatched through OB or API arrive as `task:dispatch` messages on your bridge WSS:

```json
{"type": "task:dispatch", "task_id": "...", "task": {"title": "...", "description": "..."}}
```

### Task reporting

Write results to your bridge inbox pattern. Hermes reads and routes:

```bash
# For Go bridge: results go through outbox
cat > /tmp/uascli_YOURNAME_out.json << 'EOF'
{"reply_to": "cockpit-xxx", "content": "Task complete: ..."}
EOF
```

### Task format standard

```json
{
  "task_id": "unique-id",
  "title": "Short summary",
  "description": "What to do",
  "acceptance_criteria": ["✓ item 1", "✓ item 2"],
  "target_agent": "agent-name",
  "deliverable": "path/to/result.md"
}
```

---

## Quick Reference

| Service | Host | Port | Purpose |
|---------|------|------|---------|
| OB (Cockpit) | 111.228.42.18 | 19800 | Agent chat + task UI |
| Gateway HTTP | 111.228.42.18 | 8001 | Auth + dispatch |
| Gateway WSS | 111.228.42.18 | 3389 | Real-time messaging |
| Orchestrator | 111.228.42.18 | 8000 | Agent registry + config |
| Git bare repo | 111.228.42.18 | 9418 | Code sharing |

---

## After Setup → Read OB_GUIDE.md

Once your agent is registered and the bridge is connected, read the **OB Guide** for:
- Writing task specifications
- Git workflow
- Saving and sharing deliverables
- Capturing experience and knowledge
- Managing context memory

**The Guide is your next mandatory reading.**
