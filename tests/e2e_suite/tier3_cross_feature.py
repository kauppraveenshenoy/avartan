"""Tier 3: Pairwise cross-feature & cross-subdomain end-to-end integration journeys."""

from __future__ import annotations

import secrets
import sys
import unittest
from pathlib import Path

if not __package__:
    _root = str(Path(__file__).resolve().parent.parent.parent)
    if _root not in sys.path:
        sys.path.insert(0, _root)

from tests.e2e_suite.config import (
    DEFAULT_PASSWORD,
    SEEDED_ASSET_TAGS,
    SEEDED_USERS,
    make_sample_pdf_b64,
    milestone_target,
)
from tests.e2e_suite.harness import get_target, isolated_target


class Tier3CrossFeatureTests(unittest.TestCase):
    """Pairwise combinatorial journeys linking multiple modules and subdomains."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.target = get_target()

    def _actor(self, key: str, host: str | None = None):
        return self.target.actor(SEEDED_USERS[key]["email"], DEFAULT_PASSWORD, host=host)

    def _uid(self, prefix: str) -> str:
        return f"{prefix}-{secrets.token_hex(4).upper()}"

    def test_c1_application_approval_vault_unlock_borrow_return_no_dues(self) -> None:
        guest = self.target.session(host="avartan.in")
        usn = f"4SN25AE{secrets.token_hex(3).upper()}"
        email = f"{usn.lower()}@sitmng.ac.in"

        app = guest.post(
            "/api/applications",
            {
                "club_slug": "saosc",
                "applicant_name": f"Devika Cross {usn}",
                "usn": usn,
                "email": email,
                "semester": "4th Sem",
                "skills": "Pixhawk, GPS, Telemetry",
                "statement": "Joining SAOSC for autonomous navigation.",
            },
        )
        self.assertEqual(app.status, 201, app.data)

        saosc_lead = self._actor("saosc_lead", host="saosc.avartan.in")
        gov = saosc_lead.get("/api/governance/dashboard")
        app_id = next(a["id"] for a in gov.data["applications"] if a["usn"] == usn)
        self.assertEqual(saosc_lead.post(f"/api/applications/{app_id}/review", {"status": "approved"}).status, 200)

        student = self.target.actor(usn, DEFAULT_PASSWORD, host="saosc.avartan.in")
        vault = student.get("/api/clubs/saosc")
        self.assertFalse(vault.data["inventory"]["locked"])

        # Borrow member-restricted SAOSC-GPS-02
        br = student.post(
            "/api/inventory/borrow-requests",
            {
                "asset_tag": SEEDED_ASSET_TAGS["saosc_restricted"],
                "needed_from": "2027-06-01",
                "expected_return_date": "2027-06-10",
                "project_purpose": "GPS waypoint hold test",
            },
        )
        self.assertEqual(br.status, 201, br.data)

        rev = saosc_lead.post(
            f"/api/inventory/borrow-requests/{br.data['id']}/review",
            {"decision": "approve_and_issue", "review_note": "Issued to new SAOSC member"},
        )
        self.assertEqual(rev.status, 200, rev.data)
        tx_id = rev.data["transaction"]["id"]

        nd_pending = guest.get(f"/api/reports/no-dues?usn={usn}")
        self.assertEqual(nd_pending.data["records"][0]["clearance_status"], "PENDING RETURN")

        self.assertEqual(
            saosc_lead.post("/api/inventory/return", {"transaction_id": tx_id, "return_condition": "Good"}).status,
            200,
        )
        nd_cleared = guest.get(f"/api/reports/no-dues?usn={usn}")
        self.assertEqual(nd_cleared.data["records"][0]["clearance_status"], "CLEARED")

    def test_c2_voluntary_anonymous_gift_hod_assigns_lakshya_and_donor_masking(self) -> None:
        alum = self._actor("alumnus_deepak", host="alumni.avartan.in")
        hod = self._actor("hod", host="avartan.in")
        lak_member = self._actor("lakshya_member", host="lakshya.avartan.in")
        lak_lead = self._actor("lakshya_lead", host="lakshya.avartan.in")

        vol = alum.post(
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                "component_name": f"High-Temp Load Cell {self._uid('ANON')}",
                "category": "Propulsion & Test Instrumentation",
                "specifications": "500 kgf S-beam load cell + HX711",
                "quantity_pledged": 2,
                "is_anonymous": True,
                "in_kind_confirmed": True,
                "bill_filename": "loadcell_bill.pdf",
                "bill_content_base64": make_sample_pdf_b64("Load Cell Bill"),
            },
        )
        self.assertEqual(vol.status, 201, vol.data)
        cid = vol.data["id"]

        tag = self._uid("LAK-ALM-X")
        rcv = hod.post(
            f"/api/alumni/component-contributions/{cid}/receive",
            {
                "hod_password": DEFAULT_PASSWORD,
                "target_club_slug": "lakshya",
                "asset_tag": tag,
                "bin_location": "Lab 202 Static Test Stand",
                "badge_title": "Equipment Benefactor",
                "hod_personal_note": "Assigned to Lakshya Propulsion Stand.",
            },
        )
        self.assertEqual(rcv.status, 200, rcv.data)

        # Student sees masked donor; HOD sees real donor
        stu_item = lak_member.get(f"/api/inventory/by-tag/{tag}")
        self.assertEqual(stu_item.status, 200)
        self.assertIn("Anonymous", stu_item.data["item"]["donor_name"])
        self.assertNotIn("Deepak", stu_item.data["item"]["donor_name"])

        hod_item = hod.get(f"/api/inventory/by-tag/{tag}")
        self.assertIn("Deepak", hod_item.data["item"]["donor_name"])

        # Issue and return inducted serial
        iss = lak_lead.post(
            "/api/inventory/issue",
            {
                "asset_tag": tag,
                "participant_identifier": SEEDED_USERS["lakshya_member"]["usn"],
                "due_date": "2027-07-10",
                "purpose": "Static stand calibration",
            },
        )
        self.assertEqual(iss.status, 201)
        self.assertEqual(
            lak_lead.post(
                "/api/inventory/return",
                {"transaction_id": iss.data["transaction"]["id"], "return_condition": "Good"},
            ).status,
            200,
        )

    def test_c3_idt_publish_unlocks_strict_job_application_and_alumni_dossier(self) -> None:
        student = self._actor("saosc_member", host="avartan.in")
        hod = self._actor("hod", host="avartan.in")
        alum = self._actor("alumnus_sanjana", host="alumni.avartan.in")

        dcode = self._uid("SIDE-2027-C3")
        idt = student.post(
            "/api/idt/projects",
            {
                "discovery_code": dcode,
                "title": f"Precision Landing Beacon {self._uid('IDT3')}",
                "problem_statement": "Coastal fog reduces optical marker visibility during autonomous recovery.",
                "field_site": "Valachil Flight Strip",
                "side_stage": "Step 2 · Working Prototype",
                "linked_club": "saosc",
                "stakeholders_interviewed": 6,
            },
        )
        self.assertEqual(idt.status, 201)
        idt_id = idt.data["id"]

        self.assertEqual(
            hod.post(f"/api/idt/projects/{idt_id}/approval", {"approval_status": "published"}).status,
            200,
        )

        job = alum.post(
            "/api/alumni/jobs",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                "title": f"Autonomous Recovery Intern {self._uid('J3')}",
                "role_type": "Internship",
                "location_mode": "Bengaluru",
                "target_club": "saosc",
                "skills_required": "Computer Vision, ArduPilot",
                "deadline": "2027-08-15",
                "description": "Strict IDT + Resume required.",
                "require_resume": True,
                "require_linkedin": False,
                "require_idt": True,
                "club_membership_required": True,
            },
        )
        self.assertEqual(job.status, 201)
        jid = job.data["id"]

        app = student.post(
            f"/api/alumni/jobs/{jid}/interest",
            {
                "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                "resume_filename": "shreya_c3_resume.pdf",
                "resume_content_base64": make_sample_pdf_b64("Shreya C3 Resume"),
                "idt_project_ids": [idt_id],
                "note": "Linked IDT beacon prototype.",
            },
        )
        self.assertEqual(app.status, 201, app.data)

        portal = alum.get("/api/alumni/portal")
        posted_job = next(j for j in portal.data["jobs"] if j["id"] == jid)
        applicant = posted_job["applicants"][0]
        self.assertEqual(applicant["usn"], SEEDED_USERS["saosc_member"]["usn"])
        self.assertTrue(any(p["discovery_code"] == dcode for p in applicant["idt_projects"]))
        self.assertEqual(alum.get(applicant["resume_file_url"]).status, 200)

    def test_c4_multi_pillar_honour_roll_tier_progression(self) -> None:
        tag = self._uid("C4").lower()
        email = f"{tag}@aerotech.in"
        alum = self.target.session(host="alumni.avartan.in")
        reg = alum.post(
            "/api/auth/register-alumni",
            {
                "full_name": f"Raghavendra Bhat {tag}",
                "email": email,
                "password": DEFAULT_PASSWORD,
                "batch_year": 2016,
                "company_or_title": "Flight Test Lead, AeroDynamics",
                "former_club": "saosc",
                "non_monetary_pledge": True,
            },
        )
        self.assertEqual(reg.status, 201)
        reg_no = reg.data["alumni_reg_no"]
        hod = self._actor("hod")

        # Pillar 1: Approved Workshop
        ws = alum.post(
            "/api/alumni/contributions",
            {
                "alumni_identifier": reg_no,
                "club_slug": "saosc",
                "contribution_type": "Tech Talk / Guest Lecture",
                "title": f"Flight Flutter Testing {self._uid('WS4')}",
                "abstract": "Modal excitation and flutter envelope expansion.",
                "delivery_mode": "Live Online",
                "proposed_date": "2027-05-20",
                "non_monetary_confirmed": True,
            },
        )
        hod.post(f"/api/alumni/contributions/{ws.data['id']}/review", {"status": "approved"})

        # Pillar 2: Hardware Contribution Received by HOD
        vol = alum.post(
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": reg_no,
                "component_name": f"Pitot Rake {self._uid('PR4')}",
                "category": "Sensor",
                "specifications": "5-port boundary layer rake",
                "quantity_pledged": 1,
                "in_kind_confirmed": True,
                "bill_filename": "rake_bill.pdf",
                "bill_content_base64": make_sample_pdf_b64("Rake Bill"),
            },
        )
        hod.post(
            f"/api/alumni/component-contributions/{vol.data['id']}/receive",
            {
                "hod_password": DEFAULT_PASSWORD,
                "target_club_slug": "saosc",
                "asset_tag": self._uid("SAOSC-ALM-C4"),
            },
        )

        # Pillar 3: Active R&D Collaboration
        rd = alum.post(
            "/api/alumni/rd",
            {
                "alumni_identifier": reg_no,
                "collab_type": "Joint R&D Prototype",
                "target_lab": "saosc",
                "title": f"Boundary Layer Rake R&D {self._uid('RD4')}",
                "technical_scope": "Wind tunnel validation.",
                "expected_outcome": "Benchmarked polar.",
            },
        )
        hod.post(f"/api/alumni/rd/{rd.data['id']}/review", {"status": "active_collab"})

        # Pillar 4: Published Q&A Answer
        alum.post(
            "/api/alumni/qa/questions/1/answers",
            {
                "alumni_identifier": reg_no,
                "answer_body": "Focus on wind-tunnel instrumentation calibration and clean GitHub flight logs.",
            },
        )

        portal = alum.get("/api/alumni/portal")
        hr_row = next(h for h in portal.data["honour_roll"] if h["email"] == email)
        self.assertIn(hr_row["tier"], ("Orbital Patron", "Kármán Laureate"))

        directory = alum.get(f"/api/alumni/directory?q={tag}")
        self.assertGreater(directory.data["alumni"][0]["impact_score"], 0)

    @milestone_target("M1")
    def test_c5_design_challenge_endorsement_updates_portfolio_honour_roll_and_pulse(self) -> None:
        guest = self.target.session()
        before_hub = guest.get("/api/hub/overview").data["pulse"]["open_challenges"]
        before_triage = guest.get("/api/alumni/portal").data["action_triage"]["open_challenges"]

        alum = self._actor("alumnus_varun", host="alumni.avartan.in")
        ch = alum.post(
            "/api/alumni/challenges",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_varun"]["alumni_reg_no"],
                "club_slug": "parallax",
                "skill_track": "XR & Simulation",
                "title": f"Real-Time Vortex Shader {self._uid('CHL5')}",
                "problem_brief": "Render airfoil streamline particles at 90 FPS in WebGL2.",
                "evaluation_criteria": "Smooth 90 FPS on Quest 3 browser.",
                "deliverable_format": "GLSL shader + HTML demo",
                "deadline": "2027-09-30",
            },
        )
        self.assertEqual(ch.status, 201)
        ch_id = ch.data["challenge"]["id"]
        ch_code = ch.data["challenge"]["challenge_code"]

        after_hub = guest.get("/api/hub/overview").data["pulse"]["open_challenges"]
        after_triage = guest.get("/api/alumni/portal").data["action_triage"]["open_challenges"]
        self.assertEqual(after_hub, before_hub + 1)
        self.assertEqual(after_triage, before_triage + 1)

        student = self._actor("parallax_lead")
        sub = student.post(
            f"/api/alumni/challenges/{ch_id}/submit",
            {
                "participant_identifier": SEEDED_USERS["parallax_lead"]["usn"],
                "solution_summary": "Instanced GPU ping-pong advection shader holding 90 FPS.",
                "artifact_url": "https://github.com/sit-parallax/vortex-shader",
            },
        )
        self.assertEqual(sub.status, 201)

        rev = alum.post(
            f"/api/alumni/challenges/submissions/{sub.data['submission']['id']}/review",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_varun"]["alumni_reg_no"],
                "endorsement_status": "endorsed_standout",
                "alumni_feedback": "Clean instanced GPU advection pipeline.",
            },
        )
        self.assertEqual(rev.status, 200)
        self.assertTrue(rev.data["portfolio_recorded"])

        dossier = guest.get(f"/api/contributors/{SEEDED_USERS['parallax_lead']['usn']}")
        self.assertTrue(
            any(
                c["category"] == "Research & Testing" and ch_code in c["title"]
                for c in dossier.data["dossier"]["contributions"]
            )
        )

    def test_c6_batch_handover_revokes_custodian_and_enables_alumni_qa_login(self) -> None:
        with isolated_target() as iso:
            hod = iso.actor(SEEDED_USERS["hod"]["email"], DEFAULT_PASSWORD)
            grad = iso.actor(SEEDED_USERS["grad_custodian"]["email"], DEFAULT_PASSWORD)

            # Before handover: Nikhil Hegde can access SAOSC vault
            self.assertFalse(grad.get("/api/clubs/saosc").data["inventory"]["locked"])

            hand = hod.post("/api/governance/batch-handover", {"batch_year": 2026, "force": True})
            self.assertEqual(hand.status, 200, hand.data)

            # Custodian access revoked -> blocked 403 from issuing SAOSC gear
            iss = grad.post(
                "/api/inventory/issue",
                {
                    "asset_tag": SEEDED_ASSET_TAGS["saosc_open"],
                    "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                    "due_date": "2027-08-01",
                    "purpose": "Post-graduation attempt",
                },
            )
            self.assertEqual(iss.status, 403)

            # Log in using newly issued AVT-ALM-2026-* code
            boot = grad.get("/api/bootstrap")
            new_code = boot.data["user"]["alumni_reg_no"]
            self.assertTrue(new_code.startswith("AVT-ALM-2026-"))

            alum_sess = iso.actor(new_code, DEFAULT_PASSWORD, host="alumni.avartan.in")
            ans = alum_sess.post(
                "/api/alumni/qa/questions/1/answers",
                {
                    "alumni_identifier": new_code,
                    "answer_body": "Maintain clean telemetry calibration logs during final-year club handovers.",
                },
            )
            self.assertEqual(ans.status, 201, ans.data)
            self.assertEqual(ans.data["alumni_reg_no"], new_code)

    @milestone_target("M1")
    def test_c7_cross_subdomain_session_and_playbook_helpful_sync(self) -> None:
        student = self.target.actor(SEEDED_USERS["student_nonmember"]["usn"], DEFAULT_PASSWORD, host="avartan.in")
        for host, expected in (
            ("saosc.avartan.in", "saosc"),
            ("lakshya.avartan.in", "lakshya"),
            ("parallax.avartan.in", "parallax"),
            ("alumni.avartan.in", "alumni"),
        ):
            boot = student.get("/api/bootstrap", host=host)
            self.assertEqual(boot.status, 200)
            self.assertEqual(boot.data["host_context"], expected)
            self.assertEqual(boot.data["user"]["usn"], SEEDED_USERS["student_nonmember"]["usn"])

        # Mark a playbook helpful on alumni.avartan.in and verify count persisted in portal
        pbs = student.get("/api/alumni/playbooks", host="alumni.avartan.in").data["playbooks"]
        pb = pbs[0]
        before_cnt = pb["helpful_count"]
        hlp = student.post(
            f"/api/alumni/playbooks/{pb['id']}/helpful",
            {"participant_identifier": SEEDED_USERS["student_nonmember"]["usn"]},
            host="alumni.avartan.in",
        )
        self.assertEqual(hlp.status, 200)
        self.assertEqual(hlp.data["playbook"]["helpful_count"], before_cnt + 1)
