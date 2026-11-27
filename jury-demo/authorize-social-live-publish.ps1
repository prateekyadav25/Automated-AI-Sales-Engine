# Allow organic Social Posts publishes on the agrayian-social copy (API 8032).
# Soft-deletes prepared demo scopes and sets Northstar to PILOT so
# social.publish is not blocked. Does not enable SOCIAL_GROWTH_PUBLISH_MODE,
# ads, or voice. Does not touch agrayian-jury (3020).

$ErrorActionPreference = "Continue"
$compose = Join-Path $PSScriptRoot "docker-compose.social.yml"
$project = "agrayian-social"

$health = curl.exe -s -o NUL -w "%{http_code}" --max-time 5 http://127.0.0.1:8032/health
if ($health -ne "200") {
  Write-Error "Social API is not healthy on http://localhost:8032. Start it with start-social-demo.ps1 first."
  exit 1
}

$sql = @'
UPDATE tenants
SET operating_mode = 'PILOT'
WHERE lower(slug) LIKE '%northstar%'
   OR lower(name) LIKE '%northstar%';

UPDATE demo_scopes
SET deleted_at = now(), status = 'expired'
WHERE deleted_at IS NULL
  AND status IN ('prepared', 'authorized')
  AND tenant_id IN (
    SELECT id FROM tenants
    WHERE lower(slug) LIKE '%northstar%'
       OR lower(name) LIKE '%northstar%'
  );

SELECT id, name, operating_mode
FROM tenants
WHERE lower(slug) LIKE '%northstar%'
   OR lower(name) LIKE '%northstar%';
'@

$tmp = Join-Path $env:TEMP "authorize-social-live.sql"
Set-Content -LiteralPath $tmp -Value $sql -Encoding ASCII
docker cp $tmp "${project}-postgres-1:/tmp/authorize-social-live.sql"
docker compose -p $project -f $compose exec -T postgres psql -U agrayian -d agrayian -v ON_ERROR_STOP=1 -f /tmp/authorize-social-live.sql
$code = $LASTEXITCODE
Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue
if ($code -ne 0) { exit $code }
Write-Host "Organic Social Posts can now use META_POSTING_MODE/LINKEDIN_POSTING_MODE on this copy."
Write-Host "Growth Meta publish stays disabled (SOCIAL_GROWTH_PUBLISH_MODE=disabled)."
