"""Pure-stdlib HTTP/JSON/cookie-jar client for Avartan E2E testing."""

from __future__ import annotations

import http.client
import json
import time
from dataclasses import dataclass, field
from http import cookies
from typing import Any
from urllib.parse import urlparse

from .config import DEFAULT_PASSWORD


@dataclass
class Response:
    status: int
    data: Any
    text: str
    raw: bytes
    headers: dict[str, str]
    elapsed_ms: float
    set_cookies: list[str] = field(default_factory=list)


class HttpSession:
    """Stateful per-actor HTTP session with cookie jar, Host override, and JSON helpers."""

    def __init__(self, base_url: str, default_host: str | None = None, timeout: float = 10.0) -> None:
        self.base_url = base_url.rstrip("/")
        parsed = urlparse(self.base_url)
        self.scheme = parsed.scheme or "http"
        self.netloc = parsed.netloc
        self.base_path = parsed.path.rstrip("/")
        self.default_host = default_host
        self.timeout = timeout
        self.cookies_jar: dict[str, str] = {}

    def clone(self, default_host: str | None = None) -> "HttpSession":
        sess = HttpSession(
            self.base_url,
            default_host=default_host if default_host is not None else self.default_host,
            timeout=self.timeout,
        )
        sess.cookies_jar = dict(self.cookies_jar)
        return sess

    def _open_conn(self) -> http.client.HTTPConnection:
        if self.scheme == "https":
            return http.client.HTTPSConnection(self.netloc, timeout=self.timeout)
        return http.client.HTTPConnection(self.netloc, timeout=self.timeout)

    def _update_cookies(self, set_cookie_headers: list[str]) -> None:
        for hdr in set_cookie_headers:
            jar = cookies.SimpleCookie()
            try:
                jar.load(hdr)
            except cookies.CookieError:
                continue
            for name, morsel in jar.items():
                max_age = str(morsel.get("max-age", "")).strip()
                if max_age == "0" or morsel.value == "":
                    self.cookies_jar.pop(name, None)
                else:
                    self.cookies_jar[name] = morsel.value

    def cookie_header(self) -> str:
        return "; ".join(f"{k}={v}" for k, v in self.cookies_jar.items())

    def request(
        self,
        method: str,
        path: str,
        json_body: dict[str, Any] | list[Any] | None = None,
        raw_body: bytes | None = None,
        headers: dict[str, str] | None = None,
        host: str | None = None,
        include_cookies: bool = True,
    ) -> Response:
        full_path = f"{self.base_path}{path}" if self.base_path else path
        req_headers: dict[str, str] = {}
        eff_host = host if host is not None else self.default_host
        if eff_host:
            req_headers["Host"] = eff_host
        if include_cookies and self.cookies_jar:
            req_headers["Cookie"] = self.cookie_header()

        body_bytes: bytes | None = None
        if raw_body is not None:
            body_bytes = raw_body
        elif json_body is not None:
            body_bytes = json.dumps(json_body).encode("utf-8")
            req_headers["Content-Type"] = "application/json"

        if headers:
            req_headers.update(headers)

        t0 = time.monotonic()
        conn = self._open_conn()
        try:
            conn.request(method.upper(), full_path, body=body_bytes, headers=req_headers)
            resp = conn.getresponse()
            raw = resp.read()
            set_cookie_list = resp.headers.get_all("Set-Cookie") or []
            resp_headers = {k.lower(): v for k, v in resp.getheaders()}
            status = resp.status
        finally:
            conn.close()
        elapsed_ms = (time.monotonic() - t0) * 1000.0

        self._update_cookies(set_cookie_list)

        ctype = resp_headers.get("content-type", "")
        text = ""
        data: Any = None
        is_text_like = (
            ctype.startswith("text/")
            or "json" in ctype
            or "javascript" in ctype
            or "svg" in ctype
            or "xml" in ctype
            or ctype == ""
        )
        if is_text_like:
            text = raw.decode("utf-8", errors="replace")
            if "json" in ctype and text.strip():
                try:
                    data = json.loads(text)
                except json.JSONDecodeError:
                    data = None

        return Response(
            status=status,
            data=data,
            text=text,
            raw=raw,
            headers=resp_headers,
            elapsed_ms=elapsed_ms,
            set_cookies=set_cookie_list,
        )

    def get(
        self,
        path: str,
        host: str | None = None,
        headers: dict[str, str] | None = None,
        include_cookies: bool = True,
    ) -> Response:
        return self.request("GET", path, headers=headers, host=host, include_cookies=include_cookies)

    def post(
        self,
        path: str,
        body: dict[str, Any] | list[Any] | None = None,
        host: str | None = None,
        headers: dict[str, str] | None = None,
        raw_body: bytes | None = None,
        include_cookies: bool = True,
    ) -> Response:
        return self.request(
            "POST",
            path,
            json_body=body,
            raw_body=raw_body,
            headers=headers,
            host=host,
            include_cookies=include_cookies,
        )

    def login(self, identifier: str, password: str = DEFAULT_PASSWORD, host: str | None = None) -> Response:
        resp = self.post("/api/auth/login", {"identifier": identifier, "password": password}, host=host)
        if resp.status != 200:
            raise AssertionError(f"Login failed for {identifier!r} ({resp.status}): {resp.data or resp.text}")
        return resp

    def logout(self, host: str | None = None) -> Response:
        return self.post("/api/auth/logout", {}, host=host)
