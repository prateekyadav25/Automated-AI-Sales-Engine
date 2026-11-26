# Meta advertising demo — campaign proposal, assembly and spend control

**What this shows.** A Meta traffic campaign can be proposed with audience, placement, budget, dates, creative and destination. Saving it never authorizes spend, assembly on Meta is blocked in this demonstration, and activation is always refused. The Campaign → Ad set → Ad creative → Ad hierarchy is proven by automated fixture tests with a scripted client, not by a live Meta account.

| | |
|---|---|
| URL | http://localhost:3030/campaigns and http://localhost:3030/campaigns/73f3ed4d-8642-4543-8b7b-7ce0cd93ab81 (disposable social copy) |
| Role | `admin@northstar.demo`, tenant admin (`campaigns.read`, `campaigns.write`) |
| Data | Proposal "Northstar — Business Automation Campaign": Meta, Website traffic, Facebook feed, IN, Asia/Kolkata, INR ₹500 proposed, 1–15 Dec 2026, headline "Simplify Business Operations", copy from the approved Workflow Automation fact, LEARN_MORE, the approved Facebook image, destination Website capture form |
| Mode | `META_ADS_MODE=disabled` in the copy. No Meta ad account, token or page is configured, and no Meta API is called. |
| Evidence | `social-media-assets/meta-campaign-fixture-results.md`, `social-media-assets/fixture-test-output.txt`, screenshots 17–18d |

## Clicks and expected results

1. **Marketing → Campaigns.** The table shows "Northstar — Business Automation Campaign": meta, **draft**, ₹500, spent ₹0, with CTR, CPC and CPL "—".
2. Click **New campaign** and set **Channel** to **Meta**.
   - The drawer shows Objective "Website traffic", Proposed budget, the note "This amount is a proposal. Saving it does not authorize spend or activation.", operating plan and creative version ids, audience, geography, time zone, placement "Facebook feed", start and end dates, currency, headline, copy, call to action, creative asset and destination "Website capture form".
   - **Click Cancel**, because the proposal already exists.
3. Click the campaign name. The detail page shows:
   - "Proposed budget INR ₹500 · Not authorization to spend";
   - "Recorded spend: Not recorded";
   - "Impressions: Not read back";
   - "Activation: Not activated".
4. Scroll down. Under **Creative**, the headline, copy, LEARN_MORE, the asset URL and the live-execution note: "The capture destination is local … No Meta page id is configured … Paid impressions, clicks, and spend have not been read back."
5. Under **Assembly**, four open checks (campaign paused, ad set paused, creative stored, ad paused), "Not activated" ticked, and the stored blocker: **"Ads stay outside this demonstration. No campaign was sent to Meta."**
6. The right-hand panel reads "Budget and execution boundary · Not activated", "Provider: Not connected", "New channel / Budget increase: Manager approval required" and "Activation: Not authorized".

## How the hierarchy is proven

`apps/api/tests/test_meta_campaign_assembly.py` has 7 tests, which passed on this laptop on 21 Nov 2026. With a scripted client and live HTTP forbidden, they create:
- **campaign** `PAUSED`, `OUTCOME_TRAFFIC`;
- **ad set** `PAUSED`, website destination, link clicks, targeting;
- **ad creative**, with the link carrying the ad's tracking token and `LEARN_MORE`;
- **ad** `PAUSED`.

The tests also prove:
- no request ever contains `ACTIVE`, and a retry sends nothing new;
- a partial failure reuses the stored campaign, and an unknown result is never re-sent;
- missing data, unsupported objectives, a native lead form and LinkedIn are refused without calling Meta;
- spend limits refuse activation (HTTP 409);
- an enquiry carrying the ad's token is attributed to that campaign and ad, while forged ids are ignored.

The ids `camp-1`, `set-1`, `creative-1` and `ad-1` are fixture ids and are labelled as such. They are not stored in the copy.

## Live vs fixture

| Live in the copy | Fixture or not done |
|---|---|
| Saving the proposal, validation, the stored blocker, the detail page, permissions and audit | The Meta objects, which exist only in the scripted test client |
| | Spend, impressions, clicks and conversions, which are never read back |
| | Activation, which is refused by design |

## Why spend cannot happen by accident

1. Saving stores a proposal only.
2. Assembly needs Meta mode, a token, an ad account and a page. All are missing here, and the demonstration scope blocks external effects.
3. Everything is created PAUSED.
4. Activation needs a separate launch request, a manager approval and positive spend limits. Missing, zero or exhausted limits refuse it.
5. Budget increases and new channels need manager approval.

## Limitations

- There is no real Meta ad account. Live use needs Meta Business verification, an ad account, a system-user token with `ads_management`, a Facebook Page id, and the media and capture form at public HTTPS addresses.
- The campaign's "Attributed enquiries" list is empty, because no paid ad with a tracking token exists. Paid attribution is proven by the fixture test, and organic attribution is shown live with Meera Iyer's enquiry.
- "Product: No frozen product context": the operating plan was created for the sample service "Workflow Automation" (list price 0), so no offer price is frozen into the campaign.

## Fallback

Play `recording/social-media-and-ads-demo.mp4` from about 4:10 (detail page 4:29), or show screenshots 17–18d and `meta-campaign-fixture-results.md`.

## What not to click

- **Save** in the New campaign drawer (it would create a duplicate). Use **Cancel**.
- **Inspect grant** and **Open content studio** are safe, but they leave the story.
- There is no assemble or activate button in the interface. Do not call the API by hand during the demo.
