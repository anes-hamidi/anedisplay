from __future__ import annotations

import asyncio
import hmac
import ipaddress
import json
import logging
import math
import os
import re
import secrets
import tempfile
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from aiohttp import BodyPartReader, WSMsgType, web

from .bridge_client import BridgeClient
from .camera import CameraManager
from .config import (
    ANNONCE_ID_RE,
    DEFAULT_CONFIG_PATH,
    DEFAULT_ROOT,
    DisplayConfig,
    is_allowed_lan_ip,
    is_loopback_ip,
    list_lan_ipv4_candidates,
    save_config,
)
from .qr import render_qr_svg
from .state import PhoneFocusStateMachine

log = logging.getLogger("anedisplay.server")

WEB_DIR = DEFAULT_ROOT / "web"
COOKIE_NAME = "ad_display_session"
ADMIN_HEADER = "X-AneDisplay-Admin"
COOKIE_MAX_AGE = 365 * 24 * 3600
MAX_DISPLAY_CLIENTS = 6
MAX_CAMERA_CLIENTS = 2
MAX_ADMIN_CLIENTS = 10
MAX_UNEXPECTED_WS_MSGS = 5
AUTH_MAX_FAILS = 10
AUTH_LOCKOUT_SECONDS = 30.0
AUTH_GLOBAL_WINDOW_SECONDS = 60.0
AUTH_GLOBAL_MAX_FAILS = 60
WS_PING_MIN_INTERVAL_SECONDS = 1.0
PIN_MAX_FAILS = 5
PIN_BASE_LOCKOUT_SECONDS = 60.0
PIN_MAX_LOCKOUT_SECONDS = 900.0
PIN_GLOBAL_WINDOW_SECONDS = 300.0
PIN_GLOBAL_MAX_FAILS = 15
MAX_RATE_LIMIT_IPS = 256
MAX_ANNONCE_BYTES = 5 * 1024 * 1024
MAX_ANNONCE_VIDEO_BYTES = 25 * 1024 * 1024
MAX_ANNONCE_IMAGES = 20
MAX_MULTIPART_PARTS = 40
STREAM_CHUNK_BYTES = 64 * 1024
MAX_RTC_SDP_BYTES = 64 * 1024
MAX_RTC_CANDIDATE_BYTES = 4 * 1024
_SAFE_ERR_RE = re.compile(r"[^A-Za-z0-9_.\- ]+")

_MP4_VIDEO_BRANDS = frozenset({
    b"isom", b"iso2", b"iso3", b"iso4", b"iso5", b"iso6",
    b"avc1", b"mp41", b"mp42", b"M4V ", b"MSNV", b"dash",
    b"3gp4", b"3gp5", b"3gp6", b"3g2a",
})


def detect_media_content_type(data: bytes) -> tuple[str, str] | None:
    """Return (content_type, kind) where kind is 'image' or 'video'."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ("image/png", "image")
    if data.startswith(b"\xff\xd8\xff"):
        return ("image/jpeg", "image")
    if data.startswith((b"GIF87a", b"GIF89a")):
        return ("image/gif", "image")
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ("image/webp", "image")
    if len(data) >= 12 and data[4:8] == b"ftyp":
        brand = data[8:12]
        if brand == b"qt  ":
            return ("video/quicktime", "video")
        if brand in _MP4_VIDEO_BRANDS:
            return ("video/mp4", "video")
        return None
    if data.startswith(b"\x1a\x45\xdf\xa3"):
        head = data[:64].lower()
        if len(head) >= 32 and b"matroska" in head and b"webm" not in head:
            return None
        return ("video/webm", "video")
    return None


def _is_safe_path_in_dir(path: Path, base_dir: Path) -> bool:
    try:
        if path.is_symlink():
            return False
        return path.resolve().is_relative_to(base_dir.resolve())
    except OSError:
        return False


def _safe_float(value: Any, default: float = 0.0) -> float:
    if isinstance(value, bool):
        return default
    try:
        num = float(value)
    except (TypeError, ValueError):
        return default
    return num if math.isfinite(num) else default


def _sanitize_camera_error(raw: Any) -> str:
    text = str(raw or "camera_error").strip()
    cleaned = _SAFE_ERR_RE.sub("", text).strip()
    return cleaned[:64] or "camera_error"


def _sanitize_ice_candidate(raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    cand = raw.get("candidate")
    if not isinstance(cand, str) or len(cand) > MAX_RTC_CANDIDATE_BYTES:
        return None
    out: dict[str, Any] = {"candidate": cand}
    sdp_mid = raw.get("sdpMid")
    if isinstance(sdp_mid, str) and len(sdp_mid) <= 128:
        out["sdpMid"] = sdp_mid
    elif sdp_mid is None:
        out["sdpMid"] = None
    mline = raw.get("sdpMLineIndex")
    if isinstance(mline, int) and not isinstance(mline, bool) and 0 <= mline <= 32:
        out["sdpMLineIndex"] = mline
    elif mline is None:
        out["sdpMLineIndex"] = None
    ufrag = raw.get("usernameFragment")
    if isinstance(ufrag, str) and len(ufrag) <= 128:
        out["usernameFragment"] = ufrag
    return out


def _sanitize_rtc_sdp(raw: Any, expected_type: str) -> dict[str, str] | None:
    if not isinstance(raw, dict):
        return None
    sdp_type = raw.get("type")
    sdp = raw.get("sdp")
    if sdp_type != expected_type or not isinstance(sdp, str) or not sdp or len(sdp) > MAX_RTC_SDP_BYTES:
        return None
    return {"type": expected_type, "sdp": sdp}


def _parse_single_range(range_hdr: str | None, total: int) -> tuple[int, int] | str | None:
    """Parse an RFC 9110 single byte-range header."""
    if not range_hdr or not range_hdr.startswith("bytes="):
        return None
    spec = range_hdr[6:].split(",", 1)[0].strip()
    if "-" not in spec:
        return None
    if total <= 0:
        return "unsatisfiable"
    start_s, end_s = spec.split("-", 1)
    start_s = start_s.strip()
    end_s = end_s.strip()
    if not start_s and not end_s:
        return "unsatisfiable"
    try:
        if not start_s:
            if not end_s.isascii() or not end_s.isdigit():
                return "unsatisfiable"
            suffix = int(end_s)
            if suffix <= 0:
                return "unsatisfiable"
            start = max(0, total - suffix)
            end = total - 1
        else:
            if not start_s.isascii() or not start_s.isdigit():
                return "unsatisfiable"
            start = int(start_s)
            if start >= total:
                return "unsatisfiable"
            if not end_s:
                end = total - 1
            else:
                if not end_s.isascii() or not end_s.isdigit():
                    return "unsatisfiable"
                end = min(total - 1, int(end_s))
    except ValueError:
        return "unsatisfiable"
    if start > end:
        return "unsatisfiable"
    return (start, end)


_ORIGIN_RE = re.compile(
    r"^(https?)://(\[[^\[\]@/\\?#\s]+\]|[a-z0-9.-]+)(?::([0-9]{1,5}))?$",
    re.IGNORECASE,
)
_HOST_RE = re.compile(r"^[a-z0-9.-]+$")


def parse_host_header(value: str | None) -> tuple[str, int | None] | None:
    if not value:
        return None
    raw = value.strip().lower()
    if not raw or any(ch in raw for ch in "@/\\?# \t\r\n,"):
        return None
    if raw.startswith("["):
        end = raw.find("]")
        if end < 0:
            return None
        hostname = raw[1:end]
        rest = raw[end + 1:]
        if not hostname:
            return None
        try:
            addr = ipaddress.ip_address(hostname)
        except ValueError:
            return None
        if not isinstance(addr, ipaddress.IPv6Address):
            return None
        if rest:
            if not rest.startswith(":"):
                return None
            port_str = rest[1:]
            if not port_str.isascii() or not port_str.isdigit():
                return None
            port = int(port_str)
            if not 0 < port <= 65535:
                return None
        else:
            port = None
        return hostname, port
    if ":" in raw:
        if raw.count(":") != 1:
            return None
        hostname, port_str = raw.split(":", 1)
        if not port_str.isascii() or not port_str.isdigit():
            return None
        port = int(port_str)
        if not 0 < port <= 65535:
            return None
    else:
        hostname, port = raw, None
    if not hostname or not _HOST_RE.fullmatch(hostname):
        return None
    return hostname, port


def parse_origin(value: str | None) -> tuple[str, str, int] | None:
    if not value:
        return None
    match = _ORIGIN_RE.fullmatch(value.strip())
    if not match:
        return None
    scheme = match.group(1).lower()
    host_token = match.group(2).lower()
    if host_token.startswith("["):
        hostname = host_token[1:-1]
        try:
            addr = ipaddress.ip_address(hostname)
        except ValueError:
            return None
        if not isinstance(addr, ipaddress.IPv6Address):
            return None
    else:
        hostname = host_token
        if not _HOST_RE.fullmatch(hostname):
            return None
    port_str = match.group(3)
    if port_str is None:
        port = 443 if scheme == "https" else 80
    else:
        if port_str.startswith("0"):
            return None
        port = int(port_str)
        if not 0 < port <= 65535:
            return None
    return scheme, hostname, port


def is_loopback_host(hostname: str | None) -> bool:
    if not hostname:
        return False
    host = hostname.lower()
    return host == "localhost" or is_loopback_ip(host)


class AneDisplayApp:
    """Standalone server for live customer display, ads carousel, and motion camera."""

    def __init__(
        self,
        cfg: DisplayConfig,
        bridge: BridgeClient | None,
        lan_ip: str,
        port: int,
        scheme: str = "https",
        config_path: Path = DEFAULT_CONFIG_PATH,
        on_shutdown: Callable[[], None] | None = None,
    ) -> None:
        self.cfg = cfg
        self.config_path = config_path
        self._on_shutdown = on_shutdown
        self.annonces_dir = config_path.parent / "annonces"
        self._sync_annonces_from_disk()
        self.bridge = bridge
        self.lan_ip = lan_ip
        self.port = port
        self.scheme = scheme

        self.sm = PhoneFocusStateMachine(cfg)
        self.camera = CameraManager(cfg, config_path.parent / "recordings")
        self.display_clients: set[web.WebSocketResponse] = set()
        self.admin_clients: set[web.WebSocketResponse] = set()
        self.camera_clients: set[web.WebSocketResponse] = set()
        self._auth_failures: dict[str, list[float]] = {}
        self._auth_global_failures: list[float] = []
        self._pin_failures: dict[str, int] = {}
        self._pin_lockout_until: dict[str, float] = {}
        self._pin_global_failures: list[float] = []
        self._bg_tasks: list[asyncio.Task[None]] = []

        if self.bridge is not None:
            self.bridge.set_event_handler(self._handle_bridge_event)

        self.app = self._build_aiohttp_app()

    @property
    def display_url(self) -> str:
        host = f"[{self.lan_ip}]" if ":" in self.lan_ip and not self.lan_ip.startswith("[") else self.lan_ip
        return f"{self.scheme}://{host}:{self.port}/#t={self.cfg.display_token}"

    @property
    def admin_url(self) -> str:
        return f"{self.scheme}://127.0.0.1:{self.port}/admin"

    def _build_aiohttp_app(self) -> web.Application:
        app = web.Application(
            middlewares=[self._security_middleware],
            client_max_size=MAX_ANNONCE_VIDEO_BYTES + 2 * 1024 * 1024,
        )
        app.on_startup.append(self._on_startup)
        app.on_cleanup.append(self._on_cleanup)

        # Public / LAN strictly read-only customer display & camera upload routes
        app.router.add_get("/", self._handle_display_page)
        app.router.add_get("/api/health", self._handle_health)
        app.router.add_post("/api/display/auth", self._handle_display_auth)
        app.router.add_post("/api/display/unlock", self._handle_display_unlock)
        app.router.add_get("/ws/display", self._handle_display_ws)
        app.router.add_get("/ws/camera", self._handle_camera_ws)
        app.router.add_get("/annonce/image", self._handle_annonce_image_first)
        app.router.add_get("/annonce/image/{image_id}", self._handle_annonce_image_by_id)
        app.router.add_get("/manifest.json", self._handle_static_file("manifest.json", "application/manifest+json"))
        app.router.add_get("/icon.svg", self._handle_static_file("icon.svg", "image/svg+xml"))
        app.router.add_get("/apple-touch-icon.png", self._handle_static_file("icons/apple-touch-icon.png", "image/png"))
        app.router.add_get("/icons/icon-192.png", self._handle_static_file("icons/icon-192.png", "image/png"))
        app.router.add_get("/icons/icon-512.png", self._handle_static_file("icons/icon-512.png", "image/png"))
        app.router.add_get("/icons/icon-maskable-512.png", self._handle_static_file("icons/icon-maskable-512.png", "image/png"))
        app.router.add_get(
            "/fonts/space-grotesk-latin-var.woff2",
            self._handle_static_file("fonts/space-grotesk-latin-var.woff2", "font/woff2"),
        )
        app.router.add_get("/sw.js", self._handle_sw_js)
        app.router.add_get("/static/display.css", self._handle_static_file("display.css", "text/css; charset=utf-8"))
        app.router.add_get("/static/display.js", self._handle_static_file("display.js", "application/javascript; charset=utf-8"))

        # Loopback-only PC admin & compact desktop panel routes (403 to any LAN client)
        app.router.add_get("/admin", self._handle_admin_page)
        app.router.add_get("/static/admin.css", self._handle_static_file("admin.css", "text/css; charset=utf-8"))
        app.router.add_get("/static/admin.js", self._handle_static_file("admin.js", "application/javascript; charset=utf-8"))
        app.router.add_get("/panel", self._handle_panel_page)
        app.router.add_get("/static/panel.css", self._handle_static_file("panel.css", "text/css; charset=utf-8"))
        app.router.add_get("/static/panel.js", self._handle_static_file("panel.js", "application/javascript; charset=utf-8"))
        app.router.add_get("/api/admin/state", self._handle_admin_state)
        app.router.add_get("/api/admin/qr.svg", self._handle_admin_qr_svg)
        app.router.add_get("/api/admin/config", self._handle_admin_get_config)
        app.router.add_post("/api/admin/config", self._handle_admin_update_config)
        app.router.add_post("/api/admin/clear", self._handle_admin_clear)
        app.router.add_post("/api/admin/pause", self._handle_admin_pause)
        app.router.add_post("/api/admin/lock", self._handle_admin_lock)
        app.router.add_post("/api/admin/rotate_token", self._handle_admin_rotate_token)
        app.router.add_post("/api/admin/lan_ip", self._handle_admin_set_lan_ip)
        app.router.add_post("/api/admin/shutdown", self._handle_admin_shutdown)
        app.router.add_post("/api/admin/annonce", self._handle_admin_upload_annonce)
        app.router.add_post("/api/admin/annonce/reorder", self._handle_admin_reorder_annonces)
        app.router.add_delete("/api/admin/annonce", self._handle_admin_delete_all_annonces)
        app.router.add_delete("/api/admin/annonce/{image_id}", self._handle_admin_delete_annonce_one)
        app.router.add_get("/api/admin/camera/events", self._handle_admin_camera_events)
        app.router.add_get("/api/admin/camera/events/{event_id}", self._handle_admin_camera_event_detail)
        app.router.add_get("/api/admin/camera/events/{event_id}/video", self._handle_admin_camera_event_video)
        app.router.add_get("/api/admin/camera/events/{event_id}/{frame_name}", self._handle_admin_camera_event_frame)
        app.router.add_delete("/api/admin/camera/events", self._handle_admin_camera_delete_all)
        app.router.add_delete("/api/admin/camera/events/{event_id}", self._handle_admin_camera_delete_one)
        app.router.add_get("/ws/admin", self._handle_admin_ws)
        return app

    @web.middleware
    async def _security_middleware(self, request: web.Request, handler):
        peer = request.remote
        if not is_allowed_lan_ip(peer):
            return web.Response(status=403, text="Forbidden: local network only")

        host = parse_host_header(request.headers.get("Host"))
        if host is None:
            return web.Response(status=400, text="Invalid Host header")

        p = request.path
        is_admin_path = (
            p in ("/admin", "/panel")
            or p.startswith(("/api/admin/", "/static/admin.", "/static/panel."))
            or p == "/ws/admin"
        )
        fetch_site = request.headers.get("Sec-Fetch-Site", "").strip().lower()
        if is_admin_path:
            if not is_loopback_ip(peer):
                return web.Response(status=403, text="Forbidden: admin is localhost-only")
            if not is_loopback_host(host[0]):
                return self._admin_error(p, "Invalid Host header")
            if p.startswith("/api/admin/"):
                if fetch_site not in ("", "same-origin", "none"):
                    return self._admin_error(p, "Cross-site admin request blocked")
                if request.method not in ("GET", "HEAD", "OPTIONS"):
                    if not self._is_same_origin_admin_request(request, host):
                        return self._admin_error(p, "Cross-origin admin request blocked")
                    if request.headers.get(ADMIN_HEADER, "").strip() != "1":
                        return self._admin_error(p, "Missing admin request header")
        elif p in ("/api/display/auth", "/api/display/unlock") and request.method not in ("GET", "HEAD", "OPTIONS"):
            if fetch_site not in ("", "same-origin", "none"):
                return web.json_response({"ok": False, "error": "cross_site_blocked"}, status=403)
            origin = request.headers.get("Origin")
            if origin is not None:
                if not self._origin_matches_host(origin, host):
                    return web.json_response({"ok": False, "error": "cross_origin_blocked"}, status=403)
            else:
                referer = request.headers.get("Referer")
                if referer and not self._referer_matches_host(referer, host):
                    return web.json_response({"ok": False, "error": "cross_origin_blocked"}, status=403)

        resp = await handler(request)
        if not isinstance(resp, web.WebSocketResponse):
            host_name, host_port = host
            host_fmt = f"[{host_name}]" if ":" in host_name else host_name
            ws_target = f"{host_fmt}:{host_port}" if host_port is not None else host_fmt
            resp.headers.setdefault("X-Content-Type-Options", "nosniff")
            resp.headers.setdefault("Referrer-Policy", "no-referrer")
            resp.headers.setdefault("X-Frame-Options", "DENY")
            resp.headers.setdefault("Cross-Origin-Resource-Policy", "same-origin")
            resp.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
            resp.headers.setdefault(
                "Permissions-Policy",
                "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
            )
            resp.headers.setdefault(
                "Content-Security-Policy",
                "default-src 'self'; script-src 'self'; style-src 'self'; "
                "img-src 'self' data: blob:; media-src 'self' blob:; "
                f"connect-src 'self' ws://{ws_target} wss://{ws_target}; "
                "worker-src 'self'; object-src 'none'; form-action 'self'; "
                "frame-ancestors 'none'; base-uri 'none'",
            )
            if p.startswith("/api/"):
                resp.headers.setdefault("Cache-Control", "no-store")
            elif p.startswith(("/fonts/", "/icons/")) or p == "/apple-touch-icon.png":
                resp.headers.setdefault("Cache-Control", "public, max-age=31536000, immutable")
            elif p in ("/", "/admin", "/panel", "/manifest.json") or p.startswith("/static/"):
                resp.headers.setdefault("Cache-Control", "no-cache")
        return resp

    async def _on_startup(self, _app: web.Application) -> None:
        if self.bridge is not None:
            await self.bridge.start()
            await self.bridge.set_paused(self.cfg.paused)
        self._bg_tasks.append(asyncio.create_task(self._ticker_loop()))

    async def _on_cleanup(self, _app: web.Application) -> None:
        for t in self._bg_tasks:
            t.cancel()
        for t in self._bg_tasks:
            try:
                await t
            except asyncio.CancelledError:
                pass
        self._bg_tasks.clear()
        for ws in list(self.display_clients | self.admin_clients | self.camera_clients):
            await ws.close()
        self.camera.finalize_active_event()
        if self.bridge is not None:
            await self.bridge.stop()

    async def _ticker_loop(self) -> None:
        while True:
            await asyncio.sleep(0.25)
            changed = self.sm.tick()
            cam_changed = self.camera.tick()
            if changed:
                await self._broadcast_all()
            elif cam_changed:
                await self._broadcast_admin(self._build_admin_state_message())

    async def _handle_bridge_event(self, evt: dict[str, Any]) -> None:
        etype = evt.get("type")
        if etype == "ready":
            await self._broadcast_admin(self._build_admin_state_message())
            return
        if etype == "focus_value":
            if self.sm.apply_focus_event(evt):
                await self._broadcast_all()

    def _get_annonce_media_list(self) -> list[dict[str, str]]:
        items: list[dict[str, str]] = []
        for img_id in self.cfg.annonce_images:
            if not ANNONCE_ID_RE.fullmatch(img_id):
                continue
            path = self.annonces_dir / f"{img_id}.img"
            if not _is_safe_path_in_dir(path, self.annonces_dir) or not path.is_file():
                continue
            try:
                with path.open("rb") as fh:
                    head = fh.read(64)
                detected = detect_media_content_type(head)
            except OSError:
                detected = None
            if not detected:
                continue
            mime, kind = detected
            items.append({"id": img_id, "kind": kind, "mime": mime})
        return items

    def _build_display_payload(self) -> dict[str, Any]:
        payload = self.sm.snap.to_display_payload(self.cfg)
        payload["settings"]["annonceMedia"] = self._get_annonce_media_list()
        return payload

    def _build_admin_state_message(self) -> dict[str, Any]:
        cfg_dict = self.cfg.to_public_admin_dict()
        cfg_dict["annonce_media"] = self._get_annonce_media_list()
        return {
            "type": "admin_state",
            "snapshot": self.sm.snap.to_admin_payload(self.cfg),
            "config": cfg_dict,
            "connectedDisplays": len(self.display_clients),
            "bridgeConnected": bool(self.bridge and self.bridge.connected),
            "displayUrl": self.display_url,
            "lanIp": self.lan_ip,
            "lanCandidates": list_lan_ipv4_candidates(),
            "scheme": self.scheme,
            "port": self.port,
            "camera": self.camera.status_dict(),
        }

    async def _broadcast_all(self) -> None:
        disp_msg = json.dumps(self._build_display_payload(), ensure_ascii=False)
        await self._send_to_set(self.display_clients, disp_msg)
        await self._broadcast_admin(self._build_admin_state_message())

    async def _broadcast_admin(self, payload: dict[str, Any]) -> None:
        if not self.admin_clients:
            return
        text = json.dumps(payload, ensure_ascii=False)
        await self._send_to_set(self.admin_clients, text)

    async def _send_to_set(self, clients: set[web.WebSocketResponse], text: str) -> None:
        stale: list[web.WebSocketResponse] = []
        for ws in list(clients):
            if ws.closed:
                stale.append(ws)
                continue
            try:
                await asyncio.wait_for(ws.send_str(text), timeout=1.5)
            except (TimeoutError, OSError, ConnectionError, RuntimeError):
                stale.append(ws)
        for ws in stale:
            clients.discard(ws)

    def _has_valid_display_cookie(self, request: web.Request) -> bool:
        tok = request.cookies.get(COOKIE_NAME, "")
        if not tok:
            return False
        return hmac.compare_digest(tok.encode("utf-8"), self.cfg.display_token.encode("utf-8"))

    def _is_loopback_same_origin(self, request: web.Request) -> bool:
        if not is_loopback_ip(request.remote):
            return False
        host = parse_host_header(request.headers.get("Host"))
        if host is None or not is_loopback_host(host[0]):
            return False
        fetch_site = request.headers.get("Sec-Fetch-Site", "").strip().lower()
        return fetch_site in ("", "same-origin", "none")

    def _admin_error(self, path: str, message: str) -> web.Response:
        if path.startswith("/api/"):
            return web.json_response(
                {"ok": False, "error": message},
                status=403,
                headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
            )
        return web.Response(status=403, text=f"Forbidden: {message}")

    def _origin_matches_host(self, origin: str | None, host: tuple[str, int | None] | None) -> bool:
        if host is None:
            return False
        parsed = parse_origin(origin)
        if parsed is None:
            return False
        expected_scheme = self.scheme.lower()
        origin_scheme, origin_host, origin_port = parsed
        if origin_scheme != expected_scheme:
            return False
        host_name, host_port = host
        if origin_host != host_name:
            return False
        default_port = 443 if expected_scheme == "https" else 80
        return origin_port == (host_port if host_port is not None else default_port)

    def _referer_matches_host(self, referer: str | None, host: tuple[str, int | None]) -> bool:
        if not referer:
            return False
        try:
            parsed = urlsplit(referer)
        except ValueError:
            return False
        scheme = parsed.scheme.lower()
        if scheme not in ("http", "https") or not parsed.netloc:
            return False
        return self._origin_matches_host(f"{scheme}://{parsed.netloc}", host)

    def _is_same_origin_admin_request(self, request: web.Request, host: tuple[str, int | None]) -> bool:
        origin = request.headers.get("Origin")
        if origin is not None:
            return self._origin_matches_host(origin, host)
        referer = request.headers.get("Referer")
        if referer:
            return self._referer_matches_host(referer, host)
        return False

    def _is_admin_ws_origin_valid(self, request: web.Request) -> bool:
        origin = request.headers.get("Origin")
        if not origin:
            return False
        host = parse_host_header(request.headers.get("Host"))
        if host is None or not is_loopback_host(host[0]):
            return False
        return self._origin_matches_host(origin, host)

    def _is_valid_ws_origin(self, request: web.Request) -> bool:
        origin = request.headers.get("Origin")
        if origin is None:
            return True
        host = parse_host_header(request.headers.get("Host"))
        return self._origin_matches_host(origin, host)

    def _check_auth_rate_limit(self, ip: str) -> bool:
        now = time.monotonic()
        self._auth_global_failures = [t for t in self._auth_global_failures if now - t < AUTH_GLOBAL_WINDOW_SECONDS]
        if len(self._auth_global_failures) >= AUTH_GLOBAL_MAX_FAILS:
            return False
        recent = [t for t in self._auth_failures.get(ip, []) if now - t < AUTH_LOCKOUT_SECONDS]
        if recent:
            self._auth_failures[ip] = recent
        else:
            self._auth_failures.pop(ip, None)
        return len(recent) < AUTH_MAX_FAILS

    def _record_auth_failure(self, ip: str) -> None:
        now = time.monotonic()
        self._auth_global_failures = [t for t in self._auth_global_failures if now - t < AUTH_GLOBAL_WINDOW_SECONDS]
        self._auth_global_failures.append(now)
        if len(self._auth_failures) >= MAX_RATE_LIMIT_IPS and ip not in self._auth_failures:
            expired = [k for k, ts in self._auth_failures.items() if not any(now - t < AUTH_LOCKOUT_SECONDS for t in ts)]
            for k in expired:
                self._auth_failures.pop(k, None)
            if len(self._auth_failures) >= MAX_RATE_LIMIT_IPS:
                self._auth_failures.pop(next(iter(self._auth_failures)), None)
        recent = [t for t in self._auth_failures.get(ip, []) if now - t < AUTH_LOCKOUT_SECONDS]
        recent.append(now)
        self._auth_failures[ip] = recent

    def _check_pin_rate_limit(self, ip: str) -> bool:
        now = time.monotonic()
        self._pin_global_failures = [t for t in self._pin_global_failures if now - t < PIN_GLOBAL_WINDOW_SECONDS]
        if len(self._pin_global_failures) >= PIN_GLOBAL_MAX_FAILS:
            return False
        until = self._pin_lockout_until.get(ip, 0.0)
        return now >= until

    def _record_pin_failure(self, ip: str) -> None:
        now = time.monotonic()
        if len(self._pin_failures) >= MAX_RATE_LIMIT_IPS and ip not in self._pin_failures:
            expired = [k for k, until in self._pin_lockout_until.items() if now >= until]
            for k in expired:
                self._pin_lockout_until.pop(k, None)
                self._pin_failures.pop(k, None)
            if len(self._pin_failures) >= MAX_RATE_LIMIT_IPS:
                oldest = next(iter(self._pin_failures))
                self._pin_failures.pop(oldest, None)
                self._pin_lockout_until.pop(oldest, None)
        self._pin_global_failures = [t for t in self._pin_global_failures if now - t < PIN_GLOBAL_WINDOW_SECONDS]
        self._pin_global_failures.append(now)
        count = self._pin_failures.get(ip, 0) + 1
        self._pin_failures[ip] = count
        if count >= PIN_MAX_FAILS:
            exponent = min(count - PIN_MAX_FAILS, 4)
            lockout = min(PIN_MAX_LOCKOUT_SECONDS, PIN_BASE_LOCKOUT_SECONDS * (2 ** exponent))
            self._pin_lockout_until[ip] = now + lockout

    def _clear_pin_failures(self, ip: str) -> None:
        self._pin_failures.pop(ip, None)
        self._pin_lockout_until.pop(ip, None)

    # ---- Static handlers ----
    def _handle_static_file(self, filename: str, content_type: str):
        async def handler(_request: web.Request) -> web.Response:
            path = WEB_DIR / filename
            if not path.exists():
                return web.Response(status=404, text="Not found")
            return web.Response(body=path.read_bytes(), headers={"Content-Type": content_type})
        return handler

    async def _handle_sw_js(self, _request: web.Request) -> web.Response:
        path = WEB_DIR / "sw.js"
        if not path.exists():
            return web.Response(status=404, text="Not found")
        return web.Response(
            body=path.read_bytes(),
            headers={
                "Content-Type": "application/javascript; charset=utf-8",
                "Service-Worker-Allowed": "/",
                "Cache-Control": "no-cache",
            },
        )

    async def _handle_display_page(self, _request: web.Request) -> web.Response:
        path = WEB_DIR / "display.html"
        return web.Response(text=path.read_text(encoding="utf-8"), content_type="text/html", charset="utf-8")

    async def _handle_admin_page(self, _request: web.Request) -> web.Response:
        path = WEB_DIR / "admin.html"
        return web.Response(text=path.read_text(encoding="utf-8"), content_type="text/html", charset="utf-8")

    async def _handle_panel_page(self, _request: web.Request) -> web.Response:
        path = WEB_DIR / "panel.html"
        return web.Response(text=path.read_text(encoding="utf-8"), content_type="text/html", charset="utf-8")

    # ---- LAN Read-Only Display API & WS ----
    async def _handle_health(self, _request: web.Request) -> web.Response:
        return web.json_response({"ok": True, "app": "AneDisplay", "version": "1.0.2"})

    async def _handle_display_auth(self, request: web.Request) -> web.Response:
        ip = request.remote or "unknown"
        if not self._check_auth_rate_limit(ip):
            return web.json_response({"ok": False, "error": "rate_limited"}, status=429)

        try:
            body = await request.json()
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError):
            return web.json_response({"ok": False, "error": "invalid_json"}, status=400)
        if not isinstance(body, dict):
            return web.json_response({"ok": False, "error": "invalid_body"}, status=400)

        raw_tok = body.get("token")
        provided = raw_tok if isinstance(raw_tok, str) else ""
        if not provided and self._has_valid_display_cookie(request):
            return web.json_response({"ok": True, "settings": self.cfg.to_display_settings()})

        if not provided or not hmac.compare_digest(
            provided.encode("utf-8"),
            self.cfg.display_token.encode("utf-8"),
        ):
            self._record_auth_failure(ip)
            return web.json_response({"ok": False, "error": "unauthorized"}, status=401)

        self._auth_failures.pop(ip, None)
        resp = web.json_response({"ok": True, "settings": self.cfg.to_display_settings()})
        resp.set_cookie(
            COOKIE_NAME,
            self.cfg.display_token,
            max_age=COOKIE_MAX_AGE,
            httponly=True,
            samesite="Strict",
            secure=(self.scheme == "https"),
            path="/",
        )
        return resp

    async def _handle_display_unlock(self, request: web.Request) -> web.Response:
        if not self._has_valid_display_cookie(request):
            return web.json_response({"ok": False, "error": "unauthorized"}, status=401)
        ip = request.remote or "unknown"
        if not self._check_pin_rate_limit(ip):
            return web.json_response({"ok": False, "error": "rate_limited"}, status=429)

        try:
            body = await request.json()
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError):
            body = {}
        body = body if isinstance(body, dict) else {}

        if self.cfg.secret_pin:
            raw_pin = body.get("pin")
            pin = raw_pin if isinstance(raw_pin, str) else ""
            if not pin or not self.cfg.verify_secret_pin(pin):
                self._record_pin_failure(ip)
                return web.json_response({"ok": False, "error": "wrong_pin"}, status=403)
            self._clear_pin_failures(ip)

        if "setLocked" in body and isinstance(body["setLocked"], bool):
            self.cfg.display_locked = body["setLocked"]
            save_config(self.cfg, self.config_path)
            await self._broadcast_all()
        elif self.cfg.display_locked:
            self.cfg.display_locked = False
            save_config(self.cfg, self.config_path)
            await self._broadcast_all()

        return web.json_response({"ok": True, "locked": self.cfg.display_locked})

    async def _handle_display_ws(self, request: web.Request) -> web.WebSocketResponse:
        if not self._is_valid_ws_origin(request):
            raise web.HTTPForbidden(text="Invalid origin")
        if not self._has_valid_display_cookie(request):
            raise web.HTTPUnauthorized(text="Display pairing required")
        if len(self.display_clients) >= MAX_DISPLAY_CLIENTS:
            raise web.HTTPTooManyRequests(text="Too many connected displays")

        ws = web.WebSocketResponse(heartbeat=25.0, max_msg_size=4096)
        await ws.prepare(request)
        self.display_clients.add(ws)

        try:
            await ws.send_str(json.dumps(self._build_display_payload(), ensure_ascii=False))
            await self._broadcast_admin(self._build_admin_state_message())

            unexpected = 0
            last_ping = 0.0
            async for msg in ws:
                if msg.type == WSMsgType.TEXT:
                    raw = msg.data.strip()
                    is_ping = raw == "ping"
                    if not is_ping:
                        try:
                            parsed = json.loads(raw)
                            is_ping = isinstance(parsed, dict) and parsed.get("type") == "ping"
                        except json.JSONDecodeError:
                            is_ping = False
                    if is_ping:
                        now = time.monotonic()
                        if now - last_ping >= WS_PING_MIN_INTERVAL_SECONDS:
                            last_ping = now
                            await ws.send_str('{"type":"pong"}')
                        continue
                    unexpected += 1
                    if unexpected >= MAX_UNEXPECTED_WS_MSGS:
                        await ws.close(code=1008, message=b"Read-only display channel")
                        break
                elif msg.type in (WSMsgType.BINARY, WSMsgType.ERROR):
                    unexpected += 1
                    if unexpected >= MAX_UNEXPECTED_WS_MSGS:
                        await ws.close(code=1008, message=b"Read-only display channel")
                        break
        finally:
            self.display_clients.discard(ws)
            await self._broadcast_admin(self._build_admin_state_message())
        return ws

    async def _handle_camera_ws(self, request: web.Request) -> web.WebSocketResponse:
        if not self._is_valid_ws_origin(request):
            raise web.HTTPForbidden(text="Invalid origin")
        if not self._has_valid_display_cookie(request):
            raise web.HTTPUnauthorized(text="Display pairing required")
        if not self.cfg.camera_enabled:
            raise web.HTTPForbidden(text="Camera disabled")
        if len(self.camera_clients) >= MAX_CAMERA_CLIENTS:
            raise web.HTTPTooManyRequests(text="Too many connected cameras")

        ws = web.WebSocketResponse(heartbeat=20.0, max_msg_size=4 * 1024 * 1024)
        await ws.prepare(request)
        owner_id = id(ws)
        self.camera_clients.add(ws)
        self.camera.set_connected(True)
        await self._broadcast_admin(self._build_admin_state_message())

        last_admin_push = 0.0
        try:
            async for msg in ws:
                if msg.type == WSMsgType.TEXT:
                    raw = msg.data.strip()
                    if raw == "ping":
                        await ws.send_str('{"type":"pong"}')
                        continue
                    try:
                        parsed = json.loads(raw)
                    except json.JSONDecodeError:
                        continue
                    if not isinstance(parsed, dict):
                        continue
                    mtype = parsed.get("type")
                    if mtype == "motion":
                        score = _safe_float(parsed.get("score"), 0.0)
                        is_motion = bool(parsed.get("active"))
                        changed = self.camera.set_motion(score, is_motion)
                        now = time.monotonic()
                        if changed or (now - last_admin_push) >= 0.6:
                            last_admin_push = now
                            await self._broadcast_admin(self._build_admin_state_message())
                    elif mtype == "rec_start":
                        raw_mime = parsed.get("mime")
                        mime = raw_mime if isinstance(raw_mime, str) else "video/webm"
                        score = _safe_float(parsed.get("score"), 0.0)
                        self.camera.start_video_event(mime, score, owner_id=owner_id)
                        await self._broadcast_admin(self._build_admin_state_message())
                    elif mtype == "rec_stop":
                        self.camera.finalize_active_event(owner_id=owner_id)
                        await self._broadcast_admin(self._build_admin_state_message())
                    elif mtype == "rtc_offer":
                        sdp = _sanitize_rtc_sdp(parsed.get("sdp"), "offer")
                        if sdp is not None:
                            await self._broadcast_admin({"type": "rtc_offer", "sdp": sdp})
                    elif mtype == "rtc_ice":
                        cand = _sanitize_ice_candidate(parsed.get("candidate"))
                        if cand is not None:
                            await self._broadcast_admin({"type": "rtc_ice", "from": "phone", "candidate": cand})
                    elif mtype == "camera_error":
                        self.camera.set_connected(False, _sanitize_camera_error(parsed.get("error")))
                        await self._broadcast_admin(self._build_admin_state_message())
                elif msg.type == WSMsgType.BINARY:
                    data = msg.data
                    if data.startswith(b"\x02") and len(data) > 1:
                        self.camera.append_video_chunk(data[1:], owner_id=owner_id)
                        now = time.monotonic()
                        if (now - last_admin_push) >= 0.7:
                            last_admin_push = now
                            await self._broadcast_admin(self._build_admin_state_message())
        finally:
            self.camera_clients.discard(ws)
            self.camera.finalize_active_event(owner_id=owner_id)
            if not self.camera_clients:
                self.camera.set_connected(False)
            await self._broadcast_admin(self._build_admin_state_message())
        return ws

    # ---- Loopback-Only Admin API & WS ----
    async def _handle_admin_state(self, _request: web.Request) -> web.Response:
        return web.json_response(self._build_admin_state_message())

    async def _handle_admin_qr_svg(self, _request: web.Request) -> web.Response:
        try:
            svg = render_qr_svg(self.display_url, quiet=3, module_px=8)
        except ValueError:
            return web.json_response({"ok": False, "error": "display_url_too_long"}, status=400)
        return web.Response(text=svg, content_type="image/svg+xml", headers={"Cache-Control": "no-store"})

    async def _handle_admin_get_config(self, _request: web.Request) -> web.Response:
        return web.json_response(self.cfg.to_public_admin_dict())

    async def _handle_admin_update_config(self, request: web.Request) -> web.Response:
        try:
            updates = await request.json()
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError):
            return web.json_response({"ok": False, "error": "invalid_json"}, status=400)
        if not isinstance(updates, dict):
            return web.json_response({"ok": False, "error": "invalid_body"}, status=400)

        if "secret_pin" in updates:
            raw_pin = updates.get("secret_pin")
            if not isinstance(raw_pin, str):
                return web.json_response({"ok": False, "error": "invalid_pin"}, status=400)
            pin = raw_pin.strip()
            if pin and not re.fullmatch(r"[0-9]{4,8}", pin):
                return web.json_response({"ok": False, "error": "invalid_pin"}, status=400)

        prev_auto_clear = self.cfg.auto_clear_seconds
        updates.pop("display_token", None)
        updates.pop("annonce_images", None)
        updates.pop("annonce_version", None)
        self.cfg.apply_updates(updates)
        save_config(self.cfg, self.config_path)
        self.sm.reformat(update_clear_at=(self.cfg.auto_clear_seconds != prev_auto_clear))
        if self.bridge is not None:
            await self.bridge.set_paused(self.cfg.paused)
        if not self.cfg.camera_enabled or not self.cfg.camera_record_motion:
            self.camera.finalize_active_event()
        if not self.cfg.camera_enabled:
            for cws in list(self.camera_clients):
                await cws.close(code=1000, message=b"Camera disabled")
            self.camera_clients.clear()
            self.camera.set_connected(False)
        await self._broadcast_all()
        return web.json_response({"ok": True, "config": self.cfg.to_public_admin_dict()})

    async def _handle_admin_clear(self, _request: web.Request) -> web.Response:
        self.sm.clear()
        await self._broadcast_all()
        return web.json_response({"ok": True})

    async def _handle_admin_pause(self, request: web.Request) -> web.Response:
        try:
            body = await request.json()
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError):
            body = {}
        body = body if isinstance(body, dict) else {}
        paused = bool(body["paused"]) if isinstance(body.get("paused"), bool) else (not self.cfg.paused)
        self.cfg.paused = paused
        save_config(self.cfg, self.config_path)
        if self.bridge is not None:
            await self.bridge.set_paused(paused)
        await self._broadcast_admin(self._build_admin_state_message())
        return web.json_response({"ok": True, "paused": paused})

    async def _handle_admin_lock(self, request: web.Request) -> web.Response:
        try:
            body = await request.json()
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError):
            body = {}
        body = body if isinstance(body, dict) else {}
        locked = bool(body["locked"]) if isinstance(body.get("locked"), bool) else (not self.cfg.display_locked)
        self.cfg.display_locked = locked
        save_config(self.cfg, self.config_path)
        await self._broadcast_all()
        return web.json_response({"ok": True, "locked": self.cfg.display_locked})

    def _sync_annonces_from_disk(self) -> None:
        def _is_valid_media_file(fp: Path) -> bool:
            if not _is_safe_path_in_dir(fp, self.annonces_dir) or not fp.is_file():
                return False
            try:
                with fp.open("rb") as fh:
                    head = fh.read(64)
                return detect_media_content_type(head) is not None
            except OSError:
                return False

        valid: list[str] = []
        for img_id in self.cfg.annonce_images:
            if (
                ANNONCE_ID_RE.fullmatch(img_id)
                and _is_valid_media_file(self.annonces_dir / f"{img_id}.img")
                and img_id not in valid
            ):
                valid.append(img_id)
        if self.annonces_dir.exists():
            for fp in sorted(self.annonces_dir.glob("*.img")):
                stem = fp.stem
                if ANNONCE_ID_RE.fullmatch(stem) and _is_valid_media_file(fp) and stem not in valid:
                    valid.append(stem)
        self.cfg.annonce_images = valid[:MAX_ANNONCE_IMAGES]
        if not self.cfg.annonce_images:
            self.cfg.annonce_version = 0
        elif self.cfg.annonce_version == 0:
            self.cfg.annonce_version = int(time.time() * 1000)

    async def _stream_file_response(
        self,
        request: web.Request,
        path: Path,
        base_dir: Path,
        content_type: str,
        cache_control: str,
    ) -> web.StreamResponse:
        if not _is_safe_path_in_dir(path, base_dir) or not path.is_file():
            return web.Response(status=404, text="Not found")
        try:
            total = path.stat().st_size
        except OSError:
            return web.Response(status=404, text="Not found")

        base_headers = {
            "Content-Type": content_type,
            "Accept-Ranges": "bytes",
            "Cache-Control": cache_control,
        }
        parsed_range = _parse_single_range(request.headers.get("Range"), total)
        if parsed_range == "unsatisfiable":
            return web.Response(status=416, headers={"Content-Range": f"bytes */{total}"})

        if not isinstance(parsed_range, tuple):
            status = 200
            start, end = 0, total - 1
            length = total
        else:
            status = 206
            start, end = parsed_range
            length = (end - start) + 1
            base_headers["Content-Range"] = f"bytes {start}-{end}/{total}"

        base_headers["Content-Length"] = str(length)
        resp = web.StreamResponse(status=status, headers=base_headers)
        await resp.prepare(request)
        if request.method == "HEAD" or length <= 0:
            await resp.write_eof()
            return resp

        try:
            with path.open("rb") as fh:
                fh.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = fh.read(min(STREAM_CHUNK_BYTES, remaining))
                    if not chunk:
                        break
                    await resp.write(chunk)
                    remaining -= len(chunk)
        except (ConnectionResetError, BrokenPipeError, OSError):
            return resp
        try:
            await resp.write_eof()
        except (ConnectionResetError, BrokenPipeError, OSError):
            pass
        return resp

    async def _serve_annonce_bytes(self, image_id: str, request: web.Request) -> web.StreamResponse:
        if not ANNONCE_ID_RE.fullmatch(image_id):
            return web.Response(status=404, text="Not found")
        path = self.annonces_dir / f"{image_id}.img"
        if not _is_safe_path_in_dir(path, self.annonces_dir) or not path.is_file():
            return web.Response(status=404, text="No announcement media")
        try:
            with path.open("rb") as fh:
                head = fh.read(64)
        except OSError:
            return web.Response(status=404, text="No announcement media")
        detected = detect_media_content_type(head)
        if not detected:
            return web.Response(status=404, text="No announcement media")
        return await self._stream_file_response(
            request=request,
            path=path,
            base_dir=self.annonces_dir,
            content_type=detected[0],
            cache_control="private, max-age=31536000, immutable",
        )

    async def _handle_annonce_image_first(self, request: web.Request) -> web.StreamResponse:
        if not self._is_loopback_same_origin(request) and not self._has_valid_display_cookie(request):
            return web.Response(status=401, text="Display pairing required")
        if not self.cfg.annonce_images:
            return web.Response(status=404, text="No announcement media")
        return await self._serve_annonce_bytes(self.cfg.annonce_images[0], request)

    async def _handle_annonce_image_by_id(self, request: web.Request) -> web.StreamResponse:
        if not self._is_loopback_same_origin(request) and not self._has_valid_display_cookie(request):
            return web.Response(status=401, text="Display pairing required")
        image_id = request.match_info.get("image_id", "")
        if image_id not in self.cfg.annonce_images:
            return web.Response(status=404, text="No announcement media")
        return await self._serve_annonce_bytes(image_id, request)

    async def _handle_admin_upload_annonce(self, request: web.Request) -> web.Response:
        try:
            reader = await request.multipart()
        except (ValueError, AssertionError, KeyError):
            return web.json_response({"ok": False, "error": "invalid_multipart"}, status=400)

        added: list[str] = []
        rejected = 0
        parts_seen = 0
        self.annonces_dir.mkdir(parents=True, exist_ok=True)

        while True:
            part = await reader.next()
            if part is None:
                break
            parts_seen += 1
            if parts_seen > MAX_MULTIPART_PARTS:
                break
            if not isinstance(part, BodyPartReader):
                continue
            if part.name not in ("image", "images", "media"):
                continue
            if len(self.cfg.annonce_images) + len(added) >= MAX_ANNONCE_IMAGES:
                break

            head_buf = bytearray()
            detected: tuple[str, str] | None = None
            total = 0
            valid = True
            fd, tmp_name = tempfile.mkstemp(prefix=".ann_", suffix=".tmp", dir=str(self.annonces_dir))
            try:
                with os.fdopen(fd, "wb") as fh:
                    while True:
                        chunk = await part.read_chunk(STREAM_CHUNK_BYTES)
                        if not chunk:
                            break
                        total += len(chunk)
                        if detected is None:
                            head_buf.extend(chunk[: max(0, 64 - len(head_buf))])
                            if len(head_buf) >= 64:
                                detected = detect_media_content_type(bytes(head_buf))
                                if not detected:
                                    valid = False
                                    break
                        if total > MAX_ANNONCE_VIDEO_BYTES:
                            valid = False
                            break
                        if detected is not None and detected[1] == "image" and total > MAX_ANNONCE_BYTES:
                            valid = False
                            break
                        fh.write(chunk)
                if valid and detected is None and head_buf:
                    detected = detect_media_content_type(bytes(head_buf))
                if not valid or total == 0 or detected is None:
                    rejected += 1
                    continue
                if detected[1] == "image" and total > MAX_ANNONCE_BYTES:
                    rejected += 1
                    continue
                img_id = secrets.token_hex(6)
                dest = self.annonces_dir / f"{img_id}.img"
                os.replace(tmp_name, dest)
                added.append(img_id)
            finally:
                if os.path.exists(tmp_name):
                    try:
                        os.unlink(tmp_name)
                    except OSError:
                        pass

        if not added:
            err = "unsupported_image" if rejected else "missing_image"
            return web.json_response({"ok": False, "error": err}, status=400)

        self.cfg.annonce_images.extend(added)
        self.cfg.annonce_version = max(self.cfg.annonce_version + 1, int(time.time() * 1000))
        self.cfg.annonce_enabled = True
        save_config(self.cfg, self.config_path)
        await self._broadcast_all()
        return web.json_response({
            "ok": True,
            "added": added,
            "rejected": rejected,
            "annonceImages": list(self.cfg.annonce_images),
            "annonceVersion": self.cfg.annonce_version,
            "config": self.cfg.to_public_admin_dict(),
        })

    async def _handle_admin_delete_annonce_one(self, request: web.Request) -> web.Response:
        image_id = request.match_info.get("image_id", "")
        if not ANNONCE_ID_RE.fullmatch(image_id) or image_id not in self.cfg.annonce_images:
            return web.json_response({"ok": False, "error": "not_found"}, status=404)
        path = self.annonces_dir / f"{image_id}.img"
        if _is_safe_path_in_dir(path, self.annonces_dir) and path.exists():
            try:
                path.unlink()
            except OSError:
                pass
        self.cfg.annonce_images = [i for i in self.cfg.annonce_images if i != image_id]
        self.cfg.annonce_version = max(self.cfg.annonce_version + 1, int(time.time() * 1000)) if self.cfg.annonce_images else 0
        save_config(self.cfg, self.config_path)
        await self._broadcast_all()
        return web.json_response({"ok": True, "config": self.cfg.to_public_admin_dict()})

    async def _handle_admin_delete_all_annonces(self, _request: web.Request) -> web.Response:
        if self.annonces_dir.exists():
            for fp in self.annonces_dir.glob("*.img"):
                if not _is_safe_path_in_dir(fp, self.annonces_dir):
                    continue
                try:
                    fp.unlink()
                except OSError:
                    pass
        self.cfg.annonce_images = []
        self.cfg.annonce_version = 0
        save_config(self.cfg, self.config_path)
        await self._broadcast_all()
        return web.json_response({"ok": True, "config": self.cfg.to_public_admin_dict()})

    async def _handle_admin_reorder_annonces(self, request: web.Request) -> web.Response:
        try:
            body = await request.json()
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError):
            return web.json_response({"ok": False, "error": "invalid_json"}, status=400)
        order = body.get("order") if isinstance(body, dict) else None
        if not isinstance(order, list):
            return web.json_response({"ok": False, "error": "invalid_order"}, status=400)
        current = list(self.cfg.annonce_images)
        current_set = set(current)
        reordered: list[str] = []
        for item in order:
            if isinstance(item, str) and item in current_set and item not in reordered:
                reordered.append(item)
        for item in current:
            if item not in reordered:
                reordered.append(item)
        self.cfg.annonce_images = reordered
        self.cfg.annonce_version = max(self.cfg.annonce_version + 1, int(time.time() * 1000)) if reordered else 0
        save_config(self.cfg, self.config_path)
        await self._broadcast_all()
        return web.json_response({"ok": True, "config": self.cfg.to_public_admin_dict()})

    async def _handle_admin_set_lan_ip(self, request: web.Request) -> web.Response:
        try:
            body = await request.json()
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError):
            return web.json_response({"ok": False, "error": "invalid_json"}, status=400)
        raw_ip = body.get("lanIp") if isinstance(body, dict) else None
        if not isinstance(raw_ip, str):
            return web.json_response({"ok": False, "error": "invalid_ip"}, status=400)
        ip_str = raw_ip.strip()
        try:
            addr = ipaddress.ip_address(ip_str)
        except ValueError:
            return web.json_response({"ok": False, "error": "invalid_ip"}, status=400)
        if not isinstance(addr, ipaddress.IPv4Address) or not is_allowed_lan_ip(ip_str):
            return web.json_response({"ok": False, "error": "invalid_ip"}, status=400)
        candidates = list_lan_ipv4_candidates()
        if ip_str != self.lan_ip and ip_str not in candidates:
            return web.json_response({"ok": False, "error": "unknown_lan_ip"}, status=400)
        self.lan_ip = ip_str
        await self._broadcast_admin(self._build_admin_state_message())
        return web.json_response({"ok": True, "lanIp": self.lan_ip, "displayUrl": self.display_url})

    async def _handle_admin_shutdown(self, _request: web.Request) -> web.Response:
        if self._on_shutdown is None:
            return web.json_response({"ok": False, "error": "shutdown_not_supported"}, status=409)
        loop = asyncio.get_running_loop()
        loop.call_later(0.15, self._on_shutdown)
        return web.json_response({"ok": True})

    # ---- Loopback-Only Admin Camera Motion Clips ----
    async def _handle_admin_camera_events(self, _request: web.Request) -> web.Response:
        return web.json_response({
            "ok": True,
            "events": self.camera.list_events(limit=80),
            "status": self.camera.status_dict(),
        })

    async def _handle_admin_camera_event_detail(self, request: web.Request) -> web.Response:
        event_id = request.match_info.get("event_id", "")
        detail = self.camera.get_event_detail(event_id)
        if detail is None:
            return web.json_response({"ok": False, "error": "not_found"}, status=404)
        return web.json_response({"ok": True, "event": detail})

    async def _handle_admin_camera_event_video(self, request: web.Request) -> web.StreamResponse:
        event_id = request.match_info.get("event_id", "")
        vf = self.camera.get_video_file(event_id)
        if vf is None:
            return web.Response(status=404, text="Video clip not found")
        path, ctype = vf
        return await self._stream_file_response(
            request=request,
            path=path,
            base_dir=self.camera.recordings_dir,
            content_type=ctype,
            cache_control="no-cache",
        )

    async def _handle_admin_camera_event_frame(self, request: web.Request) -> web.StreamResponse:
        event_id = request.match_info.get("event_id", "")
        frame_name = request.match_info.get("frame_name", "")
        path = self.camera.get_frame_path(event_id, frame_name)
        if path is None:
            return web.Response(status=404, text="Frame not found")
        return await self._stream_file_response(
            request=request,
            path=path,
            base_dir=self.camera.recordings_dir,
            content_type="image/jpeg",
            cache_control="private, max-age=31536000, immutable",
        )

    async def _handle_admin_camera_delete_one(self, request: web.Request) -> web.Response:
        event_id = request.match_info.get("event_id", "")
        if not self.camera.delete_event(event_id):
            return web.json_response({"ok": False, "error": "not_found"}, status=404)
        await self._broadcast_admin(self._build_admin_state_message())
        return web.json_response({"ok": True})

    async def _handle_admin_camera_delete_all(self, _request: web.Request) -> web.Response:
        removed = self.camera.delete_all_events()
        await self._broadcast_admin(self._build_admin_state_message())
        return web.json_response({"ok": True, "removed": removed})

    async def _handle_admin_rotate_token(self, _request: web.Request) -> web.Response:
        self.cfg.rotate_token()
        save_config(self.cfg, self.config_path)
        for ws in list(self.display_clients):
            await ws.close(code=4001, message=b"Token rotated")
        self.display_clients.clear()
        for cws in list(self.camera_clients):
            await cws.close(code=4001, message=b"Token rotated")
        self.camera_clients.clear()
        self.camera.set_connected(False)
        await self._broadcast_admin(self._build_admin_state_message())
        return web.json_response({"ok": True, "displayUrl": self.display_url})

    async def _handle_admin_ws(self, request: web.Request) -> web.WebSocketResponse:
        if not self._is_admin_ws_origin_valid(request):
            raise web.HTTPForbidden(text="Invalid origin")
        if len(self.admin_clients) >= MAX_ADMIN_CLIENTS:
            raise web.HTTPTooManyRequests(text="Too many admin sessions")
        ws = web.WebSocketResponse(heartbeat=25.0, max_msg_size=256 * 1024)
        await ws.prepare(request)
        self.admin_clients.add(ws)
        try:
            await ws.send_str(json.dumps(self._build_admin_state_message(), ensure_ascii=False))
            async for msg in ws:
                if msg.type == WSMsgType.TEXT:
                    raw = msg.data.strip()
                    if raw == "ping":
                        await ws.send_str('{"type":"pong"}')
                        continue
                    try:
                        parsed = json.loads(raw)
                    except json.JSONDecodeError:
                        continue
                    if not isinstance(parsed, dict):
                        continue
                    mtype = parsed.get("type")
                    if mtype == "rtc_request":
                        await self._send_to_set(self.camera_clients, '{"type":"rtc_request"}')
                    elif mtype == "rtc_answer":
                        sdp = _sanitize_rtc_sdp(parsed.get("sdp"), "answer")
                        if sdp is not None:
                            await self._send_to_set(
                                self.camera_clients,
                                json.dumps({"type": "rtc_answer", "sdp": sdp}, ensure_ascii=False),
                            )
                    elif mtype == "rtc_ice":
                        cand = _sanitize_ice_candidate(parsed.get("candidate"))
                        if cand is not None:
                            await self._send_to_set(
                                self.camera_clients,
                                json.dumps({"type": "rtc_ice", "from": "admin", "candidate": cand}, ensure_ascii=False),
                            )
        finally:
            self.admin_clients.discard(ws)
        return ws
