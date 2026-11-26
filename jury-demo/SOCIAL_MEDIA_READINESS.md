# Social media and advertising demo — readiness

**Status: ready.** The demo runs in a disposable copy of the jury workspace at http://localhost:3030, and every acceptance item below passes. As designed, nothing reaches Meta: there is no real publishing, no ad spend, no GA4 and no live AI. Each of those is marked **BLOCKED (by design)** with the verified fallback. The main jury demo on http://localhost:3020 and its 10:11 recording are unchanged; the evidence is at the end.

Last verified: Sun 22 Nov 2026, about 10:15 IST.

## What runs where

| Stack | Web | API | Purpose | State |
|---|---|---|---|---|
| `salesengine` | 3000 | 8002 | Development stack | Not touched. Health 200. |
| `agrayian-staging` | 3010 | 8012 | Staging | Not touched. Health 200. |
| `agrayian-jury` | 3020 | 8022 | **Main jury demo** | Not changed. Health 200, `check-jury-demo.ps1` 11/11 PASS. |
| `agrayian-social` | 3030 | 8032 | **Disposable copy for this demo** | Health 200, all containers healthy. |

The copy's other ports are Postgres 5456, Redis 6401 and MinIO 9030, all bound to 127.0.0.1.

## How the copy was built

1. **Backup**, taken before any social work, outside the repository in `C:\Users\pc\Downloads\Website\jury-backups\2026-11-21-pre-social\`:
   - `jury-db.dump`: custom-format `pg_dump` of the jury database (1.19 MB);
   - `jury-roles.sql`;
   - `jury-minio.tar`: the jury's object storage (2.9 MB);
   - copies of `docker-compose.jury.yml`, the start, stop and check scripts, and the Northstar story scripts;
   - `jury-db-fingerprint.txt`, `jury-demo-media.sha256` (78 files) and `backup-files.sha256`.
2. **Restore** into new volumes `agrayian-social_social_postgres` and `agrayian-social_social_minio`: roles first, then the dump, then the MinIO data.
3. **Run** with `jury-demo/docker-compose.social.yml`:
   - the API and worker use the jury's existing image `agrayian-jury-api:local`;
   - the web image `agrayian-social-web:local` was built with `NEXT_PUBLIC_API_URL=http://localhost:8032`;
   - **no beat**, so nothing changes in the background.
4. **Flags in the copy:**
   - `SOCIAL_GROWTH_PUBLISH_MODE=disabled`, `META_ADS_MODE=disabled`, `GA4_MODE=disabled`;
   - `SOCIAL_GROWTH_INSIGHTS_MODE=disabled`, `SOCIAL_GROWTH_BRAND_FETCH_MODE=disabled`;
   - `LLM_PROVIDER=mock`, with every other provider mock.
   - No `.env` file is loaded, and no Meta credentials exist.
5. **Social records** were created through the public API (`scripts/social-setup.py prepare`, guarded to port 8032) and through the browser (`scripts/social-steps.mjs`, guarded to port 3030).

## Start, stop, health

```powershell
powershell -ExecutionPolicy Bypass -File jury-demo\start-social-demo.ps1   # waits for 8032/health and 3030/login
powershell -ExecutionPolicy Bypass -File jury-demo\stop-social-demo.ps1    # compose stop; volumes are kept
apps\api\.venv\Scripts\python.exe jury-demo\scripts\social-setup.py status # read-only summary
```

- Sign in as `admin@northstar.demo` with the jury seed password.
- **Sign-in limit:** 10 per 15 minutes per IP and e-mail. Sign in once.
- If port 3030 or 8032 is busy, stop the copy. It is independent of the jury stack.

## Inventory in the copy (tenant Northstar Digital Services)

| Record | Id | State |
|---|---|---|
| Facebook account "Northstar Digital Services — Facebook" | — | fixture, Mon/Wed/Fri 10:00–18:00, cap 1 |
| Instagram account "Northstar Digital Services — Instagram Professional" | — | fixture, Tue/Thu/Sat/Sun 11:00–20:00, cap 1 |
| Strategy | version 2 | approved, 5 pillars, CTA "Request a Demo", form "Northstar — Request a Demo" |
| Calendar | 30 new slots | 13 Facebook at 14:00 IST and 17 Instagram at 15:30 IST, plus 20 older rehearsal slots |
| Facebook image "Automate Repetitive Business Tasks" | creative `c8d9da57-a732-4aff-8bda-4e914f33be61`, item `5b76d3fd-e65b-43db-9cbc-95daeb9bf557` (Mon 14 Dec) | approved, then **scheduled** (publish approval `b89800e0-…` approved; the fixture gate stopped the first attempt) |
| Instagram image "Turn Business Data Into Decisions" | creative `6cbdf95f-04fb-46e7-a2d5-5727cad0856c`, item `37551c0a-…` (Sat 12 Dec) | approved |
| Instagram carousel "Works With the Tools You Already Use" (5 slides) | creative `608802fb-3460-4969-9aa6-b8e1a131cca9`, item `101dda65-…` (Tue 1 Dec) | approved |
| Instagram Reel "Website Development" | creative `3f24c3d7-304c-49fd-b746-9e186eb88810`, item `5b3c1c84-2239-4983-86c7-04c4d0e691b0` (Thu 26 Nov) | approved on camera, publish approval `57483127-…` approved, item **blocked**: "A fixture account never reaches Meta. Nothing was published." |
| Facebook image "Website Development" | item `ba121365-ff2f-47e2-a7ef-f13e13c0b57a` (Fri 27 Nov) | produced on camera, **left in review** for a live approval |
| Meta campaign "Northstar — Business Automation Campaign" | `73f3ed4d-8642-4543-8b7b-7ce0cd93ab81` | draft, ₹500 proposed, spent 0.00, not activated, assembly blocked |
| Lead Meera Iyer (fictional) | `96304852-81a7-4c9e-98fe-eea1a9f699d9` | new; source `social_post`, channel `facebook`, UTM campaign `social-growth-v2` |
| Publications | — | **0** |
| Link clicks | — | 2: the jury preparation's scripted test click (counted), and Meera's automated-browser click (`is_bot`, excluded) |

Copied from the jury rehearsal and left alone:
- the accounts "Northstar Facebook (fixture)" and "Northstar Instagram (fixture)";
- their four slots;
- the pending approval "Publish image to Instagram Northstar Instagram (fixture) on 2026-11-23".

**Expendable slots for a live run:** Mon 30 Nov Facebook, then Wed 2 Dec, Fri 4 Dec, Mon 7 Dec and Wed 9 Dec (see `SOCIAL_MEDIA_DEMO.md`).

## Verification

**Media** (`social-media-assets/`, details in `manifest.json` and `creative-generation-results.md`):
- All images (Facebook, Instagram, 5 carousel slides and the Reel cover) are 1080×1350 or 1080×1920 RGB JPEGs, opened with Pillow.
- Reel: `ffprobe` gives H.264 High, yuv420p, 1080×1920, 30 fps, 15.5 s, plus AAC 48 kHz stereo. A full decode gave 465 frames with no errors. It played in Chrome (`currentTime` advanced).
- All nine files have different SHA-256 hashes.
- The Facebook and Instagram images differ in slot, pillar, headline and facts.

**Database state** (read-only query of the copy, 22 Nov): the states in the inventory above, 0 publications, and the campaign spent 0.00.

**Automated tests.** These are targeted tests only, not the full suite, run with in-memory SQLite and live HTTP blocked:

| Run | Files | Result |
|---|---|---|
| 22 Nov | 11 files: `test_growth_brand`, `test_growth_calendar`, `test_growth_api`, `test_growth_creative`, `test_growth_publishing`, `test_growth_release_gates`, `test_growth_attribution`, `test_growth_insights`, `test_meta_campaign_assembly`, `test_meta_graph_contract`, `test_ads` | **60 passed** (31 warnings, all about the test-only JWT key length) |
| 21 Nov, verbose | 5 files: Meta assembly, release gates, publishing, creative, attribution | **31 passed**, saved as `social-media-assets/fixture-test-output.txt` |

The full suite was not run for this task. The main demo's slide 7 states the last full-suite result.

**Recording.** `recording/social-media-and-ads-demo.mp4`:
- 6:02 (361.92 s), 1600×900, H.264 High, yuv420p, 25 fps, no audio.
- SHA-256 `c79089c1472aa9345438e4673ca95f06938ba8411ccc8958798d059974f6701a`; a full decode gives no errors.
- It was recorded with Playwright in installed Chrome against the copy, then converted with ffmpeg.
- **One edit:** from 2:50.4 to 2:58.7 Chrome's screencast stopped sending frames while the static "Facebook and Instagram images" viewer was on screen, so the raw video showed the Reel's last frame frozen. That interval now shows the dry-run capture of the same viewer, with the same two files from the copy's media endpoint (`recording/social-dry-run/16-images.png`). Nothing else was altered.
- The raw recording `social-media-and-ads-demo-raw.webm` is kept unedited.

**Screenshots** are in `screenshots/social-media/` (01–23 with sub-steps), plus the dry run in `recording/social-dry-run/`.

**Final read-only browser check** (`scripts/verify-final.mjs`, 22 Nov 2026), results in `screenshots/final-check/results.json`:
- 31 jury pages and 9 social pages load, show their expected text, and have 0 API errors and 0 broken images.
- All 7 creative images load at 1080×1350 from the copy's media endpoint, and the Reel plays from it.
- Both recordings, the exported Reel and the main demo's Reel play in Chrome. Both recordings were also played near their end.
- `manifest.json` was refreshed from the copy to show the current `approved` status. All file hashes are unchanged.

## The main jury demo is unchanged

| Check | Before (backup, 21 Nov 18:23 UTC) | Now (22 Nov) |
|---|---|---|
| leads / opportunities / campaigns | 16 / 12 / 3 | 16 / 12 / 3 |
| growth accounts / strategies / calendar items / creatives / assets | 2 / 1 / 20 / 4 / 5 | 2 / 1 / 20 / 4 / 5 |
| link clicks / publications / pending approvals | 1 / 0 / 15 | 1 / 0 / 15 |
| Reserved slot Thu 26 Nov | planned, no creative | planned, no creative |
| Kavya Rao's lead | working | working |
| audit_logs | 166 | 235 |

The 69 new audit rows are:
- 33 `autonomy.run` and 33 `discovery.run` (actor `ai`), written by the jury stack's own scheduler (beat);
- 3 `auth.login` (human) from today's `check-jury-demo.ps1` run, which signs in its three test users.

There are no business mutations.

Other checks:
- **Media:** all 78 files in the backup hash list are unchanged, including `recording/jury-walkthrough.mp4` (SHA-256 `10E543DB55A1CA850DE3FE48B0EC8A8ADC29C973AEE042D2C2EDDA17893FBE33`) and all screenshots.
- **Jury fixtures:** the campaign values file was kept in `scripts/`, so the jury's mounted `fixtures/` folder is as backed up.
- **Security checks** (`check-jury-demo.ps1`): 11/11 PASS (read-only user 403, other tenant 404, tenant names).

## Acceptance checklist (Part 17)

| Item | Status | Evidence |
|---|---|---|
| Existing jury application remains healthy | PASS | 3020/8022 return 200, containers healthy, check script 11/11 |
| Existing recording remains unchanged | PASS | `jury-walkthrough.mp4` hash identical; 78/78 media files unchanged |
| Facebook fixture account is visible | PASS | `/growth/accounts`, screenshot 01, video 0:22 |
| Instagram fixture account is visible | PASS | same page, screenshot 01b, video 0:39 |
| Brand facts are approved | PASS | Approved facts and colours. One claim is deliberately left unreviewed to show the gate (video 0:57). |
| Social strategy is ready | PASS | version 2 approved and in force (video 1:14) |
| 30-day calendar is visible | PASS | 30 new slots (video 1:35) |
| Facebook JPEG renders | PASS | `facebook-post.jpg`, 1080×1350 |
| Instagram JPEG renders | PASS | `instagram-post.jpg`, 1080×1350 |
| Facebook and Instagram posts have genuinely distinct content | PASS | Different pillar, headline, facts, caption and hash (video 2:50) |
| Instagram carousel renders | PASS | 5 slides, inside the 4–6 target; 5 is the renderer's maximum (video 2:58) |
| Instagram Reel MP4 plays | PASS | ffprobe, full decode, Chrome playback (video 2:35) |
| Captions and hashtags appear | PASS | Studio cards and `captions-and-hashtags.md`; marked "Written by: Deterministic" |
| Media quality checks are visible | PASS | Studio "Checks for image/reel" (video 2:12–2:35) |
| Creative review and approval work | PASS | Reel approved on camera (3:16); the Nov 27 creative is left in review for a live approval |
| Scheduling or guarded publication behaviour is demonstrated | PASS | Schedule, then inbox request, then approval, then the fixture gate: "Nothing was published" (3:26–3:59); 0 publications |
| Existing mock-provider execution is shown only where actually supported | PASS | No publish result is simulated in the app. Provider behaviour (Facebook photo, Instagram image, Reel processing, one post per approval) is shown only in tests with a scripted Meta client. **Live publishing: BLOCKED (by design)** |
| Meta campaign proposal can be created or inspected | PASS | Created through the UI drawer; list and detail pages (4:10–4:29) |
| Paused campaign assembly has fixture evidence | PASS | 7 tests in `test_meta_campaign_assembly.py` (all PAUSED, never ACTIVE). **In-app assembly and real Meta ads: BLOCKED (by design)**; the stored blocker is shown |
| Attribution/CRM journey can be demonstrated | PASS | Tracking link, then form, then lead Meera Iyer with source, channel and UTM (5:00–5:16). Paid-ad attribution is in the fixture test only |
| Social-media recording or verified fallback is available | PASS | `social-media-and-ads-demo.mp4` (6:02) and the screenshots |
| Existing Revenue OS jury walkthrough still works | PASS | Health, check script, reserved actions intact (slot planned, Kavya working). The jury UI was not re-walked click by click tonight; the recording `jury-walkthrough.mp4` remains the fallback |

## Blocked by design, with fallbacks

| Item | Why | Fallback shown |
|---|---|---|
| Real Facebook or Instagram publishing | No Meta App Review, token or public HTTPS media; `SOCIAL_GROWTH_PUBLISH_MODE=disabled` | Guarded publish attempt and the fixture block; publishing tests with a scripted client |
| Real Meta ads (assembly, activation, spend) | No ad account or `ads_management` token; `META_ADS_MODE=disabled`; the demo scope blocks external effects | Proposal and stored blocker; 7 assembly tests |
| Reach, impressions, engagement, GA4 sessions | Nothing was published; GA4 disabled | Reporting shows "Unavailable", never zero or invented |
| AI-written captions | No model configured, and no paid AI allowed | Deterministic captions, labelled as such |

## Known limitations

- The image button always reads "Learn more", and Facebook uses the 4:5 portrait card. The Reel is silent. Carousels have at most 5 slides.
- The public enquiry form shows the AGRAYIAN brand mark.
- Tracking and media links in the copy point at `localhost:8032` and work only while the copy runs.
- The copy has no beat, so a scheduled item stays "scheduled" until someone acts on it.

## Files added for this demo

- **Docs:** `SOCIAL_MEDIA_DEMO.md`, `CREATIVE_GENERATION_DEMO.md`, `META_ADS_DEMO.md` and this file.
- **Appended sections:** in `JURY_QA.md` (24 social Q&As) and `PRESENTATION_OUTLINE.md` (add-on slide 6b). The existing content is unchanged.
- **Copy:** `docker-compose.social.yml`, `start-social-demo.ps1`, `stop-social-demo.ps1`.
- **Scripts:** `scripts/social-setup.py`, `social-steps.mjs`, `social-export.py`, `record-social.mjs`, `social-campaign.json`, `social-enquiry.json`, `social-recording.json`.
- **Outputs:**
  - `social-media-assets/`: 9 media files, `manifest.json`, three result notes and the test output;
  - `screenshots/social-media/`;
  - `recording/social-media-and-ads-demo.mp4`, the raw webm and `recording/social-dry-run/`.

No product code, migration or OpenAPI schema was changed for this demo. `git status` shows only `jury-demo/` as new, plus tracked edits that predate this work and were left as they were:
- the 17–18 Nov uncommitted 049B work;
- the 21 Nov 21:29 display fixes from the main jury preparation.

Nothing was committed or pushed.
