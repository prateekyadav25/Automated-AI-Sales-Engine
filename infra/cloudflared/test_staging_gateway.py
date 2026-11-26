"""Path rules for the staging Quick Tunnel gateways."""

from __future__ import annotations

import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from staging_gateway import (
    load_web_origin,
    rewrite_html,
    rewrite_location,
    route_request,
    GatewayConfig,
    GatewayServer,
)


class RouteTests(unittest.TestCase):
    def test_media_allows_only_media_and_tracking_reads(self) -> None:
        token = "a" * 16
        self.assertEqual(route_request("media", "GET", f"/api/v1/public/media/{token}").kind, "media")
        self.assertEqual(route_request("media", "HEAD", f"/api/v1/public/r/{token}").kind, "tracking")
        self.assertEqual(route_request("media", "POST", f"/api/v1/public/media/{token}").action, "deny")
        self.assertEqual(route_request("media", "GET", "/health").action, "deny")
        self.assertEqual(route_request("media", "GET", "/docs").action, "deny")
        self.assertEqual(route_request("media", "GET", "/api/v1/auth/login").action, "deny")
        self.assertEqual(route_request("media", "GET", f"/api/v1/public/forms/{token}").action, "deny")

    def test_media_rejects_traversal(self) -> None:
        self.assertEqual(route_request("media", "GET", "/api/v1/public/media/abcdefgh/../../health").action, "deny")
        self.assertEqual(route_request("media", "GET", "/api/v1/public/media/%2e%2e/health").action, "deny")
        self.assertEqual(route_request("media", "GET", "http://127.0.0.1:8012/health").action, "deny")
        self.assertEqual(route_request("media", "GET", "/api/v1/public/media/short").action, "deny")

    def test_web_allows_capture_assets_and_form_posts_only(self) -> None:
        token = "b" * 20
        self.assertEqual(route_request("web", "GET", f"/capture/{token}").kind, "capture-page")
        self.assertEqual(
            route_request("web", "GET", "/_next/static/chunks/app/capture/%5Btoken%5D/page.js").kind,
            "asset",
        )
        self.assertEqual(route_request("web", "GET", "/icon.svg").kind, "asset")
        self.assertEqual(route_request("web", "GET", f"/api/v1/public/forms/{token}/meta").kind, "form-read")
        self.assertEqual(route_request("web", "POST", f"/api/v1/public/forms/{token}/capture").kind, "form-post")
        for blocked in (
            "/",
            "/login",
            "/growth",
            "/growth/acceptance",
            "/api/v1/auth/login",
            "/api/v1/auth/refresh",
            "/api/v1/admin/users",
            "/api/v1/social-growth/acceptance/preflight",
            "/health",
            "/docs",
            "/_next/image?url=http://example.test/a.png",
            f"/api/v1/public/media/{token}",
        ):
            self.assertEqual(route_request("web", "GET", blocked).action, "deny", blocked)
        self.assertEqual(route_request("web", "POST", f"/api/v1/public/forms/{token}/meta").action, "deny")

    def test_origin_rewrite_accepts_only_trycloudflare(self) -> None:
        html = b'window.__AGRAYIAN_API_URL="http://localhost:8012";'
        origin = "https://staging-web.trycloudflare.com"
        rewritten = rewrite_html(html, origin)
        self.assertIn(origin.encode(), rewritten)
        self.assertNotIn(b"localhost:8012", rewritten)
        self.assertEqual(
            rewrite_location("http://127.0.0.1:3010/capture/abc", origin),
            f"{origin}/capture/abc",
        )
        self.assertEqual(rewrite_location("https://client.example/form", origin), "https://client.example/form")
        with TemporaryDirectory() as directory:
            path = Path(directory) / "origins.json"
            path.write_text(json.dumps({"web_origin": "https://evil.example"}), encoding="utf-8")
            self.assertEqual(load_web_origin(str(path)), "")
            path.write_text(json.dumps({"web_origin": origin}), encoding="utf-8")
            self.assertEqual(load_web_origin(str(path)), origin)


class _Upstream(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return

    def _reply(self) -> None:
        body = f"{self.command} {self.path}".encode()
        if self.path.startswith("/capture"):
            body = b'<html>window.__AGRAYIAN_API_URL="http://localhost:8012";</html>'
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Set-Cookie", "session=secret")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self) -> None:
        self._reply()

    def do_HEAD(self) -> None:
        self._reply()

    def do_POST(self) -> None:
        length = int(self.headers.get("Content-Length") or "0")
        self.rfile.read(length)
        self._reply()


class ProxyTests(unittest.TestCase):
    def test_gateway_strips_cookies_and_blocks_dashboard(self) -> None:
        upstream = ThreadingHTTPServer(("127.0.0.1", 0), _Upstream)
        upstream_port = upstream.server_address[1]
        upstream_thread = threading.Thread(target=upstream.serve_forever, daemon=True)
        upstream_thread.start()
        with TemporaryDirectory() as directory:
            origins = Path(directory) / "origins.json"
            origins.write_text(
                json.dumps({"web_origin": "https://staging-web.trycloudflare.com"}),
                encoding="utf-8",
            )
            config = GatewayConfig(
                mode="web",
                web_upstream=f"http://127.0.0.1:{upstream_port}",
                api_upstream=f"http://127.0.0.1:{upstream_port}",
                origins_file=str(origins),
                log_file=str(Path(directory) / "gateway.log"),
            )
            gateway = GatewayServer(("127.0.0.1", 0), config)
            gateway_port = gateway.server_address[1]
            gateway_thread = threading.Thread(target=gateway.serve_forever, daemon=True)
            gateway_thread.start()
            try:
                try:
                    urlopen(f"http://127.0.0.1:{gateway_port}/login", timeout=5)
                    self.fail("dashboard route was proxied")
                except HTTPError as exc:
                    self.assertEqual(exc.code, 404)
                page = urlopen(f"http://127.0.0.1:{gateway_port}/capture/example", timeout=5)
                body = page.read()
                self.assertEqual(page.status, 200)
                self.assertIn(b"https://staging-web.trycloudflare.com", body)
                self.assertNotIn(b"localhost:8012", body)
                self.assertNotIn("Set-Cookie", page.headers)
                token = "c" * 12
                posted = urlopen(
                    Request(
                        f"http://127.0.0.1:{gateway_port}/api/v1/public/forms/{token}/capture",
                        data=b'{"email":"a@staging.invalid"}',
                        headers={"Content-Type": "application/json"},
                        method="POST",
                    ),
                    timeout=5,
                )
                self.assertEqual(posted.status, 200)
            finally:
                gateway.shutdown()
                gateway.server_close()
                upstream.shutdown()
                upstream.server_close()


if __name__ == "__main__":
    unittest.main()
