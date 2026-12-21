"""Pure-stdlib Headless Chrome 159 launcher & RFC 6455 WebSocket CDP client."""

from __future__ import annotations

import base64
import hashlib
import json
import os
import secrets
import shutil
import socket
import struct
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from .config import CHROME_PATH

_WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


class CDPError(RuntimeError):
    """Raised when Chrome launch, WebSocket handshake, or CDP command fails."""


class _StdlibWebSocket:
    """Minimal RFC 6455 WebSocket client using Python stdlib sockets only."""

    def __init__(self, ws_url: str, timeout: float = 15.0) -> None:
        parsed = urlparse(ws_url)
        if parsed.scheme != "ws":
            raise CDPError(f"Unsupported WebSocket scheme: {ws_url}")
        host = parsed.hostname or "127.0.0.1"
        port = parsed.port or 80
        path = parsed.path or "/"
        if parsed.query:
            path = f"{path}?{parsed.query}"

        self._sock = socket.create_connection((host, port), timeout=timeout)
        self._sock.settimeout(timeout)
        self._buf = bytearray()
        self._closed = False

        ws_key = base64.b64encode(secrets.token_bytes(16)).decode("ascii")
        req = (
            f"GET {path} HTTP/1.1\r\n"
            f"Host: {host}:{port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {ws_key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n"
            f"\r\n"
        ).encode("ascii")
        self._sock.sendall(req)

        # Read HTTP upgrade headers while preserving any trailing WebSocket frame bytes
        while b"\r\n\r\n" not in self._buf:
            chunk = self._sock.recv(4096)
            if not chunk:
                raise CDPError("WebSocket closed during HTTP upgrade handshake")
            self._buf.extend(chunk)

        sep = self._buf.index(b"\r\n\r\n")
        header_bytes = bytes(self._buf[:sep])
        del self._buf[: sep + 4]

        header_text = header_bytes.decode("latin-1")
        lines = header_text.split("\r\n")
        status_line = lines[0] if lines else ""
        # Chrome 159 returns "HTTP/1.1 101 WebSocket Protocol Handshake"
        if not status_line.startswith("HTTP/1.1 101 "):
            raise CDPError(f"WebSocket handshake failed: {status_line!r}")

        headers: dict[str, str] = {}
        for line in lines[1:]:
            if ":" in line:
                k, v = line.split(":", 1)
                headers[k.strip().lower()] = v.strip()

        expected_accept = base64.b64encode(
            hashlib.sha1((ws_key + _WS_GUID).encode("ascii")).digest()
        ).decode("ascii")
        actual_accept = headers.get("sec-websocket-accept", "")
        if actual_accept != expected_accept:
            raise CDPError(
                f"Sec-WebSocket-Accept mismatch: expected {expected_accept!r}, got {actual_accept!r}"
            )

    def _read_exact(self, n: int) -> bytes:
        while len(self._buf) < n:
            chunk = self._sock.recv(max(4096, n - len(self._buf)))
            if not chunk:
                raise CDPError("WebSocket connection closed unexpectedly")
            self._buf.extend(chunk)
        out = bytes(self._buf[:n])
        del self._buf[:n]
        return out

    def _send_frame(self, opcode: int, payload: bytes) -> None:
        mask_key = secrets.token_bytes(4)
        length = len(payload)
        header = bytearray([0x80 | (opcode & 0x0F)])
        if length < 126:
            header.append(0x80 | length)
        elif length < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack(">H", length))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack(">Q", length))
        header.extend(mask_key)
        masked = bytes(b ^ mask_key[i & 3] for i, b in enumerate(payload))
        self._sock.sendall(bytes(header) + masked)

    def send_text(self, text: str) -> None:
        self._send_frame(0x1, text.encode("utf-8"))

    def recv_text(self, timeout: float | None = None) -> str:
        prev_timeout = self._sock.gettimeout()
        if timeout is not None:
            self._sock.settimeout(timeout)
        try:
            fragments: list[bytes] = []
            expect_continuation = False
            while True:
                b1, b2 = self._read_exact(2)
                fin = bool(b1 & 0x80)
                opcode = b1 & 0x0F
                masked = bool(b2 & 0x80)
                length = b2 & 0x7F
                if length == 126:
                    (length,) = struct.unpack(">H", self._read_exact(2))
                elif length == 127:
                    (length,) = struct.unpack(">Q", self._read_exact(8))
                mask_key = self._read_exact(4) if masked else b""
                payload = self._read_exact(length) if length else b""
                if masked:
                    payload = bytes(b ^ mask_key[i & 3] for i, b in enumerate(payload))

                if opcode == 0x8:
                    self._closed = True
                    raise CDPError("WebSocket closed by Chrome")
                if opcode == 0x9:
                    # Reply to Ping with masked Pong
                    self._send_frame(0xA, payload)
                    continue
                if opcode == 0xA:
                    continue

                if opcode in (0x1, 0x2):
                    if expect_continuation:
                        raise CDPError("Unexpected non-continuation frame while reassembling message")
                    fragments.append(payload)
                    if fin:
                        return b"".join(fragments).decode("utf-8")
                    expect_continuation = True
                elif opcode == 0x0:
                    fragments.append(payload)
                    if fin:
                        return b"".join(fragments).decode("utf-8")
        finally:
            self._sock.settimeout(prev_timeout)

    def close(self) -> None:
        if not self._closed:
            self._closed = True
            try:
                self._send_frame(0x8, b"")
            except OSError:
                pass
        try:
            self._sock.close()
        except OSError:
            pass


class CDPBrowser:
    """Manages an isolated Headless Chrome 159 process and CDP page session."""

    def __init__(self, chrome_path: Path = CHROME_PATH) -> None:
        self.chrome_path = chrome_path
        self._user_data_dir = Path(tempfile.mkdtemp(prefix="avartan_chrome_"))
        self._proc: subprocess.Popen[bytes] | None = None
        self._ws: _StdlibWebSocket | None = None
        self._cmd_id = 0
        self._events: list[dict[str, Any]] = []

        self.console_errors: list[str] = []
        self.exceptions: list[str] = []
        self.log_errors: list[str] = []
        self.http_errors: list[dict[str, Any]] = []
        self.loading_failed: list[dict[str, Any]] = []
        self._load_fired = False

    def __enter__(self) -> "CDPBrowser":
        self.start()
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.close()

    def start(self) -> None:
        if not self.chrome_path.is_file():
            raise CDPError(f"Chrome binary not found: {self.chrome_path}")

        cmd = [
            str(self.chrome_path),
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            "--disable-dev-shm-usage",
            "--no-first-run",
            "--no-default-browser-check",
            "--remote-debugging-port=0",
            f"--user-data-dir={self._user_data_dir}",
            "--window-size=1440,900",
            "about:blank",
        ]
        self._proc = subprocess.Popen(
            cmd,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        port_file = self._user_data_dir / "DevToolsActivePort"
        cdp_port = None
        deadline = time.monotonic() + 12.0
        while time.monotonic() < deadline:
            if self._proc.poll() is not None:
                raise CDPError(f"Chrome exited early with code {self._proc.returncode}")
            if port_file.is_file():
                lines = port_file.read_text(encoding="utf-8", errors="replace").splitlines()
                if lines and lines[0].strip().isdigit():
                    cdp_port = int(lines[0].strip())
                    break
            time.sleep(0.05)

        if cdp_port is None:
            raise CDPError("Timed out waiting for Chrome DevToolsActivePort")

        ws_url = None
        list_url = f"http://127.0.0.1:{cdp_port}/json/list"
        while time.monotonic() < deadline:
            try:
                with urllib.request.urlopen(list_url, timeout=2.0) as resp:
                    targets = json.loads(resp.read().decode("utf-8"))
                for t in targets:
                    if t.get("type") == "page" and t.get("webSocketDebuggerUrl"):
                        ws_url = t["webSocketDebuggerUrl"]
                        break
                if ws_url:
                    break
            except Exception:
                pass
            time.sleep(0.05)

        if not ws_url:
            raise CDPError(f"No debuggable page target returned by {list_url}")

        self._ws = _StdlibWebSocket(ws_url, timeout=15.0)
        self.call("Page.enable")
        self.call("Runtime.enable")
        self.call("Log.enable")
        self.call("Network.enable")

    def _record_event(self, msg: dict[str, Any]) -> None:
        method = msg.get("method", "")
        params = msg.get("params", {})
        self._events.append(msg)

        if method == "Page.loadEventFired":
            self._load_fired = True
        elif method == "Runtime.consoleAPICalled":
            if params.get("type") == "error":
                args = params.get("args", [])
                parts = [str(a.get("value", a.get("description", ""))) for a in args]
                self.console_errors.append(" ".join(p for p in parts if p) or "console.error")
        elif method == "Runtime.exceptionThrown":
            details = params.get("exceptionDetails", {})
            exc_obj = details.get("exception", {})
            text = exc_obj.get("description") or details.get("text") or "Uncaught JS exception"
            self.exceptions.append(text)
        elif method == "Log.entryAdded":
            entry = params.get("entry", {})
            if entry.get("level") == "error":
                self.log_errors.append(f"{entry.get('source', 'log')}: {entry.get('text', '')}")
        elif method == "Network.responseReceived":
            resp = params.get("response", {})
            status = int(resp.get("status", 0))
            if status >= 400:
                self.http_errors.append({"url": resp.get("url", ""), "status": status})
        elif method == "Network.loadingFailed":
            if not params.get("canceled"):
                self.loading_failed.append(
                    {
                        "requestId": params.get("requestId", ""),
                        "type": params.get("type", ""),
                        "errorText": params.get("errorText", ""),
                    }
                )

    def clear_errors(self) -> None:
        self.console_errors.clear()
        self.exceptions.clear()
        self.log_errors.clear()
        self.http_errors.clear()
        self.loading_failed.clear()

    def all_errors(self) -> list[str]:
        errs: list[str] = []
        errs.extend(f"console.error: {e}" for e in self.console_errors)
        errs.extend(f"js.exception: {e}" for e in self.exceptions)
        errs.extend(f"log.error: {e}" for e in self.log_errors)
        errs.extend(f"http.{e['status']}: {e['url']}" for e in self.http_errors)
        errs.extend(f"net.failed({e['type']}): {e['errorText']}" for e in self.loading_failed)
        return errs

    def call(self, method: str, params: dict[str, Any] | None = None, timeout: float = 15.0) -> dict[str, Any]:
        if self._ws is None:
            raise CDPError("CDP WebSocket is not connected")
        self._cmd_id += 1
        req_id = self._cmd_id
        payload = {"id": req_id, "method": method, "params": params or {}}
        self._ws.send_text(json.dumps(payload))

        deadline = time.monotonic() + timeout
        while True:
            rem = max(0.2, deadline - time.monotonic())
            raw = self._ws.recv_text(timeout=rem)
            msg = json.loads(raw)
            if msg.get("id") == req_id:
                if "error" in msg:
                    raise CDPError(f"CDP {method} error: {msg['error']}")
                return msg.get("result", {})
            self._record_event(msg)
            if time.monotonic() >= deadline:
                raise CDPError(f"Timed out waiting for CDP response to {method}")

    def pump_events(self, duration: float = 0.25) -> None:
        if self._ws is None:
            return
        deadline = time.monotonic() + duration
        while time.monotonic() < deadline:
            rem = max(0.05, deadline - time.monotonic())
            try:
                raw = self._ws.recv_text(timeout=min(0.1, rem))
                msg = json.loads(raw)
                if "method" in msg:
                    self._record_event(msg)
            except (socket.timeout, TimeoutError, OSError):
                break

    def set_viewport(self, width: int, height: int, mobile: bool = False, scale: float = 1.0) -> None:
        self.call(
            "Emulation.setDeviceMetricsOverride",
            {
                "width": width,
                "height": height,
                "deviceScaleFactor": scale,
                "mobile": mobile,
            },
        )

    def navigate_and_wait(self, url: str, timeout: float = 15.0) -> None:
        self._load_fired = False
        self.call("Page.navigate", {"url": url})
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            self.pump_events(0.1)
            if self._load_fired:
                break
        while time.monotonic() < deadline:
            ready = self.evaluate(
                "document.readyState === 'complete' && document.querySelector('.boot-loader') === null && !!(document.querySelector('#app header') || document.querySelector('#app .hero'))"
            )
            if ready:
                self.pump_events(0.2)
                return
            time.sleep(0.08)
        raise CDPError(f"Timed out waiting for Avartan SPA render on {url}")

    def evaluate(self, expression: str) -> Any:
        res = self.call(
            "Runtime.evaluate",
            {
                "expression": expression,
                "returnByValue": True,
                "awaitPromise": True,
            },
        )
        if "exceptionDetails" in res:
            details = res["exceptionDetails"]
            raise CDPError(f"Runtime.evaluate exception: {details}")
        result_obj = res.get("result", {})
        if result_obj.get("type") == "undefined":
            return None
        return result_obj.get("value")

    def click(self, selector: str) -> bool:
        js = f"""(() => {{
            const el = document.querySelector({json.dumps(selector)});
            if (!el) return false;
            el.scrollIntoView({{block: 'center'}});
            el.click();
            return true;
        }})()"""
        return bool(self.evaluate(js))

    def fill(self, selector: str, value: str) -> bool:
        js = f"""(() => {{
            const el = document.querySelector({json.dumps(selector)});
            if (!el) return false;
            el.focus();
            el.value = {json.dumps(value)};
            el.dispatchEvent(new Event('input', {{bubbles: true}}));
            el.dispatchEvent(new Event('change', {{bubbles: true}}));
            return true;
        }})()"""
        return bool(self.evaluate(js))

    def wait_for_selector(self, selector: str, present: bool = True, timeout: float = 8.0) -> bool:
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            found = bool(self.evaluate(f"document.querySelector({json.dumps(selector)}) !== null"))
            if found == present:
                return True
            self.pump_events(0.1)
        return False

    def close(self) -> None:
        if self._ws is not None:
            self._ws.close()
            self._ws = None
        if self._proc is not None:
            try:
                if self._proc.poll() is None:
                    self._proc.terminate()
                    try:
                        self._proc.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        self._proc.kill()
                        self._proc.wait(timeout=3)
            except OSError:
                pass
            self._proc = None
        shutil.rmtree(self._user_data_dir, ignore_errors=True)
