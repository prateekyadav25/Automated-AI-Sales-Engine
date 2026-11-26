"""Jury demo story for the fictional Northstar Digital Services workspace.

Every record is created through the authenticated HTTP API, so permissions,
validation, audit rows, and deterministic rules run exactly as in the product.
All companies, people, and email domains are fictional (.example). No provider
is called: the jury stack runs mock providers and keeps publishing disabled.

Phases (each is safe to re-run; existing records are reused by name):
    setup   ICP, catalogue, markets, target accounts, knowledge-backed brand facts
    growth  Fixture Meta accounts, strategy, calendar, image + Reel, approvals,
            publish attempt (blocked), tracking link
    sales   Qualify the captured Bluepeak enquiry, opportunity, task, quote,
            recorded acceptance, close-won, onboarding evidence, extra pipeline

Run inside the jury API container:
    python /jury/northstar_story.py setup
    python /jury/northstar_story.py growth
    (submit the enquiry through the tracking link in a browser)
    python /jury/northstar_story.py sales
"""

from __future__ import annotations

import json
import os
import sys
from datetime import UTC, date, datetime, timedelta

import httpx

API = os.environ.get("JURY_API", "http://127.0.0.1:8000") + "/api/v1"
PASSWORD = "Agrarian!Demo1"
ADMIN = "admin@northstar.demo"
SELLER = "seller@northstar.demo"
SAMPLE = "Fictional sample record for the jury demonstration."

ENQUIRY_EMAIL = "kavya.rao@bluepeak-logistics.example"
BLUEPEAK = {
    "name": "Bluepeak Logistics",
    "industry": "logistics",
    "website": "https://bluepeak-logistics.example",
    "domain": "bluepeak-logistics.example",
    "hq_country": "India",
    "employee_count": 350,
    "target_tier": "tier_1",
    "notes": f"{SAMPLE} Target account from the logistics market review.",
}
PIPELINE = [
    {
        "account": {"name": "Kestrel Auto Components", "industry": "manufacturing", "domain": "kestrel-auto.example", "hq_country": "India", "employee_count": 600},
        "lead": ("Rohit", "Kulkarni", "Head of IT"),
        "opportunity": ("Kestrel Auto - Cloud Migration Assessment", "discovery", "450000", 20, "Confirm the plant systems in scope"),
    },
    {
        "account": {"name": "Orbit Cold Chain", "industry": "logistics", "domain": "orbit-coldchain.example", "hq_country": "India", "employee_count": 280},
        "lead": ("Sneha", "Pillai", "Operations Director"),
        "opportunity": ("Orbit Cold Chain - Managed Cloud Operations", "proposal", "1800000", 50, "Walk the COO through the proposal"),
    },
    {
        "account": {"name": "Tidewater Freight", "industry": "logistics", "domain": "tidewater-freight.example", "hq_country": "India", "employee_count": 900},
        "lead": ("Imran", "Sheikh", "CIO"),
        "opportunity": ("Tidewater Freight - 24x7 Service Desk", "negotiation", "960000", 70, "Agree the service-desk hours"),
    },
    {
        "account": {"name": "Saffron Retail Stores", "industry": "retail", "domain": "saffron-retail.example", "hq_country": "India", "employee_count": 150},
        "lead": ("Meghna", "Bose", "IT Manager"),
        "opportunity": None,
    },
]


class Client:
    def __init__(self, email: str) -> None:
        self.http = httpx.Client(timeout=180)
        response = self.http.post(f"{API}/auth/login", json={"email": email, "password": PASSWORD})
        response.raise_for_status()
        self.http.headers["Authorization"] = f"Bearer {response.json()['data']['access_token']}"
        self.me = self.get("/auth/me")["user"]

    def call(self, method: str, path: str, body: dict | None = None, ok=(200,)) -> dict | list:
        response = self.http.request(method, f"{API}{path}", json=body)
        if response.status_code not in ok:
            raise SystemExit(f"{method} {path} -> {response.status_code}: {response.text[:800]}")
        payload = response.json()
        return payload.get("data", payload) if isinstance(payload, dict) else payload

    def get(self, path: str):
        return self.call("GET", path)

    def post(self, path: str, body: dict | None = None):
        return self.call("POST", path, body or {})


def _by_name(rows: list[dict], name: str, key: str = "name") -> dict | None:
    return next((row for row in rows if row.get(key) == name), None)


def _account(c: Client, spec: dict) -> dict:
    existing = _by_name(c.get(f"/accounts?q={spec['name'].replace(' ', '%20')}&page_size=50"), spec["name"])
    if existing:
        return existing
    body = {"ownership": "prospect", "target_tier": "tier_2", "notes": SAMPLE, **spec}
    body.setdefault("website", f"https://{spec['domain']}")
    return c.post("/accounts", body)


def _state_path() -> str:
    return os.environ.get("JURY_STATE", "/tmp/northstar_state.json")


def _save(state: dict) -> None:
    with open(_state_path(), "w", encoding="utf-8") as handle:
        json.dump(state, handle, indent=2, default=str)


def _load() -> dict:
    try:
        with open(_state_path(), encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError:
        return {}


def setup() -> dict:
    c = Client(ADMIN)
    state = _load()
    icps = c.get("/icps")
    icp = _by_name(icps, "Mid-market logistics and manufacturing IT modernisation")
    if icp is None:
        icp = c.post(
            "/icps",
            {
                "name": "Mid-market logistics and manufacturing IT modernisation",
                "industries": "logistics,manufacturing",
                "geographies": "india",
                "min_employees": 100,
                "max_employees": 1500,
                "description": "Indian logistics and manufacturing companies moving ageing on-premise systems to managed cloud. " + SAMPLE,
                "is_default": True,
                "personas": "Head of IT,CIO,Operations Director",
                "seniorities": "cxo,director,head",
                "job_functions": "information technology,operations",
                "keywords": "cloud migration,managed cloud,service desk",
            },
        )
    state["icp_id"] = icp["id"]

    products = c.get("/lifecycle/products")
    catalogue = [
        ("NS-MCO", "Managed Cloud Operations", "subscription", "150000", "Monthly managed cloud operations for up to 40 servers."),
        ("NS-CMA", "Cloud Migration Assessment", "one_time", "450000", "Four-week assessment with a written rollback plan."),
        ("NS-SD", "24x7 Service Desk", "subscription", "80000", "English and Hindi service desk, monthly."),
    ]
    for sku, name, kind, price, description in catalogue:
        if _by_name(products, sku, "sku") is None:
            c.post("/lifecycle/products", {"sku": sku, "name": name, "kind": kind, "list_price": price, "currency": "INR", "description": description})
    state["products"] = {row["sku"]: row["id"] for row in c.get("/lifecycle/products")}

    markets = c.get("/market")
    for name, industry, description in (
        ("India logistics IT modernisation", "logistics", "Warehouse and freight operators replacing ageing on-premise servers."),
        ("Maharashtra manufacturing cloud adoption", "manufacturing", "Auto-component and process plants moving ERP and plant IT to managed cloud."),
    ):
        market = _by_name(markets, name)
        if market is None:
            market = c.post("/market", {"name": name, "industry": industry, "geography": "india", "description": f"{description} {SAMPLE}"})
        c.post(f"/market/{market['id']}/score")
    state["markets"] = [row["id"] for row in c.get("/market")]

    state["bluepeak_account_id"] = _account(c, BLUEPEAK)["id"]

    c.call("PUT", "/social-growth/brand/settings", {"website_url": "https://northstar-digital.example"})
    brand = c.get("/social-growth/brand")
    existing = {row.get("statement"): row for row in brand.get("facts", [])}
    facts = []
    for category, statement, page in (
        ("service", "Managed Cloud Operations for mid-market logistics and manufacturing teams.", "services"),
        ("service", "A Cloud Migration Assessment with a written rollback plan for every workload.", "services/migration"),
        ("product", "A 24x7 Service Desk that answers in English and Hindi.", "services/service-desk"),
        ("claim", "Certified cloud engineers run every Northstar migration.", "about"),
    ):
        row = existing.get(statement)
        if row is None:
            row = c.post(
                "/social-growth/brand/facts",
                {"category": category, "statement": statement, "source_url": f"https://northstar-digital.example/{page}", "evidence": f"Operator-entered fact for the fictional jury demo: {statement}", "approve": True},
            )["fact"]
        facts.append(row["id"])
    state["fact_ids"] = facts
    _save(state)
    return state


def _fixture_account(c: Client, platform: str) -> dict:
    for row in c.get("/social-growth/accounts"):
        if row["platform"] == platform and row["provenance"] == "fixture" and row["status"] != "disconnected":
            return row
    return c.post("/social-growth/accounts/fixture", {"platform": platform, "name": f"Northstar {platform.capitalize()} (fixture)"})["account"]


def growth() -> dict:
    c = Client(ADMIN)
    state = _load()
    facts = state["fact_ids"]
    instagram = _fixture_account(c, "instagram")
    facebook = _fixture_account(c, "facebook")
    state["growth_accounts"] = {"instagram": instagram["id"], "facebook": facebook["id"]}

    forms = c.get("/acquisition/form-keys")
    form = _by_name(forms, "Northstar cloud readiness enquiry")
    form_id = form["id"] if form else c.post("/acquisition/form-keys", {"name": "Northstar cloud readiness enquiry"})["id"]
    state["form_key_id"] = form_id

    current = c.get("/social-growth/strategy")
    approved = (current or {}).get("approved") if isinstance(current, dict) else None
    if not approved:
        draft = c.call(
            "PUT",
            "/social-growth/strategy",
            {
                "objective": "More qualified enquiries from logistics and manufacturing IT leaders in Pune and Mumbai.",
                "optimization_metric": "reach",
                "pillars": [
                    {"key": "offer", "name": "What Northstar runs", "fact_ids": [facts[0], facts[1]]},
                    {"key": "proof", "name": "How we work", "fact_ids": [facts[2], facts[3]]},
                ],
                "audiences": ["IT heads at logistics companies in Pune and Mumbai", "Plant IT managers in Maharashtra"],
                "cadence": {instagram["id"]: {"formats": {"image": 2, "reel": 1}}, facebook["id"]: {"formats": {"image": 2}}},
                "call_to_action": "Book a free cloud readiness call",
                "destination_kind": "form",
                "destination_form_key_id": form_id,
                "auto_create": True,
                "auto_schedule": False,
                "horizon_days": 30,
            },
        )
        c.post(f"/social-growth/strategy/{draft['id']}/approve")
        c.post("/social-growth/calendar/plan")

    items = c.get("/social-growth/calendar")["items"]
    with_creative = [row for row in items if row["status"] not in {"planned", "skipped"}]
    image_slot = next((row for row in with_creative if row["platform"] == "instagram" and row["format"] == "image"), None) or next(
        row for row in items if row["platform"] == "instagram" and row["format"] == "image" and row["status"] == "planned"
    )
    reel_slot = next((row for row in with_creative if row["platform"] == "instagram" and row["format"] == "reel"), None) or next(
        row for row in items if row["platform"] == "instagram" and row["format"] == "reel" and row["status"] == "planned"
    )
    fb_slot = next((row for row in with_creative if row["platform"] == "facebook" and row["format"] == "image"), None) or next(
        row for row in items if row["platform"] == "facebook" and row["format"] == "image" and row["status"] == "planned"
    )

    def creative_for(slot: dict) -> dict:
        if slot.get("creative_id"):
            return c.get(f"/social-growth/creatives/{slot['creative_id']}")
        return c.post(f"/social-growth/calendar/{slot['id']}/creative")

    image = creative_for(image_slot)
    reel = creative_for(reel_slot)
    pending = creative_for(fb_slot)
    for creative in (image, reel):
        if creative["status"] != "approved" and creative["quality_state"] == "passed":
            c.post(f"/social-growth/creatives/{creative['id']}/review", {"decision": "approve", "note": "Approved for the jury demo. Publishing stays disabled."})
    image = c.get(f"/social-growth/creatives/{image['id']}")
    reel = c.get(f"/social-growth/creatives/{reel['id']}")
    scheduled = c.post(f"/social-growth/calendar/{image_slot['id']}/schedule")
    attempt = c.post(f"/social-growth/calendar/{image_slot['id']}/publish")
    state.update(
        {
            "image_slot_id": image_slot["id"],
            "reel_slot_id": reel_slot["id"],
            "facebook_slot_id": fb_slot["id"],
            "image_creative_id": image["id"],
            "image_status": image["status"],
            "reel_creative_id": reel["id"],
            "reel_status": reel["status"],
            "pending_creative_id": pending["id"],
            "pending_status": pending["status"],
            "tracking_link": image["link_url"],
            "schedule_result": scheduled,
            "publish_attempt": attempt,
        }
    )
    _save(state)
    return state


def _lead_by_email(c: Client, email: str) -> dict | None:
    rows = c.get(f"/leads?q={email.split('.')[0]}&page_size=50")
    return next((row for row in rows if row.get("email") == email), None)


def sales() -> dict:
    c = Client(ADMIN)
    seller = Client(SELLER)
    state = _load()
    lead = _lead_by_email(c, ENQUIRY_EMAIL)
    if lead is None:
        raise SystemExit("The Bluepeak enquiry has not been captured yet. Submit it through the tracking link first.")
    state["lead_id"] = lead["id"]
    state["assessment"] = c.get(f"/leads/{lead['id']}/assessment")

    if lead.get("owner_id") != seller.me["id"]:
        c.post(f"/leads/{lead['id']}/assign", {"owner_id": seller.me["id"]})

    facts = [
        {"facet": "business_need", "fact_class": "verified", "value": "move three warehouse sites off ageing on-premise servers", "relation": "present", "source": "operator", "excerpt": "Confirmed on the discovery call (fictional)."},
        {"facet": "agreed_next_step", "fact_class": "verified", "value": "review a migration proposal", "relation": "present", "source": "operator", "excerpt": "Kavya asked for a proposal (fictional)."},
        {"facet": "industry", "fact_class": "verified", "value": "logistics", "relation": "match", "source": "operator"},
        {"facet": "employees", "fact_class": "verified", "value": "350", "relation": "inside_range", "source": "operator"},
    ]
    qualification = c.post(f"/leads/{lead['id']}/sales-qualification", {"facts": facts})
    state["qualification"] = qualification
    opportunity_id = qualification.get("opportunity_id")
    if not opportunity_id:
        raise SystemExit(f"Qualification did not open an opportunity: {qualification}")
    state["opportunity_id"] = opportunity_id

    opportunity = c.get(f"/opportunities/{opportunity_id}")
    if opportunity["stage"] not in {"closed_won", "closed_lost"}:
        patch = {key: opportunity.get(key) for key in ("account_id", "name", "stage", "amount", "probability", "expected_close", "next_step", "owner_id", "lead_id", "campaign_id", "ad_id", "utm_source", "utm_medium", "utm_campaign")}
        patch.update(
            {
                "name": "Bluepeak Logistics - Managed Cloud Operations",
                "stage": "proposal",
                "amount": "1800000",
                "probability": 60,
                "expected_close": (date.today() + timedelta(days=30)).isoformat(),
                "next_step": "Kavya to review the migration proposal",
                "owner_id": seller.me["id"],
            }
        )
        c.call("PATCH", f"/opportunities/{opportunity_id}", patch)

    tasks = c.get("/tasks?page_size=100")
    title = "Call Kavya Rao to confirm the migration scope"
    if _by_name(tasks, title, "title") is None:
        c.post(
            "/tasks",
            {
                "title": title,
                "description": "Confirm the three warehouse sites and the March deadline before the proposal review. " + SAMPLE,
                "priority": "high",
                "due_at": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
                "owner_id": seller.me["id"],
                "entity_type": "opportunity",
                "entity_id": opportunity_id,
            },
        )

    account_id = state["bluepeak_account_id"]
    contacts = c.get("/contacts?q=kavya&page_size=50")
    contact = next((row for row in contacts if row.get("email") == ENQUIRY_EMAIL), None)
    if contact is None:
        raise SystemExit("The capture did not create a contact for Kavya Rao.")
    if contact.get("buying_role") != "economic_buyer" or contact.get("account_id") != account_id:
        body = {key: contact.get(key) for key in ("account_id", "first_name", "last_name", "email", "phone", "title", "seniority", "department", "buying_role", "consent_email", "opt_out", "linkedin_url", "preferred_channel", "consent_voice")}
        body.update({"account_id": account_id, "title": body.get("title") or "Head of IT", "buying_role": "economic_buyer"})
        c.call("PATCH", f"/contacts/{contact['id']}", body)
    state["contact_id"] = contact["id"]

    commercial = c.get(f"/opportunities/{opportunity_id}/commercial")
    if not commercial.get("won"):
        quotes = [row for row in c.get("/lifecycle/quotes") if row["opportunity_id"] == opportunity_id]
        quote = next((row for row in quotes if row["status"] in {"issued", "accepted"}), None)
        if quote is None:
            quote = c.post(
                "/lifecycle/quotes",
                {
                    "opportunity_id": opportunity_id,
                    "discount_pct": 5,
                    "tax_pct": 18,
                    "scope_text": "Managed Cloud Operations for three warehouse sites, plus a one-time Cloud Migration Assessment.",
                    "terms": "Fictional sample terms for the jury demo. Net 30.",
                    "billing_cadence": "annual",
                    "service_start": (date.today() + timedelta(days=14)).isoformat(),
                    "service_end": (date.today() + timedelta(days=14 + 365)).isoformat(),
                    "valid_until": (datetime.now(UTC) + timedelta(days=21)).isoformat(),
                    "offer_label": "Bluepeak cloud move",
                    "lines": [
                        {"product_id": state["products"]["NS-MCO"], "quantity": 12},
                        {"product_id": state["products"]["NS-CMA"], "quantity": 1},
                    ],
                },
            )
            quote = c.post(f"/lifecycle/quotes/{quote['id']}/issue")
        state["quote_id"] = quote["id"]
        if quote["status"] != "accepted":
            state["acceptance"] = c.post(
                f"/workflow/quotes/{quote['id']}/accept",
                {"contact_id": contact["id"], "relationship": "economic_buyer", "source": "manual", "evidence": "Sample acceptance recorded by the operator for the fictional jury demo. No signature provider is connected."},
            )
        state["close_won"] = c.post(f"/opportunities/{opportunity_id}/close-won", {"quote_id": quote["id"], "note": "Operator decision for the fictional jury demo. No payment or contract is recorded."})
    else:
        state["close_won"] = commercial

    purchase_id = state["close_won"].get("purchase_id")
    if purchase_id:
        view = c.get(f"/lifecycle/purchases/{purchase_id}/followthrough")
        plan = view.get("plan") or {}
        items = plan.get("items") or view.get("items") or []
        done = 0
        for item in items:
            if done >= 2:
                break
            if item.get("status") in {"open", "", None}:
                c.post(f"/lifecycle/onboarding/{plan['id']}/items/{item['id']}/evidence", {"note": "Kickoff call held with Kavya Rao (fictional sample).", "source": "operator"})
                done += 1
        state["followthrough"] = c.get(f"/lifecycle/purchases/{purchase_id}/followthrough")

    pipeline = []
    for spec in PIPELINE:
        account = _account(c, {**spec["account"], "notes": SAMPLE})
        first, last, title = spec["lead"]
        email = f"{first.lower()}.{last.lower()}@{spec['account']['domain']}"
        row = _lead_by_email(c, email)
        if row is None:
            row = c.post(
                "/leads",
                {"account_id": account["id"], "first_name": first, "last_name": last, "email": email, "company_name": account["name"], "title": title, "source": "inbound", "channel": "website", "consent_email": True, "notes": SAMPLE},
            )
        entry = {"account": account["name"], "lead_id": row["id"]}
        if spec["opportunity"]:
            name, stage, amount, probability, next_step = spec["opportunity"]
            existing = _by_name(c.get(f"/opportunities?q={name.split(' - ')[0].replace(' ', '%20')}&page_size=50"), name)
            if existing is None:
                existing = c.post(
                    "/opportunities",
                    {"account_id": account["id"], "name": name, "stage": stage, "amount": amount, "probability": probability, "expected_close": (date.today() + timedelta(days=45)).isoformat(), "next_step": next_step, "owner_id": seller.me["id"], "lead_id": row["id"]},
                )
            entry["opportunity_id"] = existing["id"]
        pipeline.append(entry)
    state["pipeline"] = pipeline
    _save(state)
    return state


if __name__ == "__main__":
    phase = sys.argv[1] if len(sys.argv) > 1 else ""
    runners = {"setup": setup, "growth": growth, "sales": sales}
    if phase not in runners:
        raise SystemExit(f"Usage: northstar_story.py {'|'.join(runners)}")
    print(json.dumps(runners[phase](), indent=2, default=str))
