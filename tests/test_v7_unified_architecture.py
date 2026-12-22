"""Regression & contract tests for ui-ux-walkthrough v7 unified package architecture.

Verifies:
1. Direct Python library API (no importlib/sys.path hacks): TasteEngine, KitCompiler, Pydantic v2 models.
2. Read-Only Seed vs Mutable State isolation (mutations never touch ui_ux_walkthrough/data/).
3. Live Draft 2020-12 JSON Schema generation from Pydantic v2 models (`schema taste|kit|all`).
4. Strict archetype isolation, surface_mode bridging, and <3000-token Design Kit compilation.
5. Ledger metabolism Top-6 anti-dilution budget & noisy rule demotion.
6. Modular Node dissector (`dissector/{browser,motion,capture}.mjs`) + TypeScript primitives check.
7. Zero hardcoded local user paths anywhere in `ui_ux_walkthrough/` or `dissector/`.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ui_ux_walkthrough import (  # noqa: E402
    BUILTIN_DATA_DIR,
    DesignKit,
    KitCompiler,
    TasteEngine,
    VerdictReport,
    __version__,
)
from ui_ux_walkthrough.domain import (  # noqa: E402
    default_expectation_for_surface,
    resolve_archetypes_for_surface,
)

UX_PY = REPO_ROOT / "scripts" / "ux.py"
PKG_DIR = REPO_ROOT / "ui_ux_walkthrough"
DISSECTOR_DIR = REPO_ROOT / "dissector"


class TestV7UnifiedArchitecture(unittest.TestCase):
    def test_version_and_no_legacy_reference_kit(self) -> None:
        self.assertEqual(__version__, "7.0.0")
        self.assertFalse((REPO_ROOT / "reference_kit").exists(), "Legacy reference_kit/ directory must be removed")

    def test_no_hardcoded_user_paths(self) -> None:
        for base in (PKG_DIR, DISSECTOR_DIR):
            for p in base.rglob("*"):
                if p.is_file() and p.suffix in {".py", ".mjs", ".json", ".ts", ".css"}:
                    text = p.read_text(encoding="utf-8")
                    self.assertNotIn("/home/long", text, f"Hardcoded user path leaked in {p}")

    def test_direct_python_api_and_readonly_seed_isolation(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            state_dir = Path(td) / "state"
            eng = TasteEngine(state_dir=state_dir)
            errors, counts = eng.validate()
            self.assertEqual(errors, [])
            self.assertEqual(counts["archetypes"], 10)
            self.assertGreaterEqual(counts["anti_patterns"], 19)
            self.assertGreaterEqual(counts["upgrade_patterns"], 22)

            # Mutating operations write ONLY to state_dir, never to BUILTIN_DATA_DIR
            seed_before = {p.name: p.stat().st_mtime_ns for p in BUILTIN_DATA_DIR.glob("*.json")}
            cal = eng.add_calibration("DemoApp", "D3", "overestimate", "Header chrome too noisy", ["operational-workbench"])
            self.assertEqual(cal.id, "CAL-0001")
            met = eng.record_metabolism("AP-CARD-SOUP", "dismissed")
            self.assertEqual(met["metabolism"]["dismissed_count"], 1)

            kc = KitCompiler(state_dir=state_dir, taste_engine=eng)
            kit = kc.compile(
                archetypes=["operational-workbench"],
                expectation_id="calm-high-density-pro",
                target_name="DemoOps",
                record_usage=True,
            )
            self.assertIsInstance(kit, DesignKit)
            self.assertGreaterEqual(len(kit.prescribed_slices), 2)
            self.assertLessEqual(kit.estimated_tokens, 3000)
            self.assertIn("grid-template-columns", kit.markdown)
            self.assertIn("DO NOT COPY", kit.markdown)
            self.assertTrue((state_dir / "slice-usage.json").exists())
            self.assertTrue((state_dir / "taste-calibrations.jsonl").exists())
            self.assertTrue((state_dir / "metabolism.json").exists())

            seed_after = {p.name: p.stat().st_mtime_ns for p in BUILTIN_DATA_DIR.glob("*.json")}
            self.assertEqual(seed_before, seed_after, "Seed data directory must remain strictly read-only")

    def test_strict_category_isolation_and_surface_bridge(self) -> None:
        self.assertEqual(resolve_archetypes_for_surface("persuade"), ["product-launch-site"])
        self.assertEqual(resolve_archetypes_for_surface("operate", "agent_chat_workspace"), ["ai-copilot-workspace"])
        self.assertEqual(default_expectation_for_surface("operate"), "calm-high-density-pro")

        with tempfile.TemporaryDirectory() as td:
            kc = KitCompiler(state_dir=Path(td))
            gap_kit = kc.compile(archetypes=["creation-studio"], expectation_id="editorial-light-craft")
            self.assertEqual(gap_kit.prescribed_slices, [])
            self.assertTrue(gap_kit.coverage_gaps)
            self.assertEqual(gap_kit.coverage_gaps[0].archetype, "creation-studio")

            bridged = kc.compile(surface_mode="operate", target_name="BridgeOps")
            self.assertEqual(bridged.archetypes, ["operational-workbench"])
            self.assertGreaterEqual(len(bridged.prescribed_slices), 2)

    def test_metabolism_demotes_noisy_rule_under_top_k_budget(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            eng = TasteEngine(state_dir=Path(td))
            for _ in range(4):
                eng.record_metabolism("AP-RAW-NUMBER-WALL", "dismissed")
            brief = eng.compile_brief(["operational-workbench", "analytics-dashboard"], max_ap=6, max_up=6)
            ap_ids = [e["id"] for e in brief["anti_patterns"]]
            self.assertLessEqual(len(ap_ids), 6)
            self.assertNotIn("AP-RAW-NUMBER-WALL", ap_ids[:2])

    def test_pydantic_live_json_schemas_and_typer_cli(self) -> None:
        taste_schemas = TasteEngine.json_schemas()
        kit_schemas = KitCompiler.json_schemas()
        self.assertIn("verdict", taste_schemas)
        self.assertIn("properties", taste_schemas["verdict"])
        self.assertIn("design_kit", kit_schemas)
        self.assertEqual(VerdictReport.model_json_schema()["title"], "VerdictReport")

        with tempfile.TemporaryDirectory() as td:
            env = {**os.environ, "UX_WALKTHROUGH_STATE_DIR": td}
            for args, expected in (
                (["--version"], "ui-ux-walkthrough 7.0.0"),
                (["taste", "validate"], "OK: judgment system v7"),
                (["kit", "list-slices"], "workbench-master-detail-queue"),
                (["schema", "taste"], "VerdictReport"),
                (["schema", "kit"], "DesignKit"),
                (["dissect", "--help"], "ux-walkthrough dissect"),
            ):
                res = subprocess.run(
                    [sys.executable, str(UX_PY), *args],
                    capture_output=True,
                    text=True,
                    env=env,
                    check=False,
                )
                self.assertEqual(res.returncode, 0, f"{args}: {res.stderr}\n{res.stdout}")
                self.assertIn(expected, res.stdout)

            bad = subprocess.run(
                [sys.executable, str(UX_PY), "nonexistent-cmd"],
                capture_output=True,
                text=True,
                env=env,
                check=False,
            )
            self.assertEqual(bad.returncode, 2)
            self.assertNotIn("Traceback", bad.stderr)

            ctx_res = subprocess.run(
                [sys.executable, str(UX_PY), "context", "--project-dir", str(REPO_ROOT / "examples" / "minimal"), "--json"],
                capture_output=True,
                text=True,
                env=env,
                check=False,
            )
            self.assertEqual(ctx_res.returncode, 0, ctx_res.stderr)
            import json
            ctx_payload = json.loads(ctx_res.stdout)
            self.assertIn("design_kit_recommendation", ctx_payload)
            self.assertTrue(ctx_payload["design_kit_recommendation"]["recommended_slices"])

    def test_dissector_syntax_and_ts_primitives_typecheck(self) -> None:
        for mjs in sorted(DISSECTOR_DIR.glob("*.mjs")):
            res = subprocess.run(["node", "--check", str(mjs)], capture_output=True, text=True, check=False)
            self.assertEqual(res.returncode, 0, f"node --check failed for {mjs}: {res.stderr}")

        tsc = shutil.which("tsc")
        if tsc:
            ts_files = [str(p) for p in sorted((BUILTIN_DATA_DIR / "primitives").glob("*.ts"))]
            res = subprocess.run(
                [tsc, "--noEmit", "--target", "es2022", "--module", "esnext", "--lib", "es2022,dom", *ts_files],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(res.returncode, 0, f"tsc failed on primitives: {res.stdout}\n{res.stderr}")


if __name__ == "__main__":
    unittest.main()
