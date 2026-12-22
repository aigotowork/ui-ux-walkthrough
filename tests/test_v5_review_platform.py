#!/usr/bin/env python3
"""Regression & contract test suite for ui-ux-walkthrough v5 multi-agent review platform."""

from __future__ import annotations

import importlib.util
import json
import sys
import tempfile
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

SKILL_ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = SKILL_ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS_DIR / filename)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


kn_mod = _load("knowledge_registry", "knowledge_registry.py")
rev_mod = _load("review_hub", "review_hub.py")
ont_mod = _load("validate_ontology", "validate-ontology.py")
brief_mod = _load("compile_brief", "compile-brief.py")
atlas_mod = _load("serve_atlas", "serve-atlas.py")
ux_mod = _load("ux_cli", "ux.py")
yaml_util = _load("yaml_util", "_yaml_util.py")


def _sample_prd() -> dict:
    return {
        "group": "ux-site",
        "version": "1.0",
        "summary": "Official landing page for UX Walkthrough platform",
        "journeys": ["First-time visitor evaluates value and copies CLI install command"],
        "screens": [
            {
                "screen_id": "landing-home",
                "title": "Landing Home",
                "route": "/",
                "role": "anchor",
                "ux_scene_id": "landing_home",
                "states": ["default", "empty"],
                "key_blocks": ["hero", "proof-gallery", "cta-install"],
            }
        ],
    }


def _sample_persuade_ontology() -> dict:
    return {
        "version": 3,
        "app_name": "UX Platform Site",
        "app_url": "http://127.0.0.1:4173/",
        "surface_mode": "persuade",
        "prd_path": ".pm/prd.json",
        "scenes": [
            {
                "id": "landing_home",
                "name": "官网首页",
                "kind": "primary_scene",
                "surface_mode": "persuade",
                "prd_screen_id": "landing-home",
                "parent_id": None,
                "depth": 0,
                "status": "unvisited",
                "hosts_needs": [
                    {"id": "grasp_value", "role": "primary", "summary": "3 秒理解产品价值并决定试用"},
                ],
                "patterns": ["empty_and_edge_state"],
                "components": [
                    {
                        "id": "hero",
                        "name": "首屏英雄区",
                        "role": "content_hero",
                        "prominence": "primary",
                        "affordances": [
                            {
                                "ux_id": "landing_home.hero.start_cta",
                                "label": "立即开始",
                                "action_type": "navigate",
                                "disclosure": "always_visible",
                            }
                        ],
                    }
                ],
            }
        ],
        "transitions": [],
    }


def _sample_review(
    *,
    review_id: str,
    agent_id: str,
    role: str,
    sentiment: str = "friction",
    dimension: str = "commercial_conversion",
    severity: str = "P0",
    verdict: str = "keep",
    screenshot: str = ".pm/experiments/shots/hero.png",
) -> dict:
    return {
        "version": 1,
        "schema": "ui-review-record/v5",
        "review_id": review_id,
        "project_id": "ux-site",
        "created_at": "2026-12-21",
        "author": {"agent_id": agent_id, "role": role, "perspective": "Visitor perspective"},
        "context": {
            "surface_mode": "persuade",
            "selection_mode": "user_directed",
            "dimensions": [dimension, "information_architecture"],
            "focus": ["conversion"],
            "target_scenes": ["landing_home"],
            "trace_refs": ["site-spine"],
            "prd_path": ".pm/prd.json",
        },
        "layer_verdicts": {
            "L1_mental_value": {"status": "fail", "summary": "Value hook unclear"},
            "L2_structure_flow": {"status": "warn", "summary": "Proof comes too late"},
            "L3_interaction_craft": {"status": "pass", "summary": "Interactions clean"},
        },
        "annotations": [
            {
                "id": "A-01",
                "target": {"kind": "scene", "ref": "landing_home", "frame_id": "F-01", "bbox": [0.05, 0.05, 0.9, 0.3]},
                "dimension": dimension,
                "sentiment": sentiment,
                "tags": ["hero_value_unclear", "cta_buried"],
                "note": "Hero leads with jargon instead of user value.",
            }
        ],
        "findings": [
            {
                "id": f"F-{agent_id}",
                "title": "Hero lacks 3s value hook",
                "severity": severity,
                "layer": "L1_mental_value",
                "dimension": dimension,
                "root_cause_layer": "Narrative",
                "tactic_id": "hero_3s_value_hook",
                "target": {"scene_id": "landing_home", "component_id": "hero", "prd_screen_id": "landing-home"},
                "evidence": {"frame_refs": ["F-01"], "screenshots": [screenshot], "metrics": "0/1 grasped value"},
                "prd_alignment": {"status": "prd_flaw", "prd_screen_id": "landing-home", "note": "PRD hero lacks outcome"},
                "diagnosis": {"user_mindset": "Evaluating tool", "gap": "Jargon first", "root_cause": "Internal framing"},
                "optimization": {
                    "target_state": "Outcome headline + live proof + single CTA",
                    "fix_scope": ["prd", "copy", "layout"],
                    "verification_criteria": "3s comprehension test passes",
                },
                "reverse_check": {"verdict": verdict, "rationale": "Improves conversion without hurting docs"},
            }
        ],
        "prd_feedback": [
            {
                "id": "PF-01",
                "prd_screen_id": "landing-home",
                "journey": "First-time visitor adoption",
                "issue_type": "conversion_gap",
                "summary": "Missing concrete proof block before install CTA.",
                "evidence_refs": [f"F-{agent_id}"],
                "suggested_prd_change": "Add proof-gallery above fold in PRD.",
            }
        ],
    }


class TestV5ExperienceLibraryAndBrief(unittest.TestCase):
    def test_knowledge_registry_resolves_modes_focus_and_prd(self):
        reg = kn_mod.load_registry()
        self.assertEqual(reg.valid_mode_ids(), {"operate", "persuade", "experience", "read"})
        self.assertGreaterEqual(len(reg.dimensions), 6)

        op = reg.resolve("operate", has_prd=False)
        self.assertEqual(op["selection_mode"], "agent_selected")
        op_tids = {t["id"] for t in op["tactics"]}
        self.assertIn("high_freq_x10_cost", op_tids)
        self.assertNotIn("prd_implementation_alignment", op_tids)

        per = reg.resolve("persuade", focus=["info-efficiency"], has_prd=True)
        self.assertEqual(per["selection_mode"], "user_directed")
        per_tids = {t["id"] for t in per["tactics"]}
        self.assertIn("hero_3s_value_hook", per_tids)
        self.assertIn("info_density_signal_ratio", per_tids)
        self.assertIn("prd_implementation_alignment", per_tids)
        self.assertNotIn("high_freq_x10_cost", per_tids)

        with self.assertRaises(ValueError):
            reg.resolve("operate", dimensions=["nonexistent_dim"])

    def test_ontology_accepts_and_validates_surface_mode_and_prd_links(self):
        ont = _sample_persuade_ontology()
        res = ont_mod.validate(ont)
        self.assertEqual(res["errors"], [])

        bad = json.loads(json.dumps(ont))
        bad["surface_mode"] = "invalid_mode"
        bad["scenes"][0]["surface_mode"] = "bogus"
        res_bad = ont_mod.validate(bad)
        self.assertEqual(len(res_bad["errors"]), 2)

    def test_compile_brief_respects_surface_mode_prd_and_phase_isolation(self):
        ont = _sample_persuade_ontology()
        with tempfile.TemporaryDirectory() as tmp:
            prd_file = Path(tmp) / "prd.json"
            prd_file.write_text(json.dumps(_sample_prd()), encoding="utf-8")

            p1 = brief_mod.compile_brief(
                ont=ont,
                track="spine",
                scenes=ont["scenes"],
                url=ont["app_url"],
                data_summary="Live landing page",
                out_dir=".pm/experiments",
                run_name="site-run",
                viewports="1440x900, 390x844",
                ont_path=".pm/ux-scene-graph.yaml",
                phase="explore",
                prd_path=str(prd_file),
                role="conversion_critic",
            )
            self.assertIn("surface_mode=persuade", p1)
            self.assertIn("3 秒第一理解", p1)
            self.assertNotIn("×5~×10", p1)
            self.assertNotIn("hero_3s_value_hook", p1)

            p2 = brief_mod.compile_brief(
                ont=ont,
                track="spine",
                scenes=ont["scenes"],
                url=ont["app_url"],
                data_summary="Live landing page",
                out_dir=".pm/experiments",
                run_name="site-run",
                viewports="1440x900, 390x844",
                ont_path=".pm/ux-scene-graph.yaml",
                phase="diagnose",
                focus=["conversion"],
                prd_path=str(prd_file),
                role="conversion_critic",
            )
            self.assertIn("Pass A", p2)
            self.assertIn("hero_3s_value_hook", p2)
            self.assertIn("PRD Screen `landing-home`", p2)
            self.assertIn("site-run-conversion_critic-review.yaml", p2)


class TestV5MultiAgentReviewHubAndAtlas(unittest.TestCase):
    def test_validate_and_aggregate_multi_agent_consensus_and_conflict(self):
        ont = _sample_persuade_ontology()
        prd = _sample_prd()
        r1 = _sample_review(review_id="rev-1", agent_id="agent-conv", role="conversion_critic", sentiment="friction", severity="P0")
        r2 = _sample_review(review_id="rev-2", agent_id="agent-brand", role="ux_reviewer", sentiment="positive", severity="P1")
        r3 = _sample_review(review_id="rev-3", agent_id="agent-noise", role="ux_reviewer", sentiment="question", severity="P2", verdict="reject")

        for r in (r1, r2, r3):
            v = rev_mod.validate_review(r, ontology=ont, prd=prd)
            self.assertEqual(v["errors"], [])

        agg = rev_mod.aggregate_reviews([{"file": "r1.yaml", "doc": r1}, {"file": "r2.yaml", "doc": r2}, {"file": "r3.yaml", "doc": r3}], ontology=ont, prd=prd)
        self.assertEqual(agg["summary"]["reviews_count"], 3)
        self.assertEqual(agg["summary"]["active_findings_count"], 2)
        self.assertGreaterEqual(agg["summary"]["consensus_count"], 1)
        self.assertGreaterEqual(agg["summary"]["conflict_count"], 1)
        self.assertEqual(agg["optimization_queue"][0]["severity"], "P0")
        self.assertTrue(agg["optimization_queue"][0]["consensus"])

        md = rev_mod.render_optimization_brief_markdown(agg)
        self.assertIn("[MULTI-AGENT CONSENSUS]", md)
        self.assertIn("PRD Feedback", md)
        self.assertIn("Multi-Agent Tensions / Conflicts", md)

    def test_validate_review_catches_missing_evidence_and_bad_schema(self):
        bad = {"schema": "wrong/v1", "findings": [{"id": "F-1", "title": "x", "severity": "P9", "layer": "bad", "dimension": "bad", "root_cause_layer": "bad", "target": {}, "evidence": {}, "optimization": {}, "reverse_check": {}}]}
        v = rev_mod.validate_review(bad)
        self.assertGreaterEqual(len(v["errors"]), 8)

    def test_atlas_exposes_reviews_prd_knowledge_and_allowlists_review_shots(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            pm = root / ".pm"
            exp = pm / "experiments"
            shots = exp / "shots"
            shots.mkdir(parents=True)
            shot_file = shots / "hero.png"
            shot_file.write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 16)

            (pm / "ux-scene-graph.yaml").write_text(yaml_util.dump_yaml(_sample_persuade_ontology()) + "\n", encoding="utf-8")
            (pm / "prd.json").write_text(json.dumps(_sample_prd()), encoding="utf-8")
            r1 = _sample_review(review_id="rev-1", agent_id="agent-conv", role="conversion_critic")
            (exp / "landing-conv-review.yaml").write_text(yaml_util.dump_yaml(r1) + "\n", encoding="utf-8")

            atlas_mod._ATLAS_CACHE.invalidate()
            server = ThreadingHTTPServer(("127.0.0.1", 0), atlas_mod.make_handler(project_dir=root))
            port = server.server_address[1]
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/atlas") as resp:
                    payload = json.loads(resp.read().decode("utf-8"))
                self.assertEqual(payload["reviews_aggregate"]["summary"]["reviews_count"], 1)
                self.assertEqual(payload["prd"]["group"], "ux-site")
                self.assertGreaterEqual(len(payload["knowledge"]["dimensions"]), 6)

                with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/image?path=.pm/experiments/shots/hero.png") as img_resp:
                    self.assertEqual(img_resp.status, 200)
            finally:
                server.shutdown()
                server.server_close()

    def test_ux_cli_dispatch_knowledge_and_review(self):
        self.assertEqual(ux_mod.main(["knowledge", "list"]), 0)
        self.assertEqual(ux_mod.main(["knowledge", "lint"]), 0)
        self.assertEqual(ux_mod.main(["knowledge", "resolve", "--mode", "persuade", "--page-role", "landing_hero", "--focus", "conversion"]), 0)
        self.assertEqual(ux_mod.main(["schema", "review"]), 0)
        self.assertEqual(ux_mod.main(["schema", "all"]), 0)
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "r1-review.yaml"
            p.write_text(yaml_util.dump_yaml(_sample_review(review_id="r1", agent_id="a1", role="ux_reviewer")) + "\n", encoding="utf-8")
            self.assertEqual(ux_mod.main(["review", "validate", str(p)]), 0)
            self.assertEqual(ux_mod.main(["review", "aggregate", str(p)]), 0)
            self.assertEqual(ux_mod.main(["review", "brief-export", str(p)]), 0)
            self.assertEqual(ux_mod.main(["review", "diff", str(p), str(p)]), 0)

    def test_m2_schema_prd_check_and_review_diff(self):
        schema_mod = _load("schema_hub", "schema_hub.py")
        prd_mod = _load("prd_check", "prd_check.py")

        rev_schema = schema_mod.build_schema("review")
        self.assertEqual(rev_schema["$schema"], "https://json-schema.org/draft/2020-12/schema")
        finding_props = rev_schema["properties"]["findings"]["items"]["properties"]
        self.assertIn("anyOf", finding_props["target"])
        self.assertIn("anyOf", finding_props["evidence"])
        self.assertIn("landing_hero", rev_schema["properties"]["context"]["properties"]["page_role"]["enum"])

        ont = _sample_persuade_ontology()
        prd = _sample_prd()
        r1 = _sample_review(review_id="r1", agent_id="a1", role="conversion_critic", severity="P0")
        prd_res = prd_mod.check_prd_alignment(ont, prd, [{"file": "r1.yaml", "doc": r1}])
        self.assertEqual(prd_res["errors"], [])
        self.assertEqual(prd_res["summary"]["coverage_pct"], 100.0)
        self.assertEqual(prd_res["summary"]["prd_feedback_count"], 1)

        # Cross-round diff: r1 has P0 finding, r2 resolves it and adds a new P2 finding
        r2 = _sample_review(review_id="r2", agent_id="a1", role="conversion_critic", severity="P2")
        r2["findings"][0]["tactic_id"] = "visual_rhythm_anti_slop"
        r2["findings"][0]["dimension"] = "aesthetic_metaphor"
        r2["findings"][0]["title"] = "Card grid monotony"
        diff_res = rev_mod.diff_reviews([{"doc": r1}], [{"doc": r2}])
        self.assertEqual(diff_res["summary"]["resolved_count"], 1)
        self.assertEqual(diff_res["summary"]["new_count"], 1)
        self.assertEqual(diff_res["summary"]["closure_rate"], 100.0)

    def test_m3_human_decision_post_endpoint_and_aggregation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            pm = root / ".pm"
            exp = pm / "experiments"
            exp.mkdir(parents=True)
            (pm / "ux-scene-graph.yaml").write_text(yaml_util.dump_yaml(_sample_persuade_ontology()) + "\n", encoding="utf-8")
            r1 = _sample_review(review_id="rev-1", agent_id="agent-conv", role="conversion_critic", sentiment="friction", severity="P1")
            r2 = _sample_review(review_id="rev-2", agent_id="agent-brand", role="ux_reviewer", sentiment="positive", severity="P2")
            (exp / "r1-review.yaml").write_text(yaml_util.dump_yaml(r1) + "\n", encoding="utf-8")
            (exp / "r2-review.yaml").write_text(yaml_util.dump_yaml(r2) + "\n", encoding="utf-8")

            atlas_mod._ATLAS_CACHE.invalidate()
            server = ThreadingHTTPServer(("127.0.0.1", 0), atlas_mod.make_handler(project_dir=root))
            port = server.server_address[1]
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            try:
                body = json.dumps({
                    "finding_id": "F-agent-conv",
                    "review_id": "rev-1",
                    "target_key": "scene:landing_home",
                    "action": "reject",
                    "note": "Out of scope for this release",
                }).encode("utf-8")
                req = urllib.request.Request(
                    f"http://127.0.0.1:{port}/api/review/decision",
                    data=body,
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(req) as resp:
                    self.assertEqual(resp.status, 200)
                    data = json.loads(resp.read().decode("utf-8"))
                self.assertEqual(data["status"], "ok")
                self.assertEqual(data["reviews_aggregate"]["summary"]["dismissed_count"], 1)
                self.assertEqual(data["reviews_aggregate"]["summary"]["active_findings_count"], 1)
                self.assertTrue((exp / "human-decisions-review.yaml").is_file())
            finally:
                server.shutdown()
                server.server_close()

    def test_m4_page_role_lint_and_propose(self):
        reg = kn_mod.KnowledgeRegistry()
        lint_res = reg.lint_knowledge()
        self.assertEqual(lint_res["errors"], [])
        self.assertGreaterEqual(lint_res["counts"]["page_roles"], 8)
        self.assertGreaterEqual(lint_res["counts"]["tactics"], 20)

        resolved = reg.resolve("operate", page_role="data_table")
        self.assertEqual(resolved["page_role"], "data_table")
        self.assertEqual(resolved["tactics"][0]["id"], "data_table_scan_and_triage")

        ont = _sample_persuade_ontology()
        ont["scenes"][0]["page_role"] = "invalid_role_xyz"
        ont_val = ont_mod.validate(ont)
        self.assertTrue(any("page_role" in e for e in ont_val["errors"]))

        r1 = _sample_review(review_id="r1", agent_id="a1", role="conversion_critic")
        r2 = _sample_review(review_id="r2", agent_id="a2", role="ux_reviewer")
        proposals = kn_mod.propose_tactics([{"doc": r1}, {"doc": r2}])
        self.assertGreaterEqual(len(proposals), 1)


if __name__ == "__main__":
    unittest.main()
