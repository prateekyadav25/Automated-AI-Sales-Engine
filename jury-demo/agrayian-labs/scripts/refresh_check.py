import httpx
from sqlalchemy import select

from app.core.config import get_settings
from app.core.security import decrypt_credential
from app.db.session import get_session
from app.db.tenant_context import set_tenant_context
from app.models.identity import Tenant
from app.models.integrations import ProviderAccount

db = get_session()
try:
    tenant = db.scalar(select(Tenant).where(Tenant.slug == "agrayian"))
    set_tenant_context(db, tenant.id)
    account = db.scalar(select(ProviderAccount).where(ProviderAccount.provider == "google"))
    refresh = decrypt_credential(account.refresh_token_encrypted)
    settings = get_settings()
    response = httpx.post(
        "https://oauth2.googleapis.com/token",
        data={
            "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret,
            "refresh_token": refresh,
            "grant_type": "refresh_token",
        },
        timeout=20.0,
    )
    body = response.json()
    print(response.status_code, body.get("error", "ok"), str(body.get("error_description") or "")[:180])
finally:
    db.close()
