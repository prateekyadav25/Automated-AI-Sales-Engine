# Captions and hashtags — social demo creatives

These are copied from the creatives stored in the disposable social copy (web http://localhost:3030, API http://localhost:8032). Northstar Digital Services is fictional. Every fact used is operator-entered SAMPLE information, not read from a live website.

**How the copy was written.** The copy has no language model configured (`LLM_PROVIDER=mock`), so every caption below is marked **Written by: Deterministic**. The deterministic copywriter (`apps/api/app/services/growth/copywriter.py`) builds the caption from:
- the lead approved fact;
- the second approved fact for that slot;
- the strategy's call to action ("Request a Demo");
- the slot's tracking link.

Hashtags come only from approved theme facts: Facebook keeps 3 and Instagram keeps 5. No paid AI service was called, and no caption claims to come from one.

**Tracking links.** The links point at the copy (`localhost:8032/api/v1/public/r/…`), so they work only while the copy is running. A live tenant would use its public HTTPS API address.

---

## 1. Facebook image — "Automate Repetitive Business Tasks"

- Account: Northstar Digital Services — Facebook (fixture, not live)
- Slot: Monday 14 Dec 2026, 14:00 IST, Workflow Automation pillar
- File: `facebook-post.jpg`
- Review: approved in the creative studio ("Checked against the approved facts and the brand palette.")

Caption:

```
Automate Repetitive Business Tasks

Workflow Automation. Northstar automates approvals, data entry and routine reports so teams spend less time on manual work.

Request a Demo. http://localhost:8032/api/v1/public/r/JYt1Go39ngO8wwsV
```

Hashtags: `#DigitalTransformation #BusinessAutomation #DataDrivenDecisionMaking`

Alt text: "Graphic with the headline: Automate Repetitive Business Tasks."

Caption checks: caption present (231 characters), length 300 of 63,206, 3 hashtags, no placeholders. All passed.

## 2. Instagram image — "Turn Business Data Into Decisions"

- Account: Northstar Digital Services — Instagram Professional (fixture, not live)
- Slot: Saturday 12 Dec 2026, 15:30 IST, Data Dashboards pillar
- File: `instagram-post.jpg`
- Review: approved in the creative studio

Caption:

```
Turn Business Data Into Decisions

Business Analytics Dashboards. Northstar dashboards bring sales, operations and finance figures into one view that owners can check every morning.

Request a Demo. Link: http://localhost:8032/api/v1/public/r/c3U75x_vCOToLOE5
```

Hashtags: `#DigitalTransformation #BusinessAutomation #DataDrivenDecisionMaking #AIPoweredBusinessProcesses`

Alt text: "Graphic with the headline: Turn Business Data Into Decisions."

Caption checks: caption present (259 characters), length 356 of 2,200, 4 hashtags, no placeholders. All passed.

## 3. Instagram carousel — "Works With the Tools You Already Use" (5 slides)

- Account: Northstar Digital Services — Instagram Professional (fixture, not live)
- Slot: Tuesday 1 Dec 2026, 15:30 IST, AI for Business pillar
- Files: `carousel-01.jpg` … `carousel-05.jpg`
- Review: approved in the creative studio

Caption:

```
Works With the Tools You Already Use. Northstar connects AI assistants to the email, spreadsheets and CRM a business already runs on.

AI-Assisted Business Solutions. Northstar adds AI assistants to everyday work so teams can draft replies, summarise documents and sort incoming requests.

Request a Demo. Link: http://localhost:8032/api/v1/public/r/HPpP-GbOTovAcyjH
```

Hashtags: `#DigitalTransformation #BusinessAutomation #DataDrivenDecisionMaking #AIPoweredBusinessProcesses`

Alt text: "Graphic with the headline: Works With the Tools You Already Use."

Caption checks: caption present (366 characters), length 463 of 2,200, 4 hashtags, no placeholders. All passed.

Slide text:
1. "Works With the Tools You Already Use" (title slide)
2. "Works With the Tools You Already Use": "Northstar connects AI assistants to the email, spreadsheets and CRM a business already runs on."
3. "AI-Assisted Business Solutions": "Northstar adds AI assistants to everyday work so teams can draft replies, summarise documents and sort incoming requests."
4. "A Person Approves Every AI Suggestion": "Northstar designs AI features so that a team member reviews the output before it reaches a customer."
5. "Request a Demo", with the footer "The link is in the caption."

## 4. Instagram Reel — "Website Development"

- Account: Northstar Digital Services — Instagram Professional (fixture, not live)
- Slot: Thursday 26 Nov 2026, 15:30 IST, Digital Transformation pillar
- Files: `instagram-reel.mp4`, `instagram-reel-cover.jpg`
- Review: approved on camera in `recording/social-media-and-ads-demo.mp4`. It was then scheduled and its publish request was approved in the decision inbox. The fixture gate stopped it: "A fixture account never reaches Meta. Nothing was published."

Caption:

```
Website Development. Northstar builds business websites that send every enquiry straight into a sales pipeline.

From Paper Registers to Connected Systems. Northstar replaces scattered spreadsheets and paper records with one connected business system.

Request a Demo. Link: http://localhost:8032/api/v1/public/r/jIF3a691WSTQog-Y
```

Hashtags: `#DigitalTransformation #BusinessAutomation #DataDrivenDecisionMaking #AIPoweredBusinessProcesses`

Alt text: "Graphic with the headline: Website Development."

Caption checks: caption present (329 characters), length 426 of 2,200, 4 hashtags, no placeholders. All passed.

---

## What the copy deliberately does not contain

- The unreviewed sample claim "Northstar automation saves clients 20 hours of manual work every week." It is still `needs_review`, so the planner never offers it to a caption.
- Prices, discounts, rankings or guarantees. Approved facts contain none, and the strategy's review terms (guarantee, best, #1, free, discount, price and others) would send any such caption to a person.
