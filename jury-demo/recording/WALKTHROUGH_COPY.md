# Live demo walkthrough — 12 to 15 minutes

Every route, click and result below was opened and checked tonight on the jury stack (http://localhost:3020). The record IDs are from the jury database. Northstar Digital Services, Bluepeak Logistics, Kavya Rao and every other person and company are fictional sample data.

**Before you start**
- Run `jury-demo\start-jury-demo.ps1` (and optionally `check-jury-demo.ps1`).
- Use a browser window of at least 1600×900, at 100% zoom.
- Sign in as `admin@northstar.demo`. Clear the pre-filled `admin@agrayian.demo` first. The password is in `DEMO_START.md`.
- Keep `recording\jury-walkthrough.mp4` open in a media player as a fallback. The time codes below say where each step starts in the recording.
- Navigation uses the left sidebar. Social Growth also has a tab bar at the top of each of its pages.

**One-shot live actions.** Each of these changes data once, so do it once per rehearsal:
- "Produce creative" (step 3)
- Approving Kavya's acknowledgement (step 5)
- Submitting the optional enquiry (step 4)

The other actions are reads, or idempotent (Rescore book).

---

## Step 1 — Introduction and Command Centre (≈1.5 min) · recording 0:00

| | |
|---|---|
| Route | http://localhost:3020/login → `/` (Command Centre › Overview) |
| Account | `admin@northstar.demo` (Tenant Admin, Aditi Rao) |
| Record | Northstar Digital Services tenant |

**Clicks**
1. Clear the Email field, type `admin@northstar.demo`, then click **Sign in**.
2. Point at the sidebar header, which reads NORTHSTAR DIGITAL SERVICES.
3. Point at the four tiles, then scroll to **Revenue flow** and **Decisions that move revenue**.
4. Optional: sidebar **Revenue journey** (`/flow`).

**Expected result**
- Qualified pipeline **₹18,42,000** (weighted).
- Accepted business **1**.
- Decisions due **5**.
- The decision list starts with "Publish image to Instagram Northstar Instagram (fixture)".
- Revenue journey shows six stages, from Plan & sense to Expand & improve.

**What to explain**
- One tenant-scoped view.
- ₹18,42,000 = ₹4.5L × 20% + ₹18L × 60% + ₹9.6L × 70% (the three open deals). It's computed in SQL, not by AI.
- Decisions due are actions the AI prepared but a person must authorize.

**Known limitation:** "Active journeys 0", because no playbook is authored for this tenant.

**Fallback:** if login fails, check that the sidebar doesn't say AGRAYIAN AI LABS; if it does, sign out and use the Northstar account. If the app is unreachable, play the recording from 0:00.

---

## Step 2 — Market intelligence and ICP (≈1.5 min) · recording ≈0:45

| | |
|---|---|
| Route | `/strategy` → `/icps` → `/market` → `/market/e5d7de96-6490-499a-8cc0-6d4e65d7a93c` |
| Account | admin |
| Record | ICP "Mid-market logistics and manufacturing IT modernisation"; market "Maharashtra manufacturing cloud adoption" |

**Clicks:** sidebar **Strategy & Intelligence** › **Revenue strategy** → **Ideal customer profiles** → **Market overview** → **Inspect brief** on "Maharashtra manufacturing cloud adoption".

**Expected result**
- Revenue strategy lists the ICP and two markets, each scored 30.
- The ICP shows industries logistics and manufacturing, geography india, and 100–1500 employees.
- Market overview: 2 markets, "15 fresh relevant signals, 10 labeled mock", "Scored with rules-v1".
- Market detail shows eight dimensions (Attractiveness 30, AI readiness 8, Technology 10, Budget 18, Growth 10, Competition 5, Procurement 16, Buying timing 5), a **Deterministic** badge and the reason line.

**What to explain**
- The ICP is structured data reused by scoring and qualification.
- Market scores are rules with visible reasons.
- Mock signals are labelled; no paid data provider is used.

**Known limitation:** signals come from mock providers. Do not click **Refresh mock providers** or **Recalculate**; they are harmless but change timestamps.

**Fallback:** recording ≈0:45–1:40.

---

## Step 3 — Social Growth (≈2.5 min) · recording ≈1:40

| | |
|---|---|
| Route | `/growth` → `/growth/brand` → `/growth/accounts` → `/growth/calendar` → `/growth/studio` → `/growth/performance` |
| Account | admin (has `social_growth.approve`) |
| Record | Strategy version 1; Instagram and Facebook fixture accounts; 4 approved facts |

**Clicks**
1. Sidebar **Social Growth** › **Command center**. Point at the two notices: "Live Meta calls are off" and "Automation is off".
2. Tab **Brand intelligence**, then scroll to **Facts (4)**. Every fact is approved and has a source.
3. Tab **Accounts**. Both are labelled **Fixture (not live)**.
4. Tab **Strategy & calendar**. Show the objective, call to action, enquiry form and "Terms that always need a person". Scroll to **Calendar** and the Monday 23 Nov and Tuesday 24 Nov slots.
5. **Live action:** click **Produce creative** on the next slot showing "planned" (Thursday 26 Nov, Instagram image). Wait about 5 seconds for the button to finish. If a rehearsal already used that slot, use the next "planned" one (Monday 30 Nov).
6. Tab **Creative studio**. Point at **Sensitive terms: free** and at **Facts used** (each with a source link).
7. Tab **Performance & leads**.

**Expected result**
- Command center: Live accounts 0 (2 fixture not counted), Approved facts 4, Enquiries 1 (1 qualified, 1 won).
- Calendar: the Monday 23 Nov Instagram image shows **scheduled**, with "ENABLE_SOCIAL_GROWTH is off for this workspace. Nothing was published." The Tuesday 24 Nov Instagram Reel shows **approved**.
- After **Produce creative**, the slot shows "needs review" or "creative ready" and an **Open creative** button.
- Studio: the Facebook creatives are "Fixture (not live) · needs review · passed", **Written by: Deterministic**, at 1080×1350.
- Performance: Tracked link clicks 1, Website sessions (GA4) **Unavailable**, Enquiries 1, Qualified leads 1, Won purchases 1, Fixture sales INR 2,522,250 "Kept out of real totals".

**What to explain**
- Captions are built only from approved facts.
- Images and 9:16 Reels are rendered on this machine with Pillow and FFmpeg.
- The quality gates check size, caption length, placeholders and clipping.
- "free" is a sensitive term, so a person must review.
- Even an approved post needs either a person in the Decision inbox or an execution grant, and publishing is disabled.
- GA4 shows "Unavailable", not zero.

**Known limitations**
- No live Meta publishing or insights (needs App Review).
- The Studio only lists items awaiting review, so approved creatives are not shown there. The rendered image and Reel are in `screenshots\creatives\`; open the MP4 to show the Reel.
- The image template truncates long headlines with "…".

**Avoid:**
- **Analyze website** (website reading is disabled).
- **Plan the next 30 days**.
- **Create grant**.
- **Schedule** on the Reel (it would add another pending publish approval).
- **Approve creative** on the flagged Facebook items (untested with the sensitive-term flag).

**Fallback:** recording ≈1:40–3:55. Show `screenshots\creatives\instagram-reel-approved-1080x1920.mp4`.

---

## Step 4 — Lead acquisition and source tracking (≈1.5 min) · recording ≈3:55

| | |
|---|---|
| Route | `/acquisition` → `/leads` → `/leads/c60d3c2e-3c35-461f-9fcc-19eb5ed5f492` |
| Account | admin |
| Record | Kavya Rao (Head of IT, Bluepeak Logistics), source social post, channel instagram |

**Clicks:** sidebar **Marketing** › **Inbound acquisition** → **Sales** › **Leads** → click **Kavya Rao**. Scroll through **Assessment**, **Lead context**, **Score**, **Automation** and **Ledger**.

**Expected result**
- Inbound captures shows kavya.rao@bluepeak-logistics.example · Bluepeak Logistics · instagram · accepted · email ok.
- The leads list includes Kavya Rao (source social post, status working, score 48, assigned to Karan Mehta) and Arjun Desai (Lotus Packaging, an enquiry submitted tonight through the public form API).
- Lead page:
  - Coverage 4/5, Confidence limited, Response Eligible, Outbound Not eligible, Sales qualification **Not qualified**.
  - Four facts marked `self_reported`.
  - Score **48** with reasons: ICP fit 25, Persona 8, Company 8, Trigger 2, Timing 5.
  - Automation shows workflow `lead_intake`, run `WAITING_FOR_APPROVAL`.
  - The ledger shows "Lead qualified", "Assigned to Karan Mehta" and "Lead enriched".

**What to explain**
- The tracked link carried the source and channel into the CRM.
- The score is deterministic and explained by component.
- Self-reported facts never qualify a lead by themselves. The opportunity was created later, from verified facts recorded by a person.

**Optional live action (≈30 s):** open the public enquiry form in a new tab:
`http://localhost:3020/capture/M7E9UQ_ncPSS3X6a5c0s9klJxY4Ii2jvCOeRE0IB8cs?source=social_post&channel=instagram`
1. Fill it in with a fictional person, for example Meera Iyer, `meera.iyer@coastal-cold.example`, Coastal Cold Storage, IT Head, "Fictional sample enquiry for the jury demonstration."
2. Tick the consent box and submit.
3. **Wait up to 15 seconds** for "Received. A human will follow only if you consented."
4. Refresh Leads. Meera appears with source social post and a rules-v1 score, and Decision inbox gains "Acknowledge meera.iyer@…".

This was verified tonight with Arjun Desai through the same API.

**Known limitation:** the public form header shows the platform name (AGRAYIAN AI LABS), not the tenant's.

**Fallback:** recording ≈3:55–4:55.

---

## Step 5 — Qualification, approvals and automation (≈2 min) · recording ≈4:55

| | |
|---|---|
| Route | `/automation/approvals` → `/automation/runs` → `/policies` |
| Account | admin (has `ai.approvals.decide`) |
| Record | Approval "Acknowledge kavya.rao@bluepeak-logistics.example" (pending) |

**Clicks**
1. Sidebar **Autopilot** › **Decision inbox**. Scroll past the two approved samples (Saffron, Tidewater), which show "Provider mock-email recorded send …".
2. **Live action:** on **Acknowledge kavya.rao@bluepeak-logistics.example**, click **Approve**. If a rehearsal already approved Kavya, approve Sneha Pillai or Rohit Kulkarni instead (also fictional samples).
3. **Execution centre**: point at System status, Blocked by human, the provider health list (all MOCK or NOT CONNECTED) and Activity.
4. **Autonomy & policies**.

**Expected result**
- Each card shows L2 · SALES · EMAIL.ACKNOWLEDGE, who, why ("Consented enquiry…"), risk ("External or commercial action requires a human gate"), the subject and the exact message.
- After **Approve**, the badge turns **approved** and the note reads "Provider mock-email recorded send mock-email-…".
- The Execution centre activity gains "Email sent through mock-email".
- Policies: Running · Minimum score 60 · Quiet hours, plus the scoped-grant form.

**What to explain**
- Autopilot prepared the acknowledgement; a person authorizes the exact message.
- The email adapter is a labelled mock, so nothing leaves the laptop.
- The approval, actor and outcome are audited.
- The orchestrator is event-driven and persisted.
- Pause tenant and Emergency stop exist (do not click them).

**Known limitation:** no real email provider is connected. "Expected outcome" is empty on these cards.

**Avoid:**
- **Approve** on "Publish image to Instagram…" (untested through the approval path; publishing is disabled anyway).
- **Pause automation**, **Emergency stop**, **Disable Autopilot** and **Run now**.

**Fallback:** if **Approve** shows an error, reload. The recording shows the same action at ≈5:05.

---

## Step 6 — Opportunity and pipeline (≈1.5 min) · recording ≈6:20

| | |
|---|---|
| Route | `/pipeline` → `/opportunities/422283e5-b0ec-4e20-9756-a75b80cfadf2` → `/deals` → `/tasks` |
| Account | admin |
| Record | "Bluepeak Logistics - Managed Cloud Operations" (closed won) |

**Clicks:** sidebar **Sales** › **Opportunity pipeline** → click the **Bluepeak Logistics - Managed Cloud Operations** card (closed won column) → **Deal risk** → **Rescore book** → **Work queue**.

**Expected result**
- Pipeline columns: discovery ₹4,50,000 (Kestrel Auto), proposal ₹18,00,000 (Orbit Cold Chain), negotiation ₹9,60,000 (Tidewater Freight), closed won ₹18,00,000 (Bluepeak).
- The opportunity page shows closed won, the Won tab and a Commercial decision panel: Won, NS-MCO; NS-CMA, Quote version 1 accepted, INR 2522250.00, discount 5%, tax 18%.
- Deal risk shows three open deals, risk 52, flags buyer · stall, the reasons and **rules-v1**. **Rescore book** returns the same three rows.
- Work queue has "Onboard Managed Cloud Operations; Cloud Migration Assessment" (workflow) and "Call Kavya Rao to confirm the migration scope" (human).

**What to explain**
- The seller received the opportunity through an explicit sales qualification.
- The probabilities drive the weighted pipeline.
- Risk is rule-based and idempotent.

**Known limitation:** the header reads "Pipeline 1,800,000.00 · currency unknown" (the pipeline amount has no currency field, while the quote is INR). Don't click **Summarize** or **Edit** on the opportunity.

**Fallback:** recording ≈6:20–7:35.

---

## Step 7 — Quotation, conversion and onboarding (≈2 min) · recording ≈7:35

| | |
|---|---|
| Route | `/commercial` → `/commercial/quotes/fb5b0b2a-18f3-4ca0-b026-071dd5f5773a` → `/customers/dc5b0ae3-0bd1-4acb-888a-e54eae780e67` → `/onboarding` |
| Account | admin |
| Record | Quote fb5b0b2a (accepted); customer Bluepeak Logistics |

**Clicks:** sidebar **Commercial** › **Quotes & catalog** → click quote **fb5b0b2a** → scroll → sidebar **Customers** › **Customer portfolio** → **Bluepeak Logistics** → scroll → **Onboarding**.

**Expected result**
- The approved catalog lists Managed Cloud Operations ₹1,50,000, Cloud Migration Assessment ₹4,50,000 and 24×7 Service Desk ₹80,000.
- The quote paper is headed NORTHSTAR DIGITAL SERVICES, subtotal INR 2250000.00, total INR 25,22,250.
- The decision panel reads: Authorization accepted, Acceptance manual, Close-won Won, Payment **Not recorded**.
- Customer page:
  - NEW CUSTOMER · Health "Score not calculated · Insufficient evidence".
  - Usage, Support and Finance **NOT CONNECTED**; Commercial **Fixture**.
  - Purchased scope ("won · payment not recorded").
  - Checklist: Billing contact, Service dates and Billing cadence are reviewed; Product setup is **pending**.
- Onboarding: Bluepeak Logistics · open.

**What to explain**
- Prices come from the catalog. The 5% discount and 18% tax are calculated (12 × 1,50,000 + 4,50,000 = 22,50,000 → −5% → +18% = 25,22,250).
- Acceptance is recorded manually as sample evidence, "not provider-verified".
- Close-won created the customer, the onboarding plan and the task, and "does not send a quote, collect payment, sign a contract, or provision a service".
- Onboarding completion stays blocked until there is evidence.

**Known limitation:** there's no UI form for onboarding evidence (it's recorded through the API), and no payment or e-signature provider.

**Avoid:** **Mark churned**, the lifecycle dropdown on the customer page, and **New quote**.

**Fallback:** recording ≈7:35–8:25.

---

## Step 8 — Reporting, AI governance and architecture (≈2 min) · recording ≈8:25

| | |
|---|---|
| Route | `/intelligence` → `/models` → `/admin/integrations` → `/admin/audit` → `/admin/users` |
| Account | admin; optionally `admin@agrayian.demo` and `readonly@northstar.demo` |
| Record | Knowledge source "Northstar Digital Services offering overview" |

**Clicks**
1. Sidebar **Command Centre** › **AI research workspace**. Type `Research account Bluepeak Logistics`, then click **Ask**.
2. **Settings** › **AI & model governance**.
3. **Connections**.
4. **Audit trail**.
5. **People & access**.
6. Optional tenant isolation (≈40 s): **Sign out** (bottom of the sidebar) → sign in as `admin@agrayian.demo` → **Leads** → type `Kavya` in "Filter this list" → nothing found. Sign out, then sign back in as `admin@northstar.demo`.

**Expected result**
- The copilot reply is labelled **MOCK** and starts with "[MOCK LLM] … You are AccountResearchAgent. Use tools only…". The tool observations include the real Bluepeak record (industry logistics, 350 employees, `annual_revenue: null`), and there's a citation from the Northstar knowledge source.
- Model governance: training readiness for LEAD_CONVERSION and the other models is DATA_COLLECTION · NOT READY · minimum 200 / 40 pos.
- Connections: Live channels 0, Mock channels 7, each card labelled MOCK.
- Audit trail lists commercial.close_won, opportunity.create, lead.create and auth.login, each with an actor badge.
- People & access: Aditi Rao Tenant Admin, Karan Mehta Sales Rep, Neel Joshi Read Only.
- Other tenant: the sidebar shows AGRAYIAN AI LABS, there are different leads, and the Kavya search shows "No inbound yet".

**What to explain**
- The supervisor routes the question to a specialist agent, which can only call registered tools with permission checks. The answer cites knowledge or abstains. The LLM wording is mocked offline.
- ML is gated by data volume.
- Providers sit behind interfaces.
- Every mutation is audited.
- RBAC uses permission strings; the read-only user gets HTTP 403.
- Tenant isolation is enforced by the tenant filter plus Postgres row-level security.
- Close with the architecture slide.

**Known limitation:** the mock LLM reply is raw text, not a polished answer. Campaign attribution and Forecast are empty for this sample data, so don't open them.

**Fallback:** recording ≈8:25–10:11. For RBAC and isolation, run `check-jury-demo.ps1` live (15 seconds, all PASS lines).

---

## Timing plan

| Step | Minutes | Running total |
|---|---|---|
| 1 Intro & Command Centre | 1.5 | 1.5 |
| 2 Market & ICP | 1.5 | 3.0 |
| 3 Social Growth | 2.5 | 5.5 |
| 4 Acquisition | 1.5 | 7.0 |
| 5 Approvals & automation | 2.0 | 9.0 |
| 6 Pipeline | 1.5 | 10.5 |
| 7 Quote & onboarding | 2.0 | 12.5 |
| 8 AI governance & architecture | 2.0 | 14.5 |

If you're short of time, skip the optional parts: Revenue journey, the public form submission, and the tenant-isolation sign-in.
