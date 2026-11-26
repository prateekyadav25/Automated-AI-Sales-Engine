#Requires -Version 5.1
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "StagingQuickHost.ps1")
exit (Get-StagingQuickHostStatus)
