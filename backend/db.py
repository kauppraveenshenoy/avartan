"""SQLite database layer, schema definition, and realistic Avartan (SIT Aeronautical) seed data."""

from __future__ import annotations

import hashlib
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
        algo, salt, expected_hex = stored_hash.split("$", 2)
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
    conn = sqlite3.connect(str(path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS clubs (
    slug TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    short_name TEXT NOT NULL,
    subdomain TEXT NOT NULL,
    tagline TEXT NOT NULL,
    description TEXT NOT NULL,
    focus_areas TEXT NOT NULL,
    location TEXT NOT NULL,
    accent_color TEXT NOT NULL,
    recruitment_open INTEGER NOT NULL DEFAULT 1,
    recruitment_note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    usn TEXT,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    global_role TEXT NOT NULL CHECK(global_role IN ('hod', 'faculty', 'student', 'alumni')),
    batch_year INTEGER,
    department TEXT NOT NULL DEFAULT 'Aeronautical Engineering',
    company_or_title TEXT DEFAULT '',
    bio TEXT DEFAULT '',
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
    item_type TEXT NOT NULL DEFAULT 'returnable' CHECK(item_type IN ('returnable', 'consumable', 'controlled', 'xr_rig')),
    total_qty INTEGER NOT NULL DEFAULT 1,
    available_qty INTEGER NOT NULL DEFAULT 1,
    unit TEXT NOT NULL DEFAULT 'units',
    bin_location TEXT NOT NULL,
    condition_status TEXT NOT NULL DEFAULT 'Good' CHECK(condition_status IN ('Good', 'Needs Calibration', 'Damaged', 'Under Maintenance')),
    specs TEXT DEFAULT '',
    datasheet_url TEXT DEFAULT '',
    allow_non_member_borrow INTEGER NOT NULL DEFAULT 1,
    requires_faculty_signoff INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
    club_slug TEXT NOT NULL REFERENCES clubs(slug) ON DELETE CASCADE,
    tx_type TEXT NOT NULL CHECK(tx_type IN ('issue', 'consume')),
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

CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);
"""


def init_db(db_path: str | Path | None = None, seed: bool = True) -> Path:
    """Initialize schema and seed initial Avartan data if database is empty."""
    path = Path(db_path) if db_path else DEFAULT_DB_PATH
    conn = get_connection(path)
    try:
        conn.executescript(SCHEMA_SQL)
        conn.commit()
        if seed:
            existing = conn.execute("SELECT COUNT(*) AS cnt FROM clubs").fetchone()["cnt"]
            if existing == 0:
                seed_data(conn)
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

    # 1. Clubs
    clubs = [
        (
            "saosc",
            "Srinivas Aero Open Source Community",
            "SAOSC",
            "saosc.avartan.in",
            "Open-Source Drones, RC Aircraft & Autonomous Avionics",
            "Campus-based open-source UAV & RC flight lab training selected students on ArduPilot, PX4, Betaflight, aerodynamic airframe fabrication, and inter-college drone competitions.",
            "Drones,RC Planes,ArduPilot/PX4,Sensors & Actuators,Workshops,Competitions",
            "Aero Block, Ground Floor — Lab 104",
            "#0F766E",
            1,
            "Selection drive open for 3rd & 5th Semester Aeronautical students (8 lab seats)."
        ),
        (
            "lakshya",
            "Srinivas Lakshya Innovation Centre",
            "Lakshya",
            "lakshya.avartan.in",
            "CubeSats, CanSats, 3D-Printed Sounding Rockets & Propulsion",
            "Student propulsion and space-systems innovation centre focused on CubeSat structures, CanSat telemetry, 3D-printed sounding rockets, and supervised solid & liquid propellant research.",
            "CubeSats,CanSats,3D-Printed Rockets,Solid Propellants,Liquid Propellants,Static Fire",
            "Propulsion & Aero Innovation Wing — Lab 202",
            "#C2410C",
            1,
            "Accepting shortlisted applications for Avionics, Structures & Propulsion sub-teams."
        ),
        (
            "parallax",
            "Aero Parallax",
            "Aero Parallax",
            "parallax.avartan.in",
            "AR & VR Technologies for Aeronautical Engineering",
            "Immersive spatial computing lab bringing augmented and virtual reality to aircraft maintenance, jet engine teardowns, cockpit familiarization, and aerodynamic flow visualization.",
            "Virtual Reality,Augmented Reality,WebXR,3D Jet Engines,Cockpit Simulators,Digital Twins",
            "Aero Digital & XR Studio — Lab 305",
            "#6D28D9",
            1,
            "Recruiting selected students interested in Unity XR, 3D CAD pipelines & WebXR."
        ),
    ]
    conn.executemany(
        """
        INSERT INTO clubs (slug, name, short_name, subdomain, tagline, description, focus_areas, location, accent_color, recruitment_open, recruitment_note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        clubs,
    )

    # 2. Users (default demo password: "avartan2026" for all seeded demo accounts)
    demo_pw = hash_password("avartan2026")
    users = [
        ("hod.aero@sitmng.ac.in", "FAC-AERO-01", "Dr. Praveen Shenoy", demo_pw, "hod", None, "Aeronautical Engineering", "Professor & Head of Department", "Head of the Department of Aeronautical Engineering, Srinivas Institute of Technology, Mangaluru.", 1, ts(-180)),
        ("raghavendra.aero@sitmng.ac.in", "FAC-AERO-04", "Prof. Raghavendra Rao", demo_pw, "faculty", None, "Aeronautical Engineering", "Faculty Coordinator — Lakshya", "Assistant Professor specializing in Aerospace Propulsion and Experimental Rocketry.", 1, ts(-170)),
        ("shruthi.aero@sitmng.ac.in", "FAC-AERO-07", "Prof. Shruthi Kulkarni", demo_pw, "faculty", None, "Aeronautical Engineering", "Faculty Coordinator — SAOSC & Parallax", "Faculty mentor for Autonomous UAVs and Aeronautical Visualization.", 1, ts(-160)),
        ("karthik.saosc@sitmng.ac.in", "4SN23AE014", "Karthik Nayak", demo_pw, "student", 2027, "Aeronautical Engineering", "SAOSC Lab Lead & Inventory Custodian", "7th Sem Aero; Pixhawk flight-stack integrator and fixed-wing RC pilot.", 1, ts(-120)),
        ("ananya.lakshya@sitmng.ac.in", "4SN23AE007", "Ananya Shetty", demo_pw, "student", 2027, "Aeronautical Engineering", "Lakshya Centre Lead & Propulsion Custodian", "7th Sem Aero; sounding rocket recovery and static-fire DAQ lead.", 1, ts(-120)),
        ("rohan.parallax@sitmng.ac.in", "4SN24AE029", "Rohan Kulal", demo_pw, "student", 2028, "Aeronautical Engineering", "Aero Parallax XR Lead", "5th Sem Aero; Unity XR & WebGL turbofan visualization developer.", 1, ts(-100)),
        ("nikhil.grad@sitmng.ac.in", "4SN22AE021", "Nikhil Hegde", demo_pw, "student", 2026, "Aeronautical Engineering", "Outgoing SAOSC Senior Custodian", "Final-year graduating senior preparing handover to next batch.", 1, ts(-300)),
        ("meghana.student@sitmng.ac.in", "4SN24AE018", "Meghana Bhat", demo_pw, "student", 2028, "Aeronautical Engineering", "5th Semester Aero Student", "Aeronautical engineering student interested in drone instrumentation.", 1, ts(-60)),
        ("deepak.alumni@aerospace.in", "4SN15AE011", "Deepak M. K.", demo_pw, "alumni", 2019, "Aeronautical Engineering", "Founder & Systems Engineer, Lakshya Space", "SIT Aeronautical Alumnus actively mentoring CubeSat and propulsion student teams.", 1, ts(-200)),
        ("sanjana.alumni@uavtech.in", "4SN17AE033", "Sanjana Pai", demo_pw, "alumni", 2021, "Aeronautical Engineering", "Lead GNC Engineer, AeroDynamics India", "Former SAOSC pioneer specializing in PX4 autonomy and sensor fusion.", 1, ts(-190)),
        ("varun.alumni@xrflight.io", "4SN18AE042", "Varun Acharya", demo_pw, "alumni", 2022, "Aeronautical Engineering", "XR Simulation Architect, SkySim Labs", "SIT Aeronautical Alumnus building VR cockpit training environments.", 1, ts(-150)),
    ]
    conn.executemany(
        """
        INSERT INTO users (email, usn, full_name, password_hash, global_role, batch_year, department, company_or_title, bio, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        users,
    )

    # Fetch user ids by email
    uid = {
        row["email"]: row["id"]
        for row in conn.execute("SELECT id, email FROM users").fetchall()
    }

    # 3. Curated Club Memberships ("Selected Few")
    memberships = [
        (uid["shruthi.aero@sitmng.ac.in"], "saosc", "faculty_coordinator", "active", ts(-160)),
        (uid["shruthi.aero@sitmng.ac.in"], "parallax", "faculty_coordinator", "active", ts(-160)),
        (uid["raghavendra.aero@sitmng.ac.in"], "lakshya", "faculty_coordinator", "active", ts(-170)),
        (uid["karthik.saosc@sitmng.ac.in"], "saosc", "club_lead", "active", ts(-120)),
        (uid["nikhil.grad@sitmng.ac.in"], "saosc", "custodian", "active", ts(-300)),
        (uid["ananya.lakshya@sitmng.ac.in"], "lakshya", "club_lead", "active", ts(-120)),
        (uid["rohan.parallax@sitmng.ac.in"], "parallax", "club_lead", "active", ts(-100)),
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

    # 5. Inventory Items across all 3 clubs
    items = [
        # SAOSC Sensors, Actuators & Flight Controllers
        ("saosc", "SAOSC-FC-01", "Pixhawk 6C Flight Controller (PM02)", "Flight Controller", "returnable", 4, 3, "units", "Rack A1 — Avionics Drawer", "Good", "STM32H743, Triple-redundant IMU, ArduPilot/PX4 ready", "https://docs.px4.io", 1, 0, ts(-5)),
        ("saosc", "SAOSC-IMU-04", "MPU-6050 6-DOF Gyro/Accelerometer", "Sensor", "returnable", 12, 10, "modules", "Bin B2 — Sensors Shelf", "Good", "I2C 3.3V-5V, +/-16g accelerometer, +/-2000 deg/s gyro", "", 1, 0, ts(-4)),
        ("saosc", "SAOSC-GPS-02", "Here3+ CAN GNSS GPS Module", "Sensor", "returnable", 3, 2, "units", "Rack A2 — Navigation Case", "Good", "u-blox M8P RTK capable, DroneCAN interface, built-in compass", "", 0, 0, ts(-3)),
        ("saosc", "SAOSC-LID-01", "Benewake TFmini-S LiDAR Rangefinder", "Sensor", "returnable", 5, 4, "units", "Bin B4 — Optical Sensors", "Good", "0.1m to 12m range, UART/I2C, precision altitude hold", "", 1, 0, ts(-6)),
        ("saosc", "SAOSC-PIT-03", "MS4525DO Digital Pitot Airspeed Sensor", "Sensor", "returnable", 4, 4, "kits", "Bin B5 — Fixed-Wing Pitot Box", "Needs Calibration", "Differential pressure I2C sensor with CNC Pitot tube", "", 1, 0, ts(-2)),
        ("saosc", "SAOSC-ACT-07", "EMAX 2212 935KV Brushless Motor + 30A ESC Set", "Actuator", "returnable", 8, 6, "sets", "Rack C1 — Propulsion Bin", "Good", "Matched 4-in-1 competition quadcopter motor + BLHeli ESC kit", "", 1, 0, ts(-7)),
        ("saosc", "SAOSC-SRV-11", "MG996R High-Torque Metal Gear Servo", "Actuator", "returnable", 16, 14, "units", "Bin C3 — Control Surfaces", "Good", "10 kg-cm torque @ 6V, aileron/elevator control", "", 1, 0, ts(-1)),
        ("saosc", "SAOSC-TX-02", "RadioMaster TX16S ELRS Transmitter", "Radio & Telemetry", "returnable", 3, 2, "units", "Cabinet D1 — Locked Radio Case", "Good", "EdgeTX open-source firmware, 2.4GHz ExpressLRS internal module", "", 0, 0, ts(-4)),
        # Lakshya Equipment + Consumables + Controlled Stock
        ("lakshya", "LAK-DAQ-01", "Static-Fire 50kg Load Cell + HX711 DAQ Rig", "Test Instrumentation", "returnable", 2, 1, "rigs", "Bay L1 — Static Test Cabinet", "Good", "1000 Hz thrust-curve capture with shielded armored cable", "", 0, 1, ts(-5)),
        ("lakshya", "LAK-ALT-03", "Dual-Deployment Rocket Flight Altimeter", "Avionics", "returnable", 4, 4, "units", "Drawer L2 — Rocket Avionics", "Good", "Barometric + 16G accel apogee detection, pyro channels", "", 0, 0, ts(-8)),
        ("lakshya", "LAK-FIL-05", "Carbon-Fiber PETG 3D Print Filament (1kg)", "Consumable", "consumable", 10, 7, "spools", "Drybox L3 — Additive Lab", "Good", "1.75mm CF-PETG for sounding rocket nose cones & fin cans", "", 0, 0, ts(-2)),
        ("lakshya", "LAK-PRG-02", "KNSB Propellant Lab Precursor Kit (Controlled)", "Controlled Propellant", "controlled", 6, 4, "batches", "Safety Vault L0 — Faculty Key", "Good", "Strictly logged static-fire educational propellant batch; Faculty sign-off mandatory", "", 0, 1, ts(-9)),
        # Aero Parallax XR Gear
        ("parallax", "PAR-VR-01", "Meta Quest 3 VR Headset (512GB) — Rig A", "XR Headset", "xr_rig", 1, 1, "unit", "XR Locker P1 — Charging Dock", "Good", "Mixed-reality passthrough, dual Touch Plus controllers, elite strap", "", 0, 0, ts(-1)),
        ("parallax", "PAR-VR-02", "Meta Quest 3 VR Headset (512GB) — Rig B", "XR Headset", "xr_rig", 1, 1, "unit", "XR Locker P2 — Charging Dock", "Good", "Loaded with SIT Turbofan Disassembly & Cockpit Trainer APKs", "", 0, 0, ts(-1)),
        ("parallax", "PAR-WS-01", "RTX 4070 Aerospace XR Workstation", "GPU Workstation", "xr_rig", 1, 1, "station", "Lab 305 — Desk 01", "Good", "Unity 6, Unreal Engine 5, Blender, OpenXR link tether", "", 0, 0, ts(-2)),
    ]
    conn.executemany(
        """
        INSERT INTO inventory_items (club_slug, asset_tag, name, category, item_type, total_qty, available_qty, unit, bin_location, condition_status, specs, datasheet_url, allow_non_member_borrow, requires_faculty_signoff, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        items,
    )

    item_id = {
        row["asset_tag"]: row["id"]
        for row in conn.execute("SELECT id, asset_tag FROM inventory_items").fetchall()
    }

    # 6. Inventory Issue/Return Transactions (including 1 overdue item so HOD escalation & No-Dues work immediately!)
    transactions = [
        # Active on-time loan
        (item_id["SAOSC-FC-01"], "saosc", "issue", "Karthik Nayak", "4SN23AE014", "karthik.saosc@sitmng.ac.in", 1, 1, "Garuda-X4 Autonomous Waypoint Tuning", uid["nikhil.grad@sitmng.ac.in"], ts(-3), dstr(4), "issued", None, None, None, "Issued with GPS mast & power module."),
        # Overdue loan (shows up in HOD Overdue Escalations & No-Dues report!)
        (item_id["SAOSC-IMU-04"], "saosc", "issue", "Meghana Bhat", "4SN24AE018", "meghana.student@sitmng.ac.in", 0, 2, "5th Sem Aircraft Stability Mini-Project", uid["karthik.saosc@sitmng.ac.in"], ts(-14), dstr(-5), "issued", None, None, None, "Approved non-member departmental project loan."),
        # Active GPS loan
        (item_id["SAOSC-GPS-02"], "saosc", "issue", "Nikhil Hegde", "4SN22AE021", "nikhil.grad@sitmng.ac.in", 1, 1, "SAE Aero Autonomous Drop Calibration", uid["karthik.saosc@sitmng.ac.in"], ts(-2), dstr(5), "issued", None, None, None, "Verified CAN connector intact."),
        # Returned historical audit entry
        (item_id["SAOSC-LID-01"], "saosc", "issue", "Karthik Nayak", "4SN23AE014", "karthik.saosc@sitmng.ac.in", 1, 1, "Indoor Hover Altitude Hold Bench Test", uid["nikhil.grad@sitmng.ac.in"], ts(-18), dstr(-12), "returned", ts(-13), uid["nikhil.grad@sitmng.ac.in"], "Good", "Returned clean, optical lens inspected."),
        # Active LiDAR loan
        (item_id["SAOSC-LID-01"], "saosc", "issue", "Rohan Kulal", "4SN24AE029", "rohan.parallax@sitmng.ac.in", 0, 1, "AR Obstacle Mapping Cross-Club Demo", uid["karthik.saosc@sitmng.ac.in"], ts(-1), dstr(6), "issued", None, None, None, "Cross-club demo with Aero Parallax."),
        # Active Motor set loan
        (item_id["SAOSC-ACT-07"], "saosc", "issue", "Nikhil Hegde", "4SN22AE021", "nikhil.grad@sitmng.ac.in", 1, 2, "Thrust Bench Characterization for Inter-College Race", uid["karthik.saosc@sitmng.ac.in"], ts(-4), dstr(3), "issued", None, None, None, "All 8 bullet connectors checked."),
        # Active Servo loan
        (item_id["SAOSC-SRV-11"], "saosc", "issue", "Karthik Nayak", "4SN23AE014", "karthik.saosc@sitmng.ac.in", 1, 2, "Zephyr-FW Aileron Hinge Upgrade", uid["nikhil.grad@sitmng.ac.in"], ts(-2), dstr(5), "issued", None, None, None, "Horns and screws included."),
        # Active Radio loan
        (item_id["SAOSC-TX-02"], "saosc", "issue", "Karthik Nayak", "4SN23AE014", "karthik.saosc@sitmng.ac.in", 1, 1, "Weekend Field Flight Training — SIT Ground", uid["nikhil.grad@sitmng.ac.in"], ts(-1), dstr(2), "issued", None, None, None, "Battery charged to 8.2V."),
        # Lakshya active DAQ loan
        (item_id["LAK-DAQ-01"], "lakshya", "issue", "Ananya Shetty", "4SN23AE007", "ananya.lakshya@sitmng.ac.in", 1, 1, "Lakshya-SR2 Static Thrust Stand Calibration", uid["raghavendra.aero@sitmng.ac.in"], ts(-2), dstr(5), "issued", None, None, None, "Faculty signed off calibration run."),
        # Lakshya consumable deduction
        (item_id["LAK-FIL-05"], "lakshya", "consume", "Ananya Shetty", "4SN23AE007", "ananya.lakshya@sitmng.ac.in", 1, 3, "Printed Ogive Nose Cones & Fin Cans for SR2", uid["ananya.lakshya@sitmng.ac.in"], ts(-6), None, "consumed", ts(-6), uid["ananya.lakshya@sitmng.ac.in"], "Good", "3 spools logged against Mission LAK-SR2."),
        # Lakshya controlled propellant batch deduction
        (item_id["LAK-PRG-02"], "lakshya", "consume", "Ananya Shetty", "4SN23AE007", "ananya.lakshya@sitmng.ac.in", 1, 2, "Supervised Static-Fire Test #04 (Cleared by Faculty)", uid["raghavendra.aero@sitmng.ac.in"], ts(-10), None, "consumed", ts(-10), uid["raghavendra.aero@sitmng.ac.in"], "Good", "Supervised burn completed safely; thrust curve archived."),
    ]
    conn.executemany(
        """
        INSERT INTO inventory_transactions (item_id, club_slug, tx_type, borrower_name, borrower_usn, borrower_email, is_club_member, quantity, purpose, issued_by, issued_at, due_date, status, returned_at, returned_to, return_condition, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        transactions,
    )

    # 7. Lab Progress Posts (Aggregated on Root Hub & Alumni Showcase)
    posts = [
        ("saosc", "2nd Place at Coastal Karnataka Autonomous Drone Challenge", "Competition", "Our selected SAOSC squad flew Garuda-X4 through GPS-denied indoor payload delivery and precision landing using open-source ArduPilot + TFmini LiDAR.", "2nd Place · 18 Colleges", uid["karthik.saosc@sitmng.ac.in"], ts(-5)),
        ("lakshya", "Lakshya-SR2 3D-Printed Sounding Rocket Completes Static Fire #04", "Propulsion Test", "Achieved 142 N peak thrust over 2.4s burn duration with zero nozzle erosion on the carbon-fiber PETG fin can and phenolic liner assembly.", "142 N Peak Thrust", uid["ananya.lakshya@sitmng.ac.in"], ts(-8)),
        ("parallax", "Interactive VR Turbofan Cutaway Deployed for 5th-Sem Propulsion Lab", "XR Milestone", "Over 60 aeronautical students stepped inside an interactive high-bypass turbofan stage on Quest 3 to inspect compressor blades and combustion flow.", "60+ Students Trained", uid["rohan.parallax@sitmng.ac.in"], ts(-3)),
        ("saosc", "Hands-On RC Foam-Trainer Build Workshop Completed", "Workshop", "SAOSC senior custodians trained 24 juniors on wing airfoil hot-wire cutting, CG balancing, servo linkages, and buddy-box flight testing.", "24 Students · 4 Airframes", uid["nikhil.grad@sitmng.ac.in"], ts(-16)),
        ("lakshya", "SIT-CanSat Mark III Telemetry Ground Station Validated at 1.8 km", "Avionics", "LoRa 433 MHz packet telemetry achieved 98.6% reception with live pressure, altitude, and gyroscope plotting during hill-drop trials.", "98.6% Packet Lock", uid["ananya.lakshya@sitmng.ac.in"], ts(-12)),
    ]
    conn.executemany(
        """
        INSERT INTO lab_progress_posts (club_slug, title, category, summary, metrics_badge, author_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        posts,
    )

    # 8. Alumni Non-Monetary Contributions (Workshops, Tech Talks, Design Reviews — NO MONEY!)
    contributions = [
        ("saosc", uid["sanjana.alumni@uavtech.in"], "Sanjana Pai", "sanjana.alumni@uavtech.in", 2021, "AeroDynamics India", "Hands-On Workshop", "Tuning ArduPilot PID Loops & EKF3 Sensor Fusion on Custom Quads", "Practical bench-to-field workshop covering flight log analysis in Mission Planner, notch filtering for vibration suppression, and safe autonomous waypoint transitions.", "Hybrid", dstr(12), "3 Hours", "Bring laptop with Mission Planner installed; open to SAOSC & interested Aero students.", 35, "approved", uid["hod.aero@sitmng.ac.in"], "Approved by HOD; Lab 104 + SIT Flight Ground reserved.", "", 1, ts(-9)),
        ("lakshya", uid["deepak.alumni@aerospace.in"], "Deepak M. K.", "deepak.alumni@aerospace.in", 2019, "Lakshya Space", "Tech Talk / Guest Lecture", "From Student CanSats to Orbital CubeSat Systems Engineering", "Interactive technical lecture sharing mission budgeting, thermal/structural margins, and real startup lessons from SIT's own aerospace alumni.", "On-Campus at SIT", dstr(18), "2 Hours", "Open to all Aeronautical Engineering students and Lakshya members.", 80, "approved", uid["hod.aero@sitmng.ac.in"], "Scheduled in Seminar Hall 2.", "", 1, ts(-7)),
        ("parallax", uid["varun.alumni@xrflight.io"], "Varun Acharya", "varun.alumni@xrflight.io", 2022, "SkySim Labs", "Project Design Review", "Critique & Optimization of SIT VR Jet Engine & Cockpit Modules", "Live design review walking through draw-call budgeting, comfortable 90Hz VR frame pacing, and tactile cockpit interactions for aeronautical trainees.", "Live Online", dstr(22), "2 Hours", "Aero Parallax selected members with Unity scenes ready.", 20, "pending", None, "", "", 1, ts(-2)),
        ("lakshya", uid["deepak.alumni@aerospace.in"], "Deepak M. K.", "deepak.alumni@aerospace.in", 2019, "Lakshya Space", "Competition Mock Jury", "Pre-Launch Readiness Review for SIT-CanSat Mark II", "Conducted a rigorous 3-hour NASA-style Flight Readiness Review (FRR), catching a parachute reefing snag before inter-college launch.", "On-Campus at SIT", dstr(-45), "3 Hours", "Lakshya CanSat sub-team", 25, "completed", uid["hod.aero@sitmng.ac.in"], "Outstanding alumni mentorship session.", "Helped team achieve clean dual-stage parachute recovery at 650m apogee.", 1, ts(-60)),
        ("saosc", uid["sanjana.alumni@uavtech.in"], "Sanjana Pai", "sanjana.alumni@uavtech.in", 2021, "AeroDynamics India", "Tech Talk / Guest Lecture", "Transitioning from RC Hobby Drones to DGCA-Compliant Autonomous UAVs", "Covered real-world avionics redundancy, fail-safe geofencing, and career pathways in Indian UAV engineering.", "Live Online", dstr(-30), "1.5 Hours", "Open to SIT Aeronautical students", 60, "completed", uid["hod.aero@sitmng.ac.in"], "Recorded for SAOSC wiki.", "54 students attended; 3 mini-projects adopted redundant power architecture.", 1, ts(-40)),
    ]
    conn.executemany(
        """
        INSERT INTO alumni_contributions (club_slug, alumni_user_id, alumni_name, alumni_email, alumni_batch, alumni_org, contribution_type, title, abstract, delivery_mode, proposed_date, duration_hours, prerequisites, max_seats, status, approved_by, review_note, impact_summary, non_monetary_confirmed, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        contributions,
    )

    # Seed a few workshop registrations for upcoming approved sessions
    first_approved = conn.execute(
        "SELECT id FROM alumni_contributions WHERE status = 'approved' ORDER BY id LIMIT 1"
    ).fetchone()
    if first_approved:
        conn.executemany(
            """
            INSERT INTO workshop_registrations (contribution_id, student_name, usn, email, registered_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            [
                (first_approved["id"], "Karthik Nayak", "4SN23AE014", "karthik.saosc@sitmng.ac.in", ts(-4)),
                (first_approved["id"], "Meghana Bhat", "4SN24AE018", "meghana.student@sitmng.ac.in", ts(-2)),
            ],
        )

    # 9. Lab Expertise Needs Board (Pull-based non-monetary requests for Alumni)
    needs = [
        ("saosc", "ArduPlane Fixed-Wing Autonomous Takeoff & Landing Review", "Project Design Review", "Looking for an alumnus with fixed-wing UAV experience for a 90-minute review of our airspeed calibration and launch parameters before the spring competition.", "Next Month", "open", "", uid["karthik.saosc@sitmng.ac.in"], ts(-5)),
        ("lakshya", "Solid Rocket Nozzle Throat Sizing & Thermal Liner Workshop", "Hands-On Workshop", "Seeking an alumnus in propulsion or thermal analysis to guide our 3D-printed sounding rocket team on graphite/phenolic nozzle throat calculations.", "Upcoming Semester", "open", "", uid["ananya.lakshya@sitmng.ac.in"], ts(-4)),
        ("parallax", "WebXR & Digital Twin Integration for Wind-Tunnel Airflow Data", "Tech Talk / Guest Lecture", "Would love an alumnus working in CFD or XR visualization to show how Ansys/OpenFOAM streamlines can be exported cleanly into browser-based AR/VR.", "Flexible (Online)", "open", "", uid["rohan.parallax@sitmng.ac.in"], ts(-2)),
        ("saosc", "LiPo Safety & Field Telemetry Best Practices", "Tech Talk / Guest Lecture", "Practical talk for newly inducted SAOSC juniors on battery health, range checks, and failsafe testing.", "Completed", "matched", "Sanjana Pai (Batch 2021)", uid["karthik.saosc@sitmng.ac.in"], ts(-25)),
    ]
    conn.executemany(
        """
        INSERT INTO expertise_needs (club_slug, title, contribution_type, description, target_timeframe, status, matched_alumni_name, posted_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        needs,
    )

    # 10. SAOSC Fleet & Flight Logs
    fleet = [
        ("SAOSC-UAV-01", "Garuda-X4 Autonomous Quad", "Quadcopter (450mm Carbon)", "ArduPilot 4.5 (Pixhawk 6C)", "Flight Ready", 24, "Completed 14-min autonomous waypoint grid + LiDAR precision land.", "Coastal Karnataka Drone Challenge", ts(-2)),
        ("SAOSC-RC-02", "Zephyr-FW Foam Trainer", "Fixed-Wing Trainer (1.4m)", "ArduPlane / Manual Buddy-Box", "In Maintenance", 41, "Replacing right aileron MG996R servo horn after crosswind landing.", "Junior Pilot Induction Batch", ts(-1)),
        ("SAOSC-FPV-03", "Vayu-5 Micro Racer", "5-inch Freestyle/Race Quad", "Betaflight 4.5 + ELRS 2.4GHz", "Flight Ready", 19, "PID tuned for low propwash; ready for inter-college gate timing.", "NITK / Regional Inter-College Race", ts(-4)),
    ]
    conn.executemany(
        """
        INSERT INTO saosc_fleet (callsign, aircraft_name, platform_type, flight_stack, status, battery_cycles, last_flight_note, competition_target, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        fleet,
    )

    # 11. Lakshya Missions, Safety Clearances & 3D Print Queue
    missions = [
        ("LAK-SR2", "Lakshya-SR2 Sounding Rocket", "3D-Printed Sounding Rocket", "Solid KNSB Motor + Dual-Deploy Chute", "Static Fire Qualified", 78, "Target Apogee: 850 m", "Static Fire #04 logged 142 N peak thrust; preparing range safety dossier.", "Cleared for Assembly", ts(-4)),
        ("LAK-CS3", "SIT-CanSat Mark III", "CanSat Telemetry Payload", "BMP388 + IMU + 433MHz LoRa + Autogyro", "Field Drop Testing", 65, "1.8 km Live Telemetry", "Hill-drop verified 98.6% packet lock; tuning descent rate to 7.5 m/s.", "Cleared", ts(-3)),
        ("LAK-CUB1", "Lakshya-1U CubeSat Engineering Model", "1U CubeSat Bus", "3D-Printed Frame + Solar EPS + Cold-Gas Study", "CAD & Thermal Design", 42, "10x10x10 cm Mass < 1.2 kg", "Completed aluminum/PETG mock chassis fit-check and EPS power budget.", "Design Phase", ts(-6)),
    ]
    conn.executemany(
        """
        INSERT INTO lakshya_missions (code, mission_name, vehicle_type, propulsion_or_payload, stage, progress_pct, target_metric, latest_test_log, safety_status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        missions,
    )

    clearances = [
        ("LAK-SR2", "Static-Fire Test #05 — Nozzle Convergence Verification", "Solid KNSB Educational Batch (85g)", "Ananya Shetty", "4SN23AE007", "30m blast perimeter, remote electric ignition interlock, CO2 extinguisher staged, safety goggles & Nomex gloves verified.", "pending", None, "", ts(-1)),
        ("LAK-SR2", "Static-Fire Test #04 — Baseline Thrust Curve", "Solid KNSB Educational Batch (75g)", "Ananya Shetty", "4SN23AE007", "Faculty supervisor present on site, load cell zeroed, wind < 8 knots, remote trigger tested.", "approved", uid["raghavendra.aero@sitmng.ac.in"], "Approved and supervised on SIT Test Pad.", ts(-11)),
    ]
    conn.executemany(
        """
        INSERT INTO lakshya_safety_clearances (mission_code, activity_title, propellant_class, submitted_by_name, submitted_by_usn, checklist_summary, status, approved_by, decision_note, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        clearances,
    )

    print_jobs = [
        ("SR2 Ogive Nose Cone v4.2", "LAK-SR2", "CF-PETG", 185, "Ananya Shetty", "4SN23AE007", "Printing", ts(-1)),
        ("CanSat Autogyro Rotor Hub", "LAK-CS3", "PLA+", 62, "Ananya Shetty", "4SN23AE007", "Queued", ts(0)),
        ("1U CubeSat Rail Bracket Set", "LAK-CUB1", "PETG", 110, "Ananya Shetty", "4SN23AE007", "Completed", ts(-4)),
    ]
    conn.executemany(
        """
        INSERT INTO lakshya_print_jobs (part_name, mission_code, material, estimated_grams, requester_name, requester_usn, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        print_jobs,
    )

    # 12. Aero Parallax XR Bookings & 3D Asset Library
    bookings = [
        ("Meta Quest 3 VR Headset — Rig A", "PAR-VR-01", dstr(1), "10:00 - 12:00", "Rohan Kulal", "4SN24AE029", "Testing Turbofan Blade Disassembly Hand-Tracking", "Confirmed", ts(-1)),
        ("RTX 4070 Aerospace XR Workstation", "PAR-WS-01", dstr(1), "14:00 - 16:00", "Rohan Kulal", "4SN24AE029", "Baking Wind-Tunnel Streamline Shaders for WebXR", "Confirmed", ts(-1)),
    ]
    conn.executemany(
        """
        INSERT INTO parallax_xr_bookings (rig_name, asset_tag, booking_date, time_slot, student_name, usn, project_purpose, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        bookings,
    )

    xr_assets = [
        ("High-Bypass Turbofan Cutaway", "turbofan", "Propulsion Visualization", "WebXR + Unity", "Interactive cutaway showing fan intake, multi-stage axial compressor, combustor ring, and exhaust nozzle.", "5th Sem — Aircraft Propulsion", ts(-14)),
        ("NACA 2412 Cambered Airfoil & Lift Field", "airfoil", "Aerodynamics Lab", "WebGL / Three-Free Canvas", "Visualizes upper/lower surface camber, chord line, and laminar boundary flow streamlines across angle of attack.", "4th Sem — Aerodynamics I", ts(-10)),
        ("1U CubeSat Structural Bus & Deployables", "cubesat", "Space Systems VR", "WebXR + Lakshya Collab", "Joint Aero Parallax × Lakshya interactive 1U satellite structure with deployable solar arrays and comms antenna.", "7th Sem — Space Mechanics", ts(-5)),
    ]
    conn.executemany(
        """
        INSERT INTO parallax_assets (title, model_key, category, engine, summary, course_tag, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        xr_assets,
    )
