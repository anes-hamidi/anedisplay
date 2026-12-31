from __future__ import annotations

import argparse
import asyncio
import ipaddress
import logging
import ssl
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

from aiohttp import web

from .app import AneDisplayApp
from .bridge_client import BridgeClient
from .config import (
    DEFAULT_CONFIG_PATH,
    DEFAULT_DATA_DIR,
    ensure_self_signed_cert,
    load_config,
    pick_lan_ipv4,
)
from .qr import render_qr_ascii


def _configure_logging(verbose: bool) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        datefmt="%H:%M:%S",
    )


def _check_public_network_hint() -> None:
    if sys.platform != "win32":
        return
    try:
        out = subprocess.check_output(
            [
                "powershell",
                "-NoProfile",
                "-Command",
                "(Get-NetConnectionProfile | Where-Object { $_.NetworkCategory -eq 'Public' }).InterfaceAlias",
            ],
            stderr=subprocess.DEVNULL,
            timeout=3,
        ).decode("utf-8", errors="ignore").strip()
        if out:
            names = ", ".join(line.strip() for line in out.splitlines() if line.strip())
            print(f"[INFO] Interface reseau en profil Public : {names}")
            print("       Si le telephone ne se connecte pas, lancez .\\setup_firewall.ps1 en Administrateur.")
    except (OSError, subprocess.SubprocessError):
        pass


async def _run(args: argparse.Namespace) -> None:
    cfg_path = Path(args.config).resolve() if args.config else DEFAULT_CONFIG_PATH
    cfg = load_config(cfg_path)
    lan_ip = args.lan_ip or pick_lan_ipv4()
    scheme = "https" if args.https else "http"

    ssl_ctx: ssl.SSLContext | None = None
    if args.https:
        cert_dir = cfg_path.parent / "certs" if args.config else DEFAULT_DATA_DIR / "certs"
        cert_path, key_path = ensure_self_signed_cert(cert_dir, lan_ip)
        ssl_ctx = ssl.create_default_context(ssl.Purpose.CLIENT_AUTH)
        ssl_ctx.minimum_version = ssl.TLSVersion.TLSv1_2
        ssl_ctx.load_cert_chain(str(cert_path), str(key_path))

    stop_event = asyncio.Event()
    loop = asyncio.get_running_loop()

    bridge = None if args.no_bridge else BridgeClient()
    app = AneDisplayApp(
        cfg=cfg,
        bridge=bridge,
        lan_ip=lan_ip,
        port=args.port,
        scheme=scheme,
        config_path=cfg_path,
        on_shutdown=stop_event.set,
    )

    runner = web.AppRunner(app.app, access_log=None)
    await runner.setup()
    site = web.TCPSite(runner, host=args.host, port=args.port, ssl_context=ssl_ctx)
    await site.start()

    if sys.stdout is not None:
        print("=" * 60)
        print("  AneDisplay")
        print("  Écran client, annonces et caméra de comptoir.")
        print("=" * 60)
        print("  Admin PC (local)   : " + app.admin_url)
        print("  Lien écran phone   : " + app.display_url)
        print("-" * 60)
        try:
            print(render_qr_ascii(app.display_url, quiet=2))
        except ValueError:
            pass
        print("-" * 60)
        if scheme == "http" and args.host not in ("127.0.0.1", "localhost", "::1"):
            print("[AVERTISSEMENT] Mode HTTP non chiffré sur le réseau local.")
            print("                Préférez .\\start.ps1 (HTTPS par défaut) pour activer")
            print("                la caméra et protéger le jeton/PIN en transit.")
            print("-" * 60)
        _check_public_network_hint()
        print("  Appuyez sur Ctrl+C pour arrêter.")
        print("=" * 60)

    if args.watch_stdin and sys.stdin is not None:
        def _watch_parent_stdin() -> None:
            try:
                while True:
                    line = sys.stdin.readline()
                    if not line:
                        break
                    if line.strip().lower() == "shutdown":
                        break
            except (OSError, ValueError):
                pass
            try:
                loop.call_soon_threadsafe(stop_event.set)
            except RuntimeError:
                pass

        threading.Thread(target=_watch_parent_stdin, daemon=True, name="stdin-watch").start()

    if not args.no_open:
        try:
            webbrowser.open(app.admin_url)
        except OSError:
            pass

    try:
        await stop_event.wait()
    except asyncio.CancelledError:
        pass
    finally:
        await runner.cleanup()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="AneDisplay — standalone customer display, announcements carousel & counter camera."
    )
    parser.add_argument("--host", default="0.0.0.0", help="Bind address (default: 0.0.0.0)")
    parser.add_argument("--lan-ip", default="", help="LAN IPv4 shown in QR code (auto-detected if omitted)")
    parser.add_argument("--port", type=int, default=8765, help="Listening port (default: 8765)")
    parser.add_argument("--https", action="store_true", help="Enable local self-signed HTTPS")
    parser.add_argument("--no-open", action="store_true", help="Do not open /admin automatically")
    parser.add_argument("--no-bridge", action="store_true", help="Run server without FieldBridge.exe")
    parser.add_argument("--watch-stdin", action="store_true", help="Exit cleanly when stdin closes or receives 'shutdown'")
    parser.add_argument("--config", default="", help="Custom path to config.json")
    parser.add_argument("--verbose", action="store_true", help="Enable debug logging")
    args = parser.parse_args(argv)
    if not (1 <= args.port <= 65535):
        parser.error("--port must be between 1 and 65535")
    if args.lan_ip:
        try:
            args.lan_ip = str(ipaddress.ip_address(args.lan_ip.strip()))
        except ValueError:
            parser.error("--lan-ip must be a valid IPv4 or IPv6 address")

    _configure_logging(args.verbose)
    if sys.stdout is not None and hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, OSError, ValueError):
            pass

    try:
        asyncio.run(_run(args))
    except KeyboardInterrupt:
        if sys.stdout is not None:
            print("\nArrêt de AneDisplay.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
