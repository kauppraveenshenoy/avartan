"""Comprehensive end-to-end automated tests for the Avartan Unified Platform (SIT)."""

from __future__ import annotations

import base64
import http.client
import json
import os
import tempfile
import threading
import unittest
from pathlib import Path

SAMPLE_PDF_B64 = base64.b64encode(
    b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"
).decode("ascii")

os.environ["AVARTAN_QUIET"] = "1"

from http.server import ThreadingHTTPServer

from backend.db import init_db
from server import AvartanHandler


class AvartanPlatformTest(unittest.TestCase):
    """Tests host-based subdomain routing, RBAC, digital sensor logbook, alumni non-monetary hub, and HOD handover."""

    @classmethod
    def setUpClass(cls) -> None:
        cls._tmpdir = tempfile.TemporaryDirectory()
        cls.db_path = Path(cls._tmpdir.name) / "test_avartan.db"
        init_db(cls.db_path, seed=True)
        AvartanHandler.db_path = cls.db_path
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), AvartanHandler)
        cls.port = cls.httpd.server_address[1]
        cls._created_bill_files: list[Path] = []
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls._tmpdir.cleanup()
        for fpath in cls._created_bill_files:
            try:
                if fpath.exists():
                    fpath.unlink()
            except OSError:
                pass

    def _track_bill(self, bill_url: str) -> None:
        if bill_url and (bill_url.startswith("/static/uploads/bills/") or bill_url.startswith("/static/uploads/resumes/")):
            p = Path(__file__).resolve().parent.parent / bill_url.lstrip("/")
            self.__class__._created_bill_files.append(p)

    def _req(
        self,
        method: str,
        path: str,
        body: dict | None = None,
        host: str | None = None,
        cookie: str | None = None,
    ) -> tuple[int, dict | str, dict]:
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        headers: dict[str, str] = {}
        if host:
            headers["Host"] = host
        if cookie:
            headers["Cookie"] = cookie
        raw = None
        if body is not None:
            raw = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        conn.request(method, path, body=raw, headers=headers)
        resp = conn.getresponse()
        data = resp.read().decode("utf-8")
        resp_headers = {k.lower(): v for k, v in resp.getheaders()}
        conn.close()
        if "application/json" in resp_headers.get("content-type", ""):
            return resp.status, json.loads(data), resp_headers
        return resp.status, data, resp_headers

    def _login(self, identifier: str, password: str = "avartan2026") -> str:
        status, data, headers = self._req("POST", "/api/auth/login", {"identifier": identifier, "password": password})
        self.assertEqual(status, 200, f"Login failed for {identifier}: {data}")
        set_cookie = headers.get("set-cookie", "")
        token_pair = set_cookie.split(";")[0]
        self.assertTrue(token_pair.startswith("avartan_session="))
        return token_pair

    def test_01_subdomain_host_routing(self) -> None:
        for host, expected in [
            ("avartan.in", "hub"),
            ("saosc.avartan.in", "saosc"),
            ("lakshya.avartan.in", "lakshya"),
            ("parallax.avartan.in", "parallax"),
        ]:
            status, data, _ = self._req("GET", "/api/bootstrap", host=host)
            self.assertEqual(status, 200)
            self.assertEqual(data["host_context"], expected)

            # SPA HTML also injects the detected subdomain theme cleanly
            html_status, html, _ = self._req("GET", "/", host=host)
            self.assertEqual(html_status, 200)
            self.assertIn(f'data-club="{expected}"', html)

    def test_02_rbac_and_saosc_digital_sensor_logbook(self) -> None:
        # 1. Non-member student MUST be blocked from issuing SAOSC sensors
        student_cookie = self._login("4SN24AE018")  # Meghana Bhat (Non-Member)
        status, err, _ = self._req(
            "POST",
            "/api/inventory/issue",
            {
                "asset_tag": "SAOSC-PIT-03",
                "borrower_name": "Meghana Bhat",
                "borrower_usn": "4SN24AE018",
                "quantity": 1,
                "due_date": "2027-01-10",
                "purpose": "Unauthorized test",
            },
            cookie=student_cookie,
        )
        self.assertEqual(status, 403, f"Expected 403 for non-member issue, got {status}: {err}")

        # 2. SAOSC Custodian (Karthik Nayak) issues sensor via asset tag
        saosc_cookie = self._login("karthik.saosc@sitmng.ac.in")
        status, before, _ = self._req("GET", "/api/inventory/by-tag/SAOSC-PIT-03", cookie=saosc_cookie)
        self.assertEqual(status, 200)
        initial_avail = before["item"]["available_qty"]

        status, issued, _ = self._req(
            "POST",
            "/api/inventory/issue",
            {
                "asset_tag": "SAOSC-PIT-03",
                "borrower_name": "Meghana Bhat",
                "borrower_usn": "4SN24AE018",
                "quantity": 1,
                "due_date": "2027-01-15",
                "purpose": "Fixed-wing airspeed calibration bench",
            },
            cookie=saosc_cookie,
        )
        self.assertEqual(status, 201, f"Issue failed: {issued}")
        tx_id = issued["transaction"]["id"]

        # Stock decremented by 1
        _, mid, _ = self._req("GET", "/api/inventory/by-tag/SAOSC-PIT-03", cookie=saosc_cookie)
        self.assertEqual(mid["item"]["available_qty"], initial_avail - 1)

        # 3. SAOSC Custodian logs return in Good condition -> stock restored
        status, ret, _ = self._req(
            "POST",
            "/api/inventory/return",
            {"transaction_id": tx_id, "return_condition": "Good", "notes": "Pitot tube clean & verified."},
            cookie=saosc_cookie,
        )
        self.assertEqual(status, 200, f"Return failed: {ret}")
        _, after, _ = self._req("GET", "/api/inventory/by-tag/SAOSC-PIT-03", cookie=saosc_cookie)
        self.assertEqual(after["item"]["available_qty"], initial_avail)

    def test_03_lakshya_controlled_stock_requires_faculty_signoff(self) -> None:
        # Student lead cannot unilaterally deduct Faculty-gated controlled propellant stock
        lakshya_lead_cookie = self._login("ananya.lakshya@sitmng.ac.in")
        status, err, _ = self._req(
            "POST",
            "/api/inventory/issue",
            {
                "asset_tag": "LAK-PRG-02",
                "borrower_name": "Ananya Shetty",
                "borrower_usn": "4SN23AE007",
                "quantity": 1,
                "purpose": "Unsupervised check",
            },
            cookie=lakshya_lead_cookie,
        )
        self.assertEqual(status, 403)
        self.assertIn("Faculty Coordinator or HOD", err["error"])

        # Sole Faculty Coordinator & HOD (Dr. Praveen Shenoy) CAN sign off and log controlled batch usage
        faculty_cookie = self._login("hod.aero@sitmng.ac.in")
        status, ok, _ = self._req(
            "POST",
            "/api/inventory/issue",
            {
                "asset_tag": "LAK-PRG-02",
                "borrower_name": "Ananya Shetty",
                "borrower_usn": "4SN23AE007",
                "quantity": 1,
                "purpose": "Supervised Static Fire #05",
            },
            cookie=faculty_cookie,
        )
        self.assertEqual(status, 201, f"Faculty controlled stock signoff failed: {ok}")

    def test_04_alumni_non_monetary_workshop_flow(self) -> None:
        alumni_cookie = self._login("deepak.alumni@aerospace.in")
        hod_cookie = self._login("hod.aero@sitmng.ac.in")

        # Must reject if non_monetary_confirmed is False
        status, err, _ = self._req(
            "POST",
            "/api/alumni/contributions",
            {
                "club_slug": "saosc",
                "alumni_name": "Deepak M. K.",
                "alumni_email": "deepak.alumni@aerospace.in",
                "alumni_org": "Lakshya Space",
                "contribution_type": "Tech Talk / Guest Lecture",
                "title": "Should Fail Without Pledge",
                "abstract": "Missing non-monetary confirmation",
                "delivery_mode": "Live Online",
                "proposed_date": "2027-02-01",
                "non_monetary_confirmed": False,
            },
            cookie=alumni_cookie,
        )
        self.assertEqual(status, 400)

        # Valid non-monetary workshop submission
        status, created, _ = self._req(
            "POST",
            "/api/alumni/contributions",
            {
                "club_slug": "saosc",
                "alumni_name": "Deepak M. K.",
                "alumni_email": "deepak.alumni@aerospace.in",
                "alumni_batch": 2019,
                "alumni_org": "Lakshya Space",
                "contribution_type": "Hands-On Workshop",
                "title": "Flight Telemetry & Range Safety for Autonomous UAVs",
                "abstract": "Practical hands-on session covering MAVLink telemetry fail-safes.",
                "delivery_mode": "On-Campus at SIT",
                "proposed_date": "2027-02-10",
                "duration_hours": "2.5 Hours",
                "max_seats": 30,
                "non_monetary_confirmed": True,
            },
            cookie=alumni_cookie,
        )
        self.assertEqual(status, 201, f"Alumni proposal failed: {created}")
        prop_id = created["id"]

        # HOD approves & schedules the session
        status, approved, _ = self._req(
            "POST",
            f"/api/alumni/contributions/{prop_id}/review",
            {"status": "approved", "review_note": "Confirmed for Saturday morning in Lab 104."},
            cookie=hod_cookie,
        )
        self.assertEqual(status, 200, f"HOD approval failed: {approved}")

        # Student RSVPs for a free seat
        status, rsvp, _ = self._req(
            "POST",
            f"/api/alumni/contributions/{prop_id}/register",
            {"student_name": "Meghana Bhat", "usn": "4SN24AE018", "email": "meghana.student@sitmng.ac.in"},
        )
        self.assertEqual(status, 201, f"Student RSVP failed: {rsvp}")

        # Volunteer on open Expertise Need automatically matches & creates pending session
        _, alumni_data, _ = self._req("GET", "/api/alumni/overview?club=saosc")
        open_need = next(n for n in alumni_data["expertise_needs"] if n["status"] == "open")
        status, vol, _ = self._req(
            "POST",
            f"/api/alumni/needs/{open_need['id']}/volunteer",
            {
                "alumni_name": "Sanjana Pai",
                "alumni_email": "sanjana.alumni@uavtech.in",
                "alumni_batch": 2021,
                "alumni_org": "AeroDynamics India",
                "delivery_mode": "Live Online",
                "proposed_date": "2027-02-18",
                "non_monetary_confirmed": True,
            },
            cookie=alumni_cookie,
        )
        self.assertEqual(status, 201, f"Volunteer failed: {vol}")

    def test_05_parallax_xr_double_booking_prevented(self) -> None:
        parallax_cookie = self._login("rohan.parallax@sitmng.ac.in")
        payload = {
            "asset_tag": "PAR-VR-02",
            "booking_date": "2027-03-01",
            "time_slot": "11:00 - 13:00",
            "project_purpose": "Testing Aircraft Landing Gear VR Walkthrough",
        }
        status1, res1, _ = self._req("POST", "/api/parallax/bookings", payload, cookie=parallax_cookie)
        self.assertEqual(status1, 201, f"Booking failed: {res1}")

        # Duplicate slot booking should cleanly return 409 Conflict
        status2, _, _ = self._req("POST", "/api/parallax/bookings", payload, cookie=parallax_cookie)
        self.assertEqual(status2, 409)

    def test_06_no_dues_and_hod_batch_handover(self) -> None:
        hod_cookie = self._login("hod.aero@sitmng.ac.in")

        # No-Dues JSON & CSV endpoints
        status, report, _ = self._req("GET", "/api/reports/no-dues", cookie=hod_cookie)
        self.assertEqual(status, 200)
        self.assertTrue(any(r["clearance_status"] == "HOLD — OVERDUE" for r in report["records"]))

        csv_status, csv_text, _ = self._req("GET", "/api/reports/no-dues?format=csv", cookie=hod_cookie)
        self.assertEqual(csv_status, 200)
        self.assertIn("USN,Student Name,Batch", csv_text)

        # Batch 2026 (Nikhil Hegde) still holds open SAOSC gear -> clean block without force
        status, blocked, _ = self._req(
            "POST",
            "/api/governance/batch-handover",
            {"batch_year": 2026, "force": False},
            cookie=hod_cookie,
        )
        self.assertEqual(status, 409)
        self.assertIn("Nikhil Hegde", blocked["error"])

        # Force handover converts Batch 2026 into Verified Alumni & revokes active student custodian role
        status, done, _ = self._req(
            "POST",
            "/api/governance/batch-handover",
            {"batch_year": 2026, "force": True},
            cookie=hod_cookie,
        )
        self.assertEqual(status, 200, f"Handover failed: {done}")
        self.assertEqual(done["transitioned_count"], 1)

    def test_07_render_health_and_https_proxy_cookie(self) -> None:
        # Verify Render healthCheckPath returns 200 OK
        status, health, _ = self._req("GET", "/api/health")
        self.assertEqual(status, 200)
        self.assertEqual(health["status"], "ok")

        # Verify X-Forwarded-Proto: https adds Secure attribute to session cookie
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        body = json.dumps({"identifier": "hod.aero@sitmng.ac.in", "password": "avartan2026"}).encode("utf-8")
        conn.request(
            "POST",
            "/api/auth/login",
            body=body,
            headers={"Content-Type": "application/json", "X-Forwarded-Proto": "https"},
        )
        resp = conn.getresponse()
        resp.read()
        set_cookie = resp.getheader("Set-Cookie") or ""
        conn.close()
        self.assertEqual(resp.status, 200)
        self.assertIn("Secure", set_cookie)

    def test_08_vault_login_gate_and_serial_numbers(self) -> None:
        # Unauthenticated visitor sees locked vault for SAOSC & Lakshya (no serial leaks!)
        status, club_pub, _ = self._req("GET", "/api/clubs/saosc")
        self.assertEqual(status, 200)
        self.assertTrue(club_pub["inventory"]["locked"])
        self.assertEqual(club_pub["inventory"]["items"], [])
        self.assertGreater(club_pub["inventory"]["summary"]["total_serials"], 40)

        # Direct tag lookup blocked before login
        status_block, _, _ = self._req("GET", "/api/inventory/by-tag/SAOSC-FC-01")
        self.assertEqual(status_block, 403)

        # Sign in as SAOSC member unlocks complete serialized registry
        saosc_cookie = self._login("karthik.saosc@sitmng.ac.in")
        status_ok, club_auth, _ = self._req("GET", "/api/clubs/saosc", cookie=saosc_cookie)
        self.assertEqual(status_ok, 200)
        self.assertFalse(club_auth["inventory"]["locked"])
        fc = next(i for i in club_auth["inventory"]["items"] if i["asset_tag"] == "SAOSC-FC-01")
        self.assertEqual(len(fc["serial_units"]), fc["total_qty"])
        self.assertTrue(any(s["serial_number"] == "SN-PX6C-25-001" for s in fc["serial_units"]))

        # Lookup directly by individual serial number works once authenticated
        status_sn, sn_data, _ = self._req("GET", "/api/inventory/by-tag/SN-PX6C-25-001", cookie=saosc_cookie)
        self.assertEqual(status_sn, 200)
        self.assertEqual(sn_data["item"]["asset_tag"], "SAOSC-FC-01")

        # Lakshya vault also enforces login & unlocks for Lakshya lead
        _, lak_pub, _ = self._req("GET", "/api/clubs/lakshya")
        self.assertTrue(lak_pub["inventory"]["locked"])
        lak_cookie = self._login("ananya.lakshya@sitmng.ac.in")
        _, lak_auth, _ = self._req("GET", "/api/clubs/lakshya", cookie=lak_cookie)
        self.assertFalse(lak_auth["inventory"]["locked"])
        self.assertGreater(len(lak_auth["inventory"]["items"]), 3)

    def test_09_recruiter_portfolio_and_social_links(self) -> None:
        status, data, _ = self._req("GET", "/api/contributors")
        self.assertEqual(status, 200)
        self.assertGreaterEqual(len(data["contributors"]), 6)

        status, dossier_res, _ = self._req("GET", "/api/contributors/4SN23AE014")
        self.assertEqual(status, 200)
        d = dossier_res["dossier"]
        self.assertEqual(d["full_name"], "Karthik Nayak")
        self.assertTrue(d["linkedin_url"].startswith("https://linkedin.com/"))
        self.assertTrue(d["instagram_url"].startswith("https://instagram.com/"))
        self.assertGreaterEqual(len(d["contributions"]), 3)

        # HOD logs a new verified contribution and it appears on Karthik's portfolio
        hod_cookie = self._login("hod.aero@sitmng.ac.in")
        st_add, _, _ = self._req(
            "POST",
            "/api/contributors/contributions",
            {
                "club_slug": "saosc",
                "member_usn": "4SN23AE014",
                "category": "Competition Award",
                "title": "SAE Aero Autonomous Navigation Finalist",
                "role_played": "Flight Systems Captain",
                "impact_metric": "Top 3 Nationwide",
                "date_label": "Dec 2026",
                "description": "Demonstrated precision waypoint flight in 15-knot crosswinds.",
            },
            cookie=hod_cookie,
        )
        self.assertEqual(st_add, 201)
        _, updated_res, _ = self._req("GET", "/api/contributors/4SN23AE014")
        self.assertTrue(any(c["title"] == "SAE Aero Autonomous Navigation Finalist" for c in updated_res["dossier"]["contributions"]))

    def test_10_flyers_brochures_and_gallery_photos(self) -> None:
        status, club_data, _ = self._req("GET", "/api/clubs/saosc")
        self.assertEqual(status, 200)
        self.assertGreaterEqual(len(club_data["events_media"]), 3)
        self.assertGreaterEqual(len(club_data["gallery_photos"]), 3)
        self.assertTrue(club_data["club"]["instagram_url"].startswith("https://instagram.com/"))
        self.assertTrue(club_data["club"]["linkedin_url"].startswith("https://linkedin.com/"))

        # Club member publishes a new competition flyer
        saosc_cookie = self._login("karthik.saosc@sitmng.ac.in")
        st_ev, _, _ = self._req(
            "POST",
            "/api/events-media",
            {
                "club_slug": "saosc",
                "event_type": "Flyer",
                "title": "Spring 2027 RC Glider Fabrication Flyer",
                "event_date": "2027-02-15",
                "venue": "SAOSC Lab 104",
                "achievement_badge": "Registration Open",
                "participants_count": 30,
                "summary": "Weekend hands-on foam wing fabrication & buddy-box flying session.",
                "highlights": "Airfoil cutting\nServo calibration\nFlight ground test",
            },
            cookie=saosc_cookie,
        )
        self.assertEqual(st_ev, 201)

    def test_11_exclusive_alumni_portal_jobs_rd_and_honours(self) -> None:
        # 1. Public main-domain Alumni Portal loads jobs, active/scheduled R&D, workshops, tiers, and sole Faculty In-Charge
        status, portal, _ = self._req("GET", "/api/alumni/portal", host="avartan.in")
        self.assertEqual(status, 200)
        self.assertEqual(portal["faculty_incharge"]["name"], "Dr. Praveen Shenoy")
        self.assertEqual(len(portal["recognition_tiers"]), 4)
        self.assertGreaterEqual(len(portal["jobs"]), 3)
        self.assertGreaterEqual(len(portal["rd_collaborations"]), 2)
        self.assertTrue(
            any(h["name"] == "Deepak M. K." and "Laureate" in h["tier"] for h in portal["honour_roll"]),
            f"Expected Deepak M. K. as Laureate in honour_roll: {portal['honour_roll']}",
        )

        # 2. Alumnus posts a new Career Opening & student applies linking Verified Recruiter Portfolio (USN)
        alumni_cookie = self._login("sanjana.alumni@uavtech.in")
        st_job, job_res, _ = self._req(
            "POST",
            "/api/alumni/jobs",
            {
                "alumni_name": "Sanjana Pai",
                "alumni_email": "sanjana.alumni@uavtech.in",
                "alumni_batch": 2021,
                "company": "AeroDynamics India",
                "title": "Flight Test Instrumentation Intern",
                "role_type": "Internship",
                "location_mode": "Bengaluru · Hybrid",
                "target_club": "saosc",
                "experience_level": "6th/7th Sem Students",
                "skills_required": "Pixhawk, Pitot Telemetry, Python",
                "application_target": "sanjana.alumni@uavtech.in",
                "deadline": "2027-03-15",
                "description": "6-month paid internship on UAV flight test instrumentation & telemetry analysis.",
            },
            cookie=alumni_cookie,
        )
        self.assertEqual(st_job, 201, f"Job creation failed: {job_res}")
        job_id = job_res["id"]

        student_cookie = self._login("shreya.saosc@sitmng.ac.in")
        st_apply, apply_res, _ = self._req(
            "POST",
            f"/api/alumni/jobs/{job_id}/interest",
            {
                "student_name": "Shreya Kulkarni",
                "usn": "4SN23AE029",
                "email": "shreya.saosc@sitmng.ac.in",
                "note": "Built redundant Pixhawk power harness and Pitot bench at SAOSC.",
            },
            cookie=student_cookie,
        )
        self.assertEqual(st_apply, 201, f"Job interest failed: {apply_res}")

        # Duplicate application for same USN returns 409
        st_dup, _, _ = self._req(
            "POST",
            f"/api/alumni/jobs/{job_id}/interest",
            {"student_name": "Shreya Kulkarni", "usn": "4SN23AE029", "email": "shreya.saosc@sitmng.ac.in"},
            cookie=student_cookie,
        )
        self.assertEqual(st_dup, 409)

        # Posting alumnus can see Shreya's linked USN applicant entry
        _, portal_alum, _ = self._req("GET", "/api/alumni/portal", cookie=alumni_cookie)
        new_job = next(j for j in portal_alum["jobs"] if j["id"] == job_id)
        self.assertTrue(any(a["usn"] == "4SN23AE029" for a in new_job["applicants"]))

        # 3. Alumnus submits an R&D Collaboration proposal directly to Dr. Praveen Shenoy
        st_rd, rd_res, _ = self._req(
            "POST",
            "/api/alumni/rd",
            {
                "alumni_name": "Sanjana Pai",
                "alumni_email": "sanjana.alumni@uavtech.in",
                "alumni_batch": 2021,
                "organization": "AeroDynamics India",
                "collab_type": "Joint Research Paper / Patent",
                "target_lab": "saosc",
                "title": "Low-Cost MEMS Pitot Calibration Under Tropical Gust Profiles",
                "technical_scope": "Co-authoring an experimental aerodynamic characterization study with SAOSC students.",
                "expected_outcome": "Joint IEEE/AIAA student conference paper with SIT Mangaluru co-authorship.",
                "preferred_slot": "Fridays 4 PM IST",
            },
            cookie=alumni_cookie,
        )
        self.assertEqual(st_rd, 201, f"R&D submit failed: {rd_res}")
        rd_id = rd_res["id"]

        # Non-HOD cannot review/approve R&D proposals
        st_forbid_rd, _, _ = self._req(
            "POST",
            f"/api/alumni/rd/{rd_id}/review",
            {"status": "active_collab", "faculty_response": "Unauthorized"},
            cookie=alumni_cookie,
        )
        self.assertEqual(st_forbid_rd, 403)

        # Dr. Praveen Shenoy (HOD & Sole Faculty In-Charge) activates the R&D collaboration
        hod_cookie = self._login("hod.aero@sitmng.ac.in")
        st_ok_rd, _, _ = self._req(
            "POST",
            f"/api/alumni/rd/{rd_id}/review",
            {"status": "active_collab", "faculty_response": "Approved — assigning 6th-sem SAOSC avionics team."},
            cookie=hod_cookie,
        )
        self.assertEqual(st_ok_rd, 200)

        # 4. HOD confers official Orbital Patron / Kármán Laureate Citation (non-HOD blocked)
        st_forbid_hon, _, _ = self._req(
            "POST",
            "/api/alumni/honors",
            {
                "alumni_email": "sanjana.alumni@uavtech.in",
                "alumni_name": "Sanjana Pai",
                "distinction_title": "Orbital Patron",
                "citation_note": "Unauthorized",
            },
            cookie=alumni_cookie,
        )
        self.assertEqual(st_forbid_hon, 403)

        st_hon, _, _ = self._req(
            "POST",
            "/api/alumni/honors",
            {
                "alumni_email": "sanjana.alumni@uavtech.in",
                "alumni_name": "Sanjana Pai",
                "distinction_title": "Kármán Laureate",
                "citation_note": "Conferred for sustained multi-pillar mentorship in UAV internships, R&D, and student workshops.",
            },
            cookie=hod_cookie,
        )
        self.assertEqual(st_hon, 201)

        _, portal_after, _ = self._req("GET", "/api/alumni/portal")
        sanjana = next(h for h in portal_after["honour_roll"] if h["email"] == "sanjana.alumni@uavtech.in")
        self.assertEqual(sanjana["tier"], "Kármán Laureate")
        self.assertEqual(sanjana["tier_key"], "laureate")
        self.assertGreaterEqual(sanjana["jobs_count"], 2)
        self.assertGreaterEqual(sanjana["rd_count"], 2)

    def test_12_alumni_component_contribution_and_recognition(self) -> None:
        # 1. Verify Alumni Portal exposes shipping address, open component requests, and verified patrons
        st, portal, _ = self._req("GET", "/api/alumni/portal")
        self.assertEqual(st, 200)
        self.assertIn("shipping_address", portal)
        self.assertIn("574143", portal["shipping_address"]["city_pin"])
        self.assertGreaterEqual(len(portal["component_requests"]), 4)
        self.assertGreaterEqual(len(portal["component_patrons"]), 2)

        # 2. Non-member student is blocked from submitting a SAOSC component request
        outsider_cookie = self._login("meghana.student@sitmng.ac.in")
        st_forbid, _, _ = self._req(
            "POST",
            "/api/alumni/component-requests",
            {
                "club_slug": "saosc",
                "project_name": "Unauthorized Build",
                "component_name": "Test Sensor",
                "category": "Sensor",
                "specifications": "3.3V I2C",
                "quantity_needed": 1,
            },
            cookie=outsider_cookie,
        )
        self.assertEqual(st_forbid, 403)

        # 3. Standard SAOSC member submits a request -> enters pending_hod until HOD verifies & publishes
        member_cookie = self._login("shreya.saosc@sitmng.ac.in")
        st_req, created_req, _ = self._req(
            "POST",
            "/api/alumni/component-requests",
            {
                "club_slug": "saosc",
                "project_name": "Garuda-X5 Redundant Power Monitor",
                "component_name": "Mauch PL-200 Hall Effect Current Sensor",
                "category": "Sensor",
                "manufacturer_model": "Mauch HS-200-HV",
                "specifications": "Up to 200A Hall-effect current sensor, 2S-14S LiPo, Pixhawk 6C JST-GH cable included.",
                "quantity_needed": 2,
                "unit": "units",
                "priority": "Essential",
            },
            cookie=member_cookie,
        )
        self.assertEqual(st_req, 201, f"Member component request failed: {created_req}")
        self.assertEqual(created_req["approval_status"], "pending_hod")
        req_id = created_req["id"]

        # HOD verifies & publishes request to the Alumni Portal
        hod_cookie = self._login("hod.aero@sitmng.ac.in")
        st_app, _, _ = self._req(
            "POST",
            f"/api/alumni/component-requests/{req_id}/approval",
            {"approval_status": "published"},
            cookie=hod_cookie,
        )
        self.assertEqual(st_app, 200)

        # 4. One-time Alumni registration with LinkedIn profile generates permanent Avartan Alumni ID
        st_reg, reg_res, _ = self._req(
            "POST",
            "/api/auth/register-alumni",
            {
                "full_name": "Kiran Rao",
                "email": "kiran.rao@aero-alumni.in",
                "password": "kiranpassword2026",
                "batch_year": 2018,
                "company_or_title": "Senior Avionics Architect, Bharat UAV Systems",
                "linkedin_url": "https://linkedin.com/in/kiran-rao-avionics",
                "former_club": "saosc",
                "non_monetary_pledge": True,
            },
        )
        self.assertEqual(st_reg, 201, f"Alumni registration failed: {reg_res}")
        alumni_reg_no = reg_res["alumni_reg_no"]
        self.assertTrue(alumni_reg_no.startswith("AVT-ALM-2018-"))
        self.assertEqual(reg_res["user"]["linkedin_url"], "https://linkedin.com/in/kiran-rao-avionics")

        # Lookup by permanent Alumni ID automatically maps full profile without retyping
        st_lkp, lkp_res, _ = self._req("GET", f"/api/alumni/lookup?q={alumni_reg_no}")
        self.assertEqual(st_lkp, 200, f"Alumni lookup failed: {lkp_res}")
        self.assertTrue(lkp_res["found"])
        self.assertEqual(lkp_res["profile"]["full_name"], "Kiran Rao")
        self.assertEqual(lkp_res["profile"]["linkedin_url"], "https://linkedin.com/in/kiran-rao-avionics")

        # Sign-in also works directly with the permanent Avartan Alumni ID
        st_id_login, id_login_res, _ = self._req(
            "POST",
            "/api/auth/login",
            {"identifier": alumni_reg_no, "password": "kiranpassword2026"},
        )
        self.assertEqual(st_id_login, 200, f"Alumni ID login failed: {id_login_res}")
        self.assertEqual(id_login_res["user"]["alumni_reg_no"], alumni_reg_no)

        # 5. Alumnus pledge without in-kind confirmation OR without compulsory component bill is rejected (400)
        st_bad_plg, _, _ = self._req(
            "POST",
            f"/api/alumni/component-requests/{req_id}/pledge",
            {
                "alumni_identifier": alumni_reg_no,
                "quantity_pledged": 2,
                "dispatch_method": "Direct Courier Shipment",
                "in_kind_confirmed": False,
                "bill_filename": "mauch-invoice.pdf",
                "bill_content_base64": SAMPLE_PDF_B64,
            },
        )
        self.assertEqual(st_bad_plg, 400)

        st_no_bill, no_bill_res, _ = self._req(
            "POST",
            f"/api/alumni/component-requests/{req_id}/pledge",
            {
                "alumni_identifier": alumni_reg_no,
                "quantity_pledged": 2,
                "dispatch_method": "Direct Courier Shipment",
                "in_kind_confirmed": True,
            },
        )
        self.assertEqual(st_no_bill, 400, f"Expected 400 when component bill omitted, got: {no_bill_res}")

        # 6. Seamless in-kind component pledge using ONLY Alumni ID + compulsory purchase bill -> 201
        st_plg, pledged, _ = self._req(
            "POST",
            f"/api/alumni/component-requests/{req_id}/pledge",
            {
                "alumni_identifier": alumni_reg_no,
                "quantity_pledged": 2,
                "dispatch_method": "Direct Courier Shipment",
                "courier_tracking": "DTDC #Z9928172",
                "expected_delivery_date": "2027-01-12",
                "in_kind_confirmed": True,
                "bill_filename": "mauch-pl200-bill.pdf",
                "bill_content_base64": SAMPLE_PDF_B64,
            },
        )
        self.assertEqual(st_plg, 201, f"Alumni seamless pledge failed: {pledged}")
        self.assertEqual(pledged["alumni_name"], "Kiran Rao")
        self.assertEqual(pledged["alumni_reg_no"], alumni_reg_no)
        self.assertTrue(pledged["bill_file_url"].startswith("/static/uploads/bills/"))
        self._track_bill(pledged["bill_file_url"])
        contrib_id = pledged["id"]

        # 7. Non-HOD (SAOSC Club Lead) is strictly blocked from authenticating physical receipt (403)
        lead_cookie = self._login("karthik.saosc@sitmng.ac.in")
        st_non_hod, _, _ = self._req(
            "POST",
            f"/api/alumni/component-contributions/{contrib_id}/receive",
            {"hod_password": "avartan2026"},
            cookie=lead_cookie,
        )
        self.assertEqual(st_non_hod, 403)

        # 8. HOD with wrong authentication password is rejected (401)
        st_bad_pw, _, _ = self._req(
            "POST",
            f"/api/alumni/component-contributions/{contrib_id}/receive",
            {"hod_password": "wrong-password"},
            cookie=hod_cookie,
        )
        self.assertEqual(st_bad_pw, 401)

        # 9. Dr. Praveen Shenoy authenticates physical receipt -> issues HOD-AUTH code & inducts directly into SAOSC Inventory
        st_rcv, rcv_res, _ = self._req(
            "POST",
            f"/api/alumni/component-contributions/{contrib_id}/receive",
            {
                "hod_password": "avartan2026",
                "asset_tag": "SAOSC-ALM-099",
                "bin_location": "Rack A3 — Alumni Contributed Stock",
                "recognition_message": "Verified and inducted into SAOSC Lab 104 by Dr. Praveen Shenoy.",
            },
            cookie=hod_cookie,
        )
        self.assertEqual(st_rcv, 200, f"HOD receipt authentication failed: {rcv_res}")
        self.assertEqual(rcv_res["asset_tag"], "SAOSC-ALM-099")
        self.assertTrue(rcv_res["hod_receipt_code"].startswith("HOD-AUTH-"))

        # Verify inducted asset exists in SAOSC Inventory Vault with full donor mapping & 2 serialized units
        st_inv, inv_res, _ = self._req("GET", "/api/inventory/by-tag/SAOSC-ALM-099", cookie=hod_cookie)
        self.assertEqual(st_inv, 200, f"Inducted asset lookup failed: {inv_res}")
        inv_item = inv_res["item"]
        self.assertEqual(inv_item["club_slug"], "saosc")
        self.assertEqual(inv_item["donor_name"], "Kiran Rao")
        self.assertEqual(inv_item["donor_reg_no"], alumni_reg_no)
        self.assertEqual(inv_item["donor_linkedin"], "https://linkedin.com/in/kiran-rao-avionics")
        self.assertEqual(inv_item["hod_receipt_code"], rcv_res["hod_receipt_code"])
        self.assertEqual(len(inv_item["serial_units"]), 2)

        # Verify donor recognition on Patrons Wall (with asset tag + auth code) & Honour Roll
        _, portal_final, _ = self._req("GET", "/api/alumni/portal")
        kiran_patron = next(p for p in portal_final["component_patrons"] if p["alumni_email"] == "kiran.rao@aero-alumni.in")
        self.assertEqual(kiran_patron["inducted_asset_tag"], "SAOSC-ALM-099")
        self.assertEqual(kiran_patron["hod_receipt_code"], rcv_res["hod_receipt_code"])
        self.assertEqual(kiran_patron["alumni_reg_no"], alumni_reg_no)

        kiran_honor = next(h for h in portal_final["honour_roll"] if h["email"] == "kiran.rao@aero-alumni.in")
        self.assertEqual(kiran_honor["components_count"], 1)
        self.assertEqual(kiran_honor["tier"], "Stratosphere Fellow")

    def test_13_sitmng_idt_showcase_and_alumni_feedback(self) -> None:
        # 1. Public IDT Showcase lists seeded SITMNG SIDE projects & bridges to sitmng.ac.in/idt/
        st, idt, _ = self._req("GET", "/api/idt/projects")
        self.assertEqual(st, 200, f"IDT showcase failed: {idt}")
        self.assertEqual(idt["portal_meta"]["url"], "https://sitmng.ac.in/idt/")
        self.assertGreaterEqual(idt["summary"]["published_projects"], 6)

        # 2. Alumni Portal exposes Student IDT Glimpse & Recruiter Portfolio links verified IDT record
        _, portal, _ = self._req("GET", "/api/alumni/portal")
        self.assertEqual(portal["idt_portal_url"], "https://sitmng.ac.in/idt/")
        self.assertEqual(len(portal["idt_glimpse"]), 3)

        _, karthik_res, _ = self._req("GET", "/api/contributors/4SN23AE014")
        self.assertTrue(
            any(p["discovery_code"] == "SIDE-2026-SIT-AE-005" for p in karthik_res["dossier"].get("idt_projects", [])),
            f"Expected SIDE-2026-SIT-AE-005 in Karthik's portfolio: {karthik_res['dossier'].get('idt_projects')}",
        )

        # 3. Student submits an AE IDT discovery -> enters pending_hod until HOD verifies & publishes
        student_cookie = self._login("meghana.student@sitmng.ac.in")
        st_sub, created, _ = self._req(
            "POST",
            "/api/idt/projects",
            {
                "title": "Solar-Powered Runway Wildlife Acoustic Deterrent for Coastal Airstrips",
                "side_enrollment_id": "SIDESIT26AE018",
                "semester_label": "Sem 2 · AE Sec A",
                "side_stage": "Step 2 · Working Prototype",
                "linked_club": "saosc",
                "field_site": "Bajpe & Valachil Perimeter, Mangaluru",
                "stakeholders_interviewed": 6,
                "sdg_tags": "SDG 9 · Industry & Innovation, SDG 15 · Life on Land",
                "problem_statement": "Coastal bird activity near training strips increases flight-safety risk during early morning sorties.",
                "prototype_summary": "Directional ultrasonic + acoustic test unit validated on SIT Aero ground field.",
            },
            cookie=student_cookie,
        )
        self.assertEqual(st_sub, 201, f"IDT submit failed: {created}")
        self.assertEqual(created["approval_status"], "pending_hod")
        proj_id = created["id"]

        # Non-HOD cannot publish pending IDT project (403)
        st_forbid, _, _ = self._req(
            "POST",
            f"/api/idt/projects/{proj_id}/approval",
            {"approval_status": "published"},
            cookie=student_cookie,
        )
        self.assertEqual(st_forbid, 403)

        # HOD verifies & publishes
        hod_cookie = self._login("hod.aero@sitmng.ac.in")
        st_pub, _, _ = self._req(
            "POST",
            f"/api/idt/projects/{proj_id}/approval",
            {"approval_status": "published"},
            cookie=hod_cookie,
        )
        self.assertEqual(st_pub, 200)

        # 4. Alumnus posts mentorship feedback using ONLY permanent Avartan Alumni ID (zero re-entry)
        st_fb, fb_res, _ = self._req(
            "POST",
            f"/api/idt/projects/{proj_id}/feedback",
            {
                "alumni_identifier": "AVT-ALM-2021-002",
                "feedback_type": "Field Testing Advice",
                "comment": "Log acoustic attenuation at 50 m and 100 m in humid coastal air before finalizing transducer selection.",
            },
        )
        self.assertEqual(st_fb, 201, f"Alumni IDT feedback failed: {fb_res}")
        self.assertEqual(fb_res["alumni_name"], "Sanjana Pai")
        self.assertEqual(fb_res["alumni_reg_no"], "AVT-ALM-2021-002")

        _, idt_after, _ = self._req("GET", "/api/idt/projects")
        found = next(p for p in idt_after["projects"] if p["id"] == proj_id)
        self.assertEqual(found["feedback_count"], 1)
        self.assertEqual(found["feedback"][0]["alumni_reg_no"], "AVT-ALM-2021-002")

    def test_14_single_source_joint_collab_anonymous_tracker_and_hod_badge(self) -> None:
        hod_cookie = self._login("hod.aero@sitmng.ac.in")

        # 1. Publish a Joint Alumni Collaboration lab equipment request (ZERO money fields stored)
        st_req, req_res, _ = self._req(
            "POST",
            "/api/alumni/component-requests",
            {
                "club_slug": "saosc",
                "project_name": "Subsonic Wind-Tunnel Aerodynamic Force Calibration",
                "component_name": "6-Component Wind-Tunnel Strain-Gauge Balance Assembly",
                "category": "Propulsion & Test Instrumentation",
                "manufacturer_model": "ATI Aero-6C-100",
                "specifications": "6-axis lift/drag/moment force balance with USB DAQ interface for SIT subsonic tunnel.",
                "quantity_needed": 1,
                "unit": "system",
                "priority": "Essential",
                "allow_joint_pledge": True,
            },
            cookie=hod_cookie,
        )
        self.assertEqual(st_req, 201, f"Joint request creation failed: {req_res}")
        req_id = req_res["id"]

        # 2. Lead Alumnus (Deepak M. K., public) leads single-source shipment & enters Co-Contributor (Sanjana Pai, ANONYMOUS) + attaches bill
        st_p1, p1, _ = self._req(
            "POST",
            f"/api/alumni/component-requests/{req_id}/pledge",
            {
                "alumni_identifier": "AVT-ALM-2019-001",
                "is_joint_collab": True,
                "quantity_pledged": 1,
                "is_anonymous": False,
                "co_contributors": [
                    {"identifier": "AVT-ALM-2021-002", "is_anonymous": True},
                ],
                "dispatch_method": "Joint Alumni Collaboration (Single-Source Shipment)",
                "bill_filename": "ati-balance-vendor-invoice.pdf",
                "bill_content_base64": SAMPLE_PDF_B64,
                "in_kind_confirmed": True,
            },
        )
        self.assertEqual(st_p1, 201, f"Single-source joint collaboration pledge failed: {p1}")
        self.assertEqual(p1["collaborators_count"], 2)
        self.assertEqual(p1.get("pledged_share_inr", 0), 0)
        self.assertTrue(p1["bill_file_url"].startswith("/static/uploads/bills/"))
        self._track_bill(p1["bill_file_url"])
        c1_id = p1["id"]

        # Verify public portal masks anonymous co-contributor identity while HOD retains internal record, and ZERO money is exposed
        _, pub_portal, _ = self._req("GET", "/api/alumni/portal")
        pub_req = next(r for r in pub_portal["component_requests"] if r["id"] == req_id)
        self.assertEqual(pub_req["estimated_cost_inr"], 0)
        self.assertEqual(pub_req["joint_contributors_count"], 2)
        pub_contrib = pub_req["contributions"][0]
        self.assertEqual(pub_contrib["pledged_share_inr"], 0)
        self.assertEqual(len(pub_contrib["co_contributors"]), 1)
        pub_co = pub_contrib["co_contributors"][0]
        self.assertTrue(pub_co["is_anonymous"])
        self.assertIn("Anonymous SIT Alumnus", pub_co["name"])
        self.assertEqual(pub_co["alumni_reg_no"], "")
        self.assertEqual(pub_co["email"], "")

        _, hod_portal, _ = self._req("GET", "/api/alumni/portal", cookie=hod_cookie)
        hod_req = next(r for r in hod_portal["component_requests"] if r["id"] == req_id)
        hod_co = hod_req["contributions"][0]["co_contributors"][0]
        self.assertEqual(hod_co["name"], "Sanjana Pai")
        self.assertIn("Publicly Anonymous", hod_co.get("privacy_note", ""))

        # 3. Live shipment stage tracking: non-owner blocked (403), direct 'inducted' blocked (403), Lead Alumnus succeeds (200)
        varun_cookie = self._login("varun.alumni@xrflight.io")
        st_bad_stg, _, _ = self._req(
            "POST",
            f"/api/alumni/component-contributions/{c1_id}/stage",
            {"shipment_stage": "in_transit"},
            cookie=varun_cookie,
        )
        self.assertEqual(st_bad_stg, 403)

        deepak_cookie = self._login("deepak.alumni@aerospace.in")
        st_bad_ind, _, _ = self._req(
            "POST",
            f"/api/alumni/component-contributions/{c1_id}/stage",
            {"shipment_stage": "inducted"},
            cookie=deepak_cookie,
        )
        self.assertEqual(st_bad_ind, 403)

        st_ok_stg, stg_res, _ = self._req(
            "POST",
            f"/api/alumni/component-contributions/{c1_id}/stage",
            {
                "shipment_stage": "arrived_sit",
                "courier_tracking": "ATI Direct Freight #FR-2026-88",
                "shipment_note": "Delivered from single source to SIT Valachil Aeronautical Department desk.",
            },
            cookie=deepak_cookie,
        )
        self.assertEqual(st_ok_stg, 200, f"Stage update failed: {stg_res}")
        self.assertEqual(stg_res["shipment_stage"], "arrived_sit")

        # 4. HOD authenticates single-source joint shipment, inducts into SAOSC inventory, & awards Badges of Honour + HOD note
        personal_note = "Thank you for uniting to equip our subsonic wind-tunnel laboratory with a six-component balance."
        st_rcv, rcv_res, _ = self._req(
            "POST",
            f"/api/alumni/component-contributions/{c1_id}/receive",
            {
                "hod_password": "avartan2026",
                "asset_tag": "SAOSC-ALM-088",
                "bin_location": "Wind-Tunnel Bay 2 — Joint Alumni Collaboration",
                "badge_title": "Joint Collaboration Patron",
                "hod_personal_note": personal_note,
            },
            cookie=hod_cookie,
        )
        self.assertEqual(st_rcv, 200, f"Joint shipment receipt auth failed: {rcv_res}")
        self.assertTrue(rcv_res["badge_code"].startswith("AVT-HON-"))

        # Check inducted asset credits Lead (Deepak) + Anonymous Co-Contributor without exposing Sanjana's name to club members
        lead_cookie = self._login("karthik.saosc@sitmng.ac.in")
        st_inv, inv_res, _ = self._req("GET", "/api/inventory/by-tag/SAOSC-ALM-088", cookie=lead_cookie)
        self.assertEqual(st_inv, 200)
        self.assertIn("Deepak M. K.", inv_res["item"]["donor_name"])
        self.assertIn("Anonymous Alumnus", inv_res["item"]["donor_name"])
        self.assertNotIn("Sanjana", inv_res["item"]["donor_name"])

        # Check Leaderboard (honour_roll) credits BOTH Lead & Anonymous Co-Contributor with Badge of Honour + HOD note
        _, final_portal, _ = self._req("GET", "/api/alumni/portal")
        anon_honour = next(h for h in final_portal["honour_roll"] if h.get("is_anonymous"))
        self.assertEqual(anon_honour["primary_badge"], "Joint Collaboration Patron")
        self.assertEqual(anon_honour["latest_hod_note"], personal_note)

    def test_15_zero_retype_alumni_and_enrollment_code_everywhere(self) -> None:
        # 1. Login directly via SIT Enrollment Number (USN) AND via Avartan Alumni Code
        st_usn, u_res, _ = self._req("POST", "/api/auth/login", {"identifier": "4SN17AE033", "password": "avartan2026"})
        self.assertEqual(st_usn, 200, f"USN alumni login failed: {u_res}")
        self.assertEqual(u_res["user"]["full_name"], "Sanjana Pai")

        st_code, c_res, _ = self._req("POST", "/api/auth/login", {"identifier": "AVT-ALM-2021-002", "password": "avartan2026"})
        self.assertEqual(st_code, 200, f"Alumni code login failed: {c_res}")
        self.assertEqual(c_res["user"]["usn"], "4SN17AE033")

        # 2. Post Career/Internship Opening using ONLY Alumni Code (zero personal details!)
        st_job, job_res, _ = self._req(
            "POST",
            "/api/alumni/jobs",
            {
                "alumni_identifier": "AVT-ALM-2021-002",
                "title": "Autopilot HIL Simulation Intern",
                "role_type": "Internship",
                "location_mode": "Bengaluru · Hybrid",
                "skills_required": "ArduPilot, MATLAB, Python",
                "deadline": "2027-04-01",
                "description": "Six-month avionics HIL verification internship for SIT Aero students.",
            },
        )
        self.assertEqual(st_job, 201, f"Zero-retype job posting failed: {job_res}")
        self.assertEqual(job_res["alumni_name"], "Sanjana Pai")
        job_id = job_res["id"]

        # 3. Student applies to Internship using ONLY Enrollment Number (USN)
        st_app, app_res, _ = self._req(
            "POST",
            f"/api/alumni/jobs/{job_id}/interest",
            {"participant_identifier": "4SN23AE014", "note": "Led Garuda-X5 flight test bench at SAOSC."},
        )
        self.assertEqual(st_app, 201, f"Zero-retype job apply failed: {app_res}")
        self.assertEqual(app_res["student_name"], "Karthik Nayak")
        self.assertEqual(app_res["usn"], "4SN23AE014")

        # 4. Propose Workshop using ONLY SIT Enrollment Number (4SN15AE011 -> Deepak M. K.)
        st_ws, ws_res, _ = self._req(
            "POST",
            "/api/alumni/contributions",
            {
                "alumni_identifier": "4SN15AE011",
                "club_slug": "lakshya",
                "contribution_type": "Hands-On Workshop",
                "title": "Static-Fire DAQ Signal Conditioning Workshop",
                "abstract": "Practical noise filtering and load-cell calibration workshop.",
                "delivery_mode": "On-Campus at SIT",
                "proposed_date": "2027-03-10",
                "non_monetary_confirmed": True,
            },
        )
        self.assertEqual(st_ws, 201, f"Zero-retype workshop proposal failed: {ws_res}")
        self.assertEqual(ws_res["alumni_name"], "Deepak M. K.")

        # 5. Volunteer on open Lab Expertise Need using ONLY Alumni Code (AVT-ALM-2022-003 -> Varun Acharya)
        _, ov, _ = self._req("GET", "/api/alumni/overview")
        open_need = next(n for n in ov["expertise_needs"] if n["status"] == "open")
        st_vol, vol_res, _ = self._req(
            "POST",
            f"/api/alumni/needs/{open_need['id']}/volunteer",
            {
                "alumni_identifier": "AVT-ALM-2022-003",
                "delivery_mode": "Live Online",
                "proposed_date": "2027-03-14",
                "non_monetary_confirmed": True,
            },
        )
        self.assertEqual(st_vol, 201, f"Zero-retype need volunteer failed: {vol_res}")
        self.assertEqual(vol_res["alumni_name"], "Varun Acharya")

        # 6. Register Workshop Interest / Seat using ONLY Enrollment Number (USN) AND using Alumni Code
        approved_ws = ov["upcoming_sessions"][0]
        st_r1, r1, _ = self._req(
            "POST",
            f"/api/alumni/contributions/{approved_ws['id']}/register",
            {"participant_identifier": "4SN24AE029"},
        )
        self.assertEqual(st_r1, 201, f"Zero-retype student workshop RSVP failed: {r1}")
        self.assertEqual(r1["participant_name"], "Rohan Kulal")

        st_r2, r2, _ = self._req(
            "POST",
            f"/api/alumni/contributions/{approved_ws['id']}/register",
            {"participant_identifier": "AVT-ALM-2021-002"},
        )
        self.assertEqual(st_r2, 201, f"Zero-retype alumni workshop RSVP failed: {r2}")
        self.assertEqual(r2["participant_name"], "Sanjana Pai")

        # 7. Propose R&D Collaboration using ONLY Alumni Code (AVT-ALM-2019-001 -> Deepak M. K.)
        st_rd, rd_res, _ = self._req(
            "POST",
            "/api/alumni/rd",
            {
                "alumni_identifier": "AVT-ALM-2019-001",
                "collab_type": "Joint R&D Prototype",
                "target_lab": "lakshya",
                "title": "Hybrid Nozzle Erosion Optical Telemetry Study",
                "technical_scope": "Collaborative optical measurement study during Lab 202 static firings.",
                "expected_outcome": "Joint undergraduate research publication with SIT.",
            },
        )
        self.assertEqual(st_rd, 201, f"Zero-retype R&D proposal failed: {rd_res}")
        self.assertEqual(rd_res["alumni_name"], "Deepak M. K.")

    def test_16_unified_member_sensor_borrow_requisition_workflow(self) -> None:
        # 1. Unauthenticated borrow catalog access is strictly rejected (401)
        st_unauth, _, _ = self._req("GET", "/api/inventory/borrow-catalog")
        self.assertEqual(st_unauth, 401)

        # 2. Signed-in student browses hardware across all 3 clubs (SAOSC, Lakshya, Parallax)
        student_cookie = self._login("meghana.student@sitmng.ac.in")
        st_cat, cat, _ = self._req("GET", "/api/inventory/borrow-catalog", cookie=student_cookie)
        self.assertEqual(st_cat, 200, f"Borrow catalog failed: {cat}")
        club_slugs = {i["club_slug"] for i in cat["items"]}
        self.assertEqual(club_slugs, {"saosc", "lakshya", "parallax"})

        # 3. Non-member student is blocked (403) from applying for member-restricted hardware
        restricted = next(i for i in cat["items"] if not i["allow_non_member_borrow"] and i["available_qty"] > 0)
        self.assertFalse(restricted["can_apply"])
        st_forbid, _, _ = self._req(
            "POST",
            "/api/inventory/borrow-requests",
            {
                "item_id": restricted["id"],
                "participant_identifier": "4SN24AE018",
                "quantity_requested": 1,
                "needed_from": "2027-02-10",
                "expected_return_date": "2027-02-17",
                "project_purpose": "Unauthorized non-member request check.",
            },
            cookie=student_cookie,
        )
        self.assertEqual(st_forbid, 403)

        # 4. Non-member student applies for an open SAOSC sensor using ONLY Enrollment No. (USN)
        open_saosc = next(
            i for i in cat["items"]
            if i["club_slug"] == "saosc" and i["allow_non_member_borrow"] and i["available_qty"] > 0 and i["item_type"] == "returnable"
        )
        avail_before = open_saosc["available_qty"]
        st_req, req_res, _ = self._req(
            "POST",
            "/api/inventory/borrow-requests",
            {
                "item_id": open_saosc["id"],
                "participant_identifier": "4SN24AE018",
                "quantity_requested": 1,
                "needed_from": "2027-02-10",
                "expected_return_date": "2027-02-17",
                "project_purpose": "Sem 4 Aerodynamics mini-project airspeed validation.",
            },
            cookie=student_cookie,
        )
        self.assertEqual(st_req, 201, f"Borrow application failed: {req_res}")
        self.assertEqual(req_res["requester_name"], "Meghana Bhat")
        self.assertTrue(req_res["requisition_code"].startswith("REQ-SAOSC-"))
        req_id = req_res["id"]

        # 5. Duplicate pending requisition for same item returns 409
        st_dup, _, _ = self._req(
            "POST",
            "/api/inventory/borrow-requests",
            {
                "item_id": open_saosc["id"],
                "participant_identifier": "4SN24AE018",
                "quantity_requested": 1,
                "needed_from": "2027-02-10",
                "expected_return_date": "2027-02-17",
                "project_purpose": "Duplicate attempt.",
            },
            cookie=student_cookie,
        )
        self.assertEqual(st_dup, 409)

        # 6. Regular student cannot approve (403); SAOSC Club Lead approves & issues atomically (200)
        st_bad_rev, _, _ = self._req(
            "POST",
            f"/api/inventory/borrow-requests/{req_id}/review",
            {"decision": "approve_and_issue"},
            cookie=student_cookie,
        )
        self.assertEqual(st_bad_rev, 403)

        saosc_lead_cookie = self._login("karthik.saosc@sitmng.ac.in")
        st_ok_rev, rev_res, _ = self._req(
            "POST",
            f"/api/inventory/borrow-requests/{req_id}/review",
            {"decision": "approve_and_issue", "review_note": "Verified bench requirement."},
            cookie=saosc_lead_cookie,
        )
        self.assertEqual(st_ok_rev, 200, f"SAOSC Lead approve_and_issue failed: {rev_res}")
        self.assertEqual(rev_res["transaction"]["borrower_usn"], "4SN24AE018")
        self.assertTrue(bool(rev_res["transaction"]["serial_number"]))

        # Verify stock decremented and student's My Applications reflects approved_issued + serial
        _, cat_after, _ = self._req("GET", "/api/inventory/borrow-catalog", cookie=student_cookie)
        updated_item = next(i for i in cat_after["items"] if i["id"] == open_saosc["id"])
        self.assertEqual(updated_item["available_qty"], avail_before - 1)
        my_req = next(r for r in cat_after["my_requests"] if r["id"] == req_id)
        self.assertEqual(my_req["status"], "approved_issued")
        self.assertEqual(my_req["issued_serial"], rev_res["transaction"]["serial_number"])

        # 7. Controlled Lakshya stock requires Faculty/HOD sign-off even during requisition approval
        lak_lead_cookie = self._login("ananya.lakshya@sitmng.ac.in")
        _, lak_cat, _ = self._req("GET", "/api/inventory/borrow-catalog", cookie=lak_lead_cookie)
        controlled_lak = next(
            i for i in lak_cat["items"]
            if i["club_slug"] == "lakshya" and i["requires_faculty_signoff"] and i["available_qty"] > 0
        )
        st_ctrl_req, ctrl_res, _ = self._req(
            "POST",
            "/api/inventory/borrow-requests",
            {
                "item_id": controlled_lak["id"],
                "quantity_requested": 1,
                "needed_from": "2027-02-12",
                "expected_return_date": "2027-02-12",
                "project_purpose": "Supervised Lab 202 static-fire propellant test.",
            },
            cookie=lak_lead_cookie,
        )
        self.assertEqual(st_ctrl_req, 201, f"Lakshya controlled requisition failed: {ctrl_res}")
        ctrl_req_id = ctrl_res["id"]

        # Student club lead cannot self-approve controlled stock (403)
        st_ctrl_block, _, _ = self._req(
            "POST",
            f"/api/inventory/borrow-requests/{ctrl_req_id}/review",
            {"decision": "approve_and_issue"},
            cookie=lak_lead_cookie,
        )
        self.assertEqual(st_ctrl_block, 403)

        # HOD (Dr. Praveen Shenoy) sees pending requisitions in Governance and approves controlled stock (200)
        hod_cookie = self._login("hod.aero@sitmng.ac.in")
        _, gov, _ = self._req("GET", "/api/governance/dashboard", cookie=hod_cookie)
        self.assertTrue(
            any(r["id"] == ctrl_req_id for r in gov.get("pending_borrow_requests", [])),
            "Controlled Lakshya requisition missing from HOD governance dashboard",
        )
        st_ctrl_hod, hod_rev, _ = self._req(
            "POST",
            f"/api/inventory/borrow-requests/{ctrl_req_id}/review",
            {"decision": "approve_and_issue", "review_note": "Cleared under HOD safety protocol."},
            cookie=hod_cookie,
        )
        self.assertEqual(st_ctrl_hod, 200, f"HOD controlled requisition approval failed: {hod_rev}")

        # 8. Custodian direct manual issue works with ONLY participant_identifier (USN auto-map)
        st_dir, dir_res, _ = self._req(
            "POST",
            "/api/inventory/issue",
            {
                "item_id": open_saosc["id"],
                "participant_identifier": "4SN24AE032",
                "quantity": 1,
                "due_date": "2027-02-20",
                "purpose": "Direct custodian bench issue via USN auto-map.",
            },
            cookie=saosc_lead_cookie,
        )
        self.assertEqual(st_dir, 201, f"USN-mapped direct issue failed: {dir_res}")
        self.assertEqual(dir_res["transaction"]["borrower_name"], "Shreya Poojary")
        self.assertEqual(dir_res["transaction"]["borrower_usn"], "4SN24AE032")

    def test_17_voluntary_alumni_hardware_shipment_and_hod_lab_assignment(self) -> None:
        # 1. Seeded voluntary alumni shipment (AVT-GIFT-001) appears on Alumni Portal with HOD Discretion label
        _, pub_init, _ = self._req("GET", "/api/alumni/portal")
        gift1 = next((r for r in pub_init["component_requests"] if r["request_code"] == "AVT-GIFT-001"), None)
        self.assertIsNotNone(gift1, "Seeded AVT-GIFT-001 voluntary alumni shipment missing")
        self.assertTrue(gift1["is_alumni_initiated"])
        self.assertTrue(gift1["hod_assign_lab"])
        self.assertEqual(gift1["club_display_label"], "Received by HOD Only")

        # 2. Voluntary shipment without in_kind_confirmed OR without compulsory bill is rejected (400)
        st_bad, _, _ = self._req(
            "POST",
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": "AVT-ALM-2021-002",
                "component_name": "Fluke 17B+ Digital Multimeter",
                "category": "Propulsion & Test Instrumentation",
                "specifications": "Auto-ranging true-RMS avionics bench multimeter.",
                "quantity_pledged": 2,
                "dispatch_method": "Direct Courier Shipment",
                "in_kind_confirmed": False,
                "bill_filename": "fluke-bill.pdf",
                "bill_content_base64": SAMPLE_PDF_B64,
            },
        )
        self.assertEqual(st_bad, 400)

        st_vol_nobill, _, _ = self._req(
            "POST",
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": "AVT-ALM-2021-002",
                "component_name": "Fluke 17B+ Digital Multimeter",
                "category": "Propulsion & Test Instrumentation",
                "specifications": "Auto-ranging true-RMS avionics bench multimeter.",
                "quantity_pledged": 2,
                "dispatch_method": "Direct Courier Shipment",
                "in_kind_confirmed": True,
            },
        )
        self.assertEqual(st_vol_nobill, 400)

        # 3. Alumnus logs voluntary shipment using ONLY Alumni Code + compulsory component bill + Anonymous + HOD Discretion
        st_vol, vol_res, _ = self._req(
            "POST",
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": "AVT-ALM-2021-002",
                "component_name": "VectorNav VN-100 Industrial 9-Axis IMU Sensor",
                "category": "Sensor",
                "club_slug": "hod_discretion",
                "item_condition": "Industry Surplus — Tested Working",
                "manufacturer_model": "VectorNav VN-100 Rugged",
                "quantity_pledged": 2,
                "unit": "units",
                "specifications": "Calibrated 9-axis tactical-grade IMU with SPI/UART interface and aluminum enclosure.",
                "dispatch_method": "Direct Courier Shipment",
                "courier_tracking": "BlueDart Air #BD-552091",
                "expected_delivery_date": "2027-02-18",
                "notes": "Tested in our flight controls lab; Dr. Praveen Shenoy may allocate to whichever club needs it most.",
                "bill_filename": "vectornav-vn100-bill.pdf",
                "bill_content_base64": SAMPLE_PDF_B64,
                "is_anonymous": True,
                "in_kind_confirmed": True,
            },
        )
        self.assertEqual(st_vol, 201, f"Voluntary alumni shipment failed: {vol_res}")
        self.assertTrue(vol_res["request_code"].startswith("AVT-GIFT-"))
        self.assertTrue(vol_res["is_alumni_initiated"])
        self.assertTrue(vol_res["hod_assign_lab"])
        self.assertTrue(vol_res["is_anonymous"])
        self.assertEqual(vol_res["alumni_name"], "Anonymous SIT Alumnus")
        self.assertEqual(vol_res["shipment_stage"], "in_transit")
        self.assertTrue(vol_res["bill_file_url"].startswith("/static/uploads/bills/"))
        self._track_bill(vol_res["bill_file_url"])
        contrib_id = vol_res["id"]
        gift_code = vol_res["request_code"]

        # 4. Verify public portal masks BOTH requested_by_name AND contribution identity while HOD retains private record
        _, pub_after, _ = self._req("GET", "/api/alumni/portal")
        pub_gift = next(r for r in pub_after["component_requests"] if r["request_code"] == gift_code)
        self.assertIn("Anonymous SIT Alumnus", pub_gift["requested_by_name"])
        self.assertEqual(pub_gift["requested_by_usn"], "")
        self.assertIn("Anonymous SIT Alumnus", pub_gift["contributions"][0]["alumni_name"])

        hod_cookie = self._login("hod.aero@sitmng.ac.in")
        _, hod_gov, _ = self._req("GET", "/api/governance/dashboard", cookie=hod_cookie)
        gov_ship = next((s for s in hod_gov["pending_component_shipments"] if s["id"] == contrib_id), None)
        self.assertIsNotNone(gov_ship, "Voluntary alumni shipment missing from HOD governance queue")
        self.assertEqual(gov_ship["alumni_name"], "Sanjana Pai")
        self.assertTrue(bool(gov_ship["is_alumni_initiated"]))
        self.assertTrue(bool(gov_ship["hod_assign_lab"]))

        # 5. Alumnus advances live 5-stage shipment stepper to arrived_sit
        sanjana_cookie = self._login("sanjana.alumni@uavtech.in")
        st_stg, stg_res, _ = self._req(
            "POST",
            f"/api/alumni/component-contributions/{contrib_id}/stage",
            {"shipment_stage": "arrived_sit", "shipment_note": "Signed at SIT Valachil Aeronautical Department office."},
            cookie=sanjana_cookie,
        )
        self.assertEqual(st_stg, 200, f"Stage advance failed: {stg_res}")
        self.assertEqual(stg_res["shipment_stage"], "arrived_sit")

        # 6. Dr. Praveen Shenoy authenticates receipt, assigns directly to Srinivas Lakshya, inducts 2 serials, & awards Badge of Honour
        hod_note = "Thank you for thoughtfully shipping these calibrated VectorNav IMUs to SIT; assigned to Lakshya avionics."
        st_rcv, rcv_res, _ = self._req(
            "POST",
            f"/api/alumni/component-contributions/{contrib_id}/receive",
            {
                "hod_password": "avartan2026",
                "target_club_slug": "lakshya",
                "badge_title": "Laboratory Pioneer",
                "hod_personal_note": hod_note,
            },
            cookie=hod_cookie,
        )
        self.assertEqual(st_rcv, 200, f"HOD voluntary receipt failed: {rcv_res}")
        self.assertEqual(rcv_res["club_slug"], "lakshya")
        self.assertTrue(rcv_res["asset_tag"].startswith("LAK-ALM-"))
        self.assertTrue(rcv_res["hod_receipt_code"].startswith("HOD-AUTH-"))
        self.assertTrue(rcv_res["badge_code"].startswith("AVT-HON-"))

        # Verify inducted hardware appears in Lakshya vault with 2 serial units and respects donor anonymity for student lead
        lak_lead_cookie = self._login("ananya.lakshya@sitmng.ac.in")
        st_inv, inv_res, _ = self._req("GET", f"/api/inventory/by-tag/{rcv_res['asset_tag']}", cookie=lak_lead_cookie)
        self.assertEqual(st_inv, 200, f"Lakshya vault lookup failed: {inv_res}")
        self.assertEqual(inv_res["item"]["club_slug"], "lakshya")
        self.assertEqual(len(inv_res["item"]["serial_units"]), 2)
        self.assertIn("Anonymous SIT Alumnus", inv_res["item"]["donor_name"])
        self.assertNotIn("Sanjana", inv_res["item"]["donor_name"])

        # Verify leaderboard displays Badge of Honour + personalized HOD note
        _, final_portal, _ = self._req("GET", "/api/alumni/portal")
        self.assertTrue(
            any(h.get("is_anonymous") and h.get("latest_hod_note") == hod_note for h in final_portal["honour_roll"]),
            "Voluntary shipment anonymous patron Badge of Honour + HOD note missing from leaderboard",
        )

    def test_18_instant_receipt_compulsory_bill_zero_money_and_single_source_collab(self) -> None:
        # 1. Verify Alumni Portal shipping address is exclusively Dr. Praveen Shenoy (HOD) & zero money on seeded requests
        _, portal, _ = self._req("GET", "/api/alumni/portal")
        ship = portal["shipping_address"]
        self.assertIn("Dr. Praveen Shenoy", ship["recipient"])
        self.assertIn("Head of Department", ship["recipient"])
        self.assertIn("exclusively", ship.get("hod_only_policy", "").lower())
        for req in portal["component_requests"]:
            self.assertEqual(req.get("estimated_cost_inr", 0), 0)
            for cc in req.get("contributions", []):
                self.assertEqual(cc.get("pledged_share_inr", 0), 0)
                self.assertTrue(bool(cc.get("bill_file_url")), f"Seeded contribution {cc['id']} missing bill_file_url")

        # 2. Lead Alumnus initiates a Voluntary Single-Source Joint Alumni Collaboration entering Co-Contributor Alumni Code + compulsory bill
        st_j1, j1, _ = self._req(
            "POST",
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": "AVT-ALM-2019-001",
                "allow_joint_pledge": True,
                "is_joint_collab": True,
                "co_contributors": [
                    {"identifier": "AVT-ALM-2022-003", "is_anonymous": False},
                ],
                "component_name": "FLIR A50 Thermal Imaging Camera for Composite Inspection",
                "category": "Propulsion & Test Instrumentation",
                "club_slug": "saosc",
                "item_condition": "Brand New",
                "manufacturer_model": "Teledyne FLIR A50-R",
                "quantity_pledged": 1,
                "unit": "system",
                "specifications": "464x348 thermal radiometric camera with Ethernet PoE for nozzle & composite thermal NDT.",
                "dispatch_method": "Joint Alumni Collaboration (Single-Source Shipment)",
                "bill_filename": "flir-a50-purchase-invoice.pdf",
                "bill_content_base64": SAMPLE_PDF_B64,
                "in_kind_confirmed": True,
            },
        )
        self.assertEqual(st_j1, 201, f"Single-source joint voluntary shipment failed: {j1}")
        self.assertTrue(j1["pledge_receipt_no"].startswith("AVT-SHP-"))
        self.assertTrue(j1["hod_assign_lab"], "Voluntary shipment must always be locked to HOD-only receipt regardless of club_slug")
        self.assertTrue(j1["allow_joint_pledge"])
        self.assertTrue(j1["is_joint_collab"])
        self.assertEqual(j1["collaborators_count"], 2)
        self.assertEqual(len(j1["co_contributors"]), 1)
        self.assertEqual(j1["co_contributors"][0]["name"], "Varun Acharya")
        self.assertEqual(j1["co_contributors"][0]["alumni_reg_no"], "AVT-ALM-2022-003")
        self.assertTrue(j1["bill_file_url"].startswith("/static/uploads/bills/"))
        self._track_bill(j1["bill_file_url"])

        # Instant receipt contains Lead + Co-Contributor + Attached Bill + HoD-Only address + ZERO rupee symbols
        receipt = j1["receipt"]
        self.assertEqual(receipt["pledge_receipt_no"], j1["pledge_receipt_no"])
        self.assertIn("Dr. Praveen Shenoy", receipt["shipping_address"]["recipient"])
        self.assertEqual(receipt["collaborators_count"], 2)
        self.assertEqual(receipt["co_contributors"][0]["name"], "Varun Acharya")
        self.assertEqual(receipt["bill_file_url"], j1["bill_file_url"])
        receipt_json = json.dumps(receipt)
        self.assertNotIn("₹", receipt_json)
        self.assertNotIn("INR", receipt_json)
        c1_id = j1["id"]

        # 3. Re-fetching receipt via GET /api/alumni/component-contributions/{id}/receipt works cleanly
        st_rec, rec_res, _ = self._req("GET", f"/api/alumni/component-contributions/{c1_id}/receipt")
        self.assertEqual(st_rec, 200, f"Receipt fetch failed: {rec_res}")
        self.assertEqual(rec_res["receipt"]["pledge_receipt_no"], j1["pledge_receipt_no"])
        self.assertEqual(rec_res["receipt"]["bill_file_url"], j1["bill_file_url"])
        self.assertEqual(len(rec_res["receipt"]["co_contributors"]), 1)
        self.assertIn("Dr. Praveen Shenoy", rec_res["receipt"]["shipping_address"]["recipient"])

        # 4. Single-source Joint Alumni Collaboration directly on an open lab request (AVT-COMP-003) with Co-Contributor + compulsory bill
        open_req = next(r for r in portal["component_requests"] if r["request_code"] == "AVT-COMP-003")
        st_open_j, open_j, _ = self._req(
            "POST",
            f"/api/alumni/component-requests/{open_req['id']}/pledge",
            {
                "alumni_identifier": "AVT-ALM-2021-002",
                "is_joint_collab": True,
                "quantity_pledged": 1,
                "co_contributors": [
                    {"identifier": "4SN15AE011", "is_anonymous": False},
                ],
                "dispatch_method": "Joint Alumni Collaboration (Single-Source Shipment)",
                "bill_filename": "telemetry-kit-bill.pdf",
                "bill_content_base64": SAMPLE_PDF_B64,
                "in_kind_confirmed": True,
            },
        )
        self.assertEqual(st_open_j, 201, f"Single-source joint pledge on open request failed: {open_j}")
        self.assertTrue(open_j["pledge_receipt_no"].startswith("AVT-SHP-"))
        self.assertNotEqual(open_j["pledge_receipt_no"], j1["pledge_receipt_no"])
        self.assertEqual(open_j["collaborators_count"], 2)
        self.assertEqual(open_j["co_contributors"][0]["name"], "Deepak M. K.")
        self._track_bill(open_j["bill_file_url"])

    def test_19_chrome_app_pwa_manifest_service_worker_and_icons(self) -> None:
        # 1. Root SPA HTML links manifest.webmanifest, theme-color, apple-touch-icon, and pwa.js
        st_html, html, _ = self._req("GET", "/")
        self.assertEqual(st_html, 200)
        self.assertIn('rel="manifest" href="/manifest.webmanifest"', html)
        self.assertIn('name="theme-color"', html)
        self.assertIn("/static/js/pwa.js", html)

        # 2. /manifest.webmanifest served with application/manifest+json, standalone display, PNG icons, & shortcuts
        st_m, manifest_raw, m_hdrs = self._req("GET", "/manifest.webmanifest")
        self.assertEqual(st_m, 200, f"Manifest fetch failed: {manifest_raw}")
        self.assertIn("application/manifest+json", m_hdrs.get("content-type", ""))
        manifest = json.loads(manifest_raw) if isinstance(manifest_raw, str) else manifest_raw
        self.assertEqual(manifest["short_name"], "Avartan")
        self.assertEqual(manifest["display"], "standalone")
        self.assertEqual(manifest["scope"], "/")
        self.assertGreaterEqual(len(manifest["icons"]), 4)
        self.assertGreaterEqual(len(manifest["shortcuts"]), 5)

        # Verify every declared PNG icon is reachable and is a valid PNG binary
        for icon in manifest["icons"]:
            conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
            conn.request("GET", icon["src"])
            resp = conn.getresponse()
            raw = resp.read()
            conn.close()
            self.assertEqual(resp.status, 200, f"Icon missing: {icon['src']}")
            self.assertIn("image/png", resp.getheader("Content-Type", ""))
            self.assertTrue(raw.startswith(b"\x89PNG\r\n\x1a\n"), f"Invalid PNG header for {icon['src']}")

        # 3. Root /sw.js served as JavaScript with Service-Worker-Allowed: /
        st_sw, sw_js, sw_hdrs = self._req("GET", "/sw.js")
        self.assertEqual(st_sw, 200)
        self.assertIn("javascript", sw_hdrs.get("content-type", ""))
        self.assertEqual(sw_hdrs.get("service-worker-allowed"), "/")
        self.assertIn("avartan-chrome-app", sw_js)
        self.assertIn("/api/", sw_js)

        # 4. /favicon.ico returns valid PNG (no 404s in Chrome)
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn.request("GET", "/favicon.ico")
        fresp = conn.getresponse()
        fraw = fresp.read()
        conn.close()
        self.assertEqual(fresp.status, 200)
        self.assertTrue(fraw.startswith(b"\x89PNG\r\n\x1a\n"))

    def test_20_alumni_internship_prerequisites_resume_linkedin_and_idt(self) -> None:
        # 1. Student USN lookup returns verified active club memberships & SITMNG IDT projects
        st_lkp, lkp, _ = self._req("GET", "/api/alumni/lookup?q=4SN23AE014")
        self.assertEqual(st_lkp, 200, f"Student USN lookup failed: {lkp}")
        prof = lkp["profile"]
        self.assertEqual(prof["full_name"], "Karthik Nayak")
        self.assertTrue(any(m["club_slug"] == "saosc" for m in prof.get("memberships", [])))
        idt_list = prof.get("idt_projects", [])
        self.assertTrue(any(p["discovery_code"] == "SIDE-2026-SIT-AE-005" for p in idt_list))
        karthik_idt_id = next(p["id"] for p in idt_list if p["discovery_code"] == "SIDE-2026-SIT-AE-005")

        # 2. Seeded internship openings include structured prerequisites & Karthik's seeded dossier attachments
        hod_cookie = self._login("hod.aero@sitmng.ac.in")
        _, hod_portal, _ = self._req("GET", "/api/alumni/portal", cookie=hod_cookie)
        first_job = next(j for j in hod_portal["jobs"] if "ArduPilot" in j["title"])
        self.assertGreaterEqual(len(first_job["prerequisites_list"]), 2)
        self.assertTrue(first_job["require_resume"])
        self.assertTrue(first_job["require_linkedin"])
        self.assertGreaterEqual(len(first_job["applicants"]), 1)
        seeded_app = first_job["applicants"][0]
        self.assertEqual(seeded_app["resume_file_url"], "/static/docs/sample-student-resume.pdf")
        self.assertTrue(any(p["discovery_code"] == "SIDE-2026-SIT-AE-005" for p in seeded_app["idt_projects"]))

        # 3. Alumnus posts an Internship with strict Prerequisites (Resume + LinkedIn + IDT + Active SAOSC Member)
        st_job, created_job, _ = self._req(
            "POST",
            "/api/alumni/jobs",
            {
                "alumni_identifier": "AVT-ALM-2021-002",
                "company": "AeroDynamics India",
                "role_type": "Internship",
                "title": "Autonomous UAV Vision & Thermal Sensing Intern",
                "location_mode": "Bengaluru (Hybrid)",
                "target_club": "saosc",
                "duration": "10 Weeks · Summer 2027",
                "min_semester": "5th–7th Semester B.E. Aero",
                "experience_level": "Pre-Final & Final Year",
                "skills_required": "ArduPilot, Python, OpenCV, Thermal Imaging",
                "prerequisites": "1) Active SAOSC member with outdoor flight test experience\n2) Published SITMNG IDT prototype or field discovery\n3) Attach updated Resume PDF and LinkedIn profile",
                "require_resume": True,
                "require_linkedin": True,
                "require_idt": True,
                "club_membership_required": True,
                "deadline": "2027-05-01",
                "description": "Hands-on UAV autonomy internship mentored directly by SIT alumni engineers.",
            },
        )
        self.assertEqual(st_job, 201, f"Job creation with prerequisites failed: {created_job}")
        self.assertTrue(created_job["require_resume"])
        self.assertTrue(created_job["require_idt"])
        self.assertTrue(created_job["club_membership_required"])
        job_id = created_job["id"]

        # 4. Non-member student (4SN24AE018) is strictly blocked (403) when club_membership_required=True
        st_non_mem, _, _ = self._req(
            "POST",
            f"/api/alumni/jobs/{job_id}/interest",
            {
                "participant_identifier": "4SN24AE018",
                "resume_filename": "meghana_cv.pdf",
                "resume_content_base64": SAMPLE_PDF_B64,
                "linkedin_url": "https://linkedin.com/in/meghana-bhat",
                "idt_external_url": "https://sitmng.ac.in/idt/",
                "prerequisites_confirmed": True,
                "note": "Interested in UAV vision.",
            },
        )
        self.assertEqual(st_non_mem, 403)

        # 5. Active SAOSC member missing Resume -> 400; missing IDT -> 400; unconfirmed prerequisites -> 400
        st_no_res, _, _ = self._req(
            "POST",
            f"/api/alumni/jobs/{job_id}/interest",
            {
                "participant_identifier": "4SN23AE014",
                "linkedin_url": "https://linkedin.com/in/karthik-nayak-aero",
                "idt_project_ids": [karthik_idt_id],
                "prerequisites_confirmed": True,
                "note": "Applying without resume.",
            },
        )
        self.assertEqual(st_no_res, 400)

        st_no_idt, _, _ = self._req(
            "POST",
            f"/api/alumni/jobs/{job_id}/interest",
            {
                "participant_identifier": "4SN23AE014",
                "resume_filename": "karthik_resume.pdf",
                "resume_content_base64": SAMPLE_PDF_B64,
                "linkedin_url": "https://linkedin.com/in/karthik-nayak-aero",
                "prerequisites_confirmed": True,
                "note": "Applying without IDT.",
            },
        )
        self.assertEqual(st_no_idt, 400)

        st_no_pre, _, _ = self._req(
            "POST",
            f"/api/alumni/jobs/{job_id}/interest",
            {
                "participant_identifier": "4SN23AE014",
                "resume_filename": "karthik_resume.pdf",
                "resume_content_base64": SAMPLE_PDF_B64,
                "linkedin_url": "https://linkedin.com/in/karthik-nayak-aero",
                "idt_project_ids": [karthik_idt_id],
                "prerequisites_confirmed": False,
                "note": "Prerequisites not confirmed.",
            },
        )
        self.assertEqual(st_no_pre, 400)

        # 6. Complete club member application with Resume PDF + LinkedIn + connected IDT + Prerequisites Confirmed -> 201
        st_ok, app_res, _ = self._req(
            "POST",
            f"/api/alumni/jobs/{job_id}/interest",
            {
                "participant_identifier": "4SN23AE014",
                "resume_filename": "karthik_uav_resume.pdf",
                "resume_content_base64": SAMPLE_PDF_B64,
                "linkedin_url": "https://linkedin.com/in/karthik-nayak-aero",
                "portfolio_url": "https://github.com/karthik-saosc",
                "idt_project_ids": [karthik_idt_id],
                "idt_external_url": "https://sitmng.ac.in/idt/",
                "prerequisites_confirmed": True,
                "note": "Led SAOSC Garuda-X4 flights and built coastal thermal mapping UAV under SIDE-2026-SIT-AE-005.",
            },
        )
        self.assertEqual(st_ok, 201, f"Full club member internship application failed: {app_res}")
        self.assertTrue(app_res["resume_file_url"].startswith("/static/uploads/resumes/"))
        self._track_bill(app_res["resume_file_url"])
        self.assertEqual(app_res["idt_project_ids"], [karthik_idt_id])

        # 7. Posting alumnus immediately sees Resume PDF, LinkedIn, SAOSC badge, and linked IDT project
        sanjana_cookie = self._login("sanjana.alumni@uavtech.in")
        _, alum_portal, _ = self._req("GET", "/api/alumni/portal", cookie=sanjana_cookie)
        posted = next(j for j in alum_portal["jobs"] if j["id"] == job_id)
        self.assertEqual(len(posted["applicants"]), 1)
        cand = posted["applicants"][0]
        self.assertEqual(cand["usn"], "4SN23AE014")
        self.assertEqual(cand["resume_file_url"], app_res["resume_file_url"])
        self.assertEqual(cand["linkedin_url"], "https://linkedin.com/in/karthik-nayak-aero")
        self.assertTrue(any("SAOSC" in c for c in cand["clubs"]))
        self.assertEqual(cand["idt_projects"][0]["discovery_code"], "SIDE-2026-SIT-AE-005")

    def test_21_dedicated_alumni_subdomain_directory_mentorship_and_hod_qa(self) -> None:
        # 1. Dedicated alumni.avartan.in host-header & /alumni path routing
        st_sub, boot_sub, _ = self._req("GET", "/api/bootstrap", host="alumni.avartan.in")
        self.assertEqual(st_sub, 200)
        self.assertEqual(boot_sub["host_context"], "alumni")

        st_html, html, _ = self._req("GET", "/alumni")
        self.assertEqual(st_html, 200)
        self.assertIn('data-club="alumni"', html)

        # 2. Alumni Directory returns 6 inspiring SIT Aero profiles with journeys, advice & club filters
        st_dir, dir_res, _ = self._req("GET", "/api/alumni/directory")
        self.assertEqual(st_dir, 200, f"Alumni directory failed: {dir_res}")
        self.assertGreaterEqual(dir_res["count"], 6)
        aishwarya = next((a for a in dir_res["alumni"] if a["full_name"] == "Aishwarya Rao"), None)
        self.assertIsNotNone(aishwarya)
        self.assertIn("IISc", aishwarya["higher_studies"])
        self.assertTrue(bool(aishwarya["alumni_journey"]))
        self.assertTrue(bool(aishwarya["alumni_advice"]))

        # Filter by former club (lakshya)
        _, lak_dir, _ = self._req("GET", "/api/alumni/directory?club=lakshya")
        self.assertTrue(any(a["full_name"] == "Nikhil Kulkarni" for a in lak_dir["alumni"]))

        # 3. Alumnus updates their own directory story via permanent Alumni Code (zero re-login)
        st_upd, upd_res, _ = self._req(
            "POST",
            "/api/alumni/profile",
            {
                "alumni_identifier": "AVT-ALM-2023-006",
                "alumni_city": "Munich, Germany",
                "alumni_domain": "Avionics & Higher Studies",
                "alumni_advice": "Publish one clean lab benchmark paper before graduating SIT.",
                "open_to_mentorship": True,
            },
        )
        self.assertEqual(st_upd, 200, f"Alumni profile story update failed: {upd_res}")
        self.assertEqual(upd_res["alumni_name"], "Meera Hegde")

        # 4. Student sends a 1-to-1 mentorship request using ONLY SIT USN (4SN24AE018 -> Aishwarya Rao)
        st_mreq, mreq_res, _ = self._req(
            "POST",
            "/api/alumni/mentorship-requests",
            {
                "participant_identifier": "4SN24AE018",
                "alumni_user_id": aishwarya["id"],
                "topic_category": "GATE & Higher Studies",
                "preferred_mode": "15-Min Online Call",
                "question_summary": "Looking for advice on preparing for GATE Aerospace from 4th semester while maintaining lab projects.",
            },
        )
        self.assertEqual(st_mreq, 201, f"Mentorship request failed: {mreq_res}")
        self.assertEqual(mreq_res["student_name"], "Meghana Bhat")
        mreq_id = mreq_res["id"]

        # Unrelated alumnus cannot respond (403); addressed alumnus (Aishwarya Rao) responds cleanly (200)
        varun_cookie = self._login("varun.alumni@xrflight.io")
        st_bad_resp, _, _ = self._req(
            "POST",
            f"/api/alumni/mentorship-requests/{mreq_id}/respond",
            {"status": "answered", "alumni_reply": "Unauthorized"},
            cookie=varun_cookie,
        )
        self.assertEqual(st_bad_resp, 403)

        aish_cookie = self._login("aishwarya.alumni@nal-aero.in")
        st_ok_resp, resp_res, _ = self._req(
            "POST",
            f"/api/alumni/mentorship-requests/{mreq_id}/respond",
            {
                "status": "answered",
                "alumni_reply": "Start with Aerodynamics and Flight Mechanics fundamentals in 5th sem; happy to connect Saturday evening.",
            },
            cookie=aish_cookie,
        )
        self.assertEqual(st_ok_resp, 200, f"Mentorship reply failed: {resp_res}")

        # Student sees the alumnus's reply; HOD sees all mentorship threads
        meghana_cookie = self._login("meghana.student@sitmng.ac.in")
        _, stu_portal, _ = self._req("GET", "/api/alumni/portal", cookie=meghana_cookie)
        my_thread = next(m for m in stu_portal["mentorship_requests"] if m["id"] == mreq_id)
        self.assertEqual(my_thread["status"], "answered")
        self.assertIn("Flight Mechanics", my_thread["alumni_reply"])

        # 5. HOD-Moderated Alumni Advice & Q&A Board flow
        # Student submits Q&A via USN -> enters pending_hod
        st_q, q_res, _ = self._req(
            "POST",
            "/api/alumni/qa/questions",
            {
                "participant_identifier": "4SN23AE007",
                "category": "Rockets & CubeSats (Lakshya)",
                "title": "Recommended open-source telemetry radios for 1U CanSat descent recovery?",
                "body": "We are designing our Srinivas Lakshya 1U CanSat downlink at 433 MHz and want guidance on reliable antenna placement.",
            },
        )
        self.assertEqual(st_q, 201, f"Q&A submit failed: {q_res}")
        self.assertEqual(q_res["moderation_status"], "pending_hod")
        q_id = q_res["id"]

        # Non-HOD cannot moderate (403); answering before HOD approval rejected (400)
        st_bad_mod, _, _ = self._req(
            "POST",
            f"/api/alumni/qa/questions/{q_id}/moderate",
            {"moderation_status": "published"},
            cookie=varun_cookie,
        )
        self.assertEqual(st_bad_mod, 403)

        st_early_ans, _, _ = self._req(
            "POST",
            f"/api/alumni/qa/questions/{q_id}/answers",
            {"alumni_identifier": "AVT-ALM-2020-005", "answer_body": "Trying before HOD approval."},
        )
        self.assertEqual(st_early_ans, 400)

        # HOD sees pending Q&A in Governance & approves it (200)
        hod_cookie = self._login("hod.aero@sitmng.ac.in")
        _, gov, _ = self._req("GET", "/api/governance/dashboard", cookie=hod_cookie)
        self.assertTrue(any(q["id"] == q_id for q in gov.get("pending_qa_questions", [])))

        st_mod_ok, _, _ = self._req(
            "POST",
            f"/api/alumni/qa/questions/{q_id}/moderate",
            {"moderation_status": "published", "hod_note": "Approved for Lab 202 CanSat teams."},
            cookie=hod_cookie,
        )
        self.assertEqual(st_mod_ok, 200)

        # Alumnus answers using ONLY Alumni Code (AVT-ALM-2020-005 -> Nikhil Kulkarni) -> 201
        st_ans, ans_res, _ = self._req(
            "POST",
            f"/api/alumni/qa/questions/{q_id}/answers",
            {
                "alumni_identifier": "AVT-ALM-2020-005",
                "answer_body": "Use a quarter-wave dipole clear of carbon-fiber walls and verify link margin across 1.5 km line-of-sight before flight.",
            },
        )
        self.assertEqual(st_ans, 201, f"Alumni Q&A answer failed: {ans_res}")
        self.assertEqual(ans_res["alumni_name"], "Nikhil Kulkarni")
        ans_id = ans_res["id"]

        # HOD stars the answer as HOD Featured Advice (200)
        st_feat, feat_res, _ = self._req(
            "POST",
            f"/api/alumni/qa/answers/{ans_id}/feature",
            {"is_featured_by_hod": True},
            cookie=hod_cookie,
        )
        self.assertEqual(st_feat, 200)
        self.assertTrue(feat_res["is_featured_by_hod"])

        # Public alumni portal now displays the approved Q&A + featured answer
        _, pub_portal, _ = self._req("GET", "/api/alumni/portal")
        pub_q = next(q for q in pub_portal["qa_questions"] if q["id"] == q_id)
        self.assertEqual(pub_q["answers_count"], 1)
        self.assertTrue(pub_q["answers"][0]["is_featured_by_hod"])


if __name__ == "__main__":
    unittest.main()
