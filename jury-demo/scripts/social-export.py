"""Export the social demo creatives from the disposable copy (API 8032) and verify them.

Downloads each asset through its public media URL, checks it with Pillow or
ffprobe, and writes jury-demo/social-media-assets/ plus a JSON manifest.

    apps/api/.venv/Scripts/python.exe jury-demo/scripts/social-export.py <creative-id>=<name> ...
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
from io import BytesIO
from pathlib import Path

import httpx
from PIL import Image

API = os.environ.get("SOCIAL_API", "http://localhost:8032").rstrip("/")
EMAIL = os.environ.get("JURY_EMAIL", "admin@northstar.demo")
PASSWORD = os.environ.get("JURY_PASSWORD", "Agrarian!Demo1")
OUT = Path(__file__).resolve().parent.parent / "social-media-assets"


def ffprobe(path: Path) -> dict:
    binary = shutil.which("ffprobe")
    if not binary:
        return {"error": "ffprobe is not on PATH"}
    completed = subprocess.run(  # noqa: S603 - fixed argument list
        [binary, "-v", "error", "-show_entries", "format=duration,size,format_name:stream=codec_type,codec_name,profile,width,height,pix_fmt,r_frame_rate,sample_rate,channels", "-of", "json", str(path)],
        capture_output=True,
        check=False,
    )
    return json.loads(completed.stdout or "{}")


def main() -> None:
    if API != "http://localhost:8032":
        sys.exit(f"STOP: {API} is not the disposable social copy.")
    targets = dict(arg.split("=", 1) for arg in sys.argv[1:])
    http = httpx.Client(base_url=API, timeout=60)
    token = http.post("/api/v1/auth/login", json={"email": EMAIL, "password": PASSWORD}).json()["data"]["access_token"]
    http.headers["Authorization"] = f"Bearer {token}"
    OUT.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, dict] = {}
    for creative_id, name in targets.items():
        creative = http.get(f"/api/v1/social-growth/creatives/{creative_id}").json()["data"]
        files = []
        assets = sorted(creative["assets"], key=lambda row: (row["role"], row["position"]))
        slides = [row for row in assets if row["role"] == "slide"]
        for asset in assets:
            if asset["role"] == "slide":
                filename = f"{name}-{asset['position'] + 1:02d}.jpg" if len(slides) > 1 else f"{name}.jpg"
            elif asset["role"] == "reel":
                filename = f"{name}.mp4"
            elif asset["role"] == "cover":
                filename = f"{name}-cover.jpg"
            else:
                filename = f"{name}.jpg"
            data = httpx.get(asset["preview_url"], timeout=60).content
            path = OUT / filename
            path.write_bytes(data)
            entry = {
                "file": filename,
                "role": asset["role"],
                "position": asset["position"],
                "bytes": len(data),
                "sha256": hashlib.sha256(data).hexdigest(),
                "asset_id": asset["id"],
                "provenance": asset["provenance"],
                "template": asset["template"],
                "quality_state": asset["quality_state"],
            }
            if asset["mime"].startswith("image/"):
                image = Image.open(BytesIO(data))
                entry.update({"format": image.format, "mode": image.mode, "size": list(image.size)})
            else:
                entry["ffprobe"] = ffprobe(path)
            files.append(entry)
            print(f"{filename}: {entry.get('format', 'video')} {entry.get('size', '')} {len(data)} bytes, quality {asset['quality_state']}")
        manifest[name] = {
            "creative_id": creative_id,
            "platform": (creative.get("account") or {}).get("platform"),
            "account": (creative.get("account") or {}).get("name"),
            "account_provenance": (creative.get("account") or {}).get("provenance"),
            "format": creative["format"],
            "version": creative["version"],
            "status": creative["status"],
            "quality_state": creative["quality_state"],
            "generation": creative["generation"],
            "model_id": creative.get("model_id", ""),
            "title": creative["title"],
            "caption": creative["caption"],
            "hashtags": creative["hashtags"],
            "alt_text": creative["alt_text"],
            "call_to_action": creative.get("call_to_action", ""),
            "link_url": creative.get("link_url", ""),
            "review_reasons": creative["review_reasons"],
            "planned_for": creative.get("planned_for"),
            "caption_checks": (creative.get("quality") or {}).get("caption"),
            "asset_checks": [{"role": row["role"], "position": row["position"], "checks": (row.get("quality") or {}).get("checks")} for row in assets],
            "files": files,
        }
    existing = {}
    manifest_path = OUT / "manifest.json"
    if manifest_path.exists():
        existing = json.loads(manifest_path.read_text(encoding="utf-8"))
    existing.update(manifest)
    manifest_path.write_text(json.dumps(existing, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"manifest: {manifest_path}")


if __name__ == "__main__":
    main()
