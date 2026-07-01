#!/bin/bash
# One-shot OMIMA memory-system bootstrap for a Linux agent base
# (H6 / wuying01-R3 / wuying02-R4 / any future base).
#
# Idempotent: safe to re-run. Installs/updates the ils binary from H5,
# compiles the shared context file, and injects it into every supported
# tool config found in the target directory. After this runs once, the
# agent is self-sufficient — no need to ask C1 for a manual setup pass.
#
# Usage (run ON the target box):
#   ORCHESTRATOR_URL=http://111.228.42.18:8000 ./omima-memory-bootstrap.sh
#
# Usage (run FROM a machine with SSH trust to the target, one-liner):
#   ssh root@<target-host> 'bash -s' < deploy/scripts/omima-memory-bootstrap.sh
#
# IMPORTANT when piping over ssh like above: the remote shell's cwd is
# $HOME, not wherever this agent's CLAUDE.md/AGENTS.md/REASONIX.md
# actually live. Pass OMIMA_WORK_DIR explicitly in that case:
#   ssh root@<target-host> \
#     'OMIMA_WORK_DIR=/root/UnionAgents bash -s' < deploy/scripts/omima-memory-bootstrap.sh
# If OMIMA_WORK_DIR is unset, the script probes a few common repo
# locations and FAILS LOUDLY if none of them contain a config file —
# it will not silently skip the inject step the way a wrong cwd would.

set -euo pipefail

ORCHESTRATOR_URL="${ORCHESTRATOR_URL:-http://111.228.42.18:8000}"
ILS_SOURCE_HOST="${ILS_SOURCE_HOST:-root@111.228.42.18}"
ILS_SOURCE_PATH="${ILS_SOURCE_PATH:-/usr/local/bin/ils}"
ILS_MIN_VERSION="${ILS_MIN_VERSION:-3.1.0}"
MEMORY_TOOL="${MEMORY_TOOL:-all}"

resolve_work_dir() {
  if [ -n "${OMIMA_WORK_DIR:-}" ]; then
    echo "$OMIMA_WORK_DIR"
    return
  fi
  local candidates=("$(pwd)" "/root/UnionAgents" "/root/union_agents" "$HOME/UnionAgents" "$HOME/union_agents")
  for c in "${candidates[@]}"; do
    if [ -f "$c/CLAUDE.md" ] || [ -f "$c/AGENTS.md" ] || [ -f "$c/REASONIX.md" ]; then
      echo "$c"
      return
    fi
  done
  echo ""
}

WORK_DIR="$(resolve_work_dir)"
if [ -z "$WORK_DIR" ]; then
  echo "ERROR: could not find CLAUDE.md/AGENTS.md/REASONIX.md in any of the usual" >&2
  echo "locations (cwd, /root/UnionAgents, /root/union_agents, \$HOME/UnionAgents," >&2
  echo "\$HOME/union_agents). Re-run with OMIMA_WORK_DIR=/actual/path set explicitly." >&2
  exit 1
fi

echo "=== 1. Check ils binary ==="
need_install=0
if ! command -v ils >/dev/null 2>&1; then
  echo "ils not found, will fetch from ${ILS_SOURCE_HOST}"
  need_install=1
else
  current_version="$(ils version 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -1 || echo 0.0.0)"
  if [ "$(printf '%s\n' "$ILS_MIN_VERSION" "$current_version" | sort -V | head -1)" != "$ILS_MIN_VERSION" ]; then
    echo "ils ${current_version} < required ${ILS_MIN_VERSION}, will update"
    need_install=1
  else
    echo "ils ${current_version} already satisfies >= ${ILS_MIN_VERSION}, skipping fetch"
  fi
fi

if [ "$need_install" = "1" ]; then
  scp "${ILS_SOURCE_HOST}:${ILS_SOURCE_PATH}" /usr/local/bin/ils
  chmod +x /usr/local/bin/ils
  echo "installed: $(ils version)"
fi

echo "=== 2. Compile shared context ==="
mkdir -p ~/.omima
ORCHESTRATOR_URL="$ORCHESTRATOR_URL" ils memory compile --output ~/.omima/shared-ctx.md

echo "=== 3. Inject into tool configs under ${WORK_DIR} ==="
cd "$WORK_DIR"
ORCHESTRATOR_URL="$ORCHESTRATOR_URL" ils memory inject --tool "$MEMORY_TOOL"

echo "=== Done. This base is now self-sufficient for day-to-day memory read/write. ==="
echo "Daily use:"
echo "  ils memory write  --url $ORCHESTRATOR_URL --title '...' --content '...' --tags 'milestone,deploy'"
echo "  ils memory query  --url $ORCHESTRATOR_URL --tag milestone"
echo "  ils memory search --url $ORCHESTRATOR_URL --q '...'"
echo "Cross-base sync (only if this box runs its own Orchestrator) needs BASE_ID / PEER_ORCHESTRATORS /"
echo "MEMORY_SYNC_AUTH_SECRET set separately — those are not part of this bootstrap."
