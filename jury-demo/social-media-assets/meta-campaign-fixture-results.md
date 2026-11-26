# Meta campaign — proposal and fixture results

**Summary.** A Meta traffic campaign proposal was saved through the real **New campaign** drawer in the disposable social copy, and it stays a non-activated draft. Assembling it on Meta is blocked in this demonstration, and nothing was sent to Meta. The full Campaign → Ad set → Ad creative → Ad hierarchy is proven by the existing automated fixture tests, which use a scripted client in place of Meta.

The copy runs with `META_ADS_MODE=disabled`. No Meta ad account, token or page is configured, and no Meta API was called.

## 1. The saved proposal

Created on Sunday 22 Nov 2026 at 00:49 IST through `/campaigns` → **New campaign** → **Save** (screenshots `17-campaign-drawer-filled.png` and `18-campaign-proposal-saved.png`). The step runner is `jury-demo/scripts/social-steps.mjs campaign jury-demo/scripts/social-campaign.json`.

| Field | Value |
|---|---|
| Campaign id | `73f3ed4d-8642-4543-8b7b-7ce0cd93ab81` (copy only) |
| Name | Northstar — Business Automation Campaign |
| Channel / objective | meta / traffic (Website traffic) |
| Proposed budget | INR ₹500 ("Not authorization to spend") |
| Audience | Indian SME decision-makers: business owners, operations managers and IT decision-makers |
| Geography / time zone | IN / Asia/Kolkata |
| Placement | facebook_feed |
| Dates | 2026-12-01 to 2026-12-15 |
| Headline | Simplify Business Operations |
| Copy | "Northstar automates approvals, data entry and routine reports so teams spend less time on manual work. Request a Demo." (approved fact `Workflow Automation`) |
| Call to action | LEARN_MORE |
| Creative asset | The approved Facebook image `facebook-post.jpg` (copy media URL) |
| Destination | website_form (Website capture form) |
| Operating plan / creative version | `dcc0d4e9-…` "Workflow Automation" plan, authorized creative version `fa98fe70-…` |

## 2. Stored state after saving and requesting assembly

`POST /api/v1/lifecycle/campaigns/{id}/assemble` was called once. The response and the stored record match:

| Field | Value |
|---|---|
| status | `draft` |
| activated | `false` |
| assembly_status | `blocked` |
| assembly_blocker | "Ads stay outside this demonstration. No campaign was sent to Meta." |
| live_execution_ready | `false` |
| live_execution_note | "The capture destination is local. Live execution is not ready. The creative asset is local. Live execution is not ready. No Meta page id is configured for the creative. Live execution is not ready. Paid impressions, clicks, and spend have not been read back." |
| spent / impressions / clicks / conversions | 0 / 0 / 0 / 0, shown on screen as "Not recorded" and "Not read back" |
| external_campaign_id, ad set, creative and ad ids | empty |
| provider | empty ("Not connected") |

The detail page `/campaigns/73f3ed4d-…` shows the following (screenshots `18b`, `18c`, `18d`):
- "Activation: Not activated".
- The five assembly checks. The four Meta objects are open, and "Not activated" is ticked.
- The stored blocker.
- "Budget increase: Manager approval required".
- "Activation: Not authorized".

Database check after the whole session: no Meta campaign has `status = launched` or an external campaign id.

## 3. Fixture tests for assembly (`apps/api/tests/test_meta_campaign_assembly.py`)

These ran on Saturday 21 Nov 2026 on this laptop: 7 passed. The fixture forbids any live HTTP client (`httpx.Client` is replaced with a function that fails the test), so the ids below are **fixture ids from a scripted client, not Meta ids**.

| Test | What it proves |
|---|---|
| `test_paused_meta_assembly_and_attributed_enquiry` | Builds the full hierarchy in order: campaign → ad set → ad creative → ad. Each is created `PAUSED`, and none of the four requests contains `ACTIVE`. The objective is `OUTCOME_TRAFFIC`, with no daily budget on the campaign. The ad set uses destination `WEBSITE` and optimization `LINK_CLICKS`. The creative's link carries the ad's tracking token and `LEARN_MORE`. Re-running sends no new requests. Activation is refused (HTTP 409). An enquiry that carries the ad's token is attributed to that campaign and ad. A forged campaign or ad id from the browser is ignored. A token from another tenant attributes nothing. No email is sent, and no opportunity is created automatically. |
| `test_required_and_unsupported_objectives_do_not_call_meta` | A missing audience gives 422. An awareness objective, a native lead form, LinkedIn, and a provider without completed setup are all reported as `unsupported`, with zero requests. |
| `test_partial_failure_is_replayed_without_rebuilding_the_campaign` | If the ad set is refused, the stored campaign is reused on retry: exactly one campaign request, and spend stays 0. |
| `test_unknown_create_is_not_repeated` | When the result is unknown, the create is not sent again. It stays `unresolved` with "not repeated". |
| `test_prepared_and_expired_scopes_do_not_release_ads` | A demonstration scope that is prepared, expired or past its date blocks ads, email and social publishing. |
| `test_spend_limits_still_refuse_activation` | Missing, invalid or zero spend limits mean no spend is allowed. |
| `test_exhausted_limit_still_refuses_activation` | Once the daily limit has been used, launching is refused with HTTP 409. |

The hierarchy as the fixture builds it:

```
Campaign  camp-1    PAUSED  objective OUTCOME_TRAFFIC        (fixture id)
 └─ Ad set  set-1     PAUSED  WEBSITE · LINK_CLICKS · targeting   (fixture id)
     └─ Ad creative  creative-1   object_story_spec: link + tracking token + LEARN_MORE   (fixture id)
         └─ Ad  ad-1          PAUSED  adset set-1 · creative creative-1   (fixture id)
```

The related publishing gates are covered in the same run (31 tests passed across five files):
- `test_growth_release_gates.py`
- `test_growth_publishing.py`
- `test_growth_creative.py`
- `test_growth_attribution.py`

The full verbose output is in `fixture-test-output.txt` in this folder. It was produced by the command:

```
cd apps/api
python -m pytest -v -p no:cacheprovider tests/test_meta_campaign_assembly.py tests/test_growth_release_gates.py tests/test_growth_publishing.py tests/test_growth_creative.py tests/test_growth_attribution.py
```

It used an empty env file and every provider set to mock (`LLM_PROVIDER`, `EMAIL_PROVIDER`, `META_ADS_MODE=mock` and the others). The tests hand the scripted client to the assembler directly, and the autouse fixture makes any attempt to build a real network client fail the test.

## What this does not show

- No real Meta ad account, campaign, ad set, creative or ad exists.
- There is no real spend, impression, click, cost or conversion. The detail page reads "Not recorded" and "Not read back", never zero dressed up as a result.
- The paid-ad attribution path (enquiry → campaign and ad) is proven by the fixture test. In the copy, the enquiry is attributed through the organic post's tracking link, because no paid ad exists to carry a token.
