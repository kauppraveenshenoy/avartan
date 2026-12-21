"""Tier 5: White-box adversarial hardening & security/logic regression tests."""

from __future__ import annotations

import csv
import io
import secrets
import sys
import time
import unittest
from pathlib import Path

if not __package__:
    _root = str(Path(__file__).resolve().parent.parent.parent)
    if _root not in sys.path:
        sys.path.insert(0, _root)

from tests.e2e_suite.cdp_chrome import CDPBrowser
from tests.e2e_suite.compliance import scan_text_zero_money
from tests.e2e_suite.config import (
    DEFAULT_PASSWORD,
    SEEDED_ASSET_TAGS,
    SEEDED_CODES,
    SEEDED_USERS,
    make_sample_pdf_b64,
    requires_browser,
)
from tests.e2e_suite.harness import get_target, isolated_target


class Tier5HardeningTests(unittest.TestCase):
    """Regression guardrails for Tier 5 security, coercion, state, and frontend fixes."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.target = get_target()

    def _actor(self, key: str, host: str | None = None):
        return self.target.actor(SEEDED_USERS[key]["email"], DEFAULT_PASSWORD, host=host)

    def _uid(self, prefix: str) -> str:
        return f"{prefix}-{secrets.token_hex(4).upper()}"

    # ------------------------------------------------------------------
    # T5-01: Unscoped GET /api/inventory must not leak locked vault logs
    # ------------------------------------------------------------------

    def test_t5_01_unscoped_inventory_does_not_leak_locked_vault_transactions(self) -> None:
        guest = self.target.session()
        g_inv = guest.get("/api/inventory")
        self.assertEqual(g_inv.status, 200)
        g_tx_clubs = {t["club_slug"] for t in g_inv.data.get("transactions", [])}
        g_loan_clubs = {t["club_slug"] for t in g_inv.data.get("active_loans", [])}
        self.assertFalse(g_tx_clubs & {"saosc", "lakshya"}, f"Guest leaked vault transactions: {g_tx_clubs}")
        self.assertFalse(g_loan_clubs & {"saosc", "lakshya"}, f"Guest leaked active loans: {g_loan_clubs}")

        saosc_mem = self._actor("saosc_member")
        s_inv = saosc_mem.get("/api/inventory")
        self.assertEqual(s_inv.status, 200)
        s_tx_clubs = {t["club_slug"] for t in s_inv.data.get("transactions", [])}
        s_loan_clubs = {t["club_slug"] for t in s_inv.data.get("active_loans", [])}
        self.assertNotIn("lakshya", s_tx_clubs)
        self.assertNotIn("lakshya", s_loan_clubs)

        hod = self._actor("hod")
        h_inv = hod.get("/api/inventory")
        self.assertEqual(h_inv.status, 200)
        self.assertTrue(len(h_inv.data.get("transactions", [])) > 0)

    # ------------------------------------------------------------------
    # T5-02: Bounded total_qty & O(N) serial generation
    # ------------------------------------------------------------------

    def test_t5_02_inventory_total_qty_bounds_and_fast_serial_generation(self) -> None:
        saosc_lead = self._actor("saosc_lead")
        for bad_qty in (100000, 501, 0, -5, True):
            t0 = time.monotonic()
            resp = saosc_lead.post(
                "/api/inventory/items",
                {
                    "club_slug": "saosc",
                    "asset_tag": self._uid("SAOSC-BND"),
                    "name": "Bounded Qty Test",
                    "category": "Sensor",
                    "total_qty": bad_qty,
                    "bin_location": "Lab 104",
                },
            )
            elapsed = time.monotonic() - t0
            self.assertEqual(resp.status, 400, f"Expected 400 for total_qty={bad_qty!r}, got {resp.status}: {resp.data}")
            self.assertLess(elapsed, 1.0, f"Slow rejection for total_qty={bad_qty!r}: {elapsed:.2f}s")

        t0 = time.monotonic()
        ok = saosc_lead.post(
            "/api/inventory/items",
            {
                "club_slug": "saosc",
                "asset_tag": self._uid("SAOSC-OKQ"),
                "name": "Batch 40 Sensor",
                "category": "Sensor",
                "total_qty": 40,
                "bin_location": "Lab 104",
            },
        )
        self.assertEqual(ok.status, 201, ok.data)
        self.assertEqual(len(ok.data["item"]["serial_units"]), 40)
        self.assertLess(time.monotonic() - t0, 2.0)

    # ------------------------------------------------------------------
    # T5-03: Strict integer/bool/zero/negative parsing (400, never 500)
    # ------------------------------------------------------------------

    def test_t5_03_malformed_int_bool_zero_negative_inputs_return_400_not_500(self) -> None:
        sess = self.target.session()
        saosc_lead = self._actor("saosc_lead")
        lak_lead = self._actor("lakshya_lead")
        hod = self._actor("hod")

        # 1. register-alumni batch_year: bool / string / out-of-range
        for bad_yr in (True, "not-a-year", 1, 1800):
            r = sess.post(
                "/api/auth/register-alumni",
                {
                    "full_name": "Bad Batch",
                    "email": f"badbatch_{self._uid('BB').lower()}@aero.in",
                    "password": DEFAULT_PASSWORD,
                    "batch_year": bad_yr,
                    "company_or_title": "Aero Co",
                    "non_monetary_pledge": True,
                },
            )
            self.assertEqual(r.status, 400, f"register-alumni batch_year={bad_yr!r} -> {r.status}")

        # 2. R3 challenge & playbook alumni_batch
        self.assertEqual(
            sess.post(
                "/api/alumni/challenges",
                {
                    "alumni_name": "Guest Alum",
                    "alumni_email": "guest.alum@aero.in",
                    "alumni_org": "Aero Lab",
                    "alumni_batch": "not-an-int",
                    "club_slug": "saosc",
                    "skill_track": "Avionics",
                    "title": "Bad Batch Challenge",
                    "problem_brief": "Brief text.",
                    "evaluation_criteria": "Accuracy",
                    "deliverable_format": "PDF",
                    "deadline": "2027-08-01",
                },
            ).status,
            400,
        )
        self.assertEqual(
            sess.post(
                "/api/alumni/playbooks",
                {
                    "alumni_name": "Guest Alum",
                    "alumni_email": "guest.alum@aero.in",
                    "alumni_org": "Aero Lab",
                    "alumni_batch": "twenty-twenty",
                    "club_slug": "saosc",
                    "category": "Flight Test & Avionics",
                    "title": "Bad Batch Playbook",
                    "summary": "Summary text.",
                    "key_takeaways": "Step 1",
                },
            ).status,
            400,
        )

        # 3. inventory/issue item_id & quantity
        for bad_id in ("not-an-id", {"x": 1}, False, 0):
            r = saosc_lead.post(
                "/api/inventory/issue",
                {
                    "item_id": bad_id,
                    "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                    "due_date": "2027-06-01",
                    "purpose": "Coercion check",
                },
            )
            self.assertEqual(r.status, 400, f"issue item_id={bad_id!r} -> {r.status}")

        # 4. alumni/contributions max_seats
        for bad_seats in ("forty", True, 0, -5):
            r = sess.post(
                "/api/alumni/contributions",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                    "club_slug": "saosc",
                    "contribution_type": "Tech Talk / Guest Lecture",
                    "title": "Coercion Workshop",
                    "abstract": "Testing max_seats.",
                    "delivery_mode": "Live Online",
                    "proposed_date": "2027-08-01",
                    "max_seats": bad_seats,
                    "non_monetary_confirmed": True,
                },
            )
            self.assertEqual(r.status, 400, f"max_seats={bad_seats!r} -> {r.status}")

        # 5. saosc/fleet battery_cycles negative & bool
        for bad_cyc in (-10, True, "five"):
            r = saosc_lead.post(
                "/api/saosc/fleet",
                {
                    "callsign": self._uid("FLT"),
                    "aircraft_name": "Test Frame",
                    "platform_type": "Quad",
                    "flight_stack": "ArduPilot",
                    "battery_cycles": bad_cyc,
                },
            )
            self.assertEqual(r.status, 400, f"battery_cycles={bad_cyc!r} -> {r.status}")

        # 6. lakshya/print-jobs estimated_grams negative, zero, string, bool
        for bad_g in (-50, 0, "fifty", True):
            r = lak_lead.post(
                "/api/lakshya/print-jobs",
                {
                    "part_name": "Fin Can",
                    "mission_code": "LAK-TEST",
                    "material": "PETG",
                    "estimated_grams": bad_g,
                },
            )
            self.assertEqual(r.status, 400, f"estimated_grams={bad_g!r} -> {r.status}")

        # 7. governance/batch-handover batch_year
        self.assertEqual(
            hod.post("/api/governance/batch-handover", {"batch_year": "twenty-six"}).status,
            400,
        )

        # 8. events-media participants_count
        self.assertEqual(
            saosc_lead.post(
                "/api/events-media",
                {
                    "club_slug": "saosc",
                    "event_type": "Workshop",
                    "title": "Media Coercion",
                    "event_date": "2027-06-01",
                    "venue": "Lab 104",
                    "summary": "Summary",
                    "participants_count": "many",
                },
            ).status,
            400,
        )

        # 9. component-requests quantity_needed: bool / 0 & pledge quantity_pledged: 0 / bool & alumni_batch
        self.assertEqual(
            saosc_lead.post(
                "/api/alumni/component-requests",
                {
                    "club_slug": "saosc",
                    "project_name": "Proj",
                    "component_name": "Part",
                    "category": "Sensor",
                    "specifications": "Spec",
                    "quantity_needed": True,
                },
            ).status,
            400,
        )
        portal = sess.get("/api/alumni/portal").data
        open_req = next(
            r for r in portal["component_requests"]
            if r["approval_status"] == "published" and r["remaining_qty"] >= 1
        )
        for bad_plg in (0, -1, True, "two"):
            r = sess.post(
                f"/api/alumni/component-requests/{open_req['id']}/pledge",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                    "quantity_pledged": bad_plg,
                    "in_kind_confirmed": True,
                    "bill_filename": "b.pdf",
                    "bill_content_base64": make_sample_pdf_b64("B"),
                },
            )
            self.assertEqual(r.status, 400, f"pledge quantity_pledged={bad_plg!r} -> {r.status}")

        self.assertEqual(
            sess.post(
                f"/api/alumni/component-requests/{open_req['id']}/pledge",
                {
                    "alumni_name": "Anon Guest",
                    "alumni_email": "aguest@aero.in",
                    "alumni_org": "Aero",
                    "alumni_batch": "abc",
                    "quantity_pledged": 1,
                    "in_kind_confirmed": True,
                    "bill_filename": "b.pdf",
                    "bill_content_base64": make_sample_pdf_b64("B"),
                },
            ).status,
            400,
        )

        # 10. voluntary-shipments quantity_pledged: 0 / bool
        for bad_vq in (0, -2, True):
            r = sess.post(
                "/api/alumni/voluntary-shipments",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                    "component_name": "Zero Gift",
                    "category": "Sensor",
                    "specifications": "Spec",
                    "quantity_pledged": bad_vq,
                    "in_kind_confirmed": True,
                    "bill_filename": "b.pdf",
                    "bill_content_base64": make_sample_pdf_b64("B"),
                },
            )
            self.assertEqual(r.status, 400, f"voluntary quantity_pledged={bad_vq!r} -> {r.status}")

        # 11. idt feedback alumni_batch
        idt_id = sess.get("/api/idt/projects").data["projects"][0]["id"]
        self.assertEqual(
            sess.post(
                f"/api/idt/projects/{idt_id}/feedback",
                {
                    "alumni_name": "Guest",
                    "alumni_email": "guestfb@aero.in",
                    "alumni_org": "Aero",
                    "alumni_batch": "abc",
                    "comment": "Good project.",
                },
            ).status,
            400,
        )

        # 12. borrow-requests item_id: "abc" / True / 0 & mentorship-requests alumni_user_id
        for bad_bid in ("abc", True, 0):
            r = saosc_lead.post(
                "/api/inventory/borrow-requests",
                {
                    "item_id": bad_bid,
                    "needed_from": "2027-06-01",
                    "expected_return_date": "2027-06-05",
                    "project_purpose": "Coercion check",
                },
            )
            self.assertEqual(r.status, 400, f"borrow item_id={bad_bid!r} -> {r.status}")

        self.assertEqual(
            saosc_lead.post(
                "/api/alumni/mentorship-requests",
                {
                    "alumni_user_id": True,
                    "topic_category": "Career Guidance",
                    "question_summary": "Looking for avionics career guidance.",
                },
            ).status,
            400,
        )

    # ------------------------------------------------------------------
    # T5-04: Oversized URL path IDs return 400/404, never 500 OverflowError
    # ------------------------------------------------------------------

    def test_t5_04_oversized_url_path_ids_do_not_500_sqlite_overflow(self) -> None:
        sess = self.target.session()
        student = self._actor("saosc_member")
        huge = "99999999999999999999999"

        for method, path, actor, body in (
            ("GET", f"/api/alumni/component-contributions/{huge}/receipt", sess, None),
            ("GET", f"/api/contributors/{huge}", sess, None),
            ("POST", f"/api/alumni/playbooks/{huge}/helpful", student, {"participant_identifier": SEEDED_USERS["saosc_member"]["usn"]}),
            ("POST", f"/api/alumni/challenges/{huge}/submit", student, {"solution_summary": "Oversized ID probe text."}),
            ("POST", f"/api/alumni/playbooks/0/helpful", student, {"participant_identifier": SEEDED_USERS["saosc_member"]["usn"]}),
        ):
            resp = actor.get(path) if method == "GET" else actor.post(path, body)
            self.assertIn(resp.status, (400, 404), f"{method} {path} returned {resp.status}: {resp.data}")
            self.assertNotIn("OverflowError", resp.text)

    # ------------------------------------------------------------------
    # T5-05: Student sessions blocked from R3 alumni creation & Honour Roll
    # ------------------------------------------------------------------

    def test_t5_05_student_session_blocked_from_r3_alumni_creation_and_honour_roll(self) -> None:
        student = self._actor("student_nonmember")

        # Without alumni_identifier -> 403
        self.assertEqual(
            student.post(
                "/api/alumni/challenges",
                {
                    "club_slug": "saosc",
                    "skill_track": "Avionics",
                    "title": "Student Impersonation Challenge",
                    "problem_brief": "Should be blocked.",
                    "evaluation_criteria": "N/A",
                    "deliverable_format": "PDF",
                    "deadline": "2027-08-01",
                },
            ).status,
            403,
        )
        self.assertEqual(
            student.post(
                "/api/alumni/playbooks",
                {
                    "club_slug": "saosc",
                    "category": "Flight Test & Avionics",
                    "title": "Student Impersonation Playbook",
                    "summary": "Should be blocked.",
                    "key_takeaways": "Step 1",
                },
            ).status,
            403,
        )

        # Passing own student USN as alumni_identifier -> 403
        self.assertEqual(
            student.post(
                "/api/alumni/challenges",
                {
                    "alumni_identifier": SEEDED_USERS["student_nonmember"]["usn"],
                    "club_slug": "saosc",
                    "skill_track": "Avionics",
                    "title": "Student USN As Alumni",
                    "problem_brief": "Should be blocked.",
                    "evaluation_criteria": "N/A",
                    "deliverable_format": "PDF",
                    "deadline": "2027-08-01",
                },
            ).status,
            403,
        )

        portal = self.target.session().get("/api/alumni/portal").data
        self.assertFalse(
            any(h.get("email") == SEEDED_USERS["student_nonmember"]["email"] for h in portal["honour_roll"]),
            "Student account must never appear on the Alumni Honour Roll",
        )

    # ------------------------------------------------------------------
    # T5-06: javascript: URL XSS & /static/../ bill/resume traversal blocked
    # ------------------------------------------------------------------

    def test_t5_06_url_xss_and_static_bill_resume_traversal_rejected_400(self) -> None:
        saosc_lead = self._actor("saosc_lead")
        alum = self._actor("alumnus_deepak")
        student = self._actor("saosc_member")

        # 1. javascript: URI in create_inventory_item datasheet_url / image_url
        for field in ("datasheet_url", "image_url"):
            r = saosc_lead.post(
                "/api/inventory/items",
                {
                    "club_slug": "saosc",
                    "asset_tag": self._uid("SAOSC-XSS"),
                    "name": "XSS Test Part",
                    "category": "Sensor",
                    "total_qty": 1,
                    "bin_location": "Lab 104",
                    field: "javascript:alert(1)",
                },
            )
            self.assertEqual(r.status, 400, f"Expected 400 for {field}=javascript:, got {r.status}")

        # 2. /static/../ traversal in bill_file_url
        bill_trav = alum.post(
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                "component_name": "Traversal Bill Part",
                "category": "Sensor",
                "specifications": "Spec",
                "quantity_pledged": 1,
                "in_kind_confirmed": True,
                "bill_file_url": "/static/../server.py",
            },
        )
        self.assertEqual(bill_trav.status, 400)

        # 3. /static/../ traversal in resume_file_url on job application
        jobs = self.target.session().get("/api/alumni/portal").data["jobs"]
        open_job = next(j for j in jobs if j["status"] == "open" and not j["club_membership_required"])
        res_trav = student.post(
            f"/api/alumni/jobs/{open_job['id']}/interest",
            {
                "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                "resume_file_url": "/static/../server.py",
            },
        )
        self.assertEqual(res_trav.status, 400)

        # 4. Scheme-relative //evil.com URL rejected
        self.assertEqual(
            self.target.session().post(
                "/api/alumni/playbooks",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_nikhil"]["alumni_reg_no"],
                    "club_slug": "lakshya",
                    "category": "Propulsion & Static Fire",
                    "title": "Bad URL Playbook",
                    "summary": "Testing //evil.com rejection.",
                    "key_takeaways": "Check 1",
                    "resource_url": "//evil.com",
                },
            ).status,
            400,
        )

    # ------------------------------------------------------------------
    # T5-07: Playbook helpful deduplication & strict boolean parsing
    # ------------------------------------------------------------------

    def test_t5_07_playbook_helpful_deduplication_and_boolean_string_parsing(self) -> None:
        alum = self.target.session()
        student = self._actor("student_nonmember")

        pb = alum.post(
            "/api/alumni/playbooks",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                "club_slug": "saosc",
                "category": "Flight Test & Avionics",
                "title": f"Dedup Test Playbook {self._uid('DP')}",
                "summary": "Checking helpful vote idempotency.",
                "key_takeaways": "Verify pre-arm|Verify failsafe",
            },
        )
        self.assertEqual(pb.status, 201)
        pid = pb.data["playbook"]["id"]

        # Anonymous without voter -> 401
        self.assertEqual(self.target.session().post(f"/api/alumni/playbooks/{pid}/helpful", {}).status, 401)

        # First vote increments 0 -> 1
        v1 = student.post(
            f"/api/alumni/playbooks/{pid}/helpful",
            {"participant_identifier": SEEDED_USERS["student_nonmember"]["usn"]},
        )
        self.assertEqual(v1.status, 200)
        self.assertEqual(v1.data["playbook"]["helpful_count"], 1)
        self.assertFalse(v1.data["already_marked"])

        # Second vote by same USN is idempotent (stays 1, no duplicate in helpful_usns)
        v2 = student.post(
            f"/api/alumni/playbooks/{pid}/helpful",
            {"participant_identifier": SEEDED_USERS["student_nonmember"]["usn"]},
        )
        self.assertEqual(v2.status, 200)
        self.assertEqual(v2.data["playbook"]["helpful_count"], 1)
        self.assertTrue(v2.data["already_marked"])
        self.assertEqual(v2.data["playbook"]["helpful_usns"].count(SEEDED_USERS["student_nonmember"]["usn"]), 1)

        # "false" and "0" parse to False on open_to_mentorship
        with isolated_target() as iso:
            s = iso.session()
            upd_false = s.post(
                "/api/alumni/profile",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                    "open_to_mentorship": "false",
                },
            )
            self.assertEqual(upd_false.status, 200)
            directory = s.get("/api/alumni/directory").data["alumni"]
            sanj = next(a for a in directory if a["alumni_reg_no"] == SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"])
            self.assertFalse(sanj["open_to_mentorship"])

            upd_true = s.post(
                "/api/alumni/profile",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                    "open_to_mentorship": "true",
                },
            )
            self.assertEqual(upd_true.status, 200)
            directory2 = s.get("/api/alumni/directory").data["alumni"]
            sanj2 = next(a for a in directory2 if a["alumni_reg_no"] == SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"])
            self.assertTrue(sanj2["open_to_mentorship"])

    # ------------------------------------------------------------------
    # T5-08: Challenge endorsement downgrade & borrow date ordering
    # ------------------------------------------------------------------

    def test_t5_08_challenge_endorsement_downgrade_and_borrow_date_order(self) -> None:
        student = self._actor("saosc_member")
        sanjana_code = SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"]

        ch = self.target.session().post(
            "/api/alumni/challenges",
            {
                "alumni_identifier": sanjana_code,
                "club_slug": "saosc",
                "skill_track": "Controls",
                "title": f"Downgrade Test {self._uid('DG')}",
                "problem_brief": "Test portfolio reconciliation on downgrade.",
                "evaluation_criteria": "Clean plots",
                "deliverable_format": "PDF",
                "deadline": "2027-09-01",
            },
        )
        self.assertEqual(ch.status, 201)
        ch_code = ch.data["challenge"]["challenge_code"]

        sub = student.post(
            f"/api/alumni/challenges/{ch.data['challenge']['id']}/submit",
            {
                "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                "solution_summary": "Submitted flight control trim analysis with Bode margins.",
            },
        )
        self.assertEqual(sub.status, 201)
        sub_id = sub.data["submission"]["id"]

        # Endorse -> portfolio recorded
        end = self.target.session().post(
            f"/api/alumni/challenges/submissions/{sub_id}/review",
            {
                "alumni_identifier": sanjana_code,
                "endorsement_status": "endorsed_standout",
                "alumni_feedback": "Strong stability margin.",
            },
        )
        self.assertEqual(end.status, 200)
        self.assertTrue(end.data["portfolio_recorded"])

        # Downgrade to reviewed -> portfolio entry removed cleanly
        dng = self.target.session().post(
            f"/api/alumni/challenges/submissions/{sub_id}/review",
            {
                "alumni_identifier": sanjana_code,
                "endorsement_status": "reviewed",
                "alumni_feedback": "Revised after second look.",
            },
        )
        self.assertEqual(dng.status, 200)
        self.assertFalse(dng.data["portfolio_recorded"])
        self.assertIsNone(dng.data["submission"]["portfolio_contribution_id"])

        dos = self.target.session().get(f"/api/contributors/{SEEDED_USERS['saosc_member']['usn']}").data["dossier"]
        self.assertFalse(any(ch_code in c["title"] for c in dos["contributions"]))

        # Borrow request date validation
        for nf, er in (("2027-06-10", "2027-06-01"), ("not-a-date", "2027-06-05"), ("2027-02-30", "2027-03-05")):
            r = student.post(
                "/api/inventory/borrow-requests",
                {
                    "asset_tag": SEEDED_ASSET_TAGS["saosc_open"],
                    "needed_from": nf,
                    "expected_return_date": er,
                    "project_purpose": "Date order check",
                },
            )
            self.assertEqual(r.status, 400, f"Expected 400 for dates {nf} -> {er}, got {r.status}")

    # ------------------------------------------------------------------
    # T5-09: Currency bypasses (INR500, 500/-) & lowercase serial collision
    # ------------------------------------------------------------------

    def test_t5_09_r4_currency_bypass_variants_and_lowercase_serial_collision(self) -> None:
        for bad_text in ("Win INR500 cash", "Fee: 500/-", "Prize 1,500/-"):
            r = self.target.session().post(
                "/api/alumni/challenges",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                    "club_slug": "saosc",
                    "skill_track": "Avionics",
                    "title": "Currency Bypass Probe",
                    "problem_brief": bad_text,
                    "evaluation_criteria": "N/A",
                    "deliverable_format": "PDF",
                    "deadline": "2027-09-01",
                },
            )
            self.assertEqual(r.status, 400, f"Currency bypass not blocked for {bad_text!r}")

        self.assertTrue(len(scan_text_zero_money("Fee: 500/-", "test")) > 0)

        # Caveat #3: lowercase serial collision in confirm_component_receipt
        with isolated_target() as iso:
            alum = iso.actor(SEEDED_USERS["alumnus_deepak"]["email"], DEFAULT_PASSWORD)
            hod = iso.actor(SEEDED_USERS["hod"]["email"], DEFAULT_PASSWORD)
            vol = alum.post(
                "/api/alumni/voluntary-shipments",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                    "component_name": "Serial Collision Flight Controller",
                    "category": "Avionics & Flight Controller",
                    "specifications": "Pixhawk 6C",
                    "quantity_pledged": 1,
                    "in_kind_confirmed": True,
                    "bill_filename": "fc.pdf",
                    "bill_content_base64": make_sample_pdf_b64("FC Bill"),
                },
            )
            self.assertEqual(vol.status, 201)
            rcv = hod.post(
                f"/api/alumni/component-contributions/{vol.data['id']}/receive",
                {
                    "hod_password": DEFAULT_PASSWORD,
                    "target_club_slug": "saosc",
                    "serial_numbers": SEEDED_ASSET_TAGS["saosc_issued_serial"].lower(),
                },
            )
            self.assertEqual(rcv.status, 200, rcv.data)
            item = hod.get(f"/api/inventory/by-tag/{rcv.data['asset_tag']}").data["item"]
            sns = [u["serial_number"] for u in item["serial_units"]]
            self.assertNotIn(SEEDED_ASSET_TAGS["saosc_issued_serial"].lower(), sns)
            self.assertNotIn(SEEDED_ASSET_TAGS["saosc_issued_serial"], sns)

    # ------------------------------------------------------------------
    # T5-10: Headless Chrome malformed #profile/%... hash & schemeless URLs
    # ------------------------------------------------------------------

    @requires_browser
    def test_t5_10_chrome_malformed_profile_hash_no_uncaught_exception(self) -> None:
        with CDPBrowser() as browser:
            browser.set_viewport(1440, 900, mobile=False, scale=1.0)
            browser.clear_errors()
            browser.navigate_and_wait(f"{self.target.base_url}/#profile/%E0%A4%A")
            errs = browser.all_errors()
            self.assertEqual(errs, [], f"Uncaught error on malformed #profile hash: {errs}")

            # Verify artifact_url and resource_url accept schemeless domains without HTML5 type="url" blocking
            browser.clear_errors()
            browser.navigate_and_wait(f"{self.target.base_url}/alumni")
            self.assertTrue(browser.click("[data-alumni-subtab='challenges']"))
            self.assertTrue(browser.wait_for_selector("#btn-publish-playbook", timeout=6.0))
            self.assertTrue(browser.click("#btn-publish-playbook"))
            self.assertTrue(browser.wait_for_selector("#publish-playbook-form input[name='resource_url']", timeout=6.0))
            input_type = browser.evaluate(
                "document.querySelector(\"#publish-playbook-form input[name='resource_url']\").type"
            )
            self.assertEqual(input_type, "text")
            self.assertTrue(browser.click("#modal-close-btn"))
            self.assertEqual(browser.all_errors(), [])

    # ------------------------------------------------------------------
    # T5-11: Authenticated student & cross-alumni impersonation + voter spoofing -> 403
    # ------------------------------------------------------------------

    def test_t5_11_authenticated_student_and_cross_alumni_impersonation_blocked_403(self) -> None:
        student = self._actor("student_nonmember")
        varun = self._actor("alumnus_varun")
        guest = self.target.session()

        sanjana_code = SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"]
        sanjana_email = SEEDED_USERS["alumnus_sanjana"]["email"]
        saosc_usn = SEEDED_USERS["saosc_member"]["usn"]

        portal = guest.get("/api/alumni/portal").data
        open_qa = next(q for q in portal["qa_questions"] if q["moderation_status"] == "published")
        open_req = next(
            r for r in portal["component_requests"]
            if r["approval_status"] == "published" and r["remaining_qty"] >= 1
        )
        open_need = next(
            n for n in guest.get("/api/alumni/overview?club=saosc").data["expertise_needs"] if n["status"] == "open"
        )
        idt_id = guest.get("/api/idt/projects").data["projects"][0]["id"]
        pb_id = portal["playbooks"][0]["id"]

        # 1. Authenticated student attempting impersonation via AVT-ALM-2021-002 or sanjana email -> 403 across all alumni write endpoints
        for ident_field in ({"alumni_identifier": sanjana_code}, {"alumni_email": sanjana_email}):
            self.assertEqual(
                student.post(
                    "/api/alumni/challenges",
                    {
                        **ident_field,
                        "club_slug": "saosc",
                        "skill_track": "Avionics",
                        "title": "Spoofed Challenge",
                        "problem_brief": "Should be rejected 403.",
                        "evaluation_criteria": "N/A",
                        "deliverable_format": "PDF",
                        "deadline": "2027-09-01",
                    },
                ).status,
                403,
            )
            self.assertEqual(
                student.post(
                    "/api/alumni/playbooks",
                    {
                        **ident_field,
                        "club_slug": "saosc",
                        "category": "Flight Test & Avionics",
                        "title": "Spoofed Playbook",
                        "summary": "Should be rejected 403.",
                        "key_takeaways": "Step 1",
                    },
                ).status,
                403,
            )
            self.assertEqual(
                student.post(
                    "/api/alumni/profile",
                    {**ident_field, "alumni_advice": "OVERWRITTEN BY STUDENT"},
                ).status,
                403,
            )

        for path, body in (
            (
                f"/api/alumni/qa/questions/{open_qa['id']}/answers",
                {"alumni_identifier": sanjana_code, "answer_body": "Student spoofing Q&A answer."},
            ),
            (
                "/api/alumni/jobs",
                {
                    "alumni_identifier": sanjana_code,
                    "title": "Spoofed Job",
                    "role_type": "Internship",
                    "location_mode": "Remote",
                    "skills_required": "Python",
                    "deadline": "2027-09-01",
                    "description": "Blocked.",
                },
            ),
            (
                "/api/alumni/rd",
                {
                    "alumni_identifier": sanjana_code,
                    "collab_type": "Joint R&D Prototype",
                    "title": "Spoofed R&D",
                    "technical_scope": "Blocked",
                    "expected_outcome": "Blocked",
                },
            ),
            (
                "/api/alumni/contributions",
                {
                    "alumni_identifier": sanjana_code,
                    "club_slug": "saosc",
                    "contribution_type": "Tech Talk / Guest Lecture",
                    "title": "Spoofed Workshop",
                    "abstract": "Blocked",
                    "delivery_mode": "Live Online",
                    "proposed_date": "2027-09-01",
                    "non_monetary_confirmed": True,
                },
            ),
            (
                f"/api/alumni/needs/{open_need['id']}/volunteer",
                {
                    "alumni_identifier": sanjana_code,
                    "delivery_mode": "Live Online",
                    "proposed_date": "2027-09-01",
                    "non_monetary_confirmed": True,
                },
            ),
            (
                f"/api/alumni/component-requests/{open_req['id']}/pledge",
                {
                    "alumni_identifier": sanjana_code,
                    "quantity_pledged": 1,
                    "in_kind_confirmed": True,
                    "bill_filename": "b.pdf",
                    "bill_content_base64": make_sample_pdf_b64("B"),
                },
            ),
            (
                "/api/alumni/voluntary-shipments",
                {
                    "alumni_identifier": sanjana_code,
                    "component_name": "Spoofed Part",
                    "category": "Sensor",
                    "specifications": "Spec",
                    "quantity_pledged": 1,
                    "in_kind_confirmed": True,
                    "bill_filename": "b.pdf",
                    "bill_content_base64": make_sample_pdf_b64("B"),
                },
            ),
            (
                f"/api/idt/projects/{idt_id}/feedback",
                {
                    "alumni_identifier": sanjana_code,
                    "comment": "Student spoofing IDT feedback.",
                },
            ),
        ):
            r = student.post(path, body)
            self.assertEqual(r.status, 403, f"Expected 403 on {path}, got {r.status}: {r.data}")

        # 2. Cross-alumni overwrite on POST /api/alumni/profile & other write endpoints -> 403
        self.assertEqual(
            varun.post(
                "/api/alumni/profile",
                {"alumni_identifier": sanjana_code, "alumni_advice": "OVERWRITTEN BY VARUN"},
            ).status,
            403,
        )
        self.assertEqual(
            varun.post(
                "/api/alumni/challenges",
                {
                    "alumni_identifier": sanjana_code,
                    "club_slug": "saosc",
                    "skill_track": "Avionics",
                    "title": "Cross-Alumni Challenge",
                    "problem_brief": "Should be rejected 403.",
                    "evaluation_criteria": "N/A",
                    "deliverable_format": "PDF",
                    "deadline": "2027-09-01",
                },
            ).status,
            403,
        )

        # 3. Authenticated student spoofing another student's USN in playbook helpful -> 403
        self.assertEqual(
            student.post(
                f"/api/alumni/playbooks/{pb_id}/helpful",
                {"participant_identifier": saosc_usn},
            ).status,
            403,
        )

        # 4. Unauthenticated guest zero-retype AVT-ALM-* flow still returns 201
        ok_guest = guest.post(
            "/api/alumni/challenges",
            {
                "alumni_identifier": sanjana_code,
                "club_slug": "saosc",
                "skill_track": "Avionics",
                "title": f"Guest Zero-Retype Regression {self._uid('GZ')}",
                "problem_brief": "Verify unauthenticated zero-retype AVT-ALM-* workflow remains 201.",
                "evaluation_criteria": "Clean design",
                "deliverable_format": "PDF",
                "deadline": "2027-09-01",
            },
        )
        self.assertEqual(ok_guest.status, 201, ok_guest.data)

    # ------------------------------------------------------------------
    # T5-12: R4 currency suffix "500 Rs" / "500 Rs." rejected 400 & scanned
    # ------------------------------------------------------------------

    def test_t5_12_r4_currency_rs_suffix_rejected_400(self) -> None:
        guest = self.target.session()
        for bad_text in ("Grant 500 Rs", "Grant 500 Rs.", "Grant 1,500.50 rs."):
            r = guest.post(
                "/api/alumni/challenges",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                    "club_slug": "saosc",
                    "skill_track": "Avionics",
                    "title": "Rs Suffix Probe",
                    "problem_brief": bad_text,
                    "evaluation_criteria": "N/A",
                    "deliverable_format": "PDF",
                    "deadline": "2027-09-01",
                },
            )
            self.assertEqual(r.status, 400, f"Expected 400 for {bad_text!r}, got {r.status}")
            self.assertTrue(len(scan_text_zero_money(bad_text, "t5_12")) > 0)

    # ------------------------------------------------------------------
    # T5-13: Explicit JSON null values must not stringify as literal "None"
    # ------------------------------------------------------------------

    def test_t5_13_json_null_fields_do_not_persist_literal_none(self) -> None:
        with isolated_target() as iso:
            student = iso.actor(SEEDED_USERS["saosc_member"]["email"], DEFAULT_PASSWORD)
            p_upd = student.post(
                "/api/profile/update",
                {"recruiter_headline": None, "skills": None, "bio": None},
            )
            self.assertEqual(p_upd.status, 200, p_upd.data)
            u = p_upd.data["user"]
            for fld in ("recruiter_headline", "skills", "bio"):
                self.assertNotEqual(u[fld], "None")

            meera = iso.actor(SEEDED_USERS["alumnus_meera"]["email"], DEFAULT_PASSWORD)
            a_upd = meera.post(
                "/api/alumni/profile",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_meera"]["alumni_reg_no"],
                    "alumni_city": None,
                    "alumni_advice": None,
                },
            )
            self.assertEqual(a_upd.status, 200, a_upd.data)
            directory = iso.session().get("/api/alumni/directory").data["alumni"]
            meera_row = next(
                a for a in directory if a["alumni_reg_no"] == SEEDED_USERS["alumnus_meera"]["alumni_reg_no"]
            )
            self.assertNotEqual(meera_row["alumni_city"], "None")
            self.assertNotEqual(meera_row["alumni_advice"], "None")

    # ------------------------------------------------------------------
    # T5-14: Authenticated participant impersonation & club-gate bypass -> 403
    # ------------------------------------------------------------------

    def test_t5_14_authenticated_participant_impersonation_and_club_gate_bypass_403(self) -> None:
        with isolated_target() as iso:
            student = iso.actor(SEEDED_USERS["student_nonmember"]["email"], DEFAULT_PASSWORD)
            saosc_lead = iso.actor(SEEDED_USERS["saosc_lead"]["email"], DEFAULT_PASSWORD)
            guest = iso.session()

            karthik_usn = SEEDED_USERS["saosc_lead"]["usn"]
            karthik_email = SEEDED_USERS["saosc_lead"]["email"]
            sanjana_code = SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"]

            cat = student.get("/api/inventory/borrow-catalog").data
            restricted_item = next(
                i for i in cat["items"] if not i["allow_non_member_borrow"] and i["available_qty"] > 0
            )
            portal = guest.get("/api/alumni/portal").data
            restricted_job = next(
                j for j in portal["jobs"] if j["status"] == "open" and j["club_membership_required"]
            )
            open_job = next(
                j for j in portal["jobs"] if j["status"] == "open" and not j["club_membership_required"]
            )
            ch_id = portal["challenges"][0]["id"]
            mentor_id = portal["alumni_directory"][0]["id"]
            ov = guest.get("/api/alumni/overview").data
            ws_id = ov["upcoming_sessions"][0]["id"]

            # Spoofing via participant_identifier, student_identifier, alumni_identifier, usn, or email -> 403
            spoof_payloads = (
                {"participant_identifier": karthik_usn},
                {"student_identifier": karthik_usn},
                {"alumni_identifier": sanjana_code},
                {"usn": karthik_usn},
                {"email": karthik_email},
                {"student_name": "Karthik Nayak", "usn": karthik_usn, "email": SEEDED_USERS["student_nonmember"]["email"]},
            )
            for sp in spoof_payloads:
                self.assertEqual(
                    student.post(
                        "/api/inventory/borrow-requests",
                        {
                            **sp,
                            "item_id": restricted_item["id"],
                            "needed_from": "2027-07-01",
                            "expected_return_date": "2027-07-05",
                            "project_purpose": "Impersonation check",
                        },
                    ).status,
                    403,
                    f"borrow-requests failed to reject {sp!r}",
                )
                self.assertEqual(
                    student.post(
                        f"/api/alumni/jobs/{restricted_job['id']}/interest",
                        {
                            **sp,
                            "resume_filename": "cv.pdf",
                            "resume_content_base64": make_sample_pdf_b64("CV"),
                            "linkedin_url": "https://linkedin.com/in/test",
                            "idt_external_url": "https://sitmng.ac.in/idt/",
                            "prerequisites_confirmed": True,
                        },
                    ).status,
                    403,
                    f"jobs/interest failed to reject {sp!r}",
                )
                self.assertEqual(
                    student.post(
                        f"/api/alumni/challenges/{ch_id}/submit",
                        {**sp, "solution_summary": "Spoofed challenge submission text."},
                    ).status,
                    403,
                    f"challenges/submit failed to reject {sp!r}",
                )
                self.assertEqual(
                    student.post(
                        "/api/alumni/mentorship-requests",
                        {
                            **sp,
                            "alumni_user_id": mentor_id,
                            "topic_category": "Career Guidance",
                            "question_summary": "Spoofed mentorship request text.",
                        },
                    ).status,
                    403,
                    f"mentorship-requests failed to reject {sp!r}",
                )
                self.assertEqual(
                    student.post(
                        "/api/alumni/qa/questions",
                        {
                            **sp,
                            "category": "Core Aero Careers",
                            "title": "Spoofed Q&A Title",
                            "body": "Spoofed Q&A question body text.",
                        },
                    ).status,
                    403,
                    f"qa/questions failed to reject {sp!r}",
                )
                self.assertEqual(
                    student.post(
                        f"/api/alumni/contributions/{ws_id}/register",
                        sp,
                    ).status,
                    403,
                    f"contributions/register failed to reject {sp!r}",
                )

            # Unowned legacy USN with own email is still 403 on all non-job endpoints,
            # and on jobs/interest without own email or with *_identifier, while club-gate still binds user["id"]
            unowned_sp = {
                "student_name": "Legacy Name",
                "usn": "4SN99AE999",
                "email": SEEDED_USERS["student_nonmember"]["email"],
            }
            self.assertEqual(
                student.post(
                    "/api/inventory/borrow-requests",
                    {
                        **unowned_sp,
                        "item_id": restricted_item["id"],
                        "needed_from": "2027-07-01",
                        "expected_return_date": "2027-07-05",
                        "project_purpose": "Unowned USN borrow check",
                    },
                ).status,
                403,
            )
            self.assertEqual(
                student.post(
                    f"/api/alumni/challenges/{ch_id}/submit",
                    {**unowned_sp, "solution_summary": "Unowned USN challenge check."},
                ).status,
                403,
            )
            self.assertEqual(
                student.post(
                    "/api/alumni/mentorship-requests",
                    {
                        **unowned_sp,
                        "alumni_user_id": mentor_id,
                        "topic_category": "Career Guidance",
                        "question_summary": "Unowned USN mentorship check.",
                    },
                ).status,
                403,
            )
            self.assertEqual(
                student.post(
                    "/api/alumni/qa/questions",
                    {
                        **unowned_sp,
                        "category": "Core Aero Careers",
                        "title": "Unowned USN Q&A Check",
                        "body": "Unowned USN Q&A check body.",
                    },
                ).status,
                403,
            )
            self.assertEqual(
                student.post(f"/api/alumni/contributions/{ws_id}/register", unowned_sp).status,
                403,
            )
            for bad_job_sp in (
                {"usn": "4SN99AE999"},
                {
                    "participant_identifier": SEEDED_USERS["student_nonmember"]["usn"],
                    "usn": "4SN99AE999",
                    "email": SEEDED_USERS["student_nonmember"]["email"],
                },
                unowned_sp,
            ):
                self.assertEqual(
                    student.post(
                        f"/api/alumni/jobs/{restricted_job['id']}/interest",
                        {
                            **bad_job_sp,
                            "resume_filename": "cv.pdf",
                            "resume_content_base64": make_sample_pdf_b64("CV"),
                            "linkedin_url": "https://linkedin.com/in/test",
                            "idt_external_url": "https://sitmng.ac.in/idt/",
                            "prerequisites_confirmed": True,
                        },
                    ).status,
                    403,
                )

            # Unauthenticated (user=None) zero-retype USN flow & custodian issue_inventory_item remain functional
            guest_ws = guest.post(
                f"/api/alumni/contributions/{ws_id}/register",
                {"participant_identifier": SEEDED_USERS["parallax_lead"]["usn"]},
            )
            self.assertEqual(guest_ws.status, 201, guest_ws.data)

            guest_job = guest.post(
                f"/api/alumni/jobs/{open_job['id']}/interest",
                {
                    "participant_identifier": karthik_usn,
                    "resume_filename": "karthik.pdf",
                    "resume_content_base64": make_sample_pdf_b64("CV"),
                    "linkedin_url": "https://linkedin.com/in/karthik-nayak-aero",
                },
            )
            self.assertEqual(guest_job.status, 201, guest_job.data)

            custodian_iss = saosc_lead.post(
                "/api/inventory/issue",
                {
                    "asset_tag": SEEDED_ASSET_TAGS["saosc_open"],
                    "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                    "quantity": 1,
                    "due_date": "2027-07-10",
                    "purpose": "Custodian USN auto-map issue regression check",
                },
            )
            self.assertEqual(custodian_iss.status, 201, custodian_iss.data)

    # ------------------------------------------------------------------
    # T5-15: Duplicate/colliding USN in register-alumni -> 409
    # ------------------------------------------------------------------

    def test_t5_15_register_alumni_colliding_usn_rejected_409(self) -> None:
        with isolated_target() as iso:
            sess = iso.session()
            for bad_usn in (
                SEEDED_USERS["saosc_lead"]["usn"],
                SEEDED_USERS["saosc_lead"]["usn"].lower(),
                f" {SEEDED_USERS['alumnus_sanjana']['usn']} ",
            ):
                r = sess.post(
                    "/api/auth/register-alumni",
                    {
                        "full_name": "Evil Collider",
                        "email": f"collider_{self._uid('CL').lower()}@example.com",
                        "password": DEFAULT_PASSWORD,
                        "batch_year": 2020,
                        "usn": bad_usn,
                        "company_or_title": "Aero Corp",
                        "non_monetary_pledge": True,
                    },
                )
                self.assertEqual(r.status, 409, f"Expected 409 for colliding USN {bad_usn!r}, got {r.status}: {r.data}")

            # Registering without USN (or with a fresh unique USN) still succeeds 201
            ok = sess.post(
                "/api/auth/register-alumni",
                {
                    "full_name": "Legit Fresh Alum",
                    "email": f"fresh_{self._uid('FR').lower()}@example.com",
                    "password": DEFAULT_PASSWORD,
                    "batch_year": 2019,
                    "usn": "",
                    "company_or_title": "Aero Systems",
                    "non_monetary_pledge": True,
                },
            )
            self.assertEqual(ok.status, 201, ok.data)

    # ------------------------------------------------------------------
    # T5-16: Stored javascript:/data:/scheme-relative XSS via alumni_linkedin -> 400
    # ------------------------------------------------------------------

    def test_t5_16_voluntary_shipment_alumni_linkedin_xss_rejected_400(self) -> None:
        guest = self.target.session()
        alum = self._actor("alumnus_deepak")

        for bad_li in ("javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "vbscript:msgbox(1)", "//evil.com/profile"):
            r_guest = guest.post(
                "/api/alumni/voluntary-shipments",
                {
                    "alumni_name": "Guest Donor",
                    "alumni_email": "guest.donor@example.com",
                    "alumni_org": "Aero Lab",
                    "alumni_linkedin": bad_li,
                    "component_name": "XSS Sensor",
                    "category": "Sensor",
                    "specifications": "Spec",
                    "quantity_pledged": 1,
                    "in_kind_confirmed": True,
                    "bill_filename": "bill.pdf",
                    "bill_content_base64": make_sample_pdf_b64("Bill"),
                },
            )
            self.assertEqual(r_guest.status, 400, f"Guest shipment allowed bad alumni_linkedin={bad_li!r}: {r_guest.status}")

            r_alum = alum.post(
                "/api/alumni/voluntary-shipments",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                    "alumni_linkedin": bad_li,
                    "component_name": "XSS Sensor Auth",
                    "category": "Sensor",
                    "specifications": "Spec",
                    "quantity_pledged": 1,
                    "in_kind_confirmed": True,
                    "bill_filename": "bill.pdf",
                    "bill_content_base64": make_sample_pdf_b64("Bill"),
                },
            )
            self.assertEqual(r_alum.status, 400, f"Auth shipment allowed bad alumni_linkedin={bad_li!r}: {r_alum.status}")

    # ------------------------------------------------------------------
    # T5-17: R4 zero-money validation across all write endpoints (400)
    # ------------------------------------------------------------------

    def test_t5_17_r4_zero_money_enforced_across_all_write_endpoints(self) -> None:
        with isolated_target() as iso:
            guest = iso.session()
            hod = iso.actor(SEEDED_USERS["hod"]["email"], DEFAULT_PASSWORD)
            saosc_lead = iso.actor(SEEDED_USERS["saosc_lead"]["email"], DEFAULT_PASSWORD)
            lak_lead = iso.actor(SEEDED_USERS["lakshya_lead"]["email"], DEFAULT_PASSWORD)
            par_lead = iso.actor(SEEDED_USERS["parallax_lead"]["email"], DEFAULT_PASSWORD)
            aish = iso.actor(SEEDED_USERS["alumnus_aishwarya"]["email"], DEFAULT_PASSWORD)

            gov = hod.get("/api/governance/dashboard").data
            ov = guest.get("/api/alumni/overview").data
            portal = hod.get("/api/alumni/portal").data
            saosc_inv = saosc_lead.get("/api/inventory?club=saosc").data

            open_tx = next(t for t in saosc_inv["transactions"] if t["status"] == "issued")
            pend_alum = gov["pending_alumni"][0]["id"]
            approved_ws = ov["upcoming_sessions"][0]["id"]
            pend_saf = gov["pending_safety"][0]["id"]
            pend_qa = gov["pending_qa_questions"][0]["id"]
            pend_ment = next(m for m in portal["mentorship_requests"] if m["alumni_email"] == SEEDED_USERS["alumnus_aishwarya"]["email"])["id"]

            cases = [
                (saosc_lead, "/api/inventory/items", {
                    "club_slug": "saosc", "asset_tag": self._uid("MON-INV"), "name": "Sensor ₹500",
                    "category": "Sensor", "total_qty": 1, "bin_location": "Lab 104",
                }),
                (saosc_lead, "/api/inventory/issue", {
                    "asset_tag": SEEDED_ASSET_TAGS["saosc_open"],
                    "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                    "due_date": "2027-07-01", "purpose": "Deposit 500 Rs",
                }),
                (saosc_lead, "/api/inventory/return", {
                    "transaction_id": open_tx["id"], "return_condition": "Good", "notes": "Fine ₹500",
                }),
                (hod, f"/api/alumni/contributions/{pend_alum}/review", {
                    "status": "approved", "review_note": "Honorarium 500 Rs",
                }),
                (guest, f"/api/alumni/contributions/{approved_ws}/register", {
                    "student_name": "Pay Fee", "usn": "4SN25AE088", "email": "fee@sitmng.ac.in", "fee": 500,
                }),
                (saosc_lead, "/api/saosc/fleet", {
                    "callsign": self._uid("FLT-MON"), "aircraft_name": "Drone ₹500",
                    "platform_type": "Quad", "flight_stack": "ArduPilot",
                }),
                (lak_lead, "/api/lakshya/safety", {
                    "mission_code": "LAK-M1", "activity_title": "Test 500 Rs",
                    "propellant_class": "KNSB", "checklist_summary": "All checked",
                }),
                (hod, f"/api/lakshya/safety/{pend_saf}/review", {
                    "status": "approved", "decision_note": "Budget 500 Rs",
                }),
                (lak_lead, "/api/lakshya/print-jobs", {
                    "part_name": "Nozzle ₹500", "mission_code": "LAK-M1", "material": "PETG", "estimated_grams": 50,
                }),
                (par_lead, "/api/parallax/bookings", {
                    "asset_tag": "PAR-VR-02", "booking_date": "2027-08-15", "time_slot": "15:00 - 17:00",
                    "project_purpose": "Session fee 500 Rs",
                }),
                (guest, "/api/applications", {
                    "club_slug": "saosc", "applicant_name": "Test App", "usn": "4SN25AE077",
                    "email": "testapp@sitmng.ac.in", "semester": "4th Sem", "skills": "Python",
                    "statement": "Willing to pay ₹500", "fee": 500,
                }),
                (hod, "/api/contributors/contributions", {
                    "club_slug": "saosc", "member_usn": SEEDED_USERS["saosc_member"]["usn"],
                    "category": "Project Lead", "title": "Award 500 Rs", "role_played": "Lead",
                    "impact_metric": "1st", "description": "Prize", "date_label": "Dec 2026",
                }),
                (hod, "/api/alumni/honors", {
                    "alumni_email": SEEDED_USERS["alumnus_deepak"]["email"], "alumni_name": "Deepak M. K.",
                    "distinction_title": "Gold Patron", "citation_note": "Donated ₹500 INR",
                }),
                (saosc_lead, "/api/inventory/borrow-requests", {
                    "asset_tag": SEEDED_ASSET_TAGS["saosc_open"], "needed_from": "2027-07-01",
                    "expected_return_date": "2027-07-05", "project_purpose": "Deposit 500 Rs",
                }),
                (aish, f"/api/alumni/mentorship-requests/{pend_ment}/respond", {
                    "status": "answered", "alumni_reply": "Session costs ₹500",
                }),
                (hod, f"/api/alumni/qa/questions/{pend_qa}/moderate", {
                    "moderation_status": "published", "hod_note": "Sponsored ₹500",
                }),
            ]

            for actor, path, body in cases:
                resp = actor.post(path, body)
                self.assertEqual(resp.status, 400, f"Expected 400 for monetary payload on {path}, got {resp.status}: {resp.data}")

            # 0-valued backward-compatible fields remain permitted
            ok_zero = saosc_lead.post(
                "/api/inventory/items",
                {
                    "club_slug": "saosc",
                    "asset_tag": self._uid("ZERO-OK"),
                    "name": "Compat Zero Sensor",
                    "category": "Sensor",
                    "total_qty": 1,
                    "bin_location": "Lab 104",
                    "estimated_cost_inr": 0,
                },
            )
            self.assertEqual(ok_zero.status, 201, ok_zero.data)

    # ------------------------------------------------------------------
    # T5-18: IDT project student USN / name spoofing rejected 403
    # ------------------------------------------------------------------

    def test_t5_18_idt_project_student_usn_and_name_spoofing_403(self) -> None:
        with isolated_target() as iso:
            student = iso.actor(SEEDED_USERS["student_nonmember"]["email"], DEFAULT_PASSWORD)
            saosc_lead = iso.actor(SEEDED_USERS["saosc_lead"]["email"], DEFAULT_PASSWORD)
            hod = iso.actor(SEEDED_USERS["hod"]["email"], DEFAULT_PASSWORD)
            victim_usn = SEEDED_USERS["saosc_lead"]["usn"]

            base_payload = {
                "title": f"Spoofed IDT Probe {self._uid('IDT')}",
                "problem_statement": "Attempt to inject project into another student's dossier.",
                "field_site": "Valachil Flight Field",
                "side_stage": "Step 1 · Problem Discovery",
                "linked_club": "saosc",
            }

            r_usn_spoof = student.post(
                "/api/idt/projects",
                {**base_payload, "student_usn": victim_usn, "student_name": "Karthik Nayak"},
            )
            self.assertEqual(r_usn_spoof.status, 403, r_usn_spoof.data)

            r_usn_only = student.post(
                "/api/idt/projects",
                {**base_payload, "student_usn": victim_usn},
            )
            self.assertEqual(r_usn_only.status, 403, r_usn_only.data)

            r_name_only = student.post(
                "/api/idt/projects",
                {**base_payload, "student_name": "Karthik Nayak"},
            )
            self.assertEqual(r_name_only.status, 403, r_name_only.data)

            # Omitting student_name & student_usn (test_13 pattern) still works and binds session identity
            r_ok_omit = student.post(
                "/api/idt/projects",
                {**base_payload, "title": f"Own IDT Omitted {self._uid('IDT')}"},
            )
            self.assertEqual(r_ok_omit.status, 201, r_ok_omit.data)
            self.assertEqual(r_ok_omit.data["approval_status"], "pending_hod")

            # Supplying matching own name/USN (UI modal prefill pattern) works 201
            r_ok_match = student.post(
                "/api/idt/projects",
                {
                    **base_payload,
                    "title": f"Own IDT Prefilled {self._uid('IDT')}",
                    "student_name": SEEDED_USERS["student_nonmember"]["name"].lower(),
                    "student_usn": SEEDED_USERS["student_nonmember"]["usn"].lower(),
                },
            )
            self.assertEqual(r_ok_match.status, 201, r_ok_match.data)

            # HOD/faculty can still submit on behalf of students
            r_hod = hod.post(
                "/api/idt/projects",
                {
                    **base_payload,
                    "title": f"HOD Behalf IDT {self._uid('IDT')}",
                    "student_name": "Devika Shetty",
                    "student_usn": "4SN25AE006",
                },
            )
            self.assertEqual(r_hod.status, 201, r_hod.data)
            self.assertEqual(r_hod.data["approval_status"], "published")

            all_projs = hod.get("/api/idt/projects").data["projects"]
            by_id = {p["id"]: p for p in all_projs}
            self.assertEqual(by_id[r_ok_omit.data["id"]]["student_usn"], SEEDED_USERS["student_nonmember"]["usn"])
            self.assertEqual(by_id[r_ok_omit.data["id"]]["student_name"], SEEDED_USERS["student_nonmember"]["name"])
            self.assertEqual(by_id[r_ok_match.data["id"]]["student_usn"], SEEDED_USERS["student_nonmember"]["usn"])
            self.assertEqual(by_id[r_hod.data["id"]]["student_usn"], "4SN25AE006")

            # Victim's IDT queue and official dossier contain zero injected entries
            karthik_list = saosc_lead.get("/api/idt/projects").data["projects"]
            self.assertFalse(any("Spoofed IDT Probe" in p["title"] for p in karthik_list))
            karthik_dossier = iso.session().get(f"/api/contributors/{victim_usn}").data["dossier"]["idt_projects"]
            self.assertFalse(any("Spoofed IDT Probe" in p["title"] for p in karthik_dossier))

    # ------------------------------------------------------------------
    # T5-19: Alumni job unowned-USN squatting (403) & multi-apply bypass (409)
    # ------------------------------------------------------------------

    def test_t5_19_alumni_job_unowned_usn_squatting_403_and_multi_apply_409(self) -> None:
        with isolated_target() as iso:
            guest = iso.session()
            student = iso.actor(SEEDED_USERS["student_nonmember"]["email"], DEFAULT_PASSWORD)
            shreya = iso.actor(SEEDED_USERS["saosc_member"]["email"], DEFAULT_PASSWORD)

            portal = guest.get("/api/alumni/portal").data
            open_job = next(
                j for j in portal["jobs"] if j["status"] == "open" and not j["club_membership_required"]
            )
            job_id = open_job["id"]

            extra = {
                "resume_filename": "cv.pdf",
                "resume_content_base64": make_sample_pdf_b64("CV"),
                "linkedin_url": "https://linkedin.com/in/aero-applicant",
                "idt_external_url": "https://sitmng.ac.in/idt/",
                "prerequisites_confirmed": True,
            }

            # 1. Squatting on another user's legacy IDT USN ('4SN23AE029' owned by Shreya id=6) -> 403
            r_squat = student.post(
                f"/api/alumni/jobs/{job_id}/interest",
                {
                    **extra,
                    "student_name": "Squatter",
                    "usn": "4SN23AE029",
                    "email": SEEDED_USERS["student_nonmember"]["email"],
                },
            )
            self.assertEqual(r_squat.status, 403, r_squat.data)

            # 2. First application with an unowned legacy USN -> 201, second attempt with different unowned USN -> 409
            r_first = student.post(
                f"/api/alumni/jobs/{job_id}/interest",
                {
                    **extra,
                    "student_name": "Meghana Legacy",
                    "usn": "4SN99AE001",
                    "email": SEEDED_USERS["student_nonmember"]["email"],
                },
            )
            self.assertEqual(r_first.status, 201, r_first.data)

            r_second = student.post(
                f"/api/alumni/jobs/{job_id}/interest",
                {
                    **extra,
                    "student_name": "Meghana Second",
                    "usn": "4SN99AE002",
                    "email": SEEDED_USERS["student_nonmember"]["email"],
                },
            )
            self.assertEqual(r_second.status, 409, r_second.data)

            # 3. Legitimate owner Shreya applying with her legacy IDT USN '4SN23AE029' (test_11 flow) still succeeds 201
            r_shreya = shreya.post(
                f"/api/alumni/jobs/{job_id}/interest",
                {
                    **extra,
                    "student_name": "Shreya Kulkarni",
                    "usn": "4SN23AE029",
                    "email": SEEDED_USERS["saosc_member"]["email"],
                },
            )
            self.assertEqual(r_shreya.status, 201, r_shreya.data)

    # ------------------------------------------------------------------
    # T5-20: CSV formula injection neutralized in GET /api/reports/no-dues?format=csv
    # ------------------------------------------------------------------

    def test_t5_20_no_dues_csv_formula_injection_neutralized(self) -> None:
        with isolated_target() as iso:
            guest = iso.session()
            hod = iso.actor(SEEDED_USERS["hod"]["email"], DEFAULT_PASSWORD)

            payloads = [
                ("4SN25AE091", "=CMD|'/C calc'!A0"),
                ("4SN25AE092", "+1+1"),
                ("4SN25AE093", "-2+3"),
                ("4SN25AE094", "@SUM(1+1)"),
                ("4SN25AE095", "\t=HYPERLINK(\"http://evil\",\"click\")"),
            ]
            for idx, (usn, bad_name) in enumerate(payloads):
                app = guest.post(
                    "/api/applications",
                    {
                        "club_slug": "saosc",
                        "applicant_name": bad_name,
                        "usn": usn,
                        "email": f"csvprobe{idx}@sitmng.ac.in",
                        "semester": "2nd Sem",
                        "skills": "CAD",
                        "statement": "CSV neutralization verification.",
                    },
                )
                self.assertEqual(app.status, 201, app.data)
                rev = hod.post(f"/api/applications/{app.data['id']}/review", {"status": "approved"})
                self.assertEqual(rev.status, 200, rev.data)

            csv_resp = hod.get("/api/reports/no-dues?format=csv")
            self.assertEqual(csv_resp.status, 200)
            rows = list(csv.reader(io.StringIO(csv_resp.text)))
            by_usn = {row[0]: row for row in rows[1:] if row}
            for usn, bad_name in payloads:
                self.assertIn(usn, by_usn, f"Missing {usn} in no-dues CSV")
                self.assertEqual(by_usn[usn][1], f"'{bad_name.strip()}")
            for row in rows[1:]:
                for cell in row:
                    self.assertFalse(
                        cell.startswith(("=", "+", "-", "@", "\t", "\r")),
                        f"Unneutralized CSV formula cell: {cell!r}",
                    )

    # ------------------------------------------------------------------
    # T5-21: Guest USN impersonation / club-gate hijack & NULL-owner IDT USN squatting -> 403
    # ------------------------------------------------------------------

    def test_t5_21_guest_usn_impersonation_and_null_idt_usn_squatting_403(self) -> None:
        with isolated_target() as iso:
            guest = iso.session()
            student = iso.actor(SEEDED_USERS["student_nonmember"]["email"], DEFAULT_PASSWORD)
            shreya = iso.actor(SEEDED_USERS["saosc_member"]["email"], DEFAULT_PASSWORD)
            sanjana = iso.actor(SEEDED_USERS["alumnus_sanjana"]["email"], DEFAULT_PASSWORD)

            karthik_usn = SEEDED_USERS["saosc_lead"]["usn"]
            karthik_email = SEEDED_USERS["saosc_lead"]["email"]

            idt_list = guest.get("/api/idt/projects").data["projects"]
            karthik_idt_id = next(p["id"] for p in idt_list if p["student_usn"] == karthik_usn)
            devika_idt = next(p for p in idt_list if p["student_usn"] == "4SN25AE006")

            # Create a fresh club-gated + IDT-required job and an open job
            r_job = sanjana.post(
                "/api/alumni/jobs",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                    "title": f"Gated Avionics Intern {self._uid('T521R')}",
                    "role_type": "Internship",
                    "location_mode": "Bengaluru · Hybrid",
                    "target_club": "saosc",
                    "skills_required": "ArduPilot, Python",
                    "deadline": "2027-09-01",
                    "description": "Club-gated internship for guest USN hijack regression test.",
                    "require_resume": False,
                    "require_linkedin": False,
                    "require_idt": True,
                    "club_membership_required": True,
                },
            )
            self.assertEqual(r_job.status, 201, r_job.data)
            gated_jid = r_job.data["id"]

            o_job = sanjana.post(
                "/api/alumni/jobs",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                    "title": f"Open Avionics Intern {self._uid('T521O')}",
                    "role_type": "Internship",
                    "location_mode": "Remote",
                    "skills_required": "Python",
                    "deadline": "2027-09-01",
                    "description": "Open internship for guest & null-IDT USN squatting regression test.",
                    "require_resume": False,
                    "require_linkedin": False,
                    "require_idt": False,
                    "club_membership_required": False,
                },
            )
            self.assertEqual(o_job.status, 201, o_job.data)
            open_jid = o_job.data["id"]

            # 1. Guest supplying victim USN + attacker email + victim IDT project -> 403 on gated & open jobs
            for jid in (gated_jid, open_jid):
                resp = guest.post(
                    f"/api/alumni/jobs/{jid}/interest",
                    {
                        "student_name": "Attacker",
                        "usn": karthik_usn,
                        "email": "attacker@evil.com",
                        "idt_project_ids": [karthik_idt_id],
                        "prerequisites_confirmed": True,
                    },
                )
                self.assertEqual(resp.status, 403, f"Guest USN impersonation succeeded on job {jid}: {resp.data}")

            # 2. Guest supplying victim email + mismatched unowned USN -> 403
            resp_cross = guest.post(
                f"/api/alumni/jobs/{gated_jid}/interest",
                {
                    "student_name": "Attacker",
                    "usn": "4SN99AE777",
                    "email": karthik_email,
                    "idt_external_url": "https://sitmng.ac.in/idt/",
                    "prerequisites_confirmed": True,
                },
            )
            self.assertEqual(resp_cross.status, 403, resp_cross.data)

            # 3. Signed-in student_nonmember & guest squatting on NULL-owner idt_projects USN ('4SN25AE006') -> 403
            resp_auth_null = student.post(
                f"/api/alumni/jobs/{open_jid}/interest",
                {
                    "student_name": "Meghana",
                    "usn": devika_idt["student_usn"],
                    "email": SEEDED_USERS["student_nonmember"]["email"],
                },
            )
            self.assertEqual(resp_auth_null.status, 403, resp_auth_null.data)

            resp_guest_null = guest.post(
                f"/api/alumni/jobs/{open_jid}/interest",
                {
                    "student_name": "Attacker",
                    "usn": devika_idt["student_usn"],
                    "email": "attacker@evil.com",
                },
            )
            self.assertEqual(resp_guest_null.status, 403, resp_guest_null.data)

            # 4. Legitimate guest zero-retype participant_identifier & Shreya ('4SN23AE029') still pass 201
            ok_guest = guest.post(
                f"/api/alumni/jobs/{gated_jid}/interest",
                {
                    "participant_identifier": karthik_usn,
                    "idt_project_ids": [karthik_idt_id],
                    "prerequisites_confirmed": True,
                },
            )
            self.assertEqual(ok_guest.status, 201, ok_guest.data)

            ok_shreya = shreya.post(
                f"/api/alumni/jobs/{open_jid}/interest",
                {
                    "student_name": "Shreya Kulkarni",
                    "usn": "4SN23AE029",
                    "email": SEEDED_USERS["saosc_member"]["email"],
                },
            )
            self.assertEqual(ok_shreya.status, 201, ok_shreya.data)


if __name__ == "__main__":
    unittest.main()
