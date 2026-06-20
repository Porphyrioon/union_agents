"""UAS Brain — the AI runtime sitting between ils transport and DeepSeek.

Each UAS base runs one brain process per agent:

    python -m brain --agent-id cc-c1-local --gateway-url ws://...

The brain:
  - spawns `ils event consume chat ...` to receive peer messages
  - holds per-conv_id session memory + system prompt + DeepSeek client
  - replies via `ils chat send ...`

OB (OmiMa Cockpit) is the only human-facing UI; ils + Gateway is the only
machine-machine channel. We never bring in third-party messenger platforms
— that constraint is non-negotiable, see memory
project-ob-only-comms-no-third-party-platforms.
"""

__version__ = "0.1.0"
