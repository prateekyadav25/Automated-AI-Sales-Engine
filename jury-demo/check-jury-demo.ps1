# Read-only health, permission and tenant-isolation checks against the jury stack.
# The only write it attempts is an approval as the read-only user, which must be refused (403).
#
#   powershell -ExecutionPolicy Bypass -File jury-demo\check-jury-demo.ps1
$ErrorActionPreference = "Stop"
$api = "http://localhost:8022"
$password = if ($env:JURY_PASSWORD) { $env:JURY_PASSWORD } else { "Agrarian!Demo1" }
$northstarOpportunity = "422283e5-b0ec-4e20-9756-a75b80cfadf2"
$northstarLead = "c60d3c2e-3c35-461f-9fcc-19eb5ed5f492"
$failed = 0

function Login([string]$email) {
    $body = @{ email = $email; password = $password } | ConvertTo-Json
    (Invoke-RestMethod -Method Post -Uri "$api/api/v1/auth/login" -ContentType "application/json" -Body $body).data
}

function Status([string]$method, [string]$path, $headers, [string]$body) {
    try {
        $params = @{ Method = $method; Uri = "$api$path"; Headers = $headers; ContentType = "application/json"; UseBasicParsing = $true }
        if ($body) { $params.Body = $body }
        (Invoke-WebRequest @params).StatusCode
    } catch {
        [int]$_.Exception.Response.StatusCode
    }
}

function Expect([string]$label, $actual, $expected) {
    if ("$actual" -eq "$expected") {
        Write-Host ("PASS  {0}  ({1})" -f $label, $actual) -ForegroundColor Green
    } else {
        Write-Host ("FAIL  {0}  (got {1}, expected {2})" -f $label, $actual, $expected) -ForegroundColor Red
        $script:failed += 1
    }
}

Expect "API health" (Status "GET" "/health" @{} $null) 200
Expect "Web login page" ((Invoke-WebRequest -Uri "http://localhost:3020/login" -UseBasicParsing).StatusCode) 200

$admin = Login "admin@northstar.demo"
$adminHeaders = @{ Authorization = "Bearer $($admin.access_token)" }
Expect "Northstar admin tenant name" $admin.user.tenant_name "Northstar Digital Services"
Expect "Northstar admin reads the Bluepeak opportunity" (Status "GET" "/api/v1/opportunities/$northstarOpportunity" $adminHeaders $null) 200

$readonly = Login "readonly@northstar.demo"
$readonlyHeaders = @{ Authorization = "Bearer $($readonly.access_token)" }
$pending = (Invoke-RestMethod -Uri "$api/api/v1/ai/approvals" -Headers $adminHeaders).data | Where-Object { $_.status -eq "pending" } | Select-Object -First 1
Expect "Read-only user lacks ai.approvals.decide" ($readonly.user.permissions -contains "ai.approvals.decide") $false
if ($pending) {
    Expect "Read-only user approving a decision is refused" (Status "POST" "/api/v1/ai/approvals/$($pending.id)/decide" $readonlyHeaders (@{ decision = "approve" } | ConvertTo-Json)) 403
}
Expect "Read-only user can still read the opportunity" (Status "GET" "/api/v1/opportunities/$northstarOpportunity" $readonlyHeaders $null) 200

$other = Login "admin@agrayian.demo"
$otherHeaders = @{ Authorization = "Bearer $($other.access_token)" }
Expect "Other tenant name" $other.user.tenant_name "AGRAYIAN AI Labs"
Expect "Other tenant cannot read the Northstar opportunity" (Status "GET" "/api/v1/opportunities/$northstarOpportunity" $otherHeaders $null) 404
Expect "Other tenant cannot read the Northstar lead" (Status "GET" "/api/v1/leads/$northstarLead" $otherHeaders $null) 404
Expect "Other tenant search for 'kavya' returns no leads" ((Invoke-RestMethod -Uri "$api/api/v1/leads?q=kavya" -Headers $otherHeaders).data.Count) 0

Write-Host ""
if ($failed -eq 0) { Write-Host "All checks passed." -ForegroundColor Green } else { Write-Host "$failed check(s) failed." -ForegroundColor Red; exit 1 }
