# Avartan — Orbital Cycle of Aeronautical Discovery & Mentorship

**Department of Aeronautical Engineering, Srinivas Institute of Technology (SIT), Mangaluru**  
*Unified multi-subdomain platform uniting **SAOSC**, **Srinivas Lakshya Innovation Centre**, and **Aero Parallax** under a single institutional roof.*

> **Why Avartan (आवर्तन)?** In orbital mechanics, *Avartan* denotes a complete orbital revolution; in Indian classical tradition, it is the returning cycle where every journey comes back faithfully to elevate its origin—mirroring graduating lab members returning full circle as non-monetary alumni mentors.

---

## Subdomain Architecture

One zero-dependency Python 3 + SQLite application dynamically serves the departmental hub and all three club subdomains via HTTP `Host`-header routing (with clean path-based switching for effortless local browsing):

| Domain / Subdomain | Local Dev URL | Purpose |
| :--- | :--- | :--- |
| **`avartan.in`** | `http://localhost:8080` | **Avartan Hub** — Live progress across all 3 labs, Non-Monetary Alumni Workshop Circle, Selective Club Applications, HOD Command Center |
| **`saosc.avartan.in`** | `http://saosc.localhost:8080` (or `/saosc`) | **SAOSC** — Open-source drones & RC planes, **Digital Sensor Logbook & QR Stickers**, drone fleet tracker, workshops & competitions |
| **`lakshya.avartan.in`** | `http://lakshya.localhost:8080` (or `/lakshya`) | **Srinivas Lakshya Innovation Centre** — CubeSats, CanSats, 3D-printed rockets, hybrid returnable/consumable/controlled stock, Faculty safety sign-off gate, 3D print queue |
| **`parallax.avartan.in`** | `http://parallax.localhost:8080` (or `/parallax`) | **Aero Parallax** — Interactive in-browser **3D Aerospace Studio** (Turbofan Cutaway, NACA 2412 Airfoil, 1U CubeSat), XR headset & GPU workstation time-slot booking |

---

## Key Institutional Features

1. **Strictly Non-Monetary Alumni Contribution Provision (Zero Financial Solicitation):**
   - Alumni contribute **exclusively through technical knowledge**: Hands-On Workshops, Tech Talks / Guest Lectures, Project Design Reviews, Competition Mock Juries, and Industry Problem Statements.
   - **Lab Expertise Needs Board**: Clubs post exact skills/topics needed; alumni click **Volunteer to Conduct** to match and queue a session for HOD approval.
   - **HOD Approval -> Free Student RSVP -> Alumni Impact Wall**: Approved sessions open for free student seat registration and are archived on the Impact Wall once delivered.
2. **Digital Sensor & Hardware Logbook (Replaces Physical Register):**
   - Mobile-friendly **10-Second QR Asset Lookup** + built-in **ISO QR Code Sticker & Printable Sheet Generator** (works 100% offline).
   - Strict Custodian-only issue/return controls, non-member USN borrowing policy flags, Faculty sign-off enforcement for controlled propellant stock, overdue escalation, and full chain-of-custody audit trail.
3. **Curated ("Selected Few") Membership & Annual Batch Handover:**
   - Scoped RBAC (`HOD / Super Admin` -> `Faculty Coordinator` -> `Club Lead` -> `Lab Custodian` -> `Selected Member` -> `Student` -> `Verified Alumni`).
   - **Annual Batch Graduation Handover**: HOD executes one-click handover that checks No-Dues, revokes outgoing student custodian access, and automatically converts graduating members into **Verified Alumni Mentors** tagged with their club.
4. **Semester-End Lab Clearance ("No-Dues") & NAAC/NBA Annual Summary:**
   - Filter clearance status by USN (`CLEARED`, `PENDING RETURN`, `HOLD — OVERDUE`) and download CSV or print official sheets.

---

## Quick Start (Zero External Dependencies)

Requires only **Python 3.9+** (standard library + built-in `sqlite3`). No `npm`, no `pip install`, and no external CDNs required.

```bash
python3 server.py
```

Open **`http://localhost:8080`** in your browser (or visit `http://saosc.localhost:8080`, `http://lakshya.localhost:8080`, `http://parallax.localhost:8080` directly).

### Demo Accounts (Password: `avartan2026`)
Use **Sign In / Role Preview** in the top bar for instant 1-click switching across roles:
- **Dr. Praveen Shenoy** (`hod.aero@sitmng.ac.in`) — HOD / Super Admin across all 3 clubs
- **Prof. Raghavendra Rao** (`raghavendra.aero@sitmng.ac.in`) — Faculty Coordinator (Lakshya safety & alumni approvals)
- **Karthik Nayak** (`karthik.saosc@sitmng.ac.in` / `4SN23AE014`) — SAOSC Lead & Lab Custodian
- **Ananya Shetty** (`ananya.lakshya@sitmng.ac.in` / `4SN23AE007`) — Lakshya Lead & Custodian
- **Rohan Kulal** (`rohan.parallax@sitmng.ac.in` / `4SN24AE029`) — Aero Parallax XR Lead
- **Meghana Bhat** (`meghana.student@sitmng.ac.in` / `4SN24AE018`) — General Aeronautical Student (Non-Member)
- **Deepak M. K.** (`deepak.alumni@aerospace.in`) — Verified SIT Alumnus

> In production, set `DISABLE_DEMO_LOGIN=1` to disable 1-click demo role switching and require password authentication.

---

## Running Automated Tests

```bash
python3 -m unittest discover -s tests -v
```

## Deploying to Render (Recommended — Free Tier Ready)

This repository includes a ready-to-use **`render.yaml`** Blueprint configured for the **Singapore** region (lowest latency for Mangaluru / India), automatic `0.0.0.0:$PORT` binding, `/api/health` checks, and HTTPS-safe session cookies.

### Option A — 1-Click Render Blueprint (Fastest)
1. Push this repository to **GitHub** (e.g., `avartan-sit`).
2. Log in to [Render](https://dashboard.render.com) -> click **New +** -> **Blueprint**.
3. Select your GitHub repository -> click **Apply**.
4. Render builds in ~15 seconds and publishes your live URL (e.g., `https://avartan-sit.onrender.com`).

### Option B — Manual Render Web Service
1. In Render, click **New +** -> **Web Service** and connect your GitHub repo.
2. Use these settings:
   - **Runtime:** `Python 3`
   - **Region:** `Singapore`
   - **Build Command:** *(leave empty or `pip install -r requirements.txt`)*
   - **Start Command:** `python3 server.py`
   - **Health Check Path:** `/api/health`
3. Under **Environment Variables**:
   - `HOST` = `0.0.0.0`
   - `DISABLE_DEMO_LOGIN` = `0` *(keep `0` while demoing with faculty/leads; change to `1` before going live for students)*

### Connecting Custom Club Subdomains on Render
Once you have a domain (e.g., `avartan.in`), in Render -> **Settings -> Custom Domains**, add all four hosts to this **single** Web Service (Render provisions free HTTPS certificates automatically):
- `avartan.in`
- `saosc.avartan.in`
- `lakshya.avartan.in`
- `parallax.avartan.in`

Then add one environment variable `COOKIE_DOMAIN` = `.avartan.in` so sign-in sessions persist smoothly across all subdomains.

> **SQLite Persistence Note:** On Render's **Free** tier, the filesystem resets when the service sleeps/redeploys (and auto-re-seeds cleanly). When ready to store permanent student sensor logbooks in production, either attach a **Render Persistent Disk** (`/var/data` with `DB_PATH=/var/data/avartan.db` on Starter plan) or point to a managed PostgreSQL database.

## Alternative Self-Hosting (Campus Server / Docker)

- **Campus Server / Cloud VM:** Use `deploy/Dockerfile` and `deploy/nginx.conf` with wildcard DNS (`A` records for `avartan.in` and `*.avartan.in`) and wildcard TLS via Let's Encrypt.
- Database persists automatically in `data/avartan.db` (SQLite WAL mode).
