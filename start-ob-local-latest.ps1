$work = 'D:\ua-workspaces\_impl\union_agents-ob-m1'
Set-Location $work
Get-Content -LiteralPath '.env' | ForEach-Object {
  if ($_ -match '^\s*#' -or $_ -match '^\s*$') { return }
  $parts = $_ -split '=', 2
  if ($parts.Count -eq 2) { [Environment]::SetEnvironmentVariable($parts[0].Trim(), $parts[1].Trim(), 'Process') }
}
if (-not $env:UA_AUTH_USERNAME -and $env:AUTH_USERNAME) { $env:UA_AUTH_USERNAME = $env:AUTH_USERNAME }
if (-not $env:UA_AUTH_PASSWORD -and $env:AUTH_PASSWORD) { $env:UA_AUTH_PASSWORD = $env:AUTH_PASSWORD }
$env:UA_GATEWAY_URL = if ($env:UA_GATEWAY_URL) { $env:UA_GATEWAY_URL } else { 'wss://api.upser.pro/ws' }
$env:UA_AGENT_ID = if ($env:UA_AGENT_ID) { $env:UA_AGENT_ID } else { 'ob-main' }
$env:UA_OB_PORT = if ($env:UA_OB_PORT) { $env:UA_OB_PORT } else { '19800' }
go run ./cmd/ob *> 'ob-local-latest.log'
