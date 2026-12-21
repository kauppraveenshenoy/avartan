"""Tier 2 institutional compliance scanners: R4 Zero-Money and R2 HoD/Faculty scoping."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from .config import REPO_ROOT

STANDALONE_INR_RE = re.compile(r"\bINR\b")
NUMERIC_RUPEE_RE = re.compile(
    r"(?i)(?:₹\s*\d|\b(?:inr|rs\.?|rupees?)\s*\d|\b\d[\d,]*(?:\.\d+)?\s*(?:inr|rupees?|rs\.?)(?=\W|$)|\b\d[\d,]*(?:\.\d+)?\s*/-(?!\d))"
)
FORBIDDEN_JSON_KEY_RE = re.compile(
    r"(?i)(?:^|_)(?:cost|price|pricing|rupee|rupees|inr|pledged_share|stipend|salary|compensation|fee|fees|budget|monetary|bounty|prize|reward)(?:_|$)"
)
MONETARY_INPUT_RE = re.compile(
    r"(?i)(?:^|[_\-\s])(?:cost|price|pricing|rupee|rupees|inr|pledged[\s_\-]share|stipend|salary|compensation|fee|fees|budget|monetary|prize|bounty)(?:$|[_\-\s])"
)
FACULTY_NAME_RE = re.compile(
    r"\b(?:Dr\.?|Prof\.?|Professor)\s+(?:[A-Z](?:\.\s*|\s+))*[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b"
)

# Documented non-financial allowlist substrings
ALLOWED_NON_FINANCIAL_PHRASES = (
    "non-monetary",
    "non monetary",
    "no monetary",
    "zero financial",
    "zero monetary",
    "wind-shear compensation",
    "mass budget",
    "link budget",
    "low-cost",
    "paid apis",
    "equipment cost details are documented exclusively",
    "equipment pricing is disclosed solely",
    "pricing disclosed exclusively",
)

# Approved backward-compatibility zero-only JSON keys
ZERO_ONLY_COMPAT_KEYS = {"estimated_cost_inr", "pledged_share_inr"}

# Allowed benign JSON keys that contain substrings from FORBIDDEN_JSON_KEY_RE
ALLOWED_BENIGN_JSON_KEYS = {
    "feedback_types",
    "alumni_feedback",
    "non_monetary_policy",
    "non_monetary_confirmed",
    "non_monetary_note",
    "non_monetary_pledge",
}

# Boolean policy keys that must always be False/0
FALSE_ONLY_POLICY_KEYS = {"monetary_donations_allowed"}

# Promotional/filler HoD strings targeted for cleanup in M1/M2
NON_FORMAL_HOD_PATTERNS = [
    re.compile(r"R&(?:amp;)?D\s+(?:collaborations\s+)?with\s+Dr\.\s*Praveen\s+Shenoy", re.IGNORECASE),
    re.compile(r"Preferred\s+Discussion\s+Slot\s+with\s+Dr\.\s*Praveen\s+Shenoy", re.IGNORECASE),
    re.compile(r"collaborate\s+with\s+Dr\.\s*Praveen\s+Shenoy", re.IGNORECASE),
    re.compile(r"Send\s+Proposal\s+to\s+Dr\.\s*Praveen\s+Shenoy", re.IGNORECASE),
    re.compile(r"Guided\s+by\s+Dr\.\s*Praveen\s+Shenoy", re.IGNORECASE),
]


def _is_allowed_faculty_match(match_text: str) -> bool:
    norm = re.sub(r"[^a-z\s]", "", match_text.lower())
    norm = re.sub(r"\b(?:dr|prof|professor)\b", "", norm).strip()
    norm = re.sub(r"\s+", " ", norm)
    if not norm:
        return True
    if "praveen shenoy" in norm:
        return True
    # Title-only phrases like "Professor Head" or "Professor Aero"
    if norm in ("head", "aero", "and", "head of"):
        return True
    return False


def _strip_allowed_phrases(text: str) -> str:
    cleaned = text
    for phrase in ALLOWED_NON_FINANCIAL_PHRASES:
        cleaned = re.sub(re.escape(phrase), " ", cleaned, flags=re.IGNORECASE)
    return cleaned


def _split_camel(text: str) -> str:
    spaced = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", text)
    return re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", spaced)


def scan_text_zero_money(text: str, location: str) -> list[str]:
    """Return hard monetary violations in user-facing text or JSON string values."""
    violations: list[str] = []
    if "₹" in text:
        violations.append(f"{location}: contains '₹'")
    if STANDALONE_INR_RE.search(text):
        violations.append(f"{location}: contains standalone 'INR'")
    stripped = _strip_allowed_phrases(text)
    m = NUMERIC_RUPEE_RE.search(stripped)
    if m:
        violations.append(f"{location}: matches currency pattern {m.group(0)!r}")
    return violations


def scan_text_faculty_names(text: str, location: str) -> list[str]:
    """Return any faculty/doctor names other than Dr. Praveen Shenoy."""
    violations: list[str] = []
    for m in FACULTY_NAME_RE.finditer(text):
        candidate = m.group(0)
        if not _is_allowed_faculty_match(candidate):
            violations.append(f"{location}: unexpected faculty/person title {candidate!r}")
    return violations


def scan_api_payload(
    payload: Any,
    context_label: str,
    *,
    forbid_hod_in_subtree: bool = False,
) -> list[str]:
    """Recursively verify zero-money rules and zero non-HoD faculty names on API JSON."""
    violations: list[str] = []

    def _walk(node: Any, path: str) -> None:
        if isinstance(node, dict):
            for k, v in node.items():
                k_str = str(k)
                k_low = k_str.lower()
                child_path = f"{path}.{k_str}"
                if k_low in ZERO_ONLY_COMPAT_KEYS:
                    if v not in (0, 0.0, "0", None):
                        violations.append(f"{child_path}: compatibility key must be 0, got {v!r}")
                elif k_low in FALSE_ONLY_POLICY_KEYS:
                    if bool(v):
                        violations.append(f"{child_path}: policy key must be False/0, got {v!r}")
                elif k_low not in ALLOWED_BENIGN_JSON_KEYS and FORBIDDEN_JSON_KEY_RE.search(k_low):
                    violations.append(f"{child_path}: forbidden monetary JSON key {k_str!r}")
                _walk(v, child_path)
        elif isinstance(node, list):
            for idx, item in enumerate(node):
                _walk(item, f"{path}[{idx}]")
        elif isinstance(node, str):
            violations.extend(scan_text_zero_money(node, path))
            violations.extend(scan_text_faculty_names(node, path))
            if forbid_hod_in_subtree and "praveen shenoy" in node.lower():
                violations.append(f"{path}: non-formal HoD mention in {context_label}: {node!r}")

    _walk(payload, context_label)
    return violations


def scan_static_frontend_and_docs(*, include_readme: bool = True) -> list[str]:
    """Scan static SPA files and README.md for R4 zero-money and R2 zero-other-faculty compliance."""
    violations: list[str] = []
    targets: list[Path] = [
        REPO_ROOT / "static" / "index.html",
        REPO_ROOT / "static" / "css" / "styles.css",
        REPO_ROOT / "static" / "manifest.webmanifest",
        REPO_ROOT / "static" / "sw.js",
    ]
    js_dir = REPO_ROOT / "static" / "js"
    if js_dir.is_dir():
        for p in sorted(js_dir.glob("*.js")):
            targets.append(p)
    if include_readme:
        targets.append(REPO_ROOT / "README.md")

    for path in targets:
        if not path.is_file():
            continue
        rel = str(path.relative_to(REPO_ROOT))
        content = path.read_text(encoding="utf-8", errors="replace")
        for lineno, line in enumerate(content.splitlines(), start=1):
            loc = f"{rel}:{lineno}"
            violations.extend(scan_text_zero_money(line, loc))
            violations.extend(scan_text_faculty_names(line, loc))
    return violations


def scan_static_non_formal_hod_mentions() -> list[str]:
    """Detect remaining promotional/non-formal HoD phrasing in frontend JS (M2 cleanup check)."""
    violations: list[str] = []
    for rel in ("static/js/app.js", "static/js/components.js", "static/js/reel_player.js"):
        p = REPO_ROOT / rel
        if not p.is_file():
            continue
        for lineno, line in enumerate(p.read_text(encoding="utf-8", errors="replace").splitlines(), start=1):
            for pat in NON_FORMAL_HOD_PATTERNS:
                if pat.search(line):
                    violations.append(f"{rel}:{lineno}: non-formal HoD phrasing matched {pat.pattern!r}")
    return violations


def scan_dom_snapshot(snapshot: dict[str, Any], view_label: str) -> tuple[list[str], int]:
    """Verify rendered browser DOM text & form fields for R4 zero-money & R2 faculty compliance."""
    violations: list[str] = []
    body_text = str(snapshot.get("text") or "")
    violations.extend(scan_text_zero_money(body_text, f"DOM({view_label})"))
    violations.extend(scan_text_faculty_names(body_text, f"DOM({view_label})"))
    for pat in NON_FORMAL_HOD_PATTERNS:
        m_hod = pat.search(body_text)
        if m_hod:
            violations.append(f"DOM({view_label}): non-formal HoD phrasing {m_hod.group(0)!r}")

    for field in snapshot.get("fields") or []:
        combined = " ".join(
            str(field.get(k) or "") for k in ("name", "id", "placeholder", "label")
        )
        normalized = _split_camel(_strip_allowed_phrases(combined))
        m = MONETARY_INPUT_RE.search(normalized)
        if m:
            violations.append(
                f"DOM({view_label}) form field {field.get('tag')}[name={field.get('name')!r}, id={field.get('id')!r}]: monetary attribute {m.group(0)!r}"
            )

    hod_count = len(re.findall(r"Praveen\s+Shenoy", body_text, flags=re.IGNORECASE))
    return violations, hod_count
