"""Create the staging records a Quick Tunnel check can fetch.

The actor has no role and the password is discarded, so this does not create a
dashboard operator. Autopilot is held off. Nothing is sent to a provider.
"""

from __future__ import annotations

import json
import re
import secrets
import subprocess
import sys
from io import BytesIO

from PIL import Image
from sqlalchemy import select

from app.core.config import get_settings
from app.core.security import decrypt_credential, hash_password
from app.db import session as db_session
from app.db.tenant_context import set_tenant_context
from app.models.autonomy import AutopilotSettings
from app.models.growth import GrowthTrackingLink
from app.models.identity import FeatureFlag, Tenant, User
from app.models.social import SocialImage
from app.services.public_forms import ensure_interest_form, hash_form_token
from app.services.social_media import store_social_image, store_social_video

SLUG = "staging-quick-049c"
ACTOR_EMAIL = "tunnel-check@staging.invalid"
_ORIGIN = re.compile(r"^https://[a-z0-9-]+\.trycloudflare\.com$")


def _origin(value: str, label: str) -> str:
    origin = (value or "").strip().rstrip("/")
    if not _ORIGIN.fullmatch(origin):
        raise SystemExit(f"{label} is not a Cloudflare quick tunnel origin")
    return origin


def _jpeg() -> bytes:
    buffer = BytesIO()
    Image.new("RGB", (8, 8), (32, 64, 96)).save(buffer, format="JPEG", quality=85)
    return buffer.getvalue()


def _mp4() -> tuple[bytes, str]:
    target = "/tmp/staging-quick-check.mp4"
    completed = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            "color=c=black:s=64x64:d=1:r=25",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            "-an",
            target,
        ],
        check=False,
        capture_output=True,
    )
    if completed.returncode == 0:
        with open(target, "rb") as handle:
            return handle.read(), "ffmpeg"
    return _minimal_mp4(), "minimal"


def _box(tag: bytes, payload: bytes) -> bytes:
    return (8 + len(payload)).to_bytes(4, "big") + tag + payload


def _minimal_mp4() -> bytes:
    ftyp = _box(b"ftyp", b"isom\x00\x00\x00\x00isomiso2mp41")
    return ftyp + _box(b"mdat", b"\x00\x00")


def _token_from_url(url: str) -> str:
    return url.rstrip("/").rsplit("/", 1)[-1]


def _stored_token(row: SocialImage) -> str:
    if not row.token_encrypted:
        return ""
    try:
        return decrypt_credential(row.token_encrypted)
    except ValueError:
        return ""


def _hold_autopilot(db, tenant_id, actor_id) -> None:
    row = db.scalar(select(AutopilotSettings).where(AutopilotSettings.tenant_id == tenant_id, AutopilotSettings.deleted_at.is_(None)))
    if row is None:
        row = AutopilotSettings(tenant_id=tenant_id, created_by=actor_id)
        db.add(row)
    row.enabled = False
    row.emergency_stop = True
    row.email_channel_paused = True
    row.ads_channel_paused = True
    row.voice_channel_paused = True
    row.discovery_channel_paused = True
    row.discovery_enabled = False
    row.sequence_enrollment_enabled = False
    row.outreach_preparation_enabled = False
    flag = db.scalar(select(FeatureFlag).where(FeatureFlag.tenant_id == tenant_id, FeatureFlag.key == "ENABLE_AUTOPILOT"))
    if flag is None:
        db.add(FeatureFlag(tenant_id=tenant_id, key="ENABLE_AUTOPILOT", enabled=False, description="Held off for the quick tunnel check"))
    else:
        flag.enabled = False


def main() -> int:
    settings = get_settings()
    web = _origin(settings.web_app_origin, "WEB_APP_ORIGIN")
    _origin(settings.public_api_base_url, "PUBLIC_API_BASE_URL")
    db_session.get_engine()
    if db_session.SessionLocal is None:
        raise SystemExit("database session is not configured")
    db = db_session.SessionLocal()
    try:
        tenant = db.scalar(select(Tenant).where(Tenant.slug == SLUG))
        if tenant is None:
            tenant = Tenant(name="Staging quick tunnel checks", slug=SLUG, is_active=True, operating_mode="DEMO")
            db.add(tenant)
            db.flush()
        set_tenant_context(db, tenant.id)
        actor = db.scalar(select(User).where(User.tenant_id == tenant.id, User.email == ACTOR_EMAIL))
        if actor is None:
            password = secrets.token_urlsafe(32)
            actor = User(
                tenant_id=tenant.id,
                email=ACTOR_EMAIL,
                name="Staging tunnel check",
                password_hash=hash_password(password),
                is_active=True,
                is_super_admin=False,
            )
            del password
            db.add(actor)
            db.flush()
        _hold_autopilot(db, tenant.id, actor.id)
        form_token = ensure_interest_form(db, tenant_id=tenant.id, actor_id=actor.id)
        images = list(
            db.scalars(select(SocialImage).where(SocialImage.tenant_id == tenant.id, SocialImage.deleted_at.is_(None)))
        )
        jpeg_token = next((_stored_token(row) for row in images if row.content_type == "image/jpeg" and _stored_token(row)), "")
        mp4_token = next((_stored_token(row) for row in images if row.content_type == "video/mp4" and _stored_token(row)), "")
        mp4_source = "existing" if mp4_token else ""
        if not jpeg_token:
            jpeg_token = _token_from_url(store_social_image(db, tenant_id=tenant.id, actor_id=actor.id, data=_jpeg()))
        if not mp4_token:
            payload, mp4_source = _mp4()
            mp4_token = _token_from_url(store_social_video(db, tenant_id=tenant.id, actor_id=actor.id, data=payload))
        destination = f"{web}/capture/{form_token}"
        link = db.scalar(
            select(GrowthTrackingLink).where(
                GrowthTrackingLink.tenant_id == tenant.id,
                GrowthTrackingLink.deleted_at.is_(None),
                GrowthTrackingLink.status == "active",
            )
        )
        if link is None:
            raw = secrets.token_urlsafe(12)
            link = GrowthTrackingLink(
                tenant_id=tenant.id,
                created_by=actor.id,
                token=raw,
                token_hash=hash_form_token(raw),
                destination_url=destination,
                utm_source="staging",
                utm_medium="quick_tunnel",
                utm_campaign="staging-quick-049c",
                status="active",
            )
            db.add(link)
        elif not link.destination_url.startswith(web):
            link.destination_url = destination
        db.commit()
        print(
            "AGRAYIAN_TUNNEL_CHECKS "
            + json.dumps(
                {
                    "tenant_slug": tenant.slug,
                    "form_token": form_token,
                    "jpeg_token": jpeg_token,
                    "mp4_token": mp4_token,
                    "mp4_source": mp4_source or "existing",
                    "tracking_token": link.token,
                    "operator": False,
                    "password_retained": False,
                    "autopilot_enabled": False,
                }
            ),
            flush=True,
        )
    except Exception as exc:
        db.rollback()
        print(f"{type(exc).__name__}: {exc}", file=sys.stderr)
        return 1
    finally:
        db.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
