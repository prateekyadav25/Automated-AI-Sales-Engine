from sqlalchemy import select

from app.db.session import get_session
from app.db.tenant_context import set_tenant_context
from app.models.identity import Tenant, User
from app.services.showcase import ensure_intro

db = get_session()
try:
    tenant = db.scalar(select(Tenant).where(Tenant.slug == "agrayian"))
    set_tenant_context(db, tenant.id)
    admin = db.scalar(select(User).where(User.email == "admin@agrayian.demo"))
    print(ensure_intro(db, tenant_id=tenant.id, actor_id=admin.id)[:500])
    db.commit()
finally:
    db.close()
