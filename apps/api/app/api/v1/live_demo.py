from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, require_permission
from app.db.session import get_db
from app.models.crm import Lead
from app.schemas.common import Envelope
from app.schemas.live_demo import (
    CommercialRecordOut,
    EmailReadinessOut,
    LeadJourneyOut,
    LiveDiscoveryIn,
    LiveDiscoveryOut,
    LiveSalesContextOut,
    MailboxSyncOut,
    MailboxVerifyOut,
)
from app.services.live_demo import (
    commercial_record,
    email_readiness,
    lead_journey,
    require_enabled,
    run_test_candidates,
    sales_context,
    sync_mailbox,
    verify_mailbox,
)
from app.services.query import get_owned

router = APIRouter(prefix="/live-demo", tags=["live-demo"], dependencies=[Depends(require_enabled)])


@router.get("/sales/context", response_model=Envelope[LiveSalesContextOut])
def get_sales_context(
    db: Annotated[Session, Depends(get_db)],
    ctx: Annotated[AuthContext, Depends(require_permission("leads.read"))],
) -> Envelope[LiveSalesContextOut]:
    return Envelope(data=LiveSalesContextOut.model_validate(sales_context(db, tenant_id=ctx.tenant_id)))


@router.post("/discovery/test-candidates", response_model=Envelope[LiveDiscoveryOut])
def discover_test_candidates(
    body: LiveDiscoveryIn,
    db: Annotated[Session, Depends(get_db)],
    ctx: Annotated[AuthContext, Depends(require_permission("leads.write"))],
) -> Envelope[LiveDiscoveryOut]:
    result = run_test_candidates(
        db,
        tenant_id=ctx.tenant_id,
        actor_id=ctx.user.id,
        correlation_id=ctx.correlation_id,
        icp_id=body.icp_id,
        operating_plan_id=body.operating_plan_id,
    )
    db.commit()
    return Envelope(data=LiveDiscoveryOut.model_validate(result))


@router.get("/email-readiness", response_model=Envelope[EmailReadinessOut])
def get_email_readiness(
    db: Annotated[Session, Depends(get_db)],
    ctx: Annotated[AuthContext, Depends(require_permission("integrations.read"))],
    lead_id: UUID | None = None,
) -> Envelope[EmailReadinessOut]:
    lead = get_owned(db, Lead, ctx.tenant_id, lead_id) if lead_id is not None else None
    payload = email_readiness(db, tenant_id=ctx.tenant_id, actor_id=ctx.user.id, lead=lead)
    return Envelope(data=EmailReadinessOut.model_validate(payload))


@router.post("/mailbox/verify", response_model=Envelope[MailboxVerifyOut])
def post_mailbox_verify(
    db: Annotated[Session, Depends(get_db)],
    ctx: Annotated[AuthContext, Depends(require_permission("integrations.write"))],
) -> Envelope[MailboxVerifyOut]:
    payload = verify_mailbox(db, tenant_id=ctx.tenant_id, actor_id=ctx.user.id, correlation_id=ctx.correlation_id)
    db.commit()
    return Envelope(data=MailboxVerifyOut.model_validate(payload))


@router.post("/mailbox/sync", response_model=Envelope[MailboxSyncOut])
def post_mailbox_sync(
    db: Annotated[Session, Depends(get_db)],
    ctx: Annotated[AuthContext, Depends(require_permission("integrations.write"))],
) -> Envelope[MailboxSyncOut]:
    payload = sync_mailbox(db, tenant_id=ctx.tenant_id, actor_id=ctx.user.id, correlation_id=ctx.correlation_id)
    db.commit()
    return Envelope(data=MailboxSyncOut.model_validate(payload))


@router.get("/leads/{lead_id}/journey", response_model=Envelope[LeadJourneyOut])
def get_lead_journey(
    lead_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    ctx: Annotated[AuthContext, Depends(require_permission("leads.read"))],
) -> Envelope[LeadJourneyOut]:
    lead = get_owned(db, Lead, ctx.tenant_id, lead_id)
    return Envelope(data=LeadJourneyOut.model_validate(lead_journey(db, tenant_id=ctx.tenant_id, lead=lead)))


@router.get("/commercial", response_model=Envelope[CommercialRecordOut])
def get_commercial(
    db: Annotated[Session, Depends(get_db)],
    ctx: Annotated[AuthContext, Depends(require_permission("commercial.read"))],
) -> Envelope[CommercialRecordOut]:
    payload = commercial_record(db, tenant_id=ctx.tenant_id)
    return Envelope(data=CommercialRecordOut.model_validate(payload) if payload is not None else None)
