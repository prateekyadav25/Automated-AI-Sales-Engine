# Milestone 049C — local Cloudflare Quick Tunnels

Date: 2026-11-18. Branch `social-growth-047-hardening`. It is not merged.

**Status: HOSTED ON THIS COMPUTER, STILL BLOCKED FOR META.** No Meta or Google call was made. Nothing was published, advertised, emailed, messaged, or spent. `META_ADS_MODE` on staging is `disabled`. The demonstration database is Alembic `046`. Staging is Alembic `048`. Hostinger DNS was not changed.

## What is running

Two Cloudflare Quick Tunnels, started with `cloudflared tunnel --url`. Each one forwards to a localhost gateway:

- The website gateway on `127.0.0.1:13010` allows `/capture/{token}`, `/_next/static/...`, `/icon.svg`, `/favicon.ico`, and the public form read and capture post. It returns 404 for `/`, `/login`, `/growth`, auth, admin, health, and docs.
- The media gateway on `127.0.0.1:18112` allows `GET` and `HEAD` of `/api/v1/public/media/{token}` and `/api/v1/public/r/{token}`. Every other path is 404.

The gateways bind to `127.0.0.1` only. They do not dial the demonstration on port 8002, Postgres, Redis, or the object-storage console. They drop cookies and authorization headers. HTML from the capture page rewrites the local API origin to the website tunnel, and only when that origin is an `https://*.trycloudflare.com` address.

The generated names are printed by `Get-StagingQuickHostStatus.ps1`. They are not written into Git. Restarting a tunnel mints a new name, and the start script applies that name to the staging API and worker only.

`infra/cloudflared/staging-media.yml` is still the named-tunnel file. It was not started. Quick Tunnels cannot attach Cloudflare Access email login in cloudflared `2026.11.0`, so no administration tunnel was opened.

## Commands

From the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File .\infra\cloudflared\Start-StagingQuickHost.ps1
powershell -ExecutionPolicy Bypass -File .\infra\cloudflared\Get-StagingQuickHostStatus.ps1
powershell -ExecutionPolicy Bypass -File .\infra\cloudflared\Stop-StagingQuickHost.ps1
```

Start leaves the tunnels running. Stop terminates only processes whose command line is this staging gateway or these quick-tunnel pid files. The demonstration tunnel on port `8002` is excluded. Stop also recreates the staging API and worker so `PUBLIC_API_BASE_URL` and `WEB_APP_ORIGIN` return to localhost.

These addresses work only while this computer is on and those processes are running. They are not a VPS and they are not a permanent hostname.

## Checks that passed on 2026-11-18

- The public capture page loaded, including its CSS, JavaScript, and icon, and its API origin was the website tunnel.
- A staging JPEG returned `image/jpeg` and a one-second ffmpeg MP4 returned `video/mp4`.
- Unknown media and tracking tokens returned 404.
- The tracking link redirected to the public capture page.
- One synthetic enquiry, `synthetic-enquiry@staging.invalid`, was stored in workspace `staging-quick-049c` and was not in the demonstration database.
- Administration, auth, health, docs, and OpenAPI were 404 on both public origins.
- Staging Postgres `5436`, Redis `6381`, and object storage `9002`/`9003` stayed on `127.0.0.1`.
- The demonstration API stayed healthy. Its containers and its tunnel were not restarted.

The check workspace is `DEMO`, with autopilot held off. Its user has no role and the password was not retained. It is not a dashboard operator. Staging now has that one user and zero role assignments.

## Still blocked

Preflight reads settings and does not call a provider. On staging it reports:

- Public media origin: ready while the quick tunnel is running.
- Enquiry form origin: ready while the quick tunnel is running.
- `TOKEN_ENCRYPTION_KEY`: missing. Staging does not load the repository `.env`. A value exists there and was not copied.
- `META_APP_ID` and `META_APP_SECRET`: missing on staging. Values exist in `.env` and were not copied.
- `META_PAGE_ID` and `INSTAGRAM_BUSINESS_ACCOUNT_ID`: missing on staging. Values exist in `.env` and were not copied.
- Publishing, insights, and GA4: held off.
- Ads: disabled.
- Email: mock.
- No sign-in operator. The preflight HTTP route returns 401.

Aikido still needs a sign-in in this workspace.

## Next separately authorized step

Do not do this until staging has its own token encryption key, Meta app id and secret, numeric Page and Instagram ids, and an operator you create through the existing invite flow.

1. Sign in to staging on this computer at `http://127.0.0.1:3010`. The public tunnel does not serve that dashboard.
2. Connect the Page and Instagram account under Growth → Accounts. Do not press Verify yet.
3. On `/growth/acceptance`, authorize only `token_verification`.
4. Enable insight reads for that one check, press Verify, then set `SOCIAL_GROWTH_INSIGHTS_MODE` back to `disabled`.
5. Leave `SOCIAL_GROWTH_PUBLISH_MODE=disabled` and `META_ADS_MODE=disabled`.
