# Starts the disposable social media and advertising demo copy (Compose project agrayian-social).
# It only touches agrayian-social. The jury demo (agrayian-jury), the existing demo (salesengine)
# and staging (agrayian-staging) are never started, stopped or modified.
#
#   powershell -ExecutionPolicy Bypass -File jury-demo\start-social-demo.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$compose = Join-Path $PSScriptRoot "docker-compose.social.yml"
Set-Location $root

docker info --format "{{.ServerVersion}}" *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Docker is not running. Start Docker Desktop, wait until it says 'Engine running', then run this again." -ForegroundColor Yellow
    exit 1
}

docker volume inspect agrayian-social_social_postgres *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "The social copy's database volume does not exist. It is restored from the jury backup; see jury-demo\SOCIAL_MEDIA_READINESS.md." -ForegroundColor Yellow
    exit 1
}

Write-Host "Starting agrayian-social (other stacks are not touched)..."
docker compose -p agrayian-social -f $compose up -d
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

Write-Host "Waiting for the API (http://localhost:8032/health)..."
if (-not (Wait-Url "http://localhost:8032/health" 240)) {
    Write-Host "API did not become healthy. Check: docker compose -p agrayian-social -f jury-demo\docker-compose.social.yml logs api --tail 80" -ForegroundColor Red
    exit 1
}
Write-Host "Waiting for the web app (http://localhost:3030/login)..."
if (-not (Wait-Url "http://localhost:3030/login" 180)) {
    Write-Host "Web app did not respond. Check: docker compose -p agrayian-social -f jury-demo\docker-compose.social.yml logs web --tail 80" -ForegroundColor Red
    exit 1
}

docker compose -p agrayian-social -f $compose ps --format "table {{.Name}}\t{{.Status}}"
Write-Host ""
Write-Host "Social media and advertising demo copy is ready." -ForegroundColor Green
Write-Host "  Open:      http://localhost:3030/login"
Write-Host "  Sign in:   admin@northstar.demo  (same seed password as the jury demo, see jury-demo\DEMO_START.md)"
Write-Host "  Publishing and Meta ads are disabled in this copy. Accounts are fixtures."
