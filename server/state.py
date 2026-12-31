from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from typing import Any

from .config import DisplayConfig

# Arabic-Indic, Extended Arabic-Indic, and fullwidth digits/punctuation -> ASCII
_CHAR_NORM_TABLE = str.maketrans(
    "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹０１２３４５６７８９＋－（）．‐‑‒–—−\u00a0\u202f\u2007",
    "012345678901234567890123456789+-().------   ",
)
# Strip C0/DEL/C1 controls, zero-width, soft-hyphen, CGJ, ALM (\u061c), bidi isolates/overrides, BOM, object replacement
_CONTROL_STRIP_RE = re.compile(
    r"[\x00-\x1f\x7f-\x9f\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\ufffc]"
)

MAX_FIELD_KEY_LEN = 256
MAX_RAW_VALUE_LEN = 2048
MAX_PROCESS_LEN = 128
MAX_CONTROL_LEN = 64

# Allowed characters when typing a pure phone number live
_PHONE_ONLY_CHARS_RE = re.compile(r"^[0-9+\-.()\s]+$")
_DECIMAL_RE = re.compile(r"^[+-]?0?\.\d+$|^\+\d+\.\d+$")
_DATE_RE = re.compile(r"^\d{2}[-.]\d{2}[-.](?:19|20)\d{2}$")
_ALL_ZEROS_RE = re.compile(r"^0{3,}$")

_BARE_DZ_PREFIX_RE = re.compile(r"^2130*[234567]")
# Phone + trailing amount in a single field (e.g. "0666856060 500" or "0666856060 - 500")
_DZ_COMPLETE_WITH_TAIL_RE = re.compile(
    r"^\s*((?:\+?213[\s.\-()]{0,3}0?|00213[\s.\-()]{0,3}0?|0)(?:[567](?:[\s.\-()]*\d){8}|[234]\d(?:[\s.\-()]*\d){6}))(?:[\s\-]+\d+)+$"
)
_PLUS_AMOUNT_DELTA_RE = re.compile(r"^\+[1-9]0{2,6}$")
_UNSPACED_SHORT_CC_RE = re.compile(r"^\+[17]\d{0,6}$")

# ITU calling code -> (ISO2, French name, English name, Arabic name)
COUNTRY_CODES: dict[str, tuple[str, str, str, str]] = {
    "213": ("DZ", "Algérie", "Algeria", "الجزائر"),
    "216": ("TN", "Tunisie", "Tunisia", "تونس"),
    "212": ("MA", "Maroc", "Morocco", "المغرب"),
    "218": ("LY", "Libye", "Libya", "ليبيا"),
    "221": ("SN", "Sénégal", "Senegal", "السنغال"),
    "222": ("MR", "Mauritanie", "Mauritania", "موريتانيا"),
    "223": ("ML", "Mali", "Mali", "مالي"),
    "224": ("GN", "Guinée", "Guinea", "غينيا"),
    "225": ("CI", "Côte d'Ivoire", "Ivory Coast", "ساحل العاج"),
    "226": ("BF", "Burkina Faso", "Burkina Faso", "بوركينا فاسو"),
    "227": ("NE", "Niger", "Niger", "النيجر"),
    "228": ("TG", "Togo", "Togo", "توغو"),
    "229": ("BJ", "Bénin", "Benin", "بنين"),
    "237": ("CM", "Cameroun", "Cameroon", "الكاميرون"),
    "242": ("CG", "Congo", "Congo", "الكونغو"),
    "243": ("CD", "RD Congo", "DR Congo", "الكونغو الديمقراطية"),
    "249": ("SD", "Soudan", "Sudan", "السودان"),
    "351": ("PT", "Portugal", "Portugal", "البرتغال"),
    "961": ("LB", "Liban", "Lebanon", "لبنان"),
    "962": ("JO", "Jordanie", "Jordan", "الأردن"),
    "963": ("SY", "Syrie", "Syria", "سوريا"),
    "964": ("IQ", "Irak", "Iraq", "العراق"),
    "965": ("KW", "Koweït", "Kuwait", "الكويت"),
    "966": ("SA", "Arabie saoudite", "Saudi Arabia", "السعودية"),
    "968": ("OM", "Oman", "Oman", "عُمان"),
    "970": ("PS", "Palestine", "Palestine", "فلسطين"),
    "971": ("AE", "Émirats arabes unis", "UAE", "الإمارات"),
    "973": ("BH", "Bahreïn", "Bahrain", "البحرين"),
    "974": ("QA", "Qatar", "Qatar", "قطر"),
    "20": ("EG", "Égypte", "Egypt", "مصر"),
    "27": ("ZA", "Afrique du Sud", "South Africa", "جنوب أفريقيا"),
    "30": ("GR", "Grèce", "Greece", "اليونان"),
    "31": ("NL", "Pays-Bas", "Netherlands", "هولندا"),
    "32": ("BE", "Belgique", "Belgium", "بلجيكا"),
    "33": ("FR", "France", "France", "فرنسا"),
    "34": ("ES", "Espagne", "Spain", "إسبانيا"),
    "39": ("IT", "Italie", "Italy", "إيطاليا"),
    "41": ("CH", "Suisse", "Switzerland", "سويسرا"),
    "43": ("AT", "Autriche", "Austria", "النمسا"),
    "44": ("GB", "Royaume-Uni", "United Kingdom", "المملكة المتحدة"),
    "45": ("DK", "Danemark", "Denmark", "الدنمارك"),
    "46": ("SE", "Suède", "Sweden", "السويد"),
    "47": ("NO", "Norvège", "Norway", "النرويج"),
    "48": ("PL", "Pologne", "Poland", "بولندا"),
    "49": ("DE", "Allemagne", "Germany", "ألمانيا"),
    "52": ("MX", "Mexique", "Mexico", "المكسيك"),
    "54": ("AR", "Argentine", "Argentina", "الأرجنتين"),
    "55": ("BR", "Brésil", "Brazil", "البرازيل"),
    "61": ("AU", "Australie", "Australia", "أستراليا"),
    "81": ("JP", "Japon", "Japan", "اليابان"),
    "82": ("KR", "Corée du Sud", "South Korea", "كوريا الجنوبية"),
    "86": ("CN", "Chine", "China", "الصين"),
    "90": ("TR", "Turquie", "Turkey", "تركيا"),
    "91": ("IN", "Inde", "India", "الهند"),
    "1": ("US", "USA / Canada", "USA / Canada", "أمريكا / كندا"),
    "7": ("RU", "Russie", "Russia", "روسيا"),
}
_COUNTRY_CODES_BY_LEN = tuple(sorted(COUNTRY_CODES.keys(), key=lambda k: (-len(k), k)))

# Algerian operator mapping by NSN first digit
DZ_OPERATORS: dict[str, tuple[str, str, str]] = {
    "5": ("ooredoo", "Ooredoo", "mobile"),
    "6": ("mobilis", "Mobilis", "mobile"),
    "7": ("djezzy", "Djezzy", "mobile"),
    "2": ("algerie_telecom", "Algérie Télécom", "landline"),
    "3": ("algerie_telecom", "Algérie Télécom", "landline"),
    "4": ("algerie_telecom", "Algérie Télécom", "landline"),
}


def normalize_digits(text: str) -> str:
    if not text:
        return ""
    # Preserve line/tab separators as spaces so multiline "phone\namount" doesn't concatenate.
    spaced = text.replace("\r", " ").replace("\n", " ").replace("\t", " ")
    return _CONTROL_STRIP_RE.sub("", spaced.translate(_CHAR_NORM_TABLE))


def _match_country_code(digits: str) -> str:
    for cc in _COUNTRY_CODES_BY_LEN:
        if digits.startswith(cc):
            return cc
    return ""


def _is_bare_dz_intl(digits: str, allow_short: bool = False) -> bool:
    if not digits.startswith("213") or not _BARE_DZ_PREFIX_RE.match(digits):
        return False
    local = digits[3:].lstrip("0")
    if not local:
        return False
    max_local = 9 if local[0] in ("5", "6", "7") else 8
    if len(local) > max_local:
        return False
    min_total = 4 if allow_short else 5
    return 5 <= len(digits) <= 14 if not allow_short else len(digits) >= min_total


def _group_digits(digits: str, sizes: tuple[int, ...], sep: str) -> str:
    parts: list[str] = []
    pos = 0
    for size in sizes:
        if pos >= len(digits):
            break
        parts.append(digits[pos:pos + size])
        pos += size
    if pos < len(digits):
        parts.append(digits[pos:])
    return sep.join(parts)


def _split_intl(text: str, digits: str) -> tuple[str, str, bool]:
    """Return (intl_cc, rest_digits, is_explicit_intl) for +, 00, or bare DZ 213 numbers."""
    has_plus = text.startswith("+")
    if has_plus:
        cc = _match_country_code(digits)
        if cc:
            return cc, digits[len(cc):], True
        return "", digits, True
    if digits.startswith("00"):
        after = digits[2:]
        cc = _match_country_code(after)
        if cc:
            return cc, after[len(cc):], True
        return "", after, True
    if _is_bare_dz_intl(digits, allow_short=False):
        return "213", digits[3:], True
    return "", digits, False


def detect_phone_meta(raw: str) -> dict[str, Any]:
    """Detect country code, Algeria operator branding (05/06/07/02-04), and completeness."""
    text = normalize_digits(raw).strip()
    empty: dict[str, Any] = {
        "countryCode": "",
        "countryIso": "",
        "countryName": "",
        "countryNameEn": "",
        "countryNameAr": "",
        "isInternational": False,
        "operatorId": "",
        "operatorName": "",
        "operatorKind": "",
        "prefix": "",
        "complete": False,
        "canonicalKey": "",
    }
    if not text:
        return empty

    digits = re.sub(r"\D", "", text)
    if not digits:
        return empty

    cc, rest, is_intl = _split_intl(text, digits)
    meta = dict(empty)
    meta["isInternational"] = is_intl

    if is_intl:
        if cc:
            iso, name_fr, name_en, name_ar = COUNTRY_CODES[cc]
            meta["countryCode"] = cc
            meta["countryIso"] = iso
            meta["countryName"] = name_fr
            meta["countryNameEn"] = name_en
            meta["countryNameAr"] = name_ar
            if cc == "213":
                local = rest.lstrip("0")
                if local:
                    first = local[0]
                    op = DZ_OPERATORS.get(first)
                    if op:
                        meta["operatorId"], meta["operatorName"], meta["operatorKind"] = op
                        meta["prefix"] = local[:2] if first in ("2", "3", "4") and len(local) >= 2 else ("0" + first)
                        expected = 9 if first in ("5", "6", "7") else 8
                        meta["complete"] = len(local) == expected
                        if len(local) >= 8:
                            meta["canonicalKey"] = "0" + local
                return meta
            full_len = len(cc) + len(rest)
            meta["operatorKind"] = "intl"
            meta["complete"] = 7 <= full_len <= 15
            if full_len >= 7:
                meta["canonicalKey"] = "+" + cc + rest
            return meta

        meta["operatorKind"] = "intl"
        meta["complete"] = 7 <= len(rest) <= 15
        if len(rest) >= 7:
            meta["canonicalKey"] = "+" + rest
        return meta

    # Local Algerian number (05/06/07 mobile or 02/03/04 landline)
    if digits.startswith("0") and len(digits) >= 2:
        second = digits[1]
        op = DZ_OPERATORS.get(second)
        if op:
            iso, name_fr, name_en, name_ar = COUNTRY_CODES["213"]
            meta["countryCode"] = "213"
            meta["countryIso"] = iso
            meta["countryName"] = name_fr
            meta["countryNameEn"] = name_en
            meta["countryNameAr"] = name_ar
            meta["operatorId"], meta["operatorName"], meta["operatorKind"] = op
            if second in ("5", "6", "7"):
                meta["prefix"] = "0" + second
                meta["complete"] = len(digits) == 10
            else:
                meta["prefix"] = digits[:3] if len(digits) >= 3 else ("0" + second)
                meta["complete"] = len(digits) == 9
            if len(digits) >= 8:
                meta["canonicalKey"] = digits
            return meta

    return meta


def format_phone(raw: str, pattern: str = "auto-dz", separator: str = "-") -> str:
    """Format a single phone number preserving leading zeros, +213/213, and non-DZ + prefixes.

    auto-dz (default):
      - Mobile (05/06/07, 10 digits): 06-66-85-60-60  (2-2-2-2-2)
      - Landline (02/03/04, 9 digits): 042-36-50-55   (3-2-2-2)
      - +213 / 00213 / bare 213: +213-6-66-85-60-60 or +213-42-36-50-55
      - International (+CC / 00CC): preserves leading '+' and groups cleanly
    Works progressively keystroke-by-keystroke while typing.
    """
    text = normalize_digits(raw).strip()
    if not text:
        return ""
    if pattern == "raw":
        return text

    digits = re.sub(r"\D", "", text)
    if not digits:
        return text

    sep = separator if separator in ("-", " ") else "-"
    cc, rest, is_intl = _split_intl(text, digits)

    if is_intl:
        if cc == "213":
            local = rest.lstrip("0")
            if not local:
                return "+213"
            if local[0] in ("5", "6", "7"):
                grouped = _group_digits(local, (1, 2, 2, 2, 2), sep)
            elif local[0] in ("2", "3", "4"):
                grouped = _group_digits(local, (2, 2, 2, 2), sep)
            else:
                grouped = _group_digits(local, (3, 3, 3, 3), sep)
            return f"+213{sep}{grouped}"

        if cc:
            if not rest:
                return f"+{cc}"
            if cc == "33":
                grouped = _group_digits(rest, (1, 2, 2, 2, 2), sep)
            elif cc in ("216", "212", "218"):
                grouped = _group_digits(rest, (2, 3, 3, 3), sep)
            elif cc == "1":
                grouped = _group_digits(rest, (3, 3, 4), sep)
            elif cc == "44":
                grouped = _group_digits(rest, (4, 6), sep)
            else:
                grouped = _group_digits(rest, (3, 3, 3, 3), sep)
            return f"+{cc}{sep}{grouped}"

        # Unknown international country code — preserve leading '+' instead of dropping it
        if not rest:
            return "+"
        return "+" + _group_digits(rest, (3, 3, 3, 3), sep)

    if pattern == "2-2-2-2-2":
        return _group_digits(digits, (2, 2, 2, 2, 2), sep)
    if pattern == "3-2-2-2":
        return _group_digits(digits, (3, 2, 2, 2), sep)

    if digits.startswith(("05", "06", "07")):
        return _group_digits(digits, (2, 2, 2, 2, 2), sep)
    if digits.startswith(("02", "03", "04")):
        return _group_digits(digits, (3, 2, 2, 2), sep)
    if digits == "0":
        return "0"
    if len(digits) <= 10:
        return _group_digits(digits, (2, 2, 2, 2, 2), sep)
    return _group_digits(digits, (3, 3, 3, 3), sep)


def extract_phone_number(raw: str) -> str | None:
    """Extract ONE phone number from a single-line phone-only text field.

    Returns:
      - ""   : the focused field is completely empty (cleared)
      - str  : a live partial/full phone number (with optional trailing amount stripped)
      - None : NOT a phone number (mixed text/chats/docs, amounts like '1000', '0', '0.5', '+500', dates, URLs)
    """
    norm = normalize_digits(raw).strip()
    if not norm:
        return ""

    # Only pure numeric/phone inputs are accepted (no mixed-text extraction from chats/docs)
    if not _PHONE_ONLY_CHARS_RE.match(norm):
        return None

    # Split phone + trailing amount (e.g. "0666856060 500" or "0666856060 - 500")
    tail_match = _DZ_COMPLETE_WITH_TAIL_RE.match(norm)
    if tail_match:
        return tail_match.group(1).strip()

    digits = re.sub(r"\D", "", norm)
    if not digits:
        return None
    if _DECIMAL_RE.match(norm) or _DATE_RE.match(norm) or _ALL_ZEROS_RE.match(digits):
        return None

    if norm.startswith("+"):
        if len(digits) < 2 or len(digits) > 15:
            return None
        if _PLUS_AMOUNT_DELTA_RE.match(norm) or _UNSPACED_SHORT_CC_RE.match(norm):
            return None
        if not _match_country_code(digits) and len(digits) < 7:
            return None
        return norm

    if digits.startswith("00"):
        if len(digits) < 4 or len(digits) > 17:
            return None
        after = digits[2:]
        if not _match_country_code(after) and len(after) < 7:
            return None
        return norm

    if norm.startswith("0"):
        if len(digits) < 2:
            return None
        second = digits[1]
        if second in ("5", "6", "7"):
            return norm if len(digits) <= 10 else None
        if second in ("2", "3", "4"):
            return norm if len(digits) <= 9 else None
        return None

    if _is_bare_dz_intl(digits, allow_short=False):
        return norm

    return None


@dataclass
class PhoneSnapshot:
    state: str = "idle"  # idle | active
    phone_raw: str = ""
    phone_display: str = ""
    operator_id: str = ""
    operator_name: str = ""
    operator_kind: str = ""
    prefix: str = ""
    country_code: str = ""
    country_iso: str = ""
    country_name: str = ""
    country_name_en: str = ""
    country_name_ar: str = ""
    is_international: bool = False
    complete: bool = False
    canonical_key: str = ""
    active_field_key: str = ""
    source_process: str = ""
    source_control: str = ""
    seq: int = 0
    clear_at: float | None = None
    updated_at: float = 0.0
    _extra: dict[str, Any] = field(default_factory=dict, repr=False)

    def _brand_dict(self) -> dict[str, Any]:
        return {
            "id": self.operator_id,
            "name": self.operator_name,
            "kind": self.operator_kind,
            "prefix": self.prefix,
        }

    def _country_dict(self) -> dict[str, Any]:
        return {
            "code": self.country_code,
            "iso": self.country_iso,
            "name": self.country_name,
            "nameEn": self.country_name_en,
            "nameAr": self.country_name_ar,
            "isInternational": self.is_international,
        }

    def to_display_payload(self, cfg: DisplayConfig) -> dict[str, Any]:
        # Hard-redact live phone data on the wire whenever the display is locked.
        if cfg.display_locked:
            return {
                "type": "display_state",
                "seq": self.seq,
                "state": "idle",
                "phone": "",
                "operator": None,
                "country": None,
                "complete": False,
                "settings": cfg.to_display_settings(),
            }
        is_active = self.state == "active" and bool(self.phone_display)
        return {
            "type": "display_state",
            "seq": self.seq,
            "state": "active" if is_active else "idle",
            "phone": self.phone_display if is_active else "",
            "operator": self._brand_dict() if (is_active and self.operator_id) else None,
            "country": self._country_dict() if (is_active and self.country_iso) else None,
            "complete": bool(is_active and self.complete),
            "settings": cfg.to_display_settings(),
        }

    def to_admin_payload(self, cfg: DisplayConfig) -> dict[str, Any]:
        is_active = self.state == "active" and bool(self.phone_display)
        return {
            "seq": self.seq,
            "state": self.state,
            "phoneRaw": self.phone_raw,
            "phoneDisplay": self.phone_display,
            "operator": self._brand_dict() if (is_active and self.operator_id) else None,
            "country": self._country_dict() if (is_active and self.country_iso) else None,
            "isInternational": bool(is_active and self.is_international),
            "complete": bool(is_active and self.complete),
            "sourceProcess": self.source_process,
            "sourceControl": self.source_control,
            "autoClearSeconds": cfg.auto_clear_seconds,
        }


class PhoneFocusStateMachine:
    """Listens to ALL focused fields on Windows and mirrors ONLY the active phone number."""

    def __init__(self, cfg: DisplayConfig, clock=time.monotonic) -> None:
        self._cfg = cfg
        self._clock = clock
        self.snap = PhoneSnapshot(updated_at=clock())
        self._suppressed_field_key: str = ""
        self._suppressed_raw: str = ""
        self._last_counted: tuple[str, str] = ("", "")

    def reformat(self, update_clear_at: bool = False) -> bool:
        """Re-apply formatting & optional auto_clear_seconds changes. Returns True if visible state changed."""
        now = self._clock()
        changed = False
        if self.snap.state == "active" and self.snap.phone_raw:
            new_display = format_phone(
                self.snap.phone_raw,
                self._cfg.phone_format,
                self._cfg.phone_separator,
            )
            meta = detect_phone_meta(self.snap.phone_raw)
            if new_display != self.snap.phone_display:
                self.snap.phone_display = new_display
                changed = True
            self._apply_meta(meta)
            if update_clear_at:
                new_clear = (now + self._cfg.auto_clear_seconds) if self._cfg.auto_clear_seconds > 0 else None
                if new_clear != self.snap.clear_at:
                    self.snap.clear_at = new_clear
                    changed = True
        if changed:
            self.snap.seq += 1
            self.snap.updated_at = now
        return changed

    def _apply_meta(self, meta: dict[str, Any]) -> None:
        self.snap.operator_id = meta["operatorId"]
        self.snap.operator_name = meta["operatorName"]
        self.snap.operator_kind = meta["operatorKind"]
        self.snap.prefix = meta["prefix"]
        self.snap.country_code = meta["countryCode"]
        self.snap.country_iso = meta["countryIso"]
        self.snap.country_name = meta["countryName"]
        self.snap.country_name_en = meta["countryNameEn"]
        self.snap.country_name_ar = meta["countryNameAr"]
        self.snap.is_international = meta["isInternational"]
        self.snap.complete = meta["complete"]
        self.snap.canonical_key = meta["canonicalKey"]

    def consume_metric_eligible(self) -> bool:
        """True once per completed phone number per field (prevents keystroke & clear-resurrect inflation)."""
        if self.snap.state != "active" or not self.snap.complete or not self.snap.canonical_key:
            return False
        key = (self.snap.active_field_key, self.snap.canonical_key)
        if key == self._last_counted:
            return False
        self._last_counted = key
        return True

    def apply_focus_event(self, evt: dict[str, Any]) -> bool:
        """Process a focus_value event from FieldBridge.exe. Returns True if display/admin changed."""
        if self._cfg.paused:
            return False
        if evt.get("isPassword"):
            return False
        if evt.get("isEditable") is False:
            return False

        now = self._clock()
        field_key = normalize_digits(str(evt.get("fieldKey") or ""))[:MAX_FIELD_KEY_LEN]
        raw_val = str(evt.get("value") or "")[:MAX_RAW_VALUE_LEN]
        proc = normalize_digits(str(evt.get("process") or ""))[:MAX_PROCESS_LEN]
        ct = normalize_digits(str(evt.get("controlType") or ""))[:MAX_CONTROL_LEN]

        extracted = extract_phone_number(raw_val)

        if extracted is None:
            return False

        if extracted == "":
            # Only clear if the user actually emptied the SAME phone field that is currently mirrored.
            if field_key and field_key == self.snap.active_field_key and self.snap.state != "idle":
                self._clear(now, suppress=False)
                return True
            if field_key and field_key == self._suppressed_field_key:
                self._suppressed_field_key = ""
                self._suppressed_raw = ""
            return False

        # Suppress unchanged re-emits of a field that was just manually cleared or auto-cleared.
        if (
            self._suppressed_field_key
            and field_key == self._suppressed_field_key
            and extracted == self._suppressed_raw
        ):
            return False

        # Value changed or focus moved to a different field -> lift suppression.
        self._suppressed_field_key = ""
        self._suppressed_raw = ""

        formatted = format_phone(extracted, self._cfg.phone_format, self._cfg.phone_separator)
        meta = detect_phone_meta(extracted)
        prev = (
            self.snap.state,
            self.snap.phone_raw,
            self.snap.phone_display,
            self.snap.operator_id,
            self.snap.country_iso,
            self.snap.complete,
            self.snap.source_process,
            self.snap.source_control,
        )

        self.snap.active_field_key = field_key
        self.snap.phone_raw = extracted
        self.snap.phone_display = formatted
        self._apply_meta(meta)
        self.snap.source_process = proc
        self.snap.source_control = ct
        self.snap.state = "active"
        self.snap.clear_at = (now + self._cfg.auto_clear_seconds) if self._cfg.auto_clear_seconds > 0 else None

        cur = (
            self.snap.state,
            self.snap.phone_raw,
            self.snap.phone_display,
            self.snap.operator_id,
            self.snap.country_iso,
            self.snap.complete,
            self.snap.source_process,
            self.snap.source_control,
        )
        if cur != prev:
            self.snap.seq += 1
            self.snap.updated_at = now
            return True
        return False

    def clear(self) -> None:
        self._clear(self._clock(), suppress=True)

    def tick(self) -> bool:
        now = self._clock()
        if self.snap.state == "active" and self.snap.clear_at is not None and now >= self.snap.clear_at:
            self._clear(now, suppress=True)
            return True
        return False

    def _clear(self, now: float, suppress: bool) -> None:
        if suppress and self.snap.active_field_key and self.snap.phone_raw:
            self._suppressed_field_key = self.snap.active_field_key
            self._suppressed_raw = self.snap.phone_raw
        else:
            self._suppressed_field_key = ""
            self._suppressed_raw = ""
        if not suppress:
            self._last_counted = ("", "")
        self.snap.state = "idle"
        self.snap.phone_raw = ""
        self.snap.phone_display = ""
        self.snap.operator_id = ""
        self.snap.operator_name = ""
        self.snap.operator_kind = ""
        self.snap.prefix = ""
        self.snap.country_code = ""
        self.snap.country_iso = ""
        self.snap.country_name = ""
        self.snap.country_name_en = ""
        self.snap.country_name_ar = ""
        self.snap.is_international = False
        self.snap.complete = False
        self.snap.canonical_key = ""
        self.snap.active_field_key = ""
        self.snap.source_process = ""
        self.snap.source_control = ""
        self.snap.clear_at = None
        self.snap.seq += 1
        self.snap.updated_at = now
