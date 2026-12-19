"""Session authentication and per-club Role-Based Access Control (RBAC)."""

from __future__ import annotations

import secrets
import sqlite3
from datetime import datetime, timedelta
from typing import Any

SESSION_TTL_DAYS = 7
SESSION_COOKIE_NAME = "avartan_session"


def create_session(conn: sqlite3.Connection, user_id: int) -> str:
    """Create and persist a secure random session token."""
    token = secrets.token_urlsafe(32)
    now = datetime.now()
    expires = now + timedelta(days=SESSION_TTL_DAYS)
    conn.execute(
        "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (token, user_id, now.strftime("%Y-%m-%d %H:%M:%S"), expires.strftime("%Y-%m-%d %H:%M:%S")),
    )
    conn.commit()
    return token


def delete_session(conn: sqlite3.Connection, token: str | None) -> None:
    """Revoke an active session token."""
    if not token:
        return
    conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
    conn.commit()


def serialize_user(conn: sqlite3.Connection, row: sqlite3.Row) -> dict[str, Any]:
    """Serialize a user row along with all club memberships."""
    memberships = [
        dict(m)
        for m in conn.execute(
            """
            SELECT cm.id, cm.club_slug, cm.club_role, cm.status, cm.joined_at, c.short_name AS club_short_name
            FROM club_memberships cm
            JOIN clubs c ON c.slug = cm.club_slug
            WHERE cm.user_id = ?
            ORDER BY cm.club_slug
            """,
            (row["id"],),
        ).fetchall()
    ]
    return {
        "id": row["id"],
        "email": row["email"],
        "usn": row["usn"],
        "alumni_reg_no": row["alumni_reg_no"] if "alumni_reg_no" in row.keys() else "",
        "full_name": row["full_name"],
        "global_role": row["global_role"],
        "batch_year": row["batch_year"],
        "department": row["department"],
        "company_or_title": row["company_or_title"],
        "recruiter_headline": row["recruiter_headline"] if "recruiter_headline" in row.keys() else "",
        "skills": row["skills"] if "skills" in row.keys() else "",
        "bio": row["bio"],
        "avatar_url": row["avatar_url"] if "avatar_url" in row.keys() else "",
        "linkedin_url": row["linkedin_url"] if "linkedin_url" in row.keys() else "",
        "instagram_url": row["instagram_url"] if "instagram_url" in row.keys() else "",
        "github_url": row["github_url"] if "github_url" in row.keys() else "",
        "memberships": memberships,
    }


def get_user_from_token(conn: sqlite3.Connection, token: str | None) -> dict[str, Any] | None:
    """Resolve a session token into a serialized user dictionary or None."""
    if not token:
        return None
    row = conn.execute(
        """
        SELECT u.*, s.expires_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ? AND u.is_active = 1
        """,
        (token,),
    ).fetchone()
    if not row:
        return None
    try:
        expires = datetime.strptime(row["expires_at"], "%Y-%m-%d %H:%M:%S")
        if expires < datetime.now():
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            conn.commit()
            return None
    except ValueError:
        return None
    return serialize_user(conn, row)


def active_club_role(user: dict[str, Any] | None, club_slug: str) -> str | None:
    """Return user's active club_role for a specific club, or None."""
    if not user:
        return None
    for m in user.get("memberships", []):
        if m["club_slug"] == club_slug and m["status"] == "active":
            return m["club_role"]
    return None


def is_hod(user: dict[str, Any] | None) -> bool:
    return bool(user and user.get("global_role") == "hod")


def is_faculty_or_hod(user: dict[str, Any] | None) -> bool:
    return bool(user and user.get("global_role") in ("hod", "faculty"))


def can_manage_inventory(user: dict[str, Any] | None, club_slug: str) -> bool:
    """Only HOD, the club's faculty coordinator, or selected club_lead/custodian may manage inventory."""
    if not user:
        return False
    if is_hod(user):
        return True
    role = active_club_role(user, club_slug)
    return role in ("faculty_coordinator", "club_lead", "custodian")


def is_club_member(user: dict[str, Any] | None, club_slug: str) -> bool:
    """Check if user belongs to the selected membership roster of a club (or is HOD)."""
    if not user:
        return False
    if is_hod(user):
        return True
    return active_club_role(user, club_slug) in ("faculty_coordinator", "club_lead", "custodian", "member")


def can_access_lab_vault(user: dict[str, Any] | None, club_slug: str) -> bool:
    """SAOSC and Lakshya inventory vaults require authenticated club member, custodian, faculty, or HOD login."""
    if club_slug not in ("saosc", "lakshya"):
        return True
    if not user:
        return False
    if is_faculty_or_hod(user):
        return True
    return is_club_member(user, club_slug)


def can_review_applications(user: dict[str, Any] | None, club_slug: str) -> bool:
    if not user:
        return False
    if is_hod(user):
        return True
    return active_club_role(user, club_slug) in ("faculty_coordinator", "club_lead")


def can_approve_safety(user: dict[str, Any] | None) -> bool:
    return is_faculty_or_hod(user)


def can_approve_alumni(user: dict[str, Any] | None) -> bool:
    return is_faculty_or_hod(user)


def can_manage_any_club(user: dict[str, Any] | None) -> bool:
    if not user:
        return False
    if is_faculty_or_hod(user):
        return True
    return any(
        m["status"] == "active" and m["club_role"] in ("club_lead", "custodian", "faculty_coordinator")
        for m in user.get("memberships", [])
    )
