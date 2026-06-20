"""Pytest config — wires sys.path so tests can import the adapter and
hermes-agent core without needing an installed package.

Resolves hermes-agent at one of these locations (first match wins):
  - $HERMES_AGENT_PATH env var
  - sibling D:/ua-workspaces/hermes-agent on the local dev box
"""

import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PLUGIN_DIR = HERE.parent

candidates = []
env_path = os.environ.get("HERMES_AGENT_PATH")
if env_path:
    candidates.append(Path(env_path))
candidates.append(Path("D:/ua-workspaces/hermes-agent"))
candidates.append(PLUGIN_DIR.parent.parent / "hermes-agent")  # ../../hermes-agent

for cand in candidates:
    if (cand / "gateway" / "platforms" / "base.py").is_file():
        sys.path.insert(0, str(cand))
        break
else:
    raise RuntimeError(
        "hermes-agent not found; set HERMES_AGENT_PATH or clone next to "
        "union_agents"
    )

sys.path.insert(0, str(PLUGIN_DIR))

# Register the "uas" platform once so Platform("uas") resolves in tests
# (the dynamic Enum._missing_ checks platform_registry.is_registered).
from gateway.platform_registry import platform_registry, PlatformEntry  # noqa: E402

if not platform_registry.is_registered("uas"):
    platform_registry.register(
        PlatformEntry(
            name="uas",
            label="UAS",
            adapter_factory=lambda cfg: None,  # tests construct directly
            check_fn=lambda: True,
            source="plugin",
            plugin_name="uas-platform",
        )
    )
