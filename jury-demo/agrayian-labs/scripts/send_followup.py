"""Release the waiting reply for the demonstration recipient."""

from sqlalchemy import select

from app.db.session import get_session
from app.db.tenant_context import set_tenant_context
from app.models.identity import Tenant, User
from app.services.showcase import release_pending_replies

db = get_session()
tenant = db.scalar(select(Tenant).where(Tenant.slug == "agrayian"))
set_tenant_context(db, tenant.id)
user = db.scalar(select(User).where(User.tenant_id == tenant.id, User.email == "admin@agrayian.demo"))
note = release_pending_replies(db, tenant_id=tenant.id, actor_id=user.id)
db.commit()
print(note or "nothing waiting")
db.close()
