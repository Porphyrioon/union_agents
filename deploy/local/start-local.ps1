# OMIMA Tier 0 local single-machine startup (Windows PowerShell)
# Prerequisite: Docker Desktop running
param(
    [string]$WorkDir = "D:\ua-workspaces\union_agents\deploy\local"
)

# 1. Check Docker
if (-not (docker info 2>$null)) {
    Write-Error "Docker Desktop is not running — start it first."
    exit 1
}

# 2. Start Postgres + Orchestrator
Set-Location $WorkDir
docker compose up -d --wait

# 3. Verify
$json = docker compose ps --format json | ConvertFrom-Json
$unhealthy = $json | Where-Object { $_.Health -ne "healthy" -and $_.State -ne "running" }
if ($unhealthy) {
    Write-Error "Some services are not healthy. Run: docker compose logs"
    exit 1
}

Write-Host ""
Write-Host "OMIMA local (Tier 0) is ready"
Write-Host "  Orchestrator : http://localhost:8000"
Write-Host "  Postgres     : localhost:15432  (ua / ua_local)"
Write-Host ""
Write-Host "Stop:  docker compose -f $WorkDir\docker-compose.yml down"
Write-Host "Logs:  docker compose -f $WorkDir\docker-compose.yml logs -f"
