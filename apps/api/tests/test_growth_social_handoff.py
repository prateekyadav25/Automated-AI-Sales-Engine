"""Growth creative → older Social Posts handoff helpers."""

from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.services.growth.handoff_social import pick_image_url, post_via_social


def _asset(role: str, url: str, mime: str = "image/jpeg") -> SimpleNamespace:
    return SimpleNamespace(role=role, public_url=url, mime=mime, position=0)


def test_pick_image_url_prefers_cover_for_reel():
    url, role = pick_image_url(
        [_asset("image", "http://localhost/a.jpg"), _asset("cover", "http://localhost/cover.jpg")],
        format_name="reel",
    )
    assert url.endswith("cover.jpg")
    assert role == "reel_cover"


def test_pick_image_url_uses_first_carousel_slide():
    url, role = pick_image_url(
        [_asset("slide", "http://localhost/1.jpg"), _asset("slide", "http://localhost/2.jpg")],
        format_name="carousel",
    )
    assert url.endswith("1.jpg")
    assert role == "carousel_first_slide"


def test_pick_image_url_skips_video_for_image_format():
    url, role = pick_image_url(
        [_asset("image", "http://localhost/clip.mp4", mime="video/mp4"), _asset("image", "http://localhost/still.jpg")],
        format_name="image",
    )
    assert url.endswith("still.jpg")
    assert role == "image"


def test_post_via_social_requires_confirmation():
    with pytest.raises(HTTPException) as raised:
        post_via_social(
            MagicMock(),
            tenant_id=uuid4(),
            actor_id=uuid4(),
            creative_id=uuid4(),
            channels=["facebook"],
            confirm_live=False,
        )
    assert raised.value.status_code == 422
    assert "Confirm" in str(raised.value.detail)
