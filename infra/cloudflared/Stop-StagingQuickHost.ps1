#Requires -Version 5.1
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "StagingQuickHost.ps1")
$script:QuickExit = 0
Stop-StagingQuickHost | Out-Host
exit $script:QuickExit
