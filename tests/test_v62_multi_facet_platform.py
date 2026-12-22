"""Regression tests for v6.2 Multi-Facet Review Architecture, Maturity, and Elevations."""

from __future__ import annotations

import importlib.util
import json
import sys
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = REPO_ROOT / "scripts"
for _p in (str(REPO_ROOT), str(SCRIPTS_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from ui_ux_walkthrough.domain import PLATFORM_VERSION  # noqa: E402


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS_DIR / filename)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class TestV62MultiFacetPlatform(unittest.TestCase):
    def test_knowledge_six_dimensions_six_facets_and_lint(self) -> None:
        self.assertEqual(PLATFORM_VERSION, "6.3.0")
        kr = _load("knowledge_registry", "knowledge_registry.py")
        reg = kr.load_registry()
        lint = reg.lint_knowledge()
        self.assertEqual(lint["errors"], [])
        self.assertEqual(lint["counts"]["dimensions"], 6)
        self.assertEqual(lint["counts"]["facets"], 6)
        self.assertGreaterEqual(lint["counts"]["tactics"], 26)
        self.assertIn("product_completeness", reg.dimensions)
        self.assertIn("scenario_completeness", reg.facets)
        self.assertIn("craft_media_motion", reg.facets)

    def test_single_and_multi_agent_dispatch_plan(self) -> None:
        kr = _load("knowledge_registry", "knowledge_registry.py")
        reg = kr.load_registry()

        single_plan = reg.plan_dispatch("operate", dispatch_mode="single")
        self.assertEqual(single_plan["dispatch_mode"], "single")
        self.assertEqual(len(single_plan["assignments"]), 1)
        self.assertEqual(single_plan["assignments"][0]["role"], "comprehensive_ux_reviewer")
        self.assertGreaterEqual(len(single_plan["assignments"][0]["facets"]), 6)

        multi_plan = reg.plan_dispatch(
            "persuade",
            facets=["scenario_completeness", "craft_media_motion"],
            dispatch_mode="multi",
        )
        self.assertEqual(multi_plan["dispatch_mode"], "multi")
        self.assertEqual(len(multi_plan["assignments"]), 2)
        roles = [a["role"] for a in multi_plan["assignments"]]
        self.assertEqual(roles, ["product_completeness_reviewer", "craft_visual_reviewer"])

    def test_maturity_and_elevations_validation_aggregation_and_brief(self) -> None:
        rev = _load("review_hub", "review_hub.py")
        schema_mod = _load("schema_hub", "schema_hub.py")

        s = schema_mod.build_schema("review")
        self.assertIn("maturity", s["properties"])
        self.assertIn("elevations", s["properties"])
        self.assertIn("product_completeness", s["properties"]["context"]["properties"]["dimensions"]["items"]["enum"])

        r1 = {
            "schema": "ui-review-record/v6",
            "review_id": "r-comp",
            "author": {"agent_id": "agent-comp", "role": "product_completeness_reviewer"},
            "context": {
                "surface_mode": "operate",
                "facets": ["scenario_completeness"],
                "dimensions": ["product_completeness"],
            },
            "maturity": {
                "overall": "toy",
                "summary": "Only happy path works; lacks undo and saved filters.",
                "toy_signals": ["Exposed raw JSON parameters", "No undo on delete"],
                "by_scene": {"home": "functional", "editor": "toy"},
            },
            "findings": [
                {
                    "id": "F-1",
                    "title": "Editor exposes raw JSON config instead of domain controls",
                    "severity": "P1",
                    "layer": "L1_mental_value",
                    "dimension": "product_completeness",
                    "tactic_id": "domain_abstraction_vs_tech_leak",
                    "root_cause_layer": "DomainModel",
                    "target": {"scene_id": "editor"},
                    "evidence": {"metrics": "3 raw JSON textareas in primary flow"},
                    "optimization": {"target_state": "Semantic presets with progressive disclosure"},
                    "reverse_check": {"verdict": "keep", "rationale": "Core commercial-grade gap"},
                }
            ],
            "elevations": [
                {
                    "id": "E-1",
                    "title": "Add floating quick-action bar and live preview micro-widget",
                    "category": "micro_widget",
                    "dimension": "interaction_experience",
                    "impact": "high",
                    "effort": "low",
                    "target": {"scene_id": "editor"},
                    "current_mediocrity": "Users open a heavy modal for every minor tweak.",
                    "proposed_upgrade": "Inline floating toolbar with 1-click presets and animated preview.",
                    "expected_gain": "Cuts iteration loop from 4 clicks to 1 click and elevates pro feel.",
                }
            ],
        }
        r2 = {
            "schema": "ui-review-record/v6",
            "review_id": "r-craft",
            "author": {"agent_id": "agent-craft", "role": "craft_visual_reviewer"},
            "context": {
                "surface_mode": "operate",
                "facets": ["craft_media_motion"],
                "dimensions": ["aesthetic_metaphor"],
            },
            "maturity": {"overall": "functional", "by_scene": {"home": "commercial"}},
            "elevations": [
                {
                    "id": "E-2",
                    "title": "Replace static feature list with 8-second looping micro-video demo",
                    "category": "media_asset",
                    "dimension": "aesthetic_metaphor",
                    "impact": "high",
                    "effort": "medium",
                    "target": {"scene_id": "home"},
                    "current_mediocrity": "Plain text bullet wall fails to convey live capability.",
                    "proposed_upgrade": "Auto-playing muted 8s interaction clip with crisp frame bezel.",
                    "expected_gain": "Immediate 3-second comprehension and commercial polish.",
                }
            ],
        }

        self.assertEqual(rev.validate_review(r1)["errors"], [])
        self.assertEqual(rev.validate_review(r2)["errors"], [])

        agg = rev.aggregate_reviews([{"doc": r1}, {"doc": r2}])
        self.assertEqual(agg["summary"]["maturity_overall"], "toy")
        self.assertEqual(agg["maturity"]["by_scene"]["home"], "functional")
        self.assertEqual(agg["maturity"]["by_scene"]["editor"], "toy")
        self.assertEqual(agg["summary"]["elevations_count"], 2)
        # High-impact low-effort elevation sorts first
        self.assertEqual(agg["elevations"][0]["elevation_id"], "E-1")

        md = rev.render_optimization_brief_markdown(agg)
        self.assertIn("High-Leverage Product Elevations", md)
        self.assertIn("micro_widget", md)
        self.assertIn("media_asset", md)

    def test_post_dispatch_review_quality_audit_and_intent_hub_integration(self) -> None:
        import tempfile

        rev = _load("review_hub", "review_hub.py")
        intent = _load("intent_hub", "intent_hub.py")
        brief_mod = _load("compile_brief", "compile-brief.py")
        yaml_util = _load("yaml_util", "_yaml_util.py")

        # 1. Weak / leaky subagent review must be graded 'rework' with actionable rework_prompt
        bad_review = {
            "schema": "ui-review-record/v6",
            "review_id": "bad-r1",
            "author": {"agent_id": "lazy-agent", "role": "craft_visual_reviewer"},
            "context": {"surface_mode": "persuade", "dimensions": ["aesthetic_metaphor"]},
            "findings": [
                {
                    "id": "F-1",
                    "title": "src/Hero.tsx looks slightly off",
                    "severity": "P1",
                    "layer": "L3_interaction_craft",
                    "dimension": "aesthetic_metaphor",
                    "root_cause_layer": "Style",
                    "target": {"scene_id": "home"},
                    "evidence": {"screenshots": ["shot.png"]},
                    "optimization": {"target_state": "Make it better"},
                    "reverse_check": {"verdict": "keep"},
                }
            ],
        }
        qa_bad = rev.evaluate_review_quality(
            bad_review,
            assigned_dimensions=["aesthetic_metaphor", "product_completeness"],
            assigned_facets=["craft_media_motion", "scenario_completeness"],
        )
        self.assertFalse(qa_bad["passed"])
        self.assertEqual(qa_bad["grade"], "rework")
        self.assertIn("rework", qa_bad["rework_prompt"])
        codes = {it["code"] for it in qa_bad["issues"]}
        self.assertIn("clean_room_source_path_leak", codes)
        self.assertIn("missing_maturity_assessment", codes)
        self.assertIn("missed_assigned_dimensions", codes)

        # 2. High-quality review passes audit and flows into intent_hub context/submit/verify
        good_review = {
            "schema": "ui-review-record/v6",
            "review_id": "good-r1",
            "author": {"agent_id": "pro-agent", "role": "craft_visual_reviewer"},
            "context": {
                "surface_mode": "persuade",
                "facets": ["craft_media_motion"],
                "dimensions": ["aesthetic_metaphor"],
                "persona": {"persona_id": "first_visitor", "journey_stage": "discover", "proficiency": "first_time"},
            },
            "maturity": {"overall": "functional", "summary": "Clean layout but static", "by_scene": {"home": "functional"}},
            "layer_verdicts": {
                "L1_mental_value": {"status": "pass", "summary": "Clear value"},
                "L3_interaction_craft": {"status": "warn", "summary": "Needs live media"},
            },
            "findings": [
                {
                    "id": "F-1",
                    "title": "Hero lacks live visual proof",
                    "severity": "P1",
                    "layer": "L3_interaction_craft",
                    "dimension": "aesthetic_metaphor",
                    "tactic_id": "media_asset_richness_fidelity",
                    "root_cause_layer": "Narrative",
                    "target": {"scene_id": "home"},
                    "evidence": {"frame_refs": ["F-01"], "screenshots": ["hero.png"], "metrics": "0% visual proof"},
                    "diagnosis": {"user_mindset": "First visit", "gap": "Text wall", "root_cause": "No product media"},
                    "optimization": {"target_state": "Add 8s looping clip", "verification_criteria": "Clip visible above fold"},
                    "reverse_check": {"verdict": "keep", "rationale": "Builds trust without clutter"},
                }
            ],
            "elevations": [
                {
                    "id": "E-1",
                    "title": "Embed interactive hero micro-video",
                    "category": "media_asset",
                    "dimension": "aesthetic_metaphor",
                    "impact": "high",
                    "effort": "medium",
                    "target": {"scene_id": "home"},
                    "current_mediocrity": "Static text block",
                    "proposed_upgrade": "8s looping product clip",
                    "expected_gain": "Commercial-grade first impression",
                }
            ],
        }
        qa_good = rev.evaluate_review_quality(
            good_review,
            assigned_dimensions=["aesthetic_metaphor"],
            assigned_facets=["craft_media_motion"],
        )
        self.assertTrue(qa_good["passed"])
        self.assertGreaterEqual(qa_good["score"], 85)
        self.assertEqual(qa_good["grade"], "excellent")

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            exp = root / ".pm" / "experiments"
            exp.mkdir(parents=True)
            ont = {
                "version": 3,
                "schema": "ui-scene-graph/v2",
                "app_name": "Test App",
                "surface_mode": "persuade",
                "scenes": [{"id": "home", "name": "Home", "kind": "primary_scene", "status": "audited", "components": []}],
            }
            (root / ".pm" / "ux-scene-graph.yaml").write_text(yaml_util.dump_yaml(ont) + "\n", encoding="utf-8")
            rpath = exp / "good-review.yaml"
            rpath.write_text(yaml_util.dump_yaml(good_review) + "\n", encoding="utf-8")

            ctx = intent.build_context(root, facets=["craft_media_motion"], dispatch_mode="single")
            self.assertEqual(ctx["status"]["maturity_overall"], "functional")
            self.assertEqual(ctx["status"]["elevations_count"], 1)
            self.assertEqual(ctx["review_plan"]["dispatch_plan"]["dispatch_mode"], "single")

            sub = intent.submit_artifacts(root, review_files=[str(rpath)])
            self.assertTrue(sub["ok"])
            self.assertEqual(sub["rework_required"], [])
            self.assertEqual(sub["reviews_validated"][0]["quality"]["grade"], "excellent")

            ver = intent.verify_project(root)
            self.assertEqual(ver["gates"]["maturity_overall"], "functional")
            self.assertEqual(ver["gates"]["elevations_count"], 1)
            self.assertEqual(ver["gates"]["rework_reviews"], 0)

            p2 = brief_mod.compile_brief(
                ont=ont,
                track="spine",
                scenes=ont["scenes"],
                url="http://127.0.0.1:8080/",
                data_summary="real data",
                out_dir=str(exp),
                run_name="r1",
                viewports="1440x900",
                ont_path=str(root / ".pm" / "ux-scene-graph.yaml"),
                phase="diagnose",
                surface_mode="persuade",
                facets=["craft_media_motion"],
                role="craft_visual_reviewer",
            )
            self.assertIn("成熟度标尺", p2)
            self.assertIn("ux.py review audit", p2)


if __name__ == "__main__":
    unittest.main()
