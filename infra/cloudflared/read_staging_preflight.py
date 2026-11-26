"""Print staging preflight and mode flags. Values of secrets are not included."""

from __future__ import annotations

import json

from app.core.config import get_settings
from app.services.growth.acceptance import deployment_preflight


def main() -> int:
    settings = get_settings()
    print(
        json.dumps(
            {
                "preflight": deployment_preflight(),
                "flags": {
                    "publish": settings.social_growth_publish_mode,
                    "insights": settings.social_growth_insights_mode,
                    "ga4": settings.ga4_mode,
                    "ads": settings.meta_ads_mode,
                    "email": settings.email_provider,
                    "token_key": bool((settings.token_encryption_key or "").strip()),
                    "meta_id": bool((settings.meta_app_id or "").strip()),
                    "meta_secret": bool((settings.meta_app_secret or "").strip()),
                    "page": bool((settings.meta_page_id or "").strip()),
                    "instagram": bool((settings.instagram_business_account_id or "").strip()),
                },
            }
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
