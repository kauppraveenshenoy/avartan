"""REST API handlers for Avartan — Unified Aerospace Clubs Platform (SIT)."""

from __future__ import annotations

import base64
import csv
import io
import json
import os
import re
import secrets
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

from backend import auth
from backend.db import BASE_DIR, hash_password, verify_password

UPLOADS_DIR = BASE_DIR / "static" / "uploads"

VALID_CLUBS = ("saosc", "lakshya", "parallax")
VALID_CONTRIBUTION_TYPES = (
    "Hands-On Workshop",
    "Tech Talk / Guest Lecture",
    "Project Design Review",
    "Competition Mock Jury",
    "Industry Problem Statement",
)
VALID_DELIVERY_MODES = ("On-Campus at SIT", "Live Online", "Hybrid")
VALID_COMPONENT_CATEGORIES = (
    "Sensor",
    "Actuator",
    "Avionics & Flight Controller",
    "Telemetry & RF",
    "Propulsion & Test Instrumentation",
    "XR & Computing Hardware",
    "Structural & Airframe",
)
VALID_DISPATCH_METHODS = (
    "Direct Courier Shipment",
    "Vendor Direct Delivery",
    "In-Person Campus Delivery",
    "Joint Alumni Collaboration (Single-Source Shipment)",
    "Joint Alumni Co-Pledge (Direct Vendor Procurement)",
)
VALID_SHIPMENT_STAGES = ("pledged", "procured", "in_transit", "arrived_sit", "inducted")
VALID_BADGE_TITLES = (
    "Equipment Benefactor",
    "Joint Collaboration Patron",
    "Joint Consortium Patron",
    "Laboratory Pioneer",
    "Distinguished Hardware Patron",
)
DEPARTMENT_SHIPPING_ADDRESS = {
    "recipient": "Dr. Praveen Shenoy, Professor & Head of Department",
    "department": "Department of Aeronautical Engineering",
    "institution": "Srinivas Institute of Technology",
    "street": "Valachil, Merlapadavu",
    "city_pin": "Mangaluru — 574143, Karnataka, India",
    "contact_email": "hod.aero@sitmng.ac.in",
    "hod_only_policy": "All hardware shipments must be addressed exclusively to Dr. Praveen Shenoy, Head of Department — never to individual students or club rooms.",
    "instruction": "Address all parcels strictly to Dr. Praveen Shenoy (Head of Department) only, and write your Unique Shipment Receipt Number (e.g., AVT-SHP-2026-0001) on the label for HOD receipt authentication and laboratory induction.",
}
SITMNG_IDT_PORTAL_URL = "https://sitmng.ac.in/idt/"
VALID_SIDE_STAGES = (
    "Step 1 · Problem Discovery",
    "Step 2 · Working Prototype",
    "Step 3 · IP & Research",
    "Step 4 · Venture Track",
)
VALID_IDT_FEEDBACK_TYPES = (
    "Design Validation",
    "Prototype Mentorship",
    "Field Testing Advice",
    "IP & Research Guidance",
    "Industry Connection",
)
VALID_SIDE_BADGES = (
    "Field Explorer",
    "Impact Spotter",
    "Voice Listener",
    "Verified Proof",
    "SDG Champion",
)


class APIError(Exception):
    """Structured HTTP API error."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def now_ts() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def today_str() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def _require_fields(payload: dict[str, Any], fields: list[str]) -> None:
    missing = [f for f in fields if payload.get(f) is None or str(payload.get(f)).strip() == ""]
    if missing:
        raise APIError(400, f"Missing required field(s): {', '.join(missing)}")


def _is_overdue(due_date: str | None, status: str) -> tuple[bool, int]:
    if status != "issued" or not due_date:
        return False, 0
    try:
        due = datetime.strptime(due_date[:10], "%Y-%m-%d").date()
        delta = (datetime.now().date() - due).days
        return delta > 0, max(delta, 0)
    except ValueError:
        return False, 0


def _enrich_transaction(row: sqlite3.Row) -> dict[str, Any]:
    tx = dict(row)
    overdue, days_overdue = _is_overdue(tx.get("due_date"), tx.get("status", ""))
    tx["is_overdue"] = overdue
    tx["days_overdue"] = days_overdue
    return tx


# ---------------------------------------------------------------------------
# Bootstrap & Authentication
# ---------------------------------------------------------------------------

def get_bootstrap(conn: sqlite3.Connection, user: dict[str, Any] | None, host_club: str) -> dict[str, Any]:
    clubs = []
    for c in conn.execute("SELECT * FROM clubs ORDER BY CASE slug WHEN 'saosc' THEN 1 WHEN 'lakshya' THEN 2 ELSE 3 END").fetchall():
        club_dict = dict(c)
        slug = club_dict["slug"]
        club_dict["focus_list"] = [x.strip() for x in club_dict["focus_areas"].split(",") if x.strip()]
        club_dict["member_count"] = conn.execute(
            "SELECT COUNT(*) AS cnt FROM club_memberships WHERE club_slug = ? AND status = 'active'",
            (slug,),
        ).fetchone()["cnt"]
        club_dict["asset_count"] = conn.execute(
            "SELECT COALESCE(SUM(total_qty), 0) AS cnt FROM inventory_items WHERE club_slug = ?",
            (slug,),
        ).fetchone()["cnt"]
        club_dict["active_loans"] = conn.execute(
            "SELECT COUNT(*) AS cnt FROM inventory_transactions WHERE club_slug = ? AND status = 'issued'",
            (slug,),
        ).fetchone()["cnt"]
        club_dict["open_needs"] = conn.execute(
            "SELECT COUNT(*) AS cnt FROM expertise_needs WHERE club_slug = ? AND status = 'open'",
            (slug,),
        ).fetchone()["cnt"]
        club_dict["open_component_requests"] = conn.execute(
            "SELECT COUNT(*) AS cnt FROM component_requests WHERE club_slug = ? AND approval_status = 'published' AND status IN ('open', 'pledged', 'partially_received')",
            (slug,),
        ).fetchone()["cnt"]
        clubs.append(club_dict)

    stats = {
        "clubs_count": len(clubs),
        "selected_members": conn.execute(
            "SELECT COUNT(DISTINCT user_id) AS cnt FROM club_memberships WHERE status = 'active' AND club_role IN ('club_lead', 'custodian', 'member')"
        ).fetchone()["cnt"],
        "tracked_components": conn.execute(
            "SELECT COALESCE(SUM(total_qty), 0) AS cnt FROM inventory_items"
        ).fetchone()["cnt"],
        "alumni_sessions": conn.execute(
            "SELECT COUNT(*) AS cnt FROM alumni_contributions WHERE status IN ('approved', 'completed')"
        ).fetchone()["cnt"],
        "open_alumni_needs": conn.execute(
            "SELECT COUNT(*) AS cnt FROM expertise_needs WHERE status = 'open'"
        ).fetchone()["cnt"],
        "alumni_jobs_open": conn.execute(
            "SELECT COUNT(*) AS cnt FROM alumni_job_openings WHERE status = 'open'"
        ).fetchone()["cnt"],
        "rd_collaborations_active": conn.execute(
            "SELECT COUNT(*) AS cnt FROM alumni_rd_collaborations WHERE status IN ('discussion_scheduled', 'active_collab', 'completed')"
        ).fetchone()["cnt"],
        "open_component_requests": conn.execute(
            "SELECT COUNT(*) AS cnt FROM component_requests WHERE approval_status = 'published' AND status IN ('open', 'pledged', 'partially_received')"
        ).fetchone()["cnt"],
        "received_component_contributions": conn.execute(
            "SELECT COUNT(*) AS cnt FROM component_contributions WHERE status = 'received'"
        ).fetchone()["cnt"],
        "idt_projects_count": conn.execute(
            "SELECT COUNT(*) AS cnt FROM idt_projects WHERE approval_status = 'published'"
        ).fetchone()["cnt"],
    }

    demo_accounts = []
    if os.environ.get("DISABLE_DEMO_LOGIN") != "1":
        rows = conn.execute(
            """
            SELECT u.email, u.full_name, u.usn, u.alumni_reg_no, u.global_role, u.company_or_title,
                   GROUP_CONCAT(cm.club_slug || ':' || cm.club_role, ', ') AS club_roles
            FROM users u
            LEFT JOIN club_memberships cm ON cm.user_id = u.id AND cm.status = 'active'
            WHERE u.is_active = 1
            GROUP BY u.id
            ORDER BY CASE u.global_role WHEN 'hod' THEN 1 WHEN 'faculty' THEN 2 WHEN 'student' THEN 3 ELSE 4 END, u.id
            """
        ).fetchall()
        demo_accounts = [dict(r) for r in rows]

    return {
        "host_context": host_club,
        "institution": {
            "brand": "Avartan",
            "tagline": "Orbital Revolution · Returning Cycle of Aeronautical Knowledge",
            "department": "Department of Aeronautical Engineering",
            "college": "Srinivas Institute of Technology, Mangaluru",
            "hod": "Dr. Praveen Shenoy",
            "domain": "avartan.in",
            "non_monetary_policy": "Direct In-Kind & Academic Mentorship Charter — Alumni contribute directly through laboratory components, technical workshops, career opportunities, and collaborative R&D, with no monetary transactions.",
        },
        "user": user,
        "clubs": clubs,
        "stats": stats,
        "demo_accounts": demo_accounts,
    }


def _next_alumni_reg_no(conn: sqlite3.Connection, batch_year: int | None) -> str:
    yr = batch_year or datetime.now().year
    cnt = conn.execute(
        "SELECT COUNT(*) AS cnt FROM users WHERE COALESCE(alumni_reg_no, '') != ''"
    ).fetchone()["cnt"]
    seq = cnt + 1
    while True:
        candidate = f"AVT-ALM-{yr}-{seq:03d}"
        exists = conn.execute("SELECT 1 FROM users WHERE UPPER(alumni_reg_no) = ?", (candidate.upper(),)).fetchone()
        if not exists:
            return candidate
        seq += 1


def login(conn: sqlite3.Connection, payload: dict[str, Any]) -> tuple[dict[str, Any], str]:
    _require_fields(payload, ["identifier", "password"])
    ident = str(payload["identifier"]).strip().lower()
    password = str(payload["password"])

    row = conn.execute(
        """
        SELECT * FROM users
        WHERE (LOWER(email) = ? OR LOWER(COALESCE(usn, '')) = ? OR LOWER(COALESCE(alumni_reg_no, '')) = ?)
          AND is_active = 1
        """,
        (ident, ident, ident),
    ).fetchone()
    if not row or not verify_password(password, row["password_hash"]):
        raise APIError(401, "Invalid email, USN, Alumni Registration ID, or password.")

    token = auth.create_session(conn, row["id"])
    return {"user": auth.serialize_user(conn, row)}, token


def demo_login(conn: sqlite3.Connection, payload: dict[str, Any]) -> tuple[dict[str, Any], str]:
    if os.environ.get("DISABLE_DEMO_LOGIN") == "1":
        raise APIError(403, "Preview account switching is disabled in production.")
    _require_fields(payload, ["email"])
    email = str(payload["email"]).strip().lower()
    row = conn.execute("SELECT * FROM users WHERE LOWER(email) = ? AND is_active = 1", (email,)).fetchone()
    if not row:
        raise APIError(404, "Account not found.")
    token = auth.create_session(conn, row["id"])
    return {"user": auth.serialize_user(conn, row)}, token


def register_alumni(conn: sqlite3.Connection, payload: dict[str, Any]) -> tuple[dict[str, Any], str]:
    _require_fields(payload, ["full_name", "email", "password", "batch_year", "company_or_title"])
    if not payload.get("non_monetary_pledge"):
        raise APIError(400, "Please confirm Avartan's in-kind and mentorship contribution charter.")

    email = str(payload["email"]).strip().lower()
    existing = conn.execute("SELECT id FROM users WHERE LOWER(email) = ?", (email,)).fetchone()
    if existing:
        raise APIError(409, "An account with this email already exists. Please sign in or look up your profile by email.")

    try:
        batch_year = int(payload["batch_year"])
    except (TypeError, ValueError):
        raise APIError(400, "Batch year must be a valid graduation year (e.g., 2021).")

    linkedin_raw = str(payload.get("linkedin_url", "")).strip()
    if linkedin_raw and not linkedin_raw.startswith(("https://", "http://")):
        linkedin_raw = f"https://{linkedin_raw}"

    alumni_reg_no = _next_alumni_reg_no(conn, batch_year)
    pw_hash = hash_password(str(payload["password"]))
    cur = conn.execute(
        """
        INSERT INTO users (
            email, usn, alumni_reg_no, full_name, password_hash, global_role, batch_year,
            department, company_or_title, linkedin_url, bio, is_active, created_at
        )
        VALUES (?, ?, ?, ?, ?, 'alumni', ?, 'Aeronautical Engineering', ?, ?, ?, 1, ?)
        """,
        (
            email,
            str(payload.get("usn", "")).strip().upper() or None,
            alumni_reg_no,
            str(payload["full_name"]).strip(),
            pw_hash,
            batch_year,
            str(payload["company_or_title"]).strip(),
            linkedin_raw,
            str(payload.get("bio", "")).strip(),
            now_ts(),
        ),
    )
    user_id = cur.lastrowid

    former_club = str(payload.get("former_club", "")).strip().lower()
    if former_club in VALID_CLUBS:
        conn.execute(
            """
            INSERT OR IGNORE INTO club_memberships (user_id, club_slug, club_role, status, joined_at)
            VALUES (?, ?, 'alumni_mentor', 'graduated', ?)
            """,
            (user_id, former_club, now_ts()),
        )
    conn.commit()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    token = auth.create_session(conn, user_id)
    return {
        "user": auth.serialize_user(conn, row),
        "alumni_reg_no": alumni_reg_no,
        "message": f"Registration complete. Your permanent Avartan Alumni ID is {alumni_reg_no}.",
    }, token


def lookup_alumni(conn: sqlite3.Connection, query: str | None) -> dict[str, Any]:
    """Map an Avartan Alumni Code, SIT Enrollment Number (USN), or email to a registered profile."""
    q = (query or "").strip()
    if not q:
        raise APIError(400, "Enter your Enrollment Number (USN), Avartan Alumni Code, or Email.")
    q_low = q.lower()
    row = conn.execute(
        """
        SELECT id, alumni_reg_no, full_name, email, usn, batch_year, company_or_title,
               linkedin_url, github_url, instagram_url, avatar_url, global_role
        FROM users
        WHERE is_active = 1
          AND (
            LOWER(COALESCE(alumni_reg_no, '')) = ?
            OR LOWER(email) = ?
            OR LOWER(COALESCE(usn, '')) = ?
          )
        ORDER BY CASE global_role WHEN 'alumni' THEN 1 WHEN 'student' THEN 2 ELSE 3 END
        LIMIT 1
        """,
        (q_low, q_low, q_low),
    ).fetchone()
    if not row:
        raise APIError(404, f"No registered profile found for '{q}'. Register once to receive your permanent Avartan Alumni Code.")

    reg_no = row["alumni_reg_no"] or ""
    if not reg_no and row["global_role"] == "alumni":
        reg_no = _next_alumni_reg_no(conn, row["batch_year"])
        conn.execute("UPDATE users SET alumni_reg_no = ? WHERE id = ?", (reg_no, row["id"]))
        conn.commit()

    memberships = [
        dict(m)
        for m in conn.execute(
            """
            SELECT cm.club_slug, cm.club_role, c.short_name AS club_short_name
            FROM club_memberships cm
            JOIN clubs c ON c.slug = cm.club_slug
            WHERE cm.user_id = ? AND cm.status = 'active'
            ORDER BY cm.id ASC
            """,
            (row["id"],),
        ).fetchall()
    ]

    usn_val = (row["usn"] or "").strip()
    idt_projects = [
        dict(p)
        for p in conn.execute(
            """
            SELECT id, discovery_code, title, side_stage, linked_club, approval_status
            FROM idt_projects
            WHERE student_user_id = ? OR (COALESCE(?, '') != '' AND UPPER(COALESCE(student_usn, '')) = UPPER(?))
            ORDER BY created_at DESC
            """,
            (row["id"], usn_val, usn_val),
        ).fetchall()
    ]

    return {
        "found": True,
        "profile": {
            "id": row["id"],
            "alumni_reg_no": reg_no,
            "full_name": row["full_name"],
            "email": row["email"],
            "usn": usn_val,
            "batch_year": row["batch_year"],
            "company_or_title": row["company_or_title"] or "",
            "linkedin_url": row["linkedin_url"] or "",
            "github_url": row["github_url"] or "",
            "instagram_url": row["instagram_url"] or "",
            "avatar_url": row["avatar_url"] or "",
            "global_role": row["global_role"],
            "memberships": memberships,
            "idt_projects": idt_projects,
        },
    }


def _resolve_alumni_identity(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    payload: dict[str, Any],
    org_field: str = "alumni_org",
) -> dict[str, Any]:
    """Resolve alumnus name/email/batch/org/LinkedIn from Alumni Code, USN, Email, or active session."""
    matched_user = None
    ident = str(payload.get("alumni_identifier", "")).strip().lower()
    if ident:
        matched_user = conn.execute(
            """
            SELECT * FROM users
            WHERE is_active = 1
              AND (LOWER(COALESCE(alumni_reg_no, '')) = ? OR LOWER(email) = ? OR LOWER(COALESCE(usn, '')) = ?)
            LIMIT 1
            """,
            (ident, ident, ident),
        ).fetchone()
        if not matched_user:
            raise APIError(404, f"No registered profile found for '{payload.get('alumni_identifier')}'. Please register once to receive your Avartan Alumni Code.")
    elif user and not payload.get("alumni_email"):
        matched_user = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    elif payload.get("alumni_email"):
        matched_user = conn.execute(
            "SELECT * FROM users WHERE LOWER(email) = ? AND is_active = 1",
            (str(payload["alumni_email"]).strip().lower(),),
        ).fetchone()

    explicit_org = str(payload.get(org_field) or payload.get("alumni_org") or payload.get("organization") or payload.get("company") or "").strip()
    if matched_user:
        batch_val = payload.get("alumni_batch")
        batch_int = int(batch_val) if batch_val not in (None, "") else matched_user["batch_year"]
        return {
            "user_id": matched_user["id"],
            "alumni_reg_no": matched_user["alumni_reg_no"] or "",
            "usn": matched_user["usn"] or "",
            "name": matched_user["full_name"],
            "email": matched_user["email"].lower(),
            "batch_year": batch_int,
            "org": explicit_org or matched_user["company_or_title"] or "SIT Aeronautical Engineering Alumnus",
            "linkedin_url": matched_user["linkedin_url"] or str(payload.get("alumni_linkedin", "")).strip(),
        }

    req_list = ["alumni_name", "alumni_email"]
    if org_field and not explicit_org:
        req_list.append(org_field)
    _require_fields(payload, req_list)
    batch_val = payload.get("alumni_batch")
    batch_int = int(batch_val) if batch_val not in (None, "") else None
    return {
        "user_id": user["id"] if user else None,
        "alumni_reg_no": "",
        "usn": "",
        "name": str(payload["alumni_name"]).strip(),
        "email": str(payload["alumni_email"]).strip().lower(),
        "batch_year": batch_int,
        "org": explicit_org or "SIT Aeronautical Engineering Alumnus",
        "linkedin_url": str(payload.get("alumni_linkedin", "")).strip(),
    }


def _resolve_participant_identity(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    payload: dict[str, Any],
) -> tuple[str, str, str]:
    """Resolve student or alumnus participant (name, enrollment_no/alumni_code, email) with zero re-entry."""
    ident = str(payload.get("participant_identifier") or payload.get("student_identifier") or payload.get("alumni_identifier") or "").strip().lower()
    matched = None
    if ident:
        matched = conn.execute(
            """
            SELECT * FROM users
            WHERE is_active = 1
              AND (LOWER(COALESCE(usn, '')) = ? OR LOWER(COALESCE(alumni_reg_no, '')) = ? OR LOWER(email) = ?)
            LIMIT 1
            """,
            (ident, ident, ident),
        ).fetchone()
        if not matched:
            raise APIError(404, f"No registered SIT profile found for '{ident.upper()}'. Enter your Enrollment Number (USN), Alumni Code, or Email.")
    elif user and not payload.get("usn") and not payload.get("student_name"):
        matched = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    elif payload.get("usn") and not payload.get("student_name"):
        u_key = str(payload["usn"]).strip().lower()
        matched = conn.execute(
            "SELECT * FROM users WHERE is_active = 1 AND (LOWER(COALESCE(usn, '')) = ? OR LOWER(COALESCE(alumni_reg_no, '')) = ?)",
            (u_key, u_key),
        ).fetchone()

    if matched:
        code = (matched["usn"] or matched["alumni_reg_no"] or f"SIT-{matched['id']}").upper()
        return matched["full_name"], code, matched["email"].lower()

    student_name = str(payload.get("student_name") or (user["full_name"] if user else "")).strip()
    usn = str(payload.get("usn") or (user.get("usn") or user.get("alumni_reg_no") if user else "")).strip().upper()
    email = str(payload.get("email") or (user["email"] if user else "")).strip().lower()
    if not student_name or not usn or not email:
        raise APIError(400, "Enter your Enrollment Number (USN) or Alumni Code, or provide name, USN, and email.")
    return student_name, usn, email


# ---------------------------------------------------------------------------
# Hub & Club Overviews
# ---------------------------------------------------------------------------

def get_hub_overview(conn: sqlite3.Connection, user: dict[str, Any] | None) -> dict[str, Any]:
    posts = [
        dict(r)
        for r in conn.execute(
            """
            SELECT p.*, c.short_name AS club_short_name, c.accent_color, u.full_name AS author_name
            FROM lab_progress_posts p
            JOIN clubs c ON c.slug = p.club_slug
            LEFT JOIN users u ON u.id = p.author_id
            ORDER BY p.created_at DESC
            LIMIT 12
            """
        ).fetchall()
    ]
    alumni_data = get_alumni_overview(conn, user, club_slug=None)
    contributors = get_contributors(conn)["contributors"][:6]
    events_media = [
        _serialize_event_media(r)
        for r in conn.execute(
            """
            SELECT e.*, c.short_name AS club_short_name, c.accent_color
            FROM club_events_media e
            JOIN clubs c ON c.slug = e.club_slug
            ORDER BY e.event_date DESC, e.id DESC
            LIMIT 6
            """
        ).fetchall()
    ]
    gallery = [
        dict(r)
        for r in conn.execute(
            """
            SELECT g.*, c.short_name AS club_short_name, c.accent_color
            FROM club_gallery_photos g
            JOIN clubs c ON c.slug = g.club_slug
            ORDER BY g.created_at DESC
            LIMIT 8
            """
        ).fetchall()
    ]
    idt_bundle = get_idt_showcase(conn, user)
    return {
        "progress_posts": posts,
        "alumni": alumni_data,
        "featured_contributors": contributors,
        "events_media": events_media,
        "gallery_preview": gallery,
        "idt_preview": [p for p in idt_bundle["projects"] if p["approval_status"] == "published"][:3],
        "idt_summary": idt_bundle["summary"],
        "idt_portal_url": SITMNG_IDT_PORTAL_URL,
    }


def _serialize_event_media(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    d["highlights_list"] = [h.strip() for h in (d.get("highlights") or "").split("|") if h.strip()]
    return d


def get_club_detail(conn: sqlite3.Connection, user: dict[str, Any] | None, slug: str) -> dict[str, Any]:
    if slug not in VALID_CLUBS:
        raise APIError(404, f"Unknown club subdomain: {slug}")

    club = dict(conn.execute("SELECT * FROM clubs WHERE slug = ?", (slug,)).fetchone())
    club["focus_list"] = [x.strip() for x in club["focus_areas"].split(",") if x.strip()]
    club["what_we_do_list"] = [x.strip() for x in (club.get("what_we_do_points") or "").split("|") if x.strip()]

    members = [
        dict(r)
        for r in conn.execute(
            """
            SELECT cm.id AS membership_id, cm.club_role, cm.status, cm.joined_at,
                   u.id AS user_id, u.full_name, u.usn, u.email, u.global_role, u.batch_year,
                   u.company_or_title, u.recruiter_headline, u.skills, u.bio,
                   u.avatar_url, u.linkedin_url, u.instagram_url, u.github_url
            FROM club_memberships cm
            JOIN users u ON u.id = cm.user_id
            WHERE cm.club_slug = ? AND cm.status = 'active'
            ORDER BY CASE cm.club_role
                WHEN 'faculty_coordinator' THEN 1
                WHEN 'club_lead' THEN 2
                WHEN 'custodian' THEN 3
                ELSE 4 END, u.full_name
            """,
            (slug,),
        ).fetchall()
    ]

    alumni_mentors = [
        dict(r)
        for r in conn.execute(
            """
            SELECT u.id AS user_id, u.full_name, u.usn, u.batch_year, u.company_or_title,
                   u.recruiter_headline, u.skills, u.bio, u.avatar_url,
                   u.linkedin_url, u.instagram_url, u.github_url, cm.club_role, cm.status
            FROM club_memberships cm
            JOIN users u ON u.id = cm.user_id
            WHERE cm.club_slug = ? AND (cm.club_role = 'alumni_mentor' OR u.global_role = 'alumni')
            ORDER BY u.batch_year DESC
            """,
            (slug,),
        ).fetchall()
    ]

    associated_members = get_contributors(conn, club_slug=slug)["contributors"]

    events_media = [
        _serialize_event_media(r)
        for r in conn.execute(
            """
            SELECT e.*, c.short_name AS club_short_name, c.accent_color
            FROM club_events_media e
            JOIN clubs c ON c.slug = e.club_slug
            WHERE e.club_slug = ?
            ORDER BY e.event_date DESC, e.id DESC
            """,
            (slug,),
        ).fetchall()
    ]

    gallery_photos = [
        dict(r)
        for r in conn.execute(
            """
            SELECT g.*, c.short_name AS club_short_name, c.accent_color
            FROM club_gallery_photos g
            JOIN clubs c ON c.slug = g.club_slug
            WHERE g.club_slug = ?
            ORDER BY g.created_at DESC
            """,
            (slug,),
        ).fetchall()
    ]

    posts = [
        dict(r)
        for r in conn.execute(
            """
            SELECT p.*, c.short_name AS club_short_name, c.accent_color, u.full_name AS author_name
            FROM lab_progress_posts p
            JOIN clubs c ON c.slug = p.club_slug
            LEFT JOIN users u ON u.id = p.author_id
            WHERE p.club_slug = ?
            ORDER BY p.created_at DESC
            """,
            (slug,),
        ).fetchall()
    ]

    inventory = get_inventory(conn, slug=slug, user=user)
    alumni = get_alumni_overview(conn, user, club_slug=slug)

    permissions = {
        "can_manage_inventory": auth.can_manage_inventory(user, slug),
        "can_access_lab_vault": auth.can_access_lab_vault(user, slug),
        "is_club_member": auth.is_club_member(user, slug),
        "can_review_applications": auth.can_review_applications(user, slug),
        "can_approve_safety": auth.can_approve_safety(user),
        "can_approve_alumni": auth.can_approve_alumni(user),
    }

    club_specific: dict[str, Any] = {}
    if slug == "saosc":
        club_specific["fleet"] = [
            dict(r) for r in conn.execute("SELECT * FROM saosc_fleet ORDER BY id").fetchall()
        ]
    elif slug == "lakshya":
        club_specific["missions"] = [
            dict(r) for r in conn.execute("SELECT * FROM lakshya_missions ORDER BY id").fetchall()
        ]
        club_specific["safety_clearances"] = [
            dict(r)
            for r in conn.execute(
                """
                SELECT sc.*, u.full_name AS approved_by_name
                FROM lakshya_safety_clearances sc
                LEFT JOIN users u ON u.id = sc.approved_by
                ORDER BY CASE sc.status WHEN 'pending' THEN 1 ELSE 2 END, sc.created_at DESC
                """
            ).fetchall()
        ]
        club_specific["print_jobs"] = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM lakshya_print_jobs ORDER BY CASE status WHEN 'Printing' THEN 1 WHEN 'Queued' THEN 2 ELSE 3 END, id DESC"
            ).fetchall()
        ]
    elif slug == "parallax":
        club_specific["xr_bookings"] = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM parallax_xr_bookings WHERE status != 'Cancelled' ORDER BY booking_date ASC, time_slot ASC"
            ).fetchall()
        ]
        club_specific["xr_assets"] = [
            dict(r) for r in conn.execute("SELECT * FROM parallax_assets ORDER BY id").fetchall()
        ]

    return {
        "club": club,
        "members": members,
        "alumni_mentors": alumni_mentors,
        "associated_members": associated_members,
        "events_media": events_media,
        "gallery_photos": gallery_photos,
        "posts": posts,
        "inventory": inventory,
        "alumni": alumni,
        "permissions": permissions,
        "club_specific": club_specific,
    }


# ---------------------------------------------------------------------------
# Digital Inventory & Serialized Sensor/Actuator Vault Engine
# ---------------------------------------------------------------------------

def _inventory_summary(conn: sqlite3.Connection, slug: str | None) -> dict[str, Any]:
    where = "WHERE club_slug = ?" if (slug in VALID_CLUBS) else ""
    params = [slug] if (slug in VALID_CLUBS) else []
    rows = conn.execute(f"SELECT category, total_qty, available_qty, donor_name FROM inventory_items {where}", params).fetchall()
    total_skus = len(rows)
    total_units = sum(r["total_qty"] for r in rows)
    available_units = sum(r["available_qty"] for r in rows)
    sensor_units = sum(r["total_qty"] for r in rows if "sensor" in r["category"].lower() or "flight" in r["category"].lower())
    actuator_units = sum(r["total_qty"] for r in rows if "actuator" in r["category"].lower())
    alumni_donated_skus = sum(1 for r in rows if (r["donor_name"] or "").strip())
    other_units = max(0, total_units - sensor_units - actuator_units)
    serial_sql = (
        "SELECT COUNT(*) AS cnt FROM inventory_serial_units su JOIN inventory_items i ON i.id = su.item_id WHERE i.club_slug = ?"
        if (slug in VALID_CLUBS)
        else "SELECT COUNT(*) AS cnt FROM inventory_serial_units"
    )
    total_serials = conn.execute(serial_sql, params).fetchone()["cnt"]
    return {
        "total_skus": total_skus,
        "total_units": total_units,
        "available_units": available_units,
        "issued_or_used_units": max(0, total_units - available_units),
        "sensor_units": sensor_units,
        "actuator_units": actuator_units,
        "alumni_donated_skus": alumni_donated_skus,
        "other_units": other_units,
        "total_serials": total_serials,
    }


def get_inventory(
    conn: sqlite3.Connection,
    slug: str | None = None,
    query: str | None = None,
    category: str | None = None,
    user: dict[str, Any] | None = None,
) -> dict[str, Any]:
    summary = _inventory_summary(conn, slug)

    # Enforce dedicated Login Vault protection for SAOSC and Srinivas Lakshya
    if slug in ("saosc", "lakshya") and not auth.can_access_lab_vault(user, slug):
        return {
            "locked": True,
            "lock_reason": f"Authorized {slug.upper()} member, custodian, faculty, or HOD sign-in is required to access the serialized sensor & actuator vault.",
            "summary": summary,
            "items": [],
            "transactions": [],
            "active_loans": [],
            "overdue_count": 0,
            "categories": [],
        }

    clauses = []
    params: list[Any] = []
    if slug and slug in VALID_CLUBS:
        clauses.append("club_slug = ?")
        params.append(slug)
    elif not auth.is_faculty_or_hod(user):
        # Unscoped inventory query should not expose locked club serial vaults to unauthenticated guests
        allowed = [c for c in VALID_CLUBS if auth.can_access_lab_vault(user, c)]
        if not allowed:
            return {"locked": True, "summary": summary, "items": [], "transactions": [], "active_loans": [], "overdue_count": 0, "categories": []}
        clauses.append(f"club_slug IN ({','.join('?' for _ in allowed)})")
        params.extend(allowed)

    if category and category != "all":
        clauses.append("category = ?")
        params.append(category)
    if query:
        q = f"%{query.strip()}%"
        clauses.append("(asset_tag LIKE ? OR name LIKE ? OR specs LIKE ? OR bin_location LIKE ? OR manufacturer LIKE ? OR model_number LIKE ?)")
        params.extend([q, q, q, q, q, q])

    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    items = [
        dict(r)
        for r in conn.execute(f"SELECT * FROM inventory_items {where} ORDER BY club_slug, category, asset_tag", params).fetchall()
    ]

    # Attach individual serial units to every item
    if items:
        item_ids = [i["id"] for i in items]
        ph = ",".join("?" for _ in item_ids)
        serial_rows = conn.execute(
            f"SELECT * FROM inventory_serial_units WHERE item_id IN ({ph}) ORDER BY serial_number ASC",
            item_ids,
        ).fetchall()
        serials_by_item: dict[int, list[dict[str, Any]]] = {}
        for sr in serial_rows:
            serials_by_item.setdefault(sr["item_id"], []).append(dict(sr))
        for item in items:
            item["serial_units"] = serials_by_item.get(item["id"], [])
            item["issued_qty"] = max(0, item["total_qty"] - item["available_qty"])
            _mask_inventory_donor(item, user)

    tx_where = "WHERE t.club_slug = ?" if (slug and slug in VALID_CLUBS) else ""
    tx_params = [slug] if (slug and slug in VALID_CLUBS) else []
    tx_rows = conn.execute(
        f"""
        SELECT t.*, i.asset_tag, i.name AS item_name, i.unit, i.bin_location,
               u1.full_name AS issued_by_name, u2.full_name AS returned_to_name
        FROM inventory_transactions t
        JOIN inventory_items i ON i.id = t.item_id
        JOIN users u1 ON u1.id = t.issued_by
        LEFT JOIN users u2 ON u2.id = t.returned_to
        {tx_where}
        ORDER BY CASE t.status WHEN 'issued' THEN 1 ELSE 2 END, t.issued_at DESC
        LIMIT 80
        """,
        tx_params,
    ).fetchall()
    transactions = [_enrich_transaction(r) for r in tx_rows]

    active_loans = [t for t in transactions if t["status"] == "issued"]
    overdue_loans = [t for t in active_loans if t["is_overdue"]]
    categories = sorted({i["category"] for i in items})

    borrow_requests = _list_borrow_requests_for_club(conn, slug, user) if (slug and slug in VALID_CLUBS) else []

    return {
        "locked": False,
        "summary": summary,
        "items": items,
        "transactions": transactions,
        "active_loans": active_loans,
        "overdue_count": len(overdue_loans),
        "categories": categories,
        "borrow_requests": borrow_requests,
    }


def get_inventory_by_tag(conn: sqlite3.Connection, asset_tag: str, user: dict[str, Any] | None = None) -> dict[str, Any]:
    clean = asset_tag.strip().upper()
    row = conn.execute("SELECT * FROM inventory_items WHERE UPPER(asset_tag) = ?", (clean,)).fetchone()
    if not row:
        # Also allow scanning/searching by an individual serial number directly!
        su = conn.execute("SELECT item_id FROM inventory_serial_units WHERE UPPER(serial_number) = ?", (clean,)).fetchone()
        if su:
            row = conn.execute("SELECT * FROM inventory_items WHERE id = ?", (su["item_id"],)).fetchone()
    if not row:
        raise APIError(404, f"Asset tag or serial number '{asset_tag}' not found in lab inventory.")

    if not auth.can_access_lab_vault(user, row["club_slug"]):
        raise APIError(403, f"Please sign in as an authorized {row['club_slug'].upper()} member, custodian, faculty, or HOD to inspect serialized hardware.")

    item = dict(row)
    _mask_inventory_donor(item, user)
    item["serial_units"] = [
        dict(s)
        for s in conn.execute(
            "SELECT * FROM inventory_serial_units WHERE item_id = ? ORDER BY serial_number ASC",
            (row["id"],),
        ).fetchall()
    ]
    history = [
        _enrich_transaction(r)
        for r in conn.execute(
            """
            SELECT t.*, i.asset_tag, i.name AS item_name, i.unit,
                   u1.full_name AS issued_by_name, u2.full_name AS returned_to_name
            FROM inventory_transactions t
            JOIN inventory_items i ON i.id = t.item_id
            JOIN users u1 ON u1.id = t.issued_by
            LEFT JOIN users u2 ON u2.id = t.returned_to
            WHERE t.item_id = ?
            ORDER BY t.issued_at DESC
            """,
            (row["id"],),
        ).fetchall()
    ]
    return {"item": item, "history": history}


def create_inventory_item(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(payload, ["club_slug", "asset_tag", "name", "category", "total_qty", "bin_location"])
    slug = str(payload["club_slug"]).strip().lower()
    if slug not in VALID_CLUBS:
        raise APIError(400, "Invalid club.")
    if not auth.can_manage_inventory(user, slug):
        raise APIError(403, "Only authorized Lab Custodians, Club Leads, Faculty, or HOD can add inventory components.")

    try:
        total_qty = int(payload["total_qty"])
        if total_qty < 1:
            raise ValueError()
    except ValueError:
        raise APIError(400, "Total quantity must be a positive integer.")

    item_type = str(payload.get("item_type", "returnable")).strip()
    if item_type not in ("returnable", "consumable", "controlled", "xr_rig"):
        item_type = "returnable"

    asset_tag = str(payload["asset_tag"]).strip().upper()
    existing = conn.execute("SELECT id FROM inventory_items WHERE UPPER(asset_tag) = ?", (asset_tag,)).fetchone()
    if existing:
        raise APIError(409, f"Asset tag {asset_tag} already exists.")

    default_img = "/static/images/gallery-sensors-kit.jpg" if slug == "saosc" else f"/static/images/club-{slug}.jpg"
    cur = conn.execute(
        """
        INSERT INTO inventory_items (
            club_slug, asset_tag, name, category, manufacturer, model_number, item_type,
            total_qty, available_qty, unit, bin_location, condition_status, specs,
            image_url, datasheet_url, allow_non_member_borrow, requires_faculty_signoff, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Good', ?, ?, ?, ?, ?, ?)
        """,
        (
            slug,
            asset_tag,
            str(payload["name"]).strip(),
            str(payload["category"]).strip(),
            str(payload.get("manufacturer", "")).strip(),
            str(payload.get("model_number", "")).strip(),
            item_type,
            total_qty,
            total_qty,
            str(payload.get("unit", "units")).strip() or "units",
            str(payload["bin_location"]).strip(),
            str(payload.get("specs", "")).strip(),
            str(payload.get("image_url", "")).strip() or default_img,
            str(payload.get("datasheet_url", "")).strip(),
            1 if payload.get("allow_non_member_borrow", True) else 0,
            1 if (payload.get("requires_faculty_signoff") or item_type == "controlled") else 0,
            now_ts(),
        ),
    )
    new_item_id = cur.lastrowid

    # Parse explicit serial numbers OR auto-generate clean serial units matching total_qty
    raw_serials = str(payload.get("serial_numbers", "")).strip()
    parsed_serials = [s.strip().upper() for s in re.split(r"[\n,;]+", raw_serials) if s.strip()] if raw_serials else []
    serial_prefix = f"SN-{asset_tag}"
    while len(parsed_serials) < total_qty:
        idx = len(parsed_serials) + 1
        candidate = f"{serial_prefix}-{idx:03d}"
        if candidate not in parsed_serials:
            parsed_serials.append(candidate)

    today = today_str()
    for sn in parsed_serials[:total_qty]:
        try:
            conn.execute(
                """
                INSERT INTO inventory_serial_units (item_id, serial_number, unit_status, assigned_to_usn, purchase_date, calibration_date, unit_notes)
                VALUES (?, ?, 'Available', '', ?, ?, 'Registered in lab vault')
                """,
                (new_item_id, sn, today, today),
            )
        except sqlite3.IntegrityError:
            raise APIError(409, f"Serial number '{sn}' is already registered to another unit.")

    conn.commit()
    item = dict(conn.execute("SELECT * FROM inventory_items WHERE id = ?", (new_item_id,)).fetchone())
    item["serial_units"] = [
        dict(s) for s in conn.execute("SELECT * FROM inventory_serial_units WHERE item_id = ?", (new_item_id,)).fetchall()
    ]
    return {"item": item, "message": f"Component {asset_tag} registered with {total_qty} serialized unit(s)."}


def issue_inventory_item(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(payload, ["purpose"])
    if not payload.get("item_id") and not payload.get("asset_tag"):
        raise APIError(400, "Provide item_id or asset_tag.")

    if payload.get("participant_identifier") and not payload.get("borrower_usn"):
        b_name, b_usn, b_email = _resolve_participant_identity(conn, None, {"participant_identifier": payload["participant_identifier"]})
        payload = {**payload, "borrower_name": b_name, "borrower_usn": b_usn, "borrower_email": b_email}
    else:
        _require_fields(payload, ["borrower_name", "borrower_usn"])

    if payload.get("item_id"):
        item = conn.execute("SELECT * FROM inventory_items WHERE id = ?", (int(payload["item_id"]),)).fetchone()
    else:
        item = conn.execute(
            "SELECT * FROM inventory_items WHERE UPPER(asset_tag) = ?",
            (str(payload["asset_tag"]).strip().upper(),),
        ).fetchone()

    if not item:
        raise APIError(404, "Inventory component not found.")

    slug = item["club_slug"]
    if not auth.can_manage_inventory(user, slug):
        raise APIError(403, f"Only selected {slug.upper()} custodians, leads, faculty, or HOD may issue or deduct lab stock.")

    if item["requires_faculty_signoff"] and not auth.is_faculty_or_hod(user):
        raise APIError(403, "This controlled/high-risk item requires Faculty Coordinator or HOD sign-off to issue.")

    try:
        qty = int(payload.get("quantity", 1))
        if qty < 1:
            raise ValueError()
    except ValueError:
        raise APIError(400, "Quantity must be at least 1.")

    if item["available_qty"] < qty:
        raise APIError(400, f"Insufficient stock. Only {item['available_qty']} {item['unit']} available.")

    borrower_usn = str(payload["borrower_usn"]).strip().upper()
    borrower_name = str(payload["borrower_name"]).strip()
    borrower_email = str(payload.get("borrower_email", "")).strip()

    member_row = conn.execute(
        """
        SELECT cm.id FROM club_memberships cm
        JOIN users u ON u.id = cm.user_id
        WHERE UPPER(COALESCE(u.usn, '')) = ? AND cm.club_slug = ? AND cm.status = 'active'
        """,
        (borrower_usn, slug),
    ).fetchone()
    is_member = 1 if member_row else 0

    if not is_member and not item["allow_non_member_borrow"] and not auth.is_faculty_or_hod(user):
        raise APIError(
            403,
            f"Asset {item['asset_tag']} is restricted to selected {slug.upper()} members (or requires Faculty/HOD override).",
        )

    is_consumable = item["item_type"] in ("consumable", "controlled")
    tx_type = "consume" if is_consumable else "issue"
    tx_status = "consumed" if is_consumable else "issued"
    due_date = None if is_consumable else str(payload.get("due_date", "")).strip()
    if not is_consumable and not due_date:
        raise APIError(400, "Expected return due_date is required for returnable hardware.")

    # Allocate specific serial number(s) from inventory_serial_units
    chosen_sn = str(payload.get("serial_number", "")).strip().upper()
    allocated_serials: list[str] = []
    if chosen_sn:
        sn_row = conn.execute(
            "SELECT * FROM inventory_serial_units WHERE item_id = ? AND UPPER(serial_number) = ? AND unit_status = 'Available'",
            (item["id"], chosen_sn),
        ).fetchone()
        if sn_row:
            allocated_serials.append(sn_row["serial_number"])
    if len(allocated_serials) < qty:
        needed = qty - len(allocated_serials)
        extra_rows = conn.execute(
            "SELECT serial_number FROM inventory_serial_units WHERE item_id = ? AND unit_status = 'Available' ORDER BY serial_number ASC LIMIT ?",
            (item["id"], needed + len(allocated_serials)),
        ).fetchall()
        for r in extra_rows:
            if r["serial_number"] not in allocated_serials and len(allocated_serials) < qty:
                allocated_serials.append(r["serial_number"])

    new_unit_status = "Consumed" if is_consumable else "Issued"
    for sn in allocated_serials:
        conn.execute(
            "UPDATE inventory_serial_units SET unit_status = ?, assigned_to_usn = ? WHERE serial_number = ?",
            (new_unit_status, borrower_usn, sn),
        )
    serial_str = ", ".join(allocated_serials)

    now = now_ts()
    cur = conn.execute(
        """
        INSERT INTO inventory_transactions (
            item_id, club_slug, tx_type, serial_number, borrower_name, borrower_usn, borrower_email,
            is_club_member, quantity, purpose, issued_by, issued_at, due_date,
            status, returned_at, returned_to, return_condition, notes
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            item["id"],
            slug,
            tx_type,
            serial_str,
            borrower_name,
            borrower_usn,
            borrower_email,
            is_member,
            qty,
            str(payload["purpose"]).strip(),
            user["id"],
            now,
            due_date,
            tx_status,
            now if is_consumable else None,
            user["id"] if is_consumable else None,
            "Consumed" if is_consumable else None,
            str(payload.get("notes", "")).strip(),
        ),
    )
    conn.execute(
        "UPDATE inventory_items SET available_qty = available_qty - ?, updated_at = ? WHERE id = ?",
        (qty, now, item["id"]),
    )
    conn.commit()

    tx = _enrich_transaction(
        conn.execute(
            """
            SELECT t.*, i.asset_tag, i.name AS item_name, i.unit,
                   u1.full_name AS issued_by_name, u2.full_name AS returned_to_name
            FROM inventory_transactions t
            JOIN inventory_items i ON i.id = t.item_id
            JOIN users u1 ON u1.id = t.issued_by
            LEFT JOIN users u2 ON u2.id = t.returned_to
            WHERE t.id = ?
            """,
            (cur.lastrowid,),
        ).fetchone()
    )
    action_label = "deducted" if is_consumable else "issued"
    sn_note = f" [{serial_str}]" if serial_str else ""
    return {"transaction": tx, "message": f"{qty} {item['unit']} of {item['asset_tag']}{sn_note} {action_label} to {borrower_name} ({borrower_usn})."}


def return_inventory_item(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(payload, ["transaction_id", "return_condition"])
    tx_id = int(payload["transaction_id"])
    row = conn.execute("SELECT * FROM inventory_transactions WHERE id = ?", (tx_id,)).fetchone()
    if not row:
        raise APIError(404, "Logbook entry not found.")
    if row["status"] != "issued":
        raise APIError(400, "This logbook entry is already closed.")

    slug = row["club_slug"]
    if not auth.can_manage_inventory(user, slug):
        raise APIError(403, f"Only selected {slug.upper()} custodians, leads, faculty, or HOD can log returns.")

    condition = str(payload["return_condition"]).strip()
    if condition not in ("Good", "Needs Calibration", "Damaged"):
        raise APIError(400, "return_condition must be 'Good', 'Needs Calibration', or 'Damaged'.")

    new_status = "damaged_return" if condition == "Damaged" else "returned"
    note_addition = str(payload.get("notes", "")).strip()
    combined_notes = f"{row['notes']} | Return: {note_addition}".strip(" |") if note_addition else row["notes"]
    now = now_ts()

    conn.execute(
        """
        UPDATE inventory_transactions
        SET status = ?, returned_at = ?, returned_to = ?, return_condition = ?, notes = ?
        WHERE id = ?
        """,
        (new_status, now, user["id"], condition, combined_notes, tx_id),
    )

    # Restore tracked serial unit statuses
    unit_target_status = "Damaged" if condition == "Damaged" else ("Needs Calibration" if condition == "Needs Calibration" else "Available")
    serials = [s.strip() for s in (row["serial_number"] or "").split(",") if s.strip()]
    for sn in serials:
        conn.execute(
            "UPDATE inventory_serial_units SET unit_status = ?, assigned_to_usn = '' WHERE serial_number = ?",
            (unit_target_status, sn),
        )

    if condition == "Damaged":
        conn.execute(
            "UPDATE inventory_items SET condition_status = 'Damaged', updated_at = ? WHERE id = ?",
            (now, row["item_id"]),
        )
    else:
        item_cond = "Needs Calibration" if condition == "Needs Calibration" else "Good"
        conn.execute(
            """
            UPDATE inventory_items
            SET available_qty = MIN(total_qty, available_qty + ?),
                condition_status = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (row["quantity"], item_cond, now, row["item_id"]),
        )
    conn.commit()
    return {"message": f"Return recorded ({condition}) and digital logbook closed."}


# ---------------------------------------------------------------------------
# Alumni Non-Monetary Contribution Portal (Workshops, Tech Talks, Mentorship)
# ---------------------------------------------------------------------------

def get_alumni_overview(conn: sqlite3.Connection, user: dict[str, Any] | None, club_slug: str | None = None) -> dict[str, Any]:
    club_filter = "AND ac.club_slug = ?" if (club_slug in VALID_CLUBS) else ""
    club_params = [club_slug] if (club_slug in VALID_CLUBS) else []

    rows = conn.execute(
        f"""
        SELECT ac.*,
               COALESCE(c.short_name, 'Department-Wide') AS club_short_name,
               u.full_name AS approved_by_name,
               (SELECT COUNT(*) FROM workshop_registrations wr WHERE wr.contribution_id = ac.id) AS registered_count
        FROM alumni_contributions ac
        LEFT JOIN clubs c ON c.slug = ac.club_slug
        LEFT JOIN users u ON u.id = ac.approved_by
        WHERE 1=1 {club_filter}
        ORDER BY ac.proposed_date ASC, ac.created_at DESC
        """,
        club_params,
    ).fetchall()

    user_registered_ids: set[int] = set()
    if user and user.get("usn"):
        reg_rows = conn.execute(
            "SELECT contribution_id FROM workshop_registrations WHERE UPPER(usn) = ?",
            (user["usn"].upper(),),
        ).fetchall()
        user_registered_ids = {r["contribution_id"] for r in reg_rows}

    upcoming = []
    pending = []
    completed = []
    for r in rows:
        item = dict(r)
        item["is_registered"] = item["id"] in user_registered_ids
        if item["status"] == "approved":
            upcoming.append(item)
        elif item["status"] == "completed":
            completed.append(item)
        elif item["status"] == "pending":
            # Show pending to HOD, Faculty, or the alumnus who submitted it
            if auth.can_approve_alumni(user) or (user and item.get("alumni_user_id") == user["id"]):
                pending.append(item)

    needs_filter = "WHERE en.club_slug = ?" if (club_slug in VALID_CLUBS) else ""
    needs = [
        dict(r)
        for r in conn.execute(
            f"""
            SELECT en.*, c.short_name AS club_short_name, c.accent_color
            FROM expertise_needs en
            JOIN clubs c ON c.slug = en.club_slug
            {needs_filter}
            ORDER BY CASE en.status WHEN 'open' THEN 1 WHEN 'matched' THEN 2 ELSE 3 END, en.created_at DESC
            """,
            club_params,
        ).fetchall()
    ]

    return {
        "policy": {
            "monetary_donations_allowed": False,
            "charter": "Zero Financial Solicitation — Avartan clubs invite alumni solely for hands-on workshops, tech talks, project design reviews, competition jury panels, and industry problem statements.",
            "contribution_types": list(VALID_CONTRIBUTION_TYPES),
            "delivery_modes": list(VALID_DELIVERY_MODES),
        },
        "upcoming_sessions": upcoming,
        "pending_proposals": pending,
        "impact_wall": completed,
        "expertise_needs": needs,
    }


def submit_alumni_contribution(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(
        payload,
        ["club_slug", "contribution_type", "title", "abstract", "delivery_mode", "proposed_date"],
    )
    if not payload.get("non_monetary_confirmed"):
        raise APIError(
            400,
            "Please confirm that this contribution is strictly knowledge/workshop/mentorship-based (no monetary contribution).",
        )

    alum = _resolve_alumni_identity(conn, user, payload, org_field="alumni_org")

    club_slug = str(payload["club_slug"]).strip().lower()
    if club_slug not in (*VALID_CLUBS, "all"):
        raise APIError(400, "Target club must be saosc, lakshya, parallax, or all.")

    ctype = str(payload["contribution_type"]).strip()
    if ctype not in VALID_CONTRIBUTION_TYPES:
        raise APIError(400, f"Invalid contribution_type. Choose from: {', '.join(VALID_CONTRIBUTION_TYPES)}")

    mode = str(payload["delivery_mode"]).strip()
    if mode not in VALID_DELIVERY_MODES:
        raise APIError(400, f"Invalid delivery_mode. Choose from: {', '.join(VALID_DELIVERY_MODES)}")

    max_seats = int(payload.get("max_seats") or 40)

    cur = conn.execute(
        """
        INSERT INTO alumni_contributions (
            club_slug, alumni_user_id, alumni_name, alumni_email, alumni_batch, alumni_org,
            contribution_type, title, abstract, delivery_mode, proposed_date, duration_hours,
            prerequisites, max_seats, status, non_monetary_confirmed, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 1, ?)
        """,
        (
            club_slug,
            alum["user_id"],
            alum["name"],
            alum["email"],
            alum["batch_year"],
            alum["org"],
            ctype,
            str(payload["title"]).strip(),
            str(payload["abstract"]).strip(),
            mode,
            str(payload["proposed_date"]).strip(),
            str(payload.get("duration_hours", "2 Hours")).strip() or "2 Hours",
            str(payload.get("prerequisites", "Open to selected club members and Aero students")).strip(),
            max(5, min(max_seats, 300)),
            now_ts(),
        ),
    )
    conn.commit()
    return {
        "id": cur.lastrowid,
        "alumni_name": alum["name"],
        "alumni_reg_no": alum["alumni_reg_no"],
        "message": f"Workshop proposal mapped to {alum['name']} has been submitted to the Head of Department for scheduling.",
    }


def review_alumni_contribution(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    contribution_id: int,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if not auth.can_approve_alumni(user):
        raise APIError(403, "Only HOD or Faculty Coordinators can approve or update alumni sessions.")

    decision = str(payload.get("status", "")).strip().lower()
    if decision not in ("approved", "completed", "declined"):
        raise APIError(400, "Status must be approved, completed, or declined.")

    row = conn.execute("SELECT id FROM alumni_contributions WHERE id = ?", (contribution_id,)).fetchone()
    if not row:
        raise APIError(404, "Alumni contribution proposal not found.")

    conn.execute(
        """
        UPDATE alumni_contributions
        SET status = ?, approved_by = ?, review_note = ?,
            impact_summary = CASE WHEN ? != '' THEN ? ELSE impact_summary END
        WHERE id = ?
        """,
        (
            decision,
            user["id"],
            str(payload.get("review_note", "")).strip(),
            str(payload.get("impact_summary", "")).strip(),
            str(payload.get("impact_summary", "")).strip(),
            contribution_id,
        ),
    )
    conn.commit()
    return {"message": f"Alumni session marked as {decision}."}


def register_for_workshop(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    contribution_id: int,
    payload: dict[str, Any],
) -> dict[str, Any]:
    session = conn.execute(
        "SELECT * FROM alumni_contributions WHERE id = ? AND status = 'approved'",
        (contribution_id,),
    ).fetchone()
    if not session:
        raise APIError(404, "Approved alumni session not found.")

    student_name, usn, email = _resolve_participant_identity(conn, user, payload)

    current_count = conn.execute(
        "SELECT COUNT(*) AS cnt FROM workshop_registrations WHERE contribution_id = ?",
        (contribution_id,),
    ).fetchone()["cnt"]
    if current_count >= session["max_seats"]:
        raise APIError(400, "This session has reached maximum seat capacity.")

    try:
        conn.execute(
            """
            INSERT INTO workshop_registrations (contribution_id, student_name, usn, email, registered_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (contribution_id, student_name, usn, email, now_ts()),
        )
        conn.commit()
    except sqlite3.IntegrityError:
        raise APIError(409, f"{usn} is already registered for this session.")

    return {
        "participant_name": student_name,
        "usn": usn,
        "message": f"Seat confirmed for '{session['title']}' ({student_name} · {usn}).",
    }


def create_expertise_need(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(payload, ["club_slug", "title", "contribution_type", "description", "target_timeframe"])
    slug = str(payload["club_slug"]).strip().lower()
    if slug not in VALID_CLUBS:
        raise APIError(400, "Invalid club.")
    if not auth.can_manage_inventory(user, slug):
        raise APIError(403, "Only Club Leads, Custodians, Faculty Coordinators, or HOD can post Expertise Needs.")

    cur = conn.execute(
        """
        INSERT INTO expertise_needs (club_slug, title, contribution_type, description, target_timeframe, status, posted_by, created_at)
        VALUES (?, ?, ?, ?, ?, 'open', ?, ?)
        """,
        (
            slug,
            str(payload["title"]).strip(),
            str(payload["contribution_type"]).strip(),
            str(payload["description"]).strip(),
            str(payload["target_timeframe"]).strip(),
            user["id"],
            now_ts(),
        ),
    )
    conn.commit()
    return {"id": cur.lastrowid, "message": "Non-monetary expertise need published on the Alumni Board."}


def volunteer_for_need(conn: sqlite3.Connection, user: dict[str, Any] | None, need_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    need = conn.execute("SELECT * FROM expertise_needs WHERE id = ?", (need_id,)).fetchone()
    if not need:
        raise APIError(404, "Expertise need not found.")
    if need["status"] != "open":
        raise APIError(400, "This expertise need has already been matched.")

    _require_fields(payload, ["proposed_date", "delivery_mode"])
    if not payload.get("non_monetary_confirmed"):
        raise APIError(400, "Please confirm this is a non-monetary knowledge contribution.")

    alum = _resolve_alumni_identity(conn, user, payload, org_field="alumni_org")
    alumni_name = alum["name"]
    batch = alum["batch_year"]
    label = f"{alumni_name} (Batch {batch})" if batch else alumni_name

    # Mark need as matched AND create a linked pending alumni workshop/tech talk proposal
    conn.execute(
        "UPDATE expertise_needs SET status = 'matched', matched_alumni_name = ? WHERE id = ?",
        (label, need_id),
    )
    conn.execute(
        """
        INSERT INTO alumni_contributions (
            club_slug, alumni_user_id, alumni_name, alumni_email, alumni_batch, alumni_org,
            contribution_type, title, abstract, delivery_mode, proposed_date, duration_hours,
            prerequisites, max_seats, status, non_monetary_confirmed, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 45, 'pending', 1, ?)
        """,
        (
            need["club_slug"],
            alum["user_id"],
            alumni_name,
            alum["email"],
            batch,
            alum["org"],
            need["contribution_type"] if need["contribution_type"] in VALID_CONTRIBUTION_TYPES else "Hands-On Workshop",
            need["title"],
            f"Volunteered for lab need: {need['description']}\n\nAlumni note: {str(payload.get('note', '')).strip()}",
            str(payload["delivery_mode"]).strip(),
            str(payload["proposed_date"]).strip(),
            str(payload.get("duration_hours", "2 Hours")).strip() or "2 Hours",
            "Open to requesting club members & Aero students",
            now_ts(),
        ),
    )
    conn.commit()
    return {
        "alumni_name": alumni_name,
        "alumni_reg_no": alum["alumni_reg_no"],
        "message": f"Thank you, {alumni_name}. Your commitment has been mapped and submitted to the Head of Department for scheduling.",
    }


# ---------------------------------------------------------------------------
# Lab Progress Posts & Club-Specific Engineering Workflows
# ---------------------------------------------------------------------------

def create_progress_post(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(payload, ["club_slug", "title", "category", "summary"])
    slug = str(payload["club_slug"]).strip().lower()
    if slug not in VALID_CLUBS:
        raise APIError(400, "Invalid club.")
    if not auth.is_club_member(user, slug):
        raise APIError(403, f"Only selected {slug.upper()} members, faculty, or HOD can publish lab progress updates.")

    cur = conn.execute(
        """
        INSERT INTO lab_progress_posts (club_slug, title, category, summary, metrics_badge, author_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            slug,
            str(payload["title"]).strip(),
            str(payload["category"]).strip(),
            str(payload["summary"]).strip(),
            str(payload.get("metrics_badge", "")).strip(),
            user["id"],
            now_ts(),
        ),
    )
    conn.commit()
    return {"id": cur.lastrowid, "message": "Lab progress milestone published to the club subdomain and Avartan departmental hub."}


def add_saosc_fleet_entry(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.is_club_member(user, "saosc"):
        raise APIError(403, "Only selected SAOSC members can log fleet updates.")
    _require_fields(payload, ["callsign", "aircraft_name", "platform_type", "flight_stack"])
    callsign = str(payload["callsign"]).strip().upper()
    existing = conn.execute("SELECT id FROM saosc_fleet WHERE UPPER(callsign) = ?", (callsign,)).fetchone()
    if existing:
        conn.execute(
            """
            UPDATE saosc_fleet
            SET status = ?, battery_cycles = ?, last_flight_note = ?, competition_target = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                str(payload.get("status", "Flight Ready")).strip(),
                int(payload.get("battery_cycles", 0)),
                str(payload.get("last_flight_note", "")).strip(),
                str(payload.get("competition_target", "")).strip(),
                now_ts(),
                existing["id"],
            ),
        )
        conn.commit()
        return {"message": f"Flight log updated for {callsign}."}

    conn.execute(
        """
        INSERT INTO saosc_fleet (callsign, aircraft_name, platform_type, flight_stack, status, battery_cycles, last_flight_note, competition_target, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            callsign,
            str(payload["aircraft_name"]).strip(),
            str(payload["platform_type"]).strip(),
            str(payload["flight_stack"]).strip(),
            str(payload.get("status", "Flight Ready")).strip(),
            int(payload.get("battery_cycles", 0)),
            str(payload.get("last_flight_note", "")).strip(),
            str(payload.get("competition_target", "")).strip(),
            now_ts(),
        ),
    )
    conn.commit()
    return {"message": f"Aircraft {callsign} added to SAOSC fleet tracker."}


def submit_lakshya_safety(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.is_club_member(user, "lakshya"):
        raise APIError(403, "Only selected Lakshya members can submit propulsion/static-fire safety checklists.")
    _require_fields(payload, ["mission_code", "activity_title", "propellant_class", "checklist_summary"])
    cur = conn.execute(
        """
        INSERT INTO lakshya_safety_clearances (mission_code, activity_title, propellant_class, submitted_by_name, submitted_by_usn, checklist_summary, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
        """,
        (
            str(payload["mission_code"]).strip().upper(),
            str(payload["activity_title"]).strip(),
            str(payload["propellant_class"]).strip(),
            user["full_name"],
            user.get("usn") or "LAK-MEM",
            str(payload["checklist_summary"]).strip(),
            now_ts(),
        ),
    )
    conn.commit()
    return {"id": cur.lastrowid, "message": "Safety clearance submitted to Faculty Coordinator & HOD for sign-off."}


def review_lakshya_safety(conn: sqlite3.Connection, user: dict[str, Any] | None, clearance_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.can_approve_safety(user):
        raise APIError(403, "Only Faculty Coordinator or HOD can sign off Lakshya propulsion safety clearances.")
    decision = str(payload.get("status", "")).strip().lower()
    if decision not in ("approved", "flagged"):
        raise APIError(400, "Decision must be approved or flagged.")
    conn.execute(
        "UPDATE lakshya_safety_clearances SET status = ?, approved_by = ?, decision_note = ? WHERE id = ?",
        (decision, user["id"], str(payload.get("decision_note", "")).strip(), clearance_id),
    )
    conn.commit()
    return {"message": f"Safety clearance #{clearance_id} marked {decision}."}


def submit_lakshya_print_job(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.is_club_member(user, "lakshya"):
        raise APIError(403, "Only selected Lakshya members can queue 3D print jobs.")
    _require_fields(payload, ["part_name", "mission_code", "material", "estimated_grams"])
    cur = conn.execute(
        """
        INSERT INTO lakshya_print_jobs (part_name, mission_code, material, estimated_grams, requester_name, requester_usn, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'Queued', ?)
        """,
        (
            str(payload["part_name"]).strip(),
            str(payload["mission_code"]).strip().upper(),
            str(payload["material"]).strip(),
            int(payload["estimated_grams"]),
            user["full_name"],
            user.get("usn") or "LAK-MEM",
            now_ts(),
        ),
    )
    conn.commit()
    return {"id": cur.lastrowid, "message": "3D print job added to Lakshya fabrication queue."}


def update_lakshya_print_job(conn: sqlite3.Connection, user: dict[str, Any] | None, job_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.can_manage_inventory(user, "lakshya"):
        raise APIError(403, "Only Lakshya leads/custodians, faculty, or HOD can update print queue status.")
    status = str(payload.get("status", "")).strip()
    if status not in ("Queued", "Printing", "Completed"):
        raise APIError(400, "Invalid print job status.")
    conn.execute("UPDATE lakshya_print_jobs SET status = ? WHERE id = ?", (status, job_id))
    conn.commit()
    return {"message": f"Print job updated to {status}."}


def create_parallax_booking(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.is_club_member(user, "parallax"):
        raise APIError(403, "Only selected Aero Parallax members, faculty, or HOD may book XR headsets & GPU workstations.")
    _require_fields(payload, ["asset_tag", "booking_date", "time_slot", "project_purpose"])

    asset_tag = str(payload["asset_tag"]).strip().upper()
    item = conn.execute(
        "SELECT name FROM inventory_items WHERE UPPER(asset_tag) = ? AND club_slug = 'parallax'",
        (asset_tag,),
    ).fetchone()
    if not item:
        raise APIError(404, f"Aero Parallax rig {asset_tag} not found.")

    try:
        cur = conn.execute(
            """
            INSERT INTO parallax_xr_bookings (rig_name, asset_tag, booking_date, time_slot, student_name, usn, project_purpose, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Confirmed', ?)
            """,
            (
                item["name"],
                asset_tag,
                str(payload["booking_date"]).strip(),
                str(payload["time_slot"]).strip(),
                user["full_name"],
                user.get("usn") or "PAR-MEM",
                str(payload["project_purpose"]).strip(),
                now_ts(),
            ),
        )
        conn.commit()
    except sqlite3.IntegrityError:
        raise APIError(409, "That XR rig is already booked for the selected date and time slot.")

    return {"id": cur.lastrowid, "message": f"Booked {item['name']} for {payload['booking_date']} ({payload['time_slot']})."}


# ---------------------------------------------------------------------------
# Selective Membership Applications, Governance & Annual Handover
# ---------------------------------------------------------------------------

def submit_application(conn: sqlite3.Connection, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(payload, ["club_slug", "applicant_name", "usn", "email", "semester", "skills", "statement"])
    slug = str(payload["club_slug"]).strip().lower()
    if slug not in VALID_CLUBS:
        raise APIError(400, "Invalid target club.")

    club = conn.execute("SELECT recruitment_open, short_name FROM clubs WHERE slug = ?", (slug,)).fetchone()
    if not club or not club["recruitment_open"]:
        raise APIError(400, f"Selective induction for {slug.upper()} is currently closed.")

    cur = conn.execute(
        """
        INSERT INTO membership_applications (club_slug, applicant_name, usn, email, semester, skills, statement, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
        """,
        (
            slug,
            str(payload["applicant_name"]).strip(),
            str(payload["usn"]).strip().upper(),
            str(payload["email"]).strip().lower(),
            str(payload["semester"]).strip(),
            str(payload["skills"]).strip(),
            str(payload["statement"]).strip(),
            now_ts(),
        ),
    )
    conn.commit()
    return {
        "id": cur.lastrowid,
        "message": f"Application submitted to {club['short_name']}. Only selected candidates approved by the Club Lead & Faculty Coordinator are inducted.",
    }


def get_governance_dashboard(conn: sqlite3.Connection, user: dict[str, Any] | None) -> dict[str, Any]:
    if not auth.can_manage_any_club(user):
        raise APIError(403, "Governance dashboard is restricted to HOD, Faculty Coordinators, and Club Leads.")

    # Scope visible clubs for non-HOD/non-faculty leads
    if auth.is_faculty_or_hod(user):
        visible_clubs = list(VALID_CLUBS)
    else:
        visible_clubs = [
            m["club_slug"]
            for m in user.get("memberships", [])
            if m["status"] == "active" and m["club_role"] in ("club_lead", "custodian")
        ]

    placeholders = ",".join("?" for _ in visible_clubs)

    applications = [
        dict(r)
        for r in conn.execute(
            f"""
            SELECT a.*, c.short_name AS club_short_name
            FROM membership_applications a
            JOIN clubs c ON c.slug = a.club_slug
            WHERE a.club_slug IN ({placeholders})
            ORDER BY CASE a.status WHEN 'pending' THEN 1 ELSE 2 END, a.created_at DESC
            """,
            visible_clubs,
        ).fetchall()
    ]

    all_active_tx = [
        _enrich_transaction(r)
        for r in conn.execute(
            f"""
            SELECT t.*, i.asset_tag, i.name AS item_name, i.unit, c.short_name AS club_short_name,
                   u.full_name AS issued_by_name
            FROM inventory_transactions t
            JOIN inventory_items i ON i.id = t.item_id
            JOIN clubs c ON c.slug = t.club_slug
            JOIN users u ON u.id = t.issued_by
            WHERE t.club_slug IN ({placeholders}) AND t.status IN ('issued', 'damaged_return')
            ORDER BY t.due_date ASC
            """,
            visible_clubs,
        ).fetchall()
    ]
    escalations = [t for t in all_active_tx if t["is_overdue"] or t["status"] == "damaged_return"]

    pending_alumni = []
    if auth.can_approve_alumni(user):
        pending_alumni = [
            dict(r)
            for r in conn.execute(
                """
                SELECT ac.*, COALESCE(c.short_name, 'Department-Wide') AS club_short_name
                FROM alumni_contributions ac
                LEFT JOIN clubs c ON c.slug = ac.club_slug
                WHERE ac.status = 'pending'
                ORDER BY ac.created_at DESC
                """
            ).fetchall()
        ]

    pending_safety = []
    if auth.can_approve_safety(user):
        pending_safety = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM lakshya_safety_clearances WHERE status = 'pending' ORDER BY created_at DESC"
            ).fetchall()
        ]

    pending_rd = []
    pending_component_requests = []
    pending_component_shipments = []
    if auth.can_approve_alumni(user):
        pending_rd = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM alumni_rd_collaborations WHERE status IN ('pending_review', 'discussion_scheduled') ORDER BY created_at DESC"
            ).fetchall()
        ]
        pending_component_requests = [
            dict(r)
            for r in conn.execute(
                """
                SELECT cr.*, c.short_name AS club_short_name
                FROM component_requests cr
                JOIN clubs c ON c.slug = cr.club_slug
                WHERE cr.approval_status = 'pending_hod'
                ORDER BY cr.created_at DESC
                """
            ).fetchall()
        ]

    pending_component_shipments = []
    if auth.is_hod(user):
        pending_component_shipments = [
            _mask_contribution(dict(r), user)
            for r in conn.execute(
                """
                SELECT cc.*, cr.request_code, cr.component_name, cr.project_name, cr.club_slug, cr.unit,
                       cr.category, cr.manufacturer_model, cr.specifications,
                       cr.is_alumni_initiated, cr.hod_assign_lab, cr.item_condition,
                       c.short_name AS club_short_name, c.location AS club_location
                FROM component_contributions cc
                JOIN component_requests cr ON cr.id = cc.request_id
                JOIN clubs c ON c.slug = cr.club_slug
                WHERE cc.status IN ('pledged', 'in_transit')
                ORDER BY cc.created_at DESC
                """
            ).fetchall()
        ]

    roster = [
        dict(r)
        for r in conn.execute(
            f"""
            SELECT cm.id AS membership_id, cm.club_slug, cm.club_role, cm.status, cm.joined_at,
                   c.short_name AS club_short_name,
                   u.id AS user_id, u.full_name, u.usn, u.email, u.batch_year, u.global_role
            FROM club_memberships cm
            JOIN clubs c ON c.slug = cm.club_slug
            JOIN users u ON u.id = cm.user_id
            WHERE cm.club_slug IN ({placeholders}) AND cm.status = 'active'
            ORDER BY cm.club_slug, CASE cm.club_role WHEN 'faculty_coordinator' THEN 1 WHEN 'club_lead' THEN 2 WHEN 'custodian' THEN 3 ELSE 4 END
            """,
            visible_clubs,
        ).fetchall()
    ]

    graduating_batches = [
        dict(r)
        for r in conn.execute(
            """
            SELECT u.batch_year, COUNT(DISTINCT u.id) AS active_student_count
            FROM users u
            JOIN club_memberships cm ON cm.user_id = u.id AND cm.status = 'active'
            WHERE u.global_role = 'student' AND u.batch_year IS NOT NULL
            GROUP BY u.batch_year
            ORDER BY u.batch_year ASC
            """
        ).fetchall()
    ]

    pending_idt_projects = []
    if auth.is_faculty_or_hod(user):
        pending_idt_projects = [
            dict(r)
            for r in conn.execute(
                """
                SELECT p.*, COALESCE(c.short_name, 'Department of Aeronautical Engineering') AS club_short_name
                FROM idt_projects p
                LEFT JOIN clubs c ON c.slug = p.linked_club
                WHERE p.approval_status = 'pending_hod'
                ORDER BY p.created_at DESC
                """
            ).fetchall()
        ]

    pending_borrow_requests = [
        _enrich_borrow_request(conn, dict(r))
        for r in conn.execute(
            f"""
            SELECT br.*, i.asset_tag, i.name AS item_name, i.category, i.unit, i.available_qty,
                   i.bin_location, i.requires_faculty_signoff, i.allow_non_member_borrow,
                   c.short_name AS club_short_name, c.accent_color
            FROM equipment_borrow_requests br
            JOIN inventory_items i ON i.id = br.item_id
            JOIN clubs c ON c.slug = br.club_slug
            WHERE br.club_slug IN ({placeholders}) AND br.status = 'pending'
            ORDER BY br.created_at DESC
            """,
            visible_clubs,
        ).fetchall()
    ]

    pending_qa_questions = []
    if auth.is_faculty_or_hod(user):
        pending_qa_questions = [
            dict(r)
            for r in conn.execute(
                """
                SELECT * FROM alumni_qa_questions
                WHERE moderation_status = 'pending_hod'
                ORDER BY created_at DESC
                """
            ).fetchall()
        ]

    return {
        "visible_clubs": visible_clubs,
        "applications": applications,
        "escalations": escalations,
        "pending_alumni": pending_alumni,
        "pending_safety": pending_safety,
        "pending_rd": pending_rd,
        "pending_component_requests": pending_component_requests,
        "pending_component_shipments": pending_component_shipments,
        "pending_idt_projects": pending_idt_projects,
        "pending_qa_questions": pending_qa_questions,
        "pending_borrow_requests": pending_borrow_requests,
        "roster": roster,
        "graduating_batches": graduating_batches,
        "is_hod": auth.is_hod(user),
    }


def review_application(conn: sqlite3.Connection, user: dict[str, Any] | None, app_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    app_row = conn.execute("SELECT * FROM membership_applications WHERE id = ?", (app_id,)).fetchone()
    if not app_row:
        raise APIError(404, "Application not found.")
    if not auth.can_review_applications(user, app_row["club_slug"]):
        raise APIError(403, "Only the HOD, Club Faculty Coordinator, or Club Lead can review applications.")

    decision = str(payload.get("status", "")).strip().lower()
    if decision not in ("approved", "rejected"):
        raise APIError(400, "Decision must be approved or rejected.")

    conn.execute(
        "UPDATE membership_applications SET status = ?, reviewed_by = ?, review_note = ? WHERE id = ?",
        (decision, user["id"], str(payload.get("review_note", "")).strip(), app_id),
    )

    if decision == "approved":
        # Find or create student account and grant curated membership in that club
        existing_user = conn.execute(
            "SELECT id FROM users WHERE LOWER(email) = ? OR UPPER(COALESCE(usn, '')) = ?",
            (app_row["email"].lower(), app_row["usn"].upper()),
        ).fetchone()
        if existing_user:
            target_uid = existing_user["id"]
        else:
            cur = conn.execute(
                """
                INSERT INTO users (email, usn, full_name, password_hash, global_role, batch_year, department, company_or_title, is_active, created_at)
                VALUES (?, ?, ?, ?, 'student', 2028, 'Aeronautical Engineering', ?, 1, ?)
                """,
                (
                    app_row["email"].lower(),
                    app_row["usn"].upper(),
                    app_row["applicant_name"],
                    hash_password("avartan2026"),
                    f"{app_row['semester']} Aero Student",
                    now_ts(),
                ),
            )
            target_uid = cur.lastrowid

        conn.execute(
            """
            INSERT INTO club_memberships (user_id, club_slug, club_role, status, joined_at)
            VALUES (?, ?, 'member', 'active', ?)
            ON CONFLICT(user_id, club_slug) DO UPDATE SET status = 'active', club_role = 'member'
            """,
            (target_uid, app_row["club_slug"], now_ts()),
        )

    conn.commit()
    return {"message": f"Application for {app_row['applicant_name']} ({app_row['usn']}) {decision}."}


def update_member_role(conn: sqlite3.Connection, user: dict[str, Any] | None, membership_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.is_faculty_or_hod(user):
        raise APIError(403, "Only HOD or Faculty Coordinators may promote, demote, or revoke club roles.")

    row = conn.execute("SELECT * FROM club_memberships WHERE id = ?", (membership_id,)).fetchone()
    if not row:
        raise APIError(404, "Membership record not found.")

    if payload.get("revoke"):
        conn.execute("UPDATE club_memberships SET status = 'revoked' WHERE id = ?", (membership_id,))
        conn.commit()
        return {"message": "Member access has been revoked."}

    new_role = str(payload.get("club_role", "")).strip()
    if new_role not in ("club_lead", "custodian", "member", "faculty_coordinator"):
        raise APIError(400, "Invalid club role.")

    conn.execute("UPDATE club_memberships SET club_role = ? WHERE id = ?", (new_role, membership_id))
    conn.commit()
    return {"message": f"Club role updated to {new_role}."}


def execute_batch_handover(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.is_hod(user):
        raise APIError(403, "Only the Head of Department can execute an Annual Batch Graduation Handover.")
    _require_fields(payload, ["batch_year"])
    batch_year = int(payload["batch_year"])

    graduating = conn.execute(
        "SELECT id, full_name, usn FROM users WHERE global_role = 'student' AND batch_year = ? AND is_active = 1",
        (batch_year,),
    ).fetchall()
    if not graduating:
        raise APIError(404, f"No active student accounts found for graduating batch {batch_year}.")

    uids = [r["id"] for r in graduating]
    placeholders = ",".join("?" for _ in uids)

    # Check if any graduating student still holds unreturned equipment
    open_loans = conn.execute(
        f"""
        SELECT borrower_name, borrower_usn, COUNT(*) AS cnt
        FROM inventory_transactions
        WHERE status = 'issued' AND UPPER(borrower_usn) IN (
            SELECT UPPER(COALESCE(usn, '')) FROM users WHERE id IN ({placeholders})
        )
        GROUP BY borrower_usn
        """,
        uids,
    ).fetchall()
    if open_loans and not payload.get("force"):
        names = ", ".join(f"{r['borrower_name']} ({r['borrower_usn']}: {r['cnt']} items)" for r in open_loans)
        raise APIError(
            409,
            f"Unable to complete batch handover — unreturned laboratory hardware is held by: {names}. Clear No-Dues first or confirm override handover.",
        )

    # Transition students -> verified alumni, issue Alumni Registration IDs, & update memberships
    for g_uid in uids:
        reg_no = _next_alumni_reg_no(conn, batch_year)
        conn.execute(
            """
            UPDATE users
            SET global_role = 'alumni',
                alumni_reg_no = CASE WHEN COALESCE(alumni_reg_no, '') = '' THEN ? ELSE alumni_reg_no END,
                company_or_title = 'Avartan Alumni Mentor — Batch of ' || ?
            WHERE id = ?
            """,
            (reg_no, batch_year, g_uid),
        )
    conn.execute(
        f"UPDATE club_memberships SET club_role = 'alumni_mentor', status = 'graduated' WHERE user_id IN ({placeholders}) AND status = 'active'",
        uids,
    )
    conn.commit()
    return {
        "transitioned_count": len(uids),
        "students": [dict(r) for r in graduating],
        "message": f"Batch {batch_year} handover complete: {len(uids)} student(s) had lab custodian access revoked and transitioned to Verified Alumni Mentors.",
    }


# ---------------------------------------------------------------------------
# Reports: Semester-End Lab Clearance (No-Dues) & Annual NAAC/NBA Summary
# ---------------------------------------------------------------------------

def get_no_dues_report(conn: sqlite3.Connection, usn_filter: str | None = None) -> dict[str, Any]:
    rows = conn.execute(
        """
        SELECT u.full_name, u.usn, u.email, u.batch_year, u.global_role
        FROM users u
        WHERE u.global_role = 'student' AND u.usn IS NOT NULL
        UNION
        SELECT DISTINCT t.borrower_name AS full_name, t.borrower_usn AS usn, t.borrower_email AS email, NULL AS batch_year, 'student' AS global_role
        FROM inventory_transactions t
        WHERE t.borrower_usn NOT IN (SELECT COALESCE(usn, '') FROM users)
        ORDER BY usn
        """
    ).fetchall()

    records = []
    seen_usns: set[str] = set()
    for r in rows:
        usn = (r["usn"] or "").upper()
        if not usn or usn in seen_usns:
            continue
        if usn_filter and usn_filter.strip().upper() not in usn and usn_filter.strip().lower() not in r["full_name"].lower():
            continue
        seen_usns.add(usn)

        open_tx = [
            _enrich_transaction(t)
            for t in conn.execute(
                """
                SELECT t.*, i.asset_tag, i.name AS item_name, c.short_name AS club_short_name
                FROM inventory_transactions t
                JOIN inventory_items i ON i.id = t.item_id
                JOIN clubs c ON c.slug = t.club_slug
                WHERE UPPER(t.borrower_usn) = ? AND t.status IN ('issued', 'damaged_return')
                """,
                (usn,),
            ).fetchall()
        ]
        overdue_cnt = sum(1 for t in open_tx if t["is_overdue"])
        damaged_cnt = sum(1 for t in open_tx if t["status"] == "damaged_return")

        if not open_tx:
            clearance_status = "CLEARED"
        elif damaged_cnt > 0:
            clearance_status = "HOLD — DAMAGED ITEM"
        elif overdue_cnt > 0:
            clearance_status = "HOLD — OVERDUE"
        else:
            clearance_status = "PENDING RETURN"

        records.append(
            {
                "usn": usn,
                "student_name": r["full_name"],
                "batch_year": r["batch_year"],
                "open_items_count": len(open_tx),
                "overdue_count": overdue_cnt,
                "clearance_status": clearance_status,
                "pending_items": [
                    f"{t['asset_tag']} ({t['item_name']} ×{t['quantity']}, due {t['due_date'] or 'N/A'})"
                    for t in open_tx
                ],
            }
        )

    return {
        "generated_at": now_ts(),
        "department": "Department of Aeronautical Engineering, Srinivas Institute of Technology",
        "records": records,
    }


def no_dues_csv(report: dict[str, Any]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["USN", "Student Name", "Batch", "Open Items", "Overdue Items", "Lab Clearance Status", "Pending Hardware"])
    for r in report["records"]:
        writer.writerow(
            [
                r["usn"],
                r["student_name"],
                r["batch_year"] or "",
                r["open_items_count"],
                r["overdue_count"],
                r["clearance_status"],
                "; ".join(r["pending_items"]),
            ]
        )
    return buf.getvalue()


def get_annual_report(conn: sqlite3.Connection) -> dict[str, Any]:
    clubs_summary = []
    for c in conn.execute("SELECT * FROM clubs ORDER BY slug").fetchall():
        slug = c["slug"]
        clubs_summary.append(
            {
                "slug": slug,
                "name": c["name"],
                "short_name": c["short_name"],
                "subdomain": c["subdomain"],
                "selected_members": conn.execute(
                    "SELECT COUNT(*) AS cnt FROM club_memberships WHERE club_slug = ? AND status = 'active'",
                    (slug,),
                ).fetchone()["cnt"],
                "inventory_skus": conn.execute(
                    "SELECT COUNT(*) AS cnt FROM inventory_items WHERE club_slug = ?",
                    (slug,),
                ).fetchone()["cnt"],
                "total_transactions": conn.execute(
                    "SELECT COUNT(*) AS cnt FROM inventory_transactions WHERE club_slug = ?",
                    (slug,),
                ).fetchone()["cnt"],
                "milestones_published": conn.execute(
                    "SELECT COUNT(*) AS cnt FROM lab_progress_posts WHERE club_slug = ?",
                    (slug,),
                ).fetchone()["cnt"],
                "alumni_sessions": conn.execute(
                    "SELECT COUNT(*) AS cnt FROM alumni_contributions WHERE club_slug = ? AND status IN ('approved', 'completed')",
                    (slug,),
                ).fetchone()["cnt"],
            }
        )

    alumni_sessions = [
        dict(r)
        for r in conn.execute(
            """
            SELECT title, alumni_name, alumni_batch, alumni_org, contribution_type, delivery_mode, proposed_date, status, impact_summary
            FROM alumni_contributions
            WHERE status IN ('approved', 'completed')
            ORDER BY proposed_date DESC
            """
        ).fetchall()
    ]

    rd_collabs = [
        dict(r)
        for r in conn.execute(
            """
            SELECT title, alumni_name, alumni_batch, organization, collab_type, status
            FROM alumni_rd_collaborations
            WHERE status IN ('discussion_scheduled', 'active_collab', 'completed')
            ORDER BY created_at DESC
            """
        ).fetchall()
    ]
    alumni_jobs_count = conn.execute("SELECT COUNT(*) AS cnt FROM alumni_job_openings").fetchone()["cnt"]
    alumni_components = [
        dict(r)
        for r in conn.execute(
            """
            SELECT cc.alumni_name, cc.alumni_batch, cc.alumni_org, cc.quantity_pledged, cc.received_at,
                   cr.request_code, cr.component_name, cr.project_name, cr.unit, c.short_name AS club_short_name
            FROM component_contributions cc
            JOIN component_requests cr ON cr.id = cc.request_id
            JOIN clubs c ON c.slug = cr.club_slug
            WHERE cc.status = 'received'
            ORDER BY cc.received_at DESC, cc.id DESC
            """
        ).fetchall()
    ]

    return {
        "generated_at": now_ts(),
        "institution": "Srinivas Institute of Technology, Mangaluru",
        "department": "Department of Aeronautical Engineering",
        "hod": "Dr. Praveen Shenoy",
        "non_monetary_note": "All alumni engagements recorded below represent voluntary academic, mentorship, and direct in-kind component contributions (laboratory hardware, technical workshops, career opportunities, and collaborative R&D) with no financial transactions.",
        "clubs": clubs_summary,
        "alumni_sessions": alumni_sessions,
        "alumni_rd_collaborations": rd_collabs,
        "alumni_jobs_count": alumni_jobs_count,
        "alumni_component_contributions": alumni_components,
        "idt_projects_count": conn.execute("SELECT COUNT(*) AS cnt FROM idt_projects WHERE approval_status = 'published'").fetchone()["cnt"],
        "idt_stakeholders_count": conn.execute("SELECT COALESCE(SUM(stakeholders_interviewed), 0) AS cnt FROM idt_projects WHERE approval_status = 'published'").fetchone()["cnt"],
    }


# ---------------------------------------------------------------------------
# Recruiter-Ready Associated Members, Verified Portfolios, Flyers & Gallery
# ---------------------------------------------------------------------------

def _serialize_contributor(conn: sqlite3.Connection, row: sqlite3.Row, club_slug: str | None = None) -> dict[str, Any]:
    u = dict(row)
    memberships = [
        dict(m)
        for m in conn.execute(
            """
            SELECT cm.club_slug, cm.club_role, cm.status, cm.joined_at, c.short_name AS club_short_name, c.accent_color
            FROM club_memberships cm
            JOIN clubs c ON c.slug = cm.club_slug
            WHERE cm.user_id = ? AND cm.status IN ('active', 'graduated')
            ORDER BY CASE cm.status WHEN 'active' THEN 1 ELSE 2 END, cm.club_slug
            """,
            (u["id"],),
        ).fetchall()
    ]
    c_filter = "AND mc.club_slug = ?" if (club_slug in VALID_CLUBS) else ""
    c_params: list[Any] = [u["id"], club_slug] if (club_slug in VALID_CLUBS) else [u["id"]]
    contribs = [
        dict(c)
        for c in conn.execute(
            f"""
            SELECT mc.*, cl.short_name AS club_short_name, cl.accent_color
            FROM member_contributions mc
            JOIN clubs cl ON cl.slug = mc.club_slug
            WHERE mc.user_id = ? {c_filter}
            ORDER BY mc.created_at DESC
            """,
            c_params,
        ).fetchall()
    ]
    return {
        "id": u["id"],
        "full_name": u["full_name"],
        "usn": u["usn"],
        "email": u["email"],
        "global_role": u["global_role"],
        "batch_year": u["batch_year"],
        "department": u["department"],
        "company_or_title": u["company_or_title"],
        "recruiter_headline": u.get("recruiter_headline") or u["company_or_title"],
        "skills_list": [s.strip() for s in (u.get("skills") or "").split(",") if s.strip()],
        "bio": u["bio"],
        "avatar_url": u.get("avatar_url") or "",
        "linkedin_url": u.get("linkedin_url") or "",
        "instagram_url": u.get("instagram_url") or "",
        "github_url": u.get("github_url") or "",
        "memberships": memberships,
        "contributions": contribs,
        "contributions_count": len(contribs),
    }


def get_contributors(conn: sqlite3.Connection, club_slug: str | None = None, query: str | None = None) -> dict[str, Any]:
    if club_slug and club_slug in VALID_CLUBS:
        rows = conn.execute(
            """
            SELECT DISTINCT u.*
            FROM users u
            JOIN club_memberships cm ON cm.user_id = u.id
            WHERE cm.club_slug = ? AND cm.status IN ('active', 'graduated') AND u.is_active = 1
            ORDER BY CASE u.global_role WHEN 'student' THEN 1 WHEN 'alumni' THEN 2 WHEN 'faculty' THEN 3 ELSE 4 END,
                     CASE cm.club_role WHEN 'club_lead' THEN 1 WHEN 'custodian' THEN 2 WHEN 'member' THEN 3 WHEN 'alumni_mentor' THEN 4 ELSE 5 END,
                     u.full_name
            """,
            (club_slug,),
        ).fetchall()
    else:
        rows = conn.execute(
            """
            SELECT DISTINCT u.*
            FROM users u
            JOIN club_memberships cm ON cm.user_id = u.id
            WHERE cm.status IN ('active', 'graduated') AND u.is_active = 1
              AND u.global_role IN ('student', 'alumni')
            ORDER BY CASE u.global_role WHEN 'student' THEN 1 ELSE 2 END, u.batch_year ASC, u.full_name
            """
        ).fetchall()

    result = [_serialize_contributor(conn, r, club_slug=club_slug) for r in rows]
    if query:
        q = query.strip().lower()
        result = [
            c
            for c in result
            if q in c["full_name"].lower()
            or q in (c["usn"] or "").lower()
            or q in (c["recruiter_headline"] or "").lower()
            or any(q in s.lower() for s in c["skills_list"])
            or any(q in m["club_short_name"].lower() for m in c["memberships"])
        ]
    return {"contributors": result}


def get_contributor_dossier(conn: sqlite3.Connection, key: str) -> dict[str, Any]:
    clean = key.strip()
    if clean.isdigit():
        row = conn.execute("SELECT * FROM users WHERE id = ? AND is_active = 1", (int(clean),)).fetchone()
    else:
        row = conn.execute(
            "SELECT * FROM users WHERE UPPER(COALESCE(usn, '')) = ? AND is_active = 1",
            (clean.upper(),),
        ).fetchone()
    if not row:
        raise APIError(404, f"Associated member profile '{key}' not found.")

    dossier = _serialize_contributor(conn, row, club_slug=None)
    usn_upper = (row["usn"] or "").upper()
    idt_rows = conn.execute(
        """
        SELECT p.*, COALESCE(c.short_name, 'Department of Aeronautical Engineering') AS club_short_name,
               COALESCE(c.accent_color, '#0284C7') AS accent_color
        FROM idt_projects p
        LEFT JOIN clubs c ON c.slug = p.linked_club
        WHERE p.approval_status = 'published'
          AND (p.student_user_id = ? OR (? != '' AND UPPER(COALESCE(p.student_usn, '')) = ?))
        ORDER BY p.created_at DESC
        """,
        (row["id"], usn_upper, usn_upper),
    ).fetchall()
    dossier["idt_projects"] = [
        {
            **dict(r),
            "sdg_list": [s.strip() for s in (r["sdg_tags"] or "").split(",") if s.strip()],
            "badge_list": [b.strip() for b in (r["side_badges"] or "").split(",") if b.strip()],
        }
        for r in idt_rows
    ]
    dossier["institution"] = "Srinivas Institute of Technology, Mangaluru"
    dossier["department"] = "Department of Aeronautical Engineering"
    dossier["verification_authority"] = "Dr. Praveen Shenoy, Professor & Head of Department"
    dossier["verified_at"] = today_str()
    return {"dossier": dossier}


def add_member_contribution(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(payload, ["club_slug", "member_usn", "category", "title", "role_played", "impact_metric", "description", "date_label"])
    slug = str(payload["club_slug"]).strip().lower()
    if slug not in VALID_CLUBS:
        raise APIError(400, "Invalid club.")
    if not auth.can_manage_inventory(user, slug):
        raise APIError(403, "Only Club Leads, Faculty Coordinators, or HOD can log HOD-verified recruiter contributions.")

    usn = str(payload["member_usn"]).strip().upper()
    target = conn.execute("SELECT id, full_name FROM users WHERE UPPER(COALESCE(usn, '')) = ?", (usn,)).fetchone()
    if not target:
        raise APIError(404, f"No user found with USN '{usn}'.")

    cat = str(payload["category"]).strip()
    valid_cats = ("Project Lead", "Competition Award", "Workshop Conducted", "Hardware Stewardship", "Research & Testing", "Alumni Mentorship")
    if cat not in valid_cats:
        raise APIError(400, f"Invalid category. Choose from: {', '.join(valid_cats)}")

    verifier = f"{user['full_name']}, {user.get('company_or_title') or 'Department Authority'}"
    cur = conn.execute(
        """
        INSERT INTO member_contributions (user_id, club_slug, category, title, role_played, impact_metric, description, date_label, verified_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            target["id"],
            slug,
            cat,
            str(payload["title"]).strip(),
            str(payload["role_played"]).strip(),
            str(payload["impact_metric"]).strip(),
            str(payload["description"]).strip(),
            str(payload["date_label"]).strip(),
            verifier,
            now_ts(),
        ),
    )
    conn.commit()
    return {"id": cur.lastrowid, "message": f"Verified contribution recorded on {target['full_name']}'s recruiter portfolio."}


def update_my_profile(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    if not user:
        raise APIError(401, "Sign in to update your profile links and recruiter bio.")

    def _safe_url(raw: Any) -> str:
        val = str(raw or "").strip()
        if not val:
            return ""
        if val.startswith(("https://", "http://", "/static/")):
            return val
        return f"https://{val}"

    conn.execute(
        """
        UPDATE users
        SET recruiter_headline = ?, skills = ?, bio = ?, avatar_url = ?,
            linkedin_url = ?, instagram_url = ?, github_url = ?
        WHERE id = ?
        """,
        (
            str(payload.get("recruiter_headline", user.get("recruiter_headline", ""))).strip(),
            str(payload.get("skills", user.get("skills", ""))).strip(),
            str(payload.get("bio", user.get("bio", ""))).strip(),
            _safe_url(payload.get("avatar_url", user.get("avatar_url", ""))),
            _safe_url(payload.get("linkedin_url", user.get("linkedin_url", ""))),
            _safe_url(payload.get("instagram_url", user.get("instagram_url", ""))),
            _safe_url(payload.get("github_url", user.get("github_url", ""))),
            user["id"],
        ),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    return {"user": auth.serialize_user(conn, row), "message": "Your recruiter profile, photo, and social links have been updated."}


def create_event_media(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(payload, ["club_slug", "event_type", "title", "event_date", "venue", "summary"])
    slug = str(payload["club_slug"]).strip().lower()
    if slug not in VALID_CLUBS:
        raise APIError(400, "Invalid club.")
    if not auth.is_club_member(user, slug):
        raise APIError(403, f"Only selected {slug.upper()} members, faculty, or HOD can publish flyers, brochures, and competition records.")

    etype = str(payload["event_type"]).strip()
    if etype not in ("Workshop", "Competition", "Brochure", "Flyer"):
        raise APIError(400, "event_type must be Workshop, Competition, Brochure, or Flyer.")

    default_flyer = "/static/images/flyer-saosc-drone.jpg" if slug == "saosc" else ("/static/images/flyer-lakshya-rocket.jpg" if slug == "lakshya" else "/static/images/club-parallax.jpg")
    raw_highlights = str(payload.get("highlights", "")).strip()
    norm_highlights = "|".join(line.strip() for line in raw_highlights.replace("|", "\n").splitlines() if line.strip())

    cur = conn.execute(
        """
        INSERT INTO club_events_media (
            club_slug, event_type, title, subtitle, event_date, venue, achievement_badge,
            participants_count, summary, highlights, flyer_image_url, brochure_file_url, created_by, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            slug,
            etype,
            str(payload["title"]).strip(),
            str(payload.get("subtitle", "")).strip(),
            str(payload["event_date"]).strip(),
            str(payload["venue"]).strip(),
            str(payload.get("achievement_badge", "")).strip(),
            int(payload.get("participants_count") or 0),
            str(payload["summary"]).strip(),
            norm_highlights,
            str(payload.get("flyer_image_url", "")).strip() or default_flyer,
            str(payload.get("brochure_file_url", "")).strip(),
            user["id"],
            now_ts(),
        ),
    )
    conn.commit()
    return {"id": cur.lastrowid, "message": f"{etype} '{payload['title']}' published to {slug.upper()} Showcase."}


def add_gallery_photo(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(payload, ["club_slug", "photo_category", "title", "caption", "image_url"])
    slug = str(payload["club_slug"]).strip().lower()
    if slug not in VALID_CLUBS:
        raise APIError(400, "Invalid club.")
    if not auth.is_club_member(user, slug):
        raise APIError(403, f"Only selected {slug.upper()} members, faculty, or HOD can add lab gallery photos.")

    pcat = str(payload["photo_category"]).strip()
    if pcat not in ("Club & Lab", "Sensors & Equipment", "Workshops & Competitions", "Team & People"):
        raise APIError(400, "Invalid photo_category.")

    cur = conn.execute(
        """
        INSERT INTO club_gallery_photos (club_slug, photo_category, title, caption, image_url, taken_date, uploaded_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            slug,
            pcat,
            str(payload["title"]).strip(),
            str(payload["caption"]).strip(),
            str(payload["image_url"]).strip(),
            str(payload.get("taken_date", today_str())).strip(),
            user["id"],
            now_ts(),
        ),
    )
    conn.commit()
    return {"id": cur.lastrowid, "message": "Photo added to the visual gallery."}


def upload_media_file(user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    if not user:
        raise APIError(401, "Please sign in to upload photos, flyers, or brochures.")
    _require_fields(payload, ["filename", "content_base64"])

    orig_name = Path(str(payload["filename"])).name
    ext = Path(orig_name).suffix.lower()
    if ext not in (".png", ".jpg", ".jpeg", ".webp", ".pdf"):
        raise APIError(400, "Supported upload formats: PNG, JPG, WEBP, or PDF.")

    raw_b64 = str(payload["content_base64"]).strip()
    if "," in raw_b64 and raw_b64.startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]
    try:
        data = base64.b64decode(raw_b64, validate=True)
    except Exception:
        raise APIError(400, "Invalid base64 file content.")

    if len(data) > 4_500_000:
        raise APIError(413, "File exceeds 4.5 MB limit.")

    safe_stem = re.sub(r"[^a-zA-Z0-9_-]", "_", Path(orig_name).stem)[:32] or "media"
    out_name = f"{secrets.token_hex(6)}_{safe_stem}{ext}"
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    (UPLOADS_DIR / out_name).write_bytes(data)
    return {"url": f"/static/uploads/{out_name}", "filename": out_name}


# ---------------------------------------------------------------------------
# Exclusive Main-Domain Alumni Portal: Jobs, R&D Desk & Avartan Orbital Honours
# ---------------------------------------------------------------------------

def _mask_inventory_donor(item: dict[str, Any], user: dict[str, Any] | None) -> None:
    """Respect donor anonymity inside club inventories for non-HOD viewers."""
    if item.get("donor_anonymous") and not auth.is_hod(user):
        batch = item.get("donor_batch")
        item["donor_name"] = f"Anonymous SIT Alumnus (Batch {batch})" if batch else "Anonymous SIT Alumnus"
        item["donor_email"] = ""
        item["donor_reg_no"] = ""
        item["donor_org"] = "Verified SIT Aeronautical Alumni Network"
        item["donor_linkedin"] = ""


def _parse_co_contributors(raw: Any) -> list[dict[str, Any]]:
    if isinstance(raw, list):
        return [x for x in raw if isinstance(x, dict)]
    if not raw:
        return []
    try:
        parsed = json.loads(str(raw))
        return [x for x in parsed if isinstance(x, dict)] if isinstance(parsed, list) else []
    except Exception:
        return []


def _mask_co_contributors(
    co_list: list[dict[str, Any]],
    user: dict[str, Any] | None,
    *,
    unmask_all: bool = False,
) -> list[dict[str, Any]]:
    is_hod = auth.is_hod(user)
    viewer_email = (user.get("email") or "").lower() if user else ""
    out: list[dict[str, Any]] = []
    for co in co_list:
        item = dict(co)
        anon = bool(item.get("is_anonymous"))
        is_self = bool(viewer_email and viewer_email == str(item.get("email") or "").lower())
        item["is_anonymous"] = anon
        if anon and not (unmask_all or is_hod or is_self):
            batch = item.get("batch_year")
            item["name"] = f"Anonymous SIT Alumnus (Batch {batch})" if batch else "Anonymous SIT Alumnus"
            item["email"] = ""
            item["alumni_reg_no"] = ""
            item["org"] = "Verified SIT Aeronautical Alumni Network"
            item["linkedin_url"] = ""
        elif anon:
            item["privacy_note"] = "Publicly Anonymous (visible only to HOD & Lead/Donor)"
        out.append(item)
    return out


def _resolve_co_contributors(
    conn: sqlite3.Connection,
    payload: dict[str, Any],
    lead_email: str,
) -> list[dict[str, Any]]:
    """Resolve co-contributing alumni entered by Alumni Code / SIT USN / Email for single-source joint shipment."""
    raw = payload.get("co_contributors") or payload.get("co_contributor_identifiers") or []
    if isinstance(raw, str):
        raw = [s.strip() for s in re.split(r"[\n,;]+", raw) if s.strip()]
    if not isinstance(raw, list):
        return []

    seen_emails = {lead_email.strip().lower()}
    resolved: list[dict[str, Any]] = []
    for entry in raw:
        if isinstance(entry, dict):
            ident = str(entry.get("identifier") or entry.get("alumni_reg_no") or entry.get("usn") or entry.get("email") or "").strip()
            co_anon = bool(entry.get("is_anonymous"))
        else:
            ident = str(entry).strip()
            co_anon = False
        if not ident:
            continue
        q_low = ident.lower()
        row = conn.execute(
            """
            SELECT * FROM users
            WHERE is_active = 1
              AND (LOWER(COALESCE(alumni_reg_no, '')) = ? OR LOWER(COALESCE(usn, '')) = ? OR LOWER(email) = ?)
            LIMIT 1
            """,
            (q_low, q_low, q_low),
        ).fetchone()
        if not row:
            raise APIError(
                404,
                f"Co-contributor '{ident}' was not found. Ask them to register once on Avartan or verify their Alumni Code / SIT Enrollment Number (USN).",
            )
        em = row["email"].strip().lower()
        if em in seen_emails:
            continue
        seen_emails.add(em)
        resolved.append(
            {
                "user_id": row["id"],
                "alumni_reg_no": row["alumni_reg_no"] or "",
                "name": row["full_name"],
                "email": em,
                "batch_year": row["batch_year"],
                "org": row["company_or_title"] or "SIT Aeronautical Engineering Alumnus",
                "linkedin_url": row["linkedin_url"] or "",
                "is_anonymous": co_anon,
            }
        )
    return resolved


def _save_component_bill(payload: dict[str, Any]) -> tuple[str, str]:
    """Validate and persist compulsory component purchase bill / vendor invoice (PDF, PNG, JPG, WEBP)."""
    existing_url = str(payload.get("bill_file_url") or "").strip()
    existing_name = str(payload.get("bill_filename") or "").strip()
    raw_b64 = str(payload.get("bill_content_base64") or "").strip()

    if raw_b64:
        orig_name = Path(existing_name or "component_bill.pdf").name
        ext = Path(orig_name).suffix.lower()
        if ext not in (".pdf", ".png", ".jpg", ".jpeg", ".webp"):
            raise APIError(400, "Component purchase bill must be a PDF, PNG, JPG, or WEBP file.")
        if "," in raw_b64 and raw_b64.startswith("data:"):
            raw_b64 = raw_b64.split(",", 1)[1]
        try:
            data = base64.b64decode(raw_b64, validate=True)
        except Exception:
            raise APIError(400, "Invalid component bill file content.")
        if len(data) == 0:
            raise APIError(400, "Attached component bill file is empty.")
        if len(data) > 4_500_000:
            raise APIError(413, "Component bill file exceeds 4.5 MB limit.")
        safe_stem = re.sub(r"[^a-zA-Z0-9_-]", "_", Path(orig_name).stem)[:36] or "bill"
        out_name = f"bill_{secrets.token_hex(6)}_{safe_stem}{ext}"
        bills_dir = UPLOADS_DIR / "bills"
        bills_dir.mkdir(parents=True, exist_ok=True)
        (bills_dir / out_name).write_bytes(data)
        return f"/static/uploads/bills/{out_name}", orig_name

    if existing_url and existing_url.startswith("/static/"):
        return existing_url, existing_name or Path(existing_url).name

    raise APIError(
        400,
        "Please attach the component purchase bill / vendor invoice (PDF, JPG, or PNG). All equipment cost details are recorded exclusively through the attached bill.",
    )


def _mask_contribution(c: dict[str, Any], user: dict[str, Any] | None) -> dict[str, Any]:
    """Mask anonymous donor & co-contributor details while keeping HOD & donor visibility intact."""
    is_hod = auth.is_hod(user)
    is_owner = bool(
        user
        and (
            (c.get("alumni_user_id") and c["alumni_user_id"] == user["id"])
            or (user.get("email") and user["email"].lower() == (c.get("alumni_email") or "").lower())
        )
    )
    anon = bool(c.get("is_anonymous"))
    c["is_anonymous"] = anon
    c["pledged_share_inr"] = 0
    c["can_update_stage"] = bool((is_hod or is_owner) and c.get("status") != "received")
    if not c.get("shipment_stage"):
        c["shipment_stage"] = "inducted" if c.get("status") == "received" else ("in_transit" if c.get("status") == "in_transit" else "pledged")
    raw_cos = _parse_co_contributors(c.get("co_contributors_json"))
    c["co_contributors"] = _mask_co_contributors(raw_cos, user, unmask_all=(is_hod or is_owner))
    c["is_joint_collab"] = bool(raw_cos or c.get("pledge_type") == "joint_share")
    c["collaborators_count"] = 1 + len(raw_cos)
    batch = c.get("alumni_batch")
    anon_label = f"Anonymous SIT Alumnus (Batch {batch})" if batch else "Anonymous SIT Alumnus"
    if anon:
        if not (is_hod or is_owner):
            c["alumni_name"] = anon_label
            c["alumni_email"] = ""
            c["alumni_reg_no"] = ""
            c["alumni_org"] = "Verified SIT Aeronautical Alumni Network"
            c["alumni_linkedin"] = ""
            if "linkedin_url" in c:
                c["linkedin_url"] = ""
            c["avatar_url"] = ""
        else:
            c["privacy_note"] = "Publicly Anonymous (visible only to HOD & Donor)"
    return c


def _compute_honour_roll(conn: sqlite3.Connection) -> list[dict[str, Any]]:
    """Aggregate alumni contributions across Components, Workshops, Careers & R&D into 4 departmental tiers."""
    profiles: dict[str, dict[str, Any]] = {}

    def ensure_entry(email: str, name: str, batch: int | None, org: str, linkedin: str = "") -> dict[str, Any]:
        key = email.strip().lower()
        if key not in profiles:
            u_row = conn.execute("SELECT * FROM users WHERE LOWER(email) = ?", (key,)).fetchone()
            profiles[key] = {
                "email": key,
                "name": u_row["full_name"] if u_row else name,
                "alumni_reg_no": (u_row["alumni_reg_no"] if u_row else "") or "",
                "batch_year": (u_row["batch_year"] if u_row and u_row["batch_year"] else batch),
                "organization": (u_row["company_or_title"] if u_row and u_row["company_or_title"] else org),
                "usn": u_row["usn"] if u_row else "",
                "avatar_url": (u_row["avatar_url"] if u_row else "") or "",
                "linkedin_url": (u_row["linkedin_url"] if u_row and u_row["linkedin_url"] else linkedin) or "",
                "instagram_url": (u_row["instagram_url"] if u_row else "") or "",
                "is_anonymous": False,
                "components_count": 0,
                "component_items": [],
                "badges_of_honour": [],
                "latest_hod_note": "",
                "primary_badge": "",
                "primary_badge_code": "",
                "workshops_count": 0,
                "jobs_count": 0,
                "rd_count": 0,
                "highlights": [],
                "hod_distinction": None,
                "citation_note": "",
                "awarded_by": "Dr. Praveen Shenoy, Professor & Head of Department",
                "awarded_at": today_str(),
            }
        elif linkedin and not profiles[key]["linkedin_url"]:
            profiles[key]["linkedin_url"] = linkedin
        return profiles[key]

    # Seed all registered alumni users so active contributors appear consistently
    for u in conn.execute("SELECT * FROM users WHERE global_role = 'alumni' AND is_active = 1").fetchall():
        ensure_entry(u["email"], u["full_name"], u["batch_year"], u["company_or_title"], u["linkedin_url"] or "")

    # 1. Verified Received In-Kind Component Contributions (+3 weight each) & Official Badges of Honour
    # Credits BOTH the Lead Alumnus (single-source shipper) AND every listed Co-Contributing Alumnus!
    def credit_honour_donor(
        cc: sqlite3.Row,
        *,
        is_anon: bool,
        anon_key: str,
        email: str,
        name: str,
        batch: int | None,
        org: str,
        linkedin: str,
        role_label: str,
    ) -> None:
        if is_anon:
            anon_name = f"Anonymous SIT Alumnus (Batch {batch})" if batch else "Anonymous SIT Alumnus"
            p = {
                "email": anon_key,
                "name": anon_name,
                "alumni_reg_no": "",
                "batch_year": batch,
                "organization": "Verified SIT Aeronautical Alumni Network",
                "usn": "",
                "avatar_url": "",
                "linkedin_url": "",
                "instagram_url": "",
                "is_anonymous": True,
                "components_count": 0,
                "component_items": [],
                "badges_of_honour": [],
                "latest_hod_note": "",
                "primary_badge": "",
                "primary_badge_code": "",
                "workshops_count": 0,
                "jobs_count": 0,
                "rd_count": 0,
                "highlights": [],
                "hod_distinction": None,
                "citation_note": "",
                "awarded_by": "Dr. Praveen Shenoy, Professor & Head of Department",
                "awarded_at": cc["received_at"] or today_str(),
            }
            profiles[anon_key] = p
        else:
            p = ensure_entry(email, name, batch, org, linkedin)

        p["components_count"] += 1
        unit_note = f"{role_label} · ×{cc['quantity_pledged']} {cc['unit']}" if role_label else f"×{cc['quantity_pledged']} {cc['unit']}"
        p["component_items"].append(f"{cc['component_name']} ({unit_note} for {cc['club_short_name']})")
        p["highlights"].append(f"Component Contributed ({cc['club_short_name']}): {cc['component_name']}")

        b_title = cc["badge_title"] or ("Joint Collaboration Patron" if cc["pledge_type"] == "joint_share" else "Equipment Benefactor")
        b_code = cc["badge_code"] or cc["hod_receipt_code"] or ""
        p_note = cc["hod_personal_note"] or cc["recognition_message"] or ""
        badge_rec = {
            "badge_title": b_title,
            "badge_code": b_code,
            "hod_personal_note": p_note,
            "component_name": cc["component_name"],
            "club_short_name": cc["club_short_name"],
            "request_code": cc["request_code"],
            "inducted_asset_tag": cc["inducted_asset_tag"] or "",
            "hod_receipt_code": cc["hod_receipt_code"] or "",
            "pledge_type": cc["pledge_type"] or "full_unit",
            "received_at": cc["received_at"] or "",
            "awarded_by": "Dr. Praveen Shenoy, Professor & Head of Department",
        }
        p["badges_of_honour"].append(badge_rec)
        if not p["primary_badge"]:
            p["primary_badge"] = b_title
            p["primary_badge_code"] = b_code
        if p_note and not p["latest_hod_note"]:
            p["latest_hod_note"] = p_note

    for cc in conn.execute(
        """
        SELECT cc.*, cr.component_name, cr.project_name, cr.unit, cr.request_code, c.short_name AS club_short_name
        FROM component_contributions cc
        JOIN component_requests cr ON cr.id = cc.request_id
        JOIN clubs c ON c.slug = cr.club_slug
        WHERE cc.status = 'received'
        ORDER BY cc.received_at DESC, cc.id DESC
        """
    ).fetchall():
        co_list = _parse_co_contributors(cc["co_contributors_json"])
        lead_role = "Joint Alumni Lead" if (co_list or cc["pledge_type"] == "joint_share") else ""
        credit_honour_donor(
            cc,
            is_anon=bool(cc["is_anonymous"]),
            anon_key=f"anonymous-patron-{cc['id']}",
            email=cc["alumni_email"],
            name=cc["alumni_name"],
            batch=cc["alumni_batch"],
            org=cc["alumni_org"],
            linkedin=cc["alumni_linkedin"] or "",
            role_label=lead_role,
        )
        for idx_co, co in enumerate(co_list, start=1):
            credit_honour_donor(
                cc,
                is_anon=bool(co.get("is_anonymous")),
                anon_key=f"anonymous-co-patron-{cc['id']}-{idx_co}",
                email=str(co.get("email") or ""),
                name=str(co.get("name") or "SIT Alumnus"),
                batch=co.get("batch_year"),
                org=str(co.get("org") or "SIT Aeronautical Engineering Alumnus"),
                linkedin=str(co.get("linkedin_url") or ""),
                role_label="Joint Alumni Co-Contributor",
            )

    # 2. Approved / Completed Workshops & Technical Lectures (+2 weight each)
    for w in conn.execute(
        "SELECT * FROM alumni_contributions WHERE status IN ('approved', 'completed')"
    ).fetchall():
        p = ensure_entry(w["alumni_email"], w["alumni_name"], w["alumni_batch"], w["alumni_org"])
        p["workshops_count"] += 1
        p["highlights"].append(f"{w['contribution_type']}: {w['title']}")

    # 3. Career / Internship Openings (+1 weight each)
    for j in conn.execute("SELECT * FROM alumni_job_openings").fetchall():
        p = ensure_entry(j["alumni_email"], j["alumni_name"], j["alumni_batch"], j["company"])
        p["jobs_count"] += 1
        p["highlights"].append(f"Career Opening ({j['role_type']}): {j['title']} at {j['company']}")

    # 4. R&D & Academic Collaborations (+3 weight each for active/completed/scheduled)
    for r in conn.execute(
        "SELECT * FROM alumni_rd_collaborations WHERE status != 'declined'"
    ).fetchall():
        p = ensure_entry(r["alumni_email"], r["alumni_name"], r["alumni_batch"], r["organization"])
        if r["status"] in ("discussion_scheduled", "active_collab", "completed"):
            p["rd_count"] += 1
            p["highlights"].append(f"Academic R&D ({r['collab_type']}): {r['title']}")

    # 5. Direct HOD Distinctions / Citations
    for h in conn.execute("SELECT * FROM alumni_honors").fetchall():
        p = ensure_entry(h["alumni_email"], h["alumni_name"], None, "")
        p["hod_distinction"] = h["distinction_title"]
        p["citation_note"] = h["citation_note"]
        p["awarded_by"] = h["awarded_by"]
        p["awarded_at"] = h["awarded_at"]

    roll = []
    for p in profiles.values():
        score = p["components_count"] * 3 + p["workshops_count"] * 2 + p["jobs_count"] * 1 + p["rd_count"] * 3
        pillars = sum(1 for x in (p["components_count"], p["workshops_count"], p["jobs_count"], p["rd_count"]) if x > 0)
        if score == 0 and not p["hod_distinction"]:
            continue

        if p["hod_distinction"]:
            tier = p["hod_distinction"]
            tier_key = "laureate" if "laureate" in tier.lower() or "karman" in tier.lower() or "kármán" in tier.lower() else "patron"
        elif score >= 8:
            tier = "Kármán Laureate"
            tier_key = "laureate"
        elif score >= 5 and pillars >= 2:
            tier = "Orbital Patron"
            tier_key = "patron"
        elif score >= 3:
            tier = "Stratosphere Fellow"
            tier_key = "fellow"
        else:
            tier = "Flight Mentor"
            tier_key = "mentor"

        if not p["citation_note"]:
            parts = []
            if p["components_count"]:
                n = p["components_count"]
                parts.append(f"{n} direct laboratory {'component contribution' if n == 1 else 'component contributions'}")
            if p["workshops_count"]:
                n = p["workshops_count"]
                parts.append(f"{n} technical {'workshop' if n == 1 else 'workshops'}")
            if p["jobs_count"]:
                n = p["jobs_count"]
                parts.append(f"{n} career {'opportunity' if n == 1 else 'opportunities'}")
            if p["rd_count"]:
                n = p["rd_count"]
                parts.append(f"{n} collaborative R&D {'initiative' if n == 1 else 'initiatives'}")
            joined = ", ".join(parts) or "mentorship to SIT Aeronautical Engineering students"
            p["citation_note"] = (
                f"Conferred the distinction of {tier} in appreciation of voluntary academic, mentorship, and in-kind laboratory support to the "
                f"Department of Aeronautical Engineering, Srinivas Institute of Technology, Mangaluru — "
                f"contributing {joined}."
            )

        p["impact_score"] = score
        p["pillars_active"] = pillars
        p["tier"] = tier
        p["tier_key"] = tier_key
        roll.append(p)

    tier_rank = {"laureate": 1, "patron": 2, "fellow": 3, "mentor": 4}
    roll.sort(key=lambda x: (tier_rank.get(x["tier_key"], 9), -x["impact_score"], x["name"]))
    return roll


def _list_component_requests(conn: sqlite3.Connection, user: dict[str, Any] | None) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    is_fac = auth.is_faculty_or_hod(user)
    rows = conn.execute(
        """
        SELECT cr.*, c.short_name AS club_short_name, c.name AS club_name, c.accent_color, c.location AS club_location
        FROM component_requests cr
        JOIN clubs c ON c.slug = cr.club_slug
        ORDER BY
            CASE cr.approval_status WHEN 'pending_hod' THEN 0 ELSE 1 END,
            CASE cr.status WHEN 'open' THEN 1 WHEN 'pledged' THEN 2 WHEN 'partially_received' THEN 3 ELSE 4 END,
            CASE cr.priority WHEN 'Essential' THEN 1 WHEN 'High Priority' THEN 2 ELSE 3 END,
            cr.created_at DESC
        """
    ).fetchall()

    requests_out: list[dict[str, Any]] = []
    for r in rows:
        rd = dict(r)
        is_requester = bool(user and rd.get("requested_by_user_id") == user["id"])
        if rd["approval_status"] != "published" and not is_fac and not is_requester:
            continue
        contribs = [
            dict(c)
            for c in conn.execute(
                """
                SELECT cc.*, u.avatar_url AS user_avatar_url, u.linkedin_url AS user_linkedin_url
                FROM component_contributions cc
                LEFT JOIN users u ON LOWER(u.email) = LOWER(cc.alumni_email)
                WHERE cc.request_id = ?
                ORDER BY CASE cc.status WHEN 'received' THEN 1 WHEN 'in_transit' THEN 2 ELSE 3 END, cc.created_at DESC
                """,
                (rd["id"],),
            ).fetchall()
        ]
        for c in contribs:
            c["avatar_url"] = c.pop("user_avatar_url", "") or ""
            if not c.get("alumni_linkedin"):
                c["alumni_linkedin"] = c.get("user_linkedin_url") or ""
            c.pop("user_linkedin_url", None)
            _mask_contribution(c, user)
        rd["contributions"] = contribs
        rd["is_alumni_initiated"] = bool(rd.get("is_alumni_initiated"))
        rd["hod_assign_lab"] = bool(rd.get("hod_assign_lab"))
        rd["item_condition"] = rd.get("item_condition") or "Brand New"
        rd["club_display_label"] = (
            "Received by HOD Only"
            if (rd["hod_assign_lab"] and rd["status"] != "received")
            else rd["club_short_name"]
        )
        if rd["is_alumni_initiated"] and contribs and contribs[0].get("is_anonymous"):
            if not contribs[0].get("privacy_note"):
                rd["requested_by_name"] = contribs[0]["alumni_name"]
                rd["requested_by_usn"] = ""
        rd["allow_joint_pledge"] = bool(rd.get("allow_joint_pledge") or any(c.get("is_joint_collab") for c in contribs))
        rd["estimated_cost_inr"] = 0
        rd["target_contributors"] = max(1, int(rd.get("target_contributors") or 1))
        total_collabs = sum(int(c.get("collaborators_count") or 1) for c in contribs)
        rd["joint_contributors_count"] = total_collabs
        rd["remaining_qty"] = max(0, int(rd["quantity_needed"]) - int(rd["quantity_pledged"]))
        rd["can_confirm_receipt"] = auth.is_hod(user)
        requests_out.append(rd)

    patrons = [
        dict(p)
        for p in conn.execute(
            """
            SELECT cc.*, cr.request_code, cr.component_name, cr.project_name, cr.category, cr.unit,
                   c.short_name AS club_short_name, c.accent_color,
                   u.avatar_url AS user_avatar_url, u.linkedin_url AS user_linkedin_url
            FROM component_contributions cc
            JOIN component_requests cr ON cr.id = cc.request_id
            JOIN clubs c ON c.slug = cr.club_slug
            LEFT JOIN users u ON LOWER(u.email) = LOWER(cc.alumni_email)
            WHERE cc.status = 'received'
            ORDER BY cc.received_at DESC, cc.id DESC
            """
        ).fetchall()
    ]
    for p in patrons:
        p["avatar_url"] = p.pop("user_avatar_url", "") or ""
        p["linkedin_url"] = p.get("alumni_linkedin") or p.pop("user_linkedin_url", "") or ""
        p.pop("user_linkedin_url", None)
        _mask_contribution(p, user)
    return requests_out, patrons


def get_alumni_portal(conn: sqlite3.Connection, user: dict[str, Any] | None) -> dict[str, Any]:
    # 1. Career & Internship Openings
    user_usn = (user.get("usn") or "").upper() if user else ""
    applied_job_ids: set[int] = set()
    if user_usn:
        applied_job_ids = {
            r["job_id"]
            for r in conn.execute("SELECT job_id FROM job_interests WHERE UPPER(usn) = ?", (user_usn,)).fetchall()
        }

    def _enrich_applicant(app_row: sqlite3.Row) -> dict[str, Any]:
        ad = dict(app_row)
        usn_up = (ad.get("usn") or "").strip().upper()
        u_row = conn.execute(
            "SELECT id, linkedin_url, github_url FROM users WHERE UPPER(COALESCE(usn, '')) = ? OR LOWER(email) = ? LIMIT 1",
            (usn_up, (ad.get("email") or "").strip().lower()),
        ).fetchone()
        if not ad.get("linkedin_url") and u_row and u_row["linkedin_url"]:
            ad["linkedin_url"] = u_row["linkedin_url"]
        if not ad.get("portfolio_url") and u_row and u_row["github_url"]:
            ad["portfolio_url"] = u_row["github_url"]
        clubs_list = []
        if u_row:
            clubs_list = [
                f"{m['short_name']} ({m['club_role'].replace('_', ' ').title()})"
                for m in conn.execute(
                    """
                    SELECT c.short_name, cm.club_role
                    FROM club_memberships cm
                    JOIN clubs c ON c.slug = cm.club_slug
                    WHERE cm.user_id = ? AND cm.status = 'active'
                    """,
                    (u_row["id"],),
                ).fetchall()
            ]
        ad["clubs"] = clubs_list
        raw_ids = ad.get("idt_project_ids_json") or "[]"
        try:
            pid_list = [int(x) for x in json.loads(raw_ids) if str(x).isdigit()]
        except (TypeError, ValueError):
            pid_list = []
        idt_list = []
        if pid_list:
            ph = ",".join("?" for _ in pid_list)
            idt_list = [
                dict(p)
                for p in conn.execute(
                    f"SELECT id, discovery_code, title, side_stage, linked_club FROM idt_projects WHERE id IN ({ph})",
                    pid_list,
                ).fetchall()
            ]
        ad["idt_projects"] = idt_list
        ad["prerequisites_confirmed"] = bool(ad.get("prerequisites_confirmed", 1))
        return ad

    jobs = []
    for r in conn.execute(
        """
        SELECT j.*, COALESCE(c.short_name, 'All Aeronautical Labs') AS target_club_label,
               (SELECT COUNT(*) FROM job_interests ji WHERE ji.job_id = j.id) AS interest_count
        FROM alumni_job_openings j
        LEFT JOIN clubs c ON c.slug = j.target_club
        ORDER BY CASE j.status WHEN 'open' THEN 1 ELSE 2 END, j.created_at DESC
        """
    ).fetchall():
        jd = dict(r)
        jd["skills_list"] = [s.strip() for s in (jd.get("skills_required") or "").split(",") if s.strip()]
        jd["prerequisites_list"] = [
            ln.strip().lstrip("•-*").strip()
            for ln in (jd.get("prerequisites") or "").splitlines()
            if ln.strip()
        ]
        jd["require_resume"] = bool(jd.get("require_resume"))
        jd["require_linkedin"] = bool(jd.get("require_linkedin"))
        jd["require_idt"] = bool(jd.get("require_idt"))
        jd["club_membership_required"] = bool(jd.get("club_membership_required"))
        jd["has_applied"] = jd["id"] in applied_job_ids
        jd["my_application"] = None
        if user_usn and jd["has_applied"]:
            my_row = conn.execute(
                "SELECT * FROM job_interests WHERE job_id = ? AND UPPER(usn) = ? LIMIT 1",
                (jd["id"], user_usn),
            ).fetchone()
            if my_row:
                jd["my_application"] = _enrich_applicant(my_row)
        if auth.is_faculty_or_hod(user) or (user and user.get("email", "").lower() == jd["alumni_email"].lower()):
            jd["applicants"] = [
                _enrich_applicant(a)
                for a in conn.execute(
                    "SELECT * FROM job_interests WHERE job_id = ? ORDER BY created_at DESC",
                    (jd["id"],),
                ).fetchall()
            ]
        else:
            jd["applicants"] = []
        jobs.append(jd)

    # 2. R&D & Academic Collaborations (Direct line to Dr. Praveen Shenoy)
    rd_rows = conn.execute(
        """
        SELECT r.*, COALESCE(c.short_name, 'Department-Wide (SIT Aeronautical)') AS target_lab_label
        FROM alumni_rd_collaborations r
        LEFT JOIN clubs c ON c.slug = r.target_lab
        ORDER BY CASE r.status
            WHEN 'active_collab' THEN 1
            WHEN 'discussion_scheduled' THEN 2
            WHEN 'pending_review' THEN 3
            WHEN 'completed' THEN 4
            ELSE 5 END, r.created_at DESC
        """
    ).fetchall()
    rd_collabs = []
    for r in rd_rows:
        rd = dict(r)
        if rd["status"] in ("active_collab", "discussion_scheduled", "completed") or auth.is_faculty_or_hod(user) or (
            user and user.get("email", "").lower() == rd["alumni_email"].lower()
        ):
            rd_collabs.append(rd)

    # 3. Workshops & Technical Mentorship
    workshops = get_alumni_overview(conn, user, club_slug=None)

    # 4. Direct In-Kind Component Requests & Recognized Component Patrons
    component_requests, component_patrons = _list_component_requests(conn, user)

    # 5. Avartan Orbital Honour Roll
    honour_roll = _compute_honour_roll(conn)

    # Determine which clubs the current user can submit component requests for
    requestable_clubs = []
    if user:
        if auth.is_faculty_or_hod(user):
            requestable_clubs = list(VALID_CLUBS)
        else:
            requestable_clubs = [
                m["club_slug"]
                for m in user.get("memberships", [])
                if m["status"] == "active" and m["club_slug"] in VALID_CLUBS
            ]

    # 6. Dedicated Alumni Directory (Inspiring Profiles), 1-to-1 Mentorship & HOD-Moderated Q&A Board
    alumni_directory = _list_alumni_directory(conn, honour_roll)
    mentorship_requests = _list_mentorship_requests(conn, user)
    qa_questions = _list_qa_board(conn, user)
    mentorship_stats = {
        "total_alumni": len(alumni_directory),
        "open_mentors": sum(1 for a in alumni_directory if a["open_to_mentorship"]),
        "total_qa_published": sum(1 for q in qa_questions if q["moderation_status"] == "published"),
        "total_qa_pending": sum(1 for q in qa_questions if q["moderation_status"] == "pending_hod"),
        "total_qa_answers": sum(len(q.get("answers", [])) for q in qa_questions if q["moderation_status"] == "published"),
        "total_mentorships_completed": conn.execute(
            "SELECT COUNT(*) AS cnt FROM alumni_mentorship_requests WHERE status IN ('accepted', 'answered')"
        ).fetchone()["cnt"],
    }

    idt_bundle = get_idt_showcase(conn, user)
    return {
        "faculty_incharge": {
            "name": "Dr. Praveen Shenoy",
            "title": "Professor & Head of Department",
            "email": "hod.aero@sitmng.ac.in",
            "department": "Department of Aeronautical Engineering, Srinivas Institute of Technology, Mangaluru",
        },
        "shipping_address": DEPARTMENT_SHIPPING_ADDRESS,
        "requestable_clubs": requestable_clubs,
        "recognition_tiers": [
            {"key": "mentor", "name": "Flight Mentor", "rule": "Verified technical workshop, career opening, or design review", "level": "Tier I · Academic Mentor"},
            {"key": "fellow", "name": "Stratosphere Fellow", "rule": "Direct laboratory component contribution, active R&D collaboration, or multiple technical sessions", "level": "Tier II · Lab & Research Fellow"},
            {"key": "patron", "name": "Orbital Patron", "rule": "Sustained contributions across two or more pillars (Components, Workshops, Careers, R&D)", "level": "Tier III · Multi-Pillar Patron"},
            {"key": "laureate", "name": "Kármán Laureate", "rule": "Distinguished multi-pillar service or direct Departmental Citation by the Head of Department", "level": "Tier IV · Highest Distinction"},
        ],
        "alumni_directory": alumni_directory,
        "mentorship_requests": mentorship_requests,
        "mentorship_stats": mentorship_stats,
        "qa_questions": qa_questions,
        "component_requests": component_requests,
        "component_patrons": component_patrons,
        "jobs": jobs,
        "rd_collaborations": rd_collabs,
        "workshops": workshops,
        "honour_roll": honour_roll,
        "idt_glimpse": [p for p in idt_bundle["projects"] if p["approval_status"] == "published"][:3],
        "idt_summary": idt_bundle["summary"],
        "idt_portal_url": SITMNG_IDT_PORTAL_URL,
    }


def create_component_request(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(payload, ["club_slug", "project_name", "component_name", "category", "specifications", "quantity_needed"])
    slug = str(payload["club_slug"]).strip().lower()
    if slug not in VALID_CLUBS:
        raise APIError(400, "Invalid club selected.")
    if not auth.is_club_member(user, slug):
        raise APIError(403, f"Only authenticated {slug.upper()} members, custodians, faculty, or the Head of Department may submit component requests.")

    cat = str(payload["category"]).strip()
    if cat not in VALID_COMPONENT_CATEGORIES:
        raise APIError(400, f"Invalid category. Choose from: {', '.join(VALID_COMPONENT_CATEGORIES)}")

    priority = str(payload.get("priority", "Standard")).strip()
    if priority not in ("Essential", "High Priority", "Standard"):
        priority = "Standard"

    try:
        qty = int(payload["quantity_needed"])
    except (TypeError, ValueError):
        raise APIError(400, "Quantity required must be a whole number.")
    if qty < 1 or qty > 200:
        raise APIError(400, "Quantity required must be between 1 and 200.")

    ref_url = str(payload.get("reference_url", "")).strip()
    if ref_url and not ref_url.startswith(("https://", "http://")):
        ref_url = f"https://{ref_url}"

    # Auto-generate sequential reference code (AVT-COMP-007, etc.)
    max_id = conn.execute("SELECT COALESCE(MAX(id), 0) AS mid FROM component_requests").fetchone()["mid"]
    req_code = f"AVT-COMP-{max_id + 1:03d}"

    allow_joint = 1 if payload.get("allow_joint_pledge") else 0
    estimated_cost = 0
    try:
        target_contribs = max(1, min(int(payload.get("target_contributors") or (2 if allow_joint else 1)), 25))
    except (TypeError, ValueError):
        target_contribs = 2 if allow_joint else 1

    # HOD, Faculty, Club Leads & Custodians publish directly; regular student members route through HOD approval
    approval_status = "published" if auth.can_manage_inventory(user, slug) else "pending_hod"

    cur = conn.execute(
        """
        INSERT INTO component_requests (
            request_code, club_slug, project_name, component_name, category, manufacturer_model,
            specifications, reference_url, quantity_needed, quantity_pledged, quantity_received,
            unit, priority, needed_by, allow_joint_pledge, estimated_cost_inr, target_contributors,
            requested_by_user_id, requested_by_name, requested_by_usn,
            approval_status, status, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)
        """,
        (
            req_code,
            slug,
            str(payload["project_name"]).strip(),
            str(payload["component_name"]).strip(),
            cat,
            str(payload.get("manufacturer_model", "")).strip(),
            str(payload["specifications"]).strip(),
            ref_url,
            qty,
            str(payload.get("unit", "units")).strip() or "units",
            priority,
            str(payload.get("needed_by", "")).strip(),
            allow_joint,
            estimated_cost,
            target_contribs,
            user["id"],
            user["full_name"],
            user.get("usn") or "",
            approval_status,
            now_ts(),
        ),
    )
    conn.commit()
    msg = (
        f"Component request {req_code} published to the Avartan Alumni Portal."
        if approval_status == "published"
        else f"Component request {req_code} submitted for Head of Department verification prior to alumni publication."
    )
    return {"id": cur.lastrowid, "request_code": req_code, "approval_status": approval_status, "message": msg}


def review_component_request_approval(conn: sqlite3.Connection, user: dict[str, Any] | None, request_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.is_faculty_or_hod(user):
        raise APIError(403, "Only the Head of Department or Faculty Coordinator may approve component requests.")
    decision = str(payload.get("approval_status", "")).strip().lower()
    if decision not in ("published", "declined"):
        raise APIError(400, "Decision must be published or declined.")
    row = conn.execute("SELECT id, request_code FROM component_requests WHERE id = ?", (request_id,)).fetchone()
    if not row:
        raise APIError(404, "Component request not found.")
    conn.execute("UPDATE component_requests SET approval_status = ? WHERE id = ?", (decision, request_id))
    conn.commit()
    action_label = "published to the Alumni Portal" if decision == "published" else "declined"
    return {"message": f"Component request {row['request_code']} has been {action_label}."}


def _next_pledge_receipt_no(conn: sqlite3.Connection) -> str:
    yr = datetime.now().year
    seq = conn.execute(
        "SELECT COUNT(*) AS cnt FROM component_contributions WHERE COALESCE(pledge_receipt_no, '') != ''"
    ).fetchone()["cnt"] + 1
    while True:
        cand = f"AVT-SHP-{yr}-{seq:04d}"
        if not conn.execute("SELECT 1 FROM component_contributions WHERE pledge_receipt_no = ?", (cand,)).fetchone():
            return cand
        seq += 1


def _build_pledge_receipt(
    conn: sqlite3.Connection,
    contribution_id: int,
    user: dict[str, Any] | None,
    *,
    unmask_for_submitter: bool = False,
) -> dict[str, Any]:
    row = conn.execute(
        """
        SELECT cc.*, cr.request_code, cr.component_name, cr.project_name, cr.category,
               cr.manufacturer_model, cr.unit, cr.quantity_needed, cr.allow_joint_pledge,
               cr.estimated_cost_inr, cr.target_contributors, cr.is_alumni_initiated,
               cr.item_condition, cr.hod_assign_lab, cr.club_slug,
               c.short_name AS club_short_name, c.name AS club_name
        FROM component_contributions cc
        JOIN component_requests cr ON cr.id = cc.request_id
        JOIN clubs c ON c.slug = cr.club_slug
        WHERE cc.id = ?
        """,
        (contribution_id,),
    ).fetchone()
    if not row:
        raise APIError(404, "Shipment / pledge receipt record not found.")

    c = dict(row)
    is_hod = auth.is_hod(user)
    is_owner = bool(
        user
        and (
            (c.get("alumni_user_id") and c["alumni_user_id"] == user["id"])
            or (user.get("email") and user["email"].lower() == (c.get("alumni_email") or "").lower())
        )
    )
    anon = bool(c.get("is_anonymous"))
    can_see_real = unmask_for_submitter or is_hod or is_owner
    batch = c.get("alumni_batch")
    anon_label = f"Anonymous SIT Alumnus (Batch {batch})" if batch else "Anonymous SIT Alumnus"

    donor_name = c["alumni_name"] if (not anon or can_see_real) else anon_label
    donor_reg = (c.get("alumni_reg_no") or "") if (not anon or can_see_real) else ""
    donor_email = c["alumni_email"] if (not anon or can_see_real) else ""
    donor_org = c["alumni_org"] if (not anon or can_see_real) else "Verified SIT Aeronautical Alumni Network"
    privacy_note = (
        "Publicly Anonymous (your verified Alumni ID is recorded privately on this receipt and with the Head of Department only)."
        if (anon and can_see_real)
        else ("Publicly Anonymous Alumnus" if anon else "")
    )

    raw_cos = _parse_co_contributors(c.get("co_contributors_json"))
    co_contributors = _mask_co_contributors(raw_cos, user, unmask_all=can_see_real)
    is_joint_collab = bool(raw_cos or c.get("pledge_type") == "joint_share")

    target_lab_label = (
        "Received Exclusively by Head of Department (Lab Allocated by HOD on Arrival)"
        if (c.get("hod_assign_lab") and c.get("status") != "received")
        else c["club_name"]
    )
    receipt_no = c.get("pledge_receipt_no") or f"AVT-SHP-{datetime.now().year}-{c['id']:04d}"

    return {
        "contribution_id": c["id"],
        "pledge_receipt_no": receipt_no,
        "request_code": c["request_code"],
        "issued_at": c["created_at"],
        "authorized_receiver": "Dr. Praveen Shenoy, Professor & Head of Department (HOD Only)",
        "is_alumni_initiated": bool(c.get("is_alumni_initiated")),
        "is_joint_collab": is_joint_collab,
        "pledge_type": c["pledge_type"],
        "donor_name": donor_name,
        "alumni_reg_no": donor_reg,
        "donor_email": donor_email,
        "donor_org": donor_org,
        "donor_batch": batch,
        "is_anonymous": anon,
        "privacy_note": privacy_note,
        "co_contributors": co_contributors,
        "collaborators_count": 1 + len(co_contributors),
        "component_name": c["component_name"],
        "manufacturer_model": c.get("manufacturer_model") or "",
        "category": c["category"],
        "item_condition": c.get("item_condition") or "Brand New",
        "project_name": c["project_name"],
        "target_lab_label": target_lab_label,
        "quantity_pledged": c["quantity_pledged"],
        "unit": c["unit"],
        "dispatch_method": c["dispatch_method"],
        "courier_tracking": c.get("courier_tracking") or "",
        "expected_delivery_date": c.get("expected_delivery_date") or "",
        "shipment_stage": c.get("shipment_stage") or c["status"],
        "status": c["status"],
        "hod_receipt_code": c.get("hod_receipt_code") or "",
        "inducted_asset_tag": c.get("inducted_asset_tag") or "",
        "bill_file_url": c.get("bill_file_url") or "",
        "bill_filename": c.get("bill_filename") or "",
        "shipping_address": DEPARTMENT_SHIPPING_ADDRESS,
        "non_monetary_note": "Official In-Kind Hardware Shipment Receipt — Strictly non-monetary; no financial figures are collected or displayed on Avartan. Equipment pricing is documented exclusively through the attached vendor bill. All shipments must be addressed exclusively to Dr. Praveen Shenoy, Head of Department.",
    }


def get_component_pledge_receipt(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    contribution_id: int,
) -> dict[str, Any]:
    return {"receipt": _build_pledge_receipt(conn, contribution_id, user, unmask_for_submitter=False)}


def pledge_component_contribution(conn: sqlite3.Connection, user: dict[str, Any] | None, request_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    req = conn.execute("SELECT * FROM component_requests WHERE id = ? AND approval_status = 'published'", (request_id,)).fetchone()
    if not req:
        raise APIError(404, "Published component request not found.")
    if req["status"] == "received":
        raise APIError(400, "This component request has already been fulfilled.")

    if not payload.get("in_kind_confirmed"):
        raise APIError(400, "Please confirm that this contribution is a direct in-kind physical hardware shipment with no monetary transaction collected by the platform.")

    # Compulsory vendor bill / component purchase invoice attachment
    bill_url, bill_name = _save_component_bill(payload)

    remaining = max(0, int(req["quantity_needed"]) - int(req["quantity_pledged"]))
    if remaining <= 0:
        raise APIError(400, "All required units for this request have already been pledged.")

    try:
        qty = int(payload.get("quantity_pledged") or 1)
    except (TypeError, ValueError):
        raise APIError(400, "Quantity pledged must be a whole number.")
    if qty < 1 or qty > remaining:
        raise APIError(400, f"Quantity pledged must be between 1 and {remaining}.")

    is_anonymous = 1 if payload.get("is_anonymous") else 0

    # Resolve Lead Alumnus automatically from Registration ID / Email / USN or signed-in session (zero repetitive entry)
    matched_user = None
    ident = str(payload.get("alumni_identifier", "")).strip().lower()
    if ident:
        matched_user = conn.execute(
            """
            SELECT * FROM users
            WHERE is_active = 1
              AND (LOWER(COALESCE(alumni_reg_no, '')) = ? OR LOWER(email) = ? OR LOWER(COALESCE(usn, '')) = ?)
            LIMIT 1
            """,
            (ident, ident, ident),
        ).fetchone()
        if not matched_user:
            raise APIError(404, f"No registered alumnus found for '{payload.get('alumni_identifier')}'. Please register once to receive your Avartan Alumni ID.")
    elif user and not payload.get("alumni_email"):
        matched_user = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    elif payload.get("alumni_email"):
        matched_user = conn.execute(
            "SELECT * FROM users WHERE LOWER(email) = ? AND is_active = 1",
            (str(payload["alumni_email"]).strip().lower(),),
        ).fetchone()

    if matched_user:
        alumni_uid = matched_user["id"]
        alumni_reg_no = matched_user["alumni_reg_no"] or ""
        alumni_name = matched_user["full_name"]
        alumni_email = matched_user["email"].lower()
        batch_int = matched_user["batch_year"]
        alumni_org = matched_user["company_or_title"] or str(payload.get("alumni_org", "")).strip() or "SIT Aeronautical Engineering Alumnus"
        linkedin = matched_user["linkedin_url"] or str(payload.get("alumni_linkedin", "")).strip()
    else:
        _require_fields(payload, ["alumni_name", "alumni_email", "alumni_org"])
        alumni_uid = user["id"] if user else None
        alumni_reg_no = ""
        alumni_name = str(payload["alumni_name"]).strip()
        alumni_email = str(payload["alumni_email"]).strip().lower()
        batch = payload.get("alumni_batch")
        batch_int = int(batch) if batch not in (None, "") else None
        alumni_org = str(payload["alumni_org"]).strip()
        linkedin = str(payload.get("alumni_linkedin", "")).strip()

    if linkedin and not linkedin.startswith(("https://", "http://")):
        linkedin = f"https://{linkedin}"

    # Resolve collaborating Co-Contributors entered by Alumni Code / SIT USN (Single-Source Joint Shipment)
    co_contributors = _resolve_co_contributors(conn, payload, alumni_email)
    is_joint_collab = bool(co_contributors)
    pledge_type = "joint_share" if is_joint_collab else "full_unit"

    raw_method = str(payload.get("dispatch_method") or ("Joint Alumni Collaboration (Single-Source Shipment)" if is_joint_collab else "Direct Courier Shipment")).strip()
    if raw_method not in VALID_DISPATCH_METHODS:
        raise APIError(400, f"Invalid dispatch_method. Choose from: {', '.join(VALID_DISPATCH_METHODS)}")
    method = raw_method

    tracking = str(payload.get("courier_tracking", "")).strip()
    contrib_status = "in_transit" if tracking else "pledged"
    ship_stage = "in_transit" if tracking else "pledged"
    if is_joint_collab:
        ship_note = (
            f"Single-source joint alumni shipment ({1 + len(co_contributors)} alumni) dispatched with bill attached; ref {tracking}."
            if tracking
            else f"Single-source joint alumni shipment ({1 + len(co_contributors)} alumni) confirmed with bill attached; preparing dispatch to Dr. Praveen Shenoy (HOD)."
        )
    else:
        ship_note = (
            f"Courier tracking reference provided ({tracking}) with purchase bill attached; parcel in transit to Dr. Praveen Shenoy (HOD)."
            if tracking
            else "Component pledge recorded with purchase bill attached; awaiting dispatch to Dr. Praveen Shenoy (HOD)."
        )

    ts_now = now_ts()
    pledge_receipt_no = _next_pledge_receipt_no(conn)
    cur = conn.execute(
        """
        INSERT INTO component_contributions (
            request_id, alumni_user_id, alumni_reg_no, alumni_name, alumni_email, alumni_batch, alumni_org,
            alumni_linkedin, pledge_type, quantity_pledged, pledged_share_inr, is_anonymous,
            dispatch_method, courier_tracking, expected_delivery_date, notes,
            status, shipment_stage, shipment_updated_at, shipment_note, pledge_receipt_no,
            bill_file_url, bill_filename, co_contributors_json, in_kind_confirmed, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        """,
        (
            request_id,
            alumni_uid,
            alumni_reg_no,
            alumni_name,
            alumni_email,
            batch_int,
            alumni_org,
            linkedin,
            pledge_type,
            qty,
            is_anonymous,
            method,
            tracking,
            str(payload.get("expected_delivery_date", "")).strip(),
            str(payload.get("notes", "")).strip(),
            contrib_status,
            ship_stage,
            ts_now,
            ship_note,
            pledge_receipt_no,
            bill_url,
            bill_name,
            json.dumps(co_contributors),
            ts_now,
        ),
    )

    new_pledged = int(req["quantity_pledged"]) + qty
    new_req_status = "pledged" if int(req["quantity_received"]) == 0 else "partially_received"
    if is_joint_collab:
        conn.execute(
            "UPDATE component_requests SET quantity_pledged = ?, status = ?, allow_joint_pledge = 1, target_contributors = ? WHERE id = ?",
            (new_pledged, new_req_status, 1 + len(co_contributors), request_id),
        )
    else:
        conn.execute(
            "UPDATE component_requests SET quantity_pledged = ?, status = ? WHERE id = ?",
            (new_pledged, new_req_status, request_id),
        )
    conn.commit()
    receipt = _build_pledge_receipt(conn, cur.lastrowid, user, unmask_for_submitter=True)
    display_ref = "Anonymous SIT Alumnus" if is_anonymous else f"{alumni_name} ({alumni_reg_no})" if alumni_reg_no else alumni_name
    msg = (
        f"Single-source joint alumni shipment ({1 + len(co_contributors)} alumni) confirmed with Lead {display_ref} — Unique Shipment No. {pledge_receipt_no}. Address the parcel exclusively to Dr. Praveen Shenoy, Head of Department, SIT Valachil."
        if is_joint_collab
        else f"Component pledge confirmed for {display_ref} — Unique Shipment No. {pledge_receipt_no}. Address the parcel exclusively to Dr. Praveen Shenoy, Head of Department, SIT Valachil."
    )
    return {
        "id": cur.lastrowid,
        "request_code": req["request_code"],
        "pledge_receipt_no": pledge_receipt_no,
        "pledge_type": pledge_type,
        "allow_joint_pledge": is_joint_collab,
        "is_joint_collab": is_joint_collab,
        "collaborators_count": 1 + len(co_contributors),
        "co_contributors": receipt["co_contributors"],
        "bill_file_url": bill_url,
        "bill_filename": bill_name,
        "is_anonymous": bool(is_anonymous),
        "shipment_stage": ship_stage,
        "alumni_name": "Anonymous SIT Alumnus" if is_anonymous else alumni_name,
        "alumni_reg_no": "" if is_anonymous else alumni_reg_no,
        "receipt": receipt,
        "message": msg,
    }


def create_voluntary_alumni_shipment(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    """Allow a Lead Alumnus (solo or with co-contributing alumni codes) to log and ship hardware of their choice directly to the HOD with compulsory bill."""
    if not payload.get("in_kind_confirmed"):
        raise APIError(
            400,
            "Please confirm that this contribution is a direct in-kind physical hardware shipment with no monetary transaction involved.",
        )

    _require_fields(payload, ["component_name", "category", "specifications", "quantity_pledged"])

    # Compulsory component purchase bill / vendor invoice attachment
    bill_url, bill_name = _save_component_bill(payload)

    alum = _resolve_alumni_identity(conn, user, payload, org_field="alumni_org")
    co_contributors = _resolve_co_contributors(conn, payload, alum["email"])
    is_joint_collab = bool(co_contributors)
    pledge_type = "joint_share" if is_joint_collab else "full_unit"

    cat = str(payload["category"]).strip()
    if cat not in VALID_COMPONENT_CATEGORIES:
        raise APIError(400, f"Invalid category. Choose from: {', '.join(VALID_COMPONENT_CATEGORIES)}")

    try:
        qty = int(payload.get("quantity_pledged") or 1)
    except (TypeError, ValueError):
        raise APIError(400, "Quantity must be a whole number.")
    if qty < 1 or qty > 200:
        raise APIError(400, "Quantity must be between 1 and 200.")

    method = str(
        payload.get("dispatch_method")
        or ("Joint Alumni Collaboration (Single-Source Shipment)" if is_joint_collab else "Direct Courier Shipment")
    ).strip()
    if method not in VALID_DISPATCH_METHODS:
        raise APIError(400, f"Invalid dispatch_method. Choose from: {', '.join(VALID_DISPATCH_METHODS)}")

    # All voluntary hardware shipments are received exclusively by the Head of Department
    # (Dr. Praveen Shenoy), who allocates the hardware to the appropriate laboratory upon physical receipt.
    club_slug = "saosc"
    hod_assign_lab = 1
    default_proj = (
        "Joint Alumni Collaboration — Single-Source Shipment (Received by HOD Only)"
        if is_joint_collab
        else "Voluntary Alumni Hardware Contribution (Received by HOD Only)"
    )

    condition = str(payload.get("item_condition", "Brand New")).strip()
    if condition not in ("Brand New", "Industry Surplus — Tested Working"):
        condition = "Brand New"

    ref_url = str(payload.get("reference_url", "")).strip()
    if ref_url and not ref_url.startswith(("https://", "http://")):
        ref_url = f"https://{ref_url}"

    # Sequential reference code for voluntary alumni shipments: AVT-GIFT-001, AVT-GIFT-002, ...
    seq = conn.execute("SELECT COUNT(*) AS cnt FROM component_requests WHERE is_alumni_initiated = 1").fetchone()["cnt"] + 1
    while True:
        req_code = f"AVT-GIFT-{seq:03d}"
        if not conn.execute("SELECT 1 FROM component_requests WHERE request_code = ?", (req_code,)).fetchone():
            break
        seq += 1

    is_anonymous = 1 if payload.get("is_anonymous") else 0
    tracking = str(payload.get("courier_tracking", "")).strip()
    eta = str(payload.get("expected_delivery_date", "")).strip()
    notes = str(payload.get("notes", "")).strip()
    unit = str(payload.get("unit", "units")).strip() or "units"
    project_name = str(payload.get("project_name", "")).strip() or default_proj

    contrib_status = "in_transit" if tracking else "pledged"
    ship_stage = "in_transit" if tracking else "pledged"
    if is_joint_collab:
        ship_note = (
            f"Single-source joint alumni shipment ({1 + len(co_contributors)} alumni) dispatched to HOD with bill attached; ref {tracking}."
            if tracking
            else f"Single-source joint alumni shipment ({1 + len(co_contributors)} alumni) logged with bill attached; preparing dispatch to Dr. Praveen Shenoy (HOD)."
        )
    else:
        ship_note = (
            f"Voluntary shipment dispatched ({method}) to Head of Department with bill attached; ref {tracking}."
            if tracking
            else f"Voluntary alumni shipment logged ({method}) with bill attached; preparing dispatch to Dr. Praveen Shenoy (HOD)."
        )

    ts_now = now_ts()
    pledge_receipt_no = _next_pledge_receipt_no(conn)
    req_cur = conn.execute(
        """
        INSERT INTO component_requests (
            request_code, club_slug, project_name, component_name, category, manufacturer_model,
            specifications, reference_url, quantity_needed, quantity_pledged, quantity_received,
            unit, priority, needed_by, allow_joint_pledge, estimated_cost_inr, target_contributors,
            is_alumni_initiated, item_condition, hod_assign_lab,
            requested_by_user_id, requested_by_name, requested_by_usn,
            approval_status, status, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'Standard', ?, ?, 0, ?, 1, ?, ?, ?, ?, ?, 'published', 'pledged', ?)
        """,
        (
            req_code,
            club_slug,
            project_name,
            str(payload["component_name"]).strip(),
            cat,
            str(payload.get("manufacturer_model", "")).strip(),
            str(payload["specifications"]).strip(),
            ref_url,
            qty,
            qty,
            unit,
            eta,
            1 if is_joint_collab else 0,
            1 + len(co_contributors),
            condition,
            hod_assign_lab,
            alum["user_id"],
            alum["name"],
            alum.get("usn") or alum.get("alumni_reg_no") or "",
            ts_now,
        ),
    )
    req_id = req_cur.lastrowid

    contrib_cur = conn.execute(
        """
        INSERT INTO component_contributions (
            request_id, alumni_user_id, alumni_reg_no, alumni_name, alumni_email, alumni_batch, alumni_org,
            alumni_linkedin, pledge_type, quantity_pledged, pledged_share_inr, is_anonymous,
            dispatch_method, courier_tracking, expected_delivery_date, notes,
            status, shipment_stage, shipment_updated_at, shipment_note, pledge_receipt_no,
            bill_file_url, bill_filename, co_contributors_json, in_kind_confirmed, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        """,
        (
            req_id,
            alum["user_id"],
            alum["alumni_reg_no"],
            alum["name"],
            alum["email"],
            alum["batch_year"],
            alum["org"],
            alum["linkedin_url"],
            pledge_type,
            qty,
            is_anonymous,
            method,
            tracking,
            eta,
            notes,
            contrib_status,
            ship_stage,
            ts_now,
            ship_note,
            pledge_receipt_no,
            bill_url,
            bill_name,
            json.dumps(co_contributors),
            ts_now,
        ),
    )
    conn.commit()
    receipt = _build_pledge_receipt(conn, contrib_cur.lastrowid, user, unmask_for_submitter=True)
    display_ref = (
        "Anonymous SIT Alumnus"
        if is_anonymous
        else (f"{alum['name']} ({alum['alumni_reg_no']})" if alum["alumni_reg_no"] else alum["name"])
    )
    msg = (
        f"Single-source joint alumni shipment {req_code} ({1 + len(co_contributors)} alumni) confirmed with Lead {display_ref} — Unique Shipment No. {pledge_receipt_no}. Address the parcel exclusively to Dr. Praveen Shenoy, Head of Department, SIT Valachil."
        if is_joint_collab
        else f"Voluntary hardware shipment {req_code} confirmed for {display_ref} — Unique Shipment No. {pledge_receipt_no}. Address the parcel exclusively to Dr. Praveen Shenoy, Head of Department, SIT Valachil."
    )
    return {
        "id": contrib_cur.lastrowid,
        "request_id": req_id,
        "request_code": req_code,
        "pledge_receipt_no": pledge_receipt_no,
        "is_alumni_initiated": True,
        "allow_joint_pledge": is_joint_collab,
        "is_joint_collab": is_joint_collab,
        "collaborators_count": 1 + len(co_contributors),
        "co_contributors": receipt["co_contributors"],
        "bill_file_url": bill_url,
        "bill_filename": bill_name,
        "pledge_type": pledge_type,
        "hod_assign_lab": bool(hod_assign_lab),
        "item_condition": condition,
        "shipment_stage": ship_stage,
        "is_anonymous": bool(is_anonymous),
        "alumni_name": "Anonymous SIT Alumnus" if is_anonymous else alum["name"],
        "alumni_reg_no": "" if is_anonymous else alum["alumni_reg_no"],
        "receipt": receipt,
        "message": msg,
    }


def update_component_shipment_stage(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    contribution_id: int,
    payload: dict[str, Any],
) -> dict[str, Any]:
    row = conn.execute(
        """
        SELECT cc.*, cr.request_code, cr.component_name
        FROM component_contributions cc
        JOIN component_requests cr ON cr.id = cc.request_id
        WHERE cc.id = ?
        """,
        (contribution_id,),
    ).fetchone()
    if not row:
        raise APIError(404, "Component contribution record not found.")
    if row["status"] == "received":
        raise APIError(400, "This shipment has already been authenticated as received and inducted into inventory.")

    is_hod = auth.is_hod(user)
    is_owner = bool(
        user
        and (
            (row["alumni_user_id"] and row["alumni_user_id"] == user["id"])
            or (user.get("email") and user["email"].lower() == row["alumni_email"].lower())
        )
    )
    if not (is_hod or is_owner):
        raise APIError(403, "Only the contributing alumnus or the Head of Department may update shipment status.")

    stage = str(payload.get("shipment_stage", "")).strip().lower()
    if stage == "inducted":
        raise APIError(403, "Final inventory induction requires Head of Department password authentication.")
    if stage not in ("pledged", "procured", "in_transit", "arrived_sit"):
        raise APIError(400, "Invalid shipment_stage. Choose from: pledged, procured, in_transit, arrived_sit.")

    tracking = str(payload.get("courier_tracking", row["courier_tracking"] or "")).strip()
    note = str(payload.get("shipment_note", "")).strip() or {
        "pledged": "Pledge confirmed by alumnus.",
        "procured": "Order placed with vendor / equipment prepared for dispatch.",
        "in_transit": "Shipment dispatched and in transit to SIT Valachil, Mangaluru.",
        "arrived_sit": "Parcel arrived at SIT Aeronautical Engineering Department desk; awaiting HOD inspection.",
    }[stage]
    eta = str(payload.get("expected_delivery_date", row["expected_delivery_date"] or "")).strip()
    legacy_status = "in_transit" if stage in ("in_transit", "arrived_sit") else "pledged"

    conn.execute(
        """
        UPDATE component_contributions
        SET shipment_stage = ?, status = ?, courier_tracking = ?, expected_delivery_date = ?,
            shipment_note = ?, shipment_updated_at = ?
        WHERE id = ?
        """,
        (stage, legacy_status, tracking, eta, note, now_ts(), contribution_id),
    )
    conn.commit()
    stage_labels = {
        "pledged": "Pledged",
        "procured": "Ordered / Dispatched",
        "in_transit": "In Transit to SIT",
        "arrived_sit": "Arrived at SIT Department Desk",
    }
    return {
        "shipment_stage": stage,
        "message": f"Shipment status for {row['request_code']} updated to {stage_labels[stage]}.",
    }


def confirm_component_receipt(conn: sqlite3.Connection, user: dict[str, Any] | None, contribution_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.is_hod(user):
        raise APIError(403, "Only the Head of Department (Dr. Praveen Shenoy) is authorized to authenticate physical receipt and induct alumni components into laboratory inventory.")

    hod_password = str(payload.get("hod_password", ""))
    if not hod_password:
        raise APIError(401, "Head of Department authentication password is required to issue receipt approval.")

    hod_row = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user["id"],)).fetchone()
    if not hod_row or not verify_password(hod_password, hod_row["password_hash"]):
        raise APIError(401, "Head of Department authentication failed. Please enter your valid HOD password.")

    row = conn.execute(
        """
        SELECT cc.*, cr.club_slug, cr.request_code, cr.quantity_needed, cr.quantity_received,
               cr.component_name, cr.project_name, cr.category, cr.manufacturer_model,
               cr.specifications, cr.reference_url, cr.unit, cr.allow_joint_pledge,
               cr.is_alumni_initiated, cr.hod_assign_lab, cr.item_condition,
               c.short_name AS club_short_name, c.location AS club_location
        FROM component_contributions cc
        JOIN component_requests cr ON cr.id = cc.request_id
        JOIN clubs c ON c.slug = cr.club_slug
        WHERE cc.id = ?
        """,
        (contribution_id,),
    ).fetchone()
    if not row:
        raise APIError(404, "Component contribution record not found.")
    if row["status"] == "received":
        raise APIError(400, "This component shipment has already been authenticated as received.")

    # Allow Dr. Praveen Shenoy to confirm or reassign the receiving laboratory on physical receipt
    slug = row["club_slug"]
    club_short_name = row["club_short_name"]
    club_location = row["club_location"]
    requested_club = str(payload.get("target_club_slug", "")).strip().lower()
    if requested_club:
        if requested_club not in VALID_CLUBS:
            raise APIError(400, "Receiving laboratory must be saosc, lakshya, or parallax.")
        target_club_row = conn.execute("SELECT slug, short_name, location FROM clubs WHERE slug = ?", (requested_club,)).fetchone()
        if target_club_row:
            slug = target_club_row["slug"]
            club_short_name = target_club_row["short_name"]
            club_location = target_club_row["location"]
            conn.execute(
                "UPDATE component_requests SET club_slug = ?, hod_assign_lab = 0 WHERE id = ?",
                (slug, row["request_id"]),
            )
    elif row["hod_assign_lab"]:
        conn.execute("UPDATE component_requests SET hod_assign_lab = 0 WHERE id = ?", (row["request_id"],))

    # For Joint Consortium equipment, authenticate all pending co-sponsors together into one inducted asset
    is_joint = row["pledge_type"] == "joint_share" or bool(row["allow_joint_pledge"])
    induct_all = bool(payload.get("induct_entire_consortium", is_joint))
    if is_joint and induct_all:
        target_contribs = conn.execute(
            "SELECT * FROM component_contributions WHERE request_id = ? AND status != 'received' ORDER BY id ASC",
            (row["request_id"],),
        ).fetchall()
    else:
        target_contribs = [row]

    # Generate official HOD Receipt Authentication Code
    yr = datetime.now().year
    auth_seq = conn.execute(
        "SELECT COUNT(DISTINCT hod_receipt_code) AS cnt FROM component_contributions WHERE COALESCE(hod_receipt_code, '') != ''"
    ).fetchone()["cnt"] + 1
    hod_auth_code = f"HOD-AUTH-{yr}-{auth_seq:03d}"

    # Determine unique Inventory Asset Tag for the target club vault
    club_prefix = {"saosc": "SAOSC", "lakshya": "LAK", "parallax": "PAR"}.get(slug, slug.upper())
    requested_tag = str(payload.get("asset_tag", "")).strip().upper()
    if requested_tag:
        if conn.execute("SELECT 1 FROM inventory_items WHERE UPPER(asset_tag) = ?", (requested_tag,)).fetchone():
            raise APIError(409, f"Asset tag '{requested_tag}' already exists in laboratory inventory.")
        asset_tag = requested_tag
    else:
        seq = conn.execute(
            "SELECT COUNT(*) AS cnt FROM inventory_items WHERE club_slug = ? AND COALESCE(donor_name, '') != ''",
            (slug,),
        ).fetchone()["cnt"] + 1
        while True:
            cand = f"{club_prefix}-ALM-{seq:03d}"
            if not conn.execute("SELECT 1 FROM inventory_items WHERE UPPER(asset_tag) = ?", (cand,)).fetchone():
                asset_tag = cand
                break
            seq += 1

    bin_location = str(payload.get("bin_location", "")).strip() or f"{club_location} — Alumni Contributed Stock"
    qty = int(row["quantity_needed"]) if is_joint else int(row["quantity_pledged"])
    default_img = (
        "/static/images/gallery-sensors-kit.jpg"
        if slug == "saosc"
        else ("/static/images/club-lakshya.jpg" if slug == "lakshya" else "/static/images/club-parallax.jpg")
    )
    rec_date = today_str()
    ts_now = now_ts()

    # Build privacy-respecting donor attribution for the inducted laboratory inventory record
    # Combines Lead Alumnus + any Co-Contributing Alumni stored in co_contributors_json
    all_people: list[dict[str, Any]] = []
    for tc in target_contribs:
        all_people.append(
            {
                "name": tc["alumni_name"],
                "reg_no": tc["alumni_reg_no"] or "",
                "email": tc["alumni_email"],
                "batch": tc["alumni_batch"],
                "org": tc["alumni_org"],
                "linkedin": tc["alumni_linkedin"] or "",
                "is_anonymous": bool(tc["is_anonymous"]),
            }
        )
        for co in _parse_co_contributors(tc["co_contributors_json"]):
            all_people.append(
                {
                    "name": co.get("name") or "SIT Alumnus",
                    "reg_no": co.get("alumni_reg_no") or "",
                    "email": co.get("email") or "",
                    "batch": co.get("batch_year"),
                    "org": co.get("org") or "SIT Aeronautical Engineering Alumnus",
                    "linkedin": co.get("linkedin_url") or "",
                    "is_anonymous": bool(co.get("is_anonymous")),
                }
            )

    all_anon = all(p["is_anonymous"] for p in all_people)
    if len(all_people) > 1:
        public_names = [
            (f"Anonymous Alumnus (Batch {p['batch']})" if p["batch"] else "Anonymous Alumnus")
            if p["is_anonymous"]
            else p["name"]
            for p in all_people
        ]
        inv_donor_name = f"Joint Alumni Collaboration: {', '.join(public_names)}"
        inv_donor_reg = " · ".join(p["reg_no"] for p in all_people if p["reg_no"] and not p["is_anonymous"])
        inv_donor_email = next((p["email"] for p in all_people if not p["is_anonymous"]), "")
        inv_donor_batch = next((p["batch"] for p in all_people if p["batch"]), None)
        inv_donor_org = " · ".join(dict.fromkeys(p["org"] for p in all_people if p["org"] and not p["is_anonymous"])) or "SIT Aeronautical Alumni Collaboration"
        inv_donor_li = next((p["linkedin"] for p in all_people if p["linkedin"] and not p["is_anonymous"]), "")
    else:
        p0 = all_people[0]
        inv_donor_name = p0["name"]
        inv_donor_reg = p0["reg_no"]
        inv_donor_email = p0["email"]
        inv_donor_batch = p0["batch"]
        inv_donor_org = p0["org"]
        inv_donor_li = p0["linkedin"]

    # Directly induct the received component into the recipient club's serialized inventory vault
    inv_cur = conn.execute(
        """
        INSERT INTO inventory_items (
            club_slug, asset_tag, name, category, manufacturer, model_number, item_type,
            total_qty, available_qty, unit, bin_location, condition_status, specs,
            image_url, datasheet_url, allow_non_member_borrow, requires_faculty_signoff,
            donor_name, donor_email, donor_reg_no, donor_batch, donor_org, donor_linkedin,
            donor_contribution_id, hod_receipt_code, donor_anonymous, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, 'returnable', ?, ?, ?, ?, 'Good', ?, ?, ?, 1, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            slug,
            asset_tag,
            row["component_name"],
            row["category"],
            (row["manufacturer_model"].split("/")[0].strip() if row["manufacturer_model"] else "Alumni Contributed"),
            row["manufacturer_model"] or "",
            qty,
            qty,
            row["unit"],
            bin_location,
            row["specifications"],
            default_img,
            row["reference_url"] or "",
            inv_donor_name,
            inv_donor_email,
            inv_donor_reg,
            inv_donor_batch,
            inv_donor_org,
            inv_donor_li,
            contribution_id,
            hod_auth_code,
            1 if all_anon else 0,
            ts_now,
        ),
    )
    inducted_item_id = inv_cur.lastrowid

    # Register individual serialized unit records mapped to the donor and HOD authentication code
    raw_serials = str(payload.get("serial_numbers", "")).strip()
    parsed_serials = [s.strip() for s in re.split(r"[\n,;]+", raw_serials) if s.strip()] if raw_serials else []
    tag_clean = asset_tag.replace("-", "")
    donor_serial_label = "Anonymous SIT Alumnus" if all_anon else (f"{inv_donor_name} ({inv_donor_reg})" if inv_donor_reg else inv_donor_name)
    for idx in range(1, qty + 1):
        sn = parsed_serials[idx - 1] if (idx - 1) < len(parsed_serials) else f"SN-{tag_clean}-{idx:03d}"
        if conn.execute("SELECT 1 FROM inventory_serial_units WHERE serial_number = ?", (sn,)).fetchone():
            sn = f"SN-{tag_clean}-{inducted_item_id}-{idx:03d}"
        conn.execute(
            """
            INSERT INTO inventory_serial_units (item_id, serial_number, unit_status, assigned_to_usn, purchase_date, calibration_date, unit_notes)
            VALUES (?, ?, 'Available', '', ?, ?, ?)
            """,
            (
                inducted_item_id,
                sn,
                rec_date,
                rec_date,
                f"Contributed by {donor_serial_label} · Authenticated by Dr. Praveen Shenoy ({hod_auth_code})",
            ),
        )

    # Issue official Badge of Honour & personalized HOD note to every authenticated donor
    badge_title = str(payload.get("badge_title", "")).strip()
    if badge_title not in VALID_BADGE_TITLES:
        badge_title = "Joint Collaboration Patron" if (len(all_people) > 1 or is_joint) else "Equipment Benefactor"

    custom_personal_note = str(payload.get("hod_personal_note", "")).strip()
    ack = str(payload.get("recognition_message", "")).strip() or (
        f"Authenticated as received by Dr. Praveen Shenoy ({hod_auth_code}) and inducted directly into {club_short_name} Inventory as {asset_tag}."
    )
    badge_seq_base = conn.execute(
        "SELECT COUNT(*) AS cnt FROM component_contributions WHERE COALESCE(badge_code, '') != ''"
    ).fetchone()["cnt"]

    issued_badges: list[dict[str, str]] = []
    for offset, tc in enumerate(target_contribs, start=1):
        b_code = f"AVT-HON-{yr}-{badge_seq_base + offset:03d}"
        recipient_greeting = "Dear Alumnus," if tc["is_anonymous"] else f"{tc['alumni_name']},"
        p_note = custom_personal_note or (
            f"{recipient_greeting} thank you for equipping {club_short_name} with {row['component_name']}. Your contribution directly strengthens hands-on aeronautical engineering education at Srinivas Institute of Technology."
        )
        conn.execute(
            """
            UPDATE component_contributions
            SET status = 'received', shipment_stage = 'inducted', shipment_updated_at = ?,
                shipment_note = ?, received_at = ?, verified_by = ?, recognition_message = ?,
                badge_title = ?, badge_code = ?, hod_personal_note = ?,
                inducted_item_id = ?, inducted_asset_tag = ?, hod_receipt_code = ?
            WHERE id = ?
            """,
            (
                ts_now,
                f"Authenticated by Dr. Praveen Shenoy ({hod_auth_code}) and inducted as {asset_tag}.",
                rec_date,
                user["id"],
                ack,
                badge_title,
                b_code,
                p_note,
                inducted_item_id,
                asset_tag,
                hod_auth_code,
                tc["id"],
            ),
        )
        issued_badges.append({"contribution_id": str(tc["id"]), "badge_code": b_code, "badge_title": badge_title})

    new_received = int(row["quantity_needed"]) if is_joint else (int(row["quantity_received"]) + qty)
    new_req_status = "received" if new_received >= int(row["quantity_needed"]) else "partially_received"
    conn.execute(
        "UPDATE component_requests SET quantity_received = ?, status = ? WHERE id = ?",
        (new_received, new_req_status, row["request_id"]),
    )
    conn.commit()
    return {
        "asset_tag": asset_tag,
        "inducted_item_id": inducted_item_id,
        "hod_receipt_code": hod_auth_code,
        "badge_title": badge_title,
        "badge_code": issued_badges[0]["badge_code"] if issued_badges else "",
        "issued_badges": issued_badges,
        "club_slug": slug,
        "club_short_name": club_short_name,
        "message": f"Receipt authenticated ({hod_auth_code}). {row['component_name']} inducted into {club_short_name} Inventory as {asset_tag}, and '{badge_title}' Badge of Honour awarded with your personalized HOD note.",
    }


def _normalize_external_url(raw: Any) -> str:
    val = str(raw or "").strip()
    if not val:
        return ""
    if not val.startswith(("https://", "http://")):
        return f"https://{val}"
    return val


def _save_applicant_resume(payload: dict[str, Any]) -> tuple[str, str]:
    """Save an uploaded student Resume / CV (PDF, DOC, DOCX, PNG, JPG, max 4.5 MB) to static/uploads/resumes."""
    b64_raw = str(payload.get("resume_content_base64", "")).strip()
    orig_name = str(payload.get("resume_filename", "")).strip()
    existing_url = str(payload.get("resume_file_url", "")).strip()

    if b64_raw:
        if "," in b64_raw and b64_raw.startswith("data:"):
            b64_raw = b64_raw.split(",", 1)[1]
        if not orig_name:
            orig_name = "student-resume.pdf"
        ext = Path(orig_name).suffix.lower()
        if ext not in (".pdf", ".doc", ".docx", ".png", ".jpg", ".jpeg", ".webp"):
            raise APIError(400, "Resume file must be PDF, DOC, DOCX, PNG, or JPG.")
        try:
            data = base64.b64decode(b64_raw, validate=True)
        except Exception:
            raise APIError(400, "Invalid base64 encoding for uploaded resume file.")
        if not data:
            raise APIError(400, "Uploaded resume file is empty.")
        if len(data) > 4_500_000:
            raise APIError(413, "Resume file exceeds 4.5 MB limit.")
        safe_stem = re.sub(r"[^a-zA-Z0-9_-]", "_", Path(orig_name).stem)[:36] or "resume"
        out_name = f"resume_{secrets.token_hex(6)}_{safe_stem}{ext}"
        resumes_dir = UPLOADS_DIR / "resumes"
        resumes_dir.mkdir(parents=True, exist_ok=True)
        (resumes_dir / out_name).write_bytes(data)
        return f"/static/uploads/resumes/{out_name}", orig_name

    if existing_url and existing_url.startswith("/static/"):
        return existing_url, orig_name or Path(existing_url).name

    return "", ""


def create_alumni_job(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(payload, ["title", "role_type", "location_mode", "skills_required", "deadline", "description"])
    role_type = str(payload["role_type"]).strip()
    if role_type not in ("Full-Time", "Internship", "Project Fellowship", "Direct Alumni Referral"):
        raise APIError(400, "Invalid role_type.")
    target_club = str(payload.get("target_club", "all")).strip().lower()
    if target_club not in (*VALID_CLUBS, "all"):
        target_club = "all"

    alum = _resolve_alumni_identity(conn, user, payload, org_field="company")
    company = str(payload.get("company") or alum["org"]).strip()
    app_target = str(payload.get("application_target") or alum["email"]).strip()
    duration = str(payload.get("duration", "")).strip()
    min_semester = str(payload.get("min_semester", "")).strip()
    prerequisites = str(payload.get("prerequisites", "")).strip()
    require_resume = 1 if payload.get("require_resume") else 0
    require_linkedin = 1 if payload.get("require_linkedin") else 0
    require_idt = 1 if payload.get("require_idt") else 0
    club_membership_required = 1 if payload.get("club_membership_required") else 0

    cur = conn.execute(
        """
        INSERT INTO alumni_job_openings (
            alumni_user_id, alumni_name, alumni_email, alumni_batch, company, title,
            role_type, location_mode, target_club, experience_level, duration, min_semester,
            prerequisites, require_resume, require_linkedin, require_idt, club_membership_required,
            skills_required, application_target, deadline, description, status, hod_verified, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 1, ?)
        """,
        (
            alum["user_id"],
            alum["name"],
            alum["email"],
            alum["batch_year"],
            company,
            str(payload["title"]).strip(),
            role_type,
            str(payload["location_mode"]).strip(),
            target_club,
            str(payload.get("experience_level", "Final Year / Freshers")).strip() or "Final Year / Freshers",
            duration,
            min_semester,
            prerequisites,
            require_resume,
            require_linkedin,
            require_idt,
            club_membership_required,
            str(payload["skills_required"]).strip(),
            app_target,
            str(payload["deadline"]).strip(),
            str(payload["description"]).strip(),
            now_ts(),
        ),
    )
    conn.commit()
    return {
        "id": cur.lastrowid,
        "alumni_name": alum["name"],
        "alumni_reg_no": alum["alumni_reg_no"],
        "prerequisites": prerequisites,
        "require_resume": bool(require_resume),
        "require_linkedin": bool(require_linkedin),
        "require_idt": bool(require_idt),
        "club_membership_required": bool(club_membership_required),
        "message": f"Career opening '{payload['title']}' at {company} has been published by {alum['name']} with prerequisites and recorded on the Avartan Honour Roll.",
    }


def apply_alumni_job(conn: sqlite3.Connection, user: dict[str, Any] | None, job_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    job = conn.execute("SELECT * FROM alumni_job_openings WHERE id = ? AND status = 'open'", (job_id,)).fetchone()
    if not job:
        raise APIError(404, "Open career listing not found.")
    student_name, usn, email = _resolve_participant_identity(conn, user, payload)

    student_user = conn.execute(
        "SELECT * FROM users WHERE UPPER(COALESCE(usn, '')) = ? OR LOWER(email) = ? LIMIT 1",
        (usn.upper(), email.lower()),
    ).fetchone()

    # Check active club membership if the posting alumnus strictly restricted the role to active club members
    if job["club_membership_required"]:
        if not student_user:
            raise APIError(403, "This opportunity is restricted to verified active SIT Aeronautical club members.")
        target_club = (job["target_club"] or "all").strip().lower()
        if target_club in VALID_CLUBS:
            mem = conn.execute(
                "SELECT 1 FROM club_memberships WHERE user_id = ? AND club_slug = ? AND status = 'active'",
                (student_user["id"], target_club),
            ).fetchone()
            if not mem:
                club_row = conn.execute("SELECT short_name FROM clubs WHERE slug = ?", (target_club,)).fetchone()
                cname = club_row["short_name"] if club_row else target_club.upper()
                raise APIError(403, f"Prerequisite not met: this opening is restricted to active {cname} club members.")
        else:
            mem_any = conn.execute(
                "SELECT 1 FROM club_memberships WHERE user_id = ? AND status = 'active'",
                (student_user["id"],),
            ).fetchone()
            if not mem_any:
                raise APIError(403, "Prerequisite not met: this opening is restricted to active SAOSC, Srinivas Lakshya, or Aero Parallax club members.")

    # Prerequisites confirmation check
    if (job["prerequisites"] or "").strip() and payload.get("prerequisites_confirmed") is False:
        raise APIError(400, "Please confirm that you meet the prerequisites specified by the alumnus.")

    # Resume PDF upload or Resume URL
    resume_file_url, resume_filename = _save_applicant_resume(payload)
    resume_url = _normalize_external_url(payload.get("resume_url"))
    if job["require_resume"] and not (resume_file_url or resume_url):
        raise APIError(400, "Please upload your Resume PDF or provide a Resume link — required by the posting alumnus.")

    # LinkedIn profile (uses explicit input or falls back to student's saved profile LinkedIn)
    linkedin_url = _normalize_external_url(payload.get("linkedin_url"))
    if not linkedin_url and student_user and student_user["linkedin_url"]:
        linkedin_url = student_user["linkedin_url"]
    if job["require_linkedin"] and not linkedin_url:
        raise APIError(400, "Please connect your LinkedIn profile URL — required by the posting alumnus.")

    portfolio_url = _normalize_external_url(payload.get("portfolio_url"))
    if not portfolio_url and student_user and student_user["github_url"]:
        portfolio_url = student_user["github_url"]

    # Connected SITMNG IDT / SIDE projects (from Avartan IDT Showcase IDs and/or external SITMNG IDT URL/code)
    raw_idt_ids = payload.get("idt_project_ids") or []
    valid_idt_ids: list[int] = []
    if isinstance(raw_idt_ids, list):
        for x in raw_idt_ids:
            try:
                pid = int(x)
            except (TypeError, ValueError):
                continue
            if conn.execute("SELECT 1 FROM idt_projects WHERE id = ?", (pid,)).fetchone():
                if pid not in valid_idt_ids:
                    valid_idt_ids.append(pid)

    idt_external_raw = str(payload.get("idt_external_url", "")).strip()
    idt_external_url = (
        _normalize_external_url(idt_external_raw)
        if ("." in idt_external_raw or "/" in idt_external_raw)
        else idt_external_raw
    )
    if job["require_idt"] and not (valid_idt_ids or idt_external_url):
        raise APIError(400, "Please connect at least one SITMNG IDT / SIDE project or enter your IDT link / Discovery Code.")

    prereq_ok = 0 if payload.get("prerequisites_confirmed") is False else 1

    try:
        conn.execute(
            """
            INSERT INTO job_interests (
                job_id, student_name, usn, email, note,
                resume_file_url, resume_filename, resume_url, linkedin_url, portfolio_url,
                idt_project_ids_json, idt_external_url, prerequisites_confirmed, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                job_id,
                student_name,
                usn,
                email,
                str(payload.get("note", "")).strip(),
                resume_file_url,
                resume_filename,
                resume_url,
                linkedin_url,
                portfolio_url,
                json.dumps(valid_idt_ids),
                idt_external_url,
                prereq_ok,
                now_ts(),
            ),
        )
        # Auto-save newly connected LinkedIn to the student's profile if it was empty
        if student_user and linkedin_url and not (student_user["linkedin_url"] or "").strip():
            conn.execute("UPDATE users SET linkedin_url = ? WHERE id = ?", (linkedin_url, student_user["id"]))
        conn.commit()
    except sqlite3.IntegrityError:
        raise APIError(409, f"{usn} has already submitted an application for this opening.")

    return {
        "student_name": student_name,
        "usn": usn,
        "resume_file_url": resume_file_url,
        "resume_filename": resume_filename,
        "resume_url": resume_url,
        "linkedin_url": linkedin_url,
        "portfolio_url": portfolio_url,
        "idt_project_ids": valid_idt_ids,
        "idt_external_url": idt_external_url,
        "message": f"Application submitted for '{job['title']}' with Resume, LinkedIn, IDT & Verified Portfolio ({usn}) linked for {job['alumni_name']}.",
    }


def update_alumni_job_status(conn: sqlite3.Connection, user: dict[str, Any] | None, job_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    job = conn.execute("SELECT * FROM alumni_job_openings WHERE id = ?", (job_id,)).fetchone()
    if not job:
        raise APIError(404, "Job opening not found.")
    if not (auth.is_faculty_or_hod(user) or (user and user.get("email", "").lower() == job["alumni_email"].lower())):
        raise APIError(403, "Only the HOD or the posting alumnus can update job status.")
    new_status = str(payload.get("status", "")).strip().lower()
    if new_status not in ("open", "closed"):
        raise APIError(400, "Status must be open or closed.")
    conn.execute("UPDATE alumni_job_openings SET status = ? WHERE id = ?", (new_status, job_id))
    conn.commit()
    return {"message": f"Career opening marked as {new_status}."}


def submit_rd_collaboration(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    _require_fields(payload, ["collab_type", "title", "technical_scope", "expected_outcome"])
    ctype = str(payload["collab_type"]).strip()
    valid_types = (
        "Joint R&D Prototype",
        "Industry Capstone / Problem Statement",
        "Lab & Testing Partnership",
        "MoU / Curriculum Advisory",
        "Joint Research Paper / Patent",
    )
    if ctype not in valid_types:
        raise APIError(400, f"Invalid collab_type. Choose from: {', '.join(valid_types)}")

    target_lab = str(payload.get("target_lab", "all")).strip().lower()
    if target_lab not in (*VALID_CLUBS, "all"):
        target_lab = "all"

    alum = _resolve_alumni_identity(conn, user, payload, org_field="organization")
    organization = str(payload.get("organization") or alum["org"]).strip()

    cur = conn.execute(
        """
        INSERT INTO alumni_rd_collaborations (
            alumni_user_id, alumni_name, alumni_email, alumni_batch, organization,
            collab_type, target_lab, title, technical_scope, expected_outcome,
            preferred_slot, status, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?)
        """,
        (
            alum["user_id"],
            alum["name"],
            alum["email"],
            alum["batch_year"],
            organization,
            ctype,
            target_lab,
            str(payload["title"]).strip(),
            str(payload["technical_scope"]).strip(),
            str(payload["expected_outcome"]).strip(),
            str(payload.get("preferred_slot", "")).strip(),
            now_ts(),
        ),
    )
    conn.commit()
    return {
        "id": cur.lastrowid,
        "alumni_name": alum["name"],
        "alumni_reg_no": alum["alumni_reg_no"],
        "message": f"R&D collaboration proposal by {alum['name']} sent directly to Dr. Praveen Shenoy (Head of Department).",
    }


def review_rd_collaboration(conn: sqlite3.Connection, user: dict[str, Any] | None, rd_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.is_faculty_or_hod(user):
        raise APIError(403, "Only Dr. Praveen Shenoy (HOD & Faculty In-Charge) can review R&D collaboration proposals.")
    status = str(payload.get("status", "")).strip().lower()
    if status not in ("discussion_scheduled", "active_collab", "completed", "declined"):
        raise APIError(400, "Invalid R&D status.")
    row = conn.execute("SELECT id FROM alumni_rd_collaborations WHERE id = ?", (rd_id,)).fetchone()
    if not row:
        raise APIError(404, "R&D collaboration proposal not found.")
    conn.execute(
        "UPDATE alumni_rd_collaborations SET status = ?, faculty_response = ?, reviewed_by = ? WHERE id = ?",
        (status, str(payload.get("faculty_response", "")).strip(), user["id"], rd_id),
    )
    conn.commit()
    return {"message": f"R&D collaboration updated to {status.replace('_', ' ')}."}


def confer_alumni_honor(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.is_hod(user):
        raise APIError(403, "Only the HOD (Dr. Praveen Shenoy) can confer official Avartan Honours & Citations.")
    _require_fields(payload, ["alumni_email", "alumni_name", "distinction_title", "citation_note"])
    email = str(payload["alumni_email"]).strip().lower()
    conn.execute(
        """
        INSERT INTO alumni_honors (alumni_email, alumni_name, distinction_title, citation_note, awarded_by, awarded_at)
        VALUES (?, ?, ?, ?, 'Dr. Praveen Shenoy, Professor & Head of Department', ?)
        ON CONFLICT(alumni_email) DO UPDATE SET
            alumni_name = excluded.alumni_name,
            distinction_title = excluded.distinction_title,
            citation_note = excluded.citation_note,
            awarded_at = excluded.awarded_at
        """,
        (
            email,
            str(payload["alumni_name"]).strip(),
            str(payload["distinction_title"]).strip(),
            str(payload["citation_note"]).strip(),
            today_str(),
        ),
    )
    conn.commit()
    return {"message": f"Official '{payload['distinction_title']}' Citation conferred upon {payload['alumni_name']}."}


# ---------------------------------------------------------------------------
# SITMNG SIDE / Innovation & Design Thinking (IDT) Showcase & Alumni Feedback
# ---------------------------------------------------------------------------

def get_idt_showcase(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    stage: str | None = None,
    club: str | None = None,
    query: str | None = None,
) -> dict[str, Any]:
    rows = conn.execute(
        """
        SELECT p.*,
               COALESCE(c.short_name, 'Department of Aeronautical Engineering') AS club_short_name,
               COALESCE(c.accent_color, '#0284C7') AS accent_color
        FROM idt_projects p
        LEFT JOIN clubs c ON c.slug = p.linked_club
        ORDER BY CASE p.approval_status WHEN 'pending_hod' THEN 0 ELSE 1 END,
                 CASE p.side_stage
                     WHEN 'Step 4 · Venture Track' THEN 1
                     WHEN 'Step 3 · IP & Research' THEN 2
                     WHEN 'Step 2 · Working Prototype' THEN 3
                     ELSE 4
                 END,
                 p.created_at DESC
        """
    ).fetchall()

    known_usns = {
        (r["usn"] or "").upper()
        for r in conn.execute("SELECT usn FROM users WHERE is_active = 1 AND COALESCE(usn, '') != ''").fetchall()
    }
    is_fac_hod = auth.is_faculty_or_hod(user)

    visible_projects = []
    all_published = []
    unique_sdgs: set[str] = set()
    total_stakeholders = 0
    prototype_or_beyond = 0
    total_feedback = 0
    pending_count = 0

    for r in rows:
        item = dict(r)
        if item["approval_status"] == "declined" and not is_fac_hod:
            continue
        if item["approval_status"] == "pending_hod":
            pending_count += 1
            is_owner = bool(user and (item.get("student_user_id") == user["id"] or (user.get("usn") and user["usn"].upper() == (item.get("student_usn") or "").upper())))
            if not (is_fac_hod or is_owner):
                continue

        fb_rows = [
            dict(f)
            for f in conn.execute(
                """
                SELECT * FROM idt_alumni_feedback
                WHERE project_id = ?
                ORDER BY created_at DESC, id DESC
                """,
                (item["id"],),
            ).fetchall()
        ]
        sdgs = [s.strip() for s in (item.get("sdg_tags") or "").split(",") if s.strip()]
        badges = [b.strip() for b in (item.get("side_badges") or "").split(",") if b.strip()]
        item["sdg_list"] = sdgs
        item["badge_list"] = badges
        item["feedback"] = fb_rows
        item["feedback_count"] = len(fb_rows)
        item["has_portfolio"] = bool((item.get("student_usn") or "").upper() in known_usns)

        if item["approval_status"] == "published":
            all_published.append(item)
            total_stakeholders += int(item.get("stakeholders_interviewed") or 0)
            total_feedback += len(fb_rows)
            for s in sdgs:
                unique_sdgs.add(s.split("·")[0].strip())
            if item["side_stage"] != "Step 1 · Problem Discovery":
                prototype_or_beyond += 1

        visible_projects.append(item)

    filtered = visible_projects
    if stage and stage.strip() and stage.strip().lower() != "all":
        st_clean = stage.strip().lower()
        filtered = [p for p in filtered if p["side_stage"].lower() == st_clean]
    if club and club.strip() and club.strip().lower() != "all":
        cl_clean = club.strip().lower()
        filtered = [p for p in filtered if p["linked_club"].lower() == cl_clean]
    if query and query.strip():
        q = query.strip().lower()
        filtered = [
            p
            for p in filtered
            if q in p["title"].lower()
            or q in p["problem_statement"].lower()
            or q in p["student_name"].lower()
            or q in (p["student_usn"] or "").lower()
            or q in (p["discovery_code"] or "").lower()
            or q in (p["field_site"] or "").lower()
            or q in (p["sdg_tags"] or "").lower()
        ]

    return {
        "portal_meta": {
            "name": "Srinivas Innovation Hub — SIDE Framework",
            "url": SITMNG_IDT_PORTAL_URL,
            "motto": "Discover Before You Design",
            "subtitle": "Social Innovation, Design & Entrepreneurship · Sem 1–2 IDT to Prototype, IP & Venture",
            "branch_code": "AE — Aeronautical Engineering",
            "enrollment_example": "SIDESIT26AE001",
            "accreditations": ["NAAC 'A' Accredited", "IIC 4-Star (MoE)", "SIT Yukti Innovation Cell"],
            "stages": list(VALID_SIDE_STAGES),
            "feedback_types": list(VALID_IDT_FEEDBACK_TYPES),
            "side_badges": list(VALID_SIDE_BADGES),
        },
        "summary": {
            "published_projects": len(all_published),
            "total_stakeholders": total_stakeholders,
            "unique_sdgs": len(unique_sdgs),
            "prototype_or_beyond": prototype_or_beyond,
            "alumni_notes_count": total_feedback,
            "pending_count": pending_count if is_fac_hod else 0,
        },
        "projects": filtered,
        "can_submit": bool(user and user.get("global_role") in ("student", "faculty", "hod")),
        "can_verify": is_fac_hod,
    }


def create_idt_project(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    if not user or user.get("global_role") not in ("student", "faculty", "hod"):
        raise APIError(403, "Only authenticated SIT Aeronautical students, faculty, or the Head of Department may submit IDT Showcase entries.")

    _require_fields(payload, ["title", "problem_statement", "field_site", "side_stage"])
    stage = str(payload["side_stage"]).strip()
    if stage not in VALID_SIDE_STAGES:
        raise APIError(400, f"Invalid side_stage. Choose from: {', '.join(VALID_SIDE_STAGES)}")

    linked_club = str(payload.get("linked_club", "department")).strip().lower()
    if linked_club not in (*VALID_CLUBS, "department"):
        linked_club = "department"

    try:
        stakeholders = int(payload.get("stakeholders_interviewed") or 5)
    except (TypeError, ValueError):
        raise APIError(400, "Stakeholders interviewed must be a whole number.")
    stakeholders = max(1, min(stakeholders, 50))

    provided_code = str(payload.get("discovery_code", "")).strip().upper()
    if provided_code:
        if conn.execute("SELECT 1 FROM idt_projects WHERE UPPER(discovery_code) = ?", (provided_code,)).fetchone():
            raise APIError(409, f"Discovery code '{provided_code}' is already registered in the Avartan IDT Showcase.")
        discovery_code = provided_code
    else:
        yr = datetime.now().year
        seq = conn.execute("SELECT COALESCE(MAX(id), 0) AS mid FROM idt_projects").fetchone()["mid"] + 1
        while True:
            cand = f"SIDE-{yr}-SIT-AE-{seq:03d}"
            if not conn.execute("SELECT 1 FROM idt_projects WHERE UPPER(discovery_code) = ?", (cand,)).fetchone():
                discovery_code = cand
                break
            seq += 1

    student_name = str(payload.get("student_name") or user["full_name"]).strip()
    student_usn = str(payload.get("student_usn") or (user.get("usn") or "")).strip().upper()
    side_enrollment_id = str(payload.get("side_enrollment_id", "")).strip().upper()
    semester_label = str(payload.get("semester_label", "Sem 1 · AE")).strip() or "Sem 1 · AE"
    team_members = str(payload.get("team_members", "")).strip() or student_name
    sdg_tags = str(payload.get("sdg_tags", "SDG 9 · Industry & Innovation")).strip()
    prototype_summary = str(payload.get("prototype_summary", "")).strip()
    side_badges = str(payload.get("side_badges", "Field Explorer, Voice Listener, Verified Proof")).strip()
    evidence_url = str(payload.get("evidence_url", SITMNG_IDT_PORTAL_URL)).strip() or SITMNG_IDT_PORTAL_URL
    if not evidence_url.startswith(("https://", "http://")):
        evidence_url = f"https://{evidence_url}"

    default_img = (
        "/static/images/club-saosc.jpg"
        if linked_club == "saosc"
        else (
            "/static/images/club-lakshya.jpg"
            if linked_club == "lakshya"
            else ("/static/images/club-parallax.jpg" if linked_club == "parallax" else "/static/images/gallery-workshop-flight.jpg")
        )
    )
    image_url = str(payload.get("image_url", "")).strip() or default_img

    approval_status = "published" if auth.is_faculty_or_hod(user) else "pending_hod"
    verified_by = user["id"] if approval_status == "published" else None

    cur = conn.execute(
        """
        INSERT INTO idt_projects (
            discovery_code, side_enrollment_id, student_user_id, student_name, student_usn,
            semester_label, team_members, title, problem_statement, field_site,
            stakeholders_interviewed, sdg_tags, side_stage, linked_club, prototype_summary,
            side_badges, evidence_url, image_url, approval_status, verified_by, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            discovery_code,
            side_enrollment_id,
            user["id"],
            student_name,
            student_usn,
            semester_label,
            team_members,
            str(payload["title"]).strip(),
            str(payload["problem_statement"]).strip(),
            str(payload["field_site"]).strip(),
            stakeholders,
            sdg_tags,
            stage,
            linked_club,
            prototype_summary,
            side_badges,
            evidence_url,
            image_url,
            approval_status,
            verified_by,
            now_ts(),
        ),
    )
    conn.commit()
    msg = (
        f"IDT Showcase entry {discovery_code} published for Alumni and Recruiter visibility."
        if approval_status == "published"
        else f"IDT Showcase entry {discovery_code} submitted for Head of Department verification prior to public listing."
    )
    return {"id": cur.lastrowid, "discovery_code": discovery_code, "approval_status": approval_status, "message": msg}


def review_idt_project(conn: sqlite3.Connection, user: dict[str, Any] | None, project_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    if not auth.is_faculty_or_hod(user):
        raise APIError(403, "Only the Head of Department or Faculty Coordinator may verify and publish IDT Showcase entries.")
    decision = str(payload.get("approval_status", "")).strip().lower()
    if decision not in ("published", "declined"):
        raise APIError(400, "Decision must be published or declined.")
    row = conn.execute("SELECT id, discovery_code FROM idt_projects WHERE id = ?", (project_id,)).fetchone()
    if not row:
        raise APIError(404, "IDT project entry not found.")
    conn.execute(
        "UPDATE idt_projects SET approval_status = ?, verified_by = ? WHERE id = ?",
        (decision, user["id"], project_id),
    )
    conn.commit()
    label = "verified and published on Avartan IDT Showcase" if decision == "published" else "declined"
    return {"message": f"IDT record {row['discovery_code']} has been {label}."}


def submit_idt_alumni_feedback(conn: sqlite3.Connection, user: dict[str, Any] | None, project_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    proj = conn.execute("SELECT id, discovery_code, title FROM idt_projects WHERE id = ? AND approval_status = 'published'", (project_id,)).fetchone()
    if not proj:
        raise APIError(404, "Published IDT project not found.")

    _require_fields(payload, ["comment"])
    fb_type = str(payload.get("feedback_type", "Design Validation")).strip()
    if fb_type not in VALID_IDT_FEEDBACK_TYPES:
        fb_type = "Design Validation"

    matched_user = None
    ident = str(payload.get("alumni_identifier", "")).strip().lower()
    if ident:
        matched_user = conn.execute(
            """
            SELECT * FROM users
            WHERE is_active = 1
              AND (LOWER(COALESCE(alumni_reg_no, '')) = ? OR LOWER(email) = ? OR LOWER(COALESCE(usn, '')) = ?)
            LIMIT 1
            """,
            (ident, ident, ident),
        ).fetchone()
        if not matched_user:
            raise APIError(404, f"No registered alumnus found for '{payload.get('alumni_identifier')}'. Register once to obtain your Avartan Alumni ID.")
    elif user and not payload.get("alumni_email"):
        matched_user = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    elif payload.get("alumni_email"):
        matched_user = conn.execute(
            "SELECT * FROM users WHERE LOWER(email) = ? AND is_active = 1",
            (str(payload["alumni_email"]).strip().lower(),),
        ).fetchone()

    if matched_user:
        alumni_uid = matched_user["id"]
        alumni_reg_no = matched_user["alumni_reg_no"] or ""
        alumni_name = matched_user["full_name"]
        alumni_email = matched_user["email"].lower()
        batch_int = matched_user["batch_year"]
        alumni_org = matched_user["company_or_title"] or str(payload.get("alumni_org", "")).strip() or "SIT Aeronautical Engineering Alumnus"
        linkedin = matched_user["linkedin_url"] or str(payload.get("alumni_linkedin", "")).strip()
    else:
        _require_fields(payload, ["alumni_name", "alumni_email", "alumni_org"])
        alumni_uid = user["id"] if user else None
        alumni_reg_no = ""
        alumni_name = str(payload["alumni_name"]).strip()
        alumni_email = str(payload["alumni_email"]).strip().lower()
        batch = payload.get("alumni_batch")
        batch_int = int(batch) if batch not in (None, "") else None
        alumni_org = str(payload["alumni_org"]).strip()
        linkedin = str(payload.get("alumni_linkedin", "")).strip()

    if linkedin and not linkedin.startswith(("https://", "http://")):
        linkedin = f"https://{linkedin}"

    cur = conn.execute(
        """
        INSERT INTO idt_alumni_feedback (
            project_id, alumni_user_id, alumni_reg_no, alumni_name, alumni_email,
            alumni_batch, alumni_org, alumni_linkedin, feedback_type, comment, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            project_id,
            alumni_uid,
            alumni_reg_no,
            alumni_name,
            alumni_email,
            batch_int,
            alumni_org,
            linkedin,
            fb_type,
            str(payload["comment"]).strip(),
            now_ts(),
        ),
    )
    conn.commit()
    return {
        "id": cur.lastrowid,
        "alumni_name": alumni_name,
        "alumni_reg_no": alumni_reg_no,
        "message": f"Mentorship feedback by {alumni_name} recorded on {proj['discovery_code']}.",
    }


# ---------------------------------------------------------------------------
# Unified Member Sensor & Actuator Borrow Requisition Workflow (All 3 Labs)
# ---------------------------------------------------------------------------

def _enrich_borrow_request(conn: sqlite3.Connection, br: dict[str, Any]) -> dict[str, Any]:
    usn = (br.get("requester_usn") or "").upper()
    overdue = False
    if usn:
        open_loans = conn.execute(
            "SELECT due_date, status FROM inventory_transactions WHERE UPPER(borrower_usn) = ? AND status = 'issued'",
            (usn,),
        ).fetchall()
        overdue = any(_is_overdue(r["due_date"], r["status"])[0] for r in open_loans)
    br["borrower_has_overdue"] = overdue
    if br.get("issued_transaction_id"):
        tx = conn.execute(
            "SELECT serial_number, due_date, status FROM inventory_transactions WHERE id = ?",
            (br["issued_transaction_id"],),
        ).fetchone()
        if tx:
            br["issued_serial"] = tx["serial_number"] or ""
            br["issued_due_date"] = tx["due_date"] or ""
    return br


def _list_borrow_requests_for_club(conn: sqlite3.Connection, slug: str, user: dict[str, Any] | None) -> list[dict[str, Any]]:
    can_manage = auth.can_manage_inventory(user, slug)
    user_usn = (user.get("usn") or "").upper() if user else ""
    rows = conn.execute(
        """
        SELECT br.*, i.asset_tag, i.name AS item_name, i.category, i.unit, i.available_qty,
               i.bin_location, i.requires_faculty_signoff, i.allow_non_member_borrow,
               c.short_name AS club_short_name, c.accent_color
        FROM equipment_borrow_requests br
        JOIN inventory_items i ON i.id = br.item_id
        JOIN clubs c ON c.slug = br.club_slug
        WHERE br.club_slug = ?
        ORDER BY CASE br.status WHEN 'pending' THEN 1 WHEN 'approved_issued' THEN 2 ELSE 3 END, br.created_at DESC
        LIMIT 60
        """,
        (slug,),
    ).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        is_mine = bool(user and (d.get("requester_user_id") == user["id"] or (user_usn and user_usn == (d.get("requester_usn") or "").upper())))
        if not (can_manage or is_mine):
            continue
        d["can_review"] = bool(can_manage and d["status"] == "pending")
        out.append(_enrich_borrow_request(conn, d))
    return out


def get_borrow_catalog(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    club_slug: str | None = None,
    query: str | None = None,
    category: str | None = None,
) -> dict[str, Any]:
    """Unified cross-laboratory catalog where authenticated members/students apply to borrow sensors & actuators."""
    if not user:
        raise APIError(401, "Please sign in with your SIT Enrollment Number (USN) or Account to browse and apply for laboratory sensors and actuators.")

    clauses: list[str] = []
    params: list[Any] = []
    if club_slug and club_slug in VALID_CLUBS:
        clauses.append("i.club_slug = ?")
        params.append(club_slug)
    if category and category != "all":
        clauses.append("i.category = ?")
        params.append(category)
    if query and query.strip():
        q = f"%{query.strip()}%"
        clauses.append("(i.asset_tag LIKE ? OR i.name LIKE ? OR i.specs LIKE ? OR i.category LIKE ? OR i.manufacturer LIKE ? OR c.short_name LIKE ?)")
        params.extend([q, q, q, q, q, q])

    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    rows = conn.execute(
        f"""
        SELECT i.*, c.short_name AS club_short_name, c.name AS club_name, c.accent_color, c.location AS club_location
        FROM inventory_items i
        JOIN clubs c ON c.slug = i.club_slug
        {where}
        ORDER BY CASE i.club_slug WHEN 'saosc' THEN 1 WHEN 'lakshya' THEN 2 ELSE 3 END,
                 CASE WHEN i.available_qty > 0 THEN 0 ELSE 1 END,
                 i.category, i.asset_tag
        """,
        params,
    ).fetchall()

    items_out = []
    if rows:
        ids = [r["id"] for r in rows]
        ph = ",".join("?" for _ in ids)
        ser_rows = conn.execute(
            f"SELECT item_id, serial_number FROM inventory_serial_units WHERE item_id IN ({ph}) AND unit_status = 'Available' ORDER BY serial_number ASC",
            ids,
        ).fetchall()
        ser_map: dict[int, list[str]] = {}
        for sr in ser_rows:
            ser_map.setdefault(sr["item_id"], []).append(sr["serial_number"])

        for r in rows:
            it = dict(r)
            _mask_inventory_donor(it, user)
            slug = it["club_slug"]
            is_member = auth.is_club_member(user, slug)
            is_fac = auth.is_faculty_or_hod(user)
            eligible = bool(is_fac or is_member or it["allow_non_member_borrow"])
            it["available_serials"] = ser_map.get(it["id"], [])
            it["can_apply"] = bool(it["available_qty"] > 0 and eligible)
            it["can_manage"] = auth.can_manage_inventory(user, slug)
            if it["requires_faculty_signoff"]:
                it["access_note"] = "Faculty / HOD Safety Sign-Off Required"
            elif it["allow_non_member_borrow"]:
                it["access_note"] = "Open to SIT Aeronautical Students (USN)"
            else:
                it["access_note"] = f"Selected {it['club_short_name']} Members Only"
            items_out.append(it)

    # Signed-in user's own requisitions across all 3 labs
    user_usn = (user.get("usn") or "").upper()
    my_rows = conn.execute(
        """
        SELECT br.*, i.asset_tag, i.name AS item_name, i.category, i.unit, i.available_qty,
               i.bin_location, i.requires_faculty_signoff,
               c.short_name AS club_short_name, c.accent_color
        FROM equipment_borrow_requests br
        JOIN inventory_items i ON i.id = br.item_id
        JOIN clubs c ON c.slug = br.club_slug
        WHERE br.requester_user_id = ? OR (? != '' AND UPPER(br.requester_usn) = ?)
        ORDER BY br.created_at DESC
        """,
        (user["id"], user_usn, user_usn),
    ).fetchall()
    my_requests = [_enrich_borrow_request(conn, dict(r)) for r in my_rows]

    # Pending & recent requisitions across clubs the user manages (Custodian / Lead / HOD)
    managed_clubs = [s for s in VALID_CLUBS if auth.can_manage_inventory(user, s)]
    manageable_requests = []
    if managed_clubs:
        mph = ",".join("?" for _ in managed_clubs)
        m_rows = conn.execute(
            f"""
            SELECT br.*, i.asset_tag, i.name AS item_name, i.category, i.unit, i.available_qty,
                   i.bin_location, i.requires_faculty_signoff,
                   c.short_name AS club_short_name, c.accent_color
            FROM equipment_borrow_requests br
            JOIN inventory_items i ON i.id = br.item_id
            JOIN clubs c ON c.slug = br.club_slug
            WHERE br.club_slug IN ({mph})
            ORDER BY CASE br.status WHEN 'pending' THEN 1 WHEN 'approved_issued' THEN 2 ELSE 3 END, br.created_at DESC
            LIMIT 60
            """,
            managed_clubs,
        ).fetchall()
        for r in m_rows:
            d = _enrich_borrow_request(conn, dict(r))
            d["can_review"] = d["status"] == "pending"
            manageable_requests.append(d)

    all_cats = [
        r["category"]
        for r in conn.execute("SELECT DISTINCT category FROM inventory_items ORDER BY category ASC").fetchall()
    ]
    club_avail = {
        r["club_slug"]: r["cnt"]
        for r in conn.execute(
            "SELECT club_slug, COUNT(*) AS cnt FROM inventory_items WHERE available_qty > 0 GROUP BY club_slug"
        ).fetchall()
    }

    return {
        "summary": {
            "total_skus": len(items_out),
            "available_skus": sum(1 for i in items_out if i["available_qty"] > 0),
            "saosc_available": club_avail.get("saosc", 0),
            "lakshya_available": club_avail.get("lakshya", 0),
            "parallax_available": club_avail.get("parallax", 0),
            "my_pending": sum(1 for r in my_requests if r["status"] == "pending"),
            "manageable_pending": sum(1 for r in manageable_requests if r["status"] == "pending"),
        },
        "categories": all_cats,
        "managed_clubs": managed_clubs,
        "items": items_out,
        "my_requests": my_requests,
        "manageable_requests": manageable_requests,
    }


def create_borrow_request(conn: sqlite3.Connection, user: dict[str, Any] | None, payload: dict[str, Any]) -> dict[str, Any]:
    if not payload.get("item_id") and not payload.get("asset_tag"):
        raise APIError(400, "Select a sensor, actuator, or laboratory asset to apply for.")
    _require_fields(payload, ["needed_from", "expected_return_date", "project_purpose"])

    if payload.get("item_id"):
        item = conn.execute(
            "SELECT i.*, c.short_name AS club_short_name FROM inventory_items i JOIN clubs c ON c.slug = i.club_slug WHERE i.id = ?",
            (int(payload["item_id"]),),
        ).fetchone()
    else:
        item = conn.execute(
            "SELECT i.*, c.short_name AS club_short_name FROM inventory_items i JOIN clubs c ON c.slug = i.club_slug WHERE UPPER(i.asset_tag) = ?",
            (str(payload["asset_tag"]).strip().upper(),),
        ).fetchone()
    if not item:
        raise APIError(404, "Selected laboratory hardware item not found.")

    slug = item["club_slug"]
    req_name, req_usn, req_email = _resolve_participant_identity(conn, user, payload)

    # Check club eligibility for restricted hardware
    req_user_row = conn.execute(
        "SELECT id, global_role FROM users WHERE is_active = 1 AND (UPPER(COALESCE(usn, '')) = ? OR LOWER(email) = ?) LIMIT 1",
        (req_usn.upper(), req_email.lower()),
    ).fetchone()
    req_uid = req_user_row["id"] if req_user_row else (user["id"] if user else None)
    is_fac = bool((req_user_row and req_user_row["global_role"] in ("hod", "faculty")) or auth.is_faculty_or_hod(user))
    is_club_mem = bool(
        req_uid
        and conn.execute(
            "SELECT 1 FROM club_memberships WHERE user_id = ? AND club_slug = ? AND status = 'active'",
            (req_uid, slug),
        ).fetchone()
    )
    if not item["allow_non_member_borrow"] and not is_club_mem and not is_fac:
        raise APIError(
            403,
            f"Asset {item['asset_tag']} ({item['name']}) is reserved for selected {item['club_short_name']} members. Apply for {item['club_short_name']} membership first or contact the Head of Department.",
        )

    try:
        qty = int(payload.get("quantity_requested") or 1)
    except (TypeError, ValueError):
        raise APIError(400, "Requested quantity must be a whole number.")
    if qty < 1 or qty > int(item["available_qty"]):
        raise APIError(400, f"Requested quantity must be between 1 and {item['available_qty']} available {item['unit']}.")

    dup = conn.execute(
        "SELECT requisition_code FROM equipment_borrow_requests WHERE item_id = ? AND UPPER(requester_usn) = ? AND status = 'pending'",
        (item["id"], req_usn.upper()),
    ).fetchone()
    if dup:
        raise APIError(409, f"You already have a pending requisition ({dup['requisition_code']}) for {item['asset_tag']}.")

    prefix = {"saosc": "SAOSC", "lakshya": "LAK", "parallax": "PAR"}.get(slug, slug.upper())
    seq = conn.execute("SELECT COUNT(*) AS cnt FROM equipment_borrow_requests WHERE club_slug = ?", (slug,)).fetchone()["cnt"] + 1
    while True:
        code = f"REQ-{prefix}-{seq:03d}"
        if not conn.execute("SELECT 1 FROM equipment_borrow_requests WHERE requisition_code = ?", (code,)).fetchone():
            break
        seq += 1

    ts_now = now_ts()
    cur = conn.execute(
        """
        INSERT INTO equipment_borrow_requests (
            requisition_code, item_id, club_slug, requester_user_id, requester_name, requester_usn,
            requester_email, quantity_requested, preferred_serial, needed_from, expected_return_date,
            project_purpose, status, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
        """,
        (
            code,
            item["id"],
            slug,
            req_uid,
            req_name,
            req_usn.upper(),
            req_email.lower(),
            qty,
            str(payload.get("preferred_serial", "")).strip().upper(),
            str(payload["needed_from"]).strip(),
            str(payload["expected_return_date"]).strip(),
            str(payload["project_purpose"]).strip(),
            ts_now,
            ts_now,
        ),
    )
    conn.commit()
    return {
        "id": cur.lastrowid,
        "requisition_code": code,
        "requester_name": req_name,
        "requester_usn": req_usn.upper(),
        "message": f"Borrow application {code} submitted to {item['club_short_name']} Lab Custodians & HOD for {item['name']}.",
    }


def review_borrow_request(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    request_id: int,
    payload: dict[str, Any],
) -> dict[str, Any]:
    br = conn.execute(
        """
        SELECT br.*, i.asset_tag, i.name AS item_name, i.requires_faculty_signoff,
               c.short_name AS club_short_name
        FROM equipment_borrow_requests br
        JOIN inventory_items i ON i.id = br.item_id
        JOIN clubs c ON c.slug = br.club_slug
        WHERE br.id = ?
        """,
        (request_id,),
    ).fetchone()
    if not br:
        raise APIError(404, "Equipment borrow requisition not found.")
    if br["status"] != "pending":
        raise APIError(400, f"Requisition {br['requisition_code']} has already been processed ({br['status']}).")

    slug = br["club_slug"]
    if not auth.can_manage_inventory(user, slug):
        raise APIError(403, f"Only {br['club_short_name']} Lab Custodians, Club Leads, Faculty, or the Head of Department may process borrow applications.")

    decision = str(payload.get("decision", "")).strip().lower()
    note = str(payload.get("review_note", "")).strip()

    if decision == "reject":
        conn.execute(
            "UPDATE equipment_borrow_requests SET status = 'rejected', reviewed_by = ?, review_note = ?, updated_at = ? WHERE id = ?",
            (user["id"], note or "Declined by laboratory custodian.", now_ts(), request_id),
        )
        conn.commit()
        return {"message": f"Borrow application {br['requisition_code']} declined."}

    if decision != "approve_and_issue":
        raise APIError(400, "Decision must be approve_and_issue or reject.")

    # Atomically issue the hardware through the official serialized logbook (enforcing stock & faculty sign-off!)
    issue_res = issue_inventory_item(
        conn,
        user,
        {
            "item_id": br["item_id"],
            "quantity": br["quantity_requested"],
            "serial_number": str(payload.get("serial_number") or br["preferred_serial"] or "").strip(),
            "borrower_name": br["requester_name"],
            "borrower_usn": br["requester_usn"],
            "borrower_email": br["requester_email"],
            "purpose": f"[{br['requisition_code']}] {br['project_purpose']}",
            "due_date": str(payload.get("due_date") or br["expected_return_date"]).strip(),
            "condition_out": "Good",
        },
    )
    tx_id = issue_res["transaction"]["id"]
    conn.execute(
        """
        UPDATE equipment_borrow_requests
        SET status = 'approved_issued', reviewed_by = ?, review_note = ?, issued_transaction_id = ?, updated_at = ?
        WHERE id = ?
        """,
        (user["id"], note or f"Approved and issued via {br['club_short_name']} digital logbook.", tx_id, now_ts(), request_id),
    )
    conn.commit()
    return {
        "transaction": issue_res["transaction"],
        "requisition_code": br["requisition_code"],
        "message": f"Application {br['requisition_code']} approved — {issue_res['message']}",
    }


# ---------------------------------------------------------------------------
# Dedicated Alumni Portal (alumni.avartan.in):
# Alumni Directory & Inspiring Journeys, 1-to-1 Student Mentorship, & HOD-Moderated Q&A
# ---------------------------------------------------------------------------

VALID_MENTORSHIP_TOPICS = (
    "Career Guidance",
    "Project / Lab Review",
    "GATE & Higher Studies",
    "Resume & Mock Interview",
    "IDT / Startup Advice",
)
VALID_MENTORSHIP_MODES = (
    "Async Message / Email",
    "15-Min Online Call",
    "Campus Visit / Lab Review",
)
VALID_QA_CATEGORIES = (
    "Core Aero Careers",
    "UAV & Drones (SAOSC)",
    "Rockets & CubeSats (Lakshya)",
    "AR/VR & Digital Twins (Parallax)",
    "GATE & Higher Studies",
    "Projects & IDT Advice",
)
CLUB_LABEL_MAP = {
    "saosc": "SAOSC",
    "lakshya": "Srinivas Lakshya",
    "parallax": "Aero Parallax",
}


def _list_alumni_directory(conn: sqlite3.Connection, honour_roll: list[dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    if honour_roll is None:
        honour_roll = _compute_honour_roll(conn)
    honour_by_email = {
        (h.get("email") or "").strip().lower(): h
        for h in honour_roll
        if not h.get("is_anonymous") and h.get("email")
    }

    rows = conn.execute(
        """
        SELECT id, email, usn, alumni_reg_no, full_name, batch_year, company_or_title,
               recruiter_headline, skills, bio, avatar_url, linkedin_url, github_url, instagram_url,
               alumni_city, alumni_former_clubs, alumni_domain, alumni_journey, alumni_advice,
               mentorship_topics, higher_studies, open_to_mentorship, created_at
        FROM users
        WHERE global_role = 'alumni' AND is_active = 1
        ORDER BY batch_year ASC, full_name ASC
        """
    ).fetchall()

    out: list[dict[str, Any]] = []
    for r in rows:
        d = dict(r)
        em = (d.get("email") or "").strip().lower()
        hr = honour_by_email.get(em, {})

        former_raw = [c.strip().lower() for c in (d.get("alumni_former_clubs") or "").split(",") if c.strip()]
        former_clubs = [
            {"slug": c, "label": CLUB_LABEL_MAP.get(c, c.upper())}
            for c in former_raw
        ]
        qa_cnt = conn.execute(
            "SELECT COUNT(*) AS cnt FROM alumni_qa_answers WHERE LOWER(alumni_email) = ?",
            (em,),
        ).fetchone()["cnt"]
        ment_cnt = conn.execute(
            "SELECT COUNT(*) AS cnt FROM alumni_mentorship_requests WHERE LOWER(alumni_email) = ? AND status IN ('accepted', 'answered')",
            (em,),
        ).fetchone()["cnt"]

        d["open_to_mentorship"] = bool(d.get("open_to_mentorship", 1))
        d["skills_list"] = [s.strip() for s in (d.get("skills") or "").split(",") if s.strip()]
        d["mentorship_topics_list"] = [s.strip() for s in (d.get("mentorship_topics") or "").split(",") if s.strip()]
        d["former_clubs_list"] = former_clubs
        d["former_club_slugs"] = former_raw
        d["tier"] = hr.get("tier") or "SIT Aeronautical Alumnus"
        d["tier_key"] = hr.get("tier_key") or "member"
        d["badges_of_honour"] = hr.get("badges_of_honour") or []
        d["components_count"] = int(hr.get("components_count") or 0)
        d["workshops_count"] = int(hr.get("workshops_count") or 0)
        d["jobs_count"] = int(hr.get("jobs_count") or 0)
        d["rd_count"] = int(hr.get("rd_count") or 0)
        d["qa_answers_count"] = int(qa_cnt)
        d["mentorships_answered_count"] = int(ment_cnt)
        d["impact_score"] = (
            d["components_count"] * 3
            + d["workshops_count"] * 2
            + d["jobs_count"] * 2
            + d["rd_count"] * 3
            + d["qa_answers_count"] * 2
            + d["mentorships_answered_count"] * 2
            + (2 if d["alumni_journey"] else 0)
        )
        out.append(d)

    out.sort(key=lambda x: (-x["impact_score"], x.get("batch_year") or 9999, x["full_name"]))
    return out


def _list_mentorship_requests(conn: sqlite3.Connection, user: dict[str, Any] | None) -> list[dict[str, Any]]:
    if not user:
        return []
    is_hod_fac = auth.is_faculty_or_hod(user)
    em = (user.get("email") or "").strip().lower()
    usn = (user.get("usn") or "").strip().upper()

    if is_hod_fac:
        rows = conn.execute(
            "SELECT * FROM alumni_mentorship_requests ORDER BY CASE status WHEN 'pending' THEN 1 WHEN 'accepted' THEN 2 WHEN 'answered' THEN 3 ELSE 4 END, created_at DESC"
        ).fetchall()
    elif user.get("global_role") == "alumni":
        rows = conn.execute(
            """
            SELECT * FROM alumni_mentorship_requests
            WHERE alumni_user_id = ? OR LOWER(alumni_email) = ?
            ORDER BY CASE status WHEN 'pending' THEN 1 WHEN 'accepted' THEN 2 WHEN 'answered' THEN 3 ELSE 4 END, created_at DESC
            """,
            (user["id"], em),
        ).fetchall()
    else:
        rows = conn.execute(
            """
            SELECT * FROM alumni_mentorship_requests
            WHERE student_user_id = ? OR LOWER(student_email) = ? OR (COALESCE(?, '') != '' AND UPPER(student_usn) = ?)
            ORDER BY created_at DESC
            """,
            (user["id"], em, usn, usn),
        ).fetchall()

    res = []
    for r in rows:
        d = dict(r)
        d["can_respond"] = bool(
            is_hod_fac
            or (user.get("global_role") == "alumni" and (d["alumni_user_id"] == user["id"] or (d["alumni_email"] or "").lower() == em))
        )
        res.append(d)
    return res


def _list_qa_board(conn: sqlite3.Connection, user: dict[str, Any] | None) -> list[dict[str, Any]]:
    is_hod_fac = auth.is_faculty_or_hod(user)
    user_id = user["id"] if user else None
    user_usn = (user.get("usn") or "").strip().upper() if user else ""

    rows = conn.execute(
        """
        SELECT * FROM alumni_qa_questions
        ORDER BY CASE moderation_status WHEN 'pending_hod' THEN 0 WHEN 'published' THEN 1 ELSE 2 END, created_at DESC
        """
    ).fetchall()

    out = []
    for r in rows:
        qd = dict(r)
        is_author = bool(
            user
            and (
                (qd.get("student_user_id") and qd["student_user_id"] == user_id)
                or (user_usn and (qd.get("student_usn") or "").upper() == user_usn)
            )
        )
        if qd["moderation_status"] != "published" and not is_hod_fac and not is_author:
            continue
        answers = [
            dict(a)
            for a in conn.execute(
                """
                SELECT a.*, u.avatar_url, u.linkedin_url, u.alumni_domain
                FROM alumni_qa_answers a
                LEFT JOIN users u ON LOWER(u.email) = LOWER(a.alumni_email)
                WHERE a.question_id = ?
                ORDER BY a.is_featured_by_hod DESC, a.created_at ASC
                """,
                (qd["id"],),
            ).fetchall()
        ]
        for a in answers:
            a["is_featured_by_hod"] = bool(a.get("is_featured_by_hod"))
        qd["answers"] = answers
        qd["answers_count"] = len(answers)
        qd["can_moderate"] = auth.is_hod(user)
        out.append(qd)
    return out


def get_alumni_directory(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    domain: str | None = None,
    club: str | None = None,
    query: str | None = None,
    open_only: bool = False,
) -> dict[str, Any]:
    profiles = _list_alumni_directory(conn)
    if domain and domain != "all":
        dom_low = domain.strip().lower()
        profiles = [p for p in profiles if dom_low in (p.get("alumni_domain") or "").lower()]
    if club and club != "all":
        c_low = club.strip().lower()
        profiles = [p for p in profiles if c_low in p.get("former_club_slugs", [])]
    if open_only:
        profiles = [p for p in profiles if p.get("open_to_mentorship")]
    if query and query.strip():
        ql = query.strip().lower()
        profiles = [
            p
            for p in profiles
            if ql in (p.get("full_name") or "").lower()
            or ql in (p.get("company_or_title") or "").lower()
            or ql in (p.get("alumni_domain") or "").lower()
            or ql in (p.get("mentorship_topics") or "").lower()
            or ql in (p.get("alumni_journey") or "").lower()
            or ql in (p.get("higher_studies") or "").lower()
            or ql in str(p.get("batch_year") or "")
        ]
    return {
        "alumni": profiles,
        "count": len(profiles),
    }


def update_alumni_directory_profile(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    """Allow an alumnus (via Alumni Code/USN or session) or HOD to enrich their Alumni Directory story."""
    alum = _resolve_alumni_identity(conn, user, payload, org_field="company_or_title")
    if not alum.get("user_id"):
        raise APIError(404, "Registered SIT Alumnus profile not found. Please register once to obtain your Avartan Alumni Code.")

    target_row = conn.execute("SELECT * FROM users WHERE id = ?", (alum["user_id"],)).fetchone()
    if not target_row:
        raise APIError(404, "Alumni user account not found.")

    company = str(payload.get("company_or_title", target_row["company_or_title"] or "")).strip()
    city = str(payload.get("alumni_city", target_row["alumni_city"] or "")).strip()
    domain = str(payload.get("alumni_domain", target_row["alumni_domain"] or "")).strip()
    higher_studies = str(payload.get("higher_studies", target_row["higher_studies"] or "")).strip()
    journey = str(payload.get("alumni_journey", target_row["alumni_journey"] or "")).strip()
    advice = str(payload.get("alumni_advice", target_row["alumni_advice"] or "")).strip()
    topics = str(payload.get("mentorship_topics", target_row["mentorship_topics"] or "")).strip()
    linkedin = _normalize_external_url(payload.get("linkedin_url")) if "linkedin_url" in payload else (target_row["linkedin_url"] or "")
    github = _normalize_external_url(payload.get("github_url")) if "github_url" in payload else (target_row["github_url"] or "")

    raw_clubs = payload.get("alumni_former_clubs")
    if isinstance(raw_clubs, list):
        former_clubs = ",".join(c.strip().lower() for c in raw_clubs if c.strip().lower() in VALID_CLUBS)
    elif raw_clubs is not None:
        former_clubs = ",".join(c.strip().lower() for c in str(raw_clubs).split(",") if c.strip().lower() in VALID_CLUBS)
    else:
        former_clubs = target_row["alumni_former_clubs"] or ""

    open_flag = (
        1 if payload.get("open_to_mentorship") else 0
        if "open_to_mentorship" in payload
        else int(target_row["open_to_mentorship"] if target_row["open_to_mentorship"] is not None else 1)
    )

    conn.execute(
        """
        UPDATE users
        SET company_or_title = ?, alumni_city = ?, alumni_domain = ?, higher_studies = ?,
            alumni_former_clubs = ?, alumni_journey = ?, alumni_advice = ?,
            mentorship_topics = ?, linkedin_url = ?, github_url = ?, open_to_mentorship = ?
        WHERE id = ?
        """,
        (
            company, city, domain, higher_studies,
            former_clubs, journey, advice,
            topics, linkedin, github, open_flag,
            target_row["id"],
        ),
    )
    conn.commit()
    return {
        "user_id": target_row["id"],
        "alumni_name": target_row["full_name"],
        "alumni_reg_no": target_row["alumni_reg_no"] or "",
        "message": f"Alumni Directory profile updated for {target_row['full_name']}. Your career journey & advice are now live on alumni.avartan.in.",
    }


def create_mentorship_request(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    _require_fields(payload, ["alumni_user_id", "topic_category", "question_summary"])
    try:
        alumni_uid = int(payload["alumni_user_id"])
    except (TypeError, ValueError):
        raise APIError(400, "Invalid alumni_user_id.")

    mentor = conn.execute(
        "SELECT id, full_name, email, alumni_reg_no, open_to_mentorship FROM users WHERE id = ? AND global_role = 'alumni' AND is_active = 1",
        (alumni_uid,),
    ).fetchone()
    if not mentor:
        raise APIError(404, "Selected SIT Alumnus mentor not found.")
    if not mentor["open_to_mentorship"]:
        raise APIError(400, f"{mentor['full_name']} is currently paused from taking new 1-to-1 mentorship requests.")

    topic = str(payload["topic_category"]).strip()
    if topic not in VALID_MENTORSHIP_TOPICS:
        raise APIError(400, f"Invalid topic_category. Choose from: {', '.join(VALID_MENTORSHIP_TOPICS)}")

    pref_mode = str(payload.get("preferred_mode", "Async Message / Email")).strip()
    if pref_mode not in VALID_MENTORSHIP_MODES:
        pref_mode = "Async Message / Email"

    summary = str(payload["question_summary"]).strip()
    if len(summary) < 12:
        raise APIError(400, "Please describe your question or guidance need clearly (at least 12 characters).")

    student_name, usn, email = _resolve_participant_identity(conn, user, payload)
    student_user = conn.execute(
        "SELECT id FROM users WHERE UPPER(COALESCE(usn, '')) = ? OR LOWER(email) = ? LIMIT 1",
        (usn.upper(), email.lower()),
    ).fetchone()
    student_uid = student_user["id"] if student_user else (user["id"] if user else None)

    student_club = ""
    if student_uid:
        m_row = conn.execute(
            """
            SELECT c.short_name FROM club_memberships cm
            JOIN clubs c ON c.slug = cm.club_slug
            WHERE cm.user_id = ? AND cm.status = 'active'
            ORDER BY cm.id ASC LIMIT 1
            """,
            (student_uid,),
        ).fetchone()
        if m_row:
            student_club = m_row["short_name"]

    cur = conn.execute(
        """
        INSERT INTO alumni_mentorship_requests (
            alumni_user_id, alumni_name, alumni_email, alumni_reg_no,
            student_user_id, student_name, student_usn, student_email, student_club,
            topic_category, question_summary, preferred_mode, status, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
        """,
        (
            mentor["id"],
            mentor["full_name"],
            mentor["email"],
            mentor["alumni_reg_no"] or "",
            student_uid,
            student_name,
            usn.upper(),
            email.lower(),
            student_club,
            topic,
            summary,
            pref_mode,
            now_ts(),
        ),
    )
    conn.commit()
    return {
        "id": cur.lastrowid,
        "alumni_name": mentor["full_name"],
        "student_name": student_name,
        "student_usn": usn.upper(),
        "status": "pending",
        "message": f"Mentorship request sent to {mentor['full_name']} ({topic}). Both the alumnus and Dr. Praveen Shenoy can review and respond.",
    }


def respond_mentorship_request(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    req_id: int,
    payload: dict[str, Any],
) -> dict[str, Any]:
    row = conn.execute("SELECT * FROM alumni_mentorship_requests WHERE id = ?", (req_id,)).fetchone()
    if not row:
        raise APIError(404, "Mentorship request not found.")

    is_hod = auth.is_faculty_or_hod(user)
    is_target_mentor = bool(
        user and (user["id"] == row["alumni_user_id"] or (user.get("email") or "").lower() == (row["alumni_email"] or "").lower())
    )
    if not (is_hod or is_target_mentor):
        raise APIError(403, "Only the addressed alumnus or Dr. Praveen Shenoy (HOD) may respond to this mentorship request.")

    new_status = str(payload.get("status", "answered")).strip().lower()
    if new_status not in ("accepted", "answered", "declined"):
        raise APIError(400, "Status must be accepted, answered, or declined.")

    reply_text = str(payload.get("alumni_reply", "")).strip()
    if new_status == "answered" and not reply_text:
        raise APIError(400, "Please enter your written guidance or mentorship reply.")

    conn.execute(
        "UPDATE alumni_mentorship_requests SET status = ?, alumni_reply = ?, replied_at = ? WHERE id = ?",
        (new_status, reply_text, now_ts(), req_id),
    )
    conn.commit()
    return {
        "id": req_id,
        "status": new_status,
        "message": f"Mentorship request for {row['student_name']} marked as {new_status}.",
    }


def create_qa_question(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    _require_fields(payload, ["category", "title", "body"])
    cat = str(payload["category"]).strip()
    if cat not in VALID_QA_CATEGORIES:
        raise APIError(400, f"Invalid category. Choose from: {', '.join(VALID_QA_CATEGORIES)}")

    title = str(payload["title"]).strip()
    body = str(payload["body"]).strip()
    if len(title) < 8 or len(body) < 15:
        raise APIError(400, "Please provide a clear question title and description for SIT alumni.")

    student_name, usn, email = _resolve_participant_identity(conn, user, payload)
    student_user = conn.execute(
        "SELECT id FROM users WHERE UPPER(COALESCE(usn, '')) = ? OR LOWER(email) = ? LIMIT 1",
        (usn.upper(), email.lower()),
    ).fetchone()
    student_uid = student_user["id"] if student_user else (user["id"] if user else None)

    is_hod_fac = auth.is_faculty_or_hod(user)
    mod_status = "published" if is_hod_fac else "pending_hod"
    mod_by = user["id"] if is_hod_fac and user else None

    yr = datetime.now().year
    seq = conn.execute("SELECT COUNT(*) AS cnt FROM alumni_qa_questions").fetchone()["cnt"] + 1
    while True:
        qcode = f"QA-{yr}-{seq:03d}"
        if not conn.execute("SELECT 1 FROM alumni_qa_questions WHERE question_code = ?", (qcode,)).fetchone():
            break
        seq += 1

    cur = conn.execute(
        """
        INSERT INTO alumni_qa_questions (
            question_code, student_user_id, student_name, student_usn, student_email,
            category, title, body, moderation_status, moderated_by, hod_note, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)
        """,
        (
            qcode,
            student_uid,
            student_name,
            usn.upper(),
            email.lower(),
            cat,
            title,
            body,
            mod_status,
            mod_by,
            now_ts(),
        ),
    )
    conn.commit()
    msg = (
        f"Question {qcode} published directly to the Alumni Advice & Q&A Board."
        if mod_status == "published"
        else f"Question {qcode} submitted for Dr. Praveen Shenoy's (HOD) moderation before publishing to SIT Alumni."
    )
    return {
        "id": cur.lastrowid,
        "question_code": qcode,
        "moderation_status": mod_status,
        "student_name": student_name,
        "message": msg,
    }


def moderate_qa_question(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    q_id: int,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if not auth.is_hod(user):
        raise APIError(403, "Only Dr. Praveen Shenoy (Head of Department) can moderate Alumni Q&A questions.")
    row = conn.execute("SELECT * FROM alumni_qa_questions WHERE id = ?", (q_id,)).fetchone()
    if not row:
        raise APIError(404, "Q&A question not found.")
    decision = str(payload.get("moderation_status", "")).strip().lower()
    if decision not in ("published", "declined"):
        raise APIError(400, "moderation_status must be published or declined.")
    note = str(payload.get("hod_note", "")).strip()
    conn.execute(
        "UPDATE alumni_qa_questions SET moderation_status = ?, moderated_by = ?, hod_note = ? WHERE id = ?",
        (decision, user["id"], note, q_id),
    )
    conn.commit()
    return {
        "id": q_id,
        "moderation_status": decision,
        "message": f"Question {row['question_code']} {'approved and published to SIT Alumni' if decision == 'published' else 'declined'}.",
    }


def create_qa_answer(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    q_id: int,
    payload: dict[str, Any],
) -> dict[str, Any]:
    _require_fields(payload, ["answer_body"])
    q = conn.execute("SELECT * FROM alumni_qa_questions WHERE id = ?", (q_id,)).fetchone()
    if not q:
        raise APIError(404, "Q&A question not found.")
    if q["moderation_status"] != "published":
        raise APIError(400, "Answers can only be posted once the question is approved by the Head of Department.")

    ans_body = str(payload["answer_body"]).strip()
    if len(ans_body) < 12:
        raise APIError(400, "Please write a helpful engineering response (at least 12 characters).")

    if auth.is_faculty_or_hod(user) and not payload.get("alumni_identifier"):
        alum_uid = user["id"]
        alum_reg = ""
        alum_name = user["full_name"]
        alum_email = user["email"].lower()
        alum_batch = None
        alum_org = "Professor & Head of Department, SIT Mangaluru"
    else:
        alum = _resolve_alumni_identity(conn, user, payload, org_field="alumni_org")
        alum_uid = alum["user_id"]
        alum_reg = alum["alumni_reg_no"]
        alum_name = alum["name"]
        alum_email = alum["email"]
        alum_batch = alum["batch_year"]
        alum_org = alum["org"]

    cur = conn.execute(
        """
        INSERT INTO alumni_qa_answers (
            question_id, alumni_user_id, alumni_reg_no, alumni_name, alumni_email,
            alumni_batch, alumni_org, answer_body, is_featured_by_hod, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
        """,
        (q_id, alum_uid, alum_reg, alum_name, alum_email, alum_batch, alum_org, ans_body, now_ts()),
    )
    conn.commit()
    return {
        "id": cur.lastrowid,
        "question_code": q["question_code"],
        "alumni_name": alum_name,
        "alumni_reg_no": alum_reg,
        "message": f"Advice posted on {q['question_code']} by {alum_name}. Thank you for guiding SIT Aeronautical students.",
    }


def toggle_feature_qa_answer(
    conn: sqlite3.Connection,
    user: dict[str, Any] | None,
    ans_id: int,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if not auth.is_hod(user):
        raise APIError(403, "Only Dr. Praveen Shenoy (Head of Department) can feature alumni Q&A answers.")
    row = conn.execute("SELECT * FROM alumni_qa_answers WHERE id = ?", (ans_id,)).fetchone()
    if not row:
        raise APIError(404, "Q&A answer not found.")
    new_val = 1 if payload.get("is_featured_by_hod", not bool(row["is_featured_by_hod"])) else 0
    conn.execute("UPDATE alumni_qa_answers SET is_featured_by_hod = ? WHERE id = ?", (new_val, ans_id))
    conn.commit()
    return {
        "id": ans_id,
        "is_featured_by_hod": bool(new_val),
        "message": "Marked as HOD Featured Alumni Advice." if new_val else "Removed HOD Featured mark.",
    }
