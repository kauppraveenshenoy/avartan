"""Shared test fixtures, seeded identity constants, milestone gating, and media helpers."""

from __future__ import annotations

import base64
import functools
import os
import struct
import unittest
import zlib
from pathlib import Path
from typing import Any, Callable, TypeVar

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_PASSWORD = "avartan2026"
CHROME_PATH = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")

SUBDOMAIN_CONTEXTS: list[tuple[str, str, str]] = [
    ("avartan.in", "/", "hub"),
    ("saosc.avartan.in", "/saosc", "saosc"),
    ("lakshya.avartan.in", "/lakshya", "lakshya"),
    ("parallax.avartan.in", "/parallax", "parallax"),
    ("alumni.avartan.in", "/alumni", "alumni"),
]

CLUB_SLUGS = ("saosc", "lakshya", "parallax")

SEEDED_USERS: dict[str, dict[str, Any]] = {
    "hod": {
        "name": "Dr. Praveen Shenoy",
        "email": "hod.aero@sitmng.ac.in",
        "usn": "FAC-AERO-01",
        "alumni_reg_no": "",
        "role": "hod",
    },
    "saosc_lead": {
        "name": "Karthik Nayak",
        "email": "karthik.saosc@sitmng.ac.in",
        "usn": "4SN23AE014",
        "alumni_reg_no": "",
        "role": "student",
        "club": "saosc",
    },
    "lakshya_lead": {
        "name": "Ananya Shetty",
        "email": "ananya.lakshya@sitmng.ac.in",
        "usn": "4SN23AE007",
        "alumni_reg_no": "",
        "role": "student",
        "club": "lakshya",
    },
    "parallax_lead": {
        "name": "Rohan Kulal",
        "email": "rohan.parallax@sitmng.ac.in",
        "usn": "4SN24AE029",
        "alumni_reg_no": "",
        "role": "student",
        "club": "parallax",
    },
    "grad_custodian": {
        "name": "Nikhil Hegde",
        "email": "nikhil.grad@sitmng.ac.in",
        "usn": "4SN22AE021",
        "alumni_reg_no": "",
        "role": "student",
        "batch_year": 2026,
        "club": "saosc",
    },
    "saosc_member": {
        "name": "Shreya Poojary",
        "email": "shreya.saosc@sitmng.ac.in",
        "usn": "4SN24AE032",
        "alumni_reg_no": "",
        "role": "student",
        "club": "saosc",
    },
    "lakshya_member": {
        "name": "Aditya Kini",
        "email": "aditya.lakshya@sitmng.ac.in",
        "usn": "4SN24AE004",
        "alumni_reg_no": "",
        "role": "student",
        "club": "lakshya",
    },
    "student_nonmember": {
        "name": "Meghana Bhat",
        "email": "meghana.student@sitmng.ac.in",
        "usn": "4SN24AE018",
        "alumni_reg_no": "",
        "role": "student",
    },
    "alumnus_deepak": {
        "name": "Deepak M. K.",
        "email": "deepak.alumni@aerospace.in",
        "usn": "4SN15AE011",
        "alumni_reg_no": "AVT-ALM-2019-001",
        "role": "alumni",
    },
    "alumnus_sanjana": {
        "name": "Sanjana Pai",
        "email": "sanjana.alumni@uavtech.in",
        "usn": "4SN17AE033",
        "alumni_reg_no": "AVT-ALM-2021-002",
        "role": "alumni",
    },
    "alumnus_varun": {
        "name": "Varun Acharya",
        "email": "varun.alumni@xrflight.io",
        "usn": "4SN18AE042",
        "alumni_reg_no": "AVT-ALM-2022-003",
        "role": "alumni",
    },
    "alumnus_aishwarya": {
        "name": "Aishwarya Rao",
        "email": "aishwarya.alumni@nal-aero.in",
        "usn": "4SN14AE005",
        "alumni_reg_no": "AVT-ALM-2018-004",
        "role": "alumni",
    },
    "alumnus_nikhil": {
        "name": "Nikhil Kulkarni",
        "email": "nikhil.alumni@skyroot-prop.in",
        "usn": "4SN16AE022",
        "alumni_reg_no": "AVT-ALM-2020-005",
        "role": "alumni",
    },
    "alumnus_meera": {
        "name": "Meera Hegde",
        "email": "meera.alumni@tum-flight.de",
        "usn": "4SN19AE019",
        "alumni_reg_no": "AVT-ALM-2023-006",
        "role": "alumni",
    },
}

SEEDED_ASSET_TAGS = {
    "saosc_open": "SAOSC-PIT-03",
    "saosc_open_serial": "SN-MS45-25-002",
    "saosc_issued_serial": "SN-PX6C-25-001",
    "saosc_restricted": "SAOSC-GPS-02",
    "saosc_overdue_imu": "SAOSC-IMU-04",
    "lakshya_open": "LAK-ALT-03",
    "lakshya_controlled": "LAK-PRG-02",
    "lakshya_inducted": "LAK-ALM-001",
    "parallax_vr1": "PAR-VR-01",
    "parallax_vr2": "PAR-VR-02",
    "parallax_inducted": "PAR-ALM-001",
}

SEEDED_CODES = {
    "comp_open_saosc": "AVT-COMP-001",
    "comp_open_lakshya": "AVT-COMP-002",
    "comp_open_parallax": "AVT-COMP-003",
    "comp_intransit": "AVT-COMP-004",
    "comp_joint_procured": "AVT-COMP-007",
    "comp_voluntary": "AVT-GIFT-001",
    "req_saosc": "REQ-SAOSC-001",
    "req_lakshya": "REQ-LAK-001",
    "qa_published": "QA-2026-001",
    "qa_pending": "QA-2026-005",
    "idt_step1": "SIDE-2026-SIT-AE-001",
    "idt_step4": "SIDE-2026-SIT-AE-005",
}


def get_target_milestone() -> str:
    return os.environ.get("AVARTAN_E2E_TARGET_MILESTONE", "all").strip().lower() or "all"


def should_skip_browser() -> bool:
    return os.environ.get("AVARTAN_E2E_SKIP_BROWSER", "").strip().lower() in ("1", "true", "yes")


_F = TypeVar("_F", bound=Callable[..., Any])


def milestone_target(milestone: str) -> Callable[[_F], _F]:
    """Tag a test for milestone M1/M2/M3 and skip cleanly when AVARTAN_E2E_TARGET_MILESTONE=baseline."""
    tag = milestone.strip().upper()
    if tag not in ("M1", "M2", "M3"):
        raise ValueError(f"Unsupported milestone tag: {milestone}")

    def decorator(func: _F) -> _F:
        setattr(func, "_milestone_target", tag)

        @functools.wraps(func)
        def wrapper(*args: Any, **kwargs: Any) -> Any:
            if get_target_milestone() == "baseline":
                raise unittest.SkipTest(f"Skipped [{tag}] target under --target-milestone baseline")
            return func(*args, **kwargs)

        setattr(wrapper, "_milestone_target", tag)
        return wrapper  # type: ignore[return-value]

    return decorator


def requires_browser(func: _F) -> _F:
    """Skip browser tests cleanly when --skip-browser is active or Chrome binary is absent."""
    setattr(func, "_requires_browser", True)

    @functools.wraps(func)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        if should_skip_browser():
            raise unittest.SkipTest("Skipped browser test (--skip-browser / AVARTAN_E2E_SKIP_BROWSER=1)")
        if not CHROME_PATH.is_file():
            raise unittest.SkipTest(f"Google Chrome binary not found at {CHROME_PATH}")
        return func(*args, **kwargs)

    setattr(wrapper, "_requires_browser", True)
    return wrapper  # type: ignore[return-value]


def make_sample_pdf_bytes(label: str = "Avartan Component Purchase Bill") -> bytes:
    safe_label = label.replace("(", "[").replace(")", "]").encode("ascii", "ignore")
    stream = b"BT /F1 12 Tf 40 720 Td (" + safe_label + b") Tj ET\n"
    return (
        b"%PDF-1.4\n"
        b"1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n"
        b"2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n"
        b"3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>endobj\n"
        b"4 0 obj<< /Length " + str(len(stream)).encode("ascii") + b" >>stream\n"
        + stream
        + b"endstream\nendobj\n"
        b"trailer<< /Root 1 0 R >>\n%%EOF\n"
    )


def make_sample_pdf_b64(label: str = "Avartan Component Purchase Bill") -> str:
    return base64.b64encode(make_sample_pdf_bytes(label)).decode("ascii")


def make_sample_png_bytes() -> bytes:
    """Create a valid minimal 2x2 RGBA PNG image using Python stdlib zlib/struct only."""

    def _chunk(ctype: bytes, data: bytes) -> bytes:
        body = ctype + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", 2, 2, 8, 6, 0, 0, 0)
    raw_rows = b"\x00\x0f\x2b\x57\xff\x0f\x2b\x57\xff\x00\x38\xbd\xf8\xff\x38\xbd\xf8\xff"
    idat = zlib.compress(raw_rows)
    return b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", ihdr) + _chunk(b"IDAT", idat) + _chunk(b"IEND", b"")


def make_sample_png_b64() -> str:
    return base64.b64encode(make_sample_png_bytes()).decode("ascii")
