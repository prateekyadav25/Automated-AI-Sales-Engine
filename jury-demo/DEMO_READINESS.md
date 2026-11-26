# Demo readiness — AGRAYIAN Autonomous Revenue OS

Status checked on Saturday 21 Nov 2026, about 11 PM IST, on this laptop.

## Answers

| Question | Answer |
|---|---|
| First URL to open | http://localhost:3020/login |
| Account | `admin@northstar.demo` (Tenant Admin "Aditi Rao"). The password is in `DEMO_START.md`. Clear the pre-filled `admin@agrayian.demo` first. |
| Does login work? | Yes. Verified tonight through the browser (recording, 21 screenshots, 49-route check) and through the API (`check-jury-demo.ps1`, all 11 checks PASS). |
| Workflow verified end to end | Northstar Digital Services: ICP and markets → Social Growth strategy, calendar, rendered image and Reel → tracked enquiry (Kavya Rao, Bluepeak Logistics) → lead score and qualification → approval → opportunity → quote → acceptance → close-won → customer and onboarding → audit, RBAC and tenant isolation. All records are fictional and labelled as sample data. |
| Screens that rely on fixture data | Social accounts, market signals, accounts, the Bluepeak opportunity, quote, acceptance and close-won, and the fixture sale on Performance (kept out of real totals). See the table below. |
| Recording | `jury-demo\recording\jury-walkthrough.mp4`: 10 min 11 s, H.264, 1600×900, 24 MB. It plays and decodes with 0 errors (ffprobe/ffmpeg). |
| Safe restart possible? | Yes. `stop-jury-demo.ps1` stops the containers without removing volumes; `start-jury-demo.ps1` starts them again and waits until the API and web are healthy. The stack was rebuilt and restarted tonight and the Northstar data was still there. |
| What to avoid clicking | See "Do not click" below. |

## Which stack to use

| Stack | Ports | Use it? |
|---|---|---|
| Jury demo (`agrayian-jury`, disposable database, Alembic 048) | web 3020, API 8022 | **Yes — present from this one.** |
| Existing demonstration (`salesengine`, Alembic 046, real data) | web 3000, API 8002 | No. Not stopped, rebuilt or migrated tonight; still running. |
| Staging (`agrayian-staging`, Alembic 048, 049B work) | web 3010, API 8012 | No. Not touched tonight; still running. |

Every external provider in the jury stack is set to mock or disabled, and its ports listen on 127.0.0.1 only.

## Workflow classification

**Works live locally** (real application code, real database writes, mock providers where a provider is involved)
- Sign-in, tenant-scoped navigation, the tenant name in the sidebar.
- Market scoring (rules-v1) and its explanations.
- Social Growth: **Produce creative** renders an image with Pillow (Reels with FFmpeg) and runs the quality and sensitive-term gates.
- Public enquiry form: creates the lead, account and contact, scores the lead and queues an acknowledgement for approval. Verified tonight with Arjun Desai. It takes about 13 seconds.
- Decision inbox: approving an acknowledgement records a send through the **mock** email adapter.
- Deal risk **Rescore book** (rules-v1, idempotent).
- AI research workspace: supervisor routing, registered tools with permission checks, knowledge citations. The LLM itself is a labelled mock.
- RBAC (read-only user gets HTTP 403), tenant isolation (other tenant gets HTTP 404 and 0 search results), audit trail.

**Works with fixture data** (created tonight by `fixtures\northstar_story.py` through the application's services; labelled fixture or sample)
- Instagram and Facebook accounts ("Fixture (not live)").
- Market signals ("labeled mock").
- Accounts, the Bluepeak opportunity, quote, manual acceptance, close-won, customer, onboarding plan and checklist evidence.
- Performance: tracked click, enquiry, qualified lead and won purchase; fixture sales INR 25,22,250 "Kept out of real totals".

**Read-only in the demo**
- Connections (Live 0, Mock 7), AI & model governance (training gated at 200 samples / 40 positives), Autonomy & policies, Execution centre, People & access.

**Blocked (disabled by design, not attempted)**
- Meta publishing and insights (needs App Review and credentials), GA4 (shows "Unavailable"), real email, calendar, WhatsApp and voice, LinkedIn/Meta ads, paid discovery, website analysis, payments and e-signature.

**Not suitable for this sample data (left out of the script)**
- Forecast and Campaign attribution (empty for the current period), Playbooks ("Active journeys 0"), customer health score ("Insufficient evidence"), Security page.

## Current data state

- Leads: 6 (Kavya Rao, Arjun Desai and four sample accounts' contacts). Weighted pipeline ₹18,42,000; open pipeline ₹32,10,000; 1 won.
- Decision inbox: 5 pending (acknowledgements for Kavya, Arjun, Sneha, Rohit, and "Publish image to Instagram … on 2026-11-23"); 3 approved (Saffron and Tidewater acknowledgements, Bluepeak close-won).
- Calendar: next "planned" slot is Thursday 26 Nov, Instagram image. Two Facebook creatives await review (23 and 25 Nov).
- `screenshots\creatives\instagram-image-approved-1080x1350.jpg` and `facebook-image-needs-review-1080x1350.jpg` are byte-identical: both slots use the same pillar, headline and facts, and the renderer is deterministic.

Each rehearsal of the live steps consumes one planned slot and one pending acknowledgement. After a rehearsal, use the next planned slot and approve Sneha or Rohit instead of Kavya.

## Do not click

- **Analyze website**, **Plan the next 30 days**, **Create grant**, **Schedule** on the Reel, **Approve creative** on the flagged Facebook items.
- **Approve** on "Publish image to Instagram…".
- **Pause automation**, **Emergency stop**, **Disable Autopilot**, **Run now**.
- **Refresh mock providers** and **Recalculate** on market pages (harmless, but they change timestamps).
- On the opportunity: **Summarize**, **Edit**. On the customer: **Mark churned**, the lifecycle dropdown, **New quote**.
- Forecast and Campaign attribution (empty for this data).

## Verification run tonight

- `check-jury-demo.ps1`: 11/11 PASS (health, tenant name, RBAC 403, cross-tenant 404, cross-tenant search 0).
- `scripts\verify-pages.mjs`: 49/49 routes rendered with 0 API errors. The one recorded problem is the expected 401 from `/auth/refresh` on the login page before sign-in. The Execution centre shows about 20 s in `results.json` because it polls every 5 s and the script waits for network idle; the page itself renders normally.
- `scripts\shoot-final.mjs`: 21 numbered screenshots in `screenshots\final\`, checked visually.
- API reads confirmed the walkthrough's values: 5 pending decisions, weighted pipeline 1,842,000, three deal-risk rows at 52, next planned slot 26 Nov, and the copilot reply for "Research account Bluepeak Logistics" (MOCK, Bluepeak tool observation, Northstar knowledge citation).
- Automated API tests (pytest, SQLite mode, mock providers): 416 tests, 381 passed, 16 skipped, 19 failed. A clean checkout of the last commit (55fa4eb) fails the same 19. 11 pass when run on their own and fail only after other test files; 4 check a demonstration scope whose fixed October 2026 expiry date has passed; 4 were not investigated.

## Known limitations to state honestly

- The LLM is a labelled mock; replies start with "[MOCK LLM]".
- No live Meta, GA4, email, calendar, voice, payment or e-signature provider is connected.
- The public enquiry form header and the mock email signature show the platform name (AGRAYIAN AI LABS), not the tenant's.
- The opportunity header shows "currency unknown" for the pipeline amount (the quote itself is INR).
- The image template truncates long headlines with "…".
- Onboarding evidence has no UI form; it was recorded through the API.
- The Studio lists only creatives awaiting review; approved ones are in `screenshots\creatives\`.

## Source changes made tonight (demo fixes only)

These are separate from the uncommitted 049B edits in the same working tree. Commit them on their own.

- `apps/api/app/schemas/auth.py` and `apps/api/app/services/auth.py`: the login response includes `tenant_name`.
- `packages/types/src/index.ts`: optional `tenant_name` on `TokenUser`.
- `apps/web/src/components/shell.tsx`: the sidebar shows the signed-in tenant's name instead of a hardcoded "AGRAYIAN AI LABS".
- `apps/web/src/app/(app)/commercial/quotes/[id]/page.tsx`: the quote paper is headed with the tenant's name.
- `apps/web/src/app/(app)/strategy/page.tsx`: fixed the markets request path (`/api/v1/market`).

`packages/types/openapi.json` and `src/generated.ts` were not regenerated, so the CI OpenAPI drift check will flag `tenant_name`. Run `python scripts/generate_openapi.py` when committing, after deciding what to do with the 049B changes.

The Aikido security scan could not run: it requires signing in to Aikido.
