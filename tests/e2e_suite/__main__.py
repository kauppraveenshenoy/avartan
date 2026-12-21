"""Module entrypoint for `python3 -m tests.e2e_suite`."""

from __future__ import annotations

import sys

from .runner import main

if __name__ == "__main__":
    raise SystemExit(main())
