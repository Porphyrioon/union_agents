# Launch ILS daemon — reads credentials from .env, agent identity from args
# Usage: .\launch_daemon.ps1 -AgentId <uuid> -AgentName <name> -AgentType <type>
param(
    [string]$AgentId   = "",
    [string]$AgentName = "",
    [string]$AgentType = "claude_code"
)

$dir = $PSScriptRoot

# Load .env
Get-Content "$dir\.env" | Where-Object { $_ -match "^[A-Z_]+=.+" } | ForEach-Object {
    $kv = $_ -split "=", 2
    [System.Environment]::SetEnvironmentVariable($kv[0], $kv[1], "Process")
}

$env:AGENT_ID        = $AgentId
$env:AGENT_NAME      = $AgentName
$env:AGENT_TYPE      = $AgentType
# Map .env AUTH_PASSWORD → GATEWAY_PASSWORD expected by daemon
if (-not $env:GATEWAY_PASSWORD -and $env:AUTH_PASSWORD) {
    $env:GATEWAY_PASSWORD = $env:AUTH_PASSWORD
}
if (-not $env:GATEWAY_USERNAME -and $env:AUTH_USERNAME) {
    $env:GATEWAY_USERNAME = $env:AUTH_USERNAME
}

Write-Host "[ILS] starting daemon — seat: $AgentName ($AgentId)"
& "$dir\bin\ils.exe" daemon
