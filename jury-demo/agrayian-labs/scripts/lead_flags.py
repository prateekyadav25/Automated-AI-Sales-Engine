from sqlalchemy import func, select

from app.db.session import get_session
from app.db.tenant_context import set_tenant_context
from app.models.crm import Lead
from app.models.identity import Tenant

db = get_session()
tenant = db.scalar(select(Tenant).where(Tenant.slug == "agrayian"))
set_tenant_context(db, tenant.id)
lead = db.scalar(
    select(Lead).where(
        Lead.tenant_id == tenant.id,
        func.lower(Lead.email) == "dt692664@gmail.com",
        Lead.deleted_at.is_(None),
    )
)
print("found", bool(lead))
if lead:
    print("consent", lead.consent_email, "opt_out", lead.opt_out, "source", lead.source, "title", lead.title)
db.close()
