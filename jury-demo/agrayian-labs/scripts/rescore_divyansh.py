"""Recompute Divyansh's assessment and print the lines the record shows."""

from sqlalchemy import func, select

from app.db.session import get_session
from app.db.tenant_context import set_tenant_context
from app.models.crm import Lead
from app.models.identity import Tenant, User
from app.services.assessment import assess_and_store
from app.services.autopilot_settings import get_or_create_settings
from app.services.scoring import score_lead

db = get_session()
tenant = db.scalar(select(Tenant).where(Tenant.slug == "agrayian"))
set_tenant_context(db, tenant.id)
user = db.scalar(select(User).where(User.tenant_id == tenant.id, User.email == "admin@agrayian.demo"))
lead = db.scalar(
    select(Lead).where(
        Lead.tenant_id == tenant.id,
        func.lower(Lead.email) == "dt692664@gmail.com",
        Lead.deleted_at.is_(None),
    )
)
settings = get_or_create_settings(db, tenant_id=tenant.id, actor_id=user.id)
score = score_lead(db, lead, emit=False)
decision = assess_and_store(db, tenant_id=tenant.id, actor_id=user.id, lead=lead, settings=settings)
db.commit()
print("score", score.total)
print("coverage", decision["coverage_known"], decision["coverage_required"])
print("confidence", decision["confidence"])
print("response", decision["response_eligible"])
print("outbound", decision["outbound_eligible"])
print("meeting", decision["meeting_eligible"])
print("sales", decision["sales_qualified"])
print("next", decision["next_action"])
db.close()
