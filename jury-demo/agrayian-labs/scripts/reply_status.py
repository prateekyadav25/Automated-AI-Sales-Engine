"""Print mailbox and reply state. Never print tokens or message bodies."""

from sqlalchemy import func, select

from app.db.session import get_session
from app.db.tenant_context import set_tenant_context
from app.models.crm import Lead
from app.models.identity import Tenant, User
from app.models.integrations import EmailMessage, ProviderAccount, ProviderInboxEvent
from app.models.ai import AIApproval

db = get_session()
tenant = db.scalar(select(Tenant).where(Tenant.slug == "agrayian"))
set_tenant_context(db, tenant.id)
account = db.scalar(
    select(ProviderAccount)
    .where(ProviderAccount.tenant_id == tenant.id, ProviderAccount.provider == "google", ProviderAccount.deleted_at.is_(None))
    .order_by(ProviderAccount.updated_at.desc())
)
print("google", account.status if account else "missing", "history", bool(account and account.last_history_id), "error", (account.last_error or "")[:180] if account else "")
print("sync", account.last_sync_at.isoformat() if account and account.last_sync_at else "never")
leads = db.scalars(select(Lead).where(Lead.tenant_id == tenant.id, func.lower(Lead.email) == "dt692664@gmail.com")).all()
print("divyansh_rows", len(leads), "live", sum(1 for row in leads if row.deleted_at is None))
messages = db.execute(
    select(EmailMessage.direction, EmailMessage.status, EmailMessage.classification, EmailMessage.subject)
    .where(EmailMessage.tenant_id == tenant.id, EmailMessage.deleted_at.is_(None))
    .order_by(EmailMessage.created_at.desc())
    .limit(8)
).all()
print("messages", len(messages))
for direction, status, classification, subject in messages:
    print("-", direction, status, classification or "-", (subject or "")[:80])
approvals = db.execute(
    select(AIApproval.status, AIApproval.action_type, AIApproval.decision_note)
    .where(AIApproval.tenant_id == tenant.id, AIApproval.deleted_at.is_(None), AIApproval.action_type == "email.send")
    .order_by(AIApproval.created_at.desc())
    .limit(6)
).all()
print("sends", len(approvals))
for status, action, note in approvals:
    print("-", status, (note or "")[:120])
events = db.execute(
    select(ProviderInboxEvent.status, ProviderInboxEvent.error)
    .where(ProviderInboxEvent.tenant_id == tenant.id, ProviderInboxEvent.deleted_at.is_(None))
    .order_by(ProviderInboxEvent.created_at.desc())
    .limit(5)
).all()
print("inbox_events", len(events))
for status, error in events:
    print("-", status, (error or "")[:120])
user = db.scalar(select(User).where(User.tenant_id == tenant.id, User.email == "admin@agrayian.demo"))
print("admin", bool(user))
db.close()
