"""Hide Divyansh Thakur's sent and received mail so the teacher demo can start again.

Does not delete the lead. Does not print message bodies or tokens.
Also moves matching Gmail messages to trash on the connected mailbox when the token allows it.
"""

from datetime import UTC, datetime

import httpx
from sqlalchemy import func, or_, select

from app.db.session import get_session
from app.db.tenant_context import set_tenant_context
from app.models.ai import AIApproval
from app.models.identity import Tenant
from app.models.integrations import EmailMessage
from app.models.lifecycle import Conversation
from app.models.crm import Lead
from app.services.provider_accounts import access_token, connected_google_account

RECIPIENT = "dt692664@gmail.com"


def main() -> None:
    db = get_session()
    try:
        tenant = db.scalar(select(Tenant).where(Tenant.slug == "agrayian"))
        if tenant is None:
            print("tenant missing")
            return
        set_tenant_context(db, tenant.id)
        leads = db.scalars(
            select(Lead).where(Lead.tenant_id == tenant.id, func.lower(Lead.email) == RECIPIENT)
        ).all()
        lead_ids = [row.id for row in leads]
        clauses = [
            func.lower(EmailMessage.from_addr) == RECIPIENT,
            func.lower(EmailMessage.to_addrs).contains(RECIPIENT),
        ]
        if lead_ids:
            clauses.append(EmailMessage.lead_id.in_(lead_ids))
        messages = db.scalars(
            select(EmailMessage).where(
                EmailMessage.tenant_id == tenant.id,
                EmailMessage.deleted_at.is_(None),
                or_(*clauses),
            )
        ).all()
        now = datetime.now(UTC)
        provider_ids = []
        conversation_ids = set()
        for row in messages:
            row.deleted_at = now
            if row.provider_message_id and not row.provider_message_id.startswith("pending-"):
                provider_ids.append(row.provider_message_id)
            if row.conversation_id:
                conversation_ids.add(row.conversation_id)
        conversations = 0
        if conversation_ids:
            for row in db.scalars(
                select(Conversation).where(
                    Conversation.tenant_id == tenant.id,
                    Conversation.id.in_(conversation_ids),
                    Conversation.deleted_at.is_(None),
                )
            ).all():
                row.deleted_at = now
                row.transcript = ""
                row.summary = ""
                conversations += 1
        approvals = 0
        if lead_ids:
            text_ids = [str(item) for item in lead_ids]
            for row in db.scalars(
                select(AIApproval).where(
                    AIApproval.tenant_id == tenant.id,
                    AIApproval.deleted_at.is_(None),
                    AIApproval.entity_type == "lead",
                    AIApproval.entity_id.in_(text_ids),
                    AIApproval.action_type == "email.send",
                )
            ).all():
                row.deleted_at = now
                approvals += 1
        trashed = 0
        trash_error = ""
        account = connected_google_account(db, tenant.id)
        if account is not None:
            token = access_token(account)
            headers = {"Authorization": f"Bearer {token}"}
            found: set[str] = set(provider_ids)
            try:
                response = httpx.get(
                    "https://gmail.googleapis.com/gmail/v1/users/me/messages",
                    headers=headers,
                    params={"q": RECIPIENT, "maxResults": 100},
                    timeout=20.0,
                )
                if response.status_code < 400:
                    for item in response.json().get("messages") or []:
                        if item.get("id"):
                            found.add(str(item["id"]))
                else:
                    trash_error = f"gmail list {response.status_code}"
            except httpx.HTTPError as exc:
                trash_error = type(exc).__name__
            for message_id in found:
                try:
                    result = httpx.post(
                        f"https://gmail.googleapis.com/gmail/v1/users/me/messages/{message_id}/trash",
                        headers=headers,
                        timeout=20.0,
                    )
                except httpx.HTTPError:
                    trash_error = trash_error or "gmail trash failed"
                    continue
                if result.status_code < 400:
                    trashed += 1
                elif not trash_error:
                    trash_error = f"gmail trash {result.status_code}"
        db.commit()
        print(
            "leads",
            len(leads),
            "messages_hidden",
            len(messages),
            "conversations_hidden",
            conversations,
            "approvals_hidden",
            approvals,
            "gmail_trashed",
            trashed,
            "gmail_note",
            trash_error or "ok",
        )
    finally:
        db.close()


if __name__ == "__main__":
    main()
