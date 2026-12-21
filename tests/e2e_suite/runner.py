"""CLI runner, tier selector, and JSON reporter for tests/e2e_suite."""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import unittest
from pathlib import Path
from typing import Any

from . import harness

TIER_MODULES: dict[str, str] = {
    "1": "tests.e2e_suite.tier1_features",
    "2": "tests.e2e_suite.tier2_boundaries",
    "3": "tests.e2e_suite.tier3_cross_feature",
    "4": "tests.e2e_suite.tier4_workflows",
    "5": "tests.e2e_suite.tier5_hardening",
}


class _TrackingResult(unittest.TextTestResult):
    """Captures per-test outcome, duration, and milestone tag alongside standard output."""

    def __init__(self, stream: Any, descriptions: bool, verbosity: int) -> None:
        super().__init__(stream, descriptions, verbosity)
        self.records: list[dict[str, Any]] = []
        self._start_times: dict[str, float] = {}

    def _meta(self, test: unittest.TestCase) -> tuple[str, str]:
        tid = test.id()
        method_name = getattr(test, "_testMethodName", "")
        method = getattr(test, method_name, None)
        tag = getattr(method, "_milestone_target", "baseline") if method else "baseline"
        tier = "unknown"
        for k, mod in TIER_MODULES.items():
            if tid.startswith(mod):
                tier = f"tier{k}"
                break
        return tier, tag

    def startTest(self, test: unittest.TestCase) -> None:
        self._start_times[test.id()] = time.monotonic()
        super().startTest(test)

    def _record(self, test: unittest.TestCase, status: str, message: str = "") -> None:
        tid = test.id()
        t0 = self._start_times.pop(tid, time.monotonic())
        elapsed = round((time.monotonic() - t0) * 1000.0, 2)
        tier, tag = self._meta(test)
        self.records.append(
            {
                "id": tid,
                "tier": tier,
                "milestone_tag": tag,
                "status": status,
                "duration_ms": elapsed,
                "message": message,
            }
        )

    def addSuccess(self, test: unittest.TestCase) -> None:
        super().addSuccess(test)
        self._record(test, "passed")

    def addFailure(self, test: unittest.TestCase, err: Any) -> None:
        super().addFailure(test, err)
        self._record(test, "failed", str(err[1]))

    def addError(self, test: unittest.TestCase, err: Any) -> None:
        super().addError(test, err)
        self._record(test, "error", str(err[1]))

    def addSkip(self, test: unittest.TestCase, reason: str) -> None:
        super().addSkip(test, reason)
        self._record(test, "skipped", reason)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python3 -m tests.e2e_suite",
        description="Run Avartan opaque-box 4-tier E2E and Headless Chrome 159 verification suite.",
    )
    parser.add_argument(
        "--tier",
        choices=["1", "2", "3", "4", "5", "all"],
        default="all",
        help="Select test tier to run (default: all)",
    )
    parser.add_argument(
        "--base-url",
        default="",
        help="Optional live server base URL (e.g. http://localhost:8080). Omit for isolated ephemeral server.",
    )
    parser.add_argument(
        "--skip-browser",
        action="store_true",
        help="Skip Headless Chrome 159 browser tests.",
    )
    parser.add_argument(
        "--target-milestone",
        choices=["all", "baseline"],
        default="all",
        help="Run all milestone checks or baseline-only checks (default: all).",
    )
    parser.add_argument(
        "--json-report",
        default="",
        help="Write machine-readable JSON test summary to PATH.",
    )
    parser.add_argument(
        "-v",
        "--verbose",
        action="store_true",
        help="Verbose unittest output.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    # Configure environment for test modules & clean any prior target
    harness.reset_target()
    if args.base_url:
        os.environ["AVARTAN_E2E_BASE_URL"] = args.base_url.strip()
    else:
        os.environ.pop("AVARTAN_E2E_BASE_URL", None)

    if args.skip_browser:
        os.environ["AVARTAN_E2E_SKIP_BROWSER"] = "1"
    else:
        os.environ.pop("AVARTAN_E2E_SKIP_BROWSER", None)

    os.environ["AVARTAN_E2E_TARGET_MILESTONE"] = args.target_milestone

    loader = unittest.TestLoader()
    suite = unittest.TestSuite()
    selected = ["1", "2", "3", "4", "5"] if args.tier == "all" else [args.tier]
    for k in selected:
        suite.addTests(loader.loadTestsFromName(TIER_MODULES[k]))

    verbosity = 2 if args.verbose else 1
    runner = unittest.TextTestRunner(
        stream=sys.stdout,
        verbosity=verbosity,
        resultclass=_TrackingResult,
    )

    t0 = time.monotonic()
    try:
        result: _TrackingResult = runner.run(suite)  # type: ignore[assignment]
    finally:
        harness.reset_target()
    total_ms = round((time.monotonic() - t0) * 1000.0, 2)

    passed_cnt = sum(1 for r in result.records if r["status"] == "passed")
    failed_cnt = len(result.failures)
    error_cnt = len(result.errors)
    skipped_cnt = len(result.skipped)

    report = {
        "status": "passed" if result.wasSuccessful() else "failed",
        "tier": args.tier,
        "target_milestone": args.target_milestone,
        "mode": "external" if args.base_url else "ephemeral",
        "base_url": args.base_url or "ephemeral://127.0.0.1",
        "skip_browser": bool(args.skip_browser),
        "total_run": result.testsRun,
        "passed": passed_cnt,
        "failed": failed_cnt,
        "errors": error_cnt,
        "skipped": skipped_cnt,
        "duration_ms": total_ms,
        "tests": result.records,
    }

    if args.json_report:
        out_path = Path(args.json_report)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    return 0 if result.wasSuccessful() else 1
