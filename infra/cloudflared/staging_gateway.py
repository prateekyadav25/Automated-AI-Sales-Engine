"""Localhost gateways for staging Quick Tunnels.

The public tunnels forward every path to one local port. These gateways are
that port. The media gateway allows only public media and tracking. The
website gateway allows only the capture page, its Next.js assets, and the
public form endpoints. Everything else, including the dashboard and the admin
API, is a 404. Neither gateway listens outside 127.0.0.1.
"""

from __future__ import annotations

import argparse
import atexit
import json
import os
import re
import sys
from dataclasses import dataclass
from datetime import UTC, datetime
from http.client import HTTPConnection, HTTPException as ClientHTTPException
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

_TOKEN = r"[A-Za-z0-9_-]{8,128}"
_PAGE = r"[A-Za-z0-9_-]{1,200}"
_MEDIA = re.compile(rf"^/api/v1/public/media/{_TOKEN}$")
_TRACK = re.compile(rf"^/api/v1/public/r/{_TOKEN}$")
_FORM = re.compile(rf"^/api/v1/public/forms/{_TOKEN}$")
_FORM_META = re.compile(rf"^/api/v1/public/forms/{_TOKEN}/meta$")
_FORM_POST = re.compile(rf"^/api/v1/public/forms/{_TOKEN}/capture$")
_CAPTURE = re.compile(rf"^/capture/{_PAGE}/?$")
_STATIC_SEG = re.compile(r"^[A-Za-z0-9._~+\-\[\]]+$")
_PUBLIC_FILES = {"/icon.svg", "/favicon.ico"}
_PUBLIC_ORIGIN = re.compile(r"^https://[a-z0-9-]+\.trycloudflare\.com$")
_LOCAL_ORIGINS = (
    "http://127.0.0.1:8012",
    "http://localhost:8012",
    "http://127.0.0.1:3010",
    "http://localhost:3010",
)
# Listen ports must not steal the demonstration, staging, or data-plane ports.
_LISTEN_BLOCKED = {3000, 3010, 5435, 5436, 6380, 6381, 8000, 8002, 8012, 9002, 9003}
# Upstreams may be the staging web and API. They may not be the demonstration or a database.
_UPSTREAM_BLOCKED = {3000, 5435, 5436, 6380, 6381, 8000, 8002, 9002, 9003}
_REQUEST_HEADERS = {
    "accept",
    "accept-language",
    "content-type",
    "if-modified-since",
    "if-none-match",
    "range",
    "referer",
    "user-agent",
}
_RESPONSE_HEADERS = {
    "accept-ranges",
    "cache-control",
    "content-range",
    "content-type",
    "etag",
    "last-modified",
    "location",
}
_MAX_TARGET = 2048
_MAX_POST = 65_536
_MAX_UPSTREAM = 26 * 1024 * 1024


@dataclass(frozen=True)
class Route:
    action: str
    upstream: str
    kind: str


@dataclass
class GatewayConfig:
    mode: str
    web_upstream: str
    api_upstream: str
    origins_file: str
    log_file: str


def normalize_target(target: str) -> tuple[str, str] | None:
    """Return the decoded path and query, or None when the target is unsafe."""
    if not target or len(target) > _MAX_TARGET:
        return None
    if target.startswith(("http://", "https://", "//")):
        return None
    if any(char in target for char in ("\r", "\n", "\x00", "\\")):
        return None
    parsed = urlsplit(target)
    decoded = parsed.path or "/"
    for _ in range(3):
        nxt = unquote(decoded)
        if nxt == decoded:
            break
        decoded = nxt
    if any(char in decoded for char in ("\r", "\n", "\x00", "\\")):
        return None
    segments = decoded.split("/")
    if any(segment in {".", ".."} for segment in segments):
        return None
    path = "/" + "/".join(segment for segment in segments if segment)
    if decoded.endswith("/") and path != "/":
        path += "/"
    query = parsed.query
    if any(char in query for char in ("\r", "\n", "\x00", "\\")):
        return None
    return path, query


def _static_path(path: str) -> bool:
    if not path.startswith("/_next/static/"):
        return False
    segments = [segment for segment in path.split("/") if segment]
    if len(segments) < 3 or segments[0] != "_next" or segments[1] != "static":
        return False
    return all(_STATIC_SEG.fullmatch(segment) for segment in segments)


def route_request(mode: str, method: str, target: str) -> Route:
    """Decide whether a request may be proxied. Unknown traffic is denied."""
    if mode not in {"web", "media"}:
        return Route("deny", "", "denied")
    normalized = normalize_target(target)
    if normalized is None:
        return Route("deny", "", "denied")
    path, _query = normalized
    verb = method.upper()
    if mode == "media":
        if verb in {"GET", "HEAD"} and _MEDIA.fullmatch(path):
            return Route("proxy", "api", "media")
        if verb in {"GET", "HEAD"} and _TRACK.fullmatch(path):
            return Route("proxy", "api", "tracking")
        return Route("deny", "", "denied")
    if verb in {"GET", "HEAD"} and (_CAPTURE.fullmatch(path) or path == "/capture"):
        return Route("proxy", "web", "capture-page")
    if verb in {"GET", "HEAD"} and _static_path(path):
        return Route("proxy", "web", "asset")
    if verb in {"GET", "HEAD"} and path in _PUBLIC_FILES:
        return Route("proxy", "web", "asset")
    if verb in {"GET", "HEAD"} and (_FORM.fullmatch(path) or _FORM_META.fullmatch(path)):
        return Route("proxy", "api", "form-read")
    if verb == "POST" and _FORM_POST.fullmatch(path):
        return Route("proxy", "api", "form-post")
    return Route("deny", "", "denied")


def load_web_origin(path: str) -> str:
    """Read the captured website origin. Anything else is ignored."""
    if not path or not os.path.isfile(path):
        return ""
    try:
        payload = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError, UnicodeError):
        return ""
    if not isinstance(payload, dict):
        return ""
    origin = str(payload.get("web_origin") or "").strip().rstrip("/")
    if not _PUBLIC_ORIGIN.fullmatch(origin):
        return ""
    return origin


def rewrite_html(body: bytes, origin: str) -> bytes:
    if not origin:
        return body
    text = body.decode("utf-8", errors="replace")
    for local in _LOCAL_ORIGINS:
        text = text.replace(local, origin)
    return text.encode("utf-8")


def rewrite_location(location: str, origin: str) -> str:
    if not origin:
        return location
    for local in _LOCAL_ORIGINS:
        if location.startswith(local):
            return origin + location[len(local) :]
    return location


def assert_loopback_http(url: str) -> tuple[str, int]:
    parsed = urlsplit(url.strip())
    if parsed.scheme != "http" or parsed.hostname != "127.0.0.1" or parsed.port is None:
        raise ValueError(f"upstream must be http://127.0.0.1:<port>, got {url!r}")
    if parsed.port in _UPSTREAM_BLOCKED:
        raise ValueError(f"upstream port {parsed.port} is not a staging web or API port")
    return "127.0.0.1", parsed.port


def _log(path: str, message: str) -> None:
    if not path:
        return
    line = f"{datetime.now(UTC).isoformat()} {message}\n"
    try:
        with open(path, "a", encoding="utf-8") as handle:
            handle.write(line)
    except OSError:
        return


class GatewayServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, address: tuple[str, int], config: GatewayConfig) -> None:
        self.config = config
        super().__init__(address, GatewayHandler)


class GatewayHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server: GatewayServer

    def setup(self) -> None:
        super().setup()
        self.connection.settimeout(45)

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        code = args[1] if len(args) > 1 else "-"
        _log(self.server.config.log_file, f"status {code}")

    def do_GET(self) -> None:
        self._dispatch()

    def do_HEAD(self) -> None:
        self._dispatch()

    def do_POST(self) -> None:
        self._dispatch()

    def do_PUT(self) -> None:
        self._deny()

    def do_PATCH(self) -> None:
        self._deny()

    def do_DELETE(self) -> None:
        self._deny()

    def do_OPTIONS(self) -> None:
        self._deny()

    def do_TRACE(self) -> None:
        self._deny()

    def _deny(self) -> None:
        self._send(404, b"Not found\n", "text/plain; charset=utf-8", ())

    def _send(
        self,
        status: int,
        body: bytes,
        content_type: str,
        extra: tuple[tuple[str, str], ...] = (),
        *,
        cache_control: str | None = "no-store",
    ) -> None:
        if self.command == "HEAD":
            body = b""
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        if cache_control:
            self.send_header("Cache-Control", cache_control)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Connection", "close")
        for name, value in extra:
            self.send_header(name, value)
        self.end_headers()
        if body:
            self.wfile.write(body)
        self.close_connection = True

    def _dispatch(self) -> None:
        config = self.server.config
        decision = route_request(config.mode, self.command, self.path)
        if decision.action != "proxy":
            _log(config.log_file, f"deny {self.command}")
            self._deny()
            return
        normalized = normalize_target(self.path)
        if normalized is None:
            self._deny()
            return
        path, query = normalized
        upstream = config.api_upstream if decision.upstream == "api" else config.web_upstream
        try:
            host, port = assert_loopback_http(upstream)
        except ValueError:
            _log(config.log_file, "bad-upstream")
            self._send(502, b"Bad gateway\n", "text/plain; charset=utf-8")
            return
        body = b""
        if self.command == "POST":
            raw_length = self.headers.get("Content-Length")
            if raw_length is None or not raw_length.isdigit():
                self._send(411, b"Length required\n", "text/plain; charset=utf-8")
                return
            length = int(raw_length)
            if length > _MAX_POST:
                self._send(413, b"Payload too large\n", "text/plain; charset=utf-8")
                return
            body = self.rfile.read(length) if length else b""
        quoted = quote(path, safe="/")
        target = quoted if not query else f"{quoted}?{query}"
        headers = {"Host": f"{host}:{port}", "Accept-Encoding": "identity", "Connection": "close"}
        for name in _REQUEST_HEADERS:
            value = self.headers.get(name)
            if value:
                headers[name] = value
        if body:
            headers["Content-Length"] = str(len(body))
        conn = HTTPConnection(host, port, timeout=45)
        try:
            conn.request(self.command, target, body=body if self.command == "POST" else None, headers=headers)
            resp = conn.getresponse()
            payload = _read_limited(resp)
        except (OSError, ClientHTTPException, TimeoutError):
            _log(config.log_file, f"upstream-error {decision.kind}")
            self._send(502, b"Bad gateway\n", "text/plain; charset=utf-8")
            return
        finally:
            conn.close()
        if payload is None:
            self._send(502, b"Response too large\n", "text/plain; charset=utf-8")
            return
        content_type = resp.getheader("Content-Type") or "application/octet-stream"
        origin = load_web_origin(config.origins_file)
        if content_type.lower().startswith("text/html"):
            payload = rewrite_html(payload, origin)
        forwarded: list[tuple[str, str]] = []
        for name in _RESPONSE_HEADERS:
            value = resp.getheader(name)
            if not value or name == "content-type":
                continue
            if name == "location":
                value = rewrite_location(value, origin)
            forwarded.append((name, value))
        _log(config.log_file, f"proxy {decision.kind} {resp.status}")
        has_cache = any(name.lower() == "cache-control" for name, _value in forwarded)
        self._send(
            resp.status,
            payload,
            content_type,
            tuple(forwarded),
            cache_control=None if has_cache else "no-store",
        )


def _read_limited(resp) -> bytes | None:
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = resp.read(65_536)
        if not chunk:
            break
        total += len(chunk)
        if total > _MAX_UPSTREAM:
            return None
        chunks.append(chunk)
    return b"".join(chunks)


def _parse_listen(value: str) -> tuple[str, int]:
    host, separator, port_text = value.rpartition(":")
    if separator != ":" or host != "127.0.0.1" or not port_text.isdigit():
        raise ValueError("listen address must be 127.0.0.1:<port>")
    port = int(port_text)
    if port < 1 or port > 65535 or port in _LISTEN_BLOCKED:
        raise ValueError(f"listen port {port} is not available for a gateway")
    return host, port


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Staging Quick Tunnel localhost gateway")
    parser.add_argument("--mode", required=True, choices=("web", "media"))
    parser.add_argument("--listen", required=True)
    parser.add_argument("--api-upstream", required=True)
    parser.add_argument("--web-upstream", default="")
    parser.add_argument("--origins-file", default="")
    parser.add_argument("--log-file", default="")
    parser.add_argument("--pid-file", default="")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        address = _parse_listen(args.listen)
        assert_loopback_http(args.api_upstream)
        if args.mode == "web":
            if not args.web_upstream:
                raise ValueError("web mode requires --web-upstream")
            assert_loopback_http(args.web_upstream)
        elif args.web_upstream:
            raise ValueError("media mode does not use a website upstream")
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    config = GatewayConfig(
        mode=args.mode,
        web_upstream=args.web_upstream,
        api_upstream=args.api_upstream,
        origins_file=args.origins_file,
        log_file=args.log_file,
    )
    if args.pid_file:
        Path(args.pid_file).write_text(str(os.getpid()), encoding="utf-8")
        atexit.register(lambda: Path(args.pid_file).unlink(missing_ok=True))
    server = GatewayServer(address, config)
    _log(config.log_file, f"listening {args.mode} {address[0]}:{address[1]}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        return 0
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
