"""The guided live demonstration page.

Each action calls an existing service. Nothing here sends mail, books a meeting,
publishes, dials, or spends. Readiness checks only read.
"""

from __future__ import annotations

import base64
import json
from datetime import UTC, datetime
from urllib.parse import parse_qs, urlencode, urlparse
from uuid import UUID

import httpx
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.ai import AIApproval, AIRecommendation
from app.models.autonomy import EntityAutomationState
from app.models.crm import Customer, Lead, LeadScore, Opportunity
from app.models.integrations import EmailMessage, ProviderAccount, ProviderAction
from app.models.lifecycle import (
    DealPurchase,
    MeetingRecord,
    OnboardingMilestone,
    OnboardingPlan,
    Product,
    Quote,
    QuoteAcceptance,
)
from app.providers.email import get_email_provider
from app.providers.lead_discovery import FixtureLeadDiscoveryProvider, get_lead_discovery_provider
from app.services.approval_view import approval_out
from app.services.audit import write_audit
from app.services.automation_state import is_entity_paused
from app.services.autopilot_settings import get_or_create_settings, in_quiet_hours
from app.services.consent import email_block_reason
from app.services.demo_guard import external_execution_block
from app.services.discovery import annotate_prospects, bound_operating_plan, explicit_icp, run_discovery
from app.services.google_oauth import google_configured
from app.services.inbox import sync_inbound_for_tenant
from app.services.orchestrator import process_pending_events
from app.services.outreach_limits import emails_sent_today, outreach_limit_reason
from app.services.provider_accounts import (
    connected_google_account,
    ensure_fresh_token,
    mark_error,
    mark_success,
    parse_scopes,
)

GMAIL_SEND = "https://www.googleapis.com/auth/gmail.send"
GMAIL_READ = "https://www.googleapis.com/auth/gmail.readonly"
CALENDAR_EVENTS = "https://www.googleapis.com/auth/calendar.events"
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GMAIL_PROFILE_URL = "https://gmail.googleapis.com/gmail/v1/users/me/profile"


def require_enabled() -> None:
    if not get_settings().live_demo_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")


def _aware(moment: datetime | None) -> datetime | None:
    if moment is None:
        return None
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def _split(raw: str) -> list[str]:
    return [part.strip() for part in (raw or "").split(",") if part.strip()]


def _json(raw: str) -> dict:
    try:
        data = json.loads(raw or "{}")
    except json.JSONDecodeError:
        return {}
    return data if isinstance(data, dict) else {}


def sales_context(db: Session, *, tenant_id: UUID) -> dict:
    icp, icp_message = explicit_icp(db, tenant_id)
    plan, plan_message = bound_operating_plan(db, tenant_id)
    product = None
    if plan is not None and plan.product_id is not None:
        product = db.scalar(
            select(Product).where(Product.tenant_id == tenant_id, Product.id == plan.product_id, Product.deleted_at.is_(None))
        )
    return {
        "icp": None
        if icp is None
        else {
            "id": str(icp.id),
            "name": icp.name,
            "industries": _split(icp.industries),
            "geographies": _split(icp.geographies),
            "personas": _split(icp.personas),
            "seniorities": _split(icp.seniorities),
            "min_employees": icp.min_employees,
            "max_employees": icp.max_employees,
        },
        "plan": None
        if plan is None
        else {
            "id": str(plan.id),
            "status": plan.status,
            "channel": plan.channel,
            "audience": plan.audience,
            "next_action": plan.next_action,
            "blocker": plan.blocker,
        },
        "product": None
        if product is None
        else {
            "id": str(product.id),
            "sku": product.sku,
            "name": product.name,
            "list_price": str(product.list_price),
            "currency": product.currency,
        },
        "blocker": icp_message or plan_message,
    }


def _retire_search_leads(db: Session, tenant_id: UUID, refs: set[str]) -> None:
    """Hide one finished search pass so the next click can store the first people again."""
    if not refs:
        return
    now = datetime.now(UTC)
    leads = db.scalars(
        select(Lead).where(
            Lead.tenant_id == tenant_id,
            Lead.deleted_at.is_(None),
            Lead.provider_ref.in_(refs),
        )
    ).all()
    for lead in leads:
        lead.deleted_at = now
    db.flush()


def run_test_candidates(
    db: Session,
    *,
    tenant_id: UUID,
    actor_id: UUID,
    correlation_id: str,
    icp_id: UUID | None,
    operating_plan_id: UUID | None,
) -> dict:
    configured = get_lead_discovery_provider(db, tenant_id).health()
    if configured.get("connected") and not configured.get("is_mock"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A live discovery provider is connected. Run live discovery instead of test candidates.",
        )
    settings = get_settings()
    path = settings.live_demo_candidates_path
    if not path:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="LIVE_DEMO_CANDIDATES_PATH is not set.")
    batch = max(settings.live_demo_batch_size, 0)
    provider = FixtureLeadDiscoveryProvider(path)
    restarted = False
    if batch > 0:
        stored = db.scalars(
            select(Lead.provider_ref).where(
                Lead.tenant_id == tenant_id,
                Lead.deleted_at.is_(None),
                Lead.provider_ref != "",
            )
        ).all()
        provider.batch_size = batch
        provider.skip_refs = {ref for ref in stored if ref}
        file_refs = provider.file_refs()
        if file_refs and file_refs <= provider.skip_refs:
            _retire_search_leads(db, tenant_id, file_refs)
            provider.skip_refs -= file_refs
            restarted = True
    result = run_discovery(
        db,
        tenant_id=tenant_id,
        actor_id=actor_id,
        correlation_id=correlation_id,
        provider=provider,
        operating_plan_id=operating_plan_id,
        icp_id=icp_id,
        enforce_budget=batch <= 0,
    )
    if not result.get("execution_blocked") and result.get("next_action") not in {"choose_operating_plan", "choose_icp"}:
        process_pending_events(db, tenant_id=tenant_id, actor_id=actor_id)
        result = annotate_prospects(db, tenant_id, result)
        if restarted:
            result["reason"] = f"Started again from the first person. {result.get('reason', '')}".strip()
    result["configured_provider"] = configured
    return result


def _check(key: str, label: str, ok: bool, detail: str, *, blocking: bool = True) -> dict:
    return {"key": key, "label": label, "ok": ok, "detail": detail, "blocking": blocking}


def _latest_google(db: Session, tenant_id: UUID) -> ProviderAccount | None:
    return db.scalar(
        select(ProviderAccount)
        .where(ProviderAccount.tenant_id == tenant_id, ProviderAccount.provider == "google", ProviderAccount.deleted_at.is_(None))
        .order_by(ProviderAccount.updated_at.desc())
    )


def _token_check(account: ProviderAccount | None) -> tuple[bool, str]:
    if account is None:
        return False, "No connected Google account."
    if account.last_error:
        return False, account.last_error
    expires = _aware(account.token_expires_at)
    if expires is not None and expires > datetime.now(UTC):
        return True, f"Access token valid until {expires:%Y-%m-%d %H:%M} UTC."
    if account.refresh_token_encrypted:
        return True, "Access token expired. The stored refresh token renews it before a send. Verify the mailbox to test it now."
    return False, "The access token expired and no refresh token is stored. Reconnect Google."


def email_readiness(db: Session, *, tenant_id: UUID, actor_id: UUID, lead: Lead | None) -> dict:
    cfg = get_settings()
    mode = (cfg.email_provider or "mock").strip().lower()
    account = connected_google_account(db, tenant_id)
    latest = account or _latest_google(db, tenant_id)
    scopes = parse_scopes(account.scopes) if account is not None else []
    mailbox = account.provider_account_id if account is not None else ""
    settings = get_or_create_settings(db, tenant_id=tenant_id, actor_id=actor_id)
    checks = [
        _check(
            "provider_mode",
            "Email provider",
            mode == "gmail",
            f"EMAIL_PROVIDER is {mode}." + ("" if mode == "gmail" else " Only the labeled mock mailbox can be used."),
        ),
        _check(
            "oauth_client",
            "Google OAuth client",
            google_configured(),
            "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set."
            if google_configured()
            else "GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is missing.",
        ),
        _check(
            "account",
            "Google account connected",
            account is not None,
            f"{mailbox} is connected."
            if account is not None
            else (
                f"The last Google account is {latest.status}. {latest.last_error}".strip()
                if latest is not None
                else "No Google account is connected in this workspace."
            ),
        ),
        _check(
            "gmail_send",
            "gmail.send permission",
            GMAIL_SEND in scopes,
            "Granted." if GMAIL_SEND in scopes else "Not granted. Connect Google and allow sending mail.",
        ),
        _check(
            "gmail_read",
            "gmail.readonly permission",
            GMAIL_READ in scopes,
            "Granted. Replies can be read." if GMAIL_READ in scopes else "Not granted. Replies cannot be read from Gmail.",
            blocking=False,
        ),
        _check(
            "calendar",
            "calendar.events permission",
            CALENDAR_EVENTS in scopes,
            "Granted. Free/busy times and bookings use this calendar after approval."
            if CALENDAR_EVENTS in scopes
            else "Not granted. No meeting times can be proposed or booked.",
            blocking=False,
        ),
        _check("token", "Token health", *_token_check(account)),
        _check(
            "quiet_hours",
            "Outside quiet hours",
            not in_quiet_hours(settings),
            f"Quiet hours {settings.quiet_hours_start}–{settings.quiet_hours_end} {settings.timezone}.",
        ),
        _check(
            "approval",
            "Human approval before sending",
            settings.email_approval_required,
            "Every email waits for a person to approve it."
            if settings.email_approval_required
            else "Approval is not required in this workspace.",
            blocking=False,
        ),
    ]
    sent_today = emails_sent_today(db, tenant_id)
    checks.append(
        _check(
            "daily_cap",
            "Daily email cap",
            settings.max_emails_per_day <= 0 or sent_today < settings.max_emails_per_day,
            f"{sent_today} of {settings.max_emails_per_day} emails sent today.",
        )
    )
    recipient = ""
    if lead is not None:
        recipient = (lead.email or "").strip()
        consent = email_block_reason(lead)
        checks.append(
            _check(
                "consent",
                "Recipient permission",
                consent is None,
                consent or f"{recipient} gave email permission through {lead.source}.",
            )
        )
        checks.append(
            _check(
                "not_self",
                "Recipient is not the sending mailbox",
                not mailbox or recipient.casefold() != mailbox.casefold(),
                "The recipient and sender differ."
                if not mailbox or recipient.casefold() != mailbox.casefold()
                else "The recipient is the sending mailbox. Use a second address you own.",
            )
        )
        paused = is_entity_paused(db, tenant_id=tenant_id, entity_type="lead", entity_id=str(lead.id))
        checks.append(
            _check("paused", "Automation not paused", not paused, "Paused for this lead." if paused else "Not paused.")
        )
        scope_block = external_execution_block(db, tenant_id=tenant_id, action="email.acknowledge", recipient=recipient)
        checks.append(
            _check(
                "demo_scope",
                "Demonstration scope",
                scope_block == "",
                scope_block or "No demonstration scope restricts this recipient.",
            )
        )
        limit = outreach_limit_reason(db, settings, lead.id)
        checks.append(_check("contact_limits", "Contact limits", limit is None, limit or "Within per-contact limits."))
    blockers = [row["detail"] for row in checks if row["blocking"] and not row["ok"]]
    return {
        "ready": not blockers and lead is not None,
        "mode": mode,
        "mailbox": mailbox,
        "recipient": recipient,
        "redirect_uri": cfg.google_redirect_uri,
        "checks": checks,
        "blockers": blockers,
    }


def _auth_error(location: str) -> str:
    raw = (parse_qs(urlparse(location).query).get("authError") or [""])[0]
    if not raw:
        return ""
    try:
        return base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)).decode("latin-1")
    except ValueError:
        return ""


def _redirect_probe() -> tuple[bool | None, str]:
    """Ask Google whether this deployment's redirect URI is registered. No one signs in."""
    cfg = get_settings()
    query = urlencode(
        {
            "client_id": cfg.google_client_id,
            "redirect_uri": cfg.google_redirect_uri,
            "response_type": "code",
            "scope": "openid email",
        }
    )
    try:
        response = httpx.get(f"{GOOGLE_AUTH_URL}?{query}", follow_redirects=False, timeout=10.0)
    except httpx.HTTPError:
        return None, "Google could not be reached to check the redirect URI."
    location = response.headers.get("location", "")
    if "/signin/oauth/error" not in location:
        return True, f"Google accepts {cfg.google_redirect_uri}."
    if "redirect_uri_mismatch" in _auth_error(location):
        return False, f"Google rejects {cfg.google_redirect_uri} (redirect_uri_mismatch). Add it to the OAuth client."
    return False, "Google returned an OAuth error for this client."


def verify_mailbox(db: Session, *, tenant_id: UUID, actor_id: UUID, correlation_id: str) -> dict:
    cfg = get_settings()
    account = connected_google_account(db, tenant_id)
    result: dict = {"status": "blocked", "mailbox": "", "detail": "", "redirect_uri_accepted": None}
    if not google_configured():
        result["detail"] = "GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is missing."
        return result
    if account is None:
        accepted, detail = _redirect_probe()
        result["redirect_uri_accepted"] = accepted
        result["detail"] = f"{detail} No Google account is connected yet." if accepted else detail
        return result
    result["mailbox"] = account.provider_account_id
    if GMAIL_SEND not in parse_scopes(account.scopes):
        result["detail"] = "The connected account did not grant gmail.send."
        return result
    try:
        token = ensure_fresh_token(db, account, client_id=cfg.google_client_id, client_secret=cfg.google_client_secret)
        response = httpx.get(GMAIL_PROFILE_URL, headers={"Authorization": f"Bearer {token}"}, timeout=15.0)
    except httpx.HTTPError:
        mark_error(account, "Gmail could not be reached.")
        result.update(status="failed", detail="Gmail could not be reached.")
    else:
        if account.last_error:
            result.update(status="failed", detail=account.last_error)
        elif response.status_code == 200:
            mark_success(account)
            address = str(response.json().get("emailAddress") or "")
            result.update(status="verified", mailbox=address or account.provider_account_id, detail=f"Gmail answered for {address}.")
        else:
            mark_error(account, f"Gmail profile check failed ({response.status_code}).")
            result.update(status="failed", detail=f"Gmail profile check failed ({response.status_code}).")
    write_audit(
        db,
        tenant_id=tenant_id,
        actor_id=actor_id,
        action="integration.google.verify",
        entity_type="provider_account",
        entity_id=str(account.id),
        after={"status": result["status"], "mailbox": result["mailbox"]},
        correlation_id=correlation_id,
    )
    return result


def sync_mailbox(db: Session, *, tenant_id: UUID, actor_id: UUID, correlation_id: str) -> dict:
    health = get_email_provider(db, tenant_id).health()
    result = {"status": "blocked", "provider": health.provider, "is_mock": health.is_mock, "imported": 0, "detail": ""}
    if health.is_mock:
        result["detail"] = "The mailbox is the labeled mock. It has no inbox to read."
        return result
    if not health.connected:
        result["detail"] = health.reason
        return result
    account = connected_google_account(db, tenant_id)
    failed_before = account.last_failure_at if account is not None else None
    imported = sync_inbound_for_tenant(db, tenant_id=tenant_id, actor_id=actor_id)
    if account is not None and account.last_failure_at != failed_before and account.last_error:
        result.update(status="failed", detail=account.last_error)
    else:
        process_pending_events(db, tenant_id=tenant_id, actor_id=actor_id)
        result.update(status="synced", imported=imported, detail=f"{imported} new inbox messages were stored.")
    write_audit(
        db,
        tenant_id=tenant_id,
        actor_id=actor_id,
        action="integration.inbox.sync",
        entity_type="provider_account",
        entity_id=str(account.id) if account is not None else "",
        after={"status": result["status"], "imported": result["imported"]},
        correlation_id=correlation_id,
    )
    return result


def _score(row: LeadScore | None) -> dict | None:
    if row is None:
        return None
    return {
        "total": row.total,
        "factors": [
            {"key": "icp_fit", "label": "ICP fit", "points": row.icp_fit, "max": 25},
            {"key": "intent", "label": "Intent", "points": row.intent, "max": 20},
            {"key": "engagement", "label": "Engagement", "points": row.engagement, "max": 20},
            {"key": "persona", "label": "Persona", "points": row.persona, "max": 10},
            {"key": "company_potential", "label": "Company potential", "points": row.company_potential, "max": 10},
            {"key": "buying_trigger", "label": "Buying trigger", "points": row.buying_trigger, "max": 10},
            {"key": "timing", "label": "Timing", "points": row.timing, "max": 5},
        ],
        "reasons": [part.strip() for part in row.reasons.split("|") if part.strip()],
        "version": row.version,
        "confidence": row.confidence,
        "created_at": row.created_at,
    }


def lead_journey(db: Session, *, tenant_id: UUID, lead: Lead) -> dict:
    lead_key = str(lead.id)
    score = db.scalar(
        select(LeadScore)
        .where(LeadScore.tenant_id == tenant_id, LeadScore.lead_id == lead.id, LeadScore.deleted_at.is_(None))
        .order_by(LeadScore.created_at.desc())
    )
    state = db.scalar(
        select(EntityAutomationState).where(
            EntityAutomationState.tenant_id == tenant_id,
            EntityAutomationState.entity_type == "lead",
            EntityAutomationState.entity_id == lead_key,
            EntityAutomationState.deleted_at.is_(None),
        )
    )
    approvals = db.scalars(
        select(AIApproval)
        .where(
            AIApproval.tenant_id == tenant_id,
            AIApproval.entity_type == "lead",
            AIApproval.entity_id == lead_key,
            AIApproval.deleted_at.is_(None),
        )
        .order_by(AIApproval.created_at.asc())
    ).all()
    messages = db.scalars(
        select(EmailMessage)
        .where(EmailMessage.tenant_id == tenant_id, EmailMessage.lead_id == lead.id, EmailMessage.deleted_at.is_(None))
        .order_by(EmailMessage.created_at.asc())
    ).all()
    actions = db.scalars(
        select(ProviderAction)
        .where(
            ProviderAction.tenant_id == tenant_id,
            ProviderAction.entity_type == "lead",
            ProviderAction.entity_id == lead_key,
            ProviderAction.deleted_at.is_(None),
        )
        .order_by(ProviderAction.created_at.asc())
    ).all()
    meetings = db.scalars(
        select(MeetingRecord)
        .where(MeetingRecord.tenant_id == tenant_id, MeetingRecord.lead_id == lead.id, MeetingRecord.deleted_at.is_(None))
        .order_by(MeetingRecord.created_at.asc())
    ).all()
    recommendations = db.scalars(
        select(AIRecommendation)
        .where(
            AIRecommendation.tenant_id == tenant_id,
            AIRecommendation.entity_type == "lead",
            AIRecommendation.entity_id == lead_key,
            AIRecommendation.deleted_at.is_(None),
        )
        .order_by(AIRecommendation.created_at.asc())
    ).all()
    return {
        "lead": {
            "id": lead_key,
            "name": f"{lead.first_name} {lead.last_name}".strip(),
            "email": lead.email,
            "company_name": lead.company_name,
            "title": lead.title,
            "source": lead.source,
            "status": lead.status,
            "consent_email": lead.consent_email,
            "opt_out": lead.opt_out,
            "discovery_provider": lead.discovery_provider,
            "account_id": str(lead.account_id) if lead.account_id else "",
            "created_at": lead.created_at,
        },
        "score": _score(score),
        "state": None
        if state is None
        else {
            "state": state.state,
            "last_action": state.last_action,
            "next_action": state.next_action,
            "blocked_reason": state.blocked_reason,
            "paused": state.paused_at is not None,
            "updated_at": state.updated_at,
        },
        "approvals": [approval_out(row) for row in approvals],
        "messages": [
            {
                "id": str(row.id),
                "direction": row.direction,
                "from_addr": row.from_addr,
                "to_addrs": row.to_addrs,
                "subject": row.subject,
                "body_text": row.body_text,
                "provider": row.provider,
                "provider_message_id": row.provider_message_id,
                "provider_thread_id": row.provider_thread_id,
                "status": row.status,
                "sent_at": row.sent_at,
                "received_at": row.received_at,
                "approval_id": str(row.approval_id) if row.approval_id else "",
                "last_error": row.last_error,
                "classification": row.classification,
                "intelligence": _json(row.classification_json),
                "created_at": row.created_at,
            }
            for row in messages
        ],
        "actions": [
            {
                "action_type": row.action_type,
                "provider": row.provider,
                "provider_mode": row.provider_mode,
                "status": row.status,
                "external_id": row.external_id,
                "last_error": row.last_error,
                "created_at": row.created_at,
            }
            for row in actions
        ],
        "meetings": [
            {
                "id": str(row.id),
                "title": row.title,
                "status": row.status,
                "provider": row.provider,
                "is_mock": row.is_mock,
                "start_at": row.start_at,
                "blocker": row.blocker,
            }
            for row in meetings
        ],
        "recommendations": [
            {"kind": row.kind, "title": row.title, "body": row.body, "status": row.status, "created_at": row.created_at}
            for row in recommendations
        ],
    }


def commercial_record(db: Session, *, tenant_id: UUID) -> dict | None:
    purchase = db.scalar(
        select(DealPurchase)
        .where(DealPurchase.tenant_id == tenant_id, DealPurchase.deleted_at.is_(None))
        .order_by(DealPurchase.created_at.desc())
    )
    if purchase is None:
        return None
    quote = db.scalar(select(Quote).where(Quote.tenant_id == tenant_id, Quote.id == purchase.quote_id))
    opportunity = db.scalar(
        select(Opportunity).where(Opportunity.tenant_id == tenant_id, Opportunity.id == purchase.opportunity_id)
    )
    acceptance = db.scalar(
        select(QuoteAcceptance).where(
            QuoteAcceptance.tenant_id == tenant_id,
            QuoteAcceptance.quote_id == purchase.quote_id,
            QuoteAcceptance.deleted_at.is_(None),
        )
    )
    customer = (
        db.scalar(select(Customer).where(Customer.tenant_id == tenant_id, Customer.id == purchase.customer_id))
        if purchase.customer_id
        else None
    )
    plan = (
        db.scalar(select(OnboardingPlan).where(OnboardingPlan.tenant_id == tenant_id, OnboardingPlan.id == purchase.onboarding_plan_id))
        if purchase.onboarding_plan_id
        else None
    )
    milestones = (
        db.execute(
            select(OnboardingMilestone.status, func.count())
            .where(
                OnboardingMilestone.tenant_id == tenant_id,
                OnboardingMilestone.plan_id == plan.id,
                OnboardingMilestone.deleted_at.is_(None),
            )
            .group_by(OnboardingMilestone.status)
        ).all()
        if plan is not None
        else []
    )
    return {
        "quote": None
        if quote is None
        else {
            "id": str(quote.id),
            "status": quote.status,
            "offer_label": quote.offer_label or quote.customer_facing_name,
            "currency": quote.currency,
            "subtotal": str(quote.subtotal),
            "discount_pct": quote.discount_pct,
            "tax_pct": quote.tax_pct,
            "total": str(quote.total),
            "accepted_at": quote.accepted_at,
            "fixture": quote.fixture,
        },
        "acceptance": None
        if acceptance is None
        else {
            "source": acceptance.source,
            "relationship": acceptance.relationship,
            "evidence": acceptance.evidence,
            "review_state": acceptance.review_state,
            "accepted_at": acceptance.accepted_at,
            "fixture": acceptance.fixture,
        },
        "opportunity": None
        if opportunity is None
        else {"id": str(opportunity.id), "name": opportunity.name, "stage": opportunity.stage, "amount": str(opportunity.amount)},
        "purchase": {
            "id": str(purchase.id),
            "status": purchase.status,
            "currency": purchase.currency,
            "amount": str(purchase.amount),
            "evidence_note": purchase.evidence_note,
            "decided_at": purchase.decided_at,
        },
        "customer": None if customer is None else {"id": str(customer.id), "status": customer.status},
        "onboarding": None
        if plan is None
        else {
            "id": str(plan.id),
            "status": plan.status,
            "objective": plan.objective,
            "next_action": plan.next_action,
            "blocker": plan.blocker,
            "milestones": {str(key): int(count) for key, count in milestones},
        },
        "payment": "This system records no payments. Nothing was charged.",
    }
