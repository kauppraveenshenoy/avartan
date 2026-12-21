"""Tier 1: Single-feature functional coverage across all 9 Avartan feature areas."""

from __future__ import annotations

import json
import secrets
import sys
import unittest
from pathlib import Path

if not __package__:
    _root = str(Path(__file__).resolve().parent.parent.parent)
    if _root not in sys.path:
        sys.path.insert(0, _root)

from tests.e2e_suite.compliance import scan_static_frontend_and_docs
from tests.e2e_suite.config import (
    CLUB_SLUGS,
    DEFAULT_PASSWORD,
    REPO_ROOT,
    SEEDED_ASSET_TAGS,
    SEEDED_CODES,
    SEEDED_USERS,
    SUBDOMAIN_CONTEXTS,
    make_sample_pdf_b64,
    make_sample_png_b64,
    milestone_target,
)
from tests.e2e_suite.harness import get_target, isolated_target


class Tier1FeatureTests(unittest.TestCase):
    """Category-partition functional coverage (>=5 test cases per feature area)."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.target = get_target()

    def _actor(self, key: str):
        return self.target.actor(SEEDED_USERS[key]["email"], DEFAULT_PASSWORD)

    def _uid(self, prefix: str) -> str:
        return f"{prefix}-{secrets.token_hex(4).upper()}"

    # ------------------------------------------------------------------
    # Area 1: Subdomain Routing, SPA Shell & Chrome App PWA (6 tests)
    # ------------------------------------------------------------------

    def test_f1_01_host_header_subdomain_routing(self) -> None:
        sess = self.target.session()
        for host, _, expected_ctx in SUBDOMAIN_CONTEXTS:
            resp = sess.get("/api/bootstrap", host=host)
            self.assertEqual(resp.status, 200, f"{host} bootstrap failed")
            self.assertEqual(resp.data["host_context"], expected_ctx)
            html = sess.get("/", host=host)
            self.assertEqual(html.status, 200)
            self.assertIn(f'data-club="{expected_ctx}"', html.text)

    def test_f1_02_path_and_query_routing_precedence(self) -> None:
        sess = self.target.session()
        for _, path, expected_ctx in SUBDOMAIN_CONTEXTS:
            resp = sess.get(f"{path}/" if path != "/" else "/")
            self.assertEqual(resp.status, 200)
            self.assertIn(f'data-club="{expected_ctx}"', resp.text)

        # ?club= overrides Host header
        override = sess.get("/api/bootstrap?club=parallax", host="saosc.avartan.in")
        self.assertEqual(override.status, 200)
        self.assertEqual(override.data["host_context"], "parallax")

    def test_f1_03_pwa_manifest_contract(self) -> None:
        sess = self.target.session()
        resp = sess.get("/manifest.webmanifest")
        self.assertEqual(resp.status, 200)
        self.assertIn("application/manifest+json", resp.headers.get("content-type", ""))
        manifest = json.loads(resp.text)
        self.assertEqual(manifest.get("display"), "standalone")
        self.assertEqual(manifest.get("start_url"), "/?source=chrome_app")
        self.assertGreaterEqual(len(manifest.get("icons", [])), 4)
        self.assertGreaterEqual(len(manifest.get("shortcuts", [])), 5)

    def test_f1_04_service_worker_and_scope_header(self) -> None:
        sess = self.target.session()
        resp = sess.get("/sw.js")
        self.assertEqual(resp.status, 200)
        self.assertEqual(resp.headers.get("service-worker-allowed"), "/")
        self.assertIn("/api/", resp.text)
        self.assertIn("APP_SHELL", resp.text)

    def test_f1_05_favicon_icons_and_health_endpoint(self) -> None:
        sess = self.target.session()
        health = sess.get("/api/health", host="alumni.avartan.in")
        self.assertEqual(health.status, 200)
        self.assertEqual(health.data["status"], "ok")
        self.assertEqual(health.data["host_context"], "alumni")

        fav = sess.get("/favicon.ico")
        self.assertEqual(fav.status, 200)
        self.assertTrue(fav.raw.startswith(b"\x89PNG\r\n\x1a\n"))

        for icon in (
            "/static/icons/icon-192.png",
            "/static/icons/icon-512.png",
            "/static/icons/icon-192-maskable.png",
            "/static/icons/icon-512-maskable.png",
        ):
            res = sess.get(icon)
            self.assertEqual(res.status, 200, f"Missing icon {icon}")
            self.assertTrue(res.raw.startswith(b"\x89PNG\r\n\x1a\n"))

    @milestone_target("M1")
    def test_f1_06_localhost_subdomain_js_hydration_preserved(self) -> None:
        """[M1] Ensure server.py does not corrupt window.__INITIAL_HOST_CLUB__ on *.localhost."""
        sess = self.target.session()
        html = sess.get("/", host="saosc.localhost:8080")
        self.assertEqual(html.status, 200)
        self.assertIn('data-club="saosc"', html.text)
        self.assertIn('window.__INITIAL_HOST_CLUB__ = "saosc"', html.text)

    # ------------------------------------------------------------------
    # Area 2: Zero-Retype Authentication, Sessions & Alumni Registration (6 tests)
    # ------------------------------------------------------------------

    def test_f2_01_login_via_email_usn_and_alumni_code(self) -> None:
        for identifier, expected_email in (
            (SEEDED_USERS["saosc_lead"]["email"], SEEDED_USERS["saosc_lead"]["email"]),
            (SEEDED_USERS["saosc_lead"]["usn"], SEEDED_USERS["saosc_lead"]["email"]),
            (SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"], SEEDED_USERS["alumnus_sanjana"]["email"]),
        ):
            sess = self.target.session()
            resp = sess.post("/api/auth/login", {"identifier": identifier, "password": DEFAULT_PASSWORD})
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.data["user"]["email"], expected_email)
            self.assertIn("avartan_session", sess.cookies_jar)
            raw_cookie = resp.set_cookies[0]
            self.assertIn("HttpOnly", raw_cookie)
            self.assertIn("SameSite=Lax", raw_cookie)

    def test_f2_02_https_secure_cookie_and_logout_revocation(self) -> None:
        sess = self.target.session()
        resp = sess.post(
            "/api/auth/login",
            {"identifier": SEEDED_USERS["lakshya_lead"]["usn"], "password": DEFAULT_PASSWORD},
            headers={"X-Forwarded-Proto": "https"},
        )
        self.assertEqual(resp.status, 200)
        self.assertIn("Secure", resp.set_cookies[0])

        boot_in = sess.get("/api/bootstrap")
        self.assertIsNotNone(boot_in.data["user"])

        out = sess.logout()
        self.assertEqual(out.status, 200)
        self.assertIn("Max-Age=0", out.set_cookies[0])
        self.assertNotIn("avartan_session", sess.cookies_jar)

        boot_out = sess.get("/api/bootstrap")
        self.assertIsNone(boot_out.data["user"])

    def test_f2_03_demo_login_and_profile_update(self) -> None:
        sess = self.target.session()
        demo = sess.post("/api/auth/demo-login", {"email": SEEDED_USERS["saosc_member"]["email"]})
        self.assertEqual(demo.status, 200)
        self.assertEqual(demo.data["user"]["usn"], SEEDED_USERS["saosc_member"]["usn"])

        new_headline = f"Flight Control & Telemetry Specialist {self._uid('HL')}"
        upd = sess.post(
            "/api/profile/update",
            {
                "recruiter_headline": new_headline,
                "skills": "ArduPilot, Python, Pixhawk 6C",
                "github_url": "github.com/sit-aero-shreya",
            },
        )
        self.assertEqual(upd.status, 200)
        self.assertEqual(upd.data["user"]["recruiter_headline"], new_headline)
        self.assertTrue(upd.data["user"]["github_url"].startswith("https://"))

    def test_f2_04_register_alumni_issues_code_and_session(self) -> None:
        sess = self.target.session()
        tag = self._uid("ALM").lower()
        resp = sess.post(
            "/api/auth/register-alumni",
            {
                "full_name": f"Kiran Rao {tag}",
                "email": f"{tag}@aerotech.in",
                "password": DEFAULT_PASSWORD,
                "batch_year": 2017,
                "company_or_title": "Avionics Architect, AeroSystems",
                "former_club": "saosc",
                "non_monetary_pledge": True,
            },
        )
        self.assertEqual(resp.status, 201, resp.data)
        self.assertTrue(resp.data["alumni_reg_no"].startswith("AVT-ALM-2017-"))
        self.assertIn("avartan_session", sess.cookies_jar)
        self.assertEqual(resp.data["user"]["global_role"], "alumni")

    def test_f2_05_zero_retype_lookup_by_code_usn_email(self) -> None:
        sess = self.target.session()
        by_code = sess.get(f"/api/alumni/lookup?q={SEEDED_USERS['alumnus_deepak']['alumni_reg_no']}")
        self.assertEqual(by_code.status, 200)
        self.assertTrue(by_code.data["found"])
        self.assertEqual(by_code.data["profile"]["full_name"], SEEDED_USERS["alumnus_deepak"]["name"])

        by_usn = sess.get(f"/api/alumni/lookup?q={SEEDED_USERS['saosc_lead']['usn']}")
        self.assertEqual(by_usn.status, 200)
        self.assertTrue(len(by_usn.data["profile"]["memberships"]) >= 1)
        self.assertTrue(len(by_usn.data["profile"]["idt_projects"]) >= 1)

        by_email = sess.get(f"/api/alumni/lookup?q={SEEDED_USERS['alumnus_aishwarya']['email']}")
        self.assertEqual(by_email.status, 200)
        self.assertEqual(by_email.data["profile"]["alumni_reg_no"], SEEDED_USERS["alumnus_aishwarya"]["alumni_reg_no"])

    def test_f2_06_bootstrap_institutional_metadata(self) -> None:
        sess = self.target.session()
        boot = sess.get("/api/bootstrap")
        self.assertEqual(boot.status, 200)
        self.assertIn("Srinivas Institute of Technology", boot.data["institution"]["college"])
        self.assertEqual(boot.data["institution"]["hod"], "Dr. Praveen Shenoy")
        self.assertEqual(len(boot.data["clubs"]), 3)
        self.assertGreaterEqual(boot.data["stats"]["tracked_components"], 10)

    # ------------------------------------------------------------------
    # Area 3: Serialized Sensor/Actuator Vaults & Borrow Requisitions (6 tests)
    # ------------------------------------------------------------------

    def test_f3_01_vault_gate_lock_behavior(self) -> None:
        guest = self.target.session()
        saosc_guest = guest.get("/api/clubs/saosc")
        self.assertEqual(saosc_guest.status, 200)
        self.assertTrue(saosc_guest.data["inventory"]["locked"])
        self.assertEqual(saosc_guest.data["inventory"]["items"], [])

        lak_guest = guest.get("/api/clubs/lakshya")
        self.assertTrue(lak_guest.data["inventory"]["locked"])

        par_guest = guest.get("/api/clubs/parallax")
        self.assertFalse(par_guest.data["inventory"]["locked"])
        self.assertGreaterEqual(len(par_guest.data["inventory"]["items"]), 3)

    def test_f3_02_member_unlocks_vault_and_serial_lookup(self) -> None:
        member = self._actor("saosc_member")
        club = member.get("/api/clubs/saosc")
        self.assertEqual(club.status, 200)
        self.assertFalse(club.data["inventory"]["locked"])
        self.assertGreaterEqual(len(club.data["inventory"]["items"]), 8)

        by_serial = member.get(f"/api/inventory/by-tag/{SEEDED_ASSET_TAGS['saosc_issued_serial']}")
        self.assertEqual(by_serial.status, 200)
        self.assertEqual(by_serial.data["item"]["asset_tag"], "SAOSC-FC-01")
        self.assertTrue(
            any(
                u["serial_number"] == SEEDED_ASSET_TAGS["saosc_issued_serial"]
                for u in by_serial.data["item"]["serial_units"]
            )
        )

    def test_f3_03_custodian_create_issue_and_return_sku(self) -> None:
        cust = self._actor("saosc_lead")
        tag = self._uid("SAOSC-T1")
        created = cust.post(
            "/api/inventory/items",
            {
                "club_slug": "saosc",
                "asset_tag": tag,
                "name": "T1 Ultrasonic Altimeter",
                "category": "Sensor",
                "total_qty": 2,
                "bin_location": "Lab 104 Rack Z",
            },
        )
        self.assertEqual(created.status, 201, created.data)
        self.assertEqual(created.data["item"]["available_qty"], 2)

        issued = cust.post(
            "/api/inventory/issue",
            {
                "asset_tag": tag,
                "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                "quantity": 1,
                "due_date": "2027-02-20",
                "purpose": "E2E T1 hover altitude hold test",
            },
        )
        self.assertEqual(issued.status, 201, issued.data)
        tx_id = issued.data["transaction"]["id"]

        mid = cust.get(f"/api/inventory/by-tag/{tag}")
        self.assertEqual(mid.data["item"]["available_qty"], 1)

        ret = cust.post(
            "/api/inventory/return",
            {"transaction_id": tx_id, "return_condition": "Good", "notes": "Clean return"},
        )
        self.assertEqual(ret.status, 200, ret.data)
        after = cust.get(f"/api/inventory/by-tag/{tag}")
        self.assertEqual(after.data["item"]["available_qty"], 2)

    def test_f3_04_borrow_catalog_apply_and_approve_issue(self) -> None:
        cust = self._actor("saosc_lead")
        tag = self._uid("SAOSC-BR")
        cust.post(
            "/api/inventory/items",
            {
                "club_slug": "saosc",
                "asset_tag": tag,
                "name": "T1 Pitot Probe Borrow Test",
                "category": "Sensor",
                "total_qty": 2,
                "bin_location": "Lab 104 Rack B",
                "allow_non_member_borrow": True,
            },
        )

        student = self._actor("student_nonmember")
        cat = student.get("/api/inventory/borrow-catalog?club=saosc")
        self.assertEqual(cat.status, 200)
        self.assertTrue(any(i["asset_tag"] == tag for i in cat.data["items"]))

        req = student.post(
            "/api/inventory/borrow-requests",
            {
                "asset_tag": tag,
                "needed_from": "2027-02-01",
                "expected_return_date": "2027-02-10",
                "project_purpose": "Wind tunnel pitot calibration",
            },
        )
        self.assertEqual(req.status, 201, req.data)
        self.assertTrue(req.data["requisition_code"].startswith("REQ-SAOSC-"))
        req_id = req.data["id"]

        rev = cust.post(
            f"/api/inventory/borrow-requests/{req_id}/review",
            {"decision": "approve_and_issue", "review_note": "Approved for Lab 104 wind tunnel"},
        )
        self.assertEqual(rev.status, 200, rev.data)
        self.assertEqual(cust.get(f"/api/inventory/by-tag/{tag}").data["item"]["available_qty"], 1)

    def test_f3_05_custodian_reject_borrow_request_preserves_qty(self) -> None:
        cust = self._actor("lakshya_lead")
        tag = self._uid("LAK-RJ")
        cust.post(
            "/api/inventory/items",
            {
                "club_slug": "lakshya",
                "asset_tag": tag,
                "name": "Lakshya Altimeter Reject Test",
                "category": "Avionics & Flight Controller",
                "total_qty": 2,
                "bin_location": "Lab 202 Drawer 1",
                "allow_non_member_borrow": True,
            },
        )
        student = self._actor("student_nonmember")
        req = student.post(
            "/api/inventory/borrow-requests",
            {
                "asset_tag": tag,
                "needed_from": "2027-03-01",
                "expected_return_date": "2027-03-05",
                "project_purpose": "Test rejection flow",
            },
        )
        self.assertEqual(req.status, 201)
        rev = cust.post(
            f"/api/inventory/borrow-requests/{req.data['id']}/review",
            {"decision": "reject", "review_note": "Reserved for launch campaign"},
        )
        self.assertEqual(rev.status, 200)
        self.assertEqual(cust.get(f"/api/inventory/by-tag/{tag}").data["item"]["available_qty"], 2)

    def test_f3_06_faculty_signoff_controlled_stock_issue(self) -> None:
        hod = self._actor("hod")
        tag = self._uid("LAK-CTL")
        created = hod.post(
            "/api/inventory/items",
            {
                "club_slug": "lakshya",
                "asset_tag": tag,
                "name": "Controlled Static-Fire Precursor Lot",
                "category": "Controlled Propellant",
                "item_type": "controlled",
                "requires_faculty_signoff": True,
                "total_qty": 3,
                "unit": "batches",
                "bin_location": "Safety Vault L0",
            },
        )
        self.assertEqual(created.status, 201, created.data)
        avail_before = created.data["item"]["available_qty"]

        issued = hod.post(
            "/api/inventory/issue",
            {
                "asset_tag": tag,
                "participant_identifier": SEEDED_USERS["lakshya_lead"]["usn"],
                "quantity": 1,
                "due_date": "2027-04-01",
                "purpose": "HOD-approved static fire grain test",
            },
        )
        self.assertEqual(issued.status, 201, issued.data)
        after = hod.get(f"/api/inventory/by-tag/{tag}")
        self.assertEqual(after.data["item"]["available_qty"], avail_before - 1)

    # ------------------------------------------------------------------
    # Area 4: Club Ops — SAOSC Fleet, Lakshya Safety/3D Print, Parallax XR, Media (6 tests)
    # ------------------------------------------------------------------

    def test_f4_01_saosc_fleet_create_and_update(self) -> None:
        saosc = self._actor("saosc_member")
        callsign = self._uid("SAOSC-UAV")
        add = saosc.post(
            "/api/saosc/fleet",
            {
                "callsign": callsign,
                "aircraft_name": "KaveriVTOL-X",
                "platform_type": "VTOL Tailsitter",
                "flight_stack": "ArduPilot 4.5 + Pixhawk 6C",
                "status": "Flight Ready",
                "battery_cycles": 4,
            },
        )
        self.assertEqual(add.status, 201, add.data)

        upd = saosc.post(
            "/api/saosc/fleet",
            {
                "callsign": callsign,
                "aircraft_name": "KaveriVTOL-X",
                "platform_type": "VTOL Tailsitter",
                "flight_stack": "ArduPilot 4.5 + Pixhawk 6C",
                "status": "In Maintenance",
                "battery_cycles": 7,
            },
        )
        self.assertEqual(upd.status, 201)
        club = saosc.get("/api/clubs/saosc")
        matched = next(f for f in club.data["club_specific"]["fleet"] if f["callsign"] == callsign)
        self.assertEqual(matched["status"], "In Maintenance")
        self.assertEqual(matched["battery_cycles"], 7)

    def test_f4_02_lakshya_safety_clearance_and_hod_approval(self) -> None:
        lak = self._actor("lakshya_member")
        hod = self._actor("hod")
        title = f"Nozzle Hydrotest {self._uid('SAF')}"
        sub = lak.post(
            "/api/lakshya/safety",
            {
                "mission_code": "LAK-SR2",
                "activity_title": title,
                "propellant_class": "KNSB Solid",
                "checklist_summary": "Blast shield, 25m standoff, dry-powder extinguisher verified.",
            },
        )
        self.assertEqual(sub.status, 201, sub.data)
        saf_id = sub.data["id"]

        rev = hod.post(f"/api/lakshya/safety/{saf_id}/review", {"status": "approved"})
        self.assertEqual(rev.status, 200)
        club = lak.get("/api/clubs/lakshya")
        row = next(s for s in club.data["club_specific"]["safety_clearances"] if s["id"] == saf_id)
        self.assertEqual(row["status"], "approved")

    def test_f4_03_lakshya_print_job_queue_and_progression(self) -> None:
        lak = self._actor("lakshya_member")
        lead = self._actor("lakshya_lead")
        part = f"Fin-Can-{self._uid('PJ')}"
        pj = lak.post(
            "/api/lakshya/print-jobs",
            {
                "part_name": part,
                "mission_code": "LAK-CS3",
                "material": "Carbon-Nylon PA12",
                "estimated_grams": 85,
            },
        )
        self.assertEqual(pj.status, 201, pj.data)
        pj_id = pj.data["id"]

        for st in ("Printing", "Completed"):
            upd = lead.post(f"/api/lakshya/print-jobs/{pj_id}/status", {"status": st})
            self.assertEqual(upd.status, 200)

        club = lak.get("/api/clubs/lakshya")
        job_row = next(j for j in club.data["club_specific"]["print_jobs"] if j["id"] == pj_id)
        self.assertEqual(job_row["status"], "Completed")

    def test_f4_04_parallax_xr_booking_confirmed(self) -> None:
        par = self._actor("parallax_lead")
        slot_date = "2027-08-19"
        slot = f"10:00 - 11:00 ({self._uid('XR')})"
        book = par.post(
            "/api/parallax/bookings",
            {
                "asset_tag": SEEDED_ASSET_TAGS["parallax_vr2"],
                "booking_date": slot_date,
                "time_slot": slot,
                "project_purpose": "WebXR compressor cutaway framerate profiling",
            },
        )
        self.assertEqual(book.status, 201, book.data)
        club = par.get("/api/clubs/parallax")
        self.assertTrue(
            any(
                b["asset_tag"] == SEEDED_ASSET_TAGS["parallax_vr2"] and b["time_slot"] == slot
                for b in club.data["club_specific"]["xr_bookings"]
            )
        )

    def test_f4_05_progress_post_event_media_and_gallery(self) -> None:
        saosc = self._actor("saosc_member")
        title = f"Sortie Telemetry {self._uid('POST')}"
        p = saosc.post(
            "/api/posts",
            {
                "club_slug": "saosc",
                "title": title,
                "category": "Flight Test",
                "summary": "Validated ArduPlane EKF3 coastal wind hold.",
            },
        )
        self.assertEqual(p.status, 201)

        ev = saosc.post(
            "/api/events-media",
            {
                "club_slug": "saosc",
                "event_type": "Workshop",
                "title": f"PID Tuning Clinic {self._uid('EV')}",
                "event_date": "2027-03-14",
                "venue": "Lab 104",
                "summary": "Hands-on Pixhawk 6C tuning session.",
            },
        )
        self.assertEqual(ev.status, 201, ev.data)

        gal = saosc.post(
            "/api/gallery",
            {
                "club_slug": "saosc",
                "photo_category": "Club & Lab",
                "title": f"Bench Check {self._uid('GAL')}",
                "caption": "Telemetry antenna range check at Valachil field.",
                "image_url": "/static/images/club-saosc.jpg",
            },
        )
        self.assertEqual(gal.status, 201)

        hub = saosc.get("/api/hub/overview")
        self.assertTrue(any(x["title"] == title for x in hub.data["progress_posts"]))

    def test_f4_06_base64_media_upload_and_isolated_retrieval(self) -> None:
        member = self._actor("saosc_member")
        png_b64 = make_sample_png_b64()
        up = member.post(
            "/api/media/upload",
            {"filename": f"wing_test_{self._uid('IMG').lower()}.png", "content_base64": png_b64},
        )
        self.assertEqual(up.status, 201, up.data)
        url = up.data["url"]
        self.assertTrue(url.startswith("/static/uploads/"))

        fetched = member.get(url)
        self.assertEqual(fetched.status, 200)
        self.assertTrue(fetched.raw.startswith(b"\x89PNG\r\n\x1a\n"))

    # ------------------------------------------------------------------
    # Area 5: Club Applications, Recruiter Dossiers, Governance & Reports (6 tests)
    # ------------------------------------------------------------------

    def test_f5_01_guest_application_and_lead_approval_activates_membership(self) -> None:
        guest = self.target.session()
        usn = f"4SN25AE{secrets.token_hex(3).upper()}"
        email = f"{usn.lower()}@sitmng.ac.in"
        app = guest.post(
            "/api/applications",
            {
                "club_slug": "parallax",
                "applicant_name": f"Aarav Shetty {usn}",
                "usn": usn,
                "email": email,
                "semester": "4th Sem",
                "skills": "Blender, Three.js, WebXR",
                "statement": "Passionate about interactive aerospace digital twins.",
            },
        )
        self.assertEqual(app.status, 201, app.data)

        par_lead = self._actor("parallax_lead")
        gov = par_lead.get("/api/governance/dashboard")
        pending = next(a for a in gov.data["applications"] if a["usn"] == usn)

        rev = par_lead.post(f"/api/applications/{pending['id']}/review", {"status": "approved"})
        self.assertEqual(rev.status, 200)

        new_member = self.target.actor(usn, DEFAULT_PASSWORD)
        me = new_member.get("/api/bootstrap")
        self.assertTrue(any(m["club_slug"] == "parallax" and m["status"] == "active" for m in me.data["user"]["memberships"]))

    def test_f5_02_public_recruiter_dossier_and_hod_verified_contribution(self) -> None:
        guest = self.target.session()
        listing = guest.get("/api/contributors?club=saosc")
        self.assertEqual(listing.status, 200)
        self.assertGreaterEqual(len(listing.data["contributors"]), 1)

        dossier = guest.get(f"/api/contributors/{SEEDED_USERS['saosc_lead']['usn']}")
        self.assertEqual(dossier.status, 200)
        self.assertEqual(dossier.data["dossier"]["verification_authority"], "Dr. Praveen Shenoy, Professor & Head of Department")
        self.assertGreaterEqual(len(dossier.data["dossier"]["idt_projects"]), 1)

        hod = self._actor("hod")
        title = f"Flight Envelope Verification {self._uid('MC')}"
        add = hod.post(
            "/api/contributors/contributions",
            {
                "club_slug": "saosc",
                "member_usn": SEEDED_USERS["saosc_member"]["usn"],
                "category": "Research & Testing",
                "title": title,
                "role_played": "Flight Test Analyst",
                "impact_metric": "12 autonomous sorties validated",
                "description": "Logged verified coastal telemetry benchmarks.",
                "date_label": "Dec 2026",
            },
        )
        self.assertEqual(add.status, 201, add.data)

        updated = guest.get(f"/api/contributors/{SEEDED_USERS['saosc_member']['usn']}")
        self.assertTrue(any(c["title"] == title for c in updated.data["dossier"]["contributions"]))

    def test_f5_03_governance_dashboard_scoping_lead_vs_hod(self) -> None:
        saosc_lead = self._actor("saosc_lead")
        lead_gov = saosc_lead.get("/api/governance/dashboard")
        self.assertEqual(lead_gov.status, 200)
        self.assertEqual(lead_gov.data["visible_clubs"], ["saosc"])

        hod = self._actor("hod")
        hod_gov = hod.get("/api/governance/dashboard")
        self.assertEqual(hod_gov.status, 200)
        self.assertEqual(sorted(hod_gov.data["visible_clubs"]), ["lakshya", "parallax", "saosc"])
        self.assertIn("pending_component_shipments", hod_gov.data)
        self.assertIn("pending_qa_questions", hod_gov.data)

    def test_f5_04_hod_batch_handover_transitions_graduating_custodian(self) -> None:
        with isolated_target() as iso:
            hod = iso.actor(SEEDED_USERS["hod"]["email"], DEFAULT_PASSWORD)
            res = hod.post("/api/governance/batch-handover", {"batch_year": 2026, "force": True})
            self.assertEqual(res.status, 200, res.data)
            self.assertGreaterEqual(res.data["transitioned_count"], 1)

            grad = iso.actor(SEEDED_USERS["grad_custodian"]["usn"], DEFAULT_PASSWORD)
            boot = grad.get("/api/bootstrap")
            self.assertEqual(boot.data["user"]["global_role"], "alumni")
            self.assertTrue(boot.data["user"]["alumni_reg_no"].startswith("AVT-ALM-2026-"))

    def test_f5_05_no_dues_json_and_csv_clearance_statuses(self) -> None:
        sess = self.target.session()
        js = sess.get("/api/reports/no-dues")
        self.assertEqual(js.status, 200)
        meghana = next(r for r in js.data["records"] if r["usn"] == SEEDED_USERS["student_nonmember"]["usn"])
        self.assertEqual(meghana["clearance_status"], "HOLD — OVERDUE")

        csv_resp = sess.get(f"/api/reports/no-dues?usn={SEEDED_USERS['student_nonmember']['usn']}&format=csv")
        self.assertEqual(csv_resp.status, 200)
        self.assertIn("text/csv", csv_resp.headers.get("content-type", ""))
        self.assertIn("HOLD — OVERDUE", csv_resp.text)

    def test_f5_06_annual_naac_nba_report_structure(self) -> None:
        sess = self.target.session()
        rep = sess.get("/api/reports/annual")
        self.assertEqual(rep.status, 200)
        self.assertEqual(rep.data["hod"], "Dr. Praveen Shenoy")
        self.assertEqual(len(rep.data["clubs"]), 3)
        self.assertIn("idt_projects_count", rep.data)
        self.assertIn("alumni_component_contributions", rep.data)

    # ------------------------------------------------------------------
    # Area 6: Alumni Hardware Support, Compulsory Bills, AVT-SHP & HOD Receiving (6 tests)
    # ------------------------------------------------------------------

    def test_f6_01_component_request_member_pending_vs_lead_published(self) -> None:
        member = self._actor("saosc_member")
        hod = self._actor("hod")
        req_m = member.post(
            "/api/alumni/component-requests",
            {
                "club_slug": "saosc",
                "project_name": "Airspeed Array",
                "component_name": f"MS4525DO Sensor {self._uid('CR')}",
                "category": "Sensor",
                "specifications": "Differential airspeed I2C 1 PSI",
                "quantity_needed": 2,
            },
        )
        self.assertEqual(req_m.status, 201, req_m.data)
        self.assertEqual(req_m.data["approval_status"], "pending_hod")

        pub = hod.post(
            f"/api/alumni/component-requests/{req_m.data['id']}/approval",
            {"approval_status": "published"},
        )
        self.assertEqual(pub.status, 200)

        lead = self._actor("lakshya_lead")
        req_l = lead.post(
            "/api/alumni/component-requests",
            {
                "club_slug": "lakshya",
                "project_name": "Telemetry Ground",
                "component_name": f"LoRa Transceiver {self._uid('CRL')}",
                "category": "Telemetry & RF",
                "specifications": "433 MHz SX1278 module",
                "quantity_needed": 2,
            },
        )
        self.assertEqual(req_l.status, 201)
        self.assertEqual(req_l.data["approval_status"], "published")

    def test_f6_02_pledge_with_compulsory_bill_issues_avt_shp_and_pdf_download(self) -> None:
        lead = self._actor("saosc_lead")
        req = lead.post(
            "/api/alumni/component-requests",
            {
                "club_slug": "saosc",
                "project_name": "Garuda Power",
                "component_name": f"PM07 Power Module {self._uid('PM')}",
                "category": "Avionics & Flight Controller",
                "specifications": "12S BEC power distribution board",
                "quantity_needed": 2,
            },
        )
        req_id = req.data["id"]

        alumnus = self._actor("alumnus_sanjana")
        pledge = alumnus.post(
            f"/api/alumni/component-requests/{req_id}/pledge",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                "quantity_pledged": 2,
                "in_kind_confirmed": True,
                "bill_filename": "pm07_vendor_bill.pdf",
                "bill_content_base64": make_sample_pdf_b64("PM07 Invoice"),
            },
        )
        self.assertEqual(pledge.status, 201, pledge.data)
        self.assertTrue(pledge.data["pledge_receipt_no"].startswith("AVT-SHP-"))
        bill_url = pledge.data["bill_file_url"]
        self.assertTrue(bill_url.startswith("/static/uploads/bills/"))

        bill = alumnus.get(bill_url)
        self.assertEqual(bill.status, 200)
        self.assertTrue(bill.raw.startswith(b"%PDF-1.4"))

    def test_f6_03_voluntary_shipment_forces_hod_lab_assignment(self) -> None:
        alumnus = self._actor("alumnus_deepak")
        vol = alumnus.post(
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                "club_slug": "parallax",  # must be overridden to HOD lab assignment
                "component_name": f"Thermal Camera Core {self._uid('GIFT')}",
                "category": "Sensor",
                "specifications": "LWIR radiometric UART module",
                "quantity_pledged": 1,
                "in_kind_confirmed": True,
                "bill_filename": "thermal_bill.pdf",
                "bill_content_base64": make_sample_pdf_b64("Thermal Bill"),
            },
        )
        self.assertEqual(vol.status, 201, vol.data)
        self.assertTrue(vol.data["request_code"].startswith("AVT-GIFT-"))
        self.assertTrue(vol.data["pledge_receipt_no"].startswith("AVT-SHP-"))
        self.assertTrue(vol.data["hod_assign_lab"])

    def test_f6_04_single_source_joint_shipment_and_anonymity_masking(self) -> None:
        lead_alum = self._actor("alumnus_deepak")
        vol = lead_alum.post(
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                "component_name": f"Optical Flow Sensor Kit {self._uid('JNT')}",
                "category": "Sensor",
                "specifications": "PMW3901 + VL53L1X module",
                "quantity_pledged": 2,
                "in_kind_confirmed": True,
                "co_contributors": [
                    {
                        "identifier": SEEDED_USERS["alumnus_varun"]["alumni_reg_no"],
                        "is_anonymous": True,
                    }
                ],
                "bill_filename": "joint_bill.pdf",
                "bill_content_base64": make_sample_pdf_b64("Joint Bill"),
            },
        )
        self.assertEqual(vol.status, 201, vol.data)
        self.assertTrue(vol.data["is_joint_collab"])
        self.assertEqual(vol.data["collaborators_count"], 2)
        contrib_id = vol.data["id"]

        # Public receipt masks anonymous co-contributor, HOD receipt unmasks
        guest = self.target.session()
        pub_rec = guest.get(f"/api/alumni/component-contributions/{contrib_id}/receipt")
        self.assertEqual(pub_rec.status, 200)
        self.assertNotIn("Varun Acharya", pub_rec.data["receipt"]["co_contributors"][0]["name"])

        hod = self._actor("hod")
        hod_rec = hod.get(f"/api/alumni/component-contributions/{contrib_id}/receipt")
        self.assertEqual(hod_rec.status, 200)
        self.assertIn("Varun Acharya", hod_rec.data["receipt"]["co_contributors"][0]["name"])

    def test_f6_05_shipment_stage_stepper_and_hod_password_induction(self) -> None:
        alum = self._actor("alumnus_meera")
        hod = self._actor("hod")
        vol = alum.post(
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_meera"]["alumni_reg_no"],
                "component_name": f"GNSS RTK Base {self._uid('IND')}",
                "category": "Telemetry & RF",
                "specifications": "Dual-band L1/L2 RTK receiver",
                "quantity_pledged": 1,
                "in_kind_confirmed": True,
                "bill_filename": "rtk_bill.pdf",
                "bill_content_base64": make_sample_pdf_b64("RTK Bill"),
            },
        )
        cid = vol.data["id"]

        for stage in ("procured", "in_transit", "arrived_sit"):
            st = alum.post(f"/api/alumni/component-contributions/{cid}/stage", {"shipment_stage": stage})
            self.assertEqual(st.status, 200, st.data)
            self.assertEqual(st.data["shipment_stage"], stage)

        custom_tag = self._uid("PAR-ALM-T1")
        rcv = hod.post(
            f"/api/alumni/component-contributions/{cid}/receive",
            {
                "hod_password": DEFAULT_PASSWORD,
                "target_club_slug": "parallax",
                "asset_tag": custom_tag,
                "bin_location": "Lab 305 GNSS Shelf",
                "badge_title": "Equipment Benefactor",
                "hod_personal_note": "Authenticated at Aeronautical Department Desk.",
            },
        )
        self.assertEqual(rcv.status, 200, rcv.data)
        self.assertTrue(rcv.data["hod_receipt_code"].startswith("HOD-AUTH-"))
        self.assertTrue(rcv.data["badge_code"].startswith("AVT-HON-"))

        inv = hod.get(f"/api/inventory/by-tag/{custom_tag}")
        self.assertEqual(inv.status, 200)
        self.assertEqual(inv.data["item"]["club_slug"], "parallax")

    def test_f6_06_shipping_address_policy_on_receipt_and_portal(self) -> None:
        guest = self.target.session()
        portal = guest.get("/api/alumni/portal")
        self.assertEqual(portal.status, 200)
        addr = portal.data["shipping_address"]
        self.assertIn("Dr. Praveen Shenoy", addr["recipient"])
        self.assertIn("Head of Department", addr["recipient"])
        self.assertIn("Dr. Praveen Shenoy", addr["hod_only_policy"])

    # ------------------------------------------------------------------
    # Area 7: Alumni Directory, Mentorship, Q&A, Careers, R&D, Workshops, Honours & IDT (8 tests)
    # ------------------------------------------------------------------

    def test_f7_01_alumni_directory_filters_and_profile_update(self) -> None:
        guest = self.target.session()
        all_dir = guest.get("/api/alumni/directory")
        self.assertEqual(all_dir.status, 200)
        self.assertGreaterEqual(all_dir.data["count"], 6)

        saosc_only = guest.get("/api/alumni/directory?club=saosc&open_only=true")
        self.assertEqual(saosc_only.status, 200)
        self.assertTrue(all("saosc" in a["former_club_slugs"] for a in saosc_only.data["alumni"]))

        meera = self._actor("alumnus_meera")
        new_advice = f"Validate wind-tunnel Reynolds scaling early ({self._uid('ADV')})"
        upd = meera.post(
            "/api/alumni/profile",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_meera"]["alumni_reg_no"],
                "alumni_advice": new_advice,
            },
        )
        self.assertEqual(upd.status, 200)
        q_dir = guest.get("/api/alumni/directory?q=Meera")
        meera_row = next(a for a in q_dir.data["alumni"] if a["email"] == SEEDED_USERS["alumnus_meera"]["email"])
        self.assertEqual(meera_row["alumni_advice"], new_advice)

    def test_f7_02_mentorship_request_and_alumni_reply(self) -> None:
        guest = self.target.session()
        aish_id = next(
            a["id"]
            for a in guest.get("/api/alumni/directory").data["alumni"]
            if a["email"] == SEEDED_USERS["alumnus_aishwarya"]["email"]
        )
        student = self._actor("student_nonmember")
        req = student.post(
            "/api/alumni/mentorship-requests",
            {
                "alumni_user_id": aish_id,
                "participant_identifier": SEEDED_USERS["student_nonmember"]["usn"],
                "topic_category": "GATE & Higher Studies",
                "question_summary": "How to structure compressibility numericals for GATE AE 2027?",
            },
        )
        self.assertEqual(req.status, 201, req.data)
        req_id = req.data["id"]

        aish = self._actor("alumnus_aishwarya")
        resp = aish.post(
            f"/api/alumni/mentorship-requests/{req_id}/respond",
            {"status": "answered", "alumni_reply": "Focus on normal shock tables and isentropic relations first."},
        )
        self.assertEqual(resp.status, 200)

    def test_f7_03_qa_board_moderation_answer_and_hod_feature(self) -> None:
        student = self._actor("lakshya_member")
        hod = self._actor("hod")
        alum = self._actor("alumnus_nikhil")

        q = student.post(
            "/api/alumni/qa/questions",
            {
                "participant_identifier": SEEDED_USERS["lakshya_member"]["usn"],
                "category": "Rockets & CubeSats (Lakshya)",
                "title": f"Pressure transducer sampling rate for {self._uid('QA')}?",
                "body": "What sampling frequency avoids aliasing during solid rocket ignition transient spikes?",
            },
        )
        self.assertEqual(q.status, 201)
        self.assertEqual(q.data["moderation_status"], "pending_hod")
        q_id = q.data["id"]

        mod = hod.post(
            f"/api/alumni/qa/questions/{q_id}/moderate",
            {"moderation_status": "published", "hod_note": "Approved for Lab 202 teams."},
        )
        self.assertEqual(mod.status, 200)

        ans = alum.post(
            f"/api/alumni/qa/questions/{q_id}/answers",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_nikhil"]["alumni_reg_no"],
                "answer_body": "Sample at >=10x the structural natural frequency, typically 5-10 kHz with hardware anti-aliasing.",
            },
        )
        self.assertEqual(ans.status, 201)

        feat = hod.post(f"/api/alumni/qa/answers/{ans.data['id']}/feature", {"is_featured_by_hod": True})
        self.assertEqual(feat.status, 200)
        self.assertTrue(feat.data["is_featured_by_hod"])

    def test_f7_04_alumni_job_posting_and_verified_application(self) -> None:
        alum = self._actor("alumnus_sanjana")
        job_title = f"GNC Intern {self._uid('JOB')}"
        job = alum.post(
            "/api/alumni/jobs",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                "title": job_title,
                "role_type": "Internship",
                "location_mode": "Bengaluru / Hybrid",
                "target_club": "saosc",
                "skills_required": "ArduPilot, C++, Python",
                "deadline": "2027-07-01",
                "description": "Flight controller HITL simulation and sensor fusion testing.",
                "require_resume": True,
                "require_linkedin": True,
                "require_idt": True,
                "club_membership_required": True,
            },
        )
        self.assertEqual(job.status, 201, job.data)
        job_id = job.data["id"]

        saosc_lead = self._actor("saosc_lead")
        idt_list = saosc_lead.get("/api/idt/projects").data["projects"]
        karthik_idt_id = next(p["id"] for p in idt_list if p["student_usn"] == SEEDED_USERS["saosc_lead"]["usn"])

        apply_res = saosc_lead.post(
            f"/api/alumni/jobs/{job_id}/interest",
            {
                "participant_identifier": SEEDED_USERS["saosc_lead"]["usn"],
                "note": "Ready to contribute GNC flight test logs.",
                "resume_filename": "karthik_gnc_resume.pdf",
                "resume_content_base64": make_sample_pdf_b64("Karthik Resume"),
                "linkedin_url": "https://linkedin.com/in/karthik-nayak-aero",
                "idt_project_ids": [karthik_idt_id],
            },
        )
        self.assertEqual(apply_res.status, 201, apply_res.data)
        self.assertTrue(apply_res.data["resume_file_url"].startswith("/static/uploads/resumes/"))

    def test_f7_05_workshop_proposal_hod_approve_and_usn_rsvp(self) -> None:
        alum = self._actor("alumnus_deepak")
        hod = self._actor("hod")
        title = f"Composite Layup Clinic {self._uid('WS')}"
        ws = alum.post(
            "/api/alumni/contributions",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                "club_slug": "lakshya",
                "contribution_type": "Hands-On Workshop",
                "title": title,
                "abstract": "Vacuum bagging and carbon-epoxy curing for sounding rocket airframes.",
                "delivery_mode": "On-Campus at SIT",
                "proposed_date": "2027-04-12",
                "max_seats": 30,
                "non_monetary_confirmed": True,
            },
        )
        self.assertEqual(ws.status, 201, ws.data)
        ws_id = ws.data["id"]

        app = hod.post(f"/api/alumni/contributions/{ws_id}/review", {"status": "approved"})
        self.assertEqual(app.status, 200)

        student = self._actor("student_nonmember")
        rsvp = student.post(
            f"/api/alumni/contributions/{ws_id}/register",
            {"participant_identifier": SEEDED_USERS["student_nonmember"]["usn"]},
        )
        self.assertEqual(rsvp.status, 201, rsvp.data)

    def test_f7_06_expertise_need_and_alumni_volunteer(self) -> None:
        lead = self._actor("parallax_lead")
        need = lead.post(
            "/api/alumni/needs",
            {
                "club_slug": "parallax",
                "title": f"Shader Profiling Review {self._uid('NEED')}",
                "contribution_type": "Project Design Review",
                "description": "Review WebXR PBR shader draw-call budget on standalone Quest 3.",
                "target_timeframe": "Next 2 weeks",
            },
        )
        self.assertEqual(need.status, 201)
        need_id = need.data["id"]

        varun = self._actor("alumnus_varun")
        vol = varun.post(
            f"/api/alumni/needs/{need_id}/volunteer",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_varun"]["alumni_reg_no"],
                "non_monetary_confirmed": True,
                "delivery_mode": "Live Online",
                "proposed_date": "2027-07-15",
                "message": "Happy to review GLB lods and shader draw calls.",
            },
        )
        self.assertEqual(vol.status, 201, vol.data)

    def test_f7_07_rd_collaboration_and_hod_honour_conferral(self) -> None:
        alum = self._actor("alumnus_aishwarya")
        hod = self._actor("hod")
        rd = alum.post(
            "/api/alumni/rd",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_aishwarya"]["alumni_reg_no"],
                "collab_type": "Joint Research Paper / Patent",
                "target_lab": "saosc",
                "title": f"Coastal Gust Wake Study {self._uid('RD')}",
                "technical_scope": "OpenFOAM RANS comparison with Valachil field flight logs.",
                "expected_outcome": "Co-authored conference paper with SIT students.",
            },
        )
        self.assertEqual(rd.status, 201, rd.data)

        rev = hod.post(
            f"/api/alumni/rd/{rd.data['id']}/review",
            {"status": "active_collab", "faculty_response": "Assigned Lab 104 wind tunnel test slot."},
        )
        self.assertEqual(rev.status, 200)

        honor = hod.post(
            "/api/alumni/honors",
            {
                "alumni_email": SEEDED_USERS["alumnus_aishwarya"]["email"],
                "alumni_name": SEEDED_USERS["alumnus_aishwarya"]["name"],
                "distinction_title": "Kármán Laureate",
                "citation_note": "Outstanding aerodynamics R&D mentorship and GATE Aerospace guidance.",
            },
        )
        self.assertEqual(honor.status, 201, honor.data)

    def test_f7_08_idt_showcase_submit_hod_publish_and_alumni_feedback(self) -> None:
        student = self._actor("student_nonmember")
        hod = self._actor("hod")
        alum = self._actor("alumnus_varun")

        code = self._uid("SIDE-2027-SIT-AE")
        idt = student.post(
            "/api/idt/projects",
            {
                "discovery_code": code,
                "title": f"Autonomous Runway FOD Spotter {self._uid('IDT')}",
                "problem_statement": "Detect small foreign-object debris on coastal tarmac using lightweight vision.",
                "field_site": "Mangaluru Coastal Airstrip",
                "side_stage": "Step 2 · Working Prototype",
                "linked_club": "saosc",
                "stakeholders_interviewed": 8,
            },
        )
        self.assertEqual(idt.status, 201, idt.data)
        self.assertEqual(idt.data["approval_status"], "pending_hod")
        idt_id = idt.data["id"]

        pub = hod.post(f"/api/idt/projects/{idt_id}/approval", {"approval_status": "published"})
        self.assertEqual(pub.status, 200)

        fb = alum.post(
            f"/api/idt/projects/{idt_id}/feedback",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_varun"]["alumni_reg_no"],
                "feedback_type": "Design Validation",
                "comment": "Consider polarizing lens filter to suppress wet tarmac glare.",
            },
        )
        self.assertEqual(fb.status, 201, fb.data)

    # ------------------------------------------------------------------
    # Area 8: [M1] R3 Design Challenges (AVT-CHL-*), Playbooks (AVT-PLB-*) & Pulse/Triage (6 tests)
    # ------------------------------------------------------------------

    @milestone_target("M1")
    def test_f8_01_list_seeded_design_challenges_and_filters(self) -> None:
        guest = self.target.session()
        res = guest.get("/api/alumni/challenges")
        self.assertEqual(res.status, 200, res.data)
        self.assertGreaterEqual(res.data["total"], 3)
        self.assertTrue(all(c["challenge_code"].startswith("AVT-CHL-") for c in res.data["challenges"]))

        saosc = guest.get("/api/alumni/challenges?club=saosc&status=open")
        self.assertEqual(saosc.status, 200)
        self.assertGreaterEqual(saosc.data["total"], 1)
        self.assertTrue(all(c["club_slug"] == "saosc" for c in saosc.data["challenges"]))

    @milestone_target("M1")
    def test_f8_02_create_design_challenge_zero_retype(self) -> None:
        alum = self._actor("alumnus_sanjana")
        title = f"TECS Pitch-Airspeed Decoupling {self._uid('CHL')}"
        res = alum.post(
            "/api/alumni/challenges",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                "club_slug": "saosc",
                "skill_track": "GNC & Flight Control",
                "title": title,
                "problem_brief": "Tune longitudinal TECS gains across 12-22 m/s envelope with zero throttle saturation.",
                "evaluation_criteria": "Airspeed RMS < 0.8 m/s, altitude RMS < 0.5 m.",
                "deliverable_format": "SITL log + parameter diff",
                "deadline": "2027-08-30",
            },
        )
        self.assertEqual(res.status, 201, res.data)
        ch = res.data["challenge"]
        self.assertTrue(ch["challenge_code"].startswith("AVT-CHL-"))
        self.assertEqual(ch["alumni_name"], SEEDED_USERS["alumnus_sanjana"]["name"])
        self.assertEqual(ch["status"], "open")

    @milestone_target("M1")
    def test_f8_03_submit_challenge_solution_and_endorse_standout(self) -> None:
        alum = self._actor("alumnus_nikhil")
        ch_res = alum.post(
            "/api/alumni/challenges",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_nikhil"]["alumni_reg_no"],
                "club_slug": "lakshya",
                "skill_track": "Propulsion & Static Fire",
                "title": f"Motor Grain Regression Fit {self._uid('CHL2')}",
                "problem_brief": "Extract web burn rate exponent from Lab 202 pressure-time trace.",
                "evaluation_criteria": "Residual error < 2% across steady burn phase.",
                "deliverable_format": "Python script + plot",
                "deadline": "2027-09-15",
            },
        )
        self.assertEqual(ch_res.status, 201, ch_res.data)
        ch_id = ch_res.data["challenge"]["id"]
        ch_code = ch_res.data["challenge"]["challenge_code"]

        student = self._actor("lakshya_member")
        sub_res = student.post(
            f"/api/alumni/challenges/{ch_id}/submit",
            {
                "participant_identifier": SEEDED_USERS["lakshya_member"]["usn"],
                "solution_summary": "Applied Savitzky-Golay filter and nonlinear least-squares Saint-Robert fit.",
                "artifact_url": "github.com/sit-lakshya/grain-burn-fit",
            },
        )
        self.assertEqual(sub_res.status, 201, sub_res.data)
        sub_id = sub_res.data["submission"]["id"]

        rev_res = alum.post(
            f"/api/alumni/challenges/submissions/{sub_id}/review",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_nikhil"]["alumni_reg_no"],
                "endorsement_status": "endorsed_standout",
                "alumni_feedback": "Accurate burn-rate exponent extraction and uncertainty bounds.",
            },
        )
        self.assertEqual(rev_res.status, 200, rev_res.data)
        self.assertEqual(rev_res.data["submission"]["endorsement_status"], "endorsed_standout")
        self.assertTrue(rev_res.data["portfolio_recorded"])

        dossier = self.target.session().get(f"/api/contributors/{SEEDED_USERS['lakshya_member']['usn']}")
        self.assertEqual(dossier.status, 200)
        self.assertTrue(
            any(
                c["category"] == "Research & Testing" and ch_code in c["title"]
                for c in dossier.data["dossier"]["contributions"]
            )
        )

    @milestone_target("M1")
    def test_f8_04_list_and_filter_aerospace_playbooks(self) -> None:
        guest = self.target.session()
        res = guest.get("/api/alumni/playbooks")
        self.assertEqual(res.status, 200, res.data)
        self.assertGreaterEqual(res.data["total"], 4)
        self.assertTrue(all(p["playbook_code"].startswith("AVT-PLB-") for p in res.data["playbooks"]))

        filtered = guest.get("/api/alumni/playbooks?club=lakshya")
        self.assertEqual(filtered.status, 200)
        self.assertTrue(all(p["club_slug"] == "lakshya" for p in filtered.data["playbooks"]))

    @milestone_target("M1")
    def test_f8_05_create_playbook_and_mark_helpful(self) -> None:
        alum = self._actor("alumnus_varun")
        title = f"WebXR Instanced Draw-Call Budget {self._uid('PLB')}"
        created = alum.post(
            "/api/alumni/playbooks",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_varun"]["alumni_reg_no"],
                "club_slug": "parallax",
                "category": "XR & Simulation",
                "title": title,
                "summary": "Checklist to keep Quest 3 WebXR scenes under 25 draw calls and 90 FPS.",
                "resource_url": "github.com/sit-parallax/webxr-budget-guide",
                "key_takeaways": "Merge static housings|Use KTX2 compressed PBR maps|Profile GPU frametime in Quest Metrics",
            },
        )
        self.assertEqual(created.status, 201, created.data)
        pb = created.data["playbook"]
        self.assertTrue(pb["playbook_code"].startswith("AVT-PLB-"))
        self.assertEqual(len(pb["takeaways_list"]), 3)

        helped = self.target.session().post(
            f"/api/alumni/playbooks/{pb['id']}/helpful",
            {"participant_identifier": SEEDED_USERS["student_nonmember"]["usn"]},
        )
        self.assertEqual(helped.status, 200, helped.data)
        self.assertEqual(helped.data["playbook"]["helpful_count"], 1)
        self.assertIn(SEEDED_USERS["student_nonmember"]["usn"], helped.data["playbook"]["helpful_usns"])

    @milestone_target("M1")
    def test_f8_06_hub_pulse_and_alumni_action_triage_summary(self) -> None:
        guest = self.target.session()
        hub = guest.get("/api/hub/overview")
        self.assertEqual(hub.status, 200)
        self.assertIn("pulse", hub.data)
        for key in ("latest_posts", "upcoming_workshops", "open_challenges", "active_jobs", "open_component_needs"):
            self.assertIn(key, hub.data["pulse"])
            self.assertIsInstance(hub.data["pulse"][key], int)

        portal = guest.get("/api/alumni/portal")
        self.assertEqual(portal.status, 200)
        self.assertIn("challenges", portal.data)
        self.assertIn("playbooks", portal.data)
        self.assertIn("action_triage", portal.data)
        for key in (
            "open_qa_questions",
            "open_component_requests",
            "open_challenges",
            "open_jobs",
            "published_playbooks",
        ):
            self.assertIn(key, portal.data["action_triage"])
            self.assertIsInstance(portal.data["action_triage"][key], int)

    # ------------------------------------------------------------------
    # Area 9: Institutional Compliance, Brand & Visual/DOM Hooks (5 tests)
    # ------------------------------------------------------------------

    def test_f9_01_static_frontend_zero_money_and_zero_other_faculty(self) -> None:
        violations = scan_static_frontend_and_docs(include_readme=False)
        self.assertEqual(violations, [], f"Static frontend compliance violations: {violations}")

    @milestone_target("M1")
    def test_f9_02_readme_zero_money_and_r3_recommendations_documented(self) -> None:
        violations = scan_static_frontend_and_docs(include_readme=True)
        self.assertEqual(violations, [], f"README/static compliance violations: {violations}")
        readme = (REPO_ROOT / "README.md").read_text(encoding="utf-8")
        self.assertIn("AVT-CHL-", readme)
        self.assertIn("AVT-PLB-", readme)
        self.assertIn("alumni.avartan.in", readme)

    @milestone_target("M1")
    def test_f9_03_nginx_includes_alumni_subdomain(self) -> None:
        nginx_conf = (REPO_ROOT / "deploy" / "nginx.conf").read_text(encoding="utf-8")
        self.assertIn("alumni.avartan.in", nginx_conf)

    @milestone_target("M2")
    def test_f9_04_frontend_m2_contracts_and_preserved_hooks(self) -> None:
        app_js = (REPO_ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")
        comp_js = (REPO_ROOT / "static" / "js" / "components.js").read_text(encoding="utf-8")
        api_js = (REPO_ROOT / "static" / "js" / "api.js").read_text(encoding="utf-8")
        for token in (".pulse-strip", "alumni-triage-strip", "logistics-header-compact", "hero-compact"):
            self.assertIn(token.lstrip("."), app_js)
        for endpoint in ("/api/alumni/challenges", "/api/alumni/playbooks"):
            self.assertIn(endpoint, api_js)
        self.assertIn("brand-sanskrit", app_js)
        # Ensure preserved hooks remain present
        for hook in ("btn-open-auth", "login-form", "data-tab"):
            self.assertTrue(hook in app_js or hook in comp_js, f"Missing preserved hook {hook}")

    @milestone_target("M3")
    def test_f9_05_visual_system_m3_fonts_and_css_utilities(self) -> None:
        index_html = (REPO_ROOT / "static" / "index.html").read_text(encoding="utf-8")
        styles_css = (REPO_ROOT / "static" / "css" / "styles.css").read_text(encoding="utf-8")
        self.assertIn("Noto+Sans+Devanagari", index_html)
        for cls_name in (".grid-4", ".callout-success", ".muted", ".pulse-strip", ".alumni-triage-strip"):
            self.assertIn(cls_name, styles_css)
        self.assertNotIn(".share-preset-row", styles_css)
