from __future__ import annotations

import hashlib
import hmac
import ipaddress
import json
import os
import re
import secrets
import socket
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


def get_bundle_root() -> Path:
    """Read-only app assets root (web/, bridge/FieldBridge.exe)."""
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)  # type: ignore[attr-defined]
    return Path(__file__).resolve().parent.parent


def get_data_dir() -> Path:
    """Writable data directory (config.json, annonces/, recordings/, certs/)."""
    if getattr(sys, "frozen", False):
        appdata = os.environ.get("APPDATA")
        base = Path(appdata) if appdata else Path.home() / "AppData" / "Roaming"
        data_dir = base / "AneDisplay"
        data_dir.mkdir(parents=True, exist_ok=True)
        return data_dir
    return Path(__file__).resolve().parent.parent


DEFAULT_ROOT = get_bundle_root()
DEFAULT_DATA_DIR = get_data_dir()
DEFAULT_CONFIG_PATH = DEFAULT_DATA_DIR / "config.json"

VALID_LANGUAGES = ("fr", "en", "ar")
VALID_PHONE_FORMATS = ("auto-dz", "2-2-2-2-2", "3-2-2-2", "raw")
VALID_PHONE_SEPARATORS = ("-", " ")
VALID_THEMES = ("dark", "light")
VALID_CAMERA_FACINGS = ("user", "environment")
VALID_CAMERA_WIDTHS = (320, 480, 640, 1280, 1920)
VALID_CAMERA_SENSITIVITIES = ("low", "medium", "high")

ANNONCE_ID_RE = re.compile(r"^[A-Za-z0-9]{4,32}$")
DISPLAY_TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{12,64}$")
PIN_PLAIN_RE = re.compile(r"^[0-9]{4,8}$")
PIN_HASH_RE = re.compile(r"^pbkdf2_sha256\$([0-9]{5,7})\$([0-9a-f]{32})\$([0-9a-f]{64})$")
PIN_PBKDF2_ITERATIONS = 200_000


def hash_secret_pin(pin: str) -> str:
    """Hash a 4-8 ASCII digit PIN with a random 128-bit salt using PBKDF2-HMAC-SHA256."""
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt, PIN_PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PIN_PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_pin_against_stored(candidate: str, stored: str) -> bool:
    """Verify a candidate PIN in constant time against a stored hash (or legacy plaintext)."""
    if not candidate or not stored:
        return False
    m = PIN_HASH_RE.fullmatch(stored)
    if m:
        try:
            iterations = int(m.group(1))
            if not (10_000 <= iterations <= 2_000_000):
                return False
            salt = bytes.fromhex(m.group(2))
            expected = bytes.fromhex(m.group(3))
        except ValueError:
            return False
        actual = hashlib.pbkdf2_hmac("sha256", candidate.encode("utf-8"), salt, iterations)
        return hmac.compare_digest(actual, expected)
    if PIN_PLAIN_RE.fullmatch(stored):
        return hmac.compare_digest(candidate.encode("utf-8"), stored.encode("utf-8"))
    return False


def _as_strict_int(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, str):
        s = value.strip()
        if s.isascii() and (s.isdigit() or (s.startswith("-") and s[1:].isdigit())):
            return int(s)
    return None


@dataclass
class DisplayConfig:
    language: str = "fr"
    phone_format: str = "auto-dz"
    phone_separator: str = "-"
    theme: str = "dark"
    oled_drift: bool = True
    auto_clear_seconds: int = 0
    paused: bool = False
    display_token: str = field(default_factory=lambda: secrets.token_urlsafe(18))
    secret_pin: str = ""
    display_locked: bool = False
    annonce_enabled: bool = True
    annonce_height: int = 22
    annonce_interval: int = 6
    annonce_images: list[str] = field(default_factory=list)
    annonce_version: int = 0
    camera_enabled: bool = False
    camera_facing: str = "user"
    camera_fps: int = 2
    camera_width: int = 480
    camera_record_motion: bool = True
    camera_sensitivity: str = "medium"
    camera_cooldown_seconds: int = 6
    camera_max_clips: int = 200

    def to_dict(self) -> dict[str, Any]:
        return {
            "language": self.language,
            "phone_format": self.phone_format,
            "phone_separator": self.phone_separator,
            "theme": self.theme,
            "oled_drift": self.oled_drift,
            "auto_clear_seconds": self.auto_clear_seconds,
            "paused": self.paused,
            "display_token": self.display_token,
            "secret_pin": self.secret_pin,
            "display_locked": self.display_locked,
            "annonce_enabled": self.annonce_enabled,
            "annonce_height": self.annonce_height,
            "annonce_interval": self.annonce_interval,
            "annonce_images": list(self.annonce_images),
            "annonce_version": self.annonce_version,
            "camera_enabled": self.camera_enabled,
            "camera_facing": self.camera_facing,
            "camera_fps": self.camera_fps,
            "camera_width": self.camera_width,
            "camera_record_motion": self.camera_record_motion,
            "camera_sensitivity": self.camera_sensitivity,
            "camera_cooldown_seconds": self.camera_cooldown_seconds,
            "camera_max_clips": self.camera_max_clips,
        }

    def to_public_admin_dict(self) -> dict[str, Any]:
        data = self.to_dict()
        data.pop("secret_pin", None)
        data["has_secret_pin"] = bool(self.secret_pin)
        return data

    def to_display_settings(self) -> dict[str, Any]:
        return {
            "language": self.language,
            "phoneFormat": self.phone_format,
            "phoneSeparator": self.phone_separator,
            "theme": self.theme,
            "oledDrift": self.oled_drift,
            "hasSecretPin": bool(self.secret_pin),
            "locked": self.display_locked,
            "annonceEnabled": self.annonce_enabled,
            "annonceHeight": self.annonce_height,
            "annonceInterval": self.annonce_interval,
            "annonceImages": list(self.annonce_images),
            "annonceVersion": self.annonce_version,
            "cameraEnabled": self.camera_enabled,
            "cameraFacing": self.camera_facing,
            "cameraFps": self.camera_fps,
            "cameraWidth": self.camera_width,
            "cameraRecordMotion": self.camera_record_motion,
            "cameraSensitivity": self.camera_sensitivity,
            "cameraCooldownSeconds": self.camera_cooldown_seconds,
        }

    def apply_updates(self, updates: dict[str, Any]) -> None:
        if "language" in updates and updates["language"] in VALID_LANGUAGES:
            self.language = str(updates["language"])
        if "phone_format" in updates and updates["phone_format"] in VALID_PHONE_FORMATS:
            self.phone_format = str(updates["phone_format"])
        if "phone_separator" in updates and updates["phone_separator"] in VALID_PHONE_SEPARATORS:
            self.phone_separator = str(updates["phone_separator"])
        if "theme" in updates and updates["theme"] in VALID_THEMES:
            self.theme = str(updates["theme"])
        if "oled_drift" in updates and isinstance(updates["oled_drift"], bool):
            self.oled_drift = updates["oled_drift"]
        if "paused" in updates and isinstance(updates["paused"], bool):
            self.paused = updates["paused"]
        if "auto_clear_seconds" in updates:
            sec = _as_strict_int(updates["auto_clear_seconds"])
            if sec is not None:
                self.auto_clear_seconds = max(0, min(300, sec))
        if "display_locked" in updates and isinstance(updates["display_locked"], bool):
            self.display_locked = updates["display_locked"]
        if "annonce_enabled" in updates and isinstance(updates["annonce_enabled"], bool):
            self.annonce_enabled = updates["annonce_enabled"]
        if "annonce_height" in updates:
            pct = _as_strict_int(updates["annonce_height"])
            if pct is not None:
                self.annonce_height = max(10, min(40, pct))
        if "annonce_interval" in updates:
            sec = _as_strict_int(updates["annonce_interval"])
            if sec is not None:
                self.annonce_interval = max(2, min(60, sec))
        if "annonce_images" in updates and isinstance(updates["annonce_images"], list):
            clean_ids: list[str] = []
            for item in updates["annonce_images"]:
                if not isinstance(item, str):
                    continue
                s = item.strip()
                if ANNONCE_ID_RE.fullmatch(s) and s not in clean_ids:
                    clean_ids.append(s)
            self.annonce_images = clean_ids
        if "annonce_version" in updates:
            ver = _as_strict_int(updates["annonce_version"])
            if ver is not None:
                self.annonce_version = max(0, ver)
        if "camera_enabled" in updates and isinstance(updates["camera_enabled"], bool):
            self.camera_enabled = updates["camera_enabled"]
        if "camera_facing" in updates and updates["camera_facing"] in VALID_CAMERA_FACINGS:
            self.camera_facing = str(updates["camera_facing"])
        if "camera_fps" in updates:
            fps = _as_strict_int(updates["camera_fps"])
            if fps is not None:
                self.camera_fps = max(1, min(5, fps))
        if "camera_width" in updates:
            w = _as_strict_int(updates["camera_width"])
            if w in VALID_CAMERA_WIDTHS:
                self.camera_width = w
        if "camera_record_motion" in updates and isinstance(updates["camera_record_motion"], bool):
            self.camera_record_motion = updates["camera_record_motion"]
        if "camera_sensitivity" in updates and updates["camera_sensitivity"] in VALID_CAMERA_SENSITIVITIES:
            self.camera_sensitivity = str(updates["camera_sensitivity"])
        if "camera_cooldown_seconds" in updates:
            cd = _as_strict_int(updates["camera_cooldown_seconds"])
            if cd is not None:
                self.camera_cooldown_seconds = max(3, min(30, cd))
        if "camera_max_clips" in updates:
            mc = _as_strict_int(updates["camera_max_clips"])
            if mc is not None:
                self.camera_max_clips = max(10, min(1000, mc))
        if "secret_pin" in updates:
            raw_pin = updates["secret_pin"]
            if isinstance(raw_pin, str):
                pin = raw_pin.strip()
                if pin == "":
                    self.secret_pin = ""
                elif PIN_PLAIN_RE.fullmatch(pin):
                    self.secret_pin = hash_secret_pin(pin)

    def verify_secret_pin(self, candidate: str) -> bool:
        return verify_pin_against_stored(candidate, self.secret_pin)

    def rotate_token(self) -> str:
        self.display_token = secrets.token_urlsafe(18)
        return self.display_token


def load_config(path: Path = DEFAULT_CONFIG_PATH) -> DisplayConfig:
    if not path.exists():
        cfg = DisplayConfig()
        save_config(cfg, path)
        return cfg
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            return DisplayConfig()
    except (OSError, json.JSONDecodeError):
        return DisplayConfig()

    cfg = DisplayConfig()
    cfg.apply_updates(raw)
    raw_pin = raw.get("secret_pin")
    if isinstance(raw_pin, str) and PIN_HASH_RE.fullmatch(raw_pin.strip()):
        cfg.secret_pin = raw_pin.strip()
    tok = raw.get("display_token")
    if isinstance(tok, str) and DISPLAY_TOKEN_RE.fullmatch(tok):
        cfg.display_token = tok
    return cfg


def save_config(cfg: DisplayConfig, path: Path = DEFAULT_CONFIG_PATH) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(cfg.to_dict(), ensure_ascii=False, indent=2)
    fd, tmp_name = tempfile.mkstemp(prefix=".cfg_", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(payload)
        os.replace(tmp_name, path)
    finally:
        if os.path.exists(tmp_name):
            try:
                os.unlink(tmp_name)
            except OSError:
                pass


def is_loopback_ip(ip_str: str | None) -> bool:
    if not ip_str:
        return False
    clean = ip_str.split("%", 1)[0].strip()
    try:
        addr = ipaddress.ip_address(clean)
    except ValueError:
        return False
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped:
        addr = addr.ipv4_mapped
    return addr.is_loopback


def is_allowed_lan_ip(ip_str: str | None) -> bool:
    if not ip_str:
        return False
    clean = ip_str.split("%", 1)[0].strip()
    try:
        addr = ipaddress.ip_address(clean)
    except ValueError:
        return False
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped:
        addr = addr.ipv4_mapped
    return addr.is_loopback or addr.is_private or addr.is_link_local


def list_lan_ipv4_candidates() -> list[str]:
    ips: list[str] = []
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            primary = s.getsockname()[0]
            if primary and not primary.startswith(("127.", "169.254.")):
                ips.append(primary)
    except OSError:
        pass

    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            raw_ip = info[4][0]
            if not isinstance(raw_ip, str):
                continue
            if raw_ip and not raw_ip.startswith(("127.", "169.254.")) and raw_ip not in ips:
                ips.append(raw_ip)
    except OSError:
        pass

    def score(ip: str) -> tuple[int, str]:
        if ip.startswith("192.168.56."):
            return (3, ip)
        if ip.startswith("172.") and 16 <= int(ip.split(".")[1]) <= 31:
            return (2, ip)
        if ip.startswith("192.168."):
            return (0, ip)
        if ip.startswith("10."):
            return (1, ip)
        return (4, ip)

    return sorted(ips, key=score)


def pick_lan_ipv4() -> str:
    candidates = list_lan_ipv4_candidates()
    return candidates[0] if candidates else "127.0.0.1"


def _atomic_write_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".ad_", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(data)
        os.replace(tmp_name, path)
    finally:
        if os.path.exists(tmp_name):
            try:
                os.unlink(tmp_name)
            except OSError:
                pass


def ensure_self_signed_cert(cert_dir: Path, lan_ip: str) -> tuple[Path, Path]:
    """Generate a local SAN TLS certificate via installed `cryptography` (for --https)."""
    import datetime

    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID

    cert_dir.mkdir(parents=True, exist_ok=True)
    cert_path = cert_dir / "anedisplay-cert.pem"
    key_path = cert_dir / "anedisplay-key.pem"
    now = datetime.datetime.now(datetime.UTC)

    lan_ip_objs: list[ipaddress.IPv4Address | ipaddress.IPv6Address] = []
    for raw_ip in [lan_ip, *list_lan_ipv4_candidates()]:
        try:
            addr = ipaddress.ip_address(raw_ip)
        except ValueError:
            continue
        if addr != ipaddress.IPv4Address("127.0.0.1") and addr not in lan_ip_objs:
            lan_ip_objs.append(addr)

    if cert_path.exists() and key_path.exists() and not cert_path.is_symlink() and not key_path.is_symlink():
        try:
            existing = x509.load_pem_x509_certificate(cert_path.read_bytes())
            key_data = serialization.load_pem_private_key(key_path.read_bytes(), password=None)
            valid_window = (
                existing.not_valid_before_utc <= now
                and existing.not_valid_after_utc > now + datetime.timedelta(days=7)
            )
            san_ok = True
            if lan_ip_objs:
                try:
                    san = existing.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
                    existing_ips = set(san.get_values_for_type(x509.IPAddress))
                    san_ok = all(addr in existing_ips for addr in lan_ip_objs)
                except x509.ExtensionNotFound:
                    san_ok = False
            key_matches = (
                existing.public_key().public_bytes(
                    serialization.Encoding.DER,
                    serialization.PublicFormat.SubjectPublicKeyInfo,
                )
                == key_data.public_key().public_bytes(
                    serialization.Encoding.DER,
                    serialization.PublicFormat.SubjectPublicKeyInfo,
                )
            )
            if valid_window and san_ok and key_matches:
                return cert_path, key_path
        except (OSError, ValueError, TypeError):
            pass

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    subject = issuer = x509.Name([
        x509.NameAttribute(NameOID.COMMON_NAME, "AneDisplay Local Server"),
    ])
    sans: list[x509.GeneralName] = [
        x509.DNSName("localhost"),
        x509.IPAddress(ipaddress.IPv4Address("127.0.0.1")),
    ]
    for addr in lan_ip_objs:
        sans.append(x509.IPAddress(addr))

    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(minutes=5))
        .not_valid_after(now + datetime.timedelta(days=825))
        .add_extension(x509.SubjectAlternativeName(sans), critical=False)
        .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
        .sign(key, hashes.SHA256())
    )

    _atomic_write_bytes(
        key_path,
        key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.TraditionalOpenSSL,
            encryption_algorithm=serialization.NoEncryption(),
        ),
    )
    _atomic_write_bytes(cert_path, cert.public_bytes(serialization.Encoding.PEM))
    return cert_path, key_path
