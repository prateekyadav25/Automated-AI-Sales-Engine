import json

from sqlalchemy import select

from app.db.session import get_session
from app.db.tenant_context import set_tenant_context
from app.models.identity import Tenant
from app.models.integrations import ProviderAccount

db = get_session()
try:
    tenant = db.scalar(select(Tenant).where(Tenant.slug == "agrayian"))
    set_tenant_context(db, tenant.id)
    rows = db.scalars(select(ProviderAccount).where(ProviderAccount.tenant_id == tenant.id, ProviderAccount.provider == "google")).all()
    print("rows", len(rows))
    for row in rows:
        raw = row.scopes or ""
        try:
            parsed = json.loads(raw)
            kind = type(parsed).__name__
            count = len(parsed) if isinstance(parsed, list) else 0
        except json.JSONDecodeError:
            kind = "not-json"
            count = 0
        print(row.status, kind, count, raw[:1])
finally:
    db.close()
