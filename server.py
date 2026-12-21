#!/usr/bin/env python3
"""Zero-dependency multi-subdomain web & REST API server for Avartan (SIT).

Supports real Host-header subdomain routing:
  - http://localhost:8080          -> Avartan Departmental Hub (avartan.in)
  - http://saosc.localhost:8080    -> SAOSC (saosc.avartan.in)
  - http://lakshya.localhost:8080  -> Srinivas Lakshya Innovation Centre (lakshya.avartan.in)
  - http://parallax.localhost:8080 -> Aero Parallax (parallax.avartan.in)
  - http://alumni.localhost:8080   -> Dedicated Alumni Portal (alumni.avartan.in)

Also supports path/query switching (/saosc, /lakshya, /parallax, /alumni or ?club=saosc)
so any browser or campus network works effortlessly out of the box.
"""

from __future__ import annotations

import json
import mimetypes
import os
import re
import sqlite3
import sys
from http import cookies
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from backend import api, auth
from backend.db import DEFAULT_DB_PATH, get_connection, init_db

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
SQLITE_INT_MAX = 9223372036854775807


def _parse_path_id(raw: str) -> int:
    try:
        val = int(raw)
    except (TypeError, ValueError):
        raise api.APIError(400, "Invalid resource ID.")
    if val <= 0 or val > SQLITE_INT_MAX:
        raise api.APIError(404, "Requested resource not found.")
    return val


def detect_host_club(host_header: str, path: str, query: dict[str, list[str]]) -> str:
    """Resolve active context ('hub', 'saosc', 'lakshya', 'parallax', 'alumni') from Host header, query, or path."""
    # Explicit query override for convenient local testing
    q_club = (query.get("club") or [""])[0].strip().lower()
    if q_club in ("hub", "saosc", "lakshya", "parallax", "alumni"):
        return q_club

    # Real subdomain host-header detection (e.g. saosc.avartan.in, alumni.avartan.in, alumni.localhost:8080)
    hostname = (host_header or "").split(":")[0].strip().lower().rstrip(".")
    for club in ("saosc", "lakshya", "parallax", "alumni"):
        if hostname in (f"{club}.avartan.in", f"{club}.localhost"):
            return club
    if hostname.endswith((".avartan.in", ".localhost")):
        prefix = hostname.split(".", 1)[0]
        if prefix in ("saosc", "lakshya", "parallax", "alumni"):
            return prefix

    # Clean path prefix fallback (/saosc, /lakshya, /parallax, /alumni)
    seg = path.strip("/").split("/")[0].lower() if path.strip("/") else ""
    if seg in ("saosc", "lakshya", "parallax", "alumni"):
        return seg
    return "hub"


class AvartanHandler(BaseHTTPRequestHandler):
    """HTTP request handler serving both REST APIs and the unified Avartan frontend."""

    db_path: Path = DEFAULT_DB_PATH
    server_version = "Avartan/1.0"

    def log_message(self, format: str, *args: Any) -> None:
        if os.environ.get("AVARTAN_QUIET") != "1" and os.environ.get("SITAERO_QUIET") != "1":
            super().log_message(format, *args)

    def _get_session_token(self) -> str | None:
        raw_cookie = self.headers.get("Cookie", "")
        if not raw_cookie:
            return None
        jar = cookies.SimpleCookie()
        try:
            jar.load(raw_cookie)
        except cookies.CookieError:
            return None
        morsel = jar.get(auth.SESSION_COOKIE_NAME)
        return morsel.value if morsel else None

    def _read_json(self) -> dict[str, Any]:
        raw_len = (self.headers.get("Content-Length") or "").strip()
        if not raw_len:
            return {}
        try:
            length = int(raw_len)
        except ValueError:
            raise api.APIError(400, "Invalid Content-Length header.")
        if length < 0:
            raise api.APIError(400, "Invalid Content-Length header.")
        if length == 0:
            return {}
        if length > 7 * 1024 * 1024:
            raise api.APIError(413, "Payload too large.")
        raw = self.rfile.read(length)
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            raise api.APIError(400, "Invalid UTF-8 payload.")
        try:
            data = json.loads(text)
            if not isinstance(data, dict):
                raise api.APIError(400, "JSON body must be an object.")
            return data
        except json.JSONDecodeError:
            raise api.APIError(400, "Invalid JSON payload.")

    def _send_json(
        self,
        status: int,
        payload: dict[str, Any],
        set_cookie_token: str | None = None,
        clear_cookie: bool = False,
    ) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        is_https = (self.headers.get("X-Forwarded-Proto", "").split(",")[0].strip().lower() == "https")
        cookie_domain = os.environ.get("COOKIE_DOMAIN", "").strip()
        extra_attrs = []
        if cookie_domain:
            extra_attrs.append(f"Domain={cookie_domain}")
        if is_https:
            extra_attrs.append("Secure")
        attr_suffix = ("; " + "; ".join(extra_attrs)) if extra_attrs else ""

        if set_cookie_token:
            cookie_val = f"{auth.SESSION_COOKIE_NAME}={set_cookie_token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={auth.SESSION_TTL_DAYS * 86400}{attr_suffix}"
            self.send_header("Set-Cookie", cookie_val)
        elif clear_cookie:
            self.send_header("Set-Cookie", f"{auth.SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0{attr_suffix}")
        self.end_headers()
        self.wfile.write(body)

    def _send_text(self, status: int, content: str, content_type: str, download_filename: str | None = None) -> None:
        body = content.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        if download_filename:
            self.send_header("Content-Disposition", f'attachment; filename="{download_filename}"')
        self.end_headers()
        self.wfile.write(body)

    def _serve_static_file(self, rel_path: str) -> None:
        target = (STATIC_DIR / rel_path.lstrip("/")).resolve()
        try:
            target.relative_to(STATIC_DIR.resolve())
        except ValueError:
            self.send_error(403)
            return

        if not target.is_file():
            self.send_error(404)
            return

        if target.suffix == ".webmanifest":
            ctype = "application/manifest+json; charset=utf-8"
        else:
            ctype, _ = mimetypes.guess_type(str(target))
            if not ctype:
                ctype = "application/octet-stream"
            if ctype.startswith("text/") or ctype in ("application/javascript", "image/svg+xml"):
                ctype = f"{ctype}; charset=utf-8"

        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        if rel_path.lstrip("/") == "sw.js":
            self.send_header("Service-Worker-Allowed", "/")
        self.end_headers()
        self.wfile.write(data)

    def _serve_spa_index(self, host_club: str) -> None:
        index_path = STATIC_DIR / "index.html"
        html = index_path.read_text(encoding="utf-8")
        safe_club = host_club if host_club in ("hub", "saosc", "lakshya", "parallax", "alumni") else "hub"
        # Inject detected subdomain context only into quoted placeholders so window.__INITIAL_HOST_CLUB__ stays intact
        html = html.replace('"__INITIAL_HOST_CLUB__"', f'"{safe_club}"')
        body = html.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)
        host_club = detect_host_club(self.headers.get("Host", ""), path, query)

        if path == "/manifest.webmanifest":
            self._serve_static_file("manifest.webmanifest")
            return

        if path == "/sw.js":
            self._serve_static_file("sw.js")
            return

        if path == "/favicon.ico":
            self._serve_static_file("icons/favicon-32.png")
            return

        if path.startswith("/static/"):
            self._serve_static_file(path[len("/static/"):])
            return

        if not path.startswith("/api/"):
            self._serve_spa_index(host_club)
            return

        conn: sqlite3.Connection | None = None
        try:
            conn = get_connection(self.db_path)
            user = auth.get_user_from_token(conn, self._get_session_token())
            self._handle_api_get(conn, user, path, query, host_club)
        except api.APIError as err:
            self._send_json(err.status, {"error": err.message})
        except sqlite3.OperationalError as exc:
            msg = str(exc).lower()
            if "locked" in msg or "busy" in msg:
                self._send_json(503, {"error": "Service temporarily busy due to concurrent writes. Please retry."})
            else:
                self._send_json(500, {"error": f"Internal server error: {exc}"})
        except Exception as exc:
            self._send_json(500, {"error": f"Internal server error: {exc}"})
        finally:
            if conn is not None:
                conn.close()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        if not path.startswith("/api/"):
            self._send_json(404, {"error": "Endpoint not found."})
            return

        conn: sqlite3.Connection | None = None
        try:
            conn = get_connection(self.db_path)
            user = auth.get_user_from_token(conn, self._get_session_token())
            payload = self._read_json()
            self._handle_api_post(conn, user, path, payload)
        except api.APIError as err:
            self._send_json(err.status, {"error": err.message})
        except sqlite3.OperationalError as exc:
            msg = str(exc).lower()
            if "locked" in msg or "busy" in msg:
                self._send_json(503, {"error": "Service temporarily busy due to concurrent writes. Please retry."})
            else:
                self._send_json(500, {"error": f"Internal server error: {exc}"})
        except Exception as exc:
            self._send_json(500, {"error": f"Internal server error: {exc}"})
        finally:
            if conn is not None:
                conn.close()

    def _handle_api_get(
        self,
        conn: sqlite3.Connection,
        user: dict[str, Any] | None,
        path: str,
        query: dict[str, list[str]],
        host_club: str,
    ) -> None:
        if path == "/api/health":
            self._send_json(200, {"status": "ok", "host_context": host_club})
            return

        if path == "/api/bootstrap":
            self._send_json(200, api.get_bootstrap(conn, user, host_club))
            return

        if path == "/api/hub/overview":
            self._send_json(200, api.get_hub_overview(conn, user))
            return

        m_club = re.fullmatch(r"/api/clubs/([a-z]+)", path)
        if m_club:
            self._send_json(200, api.get_club_detail(conn, user, m_club.group(1)))
            return

        if path == "/api/inventory":
            slug = (query.get("club") or [None])[0]
            q = (query.get("q") or [None])[0]
            cat = (query.get("category") or [None])[0]
            self._send_json(200, api.get_inventory(conn, slug=slug, query=q, category=cat, user=user))
            return

        m_tag = re.fullmatch(r"/api/inventory/by-tag/([^/]+)", path)
        if m_tag:
            self._send_json(200, api.get_inventory_by_tag(conn, m_tag.group(1), user=user))
            return

        if path == "/api/inventory/borrow-catalog":
            slug = (query.get("club") or [None])[0]
            q = (query.get("q") or [None])[0]
            cat = (query.get("category") or [None])[0]
            self._send_json(200, api.get_borrow_catalog(conn, user, club_slug=slug, query=q, category=cat))
            return

        if path == "/api/contributors":
            slug = (query.get("club") or [None])[0]
            q = (query.get("q") or [None])[0]
            self._send_json(200, api.get_contributors(conn, club_slug=slug, query=q))
            return

        m_prof = re.fullmatch(r"/api/contributors/([^/]+)", path)
        if m_prof:
            self._send_json(200, api.get_contributor_dossier(conn, m_prof.group(1)))
            return

        if path == "/api/alumni/overview":
            slug = (query.get("club") or [None])[0]
            self._send_json(200, api.get_alumni_overview(conn, user, club_slug=slug))
            return

        if path == "/api/alumni/portal":
            self._send_json(200, api.get_alumni_portal(conn, user))
            return

        if path == "/api/alumni/lookup":
            q = (query.get("q") or [""])[0]
            self._send_json(200, api.lookup_alumni(conn, q))
            return

        if path == "/api/alumni/directory":
            domain = (query.get("domain") or [None])[0]
            club = (query.get("club") or [None])[0]
            q = (query.get("q") or [None])[0]
            open_only = ((query.get("open_only") or [""])[0].strip().lower() in ("1", "true", "yes"))
            self._send_json(200, api.get_alumni_directory(conn, user, domain=domain, club=club, query=q, open_only=open_only))
            return

        m_comp_rec = re.fullmatch(r"/api/alumni/component-contributions/(\d+)/receipt", path)
        if m_comp_rec:
            self._send_json(200, api.get_component_pledge_receipt(conn, user, _parse_path_id(m_comp_rec.group(1))))
            return

        if path == "/api/alumni/challenges":
            club = (query.get("club") or [None])[0]
            track = (query.get("track") or [None])[0]
            status = (query.get("status") or [None])[0]
            self._send_json(200, api.list_design_challenges(conn, user, club=club, track=track, status=status))
            return

        if path == "/api/alumni/playbooks":
            club = (query.get("club") or [None])[0]
            category = (query.get("category") or [None])[0]
            q = (query.get("q") or [None])[0]
            self._send_json(200, api.list_alumni_playbooks(conn, user, club=club, category=category, query=q))
            return

        if path == "/api/idt/projects":
            stage = (query.get("stage") or [None])[0]
            club = (query.get("club") or [None])[0]
            q = (query.get("q") or [None])[0]
            self._send_json(200, api.get_idt_showcase(conn, user, stage=stage, club=club, query=q))
            return

        if path == "/api/governance/dashboard":
            self._send_json(200, api.get_governance_dashboard(conn, user))
            return

        if path == "/api/reports/no-dues":
            usn = (query.get("usn") or [None])[0]
            fmt = (query.get("format") or ["json"])[0].lower()
            report = api.get_no_dues_report(conn, usn_filter=usn)
            if fmt == "csv":
                self._send_text(200, api.no_dues_csv(report), "text/csv; charset=utf-8", "avartan_lab_clearance_no_dues.csv")
            else:
                self._send_json(200, report)
            return

        if path == "/api/reports/annual":
            self._send_json(200, api.get_annual_report(conn))
            return

        self._send_json(404, {"error": f"Unknown API route: {path}"})

    def _handle_api_post(
        self,
        conn: sqlite3.Connection,
        user: dict[str, Any] | None,
        path: str,
        payload: dict[str, Any],
    ) -> None:
        if path == "/api/auth/login":
            data, token = api.login(conn, payload)
            self._send_json(200, data, set_cookie_token=token)
            return

        if path == "/api/auth/demo-login":
            data, token = api.demo_login(conn, payload)
            self._send_json(200, data, set_cookie_token=token)
            return

        if path == "/api/auth/register-alumni":
            data, token = api.register_alumni(conn, payload)
            self._send_json(201, data, set_cookie_token=token)
            return

        if path == "/api/auth/logout":
            auth.delete_session(conn, self._get_session_token())
            self._send_json(200, {"message": "You have been signed out."}, clear_cookie=True)
            return

        if path == "/api/inventory/items":
            self._send_json(201, api.create_inventory_item(conn, user, payload))
            return

        if path == "/api/inventory/issue":
            self._send_json(201, api.issue_inventory_item(conn, user, payload))
            return

        if path == "/api/inventory/return":
            self._send_json(200, api.return_inventory_item(conn, user, payload))
            return

        if path == "/api/inventory/borrow-requests":
            self._send_json(201, api.create_borrow_request(conn, user, payload))
            return

        m_br_rev = re.fullmatch(r"/api/inventory/borrow-requests/(\d+)/review", path)
        if m_br_rev:
            self._send_json(200, api.review_borrow_request(conn, user, _parse_path_id(m_br_rev.group(1)), payload))
            return

        if path == "/api/alumni/contributions":
            self._send_json(201, api.submit_alumni_contribution(conn, user, payload))
            return

        m_al_rev = re.fullmatch(r"/api/alumni/contributions/(\d+)/review", path)
        if m_al_rev:
            self._send_json(200, api.review_alumni_contribution(conn, user, _parse_path_id(m_al_rev.group(1)), payload))
            return

        m_al_reg = re.fullmatch(r"/api/alumni/contributions/(\d+)/register", path)
        if m_al_reg:
            self._send_json(201, api.register_for_workshop(conn, user, _parse_path_id(m_al_reg.group(1)), payload))
            return

        if path == "/api/alumni/needs":
            self._send_json(201, api.create_expertise_need(conn, user, payload))
            return

        m_need_vol = re.fullmatch(r"/api/alumni/needs/(\d+)/volunteer", path)
        if m_need_vol:
            self._send_json(201, api.volunteer_for_need(conn, user, _parse_path_id(m_need_vol.group(1)), payload))
            return

        if path == "/api/posts":
            self._send_json(201, api.create_progress_post(conn, user, payload))
            return

        if path == "/api/saosc/fleet":
            self._send_json(201, api.add_saosc_fleet_entry(conn, user, payload))
            return

        if path == "/api/lakshya/safety":
            self._send_json(201, api.submit_lakshya_safety(conn, user, payload))
            return

        m_saf_rev = re.fullmatch(r"/api/lakshya/safety/(\d+)/review", path)
        if m_saf_rev:
            self._send_json(200, api.review_lakshya_safety(conn, user, _parse_path_id(m_saf_rev.group(1)), payload))
            return

        if path == "/api/lakshya/print-jobs":
            self._send_json(201, api.submit_lakshya_print_job(conn, user, payload))
            return

        m_pj = re.fullmatch(r"/api/lakshya/print-jobs/(\d+)/status", path)
        if m_pj:
            self._send_json(200, api.update_lakshya_print_job(conn, user, _parse_path_id(m_pj.group(1)), payload))
            return

        if path == "/api/parallax/bookings":
            self._send_json(201, api.create_parallax_booking(conn, user, payload))
            return

        if path == "/api/applications":
            self._send_json(201, api.submit_application(conn, payload))
            return

        m_app_rev = re.fullmatch(r"/api/applications/(\d+)/review", path)
        if m_app_rev:
            self._send_json(200, api.review_application(conn, user, _parse_path_id(m_app_rev.group(1)), payload))
            return

        m_mem_role = re.fullmatch(r"/api/governance/members/(\d+)/role", path)
        if m_mem_role:
            self._send_json(200, api.update_member_role(conn, user, _parse_path_id(m_mem_role.group(1)), payload))
            return

        if path == "/api/governance/batch-handover":
            self._send_json(200, api.execute_batch_handover(conn, user, payload))
            return

        if path == "/api/contributors/contributions":
            self._send_json(201, api.add_member_contribution(conn, user, payload))
            return

        if path == "/api/profile/update":
            self._send_json(200, api.update_my_profile(conn, user, payload))
            return

        if path == "/api/events-media":
            self._send_json(201, api.create_event_media(conn, user, payload))
            return

        if path == "/api/gallery":
            self._send_json(201, api.add_gallery_photo(conn, user, payload))
            return

        if path == "/api/media/upload":
            self._send_json(201, api.upload_media_file(user, payload))
            return

        if path == "/api/alumni/jobs":
            self._send_json(201, api.create_alumni_job(conn, user, payload))
            return

        m_job_int = re.fullmatch(r"/api/alumni/jobs/(\d+)/interest", path)
        if m_job_int:
            self._send_json(201, api.apply_alumni_job(conn, user, _parse_path_id(m_job_int.group(1)), payload))
            return

        m_job_st = re.fullmatch(r"/api/alumni/jobs/(\d+)/status", path)
        if m_job_st:
            self._send_json(200, api.update_alumni_job_status(conn, user, _parse_path_id(m_job_st.group(1)), payload))
            return

        if path == "/api/alumni/rd":
            self._send_json(201, api.submit_rd_collaboration(conn, user, payload))
            return

        m_rd_rev = re.fullmatch(r"/api/alumni/rd/(\d+)/review", path)
        if m_rd_rev:
            self._send_json(200, api.review_rd_collaboration(conn, user, _parse_path_id(m_rd_rev.group(1)), payload))
            return

        if path == "/api/alumni/honors":
            self._send_json(201, api.confer_alumni_honor(conn, user, payload))
            return

        if path == "/api/alumni/component-requests":
            self._send_json(201, api.create_component_request(conn, user, payload))
            return

        if path == "/api/alumni/voluntary-shipments":
            self._send_json(201, api.create_voluntary_alumni_shipment(conn, user, payload))
            return

        m_comp_app = re.fullmatch(r"/api/alumni/component-requests/(\d+)/approval", path)
        if m_comp_app:
            self._send_json(200, api.review_component_request_approval(conn, user, _parse_path_id(m_comp_app.group(1)), payload))
            return

        m_comp_plg = re.fullmatch(r"/api/alumni/component-requests/(\d+)/pledge", path)
        if m_comp_plg:
            self._send_json(201, api.pledge_component_contribution(conn, user, _parse_path_id(m_comp_plg.group(1)), payload))
            return

        m_comp_rcv = re.fullmatch(r"/api/alumni/component-contributions/(\d+)/receive", path)
        if m_comp_rcv:
            self._send_json(200, api.confirm_component_receipt(conn, user, _parse_path_id(m_comp_rcv.group(1)), payload))
            return

        m_comp_stg = re.fullmatch(r"/api/alumni/component-contributions/(\d+)/stage", path)
        if m_comp_stg:
            self._send_json(200, api.update_component_shipment_stage(conn, user, _parse_path_id(m_comp_stg.group(1)), payload))
            return

        if path == "/api/alumni/profile":
            self._send_json(200, api.update_alumni_directory_profile(conn, user, payload))
            return

        if path == "/api/alumni/mentorship-requests":
            self._send_json(201, api.create_mentorship_request(conn, user, payload))
            return

        m_ment_resp = re.fullmatch(r"/api/alumni/mentorship-requests/(\d+)/respond", path)
        if m_ment_resp:
            self._send_json(200, api.respond_mentorship_request(conn, user, _parse_path_id(m_ment_resp.group(1)), payload))
            return

        if path == "/api/alumni/qa/questions":
            self._send_json(201, api.create_qa_question(conn, user, payload))
            return

        m_qa_mod = re.fullmatch(r"/api/alumni/qa/questions/(\d+)/moderate", path)
        if m_qa_mod:
            self._send_json(200, api.moderate_qa_question(conn, user, _parse_path_id(m_qa_mod.group(1)), payload))
            return

        m_qa_ans = re.fullmatch(r"/api/alumni/qa/questions/(\d+)/answers", path)
        if m_qa_ans:
            self._send_json(201, api.create_qa_answer(conn, user, _parse_path_id(m_qa_ans.group(1)), payload))
            return

        m_qa_feat = re.fullmatch(r"/api/alumni/qa/answers/(\d+)/feature", path)
        if m_qa_feat:
            self._send_json(200, api.toggle_feature_qa_answer(conn, user, _parse_path_id(m_qa_feat.group(1)), payload))
            return

        if path == "/api/alumni/challenges":
            self._send_json(201, api.create_design_challenge(conn, user, payload))
            return

        m_chl_sub = re.fullmatch(r"/api/alumni/challenges/(\d+)/submit", path)
        if m_chl_sub:
            self._send_json(201, api.submit_challenge_solution(conn, user, _parse_path_id(m_chl_sub.group(1)), payload))
            return

        m_chl_rev = re.fullmatch(r"/api/alumni/challenges/submissions/(\d+)/review", path)
        if m_chl_rev:
            self._send_json(200, api.review_challenge_submission(conn, user, _parse_path_id(m_chl_rev.group(1)), payload))
            return

        if path == "/api/alumni/playbooks":
            self._send_json(201, api.create_alumni_playbook(conn, user, payload))
            return

        m_plb_hlp = re.fullmatch(r"/api/alumni/playbooks/(\d+)/helpful", path)
        if m_plb_hlp:
            self._send_json(200, api.mark_playbook_helpful(conn, user, _parse_path_id(m_plb_hlp.group(1)), payload))
            return

        if path == "/api/idt/projects":
            self._send_json(201, api.create_idt_project(conn, user, payload))
            return

        m_idt_app = re.fullmatch(r"/api/idt/projects/(\d+)/approval", path)
        if m_idt_app:
            self._send_json(200, api.review_idt_project(conn, user, _parse_path_id(m_idt_app.group(1)), payload))
            return

        m_idt_fb = re.fullmatch(r"/api/idt/projects/(\d+)/feedback", path)
        if m_idt_fb:
            self._send_json(201, api.submit_idt_alumni_feedback(conn, user, _parse_path_id(m_idt_fb.group(1)), payload))
            return

        self._send_json(404, {"error": f"Unknown API route: {path}"})


def run_server(host: str = "127.0.0.1", port: int = 8080, db_path: Path | None = None) -> None:
    resolved_db = init_db(db_path or DEFAULT_DB_PATH, seed=True)
    AvartanHandler.db_path = resolved_db
    httpd = ThreadingHTTPServer((host, port), AvartanHandler)
    print(f"Avartan Unified Platform running on http://{host}:{port}")
    print(f"  Department Hub : http://localhost:{port} (avartan.in)")
    print(f"  SAOSC Subdomain: http://saosc.localhost:{port} (saosc.avartan.in)")
    print(f"  Lakshya Subdom : http://lakshya.localhost:{port} (lakshya.avartan.in)")
    print(f"  Parallax Subdom: http://parallax.localhost:{port} (parallax.avartan.in)")
    print(f"  Alumni Subdom  : http://alumni.localhost:{port} (alumni.avartan.in)")
    print(f"  SQLite DB      : {resolved_db}")
    sys.stdout.flush()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Avartan server.")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    default_host = "0.0.0.0" if (os.environ.get("RENDER") or os.environ.get("PORT")) else "127.0.0.1"
    listen_host = os.environ.get("HOST", default_host)
    listen_port = int(os.environ.get("PORT", "8080"))
    run_server(host=listen_host, port=listen_port)
