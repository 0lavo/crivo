# Starts Crivo, waits, and adds up the memory of the app and its child processes (WebView2).
# Private working set is what Task Manager shows; working set counts shared memory more than once.
param(
    [string]$Exe = "$PSScriptRoot\..\src-tauri\target\release\crivo.exe",
    [int]$Seconds = 15
)
$ErrorActionPreference = 'Stop'

$app = Start-Process -FilePath (Resolve-Path $Exe) -PassThru
try {
    Start-Sleep -Seconds $Seconds
    if ($app.HasExited) { throw "Crivo closed before the measurement." }

    # Children created before the app are leftovers of a reused process id.
    $all = Get-CimInstance Win32_Process | Where-Object CreationDate -ge $app.StartTime.AddSeconds(-1)
    $tree = @($all | Where-Object ProcessId -eq $app.Id)
    for ($i = 0; $i -lt $tree.Count; $i++) {
        $tree += @($all | Where-Object ParentProcessId -eq $tree[$i].ProcessId)
    }

    $private = @{}
    Get-CimInstance Win32_PerfFormattedData_PerfProc_Process |
        ForEach-Object { $private[[int]$_.IDProcess] = $_.WorkingSetPrivate }

    $rows = $tree | ForEach-Object {
        [pscustomobject]@{
            Process   = $_.Name
            PrivateMB = [math]::Round($private[[int]$_.ProcessId] / 1MB, 1)
            WorkingMB = [math]::Round($_.WorkingSetSize / 1MB, 1)
        }
    }
    $rows | Format-Table -AutoSize | Out-String
    "Total: {0:N1} MB private, {1:N1} MB working set, {2} processes" -f `
        ($rows | Measure-Object PrivateMB -Sum).Sum, ($rows | Measure-Object WorkingMB -Sum).Sum, $rows.Count
}
finally {
    if (-not $app.HasExited) {
        $app.CloseMainWindow() | Out-Null
        if (-not $app.WaitForExit(5000)) { $app.Kill() }
    }
}
