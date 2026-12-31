"""Standalone executable entrypoint for AneDisplay.

Starts with local self-signed HTTPS enabled by default so camera streaming,
motion video recording, and WebAPK installation work out of the box.
"""
from __future__ import annotations

import logging
import sys
from logging.handlers import RotatingFileHandler

from server.config import DEFAULT_DATA_DIR
from server.main import main

log = logging.getLogger("anedisplay.launcher")

if __name__ == "__main__":
    if getattr(sys, "frozen", False):
        log_file = DEFAULT_DATA_DIR / "anedisplay.log"
        handler = RotatingFileHandler(
            str(log_file),
            maxBytes=2 * 1024 * 1024,
            backupCount=2,
            encoding="utf-8",
        )
        logging.basicConfig(
            handlers=[handler],
            level=logging.INFO,
            format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        )

    args = sys.argv[1:]
    if "--https" not in args and "--http" not in args:
        args = ["--https"] + args
    else:
        args = [a for a in args if a != "--http"]

    try:
        raise SystemExit(main(args))
    except OSError as exc:
        log.exception("AneDisplay failed to bind or start")
        if getattr(exc, "winerror", None) == 10048 or getattr(exc, "errno", None) == 10048:
            print("\n[INFO] Le port est deja utilise (AneDisplay est probablement deja lance).")
        else:
            print(f"\n[ERREUR] {exc}")
        if sys.stdin and sys.stdin.isatty():
            try:
                input("\nAppuyez sur Entree pour fermer...")
            except EOFError:
                pass
        raise SystemExit(1)
    except Exception as exc:
        log.exception("Unhandled AneDisplay error")
        print(f"\n[ERREUR] {exc}")
        if sys.stdin and sys.stdin.isatty():
            try:
                input("\nAppuyez sur Entree pour fermer...")
            except EOFError:
                pass
        raise SystemExit(1)
