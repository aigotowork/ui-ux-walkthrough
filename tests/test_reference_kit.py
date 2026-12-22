"""Integration tests for the embedded reference_kit (taste, kit, dissect) via scripts/ux.py."""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
UX_PY = REPO_ROOT / "scripts" / "ux.py"
REF_KIT = REPO_ROOT / "reference_kit"


class ReferenceKitIntegrationTests(unittest.TestCase):
    def test_no_hardcoded_user_home_paths(self) -> None:
        for p in REF_KIT.rglob("*"):
            if p.is_file() and p.suffix in {".py", ".mjs", ".json", ".ts", ".css"}:
                text = p.read_text(encoding="utf-8")
                self.assertNotIn("/home/long", text, f"Hardcoded user path leaked in {p}")

    def test_ux_taste_validate_and_brief_budget(self) -> None:
        res = subprocess.run(
            [sys.executable, str(UX_PY), "taste", "validate"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(res.returncode, 0, res.stderr + res.stdout)
        self.assertIn("OK: judgment system", res.stdout)

        brief_res = subprocess.run(
            [
                sys.executable,
                str(UX_PY),
                "taste",
                "compile-brief",
                "--archetype",
                "product-launch-site",
                "--archetype",
                "operational-workbench",
                "--max-ap",
                "6",
                "--max-up",
                "6",
                "--json",
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(brief_res.returncode, 0, brief_res.stderr)
        brief = json.loads(brief_res.stdout)
        self.assertLessEqual(len(brief["anti_patterns"]), 6)
        self.assertLessEqual(len(brief["upgrade_patterns"]), 6)
        self.assertIn("metabolism_budget", brief)

    def test_ux_kit_strict_archetype_isolation_and_compile(self) -> None:
        # Missing archetype emits explicit coverage_gaps instead of cross-category backfill
        gap_res = subprocess.run(
            [
                sys.executable,
                str(UX_PY),
                "kit",
                "compile",
                "--archetype",
                "creation-studio",
                "--expectation",
                "editorial-light-craft",
                "--format",
                "json",
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(gap_res.returncode, 0, gap_res.stderr)
        gap_kit = json.loads(gap_res.stdout)
        self.assertEqual(gap_kit["prescribed_slices"], [])
        self.assertTrue(gap_kit["coverage_gaps"])

        # Covered archetype (operational-workbench) compiles under 3000 tokens with real CSS/TS primitives
        wb_res = subprocess.run(
            [
                sys.executable,
                str(UX_PY),
                "kit",
                "compile",
                "--archetype",
                "operational-workbench",
                "--expectation",
                "calm-high-density-pro",
                "--target",
                "DemoOps",
                "--format",
                "json",
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(wb_res.returncode, 0, wb_res.stderr)
        wb_kit = json.loads(wb_res.stdout)
        self.assertGreaterEqual(len(wb_kit["prescribed_slices"]), 2)
        self.assertLessEqual(wb_kit["estimated_tokens"], 3000)
        self.assertIn("grid-template-columns", wb_kit["markdown"])
        self.assertIn("DO NOT COPY", wb_kit["markdown"])

    def test_ux_dissect_help_works(self) -> None:
        res = subprocess.run(
            [sys.executable, str(UX_PY), "dissect", "--help"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(res.returncode, 0, res.stderr + res.stdout)
        self.assertIn("capture_dissection.mjs", res.stdout)


if __name__ == "__main__":
    unittest.main()
