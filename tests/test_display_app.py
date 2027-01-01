from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

from aiohttp import FormData
from aiohttp.test_utils import TestClient, TestServer

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from server.app import ADMIN_HEADER, AneDisplayApp
from server.config import DisplayConfig
from server.state import (
    PhoneFocusStateMachine,
    detect_phone_meta,
    extract_phone_number,
    format_phone,
    normalize_digits,
)

# Valid 1x1 PNG bytes
_TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\rIDATx\x9cc\xf8\xcf\xc0"
    b"\xf0\x1f\x00\x05\x00\x01\xff\x89\x99=\x1d\x00\x00\x00\x00IEND\xaeB`\x82"
)


class FakeClock:
    def __init__(self, t: float = 100.0) -> None:
        self.t = t

    def __call__(self) -> float:
        return self.t

    def advance(self, seconds: float) -> None:
        self.t += seconds


class TestPhoneLogic(unittest.TestCase):
    def test_normalize_digits_unicode_and_controls(self) -> None:
        raw = "\u202e\u061c٠٦٦٦\u2011٨٥\u00a0٦٠\u00ad٦٠\x7f"
        self.assertEqual(normalize_digits(raw), "0666-85 6060")
        self.assertEqual(normalize_digits("＋２１３－５５５－１２－３４－５６"), "+213-555-12-34-56")

    def test_extract_valid_and_reject_invalid(self) -> None:
        self.assertEqual(extract_phone_number("06 66 85 60 60"), "06 66 85 60 60")
        self.assertEqual(extract_phone_number("0666856060 500"), "0666856060")
        self.assertEqual(extract_phone_number("21342365055"), "21342365055")
        self.assertEqual(extract_phone_number(""), "")
        for bad in ("0", "1000", "0.5", "+500", "05-12-2026", "bonjour client", "/flexy 0666856060 500"):
            with self.subTest(bad=bad):
                self.assertIsNone(extract_phone_number(bad))

    def test_format_and_operator_detection(self) -> None:
        self.assertEqual(format_phone("0666856060"), "06-66-85-60-60")
        self.assertEqual(format_phone("042365055"), "042-36-50-55")
        self.assertEqual(format_phone("213770123456"), "+213-7-70-12-34-56")
        meta = detect_phone_meta("0555123456")
        self.assertEqual(meta["operatorId"], "ooredoo")
        self.assertTrue(meta["complete"])

    def test_state_machine_lock_and_suppression(self) -> None:
        clk = FakeClock()
        cfg = DisplayConfig(auto_clear_seconds=15)
        sm = PhoneFocusStateMachine(cfg, clock=clk)
        evt = {
            "type": "focus_value",
            "fieldKey": "f1",
            "process": "chrome.exe",
            "title": "AneBusiness",
            "controlType": "Edit",
            "value": "0666856060",
            "isPassword": False,
            "isEditable": True,
        }
        self.assertTrue(sm.apply_focus_event(evt))
        clk.advance(16)
        self.assertTrue(sm.tick())
        self.assertEqual(sm.snap.state, "idle")
        self.assertFalse(sm.apply_focus_event(evt))

        cfg.display_locked = True
        evt["value"] = "0770123456"
        sm.apply_focus_event(evt)
        payload = sm.snap.to_display_payload(cfg)
        self.assertEqual(payload["phone"], "")
        self.assertEqual(payload["state"], "idle")


class TestDisplayHttp(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.cfg_path = Path(self._tmp.name) / "config.json"
        self.cfg = DisplayConfig()
        self.display = AneDisplayApp(
            cfg=self.cfg,
            bridge=None,
            lan_ip="127.0.0.1",
            port=0,
            scheme="http",
            config_path=self.cfg_path,
        )
        self.server = TestServer(self.display.app)
        self.client = TestClient(self.server)
        await self.client.start_server()
        self.origin = f"http://127.0.0.1:{self.server.port}"

    async def asyncTearDown(self) -> None:
        await self.client.close()
        self._tmp.cleanup()

    async def test_health_pages_and_no_business_routes(self) -> None:
        r = await self.client.get("/api/health")
        self.assertEqual(r.status, 200)
        data = await r.json()
        self.assertEqual(data["app"], "AneDisplay")
        self.assertEqual(data["version"], "1.0.2")

        for path in (
            "/",
            "/admin",
            "/panel",
            "/static/admin.css",
            "/static/admin.js",
            "/static/panel.css",
            "/static/panel.js",
            "/manifest.json",
            "/sw.js",
            "/icons/icon-192.png",
            "/icons/icon-512.png",
            "/icons/icon-maskable-512.png",
            "/apple-touch-icon.png",
            "/api/admin/qr.svg",
        ):
            resp = await self.client.get(path)
            self.assertEqual(resp.status, 200, path)

        for removed in ("/api/admin/modules", "/api/admin/business/products", "/api/admin/business/sales"):
            resp = await self.client.get(removed)
            self.assertEqual(resp.status, 404, removed)

    async def test_csrf_and_display_auth_and_ads_crud(self) -> None:
        # Missing CSRF header blocked
        resp = await self.client.post("/api/admin/clear", headers={"Origin": self.origin}, json={})
        self.assertEqual(resp.status, 403)

        # Valid admin call works
        headers = {"Origin": self.origin, ADMIN_HEADER: "1"}
        resp = await self.client.post("/api/admin/pause", headers=headers, json={"paused": True})
        self.assertEqual(resp.status, 200)
        self.assertTrue((await resp.json())["paused"])

        # Upload ad image
        fd = FormData()
        fd.add_field("images", _TINY_PNG, filename="ad.png", content_type="image/png")
        resp = await self.client.post("/api/admin/annonce", headers=headers, data=fd)
        self.assertEqual(resp.status, 200)
        body = await resp.json()
        self.assertEqual(len(body["added"]), 1)
        img_id = body["added"][0]

        # Display auth cookie works & serves ad image
        resp = await self.client.post(
            "/api/display/auth",
            headers={"Origin": self.origin},
            json={"token": self.cfg.display_token},
        )
        self.assertEqual(resp.status, 200)
        img_resp = await self.client.get(f"/annonce/image/{img_id}")
        self.assertEqual(img_resp.status, 200)
        self.assertEqual(img_resp.content_type, "image/png")

        # Delete ad image
        del_resp = await self.client.delete(f"/api/admin/annonce/{img_id}", headers=headers)
        self.assertEqual(del_resp.status, 200)
        self.assertEqual((await self.client.get(f"/annonce/image/{img_id}")).status, 404)

        # Camera events list works on empty recordings dir
        cam_resp = await self.client.get("/api/admin/camera/events")
        self.assertEqual(cam_resp.status, 200)
        self.assertEqual((await cam_resp.json())["events"], [])

    async def test_annonce_reorder_and_shutdown_endpoint(self) -> None:
        headers = {"Origin": self.origin, ADMIN_HEADER: "1"}
        fd = FormData()
        fd.add_field("images", _TINY_PNG, filename="a.png", content_type="image/png")
        fd.add_field("images", _TINY_PNG, filename="b.png", content_type="image/png")
        resp = await self.client.post("/api/admin/annonce", headers=headers, data=fd)
        self.assertEqual(resp.status, 200)
        added = (await resp.json())["added"]
        self.assertEqual(len(added), 2)

        # Missing CSRF header blocked
        bad_reorder = await self.client.post("/api/admin/annonce/reorder", headers={"Origin": self.origin}, json={"order": list(reversed(added))})
        self.assertEqual(bad_reorder.status, 403)

        # Valid reorder swaps slides
        r = await self.client.post("/api/admin/annonce/reorder", headers=headers, json={"order": [added[1], added[0]]})
        self.assertEqual(r.status, 200)
        cfg_data = (await r.json())["config"]
        self.assertEqual(cfg_data["annonce_images"], [added[1], added[0]])

        # Shutdown requires CSRF header and returns 409 when no callback wired
        self.assertEqual((await self.client.post("/api/admin/shutdown", headers={"Origin": self.origin}, json={})).status, 403)
        self.assertEqual((await self.client.post("/api/admin/shutdown", headers=headers, json={})).status, 409)

        # Shutdown invokes callback when wired
        called = []
        self.display._on_shutdown = lambda: called.append(True)
        sd_resp = await self.client.post("/api/admin/shutdown", headers=headers, json={})
        self.assertEqual(sd_resp.status, 200)
        import asyncio
        await asyncio.sleep(0.25)
        self.assertEqual(called, [True])

    async def test_lan_ip_selector_validation(self) -> None:
        headers = {"Origin": self.origin, ADMIN_HEADER: "1"}
        # Missing CSRF header blocked
        self.assertEqual((await self.client.post("/api/admin/lan_ip", headers={"Origin": self.origin}, json={"lanIp": "127.0.0.1"})).status, 403)
        # Public / invalid IP rejected
        self.assertEqual((await self.client.post("/api/admin/lan_ip", headers=headers, json={"lanIp": "8.8.8.8"})).status, 400)
        self.assertEqual((await self.client.post("/api/admin/lan_ip", headers=headers, json={"lanIp": "not-an-ip"})).status, 400)
        # Current loopback IP accepted
        r = await self.client.post("/api/admin/lan_ip", headers=headers, json={"lanIp": "127.0.0.1"})
        self.assertEqual(r.status, 200)
        body = await r.json()
        self.assertEqual(body["lanIp"], "127.0.0.1")
        self.assertIn("127.0.0.1", body["displayUrl"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
