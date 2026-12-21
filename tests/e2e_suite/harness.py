"""Ephemeral isolated server (DB + uploads dir) and external --base-url target manager."""

from __future__ import annotations

import atexit
import contextlib
import os
import tempfile
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path
from typing import Iterator, Optional

from backend import api
from backend.db import init_db
from server import AvartanHandler

from .http_client import HttpSession


class E2ETarget:
    """Represents either an isolated in-process ephemeral server or an external live server."""

    def __init__(self, base_url: str, is_ephemeral: bool) -> None:
        self.base_url = base_url.rstrip("/")
        self.is_ephemeral = is_ephemeral

    def session(self, host: str | None = None) -> HttpSession:
        return HttpSession(self.base_url, default_host=host)

    def actor(self, identifier: str, password: str = "avartan2026", host: str | None = None) -> HttpSession:
        sess = self.session(host=host)
        sess.login(identifier, password=password)
        return sess

    def teardown(self) -> None:
        pass


class EphemeralServerTarget(E2ETarget):
    """Spins up ThreadingHTTPServer on 127.0.0.1:0 with isolated temp DB and temp uploads dir."""

    def __init__(self) -> None:
        self._prev_quiet = os.environ.get("AVARTAN_QUIET")
        os.environ["AVARTAN_QUIET"] = "1"

        self._tmpdir = tempfile.TemporaryDirectory(prefix="avartan_e2e_")
        self.tmp_root = Path(self._tmpdir.name)
        self.db_path = self.tmp_root / "e2e_avartan.db"
        self.uploads_dir = self.tmp_root / "uploads"
        (self.uploads_dir / "bills").mkdir(parents=True, exist_ok=True)
        (self.uploads_dir / "resumes").mkdir(parents=True, exist_ok=True)

        init_db(self.db_path, seed=True)

        self._orig_uploads_dir = api.UPLOADS_DIR
        api.UPLOADS_DIR = self.uploads_dir

        db_path_ref = self.db_path
        uploads_root = self.uploads_dir.resolve()

        class IsolatedAvartanHandler(AvartanHandler):
            db_path = db_path_ref

            def _serve_static_file(self, rel_path: str) -> None:
                cleaned = rel_path.lstrip("/")
                if cleaned.startswith("uploads/"):
                    sub_rel = cleaned[len("uploads/"):]
                    target = (uploads_root / sub_rel).resolve()
                    try:
                        target.relative_to(uploads_root)
                    except ValueError:
                        self.send_error(403)
                        return
                    if not target.is_file():
                        self.send_error(404)
                        return
                    data = target.read_bytes()
                    ext = target.suffix.lower()
                    ctype_map = {
                        ".pdf": "application/pdf",
                        ".png": "image/png",
                        ".jpg": "image/jpeg",
                        ".jpeg": "image/jpeg",
                        ".webp": "image/webp",
                        ".doc": "application/msword",
                        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    }
                    ctype = ctype_map.get(ext, "application/octet-stream")
                    self.send_response(200)
                    self.send_header("Content-Type", ctype)
                    self.send_header("Content-Length", str(len(data)))
                    self.send_header("Cache-Control", "no-cache")
                    self.end_headers()
                    self.wfile.write(data)
                    return
                super()._serve_static_file(rel_path)

        self._httpd = ThreadingHTTPServer(("127.0.0.1", 0), IsolatedAvartanHandler)
        self.port = self._httpd.server_address[1]
        self._thread = threading.Thread(target=self._httpd.serve_forever, daemon=True)
        self._thread.start()
        self._closed = False
        super().__init__(f"http://127.0.0.1:{self.port}", is_ephemeral=True)

    def teardown(self) -> None:
        if self._closed:
            return
        self._closed = True
        try:
            self._httpd.shutdown()
            self._httpd.server_close()
        finally:
            api.UPLOADS_DIR = self._orig_uploads_dir
            self._tmpdir.cleanup()
            if self._prev_quiet is None:
                os.environ.pop("AVARTAN_QUIET", None)
            else:
                os.environ["AVARTAN_QUIET"] = self._prev_quiet


_LOCK = threading.Lock()
_SHARED_TARGET: Optional[E2ETarget] = None


def get_target() -> E2ETarget:
    """Return shared E2E target (external AVARTAN_E2E_BASE_URL or ephemeral isolated server)."""
    global _SHARED_TARGET
    with _LOCK:
        if _SHARED_TARGET is not None:
            return _SHARED_TARGET
        ext_url = os.environ.get("AVARTAN_E2E_BASE_URL", "").strip()
        if ext_url:
            _SHARED_TARGET = E2ETarget(ext_url, is_ephemeral=False)
        else:
            _SHARED_TARGET = EphemeralServerTarget()
        return _SHARED_TARGET


def reset_target() -> None:
    """Tear down the shared target so a fresh DB/server or new configuration can be started."""
    global _SHARED_TARGET
    with _LOCK:
        if _SHARED_TARGET is not None:
            _SHARED_TARGET.teardown()
            _SHARED_TARGET = None


@contextlib.contextmanager
def isolated_target() -> Iterator[E2ETarget]:
    """Yield a brand-new EphemeralServerTarget isolated from workspace DB/uploads and --base-url."""
    t = EphemeralServerTarget()
    try:
        yield t
    finally:
        t.teardown()


atexit.register(reset_target)
