# -*- mode: python ; coding: utf-8 -*-
from pathlib import Path

ROOT = Path(SPECPATH).resolve().parent

a = Analysis(
    [str(ROOT / "packaging" / "launcher.py")],
    pathex=[str(ROOT)],
    binaries=[
        (str(ROOT / "bridge" / "FieldBridge.exe"), "bridge"),
    ],
    datas=[
        (str(ROOT / "web"), "web"),
        (str(ROOT / "brand" / "anesolutions.ico"), "brand"),
    ],
    hiddenimports=[
        "aiohttp",
        "cryptography",
        "server.app",
        "server.bridge_client",
        "server.camera",
        "server.config",
        "server.main",
        "server.qr",
        "server.state",
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["tkinter", "unittest", "pytest"],
    noarchive=False,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="AneDisplayServer",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    icon=str(ROOT / "brand" / "anesolutions.ico"),
    console=False,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name="AneDisplay",
)
