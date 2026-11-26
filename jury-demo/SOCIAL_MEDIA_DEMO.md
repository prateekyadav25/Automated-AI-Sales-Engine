# Social media and advertising demo — presenter walkthrough

This is an **add-on** to the main jury demo. It runs in a **separate, disposable copy** of the jury workspace, so nothing here can change the main demo at http://localhost:3020 or its reserved actions:
- the Thu 26 Nov "Produce creative" slot;
- Kavya Rao's acknowledgement (fallbacks Sneha and Rohit);
- the optional enquiry.

| | |
|---|---|
| URL | **http://localhost:3030/login** (copy). The API is http://localhost:8032. |
| Start / stop | `powershell -ExecutionPolicy Bypass -File jury-demo\start-social-demo.ps1` / `stop-social-demo.ps1` |
| Sign in | `admin@northstar.demo`, with the same seed password as the jury demo (see `DEMO_START.md`). Replace the pre-filled e-mail. |
| Role | Tenant admin of Northstar Digital Services. Leave the "Revenue manager" preview selector in the top bar as it is. |
| Data | Fictional tenant Northstar Digital Services (IT services for Indian SMEs). The brand facts are operator-entered SAMPLE facts. There are two fixture accounts, strategy version 2, a 30-day calendar, four approved creatives, one creative still in review, a Meta campaign proposal and one fictional enquiry (Meera Iyer). |
| Live or fixture | Everything runs locally against the copy's database. The accounts are **fixtures** and can never reach Meta. These are set in the copy: `SOCIAL_GROWTH_PUBLISH_MODE=disabled`, `META_ADS_MODE=disabled`, `LLM_PROVIDER=mock`. No external call, publish, ad spend or paid AI happens. |
| Recording | `recording/social-media-and-ads-demo.mp4` (6:02, 1600×900). The main `recording/jury-walkthrough.mp4` is unchanged. |
| Related | `CREATIVE_GENERATION_DEMO.md`, `META_ADS_DEMO.md`, `SOCIAL_MEDIA_READINESS.md`, `social-media-assets/` |

**Sign-in limit.** The API allows 10 sign-ins per 15 minutes for one e-mail. Sign in once and stay signed in. If you see "Too many requests", wait 15 minutes, or play the recording from the matching timecode.

## The 20 steps

Steps 10–16 change data in the copy, and each uses an **expendable** calendar slot. The first live run uses **Mon 30 Nov, Facebook, Service Education**. If that slot has already been used (it no longer shows "Produce creative"), use the next one:
1. Wed 2 Dec, Facebook, Workflow Automation
2. Fri 4 Dec, Facebook, AI for Business
3. Mon 7 Dec, Facebook, Data Dashboards
4. Wed 9 Dec, Facebook, Digital Transformation

Every application interaction below was run in the browser during preparation, on these pages and buttons (the live production used the Fri 27 Nov slot). The same flow is in the recording. Steps 12–13 open the exported files, because approved creatives leave the studio's review queue.

| # | Where / click | What the jury sees | What to say | Video |
|---|---|---|---|---|
| 1 | Open http://localhost:3030/login and sign in | Sidebar: "Northstar Digital Services · Revenue workspace" | "This is a disposable copy of the jury workspace, used only for the social media and advertising part." | 0:00 |
| 2 | Sidebar **Social Growth** → Command center (`/growth`) | Brand overview, connected accounts, calendar, studio, enquiries | "One tenant, one place: brand facts, accounts, calendar, creatives and the enquiries they produce." | 0:13 |
| 3 | **Accounts** tab (`/growth/accounts`), scroll to "Facebook · Northstar Digital Services — Facebook", then the Instagram one | Each card shows **fixture**, posting days, window, time zone Asia/Kolkata, daily cap 1, status and permissions | "Two accounts, each with its own rules. Facebook posts Mon/Wed/Fri 10:00–18:00, Instagram Tue/Thu/Sat/Sun 11:00–20:00. They are fixtures: simulated and never connected to Meta." | 0:22 |
| 4 | **Brand intelligence** (`/growth/brand`). Under "Facts", set **Filter facts** to "Needs review" | The audience note and the claim "saves clients 20 hours of manual work every week" are unreviewed | "Facts keep their evidence. An unreviewed claim can never reach a caption. A person must approve it first." | 0:47 (filter 0:57) |
| 5 | Set **Filter facts** to "Color" | Navy #0B1F3A, Cyan #0E7490, White #FFFFFF, all approved | "Approved colours drive the templates. Contrast is checked automatically." | 1:05 |
| 6 | **Strategy & calendar** (`/growth/calendar`) | "In force: version 2 · approved". Objective, CTA "Request a Demo", enquiry form "Northstar — Request a Demo", audiences | "The strategy was drafted, reviewed and approved as version 2. Its objective is awareness plus demonstration enquiries." | 1:14 |
| 7 | Scroll to **Pillars** | Five pillars; cadence per account (Facebook image 3 a week; Instagram 2 image, 1 carousel, 1 reel) | "Five pillars, and each account has its own format mix." | 1:25 |
| 8 | Scroll to **Calendar (50)** | 30 new slots for the two new accounts (13 Facebook at 14:00, 17 Instagram at 15:30), plus the older rehearsal slots of "Northstar Facebook/Instagram (fixture)" | "'Plan the next 30 days' filled each account's window. Nothing was published. The other two fixture accounts are from the earlier rehearsal, so this tenant actually has four accounts." | 1:35 |
| 9 | On **Monday, Dec 14 · Facebook · Northstar Digital Services — Facebook**, click **Brief** | Why the pillar was chosen, the approved facts it may use (with sources), the repetition check, "insufficient evidence" for performance weighting | "Every slot explains itself. The choice is deterministic: no model picks facts or numbers." | 1:48 |
| 10 | Scroll up to **Monday, Nov 30 · Facebook**, click **Produce creative** | After about 5 s: "Now draft." The slot becomes **creative ready**: "Waiting for a person to approve the creative." | "The image was rendered on this laptop from the brand template and approved facts. The caption is a deterministic template, because no language model is configured." | 1:58 |
| 11 | **Creative studio** (`/growth/studio`), find "Facebook image · Northstar Digital Services — Facebook · v1" for Nov 30 | "Fixture (not live)", "draft", "passed", Written by **Deterministic**, caption checks, "Facts used" with sources, "Not yet at a public https address" | "Quality checks run before a person sees it: size, format, contrast, clipped text, placeholders, caption length and hashtags." | 2:12 |
| 12 | Show the Reel: open `jury-demo\social-media-assets\instagram-reel.mp4` (double-click, or drag into Chrome or Edge) | 15.5 s vertical video, five slides with crossfades | "The Reel is 1080×1920 H.264 with an AAC track, built by FFmpeg locally. It is silent: the builder adds a silent audio track." | 2:35 |
| 13 | Show `facebook-post.jpg`, `instagram-post.jpg` and `carousel-01…05.jpg` from the same folder | Two different images and a 5-slide carousel | "Two different images, and a five-slide carousel. Five is this renderer's maximum." | 2:50 (carousel 2:58) |
| 14 | Back in the studio, on the Nov 30 card, type a **Review note** ("Checked against the approved facts and the brand palette.") and click **Approve creative** | The card leaves the review queue | "A person approves. Claims or sensitive terms would force this review, and the rehearsal creative held for 'free' is still waiting." | 3:16 |
| 15 | **Strategy & calendar**, on the Nov 30 slot, click **Schedule** | Status **scheduled**: "No execution grant covers this platform. A person must approve this post in the decision inbox." | "Scheduled is not published. Without an execution grant, the exact post goes to the decision inbox." | 3:26 |
| 16 | Sidebar **Autopilot → Decision inbox**. On "Publish image to Facebook Northstar Digital Services — Facebook on 2026-11-30", click **Approve** | The card turns **approved**: "A fixture account never reaches Meta. Nothing was published." | "Even after approval, the execution gate refuses. A fixture account never reaches Meta, and publishing mode is disabled. One approval exists per item and creative, so it cannot post twice." | 3:45 (result 3:59) |
| 17 | Sidebar **Marketing → Campaigns** (`/campaigns`) | "Northstar — Business Automation Campaign": meta, draft, ₹500, spent ₹0 | "A Meta traffic campaign proposal, saved through the New campaign drawer." | 4:10 |
| 18 | Click the campaign name | "Proposed budget INR ₹500 · Not authorization to spend", "Not activated", spend "Not recorded". Scroll: the assembly checks are open, and the blocker reads "Ads stay outside this demonstration. No campaign was sent to Meta." | "Saving a budget never authorizes spend. Assembly is blocked here. Tests prove the Campaign → Ad set → Creative → Ad hierarchy, all PAUSED, with a scripted client." | 4:29 |
| 19 | Open the enquiry link saved in `screenshots/social-media/enquiry-landing-url.txt` | "Northstar — Request a Demo" form; the URL carries `source=social_post&channel=facebook&utm_…&growth=…` | "This is where the post's tracking link lands. Consent is required. The AGRAYIAN brand mark on this public page is a known limitation." | 5:00 |
| 20 | **Sales → Leads**, open **Meera Iyer**, scroll to **Lead context**, then go to **Social Growth → Performance & leads** | The lead's "Lead context" shows Source **social_post** and Channel **facebook**. (UTM `social-growth-v2` and the tracking link are stored on the lead; see `SOCIAL_MEDIA_READINESS.md`.) Performance shows 1 tracked click (automated visits excluded), GA4 "Unavailable", 2 enquiries, fixture sales kept out of real totals | "The enquiry is a CRM lead attributed to the Facebook post. Qualification needs verified facts, which the main walkthrough shows with Kavya Rao. No metric here is invented." | 5:16 (performance 5:36) |

## Expected results that prove the claims

- **Accounts:** two fixture accounts with their own windows and caps.
- **Brand:** an unreviewed claim is held, and approved colours are used.
- **Strategy:** version 2 is in force, and the calendar has 30 new slots.
- **Creatives:** produced locally with quality checks passed, and `generation` is deterministic.
- **Approval to schedule:** a decision-inbox request is created.
- **Inbox approval:** the fixture gate blocks it, and no publication row exists.
- **Campaign:** a draft that is not activated; assembly is blocked, and there is no spend.
- **Enquiry:** a CRM lead with source `social_post`, channel `facebook` and UTM `social-growth-v2`.
- **Reporting:** GA4 "Unavailable, not zero"; automated clicks are excluded; fixture sales are labelled.

## What not to click

- **Skip** on any calendar slot. It removes the slot from the plan.
- **Plan the next 30 days** again, any strategy field, or **Approve version**. These create or replace strategy versions.
- **Approve** on any "Acknowledge …" card in the decision inbox, for example Meera Iyer, Kavya Rao or Arjun Desai. It would record a mock e-mail send, and the main demo keeps Kavya's for the presentation.
- The older pending "Publish image to Instagram Northstar Instagram (fixture) on 2026-11-23" request. It belongs to the jury rehearsal data.
- Links inside the **older rehearsal creatives** (Northstar Facebook/Instagram (fixture)). Their tracking and media links point at the **main jury API (8022)**, and a click would be recorded there.
- **Save** in the New campaign drawer. It would create a second proposal. Cancel is safe.
- **Edit**, **Recalculate score now**, **Draft email** or **Record meeting outcome** on a lead.
- Submitting the enquiry form again with Meera Iyer's e-mail. If you want to submit live, use a new fictional name and an `@….example` address.
- Anything on http://localhost:3020. The main demo stays as rehearsed.

## Fallback

- If the copy does not start, or a page errors, play `recording/social-media-and-ads-demo.mp4` from the timecode in the table.
- If step 10 says the slot was already produced, use the next expendable slot listed above.
- If an image does not load in the studio, the API container may be restarting. Wait 30 s and reload.
- Screenshots for every step are in `screenshots/social-media/` (01–23).

## Limitations to state honestly

- The accounts are fixtures. Real Facebook Page and Instagram Professional publishing needs Meta App Review, a connected token, `SOCIAL_GROWTH_PUBLISH_MODE=live` and media at a public HTTPS address.
- Captions are deterministic templates here, because no language model is configured. With a model, the same checks and fact limits apply.
- The image button always reads "Learn more". The Reel is silent. Carousels have at most 5 slides.
- The public enquiry form shows the AGRAYIAN brand mark, not Northstar's.
- No real clicks, impressions, spend or GA4 sessions exist. The copy stores two clicks:
  - The "1 tracked click" is the scripted test click from the main jury preparation (21 Nov), not real traffic.
  - The click made by the automated browser for Meera Iyer's enquiry is classified as a bot and excluded.
