# OMIMA memory daemon — Windows Task Scheduler 一键安装
# 运行方式：以管理员身份在 PowerShell 执行
#   .\install-memory-daemon.ps1
# 卸载：
#   Unregister-ScheduledTask -TaskName "OMIMA-MemoryDaemon" -Confirm:$false

param(
    [string]$IlsPath         = "D:\ua-workspaces\bin\ils.exe",
    [string]$OrchestratorUrl = "http://111.228.42.18:8000",
    [string]$InboxDir        = "$env:USERPROFILE\.omima\memory-inbox",
    [int]$IntervalSeconds    = 30
)

$TaskName = "OMIMA-MemoryDaemon"
$LogFile  = "$env:USERPROFILE\.omima\daemon.log"

if (-not (Test-Path $IlsPath)) {
    Write-Error "ils.exe not found at $IlsPath. Build first: go build -o $IlsPath .\cmd\ils"
    exit 1
}

New-Item -ItemType Directory -Force -Path $InboxDir | Out-Null
New-Item -ItemType Directory -Force -Path "$InboxDir\.processed" | Out-Null
New-Item -ItemType Directory -Force -Path "$env:USERPROFILE\.omima" | Out-Null

$Action = New-ScheduledTaskAction `
    -Execute "cmd.exe" `
    -Argument "/c `"$IlsPath`" memory daemon --url $OrchestratorUrl --inbox `"$InboxDir`" --interval $IntervalSeconds >> `"$LogFile`" 2>&1"

$Trigger  = New-ScheduledTaskTrigger -AtLogOn
$Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
$Settings  = New-ScheduledTaskSettingsSet `
    -ExecutionTimeLimit (New-TimeSpan -Hours 0) `
    -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -StartWhenAvailable

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $Action `
    -Trigger $Trigger `
    -Principal $Principal `
    -Settings $Settings `
    -Force | Out-Null

Write-Host "Scheduled task '$TaskName' registered"
Write-Host "  ils:          $IlsPath"
Write-Host "  orchestrator: $OrchestratorUrl"
Write-Host "  inbox:        $InboxDir"
Write-Host "  interval:     ${IntervalSeconds}s"
Write-Host "  log:          $LogFile"
Write-Host ""
Write-Host "Start now without reboot:"
Write-Host "  Start-ScheduledTask -TaskName '$TaskName'"
