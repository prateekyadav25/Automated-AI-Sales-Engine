"""Jury demo fixture: the fictional Northstar Digital Services workspace.

Uses the same idempotent helpers as ``app.seed`` (permissions, roles, users,
flags, prompts, webhook routes, ML catalog). Fictional people only. No provider
call is made. Every business record after this is created through the API.

Run inside the jury API container:
    docker compose -p agrayian-jury -f jury-demo/docker-compose.jury.yml exec api python /jury/northstar_tenant.py
"""

from __future__ import annotations

from sqlalchemy import select

from app.ai.rag import ingest_text
from app.core.config import get_settings
from app.db.session import get_session
from app.db.tenant_context import set_tenant_context
from app.models.ai import KnowledgeSource
from app.models.identity import Team, TeamMember, Tenant, Territory
from app.seed import _autopilot_settings, _ensure_permissions, _ensure_roles, _flags, _prompts, _user
from app.services.ml.catalog import ensure_catalog
from app.services.webhook_routes import demo_routing_token, ensure_route

SLUG = "northstar"
NAME = "Northstar Digital Services"
OVERVIEW = (
    "Northstar Digital Services is a fictional IT services company used for a local jury demonstration. "
    "It sells Managed Cloud Operations, a Cloud Migration Assessment, and a 24x7 Service Desk to mid-market "
    "logistics and manufacturing companies in India. Approved claim: certified cloud engineers run every migration "
    "with a written rollback plan. Approved claim: the Service Desk answers in English and Hindi. "
    "Prohibited claim: guaranteed zero downtime. Prohibited claim: invented customer counts or savings figures."
)


def main() -> None:
    settings = get_settings()
    if settings.is_production:
        raise RuntimeError("The jury fixture is forbidden in production")
    db = get_session()
    try:
        permissions = _ensure_permissions(db)
        tenant = db.scalar(select(Tenant).where(Tenant.slug == SLUG))
        if tenant is None:
            tenant = Tenant(name=NAME, slug=SLUG)
            db.add(tenant)
            db.flush()
        set_tenant_context(db, tenant.id)
        roles = _ensure_roles(db, tenant.id, permissions)
        admin = _user(db, tenant.id, "admin@northstar.demo", "Aditi Rao", roles["Tenant Admin"])
        seller = _user(db, tenant.id, "seller@northstar.demo", "Karan Mehta", roles["Sales Rep"])
        reader = _user(db, tenant.id, "readonly@northstar.demo", "Neel Joshi", roles["Read Only"])
        _flags(db, tenant.id)
        _autopilot_settings(db, tenant.id, admin.id)
        _prompts(db, tenant.id, admin.id)
        for provider in ("gmail", "mock-email", "twilio", "vapi", "google", "usage", "support", "finance", "erp"):
            ensure_route(db, tenant_id=tenant.id, provider=provider, raw_token=demo_routing_token(SLUG, provider))
        team = db.scalar(select(Team).where(Team.tenant_id == tenant.id, Team.name == "Northstar Sales"))
        if team is None:
            team = Team(tenant_id=tenant.id, name="Northstar Sales", team_type="sales")
            db.add(team)
            db.flush()
        for member in (admin, seller, reader):
            seated = db.scalar(select(TeamMember).where(TeamMember.team_id == team.id, TeamMember.user_id == member.id))
            if seated is None:
                db.add(TeamMember(team_id=team.id, user_id=member.id))
        if db.scalar(select(Territory).where(Territory.tenant_id == tenant.id)) is None:
            db.add(Territory(tenant_id=tenant.id, name="India West", region="APAC"))
        ensure_catalog(db, tenant_id=tenant.id, actor_id=admin.id)
        if db.scalar(select(KnowledgeSource).where(KnowledgeSource.tenant_id == tenant.id)) is None:
            ingest_text(db, tenant_id=tenant.id, actor_id=admin.id, title="Northstar Digital Services offering overview", text=OVERVIEW)
        db.commit()
        print(f"Northstar workspace ready: tenant {tenant.id}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
