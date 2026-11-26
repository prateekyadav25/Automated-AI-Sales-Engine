# Presentation outline — 8 slides

Total speaking time: about 8 minutes for the slides, plus the 12–15 minute live demo (or the recording) after slide 6.

Rules followed in this outline: no invented KPIs, ROI, customer counts or revenue. Every number below is either a count taken from the repository or a value visible in the demo, and is labelled as such. The Northstar data is fictional sample data.

---

## Slide 1 — Title and objective

**On the slide**
- AGRAYIAN Autonomous Revenue OS
- An agentic, multi-tenant operating system for the full B2B revenue lifecycle
- Final-year project · [your name, roll number, guide, department]
- Objective: take a business from "who should we sell to?" to "an onboarded customer" with AI agents doing the routine work and people approving every consequential action

**Speaker notes**
"Most small and mid-sized B2B companies run sales from a spreadsheet, a CRM, a social media tool and an inbox, none of which talk to each other. My project asks: can one system plan the market, attract leads, qualify them, quote, close and onboard — with AI doing the routine work, while a person stays in control of anything that sends, spends or commits? I'll show it running live on a fictional IT-services company, Northstar Digital Services."

---

## Slide 2 — Problem and gap

**On the slide**
- Revenue work is split across disconnected tools: market research, social content, CRM, quoting, onboarding
- CRMs record what happened; they do not decide or act
- Generic AI assistants act without business rules: they can invent numbers, send unapproved messages and ignore consent
- Gap: no system combines lifecycle automation with deterministic business logic, human approval gates, tenant isolation and a full audit trail

**Speaker notes**
"A CRM is a database of past activity. AI chatbots are the opposite: they will happily write and send things, but they hallucinate prices and have no idea about consent or approval. What's missing is the middle: a system that automates the lifecycle but keeps numbers deterministic, keeps people in the loop, and can prove who did what."

---

## Slide 3 — Solution and lifecycle

**On the slide**
- Lifecycle: Intelligence → Acquire → Sell → Close → Succeed → Retain → Expand → Advocate → Learn
- In the demo: Market & ICP → Social Growth content → tracked enquiry → lead scoring & qualification → approvals → opportunity → quote → acceptance → close-won → onboarding
- One tenant-scoped record flows through every stage (no re-typing between tools)
- Screenshot: Revenue journey page (`screenshots/final/03-revenue-journey.png`)

**Speaker notes**
"The OS covers the whole lifecycle. Today's story follows one record end to end: Northstar defines its ideal customer and markets, the system plans and renders social posts from approved facts, a prospect — Kavya Rao from Bluepeak Logistics, fictional — clicks a tracked link and submits an enquiry, the lead is scored and qualified, a person approves the acknowledgement, the seller gets an opportunity, a quote is calculated, acceptance is recorded, the deal is closed-won and onboarding starts automatically."

---

## Slide 4 — Architecture and stack

**On the slide**
- Web: Next.js 15 (App Router), React 19, TanStack Query, typed SDK shared through a pnpm monorepo
- API: FastAPI, SQLAlchemy 2, Pydantic; 28 API router modules, 153 service modules (counts from the repository)
- Data: PostgreSQL 16 with row-level security and pgvector; Alembic migrations (48 revisions); Redis; MinIO object storage
- Background work: Celery worker and beat; persisted workflows and an event outbox (nothing depends on process memory)
- Providers behind interfaces: LLM, embeddings, email, calendar, voice, social (Meta Graph), analytics (GA4), discovery — each with a labelled mock
- Creative rendering on the server: Pillow (images) and FFmpeg (Reels)
- Diagram: Browser → Next.js → FastAPI (auth → permission check → service → repository → Postgres/RLS) ↔ Celery workers ↔ provider adapters

**Speaker notes**
"Domains are separated: identity, CRM, commercial, customer success, AI, integrations. Every request goes through authentication, a permission check, an application service and a tenant-filtered repository, and Postgres row-level security backs that up. Long-running work — sequences, approvals, agent runs — is persisted, so a restart never loses state. Every external service sits behind a provider interface, which is why the demo can run fully offline on mock adapters that are clearly labelled."

---

## Slide 5 — AI models, agents, workflows and approvals

**On the slide**
- Rule: the LLM explains; deterministic code decides numbers (scores, prices, discounts, tax, revenue)
- Path: LLM → approved tool → application service → authorization → repository → database (no direct DB access)
- Copilot: a supervisor routes each question to a specialist agent (account research, lead summary, opportunity summary, email draft, knowledge); agents may only call 16 registered tools, each requiring a permission string; answers cite tenant knowledge or abstain
- Autopilot: event-driven orchestrator moves each lead through a persisted state machine (discovered → enriched → scored → qualified → outreach approval pending → contacted → meeting)
- Deterministic engines: lead score (0–100 with per-component reasons), qualification (self-reported vs verified facts), market score (rules-v1), deal risk (rules-v1), quote math
- Human gates: action levels 0–4; sends, publishing, spend and commercial closes wait in the Decision inbox
- ML governance: models stay in data collection until 200 labelled samples / 40 positives

**Speaker notes**
"'Agentic' here means the system perceives events, decides the next step and acts through tools — but within hard limits. The orchestrator reacts to events like 'lead created', runs enrichment, scoring and qualification, then stops at the approval gate. The model never touches the database directly; it can only call registered tools, and each tool checks a permission. Anything that leaves the building — an email, a post, a quote — needs a person. In tonight's demo the LLM provider is a labelled mock, so you'll see the agent routing, tool results and citations, and the wording is clearly marked as mock."

---

## Slide 6 — Demo and screenshots

**On the slide** (4 screenshots from `screenshots/final/`)
- Command Centre (`01-command-centre.png`) — weighted pipeline ₹18,42,000 for the sample data (= ₹4.5L×20% + ₹18L×60% + ₹9.6L×70%)
- Creative studio (`07-creative-studio-sensitive-term.png`) — rendered Facebook creative held for review because "free" is a sensitive term
- Lead record (`11-lead-score.png`, `10-lead-assessment.png`) — score 48/100 explained by component; assessment separates self-reported from verified facts
- Quote (`16-quote-accepted.png`) — INR 25,22,250 (12 × ₹1,50,000 + ₹4,50,000, 5% discount, 18% tax), acceptance recorded manually, payment "not recorded"
- Also available: the rendered 1080×1350 image and the 12.5-second 1080×1920 Reel (`screenshots/creatives/`)

**Speaker notes**
"Now the live demo." Switch to the browser and follow `DEMO_WALKTHROUGH.md`. If anything fails, play `recording/jury-walkthrough.mp4` from the matching step.

---

## Slide 7 — Testing, security and outcomes

**On the slide**
- Automated API tests (pytest, run tonight on this laptop, mock providers): 416 tests — 381 passed, 16 skipped, 19 failed. The same 19 fail on the last commit without tonight's changes. 11 pass when run on their own and fail only after other test files (test-order interference); 4 check a demonstration scope whose fixed expiry date (October 2026) has now passed; 4 were not investigated tonight. The demo path itself was verified separately on the running stack (below).
- Demo verification tonight: 49 application routes opened by a Playwright script with zero API errors (`scripts/verify-pages.mjs`)
- Security checks run tonight (`check-jury-demo.ps1`):
  - Read-only user approving a decision → HTTP 403
  - Admin of another tenant reading a Northstar lead or opportunity → HTTP 404; searching "kavya" → 0 results
- Guardrails visible in the demo: sensitive-term review, approved-facts-only captions, consent required on the enquiry form, mock providers labelled, fixture revenue kept out of real totals
- Outcome: one end-to-end lifecycle executed through the application's own API and authorization, from ICP to onboarding

**Speaker notes**
"I'm only quoting numbers I verified. The test counts come from a run on the current code tonight, failures included: the same 19 tests fail on the last commit too — most interfere with each other when run in sequence, and a few use fixed dates that have now passed. Fixing them is listed as future work. The security checks are reproducible: the script is in the folder and takes 15 seconds. There are no business KPIs on this slide because the data is fictional — claiming ROI from sample data would be dishonest."

---

## Slide 8 — Limitations, future work and conclusion

**On the slide**
- Not live in this demo (by design): Meta publishing and insights, GA4, real email/WhatsApp/voice, payments and e-signature — adapters exist behind interfaces but are disabled or mock
- LLM wording is mocked offline; a real provider is a configuration change, not a code change
- ML models are gated until enough labelled outcomes exist; rules score until then
- Some screens need production data to be meaningful (forecast periods, campaign attribution, health scores)
- Future: Meta App Review and live publishing, payment and e-signature providers, trained conversion and win models, multi-touch attribution
- Conclusion: a working, auditable, multi-tenant revenue OS where AI does the routine work and people keep authority

**Speaker notes**
"I want to be precise about what is real. Everything you saw ran on this laptop, against a database created tonight, through the same APIs and permission checks a production tenant would use. What is not live is anything that would reach the outside world — that is deliberate, both for safety and because live Meta publishing needs App Review. The architecture is ready for those providers; switching them on is configuration plus approval, not a rewrite."

---

## Add-on: Slide 6b — Social media and advertising (optional, about 6 minutes)

Use this after the main demo (slide 6), or when the jury asks about marketing. Slides 1–8 above are unchanged. It runs on the **disposable social copy** at http://localhost:3030 (start with `start-social-demo.ps1`; same sign-in). The main demo on 3020 is not touched. Presenter steps are in `SOCIAL_MEDIA_DEMO.md`; the backup video is `recording/social-media-and-ads-demo.mp4` (6:02).

**On the slide** (files from `social-media-assets/` and `screenshots/social-media/`)
- Two fixture accounts: Facebook Page (Mon/Wed/Fri) and Instagram Professional (Tue/Thu/Sat/Sun), each with its own window and daily cap. Labelled fixture, never connected to Meta.
- Approved brand facts (Navy / Cyan / White, "Request a Demo"). Strategy version 2 with 5 pillars, then a 30-day calendar of 30 slots.
- Creatives rendered on this laptop:
  - Facebook image "Automate Repetitive Business Tasks" and a different Instagram image "Turn Business Data Into Decisions", both 1080×1350;
  - a 5-slide carousel;
  - a 15.5 s 1080×1920 H.264 Reel.
  - Captions are deterministic (no model configured), and hashtags come from approved themes.
- Gates: quality checks, then creative approval, then the publish request in the Decision inbox, then the fixture gate: "Nothing was published" (0 publications).
- Meta campaign proposal: ₹500 proposed, draft, "Not authorization to spend". Assembly is blocked in the demo. Campaign → Ad set → Creative → Ad, all PAUSED, is proven by 7 fixture tests.
- Tracking link, then enquiry form, then CRM lead (Meera Iyer, fictional): Source social_post, Channel facebook. Reporting shows no fake reach: GA4 "Unavailable", and automated clicks are excluded.

**Speaker notes**
"Marketing is part of the same lifecycle. From approved brand facts, the system plans a month of posts and renders the images, a carousel and a Reel on this laptop with Pillow and FFmpeg. No paid AI is involved, and the captions say they were written by a deterministic template. A person approves each creative and each publish request. Because these accounts are fixtures and publishing is disabled, the publish step stops with 'Nothing was published'. The live Meta path is proven by automated tests against a scripted Meta client, not by a real account. Ads work the same way: a proposal is not permission to spend, and everything would be created paused. The enquiry from the tracked link becomes a normal CRM lead with its source attached, which joins the pipeline you saw in the main demo. I won't show reach or ad results, because nothing was posted or spent."

**Video timecodes** (`social-media-and-ads-demo.mp4`):

| Part | Starts at |
|---|---|
| Accounts | 0:22 |
| Brand | 0:47 |
| Strategy and calendar | 1:14 |
| Live creative production | 1:58 |
| Reel, then images (2:50) and carousel (2:58) | 2:35 |
| Approve and schedule | 3:16 |
| Decision inbox and fixture block | 3:45 |
| Meta campaign | 4:10 |
| Enquiry form | 5:00 |
| Lead | 5:16 |
| Performance | 5:36 |
