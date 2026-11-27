# Social Growth creatives → live Social Posts

Use the **social demo copy** at http://localhost:3030. The main jury walkthrough on **3020** is unchanged.

Social Growth still **plans and renders**. Live Facebook / Instagram / LinkedIn publishing uses the **older Social Posts path** (`META_POSTING_MODE` / `LINKEDIN_POSTING_MODE`) with tokens from the repo root `.env`. `SOCIAL_GROWTH_PUBLISH_MODE` stays **disabled**, so Growth never calls Meta itself.

## Start

```powershell
powershell -ExecutionPolicy Bypass -File jury-demo\start-social-demo.ps1
powershell -ExecutionPolicy Bypass -File jury-demo\authorize-social-live-publish.ps1
```

Optional — clear the prepared strategy/calendar so you can create a new 30-day plan live:

```powershell
powershell -ExecutionPolicy Bypass -File jury-demo\reset-social-strategy.ps1
```

Sign in: `admin@northstar.demo` (password in `DEMO_START.md`). Clear the pre-filled `admin@agrayian.demo`.

## Presenter flow

1. **Brand** (`/growth/brand`) — show approved SAMPLE facts (Analyze website stays off on this stack).
2. **Strategy & calendar** (`/growth/calendar`) — Save strategy → **Approve version** → **Plan the next 30 days**.
3. On a planned slot → **Produce creative** (~5 s).
4. **Creative studio** (`/growth/studio`) — approve the creative (if still in review).
5. On the approved card → tick channels → confirm ownership → **Post via live Social**.
6. Open **`/social`** — the organic `SocialPost` rows, provider ids and permalinks appear there.

Calendar also has **Post via live Social** on slots whose creative is already approved.

## Honest limits

| Topic | Behaviour |
|---|---|
| Growth Meta publish | Off (`SOCIAL_GROWTH_PUBLISH_MODE=disabled`) |
| Image posts | Facebook / Instagram via organic path (bytes upload from local media) |
| LinkedIn | Skipped when the media URL is only localhost (LinkedIn must fetch the image) |
| Reel | Preview in Growth; handoff posts the **cover image** |
| Carousel | Handoff posts the **first slide** |
| Ads | Still disabled on this copy |

## Credential refresh

If `/social` shows `Meta refused … session has been invalidated`, update these in the repo root `.env` (never commit them), then recreate the social API/worker:

- `META_PAGE_ACCESS_TOKEN`
- `INSTAGRAM_BUSINESS_ACCOUNT_ID` (if Instagram)
- `LINKEDIN_POST_ACCESS_TOKEN` / `LINKEDIN_ORGANIZATION_ID` (if LinkedIn)

```powershell
docker compose -p agrayian-social -f jury-demo\docker-compose.social.yml up -d api worker
powershell -ExecutionPolicy Bypass -File jury-demo\authorize-social-live-publish.ps1
```

The handoff path itself was verified: it creates a real `SocialPost` on `/social` and calls Meta. A stale Page token fails honestly instead of inventing a permalink.

## Rebuild after code changes

```powershell
docker compose -p agrayian-social -f jury-demo\docker-compose.social.yml build web
# API image is agrayian-jury-api:local — rebuild from the jury compose or shared Dockerfile, then:
docker compose -p agrayian-social -f jury-demo\docker-compose.social.yml up -d api worker web
```
