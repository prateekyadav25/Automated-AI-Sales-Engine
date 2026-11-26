# Stops the social demo copy. Containers, images and volumes are kept, so
# start-social-demo.ps1 brings back exactly the same data.
# Only the agrayian-social project is touched. This script never removes volumes.
#
#   powershell -ExecutionPolicy Bypass -File jury-demo\stop-social-demo.ps1
$ErrorActionPreference = "Stop"
$compose = Join-Path $PSScriptRoot "docker-compose.social.yml"
docker compose -p agrayian-social -f $compose stop
if ($LASTEXITCODE -ne 0) { Write-Host "docker compose stop failed." -ForegroundColor Red; exit 1 }
Write-Host "agrayian-social stopped. Data is preserved. Restart with jury-demo\start-social-demo.ps1" -ForegroundColor Green
