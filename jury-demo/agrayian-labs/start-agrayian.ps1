# Starts the Agrayian AI Labs workspace on http://localhost:3060
# Northstar on 3020 and the other demos are not touched.
$ErrorActionPreference = "Continue"
$here = $PSScriptRoot
$compose = Join-Path $here "docker-compose.yml"
$project = "agrayian-labs"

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

if (-not (Test-Path (Join-Path $here ".labs.env"))) {
    Write-Host "Missing .labs.env. It is created by the setup that copies the Google and Dograh keys." -ForegroundColor Yellow
    exit 1
}

docker compose -p $project -f $compose up -d --build
if ($LASTEXITCODE -ne 0) { exit 1 }
if (-not (Wait-Url "http://localhost:8062/health" 300)) { Write-Host "API did not become healthy." -ForegroundColor Red; exit 1 }
if (-not (Wait-Url "http://localhost:3060/login" 180)) { Write-Host "Web app did not respond." -ForegroundColor Red; exit 1 }
Write-Host "Agrayian AI Labs is ready at http://localhost:3060/jury-live"
Write-Host "Sign in: admin@agrayian.demo"
