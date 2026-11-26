#Requires -Version 5.1
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "StagingQuickHost.ps1")
Start-StagingQuickHost | Out-Host
if ($script:QuickFailures.Count -gt 0) { exit 1 }
exit 0
