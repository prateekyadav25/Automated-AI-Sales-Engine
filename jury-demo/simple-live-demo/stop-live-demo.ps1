# Stops the isolated showcase copy. Its volumes and data stay in place. Other stacks are not touched.
#
#   powershell -ExecutionPolicy Bypass -File jury-demo\simple-live-demo\stop-live-demo.ps1
$compose = Join-Path $PSScriptRoot "docker-compose.live.yml"
docker compose -p agrayian-live -f $compose stop
if ($LASTEXITCODE -ne 0) { Write-Host "docker compose stop failed." -ForegroundColor Red; exit 1 }
Write-Host "agrayian-live is stopped. Start it again with start-live-demo.ps1."
