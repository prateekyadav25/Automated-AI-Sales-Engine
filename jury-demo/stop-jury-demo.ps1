# Stops the jury demonstration containers. Containers, images and the database
# volume are kept, so start-jury-demo.ps1 brings back exactly the same data.
# Only the agrayian-jury project is touched. This script never removes volumes.
#
#   powershell -ExecutionPolicy Bypass -File jury-demo\stop-jury-demo.ps1
$ErrorActionPreference = "Stop"
$compose = Join-Path $PSScriptRoot "docker-compose.jury.yml"
docker compose -p agrayian-jury -f $compose stop
if ($LASTEXITCODE -ne 0) { Write-Host "docker compose stop failed." -ForegroundColor Red; exit 1 }
Write-Host "agrayian-jury stopped. Data is preserved. Restart with jury-demo\start-jury-demo.ps1" -ForegroundColor Green
