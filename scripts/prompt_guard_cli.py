#!/usr/bin/env python3
"""CLI for deterministic Clean-Room delegation prompt hygiene linting (ux.py guard-prompt)."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
SKILL_ROOT = SCRIPT_DIR.parent
for _p in (str(SKILL_ROOT), str(SCRIPT_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from ui_ux_walkthrough.domain import lint_delegation_prompt  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="ux.py guard-prompt",
        description="Audit an orchestrator delegation prompt for Clean-Room leakage, code internals, or leading bias.",
    )
    parser.add_argument(
        "target",
        help="Path to delegation prompt file (Markdown/text), or '-' to read from stdin",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Exit non-zero (1) if any P0 or P1 leakage violation is detected",
    )
    parser.add_argument("--json", action="store_true", help="Emit JSON report")
    args = parser.parse_args(argv)

    if args.target == "-":
        text = sys.stdin.read()
    else:
        p = Path(args.target)
        if not p.is_file():
            print(f"File not found: {p}", file=sys.stderr)
            return 2
        text = p.read_text(encoding="utf-8")

    report = lint_delegation_prompt(text)
    data = report.to_dict()
    if args.json:
        print(json.dumps(data, ensure_ascii=False, indent=2))
    else:
        s = report.summary
        status = "CLEAN" if report.clean else "LEAKY"
        print(
            f"[PROMPT-GUARD] {status} | score={report.score}/100 | "
            f"violations={s['total']} (P0={s['p0']}, P1={s['p1']}, P2={s['p2']})"
        )
        for v in report.violations:
            print(f"  [{v.severity}] L{v.line} {v.rule}: {v.message}")
            print(f"       match: {v.match!r}")
            print(f"       fix:   {v.suggestion}")
    if args.strict and not report.clean:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
