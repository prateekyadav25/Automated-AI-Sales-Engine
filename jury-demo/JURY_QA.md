# Jury Q&A — prepared answers

Every answer below is grounded in code in this repository or in a check run tonight. File paths are given so you can open the code if asked. Keep answers short; offer the code or the check script as evidence.

---

### 1. Why is this more than a CRM?

A CRM stores records and waits for people to update them. This system acts on its own within limits:
- It plans: ICP, scored markets, a social strategy and a 30-day content calendar.
- It produces: it renders images and Reels on the server from approved brand facts.
- It reacts to events: a new enquiry triggers enrichment, scoring, qualification and a drafted acknowledgement.
- It carries one record through quote, acceptance, close-won and onboarding without re-typing.

The CRM tables are only one domain. The others are commercial (catalog, quotes, acceptance), customer success (onboarding, health, renewals), AI (agents, tools, prompts, model governance) and integrations.

### 2. What makes it agentic?

The system perceives, decides and acts, and it doesn't need a person to start each step:
- **Perceive.** Domain events such as `lead.created`, `lead.scored` and `email.received` are written to an outbox.
- **Decide.** The orchestrator (`apps/api/app/services/orchestrator.py`, `handle_event`) looks at the lead's persisted state and picks the next step.
- **Act.** It runs enrichment, scoring and qualification, prepares the outreach, then stops at the approval gate (state `OUTREACH_APPROVAL_PENDING`).

In the demo, Kavya Rao's lead shows workflow `lead_intake`, run state `WAITING_FOR_APPROVAL`, and a ledger of AI and human steps.

The copilot is also agentic. A supervisor routes the question to a specialist agent, which calls tools and answers only from the tool results and cited knowledge (`apps/api/app/ai/runtime.py`).

### 3. Explain the orchestrator, workers, tools and database.

- **Orchestrator.** An event-driven state machine per lead: DISCOVERED → ENRICHING → ENRICHED → SCORING → SCORED → QUALIFYING → QUALIFIED → RESEARCHING → READY_FOR_OUTREACH → OUTREACH_APPROVAL_PENDING → CONTACTED → MEETING_SCHEDULED. Every run and step is stored (`AutonomousRun`). A restart resumes from the database. Events for a lead that is already past that step are skipped.
- **Workers.** Celery workers and beat run the background work: event processing, sequences, publishing checks and reconciliation. The schedules are in `apps/api/app/workers/celery_app.py`.
- **Tools.** `TOOL_REGISTRY` in `apps/api/app/ai/tools.py` has 16 tools (get account, search accounts, get lead, retrieve knowledge, list quotes, and so on). Each tool declares a required permission and an action level, and `run_tool` refuses the call if the user lacks that permission.
- **Database.** PostgreSQL. Every tenant-owned row has `tenant_id`, repositories filter by tenant, and row-level security is set per request. The model never gets a database session. The path is: LLM → tool → application service → authorization → repository → database.

### 4. What does AI do and what is deterministic?

- **Deterministic code:**
  - lead score (0–100, with per-component reasons; Kavya scores 48)
  - qualification decisions
  - market scores (rules-v1)
  - deal-risk flags (rules-v1)
  - quote prices, discount, tax and totals
  - weighted pipeline and forecast
  - dates and revenue math
- **AI:** explains and drafts. It writes summaries, research notes and draft messages, and it can propose captions. It never decides a price or a score, and its output never goes out without approval.
- **Example from the demo.** The quote total of INR 25,22,250 is 12 × ₹1,50,000 + ₹4,50,000, minus 5%, plus 18% tax. The Command Centre's ₹18,42,000 is the weighted sum of the open deals (₹4.5L × 20% + ₹18L × 60% + ₹9.6L × 70%).

### 5. How do you prevent hallucinations?

- Agents may only use tool observations and retrieved knowledge. The system prompts say so (for example "Use only tool observations… Do not invent facts").
- RAG answers cite the knowledge chunk. In the demo, the copilot cites "Northstar Digital Services offering overview" with a relevance score.
- Numbers come from SQL, never from the model.
- Social captions are built only from facts a person approved. Claims and sensitive terms (for example "free" or "guarantee") force a human review. The demo shows this on the Facebook creative.
- Self-reported answers never qualify a lead on their own. Kavya's assessment shows four self-reported facts and "Sales qualification: Not qualified" until verified facts are recorded.

### 6. How do you prevent unauthorized actions?

- **Permission strings on every endpoint** (`require_permission("...")`), not checks on role names. Tested tonight: the read-only user gets HTTP 403 when approving a decision or issuing a quote (`check-jury-demo.ps1`).
- **Action levels.** Level 0 is a read and runs automatically. Level 1 is an internal write and is allowed by policy. Levels 2 to 4 are external communication, commercial and legal/financial actions, and they wait in the Decision inbox with who, why, evidence, risk and the exact message.
- **Exact approval.** An approval authorizes one exact item. Editing a creative or a quote after approval needs a new approval.
- **Consent and opt-out** are checked before any external communication. The enquiry form needs explicit consent.
- **Kill switches.** Pause tenant, emergency stop, and per-feature flags (for example `ENABLE_SOCIAL_GROWTH`, which is off in the demo).
- **Audit.** Every mutation records the actor, tenant, action, entity, before/after, whether a human or the AI did it, and a correlation ID. It is visible in Settings › Audit trail.

### 7. How is tenant isolation enforced?

There are three layers:
1. Every tenant-owned row has `tenant_id`, taken from the signed-in user's token and never from the request body.
2. Repositories and services always filter by tenant (for example `get_owned(db, Model, tenant_id, id)`).
3. Postgres row-level security is set per request, so a missed filter still can't return another tenant's rows.

Tested tonight: the admin of another seeded tenant (AGRAYIAN AI Labs, in the same database) gets HTTP 404 for Northstar's opportunity and lead, and searching "kavya" returns 0 leads. The recording shows the same thing in the UI.

### 8. How do you handle duplicate operations (idempotency)?

- Qualification hand-off is idempotent. Re-running it returns the same opportunity instead of creating a second one.
- The orchestrator skips an event if the lead's persisted state is already past that step.
- Deal rescoring upserts the same insight per opportunity. Tested tonight: running it twice still leaves 3 insights.
- Inbound captures are de-duplicated by exact email and fuzzy company name, and uncertain matches go to "Dedupe review".
- Provider actions are recorded with their status. Failed ones go to a dead-letter list for explicit retry or cancel, so they are never silently re-sent.

### 9. Why are Meta publishing and payments disabled?

- **Meta.** Publishing to a real Page or Instagram account needs Meta App Review and production permissions, and a post can't be taken back. For a jury demo, sending real posts from a laptop would be unsafe and against the project's own rules. The publish adapter exists and is gated: `SOCIAL_GROWTH_PUBLISH_MODE=disabled` and the workspace flag is off. The calendar shows "Nothing was published", and the publish request waits in the Decision inbox.
- **Payments and e-signature.** No provider is connected. Acceptance is recorded manually with evidence and labelled "not provider-verified". The quote shows "Payment: not recorded". Close-won says it "does not send a quote, collect payment, sign a contract, or provision a service".
- Both are configuration plus approval away. They don't need a rewrite.

### 10. What is implemented and what is future work?

**Implemented and shown live tonight:**
- multi-tenant authentication and RBAC
- ICP and market scoring
- the social strategy, calendar and server-side creative rendering (image + Reel)
- creative quality gates and review
- tracked links and the public enquiry form
- capture, duplicate checks and lead creation
- deterministic scoring and qualification
- the Autopilot orchestrator with approvals
- opportunities and pipeline, deal risk
- catalog, quote math, acceptance, close-won
- customer record and onboarding plan
- copilot with tools and citations
- audit trail and model governance

**Implemented but not live in the demo (mock or disabled):**
- real email, calendar and voice
- the LLM wording (mock)
- Meta publishing and insights, GA4
- ads
- data enrichment providers

**Future work:**
- Meta App Review and live publishing
- payment and e-signature providers
- trained ML models once there are 200 labelled outcomes and 40 positives
- multi-touch attribution
- UI forms for recording onboarding evidence (today this is done through the API)

### 11. What is the technical significance?

- It combines agentic automation with hard business rules in one system. LLMs explain, deterministic code decides, and people approve. Most AI sales tools do only one of these.
- Multi-tenancy is designed in from the start: tenant on every row, repository filtering, and row-level security.
- Workflows are persisted and event-driven, so no state lives only in memory.
- Every provider sits behind an interface with labelled mocks, so the whole lifecycle can be tested and demonstrated offline without faking results.
- Everything is auditable: every AI and human action is attributable.

---

## Questions to be careful with

- **"How many customers or how much revenue has it generated?"** None. This is a project demo with fictional data, and I won't claim business results from sample data.
- **"Is the AI response real?"** Offline, the language model is a labelled mock (`[MOCK LLM]`). The routing, tool calls, permission checks and citations are real code running live. The model provider is set in configuration.
- **"Why does the lead say 'Not qualified' when the deal is won?"** The assessment re-reads only self-reported profile facts, and those never qualify a lead on their own. The opportunity was created by an explicit sales qualification with verified facts (business need and agreed next step), recorded by a person. This is the guardrail working as designed.
- **"Why is the image headline cut off with '…'?"** The template truncates long headlines rather than letting text overflow, and the quality gate checks for clipping. Tuning headline length is a content setting.
- **"Why does the public enquiry form say AGRAYIAN AI LABS?"** The public form is hosted by the platform and shows the platform's name. Showing the tenant's brand on public pages is listed as future work.

---

## Social media and advertising (second demo, disposable copy on http://localhost:3030)

These answers go with `SOCIAL_MEDIA_DEMO.md`, `CREATIVE_GENERATION_DEMO.md`, `META_ADS_DEMO.md` and `recording/social-media-and-ads-demo.mp4`. The code is in `apps/api/app/services/growth/` unless another path is given. Northstar Digital Services and all its facts are fictional SAMPLE data.

### S1. Can the system manage multiple social accounts?

Yes. Each tenant can have several Facebook Pages and Instagram Professional accounts. Each account has its own posting days, posting window, time zone, daily cap, status and permissions.
- The demo has "Northstar Digital Services — Facebook" (Mon/Wed/Fri, 10:00–18:00) and "— Instagram Professional" (Tue/Thu/Sat/Sun, 11:00–20:00), both with a daily cap of 1 and the Asia/Kolkata time zone.
- Two older fixture accounts from the rehearsal are also there, so the tenant really has four.
- All are labelled **fixture**: simulated, never connected to Meta.

### S2. How does it analyse the brand?

The brand is stored as **facts**: a category, a statement, evidence, and approved or not.
- Here they were entered by an operator and labelled SAMPLE, because reading a live website (`SOCIAL_GROWTH_BRAND_FETCH_MODE`) is disabled offline.
- The facts are company, industry, services, themes, voice, and the colours Navy #0B1F3A, Cyan #0E7490 and White #FFFFFF.
- Only approved facts can appear in content. The claim "saves clients 20 hours every week" is deliberately left **unreviewed**, and it never appears in a caption.

### S3. How is the content strategy created?

A strategy version holds pillars, cadence, formats, the call to action ("Request a Demo") and review terms.
- It moves draft → review → approved, and a person with `social_growth.approve` approves it.
- Version 2 is approved, with five pillars: Digital Transformation, Workflow Automation, Data Dashboards, AI for Business and Service Education.
- Nothing is planned from an unapproved strategy.

### S4. How is the 30-day calendar produced?

"Plan the next 30 days" runs the deterministic planner (`planner.py`).
- It fills each account's posting days inside its window and respects the daily cap. In the demo that gave 13 Facebook slots at 14:00 and 17 Instagram slots at 15:30.
- It rotates pillars (never the same one twice in a row), cycles formats, and picks the least-recently-used approved facts.
- **Brief** on any slot shows the facts chosen and why.

### S5. Who writes the captions?

The copywriter (`copywriter.py`):
- If a language model is configured, it writes the caption, but only from the slot's approved facts. The result is checked for unsupported claims.
- Without a model (as in this demo), a deterministic template builds the caption from the lead fact, a second fact, the call to action and the tracking link.
- The creative records which path was used. The studio shows **Written by: Deterministic**, and we never call it AI-written.

### S6. Where do hashtags come from?

They come only from the approved **theme** facts, converted to CamelCase (for example `#BusinessAutomation`), with at most 3 on Facebook and 5 on Instagram. The caption quality check also counts every hashtag against the platform limit. Nothing is invented or trend-scraped.

### S7. How are images made?

On the server with Pillow (`render.py`), from a template filled with the approved colours and the slot's headline and fact.
- Output is a 1080×1350 JPEG (4:5).
- The renderer checks text contrast (WCAG ≥ 4.5) and that no text is clipped.
- No image-generation AI or stock photos are used.
- The demo's Facebook post ("Automate Repetitive Business Tasks") and Instagram post ("Turn Business Data Into Decisions") are different slots, pillars and files.

### S8. How are carousels made?

A carousel has a title slide, up to three fact slides and a "Request a Demo" slide, so at most **5 slides**, all 1080×1350.
- Slides are rendered and checked together: same size, every slide passing.
- The demo carousel "Works With the Tools You Already Use" has 5 slides.

### S9. How are Reels made?

With FFmpeg (`video.py`): the same template slides at 1080×1920, 3.5 s each, with 0.5 s crossfades and a slow push-in.
- Output: H.264 High, yuv420p, 30 fps, faststart, plus a silent AAC 48 kHz stereo track, because the quality gate requires an AAC audio stream (≤ 48 kHz, mono or stereo).
- The demo Reel is 15.5 s.
- It was verified with `ffprobe`, a full decode (465 frames, no errors) and playback in Chrome.

### S10. Is the copy AI-generated and are the images template-based?

Yes, and we say so.
- Images and Reels are always **template-rendered** from approved facts.
- Captions are **AI-written only when a model is configured**. In this demo none is, so captions are deterministic, and that is recorded on each creative.
- No paid AI was used to prepare the demo.

### S11. What happens if AI is unavailable?

Nothing breaks. The copywriter falls back to the deterministic template, and rendering, quality checks, approval, scheduling and attribution do not need a model. The same claim and review-term checks run either way.

### S12. What quality checks exist?

- **Assets** (`assets.py`): format, colour mode, exact dimensions and aspect ratio, file size, placeholder text, provenance, clipped text and contrast.
- **Video**: codec, pixel format, frame rate, duration and audio stream.
- **Captions** (`quality.py`): presence, platform length limit, hashtag count and placeholders.
- **Claims** (`claims.py`): numbers, rankings, guarantees and words like "only" or "certified" need an approved fact. Review terms (guarantee, best, #1, free, discount, price…) always go to a person.

The studio shows every check. One failure gives **needs review**, never a silent pass.

### S13. What is the approval process?

There are three gates, each by a person with the right permission, and each audited:
1. The strategy is approved.
2. Each creative is approved in the **Creative studio**, with a review note.
3. Publishing needs either a **publish request** approved in the **AI decision inbox**, or a standing grant that only covers creatives with no review reason.

An approval covers one exact creative. If the caption or files change, the content hash changes and a new approval is needed.

### S14. How does scheduling work?

**Schedule** on an approved creative creates a publish request (one per item and content hash).
- After approval, the publisher attempts it inside the account's window.
- In a live setup, the Celery beat scheduler also picks up due items.
- Rescheduling reuses the existing approval instead of asking again.

In the demo, the Facebook post for 14 Dec is **scheduled**, and the Reel for 26 Nov was approved and then **blocked** by the fixture gate.

### S15. What is simulated and what would be live publishing?

Here `SOCIAL_GROWTH_PUBLISH_MODE=disabled` and the accounts are fixtures. Approving a publish request shows "A fixture account never reaches Meta. Nothing was published.", and there are **0 publications** in the database.

The live path (Facebook photo upload, Instagram image and carousel containers, Reel processing then publish) is proven only in automated tests with a scripted Meta client (`tests/test_growth_publishing.py`). We never mark a fixture result as live.

### S16. How is double publishing avoided?

- One publish request per item and content hash (idempotency key `social.growth_publish:{item}:{hash}`). In the demo the count stayed at 1 after rescheduling.
- A publication record keeps the provider ids, so a second scheduler tick does nothing.
- If a result is unknown (for example a timeout), it is reconciled with Meta before any new post. An operator can clear it explicitly.

Tests: `test_a_second_scheduler_tick_does_not_publish_twice`, `test_instagram_image_publishes_once_and_keeps_provider_ids`, `test_unknown_publish_result_is_reconciled_without_a_second_post`.

### S17. How is a Meta campaign created?

**Marketing → Campaigns → New campaign → Meta** opens a proposal drawer: objective "Website traffic", audience, geography, placement, dates, currency, proposed budget, headline, copy, call to action, creative and destination.
- Saving stores a **draft proposal**. In the demo that is "Northstar — Business Automation Campaign", ₹500 proposed, 1–15 Dec.
- Assembly on Meta is a separate step that needs `META_ADS_MODE=live` and a real ad account. Here it is blocked: "Ads stay outside this demonstration. No campaign was sent to Meta."

### S18. What are campaigns, ad sets, creatives and ads?

This is Meta's hierarchy, and the assembly creates it in order, all **PAUSED**:
- **Campaign**: the objective (traffic) and the overall container.
- **Ad set**: audience, placement, schedule, budget and optimisation (link clicks).
- **Ad creative**: image, headline, copy, call to action, and a link carrying the ad's tracking token.
- **Ad**: joins one creative to one ad set.

`tests/test_meta_campaign_assembly.py` proves this with fixture ids `camp-1 → set-1 → creative-1 → ad-1`, and no request ever contains `ACTIVE`.

### S19. How is unauthorised spend prevented?

1. A proposal is not an authorization. The screen says "Saving it does not authorize spend or activation."
2. Assembly needs Meta mode, credentials and a permitted scope. All are off in the demo.
3. Everything is created paused.
4. Activation needs a separate launch request, a manager approval and positive spend limits. Missing, zero or exhausted limits are refused (tests `test_spend_limits_still_refuse_activation`, `test_exhausted_limit_still_refuses_activation`).
5. New channels and budget increases need manager approval.
6. Every step is audited.

### S20. How are enquiries captured and attributed?

Each post gets a tracking link, `/api/v1/public/r/{token}`.
- A click is recorded, with automated visitors flagged and excluded, then redirected to the capture form with source, channel, UTM and growth parameters.
- When the form is submitted, the lead stores them. Demo: Meera Iyer (fictional), Source `social_post`, Channel `facebook`, campaign `social-growth-v2`.
- Clicks and enquiries are counted separately.
- Forged or unknown ids are ignored, and bad tokens are refused (`tests/test_growth_attribution.py`).

### S21. How does a social enquiry enter the sales pipeline?

It becomes a normal CRM lead and the same intake workflow runs: fit assessment (Meera: 25/100), missing facts, channel eligibility and next action (acknowledge).
- A person qualifies it with verified facts. Self-reported form data alone never qualifies a lead, which is why Meera stays "not qualified".
- From there it is the main demo's path: opportunity → quote → acceptance → close-won (Kavya Rao → Bluepeak Logistics).
- **Social Growth → Performance & leads** counts enquiries, qualified and won.

### S22. What works fully locally?

Everything except contacting Meta:
- accounts, brand facts, strategy and approval, the 30-day plan;
- image, carousel and Reel rendering with quality checks, captions and hashtags;
- creative approval, scheduling, publish requests and the guarded publish attempt;
- campaign proposals and the assembly blocker;
- tracking links, the enquiry form, lead attribution and reporting.

It all runs in Docker on this laptop with mock or disabled providers and no paid services.

### S23. What needs Meta API authorization?

- **Facebook publishing**: `pages_manage_posts`, `pages_read_engagement` and `pages_show_list`.
- **Instagram publishing**: `instagram_basic`, `instagram_content_publish`, `pages_read_engagement` and `pages_show_list`.
- **Insights**: `read_insights` or `instagram_manage_insights`.
- **Ads**: `ads_management` on a real ad account.

These require Meta App Review and business verification. Instagram also requires media at a **public HTTPS** address, and ads need a public destination. The permission list is in `services/growth/accounts.py`. None of this was attempted for the demo.

### S24. How would this be deployed for real clients?

- Host the API, worker, scheduler, Postgres, Redis and object storage behind public HTTPS, so media URLs and the capture form are reachable.
- Complete Meta App Review, then connect each client's Page and Instagram account per tenant.
- Switch `SOCIAL_GROWTH_PUBLISH_MODE` and `META_ADS_MODE` to live per environment.
- Set spend limits and approval grants per client.
- Add tenant branding to the public form (today it shows AGRAYIAN AI LABS).

This is future work. Nothing was deployed or connected for the demo.

### Careful with these (social)

- **"How many likes, reach or clicks did these posts get?"** None. Nothing was published. Reporting shows "Unavailable" for GA4 and no Meta reach, and the one recorded click was an automated browser, which is excluded. Fixture sales are labelled and kept out of real totals.
- **"Why does the image button say 'Learn more'?"** The template's button text is fixed. "Request a Demo" is in the caption and on the last carousel slide.
- **"Why is the Reel silent?"** The renderer adds a silent AAC track because the Reel quality gate requires an audio stream. Music or voice-over is future work.
