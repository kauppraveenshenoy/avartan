"""Tier 2: Boundary, negative, RBAC, upload validation, conflict & R2/R4 compliance tests."""

from __future__ import annotations

import base64
import secrets
import sys
import unittest
from pathlib import Path

if not __package__:
    _root = str(Path(__file__).resolve().parent.parent.parent)
    if _root not in sys.path:
        sys.path.insert(0, _root)

from tests.e2e_suite.compliance import (
    scan_api_payload,
    scan_static_frontend_and_docs,
    scan_static_non_formal_hod_mentions,
)
from tests.e2e_suite.config import (
    DEFAULT_PASSWORD,
    SEEDED_ASSET_TAGS,
    SEEDED_USERS,
    make_sample_pdf_b64,
    milestone_target,
)
from tests.e2e_suite.harness import get_target, isolated_target


class Tier2BoundaryTests(unittest.TestCase):
    """Boundary value analysis, RBAC isolation, 400/401/403/404/409/413 & R2/R4 compliance."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.target = get_target()

    def _actor(self, key: str):
        return self.target.actor(SEEDED_USERS[key]["email"], DEFAULT_PASSWORD)

    def _uid(self, prefix: str) -> str:
        return f"{prefix}-{secrets.token_hex(4).upper()}"

    # ------------------------------------------------------------------
    # Auth, Session & RBAC Boundaries
    # ------------------------------------------------------------------

    def test_b1_tampered_session_cookie_treated_as_guest(self) -> None:
        sess = self.target.session()
        sess.cookies_jar["avartan_session"] = "tampered-invalid-token-9999"
        boot = sess.get("/api/bootstrap")
        self.assertEqual(boot.status, 200)
        self.assertIsNone(boot.data["user"])

        cat = sess.get("/api/inventory/borrow-catalog")
        self.assertEqual(cat.status, 401)
        prof = sess.post("/api/profile/update", {"bio": "Should fail"})
        self.assertEqual(prof.status, 401)

    def test_b2_non_member_blocked_403_across_club_endpoints(self) -> None:
        non_member = self._actor("student_nonmember")

        checks = [
            ("GET", f"/api/inventory/by-tag/{SEEDED_ASSET_TAGS['saosc_open']}", None),
            (
                "POST",
                "/api/inventory/issue",
                {
                    "asset_tag": SEEDED_ASSET_TAGS["saosc_open"],
                    "participant_identifier": SEEDED_USERS["student_nonmember"]["usn"],
                    "due_date": "2027-02-01",
                    "purpose": "Unauthorized",
                },
            ),
            (
                "POST",
                "/api/posts",
                {"club_slug": "saosc", "title": "Nope", "category": "Flight Test", "summary": "Blocked"},
            ),
            (
                "POST",
                "/api/saosc/fleet",
                {"callsign": "X-01", "aircraft_name": "Nope", "platform_type": "Quad", "flight_stack": "PX4"},
            ),
            (
                "POST",
                "/api/lakshya/safety",
                {"mission_code": "LAK-SR2", "activity_title": "Nope", "propellant_class": "KNSB", "checklist_summary": "x"},
            ),
            (
                "POST",
                "/api/parallax/bookings",
                {"asset_tag": "PAR-VR-02", "booking_date": "2027-09-01", "time_slot": "09:00 - 10:00", "project_purpose": "x"},
            ),
            (
                "POST",
                "/api/alumni/component-requests",
                {
                    "club_slug": "saosc",
                    "project_name": "X",
                    "component_name": "IMU",
                    "category": "Sensor",
                    "specifications": "SPI",
                    "quantity_needed": 1,
                },
            ),
        ]
        for method, path, body in checks:
            resp = non_member.request(method, path, json_body=body)
            self.assertEqual(resp.status, 403, f"Expected 403 for {method} {path}, got {resp.status}: {resp.data}")

    def test_b3_cross_club_isolation_saosc_lead_cannot_manage_other_clubs(self) -> None:
        saosc_lead = self._actor("saosc_lead")

        # Cannot issue Lakshya open stock
        iss = saosc_lead.post(
            "/api/inventory/issue",
            {
                "asset_tag": SEEDED_ASSET_TAGS["lakshya_open"],
                "participant_identifier": SEEDED_USERS["lakshya_member"]["usn"],
                "due_date": "2027-02-15",
                "purpose": "Cross-club issue attempt",
            },
        )
        self.assertEqual(iss.status, 403)

        # Cannot book Parallax XR rig
        book = saosc_lead.post(
            "/api/parallax/bookings",
            {
                "asset_tag": SEEDED_ASSET_TAGS["parallax_vr2"],
                "booking_date": "2027-09-02",
                "time_slot": "11:00 - 12:00",
                "project_purpose": "Cross-club booking attempt",
            },
        )
        self.assertEqual(book.status, 403)

        # Cannot borrow member-restricted SAOSC-GPS-02 as non-member
        non_member = self._actor("student_nonmember")
        br = non_member.post(
            "/api/inventory/borrow-requests",
            {
                "asset_tag": SEEDED_ASSET_TAGS["saosc_restricted"],
                "needed_from": "2027-04-01",
                "expected_return_date": "2027-04-05",
                "project_purpose": "Restricted sensor request",
            },
        )
        self.assertEqual(br.status, 403)

    def test_b4_controlled_propellant_stock_and_safety_require_faculty_or_hod(self) -> None:
        lak_lead = self._actor("lakshya_lead")
        lak_member = self._actor("lakshya_member")

        # Lakshya lead cannot direct-issue controlled LAK-PRG-02
        iss = lak_lead.post(
            "/api/inventory/issue",
            {
                "asset_tag": SEEDED_ASSET_TAGS["lakshya_controlled"],
                "participant_identifier": SEEDED_USERS["lakshya_member"]["usn"],
                "due_date": "2027-03-01",
                "purpose": "Controlled propellant without HOD",
            },
        )
        self.assertEqual(iss.status, 403)

        # Lakshya member submits borrow request for a controlled item, lead cannot approve_and_issue
        hod = self._actor("hod")
        ctl_tag = self._uid("LAK-CTL-B4")
        ctl_item = hod.post(
            "/api/inventory/items",
            {
                "club_slug": "lakshya",
                "asset_tag": ctl_tag,
                "name": "Controlled Igniter Module",
                "category": "Controlled Propellant",
                "item_type": "controlled",
                "requires_faculty_signoff": True,
                "allow_non_member_borrow": True,
                "total_qty": 2,
                "bin_location": "Safety Vault L0",
            },
        )
        self.assertEqual(ctl_item.status, 201, ctl_item.data)

        br = lak_member.post(
            "/api/inventory/borrow-requests",
            {
                "asset_tag": ctl_tag,
                "needed_from": "2027-05-01",
                "expected_return_date": "2027-05-03",
                "project_purpose": f"Static fire {self._uid('PRG')}",
            },
        )
        self.assertEqual(br.status, 201, br.data)
        rev = lak_lead.post(
            f"/api/inventory/borrow-requests/{br.data['id']}/review",
            {"decision": "approve_and_issue"},
        )
        self.assertEqual(rev.status, 403)

        # Lakshya lead cannot approve safety clearance
        saf = lak_lead.post(
            "/api/lakshya/safety",
            {
                "mission_code": "LAK-SR2",
                "activity_title": f"Self-approve check {self._uid('SAF')}",
                "propellant_class": "KNSB",
                "checklist_summary": "Checklist",
            },
        )
        self.assertEqual(saf.status, 201)
        saf_rev = lak_lead.post(f"/api/lakshya/safety/{saf.data['id']}/review", {"status": "approved"})
        self.assertEqual(saf_rev.status, 403)

    def test_b5_hod_only_gates_403_and_wrong_hod_password_401(self) -> None:
        alum = self._actor("alumnus_deepak")
        saosc_lead = self._actor("saosc_lead")
        hod = self._actor("hod")

        # Non-HOD blocked 403 on HOD-only endpoints
        self.assertEqual(
            alum.post(
                "/api/alumni/honors",
                {
                    "alumni_email": SEEDED_USERS["alumnus_deepak"]["email"],
                    "alumni_name": SEEDED_USERS["alumnus_deepak"]["name"],
                    "distinction_title": "Self Honour",
                    "citation_note": "Nope",
                },
            ).status,
            403,
        )
        self.assertEqual(
            saosc_lead.post("/api/governance/batch-handover", {"batch_year": 2026, "force": True}).status,
            403,
        )
        self.assertEqual(
            alum.post("/api/alumni/qa/questions/1/moderate", {"moderation_status": "published"}).status,
            403,
        )
        self.assertEqual(
            alum.post("/api/alumni/qa/answers/1/feature", {"is_featured_by_hod": True}).status,
            403,
        )

        # Create a fresh voluntary shipment to test /receive auth boundaries
        vol = alum.post(
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                "component_name": f"Auth Gate Sensor {self._uid('AUTH')}",
                "category": "Sensor",
                "specifications": "Barometric sensor",
                "quantity_pledged": 1,
                "in_kind_confirmed": True,
                "bill_filename": "auth_gate.pdf",
                "bill_content_base64": make_sample_pdf_b64("Auth Gate"),
            },
        )
        self.assertEqual(vol.status, 201)
        cid = vol.data["id"]

        # Non-HOD receives 403 even with password; HOD with wrong/empty password receives 401
        self.assertEqual(
            saosc_lead.post(
                f"/api/alumni/component-contributions/{cid}/receive",
                {"hod_password": DEFAULT_PASSWORD},
            ).status,
            403,
        )
        self.assertEqual(
            hod.post(f"/api/alumni/component-contributions/{cid}/receive", {}).status,
            401,
        )
        self.assertEqual(
            hod.post(
                f"/api/alumni/component-contributions/{cid}/receive",
                {"hod_password": "wrong-password-123"},
            ).status,
            401,
        )

    def test_b6_ownership_gates_and_direct_inducted_stage_403(self) -> None:
        varun = self._actor("alumnus_varun")
        sanjana = self._actor("alumnus_sanjana")

        # Unrelated alumnus blocked from responding to another's mentorship request
        portal = self.target.session().get("/api/alumni/portal")
        # Use seeded mentorship request #1 (Sanjana) or create a fresh one for Sanjana
        sanj_id = next(
            a["id"]
            for a in portal.data["alumni_directory"]
            if a["email"] == SEEDED_USERS["alumnus_sanjana"]["email"]
        )
        student = self._actor("saosc_member")
        mreq = student.post(
            "/api/alumni/mentorship-requests",
            {
                "alumni_user_id": sanj_id,
                "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                "topic_category": "Project / Lab Review",
                "question_summary": "Need vibration damping advice for fixed-wing wingtip mount.",
            },
        )
        self.assertEqual(mreq.status, 201)
        self.assertEqual(
            varun.post(
                f"/api/alumni/mentorship-requests/{mreq.data['id']}/respond",
                {"status": "answered", "alumni_reply": "Hi"},
            ).status,
            403,
        )

        # Create job by Sanjana; Varun cannot close it
        job = sanjana.post(
            "/api/alumni/jobs",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                "title": f"Owner Gate Job {self._uid('JG')}",
                "role_type": "Internship",
                "location_mode": "Remote",
                "skills_required": "Python",
                "deadline": "2027-08-01",
                "description": "Test ownership",
            },
        )
        self.assertEqual(job.status, 201)
        self.assertEqual(
            varun.post(f"/api/alumni/jobs/{job.data['id']}/status", {"status": "closed"}).status,
            403,
        )

        # Create voluntary shipment by Sanjana; Varun cannot update stage, and Sanjana cannot set 'inducted' directly
        vol = sanjana.post(
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                "component_name": f"Stage Gate Part {self._uid('SG')}",
                "category": "Actuator",
                "specifications": "BLDC ESC 40A",
                "quantity_pledged": 1,
                "in_kind_confirmed": True,
                "bill_filename": "esc_bill.pdf",
                "bill_content_base64": make_sample_pdf_b64("ESC Bill"),
            },
        )
        self.assertEqual(vol.status, 201)
        cid = vol.data["id"]
        self.assertEqual(
            varun.post(f"/api/alumni/component-contributions/{cid}/stage", {"shipment_stage": "in_transit"}).status,
            403,
        )
        self.assertEqual(
            sanjana.post(f"/api/alumni/component-contributions/{cid}/stage", {"shipment_stage": "inducted"}).status,
            403,
        )

    @milestone_target("M1")
    def test_b7_unrelated_alumnus_cannot_review_challenge_403(self) -> None:
        sanjana = self._actor("alumnus_sanjana")
        varun = self._actor("alumnus_varun")
        student = self._actor("saosc_member")

        ch = sanjana.post(
            "/api/alumni/challenges",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                "club_slug": "saosc",
                "skill_track": "Avionics",
                "title": f"Owner Check Challenge {self._uid('OC')}",
                "problem_brief": "Design telemetry packet CRC frame.",
                "evaluation_criteria": "Zero undetected bit flips.",
                "deliverable_format": "C header + testbench",
                "deadline": "2027-10-01",
            },
        )
        self.assertEqual(ch.status, 201)
        sub = student.post(
            f"/api/alumni/challenges/{ch.data['challenge']['id']}/submit",
            {
                "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                "solution_summary": "Implemented CRC-16-CCITT table-driven encoder and unit test.",
                "artifact_url": "https://github.com/sit-saosc/crc16",
            },
        )
        self.assertEqual(sub.status, 201)
        rev = varun.post(
            f"/api/alumni/challenges/submissions/{sub.data['submission']['id']}/review",
            {"endorsement_status": "endorsed_standout", "alumni_feedback": "Unauthorized review"},
        )
        self.assertEqual(rev.status, 403)

    # ------------------------------------------------------------------
    # Malformed Requests, Uploads, Conflicts & Numeric/Text Boundaries
    # ------------------------------------------------------------------

    def test_b8_malformed_json_non_dict_unknown_route_and_traversal(self) -> None:
        sess = self.target.session()

        bad_json = sess.post("/api/auth/login", raw_body=b"{not-valid-json", headers={"Content-Type": "application/json"})
        self.assertEqual(bad_json.status, 400)

        non_dict = sess.post("/api/auth/login", body=["not", "an", "object"])
        self.assertEqual(non_dict.status, 400)

        unknown_get = sess.get("/api/does-not-exist-xyz")
        self.assertEqual(unknown_get.status, 404)

        unknown_post = sess.post("/api/does-not-exist-xyz", {})
        self.assertEqual(unknown_post.status, 404)

        traversal = sess.get("/static/../server.py")
        self.assertIn(traversal.status, (403, 404))

        invalid_club = sess.get("/api/bootstrap?club=invalid_slug")
        self.assertEqual(invalid_club.status, 200)
        self.assertEqual(invalid_club.data["host_context"], "hub")

        unknown_club_detail = sess.get("/api/clubs/invalidclub")
        self.assertEqual(unknown_club_detail.status, 404)

        disallowed_method = sess.request("DELETE", "/api/health")
        self.assertIn(disallowed_method.status, (404, 405, 501))
        self.assertNotIn("Traceback", disallowed_method.text)

    def test_b9_upload_validation_extensions_base64_oversize_413_and_missing_bill(self) -> None:
        member = self._actor("saosc_member")
        alum = self._actor("alumnus_deepak")

        # Invalid extension .exe / .svg
        self.assertEqual(
            member.post(
                "/api/media/upload",
                {"filename": "bad.exe", "content_base64": base64.b64encode(b"MZ").decode("ascii")},
            ).status,
            400,
        )
        # Invalid base64
        self.assertEqual(
            member.post(
                "/api/media/upload",
                {"filename": "bad.png", "content_base64": "!!!not_base64!!!"},
            ).status,
            400,
        )
        # Empty decoded payload
        self.assertEqual(
            member.post("/api/media/upload", {"filename": "empty.pdf", "content_base64": ""}).status,
            400,
        )
        # Oversized > 4.5MB decoded payload (4.6 MB decoded -> ~6.13 MB base64 < 7 MB JSON cap)
        big_b64 = base64.b64encode(b"A" * 4_600_000).decode("ascii")
        self.assertEqual(
            member.post("/api/media/upload", {"filename": "huge.pdf", "content_base64": big_b64}).status,
            413,
        )

        # Missing compulsory purchase bill on voluntary hardware shipment -> 400
        no_bill = alum.post(
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                "component_name": "IMU Without Bill",
                "category": "Sensor",
                "specifications": "9-DOF IMU",
                "quantity_pledged": 1,
                "in_kind_confirmed": True,
            },
        )
        self.assertEqual(no_bill.status, 400)

    def test_b10_conflict_409_duplicates_across_modules(self) -> None:
        sess = self.target.session()
        saosc_lead = self._actor("saosc_lead")
        par_lead = self._actor("parallax_lead")
        hod = self._actor("hod")

        # 1. Duplicate email on alumni registration
        dup_reg = sess.post(
            "/api/auth/register-alumni",
            {
                "full_name": "Duplicate Email",
                "email": SEEDED_USERS["alumnus_deepak"]["email"],
                "password": DEFAULT_PASSWORD,
                "batch_year": 2019,
                "company_or_title": "Aero",
                "non_monetary_pledge": True,
            },
        )
        self.assertEqual(dup_reg.status, 409)

        # 2. Duplicate asset_tag and duplicate serial_number on inventory item creation
        dup_tag = saosc_lead.post(
            "/api/inventory/items",
            {
                "club_slug": "saosc",
                "asset_tag": SEEDED_ASSET_TAGS["saosc_open"],
                "name": "Duplicate Tag",
                "category": "Sensor",
                "total_qty": 1,
                "bin_location": "Lab 104",
            },
        )
        self.assertEqual(dup_tag.status, 409)

        dup_serial = saosc_lead.post(
            "/api/inventory/items",
            {
                "club_slug": "saosc",
                "asset_tag": self._uid("SAOSC-DS"),
                "name": "Duplicate Serial",
                "category": "Sensor",
                "total_qty": 1,
                "bin_location": "Lab 104",
                "serial_numbers": SEEDED_ASSET_TAGS["saosc_issued_serial"],
            },
        )
        self.assertEqual(dup_serial.status, 409)

        # 3. Duplicate Parallax XR booking slot
        xr_slot = f"16:00 - 17:00 ({self._uid('DXR')})"
        b1 = par_lead.post(
            "/api/parallax/bookings",
            {
                "asset_tag": SEEDED_ASSET_TAGS["parallax_vr2"],
                "booking_date": "2027-09-12",
                "time_slot": xr_slot,
                "project_purpose": "First booking",
            },
        )
        self.assertEqual(b1.status, 201)
        b2 = par_lead.post(
            "/api/parallax/bookings",
            {
                "asset_tag": SEEDED_ASSET_TAGS["parallax_vr2"],
                "booking_date": "2027-09-12",
                "time_slot": xr_slot,
                "project_purpose": "Conflicting booking",
            },
        )
        self.assertEqual(b2.status, 409)

        # 4. Duplicate workshop RSVP USN
        alum = self._actor("alumnus_varun")
        ws = alum.post(
            "/api/alumni/contributions",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_varun"]["alumni_reg_no"],
                "club_slug": "parallax",
                "contribution_type": "Tech Talk / Guest Lecture",
                "title": f"Dup RSVP WS {self._uid('WS')}",
                "abstract": "Testing duplicate RSVP handling.",
                "delivery_mode": "Live Online",
                "proposed_date": "2027-06-01",
                "max_seats": 10,
                "non_monetary_confirmed": True,
            },
        )
        ws_id = ws.data["id"]
        hod.post(f"/api/alumni/contributions/{ws_id}/review", {"status": "approved"})
        self.assertEqual(
            sess.post(
                f"/api/alumni/contributions/{ws_id}/register",
                {"participant_identifier": SEEDED_USERS["student_nonmember"]["usn"]},
            ).status,
            201,
        )
        self.assertEqual(
            sess.post(
                f"/api/alumni/contributions/{ws_id}/register",
                {"participant_identifier": SEEDED_USERS["student_nonmember"]["usn"]},
            ).status,
            409,
        )

        # 5. Duplicate job application USN
        job = alum.post(
            "/api/alumni/jobs",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_varun"]["alumni_reg_no"],
                "title": f"Dup Job {self._uid('DJ')}",
                "role_type": "Internship",
                "location_mode": "Remote",
                "skills_required": "Three.js",
                "deadline": "2027-08-01",
                "description": "Duplicate apply check",
            },
        )
        jid = job.data["id"]
        self.assertEqual(
            saosc_lead.post(
                f"/api/alumni/jobs/{jid}/interest",
                {"participant_identifier": SEEDED_USERS["saosc_lead"]["usn"]},
            ).status,
            201,
        )
        self.assertEqual(
            saosc_lead.post(
                f"/api/alumni/jobs/{jid}/interest",
                {"participant_identifier": SEEDED_USERS["saosc_lead"]["usn"]},
            ).status,
            409,
        )

        # 6. Duplicate pending borrow requisition USN
        student = self._actor("student_nonmember")
        br_tag = self._uid("SAOSC-DBR")
        saosc_lead.post(
            "/api/inventory/items",
            {
                "club_slug": "saosc",
                "asset_tag": br_tag,
                "name": "Dup Borrow Sensor",
                "category": "Sensor",
                "total_qty": 2,
                "bin_location": "Lab 104",
                "allow_non_member_borrow": True,
            },
        )
        self.assertEqual(
            student.post(
                "/api/inventory/borrow-requests",
                {
                    "asset_tag": br_tag,
                    "needed_from": "2027-05-01",
                    "expected_return_date": "2027-05-05",
                    "project_purpose": "First",
                },
            ).status,
            201,
        )
        self.assertEqual(
            student.post(
                "/api/inventory/borrow-requests",
                {
                    "asset_tag": br_tag,
                    "needed_from": "2027-05-01",
                    "expected_return_date": "2027-05-05",
                    "project_purpose": "Duplicate pending",
                },
            ).status,
            409,
        )

        # 7. Duplicate IDT discovery_code
        dcode = self._uid("SIDE-2027-DUP")
        idt_payload = {
            "discovery_code": dcode,
            "title": "Duplicate IDT Discovery",
            "problem_statement": "First entry",
            "field_site": "Valachil",
            "side_stage": "Step 1 · Problem Discovery",
        }
        self.assertEqual(student.post("/api/idt/projects", idt_payload).status, 201)
        self.assertEqual(student.post("/api/idt/projects", idt_payload).status, 409)

    def test_b11_batch_handover_blocked_409_when_open_loans_without_force(self) -> None:
        with isolated_target() as iso:
            hod = iso.actor(SEEDED_USERS["hod"]["email"], DEFAULT_PASSWORD)
            res = hod.post("/api/governance/batch-handover", {"batch_year": 2026, "force": False})
            self.assertEqual(res.status, 409, res.data)

    @milestone_target("M1")
    def test_b12_r3_challenge_dup_409_playbook_invalid_category_400_unknown_id_404(self) -> None:
        alum = self._actor("alumnus_deepak")
        ch = alum.post(
            "/api/alumni/challenges",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                "club_slug": "lakshya",
                "skill_track": "Structures",
                "title": f"Dup Sub Challenge {self._uid('DC')}",
                "problem_brief": "Compute buckling load factor for carbon airframe tube.",
                "evaluation_criteria": "Matches Euler/Johnson critical curve within 5%.",
                "deliverable_format": "PDF + Python",
                "deadline": "2027-11-01",
            },
        )
        self.assertEqual(ch.status, 201)
        cid = ch.data["challenge"]["id"]
        sub_body = {
            "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
            "solution_summary": "Analytical buckling calculation verified with FEA.",
            "artifact_url": "https://github.com/sit-aero/buckling",
        }
        self.assertEqual(self.target.session().post(f"/api/alumni/challenges/{cid}/submit", sub_body).status, 201)
        self.assertEqual(self.target.session().post(f"/api/alumni/challenges/{cid}/submit", sub_body).status, 409)

        # Invalid playbook category -> 400
        bad_pb = alum.post(
            "/api/alumni/playbooks",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                "club_slug": "lakshya",
                "category": "Invalid Playbook Category",
                "title": "Nope",
                "summary": "Should reject invalid category.",
                "key_takeaways": "Step 1",
            },
        )
        self.assertEqual(bad_pb.status, 400)

        # Unknown alumni_identifier -> 404
        unk_ch = self.target.session().post(
            "/api/alumni/challenges",
            {
                "alumni_identifier": "AVT-ALM-9999-999",
                "club_slug": "saosc",
                "skill_track": "Avionics",
                "title": "Unknown Alumnus",
                "problem_brief": "Should 404 on unknown alumnus identifier.",
                "evaluation_criteria": "N/A",
                "deliverable_format": "PDF",
                "deadline": "2027-11-01",
            },
        )
        self.assertEqual(unk_ch.status, 404)

    def test_b13_numeric_and_text_length_boundaries(self) -> None:
        saosc_lead = self._actor("saosc_lead")
        alum = self._actor("alumnus_sanjana")
        hod = self._actor("hod")

        # Component quantity_needed bounds: 0 and 201 -> 400
        for bad_qty in (0, 201):
            r = saosc_lead.post(
                "/api/alumni/component-requests",
                {
                    "club_slug": "saosc",
                    "project_name": "Bounds",
                    "component_name": "Servo",
                    "category": "Actuator",
                    "specifications": "PWM",
                    "quantity_needed": bad_qty,
                },
            )
            self.assertEqual(r.status, 400, f"Expected 400 for quantity_needed={bad_qty}")

        # Q&A title < 8 or body < 15 -> 400
        self.assertEqual(
            self.target.session().post(
                "/api/alumni/qa/questions",
                {
                    "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                    "category": "Core Aero Careers",
                    "title": "Short",
                    "body": "Valid body length over fifteen chars.",
                },
            ).status,
            400,
        )
        self.assertEqual(
            self.target.session().post(
                "/api/alumni/qa/questions",
                {
                    "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                    "category": "Core Aero Careers",
                    "title": "Valid Question Title",
                    "body": "Too short",
                },
            ).status,
            400,
        )

        # Mentorship question_summary < 12 -> 400
        sanj_id = next(
            a["id"]
            for a in self.target.session().get("/api/alumni/directory").data["alumni"]
            if a["email"] == SEEDED_USERS["alumnus_sanjana"]["email"]
        )
        self.assertEqual(
            self.target.session().post(
                "/api/alumni/mentorship-requests",
                {
                    "alumni_user_id": sanj_id,
                    "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                    "topic_category": "Career Guidance",
                    "question_summary": "Too short",
                },
            ).status,
            400,
        )

        # Register alumni with non_monetary_pledge=False -> 400
        self.assertEqual(
            self.target.session().post(
                "/api/auth/register-alumni",
                {
                    "full_name": "No Pledge",
                    "email": f"npledge_{self._uid('NP').lower()}@aero.in",
                    "password": DEFAULT_PASSWORD,
                    "batch_year": 2018,
                    "company_or_title": "Aero",
                    "non_monetary_pledge": False,
                },
            ).status,
            400,
        )

        # Workshop max_seats=5 (clamped minimum) capacity full -> 400 on 6th RSVP
        ws = alum.post(
            "/api/alumni/contributions",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                "club_slug": "saosc",
                "contribution_type": "Tech Talk / Guest Lecture",
                "title": f"Seat Limit {self._uid('CAP')}",
                "abstract": "Minimum seat workshop boundary check.",
                "delivery_mode": "Live Online",
                "proposed_date": "2027-07-01",
                "max_seats": 5,
                "non_monetary_confirmed": True,
            },
        )
        hod.post(f"/api/alumni/contributions/{ws.data['id']}/review", {"status": "approved"})
        for key in ("saosc_lead", "lakshya_lead", "parallax_lead", "saosc_member", "lakshya_member"):
            self.assertEqual(
                self.target.session().post(
                    f"/api/alumni/contributions/{ws.data['id']}/register",
                    {"participant_identifier": SEEDED_USERS[key]["usn"]},
                ).status,
                201,
            )
        self.assertEqual(
            self.target.session().post(
                f"/api/alumni/contributions/{ws.data['id']}/register",
                {"participant_identifier": SEEDED_USERS["student_nonmember"]["usn"]},
            ).status,
            400,
        )

        # Double return on already closed transaction -> 400
        tag = self._uid("SAOSC-DR")
        saosc_lead.post(
            "/api/inventory/items",
            {
                "club_slug": "saosc",
                "asset_tag": tag,
                "name": "Double Return Check",
                "category": "Sensor",
                "total_qty": 1,
                "bin_location": "Lab 104",
            },
        )
        iss = saosc_lead.post(
            "/api/inventory/issue",
            {
                "asset_tag": tag,
                "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                "due_date": "2027-05-01",
                "purpose": "Double return test",
            },
        )
        tx_id = iss.data["transaction"]["id"]
        self.assertEqual(
            saosc_lead.post("/api/inventory/return", {"transaction_id": tx_id, "return_condition": "Good"}).status,
            200,
        )
        self.assertEqual(
            saosc_lead.post("/api/inventory/return", {"transaction_id": tx_id, "return_condition": "Good"}).status,
            400,
        )

    # ------------------------------------------------------------------
    # R2 & R4 Institutional Compliance Scans
    # ------------------------------------------------------------------

    def test_b14_api_json_zero_money_and_zero_other_faculty_across_endpoints(self) -> None:
        hod = self._actor("hod")
        endpoints = [
            ("bootstrap", "/api/bootstrap"),
            ("hub_overview", "/api/hub/overview"),
            ("alumni_portal", "/api/alumni/portal"),
            ("alumni_directory", "/api/alumni/directory"),
            ("idt_projects", "/api/idt/projects"),
            ("annual_report", "/api/reports/annual"),
            ("contributors", "/api/contributors"),
            ("dossier", f"/api/contributors/{SEEDED_USERS['saosc_lead']['usn']}"),
            ("governance", "/api/governance/dashboard"),
            ("no_dues", "/api/reports/no-dues"),
        ]
        all_violations: list[str] = []
        for label, path in endpoints:
            resp = hod.get(path)
            self.assertEqual(resp.status, 200, f"GET {path} failed")
            all_violations.extend(scan_api_payload(resp.data, label))
        self.assertEqual(all_violations, [], f"API compliance violations: {all_violations}")

    @milestone_target("M1")
    def test_b15_reject_monetary_fields_and_currency_symbols_on_r3_endpoints(self) -> None:
        sess = self.target.session()
        # Challenge creation rejects prize_inr, fee, ₹, INR
        for bad_extra in (
            {"prize_inr": 2500},
            {"fee": 100},
            {"problem_brief": "Win ₹5000 cash prize for best UAV simulation."},
            {"problem_brief": "Stipend INR 5000 per month on selection."},
        ):
            payload = {
                "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                "club_slug": "saosc",
                "skill_track": "Avionics",
                "title": "Monetary Rejection Test",
                "problem_brief": "Valid problem brief without money.",
                "evaluation_criteria": "Accuracy",
                "deliverable_format": "PDF",
                "deadline": "2027-09-01",
            }
            payload.update(bad_extra)
            resp = sess.post("/api/alumni/challenges", payload)
            self.assertEqual(resp.status, 400, f"Expected 400 for {bad_extra}, got {resp.status}: {resp.data}")

        # Playbook creation rejects monetary fee / currency
        bad_pb = sess.post(
            "/api/alumni/playbooks",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_nikhil"]["alumni_reg_no"],
                "club_slug": "lakshya",
                "category": "Propulsion & Static Fire",
                "title": "Paid Guide",
                "summary": "Available for ₹250 INR.",
                "key_takeaways": "Step 1",
                "fee": 250,
            },
        )
        self.assertEqual(bad_pb.status, 400)

    @milestone_target("M1")
    def test_b16_hod_name_scoping_no_hod_in_r3_or_pulse_payloads(self) -> None:
        guest = self.target.session()
        hub = guest.get("/api/hub/overview")
        portal = guest.get("/api/alumni/portal")
        chl = guest.get("/api/alumni/challenges")
        plb = guest.get("/api/alumni/playbooks")

        violations: list[str] = []
        violations.extend(scan_api_payload(hub.data.get("pulse"), "hub.pulse", forbid_hod_in_subtree=True))
        violations.extend(scan_api_payload(portal.data.get("action_triage"), "portal.action_triage", forbid_hod_in_subtree=True))
        violations.extend(scan_api_payload(chl.data, "alumni.challenges", forbid_hod_in_subtree=True))
        violations.extend(scan_api_payload(plb.data, "alumni.playbooks", forbid_hod_in_subtree=True))
        self.assertEqual(violations, [], f"Non-formal HoD mentions in R3/Pulse payloads: {violations}")

    @milestone_target("M2")
    def test_b17_static_frontend_no_non_formal_hod_promotional_phrases(self) -> None:
        violations = scan_static_non_formal_hod_mentions()
        self.assertEqual(violations, [], f"Promotional/non-formal HoD phrases in JS: {violations}")

    def test_b18_receipt_endpoints_zero_money_and_formal_hod_policy(self) -> None:
        hod = self._actor("hod")
        portal = hod.get("/api/alumni/portal")
        receipt_ids = []
        for req in portal.data["component_requests"]:
            for c in req.get("contributions", []):
                receipt_ids.append(c["id"])
        self.assertGreaterEqual(len(receipt_ids), 1)
        violations: list[str] = []
        for cid in receipt_ids[:6]:
            rec = hod.get(f"/api/alumni/component-contributions/{cid}/receipt")
            self.assertEqual(rec.status, 200)
            violations.extend(scan_api_payload(rec.data, f"receipt[{cid}]"))
            self.assertIn("Dr. Praveen Shenoy", rec.data["receipt"]["authorized_receiver"])
        self.assertEqual(violations, [], f"Receipt compliance violations: {violations}")
        # Also confirm static frontend passes zero-money baseline scan
        self.assertEqual(scan_static_frontend_and_docs(include_readme=False), [])
