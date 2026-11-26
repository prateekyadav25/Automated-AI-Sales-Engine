# Staging Quick Tunnel host.
# Dot-source this file from the start, status, and stop scripts.
# Quick Tunnels cannot attach Cloudflare Access, so this host does not publish the dashboard.

$script:QuickRoot = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
$script:RepoRoot = (Resolve-Path (Join-Path $script:QuickRoot "..\..")).Path
$script:RunDir = Join-Path $script:QuickRoot "run"
$script:WebListen = 13010
$script:MediaListen = 18112
$script:WebMetrics = 20261
$script:MediaMetrics = 20262
$script:QuickFailures = New-Object System.Collections.Generic.List[string]

function Write-Utf8File([string]$Path, [string]$Text) {
    $utf8 = New-Object System.Text.UTF8Encoding $false
    [System.IO.File]::WriteAllText($Path, $Text, $utf8)
}

function Add-QuickFailure([string]$Message) {
    $script:QuickFailures.Add($Message) | Out-Null
    Write-Host "FAIL  $Message"
}

function Add-QuickPass([string]$Message) {
    Write-Host "PASS  $Message"
}

function Get-StagingPython {
    $exe = & py -3 -c "import sys; print(sys.executable)"
    if ($LASTEXITCODE -ne 0 -or -not $exe) {
        throw "Python 3 is required to run the local gateways."
    }
    return "$exe".Trim()
}

function Get-CloudflaredPath {
    $candidates = @(
        (Join-Path ${env:ProgramFiles(x86)} "cloudflared\cloudflared.exe"),
        (Join-Path $env:ProgramFiles "cloudflared\cloudflared.exe"),
        (Join-Path $env:LocalAppData "cloudflared\cloudflared.exe")
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path $candidate)) { return $candidate }
    }
    return ""
}

function Test-TcpPort([int]$Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $client.Connect("127.0.0.1", $Port)
        return $true
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}

function Wait-TcpPort([int]$Port, [int]$Seconds = 15) {
    $attempts = $Seconds * 5
    for ($i = 0; $i -lt $attempts; $i++) {
        if (Test-TcpPort $Port) { return $true }
        Start-Sleep -Milliseconds 200
    }
    return $false
}

function Get-RedactedText([string]$Text) {
    if (-not $Text) { return "" }
    return [regex]::Replace($Text, "(/api/v1/public/(?:media|r|forms)/)[A-Za-z0-9_-]{8,}", '${1}[redacted]')
}

function Get-QuickProcesses {
    $all = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue
    $matched = @()
    foreach ($proc in $all) {
        $command = [string]$proc.CommandLine
        if (-not $command) { continue }
        if ($command -match "127\.0\.0\.1:8002|:8002") { continue }
        if ($command -match "staging_gateway\.py|staging-quick-web\.pid|staging-quick-media\.pid") {
            $matched += $proc
        }
    }
    return $matched
}

function Stop-StagingQuickProcesses {
    $matched = @(Get-QuickProcesses)
    foreach ($proc in $matched) {
        $command = [string]$proc.CommandLine
        if ($command -match "8002") {
            Write-Host "Refusing to stop a process whose command mentions the demonstration port."
            return $false
        }
    }
    foreach ($proc in $matched) {
        Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Milliseconds 400
    return $true
}

function Start-DetachedProcess([string]$Log, [string]$Executable, [string[]]$Arguments) {
    $python = Get-StagingPython
    $spawner = Join-Path $script:QuickRoot "spawn_detached.py"
    $output = & $python $spawner $Log $Executable @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Could not start $Executable"
    }
    $line = @($output) | Where-Object { $_ -match "^\d+$" } | Select-Object -Last 1
    if (-not $line) { throw "The detached process did not report a process id." }
    return [int]$line
}

function Wait-TryCloudflareUrl([string]$Log, [int]$Seconds = 75) {
    $pattern = "https://[a-z0-9-]+\.trycloudflare\.com"
    for ($i = 0; $i -lt $Seconds; $i++) {
        if (Test-Path $Log) {
            $text = Get-Content -Raw -ErrorAction SilentlyContinue $Log
            if ($text) {
                $found = [regex]::Matches($text, $pattern)
                if ($found.Count -gt 0) { return $found[$found.Count - 1].Value }
            }
        }
        Start-Sleep -Seconds 1
    }
    return ""
}

function Invoke-QuickRequest {
    param(
        [string]$Url,
        [string]$Method = "GET",
        [string]$BodyFile = "",
        [switch]$KeepBody
    )
    $headerFile = [System.IO.Path]::GetTempFileName()
    $outputFile = [System.IO.Path]::GetTempFileName()
    $curlArgs = @(
        "-sS", "--max-time", "45", "-D", $headerFile, "-o", $outputFile,
        "-X", $Method, "--path-as-is", $Url
    )
    if ($BodyFile) {
        $curlArgs = @(
            "-sS", "--max-time", "45", "-D", $headerFile, "-o", $outputFile,
            "-X", "POST", "-H", "Content-Type: application/json",
            "--data-binary", "@$BodyFile", "--path-as-is", $Url
        )
    }
    & curl.exe @curlArgs | Out-Null
    $exit = $LASTEXITCODE
    $headerText = ""
    if (Test-Path $headerFile) { $headerText = Get-Content -Raw -ErrorAction SilentlyContinue $headerFile }
    $status = 0
    $contentType = ""
    $location = ""
    foreach ($line in ([string]$headerText -split "`r?`n")) {
        if ($line -match "^HTTP/\S+\s+(\d+)") { $status = [int]$Matches[1] }
        if ($line -match "(?i)^Content-Type:\s*(.+)$") { $contentType = $Matches[1].Trim() }
        if ($line -match "(?i)^Location:\s*(.+)$") { $location = $Matches[1].Trim() }
    }
    $kept = ""
    if ($KeepBody) { $kept = $outputFile } else { Remove-Item $outputFile -Force -ErrorAction SilentlyContinue }
    Remove-Item $headerFile -Force -ErrorAction SilentlyContinue
    return @{
        Status = $status
        ContentType = $contentType
        Location = $location
        BodyFile = $kept
        Exit = $exit
    }
}

function Get-DemoFingerprint {
    $names = @(
        "salesengine-api-1", "salesengine-web-1", "salesengine-postgres-1",
        "salesengine-redis-1", "salesengine-worker-1", "salesengine-beat-1",
        "agrayian-staging-postgres-1", "agrayian-staging-redis-1",
        "agrayian-staging-minio-1", "agrayian-staging-web-1", "agrayian-staging-beat-1"
    )
    $lines = foreach ($name in $names) {
        $started = docker inspect --format "{{.State.StartedAt}}" $name 2>$null
        if ($LASTEXITCODE -ne 0) { "$name missing" } else { "$name $started" }
    }
    $demo = Get-CimInstance Win32_Process -Filter "Name = 'cloudflared.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -match "127\.0\.0\.1:8002" }
    $demoPid = if ($demo) { ($demo | Select-Object -First 1).ProcessId } else { "absent" }
    return (($lines + "cloudflared-8002 $demoPid") -join "`n")
}

function Test-StagingReady {
    foreach ($name in @("agrayian-staging-api-1", "agrayian-staging-web-1", "agrayian-staging-postgres-1", "agrayian-staging-redis-1")) {
        $state = docker inspect --format "{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}" $name 2>$null
        if ($LASTEXITCODE -ne 0 -or $state -notmatch "^running") {
            Add-QuickFailure "$name is not running ($state)"
            return $false
        }
        if ($name -ne "agrayian-staging-web-1" -and $state -notmatch "healthy") {
            Add-QuickFailure "$name is not healthy ($state)"
            return $false
        }
    }
    $webState = docker inspect --format "{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}" agrayian-staging-web-1
    if ($webState -ne "healthy") {
        Add-QuickFailure "staging web is not healthy ($webState)"
        return $false
    }
    $api = Invoke-QuickRequest "http://127.0.0.1:8012/health"
    $web = Invoke-QuickRequest "http://127.0.0.1:3010/capture/example"
    if ($api.Status -ne 200) {
        Add-QuickFailure "staging API /health returned $($api.Status)"
        return $false
    }
    if ($web.Status -ne 200) {
        Add-QuickFailure "staging capture page returned $($web.Status)"
        return $false
    }
    $version = (docker exec agrayian-staging-postgres-1 psql -U agrayian -d agrayian -t -A -c "SELECT version_num FROM alembic_version;").Trim()
    $demoVersion = (docker exec salesengine-postgres-1 psql -U agrayian -d agrayian -t -A -c "SELECT version_num FROM alembic_version;").Trim()
    if ($version -ne "048") {
        Add-QuickFailure "staging Alembic is $version, expected 048"
        return $false
    }
    if ($demoVersion -ne "046") {
        Add-QuickFailure "demonstration Alembic is $demoVersion, expected 046. Nothing was migrated."
        return $false
    }
    Add-QuickPass "staging is healthy at Alembic 048 and the demonstration is Alembic 046"
    return $true
}

function Start-GatewayIfNeeded([string]$Mode, [int]$Port, [string]$LogName, [string]$PidName) {
    $marker = "staging_gateway.py"
    $running = @(Get-QuickProcesses) | Where-Object { $_.CommandLine -match [regex]::Escape($marker) -and $_.CommandLine -match "--mode $Mode" }
    if ($running -and (Test-TcpPort $Port)) {
        Add-QuickPass "$Mode gateway is already listening on 127.0.0.1:$Port"
        return
    }
    if (Test-TcpPort $Port) {
        throw "127.0.0.1:$Port is in use by another process. The gateway was not started."
    }
    $python = Get-StagingPython
    $script = Join-Path $script:QuickRoot "staging_gateway.py"
    $args = @(
        $script, "--mode", $Mode, "--listen", "127.0.0.1:$Port",
        "--api-upstream", "http://127.0.0.1:8012",
        "--origins-file", (Join-Path $script:RunDir "origins.json"),
        "--log-file", (Join-Path $script:RunDir $LogName),
        "--pid-file", (Join-Path $script:RunDir $PidName)
    )
    if ($Mode -eq "web") {
        $args += @("--web-upstream", "http://127.0.0.1:3010")
    }
    $stdout = Join-Path $script:RunDir "$Mode-gateway.stdout.log"
    if (-not (Test-Path $stdout)) { Write-Utf8File $stdout "" }
    Start-DetachedProcess $stdout $python $args | Out-Null
    if (-not (Wait-TcpPort $Port 20)) {
        throw "$Mode gateway did not listen on 127.0.0.1:$Port"
    }
    Add-QuickPass "$Mode gateway is listening on 127.0.0.1:$Port"
}

function Start-TunnelIfNeeded([string]$Name, [int]$Port, [int]$Metrics, [string]$PidName) {
    $pidFile = Join-Path $script:RunDir $PidName
    $log = Join-Path $script:RunDir "tunnel-$Name.log"
    $running = @(Get-QuickProcesses) | Where-Object { $_.CommandLine -match [regex]::Escape($PidName) }
    if ($running) {
        $existing = Wait-TryCloudflareUrl $log 3
        if ($existing) {
            Add-QuickPass "$Name tunnel is already running at $existing"
            return $existing
        }
    }
    $cloudflared = Get-CloudflaredPath
    if (-not $cloudflared) {
        throw "cloudflared is not installed. Installation was not started."
    }
    if (Test-TcpPort $Metrics) {
        throw "metrics port 127.0.0.1:$Metrics is already in use"
    }
    Write-Utf8File $log ""
    $args = @(
        "tunnel", "--no-autoupdate", "--metrics", "127.0.0.1:$Metrics",
        "--pidfile", $pidFile, "--url", "http://127.0.0.1:$Port"
    )
    Start-DetachedProcess $log $cloudflared $args | Out-Null
    $url = Wait-TryCloudflareUrl $log 75
    if (-not $url) {
        $tail = ""
        if (Test-Path $log) { $tail = Get-RedactedText (Get-Content -Raw $log) }
        throw "$Name quick tunnel did not print a trycloudflare.com address. $tail"
    }
    Add-QuickPass "$Name tunnel is $url"
    return $url
}

function Write-PublicOverride([string]$WebOrigin, [string]$MediaOrigin) {
    $cors = "http://localhost:3010,http://127.0.0.1:3010,$WebOrigin"
    if ($cors -match "\*") { throw "CORS list must not contain a wildcard" }
    $yaml = @"
services:
  api:
    environment:
      PUBLIC_API_BASE_URL: "$MediaOrigin"
      WEB_APP_ORIGIN: "$WebOrigin"
      CORS_ORIGINS: "$cors"
  worker:
    environment:
      PUBLIC_API_BASE_URL: "$MediaOrigin"
      WEB_APP_ORIGIN: "$WebOrigin"
"@
    $override = Join-Path $script:RunDir "public-urls.compose.yml"
    Write-Utf8File $override ($yaml.Trim() + "`n")
    Write-Utf8File (Join-Path $script:RunDir "origins.json") (@{ web_origin = $WebOrigin; media_origin = $MediaOrigin } | ConvertTo-Json -Compress)
    Write-Utf8File (Join-Path $script:RunDir "urls.json") (@{
        web = $WebOrigin
        media = $MediaOrigin
        administration = ""
        administration_reason = "Cloudflare Quick Tunnels cannot attach Access email login. The dashboard was not published."
    } | ConvertTo-Json -Compress)
    return $override
}

function Test-OverrideKeepsStaging([string]$Override, [string]$WebOrigin, [string]$MediaOrigin) {
    $base = Join-Path $script:RepoRoot "docker-compose.staging.yml"
    $raw = & docker compose --project-directory $script:RepoRoot -p agrayian-staging -f $base -f $Override config
    if ($LASTEXITCODE -ne 0) {
        Add-QuickFailure "staging compose config failed"
        return $false
    }
    $text = [string]$raw
    if ($text -notmatch "DATABASE_URL:") {
        Add-QuickFailure "the public URL override dropped the staging database setting"
        return $false
    }
    if ($text -notmatch [regex]::Escape($MediaOrigin) -or $text -notmatch [regex]::Escape($WebOrigin)) {
        Add-QuickFailure "the public URL override did not contain the captured tunnel origins"
        return $false
    }
    if ($text -match "CORS_ORIGINS:.*\*") {
        Add-QuickFailure "CORS would have used a wildcard"
        return $false
    }
    if ($text -notmatch "SOCIAL_GROWTH_PUBLISH_MODE: disabled" -or $text -notmatch "META_ADS_MODE: disabled") {
        Add-QuickFailure "publishing or ads mode would no longer be disabled"
        return $false
    }
    return $true
}

function Update-StagingOrigins([string]$WebOrigin, [string]$MediaOrigin) {
    $override = Write-PublicOverride $WebOrigin $MediaOrigin
    if (-not (Test-OverrideKeepsStaging $Override $WebOrigin $MediaOrigin)) { return $false }
    $current = (docker exec agrayian-staging-api-1 printenv PUBLIC_API_BASE_URL).Trim()
    $currentWeb = (docker exec agrayian-staging-api-1 printenv WEB_APP_ORIGIN).Trim()
    if ($current -eq $MediaOrigin -and $currentWeb -eq $WebOrigin) {
        Add-QuickPass "staging API already uses the captured origins"
        return $true
    }
    $base = Join-Path $script:RepoRoot "docker-compose.staging.yml"
    & docker compose --project-directory $script:RepoRoot -p agrayian-staging -f $base -f $override up -d --no-deps --force-recreate api worker | Out-Host
    if ($LASTEXITCODE -ne 0) {
        Add-QuickFailure "staging API and worker did not recreate with the public origins"
        return $false
    }
    for ($i = 0; $i -lt 40; $i++) {
        $health = docker inspect --format "{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}" agrayian-staging-api-1
        if ($health -eq "healthy") { break }
        Start-Sleep -Seconds 3
    }
    $applied = (docker exec agrayian-staging-api-1 printenv PUBLIC_API_BASE_URL).Trim()
    $appliedWeb = (docker exec agrayian-staging-api-1 printenv WEB_APP_ORIGIN).Trim()
    if ($applied -ne $MediaOrigin -or $appliedWeb -ne $WebOrigin) {
        Add-QuickFailure "staging API origin is $applied and web origin is $appliedWeb"
        return $false
    }
    Add-QuickPass "staging API and worker now use the captured HTTPS origins"
    return $true
}

function Restore-StagingLocalOrigins {
    $override = Join-Path $script:RunDir "public-urls.compose.yml"
    if (-not (Test-Path $override)) { return }
    $base = Join-Path $script:RepoRoot "docker-compose.staging.yml"
    & docker compose --project-directory $script:RepoRoot -p agrayian-staging -f $base up -d --no-deps --force-recreate api worker | Out-Host
    if ($LASTEXITCODE -eq 0) {
        Remove-Item $override -Force -ErrorAction SilentlyContinue
        Write-Host "Staging API and worker are back on localhost origins."
    } else {
        Write-Host "Staging containers were not returned to localhost origins. The override file is still $override"
    }
}

function Invoke-LocalGatewayChecks {
    $media = "http://127.0.0.1:$($script:MediaListen)"
    $web = "http://127.0.0.1:$($script:WebListen)"
    $checks = @(
        @{ Url = "$media/health"; Expect = 404; Name = "media gateway /health" },
        @{ Url = "$media/api/v1/auth/login"; Expect = 404; Name = "media gateway auth" },
        @{ Url = "$media/api/v1/public/forms/unknowntoken0000"; Expect = 404; Name = "media gateway form path" },
        @{ Url = "$media/api/v1/public/media/unknowntoken0000"; Expect = 404; Name = "unknown media token" },
        @{ Url = "$media/api/v1/public/r/unknowntoken0000"; Expect = 404; Name = "unknown tracking token" },
        @{ Url = "$web/"; Expect = 404; Name = "website gateway dashboard" },
        @{ Url = "$web/login"; Expect = 404; Name = "website gateway login" },
        @{ Url = "$web/growth/acceptance"; Expect = 404; Name = "website gateway acceptance page" },
        @{ Url = "$web/api/v1/auth/refresh"; Method = "POST"; Expect = 404; Name = "website gateway session refresh" },
        @{ Url = "$web/api/v1/social-growth/acceptance/preflight"; Expect = 404; Name = "website gateway preflight" },
        @{ Url = "$web/capture/example"; Expect = 200; Name = "local capture page" }
    )
    foreach ($check in $checks) {
        $method = if ($check.Method) { $check.Method } else { "GET" }
        $result = Invoke-QuickRequest -Url $check.Url -Method $method
        if ($result.Status -eq $check.Expect) { Add-QuickPass $check.Name } else { Add-QuickFailure "$($check.Name) returned $($result.Status)" }
    }
}

function Invoke-PublicPageChecks([string]$WebOrigin) {
    $page = Invoke-QuickRequest -Url "$WebOrigin/capture/example" -KeepBody
    if ($page.Status -ne 200 -or -not $page.BodyFile) {
        Add-QuickFailure "public capture page returned $($page.Status)"
        return
    }
    $html = Get-Content -Raw $page.BodyFile
    Remove-Item $page.BodyFile -Force -ErrorAction SilentlyContinue
    if ($html -notmatch [regex]::Escape($WebOrigin)) {
        Add-QuickFailure "public capture page did not receive the tunnel API origin"
    } elseif ($html -match "localhost:8012|127\.0\.0\.1:8012") {
        Add-QuickFailure "public capture page still points at the local API"
    } else {
        Add-QuickPass "public capture page loads and uses the tunnel origin"
    }
    $assets = @()
    foreach ($match in [regex]::Matches($html, '(?:src|href)="([^"]+)"')) {
        $value = $match.Groups[1].Value
        if ($value.StartsWith("/_next/static/") -or $value -eq "/icon.svg") { $assets += $value }
    }
    $seenCss = $false
    $seenJs = $false
    foreach ($asset in ($assets | Select-Object -Unique)) {
        $result = Invoke-QuickRequest -Url ($WebOrigin + $asset) -KeepBody
        $ok = $result.Status -eq 200
        if ($asset.EndsWith(".css")) {
            $seenCss = $ok -and $result.ContentType -match "text/css"
            if ($ok -and $result.BodyFile) {
                $css = Get-Content -Raw $result.BodyFile
                foreach ($urlMatch in [regex]::Matches($css, "url\(([^)]+)\)")) {
                    $ref = $urlMatch.Groups[1].Value.Trim().Trim("'").Trim('"')
                    if ($ref.StartsWith("data:")) { continue }
                    $resolved = ([Uri]::new([Uri]($WebOrigin + $asset), $ref)).AbsoluteUri
                    if ($resolved.StartsWith($WebOrigin)) {
                        $font = Invoke-QuickRequest $resolved
                        if ($font.Status -ne 200) { Add-QuickFailure "capture font $resolved returned $($font.Status)" }
                    }
                }
            }
        }
        if ($asset.EndsWith(".js")) { $seenJs = $seenJs -or ($ok -and $result.ContentType -match "javascript") }
        if ($asset -eq "/icon.svg") {
            if ($ok -and $result.ContentType -match "svg") { Add-QuickPass "public icon" } else { Add-QuickFailure "public icon returned $($result.Status) $($result.ContentType)" }
        } elseif (-not $ok) {
            Add-QuickFailure "public asset $asset returned $($result.Status)"
        }
        if ($result.BodyFile) { Remove-Item $result.BodyFile -Force -ErrorAction SilentlyContinue }
    }
    if ($seenCss) { Add-QuickPass "public CSS" } else { Add-QuickFailure "public CSS did not load" }
    if ($seenJs) { Add-QuickPass "public JavaScript" } else { Add-QuickFailure "public JavaScript did not load" }
}

function Invoke-PublicSecurityChecks([string]$WebOrigin, [string]$MediaOrigin) {
    foreach ($origin in @($WebOrigin, $MediaOrigin)) {
        foreach ($path in @("/", "/login", "/growth", "/growth/acceptance", "/health", "/docs", "/openapi.json", "/api/v1/auth/login", "/api/v1/admin/users", "/api/v1/social-growth/acceptance/preflight")) {
            $result = Invoke-QuickRequest ($origin + $path)
            if ($result.Status -eq 404) { Add-QuickPass "$origin$path is not public" } else { Add-QuickFailure "$origin$path returned $($result.Status)" }
        }
    }
    $ports = docker ps --filter "name=agrayian-staging-" --format "{{.Names}} {{.Ports}}"
    $exposed = $false
    foreach ($line in $ports) {
        if ($line -match "0\.0\.0\.0|\[::\]") {
            Add-QuickFailure "a staging port is not limited to localhost: $line"
            $exposed = $true
        }
    }
    if (-not $exposed) { Add-QuickPass "staging published ports stay on localhost" }
}

function Invoke-StagingSeed {
    $api = "agrayian-staging-api-1"
    $seed = Join-Path $script:QuickRoot "seed_staging_tunnel_checks.py"
    docker cp $seed "${api}:/tmp/seed_staging_tunnel_checks.py" | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Add-QuickFailure "could not copy the staging check seed into the API container"
        return $null
    }
    $output = docker exec $api python /tmp/seed_staging_tunnel_checks.py 2>&1
    $text = ($output | Out-String)
    $line = @($text -split "`r?`n" | Where-Object { $_ -like "AGRAYIAN_TUNNEL_CHECKS *" } | Select-Object -Last 1)
    if (-not $line) {
        Add-QuickFailure "staging check records were not created. $(Get-RedactedText $text)"
        return $null
    }
    $payload = $line.Substring("AGRAYIAN_TUNNEL_CHECKS ".Length) | ConvertFrom-Json
    Write-Utf8File (Join-Path $script:RunDir "checks.json") ($payload | ConvertTo-Json -Compress)
    Add-QuickPass "staging check workspace $($payload.tenant_slug) is ready and autopilot is off"
    return $payload
}

function Invoke-MediaAndEnquiryChecks([string]$WebOrigin, [string]$MediaOrigin, $Checks) {
    $jpeg = Invoke-QuickRequest -Url "$MediaOrigin/api/v1/public/media/$($Checks.jpeg_token)" -KeepBody
    $jpegOk = $jpeg.Status -eq 200 -and $jpeg.ContentType -match "image/jpeg"
    if ($jpegOk -and $jpeg.BodyFile) {
        $bytes = [System.IO.File]::ReadAllBytes($jpeg.BodyFile)
        $jpegOk = $bytes.Length -gt 3 -and $bytes[0] -eq 255 -and $bytes[1] -eq 216
    }
    if ($jpeg.BodyFile) { Remove-Item $jpeg.BodyFile -Force -ErrorAction SilentlyContinue }
    if ($jpegOk) { Add-QuickPass "public JPEG is image/jpeg" } else { Add-QuickFailure "public JPEG returned $($jpeg.Status) $($jpeg.ContentType)" }

    $mp4 = Invoke-QuickRequest -Url "$MediaOrigin/api/v1/public/media/$($Checks.mp4_token)" -KeepBody
    $mp4Ok = $mp4.Status -eq 200 -and $mp4.ContentType -match "video/mp4"
    if ($mp4.BodyFile) { Remove-Item $mp4.BodyFile -Force -ErrorAction SilentlyContinue }
    if ($mp4Ok) {
        Add-QuickPass "public MP4 is video/mp4 ($($Checks.mp4_source))"
    } else {
        Add-QuickFailure "public MP4 returned $($mp4.Status) $($mp4.ContentType). $($Checks.mp4_source) file. Cloudflare may restrict this response."
    }

    $redirect = Invoke-QuickRequest "$MediaOrigin/api/v1/public/r/$($Checks.tracking_token)"
    $expected = "$WebOrigin/capture/$($Checks.form_token)"
    if ($redirect.Status -eq 302 -and $redirect.Location.StartsWith($expected)) {
        Add-QuickPass "tracking link redirects to the public capture page"
    } else {
        Add-QuickFailure "tracking link returned $($redirect.Status) location $($redirect.Location)"
    }

    $marker = Join-Path $script:RunDir "enquiry-posted.txt"
    if (Test-Path $marker) {
        Add-QuickPass "synthetic enquiry was already posted for this staging workspace"
        return
    }
    $bodyPath = Join-Path $script:RunDir "enquiry-body.json"
    Write-Utf8File $bodyPath (@{
        first_name = "Synthetic"
        last_name = "Enquiry"
        email = "synthetic-enquiry@staging.invalid"
        company_name = "Staging Tunnel Check"
        request_note = "Local quick tunnel validation. Do not contact."
        consent_email = $true
        source = "public_form"
        channel = "website"
    } | ConvertTo-Json -Compress)
    $posted = Invoke-QuickRequest -Url "$WebOrigin/api/v1/public/forms/$($Checks.form_token)/capture" -BodyFile $bodyPath
    if ($posted.Status -ne 200) {
        Add-QuickFailure "synthetic enquiry returned $($posted.Status)"
        return
    }
    $slug = (docker exec agrayian-staging-postgres-1 psql -U agrayian -d agrayian -t -A -c "SELECT t.slug FROM leads l JOIN tenants t ON t.id = l.tenant_id WHERE l.email = 'synthetic-enquiry@staging.invalid' AND l.deleted_at IS NULL;").Trim()
    $demoCount = (docker exec salesengine-postgres-1 psql -U agrayian -d agrayian -t -A -c "SELECT count(*) FROM leads l WHERE l.email = 'synthetic-enquiry@staging.invalid' AND l.deleted_at IS NULL;").Trim()
    if ($slug -eq $Checks.tenant_slug -and $demoCount -eq "0") {
        Write-Utf8File $marker $slug
        Add-QuickPass "synthetic enquiry is in workspace $slug and not in the demonstration"
    } else {
        Add-QuickFailure "enquiry workspace was '$slug' and demonstration matches were $demoCount"
    }
}

function Invoke-PreflightReport {
    $api = "agrayian-staging-api-1"
    $scriptPath = Join-Path $script:QuickRoot "read_staging_preflight.py"
    docker cp $scriptPath "${api}:/tmp/read_staging_preflight.py" | Out-Null
    $raw = docker exec $api python /tmp/read_staging_preflight.py
    if ($LASTEXITCODE -ne 0) {
        Add-QuickFailure "acceptance preflight could not be read"
        return
    }
    Write-Utf8File (Join-Path $script:RunDir "preflight.json") $raw
    $report = $raw | ConvertFrom-Json
    foreach ($check in $report.preflight.checks) {
        Write-Host ("CHECK {0} {1}" -f $check.status, $check.label)
    }
    $http = Invoke-QuickRequest "http://127.0.0.1:8012/api/v1/social-growth/acceptance/preflight"
    if ($http.Status -eq 401 -or $http.Status -eq 403) {
        Add-QuickPass "preflight HTTP route requires an operator ($($http.Status))"
    } else {
        Add-QuickFailure "preflight HTTP route returned $($http.Status)"
    }
    $users = (docker exec agrayian-staging-postgres-1 psql -U agrayian -d agrayian -t -A -c "SELECT count(*) FROM users;").Trim()
    $roles = (docker exec agrayian-staging-postgres-1 psql -U agrayian -d agrayian -t -A -c "SELECT count(*) FROM user_roles;").Trim()
    Write-Host "OPERATOR users=$users role_assignments=$roles password_retained=false"
    Write-Host ("MODES publish={0} insights={1} ga4={2} ads={3} email={4}" -f $report.flags.publish, $report.flags.insights, $report.flags.ga4, $report.flags.ads, $report.flags.email)
    Write-Host ("META token_key={0} app_id={1} app_secret={2} page={3} instagram={4}" -f $report.flags.token_key, $report.flags.meta_id, $report.flags.meta_secret, $report.flags.page, $report.flags.instagram)
}

function Get-DotEnvPresence([string]$Name) {
    $path = Join-Path $script:RepoRoot ".env"
    if (-not (Test-Path $path)) { return "dotenv-absent" }
    $found = Select-String -Path $path -Pattern "^$([regex]::Escape($Name))=" | Select-Object -First 1
    if (-not $found) { return "absent" }
    $value = $found.Line.Substring($Name.Length + 1).Trim().Trim('"').Trim("'")
    if ($value) { return "present-in-dotenv-not-loaded-into-staging" }
    return "empty"
}

function Show-QuickSummary([string]$WebOrigin, [string]$MediaOrigin) {
    Write-Host ""
    Write-Host "Public website: $WebOrigin"
    Write-Host "Public media and tracking: $MediaOrigin"
    Write-Host "Protected administration: not published"
    Write-Host "Start:  powershell -ExecutionPolicy Bypass -File `"$(Join-Path $script:QuickRoot 'Start-StagingQuickHost.ps1')`""
    Write-Host "Status: powershell -ExecutionPolicy Bypass -File `"$(Join-Path $script:QuickRoot 'Get-StagingQuickHostStatus.ps1')`""
    Write-Host "Stop:   powershell -ExecutionPolicy Bypass -File `"$(Join-Path $script:QuickRoot 'Stop-StagingQuickHost.ps1')`""
    Write-Host "These addresses live only while this computer and the tunnel processes stay running."
    if ($script:QuickFailures.Count -eq 0) {
        Write-Host "Result: checks passed"
    } else {
        Write-Host "Result: $($script:QuickFailures.Count) check(s) failed"
    }
}

function Start-StagingQuickHost {
    $script:QuickFailures = New-Object System.Collections.Generic.List[string]
    New-Item -ItemType Directory -Force -Path $script:RunDir | Out-Null
    Write-Host "Checking the staging stack. The demonstration will not be restarted."
    if (-not (Test-StagingReady)) { return }
    $before = Get-DemoFingerprint
    try {
        Start-GatewayIfNeeded "media" $script:MediaListen "gateway-media.log" "gateway-media.pid"
        Start-GatewayIfNeeded "web" $script:WebListen "gateway-web.log" "gateway-web.pid"
    } catch {
        Add-QuickFailure $_.Exception.Message
        return
    }
    Invoke-LocalGatewayChecks
    try {
        $media = Start-TunnelIfNeeded "media" $script:MediaListen $script:MediaMetrics "staging-quick-media.pid"
        $web = Start-TunnelIfNeeded "web" $script:WebListen $script:WebMetrics "staging-quick-web.pid"
    } catch {
        Add-QuickFailure $_.Exception.Message
        Show-QuickSummary "" ""
        return
    }
    if ($web -notmatch "^https://[a-z0-9-]+\.trycloudflare\.com$" -or $media -notmatch "^https://[a-z0-9-]+\.trycloudflare\.com$") {
        Add-QuickFailure "a tunnel address was not a trycloudflare.com HTTPS origin"
        return
    }
    if (-not (Update-StagingOrigins $web $media)) {
        Show-QuickSummary $web $media
        return
    }
    Invoke-PublicPageChecks $web
    Invoke-PublicSecurityChecks $web $media
    $checks = Invoke-StagingSeed
    if ($checks) { Invoke-MediaAndEnquiryChecks $web $media $checks }
    Invoke-PreflightReport
    foreach ($name in @("TOKEN_ENCRYPTION_KEY", "META_APP_ID", "META_APP_SECRET", "META_PAGE_ID", "INSTAGRAM_BUSINESS_ACCOUNT_ID")) {
        Write-Host "DOTENV $name $(Get-DotEnvPresence $name)"
    }
    $after = Get-DemoFingerprint
    if ($before -ne $after) {
        Add-QuickFailure "a demonstration or stable staging container changed start time"
        Write-Host $before
        Write-Host $after
    } else {
        Add-QuickPass "demonstration containers, staging web, and the port 8002 tunnel were not restarted"
    }
    $demoHealth = Invoke-QuickRequest "http://127.0.0.1:8002/health"
    if ($demoHealth.Status -eq 200) { Add-QuickPass "demonstration API is healthy" } else { Add-QuickFailure "demonstration API returned $($demoHealth.Status)" }
    $demoVersion = (docker exec salesengine-postgres-1 psql -U agrayian -d agrayian -t -A -c "SELECT version_num FROM alembic_version;").Trim()
    $stageVersion = (docker exec agrayian-staging-postgres-1 psql -U agrayian -d agrayian -t -A -c "SELECT version_num FROM alembic_version;").Trim()
    if ($demoVersion -eq "046" -and $stageVersion -eq "048") { Add-QuickPass "Alembic remains demonstration 046 and staging 048" } else { Add-QuickFailure "Alembic drift demonstration $demoVersion staging $stageVersion" }
    Write-Host "Hostinger DNS was not contacted. No nameserver or DNS record was changed."
    Show-QuickSummary $web $media
    return
}

function Get-StagingQuickHostStatus {
    New-Item -ItemType Directory -Force -Path $script:RunDir | Out-Null
    $urlsPath = Join-Path $script:RunDir "urls.json"
    if (Test-Path $urlsPath) {
        $urls = Get-Content -Raw $urlsPath | ConvertFrom-Json
        Write-Host "Public website: $($urls.web)"
        Write-Host "Public media and tracking: $($urls.media)"
        Write-Host "Protected administration: not published"
    } else {
        Write-Host "No captured tunnel addresses yet."
    }
    $checksPath = Join-Path $script:RunDir "checks.json"
    if ((Test-Path $checksPath) -and (Test-Path $urlsPath)) {
        $checks = Get-Content -Raw $checksPath | ConvertFrom-Json
        $urls = Get-Content -Raw $urlsPath | ConvertFrom-Json
        Write-Host "Capture page: $($urls.web)/capture/$($checks.form_token)"
    }
    Write-Host ("Media gateway port {0}: {1}" -f $script:MediaListen, (Test-TcpPort $script:MediaListen))
    Write-Host ("Web gateway port {0}: {1}" -f $script:WebListen, (Test-TcpPort $script:WebListen))
    $procs = @(Get-QuickProcesses)
    if ($procs.Count -eq 0) {
        Write-Host "No staging quick tunnel processes are running."
    } else {
        foreach ($proc in $procs) {
            $kind = if ($proc.CommandLine -match "staging_gateway.py") { "gateway" } else { "tunnel" }
            Write-Host "$kind pid $($proc.ProcessId)"
        }
    }
    $demo = Get-CimInstance Win32_Process -Filter "Name = 'cloudflared.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -match "127\.0\.0\.1:8002" }
    if ($demo) { Write-Host "Demonstration tunnel pid $((($demo | Select-Object -First 1).ProcessId)) is still pointed at port 8002." }
    else { Write-Host "Demonstration tunnel on port 8002 was not found." }
    return 0
}

function Stop-StagingQuickHost {
    if (-not (Stop-StagingQuickProcesses)) {
        $script:QuickExit = 1
        return
    }
    Restore-StagingLocalOrigins
    Write-Host "Staging quick tunnels and gateways are stopped."
    Write-Host "The demonstration tunnel was not part of this stop."
    Write-Host "The public addresses stop working while this computer is off or the tunnels are stopped."
    $script:QuickExit = 0
}
