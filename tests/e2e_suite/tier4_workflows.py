"""Tier 4: Real-world multi-persona E2E workflows & Headless Chrome 159 multi-viewport verification."""

from __future__ import annotations

import secrets
import sys
import unittest
from pathlib import Path

if not __package__:
    _root = str(Path(__file__).resolve().parent.parent.parent)
    if _root not in sys.path:
        sys.path.insert(0, _root)

from tests.e2e_suite.cdp_chrome import CDPBrowser
from tests.e2e_suite.compliance import scan_dom_snapshot
from tests.e2e_suite.config import (
    DEFAULT_PASSWORD,
    SEEDED_ASSET_TAGS,
    SEEDED_USERS,
    SUBDOMAIN_CONTEXTS,
    get_target_milestone,
    make_sample_pdf_b64,
    milestone_target,
    requires_browser,
)
from tests.e2e_suite.harness import get_target, isolated_target


class Tier4WorkflowTests(unittest.TestCase):
    """End-to-end persona journeys and Headless Chrome 159 desktop/mobile verification."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.target = get_target()

    def _actor(self, key: str, host: str | None = None):
        return self.target.actor(SEEDED_USERS[key]["email"], DEFAULT_PASSWORD, host=host)

    def _uid(self, prefix: str) -> str:
        return f"{prefix}-{secrets.token_hex(4).upper()}"

    # ------------------------------------------------------------------
    # Persona Workflows (HTTP / API E2E)
    # ------------------------------------------------------------------

    def test_w1_freshman_to_lead_student_journey(self) -> None:
        # 1. Guest browses Hub & IDT showcase, then applies to SAOSC
        guest = self.target.session(host="avartan.in")
        hub = guest.get("/api/hub/overview")
        self.assertEqual(hub.status, 200)
        self.assertEqual(hub.data["idt_portal_url"], "https://sitmng.ac.in/idt/")

        usn = f"4SN25AE{secrets.token_hex(3).upper()}"
        email = f"{usn.lower()}@sitmng.ac.in"
        app = guest.post(
            "/api/applications",
            {
                "club_slug": "saosc",
                "applicant_name": f"Ankith Rao {usn}",
                "usn": usn,
                "email": email,
                "semester": "3rd Sem",
                "skills": "CAD, ArduPilot, Telemetry",
                "statement": "Building autonomous coastal surveillance UAV.",
            },
        )
        self.assertEqual(app.status, 201)

        # 2. SAOSC Lead approves application -> student logs in
        saosc_lead = self._actor("saosc_lead", host="saosc.avartan.in")
        gov = saosc_lead.get("/api/governance/dashboard")
        app_id = next(a["id"] for a in gov.data["applications"] if a["usn"] == usn)
        self.assertEqual(saosc_lead.post(f"/api/applications/{app_id}/review", {"status": "approved"}).status, 200)

        student = self.target.actor(usn, DEFAULT_PASSWORD, host="avartan.in")
        hod = self._actor("hod", host="avartan.in")

        # 3. Student submits IDT discovery -> HOD publishes
        dcode = self._uid("SIDE-2027-W1")
        idt = student.post(
            "/api/idt/projects",
            {
                "discovery_code": dcode,
                "title": f"Coastal Salt-Fog Sensor Shield {self._uid('IDT')}",
                "problem_statement": "Protect pitot sensors from coastal salt aerosol corrosion.",
                "field_site": "Valachil Flight Field",
                "side_stage": "Step 2 · Working Prototype",
                "linked_club": "saosc",
                "stakeholders_interviewed": 7,
            },
        )
        self.assertEqual(idt.status, 201)
        idt_id = idt.data["id"]
        self.assertEqual(hod.post(f"/api/idt/projects/{idt_id}/approval", {"approval_status": "published"}).status, 200)

        # 4. Student browses Lab Gear, borrows sensor, SAOSC Lead approves & issues, then returns
        cat = student.get("/api/inventory/borrow-catalog?club=saosc")
        self.assertEqual(cat.status, 200)
        br = student.post(
            "/api/inventory/borrow-requests",
            {
                "asset_tag": SEEDED_ASSET_TAGS["saosc_open"],
                "needed_from": "2027-07-01",
                "expected_return_date": "2027-07-10",
                "project_purpose": "Salt-fog airspeed validation",
            },
        )
        self.assertEqual(br.status, 201, br.data)
        iss = saosc_lead.post(
            f"/api/inventory/borrow-requests/{br.data['id']}/review",
            {"decision": "approve_and_issue"},
        )
        self.assertEqual(iss.status, 200, iss.data)
        self.assertEqual(
            saosc_lead.post(
                "/api/inventory/return",
                {"transaction_id": iss.data["transaction"]["id"], "return_condition": "Good"},
            ).status,
            200,
        )

        # 5. Student asks Q&A -> HOD publishes; requests 1-to-1 mentorship
        qa = student.post(
            "/api/alumni/qa/questions",
            {
                "participant_identifier": usn,
                "category": "Core Aero Careers",
                "title": f"Validating pitot readings in coastal gusts {self._uid('QA')}",
                "body": "What dynamic pressure calibration curve works best for small UAV pitot probes?",
            },
            host="alumni.avartan.in",
        )
        self.assertEqual(qa.status, 201)
        self.assertEqual(
            hod.post(f"/api/alumni/qa/questions/{qa.data['id']}/moderate", {"moderation_status": "published"}).status,
            200,
        )

        sanj_id = next(
            a["id"]
            for a in student.get("/api/alumni/directory", host="alumni.avartan.in").data["alumni"]
            if a["email"] == SEEDED_USERS["alumnus_sanjana"]["email"]
        )
        self.assertEqual(
            student.post(
                "/api/alumni/mentorship-requests",
                {
                    "alumni_user_id": sanj_id,
                    "participant_identifier": usn,
                    "topic_category": "Project / Lab Review",
                    "question_summary": "Could you review our pitot dynamic pressure calibration log?",
                },
                host="alumni.avartan.in",
            ).status,
            201,
        )

        # 6. Student applies to alumni internship with PDF resume + IDT, then checks Dossier & No-Dues
        alum = self._actor("alumnus_sanjana", host="alumni.avartan.in")
        job = alum.post(
            "/api/alumni/jobs",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_sanjana"]["alumni_reg_no"],
                "title": f"Flight Test Intern {self._uid('W1J')}",
                "role_type": "Internship",
                "location_mode": "Bengaluru",
                "target_club": "saosc",
                "skills_required": "ArduPilot, Pitot Calibration",
                "deadline": "2027-09-01",
                "description": "Internship for active SAOSC members.",
                "require_resume": True,
                "require_idt": True,
                "club_membership_required": True,
            },
        )
        app_job = student.post(
            f"/api/alumni/jobs/{job.data['id']}/interest",
            {
                "participant_identifier": usn,
                "resume_filename": "ankith_resume.pdf",
                "resume_content_base64": make_sample_pdf_b64("Ankith Resume"),
                "idt_project_ids": [idt_id],
            },
            host="alumni.avartan.in",
        )
        self.assertEqual(app_job.status, 201, app_job.data)

        dossier = student.get(f"/api/contributors/{usn}")
        self.assertEqual(dossier.status, 200)
        self.assertTrue(any(p["discovery_code"] == dcode for p in dossier.data["dossier"]["idt_projects"]))

        nd = student.get(f"/api/reports/no-dues?usn={usn}")
        self.assertEqual(nd.data["records"][0]["clearance_status"], "CLEARED")

    def test_w2_returning_alumnus_multi_pillar_journey(self) -> None:
        # 1. Register once -> get AVT-ALM-* -> zero-retype lookup
        tag = self._uid("W2").lower()
        email = f"{tag}@aerospace.in"
        alum = self.target.session(host="alumni.avartan.in")
        reg = alum.post(
            "/api/auth/register-alumni",
            {
                "full_name": f"Vikram Hegde {tag}",
                "email": email,
                "password": DEFAULT_PASSWORD,
                "batch_year": 2018,
                "company_or_title": "Propulsion Test Lead, AeroProp",
                "former_club": "lakshya",
                "non_monetary_pledge": True,
            },
        )
        self.assertEqual(reg.status, 201, reg.data)
        reg_no = reg.data["alumni_reg_no"]

        lookup = alum.get(f"/api/alumni/lookup?q={reg_no}")
        self.assertTrue(lookup.data["found"])

        # 2. Update Directory story & answer published Q&A
        self.assertEqual(
            alum.post(
                "/api/alumni/profile",
                {
                    "alumni_identifier": reg_no,
                    "alumni_journey": "From Lab 202 static fires to orbital propulsion test stands.",
                    "alumni_advice": "Document every thrust-curve anomaly.",
                },
            ).status,
            200,
        )
        self.assertEqual(
            alum.post(
                "/api/alumni/qa/questions/1/answers",
                {
                    "alumni_identifier": reg_no,
                    "answer_body": "Always pair test-stand runs with calibrated DAQ logs and clear GitHub writeups.",
                },
            ).status,
            201,
        )

        # 3. Post non-monetary internship
        self.assertEqual(
            alum.post(
                "/api/alumni/jobs",
                {
                    "alumni_identifier": reg_no,
                    "title": f"Propulsion DAQ Intern {self._uid('J')}",
                    "role_type": "Internship",
                    "location_mode": "Hyderabad",
                    "skills_required": "Python, Load Cell DAQ",
                    "deadline": "2027-10-01",
                    "description": "Mentored non-monetary referral.",
                },
            ).status,
            201,
        )

        # 4. Submit Single-Source Joint Hardware Shipment + bill -> track stepper -> HOD receives -> AVT-HON-*
        vol = alum.post(
            "/api/alumni/voluntary-shipments",
            {
                "alumni_identifier": reg_no,
                "component_name": f"Thermocouple Amplifier {self._uid('TC')}",
                "category": "Propulsion & Test Instrumentation",
                "specifications": "MAX31855 K-type SPI array",
                "quantity_pledged": 4,
                "in_kind_confirmed": True,
                "co_contributors": [{"identifier": SEEDED_USERS["alumnus_nikhil"]["alumni_reg_no"]}],
                "bill_filename": "tc_bill.pdf",
                "bill_content_base64": make_sample_pdf_b64("TC Amp Bill"),
            },
        )
        self.assertEqual(vol.status, 201, vol.data)
        cid = vol.data["id"]
        self.assertTrue(vol.data["pledge_receipt_no"].startswith("AVT-SHP-"))

        for st in ("procured", "in_transit", "arrived_sit"):
            self.assertEqual(
                alum.post(f"/api/alumni/component-contributions/{cid}/stage", {"shipment_stage": st}).status,
                200,
            )

        hod = self._actor("hod")
        rcv = hod.post(
            f"/api/alumni/component-contributions/{cid}/receive",
            {
                "hod_password": DEFAULT_PASSWORD,
                "target_club_slug": "lakshya",
                "asset_tag": self._uid("LAK-ALM-W2"),
                "badge_title": "Joint Collaboration Patron",
                "hod_personal_note": "Received for Lab 202 thermal instrumentation.",
            },
        )
        self.assertEqual(rcv.status, 200, rcv.data)
        self.assertTrue(rcv.data["badge_code"].startswith("AVT-HON-"))

    @milestone_target("M1")
    def test_w2b_returning_alumnus_r3_playbook_and_challenge_journey(self) -> None:
        alum = self._actor("alumnus_deepak", host="alumni.avartan.in")
        student = self._actor("saosc_member", host="avartan.in")

        pb = alum.post(
            "/api/alumni/playbooks",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                "club_slug": "saosc",
                "category": "Flight Test & Avionics",
                "title": f"Pre-Flight Trim & CG Verification {self._uid('W2P')}",
                "summary": "Field checklist for CG balance and control surface throw verification.",
                "key_takeaways": "Verify CG at 28% MAC|Confirm fail-safe RTL trigger|Log pre-arm IMU offsets",
            },
        )
        self.assertEqual(pb.status, 201)
        self.assertEqual(
            student.post(
                f"/api/alumni/playbooks/{pb.data['playbook']['id']}/helpful",
                {"participant_identifier": SEEDED_USERS["saosc_member"]["usn"]},
            ).status,
            200,
        )

        ch = alum.post(
            "/api/alumni/challenges",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                "club_slug": "saosc",
                "skill_track": "Aerodynamics",
                "title": f"Winglet Induced Drag Reduction {self._uid('W2C')}",
                "problem_brief": "Compare wingtip fence vs canted winglet L/D using XFLR5.",
                "evaluation_criteria": "Cruise L/D improvement > 6%.",
                "deliverable_format": "XFLR5 project + PDF polar",
                "deadline": "2027-10-15",
            },
        )
        self.assertEqual(ch.status, 201)
        sub = student.post(
            f"/api/alumni/challenges/{ch.data['challenge']['id']}/submit",
            {
                "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                "solution_summary": "XFLR5 VLM2 sweep shows 8.4% L/D gain with 45-deg canted winglet.",
                "artifact_url": "https://github.com/sit-saosc/winglet-xflr5",
            },
        )
        self.assertEqual(sub.status, 201)
        rev = alum.post(
            f"/api/alumni/challenges/submissions/{sub.data['submission']['id']}/review",
            {
                "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                "endorsement_status": "endorsed_standout",
                "alumni_feedback": "Well-converged VLM2 mesh and drag polar breakdown.",
            },
        )
        self.assertEqual(rev.status, 200)
        self.assertTrue(rev.data["portfolio_recorded"])

    def test_w3_hod_governance_physical_receiving_and_audit_journey(self) -> None:
        with isolated_target() as iso:
            hod = iso.actor(SEEDED_USERS["hod"]["email"], DEFAULT_PASSWORD)
            saosc_member = iso.actor(SEEDED_USERS["saosc_member"]["email"], DEFAULT_PASSWORD)
            lak_member = iso.actor(SEEDED_USERS["lakshya_member"]["email"], DEFAULT_PASSWORD)
            alum = iso.actor(SEEDED_USERS["alumnus_deepak"]["email"], DEFAULT_PASSWORD)

            # Seed fresh pending items to moderate/approve
            idt = saosc_member.post(
                "/api/idt/projects",
                {
                    "discovery_code": self._uid("SIDE-HOD"),
                    "title": "HOD Audit IDT Entry",
                    "problem_statement": "Validate coastal drone landing pad visibility.",
                    "field_site": "Valachil",
                    "side_stage": "Step 1 · Problem Discovery",
                },
            )
            qa = saosc_member.post(
                "/api/alumni/qa/questions",
                {
                    "participant_identifier": SEEDED_USERS["saosc_member"]["usn"],
                    "category": "Core Aero Careers",
                    "title": "HOD Audit Q&A Question",
                    "body": "Which flight simulation tools should 2nd-year students master first?",
                },
            )
            ws = alum.post(
                "/api/alumni/contributions",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                    "club_slug": "saosc",
                    "contribution_type": "Hands-On Workshop",
                    "title": "HOD Audit Workshop",
                    "abstract": "Flight safety & preflight workshop.",
                    "delivery_mode": "On-Campus at SIT",
                    "proposed_date": "2027-05-05",
                    "non_monetary_confirmed": True,
                },
            )
            comp = saosc_member.post(
                "/api/alumni/component-requests",
                {
                    "club_slug": "saosc",
                    "project_name": "HOD Audit Comp",
                    "component_name": "GPS Mast",
                    "category": "Telemetry & RF",
                    "specifications": "Folding carbon GPS mast",
                    "quantity_needed": 2,
                },
            )
            rd = alum.post(
                "/api/alumni/rd",
                {
                    "alumni_identifier": SEEDED_USERS["alumnus_deepak"]["alumni_reg_no"],
                    "collab_type": "Lab & Testing Partnership",
                    "target_lab": "lakshya",
                    "title": "HOD Audit R&D",
                    "technical_scope": "Nozzle cooling validation",
                    "expected_outcome": "Joint test report",
                },
            )
            saf = lak_member.post(
                "/api/lakshya/safety",
                {
                    "mission_code": "LAK-SR2",
                    "activity_title": "HOD Audit Static Fire",
                    "propellant_class": "KNSB",
                    "checklist_summary": "All blast shields verified.",
                },
            )

            gov = hod.get("/api/governance/dashboard")
            self.assertEqual(gov.status, 200)

            self.assertEqual(hod.post(f"/api/idt/projects/{idt.data['id']}/approval", {"approval_status": "published"}).status, 200)
            self.assertEqual(hod.post(f"/api/alumni/qa/questions/{qa.data['id']}/moderate", {"moderation_status": "published"}).status, 200)
            self.assertEqual(hod.post(f"/api/alumni/contributions/{ws.data['id']}/review", {"status": "approved"}).status, 200)
            self.assertEqual(hod.post(f"/api/alumni/component-requests/{comp.data['id']}/approval", {"approval_status": "published"}).status, 200)
            self.assertEqual(hod.post(f"/api/alumni/rd/{rd.data['id']}/review", {"status": "active_collab"}).status, 200)
            self.assertEqual(hod.post(f"/api/lakshya/safety/{saf.data['id']}/review", {"status": "approved"}).status, 200)

            # Authenticate pending seeded shipment AVT-SHP-* / pending_component_shipments
            pending_ship = gov.data["pending_component_shipments"][0]
            self.assertEqual(
                hod.post(
                    f"/api/alumni/component-contributions/{pending_ship['id']}/receive",
                    {"hod_password": DEFAULT_PASSWORD, "target_club_slug": "saosc"},
                ).status,
                200,
            )

            # Feature a Q&A answer & confer honour
            self.assertEqual(hod.post("/api/alumni/qa/answers/1/feature", {"is_featured_by_hod": True}).status, 200)
            self.assertEqual(
                hod.post(
                    "/api/alumni/honors",
                    {
                        "alumni_email": SEEDED_USERS["alumnus_meera"]["email"],
                        "alumni_name": SEEDED_USERS["alumnus_meera"]["name"],
                        "distinction_title": "Kármán Laureate",
                        "citation_note": "Distinguished European aerospace mentorship.",
                    },
                ).status,
                201,
            )

            # Execute Batch 2026 Handover & export No-Dues CSV + Annual Report
            self.assertEqual(hod.post("/api/governance/batch-handover", {"batch_year": 2026, "force": True}).status, 200)
            csv_rep = hod.get("/api/reports/no-dues?format=csv")
            self.assertEqual(csv_rep.status, 200)
            self.assertIn("Lab Clearance Status", csv_rep.text)
            annual = hod.get("/api/reports/annual")
            self.assertEqual(annual.status, 200)
            self.assertEqual(annual.data["hod"], "Dr. Praveen Shenoy")

    # ------------------------------------------------------------------
    # Headless Chrome 159 Multi-Viewport SPA, PWA, Interactive & Aesthetic Audits
    # ------------------------------------------------------------------

    def _assert_no_horizontal_overflow(self, browser: CDPBrowser, expected_width: int, label: str) -> None:
        dims = browser.evaluate(
            """(() => ({
                scrollWidth: document.documentElement.scrollWidth,
                clientWidth: document.documentElement.clientWidth
            }))()"""
        )
        self.assertEqual(
            dims["clientWidth"],
            expected_width,
            f"Unexpected clientWidth on {label}: {dims['clientWidth']} != {expected_width}",
        )
        self.assertLessEqual(
            dims["scrollWidth"],
            dims["clientWidth"],
            f"Horizontal overflow on {label}: scrollWidth={dims['scrollWidth']} > clientWidth={dims['clientWidth']}",
        )
        self.assertLessEqual(
            dims["scrollWidth"],
            expected_width,
            f"Horizontal overflow on {label}: scrollWidth={dims['scrollWidth']} > expected_width={expected_width}",
        )

    @requires_browser
    def test_w4_chrome_multi_viewport_all_subdomains_and_pwa_baseline(self) -> None:
        viewports = [
            ("desktop", 1440, 900, False, 1.0),
            ("mobile", 375, 812, True, 2.0),
        ]
        with CDPBrowser() as browser:
            for _, path, expected_ctx in SUBDOMAIN_CONTEXTS:
                url = f"{self.target.base_url}{path}"
                for vp_name, w, h, mobile, scale in viewports:
                    browser.set_viewport(w, h, mobile=mobile, scale=scale)
                    browser.clear_errors()
                    browser.navigate_and_wait(url)
                    errs = browser.all_errors()
                    self.assertEqual(errs, [], f"Chrome errors on {path} ({vp_name}): {errs}")

                    metrics = browser.evaluate(
                        """(() => {
                            const doc = document.documentElement;
                            const body = document.body;
                            const manifest = document.querySelector('link[rel="manifest"]');
                            const tabs = Array.from(document.querySelectorAll('[data-tab]')).map(el => el.getAttribute('data-tab'));
                            const fields = Array.from(document.querySelectorAll('input, select, textarea')).map(el => ({
                                tag: el.tagName.toLowerCase(),
                                name: el.getAttribute('name') || '',
                                id: el.id || '',
                                placeholder: el.getAttribute('placeholder') || '',
                                label: el.closest('label') ? el.closest('label').innerText : ''
                            }));
                            return {
                                dataClub: doc.getAttribute('data-club'),
                                scrollWidth: doc.scrollWidth,
                                clientWidth: doc.clientWidth,
                                manifestHref: manifest ? manifest.getAttribute('href') : '',
                                hasAuthBtn: !!document.querySelector('#btn-open-auth'),
                                tabs: tabs,
                                text: body ? body.innerText : '',
                                fields: fields
                            };
                        })()"""
                    )
                    self.assertEqual(metrics["dataClub"], expected_ctx)
                    self.assertEqual(
                        metrics["clientWidth"],
                        w,
                        f"Unexpected clientWidth on {path} ({vp_name}): {metrics['clientWidth']} != {w}",
                    )
                    self.assertLessEqual(
                        metrics["scrollWidth"],
                        metrics["clientWidth"],
                        f"Horizontal overflow on {path} ({vp_name}): {metrics['scrollWidth']} > {metrics['clientWidth']}",
                    )
                    self.assertLessEqual(
                        metrics["scrollWidth"],
                        w,
                        f"Horizontal overflow on {path} ({vp_name}): {metrics['scrollWidth']} > {w}",
                    )
                    self.assertEqual(metrics["manifestHref"], "/manifest.webmanifest")
                    self.assertTrue(metrics["hasAuthBtn"], f"Missing #btn-open-auth on {path} ({vp_name})")
                    self.assertGreaterEqual(len(metrics["tabs"]), 5)

                    dom_violations, _ = scan_dom_snapshot(metrics, f"{path}@{vp_name}")
                    self.assertEqual(dom_violations, [], f"DOM compliance violation on {path} ({vp_name}): {dom_violations}")

            # Verify Service Worker registration at scope /
            sw_scopes = browser.evaluate(
                """(async () => {
                    if (!('serviceWorker' in navigator)) return ['unsupported'];
                    try {
                        await Promise.race([
                            navigator.serviceWorker.ready,
                            new Promise(r => setTimeout(r, 4000))
                        ]);
                        const regs = await navigator.serviceWorker.getRegistrations();
                        return regs.map(r => r.scope);
                    } catch (e) {
                        return ['error:' + e];
                    }
                })()"""
            )
            self.assertTrue(
                any(s.startswith(self.target.base_url) for s in sw_scopes),
                f"Service worker not registered at scope /: {sw_scopes}",
            )

    @requires_browser
    def test_w5_chrome_interactive_login_tabs_and_forms_smoke(self) -> None:
        with CDPBrowser() as browser:
            browser.set_viewport(1440, 900, mobile=False, scale=1.0)
            browser.clear_errors()
            browser.navigate_and_wait(f"{self.target.base_url}/")

            # 1. Interactive Sign In via modal #btn-open-auth -> #login-form
            self.assertTrue(browser.click("#btn-open-auth"))
            self.assertTrue(browser.wait_for_selector("#login-form"))
            self.assertTrue(browser.fill("#login-form input[name='identifier']", SEEDED_USERS["saosc_lead"]["usn"]))
            self.assertTrue(browser.fill("#login-form input[name='password']", DEFAULT_PASSWORD))
            self.assertTrue(browser.click("#login-form button[type='submit']"))
            self.assertTrue(browser.wait_for_selector("#btn-open-account", timeout=8.0))

            # 2. Switch across Hub tabs and check preserved hooks + zero overflow + zero errors
            for tab, expected_hook in (
                ("equipment", "[data-tab='equipment']"),
                ("idt", "#btn-submit-idt"),
                ("contributors", "[data-open-dossier]"),
                ("apply", "#club-application-form"),
            ):
                self.assertTrue(browser.click(f"[data-tab='{tab}']"), f"Failed clicking tab {tab}")
                self.assertTrue(browser.wait_for_selector(expected_hook, timeout=6.0), f"Missing {expected_hook} on tab {tab}")
                self._assert_no_horizontal_overflow(browser, 1440, f"hub tab {tab} (desktop)")

            # 3. Navigate to /alumni and check components tab hooks + live DOM zero-money
            browser.navigate_and_wait(f"{self.target.base_url}/alumni")
            self.assertTrue(browser.click("[data-tab='components']"))
            self.assertTrue(browser.wait_for_selector("#btn-open-voluntary-shipment"))
            self.assertTrue(browser.wait_for_selector("#btn-copy-shipping-addr"))

            # Also check /alumni at mobile 375x812 on directory + components
            browser.set_viewport(375, 812, mobile=True, scale=2.0)
            self._assert_no_horizontal_overflow(browser, 375, "/alumni components tab (mobile)")

            errs = browser.all_errors()
            self.assertEqual(errs, [], f"Chrome interactive errors: {errs}")

    @requires_browser
    @milestone_target("M2")
    def test_w6_chrome_m2_brand_pulse_triage_and_hod_dom_cap(self) -> None:
        def _snapshot_dom(b: CDPBrowser) -> dict:
            return b.evaluate(
                """(() => {
                    const body = document.body;
                    const fields = Array.from(document.querySelectorAll('input, select, textarea')).map(el => ({
                        tag: el.tagName.toLowerCase(),
                        name: el.getAttribute('name') || '',
                        id: el.id || '',
                        placeholder: el.getAttribute('placeholder') || '',
                        label: el.closest('label') ? el.closest('label').innerText : ''
                    }));
                    const pills = Array.from(document.querySelectorAll('.asset-tag-pill')).map(el => el.innerText.trim());
                    return {
                        text: body ? body.innerText : '',
                        fields: fields,
                        pills: pills
                    };
                })()"""
            )

        with CDPBrowser() as browser:
            browser.set_viewport(1440, 900, mobile=False, scale=1.0)
            for _, path, expected_ctx in SUBDOMAIN_CONTEXTS:
                browser.clear_errors()
                browser.navigate_and_wait(f"{self.target.base_url}{path}")
                res = browser.evaluate(
                    """(() => {
                        const lockup = document.querySelector('.brand-lockup');
                        const title = document.querySelector('.brand-title');
                        const sanskrit = document.querySelector('.brand-sanskrit');
                        const bodyText = document.body ? document.body.innerText : '';
                        const hodMatches = bodyText.match(/Praveen\\s+Shenoy/gi) || [];
                        return {
                            hasLockup: !!lockup,
                            titleText: title ? title.innerText : '',
                            sanskritText: sanskrit ? sanskrit.innerText : '',
                            sanskritVisible: sanskrit ? getComputedStyle(sanskrit).display !== 'none' : false,
                            hasPulseStrip: !!document.querySelector('.pulse-strip'),
                            hasTriageStrip: !!document.querySelector('.alumni-triage-strip'),
                            hodCount: hodMatches.length
                        };
                    })()"""
                )
                self.assertEqual(browser.all_errors(), [])
                self.assertTrue(res["hasLockup"], f"Missing .brand-lockup on {path}")
                self.assertIn("Avartan", res["titleText"], f"Missing 'Avartan' in .brand-title on {path}")
                self.assertIn("आवर्तन", res["sanskritText"], f"Missing 'आवर्तन' in .brand-sanskrit on {path}")
                self.assertTrue(res["sanskritVisible"], f".brand-sanskrit hidden on {path}")
                self.assertLessEqual(res["hodCount"], 2, f"HoD repetition {res['hodCount']} > 2 on {path}")
                if expected_ctx == "hub":
                    self.assertTrue(res["hasPulseStrip"], "Missing .pulse-strip on avartan.in")
                if expected_ctx == "alumni":
                    self.assertTrue(res["hasTriageStrip"], "Missing .alumni-triage-strip on alumni.avartan.in")

            # On /alumni, open Design Challenges & Aerospace Playbooks subview and audit cards + forms
            browser.clear_errors()
            self.assertTrue(browser.click("[data-alumni-subtab='challenges']"), "Failed clicking Challenges & Playbooks tab")
            self.assertTrue(browser.wait_for_selector("#btn-post-challenge", timeout=6.0))
            self.assertTrue(browser.wait_for_selector("#btn-publish-playbook", timeout=6.0))
            r3_snap = _snapshot_dom(browser)
            self.assertTrue(
                any(p.startswith("AVT-CHL-") for p in r3_snap["pills"]),
                f"Expected rendered AVT-CHL-* challenge cards on /alumni, got pills={r3_snap['pills']}",
            )
            self.assertTrue(
                any(p.startswith("AVT-PLB-") for p in r3_snap["pills"]),
                f"Expected rendered AVT-PLB-* playbook cards on /alumni, got pills={r3_snap['pills']}",
            )
            r3_violations, r3_hod_cnt = scan_dom_snapshot(r3_snap, "/alumni#challenges")
            self.assertEqual(r3_violations, [], f"DOM compliance violations on /alumni challenges & playbooks: {r3_violations}")
            self.assertLessEqual(r3_hod_cnt, 2, f"HoD repetition {r3_hod_cnt} > 2 on /alumni challenges & playbooks")

            # Open Design Challenge & Playbook modal forms and verify zero-money inputs + HoD cap
            self.assertTrue(browser.click("#btn-post-challenge"))
            self.assertTrue(browser.wait_for_selector("#post-challenge-form", timeout=6.0))
            chl_modal_snap = _snapshot_dom(browser)
            chl_violations, chl_hod_cnt = scan_dom_snapshot(chl_modal_snap, "/alumni#post-challenge-modal")
            self.assertEqual(chl_violations, [], f"Monetary/compliance violations in post-challenge modal: {chl_violations}")
            self.assertLessEqual(chl_hod_cnt, 2)
            self.assertTrue(browser.click("#modal-close-btn"))

            self.assertTrue(browser.click("#btn-publish-playbook"))
            self.assertTrue(browser.wait_for_selector("#publish-playbook-form", timeout=6.0))
            plb_modal_snap = _snapshot_dom(browser)
            plb_violations, plb_hod_cnt = scan_dom_snapshot(plb_modal_snap, "/alumni#publish-playbook-modal")
            self.assertEqual(plb_violations, [], f"Monetary/compliance violations in publish-playbook modal: {plb_violations}")
            self.assertLessEqual(plb_hod_cnt, 2)
            self.assertTrue(browser.click("#modal-close-btn"))
            self.assertEqual(browser.all_errors(), [])

            # Navigate back to Hub / BEFORE signing in and verifying .student-quick-bar
            browser.clear_errors()
            browser.navigate_and_wait(f"{self.target.base_url}/")
            self.assertTrue(browser.click("#btn-open-auth"))
            self.assertTrue(browser.wait_for_selector("#login-form"))
            self.assertTrue(browser.fill("#login-form input[name='identifier']", SEEDED_USERS["saosc_lead"]["usn"]))
            self.assertTrue(browser.fill("#login-form input[name='password']", DEFAULT_PASSWORD))
            self.assertTrue(browser.click("#login-form button[type='submit']"))
            self.assertTrue(browser.wait_for_selector("#btn-open-account", timeout=8.0))
            self.assertTrue(browser.wait_for_selector(".student-quick-bar", timeout=8.0))
            self.assertEqual(browser.all_errors(), [])

    @requires_browser
    @milestone_target("M3")
    def test_w7_chrome_m3_visual_system_watermarks_and_css_utilities(self) -> None:
        with CDPBrowser() as browser:
            for vp_name, w, h, mobile, scale in (("desktop", 1440, 900, False, 1.0), ("mobile", 375, 812, True, 2.0)):
                browser.set_viewport(w, h, mobile=mobile, scale=scale)
                for _, path, _ in SUBDOMAIN_CONTEXTS:
                    browser.clear_errors()
                    browser.navigate_and_wait(f"{self.target.base_url}{path}")
                    css_audit = browser.evaluate(
                        """(() => {
                            const wmItems = Array.from(document.querySelectorAll('.wm-item'));
                            const maxOpacity = wmItems.reduce((mx, el) => Math.max(mx, parseFloat(getComputedStyle(el).opacity || '0')), 0);
                            const wmPos5Count = document.querySelectorAll('.wm-pos-5').length;
                            const animEls = Array.from(document.querySelectorAll('.wm-rotor, .wm-spin-cw, .wm-spin-ccw'));
                            const durations = animEls.map(el => {
                                const raw = getComputedStyle(el).animationDuration || '0s';
                                return parseFloat(raw) * (raw.endsWith('ms') ? 0.001 : 1);
                            });
                            // Probe CSS utilities using temporary off-screen probes
                            const probeRoot = document.createElement('div');
                            probeRoot.style.position = 'fixed';
                            probeRoot.style.left = '-9999px';
                            probeRoot.innerHTML = '<div class="grid-4"><div>1</div><div>2</div></div><div class="callout-success">ok</div><span class="muted">m</span>';
                            document.body.appendChild(probeRoot);
                            const grid4Display = getComputedStyle(probeRoot.querySelector('.grid-4')).display;
                            const calloutBg = getComputedStyle(probeRoot.querySelector('.callout-success')).backgroundColor;
                            const mutedColor = getComputedStyle(probeRoot.querySelector('.muted')).color;
                            const defaultColor = getComputedStyle(document.body).color;
                            probeRoot.remove();
                            return {
                                scrollWidth: document.documentElement.scrollWidth,
                                clientWidth: document.documentElement.clientWidth,
                                wmCount: wmItems.length,
                                maxOpacity,
                                wmPos5Count,
                                minDuration: durations.length ? Math.min(...durations) : 0,
                                grid4Display,
                                calloutBg,
                                mutedColor,
                                defaultColor
                            };
                        })()"""
                    )
                    self.assertEqual(browser.all_errors(), [], f"M3 Chrome errors on {path} ({vp_name})")
                    self.assertEqual(
                        css_audit["clientWidth"],
                        w,
                        f"Unexpected clientWidth on {path} ({vp_name}): {css_audit['clientWidth']} != {w}",
                    )
                    self.assertLessEqual(
                        css_audit["scrollWidth"],
                        css_audit["clientWidth"],
                        f"Horizontal overflow on {path} ({vp_name}): {css_audit['scrollWidth']} > {css_audit['clientWidth']}",
                    )
                    self.assertLessEqual(
                        css_audit["scrollWidth"],
                        w,
                        f"Horizontal overflow on {path} ({vp_name}): {css_audit['scrollWidth']} > {w}",
                    )
                    self.assertGreater(css_audit["wmCount"], 0)
                    self.assertLess(css_audit["maxOpacity"], 0.08, f"Watermark opacity too high on {path}: {css_audit['maxOpacity']}")
                    self.assertEqual(css_audit["wmPos5Count"], 0, f"Center .wm-pos-5 must be removed on {path}")
                    self.assertGreaterEqual(css_audit["minDuration"], 20.0, f"Watermark animation too fast on {path}: {css_audit['minDuration']}s")
                    self.assertEqual(css_audit["grid4Display"], "grid", ".grid-4 must compute to display: grid")
                    self.assertNotEqual(css_audit["calloutBg"], "rgba(0, 0, 0, 0)", ".callout-success must have background")
                    self.assertNotEqual(css_audit["mutedColor"], css_audit["defaultColor"], ".muted must differ from body text color")
