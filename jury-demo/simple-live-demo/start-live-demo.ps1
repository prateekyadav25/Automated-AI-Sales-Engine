# Starts the isolated showcase copy (Compose project agrayian-live) on 3040 and 8042.
# Only agrayian-live is touched. Run setup-live-copy.ps1 once before the first start.
#
#   powershell -ExecutionPolicy Bypass -File jury-demo\simple-live-demo\start-live-demo.ps1
$ErrorActionPreference = "Continue"
$here = $PSScriptRoot
$compose = Join-Path $here "docker-compose.live.yml"
$project = "agrayian-live"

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

docker info --format "{{.ServerVersion}}" 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Docker is not running. Start Docker Desktop, wait until it says 'Engine running', then run this again." -ForegroundColor Yellow
    exit 1
}
docker volume inspect "${project}_live_postgres" 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0 -or -not (Test-Path (Join-Path $here ".live.env"))) {
    Write-Host "The showcase copy is not set up yet. Run setup-live-copy.ps1 first." -ForegroundColor Yellow
    exit 1
}

Write-Host "Starting agrayian-live (other stacks are not touched)..."
docker compose -p $project -f $compose up -d
if ($LASTEXITCODE -ne 0) { Write-Host "docker compose failed." -ForegroundColor Red; exit 1 }

Write-Host "Waiting for the API (http://localhost:8042/health)..."
if (-not (Wait-Url "http://localhost:8042/health" 240)) {
    Write-Host "The API did not become healthy. Check: docker compose -p $project -f $compose logs api --tail 80" -ForegroundColor Red
    exit 1
}
Write-Host "Waiting for the web app (http://localhost:3040/login)..."
if (-not (Wait-Url "http://localhost:3040/login" 180)) {
    Write-Host "The web app did not respond. Check: docker compose -p $project -f $compose logs web --tail 80" -ForegroundColor Red
    exit 1
}

docker compose -p $project -f $compose ps --format "table {{.Name}}\t{{.Status}}"
Write-Host ""
Write-Host "The guided live page is ready." -ForegroundColor Green
Write-Host "  Open:     http://localhost:3040/jury-live"
Write-Host "  Sign in:  admin@northstar.demo (seed password, see jury-demo\DEMO_START.md)"
