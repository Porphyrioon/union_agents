<#
.SYNOPSIS
  R3/R4 ils-daemon bridge connection diagnostic.
  Run this on the R3 (无影01) or R4 (无影02) machine when the daemon
  isn't showing up in `ils agent status`.

  Usage: powershell -NoProfile -ExecutionPolicy Bypass -File .\diagnose-r3-connection.ps1
  Output: writes to console + D:\diagnose-r3-result.txt
#>

$logFile = "D:\diagnose-r3-result.txt"
"R3 Bridge Connection Diagnostic — $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" | Out-File $logFile
"="*60 | Out-File $logFile -Append

function Section($title) {
    "`n" + "="*60 | Out-File $logFile -Append
    ">>> $title" | Out-File $logFile -Append
    "="*60 | Out-File $logFile -Append
    Write-Host "`n=== $title ===" -ForegroundColor Cyan
}

function RunCheck($label, $scriptBlock) {
    Write-Host "  → $label ..." -NoNewline
    try {
        $result = & $scriptBlock 2>&1
        $output = $result | Out-String
        "--- $label ---" | Out-File $logFile -Append
        $output | Out-File $logFile -Append
        if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) {
            Write-Host " exit code $LASTEXITCODE" -ForegroundColor Yellow
        } else {
            Write-Host " done" -ForegroundColor Green
        }
    } catch {
        Write-Host " ERROR: $_" -ForegroundColor Red
        "--- $label [ERROR] ---" | Out-File $logFile -Append
        "$_" | Out-File $logFile -Append
    }
}

# ── 1. NSSM 服务状态 ──
Section "1/4 — NSSM Service Status"

RunCheck "nssm status ***REMOVED***-ils-daemon" { nssm status ***REMOVED***-ils-daemon }
RunCheck "nssm status ***REMOVED***-reasonix-runtime" { nssm status ***REMOVED***-reasonix-runtime }
RunCheck "Get-Service ***REMOVED***-ils-daemon" { Get-Service ***REMOVED***-ils-daemon -ErrorAction SilentlyContinue }
RunCheck "Get-Service ***REMOVED***-reasonix-runtime" { Get-Service ***REMOVED***-reasonix-runtime -ErrorAction SilentlyContinue }

# ── 2. NSSM 环境变量（检查 GATEWAY_URL 是否配置正确） ──
Section "2/4 — NSSM Environment (check GATEWAY_URL)"

RunCheck "nssm get ***REMOVED***-ils-daemon AppEnvironmentExtra" {
    nssm get ***REMOVED***-ils-daemon AppEnvironmentExtra
}
RunCheck "nssm get ***REMOVED***-ils-daemon AppParameters" {
    nssm get ***REMOVED***-ils-daemon AppParameters
}

# ── 3. 日志分析 ──
Section "3/4 — Daemon Logs"

$logDirs = @(
    "C:\UnionAgents\logs"
    "C:\UnionAgents\logs\daemon"
)
$logFound = $false
foreach ($dir in $logDirs) {
    $outLog = Join-Path $dir "daemon.out.log"
    $errLog = Join-Path $dir "daemon.err.log"
    if (Test-Path $outLog) {
        $logFound = $true
        RunCheck "daemon.out.log (last 30 lines, $dir)" {
            Get-Content (Join-Path $args[0] "daemon.out.log") -Tail 30
        } -args $dir
    }
    if (Test-Path $errLog) {
        RunCheck "daemon.err.log (last 30 lines, $dir)" {
            Get-Content (Join-Path $args[0] "daemon.err.log") -Tail 30
        } -args $dir
    }
}

if (-not $logFound) {
    RunCheck "Searching for daemon logs on C:\" {
        Get-ChildItem -Path "C:\" -Recurse -Filter "daemon*.log" -ErrorAction SilentlyContinue -Depth 4 `
            | Select-Object FullName, Length, LastWriteTime
    }
}

# ── 4. 网络连通性 ──
Section "4/4 — Network Connectivity"

RunCheck "Test-NetConnection to Gateway (111.228.42.18:8001)" {
    if (Get-Command Test-NetConnection -ErrorAction SilentlyContinue) {
        Test-NetConnection -ComputerName 111.228.42.18 -Port 8001 -WarningAction SilentlyContinue
    } else {
        "Test-NetConnection not available"
    }
}

RunCheck "Test-NetConnection to Orchestrator (111.228.42.18:8000)" {
    if (Get-Command Test-NetConnection -ErrorAction SilentlyContinue) {
        Test-NetConnection -ComputerName 111.228.42.18 -Port 8000 -WarningAction SilentlyContinue
    } else {
        "Test-NetConnection not available"
    }
}

RunCheck "curl-sim: Invoke-WebRequest Gateway /health" {
    try {
        $r = Invoke-WebRequest -Uri "http://111.228.42.18:8001/health" -TimeoutSec 10 -UseBasicParsing
        "HTTP $($r.StatusCode): $($r.Content.Substring(0, [Math]::Min(200, $r.Content.Length)))"
    } catch {
        "FAILED: $($_.Exception.Message)"
    }
}

RunCheck "curl-sim: Invoke-WebRequest Orchestrator /agents (head only)" {
    try {
        $r = Invoke-WebRequest -Uri "http://111.228.42.18:8000/agents" -TimeoutSec 10 -UseBasicParsing
        "HTTP $($r.StatusCode), ContentLength=$($r.Content.Length)"
    } catch {
        "FAILED: $($_.Exception.Message)"
    }
}

# ── Summary & Verdict ──
Section "Summary — What to check first"

"Log written to: $logFile" | Out-File $logFile -Append

$envExtra = & { nssm get ***REMOVED***-ils-daemon AppEnvironmentExtra 2>$null } 2>$null
$envMissing = $envExtra -eq $null -or $envExtra.Trim() -eq ""

if ($envMissing) {
    "⚠️  CRITICAL: NSSM AppEnvironmentExtra is EMPTY — GATEWAY_URL not set." | Tee-Object -FilePath $logFile -Append
    "    This means daemon will connect to DEFAULT: wss://api.upser.pro (wrong endpoint)" | Tee-Object -FilePath $logFile -Append
    "    Fix: run the nssm set commands from deploy/windows/reasonix-bridge-nssm.md, then:" | Tee-Object -FilePath $logFile -Append
    "      nssm restart ***REMOVED***-ils-daemon" | Tee-Object -FilePath $logFile -Append
} else {
    $hasGatewayUrl = ($envExtra -like "*GATEWAY_URL*")
    if (-not $hasGatewayUrl) {
        "⚠️  WARNING: AppEnvironmentExtra exists but GATEWAY_URL may not be included." | Tee-Object -FilePath $logFile -Append
        "    Raw value: $envExtra" | Tee-Object -FilePath $logFile -Append
    } else {
        "✓ AppEnvironmentExtra contains GATEWAY_URL — env likely set correctly." | Tee-Object -FilePath $logFile -Append
    }
}

$svc = Get-Service ***REMOVED***-ils-daemon -ErrorAction SilentlyContinue
if (-not $svc -or $svc.Status -ne 'Running') {
    "⚠️  CRITICAL: ***REMOVED***-ils-daemon service is NOT RUNNING." | Tee-Object -FilePath $logFile -Append
    "    Start it: nssm start ***REMOVED***-ils-daemon" | Tee-Object -FilePath $logFile -Append
} else {
    "✓ ***REMOVED***-ils-daemon service is RUNNING." | Tee-Object -FilePath $logFile -Append
}

"`nDiagnostic complete. Send the file '$logFile' back to C1 for analysis." | Tee-Object -FilePath $logFile -Append
Write-Host "`n✅ Done. Results written to $logFile" -ForegroundColor Green
Write-Host "   Send this file to the person diagnosing." -ForegroundColor Yellow
