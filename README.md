# Avartan — Orbital Cycle of Aeronautical Discovery & Mentorship

**Department of Aeronautical Engineering, Srinivas Institute of Technology (SIT), Mangaluru**  
*Unified multi-subdomain platform uniting **SAOSC**, **Srinivas Lakshya Innovation Centre**, and **Aero Parallax** under a single institutional roof.*

> **Why Avartan (आवर्तन)?** In orbital mechanics, *Avartan* denotes a complete orbital revolution; in Indian classical tradition, it is the returning cycle where every journey comes back faithfully to elevate its origin—mirroring graduating lab members returning full circle as non-monetary alumni mentors.

---

## Subdomain Architecture

One zero-dependency Python 3 + SQLite application dynamically serves the departmental hub, all three club subdomains, and the dedicated alumni portal via HTTP `Host`-header routing (with clean path-based switching for effortless local browsing):

| Domain / Subdomain | Local Dev URL | Purpose |
| :--- | :--- | :--- |
| **`avartan.in`** | `http://localhost:8080` | **Avartan Hub** — Live progress across all 3 labs, Department Pulse, Non-Monetary Alumni Workshop Circle, Selective Club Applications, HOD Command Center |
| **`saosc.avartan.in`** | `http://saosc.localhost:8080` (or `/saosc`) | **SAOSC** — Open-source drones & RC planes, **Digital Sensor Logbook & QR Stickers**, drone fleet tracker, workshops & competitions |
| **`lakshya.avartan.in`** | `http://lakshya.localhost:8080` (or `/lakshya`) | **Srinivas Lakshya Innovation Centre** — CubeSats, CanSats, 3D-printed rockets, hybrid returnable/consumable/controlled stock, Faculty safety sign-off gate, 3D print queue |
| **`parallax.avartan.in`** | `http://parallax.localhost:8080` (or `/parallax`) | **Aero Parallax** — Interactive in-browser **3D Aerospace Studio** (Turbofan Cutaway, NACA 2412 Airfoil, 1U CubeSat), XR headset & GPU workstation time-slot booking |
| **`alumni.avartan.in`** | `http://alumni.localhost:8080` (or `/alumni`) | **Alumni Portal** — Alumni Directory, 1-to-1 Mentorship, HOD-Moderated Q&A, In-Kind Components (`AVT-SHP-*`), Careers, R&D, **Design Challenges (`AVT-CHL-*`)**, **Aerospace Playbooks (`AVT-PLB-*`)**, Orbital Honour Roll |

---

## Key Institutional Features

1. **Strictly Non-Monetary Alumni Contribution Provision (Zero Financial Solicitation):**
   - **Existing & Implemented Pathways (Zero Money, Zero-Retype `AVT-ALM-` / USN Identity)**:
     - **In-Kind Hardware Contributions**: Direct physical hardware pledges and voluntary shipments addressed exclusively to the Head of Department with compulsory vendor purchase bills (`AVT-SHP-*` tracking receipts) and serialized lab induction (`AVT-HON-*` Badges of Honour).
     - **Technical Sessions, Expertise Needs & R&D**: Hands-On Workshops, Tech Talks, Design Reviews, Mock Juries, Lab Expertise Needs Board, and Departmental R&D Collaborations.
     - **1-to-1 Mentorship, HOD-Moderated Q&A & Careers**: Inspiring Alumni Directory, 1-to-1 mentorship requests, HOD-moderated Q&A board, and non-monetary internships/referrals linked to student verified portfolios & SITMNG IDT discoveries.
     - **Alumni Design Challenges (`AVT-CHL-*`)**: Alumni publish scoped engineering problems with evaluation criteria and deliverable formats; students submit solutions by USN (1 submission per USN per challenge); alumni/HOD endorse standout work directly into students' verified `Research & Testing` recruiter dossiers.
     - **Aerospace Playbooks (`AVT-PLB-*`)**: Structured, searchable technical guides and checklists contributed by alumni across `Flight Test & Avionics`, `Propulsion & Static Fire`, `CAD, FEA & CFD`, `XR & Simulation`, and `Careers & GATE/MS`, with student helpfulness votes and Honour Roll recognition.
   - **Recommended Future Non-Monetary Alumni Avenues**:
     1. **Dossier / SOP Clinic** — Structured async Statement-of-Purpose, CV, and GATE/MS portfolio critiques for final-year applicants.
     2. **Campus Lab Immersion & Alumni Office Hours** — Scheduled recurring hybrid/in-person lab walkthroughs and 1-to-1 mentoring blocks at Labs 104, 202, and 305.
     3. **External Facility / Wind-Tunnel Access Passes** — Alumni-sponsored industry/research lab testbed visits and external wind-tunnel/anechoic/flight-range observation slots.
     4. **Mock Competition Jury & NAAC/NBA Advisory Panel** — Pre-competition Flight Readiness Review (FRR) mock juries and curriculum/accreditation industry feedback panels.
     5. **Sanitized Telemetry / CAD Library Sharing** — Anonymized non-proprietary flight logs, open-source CFD/FEA benchmark meshes, and CAD reference assemblies for student validation.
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

Open **`http://localhost:8080`** in your browser (or visit `http://saosc.localhost:8080`, `http://lakshya.localhost:8080`, `http://parallax.localhost:8080`, `http://alumni.localhost:8080` directly).

### Trial Accounts (Password for all: `avartan2026`)
Sign in using either **Email** or **USN / Faculty ID** (or use **Sign In / Role Preview** in the top bar):

| Account Type | Name | Email | USN / ID | Access Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Faculty / HOD (Sole Coordinator)** | **Dr. Praveen Shenoy** | `hod.aero@sitmng.ac.in` | `FAC-AERO-01` | Sole Faculty Coordinator & HOD across SAOSC, Lakshya & Aero Parallax; unlocks all Lab Vaults, approves safety & alumni sessions, runs Batch Handover & No-Dues |
| **Student — SAOSC Lead** | Karthik Nayak | `karthik.saosc@sitmng.ac.in` | `4SN23AE014` | Unlocks SAOSC Lab Vault, issues/returns serialized sensors, logs verified contributions |
| **Student — SAOSC Member** | Shreya Poojary | `shreya.saosc@sitmng.ac.in` | `4SN24AE032` | Unlocks SAOSC Lab Vault (member view), publishes flyers/photos; Parallax member |
| **Student — Lakshya Lead** | Ananya Shetty | `ananya.lakshya@sitmng.ac.in` | `4SN23AE007` | Unlocks Lakshya Lab Vault, manages 3D print queue, submits static-fire safety checklists |
| **Student — Lakshya Member** | Aditya Kini | `aditya.lakshya@sitmng.ac.in` | `4SN24AE004` | Unlocks Lakshya Lab Vault (member view), submits 3D print jobs & flyers |
| **Student — Parallax Lead** | Rohan Kulal | `rohan.parallax@sitmng.ac.in` | `4SN24AE029` | Manages Aero Parallax XR inventory, books VR headsets & GPU workstations |
| **Student — Graduating Senior** | Nikhil Hegde | `nikhil.grad@sitmng.ac.in` | `4SN22AE021` | Outgoing Batch 2026 SAOSC custodian (great for testing Annual Batch Handover) |
| **Student — General (Non-Member)** | Meghana Bhat | `meghana.student@sitmng.ac.in` | `4SN24AE018` | Non-member student (Vault locked; can apply to join clubs & RSVP to workshops) |
| **Verified Alumni (In-Kind & Mentorship)** | Deepak M. K. | `deepak.alumni@aerospace.in` | `4SN15AE011` | Proposes non-monetary workshops/tech talks, Design Challenges, Playbooks & volunteers on Lab Expertise Needs |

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
Once you have a domain (e.g., `avartan.in`), in Render -> **Settings -> Custom Domains**, add all five hosts to this **single** Web Service (Render provisions free HTTPS certificates automatically):
- `avartan.in`
- `saosc.avartan.in`
- `lakshya.avartan.in`
- `parallax.avartan.in`
- `alumni.avartan.in`

Then add one environment variable `COOKIE_DOMAIN` = `.avartan.in` so sign-in sessions persist smoothly across all subdomains.

> **SQLite Persistence Note:** On Render's **Free** tier, the filesystem resets when the service sleeps/redeploys (and auto-re-seeds cleanly). When ready to store permanent student sensor logbooks in production, either attach a **Render Persistent Disk** (`/var/data` with `DB_PATH=/var/data/avartan.db` on Starter plan) or point to a managed PostgreSQL database.

## Alternative Self-Hosting (Campus Server / Docker)

- **Campus Server / Cloud VM:** Use `deploy/Dockerfile` and `deploy/nginx.conf` with wildcard DNS (`A` records for `avartan.in` and `*.avartan.in`) and wildcard TLS via Let's Encrypt.
- Database persists automatically in `data/avartan.db` (SQLite WAL mode).
