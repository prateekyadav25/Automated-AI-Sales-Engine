from datetime import datetime
from uuid import UUID

from pydantic import Field

from app.schemas.ai import ApprovalOut
from app.schemas.common import APIModel
from app.schemas.discovery import DiscoveryHealthOut, DiscoveryRunOut


class LiveIcpOut(APIModel):
    id: str
    name: str
    industries: list[str] = Field(default_factory=list)
    geographies: list[str] = Field(default_factory=list)
    personas: list[str] = Field(default_factory=list)
    seniorities: list[str] = Field(default_factory=list)
    min_employees: int | None = None
    max_employees: int | None = None


class LivePlanOut(APIModel):
    id: str
    status: str
    channel: str
    audience: str = ""
    next_action: str = ""
    blocker: str = ""


class LiveProductOut(APIModel):
    id: str
    sku: str
    name: str
    list_price: str
    currency: str


class LiveSalesContextOut(APIModel):
    icp: LiveIcpOut | None = None
    plan: LivePlanOut | None = None
    product: LiveProductOut | None = None
    blocker: str = ""


class LiveDiscoveryIn(APIModel):
    icp_id: UUID | None = None
    operating_plan_id: UUID | None = None


class LiveDiscoveryOut(DiscoveryRunOut):
    configured_provider: DiscoveryHealthOut


class ReadinessCheckOut(APIModel):
    key: str
    label: str
    ok: bool
    detail: str
    blocking: bool = True


class EmailReadinessOut(APIModel):
    ready: bool
    mode: str
    mailbox: str = ""
    recipient: str = ""
    redirect_uri: str = ""
    checks: list[ReadinessCheckOut] = Field(default_factory=list)
    blockers: list[str] = Field(default_factory=list)


class MailboxVerifyOut(APIModel):
    status: str
    mailbox: str = ""
    detail: str = ""
    redirect_uri_accepted: bool | None = None


class MailboxSyncOut(APIModel):
    status: str
    provider: str
    is_mock: bool
    imported: int = 0
    detail: str = ""


class ScoreFactorOut(APIModel):
    key: str
    label: str
    points: int
    max: int


class JourneyScoreOut(APIModel):
    total: int
    factors: list[ScoreFactorOut] = Field(default_factory=list)
    reasons: list[str] = Field(default_factory=list)
    version: str
    confidence: int
    created_at: datetime | None = None


class JourneyLeadOut(APIModel):
    id: str
    name: str
    email: str
    company_name: str = ""
    title: str = ""
    source: str = ""
    status: str = ""
    consent_email: bool = False
    opt_out: bool = False
    discovery_provider: str = ""
    account_id: str = ""
    created_at: datetime | None = None


class JourneyStateOut(APIModel):
    state: str
    last_action: str = ""
    next_action: str = ""
    blocked_reason: str = ""
    paused: bool = False
    updated_at: datetime | None = None


class JourneyMessageOut(APIModel):
    id: str
    direction: str
    from_addr: str
    to_addrs: str
    subject: str
    body_text: str
    provider: str
    provider_message_id: str
    provider_thread_id: str = ""
    status: str
    sent_at: datetime | None = None
    received_at: datetime | None = None
    approval_id: str = ""
    last_error: str = ""
    classification: str = ""
    intelligence: dict = Field(default_factory=dict)
    created_at: datetime | None = None


class JourneyActionOut(APIModel):
    action_type: str
    provider: str
    provider_mode: str = ""
    status: str
    external_id: str = ""
    last_error: str = ""
    created_at: datetime | None = None


class JourneyMeetingOut(APIModel):
    id: str
    title: str
    status: str
    provider: str
    is_mock: bool
    start_at: datetime | None = None
    blocker: str = ""


class JourneyRecommendationOut(APIModel):
    kind: str
    title: str
    body: str = ""
    status: str = ""
    created_at: datetime | None = None


class LeadJourneyOut(APIModel):
    lead: JourneyLeadOut
    score: JourneyScoreOut | None = None
    state: JourneyStateOut | None = None
    approvals: list[ApprovalOut] = Field(default_factory=list)
    messages: list[JourneyMessageOut] = Field(default_factory=list)
    actions: list[JourneyActionOut] = Field(default_factory=list)
    meetings: list[JourneyMeetingOut] = Field(default_factory=list)
    recommendations: list[JourneyRecommendationOut] = Field(default_factory=list)


class CommercialQuoteOut(APIModel):
    id: str
    status: str
    offer_label: str = ""
    currency: str = ""
    subtotal: str
    discount_pct: int = 0
    tax_pct: int = 0
    total: str
    accepted_at: datetime | None = None
    fixture: bool = False


class CommercialAcceptanceOut(APIModel):
    source: str
    relationship: str = ""
    evidence: str = ""
    review_state: str = ""
    accepted_at: datetime | None = None
    fixture: bool = False


class CommercialOpportunityOut(APIModel):
    id: str
    name: str
    stage: str
    amount: str


class CommercialPurchaseOut(APIModel):
    id: str
    status: str
    currency: str = ""
    amount: str
    evidence_note: str = ""
    decided_at: datetime | None = None


class CommercialCustomerOut(APIModel):
    id: str
    status: str


class CommercialOnboardingOut(APIModel):
    id: str
    status: str
    objective: str = ""
    next_action: str = ""
    blocker: str = ""
    milestones: dict[str, int] = Field(default_factory=dict)


class CommercialRecordOut(APIModel):
    quote: CommercialQuoteOut | None = None
    acceptance: CommercialAcceptanceOut | None = None
    opportunity: CommercialOpportunityOut | None = None
    purchase: CommercialPurchaseOut
    customer: CommercialCustomerOut | None = None
    onboarding: CommercialOnboardingOut | None = None
    payment: str
