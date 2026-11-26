# Milestone 049B — configuration readiness

Date: 2026-11-17. Branch `social-growth-047-hardening` matches `origin` at `55fa4eb`. It is not merged.

**Status: BLOCKED BY CONFIGURATION.** No Meta or Google call was made. Nothing was published, advertised, emailed, messaged, or spent. `META_ADS_MODE` on staging is `disabled`. Milestone 050 has not started. Milestone 049C later added a temporary quick tunnel and one non-login check user. See `docs/68-social-growth-049c-quick-tunnel.md`. The credential blockers below were still open after that.

The demonstration database is Alembic `046`. It was not migrated. Staging's seven containers were healthy, Alembic `048`, with 0 publications and 0 users.

## Configuration completed

- Branch push is recorded. The old "not pushed" lines in docs 65, the phase note, and the implementation log are corrected.
- Staging modes are disabled: publish, insights, GA4, and ads.
- Staging ports stay on `127.0.0.1`. Postgres `5436`, Redis `6381`, and the Silo console `9003` are not in the proxy file.
- `infra/cloudflared/staging-media.yml` allows only `/api/v1/public/media/` and `/api/v1/public/r/` to `127.0.0.1:8012`. Every other path returns 404.
- Preflight lists each check as ready, missing, or held, and does not return secret values.
- An exact inbox approval publishes only that calendar item. A second due item without its own approval stays scheduled. A platform grant is a separate authorization and must not be created for the first one-post test.
- Unknown media and tracking tokens on staging return 404.

## Infrastructure still needed

**BLOCKED BY CONFIGURATION.**

- A dedicated hostname. The file still says `STAGING_MEDIA_HOSTNAME`. It was not started.
- DNS to this laptop, and a certificate for that hostname. A quick tunnel pointed at the demonstration port `8002` is not this staging origin.
- After the hostname answers, set staging `PUBLIC_API_BASE_URL` to `https://<host>` and point a public enquiry origin at the staging web, not `http://localhost:3010`.
- Then fetch one JPEG and one MP4 through `/api/v1/public/media/` and confirm `image/jpeg` and `video/mp4`. That fetch was not possible: staging has no public hostname and no uploaded test asset.

## Credentials still needed on staging

**BLOCKED BY CONFIGURATION.** The demonstration `.env` is not the staging environment. Staging currently has none of these:

- `TOKEN_ENCRYPTION_KEY`
- `META_APP_ID` and `META_APP_SECRET`
- `META_PAGE_ID`
- `INSTAGRAM_BUSINESS_ACCOUNT_ID`
- A Page token entered in Growth → Accounts, not in Git
- A staging operator. Staging has no users and `SEED_DEMO=false`. No identity or password was invented. The first operator has to be created through the existing invite/onboarding flow with a real email and a password you choose.

`WEB_APP_ORIGIN` is `http://localhost:3010` and CORS allows only localhost. An external visitor cannot open the enquiry form. A tracking redirect to that origin would fail for anyone off this machine.

## Live steps awaiting authorization

All of these stay unauthorized. Authorizing one does not run the others, and none runs until the missing configuration above is present.

1. Token verification (read-only). This is the first real request.
2. History import.
3. Meta insights.
4. GA4.
5. One Facebook image.
6. One Instagram image.
7. One Instagram Reel.

## Exact first live acceptance action

Do not do this until the hostname, staging credentials, Page token, and operator exist.

1. Sign in to staging as that operator.
2. Connect the Page and Instagram account under Growth → Accounts. Do not press Verify yet.
3. On `/growth/acceptance`, authorize only `token_verification` with a note.
4. Enable insight reads for that one check, press Verify, then set `SOCIAL_GROWTH_INSIGHTS_MODE` back to `disabled`.
5. Leave `SOCIAL_GROWTH_PUBLISH_MODE=disabled` and `META_ADS_MODE=disabled`.
