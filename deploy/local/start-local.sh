#!/usr/bin/env bash
# OMIMA Tier 0 local single-machine startup (Linux / macOS)
# Prerequisite: Docker running
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# 1. Check Docker
if ! docker info > /dev/null 2>&1; then
  echo "ERROR: Docker is not running — start it first."
  exit 1
fi

# 2. Start Postgres + Orchestrator
cd "$SCRIPT_DIR"
docker compose up -d --wait

# 3. Verify
echo ""
echo "OMIMA local (Tier 0) is ready"
echo "  Orchestrator : http://localhost:8000"
echo "  Postgres     : localhost:15432  (ua / ua_local)"
echo ""
echo "Stop:  docker compose -f $SCRIPT_DIR/docker-compose.yml down"
echo "Logs:  docker compose -f $SCRIPT_DIR/docker-compose.yml logs -f"
