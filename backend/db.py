"""SQLite database layer, schema definition, and realistic Avartan (SIT Aeronautical) seed data."""

from __future__ import annotations

import hashlib
import json
import os
import secrets
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DEFAULT_DB_PATH = Path(os.environ.get("DB_PATH", str(DATA_DIR / "avartan.db")))


def hash_password(password: str, salt: str | None = None) -> str:
    """Hash a password with PBKDF2-HMAC-SHA256 using stdlib only."""
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a password against a stored PBKDF2 hash."""
    try:
        algo, salt, _ = stored_hash.split("$", 2)
        if algo != "pbkdf2_sha256":
            return False
        candidate = hash_password(password, salt)
        return secrets.compare_digest(candidate, stored_hash)
    except Exception:
        return False


def get_connection(db_path: str | Path | None = None) -> sqlite3.Connection:
    """Return a configured SQLite connection with foreign keys and Row factory."""
    path = Path(db_path) if db_path else DEFAULT_DB_PATH
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), timeout=30.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout = 30000;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS clubs (
    slug TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    short_name TEXT NOT NULL,
    subdomain TEXT NOT NULL,
    tagline TEXT NOT NULL,
    description TEXT NOT NULL,
    about_mission TEXT NOT NULL DEFAULT '',
    what_we_do_points TEXT NOT NULL DEFAULT '',
    founded_year INTEGER NOT NULL DEFAULT 2021,
    focus_areas TEXT NOT NULL,
    location TEXT NOT NULL,
    accent_color TEXT NOT NULL,
    instagram_url TEXT NOT NULL DEFAULT '',
    linkedin_url TEXT NOT NULL DEFAULT '',
    requires_vault_login INTEGER NOT NULL DEFAULT 0,
    recruitment_open INTEGER NOT NULL DEFAULT 1,
    recruitment_note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    usn TEXT,
    alumni_reg_no TEXT DEFAULT '',
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    global_role TEXT NOT NULL CHECK(global_role IN ('hod', 'faculty', 'student', 'alumni')),
    batch_year INTEGER,
    department TEXT NOT NULL DEFAULT 'Aeronautical Engineering',
    company_or_title TEXT DEFAULT '',
    recruiter_headline TEXT DEFAULT '',
    skills TEXT DEFAULT '',
    bio TEXT DEFAULT '',
    avatar_url TEXT DEFAULT '',
    linkedin_url TEXT DEFAULT '',
    instagram_url TEXT DEFAULT '',
    github_url TEXT DEFAULT '',
    alumni_city TEXT DEFAULT '',
    alumni_former_clubs TEXT DEFAULT '',
    alumni_domain TEXT DEFAULT '',
    alumni_journey TEXT DEFAULT '',
    alumni_advice TEXT DEFAULT '',
    mentorship_topics TEXT DEFAULT '',
    higher_studies TEXT DEFAULT '',
    open_to_mentorship INTEGER NOT NULL DEFAULT 1,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS club_memberships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    club_slug TEXT NOT NULL REFERENCES clubs(slug) ON DELETE CASCADE,
    club_role TEXT NOT NULL CHECK(club_role IN ('faculty_coordinator', 'club_lead', 'custodian', 'member', 'alumni_mentor')),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'graduated', 'revoked')),
    joined_at TEXT NOT NULL,
    UNIQUE(user_id, club_slug)
);

CREATE TABLE IF NOT EXISTS membership_applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    club_slug TEXT NOT NULL REFERENCES clubs(slug) ON DELETE CASCADE,
    applicant_name TEXT NOT NULL,
    usn TEXT NOT NULL,
    email TEXT NOT NULL,
    semester TEXT NOT NULL,
    skills TEXT NOT NULL,
    statement TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
    reviewed_by INTEGER REFERENCES users(id),
    review_note TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    club_slug TEXT NOT NULL REFERENCES clubs(slug) ON DELETE CASCADE,
    asset_tag TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    manufacturer TEXT DEFAULT '',
    model_number TEXT DEFAULT '',
    item_type TEXT NOT NULL DEFAULT 'returnable' CHECK(item_type IN ('returnable', 'consumable', 'controlled', 'xr_rig')),
    total_qty INTEGER NOT NULL DEFAULT 1,
    available_qty INTEGER NOT NULL DEFAULT 1,
    unit TEXT NOT NULL DEFAULT 'units',
    bin_location TEXT NOT NULL,
    condition_status TEXT NOT NULL DEFAULT 'Good' CHECK(condition_status IN ('Good', 'Needs Calibration', 'Damaged', 'Under Maintenance')),
    specs TEXT DEFAULT '',
    image_url TEXT DEFAULT '',
    datasheet_url TEXT DEFAULT '',
    allow_non_member_borrow INTEGER NOT NULL DEFAULT 1,
    requires_faculty_signoff INTEGER NOT NULL DEFAULT 0,
    donor_name TEXT DEFAULT '',
    donor_email TEXT DEFAULT '',
    donor_reg_no TEXT DEFAULT '',
    donor_batch INTEGER,
    donor_org TEXT DEFAULT '',
    donor_linkedin TEXT DEFAULT '',
    donor_contribution_id INTEGER,
    hod_receipt_code TEXT DEFAULT '',
    donor_anonymous INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory_serial_units (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
    serial_number TEXT UNIQUE NOT NULL,
    unit_status TEXT NOT NULL DEFAULT 'Available' CHECK(unit_status IN ('Available', 'Issued', 'Needs Calibration', 'Damaged', 'Consumed')),
    assigned_to_usn TEXT DEFAULT '',
    purchase_date TEXT DEFAULT '',
    calibration_date TEXT DEFAULT '',
    unit_notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS inventory_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
    club_slug TEXT NOT NULL REFERENCES clubs(slug) ON DELETE CASCADE,
    tx_type TEXT NOT NULL CHECK(tx_type IN ('issue', 'consume')),
    serial_number TEXT DEFAULT '',
    borrower_name TEXT NOT NULL,
    borrower_usn TEXT NOT NULL,
    borrower_email TEXT DEFAULT '',
    is_club_member INTEGER NOT NULL DEFAULT 1,
    quantity INTEGER NOT NULL DEFAULT 1,
    purpose TEXT NOT NULL,
    issued_by INTEGER NOT NULL REFERENCES users(id),
    issued_at TEXT NOT NULL,
    due_date TEXT,
    status TEXT NOT NULL DEFAULT 'issued' CHECK(status IN ('issued', 'returned', 'consumed', 'damaged_return')),
    returned_at TEXT,
    returned_to INTEGER REFERENCES users(id),
    return_condition TEXT,
    notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS lab_progress_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    club_slug TEXT NOT NULL REFERENCES clubs(slug) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    summary TEXT NOT NULL,
    metrics_badge TEXT DEFAULT '',
    author_id INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS club_events_media (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    club_slug TEXT NOT NULL REFERENCES clubs(slug) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK(event_type IN ('Workshop', 'Competition', 'Brochure', 'Flyer')),
    title TEXT NOT NULL,
    subtitle TEXT DEFAULT '',
    event_date TEXT NOT NULL,
    venue TEXT NOT NULL,
    achievement_badge TEXT DEFAULT '',
    participants_count INTEGER NOT NULL DEFAULT 0,
    summary TEXT NOT NULL,
    highlights TEXT DEFAULT '',
    flyer_image_url TEXT DEFAULT '',
    brochure_file_url TEXT DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS member_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    club_slug TEXT NOT NULL REFERENCES clubs(slug) ON DELETE CASCADE,
    category TEXT NOT NULL CHECK(category IN ('Project Lead', 'Competition Award', 'Workshop Conducted', 'Hardware Stewardship', 'Research & Testing', 'Alumni Mentorship')),
    title TEXT NOT NULL,
    role_played TEXT NOT NULL,
    impact_metric TEXT NOT NULL,
    description TEXT NOT NULL,
    date_label TEXT NOT NULL,
    verified_by TEXT NOT NULL DEFAULT 'Dr. Praveen Shenoy, HOD — Aeronautical Engg.',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS club_gallery_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    club_slug TEXT NOT NULL REFERENCES clubs(slug) ON DELETE CASCADE,
    photo_category TEXT NOT NULL CHECK(photo_category IN ('Club & Lab', 'Sensors & Equipment', 'Workshops & Competitions', 'Team & People')),
    title TEXT NOT NULL,
    caption TEXT NOT NULL,
    image_url TEXT NOT NULL,
    taken_date TEXT DEFAULT '',
    uploaded_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alumni_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    club_slug TEXT NOT NULL,
    alumni_user_id INTEGER REFERENCES users(id),
    alumni_name TEXT NOT NULL,
    alumni_email TEXT NOT NULL,
    alumni_batch INTEGER,
    alumni_org TEXT NOT NULL,
    contribution_type TEXT NOT NULL CHECK(contribution_type IN (
        'Hands-On Workshop',
        'Tech Talk / Guest Lecture',
        'Project Design Review',
        'Competition Mock Jury',
        'Industry Problem Statement'
    )),
    title TEXT NOT NULL,
    abstract TEXT NOT NULL,
    delivery_mode TEXT NOT NULL CHECK(delivery_mode IN ('On-Campus at SIT', 'Live Online', 'Hybrid')),
    proposed_date TEXT NOT NULL,
    duration_hours TEXT NOT NULL DEFAULT '2 Hours',
    prerequisites TEXT DEFAULT 'Open to selected club members and interested Aero students',
    max_seats INTEGER NOT NULL DEFAULT 40,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'completed', 'declined')),
    approved_by INTEGER REFERENCES users(id),
    review_note TEXT DEFAULT '',
    impact_summary TEXT DEFAULT '',
    non_monetary_confirmed INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workshop_registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contribution_id INTEGER NOT NULL REFERENCES alumni_contributions(id) ON DELETE CASCADE,
    student_name TEXT NOT NULL,
    usn TEXT NOT NULL,
    email TEXT NOT NULL,
    registered_at TEXT NOT NULL,
    UNIQUE(contribution_id, usn)
);

CREATE TABLE IF NOT EXISTS expertise_needs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    club_slug TEXT NOT NULL REFERENCES clubs(slug) ON DELETE CASCADE,
    title TEXT NOT NULL,
    contribution_type TEXT NOT NULL,
    description TEXT NOT NULL,
    target_timeframe TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'matched', 'completed')),
    matched_alumni_name TEXT DEFAULT '',
    posted_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alumni_job_openings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alumni_user_id INTEGER REFERENCES users(id),
    alumni_name TEXT NOT NULL,
    alumni_email TEXT NOT NULL,
    alumni_batch INTEGER,
    company TEXT NOT NULL,
    title TEXT NOT NULL,
    role_type TEXT NOT NULL CHECK(role_type IN ('Full-Time', 'Internship', 'Project Fellowship', 'Direct Alumni Referral')),
    location_mode TEXT NOT NULL,
    target_club TEXT NOT NULL DEFAULT 'all',
    experience_level TEXT NOT NULL DEFAULT 'Final Year / Freshers',
    duration TEXT NOT NULL DEFAULT '',
    min_semester TEXT NOT NULL DEFAULT '',
    prerequisites TEXT NOT NULL DEFAULT '',
    require_resume INTEGER NOT NULL DEFAULT 1,
    require_linkedin INTEGER NOT NULL DEFAULT 1,
    require_idt INTEGER NOT NULL DEFAULT 0,
    club_membership_required INTEGER NOT NULL DEFAULT 0,
    skills_required TEXT NOT NULL,
    application_target TEXT NOT NULL,
    deadline TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'closed')),
    hod_verified INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS job_interests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER NOT NULL REFERENCES alumni_job_openings(id) ON DELETE CASCADE,
    student_name TEXT NOT NULL,
    usn TEXT NOT NULL,
    email TEXT NOT NULL,
    note TEXT DEFAULT '',
    resume_file_url TEXT DEFAULT '',
    resume_filename TEXT DEFAULT '',
    resume_url TEXT DEFAULT '',
    linkedin_url TEXT DEFAULT '',
    portfolio_url TEXT DEFAULT '',
    idt_project_ids_json TEXT DEFAULT '[]',
    idt_external_url TEXT DEFAULT '',
    prerequisites_confirmed INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    UNIQUE(job_id, usn)
);

CREATE TABLE IF NOT EXISTS alumni_rd_collaborations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alumni_user_id INTEGER REFERENCES users(id),
    alumni_name TEXT NOT NULL,
    alumni_email TEXT NOT NULL,
    alumni_batch INTEGER,
    organization TEXT NOT NULL,
    collab_type TEXT NOT NULL CHECK(collab_type IN (
        'Joint R&D Prototype',
        'Industry Capstone / Problem Statement',
        'Lab & Testing Partnership',
        'MoU / Curriculum Advisory',
        'Joint Research Paper / Patent'
    )),
    target_lab TEXT NOT NULL DEFAULT 'all',
    title TEXT NOT NULL,
    technical_scope TEXT NOT NULL,
    expected_outcome TEXT NOT NULL,
    preferred_slot TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review', 'discussion_scheduled', 'active_collab', 'completed', 'declined')),
    faculty_response TEXT DEFAULT '',
    reviewed_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alumni_honors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alumni_email TEXT UNIQUE NOT NULL,
    alumni_name TEXT NOT NULL,
    distinction_title TEXT NOT NULL,
    citation_note TEXT NOT NULL,
    awarded_by TEXT NOT NULL DEFAULT 'Dr. Praveen Shenoy, Professor & Head of Department',
    awarded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alumni_mentorship_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alumni_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    alumni_name TEXT NOT NULL,
    alumni_email TEXT NOT NULL,
    alumni_reg_no TEXT DEFAULT '',
    student_user_id INTEGER REFERENCES users(id),
    student_name TEXT NOT NULL,
    student_usn TEXT NOT NULL,
    student_email TEXT NOT NULL,
    student_club TEXT DEFAULT '',
    topic_category TEXT NOT NULL CHECK(topic_category IN (
        'Career Guidance',
        'Project / Lab Review',
        'GATE & Higher Studies',
        'Resume & Mock Interview',
        'IDT / Startup Advice'
    )),
    question_summary TEXT NOT NULL,
    preferred_mode TEXT NOT NULL DEFAULT 'Async Message / Email' CHECK(preferred_mode IN (
        'Async Message / Email',
        '15-Min Online Call',
        'Campus Visit / Lab Review'
    )),
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'accepted', 'answered', 'declined')),
    alumni_reply TEXT DEFAULT '',
    replied_at TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alumni_qa_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question_code TEXT UNIQUE NOT NULL,
    student_user_id INTEGER REFERENCES users(id),
    student_name TEXT NOT NULL,
    student_usn TEXT NOT NULL,
    student_email TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN (
        'Core Aero Careers',
        'UAV & Drones (SAOSC)',
        'Rockets & CubeSats (Lakshya)',
        'AR/VR & Digital Twins (Parallax)',
        'GATE & Higher Studies',
        'Projects & IDT Advice'
    )),
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    moderation_status TEXT NOT NULL DEFAULT 'pending_hod' CHECK(moderation_status IN ('pending_hod', 'published', 'declined')),
    moderated_by INTEGER REFERENCES users(id),
    hod_note TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alumni_qa_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question_id INTEGER NOT NULL REFERENCES alumni_qa_questions(id) ON DELETE CASCADE,
    alumni_user_id INTEGER REFERENCES users(id),
    alumni_reg_no TEXT DEFAULT '',
    alumni_name TEXT NOT NULL,
    alumni_email TEXT NOT NULL,
    alumni_batch INTEGER,
    alumni_org TEXT NOT NULL,
    answer_body TEXT NOT NULL,
    is_featured_by_hod INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS component_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_code TEXT UNIQUE NOT NULL,
    club_slug TEXT NOT NULL REFERENCES clubs(slug) ON DELETE CASCADE,
    project_name TEXT NOT NULL,
    component_name TEXT NOT NULL,
    category TEXT NOT NULL,
    manufacturer_model TEXT DEFAULT '',
    specifications TEXT NOT NULL,
    reference_url TEXT DEFAULT '',
    quantity_needed INTEGER NOT NULL DEFAULT 1,
    quantity_pledged INTEGER NOT NULL DEFAULT 0,
    quantity_received INTEGER NOT NULL DEFAULT 0,
    unit TEXT NOT NULL DEFAULT 'units',
    priority TEXT NOT NULL DEFAULT 'Standard' CHECK(priority IN ('Essential', 'High Priority', 'Standard')),
    needed_by TEXT DEFAULT '',
    allow_joint_pledge INTEGER NOT NULL DEFAULT 0,
    estimated_cost_inr INTEGER NOT NULL DEFAULT 0,
    target_contributors INTEGER NOT NULL DEFAULT 1,
    is_alumni_initiated INTEGER NOT NULL DEFAULT 0,
    item_condition TEXT NOT NULL DEFAULT 'Brand New',
    hod_assign_lab INTEGER NOT NULL DEFAULT 0,
    requested_by_user_id INTEGER REFERENCES users(id),
    requested_by_name TEXT NOT NULL,
    requested_by_usn TEXT DEFAULT '',
    approval_status TEXT NOT NULL DEFAULT 'published' CHECK(approval_status IN ('pending_hod', 'published', 'declined')),
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'pledged', 'partially_received', 'received')),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS component_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER NOT NULL REFERENCES component_requests(id) ON DELETE CASCADE,
    alumni_user_id INTEGER REFERENCES users(id),
    alumni_reg_no TEXT DEFAULT '',
    alumni_name TEXT NOT NULL,
    alumni_email TEXT NOT NULL,
    alumni_batch INTEGER,
    alumni_org TEXT NOT NULL,
    alumni_linkedin TEXT DEFAULT '',
    pledge_type TEXT NOT NULL DEFAULT 'full_unit' CHECK(pledge_type IN ('full_unit', 'joint_share')),
    quantity_pledged INTEGER NOT NULL DEFAULT 1,
    pledged_share_inr INTEGER NOT NULL DEFAULT 0,
    is_anonymous INTEGER NOT NULL DEFAULT 0,
    dispatch_method TEXT NOT NULL CHECK(dispatch_method IN ('Direct Courier Shipment', 'Vendor Direct Delivery', 'In-Person Campus Delivery', 'Joint Alumni Co-Pledge (Direct Vendor Procurement)', 'Joint Alumni Collaboration (Single-Source Shipment)')),
    courier_tracking TEXT DEFAULT '',
    expected_delivery_date TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pledged' CHECK(status IN ('pledged', 'in_transit', 'received')),
    shipment_stage TEXT NOT NULL DEFAULT 'pledged' CHECK(shipment_stage IN ('pledged', 'procured', 'in_transit', 'arrived_sit', 'inducted')),
    shipment_updated_at TEXT DEFAULT '',
    shipment_note TEXT DEFAULT '',
    received_at TEXT DEFAULT '',
    verified_by INTEGER REFERENCES users(id),
    recognition_message TEXT DEFAULT '',
    badge_title TEXT DEFAULT '',
    badge_code TEXT DEFAULT '',
    hod_personal_note TEXT DEFAULT '',
    inducted_item_id INTEGER REFERENCES inventory_items(id),
    inducted_asset_tag TEXT DEFAULT '',
    hod_receipt_code TEXT DEFAULT '',
    pledge_receipt_no TEXT DEFAULT '',
    bill_file_url TEXT DEFAULT '',
    bill_filename TEXT DEFAULT '',
    co_contributors_json TEXT DEFAULT '[]',
    in_kind_confirmed INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS saosc_fleet (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    callsign TEXT UNIQUE NOT NULL,
    aircraft_name TEXT NOT NULL,
    platform_type TEXT NOT NULL,
    flight_stack TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Flight Ready',
    battery_cycles INTEGER NOT NULL DEFAULT 0,
    last_flight_note TEXT DEFAULT '',
    competition_target TEXT DEFAULT '',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lakshya_missions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    mission_name TEXT NOT NULL,
    vehicle_type TEXT NOT NULL,
    propulsion_or_payload TEXT NOT NULL,
    stage TEXT NOT NULL,
    progress_pct INTEGER NOT NULL DEFAULT 0,
    target_metric TEXT NOT NULL,
    latest_test_log TEXT DEFAULT '',
    safety_status TEXT NOT NULL DEFAULT 'Pending Review',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lakshya_safety_clearances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mission_code TEXT NOT NULL,
    activity_title TEXT NOT NULL,
    propellant_class TEXT NOT NULL,
    submitted_by_name TEXT NOT NULL,
    submitted_by_usn TEXT NOT NULL,
    checklist_summary TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'flagged')),
    approved_by INTEGER REFERENCES users(id),
    decision_note TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lakshya_print_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    part_name TEXT NOT NULL,
    mission_code TEXT NOT NULL,
    material TEXT NOT NULL,
    estimated_grams INTEGER NOT NULL,
    requester_name TEXT NOT NULL,
    requester_usn TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Queued' CHECK(status IN ('Queued', 'Printing', 'Completed')),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS parallax_xr_bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rig_name TEXT NOT NULL,
    asset_tag TEXT NOT NULL,
    booking_date TEXT NOT NULL,
    time_slot TEXT NOT NULL,
    student_name TEXT NOT NULL,
    usn TEXT NOT NULL,
    project_purpose TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Confirmed' CHECK(status IN ('Confirmed', 'Checked In', 'Completed', 'Cancelled')),
    created_at TEXT NOT NULL,
    UNIQUE(asset_tag, booking_date, time_slot)
);

CREATE TABLE IF NOT EXISTS parallax_assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    model_key TEXT NOT NULL,
    category TEXT NOT NULL,
    engine TEXT NOT NULL,
    summary TEXT NOT NULL,
    course_tag TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS idt_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    discovery_code TEXT NOT NULL UNIQUE,
    side_enrollment_id TEXT DEFAULT '',
    student_user_id INTEGER REFERENCES users(id),
    student_name TEXT NOT NULL,
    student_usn TEXT DEFAULT '',
    semester_label TEXT NOT NULL DEFAULT 'Sem 1 · AE',
    team_members TEXT DEFAULT '',
    title TEXT NOT NULL,
    problem_statement TEXT NOT NULL,
    field_site TEXT NOT NULL,
    stakeholders_interviewed INTEGER NOT NULL DEFAULT 5,
    sdg_tags TEXT NOT NULL DEFAULT '',
    side_stage TEXT NOT NULL DEFAULT 'Step 1 · Problem Discovery',
    linked_club TEXT NOT NULL DEFAULT 'department',
    prototype_summary TEXT DEFAULT '',
    side_badges TEXT DEFAULT '',
    evidence_url TEXT DEFAULT '',
    image_url TEXT DEFAULT '',
    approval_status TEXT NOT NULL DEFAULT 'published' CHECK(approval_status IN ('pending_hod', 'published', 'declined')),
    verified_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS idt_alumni_feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES idt_projects(id) ON DELETE CASCADE,
    alumni_user_id INTEGER REFERENCES users(id),
    alumni_reg_no TEXT DEFAULT '',
    alumni_name TEXT NOT NULL,
    alumni_email TEXT NOT NULL,
    alumni_batch INTEGER,
    alumni_org TEXT NOT NULL,
    alumni_linkedin TEXT DEFAULT '',
    feedback_type TEXT NOT NULL DEFAULT 'Design Validation',
    comment TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS equipment_borrow_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    requisition_code TEXT UNIQUE NOT NULL,
    item_id INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
    club_slug TEXT NOT NULL REFERENCES clubs(slug) ON DELETE CASCADE,
    requester_user_id INTEGER REFERENCES users(id),
    requester_name TEXT NOT NULL,
    requester_usn TEXT NOT NULL,
    requester_email TEXT NOT NULL,
    quantity_requested INTEGER NOT NULL DEFAULT 1,
    preferred_serial TEXT DEFAULT '',
    needed_from TEXT NOT NULL,
    expected_return_date TEXT NOT NULL,
    project_purpose TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved_issued', 'rejected', 'cancelled')),
    reviewed_by INTEGER REFERENCES users(id),
    review_note TEXT DEFAULT '',
    issued_transaction_id INTEGER REFERENCES inventory_transactions(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alumni_design_challenges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    challenge_code TEXT UNIQUE NOT NULL,
    alumni_user_id INTEGER REFERENCES users(id),
    alumni_reg_no TEXT DEFAULT '',
    alumni_name TEXT NOT NULL,
    alumni_email TEXT NOT NULL,
    alumni_batch INTEGER,
    alumni_org TEXT NOT NULL,
    club_slug TEXT NOT NULL DEFAULT 'all' CHECK(club_slug IN ('saosc', 'lakshya', 'parallax', 'all')),
    skill_track TEXT NOT NULL,
    title TEXT NOT NULL,
    problem_brief TEXT NOT NULL,
    evaluation_criteria TEXT NOT NULL,
    deliverable_format TEXT NOT NULL,
    deadline TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'closed')),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS challenge_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    challenge_id INTEGER NOT NULL REFERENCES alumni_design_challenges(id) ON DELETE CASCADE,
    student_user_id INTEGER REFERENCES users(id),
    student_name TEXT NOT NULL,
    student_usn TEXT NOT NULL,
    student_email TEXT NOT NULL,
    solution_summary TEXT NOT NULL,
    artifact_url TEXT NOT NULL DEFAULT '',
    endorsement_status TEXT NOT NULL DEFAULT 'submitted' CHECK(endorsement_status IN ('submitted', 'reviewed', 'endorsed_standout')),
    alumni_feedback TEXT DEFAULT '',
    reviewed_by_user_id INTEGER REFERENCES users(id),
    reviewed_by_name TEXT DEFAULT '',
    reviewed_at TEXT DEFAULT '',
    portfolio_contribution_id INTEGER REFERENCES member_contributions(id),
    created_at TEXT NOT NULL,
    UNIQUE(challenge_id, student_usn)
);

CREATE TABLE IF NOT EXISTS alumni_playbooks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    playbook_code TEXT UNIQUE NOT NULL,
    alumni_user_id INTEGER REFERENCES users(id),
    alumni_reg_no TEXT DEFAULT '',
    alumni_name TEXT NOT NULL,
    alumni_email TEXT NOT NULL,
    alumni_batch INTEGER,
    alumni_org TEXT NOT NULL,
    club_slug TEXT NOT NULL DEFAULT 'all' CHECK(club_slug IN ('saosc', 'lakshya', 'parallax', 'all')),
    category TEXT NOT NULL CHECK(category IN (
        'Flight Test & Avionics',
        'Propulsion & Static Fire',
        'CAD, FEA & CFD',
        'XR & Simulation',
        'Careers & GATE/MS'
    )),
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    resource_url TEXT DEFAULT '',
    key_takeaways TEXT NOT NULL DEFAULT '',
    helpful_count INTEGER NOT NULL DEFAULT 0,
    helpful_usns_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_challenge_submissions_challenge ON challenge_submissions(challenge_id);
CREATE INDEX IF NOT EXISTS idx_design_challenges_club_status ON alumni_design_challenges(club_slug, status);
CREATE INDEX IF NOT EXISTS idx_alumni_playbooks_club_cat ON alumni_playbooks(club_slug, category);

CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);
"""


def _ensure_migrations(conn: sqlite3.Connection) -> None:
    """Apply safe, idempotent schema migrations for existing SQLite databases."""
    def _add_col(table: str, col: str, ddl: str) -> None:
        cols = {r["name"] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
        if col not in cols:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}")

    _add_col("users", "alumni_reg_no", "TEXT DEFAULT ''")
    _add_col("users", "alumni_city", "TEXT DEFAULT ''")
    _add_col("users", "alumni_former_clubs", "TEXT DEFAULT ''")
    _add_col("users", "alumni_domain", "TEXT DEFAULT ''")
    _add_col("users", "alumni_journey", "TEXT DEFAULT ''")
    _add_col("users", "alumni_advice", "TEXT DEFAULT ''")
    _add_col("users", "mentorship_topics", "TEXT DEFAULT ''")
    _add_col("users", "higher_studies", "TEXT DEFAULT ''")
    _add_col("users", "open_to_mentorship", "INTEGER NOT NULL DEFAULT 1")
    _add_col("inventory_items", "donor_name", "TEXT DEFAULT ''")
    _add_col("inventory_items", "donor_email", "TEXT DEFAULT ''")
    _add_col("inventory_items", "donor_reg_no", "TEXT DEFAULT ''")
    _add_col("inventory_items", "donor_batch", "INTEGER")
    _add_col("inventory_items", "donor_org", "TEXT DEFAULT ''")
    _add_col("inventory_items", "donor_linkedin", "TEXT DEFAULT ''")
    _add_col("inventory_items", "donor_contribution_id", "INTEGER")
    _add_col("inventory_items", "hod_receipt_code", "TEXT DEFAULT ''")
    _add_col("inventory_items", "donor_anonymous", "INTEGER NOT NULL DEFAULT 0")
    _add_col("component_requests", "allow_joint_pledge", "INTEGER NOT NULL DEFAULT 0")
    _add_col("component_requests", "estimated_cost_inr", "INTEGER NOT NULL DEFAULT 0")
    _add_col("component_requests", "target_contributors", "INTEGER NOT NULL DEFAULT 1")
    _add_col("component_requests", "is_alumni_initiated", "INTEGER NOT NULL DEFAULT 0")
    _add_col("component_requests", "item_condition", "TEXT NOT NULL DEFAULT 'Brand New'")
    _add_col("component_requests", "hod_assign_lab", "INTEGER NOT NULL DEFAULT 0")
    _add_col("component_contributions", "alumni_reg_no", "TEXT DEFAULT ''")
    _add_col("component_contributions", "pledge_type", "TEXT NOT NULL DEFAULT 'full_unit'")
    _add_col("component_contributions", "pledged_share_inr", "INTEGER NOT NULL DEFAULT 0")
    _add_col("component_contributions", "is_anonymous", "INTEGER NOT NULL DEFAULT 0")
    _add_col("component_contributions", "shipment_stage", "TEXT NOT NULL DEFAULT 'pledged'")
    _add_col("component_contributions", "shipment_updated_at", "TEXT DEFAULT ''")
    _add_col("component_contributions", "shipment_note", "TEXT DEFAULT ''")
    _add_col("component_contributions", "badge_title", "TEXT DEFAULT ''")
    _add_col("component_contributions", "badge_code", "TEXT DEFAULT ''")
    _add_col("component_contributions", "hod_personal_note", "TEXT DEFAULT ''")
    _add_col("component_contributions", "inducted_item_id", "INTEGER REFERENCES inventory_items(id)")
    _add_col("component_contributions", "inducted_asset_tag", "TEXT DEFAULT ''")
    _add_col("component_contributions", "hod_receipt_code", "TEXT DEFAULT ''")
    _add_col("component_contributions", "pledge_receipt_no", "TEXT DEFAULT ''")
    _add_col("component_contributions", "bill_file_url", "TEXT DEFAULT ''")
    _add_col("component_contributions", "bill_filename", "TEXT DEFAULT ''")
    _add_col("component_contributions", "co_contributors_json", "TEXT DEFAULT '[]'")
    _add_col("alumni_job_openings", "duration", "TEXT NOT NULL DEFAULT ''")
    _add_col("alumni_job_openings", "min_semester", "TEXT NOT NULL DEFAULT ''")
    _add_col("alumni_job_openings", "prerequisites", "TEXT NOT NULL DEFAULT ''")
    _add_col("alumni_job_openings", "require_resume", "INTEGER NOT NULL DEFAULT 1")
    _add_col("alumni_job_openings", "require_linkedin", "INTEGER NOT NULL DEFAULT 1")
    _add_col("alumni_job_openings", "require_idt", "INTEGER NOT NULL DEFAULT 0")
    _add_col("alumni_job_openings", "club_membership_required", "INTEGER NOT NULL DEFAULT 0")
    _add_col("job_interests", "resume_file_url", "TEXT DEFAULT ''")
    _add_col("job_interests", "resume_filename", "TEXT DEFAULT ''")
    _add_col("job_interests", "resume_url", "TEXT DEFAULT ''")
    _add_col("job_interests", "linkedin_url", "TEXT DEFAULT ''")
    _add_col("job_interests", "portfolio_url", "TEXT DEFAULT ''")
    _add_col("job_interests", "idt_project_ids_json", "TEXT DEFAULT '[]'")
    _add_col("job_interests", "idt_external_url", "TEXT DEFAULT ''")
    _add_col("job_interests", "prerequisites_confirmed", "INTEGER NOT NULL DEFAULT 1")

    # Backfill Alumni Registration IDs for any existing alumni users missing one
    rows = conn.execute(
        "SELECT id, batch_year FROM users WHERE global_role = 'alumni' AND COALESCE(alumni_reg_no, '') = '' ORDER BY id"
    ).fetchall()
    if rows:
        existing_cnt = conn.execute(
            "SELECT COUNT(*) AS cnt FROM users WHERE COALESCE(alumni_reg_no, '') != ''"
        ).fetchone()["cnt"]
        seq_alm = existing_cnt
        for r in rows:
            yr = r["batch_year"] or datetime.now().year
            seq_alm += 1
            while True:
                reg_no = f"AVT-ALM-{yr}-{seq_alm:03d}"
                if not conn.execute("SELECT 1 FROM users WHERE alumni_reg_no = ?", (reg_no,)).fetchone():
                    break
                seq_alm += 1
            conn.execute("UPDATE users SET alumni_reg_no = ? WHERE id = ?", (reg_no, r["id"]))

    # Backfill unique Shipment / Pledge Receipt Numbers (AVT-SHP-YYYY-XXXX) for existing contributions
    shp_rows = conn.execute(
        "SELECT id, created_at FROM component_contributions WHERE COALESCE(pledge_receipt_no, '') = '' ORDER BY id ASC"
    ).fetchall()
    if shp_rows:
        seq = conn.execute(
            "SELECT COUNT(*) AS cnt FROM component_contributions WHERE COALESCE(pledge_receipt_no, '') != ''"
        ).fetchone()["cnt"]
        for r in shp_rows:
            seq += 1
            yr = str(r["created_at"] or "")[:4]
            yr_num = int(yr) if yr.isdigit() else datetime.now().year
            while True:
                cand = f"AVT-SHP-{yr_num}-{seq:04d}"
                if not conn.execute("SELECT 1 FROM component_contributions WHERE pledge_receipt_no = ?", (cand,)).fetchone():
                    break
                seq += 1
            conn.execute("UPDATE component_contributions SET pledge_receipt_no = ? WHERE id = ?", (cand, r["id"]))

    # Enforce uniqueness on non-empty generated alumni registration & shipment receipt codes
    conn.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_alumni_reg_no_unique "
        "ON users(alumni_reg_no) WHERE COALESCE(alumni_reg_no, '') != ''"
    )
    conn.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_comp_contrib_receipt_no_unique "
        "ON component_contributions(pledge_receipt_no) WHERE COALESCE(pledge_receipt_no, '') != ''"
    )

    # R2 HoD name de-emphasis: idempotent cleanup of repetitive prose/stepper notes in existing DBs
    # Preserves formal signatures (users[id=1], member_contributions.verified_by, alumni_honors.awarded_by,
    # inventory_serial_units.unit_notes, component_contributions.courier_tracking & recognition_message).
    conn.execute(
        """
        UPDATE users
        SET alumni_journey = REPLACE(
            alumni_journey,
            'With faculty mentorship from Dr. Praveen Shenoy',
            'With faculty mentorship from the Head of Department'
        )
        WHERE alumni_journey LIKE '%Dr. Praveen Shenoy%'
        """
    )
    conn.execute(
        """
        UPDATE alumni_rd_collaborations
        SET faculty_response = REPLACE(faculty_response, 'Dr. Praveen Shenoy', 'the Head of Department (HOD)')
        WHERE faculty_response LIKE '%Dr. Praveen Shenoy%'
        """
    )
    conn.execute(
        """
        UPDATE alumni_rd_collaborations
        SET technical_scope = REPLACE(
            REPLACE(technical_scope, 'under Dr. Praveen Shenoy''s guidance', 'under the Head of Department''s guidance'),
            'Dr. Praveen Shenoy', 'the Head of Department'
        )
        WHERE technical_scope LIKE '%Dr. Praveen Shenoy%'
        """
    )
    conn.execute(
        """
        UPDATE alumni_qa_questions
        SET body = REPLACE(
            REPLACE(body, 'under Dr. Praveen Shenoy', 'under the Head of Department'),
            'Dr. Praveen Shenoy', 'the Head of Department'
        )
        WHERE body LIKE '%Dr. Praveen Shenoy%'
        """
    )
    conn.execute(
        """
        UPDATE alumni_qa_answers
        SET answer_body = REPLACE(
            REPLACE(answer_body, 'signed off by Dr. Praveen Shenoy', 'signed off by the Head of Department (HOD)'),
            'Dr. Praveen Shenoy', 'the Head of Department (HOD)'
        )
        WHERE answer_body LIKE '%Dr. Praveen Shenoy%'
        """
    )
    conn.execute(
        """
        UPDATE component_contributions
        SET notes = REPLACE(
            REPLACE(notes, 'addressed to Dr. Praveen Shenoy (HOD)', 'addressed to the Head of Department (HOD)'),
            'Dr. Praveen Shenoy may assign', 'The Head of Department (HOD) may assign'
        )
        WHERE notes LIKE '%Dr. Praveen Shenoy%'
        """
    )
    conn.execute(
        """
        UPDATE component_contributions
        SET shipment_note = REPLACE(
            REPLACE(
                REPLACE(
                    REPLACE(shipment_note, 'en route to Dr. Praveen Shenoy, HOD Office, SIT Valachil', 'en route to the HOD Office, SIT Valachil'),
                    'to Dr. Praveen Shenoy (HOD)', 'to the Head of Department (HOD)'
                ),
                'Authenticated by Dr. Praveen Shenoy and', 'Authenticated by the Head of Department (HOD) and'
            ),
            'Authenticated by Dr. Praveen Shenoy (', 'Authenticated by the Head of Department ('
        )
        WHERE shipment_note LIKE '%Dr. Praveen Shenoy%'
        """
    )


def init_db(db_path: str | Path | None = None, seed: bool = True) -> Path:
    """Initialize schema and seed initial Avartan data if database is empty."""
    path = Path(db_path) if db_path else DEFAULT_DB_PATH
    conn = get_connection(path)
    try:
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.executescript(SCHEMA_SQL)
        _ensure_migrations(conn)
        conn.commit()
        if seed:
            existing = conn.execute("SELECT COUNT(*) AS cnt FROM clubs").fetchone()["cnt"]
            if existing == 0:
                seed_data(conn)
                conn.commit()
            else:
                existing_comp = conn.execute("SELECT COUNT(*) AS cnt FROM component_requests").fetchone()["cnt"]
                if existing_comp == 0:
                    seed_component_requests(conn)
                    conn.commit()
                existing_idt = conn.execute("SELECT COUNT(*) AS cnt FROM idt_projects").fetchone()["cnt"]
                if existing_idt == 0:
                    seed_idt_projects(conn)
                    conn.commit()
                existing_br = conn.execute("SELECT COUNT(*) AS cnt FROM equipment_borrow_requests").fetchone()["cnt"]
                if existing_br == 0:
                    seed_borrow_requests(conn)
                    conn.commit()
                existing_qa = conn.execute("SELECT COUNT(*) AS cnt FROM alumni_qa_questions").fetchone()["cnt"]
                if existing_qa == 0:
                    seed_alumni_directory(conn)
                    conn.commit()
                existing_chl = conn.execute("SELECT COUNT(*) AS cnt FROM alumni_design_challenges").fetchone()["cnt"]
                existing_plb = conn.execute("SELECT COUNT(*) AS cnt FROM alumni_playbooks").fetchone()["cnt"]
                if existing_chl == 0 or existing_plb == 0:
                    seed_r3_pathways(conn)
                    conn.commit()
    finally:
        conn.close()
    return path


def seed_data(conn: sqlite3.Connection) -> None:
    """Populate realistic, domain-authentic data for SIT Aeronautical Engineering."""
    now = datetime.now()

    def ts(days_offset: int = 0) -> str:
        return (now + timedelta(days=days_offset)).strftime("%Y-%m-%d %H:%M:%S")

    def dstr(days_offset: int = 0) -> str:
        return (now + timedelta(days=days_offset)).strftime("%Y-%m-%d")

    # 1. Clubs (with About Us mission, What We Do pillars, Instagram/LinkedIn, and Vault Login flag)
    clubs = [
        (
            "saosc",
            "Srinivas Aero Open Source Community",
            "SAOSC",
            "saosc.avartan.in",
            "Open-Source Drones, RC Aircraft & Autonomous Avionics",
            "Campus-based open-source UAV & RC flight center training selected aeronautical students on ArduPilot, PX4, Betaflight, aerodynamic airframe fabrication, and inter-college drone competitions.",
            "Founded within the Department of Aeronautical Engineering at Srinivas Institute of Technology, Mangaluru, SAOSC trains selected student engineers to design, integrate, calibrate, and flight-test open-source drones and RC fixed-wing aircraft. Every sensor, actuator, and flight controller is maintained directly by designated student custodians, fostering laboratory accountability and flight-test discipline.",
            "Open-Source Flight Stacks (ArduPilot, PX4 & Betaflight)|Custom Fixed-Wing RC & Autonomous Multi-Rotor Fabrication|Hands-On Sensor Fusion, Telemetry & PID Tuning Workshops|Inter-College Autonomous UAV & SAE Aero Competition Teams|Student-Managed Serialized Sensor & Actuator Hardware Vault",
            2021,
            "Drones,RC Planes,ArduPilot/PX4,Sensors & Actuators,Workshops,Competitions",
            "Aero Block, Ground Floor — Lab 104",
            "#0D9488",
            "https://instagram.com/saosc_sit_aero",
            "https://linkedin.com/company/saosc-sit-mangaluru",
            1,
            1,
            "Selection drive open for 3rd & 5th Semester Aeronautical students (8 lab seats).",
        ),
        (
            "lakshya",
            "Srinivas Lakshya Innovation Centre",
            "Lakshya",
            "lakshya.avartan.in",
            "CubeSats, CanSats, 3D-Printed Sounding Rockets & Propulsion",
            "Student propulsion and space-systems innovation centre focused on CubeSat structures, CanSat telemetry, 3D-printed sounding rockets, and faculty-supervised solid & liquid propellant research.",
            "Srinivas Lakshya Innovation Centre is the department's experimental rocketry and small-satellite engineering centre. Guided by alumni working in the space sector, selected students collaborate across propulsion, 3D-printed composite airframes, telemetry avionics, and recovery systems under formal faculty safety protocols.",
            "1U CubeSat Structural Buses & Power/Comms Subsystems|CanSat Atmospheric Telemetry & Autogyro Recovery Payloads|Carbon-Fiber & CF-PETG 3D-Printed Sounding Rockets|Faculty-Supervised Solid & Liquid Propellant Static-Fire Testing|High-Rate Thrust Stand DAQ & Serialized Rocketry Hardware Vault",
            2020,
            "CubeSats,CanSats,3D-Printed Rockets,Solid Propellants,Liquid Propellants,Static Fire",
            "Propulsion & Aero Innovation Wing — Lab 202",
            "#EA580C",
            "https://instagram.com/lakshya_sit_aero",
            "https://linkedin.com/company/srinivas-lakshya-innovation-centre",
            1,
            1,
            "Accepting shortlisted applications for Avionics, Structures & Propulsion sub-teams.",
        ),
        (
            "parallax",
            "Aero Parallax",
            "Aero Parallax",
            "parallax.avartan.in",
            "AR & VR Technologies for Aeronautical Engineering",
            "Immersive spatial computing lab bringing augmented and virtual reality to aircraft maintenance, jet engine teardowns, cockpit familiarization, and aerodynamic flow visualization.",
            "Aero Parallax bridges classical aeronautical engineering with spatial computing. Students transform complex CAD assemblies, jet propulsion cutaways, and CFD airflow data into interactive VR/AR and WebXR experiences—helping fellow undergraduates inspect turbines, airfoils, and CubeSats at true scale.",
            "Interactive VR High-Bypass Turbofan & Compressor Disassembly|Augmented Reality Wind-Tunnel & Airfoil Flow Overlays|Virtual Cockpit Instrumentation & Pre-Flight Trainers|WebXR Browser-Accessible 3D Teaching Modules for Aero Courses|Cross-Club Digital Twins with SAOSC UAVs & Lakshya CubeSats",
            2023,
            "Virtual Reality,Augmented Reality,WebXR,3D Jet Engines,Cockpit Simulators,Digital Twins",
            "Aero Digital & XR Studio — Lab 305",
            "#7C3AED",
            "https://instagram.com/aeroparallax_sit",
            "https://linkedin.com/company/aero-parallax-sit",
            0,
            1,
            "Recruiting selected students interested in Unity XR, 3D CAD pipelines & WebXR.",
        ),
    ]
    conn.executemany(
        """
        INSERT INTO clubs (
            slug, name, short_name, subdomain, tagline, description, about_mission,
            what_we_do_points, founded_year, focus_areas, location, accent_color,
            instagram_url, linkedin_url, requires_vault_login, recruitment_open, recruitment_note
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        clubs,
    )

    # 2. Users (default preview password: "avartan2026" for seeded institutional accounts)
    # Faculty Coordinator & HOD: Dr. Praveen Shenoy (no other faculty names included)
    demo_pw = hash_password("avartan2026")
    users = [
        (
            "hod.aero@sitmng.ac.in", "FAC-AERO-01", "Dr. Praveen Shenoy", demo_pw, "hod", None,
            "Aeronautical Engineering", "Professor & Head of Department",
            "Professor & Head of Department · Department of Aeronautical Engineering, SIT Mangaluru",
            "Aerodynamics, UAV Systems, Space Propulsion Mentorship, Academic Leadership",
            "Professor and Head of the Department of Aeronautical Engineering at Srinivas Institute of Technology, Mangaluru—mentoring SAOSC, Srinivas Lakshya Innovation Centre, and Aero Parallax.",
            "", "https://linkedin.com/in/dr-praveen-shenoy-sit", "https://instagram.com/sit_aero_mangaluru", "", 1, ts(-180)
        ),
        (
            "karthik.saosc@sitmng.ac.in", "4SN23AE014", "Karthik Nayak", demo_pw, "student", 2027,
            "Aeronautical Engineering", "SAOSC Lab Lead & Inventory Custodian",
            "Autonomous UAV Systems Lead · ArduPilot, PX4 & Sensor Fusion",
            "ArduPilot, PX4, Pixhawk 6C, LiDAR Altitude Hold, SolidWorks, RC Flight Testing",
            "7th-Semester Aeronautical Engineering student leading SAOSC's autonomous quadcopter team, maintaining over 50 serialized laboratory sensors, and training undergraduate students in RC flight testing.",
            "", "https://linkedin.com/in/karthik-nayak-aero", "https://instagram.com/karthik.flies.rc", "https://github.com/karthik-saosc", 1, ts(-120)
        ),
        (
            "ananya.lakshya@sitmng.ac.in", "4SN23AE007", "Ananya Shetty", demo_pw, "student", 2027,
            "Aeronautical Engineering", "Lakshya Centre Lead & Propulsion Custodian",
            "Sounding Rocket & Propulsion Lead · Static-Fire DAQ & CanSat Telemetry",
            "OpenRocket, Solid KNSB Static Fire, HX711 Thrust DAQ, CF-PETG 3D Printing, LoRa Telemetry",
            "7th-Semester Aeronautical Engineering student leading the Lakshya-SR2 3D-printed sounding rocket program, static-fire load-cell instrumentation, and dual-deploy recovery.",
            "", "https://linkedin.com/in/ananya-shetty-propulsion", "https://instagram.com/ananya.rocketry", "https://github.com/ananya-lakshya", 1, ts(-120)
        ),
        (
            "rohan.parallax@sitmng.ac.in", "4SN24AE029", "Rohan Kulal", demo_pw, "student", 2028,
            "Aeronautical Engineering", "Aero Parallax XR Lead",
            "Aerospace AR/VR Developer · Unity XR, WebXR & 3D Jet Propulsion Models",
            "Unity XR, Meta Quest 3, Blender CAD Cleanup, WebGL, C#, CFD Streamline Visualization",
            "5th-Semester Aeronautical Engineering student developing interactive VR jet engine cutaways and cockpit training modules adopted by undergraduate propulsion courses.",
            "", "https://linkedin.com/in/rohan-kulal-xr", "https://instagram.com/rohan.parallax", "https://github.com/rohan-parallax", 1, ts(-100)
        ),
        (
            "nikhil.grad@sitmng.ac.in", "4SN22AE021", "Nikhil Hegde", demo_pw, "student", 2026,
            "Aeronautical Engineering", "Outgoing SAOSC Senior Custodian",
            "Fixed-Wing UAV Aerodynamics & Propulsion Bench Engineer",
            "XFLR5, Fixed-Wing RC Design, BLDC Thrust Testing, EdgeTX/ELRS, Composite Wings",
            "Final-year student who led SAOSC's inter-college fixed-wing airframe development and established serialized hardware logging for the laboratory.",
            "", "https://linkedin.com/in/nikhil-hegde-uav", "https://instagram.com/nikhil.aerobuilds", "https://github.com/nikhil-uav", 1, ts(-300)
        ),
        (
            "shreya.saosc@sitmng.ac.in", "4SN24AE032", "Shreya Poojary", demo_pw, "student", 2028,
            "Aeronautical Engineering", "SAOSC Avionics & Telemetry Member",
            "UAV Avionics Integration & Ground Control Telemetry Engineer",
            "MAVLink, Mission Planner, Pitot Airspeed Calibration, Soldering, PCB Harnessing",
            "5th-Semester SAOSC member specializing in reliable avionics wiring harnesses, Pitot airspeed sensor calibration, and student workshop instruction.",
            "", "https://linkedin.com/in/shreya-poojary-avionics", "https://instagram.com/shreya.aero.lab", "https://github.com/shreya-avionics", 1, ts(-85)
        ),
        (
            "aditya.lakshya@sitmng.ac.in", "4SN24AE004", "Aditya Kini", demo_pw, "student", 2028,
            "Aeronautical Engineering", "Lakshya CubeSat & Additive Manufacturing Member",
            "CubeSat Structures & Carbon-Fiber Additive Manufacturing Engineer",
            "ANSYS Structural, 1U CubeSat Bus, CF-PETG Slicing, BMP388 Telemetry, Embedded C++",
            "Srinivas Lakshya member designing 3D-printed sounding rocket fin cans and the 1U CubeSat structural rail chassis.",
            "", "https://linkedin.com/in/aditya-kini-cubesat", "https://instagram.com/aditya.cubesat", "https://github.com/aditya-lakshya", 1, ts(-80)
        ),
        (
            "meghana.student@sitmng.ac.in", "4SN24AE018", "Meghana Bhat", demo_pw, "student", 2028,
            "Aeronautical Engineering", "5th-Semester Aeronautical Engineering Student",
            "Aeronautical Engineering Undergraduate · Flight Dynamics & CAD",
            "MATLAB, SolidWorks, Arduino, RC Flight Simulator",
            "5th-Semester Aeronautical Engineering student applying to join SAOSC's avionics team.",
            "", "https://linkedin.com/in/meghana-bhat-aero", "", "", 1, ts(-60)
        ),
        (
            "deepak.alumni@aerospace.in", "4SN15AE011", "Deepak M. K.", demo_pw, "alumni", 2019,
            "Aeronautical Engineering", "Founder & Systems Engineer, Lakshya Space",
            "Aerospace Entrepreneur & Orbital Systems Mentor · SIT Batch of 2019",
            "CubeSat Mission Design, Rocketry Systems Engineering, Flight Readiness Reviews",
            "SIT Aeronautical Engineering alumnus who founded Lakshya Space and actively contributes technical lectures, Flight Readiness Reviews, and test instrumentation to student laboratories.",
            "", "https://linkedin.com/in/deepak-mk-lakshyaspace", "https://instagram.com/lakshyaspace.in", "", 1, ts(-200)
        ),
        (
            "sanjana.alumni@uavtech.in", "4SN17AE033", "Sanjana Pai", demo_pw, "alumni", 2021,
            "Aeronautical Engineering", "Lead GNC Engineer, AeroDynamics India",
            "Guidance, Navigation & Control (GNC) Lead · PX4 & EKF3 Specialist",
            "GNC, EKF3 Sensor Fusion, Autonomous UAVs, DGCA Compliance, ArduPilot",
            "Former SAOSC lead now heading UAV GNC engineering in industry; regularly conducts hands-on PID tuning workshops and supports student hardware initiatives.",
            "", "https://linkedin.com/in/sanjana-pai-gnc", "https://instagram.com/sanjana.uav", "", 1, ts(-190)
        ),
        (
            "varun.alumni@xrflight.io", "4SN18AE042", "Varun Acharya", demo_pw, "alumni", 2022,
            "Aeronautical Engineering", "XR Simulation Architect, SkySim Labs",
            "Aerospace XR Simulation Architect · Real-Time Cockpit Digital Twins",
            "Unreal Engine, Unity OpenXR, Flight Simulation, 3D Graphics Optimization",
            "SIT Aeronautical Engineering alumnus mentoring Aero Parallax students on 90 Hz VR aircraft maintenance simulations and contributing XR laboratory accessories.",
            "", "https://linkedin.com/in/varun-acharya-xr", "https://instagram.com/varun.xrflight", "", 1, ts(-150)
        ),
    ]
    conn.executemany(
        """
        INSERT INTO users (
            email, usn, full_name, password_hash, global_role, batch_year, department,
            company_or_title, recruiter_headline, skills, bio, avatar_url,
            linkedin_url, instagram_url, github_url, is_active, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        users,
    )

    uid = {row["email"]: row["id"] for row in conn.execute("SELECT id, email FROM users").fetchall()}

    # Assign permanent Avartan Alumni Registration Numbers to seeded alumni
    seeded_reg_nos = [
        ("AVT-ALM-2019-001", "deepak.alumni@aerospace.in"),
        ("AVT-ALM-2021-002", "sanjana.alumni@uavtech.in"),
        ("AVT-ALM-2022-003", "varun.alumni@xrflight.io"),
    ]
    conn.executemany("UPDATE users SET alumni_reg_no = ? WHERE email = ?", seeded_reg_nos)

    # 3. Curated Club Memberships (Dr. Praveen Shenoy is sole Faculty Coordinator across all 3 clubs)
    memberships = [
        (uid["hod.aero@sitmng.ac.in"], "saosc", "faculty_coordinator", "active", ts(-180)),
        (uid["hod.aero@sitmng.ac.in"], "lakshya", "faculty_coordinator", "active", ts(-180)),
        (uid["hod.aero@sitmng.ac.in"], "parallax", "faculty_coordinator", "active", ts(-180)),
        (uid["karthik.saosc@sitmng.ac.in"], "saosc", "club_lead", "active", ts(-120)),
        (uid["nikhil.grad@sitmng.ac.in"], "saosc", "custodian", "active", ts(-300)),
        (uid["shreya.saosc@sitmng.ac.in"], "saosc", "member", "active", ts(-85)),
        (uid["ananya.lakshya@sitmng.ac.in"], "lakshya", "club_lead", "active", ts(-120)),
        (uid["aditya.lakshya@sitmng.ac.in"], "lakshya", "member", "active", ts(-80)),
        (uid["rohan.parallax@sitmng.ac.in"], "parallax", "club_lead", "active", ts(-100)),
        (uid["shreya.saosc@sitmng.ac.in"], "parallax", "member", "active", ts(-45)),
        (uid["deepak.alumni@aerospace.in"], "lakshya", "alumni_mentor", "graduated", ts(-200)),
        (uid["sanjana.alumni@uavtech.in"], "saosc", "alumni_mentor", "graduated", ts(-190)),
        (uid["varun.alumni@xrflight.io"], "parallax", "alumni_mentor", "graduated", ts(-150)),
    ]
    conn.executemany(
        """
        INSERT INTO club_memberships (user_id, club_slug, club_role, status, joined_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        memberships,
    )

    # 4. Pending Selective Membership Applications
    applications = [
        ("saosc", "Meghana Bhat", "4SN24AE018", "meghana.student@sitmng.ac.in", "5th Sem", "Arduino, CAD Airfoils, Telemetry", "Completed 15 hours on RC flight simulator and built a foam glider wing; want to join SAOSC avionics team.", "pending", None, "", ts(-3)),
        ("lakshya", "Pranav Kamath", "4SN24AE024", "pranav.k@sitmng.ac.in", "5th Sem", "OpenRocket, SolidWorks, 3D Printing", "Simulated a two-stage CanSat carrier in OpenRocket and want to contribute to Lakshya 3D-printed airframes.", "pending", None, "", ts(-2)),
        ("parallax", "Divya Alva", "4SN25AE009", "divya.alva@sitmng.ac.in", "3rd Sem", "Blender, C#, Unity Basics", "Modeled a Pratt & Whitney turbofan fan stage in Blender and want to help build VR lab walkthroughs.", "pending", None, "", ts(-1)),
    ]
    conn.executemany(
        """
        INSERT INTO membership_applications (club_slug, applicant_name, usn, email, semester, skills, statement, status, reviewed_by, review_note, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        applications,
    )

    # 5. Complete Hardware Inventory (Sensors, Actuators, Flight Controllers, Test Gear, XR Rigs)
    items = [
        # SAOSC Sensors, Actuators & Avionics
        ("saosc", "SAOSC-FC-01", "Pixhawk 6C Flight Controller (PM02)", "Flight Controller", "Holybro", "PX6C-PM02-V3", "returnable", 4, 3, "units", "Rack A1 — Avionics Drawer", "Good", "STM32H743 480MHz, Triple-redundant IMU, Dual Barometer, ArduPilot/PX4 ready", "/static/images/gallery-sensors-kit.jpg", "https://docs.px4.io", 1, 0, ts(-5)),
        ("saosc", "SAOSC-IMU-04", "MPU-6050 6-DOF Gyro/Accelerometer", "Sensor", "TDK InvenSense", "GY-521-MPU6050", "returnable", 12, 10, "modules", "Bin B2 — Sensors Shelf", "Good", "I2C 3.3V-5V, +/-16g accelerometer, +/-2000 deg/s gyroscope, 16-bit ADC", "/static/images/gallery-sensors-kit.jpg", "", 1, 0, ts(-4)),
        ("saosc", "SAOSC-GPS-02", "Here3+ CAN GNSS GPS Module", "Sensor", "CubePilot", "HX4-06131-RTK", "returnable", 3, 2, "units", "Rack A2 — Navigation Case", "Good", "u-blox M8P RTK capable, DroneCAN interface, integrated compass & safety switch", "/static/images/gallery-sensors-kit.jpg", "", 0, 0, ts(-3)),
        ("saosc", "SAOSC-LID-01", "Benewake TFmini-S LiDAR Rangefinder", "Sensor", "Benewake", "TFMINI-S-UART", "returnable", 5, 4, "units", "Bin B4 — Optical Sensors", "Good", "0.1m to 12m range, 100Hz frame rate, UART/I2C precision altitude hold", "/static/images/gallery-sensors-kit.jpg", "", 1, 0, ts(-6)),
        ("saosc", "SAOSC-PIT-03", "MS4525DO Digital Pitot Airspeed Sensor", "Sensor", "TE Connectivity", "MS4525DO-DS5AI001", "returnable", 4, 4, "kits", "Bin B5 — Fixed-Wing Pitot Box", "Needs Calibration", "Differential pressure I2C airspeed sensor with CNC aluminum Pitot tube", "/static/images/gallery-sensors-kit.jpg", "", 1, 0, ts(-2)),
        ("saosc", "SAOSC-ACT-07", "EMAX 2212 935KV Brushless Motor + 30A ESC Set", "Actuator", "EMAX", "MT2212-935KV-30A", "returnable", 8, 6, "sets", "Rack C1 — Propulsion Bin", "Good", "Matched competition quadcopter BLDC motor + BLHeli 30A ESC actuator set", "/static/images/gallery-sensors-kit.jpg", "", 1, 0, ts(-7)),
        ("saosc", "SAOSC-SRV-11", "MG996R High-Torque Metal Gear Servo", "Actuator", "TowerPro", "MG996R-180MG", "returnable", 16, 14, "units", "Bin C3 — Control Surfaces", "Good", "10 kg-cm stall torque @ 6V, dual ball bearing RC aileron/elevator actuator", "/static/images/gallery-sensors-kit.jpg", "", 1, 0, ts(-1)),
        ("saosc", "SAOSC-TX-02", "RadioMaster TX16S ELRS Transmitter", "Radio & Telemetry", "RadioMaster", "TX16S-MKII-ELRS", "returnable", 3, 2, "units", "Cabinet D1 — Locked Radio Case", "Good", "EdgeTX open-source firmware, 16-channel Hall gimbal, 2.4GHz ExpressLRS", "/static/images/club-saosc.jpg", "", 0, 0, ts(-4)),
        # Lakshya Instrumentation, Actuators, Consumables & Controlled Stock
        ("lakshya", "LAK-DAQ-01", "Static-Fire 50kg Load Cell + HX711 DAQ Rig", "Sensor", "Zemic / SIT Custom", "L6E-50KG-DAQ", "returnable", 2, 1, "rigs", "Bay L1 — Static Test Cabinet", "Good", "1000 Hz thrust-curve force sensor with armored signal shielding & USB DAQ", "/static/images/club-lakshya.jpg", "", 0, 1, ts(-5)),
        ("lakshya", "LAK-ALT-03", "Dual-Deployment Rocket Flight Altimeter", "Sensor", "Altus Metrum", "TELEMETRUM-V3", "returnable", 4, 4, "units", "Drawer L2 — Rocket Avionics", "Good", "MS5607 barometric + 16G accelerometer apogee sensor with dual pyro outputs", "/static/images/club-lakshya.jpg", "", 0, 0, ts(-8)),
        ("lakshya", "LAK-ACT-04", "CanSat Autogyro Micro-Actuator & Servo Bay", "Actuator", "Savox", "SH-0255MG-BAY", "returnable", 4, 4, "units", "Drawer L2 — Payload Actuators", "Good", "High-speed titanium-gear deployment actuators for CanSat descent control", "/static/images/club-lakshya.jpg", "", 0, 0, ts(-5)),
        ("lakshya", "LAK-FIL-05", "Carbon-Fiber PETG 3D Print Filament (1kg)", "Consumable", "eSUN", "CF-PETG-175-BLK", "consumable", 10, 7, "spools", "Drybox L3 — Additive Lab", "Good", "1.75mm 20% chopped carbon-fiber PETG for sounding rocket nose cones & fins", "/static/images/club-lakshya.jpg", "", 0, 0, ts(-2)),
        ("lakshya", "LAK-PRG-02", "KNSB Propellant Lab Precursor Kit (Controlled)", "Controlled Propellant", "SIT Propulsion Lab", "KNSB-EDU-85G", "controlled", 6, 4, "batches", "Safety Vault L0 — Faculty Key", "Good", "Strictly logged static-fire educational propellant batch; Faculty sign-off mandatory", "/static/images/club-lakshya.jpg", "", 0, 1, ts(-9)),
        # Aero Parallax XR Gear
        ("parallax", "PAR-VR-01", "Meta Quest 3 VR Headset (512GB) — Rig A", "XR Headset", "Meta", "MQ3-512-SIT-A", "xr_rig", 1, 1, "unit", "XR Locker P1 — Charging Dock", "Good", "Mixed-reality passthrough, dual Touch Plus controllers, elite battery strap", "/static/images/club-parallax.jpg", "", 0, 0, ts(-1)),
        ("parallax", "PAR-VR-02", "Meta Quest 3 VR Headset (512GB) — Rig B", "XR Headset", "Meta", "MQ3-512-SIT-B", "xr_rig", 1, 1, "unit", "XR Locker P2 — Charging Dock", "Good", "Loaded with SIT Turbofan Disassembly & Cockpit Trainer APKs", "/static/images/club-parallax.jpg", "", 0, 0, ts(-1)),
        ("parallax", "PAR-WS-01", "RTX 4070 Aerospace XR Workstation", "GPU Workstation", "Custom SIT Studio", "SIT-XRWS-4070", "xr_rig", 1, 1, "station", "Lab 305 — Desk 01", "Good", "Unity 6, Unreal Engine 5, Blender, OpenXR fiber link tether", "/static/images/club-parallax.jpg", "", 0, 0, ts(-2)),
    ]
    conn.executemany(
        """
        INSERT INTO inventory_items (
            club_slug, asset_tag, name, category, manufacturer, model_number, item_type,
            total_qty, available_qty, unit, bin_location, condition_status, specs,
            image_url, datasheet_url, allow_non_member_borrow, requires_faculty_signoff, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        items,
    )

    item_rows = conn.execute("SELECT * FROM inventory_items").fetchall()
    item_id = {row["asset_tag"]: row["id"] for row in item_rows}

    # 5B. Individual Serial Number Registry for EVERY hardware unit in SAOSC, Lakshya & Parallax!
    serial_prefix_map = {
        "SAOSC-FC-01": ("SN-PX6C-25", ["4SN23AE014"]),
        "SAOSC-IMU-04": ("SN-MPU6-25", ["4SN24AE018", "4SN24AE018"]),
        "SAOSC-GPS-02": ("SN-HR3C-25", ["4SN22AE021"]),
        "SAOSC-LID-01": ("SN-TFMS-25", ["4SN24AE029"]),
        "SAOSC-PIT-03": ("SN-MS45-25", []),
        "SAOSC-ACT-07": ("SN-EMAX-25", ["4SN22AE021", "4SN22AE021"]),
        "SAOSC-SRV-11": ("SN-MG99-25", ["4SN23AE014", "4SN23AE014"]),
        "SAOSC-TX-02": ("SN-TX16-25", ["4SN23AE014"]),
        "LAK-DAQ-01": ("SN-LDAQ-25", ["4SN23AE007"]),
        "LAK-ALT-03": ("SN-LALT-25", []),
        "LAK-ACT-04": ("SN-LACT-25", []),
        "LAK-FIL-05": ("LOT-CFP-25", []),
        "LAK-PRG-02": ("LOT-KNS-25", []),
        "PAR-VR-01": ("SN-MQ3A-25", []),
        "PAR-VR-02": ("SN-MQ3B-25", []),
        "PAR-WS-01": ("SN-XRWS-25", []),
    }
    serial_records = []
    for row in item_rows:
        tag = row["asset_tag"]
        prefix, issued_usns = serial_prefix_map.get(tag, (f"SN-{tag}", []))
        total = row["total_qty"]
        avail = row["available_qty"]
        used_count = total - avail
        is_cons = row["item_type"] in ("consumable", "controlled")
        for idx in range(1, total + 1):
            sn = f"{prefix}-{idx:03d}"
            if idx <= used_count:
                u_status = "Consumed" if is_cons else "Issued"
                holder = issued_usns[idx - 1] if (idx - 1) < len(issued_usns) else ("4SN23AE007" if is_cons else "")
            elif row["condition_status"] == "Needs Calibration" and idx == 1:
                u_status = "Needs Calibration"
                holder = ""
            else:
                u_status = "Available"
                holder = ""
            serial_records.append((
                row["id"],
                sn,
                u_status,
                holder,
                "2025-08-14",
                "2026-10-01" if row["category"] in ("Sensor", "Flight Controller") else "2026-09-15",
                "Verified at lab shelf audit" if u_status == "Available" else ("Logged against mission batch" if u_status == "Consumed" else "Active custody log"),
            ))
    conn.executemany(
        """
        INSERT INTO inventory_serial_units (item_id, serial_number, unit_status, assigned_to_usn, purchase_date, calibration_date, unit_notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        serial_records,
    )

    # 6. Inventory Issue/Return Transactions
    transactions = [
        (item_id["SAOSC-FC-01"], "saosc", "issue", "SN-PX6C-25-001", "Karthik Nayak", "4SN23AE014", "karthik.saosc@sitmng.ac.in", 1, 1, "Garuda-X4 Autonomous Waypoint Tuning", uid["nikhil.grad@sitmng.ac.in"], ts(-3), dstr(4), "issued", None, None, None, "Issued with GPS mast & power module."),
        (item_id["SAOSC-IMU-04"], "saosc", "issue", "SN-MPU6-25-001, SN-MPU6-25-002", "Meghana Bhat", "4SN24AE018", "meghana.student@sitmng.ac.in", 0, 2, "5th Sem Aircraft Stability Mini-Project", uid["karthik.saosc@sitmng.ac.in"], ts(-14), dstr(-5), "issued", None, None, None, "Approved departmental project equipment loan."),
        (item_id["SAOSC-GPS-02"], "saosc", "issue", "SN-HR3C-25-001", "Nikhil Hegde", "4SN22AE021", "nikhil.grad@sitmng.ac.in", 1, 1, "SAE Aero Autonomous Drop Calibration", uid["karthik.saosc@sitmng.ac.in"], ts(-2), dstr(5), "issued", None, None, None, "Verified CAN connector intact."),
        (item_id["SAOSC-LID-01"], "saosc", "issue", "SN-TFMS-25-002", "Karthik Nayak", "4SN23AE014", "karthik.saosc@sitmng.ac.in", 1, 1, "Indoor Hover Altitude Hold Bench Test", uid["nikhil.grad@sitmng.ac.in"], ts(-18), dstr(-12), "returned", ts(-13), uid["nikhil.grad@sitmng.ac.in"], "Good", "Returned clean, optical lens inspected."),
        (item_id["SAOSC-LID-01"], "saosc", "issue", "SN-TFMS-25-001", "Rohan Kulal", "4SN24AE029", "rohan.parallax@sitmng.ac.in", 0, 1, "AR Obstacle Mapping Cross-Club Demo", uid["karthik.saosc@sitmng.ac.in"], ts(-1), dstr(6), "issued", None, None, None, "Cross-club demo with Aero Parallax."),
        (item_id["SAOSC-ACT-07"], "saosc", "issue", "SN-EMAX-25-001, SN-EMAX-25-002", "Nikhil Hegde", "4SN22AE021", "nikhil.grad@sitmng.ac.in", 1, 2, "Thrust Bench Characterization for Inter-College Race", uid["karthik.saosc@sitmng.ac.in"], ts(-4), dstr(3), "issued", None, None, None, "All 8 bullet connectors checked."),
        (item_id["SAOSC-SRV-11"], "saosc", "issue", "SN-MG99-25-001, SN-MG99-25-002", "Karthik Nayak", "4SN23AE014", "karthik.saosc@sitmng.ac.in", 1, 2, "Zephyr-FW Aileron Hinge Upgrade", uid["nikhil.grad@sitmng.ac.in"], ts(-2), dstr(5), "issued", None, None, None, "Horns and screws included."),
        (item_id["SAOSC-TX-02"], "saosc", "issue", "SN-TX16-25-001", "Karthik Nayak", "4SN23AE014", "karthik.saosc@sitmng.ac.in", 1, 1, "Weekend Field Flight Training — SIT Ground", uid["nikhil.grad@sitmng.ac.in"], ts(-1), dstr(2), "issued", None, None, None, "Battery charged to 8.2V."),
        (item_id["LAK-DAQ-01"], "lakshya", "issue", "SN-LDAQ-25-001", "Ananya Shetty", "4SN23AE007", "ananya.lakshya@sitmng.ac.in", 1, 1, "Lakshya-SR2 Static Thrust Stand Calibration", uid["hod.aero@sitmng.ac.in"], ts(-2), dstr(5), "issued", None, None, None, "Faculty signed off calibration run."),
        (item_id["LAK-FIL-05"], "lakshya", "consume", "LOT-CFP-25-001..003", "Ananya Shetty", "4SN23AE007", "ananya.lakshya@sitmng.ac.in", 1, 3, "Printed Ogive Nose Cones & Fin Cans for SR2", uid["ananya.lakshya@sitmng.ac.in"], ts(-6), None, "consumed", ts(-6), uid["ananya.lakshya@sitmng.ac.in"], "Good", "3 spools logged against Mission LAK-SR2."),
        (item_id["LAK-PRG-02"], "lakshya", "consume", "LOT-KNS-25-001..002", "Ananya Shetty", "4SN23AE007", "ananya.lakshya@sitmng.ac.in", 1, 2, "Supervised Static-Fire Test #04 (Cleared by Faculty)", uid["hod.aero@sitmng.ac.in"], ts(-10), None, "consumed", ts(-10), uid["hod.aero@sitmng.ac.in"], "Good", "Supervised burn completed safely; thrust curve archived."),
    ]
    conn.executemany(
        """
        INSERT INTO inventory_transactions (
            item_id, club_slug, tx_type, serial_number, borrower_name, borrower_usn, borrower_email,
            is_club_member, quantity, purpose, issued_by, issued_at, due_date,
            status, returned_at, returned_to, return_condition, notes
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        transactions,
    )

    # 7. Workshops, Competitions, Flyers & Brochures (Requirement 3!)
    events_media = [
        (
            "saosc", "Competition", "Coastal Karnataka Autonomous Drone Challenge 2026",
            "GPS-Denied Payload Drop & Precision Autonomous Landing",
            dstr(-12), "NITK Surathkal / Coastal Engineering Circuit", "2nd Place · 18 Engineering Colleges", 18,
            "SAOSC's Garuda-X4 autonomous quadcopter flew a fully autonomous ArduPilot + TFmini-S LiDAR mission, securing 2nd place overall among 18 competing teams from Karnataka.",
            "Autonomous takeoff, waypoint sweep & precision payload release|Real-time MAVLink telemetry monitoring|Zero manual overrides during final heat|Team: Karthik Nayak, Nikhil Hegde, Shreya Poojary",
            "/static/images/flyer-saosc-drone.jpg", "", uid["karthik.saosc@sitmng.ac.in"], ts(-10)
        ),
        (
            "saosc", "Workshop", "3-Day Hands-On RC Fixed-Wing & ArduPilot Technical Workshop",
            "Official Workshop Flyer & Participant Brochure",
            dstr(-28), "SAOSC Lab 104 & SIT Flight Ground, Valachil", "24 Students Certified · 4 Airframes Flown", 24,
            "Intensive 3-day departmental workshop covering airfoil hot-wire wing fabrication, servo control linkages, centre-of-gravity balancing, dual-control RC flight instruction, and Mission Planner configuration.",
            "Day 1: Airfoil aerodynamics & hot-wire wing fabrication|Day 2: BLDC motor, ESC, servo & Pixhawk wiring|Day 3: Range checks & supervised maiden flights at SIT ground|Open to SIT Aeronautical Engineering students",
            "/static/images/gallery-workshop-flight.jpg", "", uid["nikhil.grad@sitmng.ac.in"], ts(-26)
        ),
        (
            "saosc", "Brochure", "SAOSC 2026 Laboratory Capabilities & Induction Brochure",
            "Open-Source Flight Systems · Sensor Vault · Inter-College Competition Teams",
            dstr(-5), "Department of Aeronautical Engineering, SIT", "Official Club Brochure 2026", 45,
            "Comprehensive overview of SAOSC's campus drone laboratory, open-source ArduPilot/PX4 training tracks, inter-college SAE Aero roadmap, and selective recruitment criteria.",
            "Structured 3-stage pilot & avionics certification track|55+ serialized sensors, actuators & flight controllers|Dedicated alumni workshop mentorship calendar|Verified contributor portfolios for recruiters",
            "/static/images/club-saosc.jpg", "", uid["karthik.saosc@sitmng.ac.in"], ts(-5)
        ),
        (
            "lakshya", "Workshop", "Sounding Rocketry, OpenRocket & Static-Fire Instrumentation Symposium",
            "Official Event Flyer & Technical Brochure",
            dstr(-20), "Propulsion Wing Lab 202 & SIT Test Pad", "32 Participants · 142 N Live Static Fire", 32,
            "Technical symposium and hands-on build session demonstrating CF-PETG 3D-printed fin cans, OpenRocket stability margins, and live load-cell thrust curve acquisition.",
            "OpenRocket CP/CG stability & apogee simulation lab|Carbon-fiber PETG additive airframe print parameters|Faculty-supervised static-fire safety checklist & DAQ capture|Alumni mentorship review with Lakshya Space engineers",
            "/static/images/flyer-lakshya-rocket.jpg", "", uid["ananya.lakshya@sitmng.ac.in"], ts(-18)
        ),
        (
            "lakshya", "Competition", "National Inter-College CanSat Telemetry & Recovery Challenge",
            "SIT-CanSat Mark III — Autogyro Descent & 433MHz LoRa Ground Station",
            dstr(-40), "National Student Aerospace Challenge", "Top 5 Finalist · 98.6% Telemetry Lock", 12,
            "Srinivas Lakshya Innovation Centre designed and dropped SIT-CanSat Mark III featuring dual-stage parachute/autogyro deceleration and live pressure-altitude ground telemetry.",
            "1.8 km verified LoRa packet reception|Custom 3D-printed shock-resistant avionics frame|Zero structural damage on touchdown|Led by Ananya Shetty & Aditya Kini",
            "/static/images/club-lakshya.jpg", "", uid["ananya.lakshya@sitmng.ac.in"], ts(-38)
        ),
        (
            "parallax", "Workshop", "AR/VR Jet Propulsion & WebXR Aerospace Design Workshop",
            "Official Workshop Flyer & Brochure",
            dstr(-15), "Aero Digital & XR Studio — Lab 305", "60+ Students Experienced VR Turbofan", 62,
            "Hands-on Unity XR and WebGL workshop where students converted CAD turbofan engine assemblies and NACA airfoil streamlines into interactive Meta Quest 3 and browser demonstrations.",
            "CAD-to-GLB mesh optimization for 90Hz VR comfort|Interactive turbofan compressor & combustor cutaway|Live NACA 2412 airflow visualization in browser|Joint 1U CubeSat Digital Twin built with Lakshya",
            "/static/images/club-parallax.jpg", "", uid["rohan.parallax@sitmng.ac.in"], ts(-14)
        ),
    ]
    conn.executemany(
        """
        INSERT INTO club_events_media (
            club_slug, event_type, title, subtitle, event_date, venue, achievement_badge,
            participants_count, summary, highlights, flyer_image_url, brochure_file_url, created_by, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        events_media,
    )

    # 8. Verified Member Contributions (Recruiter Portfolio Ecosystem — Requirement 4!)
    contributions_data = [
        (uid["karthik.saosc@sitmng.ac.in"], "saosc", "Competition Award", "Garuda-X4 Autonomous Drone — 2nd Place (Coastal Karnataka Challenge)", "Team Captain & Flight-Stack Integrator", "2nd Place · 18 Colleges", "Architected Pixhawk 6C + ArduPilot 4.5 + TFmini-S LiDAR GPS-denied autonomous indoor navigation and precision payload drop.", "Nov 2026", "Dr. Praveen Shenoy, HOD — Aeronautical Engg.", ts(-12)),
        (uid["karthik.saosc@sitmng.ac.in"], "saosc", "Hardware Stewardship", "Digitized SAOSC Serialized Sensor & Actuator Inventory", "Lead Lab Custodian", "55+ Assets Tracked", "Cataloged and serialized all flight controllers, IMUs, GPS modules, servos, and BLDC motors with QR shelf stickers and audit logs.", "Oct 2026", "Dr. Praveen Shenoy, HOD & Faculty Coordinator", ts(-30)),
        (uid["karthik.saosc@sitmng.ac.in"], "saosc", "Workshop Conducted", "Hands-On RC Trainer & Mission Planner Workshop", "Lead Instructor", "24 Students Trained", "Delivered practical sessions on PID loop tuning, failsafe configuration, and dual-control flight testing.", "Sep 2026", "Dr. Praveen Shenoy, Professor & Head of Department", ts(-45)),
        (uid["nikhil.grad@sitmng.ac.in"], "saosc", "Project Lead", "Zephyr-FW 1.4m Fixed-Wing Open-Source Trainer Airframe", "Aerodynamics & Structures Lead", "41 Successful Flights", "Designed cambered foam-composite wing geometry in XFLR5 and built modular servo/Pitot mount for inter-college pilot training.", "Aug 2026", "Dr. Praveen Shenoy, Professor & Head of Department", ts(-60)),
        (uid["shreya.saosc@sitmng.ac.in"], "saosc", "Project Lead", "Redundant Avionics Power Harness & Pitot Calibration Bench", "Avionics & Telemetry Engineer", "Zero In-Flight Power Faults", "Engineered vibration-damped Pixhawk power distribution and differential airspeed calibration protocol for fixed-wing UAVs.", "Nov 2026", "Dr. Praveen Shenoy, Professor & Head of Department", ts(-20)),
        (uid["ananya.lakshya@sitmng.ac.in"], "lakshya", "Research & Testing", "Lakshya-SR2 3D-Printed Sounding Rocket Static-Fire Campaign", "Mission Lead & DAQ Architect", "142 N Peak Thrust · 2.4s Burn", "Led 4 faculty-supervised static-fire trials with a 1000Hz HX711 50kg load-cell thrust stand and zero nozzle erosion.", "Nov 2026", "Dr. Praveen Shenoy, Professor & Head of Department", ts(-8)),
        (uid["ananya.lakshya@sitmng.ac.in"], "lakshya", "Competition Award", "SIT-CanSat Mark III — National Top 5 Finalist", "Telemetry & Recovery Lead", "98.6% LoRa Packet Lock @ 1.8km", "Integrated BMP388 + IMU flight telemetry and dual-stage autogyro deceleration assembly.", "Oct 2026", "Dr. Praveen Shenoy, Professor & Head of Department", ts(-38)),
        (uid["aditya.lakshya@sitmng.ac.in"], "lakshya", "Project Lead", "1U CubeSat Structural Bus & CF-PETG Rocket Fin Can Fabrication", "Structures & Additive Lead", "Mass < 1.15 kg · 3D-Printed", "Engineered modular aluminum/CF-PETG 1U satellite rails and printed aerodynamic ogive nose cones for Lakshya-SR2.", "Oct 2026", "Dr. Praveen Shenoy, Professor & Head of Department", ts(-25)),
        (uid["rohan.parallax@sitmng.ac.in"], "parallax", "Project Lead", "Interactive VR High-Bypass Turbofan Engine Disassembly", "Lead XR Developer (Unity / WebXR)", "60+ Students Trained in Lab", "Created a real-time 90Hz Meta Quest 3 and browser-accessible cutaway turbine module integrated into 5th-Semester Propulsion Laboratory.", "Dec 2026", "Dr. Praveen Shenoy, Professor & Head of Department", ts(-5)),
        (uid["rohan.parallax@sitmng.ac.in"], "parallax", "Workshop Conducted", "Aero Parallax WebXR & CAD Optimization Workshop", "Workshop Lead", "62 Attendees", "Trained aeronautical engineering students on optimizing SolidWorks/Blender aerospace meshes for real-time VR/AR visualization.", "Nov 2026", "Dr. Praveen Shenoy, Professor & Head of Department", ts(-15)),
        (uid["deepak.alumni@aerospace.in"], "lakshya", "Alumni Mentorship", "Pre-Launch Flight Readiness Review (FRR) — SIT-CanSat Mark II", "Alumni Technical Mentor", "Successful 650m Apogee Recovery", "Conducted a 3-hour technical design review identifying a parachute reefing anomaly prior to competition launch.", "Oct 2026", "Dr. Praveen Shenoy, Professor & Head of Department", ts(-45)),
        (uid["sanjana.alumni@uavtech.in"], "saosc", "Alumni Mentorship", "DGCA-Compliant Autonomous UAV Redundancy Tech Talk", "Alumni Guest Speaker", "54 Students Attended", "Shared industrial GNC redundancy practices adopted by 3 undergraduate drone capstone projects.", "Nov 2026", "Dr. Praveen Shenoy, Professor & Head of Department", ts(-30)),
    ]
    conn.executemany(
        """
        INSERT INTO member_contributions (user_id, club_slug, category, title, role_played, impact_metric, description, date_label, verified_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        contributions_data,
    )

    # 9. Club & Equipment Photo Showcase (Requirement 5!)
    gallery_photos = [
        ("saosc", "Club & Lab", "SAOSC Open-Source UAV Workbench (Lab 104)", "Autonomous carbon-fiber quadcopter with LiDAR turret and fixed-wing RC aircraft ready for pre-flight diagnostics.", "/static/images/club-saosc.jpg", dstr(-5), uid["karthik.saosc@sitmng.ac.in"], ts(-5)),
        ("saosc", "Sensors & Equipment", "Serialized Sensors, Actuators & Pixhawk Kit", "Complete layout of Pixhawk 6C, MPU-6050 IMUs, Benewake LiDAR, Pitot tube, BLDC motors, ESCs, and MG996R metal-gear servos.", "/static/images/gallery-sensors-kit.jpg", dstr(-4), uid["karthik.saosc@sitmng.ac.in"], ts(-4)),
        ("saosc", "Workshops & Competitions", "Hands-On RC Aircraft & Drone Training Session", "SAOSC senior members guiding undergraduate students on wing assembly, control linkages, and telemetry bench calibration.", "/static/images/gallery-workshop-flight.jpg", dstr(-18), uid["nikhil.grad@sitmng.ac.in"], ts(-18)),
        ("saosc", "Team & People", "Coastal Karnataka Autonomous Drone Challenge Poster", "Highlighting SAOSC's 2nd-place autonomous quadcopter team across 18 engineering colleges.", "/static/images/flyer-saosc-drone.jpg", dstr(-12), uid["karthik.saosc@sitmng.ac.in"], ts(-12)),
        ("lakshya", "Club & Lab", "Srinivas Lakshya Rocketry & 1U CubeSat Cleanroom Bench", "CF-PETG 3D-printed sounding rocket nose cone and fin assembly alongside anodized 1U CubeSat bus with Kapton thermal foil.", "/static/images/club-lakshya.jpg", dstr(-7), uid["ananya.lakshya@sitmng.ac.in"], ts(-7)),
        ("lakshya", "Workshops & Competitions", "Lakshya Sounding Rocketry Symposium Visual", "Technical symposium featuring static-fire load-cell DAQ demonstrations and CanSat telemetry drops.", "/static/images/flyer-lakshya-rocket.jpg", dstr(-16), uid["ananya.lakshya@sitmng.ac.in"], ts(-16)),
        ("lakshya", "Sensors & Equipment", "Avionics Telemetry & Instrumentation Hardware", "Barometric altimeters, thrust sensors, and servo deployment hardware tracked inside Lakshya's Vault.", "/static/images/gallery-sensors-kit.jpg", dstr(-9), uid["aditya.lakshya@sitmng.ac.in"], ts(-9)),
        ("parallax", "Club & Lab", "Aero Parallax Spatial Studio & Holographic Turbofan", "Meta Quest 3 XR hardware paired with interactive high-bypass jet engine cutaway and aerodynamic streamlines.", "/static/images/club-parallax.jpg", dstr(-3), uid["rohan.parallax@sitmng.ac.in"], ts(-3)),
        ("parallax", "Workshops & Competitions", "Aerospace Blueprint & Digital Twin Engineering Desk", "Converting classical airfoil geometry and orbital mechanics blueprints into immersive VR/WebXR courseware.", "/static/images/alumni-circle.jpg", dstr(-10), uid["rohan.parallax@sitmng.ac.in"], ts(-10)),
    ]
    conn.executemany(
        """
        INSERT INTO club_gallery_photos (club_slug, photo_category, title, caption, image_url, taken_date, uploaded_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        gallery_photos,
    )

    # 10. Lab Progress Posts
    posts = [
        ("saosc", "2nd Place at Coastal Karnataka Autonomous Drone Challenge", "Competition", "The SAOSC competition team flew Garuda-X4 through GPS-denied indoor payload delivery and precision landing using open-source ArduPilot and TFmini LiDAR.", "2nd Place · 18 Colleges", uid["karthik.saosc@sitmng.ac.in"], ts(-5)),
        ("lakshya", "Lakshya-SR2 3D-Printed Sounding Rocket Completes Static Fire #04", "Propulsion Test", "Achieved 142 N peak thrust over 2.4s burn duration with zero nozzle erosion on the carbon-fiber PETG fin can and phenolic liner assembly.", "142 N Peak Thrust", uid["ananya.lakshya@sitmng.ac.in"], ts(-8)),
        ("parallax", "Interactive VR Turbofan Cutaway Deployed for 5th-Semester Propulsion Lab", "XR Milestone", "Over 60 aeronautical students stepped inside an interactive high-bypass turbofan stage on Quest 3 to inspect compressor blades and combustion flow.", "60+ Students Trained", uid["rohan.parallax@sitmng.ac.in"], ts(-3)),
        ("saosc", "Hands-On RC Fixed-Wing Trainer Workshop Completed", "Workshop", "SAOSC senior custodians trained 24 undergraduate students on wing airfoil hot-wire fabrication, centre-of-gravity balancing, servo linkages, and dual-control flight testing.", "24 Students · 4 Airframes", uid["nikhil.grad@sitmng.ac.in"], ts(-16)),
        ("lakshya", "SIT-CanSat Mark III Telemetry Ground Station Validated at 1.8 km", "Avionics", "LoRa 433 MHz packet telemetry achieved 98.6% reception with live pressure, altitude, and gyroscope plotting during hill-drop trials.", "98.6% Packet Lock", uid["ananya.lakshya@sitmng.ac.in"], ts(-12)),
    ]
    conn.executemany(
        """
        INSERT INTO lab_progress_posts (club_slug, title, category, summary, metrics_badge, author_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        posts,
    )

    # 11. Alumni Non-Monetary Contributions
    contributions = [
        ("saosc", uid["sanjana.alumni@uavtech.in"], "Sanjana Pai", "sanjana.alumni@uavtech.in", 2021, "AeroDynamics India", "Hands-On Workshop", "Tuning ArduPilot PID Loops & EKF3 Sensor Fusion on Custom Quads", "Practical bench-to-field workshop covering flight log analysis in Mission Planner, notch filtering for vibration suppression, and safe autonomous waypoint transitions.", "Hybrid", dstr(12), "3 Hours", "Bring laptop with Mission Planner installed; open to SAOSC & interested Aero students.", 35, "approved", uid["hod.aero@sitmng.ac.in"], "Approved by HOD; Lab 104 + SIT Flight Ground reserved.", "", 1, ts(-9)),
        ("lakshya", uid["deepak.alumni@aerospace.in"], "Deepak M. K.", "deepak.alumni@aerospace.in", 2019, "Lakshya Space", "Tech Talk / Guest Lecture", "From Student CanSats to Orbital CubeSat Systems Engineering", "Interactive technical lecture sharing mission budgeting, thermal/structural margins, and real startup lessons from SIT's own aerospace alumni.", "On-Campus at SIT", dstr(18), "2 Hours", "Open to all Aeronautical Engineering students and Lakshya members.", 80, "approved", uid["hod.aero@sitmng.ac.in"], "Scheduled in Seminar Hall 2.", "", 1, ts(-7)),
        ("parallax", uid["varun.alumni@xrflight.io"], "Varun Acharya", "varun.alumni@xrflight.io", 2022, "SkySim Labs", "Project Design Review", "Critique & Optimization of SIT VR Jet Engine & Cockpit Modules", "Live design review walking through draw-call budgeting, comfortable 90Hz VR frame pacing, and tactile cockpit interactions for aeronautical trainees.", "Live Online", dstr(22), "2 Hours", "Aero Parallax selected members with Unity scenes ready.", 20, "pending", None, "", "", 1, ts(-2)),
        ("lakshya", uid["deepak.alumni@aerospace.in"], "Deepak M. K.", "deepak.alumni@aerospace.in", 2019, "Lakshya Space", "Competition Mock Jury", "Pre-Launch Readiness Review for SIT-CanSat Mark II", "Conducted a rigorous 3-hour Flight Readiness Review (FRR), identifying a parachute reefing anomaly prior to inter-college launch.", "On-Campus at SIT", dstr(-45), "3 Hours", "Lakshya CanSat sub-team", 25, "completed", uid["hod.aero@sitmng.ac.in"], "Distinguished alumni mentorship session.", "Guided the team to reliable dual-stage parachute recovery at 650m apogee.", 1, ts(-60)),
        ("saosc", uid["sanjana.alumni@uavtech.in"], "Sanjana Pai", "sanjana.alumni@uavtech.in", 2021, "AeroDynamics India", "Tech Talk / Guest Lecture", "Transitioning from RC Hobby Drones to DGCA-Compliant Autonomous UAVs", "Covered real-world avionics redundancy, fail-safe geofencing, and career pathways in Indian UAV engineering.", "Live Online", dstr(-30), "1.5 Hours", "Open to SIT Aeronautical students", 60, "completed", uid["hod.aero@sitmng.ac.in"], "Recorded for SAOSC wiki.", "54 students attended; 3 mini-projects adopted redundant power architecture.", 1, ts(-40)),
    ]
    conn.executemany(
        """
        INSERT INTO alumni_contributions (
            club_slug, alumni_user_id, alumni_name, alumni_email, alumni_batch, alumni_org,
            contribution_type, title, abstract, delivery_mode, proposed_date, duration_hours,
            prerequisites, max_seats, status, approved_by, review_note, impact_summary, non_monetary_confirmed, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        contributions,
    )

    first_approved = conn.execute("SELECT id FROM alumni_contributions WHERE status = 'approved' ORDER BY id LIMIT 1").fetchone()
    if first_approved:
        conn.executemany(
            "INSERT INTO workshop_registrations (contribution_id, student_name, usn, email, registered_at) VALUES (?, ?, ?, ?, ?)",
            [
                (first_approved["id"], "Karthik Nayak", "4SN23AE014", "karthik.saosc@sitmng.ac.in", ts(-4)),
                (first_approved["id"], "Meghana Bhat", "4SN24AE018", "meghana.student@sitmng.ac.in", ts(-2)),
            ],
        )

    # 12. Expertise Needs
    needs = [
        ("saosc", "ArduPlane Fixed-Wing Autonomous Takeoff & Landing Review", "Project Design Review", "Looking for an alumnus with fixed-wing UAV experience for a 90-minute review of our airspeed calibration and launch parameters before the spring competition.", "Next Month", "open", "", uid["karthik.saosc@sitmng.ac.in"], ts(-5)),
        ("lakshya", "Solid Rocket Nozzle Throat Sizing & Thermal Liner Workshop", "Hands-On Workshop", "Seeking an alumnus in propulsion or thermal analysis to guide our 3D-printed sounding rocket team on graphite/phenolic nozzle throat calculations.", "Upcoming Semester", "open", "", uid["ananya.lakshya@sitmng.ac.in"], ts(-4)),
        ("parallax", "WebXR & Digital Twin Integration for Wind-Tunnel Airflow Data", "Tech Talk / Guest Lecture", "Seeking an alumnus working in CFD or XR visualization to demonstrate exporting ANSYS and OpenFOAM streamlines into browser-based AR/VR.", "Flexible (Online)", "open", "", uid["rohan.parallax@sitmng.ac.in"], ts(-2)),
        ("saosc", "LiPo Safety & Field Telemetry Best Practices", "Tech Talk / Guest Lecture", "Practical session for newly inducted SAOSC members covering battery safety, range checks, and failsafe testing.", "Completed", "matched", "Sanjana Pai (Batch 2021)", uid["karthik.saosc@sitmng.ac.in"], ts(-25)),
    ]
    conn.executemany(
        "INSERT INTO expertise_needs (club_slug, title, contribution_type, description, target_timeframe, status, matched_alumni_name, posted_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        needs,
    )

    # 13. SAOSC Fleet, Lakshya Missions/Safety/Print, Parallax Bookings/Assets
    fleet = [
        ("SAOSC-UAV-01", "Garuda-X4 Autonomous Quad", "Quadcopter (450mm Carbon)", "ArduPilot 4.5 (Pixhawk 6C)", "Flight Ready", 24, "Completed 14-min autonomous waypoint grid + LiDAR precision land.", "Coastal Karnataka Drone Challenge", ts(-2)),
        ("SAOSC-RC-02", "Zephyr-FW Foam Trainer", "Fixed-Wing Trainer (1.4m)", "ArduPlane / Dual-Control Trainer", "In Maintenance", 41, "Replacing right aileron MG996R servo horn after crosswind landing.", "Undergraduate Pilot Induction Batch", ts(-1)),
        ("SAOSC-FPV-03", "Vayu-5 Micro Racer", "5-inch Freestyle/Race Quad", "Betaflight 4.5 + ELRS 2.4GHz", "Flight Ready", 19, "PID tuned for low propwash; ready for inter-college gate timing.", "NITK / Regional Inter-College Race", ts(-4)),
    ]
    conn.executemany(
        "INSERT INTO saosc_fleet (callsign, aircraft_name, platform_type, flight_stack, status, battery_cycles, last_flight_note, competition_target, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        fleet,
    )

    missions = [
        ("LAK-SR2", "Lakshya-SR2 Sounding Rocket", "3D-Printed Sounding Rocket", "Solid KNSB Motor + Dual-Deploy Chute", "Static Fire Qualified", 78, "Target Apogee: 850 m", "Static Fire #04 logged 142 N peak thrust; preparing range safety dossier.", "Cleared for Assembly", ts(-4)),
        ("LAK-CS3", "SIT-CanSat Mark III", "CanSat Telemetry Payload", "BMP388 + IMU + 433MHz LoRa + Autogyro", "Field Drop Testing", 65, "1.8 km Live Telemetry", "Hill-drop verified 98.6% packet lock; tuning descent rate to 7.5 m/s.", "Cleared", ts(-3)),
        ("LAK-CUB1", "Lakshya-1U CubeSat Engineering Model", "1U CubeSat Bus", "3D-Printed Frame + Solar EPS + Cold-Gas Study", "CAD & Thermal Design", 42, "10x10x10 cm Mass < 1.2 kg", "Completed aluminum/PETG mock chassis fit-check and EPS power budget.", "Design Phase", ts(-6)),
    ]
    conn.executemany(
        "INSERT INTO lakshya_missions (code, mission_name, vehicle_type, propulsion_or_payload, stage, progress_pct, target_metric, latest_test_log, safety_status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        missions,
    )

    clearances = [
        ("LAK-SR2", "Static-Fire Test #05 — Nozzle Convergence Verification", "Solid KNSB Educational Batch (85g)", "Ananya Shetty", "4SN23AE007", "30m blast perimeter, remote electric ignition interlock, CO2 extinguisher staged, safety goggles & Nomex gloves verified.", "pending", None, "", ts(-1)),
        ("LAK-SR2", "Static-Fire Test #04 — Baseline Thrust Curve", "Solid KNSB Educational Batch (75g)", "Ananya Shetty", "4SN23AE007", "Faculty supervisor present on site, load cell zeroed, wind < 8 knots, remote trigger tested.", "approved", uid["hod.aero@sitmng.ac.in"], "Approved and supervised on SIT Test Pad.", ts(-11)),
    ]
    conn.executemany(
        "INSERT INTO lakshya_safety_clearances (mission_code, activity_title, propellant_class, submitted_by_name, submitted_by_usn, checklist_summary, status, approved_by, decision_note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        clearances,
    )

    print_jobs = [
        ("SR2 Ogive Nose Cone v4.2", "LAK-SR2", "CF-PETG", 185, "Ananya Shetty", "4SN23AE007", "Printing", ts(-1)),
        ("CanSat Autogyro Rotor Hub", "LAK-CS3", "PLA+", 62, "Aditya Kini", "4SN24AE004", "Queued", ts(0)),
        ("1U CubeSat Rail Bracket Set", "LAK-CUB1", "PETG", 110, "Aditya Kini", "4SN24AE004", "Completed", ts(-4)),
    ]
    conn.executemany(
        "INSERT INTO lakshya_print_jobs (part_name, mission_code, material, estimated_grams, requester_name, requester_usn, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        print_jobs,
    )

    bookings = [
        ("Meta Quest 3 VR Headset — Rig A", "PAR-VR-01", dstr(1), "10:00 - 12:00", "Rohan Kulal", "4SN24AE029", "Testing Turbofan Blade Disassembly Hand-Tracking", "Confirmed", ts(-1)),
        ("RTX 4070 Aerospace XR Workstation", "PAR-WS-01", dstr(1), "14:00 - 16:00", "Rohan Kulal", "4SN24AE029", "Baking Wind-Tunnel Streamline Shaders for WebXR", "Confirmed", ts(-1)),
    ]
    conn.executemany(
        "INSERT INTO parallax_xr_bookings (rig_name, asset_tag, booking_date, time_slot, student_name, usn, project_purpose, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        bookings,
    )

    xr_assets = [
        ("High-Bypass Turbofan Cutaway", "turbofan", "Propulsion Visualization", "WebXR + Unity", "Interactive cutaway showing fan intake, multi-stage axial compressor, combustor ring, and exhaust nozzle.", "5th Sem — Aircraft Propulsion", ts(-14)),
        ("NACA 2412 Cambered Airfoil & Lift Field", "airfoil", "Aerodynamics Lab", "Interactive Browser 3D", "Visualizes upper/lower surface camber, chord line, and laminar boundary flow streamlines across angle of attack.", "4th Sem — Aerodynamics I", ts(-10)),
        ("1U CubeSat Structural Bus & Deployables", "cubesat", "Space Systems VR", "WebXR + Lakshya Collab", "Joint Aero Parallax × Lakshya interactive 1U satellite structure with deployable solar arrays and comms antenna.", "7th Sem — Space Mechanics", ts(-5)),
    ]
    conn.executemany(
        "INSERT INTO parallax_assets (title, model_key, category, engine, summary, course_tag, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        xr_assets,
    )

    # 14. Exclusive Alumni Portal Seed Data: Career Openings, R&D Collaborations & Orbital Honours
    jobs = [
        (
            uid["sanjana.alumni@uavtech.in"], "Sanjana Pai", "sanjana.alumni@uavtech.in", 2021,
            "AeroDynamics India", "Junior Flight Controls & ArduPilot Integration Engineer",
            "Full-Time", "Bengaluru (Hybrid)", "saosc", "Final Year / 2026–2027 Freshers",
            "Full-Time Role (Immediate / Post-Graduation)", "7th–8th Sem / Recent Graduates",
            "1) Active hands-on flight-testing experience with Pixhawk / ArduPilot or PX4 in SAOSC or aero projects.\n2) Solid fundamentals in PID tuning, MAVLink telemetry, and sensor calibration.\n3) Minimum 6.5 CGPA with no active backlogs; attach updated Resume PDF & LinkedIn profile.",
            1, 1, 0, 1,
            "ArduPilot, PX4, Pixhawk, MAVLink, Flight Testing, Python",
            "careers@aerodynamics.in (Mention SIT Avartan Referral — Sanjana Pai)", dstr(28),
            "Seeking hands-on aeronautical graduates who have integrated Pixhawk flight controllers, tuned PID loops, and run outdoor UAV trials. Direct alumni referral to our GNC hiring panel.",
            "open", 1, ts(-4)
        ),
        (
            uid["deepak.alumni@aerospace.in"], "Deepak M. K.", "deepak.alumni@aerospace.in", 2019,
            "Lakshya Space", "Summer Propulsion & CubeSat Structures Intern",
            "Internship", "Bengaluru / Mangaluru Remote-Hybrid", "lakshya", "5th–7th Semester Aero Students",
            "8 Weeks · Summer / Winter Technical Internship", "5th–7th Semester B.E. Aero",
            "1) Completed CAD modeling in SolidWorks and basic structural/thermal simulation (ANSYS or OpenRocket).\n2) Demonstrated hardware fabrication, 3D printing, or DAQ instrumentation work in Srinivas Lakshya or IDT.\n3) Attach Resume PDF, LinkedIn profile, and link at least one IDT / laboratory prototype.",
            1, 1, 1, 1,
            "OpenRocket, SolidWorks, ANSYS, 3D Printing, LoRa Telemetry",
            "internships@lakshyaspace.in", dstr(21),
            "8-week intensive internship working alongside SIT alumni engineers on small-satellite deployables, composite airframes, and static-fire DAQ validation. Applicants are encouraged to share their Avartan Verified Portfolio and IDT work.",
            "open", 1, ts(-6)
        ),
        (
            uid["varun.alumni@xrflight.io"], "Varun Acharya", "varun.alumni@xrflight.io", 2022,
            "SkySim Labs", "Aerospace XR Visualization & Unity Developer (Referral)",
            "Direct Alumni Referral", "Hyderabad / Remote", "parallax", "Final Year & Pre-Final Year",
            "Full-Time / 6-Month Project Internship", "5th–8th Semester / Freshers",
            "1) Portfolio demonstrating at least one Unity XR, OpenXR, WebGL, or Blender aerospace 3D scene.\n2) Working knowledge of C# or JavaScript and CAD-to-mesh optimization.\n3) Attach Resume PDF, LinkedIn, and GitHub / IDT prototype link.",
            1, 1, 0, 0,
            "Unity XR, OpenXR, Blender CAD Cleanup, C#, WebGL",
            "varun.alumni@xrflight.io", dstr(35),
            "Our flight-simulation team is hiring aeronautical engineers passionate about interactive VR cockpit trainers and jet-engine digital twins. Share your Avartan Recruiter Portfolio link directly.",
            "open", 1, ts(-2)
        ),
    ]
    conn.executemany(
        """
        INSERT INTO alumni_job_openings (
            alumni_user_id, alumni_name, alumni_email, alumni_batch, company, title,
            role_type, location_mode, target_club, experience_level, duration, min_semester,
            prerequisites, require_resume, require_linkedin, require_idt, club_membership_required,
            skills_required, application_target, deadline, description, status, hod_verified, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        jobs,
    )

    first_job = conn.execute("SELECT id FROM alumni_job_openings ORDER BY id LIMIT 1").fetchone()
    if first_job:
        conn.execute(
            """
            INSERT INTO job_interests (
                job_id, student_name, usn, email, note,
                resume_file_url, resume_filename, resume_url, linkedin_url, portfolio_url,
                idt_project_ids_json, idt_external_url, prerequisites_confirmed, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (
                first_job["id"], "Karthik Nayak", "4SN23AE014", "karthik.saosc@sitmng.ac.in",
                "Sharing my HOD-verified Avartan portfolio featuring Garuda-X4 ArduPilot autonomy & LiDAR landing.",
                "/static/docs/sample-student-resume.pdf", "Karthik_Nayak_4SN23AE014_Resume.pdf", "",
                "https://linkedin.com/in/karthik-nayak-aero", "https://github.com/karthik-saosc",
                "[]", "https://sitmng.ac.in/idt/", ts(-1),
            ),
        )

    rd_collabs = [
        (
            uid["deepak.alumni@aerospace.in"], "Deepak M. K.", "deepak.alumni@aerospace.in", 2019,
            "Lakshya Space", "Joint R&D Prototype", "lakshya",
            "Modular 3D-Printed Carbon-Fiber Sounding Rocket Airframe & Telemetry Testbed",
            "Co-developing a reusable, low-cost sounding rocket fuselage and ground-station protocol jointly between SIT's Srinivas Lakshya Innovation Centre and Lakshya Space engineers (purely academic/technical R&D collaboration).",
            "Joint IEEE/AeSI student-industry technical paper + validated 1 km test flight dossier for SIT.",
            "Saturdays, 11:00 AM IST (Campus / Video)",
            "active_collab", "Approved as official Departmental R&D Collaboration with SIT Aeronautical Engineering. Lab 202 assigned.", uid["hod.aero@sitmng.ac.in"], ts(-14)
        ),
        (
            uid["sanjana.alumni@uavtech.in"], "Sanjana Pai", "sanjana.alumni@uavtech.in", 2021,
            "AeroDynamics India", "Industry Capstone / Problem Statement", "saosc",
            "GPS-Denied Coastal Wind-Shear Compensation for Autonomous Fixed-Wing UAVs",
            "Proposing a real-world final-year capstone problem statement with bi-weekly technical mentorship from AeroDynamics India GNC engineers utilizing SAOSC's Pitot airspeed & Pixhawk fleet.",
            "Open-source ArduPlane EKF3 benchmark dataset & 2 student capstone theses guided by alumni.",
            "Weekday evenings 6:00 PM IST (Online)",
            "discussion_scheduled", "Meeting scheduled with the Head of Department (HOD) to align with 7th-semester project batches.", uid["hod.aero@sitmng.ac.in"], ts(-5)
        ),
        (
            uid["varun.alumni@xrflight.io"], "Varun Acharya", "varun.alumni@xrflight.io", 2022,
            "SkySim Labs", "MoU / Curriculum Advisory", "parallax",
            "Academic Collaboration on Open-Access VR Aircraft Maintenance Modules for VTU Aero Labs",
            "Sharing open-source XR scene templates and co-authoring virtual aircraft teardown lab manuals with Aero Parallax students under the Head of Department's guidance.",
            "Published department WebXR lab pack accessible across SIT Aeronautical semesters.",
            "Flexible — next week",
            "pending_review", "", None, ts(-1)
        ),
    ]
    conn.executemany(
        """
        INSERT INTO alumni_rd_collaborations (
            alumni_user_id, alumni_name, alumni_email, alumni_batch, organization,
            collab_type, target_lab, title, technical_scope, expected_outcome,
            preferred_slot, status, faculty_response, reviewed_by, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        rd_collabs,
    )

    honors = [
        (
            "deepak.alumni@aerospace.in",
            "Deepak M. K.",
            "Kármán Laureate",
            "Conferred in recognition of distinguished academic, mentorship, and in-kind laboratory support to the Department of Aeronautical Engineering, Srinivas Institute of Technology — mentoring CanSat Flight Readiness Reviews, contributing propulsion test instrumentation, opening student internships, and advancing joint sounding-rocket research with Srinivas Lakshya Innovation Centre.",
            "Dr. Praveen Shenoy, Professor & Head of Department",
            dstr(-10)
        ),
    ]
    conn.executemany(
        "INSERT INTO alumni_honors (alumni_email, alumni_name, distinction_title, citation_note, awarded_by, awarded_at) VALUES (?, ?, ?, ?, ?, ?)",
        honors,
    )

    seed_component_requests(conn)
    seed_idt_projects(conn)
    seed_borrow_requests(conn)
    seed_alumni_directory(conn)
    seed_r3_pathways(conn)

    # Link Karthik Nayak's seeded IDT project (SIDE-2026-SIT-AE-005) to his seeded job application
    karthik_idt = conn.execute(
        "SELECT id FROM idt_projects WHERE discovery_code = 'SIDE-2026-SIT-AE-005'"
    ).fetchone()
    if karthik_idt:
        conn.execute(
            "UPDATE job_interests SET idt_project_ids_json = ? WHERE UPPER(usn) = '4SN23AE014'",
            (json.dumps([karthik_idt["id"]]),),
        )


def seed_component_requests(conn: sqlite3.Connection) -> None:
    """Seed realistic laboratory component requests and verified alumni hardware contributions."""
    now = datetime.now()

    def ts(days_offset: int = 0) -> str:
        return (now + timedelta(days=days_offset)).strftime("%Y-%m-%d %H:%M:%S")

    def dstr(days_offset: int = 0) -> str:
        return (now + timedelta(days=days_offset)).strftime("%Y-%m-%d")

    uid = {row["email"]: row["id"] for row in conn.execute("SELECT id, email FROM users").fetchall()}

    # Assign permanent Avartan Alumni Registration Numbers to seeded alumni
    seeded_reg_nos = [
        ("AVT-ALM-2019-001", "deepak.alumni@aerospace.in"),
        ("AVT-ALM-2021-002", "sanjana.alumni@uavtech.in"),
        ("AVT-ALM-2022-003", "varun.alumni@xrflight.io"),
    ]
    conn.executemany("UPDATE users SET alumni_reg_no = ? WHERE email = ?", seeded_reg_nos)

    requests = [
        (
            "AVT-COMP-001", "saosc", "Garuda-X5 Autonomous Precision-Landing UAV",
            "u-blox ZED-F9P Multi-Band RTK GNSS Receiver Module", "Sensor", "SparkFun / u-blox ZED-F9P-04B",
            "Dual-band L1/L2 RTK GNSS receiver with 1 cm horizontal accuracy, UART/I2C/SPI interfaces, 3.3V–5V regulated input, and SMA active antenna connector compatible with Pixhawk 6C / ArduPilot 4.5.",
            "https://www.u-blox.com/en/product/zed-f9p-module", 2, 0, 0, "units", "Essential", dstr(30),
            0, 0, 1,
            uid.get("karthik.saosc@sitmng.ac.in"), "Karthik Nayak", "4SN23AE014", "published", "open", ts(-4)
        ),
        (
            "AVT-COMP-002", "lakshya", "Lakshya-SR3 Sounding Rocket Dual-Deploy Avionics",
            "Bosch BMP390 Barometric Altimeter & BNO085 9-DOF IMU Kit", "Sensor", "Bosch BMP390 / Hillcrest BNO085",
            "High-precision barometric pressure sensor (±0.03 hPa relative accuracy, ~0.25 m resolution, 1.8V–3.6V I2C/SPI) paired with 9-DOF fused orientation IMU for redundant apogee detection and parachute deployment.",
            "https://www.bosch-sensortec.com/products/environmental-sensors/pressure-sensors/bmp390/", 3, 0, 0, "kits", "Essential", dstr(25),
            0, 0, 1,
            uid.get("ananya.lakshya@sitmng.ac.in"), "Ananya Shetty", "4SN23AE007", "published", "open", ts(-3)
        ),
        (
            "AVT-COMP-003", "parallax", "Tactile Virtual Jet Engine Maintenance Laboratory",
            "Ultraleap Leap Motion Controller 2 Hand-Tracking Sensor", "XR & Computing Hardware", "Ultraleap LMC-2 (USB-C)",
            "Optical infrared hand-tracking sensor with 160° × 160° field of view, 120 Hz tracking rate, USB-C interface, and OpenXR / Unity XR SDK compatibility for bare-hand turbine disassembly simulations.",
            "https://www.ultraleap.com/product/leap-motion-controller-2/", 2, 0, 0, "units", "High Priority", dstr(35),
            0, 0, 1,
            uid.get("rohan.parallax@sitmng.ac.in"), "Rohan Kulal", "4SN24AE029", "published", "open", ts(-2)
        ),
        (
            "AVT-COMP-004", "saosc", "Zephyr-FW Long-Range Fixed-Wing Telemetry Link",
            "Holybro SiK Telemetry Radio V3 (433 MHz, 500 mW Matched Pair)", "Telemetry & RF", "Holybro SiK-V3-433-500",
            "Matched air and ground MAVLink telemetry radio pair operating at 433 MHz, 500 mW transmit power, JST-GH Pixhawk 6C cable included, USB-C ground station module with SMA dipole antennas.",
            "https://docs.holybro.com/radio/sik-telemetry-radio", 2, 1, 0, "pairs", "High Priority", dstr(18),
            0, 0, 1,
            uid.get("shreya.saosc@sitmng.ac.in"), "Shreya Poojary", "4SN24AE032", "published", "pledged", ts(-6)
        ),
        (
            "AVT-COMP-005", "lakshya", "Lakshya-SR2 Static-Fire Thrust Characterization Stand",
            "Zemic 100 kg S-Type Alloy Steel Load Cell & Instrumentation Amplifier", "Propulsion & Test Instrumentation", "Zemic H3-C3-100kg-3B",
            "100 kg rated tension/compression S-type load cell with 2.0 mV/V sensitivity, shielded 4-wire cable, M12 mounting threads, paired with high-speed 24-bit amplifier for static-fire thrust-time logging.",
            "", 1, 1, 1, "rig", "Essential", dstr(-12),
            0, 0, 1,
            uid.get("ananya.lakshya@sitmng.ac.in"), "Ananya Shetty", "4SN23AE007", "published", "received", ts(-28)
        ),
        (
            "AVT-COMP-006", "parallax", "Aero Parallax Quest 3 Tethered CAD Visualization Bench",
            "5 m Active Optical USB-C Link Cable (5 Gbps OpenXR Studio Grade)", "XR & Computing Hardware", "Active Optical USB 3.2 Gen 1 (5m)",
            "Lightweight 5-meter fiber-optic USB-C data and power tether rated at 5 Gbps with right-angle headset connector for uninterrupted RTX 4070 PCVR turbine and airflow visualization.",
            "", 2, 2, 2, "units", "Standard", dstr(-8),
            0, 0, 1,
            uid.get("rohan.parallax@sitmng.ac.in"), "Rohan Kulal", "4SN24AE029", "published", "received", ts(-20)
        ),
        (
            "AVT-COMP-007", "saosc", "Department Avionics & PWM Signal Diagnostics Bench",
            "Tektronix TBS2104B 4-Channel 100 MHz Digital Storage Oscilloscope & Logic Probe Kit", "Propulsion & Test Instrumentation", "Tektronix TBS2104B-EDU",
            "4-channel 100 MHz bandwidth, 2 GS/s sampling rate, 5M point record length, 9-inch WVGA display with SPI/I2C/UART/CAN protocol decoding for UAV ESC, Pixhawk bus, and propulsion telemetry debugging.",
            "https://www.tek.com/en/products/oscilloscopes/tbs2000b", 1, 1, 0, "instrument", "Essential", dstr(45),
            1, 0, 2,
            uid.get("karthik.saosc@sitmng.ac.in"), "Karthik Nayak", "4SN23AE014", "published", "pledged", ts(-5)
        ),
        (
            "AVT-COMP-008", "lakshya", "Lakshya High-Rate Solid & Hybrid Motor Thrust Acquisition Rig",
            "NI USB-6343 High-Speed 500 kS/s Multi-Channel Propulsion DAQ System", "Propulsion & Test Instrumentation", "National Instruments USB-6343",
            "32 analog input channels (16-bit, 500 kS/s), 4 analog outputs, and 48 digital I/O lines for synchronized chamber pressure, thrust load-cell, and thermocouple static-fire recording.",
            "https://www.ni.com/en-in/shop/model/usb-6343.html", 1, 1, 1, "system", "Essential", dstr(-5),
            1, 0, 2,
            uid.get("ananya.lakshya@sitmng.ac.in"), "Ananya Shetty", "4SN23AE007", "published", "received", ts(-22)
        ),
    ]
    conn.executemany(
        """
        INSERT INTO component_requests (
            request_code, club_slug, project_name, component_name, category, manufacturer_model,
            specifications, reference_url, quantity_needed, quantity_pledged, quantity_received,
            unit, priority, needed_by, allow_joint_pledge, estimated_cost_inr, target_contributors,
            requested_by_user_id, requested_by_name, requested_by_usn,
            approval_status, status, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        requests,
    )

    # Voluntary Alumni Hardware Shipment (Alumnus proactively sends equipment of their choice directly to SIT)
    conn.execute(
        """
        INSERT INTO component_requests (
            request_code, club_slug, project_name, component_name, category, manufacturer_model,
            specifications, reference_url, quantity_needed, quantity_pledged, quantity_received,
            unit, priority, needed_by, allow_joint_pledge, estimated_cost_inr, target_contributors,
            is_alumni_initiated, item_condition, hod_assign_lab,
            requested_by_user_id, requested_by_name, requested_by_usn,
            approval_status, status, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?, ?, 'published', 'pledged', ?)
        """,
        (
            "AVT-GIFT-001", "saosc", "Voluntary Alumni Laboratory Contribution (HOD Lab Assignment)",
            "Saleae Logic Pro 16 — 16-Channel USB Logic Analyzer & Probe Kit",
            "Propulsion & Test Instrumentation", "Saleae Logic Pro 16 (USB 3.0)",
            "16-channel 500 MS/s digital & 50 MS/s analog mixed-signal logic analyzer with micro-grabber harnesses, shielded USB 3.0 cable, and carrying case for SPI/I2C/UART/CAN/MAVLink avionics debugging.",
            "https://www.saleae.com/", 1, 1, 0, "kit", "Standard", dstr(5),
            0, 0, 1, "Industry Surplus — Tested Working",
            uid.get("deepak.alumni@aerospace.in"), "Deepak M. K.", "4SN15AE011", ts(-2),
        ),
    )

    req_id = {row["request_code"]: row["id"] for row in conn.execute("SELECT id, request_code FROM component_requests").fetchall()}

    sample_bill = "/static/docs/sample-component-bill.pdf"
    co_varun_anon = json.dumps([
        {
            "user_id": uid.get("varun.alumni@xrflight.io"),
            "alumni_reg_no": "AVT-ALM-2022-003",
            "name": "Varun Acharya",
            "email": "varun.alumni@xrflight.io",
            "batch_year": 2022,
            "org": "XR Simulation Architect, SkySim Labs",
            "linkedin_url": "https://linkedin.com/in/varun-acharya-xr",
            "is_anonymous": True,
        }
    ])
    co_sanjana = json.dumps([
        {
            "user_id": uid.get("sanjana.alumni@uavtech.in"),
            "alumni_reg_no": "AVT-ALM-2021-002",
            "name": "Sanjana Pai",
            "email": "sanjana.alumni@uavtech.in",
            "batch_year": 2021,
            "org": "Lead GNC Engineer, AeroDynamics India",
            "linkedin_url": "https://linkedin.com/in/sanjana-pai-gnc",
            "is_anonymous": False,
        }
    ])

    comp_contribs = [
        (
            req_id["AVT-COMP-004"], uid.get("sanjana.alumni@uavtech.in"), "AVT-ALM-2021-002", "Sanjana Pai", "sanjana.alumni@uavtech.in", 2021,
            "Lead GNC Engineer, AeroDynamics India", "https://linkedin.com/in/sanjana-pai-gnc",
            "full_unit", 1, 0, 0,
            "Vendor Direct Delivery", "BlueDart AWB #409281742 — Addressed to Dr. Praveen Shenoy (HOD)", dstr(4),
            "Dispatched 1 matched 433 MHz telemetry pair with vendor invoice attached and addressed to the Head of Department (HOD).",
            "in_transit", "in_transit", ts(-1), "Parcel cleared Bengaluru Hub; en route to the HOD Office, SIT Valachil.",
            "", None, "", "", "", "", None, "", "", sample_bill, "Vendor-Bill-AVT-COMP-004.pdf", "[]", 1, ts(-2)
        ),
        (
            req_id["AVT-COMP-005"], uid.get("deepak.alumni@aerospace.in"), "AVT-ALM-2019-001", "Deepak M. K.", "deepak.alumni@aerospace.in", 2019,
            "Founder & Systems Engineer, Lakshya Space", "https://linkedin.com/in/deepak-mk-lakshyaspace",
            "full_unit", 1, 0, 0,
            "Direct Courier Shipment", "DTDC Express #D88421094 — Delivered to HOD Office (SIT Valachil)", dstr(-14),
            "Calibrated 100 kg S-type load cell with mounting rod ends contributed for Lakshya-SR2 static-fire tests.",
            "received", "inducted", ts(-13), "Authenticated by the Head of Department (HOD) and inducted into Lab 202.",
            dstr(-13), uid.get("hod.aero@sitmng.ac.in"),
            "Received in excellent condition at the Department of Aeronautical Engineering and inducted into Lab 202.",
            "Laboratory Pioneer", "AVT-HON-2026-001",
            "Deepak, your timely contribution of the calibrated 100 kg S-type load cell directly enabled our Lakshya-SR2 propulsion team to validate their thrust-time curves safely. The Department of Aeronautical Engineering deeply appreciates your enduring mentorship.",
            None, "LAK-ALM-001", "HOD-AUTH-2026-001", sample_bill, "Vendor-Bill-AVT-COMP-005.pdf", "[]", 1, ts(-18)
        ),
        (
            req_id["AVT-COMP-006"], uid.get("varun.alumni@xrflight.io"), "AVT-ALM-2022-003", "Varun Acharya", "varun.alumni@xrflight.io", 2022,
            "XR Simulation Architect, SkySim Labs", "https://linkedin.com/in/varun-acharya-xr",
            "full_unit", 2, 0, 0,
            "Vendor Direct Delivery", "Amazon Business Direct Delivery — Addressed to Dr. Praveen Shenoy (HOD)", dstr(-10),
            "Contributed 2 active optical link cables via HOD Office for Aero Parallax VR turbine benches.",
            "received", "inducted", ts(-9), "Authenticated by the Head of Department (HOD) and inducted into Aero Parallax Lab 305.",
            dstr(-9), uid.get("hod.aero@sitmng.ac.in"),
            "Verified and inducted into Aero Parallax Studio (Lab 305) by the Head of Department.",
            "Equipment Benefactor", "AVT-HON-2026-002",
            "Varun, thank you for equipping our Aero Parallax benches with studio-grade optical link cables. Students now inspect full turbofan CAD assemblies smoothly at full frame rate during lab hours.",
            None, "PAR-ALM-001", "HOD-AUTH-2026-002", sample_bill, "Vendor-Bill-AVT-COMP-006.pdf", "[]", 1, ts(-14)
        ),
        # AVT-COMP-007: Single-Source Joint Alumni Collaboration (Lead: Deepak M. K. + Co-Contributor: Varun Acharya [Anonymous])
        (
            req_id["AVT-COMP-007"], uid.get("deepak.alumni@aerospace.in"), "AVT-ALM-2019-001", "Deepak M. K.", "deepak.alumni@aerospace.in", 2019,
            "Founder & Systems Engineer, Lakshya Space", "https://linkedin.com/in/deepak-mk-lakshyaspace",
            "joint_share", 1, 0, 0,
            "Joint Alumni Collaboration (Single-Source Shipment)", "Tektronix Authorized Dispatch #TEK-SIT-2026-07 (Single-Source Shipment to HOD)", dstr(14),
            "Single-source joint alumni shipment coordinated by Deepak M. K. alongside co-contributing SIT alumnus. Purchase invoice attached.",
            "pledged", "procured", ts(-2), "Single-source vendor order placed with component bill attached; preparing dispatch to the Head of Department (HOD).",
            "", None, "", "", "", "", None, "", "", sample_bill, "Vendor-Bill-AVT-COMP-007.pdf", co_varun_anon, 1, ts(-4)
        ),
        # AVT-COMP-008: Fulfilled & HOD-Inducted Single-Source Joint Alumni Collaboration (Lead: Deepak M. K. + Co-Contributor: Sanjana Pai)
        (
            req_id["AVT-COMP-008"], uid.get("deepak.alumni@aerospace.in"), "AVT-ALM-2019-001", "Deepak M. K.", "deepak.alumni@aerospace.in", 2019,
            "Founder & Systems Engineer, Lakshya Space", "https://linkedin.com/in/deepak-mk-lakshyaspace",
            "joint_share", 1, 0, 0,
            "Joint Alumni Collaboration (Single-Source Shipment)", "NI India Direct Dispatch #NI-BLR-88412 (Single-Source Shipment to HOD)", dstr(-8),
            "Single-source joint alumni hardware shipment coordinated by Deepak M. K. and Sanjana Pai with official vendor bill attached.",
            "received", "inducted", ts(-7), "Delivered from single vendor source to the Head of Department (HOD) and inducted into Lab 202.",
            dstr(-7), uid.get("hod.aero@sitmng.ac.in"),
            "Joint Alumni Collaboration hardware authenticated and inducted into Lab 202 as LAK-ALM-002.",
            "Joint Collaboration Patron", "AVT-HON-2026-003",
            "Deepak & Sanjana, uniting to ship the NI USB-6343 DAQ from a single coordinated source brought industrial-grade 500 kS/s propulsion diagnostics into Lab 202 for our aeronautical engineering students.",
            None, "LAK-ALM-002", "HOD-AUTH-2026-003", sample_bill, "Vendor-Bill-AVT-COMP-008.pdf", co_sanjana, 1, ts(-19)
        ),
        (
            req_id["AVT-GIFT-001"], uid.get("deepak.alumni@aerospace.in"), "AVT-ALM-2019-001", "Deepak M. K.", "deepak.alumni@aerospace.in", 2019,
            "Founder & Systems Engineer, Lakshya Space", "https://linkedin.com/in/deepak-mk-lakshyaspace",
            "full_unit", 1, 0, 0,
            "Direct Courier Shipment", "DTDC Air Express #D91408821 — Addressed to Dr. Praveen Shenoy (HOD)", dstr(3),
            "Spare calibrated benchtop logic analyzer from our Bengaluru avionics testbay with original purchase invoice attached. The Head of Department (HOD) may assign it to the best-fit laboratory.",
            "in_transit", "in_transit", ts(-1), "Dispatched from Bengaluru R&D facility; en route to the HOD Office, SIT Valachil.",
            "", None, "", "", "", "", None, "", "", sample_bill, "Vendor-Bill-AVT-GIFT-001.pdf", "[]", 1, ts(-2)
        ),
    ]
    conn.executemany(
        """
        INSERT INTO component_contributions (
            request_id, alumni_user_id, alumni_reg_no, alumni_name, alumni_email, alumni_batch, alumni_org,
            alumni_linkedin, pledge_type, quantity_pledged, pledged_share_inr, is_anonymous,
            dispatch_method, courier_tracking, expected_delivery_date, notes,
            status, shipment_stage, shipment_updated_at, shipment_note,
            received_at, verified_by, recognition_message, badge_title, badge_code, hod_personal_note,
            inducted_item_id, inducted_asset_tag, hod_receipt_code, bill_file_url, bill_filename, co_contributors_json,
            in_kind_confirmed, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        comp_contribs,
    )

    # Assign unique sequential Shipment / Pledge Receipt Numbers (AVT-SHP-YYYY-XXXX) to all seeded pledges
    yr_now = datetime.now().year
    for idx, crow in enumerate(conn.execute("SELECT id FROM component_contributions ORDER BY id ASC").fetchall(), start=1):
        conn.execute(
            "UPDATE component_contributions SET pledge_receipt_no = ? WHERE id = ?",
            (f"AVT-SHP-{yr_now}-{idx:04d}", crow["id"]),
        )

    # Induct the 3 HOD-verified received alumni components directly into their club inventory vaults with full donor mapping
    seeded_inducts = [
        (
            "LAK-ALM-001", "lakshya", "Zemic 100 kg S-Type Alloy Steel Load Cell & Instrumentation Amplifier",
            "Test Instrumentation", "Zemic", "H3-C3-100kg-3B", 1, "rig",
            "Bay L1 — Alumni Contributed Instrumentation",
            "100 kg rated tension/compression S-type load cell with 2.0 mV/V sensitivity, shielded 4-wire cable, M12 mounting threads, paired with high-speed 24-bit amplifier.",
            "/static/images/club-lakshya.jpg",
            "Deepak M. K.", "deepak.alumni@aerospace.in", "AVT-ALM-2019-001", 2019,
            "Founder & Systems Engineer, Lakshya Space", "https://linkedin.com/in/deepak-mk-lakshyaspace",
            "HOD-AUTH-2026-001", 0, dstr(-13),
        ),
        (
            "PAR-ALM-001", "parallax", "5 m Active Optical USB-C Link Cable (5 Gbps OpenXR Studio Grade)",
            "XR Accessories", "Active Optical", "USB32-OPT-5M", 2, "units",
            "Lab 305 — Alumni Contributed XR Bench",
            "Lightweight 5-meter fiber-optic USB-C data and power tether rated at 5 Gbps with right-angle headset connector for RTX 4070 PCVR turbine visualization.",
            "/static/images/club-parallax.jpg",
            "Varun Acharya", "varun.alumni@xrflight.io", "AVT-ALM-2022-003", 2022,
            "XR Simulation Architect, SkySim Labs", "https://linkedin.com/in/varun-acharya-xr",
            "HOD-AUTH-2026-002", 0, dstr(-9),
        ),
        (
            "LAK-ALM-002", "lakshya", "NI USB-6343 High-Speed 500 kS/s Multi-Channel Propulsion DAQ System",
            "Test Instrumentation", "National Instruments", "NI-USB-6343", 1, "system",
            "Bay L2 — Joint Alumni Collaboration Instrumentation",
            "32 analog input channels (16-bit, 500 kS/s), 4 analog outputs, and 48 digital I/O lines for synchronized chamber pressure and thrust static-fire recording.",
            "/static/images/gallery-sensors-kit.jpg",
            "Joint Alumni Collaboration: Deepak M. K. & Sanjana Pai", "deepak.alumni@aerospace.in", "AVT-ALM-2019-001 · AVT-ALM-2021-002", 2019,
            "Lakshya Space & AeroDynamics India", "https://linkedin.com/in/deepak-mk-lakshyaspace",
            "HOD-AUTH-2026-003", 0, dstr(-7),
        ),
    ]
    for (
        tag, slug, name, cat, mfg, model, qty, unit, bin_loc, specs, img_url,
        d_name, d_email, d_reg, d_batch, d_org, d_li, auth_code, d_anon, rec_date
    ) in seeded_inducts:
        cc_rows = conn.execute(
            "SELECT id FROM component_contributions WHERE inducted_asset_tag = ?", (tag,)
        ).fetchall()
        cc_id = cc_rows[0]["id"] if cc_rows else None
        existing_inv = conn.execute("SELECT id FROM inventory_items WHERE asset_tag = ?", (tag,)).fetchone()
        if not existing_inv:
            cur = conn.execute(
                """
                INSERT INTO inventory_items (
                    club_slug, asset_tag, name, category, manufacturer, model_number, item_type,
                    total_qty, available_qty, unit, bin_location, condition_status, specs,
                    image_url, datasheet_url, allow_non_member_borrow, requires_faculty_signoff,
                    donor_name, donor_email, donor_reg_no, donor_batch, donor_org, donor_linkedin,
                    donor_contribution_id, hod_receipt_code, donor_anonymous, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, 'returnable', ?, ?, ?, ?, 'Good', ?, ?, '', 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    slug, tag, name, cat, mfg, model, qty, qty, unit, bin_loc, specs, img_url,
                    d_name, d_email, d_reg, d_batch, d_org, d_li, cc_id, auth_code, d_anon, ts(-7),
                ),
            )
            inv_id = cur.lastrowid
            for i in range(1, qty + 1):
                sn = f"SN-{tag.replace('-', '')}-{i:03d}"
                conn.execute(
                    """
                    INSERT INTO inventory_serial_units (item_id, serial_number, unit_status, assigned_to_usn, purchase_date, calibration_date, unit_notes)
                    VALUES (?, ?, 'Available', '', ?, ?, ?)
                    """,
                    (inv_id, sn, rec_date, rec_date, f"Contributed by {d_name} ({d_reg}) · Authenticated by Dr. Praveen Shenoy ({auth_code})"),
                )
            if cc_rows:
                conn.execute("UPDATE component_contributions SET inducted_item_id = ? WHERE inducted_asset_tag = ?", (inv_id, tag))


def seed_idt_projects(conn: sqlite3.Connection) -> None:
    """Seed Aeronautical Engineering student projects aligned with the SITMNG SIDE / IDT Framework."""
    now = datetime.now()

    def ts(days_offset: int = 0) -> str:
        return (now + timedelta(days=days_offset)).strftime("%Y-%m-%d %H:%M:%S")

    uid = {row["email"]: row["id"] for row in conn.execute("SELECT id, email FROM users").fetchall()}
    hod_id = uid.get("hod.aero@sitmng.ac.in")

    projects = [
        (
            "SIDE-2026-SIT-AE-001", "SIDESIT26AE006", None, "Devika Shetty", "4SN25AE006",
            "Sem 1 · AE Sec A", "Devika Shetty, Pratham Acharya, Chinmayi Rao",
            "Monsoon-Resilient Arecanut Orchard Thermal Stress & Blight Scouting Protocol",
            "Smallholder coastal plantations across Bantwal and Valachil lose 18–25% of annual arecanut yield to rapid post-monsoon fungal blight undetected from ground level across steep terrain. Field conversations with eight farmers and agronomists showed the gap for a low-altitude aerial scouting protocol using campus open-source quadcopters instead of unaffordable commercial survey contracts.",
            "Bantwal & Valachil Plantation Belt, Dakshina Kannada", 8,
            "SDG 2 · Zero Hunger, SDG 9 · Industry & Innovation, SDG 15 · Life on Land",
            "Step 1 · Problem Discovery", "saosc",
            "Field observation dossier and stakeholder validation report completed on SITMNG SIDE portal; transitioning to SAOSC multi-spectral sensor testbed in Semester 2.",
            "Field Explorer, Voice Listener, Verified Proof, SDG Champion",
            "https://sitmng.ac.in/idt/", "/static/images/club-saosc.jpg",
            "published", hod_id, ts(-19)
        ),
        (
            "SIDE-2026-SIT-AE-002", "SIDESIT25AE018", uid.get("meghana.student@sitmng.ac.in"), "Meghana Bhat", "4SN24AE018",
            "Sem 2 · AE Sec A", "Meghana Bhat, Vignesh Naik, Harshitha Alva",
            "Acoustic Stall Warning & Coastal Crosswind Gust Logger for Campus RC Trainers",
            "Student pilots flying trainer RC aircraft during afternoon coastal sea-breeze transitions frequently enter uncommanded low-altitude stalls because basic telemetry provides no real-time audible angle-of-attack margin at the flight line.",
            "SIT Aero Open Flight Field & Lab 104, Valachil", 7,
            "SDG 4 · Quality Education, SDG 9 · Industry & Innovation",
            "Step 2 · Working Prototype", "saosc",
            "Working Arduino Nano + differential Pitot micro-sensor bench prototype calibrated in Lab 104, issuing progressive audio stall cues at 85% critical angle of attack during ground-roll trials.",
            "Field Explorer, Impact Spotter, Voice Listener, Verified Proof",
            "https://sitmng.ac.in/idt/", "/static/images/gallery-sensors-kit.jpg",
            "published", hod_id, ts(-15)
        ),
        (
            "SIDE-2026-SIT-AE-003", "SIDESIT24AE008", uid.get("ananya.lakshya@sitmng.ac.in"), "Ananya Rao", "4SN23AE008",
            "Sem 6 · AE (Lakshya Track)", "Ananya Rao, Pranav Shetty, Aditi Kamath",
            "Biodegradable Bio-Composite Atmospheric Micro-Sonde Shell for Coastal Profiling",
            "Expendable weather radiosonde housings descending over coastal waters leave persistent non-degradable foam and plastic debris. Field discussions with six coastal weather observers and fishermen representatives identified the need for biodegradable descent enclosures with predictable aerodynamic drag.",
            "Panambur Coast & IMD Mangaluru Weather Station", 6,
            "SDG 13 · Climate Action, SDG 14 · Life Below Water, SDG 9 · Industry & Innovation",
            "Step 3 · IP & Research", "lakshya",
            "3D-printed bio-PLA and natural coir-fiber CanSat descent enclosure validated for impact resilience in Srinivas Lakshya Lab 202; technical manuscript prepared for Yukti Innovation Repository and provisional patent disclosure.",
            "Field Explorer, Impact Spotter, Verified Proof, SDG Champion",
            "https://sitmng.ac.in/idt/", "/static/images/club-lakshya.jpg",
            "published", hod_id, ts(-12)
        ),
        (
            "SIDE-2026-SIT-AE-004", "SIDESIT25AE029", uid.get("rohan.parallax@sitmng.ac.in"), "Rohan Kulal", "4SN24AE029",
            "Sem 4 · AE", "Rohan Kulal, Disha Bhandary, Siddharth Pai",
            "Mixed-Reality Pre-Flight Turbine & Landing-Gear Inspection Guide for Trainees",
            "Undergraduate aeronautical and aircraft maintenance trainees struggle to translate 2D structural diagrams into multi-stage compressor and landing-gear inspection sequences due to limited physical access to live turbine hardware.",
            "Regional AME Hangar Visits & SIT Aero XR Studio (Lab 305)", 8,
            "SDG 4 · Quality Education, SDG 8 · Decent Work & Growth, SDG 9 · Industry & Innovation",
            "Step 2 · Working Prototype", "parallax",
            "Interactive WebXR and Meta Quest 3 guided inspection prototype built inside Aero Parallax Studio highlighting blade-clearance checkpoints, torque sequences, and maintenance safety lockouts.",
            "Field Explorer, Voice Listener, Impact Spotter, Verified Proof",
            "https://sitmng.ac.in/idt/", "/static/images/club-parallax.jpg",
            "published", hod_id, ts(-10)
        ),
        (
            "SIDE-2026-SIT-AE-005", "SIDESIT24AE014", uid.get("karthik.saosc@sitmng.ac.in"), "Karthik Nayak", "4SN23AE014",
            "Sem 6 · AE (SAOSC Track)", "Karthik Nayak, Shreya Kulkarni, Nikhil Hegde",
            "Autonomous Monsoon Emergency Medical Micro-Glider for Western Ghats Cutoffs",
            "Peak monsoon landslides in Dakshina Kannada routinely isolate hill hamlets from urgent diagnostic samples and lightweight medical kits for 12–48 hours. Interviews with eight primary health centre staff and disaster volunteers defined payload, rainproofing, and two-person field launch constraints.",
            "Netravati Basin & Sullia Rural Health Outposts", 8,
            "SDG 3 · Good Health & Well-Being, SDG 11 · Sustainable Cities, SDG 13 · Climate Action",
            "Step 4 · Venture Track", "saosc",
            "Originated as a Semester 1 SIDE field problem and evolved into the Garuda-X5 ArduPilot fixed-wing demonstrator at SAOSC; shortlisted under SIT Yukti Cell & Srinivas Incubation founder mentoring.",
            "Field Explorer, Impact Spotter, Voice Listener, Verified Proof, SDG Champion",
            "https://sitmng.ac.in/idt/", "/static/images/gallery-workshop-flight.jpg",
            "published", hod_id, ts(-7)
        ),
        (
            "SIDE-2026-SIT-AE-006", "SIDESIT24AE029", uid.get("shreya.saosc@sitmng.ac.in"), "Shreya Kulkarni", "4SN23AE029",
            "Sem 6 · AE", "Shreya Kulkarni, Karthik Nayak, Varsha Nayak",
            "Passive Noise-Damping Serrated Rotor Duct for Hospital-Adjacent UAV Operations",
            "High-frequency multi-rotor blade-tip noise causes community friction during campus flight training and emergency medical UAV approaches near hospitals and residential blocks.",
            "SIT Campus & Valachil Residential Perimeter, Mangaluru", 6,
            "SDG 11 · Sustainable Cities, SDG 9 · Industry & Innovation",
            "Step 2 · Working Prototype", "saosc",
            "3D-printed serrated shrouded-rotor duct prototype achieving a 6.4 dB hover noise reduction at 10 meters during Lab 104 acoustic bench trials.",
            "Field Explorer, Voice Listener, Verified Proof",
            "https://sitmng.ac.in/idt/", "/static/images/flyer-saosc-drone.jpg",
            "published", hod_id, ts(-4)
        ),
    ]
    conn.executemany(
        """
        INSERT INTO idt_projects (
            discovery_code, side_enrollment_id, student_user_id, student_name, student_usn,
            semester_label, team_members, title, problem_statement, field_site,
            stakeholders_interviewed, sdg_tags, side_stage, linked_club, prototype_summary,
            side_badges, evidence_url, image_url, approval_status, verified_by, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        projects,
    )

    pid = {r["discovery_code"]: r["id"] for r in conn.execute("SELECT id, discovery_code FROM idt_projects").fetchall()}
    feedbacks = [
        (
            pid["SIDE-2026-SIT-AE-005"], uid.get("sanjana.alumni@uavtech.in"), "AVT-ALM-2021-002",
            "Sanjana Pai", "sanjana.alumni@uavtech.in", 2021, "Lead GNC Engineer, AeroDynamics India",
            "https://linkedin.com/in/sanjana-pai-gnc", "Prototype Mentorship",
            "Strong field validation with primary health centre staff. For Western Ghats rain-gust margins, add a dual Pitot-static heater sleeve and test ArduPlane EKF3 wind estimation at 12 m/s crosswinds; glad to review your telemetry logs.",
            ts(-5)
        ),
        (
            pid["SIDE-2026-SIT-AE-003"], uid.get("deepak.alumni@aerospace.in"), "AVT-ALM-2019-001",
            "Deepak M. K.", "deepak.alumni@aerospace.in", 2019, "Founder & Systems Engineer, Lakshya Space",
            "https://linkedin.com/in/deepak-mk-lakshyaspace", "IP & Research Guidance",
            "Practical coastal sustainability focus. Recommend running a 48-hour saltwater immersion degradation curve on the coir-reinforced bio-PLA coupons before locking the provisional patent claims.",
            ts(-8)
        ),
        (
            pid["SIDE-2026-SIT-AE-004"], uid.get("varun.alumni@xrflight.io"), "AVT-ALM-2022-003",
            "Varun Acharya", "varun.alumni@xrflight.io", 2022, "XR Simulation Architect, SkySim Labs",
            "https://linkedin.com/in/varun-acharya-xr", "Design Validation",
            "Well aligned with AME inspection pain points. Adding spatial voice-guided torque callouts and a checklist completion score will make this directly adoptable by regional aviation training academies.",
            ts(-6)
        ),
    ]
    conn.executemany(
        """
        INSERT INTO idt_alumni_feedback (
            project_id, alumni_user_id, alumni_reg_no, alumni_name, alumni_email, alumni_batch,
            alumni_org, alumni_linkedin, feedback_type, comment, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        feedbacks,
    )


def seed_borrow_requests(conn: sqlite3.Connection) -> None:
    """Seed realistic pending member requisitions for existing lab sensors and actuators."""
    now = datetime.now()

    def ts(days_offset: int = 0) -> str:
        return (now + timedelta(days=days_offset)).strftime("%Y-%m-%d %H:%M:%S")

    def dstr(days_offset: int = 0) -> str:
        return (now + timedelta(days=days_offset)).strftime("%Y-%m-%d")

    users_map = {
        row["email"]: dict(row)
        for row in conn.execute("SELECT id, email, full_name, usn FROM users").fetchall()
    }
    saosc_item = conn.execute(
        "SELECT id FROM inventory_items WHERE club_slug = 'saosc' AND available_qty > 0 ORDER BY id LIMIT 1"
    ).fetchone()
    lak_item = conn.execute(
        "SELECT id FROM inventory_items WHERE club_slug = 'lakshya' AND available_qty > 0 AND requires_faculty_signoff = 0 ORDER BY id LIMIT 1"
    ).fetchone()

    rows = []
    shreya = users_map.get("shreya.saosc@sitmng.ac.in")
    if saosc_item and shreya:
        rows.append(
            (
                "REQ-SAOSC-001", saosc_item["id"], "saosc",
                shreya["id"], shreya["full_name"], shreya["usn"], shreya["email"],
                1, "", dstr(1), dstr(8),
                "Garuda-X5 autonomous waypoint flight controller calibration and bench telemetry check in Lab 104.",
                "pending", None, "", None, ts(-1), ts(-1)
            )
        )
    aditya = users_map.get("aditya.lakshya@sitmng.ac.in")
    if lak_item and aditya:
        rows.append(
            (
                "REQ-LAK-001", lak_item["id"], "lakshya",
                aditya["id"], aditya["full_name"], aditya["usn"], aditya["email"],
                1, "", dstr(2), dstr(9),
                "Lakshya-SR3 avionics bay pre-flight altitude and sensor telemetry validation in Lab 202.",
                "pending", None, "", None, ts(-1), ts(-1)
            )
        )
    if rows:
        conn.executemany(
            """
            INSERT OR IGNORE INTO equipment_borrow_requests (
                requisition_code, item_id, club_slug, requester_user_id, requester_name, requester_usn,
                requester_email, quantity_requested, preferred_serial, needed_from, expected_return_date,
                project_purpose, status, reviewed_by, review_note, issued_transaction_id, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            rows,
        )


def seed_alumni_directory(conn: sqlite3.Connection) -> None:
    """Seed rich inspiring SIT Aero alumni profiles, 1-to-1 mentorship requests, and HOD-moderated Q&A threads."""
    now = datetime.now()

    def ts(days_offset: int = 0) -> str:
        return (now + timedelta(days=days_offset)).strftime("%Y-%m-%d %H:%M:%S")

    pw = hash_password("avartan2026")

    # 1. Add 3 additional inspiring SIT Aeronautical Engineering alumni profiles (idempotent via email check)
    extra_alumni = [
        (
            "aishwarya.alumni@nal-aero.in", "4SN14AE005", "AVT-ALM-2018-004", "Aishwarya Rao", pw, "alumni", 2018,
            "Aerodynamics Scientist, CSIR-National Aerospace Laboratories (NAL)",
            "Experimental Aerodynamics & Subsonic Wind-Tunnel Testing · IISc Bengaluru Alumna",
            "CFD, Wind-Tunnel Testing, ANSYS Fluent, GATE Aerospace, Flight Mechanics",
            "SIT Aeronautical Engineering (2018) → M.Tech Aerospace at IISc Bengaluru → Aerodynamics Scientist at CSIR-NAL.",
            "https://linkedin.com/in/aishwarya-rao-aero", "", "https://github.com/aishwarya-aero",
            "Bengaluru, India", "saosc", "Aerodynamics & Defence R&D",
            "During my third year at SIT Valachil, calibrating Pitot probes and sketching NACA airfoil polars in the aerodynamics lab sparked my love for experimental fluid mechanics. That hands-on clarity helped me crack GATE Aerospace (AIR 42), complete my M.Tech at IISc Bengaluru, and join CSIR-NAL working on low-speed wing configurations and wind-tunnel diagnostics.",
            "Never memorize aerodynamic equations without building or testing a physical model—one hour in the lab debugging real sensor noise teaches more than ten chapters of passive reading.",
            "GATE Aerospace Preparation, IISc & IIT M.Tech Admissions, Wind-Tunnel & CFD Validation, Defence R&D Careers",
            "M.Tech Aerospace Engineering, IISc Bengaluru", 1, ts(-40),
        ),
        (
            "nikhil.alumni@skyroot-prop.in", "4SN16AE022", "AVT-ALM-2020-005", "Nikhil Kulkarni", pw, "alumni", 2020,
            "Propulsion Systems Engineer, Skyroot Aerospace",
            "Launch Vehicle Propulsion & Cryogenic Test Bench Engineering",
            "Solid & Liquid Propulsion, SolidWorks, ANSYS Thermal, Static-Fire DAQ, Structural FEA",
            "SIT Aeronautical Engineering (2020) → Private Launch Vehicle Propulsion Engineer at Skyroot Aerospace.",
            "https://linkedin.com/in/nikhil-kulkarni-propulsion", "", "",
            "Hyderabad, India", "lakshya", "Propulsion & Space Systems",
            "My journey into orbital launch vehicles began in SIT Mangaluru building small composite rocket airframes and running thrust calculations after class. When I interviewed for private space startups in Hyderabad, my portfolio of real test data, CAD iterations, and documented failure analyses stood out far more than marks alone.",
            "Document every single static test, CAD revision, and failure mode cleanly on Avartan—aerospace recruiters hire engineers who show disciplined test methodology, not just perfect renders.",
            "Liquid & Solid Rocket Propulsion, Core Space Startup Interviews, Structural & Thermal FEA, Lab 202 Sounding Rockets",
            "B.E. Aeronautical Engineering, SIT Mangaluru", 1, ts(-35),
        ),
        (
            "meera.alumni@tum-flight.de", "4SN19AE019", "AVT-ALM-2023-006", "Meera Hegde", pw, "alumni", 2023,
            "Flight Dynamics Researcher, Technical University of Munich (TUM)",
            "Autonomous eVTOL Stability & Control · Former SAOSC & Aero Parallax Contributor",
            "Flight Dynamics, MATLAB/Simulink, OpenXR, Research Writing, European MS Admissions",
            "SIT Aeronautical Engineering (2023) → M.Sc. Aerospace Engineering & HiWi Flight Dynamics Researcher at TU Munich.",
            "https://linkedin.com/in/meera-hegde-tum", "", "https://github.com/meera-flight-sim",
            "Munich, Germany", "saosc,parallax", "Avionics & Higher Studies",
            "Combining SAOSC autonomous UAV flight tests with Aero Parallax interactive cockpit simulations gave me a strong cross-disciplinary profile straight out of SIT. With faculty mentorship from the Head of Department and two student conference papers, I secured admission to TU Munich's Aerospace M.Sc. program and a research assistantship in eVTOL flight control.",
            "Start writing short technical reports and IEEE/AeSI papers by 6th semester—strong undergraduate lab evidence from SIT opens doors at top global aerospace universities.",
            "MS in Germany & Europe (TUM/TU Delft), SOP & Research Portfolio Review, MATLAB/Simulink Control Design, Student Papers",
            "M.Sc. Aerospace Engineering, Technical University of Munich (TUM)", 1, ts(-25),
        ),
    ]
    for row in extra_alumni:
        if not conn.execute("SELECT 1 FROM users WHERE LOWER(email) = ?", (row[0].lower(),)).fetchone():
            conn.execute(
                """
                INSERT INTO users (
                    email, usn, alumni_reg_no, full_name, password_hash, global_role, batch_year,
                    company_or_title, recruiter_headline, skills, bio,
                    linkedin_url, instagram_url, github_url,
                    alumni_city, alumni_former_clubs, alumni_domain, alumni_journey, alumni_advice,
                    mentorship_topics, higher_studies, open_to_mentorship, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                row,
            )

    # 2. Enrich existing 3 seeded alumni with inspiring career journeys, advice, and mentorship topics
    enrich_existing = [
        (
            "Bengaluru, India", "lakshya,saosc", "Propulsion & Space Systems",
            "I graduated from SIT Aeronautical Engineering in 2019 after spending countless evenings prototyping CanSats and test instrumentation. After three years in Bengaluru's small-satellite ecosystem, I co-founded Lakshya Space to build agile flight-test hardware and telemetry platforms—and I stay closely connected with Srinivas Lakshya Lab 202 to help SIT juniors test real flight hardware early.",
            "Build hardware that leaves the CAD screen and survives a real field test. Even a 500-gram CanSat that transmits live barometric telemetry teaches systems engineering that sets you apart for life.",
            "CubeSat & CanSat Systems, Sounding Rocket Avionics, Aerospace Entrepreneurship, Internship Preparation",
            "B.E. Aeronautical Engineering, SIT Mangaluru", 1,
            "deepak.alumni@aerospace.in",
        ),
        (
            "Bengaluru, India", "saosc", "UAV GNC & Flight Controls",
            "At SIT, hands-on evenings tuning PID loops and soldering Pixhawk harnesses at SAOSC turned classroom control theory into intuition. Today I lead Guidance, Navigation & Control (GNC) flight software integration at AeroDynamics India, designing autonomous fixed-wing and VTOL missions across challenging Indian terrain.",
            "Master one open-source flight stack deeply (ArduPilot or PX4), read your flight logs after every sortie, and learn Python + C++ alongside classical aerodynamics—that combination is rare and immediately hireable.",
            "ArduPilot & PX4 Flight Controls, UAV Placements & Referrals, Autonomous GNC Algorithms, Resume Reviews",
            "B.E. Aeronautical Engineering, SIT Mangaluru", 1,
            "sanjana.alumni@uavtech.in",
        ),
        (
            "Hyderabad, India", "parallax", "Aerospace XR & Digital Twins",
            "I fell in love with visualizing jet propulsion and cockpit instrumentation while building early 3D cutaways at SIT. That niche intersection of Aeronautical Engineering and real-time spatial computing led me to SkySim Labs, where I architect OpenXR pilot trainers and digital-twin turbine diagnostics used across aviation academies.",
            "Aerospace is no longer just metal and wind tunnels—engineers who combine strong propulsion/structures fundamentals with real-time 3D, WebXR, and simulation tools are shaping the next decade of flight training.",
            "Unity XR & OpenXR Careers, Aerospace Digital Twins, Blender CAD Optimization, Portfolio Storytelling",
            "B.E. Aeronautical Engineering, SIT Mangaluru", 1,
            "varun.alumni@xrflight.io",
        ),
    ]
    conn.executemany(
        """
        UPDATE users
        SET alumni_city = ?, alumni_former_clubs = ?, alumni_domain = ?, alumni_journey = ?,
            alumni_advice = ?, mentorship_topics = ?, higher_studies = ?, open_to_mentorship = ?
        WHERE LOWER(email) = ?
        """,
        enrich_existing,
    )

    uid = {r["email"]: dict(r) for r in conn.execute("SELECT id, email, full_name, usn, alumni_reg_no, batch_year, company_or_title FROM users").fetchall()}

    # 3. Seed realistic 1-to-1 Student Mentorship Requests
    mentorship_rows = []
    karthik = uid.get("karthik.saosc@sitmng.ac.in")
    sanjana = uid.get("sanjana.alumni@uavtech.in")
    if karthik and sanjana:
        mentorship_rows.append(
            (
                sanjana["id"], sanjana["full_name"], sanjana["email"], sanjana["alumni_reg_no"] or "AVT-ALM-2021-002",
                karthik["id"], karthik["full_name"], karthik["usn"], karthik["email"], "SAOSC",
                "Project / Lab Review",
                "We are tuning EKF3 optical-flow + LiDAR precision landing on Garuda-X5 in coastal wind gusts around Valachil. Could you review our vibration isolation and PID filter parameters?",
                "15-Min Online Call", "answered",
                "Great progress Karthik! Start by logging raw IMU FFT in ArduPilot 4.5 and enabling the harmonic notch filter before increasing rate P gains. Keep your EKF3 optical-flow noise parameter slightly conservative for coastal gusts—happy to review your .bin flight log this Saturday at 5 PM.",
                ts(-2), ts(-4),
            )
        )
    ananya = uid.get("ananya.lakshya@sitmng.ac.in")
    nikhil = uid.get("nikhil.alumni@skyroot-prop.in")
    if ananya and nikhil:
        mentorship_rows.append(
            (
                nikhil["id"], nikhil["full_name"], nikhil["email"], nikhil["alumni_reg_no"] or "AVT-ALM-2020-005",
                ananya["id"], ananya["full_name"], ananya["usn"], ananya["email"], "Srinivas Lakshya",
                "Career Guidance",
                "Seeking advice on building a standout propulsion & structures portfolio from our Lab 202 static-fire tests for core launch-vehicle internships in Hyderabad.",
                "Async Message / Email", "accepted",
                "Accepted! Share your Lab 202 thrust-curve plots and ANSYS thermal safety factor summary—I will send detailed feedback by Friday.",
                ts(-1), ts(-3),
            )
        )
    shreya = uid.get("shreya.saosc@sitmng.ac.in")
    aishwarya = uid.get("aishwarya.alumni@nal-aero.in")
    if shreya and aishwarya:
        mentorship_rows.append(
            (
                aishwarya["id"], aishwarya["full_name"], aishwarya["email"], aishwarya["alumni_reg_no"] or "AVT-ALM-2018-004",
                shreya["id"], shreya["full_name"], shreya["usn"], shreya["email"], "SAOSC",
                "GATE & Higher Studies",
                "Planning to attempt GATE Aerospace alongside 6th-semester SAOSC lab duties. Looking for a realistic 8-month study sequence for Aerodynamics and Flight Mechanics.",
                "Async Message / Email", "pending", "", "", ts(-1),
            )
        )
    if mentorship_rows:
        conn.executemany(
            """
            INSERT INTO alumni_mentorship_requests (
                alumni_user_id, alumni_name, alumni_email, alumni_reg_no,
                student_user_id, student_name, student_usn, student_email, student_club,
                topic_category, question_summary, preferred_mode, status, alumni_reply, replied_at, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            mentorship_rows,
        )

    # 4. Seed HOD-Moderated Alumni Advice & Q&A Board (4 published + 1 pending_hod for Dr. Praveen Shenoy)
    hod = uid.get("hod.aero@sitmng.ac.in")
    hod_id = hod["id"] if hod else None
    meghana = uid.get("meghana.student@sitmng.ac.in")
    aditya = uid.get("aditya.lakshya@sitmng.ac.in")

    qa_questions = [
        (
            "QA-2026-001", karthik["id"] if karthik else None, "Karthik Nayak", "4SN23AE014", "karthik.saosc@sitmng.ac.in",
            "Core Aero Careers",
            "What separates SIT Aeronautical students who land core UAV / Aerospace roles from general applicants?",
            "Many of us in 5th–7th semester want core aerospace, UAV, or space roles instead of generic IT jobs. What specific club work, software tools, or test documentation actually convinces hiring managers during technical interviews?",
            "published", hod_id, "Approved by HOD — valuable career blueprint for all B.E. Aeronautical batches.", ts(-9),
        ),
        (
            "QA-2026-002", shreya["id"] if shreya else None, "Shreya Poojary", "4SN24AE032", "shreya.saosc@sitmng.ac.in",
            "GATE & Higher Studies",
            "How should we balance GATE Aerospace (IISc/IIT) or MS in Germany preparation with club projects?",
            "I want to pursue higher studies in Aerodynamics or Flight Dynamics (either M.Tech via GATE AE or M.Sc. at TU Munich / TU Delft). How early should we start preparing, and do SAOSC/IDT projects help for admissions?",
            "published", hod_id, "Approved by HOD — includes perspectives from both IISc Bengaluru and TU Munich alumni.", ts(-7),
        ),
        (
            "QA-2026-003", ananya["id"] if ananya else None, "Ananya Shetty", "4SN23AE007", "ananya.lakshya@sitmng.ac.in",
            "Rockets & CubeSats (Lakshya)",
            "How can our Srinivas Lakshya CubeSat & sounding-rocket teams document static tests like industry engineers?",
            "We run OpenRocket simulations, 3D-printed airframe builds, and Lab 202 load-cell tests under the Head of Department. What test-readiness format should we follow so space startups take our student portfolio seriously?",
            "published", hod_id, "Approved by HOD — recommended reading for Srinivas Lakshya Lab 202 teams.", ts(-5),
        ),
        (
            "QA-2026-004", meghana["id"] if meghana else None, "Meghana Bhat", "4SN24AE018", "meghana.student@sitmng.ac.in",
            "Projects & IDT Advice",
            "How can 2nd-year students turn SITMNG IDT / SIDE field discoveries into strong aerospace prototypes?",
            "We are completing our stakeholder discovery on sitmng.ac.in/idt/. How do we bridge an early problem statement into a working hardware or XR prototype with SAOSC, Lakshya, or Aero Parallax?",
            "published", hod_id, "Approved by HOD — bridges SITMNG IDT with Avartan student clubs.", ts(-3),
        ),
        (
            "QA-2026-005", aditya["id"] if aditya else None, "Aditya Rao", "4SN24AE003", "aditya.lakshya@sitmng.ac.in",
            "AR/VR & Digital Twins (Parallax)",
            "Which CAD-to-XR workflow works best for converting SolidWorks turbine assemblies into interactive WebXR scenes?",
            "We want to display our Lab 202 rocket nozzle and turbofan assemblies inside Aero Parallax headsets without losing dimensional accuracy. Which export formats and poly-reduction steps do alumni recommend?",
            "pending_hod", None, "", ts(-1),
        ),
    ]
    conn.executemany(
        """
        INSERT INTO alumni_qa_questions (
            question_code, student_user_id, student_name, student_usn, student_email,
            category, title, body, moderation_status, moderated_by, hod_note, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        qa_questions,
    )

    qid = {r["question_code"]: r["id"] for r in conn.execute("SELECT id, question_code FROM alumni_qa_questions").fetchall()}
    deepak = uid.get("deepak.alumni@aerospace.in")
    varun = uid.get("varun.alumni@xrflight.io")
    meera = uid.get("meera.alumni@tum-flight.de")

    qa_answers = []
    if sanjana and qid.get("QA-2026-001"):
        qa_answers.append(
            (
                qid["QA-2026-001"], sanjana["id"], sanjana["alumni_reg_no"] or "AVT-ALM-2021-002",
                sanjana["full_name"], sanjana["email"], sanjana["batch_year"], sanjana["company_or_title"],
                "Three things immediately stand out in core UAV & aero interviews: (1) Own one complete subsystem end-to-end—e.g., Pixhawk power/telemetry wiring + PID tuning logs; (2) Show real before/after flight data plots instead of only CAD screenshots; (3) Keep a clean GitHub/Avartan Verified Portfolio linking your hardware builds and Python/MATLAB scripts.",
                1, ts(-8),
            )
        )
    if nikhil and qid.get("QA-2026-001"):
        qa_answers.append(
            (
                qid["QA-2026-001"], nikhil["id"], nikhil["alumni_reg_no"] or "AVT-ALM-2020-005",
                nikhil["full_name"], nikhil["email"], nikhil["batch_year"], nikhil["company_or_title"],
                "Strong fundamentals in Fluid Mechanics, Propulsion, and Strength of Materials are non-negotiable—pair them with SolidWorks + ANSYS validation on a real club build. When an interviewer asks why your fin fluttered or why a joint failed, a candid engineering root-cause analysis wins the offer.",
                0, ts(-7),
            )
        )
    if aishwarya and qid.get("QA-2026-002"):
        qa_answers.append(
            (
                qid["QA-2026-002"], aishwarya["id"], aishwarya["alumni_reg_no"] or "AVT-ALM-2018-004",
                aishwarya["full_name"], aishwarya["email"], aishwarya["batch_year"], aishwarya["company_or_title"],
                "For GATE Aerospace (IISc/IIT), start in 5th semester with Engineering Mathematics, Aerodynamics, Flight Mechanics, and Structures—solve the last 15 years of GATE AE numericals thoroughly. Club labs actually help because physical intuition makes compressible flow and stability questions far easier.",
                1, ts(-6),
            )
        )
    if meera and qid.get("QA-2026-002"):
        qa_answers.append(
            (
                qid["QA-2026-002"], meera["id"], meera["alumni_reg_no"] or "AVT-ALM-2023-006",
                meera["full_name"], meera["email"], meera["batch_year"], meera["company_or_title"],
                "For European universities like TU Munich or TU Delft, match your SIT coursework credits carefully, maintain a strong CGPA, and highlight tangible research outputs—your SAOSC/Lakshya prototypes, SITMNG IDT discoveries, and a student conference paper make your Statement of Purpose genuinely compelling.",
                0, ts(-5),
            )
        )
    if deepak and qid.get("QA-2026-003"):
        qa_answers.append(
            (
                qid["QA-2026-003"], deepak["id"], deepak["alumni_reg_no"] or "AVT-ALM-2019-001",
                deepak["full_name"], deepak["email"], deepak["batch_year"], deepak["company_or_title"],
                "Follow a crisp 1-page Test Readiness Review (TRR) before every Lab 202 firing: Objective, Expected vs. Measured Thrust Curve, Mass Budget, Sensor Calibration Date (using your Avartan serial tags!), and Safety Checklist signed off by the Head of Department (HOD). Industry teams love seeing real calibration discipline.",
                1, ts(-4),
            )
        )
    if varun and qid.get("QA-2026-004"):
        qa_answers.append(
            (
                qid["QA-2026-004"], varun["id"], varun["alumni_reg_no"] or "AVT-ALM-2022-003",
                varun["full_name"], varun["email"], varun["batch_year"], varun["company_or_title"],
                "Keep your IDT scope laser-focused on one verifiable field metric—for instance, reducing inspection time or proving a 3D interactive training step. Prototype fast with club sensors from Avartan's Lab Gear catalog, record a 60-second demo video, and link it in your Avartan IDT Showcase so alumni mentors can give targeted feedback.",
                0, ts(-2),
            )
        )
    if qa_answers:
        conn.executemany(
            """
            INSERT INTO alumni_qa_answers (
                question_id, alumni_user_id, alumni_reg_no, alumni_name, alumni_email,
                alumni_batch, alumni_org, answer_body, is_featured_by_hod, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            qa_answers,
        )


def seed_r3_pathways(conn: sqlite3.Connection) -> None:
    """Seed R3 non-monetary alumni pathways: Design Challenges & Aerospace Playbooks."""
    now = datetime.now()
    yr = now.year

    def ts(days_offset: int = 0) -> str:
        return (now + timedelta(days=days_offset)).strftime("%Y-%m-%d %H:%M:%S")

    def dstr(days_offset: int = 0) -> str:
        return (now + timedelta(days=days_offset)).strftime("%Y-%m-%d")

    uid = {
        r["email"]: dict(r)
        for r in conn.execute(
            "SELECT id, email, full_name, usn, alumni_reg_no, batch_year, company_or_title FROM users"
        ).fetchall()
    }

    sanjana = uid.get("sanjana.alumni@uavtech.in")
    nikhil = uid.get("nikhil.alumni@skyroot-prop.in")
    varun = uid.get("varun.alumni@xrflight.io")
    deepak = uid.get("deepak.alumni@aerospace.in")
    aishwarya = uid.get("aishwarya.alumni@nal-aero.in")
    meera = uid.get("meera.alumni@tum-flight.de")

    karthik = uid.get("karthik.saosc@sitmng.ac.in")
    ananya = uid.get("ananya.lakshya@sitmng.ac.in")

    existing_chl = conn.execute("SELECT COUNT(*) AS cnt FROM alumni_design_challenges").fetchone()["cnt"]
    if existing_chl == 0:
        challenges = [
            (
                f"AVT-CHL-{yr}-001",
                sanjana["id"] if sanjana else None,
                (sanjana["alumni_reg_no"] if sanjana else "") or "AVT-ALM-2021-002",
                sanjana["full_name"] if sanjana else "Sanjana Pai",
                "sanjana.alumni@uavtech.in",
                sanjana["batch_year"] if sanjana else 2021,
                (sanjana["company_or_title"] if sanjana else "") or "Lead GNC Engineer, AeroDynamics India",
                "saosc",
                "GNC & Flight Log Analysis",
                "Autonomous Crosswind Flare & EKF3 Vibration Filtering for Garuda-X5",
                "Analyze a coastal crosswind ArduPlane flight sortie and design an EKF3 harmonic notch filter plus landing flare schedule that limits touchdown sink rate below 0.6 m/s under 15-knot gusts.",
                "Root-mean-square pitch/roll error < 1.5 deg; clear before/after IMU FFT PSD plot; reproducible parameter diff.",
                "GitHub Gist / PDF Flight-Log Report + ArduPilot .param file",
                dstr(28),
                "open",
                ts(-6),
            ),
            (
                f"AVT-CHL-{yr}-002",
                nikhil["id"] if nikhil else None,
                (nikhil["alumni_reg_no"] if nikhil else "") or "AVT-ALM-2020-005",
                nikhil["full_name"] if nikhil else "Nikhil Kulkarni",
                "nikhil.alumni@skyroot-prop.in",
                nikhil["batch_year"] if nikhil else 2020,
                (nikhil["company_or_title"] if nikhil else "") or "Propulsion Systems Engineer, Skyroot Aerospace",
                "lakshya",
                "Propulsion & Static-Fire DAQ",
                "100 kHz Load-Cell & Chamber Pressure Reduction Script for KNSB Motors",
                "Build a Python/MATLAB post-processing pipeline that filters 100 Hz structural ringing from Lab 202 static-fire CSV logs, computes total impulse, specific impulse, and nozzle C* efficiency with uncertainty bounds.",
                "Zero phase-lag filtering; conservation of impulse check within 1.5%; automated PNG thrust-curve output.",
                "Python Notebook / Repo URL + Validated Thrust-Time Plot",
                dstr(35),
                "open",
                ts(-4),
            ),
            (
                f"AVT-CHL-{yr}-003",
                varun["id"] if varun else None,
                (varun["alumni_reg_no"] if varun else "") or "AVT-ALM-2022-003",
                varun["full_name"] if varun else "Varun Acharya",
                "varun.alumni@xrflight.io",
                varun["batch_year"] if varun else 2022,
                (varun["company_or_title"] if varun else "") or "XR Simulation Architect, SkySim Labs",
                "parallax",
                "WebXR & CAD Optimization",
                "Sub-150k Triangle Turbofan Cutaway Optimization for Standalone Quest 3",
                "Decimate and bake PBR normal/roughness maps for a high-poly SolidWorks axial compressor stage so it holds 90 FPS in WebXR on standalone headsets without losing blade-tip clearance readability.",
                "Triangle count <= 150k; draw calls <= 25; clean exploded-view pivot hierarchy.",
                "GLB Asset Link + Performance Benchmark Screenshot",
                dstr(42),
                "open",
                ts(-2),
            ),
        ]
        conn.executemany(
            """
            INSERT INTO alumni_design_challenges (
                challenge_code, alumni_user_id, alumni_reg_no, alumni_name, alumni_email,
                alumni_batch, alumni_org, club_slug, skill_track, title, problem_brief,
                evaluation_criteria, deliverable_format, deadline, status, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            challenges,
        )

        ch_map = {
            r["challenge_code"]: r["id"]
            for r in conn.execute("SELECT id, challenge_code FROM alumni_design_challenges").fetchall()
        }

        # Seed 2 submissions: 1 endorsed_standout (linked to a verified Research & Testing portfolio item) and 1 submitted
        ch1_id = ch_map.get(f"AVT-CHL-{yr}-001")
        ch2_id = ch_map.get(f"AVT-CHL-{yr}-002")

        if ch1_id and karthik:
            verifier_label = "Sanjana Pai (Lead GNC Engineer, AeroDynamics India) · Avartan Alumni Endorsement"
            mc_cur = conn.execute(
                """
                INSERT INTO member_contributions (
                    user_id, club_slug, category, title, role_played, impact_metric,
                    description, date_label, verified_by, created_at
                )
                VALUES (?, 'saosc', 'Research & Testing', ?, ?, 'Standout Solution · Alumni Endorsed', ?, ?, ?, ?)
                """,
                (
                    karthik["id"],
                    f"Autonomous Crosswind Flare & EKF3 Vibration Filtering — Standout Challenge Solution (AVT-CHL-{yr}-001)",
                    "Design Challenge Contributor · GNC & Flight Log Analysis",
                    f"Submitted verified solution for AVT-CHL-{yr}-001: Tuned ArduPlane EKF3 harmonic notch on Pixhawk 6C IMU logs and lowered simulated flare sink rate to 0.48 m/s.",
                    now.strftime("%b %Y"),
                    verifier_label,
                    ts(-3),
                ),
            )
            portfolio_id = mc_cur.lastrowid
            conn.execute(
                """
                INSERT INTO challenge_submissions (
                    challenge_id, student_user_id, student_name, student_usn, student_email,
                    solution_summary, artifact_url, endorsement_status, alumni_feedback,
                    reviewed_by_user_id, reviewed_by_name, reviewed_at, portfolio_contribution_id, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, 'endorsed_standout', ?, ?, ?, ?, ?, ?)
                """,
                (
                    ch1_id,
                    karthik["id"],
                    karthik["full_name"],
                    karthik["usn"],
                    karthik["email"],
                    "Configured dual-band harmonic notch filtering from raw 1 kHz gyro FFT logs and tuned TECS flare pitch-rate damping, reducing crosswind touchdown sink rate to 0.48 m/s.",
                    "https://github.com/sit-saosc/garuda-x5-ekf3-tuning",
                    "Standout flight-log discipline — clean IMU FFT diagnostics and well-bounded TECS flare parameters ready for Garuda-X5 coastal sorties.",
                    sanjana["id"] if sanjana else None,
                    sanjana["full_name"] if sanjana else "Sanjana Pai",
                    ts(-3),
                    portfolio_id,
                    ts(-4),
                ),
            )

        if ch2_id and ananya:
            conn.execute(
                """
                INSERT INTO challenge_submissions (
                    challenge_id, student_user_id, student_name, student_usn, student_email,
                    solution_summary, artifact_url, endorsement_status, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted', ?)
                """,
                (
                    ch2_id,
                    ananya["id"],
                    ananya["full_name"],
                    ananya["usn"],
                    ananya["email"],
                    "Implemented zero-phase Butterworth low-pass filtering (scipy.signal.filtfilt) on Lab 202 S-type load cell CSV logs with trapezoidal impulse integration and 95% calibration uncertainty bands.",
                    "https://github.com/sit-lakshya/knsb-daq-reduction",
                    ts(-1),
                ),
            )

    existing_plb = conn.execute("SELECT COUNT(*) AS cnt FROM alumni_playbooks").fetchone()["cnt"]
    if existing_plb == 0:
        playbooks = [
            (
                f"AVT-PLB-{yr}-001",
                sanjana["id"] if sanjana else None,
                (sanjana["alumni_reg_no"] if sanjana else "") or "AVT-ALM-2021-002",
                sanjana["full_name"] if sanjana else "Sanjana Pai",
                "sanjana.alumni@uavtech.in",
                sanjana["batch_year"] if sanjana else 2021,
                (sanjana["company_or_title"] if sanjana else "") or "Lead GNC Engineer, AeroDynamics India",
                "saosc",
                "Flight Test & Avionics",
                "ArduPlane EKF3 Tuning & Coastal Flight-Log Checklist",
                "Field-proven pre-flight vibration audit, harmonic notch setup, and post-sortie DataFlash log review steps for SIT fixed-wing and VTOL UAVs.",
                "https://ardupilot.org/plane/docs/common-imu-fft.html",
                "Run raw IMU FFT on hover/cruise before raising rate P gains|Verify Pitot airspeed ratio on calm morning sorties|Check EKF3 innovation variances stay below 0.5 during crosswind turns",
                4,
                "[]",
                ts(-10),
            ),
            (
                f"AVT-PLB-{yr}-002",
                deepak["id"] if deepak else None,
                (deepak["alumni_reg_no"] if deepak else "") or "AVT-ALM-2019-001",
                deepak["full_name"] if deepak else "Deepak M. K.",
                "deepak.alumni@aerospace.in",
                deepak["batch_year"] if deepak else 2019,
                (deepak["company_or_title"] if deepak else "") or "Founder & Systems Engineer, Lakshya Space",
                "lakshya",
                "Propulsion & Static Fire",
                "Lab 202 Static-Fire Test Readiness Review (TRR) & Load-Cell Calibration",
                "Standard 1-page TRR template covering 3-point deadweight load-cell calibration, safe standoff perimeter, abort continuity checks, and thrust-curve logging.",
                "https://github.com/sit-lakshya/trr-calibration-playbook",
                "Calibrate S-type load cell with certified weights 24 hours prior to firing|Verify telemetry and DAQ sample rates (>= 500 Hz) on a dry-run ignition|Archive raw CSV and calibration slopes alongside asset serial tag",
                6,
                "[]",
                ts(-8),
            ),
            (
                f"AVT-PLB-{yr}-003",
                aishwarya["id"] if aishwarya else None,
                (aishwarya["alumni_reg_no"] if aishwarya else "") or "AVT-ALM-2018-004",
                aishwarya["full_name"] if aishwarya else "Aishwarya Rao",
                "aishwarya.alumni@nal-aero.in",
                aishwarya["batch_year"] if aishwarya else 2018,
                (aishwarya["company_or_title"] if aishwarya else "") or "Aerodynamics Scientist, CSIR-NAL",
                "saosc",
                "CAD, FEA & CFD",
                "Subsonic NACA Airfoil Meshing & Wind-Tunnel Blockage Correction",
                "Practical y+ < 1 inflation-layer guidelines in ANSYS Fluent paired with solid/wake blockage correction formulas for low-speed subsonic wing tests.",
                "https://turbmodels.larc.nasa.gov/",
                "Target y+ <= 1 for k-omega SST stall prediction near CL_max|Run a 3-mesh grid-independence study before comparing against tunnel polars|Apply Thom solid-and-wake blockage corrections above 6 deg AoA",
                5,
                "[]",
                ts(-5),
            ),
            (
                f"AVT-PLB-{yr}-004",
                meera["id"] if meera else None,
                (meera["alumni_reg_no"] if meera else "") or "AVT-ALM-2023-006",
                meera["full_name"] if meera else "Meera Hegde",
                "meera.alumni@tum-flight.de",
                meera["batch_year"] if meera else 2023,
                (meera["company_or_title"] if meera else "") or "Flight Dynamics Researcher, TU Munich",
                "all",
                "Careers & GATE/MS",
                "Core Aerospace & TUM/TU Delft Research Portfolio Blueprint",
                "How SIT Aeronautical undergraduates can convert club flight-test reports, IDT discoveries, and verified Avartan dossiers into compelling GATE/MS SOPs.",
                "https://www.tum.de/en/studies/application",
                "Lead your SOP with one quantified hardware or simulation outcome from SIT labs|Map VTU credit hours explicitly to European ECTS flight-mechanics modules|Attach a concise 2-page technical portfolio PDF with test plots",
                7,
                "[]",
                ts(-3),
            ),
        ]
        conn.executemany(
            """
            INSERT INTO alumni_playbooks (
                playbook_code, alumni_user_id, alumni_reg_no, alumni_name, alumni_email,
                alumni_batch, alumni_org, club_slug, category, title, summary,
                resource_url, key_takeaways, helpful_count, helpful_usns_json, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            playbooks,
        )

