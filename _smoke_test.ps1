$body = @{
    title = "canvas smoke source"
    description = "created by OpenCode smoke test"
    task_type = "doc-update"
    priority = 100
    dependencies = @()
    required_capabilities = @{}
    acceptance_check = @{type = "manual"}
    payload = @{instruction = "No-op smoke task"}
    created_by = "opencode-test"
} | ConvertTo-Json -Compress

$TASK_A = curl.exe -sS -X POST "http://111.228.42.18:8000/tasks" -H "Content-Type: application/json" -d $body
Write-Host "TASK_A: $TASK_A"

$taskAId = ($TASK_A | ConvertFrom-Json).id
Write-Host "Task A ID: $taskAId"

# Create TASK_B
$bodyB = @{
    title = "canvas smoke target"
    description = "created by OpenCode smoke test"
    task_type = "doc-update"
    priority = 100
    dependencies = @()
    required_capabilities = @{}
    acceptance_check = @{type = "manual"}
    payload = @{instruction = "No-op smoke task 2"}
    created_by = "opencode-test"
} | ConvertTo-Json -Compress

$TASK_B = curl.exe -sS -X POST "http://111.228.42.18:8000/tasks" -H "Content-Type: application/json" -d $bodyB
Write-Host "TASK_B: $TASK_B"

$taskBId = ($TASK_B | ConvertFrom-Json).id
Write-Host "Task B ID: $taskBId"

# PATCH TASK_B to depend on TASK_A
$patchBody = @{ dependencies = @($taskAId) } | ConvertTo-Json -Compress
Write-Host "Patch body: $patchBody"

$PATCH_RESP = curl.exe -sS -X PATCH "http://111.228.42.18:8000/tasks/$taskBId" -H "Content-Type: application/json" -d $patchBody
Write-Host "PATCH response: $PATCH_RESP"

# GET events for TASK_B
$EVENTS = curl.exe -sS "http://111.228.42.18:8000/events?task_id=$taskBId"
Write-Host "EVENTS: $EVENTS"
