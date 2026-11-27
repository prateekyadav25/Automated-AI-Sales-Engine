"""Hand approved Social Growth creatives to the older organic Social Posts path.

Growth stays on SOCIAL_GROWTH_PUBLISH_MODE=disabled. Live Meta/LinkedIn posts use
META_POSTING_MODE / LINKEDIN_POSTING_MODE through publish_post().
"""

from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.ai import AIRecommendation
from app.models.growth import GrowthAsset, GrowthCreative
from app.providers.social import provider_can_fetch
from app.services.audit import write_audit
from app.services.growth.assets import creative_assets
from app.services.growth.creative import creative_view, owned_creative
from app.services.growth.publisher import final_caption
from app.services.social import publish_post

HANDOFF_KIND = "social_handoff"
HANDOFF_CHANNELS = ("facebook", "instagram", "linkedin")


def _handoff_rows(db: Session, tenant_id: UUID, creative_id: UUID) -> list[AIRecommendation]:
    return list(
        db.scalars(
            select(AIRecommendation)
            .where(
                AIRecommendation.tenant_id == tenant_id,
                AIRecommendation.deleted_at.is_(None),
                AIRecommendation.entity_type == "growth_creative",
                AIRecommendation.entity_id == str(creative_id),
                AIRecommendation.kind == HANDOFF_KIND,
            )
            .order_by(AIRecommendation.created_at.desc())
        ).all()
    )


def handoff_history(db: Session, tenant_id: UUID, creative_id: UUID) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for row in _handoff_rows(db, tenant_id, creative_id):
        try:
            payload = json.loads(row.body or "{}")
        except json.JSONDecodeError:
            payload = {}
        if not isinstance(payload, dict):
            payload = {}
        posts = payload.get("posts") if isinstance(payload.get("posts"), list) else []
        rows.append(
            {
                "id": str(row.id),
                "title": row.title,
                "status": row.status,
                "created_at": row.created_at.isoformat() if row.created_at else "",
                "posts": posts,
                "skipped": payload.get("skipped") if isinstance(payload.get("skipped"), list) else [],
                "note": str(payload.get("note") or ""),
            }
        )
    return rows


def pick_image_url(assets: list[GrowthAsset], *, format_name: str) -> tuple[str, str]:
    """Return (public_url, how_chosen). Reel/carousel use cover or first slide."""
    by_role: dict[str, list[GrowthAsset]] = {}
    for asset in assets:
        by_role.setdefault(asset.role, []).append(asset)

    if format_name == "reel":
        for role in ("cover", "image", "slide"):
            for asset in by_role.get(role, []):
                if asset.public_url.strip():
                    return asset.public_url.strip(), f"reel_{role}"
    if format_name == "carousel":
        slides = by_role.get("slide") or by_role.get("image") or []
        if slides and slides[0].public_url.strip():
            return slides[0].public_url.strip(), "carousel_first_slide"
    for role in ("image", "cover", "slide"):
        for asset in by_role.get(role, []):
            if asset.public_url.strip() and not (asset.mime or "").startswith("video/"):
                return asset.public_url.strip(), role
    for asset in assets:
        if asset.public_url.strip() and not (asset.mime or "").startswith("video/"):
            return asset.public_url.strip(), asset.role or "asset"
    return "", ""


def handoff_ready(db: Session, tenant_id: UUID, *, limit: int = 40) -> list[dict]:
    rows = db.scalars(
        select(GrowthCreative)
        .where(
            GrowthCreative.tenant_id == tenant_id,
            GrowthCreative.deleted_at.is_(None),
            GrowthCreative.status == "approved",
            GrowthCreative.quality_state == "passed",
        )
        .order_by(GrowthCreative.approved_at.desc().nullslast(), GrowthCreative.created_at.desc())
        .limit(limit)
    ).all()
    return [creative_view(db, tenant_id, row) for row in rows]


def post_via_social(
    db: Session,
    *,
    tenant_id: UUID,
    actor_id: UUID,
    creative_id: UUID,
    channels: list[str],
    confirm_live: bool,
    note: str = "",
) -> dict:
    if not confirm_live:
        raise HTTPException(
            status_code=422,
            detail="Confirm that you own these pages and accept a live Social Posts publish.",
        )
    creative = owned_creative(db, tenant_id, creative_id)
    if creative.status != "approved":
        raise HTTPException(status_code=409, detail=f"Creative version {creative.version} is {creative.status}. Approve it first.")
    if creative.quality_state != "passed":
        raise HTTPException(status_code=409, detail="Quality checks did not pass. This creative cannot be posted.")

    wanted: list[str] = []
    seen: set[str] = set()
    for raw in channels:
        channel = raw.strip().lower()
        if channel not in HANDOFF_CHANNELS:
            raise HTTPException(status_code=422, detail="Channels must be facebook, instagram, and/or linkedin.")
        if channel not in seen:
            seen.add(channel)
            wanted.append(channel)
    if not wanted:
        raise HTTPException(status_code=422, detail="Choose at least one channel.")

    assets = creative_assets(db, tenant_id, creative.id)
    image_url, image_role = pick_image_url(assets, format_name=creative.format)
    if not image_url:
        raise HTTPException(status_code=409, detail="No image asset is available to hand off. Produce an image, carousel, or Reel cover first.")

    body = final_caption(creative)
    if len(body.strip()) < 1:
        raise HTTPException(status_code=409, detail="The caption is empty.")

    skipped: list[dict[str, str]] = []
    runnable: list[str] = []
    for channel in wanted:
        if channel == "linkedin" and not provider_can_fetch(image_url):
            skipped.append(
                {
                    "channel": channel,
                    "reason": "LinkedIn needs a publicly fetchable image URL. This Growth media URL is local, so LinkedIn was skipped.",
                }
            )
            continue
        runnable.append(channel)
    if not runnable and skipped:
        raise HTTPException(status_code=409, detail=skipped[0]["reason"])

    posts: list[dict[str, Any]] = []
    for channel in runnable:
        row = publish_post(
            db,
            tenant_id=tenant_id,
            actor_id=actor_id,
            channel=channel,
            body=body,
            link_url=(creative.link_url or "").strip(),
            image_url=image_url,
            scope_target_id=str(creative.id),
        )
        posts.append(
            {
                "id": str(row.id),
                "channel": row.channel,
                "status": row.status,
                "provider": row.provider,
                "external_id": row.external_id,
                "permalink": row.permalink,
                "is_mock": bool(row.is_mock),
                "error": row.error or "",
            }
        )

    format_note = ""
    if creative.format == "reel":
        format_note = "Reel handoff posts the cover image on the organic Social Posts path (not a native Reel upload)."
    elif creative.format == "carousel":
        format_note = "Carousel handoff posts the first slide only on the organic Social Posts path."

    rec = AIRecommendation(
        tenant_id=tenant_id,
        created_by=actor_id,
        entity_type="growth_creative",
        entity_id=str(creative.id),
        kind=HANDOFF_KIND,
        title=f"Posted via Social · v{creative.version}",
        body=json.dumps(
            {
                "creative_id": str(creative.id),
                "version": creative.version,
                "format": creative.format,
                "image_url": image_url,
                "image_role": image_role,
                "format_note": format_note,
                "note": note.strip()[:1000],
                "posts": posts,
                "skipped": skipped,
            },
            default=str,
        ),
        status="done",
    )
    db.add(rec)
    db.flush()
    write_audit(
        db,
        tenant_id=tenant_id,
        actor_id=actor_id,
        action="growth.creative_post_via_social",
        entity_type="growth_creative",
        entity_id=str(creative.id),
        before={"status": creative.status},
        after={"posts": posts, "skipped": skipped, "image_role": image_role},
        actor_type="human",
    )
    return {
        "creative": creative_view(db, tenant_id, creative),
        "body": body,
        "image_url": image_url,
        "image_role": image_role,
        "format_note": format_note,
        "posts": posts,
        "skipped": skipped,
        "social_path": "/social",
        "handoff_id": str(rec.id),
    }
