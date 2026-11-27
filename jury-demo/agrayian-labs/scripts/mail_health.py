from sqlalchemy import select

from app.db.session import get_session
from app.models.identity import Tenant
from app.providers.email import get_email_provider

db = get_session()
try:
    tenant = db.scalar(select(Tenant).where(Tenant.slug == "agrayian"))
    health = get_email_provider(db, tenant.id).health()
    print(health.provider, health.connected, health.is_mock)
    print((health.reason or "")[:400])
finally:
    db.close()
