# Returns the showcase copy's database to the baseline saved by setup-live-copy.ps1.
# Everything done in agrayian-live since setup is discarded: test leads, approvals,
# email records and a connected Google account. Disconnect Google on the Integrations
# page first, so the token is revoked at Google. Only agrayian-live is touched.
#
#   powershell -ExecutionPolicy Bypass -File jury-demo\simple-live-demo\reset-live-demo.ps1 -Yes
param([switch]$Yes)
$ErrorActionPreference = "Continue"
$here = $PSScriptRoot
$root = Split-Path -Parent (Split-Path -Parent $here)
$compose = Join-Path $here "docker-compose.live.yml"
$project = "agrayian-live"
$pg = "$project-postgres-1"
$backupRoot = Join-Path (Split-Path -Parent $root) "jury-backups"

if (-not $Yes) {
    Write-Host "This discards everything done in agrayian-live since setup. Run it again with -Yes to continue." -ForegroundColor Yellow
    exit 1
}
$baseline = Get-ChildItem -Path $backupRoot -Filter "live-baseline.dump" -Recurse -ErrorAction SilentlyContinue |
    Where-Object { $_.Directory.Name -like "*-pre-live*" } |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1
if ($null -eq $baseline) { Write-Host "No live-baseline.dump was found under $backupRoot." -ForegroundColor Red; exit 1 }

Write-Host "Restoring $($baseline.FullName) into agrayian-live only..."
docker compose -p $project -f $compose stop api worker web
docker compose -p $project -f $compose up -d postgres
docker exec $pg psql -U agrayian -d postgres -q -c "drop database if exists agrayian with (force)" -c "create database agrayian"
if ($LASTEXITCODE -ne 0) { Write-Host "Could not recreate the copy's database." -ForegroundColor Red; exit 1 }
docker cp $baseline.FullName "${pg}:/tmp/live-baseline.dump"
docker exec $pg pg_restore -U agrayian -d agrayian --exit-on-error /tmp/live-baseline.dump
if ($LASTEXITCODE -ne 0) { Write-Host "pg_restore failed." -ForegroundColor Red; exit 1 }
docker exec $pg rm -f /tmp/live-baseline.dump
& (Join-Path $here "start-live-demo.ps1")
