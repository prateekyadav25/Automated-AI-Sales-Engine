# Clear the in-force Social Growth strategy and unpublished calendar on the
# agrayian-social copy so a presenter can create a new 30-day plan live.
# Keeps brand facts and Growth accounts. Leaves the jury demo (3020) alone.

param(
  [string]$Email = "admin@northstar.demo",
  [string]$Password = "Agrarian!Demo1"
)

$ErrorActionPreference = "Continue"
$api = "http://127.0.0.1:8032"

$health = curl.exe -s -o NUL -w "%{http_code}" --max-time 5 "$api/health"
if ($health -ne "200") {
  Write-Error "Social API is not healthy on $api. Start it with start-social-demo.ps1 first."
  exit 1
}

$loginBody = @{ email = $Email; password = $Password } | ConvertTo-Json
try {
  $login = Invoke-RestMethod -Method Post -Uri "$api/api/v1/auth/login" -ContentType "application/json" -Body $loginBody
} catch {
  Write-Error "Sign-in failed for $Email. $($_.Exception.Message)"
  exit 1
}
$token = $login.data.access_token
if (-not $token) {
  Write-Error "Login response had no access_token."
  exit 1
}

$headers = @{ Authorization = "Bearer $token" }
try {
  $result = Invoke-RestMethod -Method Post -Uri "$api/api/v1/social-growth/strategy/clear-for-presenter" -Headers $headers
} catch {
  Write-Error "Clear failed. $($_.Exception.Message)"
  exit 1
}

Write-Host "strategies_superseded=$($result.data.strategies_superseded)"
Write-Host "slots_cleared=$($result.data.slots_cleared)"
Write-Host $result.data.detail
Write-Host "Open http://localhost:3030/growth/calendar signed in as $Email"
