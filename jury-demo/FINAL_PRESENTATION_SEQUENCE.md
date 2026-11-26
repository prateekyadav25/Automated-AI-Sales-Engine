# Final presentation sequence — 15 minutes

One script for the jury. It combines the main Revenue OS walkthrough (`DEMO_WALKTHROUGH.md`, jury app on **3020**) with the social media and advertising demo (`SOCIAL_MEDIA_DEMO.md`, disposable copy on **3030**). Every route and record below was opened on 22 Nov 2026 by the read-only check `scripts/verify-final.mjs`: 40 pages, 0 API errors, images loaded, and all videos play (`screenshots/final-check/`).

All companies and people are fictional sample data for **Northstar Digital Services**.

## What is real, what is fixture or mock

| Runs for real on this laptop | Fixture (sample, labelled) | Mock (labelled) | Not connected or unverified |
|---|---|---|---|
| Database, APIs, permissions, tenant isolation, audit trail | Facebook and Instagram accounts | LLM wording (`[MOCK LLM]`) | Facebook/Instagram publishing |
| Market and lead scoring (rules), quote maths, weighted pipeline | Meta ad assembly (proven in automated tests with a scripted Meta client) | E-mail send ("mock-email") | Meta Ads API, ad spend |
| Image rendering (Pillow), Reel rendering (FFmpeg), quality checks | Commercial acceptance and "fixture sales" | Market signals (10 labelled mock) | GA4 |
| Strategy, calendar, approvals, scheduling, publish gate | | | Payments, e-signature, usage/support/finance data |
| Tracking link, enquiry form, CRM lead, opportunity, close-won, onboarding | | | |

Say it once at the start and once at the end: *"Everything you see runs locally. Anything that would reach the outside world is a labelled fixture or mock, by design."*

## Before the jury arrives (10 minutes, not timed)

1. Start Docker Desktop, then run in PowerShell from the repository root:
   ```powershell
   powershell -ExecutionPolicy Bypass -File jury-demo\start-jury-demo.ps1
   powershell -ExecutionPolicy Bypass -File jury-demo\start-social-demo.ps1
   powershell -ExecutionPolicy Bypass -File jury-demo\check-jury-demo.ps1    # expect "All checks passed."
   ```
2. In Chrome at 100% zoom, with a window of at least 1600×900, open two tabs:
   - **Tab 1 (main demo):** http://localhost:3020/login. Clear the pre-filled e-mail, then sign in as `admin@northstar.demo`. The sidebar must read **NORTHSTAR DIGITAL SERVICES**.
   - **Tab 2 (social copy):** http://localhost:3030/login, with the same account.
   - The password is in `DEMO_START.md`. Sign in **once** per tab, because there is a limit of 10 sign-ins per 15 minutes.
3. Open File Explorer at `jury-demo\social-media-assets\`.
4. Open both recordings in a media player, paused at 0:00, as fallbacks:
   - `recording\jury-walkthrough.mp4` (10:11);
   - `recording\social-media-and-ads-demo.mp4` (6:02).
5. Have `PRESENTATION_OUTLINE.md` ready, for slide 1 (title) and slide 4 (architecture).

**One-time live actions used in this sequence:**
- In the copy: **Produce creative**, **Approve creative**, **Schedule** and the publish **Approve**, all on the Mon 30 Nov 14:00 Facebook slot.
- In the main demo: **Approve** on Kavya Rao's acknowledgement.

The main demo's own "Produce creative" slot (Thu 26 Nov) and its optional enquiry are **not** used, so they stay available as backups.

## Timing

| # | Segment | Where | Start | Length |
|---|---|---|---|---|
| 1 | Project overview | Tab 1 | 0:00 | 1:00 |
| 2 | Market intelligence | Tab 1 | 1:00 | 1:15 |
| 3 | Social media management | Tab 2 | 2:15 | 1:15 |
| 4 | Content generation (live) | Tab 2 | 3:30 | 1:15 |
| 5 | Carousel and Reel | File Explorer | 4:45 | 1:00 |
| 6 | Posting and scheduling (live) | Tab 2 | 5:45 | 1:15 |
| 7 | Meta campaign proposal | Tab 2 | 7:00 | 1:00 |
| 8 | Lead capture and approval (live) | Tab 2, then Tab 1 | 8:00 | 1:45 |
| 9 | Sales pipeline and quote | Tab 1 | 9:45 | 1:30 |
| 10 | Customer onboarding | Tab 1 | 11:15 | 1:00 |
| 11 | Technical architecture | Slide, then Tab 1 | 12:15 | 2:00 |
| 12 | Close: real vs fixture, next steps | Slide | 14:15 | 0:45 |

**If you are running late,** skip the Brief in segment 4, the drawer in segment 7, the Models page in segment 11, and play only 8 seconds of the Reel.

---

## 1. Project overview — 0:00 to 1:00

- **Where:** Tab 1, http://localhost:3020/ (Command Centre).
- **Clicks:** point at the sidebar header, then the four tiles, then scroll to **Decisions that move revenue**.
- **The jury sees:**
  - Qualified pipeline **₹18,42,000**;
  - Accepted business **1**;
  - Decisions due **5**.
- **Say:**
  - "AGRAYIAN Autonomous Revenue OS: one multi-tenant system from market intelligence to an onboarded customer."
  - "AI agents do the routine work; a person approves anything that sends, spends or commits."
  - "₹18,42,000 is ₹4.5L×20% + ₹18L×60% + ₹9.6L×70%. It is calculated by code, not by AI."
- **Fallback:** jury recording 0:00.

## 2. Market intelligence — 1:00 to 2:15

- **Where:** Tab 1, in this order:
  - **Strategy & Intelligence → Revenue strategy** (`/strategy`);
  - **Market overview** (`/market`);
  - **Inspect brief** on "Maharashtra manufacturing cloud adoption" (`/market/e5d7de96-6490-499a-8cc0-6d4e65d7a93c`).
- **The jury sees:**
  - ICP "Mid-market logistics and manufacturing IT modernisation";
  - 2 markets, "15 fresh relevant signals, 10 labeled mock", "Scored with rules-v1";
  - eight scored dimensions with a **Deterministic** badge.
- **Say:**
  - "The ideal customer profile is structured data reused by scoring and qualification."
  - "Market scores are rules with visible reasons."
  - "The signals come from labelled mock providers. No paid data was used."
- **Avoid:** **Refresh mock providers**, **Recalculate**.
- **Fallback:** jury recording ≈0:45.

## 3. Social media management — 2:15 to 3:30

- **Where:** Tab 2 (http://localhost:3030), **Social Growth**:
  1. **Accounts** (`/growth/accounts`): "Northstar Digital Services — Facebook" (Mon/Wed/Fri 10:00–18:00) and "— Instagram Professional" (Tue/Thu/Sat/Sun 11:00–20:00). Both have daily cap 1, the Asia/Kolkata time zone and the label **fixture**.
  2. **Brand intelligence** (`/growth/brand`):
     - set **Filter facts** to "Needs review" to show the unreviewed claim "saves clients 20 hours … every week";
     - then set it to "Color" to show Navy #0B1F3A, Cyan #0E7490 and White #FFFFFF, all approved.
  3. **Strategy & calendar** (`/growth/calendar`): "In force: version 2 · approved", CTA "Request a Demo", the **Pillars** section, then **Calendar (50)**.
- **Say:**
  - "One business can manage several pages and accounts, each with its own posting rules."
  - "An unreviewed claim can never reach a post."
  - "The strategy went draft, review, approved. 'Plan the next 30 days' produced 30 slots, 13 Facebook and 17 Instagram. Nothing is published by planning."
  - "These accounts are fixtures: they can never reach Meta."
- **Avoid:** **Plan the next 30 days**, **Approve version**, **Skip**.
- **Fallback:** social recording 0:22–1:48.

## 4. Content generation, live — 3:30 to 4:45

- **Where:** Tab 2, **Strategy & calendar**, scroll the calendar to **Monday, Nov 30**.
- **Clicks:**
  1. On **02:00 PM Facebook · Northstar Digital Services — Facebook · Service Education**, click **Produce creative**. Do **not** use the 07:00 PM "Northstar Facebook (fixture)" slot; it is older rehearsal data.
  2. Wait about 5 seconds. The slot shows "Now draft." and becomes **creative ready**.
  3. Open the **Creative studio** tab (`/growth/studio`) and find the new "Facebook image · Northstar Digital Services — Facebook" card for 30 Nov.
- **The jury sees:**
  - **Fixture (not live)**, `draft`, `passed`, **Written by: Deterministic**;
  - the caption with hashtags and the tracking link;
  - caption checks, **Facts used** with sources, and image checks.
- **Say:**
  - "The image was rendered on this laptop with Pillow from the approved brand facts and colours. Contrast and clipped text are checked."
  - "No language model is configured, so the caption comes from a deterministic template, and it says so. Hashtags come only from approved themes."
- **If that slot is already used,** produce on Wed 2 Dec, then Fri 4 Dec, Mon 7 Dec or Wed 9 Dec, always the 02:00 PM "Northstar Digital Services — Facebook" slot.
- **Fallback:** social recording 1:58–2:35.

## 5. Carousel and Reel — 4:45 to 5:45

- **Where:** File Explorer, `jury-demo\social-media-assets\`.
  1. Double-click `instagram-reel.mp4` and let it play (15.5 s, five slides).
  2. Open `facebook-post.jpg`, then `instagram-post.jpg`.
  3. Open `carousel-01.jpg` and use the arrow keys through `carousel-05.jpg`.
- **Say:**
  - "The Reel is 1080×1920 H.264 at 30 fps with a silent AAC track, built by FFmpeg locally."
  - "The Facebook post 'Automate Repetitive Business Tasks' and the Instagram post 'Turn Business Data Into Decisions' come from different pillars and facts."
  - "The carousel has five slides, this renderer's maximum."
  - "These are the exact bytes stored in the application. The hashes are in `manifest.json`."
- **Fallback:** social recording 2:35 (Reel), 2:50 (both images), 2:58 (carousel).

## 6. Posting and scheduling, live — 5:45 to 7:00

- **Where:** Tab 2.
  1. In **Creative studio**, on the new 30 Nov card, type a **Review note** ("Checked against the approved facts and the brand palette.") and click **Approve creative**.
  2. In **Strategy & calendar**, on the same Mon 30 Nov 02:00 PM slot, click **Schedule**. The slot shows **scheduled**: "No execution grant covers this platform. A person must approve this post in the decision inbox."
  3. Go to **Autopilot → Decision inbox**. On **"Publish image to Facebook Northstar Digital Services — Facebook on 2026-11-30"**, click **Approve**. The card turns **approved**: "A fixture account never reaches Meta. Nothing was published."
- **Say:**
  - "Three gates: the creative is approved, the exact post is approved, and then the execution gate."
  - "Scheduled is not published, and approved is not published. Publishing mode is disabled and the account is a fixture."
  - "One approval exists per item and content hash, so it cannot post twice."
  - "Live Meta publishing is proven only in automated tests with a scripted Meta client."
- **Avoid in this inbox:**
  - any **Acknowledge …** card (the copy has them too);
  - the older "Publish image to Instagram Northstar Instagram (fixture) on 2026-11-23" request.
- **Fallback:** social recording 3:16–4:09.

## 7. Meta campaign proposal — 7:00 to 8:00

- **Where:** Tab 2, **Marketing → Campaigns** (`/campaigns`).
  1. Show "Northstar — Business Automation Campaign": meta, draft, ₹500, spent ₹0.
  2. Optionally click **New campaign**, set **Channel** to "Meta" to show the drawer, then click **Cancel**.
  3. Click the campaign name (`/campaigns/73f3ed4d-8642-4543-8b7b-7ce0cd93ab81`): "INR ₹500 · Not authorization to spend", "Recorded spend: Not recorded", "Impressions: Not read back", "Activation: Not activated".
  4. Scroll to **Assembly** to show the blocker "Ads stay outside this demonstration. No campaign was sent to Meta."
- **Say:**
  - "A proposal is not permission to spend."
  - "Assembly would create Campaign → Ad set → Ad creative → Ad, all **paused**. Seven automated tests prove that with a scripted Meta client, never ACTIVE."
  - "Activation needs a manager approval and spend limits. No real ad account is connected."
- **Avoid:** **Save** in the drawer (it creates a duplicate).
- **Evidence:** `social-media-assets\meta-campaign-fixture-results.md`.
- **Fallback:** social recording 4:10–4:59.

## 8. Lead capture and approval, live — 8:00 to 9:45

- **Tab 2:** **Sales → Leads → Meera Iyer** (`/leads/96304852-81a7-4c9e-98fe-eea1a9f699d9`). Scroll to **Lead context**, which shows Source **social_post** and Channel **facebook**.
  - "She clicked the Facebook post's tracking link and submitted the 'Request a Demo' form. The click was made by an automated browser, so it is flagged as a bot and excluded from counts."
- **Tab 1:** **Marketing → Inbound acquisition** (`/acquisition`), then **Sales → Leads → Kavya Rao** (`/leads/c60d3c2e-3c35-461f-9fcc-19eb5ed5f492`):
  - score **48** (ICP 25, Persona 8, Company 8, Trigger 2, Timing 5);
  - four `self_reported` facts;
  - workflow `lead_intake` in `WAITING_FOR_APPROVAL`.
- **Tab 1:** **Autopilot → Decision inbox** (`/automation/approvals`). On **"Acknowledge kavya.rao@bluepeak-logistics.example"**, click **Approve** (one time only). The note reads "Provider mock-email recorded send …".
  - If Kavya was already approved, approve Sneha Pillai or Rohit Kulkarni instead.
- **Say:**
  - "The source travels from the post into the CRM."
  - "The score is deterministic and explained. Self-reported facts never qualify a lead on their own."
  - "Autopilot drafted the acknowledgement, and a person approved the exact message. The e-mail provider is a labelled mock, so nothing leaves the laptop."
- **Avoid:** **Pause automation**, **Emergency stop**, **Run now**, and the "Publish image to Instagram…" request.
- **Fallback:** social recording 5:00–5:36; jury recording ≈3:55 (acquisition) and ≈5:05 (approval).

## 9. Sales pipeline and quote — 9:45 to 11:15

- **Where:** Tab 1.
  1. **Sales → Opportunity pipeline** (`/pipeline`) shows:
     - discovery ₹4,50,000 (Kestrel Auto);
     - proposal ₹18,00,000 (Orbit Cold Chain);
     - negotiation ₹9,60,000 (Tidewater Freight);
     - closed won ₹18,00,000 (Bluepeak).
  2. Click **Bluepeak Logistics - Managed Cloud Operations** (`/opportunities/422283e5-b0ec-4e20-9756-a75b80cfadf2`): closed won, Quote version 1 accepted, INR 2522250.00, discount 5%, tax 18%.
  3. **Commercial → Quotes & catalog**, then quote **fb5b0b2a** (`/commercial/quotes/fb5b0b2a-18f3-4ca0-b026-071dd5f5773a`): total **INR 25,22,250**, Acceptance manual, Payment **Not recorded**.
- **Say:**
  - "Prices come from the approved catalog: 12 × ₹1,50,000 + ₹4,50,000 = ₹22,50,000, minus 5%, plus 18% tax, gives ₹25,22,250. Code calculates it, not the model."
  - "Acceptance is recorded manually as sample evidence, not provider-verified."
- **Avoid:** **Summarize**, **Edit**, **New quote**.
- **Fallback:** jury recording ≈6:20–8:00.

## 10. Customer onboarding — 11:15 to 12:15

- **Where:** Tab 1.
  1. **Customers → Customer portfolio → Bluepeak Logistics** (`/customers/dc5b0ae3-0bd1-4acb-888a-e54eae780e67`):
     - NEW CUSTOMER, Health "Insufficient evidence";
     - Usage, Support and Finance **NOT CONNECTED**, Commercial **Fixture**;
     - the onboarding checklist.
  2. **Onboarding** (`/onboarding`): "Bluepeak Logistics · open".
- **Say:**
  - "Close-won created the customer, the onboarding plan and the first task automatically. It does not collect payment or sign a contract."
  - "Onboarding cannot complete without evidence."
- **Avoid:** **Mark churned** and the lifecycle dropdown.
- **Fallback:** jury recording ≈7:35–8:25.

## 11. Technical architecture — 12:15 to 14:15

- **Slide 4** of `PRESENTATION_OUTLINE.md` (45 s):
  - Next.js, then FastAPI, then auth, permission check, service, repository, then PostgreSQL with row-level security;
  - Celery workers;
  - provider adapters;
  - Pillow and FFmpeg rendering.
- **Tab 1:**
  - **Settings → Connections** (`/admin/integrations`): Live channels 0, Mock channels 7, each labelled MOCK.
  - **Audit trail** (`/admin/audit`): `commercial.close_won`, `auth.login` and others, each with an actor badge (human or AI).
  - Optionally **AI & model governance** (`/models`): models stay in DATA_COLLECTION until there are 200 samples with 40 positives.
- **Optional live proof (15 s):** run `check-jury-demo.ps1`. It shows the read-only user refused (403) and another tenant unable to see Northstar data (404).
- **Say:**
  - "The LLM never touches the database. It calls approved tools, and each tool checks a permission."
  - "Every row carries its tenant id, every mutation is audited, and workflows are persisted, not held in memory."
  - "60 targeted social, creative, publishing, attribution and Meta tests pass. The full-suite status is on slide 7."
- **Fallback:** jury recording ≈8:25–10:11.

## 12. Close — 14:15 to 15:00

- **Say:**
  - "Everything you saw executed locally: scoring, rendering, approvals, attribution, quote maths and onboarding."
  - "The social accounts and Meta ads are fixtures; e-mail and LLM wording are mocks. Real Meta publishing and ads need Meta App Review, a real ad account and public HTTPS hosting. That is the next step, and it is configuration plus approval, not a rewrite."
  - "No reach, clicks, spend or ROI are claimed, because nothing was published or spent."
- **Questions:** `JURY_QA.md` (11 main answers plus 24 social and advertising answers).

---

## If something goes wrong

| Problem | Do this |
|---|---|
| "Too many requests" at sign-in | Don't retry. Play the matching recording timecode, and come back after 15 minutes. |
| Sidebar shows AGRAYIAN AI LABS | You used the pre-filled account. Sign out and sign in as `admin@northstar.demo`. |
| 3030 doesn't load | Run `start-social-demo.ps1`, or play `social-media-and-ads-demo.mp4` for segments 3–8. |
| 3020 doesn't load | Run `start-jury-demo.ps1`, or play `jury-walkthrough.mp4`. |
| **Produce creative** shows "needs review" | Say: "the quality or claim check sent it to a person." Approve it in the studio as normal, or use the next expendable slot. |
| A page shows a skeleton for more than 10 s | Refresh once, then use the recording. |

## Files to have open

- `jury-demo\FINAL_PRESENTATION_SEQUENCE.md` (this file)
- `jury-demo\PRESENTATION_OUTLINE.md` (slides 1, 4 and 7)
- `jury-demo\social-media-assets\` (Reel, images, carousel, `captions-and-hashtags.md`, `meta-campaign-fixture-results.md`)
- `jury-demo\recording\jury-walkthrough.mp4` and `jury-demo\recording\social-media-and-ads-demo.mp4`
- `jury-demo\JURY_QA.md`
