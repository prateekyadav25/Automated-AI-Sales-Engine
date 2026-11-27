"""The guided live demonstration routes. Nothing here reaches a network."""

import base64
import json
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.config import get_settings
from app.db.session import get_session
from app.models.autonomy import AutopilotSettings
from app.models.identity import User
from app.providers.lead_discovery import FIXTURE_DISCOVERY_PROVIDER, DiscoveryQuery, FixtureLeadDiscoveryProvider
from app.services import live_demo
from tests.conftest import login

BASE = "/api/v1/live-demo"


def _write_candidates(path: Path, tag: str) -> None:
    rows = [
        {
            "first_name": "Test",
            "last_name": f"Head{tag}",
            "email": f"head.{tag}@harbourline.example",
            "title": "Head of IT",
            "company_name": f"Harbourline Test {tag}",
            "company_website": f"https://harbourline-{tag}.example",
            "provider_ref": f"fixture:{tag}:1",
            "confidence": 70,
        },
        {
            "first_name": "Test",
            "last_name": f"Analyst{tag}",
            "email": f"analyst.{tag}@kestrel.example",
            "title": "IT Analyst",
            "company_name": f"Kestrel Test {tag}",
            "company_website": f"https://kestrel-{tag}.example",
            "provider_ref": f"fixture:{tag}:2",
            "confidence": 60,
        },
    ]
    path.write_text(json.dumps({"label": "Fictional test candidates", "candidates": rows}), encoding="utf-8")


@pytest.fixture
def live(monkeypatch: pytest.MonkeyPatch, tmp_path: Path, mock_providers: None) -> str:
    tag = uuid4().hex[:8]
    path = tmp_path / "candidates.json"
    _write_candidates(path, tag)
    settings = get_settings()
    monkeypatch.setattr(settings, "live_demo_enabled", True)
    monkeypatch.setattr(settings, "live_demo_candidates_path", str(path))
    monkeypatch.setattr(settings, "discovery_provider", "mock")
    return tag


@pytest.fixture
def uncapped_northline():
    db = get_session()
    try:
        admin = db.scalar(select(User).where(User.email == "admin@northline.demo"))
        row = db.scalar(select(AutopilotSettings).where(AutopilotSettings.tenant_id == admin.tenant_id))
        previous = row.max_discovery_runs_per_day if row is not None else None
        if row is not None:
            row.max_discovery_runs_per_day = 0
            db.commit()
        yield
        if row is not None:
            row.max_discovery_runs_per_day = previous
            db.commit()
    finally:
        db.close()


def test_routes_are_hidden_when_disabled(client: TestClient) -> None:
    headers = login(client)
    assert client.get(f"{BASE}/sales/context", headers=headers).status_code == 404
    assert client.post(f"{BASE}/discovery/test-candidates", headers=headers, json={}).status_code == 404
    assert client.post(f"{BASE}/mailbox/sync", headers=headers).status_code == 404


def test_fixture_provider_is_labeled_and_never_invents(tmp_path: Path) -> None:
    missing = FixtureLeadDiscoveryProvider(str(tmp_path / "missing.json"))
    assert missing.health()["is_mock"] is True and missing.health()["connected"] is False
    empty = missing.discover(DiscoveryQuery())
    assert empty.candidates == [] and empty.failure_class == "CONFIGURATION"
    path = tmp_path / "candidates.json"
    _write_candidates(path, "unit")
    result = FixtureLeadDiscoveryProvider(str(path)).discover(DiscoveryQuery(max_items=1))
    assert result.provider == FIXTURE_DISCOVERY_PROVIDER and result.is_mock is True and result.connected is False
    assert len(result.candidates) == 1 and result.candidates[0].email.endswith(".example")
    batched = FixtureLeadDiscoveryProvider(str(path), batch_size=1, skip_refs={"fixture:unit:1"}).discover(DiscoveryQuery(max_items=10))
    assert len(batched.candidates) == 1
    assert batched.candidates[0].provider_ref == "fixture:unit:2"
    assert "last pass" in batched.reason
    assert "Fictional" in result.reason


def test_batch_starts_again_after_the_last_person(client: TestClient, live: str, uncapped_northline: None, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "live_demo_batch_size", 1)
    headers = login(client, "admin@northline.demo")
    first = client.post(f"{BASE}/discovery/test-candidates", headers=headers, json={})
    second = client.post(f"{BASE}/discovery/test-candidates", headers=headers, json={})
    third = client.post(f"{BASE}/discovery/test-candidates", headers=headers, json={})
    assert first.status_code == 200 and second.status_code == 200 and third.status_code == 200
    assert first.json()["data"]["created"] == 1
    assert second.json()["data"]["created"] == 1
    assert "last pass" in second.json()["data"]["reason"]
    restarted = third.json()["data"]
    assert restarted["created"] == 1
    assert restarted["lead_ids"][0] != first.json()["data"]["lead_ids"][0]
    assert "Started again from the first person" in restarted["reason"]


def test_test_candidates_use_real_discovery_scoring_and_dedupe(client: TestClient, live: str, uncapped_northline: None) -> None:
    headers = login(client, "admin@northline.demo")
    first = client.post(f"{BASE}/discovery/test-candidates", headers=headers, json={})
    assert first.status_code == 200, first.text
    data = first.json()["data"]
    assert data["provider"] == FIXTURE_DISCOVERY_PROVIDER
    assert data["is_mock"] is True and data["connected"] is False
    assert data["created"] == 2 and data["candidate_count"] == 2
    assert data["configured_provider"]["is_mock"] is True
    second = client.post(f"{BASE}/discovery/test-candidates", headers=headers, json={})
    assert second.status_code == 200
    assert second.json()["data"]["created"] == 0
    assert second.json()["data"]["skipped"].get("duplicate_email") == 2

    lead_id = data["lead_ids"][0]
    journey = client.get(f"{BASE}/leads/{lead_id}/journey", headers=headers)
    assert journey.status_code == 200, journey.text
    body = journey.json()["data"]
    assert body["lead"]["source"] == "ai_discovery" and body["lead"]["consent_email"] is False
    score = body["score"]
    assert score["version"] == "rules-v1" and len(score["factors"]) == 7
    assert sum(factor["points"] for factor in score["factors"]) == score["total"]
    assert body["messages"] == []

    readiness = client.get(f"{BASE}/email-readiness", headers=headers, params={"lead_id": lead_id}).json()["data"]
    consent = next(row for row in readiness["checks"] if row["key"] == "consent")
    assert readiness["ready"] is False and consent["ok"] is False
    assert consent["detail"] == "Email consent is required"

    other = login(client)
    assert client.get(f"{BASE}/leads/{lead_id}/journey", headers=other).status_code == 404
    assert client.get(f"{BASE}/email-readiness", headers=other, params={"lead_id": lead_id}).status_code == 404


def test_connected_live_provider_refuses_test_candidates(client: TestClient, live: str, monkeypatch: pytest.MonkeyPatch) -> None:
    class Connected:
        def health(self) -> dict:
            return {"provider": "apify", "is_mock": False, "connected": True, "reason": ""}

    monkeypatch.setattr(live_demo, "get_lead_discovery_provider", lambda *args, **kwargs: Connected())
    response = client.post(f"{BASE}/discovery/test-candidates", headers=login(client), json={})
    assert response.status_code == 409
    assert "live discovery provider is connected" in response.text


def test_mock_mailbox_is_reported_blocked(client: TestClient, live: str, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "google_client_id", "")
    headers = login(client)
    readiness = client.get(f"{BASE}/email-readiness", headers=headers).json()["data"]
    mode = next(row for row in readiness["checks"] if row["key"] == "provider_mode")
    assert readiness["mode"] == "mock" and readiness["ready"] is False and mode["ok"] is False
    sync = client.post(f"{BASE}/mailbox/sync", headers=headers).json()["data"]
    assert sync == {"status": "blocked", "provider": sync["provider"], "is_mock": True, "imported": 0, "detail": sync["detail"]}
    verify = client.post(f"{BASE}/mailbox/verify", headers=headers).json()["data"]
    assert verify["status"] == "blocked" and "GOOGLE_CLIENT_ID" in verify["detail"]


def test_read_only_user_cannot_run_or_sync(client: TestClient, live: str) -> None:
    reader = login(client, "readonly@agrayian.demo")
    assert client.post(f"{BASE}/discovery/test-candidates", headers=reader, json={}).status_code == 403
    assert client.post(f"{BASE}/mailbox/sync", headers=reader).status_code == 403
    assert client.post(f"{BASE}/mailbox/verify", headers=reader).status_code == 403


def test_commercial_record_never_claims_payment(client: TestClient, live: str) -> None:
    response = client.get(f"{BASE}/commercial", headers=login(client))
    assert response.status_code == 200
    data = response.json()["data"]
    assert data is None or data["payment"] == "This system records no payments. Nothing was charged."


def test_redirect_probe_reads_google_answer(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "google_client_id", "client")
    monkeypatch.setattr(settings, "google_redirect_uri", "http://localhost:8042/api/v1/integrations/google/callback")
    encoded = base64.urlsafe_b64encode(b"\x08\x01\x12\x15redirect_uri_mismatch").decode().rstrip("=")

    class Answer:
        def __init__(self, location: str) -> None:
            self.status_code = 302
            self.headers = {"location": location}

    monkeypatch.setattr(
        live_demo.httpx,
        "get",
        lambda *args, **kwargs: Answer(f"https://accounts.google.com/signin/oauth/error?authError={encoded}&client_id=client"),
    )
    accepted, detail = live_demo._redirect_probe()
    assert accepted is False and "redirect_uri_mismatch" in detail
    monkeypatch.setattr(live_demo.httpx, "get", lambda *args, **kwargs: Answer("https://accounts.google.com/v3/signin/identifier?x=1"))
    accepted, detail = live_demo._redirect_probe()
    assert accepted is True and "accepts" in detail
