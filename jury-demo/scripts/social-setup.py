"""Prepare the social media and advertising demo in the disposable copy (agrayian-social).

Uses only the public API, the same endpoints the web app calls. Every record is
operator-entered sample information for the fictional Northstar Digital Services.
It refuses to run against anything but the copy on port 8032, so the jury demo
on 8022 cannot be changed by mistake. Safe to re-run: existing records are kept.

    apps/api/.venv/Scripts/python.exe jury-demo/scripts/social-setup.py prepare
    apps/api/.venv/Scripts/python.exe jury-demo/scripts/social-setup.py status
"""

from __future__ import annotations

import json
import os
import sys

import httpx

API = os.environ.get("SOCIAL_API", "http://localhost:8032").rstrip("/")
EMAIL = os.environ.get("JURY_EMAIL", "admin@northstar.demo")
PASSWORD = os.environ.get("JURY_PASSWORD", "Agrarian!Demo1")
GROWTH = "/api/v1/social-growth"

SAMPLE = "Operator-entered sample information for the fictional Northstar Digital Services (jury demonstration). Not read from a live website."

FB_NAME = "Northstar Digital Services — Facebook"
IG_NAME = "Northstar Digital Services — Instagram Professional"
FORM_NAME = "Northstar — Request a Demo"
PRODUCT_SKU = "NS-WFA"

# (key, category, statement, approve, evidence). Order matters: colours are used
# in creation order (gradient start, gradient end, accent).
FACTS = [
    ("company", "company_name", "Northstar Digital Services", True, SAMPLE),
    ("industry", "description", "Northstar Digital Services is an IT services company for Indian small and medium enterprises.", True, SAMPLE),
    ("positioning", "description", "Northstar Digital Services provides technology solutions that simplify day-to-day business operations.", True, SAMPLE),
    ("location", "location", "Northstar Digital Services works with businesses across India.", True, SAMPLE),
    ("w1", "service", "Automate Repetitive Business Tasks", True, SAMPLE),
    ("w2", "service", "Workflow Automation. Northstar automates approvals, data entry and routine reports so teams spend less time on manual work.", True, SAMPLE),
    ("d1", "service", "Turn Business Data Into Decisions", True, SAMPLE),
    ("d2", "service", "Business Analytics Dashboards. Northstar dashboards bring sales, operations and finance figures into one view that owners can check every morning.", True, SAMPLE),
    ("a1", "service", "AI-Assisted Business Solutions. Northstar adds AI assistants to everyday work so teams can draft replies, summarise documents and sort incoming requests.", True, SAMPLE),
    ("a2", "description", "A Person Approves Every AI Suggestion. Northstar designs AI features so that a team member reviews the output before it reaches a customer.", True, SAMPLE),
    ("a3", "service", "Works With the Tools You Already Use. Northstar connects AI assistants to the email, spreadsheets and CRM a business already runs on.", True, SAMPLE),
    ("t1", "service", "Website Development. Northstar builds business websites that send every enquiry straight into a sales pipeline.", True, SAMPLE),
    ("t2", "service", "From Paper Registers to Connected Systems. Northstar replaces scattered spreadsheets and paper records with one connected business system.", True, SAMPLE),
    ("t3", "description", "Digital Transformation, One Step at a Time. Northstar starts with the process that takes a team the most hours each week, then builds from there.", True, SAMPLE),
    ("s1", "description", "How a Northstar Project Runs. Each engagement starts with a workflow review, then a written plan, a build phase and staff training.", True, SAMPLE),
    ("s2", "description", "See It Working Before You Decide. Northstar shows a working demonstration on sample data before a project begins.", True, SAMPLE),
    ("theme1", "theme", "Digital transformation", True, SAMPLE),
    ("theme2", "theme", "Business automation", True, SAMPLE),
    ("theme3", "theme", "Data-driven decision-making", True, SAMPLE),
    ("theme4", "theme", "AI-powered business processes", True, SAMPLE),
    ("navy", "color", "#0B1F3A", True, "Navy. Primary brand colour. " + SAMPLE),
    ("cyan", "color", "#0E7490", True, "Cyan. Secondary brand colour. " + SAMPLE),
    ("white", "color", "#FFFFFF", True, "White. Accent and text colour. " + SAMPLE),
    ("voice", "voice", "Plain, practical and friendly. Short sentences, no hype, written for busy business owners.", True, SAMPLE),
    ("audience", "description", "Northstar's customers are SME owners, business operations managers and IT decision-makers.", False, SAMPLE),
    (
        "claim",
        "claim",
        "Northstar automation saves clients 20 hours of manual work every week.",
        False,
        "Sample claim recorded to demonstrate review. No customer measurement supports it, so it must stay unapproved.",
    ),
]

PILLARS = [
    ("digital-transformation", "Digital Transformation", "Moving SMEs from paper and spreadsheets to connected systems.", ["t1", "t2", "t3"]),
    ("workflow-automation", "Workflow Automation", "Removing repetitive manual work.", ["w1", "w2"]),
    ("data-dashboards", "Data Dashboards", "Business analytics dashboards for daily decisions.", ["d1", "d2"]),
    ("ai-for-business", "AI for Business", "AI-assisted work with a person in control.", ["a1", "a2", "a3"]),
    ("service-education", "Service Education", "How a Northstar engagement works.", ["s1", "s2"]),
]


def fail(message: str) -> None:
    print(f"STOP: {message}")
    sys.exit(1)


class Api:
    def __init__(self) -> None:
        if API != "http://localhost:8032":
            fail(f"{API} is not the disposable social copy (http://localhost:8032). Nothing was changed.")
        self.http = httpx.Client(base_url=API, timeout=120)
        response = self.http.post("/api/v1/auth/login", json={"email": EMAIL, "password": PASSWORD})
        response.raise_for_status()
        token = response.json()["data"]["access_token"]
        self.http.headers["Authorization"] = f"Bearer {token}"
        tenant = response.json()["data"]["user"].get("tenant_name", "")
        if tenant != "Northstar Digital Services":
            fail(f"Signed in to {tenant!r}, not Northstar Digital Services.")

    def call(self, method: str, path: str, **kwargs):
        response = self.http.request(method, path, **kwargs)
        if response.status_code >= 400:
            fail(f"{method} {path} returned {response.status_code}: {response.text[:400]}")
        return response.json().get("data")


def ensure_accounts(api: Api) -> dict[str, dict]:
    accounts = {row["name"]: row for row in api.call("GET", f"{GROWTH}/accounts")}
    for platform, name in (("facebook", FB_NAME), ("instagram", IG_NAME)):
        if name not in accounts:
            api.call("POST", f"{GROWTH}/accounts/fixture", json={"platform": platform, "name": name})
            print(f"created fixture account: {name}")
    accounts = {row["name"]: row for row in api.call("GET", f"{GROWTH}/accounts")}
    windows = {
        FB_NAME: {"posting_windows": [{"days": [0, 2, 4], "start": "10:00", "end": "18:00"}], "daily_cap": 1, "timezone": "Asia/Kolkata"},
        IG_NAME: {"posting_windows": [{"days": [1, 3, 5, 6], "start": "11:00", "end": "20:00"}], "daily_cap": 1, "timezone": "Asia/Kolkata"},
    }
    for name, body in windows.items():
        api.call("PATCH", f"{GROWTH}/accounts/{accounts[name]['id']}", json=body)
    return {row["name"]: row for row in api.call("GET", f"{GROWTH}/accounts")}


def ensure_facts(api: Api) -> dict[str, str]:
    existing = {(row["category"], row["statement"]): row for row in api.call("GET", f"{GROWTH}/brand")["facts"]}
    ids: dict[str, str] = {}
    for key, category, statement, approve, evidence in FACTS:
        row = existing.get((category, statement))
        if row is None:
            result = api.call("POST", f"{GROWTH}/brand/facts", json={"category": category, "statement": statement, "source_url": "", "evidence": evidence, "approve": approve})
            if result.get("status") != "saved":
                fail(f"fact {key} was not saved: {result}")
            row = result["fact"]
            print(f"fact {key}: {row['state']}")
        ids[key] = row["id"]
    return ids


def ensure_form(api: Api) -> str:
    forms = api.call("GET", "/api/v1/acquisition/form-keys") or []
    for form in forms:
        if form["name"] == FORM_NAME and form.get("status", "active") == "active":
            return form["id"]
    created = api.call("POST", "/api/v1/acquisition/form-keys", json={"name": FORM_NAME})
    print(f"created form: {FORM_NAME}")
    return created["id"]


def save_strategy(api: Api, accounts: dict[str, dict], facts: dict[str, str], form_id: str) -> dict:
    view = api.call("GET", f"{GROWTH}/strategy")
    if view.get("active") and view["active"]["version"] >= 2:
        print(f"strategy version {view['active']['version']} is already approved; not saved again")
        return view["active"]
    payload = {
        "objective": "Generate awareness and demonstration enquiries for Northstar Digital Services.",
        "optimization_metric": "enquiries",
        "pillars": [{"key": key, "name": name, "description": description, "fact_ids": [facts[item] for item in items]} for key, name, description, items in PILLARS],
        "audiences": ["Indian SME owners", "Business operations managers", "IT decision-makers"],
        "cadence": {
            accounts[FB_NAME]["id"]: {"formats": {"image": 3}},
            accounts[IG_NAME]["id"]: {"formats": {"image": 2, "carousel": 1, "reel": 1}},
        },
        "call_to_action": "Request a Demo",
        "destination_kind": "form",
        "destination_form_key_id": form_id,
        "destination_url": "",
        "auto_create": False,
        "auto_schedule": False,
        "review_terms": [],
        "horizon_days": 30,
    }
    row = api.call("PUT", f"{GROWTH}/strategy", json=payload)
    print(f"strategy draft saved: version {row['version']} ({row['status']})")
    return row


def ensure_product_plan(api: Api) -> dict:
    products = api.call("GET", "/api/v1/lifecycle/products") or []
    product = next((row for row in products if row.get("sku") == PRODUCT_SKU), None)
    if product is None:
        product = api.call(
            "POST",
            "/api/v1/content/products",
            json={
                "sku": PRODUCT_SKU,
                "name": "Workflow Automation",
                "description": "Workflow automation for Indian SMEs: Northstar automates approvals, data entry and routine reports so teams spend less time on manual work.",
                "kind": "one_time",
                "list_price": "0",
                "currency": "INR",
            },
        )
        print("created product: Workflow Automation (no list price, so no price line is shown)")
    plan = api.call("POST", f"/api/v1/operating-plans/start?channel=facebook&product_id={product['id']}")
    review = api.call("GET", "/api/v1/operating-plans/review")
    versions = review.get("versions") or []
    if not versions:
        draft = api.call("POST", "/api/v1/operating-plans/drafts")
        print(f"operating plan draft: {draft.get('detail')}")
        review = api.call("GET", "/api/v1/operating-plans/review")
        versions = review.get("versions") or []
    for version in versions:
        if version["status"] == "draft":
            result = api.call("POST", "/api/v1/operating-plans/authorize", json={"version_id": version["id"]})
            print(f"authorized creative version: {result.get('detail')}")
    review = api.call("GET", "/api/v1/operating-plans/review")
    return {"product": product, "plan": plan, "review": review}


def enable_growth_flag(api: Api) -> None:
    flags = api.call("GET", "/api/v1/admin/flags")
    flag = next(row for row in flags if row["key"] == "ENABLE_SOCIAL_GROWTH")
    if not flag["enabled"]:
        api.call("PATCH", f"/api/v1/admin/flags/{flag['id']}", json={"enabled": True})
        print("ENABLE_SOCIAL_GROWTH switched on in the copy (beat is not running; publishing mode stays disabled)")


def prepare() -> None:
    api = Api()
    accounts = ensure_accounts(api)
    facts = ensure_facts(api)
    form_id = ensure_form(api)
    strategy = save_strategy(api, accounts, facts, form_id)
    plan = ensure_product_plan(api)
    enable_growth_flag(api)
    print(json.dumps({
        "accounts": {name: accounts[name]["id"] for name in (FB_NAME, IG_NAME)},
        "facts": facts,
        "form_id": form_id,
        "strategy": {"id": strategy["id"], "version": strategy["version"], "status": strategy["status"]},
        "product_id": plan["product"]["id"],
        "plan_id": plan["review"].get("plan_id"),
        "versions": [{"id": row["id"], "status": row["status"]} for row in plan["review"].get("versions") or []],
    }, indent=2))


def status() -> None:
    api = Api()
    view = api.call("GET", f"{GROWTH}/strategy")
    calendar = api.call("GET", f"{GROWTH}/calendar")
    print(json.dumps({
        "active": view.get("active", {}) and {"version": view["active"]["version"], "status": view["active"]["status"]},
        "draft": view.get("draft", {}) and {"version": view["draft"]["version"]},
        "calendar_by_status": calendar.get("by_status"),
    }, indent=2))


if __name__ == "__main__":
    command = sys.argv[1] if len(sys.argv) > 1 else "status"
    {"prepare": prepare, "status": status}.get(command, status)()
