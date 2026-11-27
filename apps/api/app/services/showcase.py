"""Agrayian teacher-demo workspace.

This runs only when SHOWCASE_AUTO_MAIL is on. The stored search list is revealed
in batches. Mail is sent only to the one address named in SHOWCASE_MAIL_RECIPIENT.
Every other discovered person stays without email consent.
"""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.ai import AIApproval
from app.models.autonomy import AutopilotSettings
from app.models.crm import Account, Contact, Customer, Lead, Opportunity
from app.models.growth import BrandFact, BrandProfile, BrandSource
from app.models.identity import FeatureFlag, Tenant, User
from app.models.integrations import EmailMessage
from app.models.lifecycle import OnboardingPlan, Product, Quote
from app.models.operating_plan import OperatingPlan
from app.services.autopilot_settings import get_or_create_settings
from app.services.dispatcher import apply_approval_decision
from app.services.email_send import execute_email_send

WEBSITE = "https://agrayianailabs.com"
COMPANY = "AGRAYIAN AI Labs"


def _recipient() -> str:
    return get_settings().showcase_mail_recipient.strip().casefold()


def auto_mail_enabled() -> bool:
    return bool(get_settings().showcase_auto_mail and _recipient())


def _lead_for_recipient(db: Session, tenant_id: UUID) -> Lead | None:
    target = _recipient()
    if not target:
        return None
    return db.scalar(
        select(Lead).where(
            Lead.tenant_id == tenant_id,
            Lead.deleted_at.is_(None),
            func.lower(Lead.email) == target,
        )
    )


def _sent_count(db: Session, tenant_id: UUID, lead: Lead) -> int:
    """Count notes already sent to this person, including a previous search pass."""
    email = (lead.email or "").strip().lower()
    lead_ids = [lead.id]
    if email:
        earlier = db.scalars(
            select(Lead.id).where(Lead.tenant_id == tenant_id, func.lower(Lead.email) == email)
        ).all()
        if earlier:
            lead_ids = list(earlier)
    return int(
        db.scalar(
            select(func.count())
            .select_from(EmailMessage)
            .where(
                EmailMessage.tenant_id == tenant_id,
                EmailMessage.lead_id.in_(lead_ids),
                EmailMessage.deleted_at.is_(None),
                EmailMessage.direction == "outbound",
                EmailMessage.status == "SENT",
            )
        )
        or 0
    )


def _grant_consent(db: Session, tenant_id: UUID, lead: Lead) -> None:
    lead.consent_email = True
    lead.opt_out = False
    if lead.contact_id is None:
        return
    contact = db.get(Contact, lead.contact_id)
    if contact is not None and contact.tenant_id == tenant_id:
        contact.consent_email = True
        contact.opt_out = False


def _intro_copy(lead: Lead) -> tuple[str, str]:
    first = lead.first_name or "there"
    company = lead.company_name or "your company"
    subject = f"{company} and {COMPANY} - ERP System and Sales Revenue OS"
    body = (
        f"Hello {first},\n\n"
        f"I am writing from {COMPANY}. We help a company run the work behind a sale and the sale itself.\n\n"
        f"For a {lead.title or 'technology leader'} at {company}, two products are on the table:\n"
        "1. ERP System — orders, delivery, and the operating record in one place.\n"
        "2. Sales Revenue OS — find the right accounts, write the first note, follow the reply, and carry the deal through onboarding.\n\n"
        "I would like 20 minutes to show how a new enquiry becomes a lead, a conversation, and a customer record.\n\n"
        "Would a short call this week work?\n\n"
        f"{COMPANY}\n{WEBSITE}"
    )
    return subject, body


def their_words(body: str) -> str:
    """The new text in a reply, without Gmail's quoted earlier message."""
    kept: list[str] = []
    for raw in (body or "").splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith(">"):
            break
        folded = line.casefold()
        if folded.startswith("on ") and ("wrote:" in folded or "<" in line):
            break
        if "wrote:" in folded or folded.startswith("from:") or folded.startswith("sent from "):
            break
        kept.append(line)
    text = " ".join(kept)
    text = " ".join(text.split())
    return text[:240]


def asks_for_an_explanation(text: str) -> bool:
    body = (text or "").casefold()
    return any(
        token in body
        for token in (
            "explain",
            "tell me more",
            "more about",
            "what is",
            "what does",
            "how does",
            "how do",
            "think more",
            "more detail",
            "the product",
        )
    )


def reply_intent(text: str) -> str:
    """What this reply asks the deal to do. The quoted history is not included."""
    body = " ".join((text or "").casefold().split())
    if any(token in body for token in ("unsubscribe", "remove me", "stop emailing", "do not contact", "opt out")):
        return "stop"
    if any(token in body for token in ("wrong person", "not the right person", "no longer with")):
        return "redirect"
    if any(token in body for token in ("not now", "next quarter", "revisit later", "too busy")):
        return "wait"
    if "not accept" not in body and any(
        token in body for token in ("we accept", "i accept", "accept the quote", "accept this quote", "accepted the quote")
    ):
        return "close"
    if any(
        token in body
        for token in (
            "move ahead",
            "go ahead",
            "let's proceed",
            "lets proceed",
            "let us proceed",
            "send the quote",
            "send a quote",
            "send the quotation",
            "prepare the quote",
            "prepare a quote",
        )
    ):
        return "sell"
    return "connect"


def products_requested(text: str) -> tuple[bool, bool]:
    """ERP and Sales Revenue OS flags from the buyer's own words."""
    body = (text or "").casefold()
    both = "both" in body
    erp = both or "erp" in body
    revenue = both or any(token in body for token in ("revenue", "sales os", "sales revenue"))
    if not erp and not revenue:
        revenue = True
    return erp, revenue


def _approval(
    db: Session,
    *,
    tenant_id: UUID,
    actor_id: UUID,
    lead: Lead,
    key: str,
    title: str,
    subject: str,
    body: str,
    thread_id: str = "",
) -> AIApproval:
    existing = db.scalar(
        select(AIApproval).where(
            AIApproval.tenant_id == tenant_id,
            AIApproval.idempotency_key == key,
            AIApproval.deleted_at.is_(None),
        )
    )
    if existing is not None:
        return existing
    row = AIApproval(
        tenant_id=tenant_id,
        created_by=actor_id,
        action_level=2,
        action_type="email.send",
        title=title,
        payload_json=json.dumps(
            {
                "lead_id": str(lead.id),
                "thread_id": thread_id,
                "subject": subject,
                "body": body,
                "why": "Teacher demonstration. This address is the only consented recipient.",
                "expected_outcome": "The recipient can reply, and the next note follows on the same thread.",
            }
        ),
        status="approved",
        entity_type="lead",
        entity_id=str(lead.id),
        idempotency_key=key,
        decided_by=actor_id,
    )
    db.add(row)
    db.flush()
    return row


def ensure_intro(db: Session, *, tenant_id: UUID, actor_id: UUID) -> str:
    """Send the first note once. A later discovery pass retries only if nothing was sent."""
    if not auto_mail_enabled():
        return ""
    lead = _lead_for_recipient(db, tenant_id)
    if lead is None:
        return ""
    _grant_consent(db, tenant_id, lead)
    if _sent_count(db, tenant_id, lead) > 0:
        return ""
    subject, body = _intro_copy(lead)
    approval = _approval(
        db,
        tenant_id=tenant_id,
        actor_id=actor_id,
        lead=lead,
        key=f"showcase.intro:{lead.id}",
        title=f"First note to {lead.email}",
        subject=subject,
        body=body,
    )
    if approval.status != "approved":
        approval.status = "approved"
    note = execute_email_send(db, tenant_id=tenant_id, actor_id=actor_id, approval=approval)
    approval.decision_note = note
    if "recorded send" in note:
        return f"The first email to {lead.first_name} {lead.last_name} at {lead.email} was sent."
    return f"The first email to {lead.email} was not sent: {note}"


def start_mailing_sequence(db: Session, *, tenant_id: UUID, actor_id: UUID, lead: Lead) -> dict:
    """Send the first note only when an operator asks, and only to the demonstration recipient."""
    if not auto_mail_enabled():
        return {"started": False, "note": "Mailing is not enabled for this workspace."}
    target = _lead_for_recipient(db, tenant_id)
    if target is None or target.id != lead.id:
        return {"started": False, "note": "This lead is not the demonstration recipient, so no mail was sent."}
    if _sent_count(db, tenant_id, lead) > 0:
        return {"started": True, "note": "The mailing sequence has already started. Replies continue it."}
    note = ensure_intro(db, tenant_id=tenant_id, actor_id=actor_id)
    started = "was sent" in note
    return {"started": started, "note": note or "The first email was not sent."}


def _origin() -> str:
    return get_settings().web_app_origin.rstrip("/")


def _latest_inbound(db: Session, tenant_id: UUID, lead: Lead) -> EmailMessage | None:
    return db.scalar(
        select(EmailMessage)
        .where(
            EmailMessage.tenant_id == tenant_id,
            EmailMessage.lead_id == lead.id,
            EmailMessage.deleted_at.is_(None),
            EmailMessage.direction == "inbound",
        )
        .order_by(EmailMessage.created_at.desc())
    )


def _money(currency: str, total: Decimal) -> str:
    return f"{currency or 'INR'} {Decimal(total).quantize(Decimal('0.01'))}"


def _catalogue_explanation(db: Session, tenant_id: UUID) -> str:
    """Plain description from the stored catalogue. No extra claim."""
    rows = {
        row.sku: row
        for row in db.scalars(
            select(Product).where(
                Product.tenant_id == tenant_id,
                Product.deleted_at.is_(None),
                Product.sku.in_(["ERP-SYS", "REV-OS"]),
            )
        ).all()
    }
    parts: list[str] = []
    for sku in ("ERP-SYS", "REV-OS"):
        row = rows.get(sku)
        if row is None:
            continue
        parts.append(
            f"{row.name}. {row.description} The catalogue list price is {_money(row.currency, row.list_price)}. "
            "That price is not a quotation."
        )
    if not parts:
        return "The catalogue has no ERP System or Sales Revenue OS description stored, so I cannot describe a product."
    return "\n\n".join(parts)


def _ensure_account(db: Session, *, tenant_id: UUID, actor_id: UUID, lead: Lead) -> Account:
    if lead.account_id is not None:
        account = db.get(Account, lead.account_id)
        if account is not None and account.tenant_id == tenant_id and account.deleted_at is None:
            return account
    domain = ""
    if lead.email and "@" in lead.email:
        domain = lead.email.split("@", 1)[1].casefold()
    account = Account(
        tenant_id=tenant_id,
        created_by=actor_id,
        name=lead.company_name or domain or "Account",
        domain=domain,
        ownership="prospect",
    )
    db.add(account)
    db.flush()
    lead.account_id = account.id
    return account


def _ensure_contact(db: Session, *, tenant_id: UUID, actor_id: UUID, lead: Lead, account: Account) -> Contact:
    contact = db.get(Contact, lead.contact_id) if lead.contact_id else None
    if contact is None or contact.tenant_id != tenant_id or contact.deleted_at is not None:
        contact = Contact(
            tenant_id=tenant_id,
            created_by=actor_id,
            account_id=account.id,
            first_name=lead.first_name or "Buyer",
            last_name=lead.last_name or "",
            email=lead.email or "",
            title=lead.title or "",
            buying_role="decision_maker",
            consent_email=True,
        )
        db.add(contact)
        db.flush()
        lead.contact_id = contact.id
    if contact.account_id != account.id:
        contact.account_id = account.id
    if not contact.buying_role:
        contact.buying_role = "decision_maker"
    contact.consent_email = True
    contact.opt_out = False
    return contact


def _open_opportunity(db: Session, *, tenant_id: UUID, actor_id: UUID, lead: Lead, account: Account) -> Opportunity:
    from app.services.crm import STAGE_PROBABILITY
    from app.services.journey_engine import link_journey

    existing = db.scalar(
        select(Opportunity)
        .where(
            Opportunity.tenant_id == tenant_id,
            Opportunity.account_id == account.id,
            Opportunity.deleted_at.is_(None),
            Opportunity.stage.notin_(["closed_won", "closed_lost"]),
        )
        .order_by(Opportunity.created_at.desc())
    )
    if existing is not None:
        if existing.owner_id is None:
            existing.owner_id = actor_id
        return existing
    opportunity = Opportunity(
        tenant_id=tenant_id,
        created_by=actor_id,
        account_id=account.id,
        name=f"{account.name} — {COMPANY}",
        stage="proposal",
        amount=Decimal("0"),
        probability=STAGE_PROBABILITY["proposal"],
        owner_id=actor_id,
        next_step="Place the catalogue quotation, then wait for the buyer to accept it",
    )
    db.add(opportunity)
    db.flush()
    link_journey(db, tenant_id=tenant_id, actor_id=actor_id, journey_key=f"inbound:{lead.id}", entity_type="lead", entity_id=str(lead.id), role="source")
    link_journey(
        db,
        tenant_id=tenant_id,
        actor_id=actor_id,
        journey_key=f"inbound:{lead.id}",
        entity_type="opportunity",
        entity_id=str(opportunity.id),
        role="deal",
    )
    return opportunity


def _quote_for(db: Session, tenant_id: UUID, opportunity: Opportunity) -> Quote | None:
    return db.scalar(
        select(Quote)
        .where(
            Quote.tenant_id == tenant_id,
            Quote.opportunity_id == opportunity.id,
            Quote.deleted_at.is_(None),
        )
        .order_by(Quote.created_at.desc())
    )


def _customer_for(db: Session, tenant_id: UUID, account_id: UUID) -> Customer | None:
    return db.scalar(
        select(Customer).where(
            Customer.tenant_id == tenant_id,
            Customer.account_id == account_id,
            Customer.deleted_at.is_(None),
        )
    )


def _place_quote(
    db: Session,
    *,
    tenant_id: UUID,
    actor_id: UUID,
    lead: Lead,
    words: str,
) -> tuple[Opportunity, Quote, str]:
    """Open one quotation from the catalogue. Returns an error string instead of raising."""
    from app.services.commercial_close import CommercialCloseError, issue_quote
    from app.services.crm import add_activity
    from app.services.lifecycle import create_quote

    account = _ensure_account(db, tenant_id=tenant_id, actor_id=actor_id, lead=lead)
    _ensure_contact(db, tenant_id=tenant_id, actor_id=actor_id, lead=lead, account=account)
    opportunity = _open_opportunity(db, tenant_id=tenant_id, actor_id=actor_id, lead=lead, account=account)
    if opportunity.stage == "closed_won":
        return opportunity, _quote_for(db, tenant_id, opportunity), "This deal is already closed."
    current = _quote_for(db, tenant_id, opportunity)
    if current is not None and current.status in {"approved", "accepted"}:
        return opportunity, current, ""
    if current is not None and current.status == "draft":
        try:
            issue_quote(db, tenant_id=tenant_id, actor_id=actor_id, quote=current)
        except CommercialCloseError as exc:
            return opportunity, current, str(exc)
        return opportunity, current, ""
    want_erp, want_revenue = products_requested(words)
    catalog = {
        row.sku: row
        for row in db.scalars(
            select(Product).where(
                Product.tenant_id == tenant_id,
                Product.deleted_at.is_(None),
                Product.sku.in_(["ERP-SYS", "REV-OS"]),
            )
        ).all()
    }
    chosen: list[Product] = []
    if want_erp and catalog.get("ERP-SYS") is not None:
        chosen.append(catalog["ERP-SYS"])
    if want_revenue and catalog.get("REV-OS") is not None:
        chosen.append(catalog["REV-OS"])
    if not chosen:
        return opportunity, current, "The catalogue has no ERP System or Sales Revenue OS row, so no price was written."
    names = " and ".join(row.name for row in chosen)
    quote = create_quote(
        db,
        tenant_id=tenant_id,
        actor_id=actor_id,
        opportunity=opportunity,
        discount_pct=0,
        tax_pct=0,
        lines=[{"product_id": row.id, "quantity": 1, "unit_price": row.list_price} for row in chosen],
        terms="Catalogue list price. No discount. Tax is not added. Payment is not collected from this quotation.",
        scope_text=f"{names} for {account.name}. The scope is the catalogue description. Nothing else is included.",
        billing_cadence="as quoted",
        offer_label=names,
    )
    try:
        issue_quote(db, tenant_id=tenant_id, actor_id=actor_id, quote=quote)
    except CommercialCloseError as exc:
        return opportunity, quote, str(exc)
    opportunity.stage = "proposal"
    opportunity.probability = 60
    opportunity.amount = quote.total
    opportunity.next_step = "The buyer replies we accept to close this quotation"
    lead.status = "qualified"
    add_activity(
        db,
        tenant_id=tenant_id,
        actor_id=actor_id,
        entity_type="lead",
        entity_id=str(lead.id),
        activity_type="quote_issued",
        title="Quotation placed from the reply",
        body=f"{names}. {_money(quote.currency, quote.total)}. The buyer has not accepted it.",
        actor_type="ai",
    )
    return opportunity, quote, ""


def _accept_quote(
    db: Session,
    *,
    tenant_id: UUID,
    actor_id: UUID,
    lead: Lead,
    opportunity: Opportunity,
    quote: Quote,
    words: str,
) -> str:
    from app.services.commercial_close import CommercialCloseError, decide_close_won, record_acceptance
    from app.services.crm import add_activity

    account = db.get(Account, opportunity.account_id)
    if account is None:
        return "The account for this deal was not found."
    contact = _ensure_contact(db, tenant_id=tenant_id, actor_id=actor_id, lead=lead, account=account)
    if quote.status == "draft":
        from app.services.commercial_close import issue_quote

        try:
            issue_quote(db, tenant_id=tenant_id, actor_id=actor_id, quote=quote)
        except CommercialCloseError as exc:
            return str(exc)
    if quote.status != "approved" and quote.status != "accepted":
        return f"The quotation is {quote.status or 'not ready'}, so it was not accepted."
    if quote.status != "accepted":
        record_acceptance(
            db,
            tenant_id=tenant_id,
            actor_id=actor_id,
            quote=quote,
            contact_id=contact.id,
            relationship="buyer",
            source="manual",
            evidence=f"Email from {lead.email}: {words or 'we accept'}",
        )
    try:
        decide_close_won(
            db,
            tenant_id=tenant_id,
            actor_id=actor_id,
            opportunity_id=opportunity.id,
            quote_id=quote.id,
            note=f"Closed from the email reply: {words or 'we accept'}",
        )
    except CommercialCloseError as exc:
        return str(exc)
    lead.status = "converted"
    add_activity(
        db,
        tenant_id=tenant_id,
        actor_id=actor_id,
        entity_type="lead",
        entity_id=str(lead.id),
        activity_type="converted",
        title="Lead became a customer",
        body="Acceptance was the email reply. Onboarding is open. Payment is not recorded.",
        actor_type="ai",
    )
    return ""


def _quote_lines(quote: Quote) -> str:
    names = quote.customer_facing_name or quote.offer_label or "the quoted product"
    return f"{names}: {_money(quote.currency, quote.total)} catalogue list price. No discount. Tax was not added."


def _followup_for(db: Session, *, tenant_id: UUID, actor_id: UUID, lead: Lead) -> tuple[str, str, str]:
    """Write the next note from the reply itself, and move the deal when the words ask for it."""
    from app.services.crm import add_activity

    inbound = _latest_inbound(db, tenant_id, lead)
    words = their_words(inbound.body_text if inbound is not None else "")
    intent = reply_intent(words or (inbound.body_text if inbound is not None else ""))
    thread = (inbound.provider_thread_id if inbound is not None else "") or ""
    first = lead.first_name or "there"
    company = lead.company_name or "your company"
    sign = f"{COMPANY}\n{WEBSITE}"
    quoted = f"You wrote: \"{words}\"\n\n" if words else ""
    if intent == "stop":
        return "", "", thread
    if intent == "redirect":
        if lead.status == "new":
            lead.status = "working"
        subject = f"Re: the right person at {company}"
        body = (
            f"Hello {first},\n\n"
            f"{quoted}"
            "I will not send a quotation until I know who can buy. Reply with that person's name and work email, "
            "and I will continue with them.\n\n"
            f"{sign}"
        )
        return subject, body, thread
    if intent == "wait":
        if lead.status == "new":
            lead.status = "working"
        subject = f"Re: holding {company}"
        body = (
            f"Hello {first},\n\n"
            f"{quoted}"
            "I will hold here. No quotation is open, and I will not send a price while you want to wait. "
            "When you are ready, reply \"let's move ahead\" and say whether you want the ERP System, the Sales Revenue OS, or both.\n\n"
            f"{sign}"
        )
        return subject, body, thread
    if intent == "sell":
        opportunity, quote, problem = _place_quote(db, tenant_id=tenant_id, actor_id=actor_id, lead=lead, words=words)
        subject = f"Re: quotation for {company}"
        if problem or quote is None:
            body = (
                f"Hello {first},\n\n"
                f"{quoted}"
                f"I did not place a quotation. {problem or 'The deal is already closed.'}\n\n"
                f"{sign}"
            )
            return subject, body, thread
        if quote.status == "accepted" or opportunity.stage == "closed_won":
            body = (
                f"Hello {first},\n\n"
                f"{quoted}"
                "This quotation is already accepted, so I did not write a second price.\n\n"
                f"{_quote_lines(quote)}\n\n"
                f"{sign}"
            )
            return subject, body, thread
        body = (
            f"Hello {first},\n\n"
            f"{quoted}"
            "I prepared this quotation from the catalogue. There is no discount, and tax is not added.\n\n"
            f"{_quote_lines(quote)}\n\n"
            "The catalogue description is the whole scope. Nothing else is included. "
            "You are not a customer yet, and this email does not take payment.\n\n"
            "If you are the buyer and you accept this quotation, reply \"we accept\". "
            "That reply records the acceptance and opens onboarding. It is not a signed contract.\n\n"
            f"{sign}"
        )
        return subject, body, thread
    if intent == "close":
        account = _ensure_account(db, tenant_id=tenant_id, actor_id=actor_id, lead=lead)
        opportunity = _open_opportunity(db, tenant_id=tenant_id, actor_id=actor_id, lead=lead, account=account)
        quote = _quote_for(db, tenant_id, opportunity)
        subject = f"Re: {company} is a customer"
        if quote is None or quote.status == "draft":
            opportunity, quote, problem = _place_quote(db, tenant_id=tenant_id, actor_id=actor_id, lead=lead, words=words)
            subject = f"Re: quotation before acceptance for {company}"
            if quote is None:
                body = (
                    f"Hello {first},\n\n"
                    f"{quoted}"
                    f"I could not place a quotation to accept. {problem}\n\n"
                    f"{sign}"
                )
                return subject, body, thread
            body = (
                f"Hello {first},\n\n"
                f"{quoted}"
                "You asked to accept before a quotation existed, so I placed the catalogue quotation first. "
                "I did not record acceptance in this same reply.\n\n"
                f"{_quote_lines(quote)}\n\n"
                "Reply \"we accept\" if you are the buyer and you accept this quotation. "
                "That next reply records the acceptance and opens onboarding. It does not take payment.\n\n"
                f"{sign}"
            )
            return subject, body, thread
        problem = _accept_quote(
            db,
            tenant_id=tenant_id,
            actor_id=actor_id,
            lead=lead,
            opportunity=opportunity,
            quote=quote,
            words=words,
        )
        customer = _customer_for(db, tenant_id, opportunity.account_id)
        if problem or customer is None:
            body = (
                f"Hello {first},\n\n"
                f"{quoted}"
                f"The acceptance was not completed. {problem or 'No customer record was opened.'}\n\n"
                f"{_quote_lines(quote)}\n\n"
                "The quotation is unchanged. Reply again with \"we accept\" only if you are the buyer and you still accept it.\n\n"
                f"{sign}"
            )
            return subject, body, thread
        body = (
            f"Hello {first},\n\n"
            f"{quoted}"
            f"I recorded you as the buyer accepting {_quote_lines(quote)} "
            "The evidence is this email. No signature provider was used, and this is not a signed contract.\n\n"
            f"{company} is now a customer. Onboarding is open. Payment has not been collected, and delivery is not complete.\n\n"
            f"{sign}"
        )
        add_activity(
            db,
            tenant_id=tenant_id,
            actor_id=actor_id,
            entity_type="lead",
            entity_id=str(lead.id),
            activity_type="note",
            title="Customer record opened from the reply",
            body=f"Customer {customer.id}. Onboarding is the success step.",
            actor_type="ai",
        )
        return subject, body, thread
    if lead.status == "new":
        lead.status = "working"
    add_activity(
        db,
        tenant_id=tenant_id,
        actor_id=actor_id,
        entity_type="lead",
        entity_id=str(lead.id),
        activity_type="reply",
        title="Reply kept the deal at Connect",
        body=words or "The reply did not ask for a quotation.",
        actor_type="ai",
    )
    subject = f"Re: {company} and {COMPANY}"
    if asks_for_an_explanation(words):
        subject = f"Re: the products for {company}"
        body = (
            f"Hello {first},\n\n"
            f"You asked: \"{words}\"\n\n"
            "Here is what the catalogue says. I am not adding a result, a customer, or a discount.\n\n"
            f"{_catalogue_explanation(db, tenant_id)}\n\n"
            "No quotation is open. When you want one, reply \"let's move ahead\" and name the ERP System, the Sales Revenue OS, or both.\n\n"
            f"{sign}"
        )
        return subject, body, thread
    body = (
        f"Hello {first},\n\n"
        f"{quoted}"
        f"Thanks for the note. {company} is still at Connect, so I have not opened a quotation.\n\n"
        f"{_catalogue_explanation(db, tenant_id)}\n\n"
        "Reply \"let's move ahead\" and name the ERP System, the Sales Revenue OS, or both when you want that quotation.\n\n"
        f"{sign}"
    )
    return subject, body, thread


def deal_path_for_lead(db: Session, *, tenant_id: UUID, lead: Lead) -> dict:
    """Where this person sits on Find, Connect, Sell, Close, Succeed."""
    origin = _origin()
    account = db.get(Account, lead.account_id) if lead.account_id else None
    opportunity = None
    if account is not None and account.tenant_id == tenant_id and account.deleted_at is None:
        opportunity = db.scalar(
            select(Opportunity)
            .where(
                Opportunity.tenant_id == tenant_id,
                Opportunity.account_id == account.id,
                Opportunity.deleted_at.is_(None),
            )
            .order_by(Opportunity.created_at.desc())
        )
    quote = _quote_for(db, tenant_id, opportunity) if opportunity is not None else None
    customer = _customer_for(db, tenant_id, account.id) if account is not None else None
    onboarding = None
    if customer is not None:
        onboarding = db.scalar(
            select(OnboardingPlan).where(
                OnboardingPlan.tenant_id == tenant_id,
                OnboardingPlan.customer_id == customer.id,
                OnboardingPlan.deleted_at.is_(None),
            )
        )
    mailed = _sent_count(db, tenant_id, lead) > 0 or _latest_inbound(db, tenant_id, lead) is not None
    found = True
    connected = mailed
    sold = quote is not None and quote.status in {"approved", "accepted", "sent"}
    closed = quote is not None and quote.status == "accepted" and opportunity is not None and opportunity.stage == "closed_won"
    succeeded = customer is not None and onboarding is not None
    flags = [found, connected, sold, closed, succeeded]
    current = "succeed"
    for key, done in zip(("find", "connect", "sell", "close", "succeed"), flags, strict=True):
        if not done:
            current = key
            break
    next_reply = {
        "find": "Run discovery. This person is not a lead yet.",
        "connect": (
            "Nothing has been sent. Use Start the mailing sequence on this lead."
            if _sent_count(db, tenant_id, lead) < 1
            else "The sequence has started. A question is answered from the catalogue. \"let's move ahead\" opens the quotation."
        ),
        "sell": "The quotation is open. The buyer replies \"we accept\" to become a customer.",
        "close": "Acceptance is recorded. Close won opens the customer and onboarding.",
        "succeed": "This lead is a customer. Onboarding is the success record.",
    }[current]
    labels = [
        ("find", "Find", "The person is a lead from discovery."),
        ("connect", "Connect", "Mail is exchanged. A quotation is not open."),
        ("sell", "Sell", "A catalogue quotation is on the deal and is not accepted."),
        ("close", "Close", "The buyer accepted, and the deal is closed won."),
        ("succeed", "Succeed", "The customer and the onboarding plan are open."),
    ]
    steps = []
    for key, label, detail in labels:
        done = flags[("find", "connect", "sell", "close", "succeed").index(key)]
        state = "done" if done else "now" if key == current else "waiting"
        steps.append({"key": key, "label": label, "state": state, "detail": detail})
    return {
        "stage": current,
        "summary": next_reply,
        "steps": steps,
        "lead_id": lead.id,
        "opportunity_id": opportunity.id if opportunity is not None else None,
        "quote_id": quote.id if quote is not None else None,
        "customer_id": customer.id if customer is not None else None,
        "quote_status": quote.status if quote is not None else "",
        "quote_total": str(quote.total) if quote is not None else "",
        "quote_currency": quote.currency if quote is not None else "",
        "lead_url": f"{origin}/leads/{lead.id}",
        "opportunity_url": f"{origin}/opportunities/{opportunity.id}" if opportunity is not None else "",
        "quote_url": f"{origin}/commercial/quotes/{quote.id}" if quote is not None else "",
        "customer_url": f"{origin}/customers/{customer.id}" if customer is not None else "",
        "onboarding_url": f"{origin}/onboarding" if onboarding is not None else "",
        "mail_started": _sent_count(db, tenant_id, lead) > 0,
    }


def release_pending_replies(db: Session, *, tenant_id: UUID, actor_id: UUID) -> str:
    """When that one person replies, send the next note without an approval wait."""
    if not auto_mail_enabled():
        return ""
    lead = _lead_for_recipient(db, tenant_id)
    if lead is None:
        return ""
    if _sent_count(db, tenant_id, lead) < 1:
        return ""
    _grant_consent(db, tenant_id, lead)
    pending = db.scalars(
        select(AIApproval).where(
            AIApproval.tenant_id == tenant_id,
            AIApproval.deleted_at.is_(None),
            AIApproval.status == "pending",
            AIApproval.entity_type == "lead",
            AIApproval.entity_id == str(lead.id),
            AIApproval.action_type == "email.send",
        )
    ).all()
    if not pending:
        return ""
    subject, body, thread = _followup_for(db, tenant_id=tenant_id, actor_id=actor_id, lead=lead)
    if not body:
        return ""
    notes: list[str] = []
    for row in pending:
        apply_approval_decision(
            db,
            tenant_id=tenant_id,
            actor_id=actor_id,
            row=row,
            decision="approve",
            note="Sent as soon as the reply was stored. The note quotes that reply and moves the deal only when the words ask for it.",
            payload_patch={"subject": subject, "body": body, "thread_id": thread},
        )
        notes.append(row.decision_note or "")
    joined = " ".join(note for note in notes if note)
    if "recorded send" in joined:
        return f"The next email to {lead.email} was sent."
    return joined or "A reply was stored. The next email was not sent."


def continue_after_reply(db: Session, *, tenant_id: UUID, actor_id: UUID, lead: Lead) -> str:
    """Send the next note after a real reply from the demonstration recipient."""
    if not auto_mail_enabled():
        return ""
    target = _lead_for_recipient(db, tenant_id)
    if target is None or target.id != lead.id:
        return ""
    note = release_pending_replies(db, tenant_id=tenant_id, actor_id=actor_id)
    if note:
        return note
    sent = _sent_count(db, tenant_id, lead)
    if sent < 1:
        return ""
    subject, body, thread = _followup_for(db, tenant_id=tenant_id, actor_id=actor_id, lead=lead)
    if not body:
        return ""
    approval = _approval(
        db,
        tenant_id=tenant_id,
        actor_id=actor_id,
        lead=lead,
        key=f"showcase.follow:{lead.id}:{sent}",
        title=f"Next note to {lead.email}",
        subject=subject,
        body=body,
        thread_id=thread,
    )
    if approval.status != "approved":
        approval.status = "approved"
    sent_note = execute_email_send(db, tenant_id=tenant_id, actor_id=actor_id, approval=approval)
    approval.decision_note = sent_note
    if "recorded send" in sent_note:
        return f"The next email to {lead.email} was sent."
    return f"The next email to {lead.email} was not sent: {sent_note}"


def install_workspace(db: Session) -> None:
    """Products, plan, brand, and mail limits for the Agrayian workspace. Other tenants are unchanged."""
    if not get_settings().showcase_workspace:
        return
    tenant = db.scalar(select(Tenant).where(Tenant.slug == "agrayian"))
    if tenant is None:
        return
    admin = db.scalar(select(User).where(User.tenant_id == tenant.id, User.email == "admin@agrayian.demo"))
    actor_id = admin.id if admin is not None else None
    catalog = [
        ("ERP-SYS", "ERP System", "Orders, delivery, and the operating record for an Indian company.", Decimal("180000")),
        ("REV-OS", "Sales Revenue OS", "Find accounts, write, follow replies, quote, and onboard. This product is the system itself.", Decimal("240000")),
    ]
    products: dict[str, Product] = {}
    for sku, name, description, price in catalog:
        row = db.scalar(select(Product).where(Product.tenant_id == tenant.id, Product.sku == sku, Product.deleted_at.is_(None)))
        if row is None:
            row = Product(
                tenant_id=tenant.id,
                created_by=actor_id,
                sku=sku,
                name=name,
                kind="subscription",
                list_price=price,
                currency="INR",
                description=description,
            )
            db.add(row)
            db.flush()
        products[sku] = row
    plan = db.scalar(
        select(OperatingPlan).where(
            OperatingPlan.tenant_id == tenant.id,
            OperatingPlan.deleted_at.is_(None),
            OperatingPlan.status == "running",
        )
    )
    revenue = products.get("REV-OS")
    if plan is None and revenue is not None:
        plan = OperatingPlan(
            tenant_id=tenant.id,
            created_by=actor_id,
            product_id=revenue.id,
            channel="linkedin",
            audience="Indian technology leaders at growing companies",
            status="running",
            next_action="run_discovery",
            blocker="",
        )
        db.add(plan)
        db.flush()
    flag = db.scalar(select(FeatureFlag).where(FeatureFlag.tenant_id == tenant.id, FeatureFlag.key == "ENABLE_SOCIAL_GROWTH"))
    if flag is None:
        db.add(FeatureFlag(tenant_id=tenant.id, key="ENABLE_SOCIAL_GROWTH", enabled=True, description="Social Growth Autopilot"))
    else:
        flag.enabled = True
    settings = get_or_create_settings(db, tenant_id=tenant.id, actor_id=actor_id or tenant.id)
    settings.email_approval_required = True
    settings.minimum_hours_between_outreach = 0
    settings.max_emails_per_contact_per_day = 8
    settings.max_emails_per_day = 50
    settings.quiet_hours_start = "00:00"
    settings.quiet_hours_end = "00:00"
    settings.max_discovery_runs_per_day = 50
    _brand(db, tenant_id=tenant.id, actor_id=actor_id, plan_id=plan.id if plan is not None else None)
    _ = isinstance(settings, AutopilotSettings)


def _brand(db: Session, *, tenant_id: UUID, actor_id: UUID | None, plan_id: UUID | None) -> None:
    profile = db.scalar(select(BrandProfile).where(BrandProfile.tenant_id == tenant_id, BrandProfile.deleted_at.is_(None)))
    if profile is None:
        profile = BrandProfile(
            tenant_id=tenant_id,
            created_by=actor_id,
            website_url=WEBSITE,
            company_name=COMPANY,
            status="analyzed",
            operating_plan_id=plan_id,
            last_analysis_at=datetime.now(UTC),
            voice_json=json.dumps({"tone": "clear, specific, no invented numbers"}),
        )
        db.add(profile)
        db.flush()
    source = db.scalar(
        select(BrandSource).where(
            BrandSource.tenant_id == tenant_id,
            BrandSource.kind == "operator",
            BrandSource.url == WEBSITE,
            BrandSource.deleted_at.is_(None),
        )
    )
    if source is None:
        source = BrandSource(
            tenant_id=tenant_id,
            created_by=actor_id,
            profile_id=profile.id,
            kind="operator",
            url=WEBSITE,
            title=COMPANY,
            fetched_at=datetime.now(UTC),
            status="ready",
            provenance="operator",
            excerpt="Company site for AGRAYIAN AI Labs.",
        )
        db.add(source)
        db.flush()
    statements = [
        ("identity", f"{COMPANY} builds software for Indian companies that sell and deliver work."),
        ("website", f"The company site is {WEBSITE}."),
        ("product", "The catalogue includes an ERP System and the Sales Revenue OS."),
        ("offer", "The Sales Revenue OS finds accounts, writes, follows replies, quotes, and opens onboarding."),
    ]
    now = datetime.now(UTC)
    for category, statement in statements:
        fingerprint = hashlib.sha256(statement.encode("utf-8")).hexdigest()
        exists = db.scalar(
            select(BrandFact).where(
                BrandFact.tenant_id == tenant_id,
                BrandFact.fingerprint == fingerprint,
                BrandFact.deleted_at.is_(None),
            )
        )
        if exists is not None:
            continue
        db.add(
            BrandFact(
                tenant_id=tenant_id,
                created_by=actor_id,
                profile_id=profile.id,
                category=category,
                statement=statement,
                value=statement,
                source_id=source.id,
                source_url=WEBSITE,
                evidence="Recorded for the Agrayian workspace from the company site.",
                observed_at=now,
                method="operator",
                state="approved",
                confidence=100,
                reviewed_by=actor_id,
                reviewed_at=now,
                review_note="Approved for the teacher demonstration.",
                fingerprint=fingerprint,
            )
        )
