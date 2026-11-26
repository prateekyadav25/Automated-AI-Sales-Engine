# Starts the disposable jury demonstration stack (Compose project agrayian-jury).
# It only touches agrayian-jury. The existing demo (salesengine) and staging
# (agrayian-staging) stacks and their databases are never started, stopped or modified.
#
#   powershell -ExecutionPolicy Bypass -File jury-demo\start-jury-demo.ps1
#   powershell -ExecutionPolicy Bypass -File jury-demo\start-jury-demo.ps1 -Rebuild   # after code changes
param(
    [switch]$Rebuild
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$compose = Join-Path $PSScriptRoot "docker-compose.jury.yml"
Set-Location $root

docker info --format "{{.ServerVersion}}" *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Docker is not running. Start Docker Desktop, wait until it says 'Engine running', then run this again." -ForegroundColor Yellow
    exit 1
}

$composeArgs = @("compose", "-p", "agrayian-jury", "-f", $compose, "up", "-d")
if ($Rebuild) { $composeArgs += "--build" }
Write-Host "Starting agrayian-jury (other stacks are not touched)..."
& docker @composeArgs
if ($LASTEXITCODE -ne 0) { Write-Host "docker compose failed." -ForegroundColor Red; exit 1 }

function Wait-Url([string]$url, [int]$seconds) {
    $deadline = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5
            if ($response.StatusCode -lt 500) { return $true }
        } catch { }
        Start-Sleep -Seconds 3
    }
    return $false
}

Write-Host "Waiting for the API (http://localhost:8022/health)..."
if (-not (Wait-Url "http://localhost:8022/health" 240)) {
    Write-Host "API did not become healthy. Check: docker compose -p agrayian-jury -f jury-demo\docker-compose.jury.yml logs api --tail 80" -ForegroundColor Red
    exit 1
}
Write-Host "Waiting for the web app (http://localhost:3020/login)..."
if (-not (Wait-Url "http://localhost:3020/login" 180)) {
    Write-Host "Web app did not respond. Check: docker compose -p agrayian-jury -f jury-demo\docker-compose.jury.yml logs web --tail 80" -ForegroundColor Red
    exit 1
}

docker compose -p agrayian-jury -f $compose ps --format "table {{.Name}}\t{{.Status}}"
Write-Host ""
Write-Host "Jury demo is ready." -ForegroundColor Green
Write-Host "  Open:      http://localhost:3020/login"
Write-Host "  Sign in:   admin@northstar.demo  (replace the pre-filled admin@agrayian.demo)"
Write-Host "  Password:  the repository seed demo password (see jury-demo\DEMO_START.md)"
