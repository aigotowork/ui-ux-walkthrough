#!/usr/bin/env python3
"""Regression & contract test suite for ui-ux-walkthrough v6 unified architecture."""

from __future__ import annotations

import importlib.util
import json
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

SKILL_ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = SKILL_ROOT / "scripts"
for _p in (str(SKILL_ROOT), str(SCRIPTS_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from ui_ux_walkthrough.domain import (  # noqa: E402
    PLATFORM_VERSION,
    RevisionConflictError,
    compute_evidence_strength,
    compute_tactic_metrics,
    discover_product_spec,
    export_changeset_proposal,
    load_product_spec,
)


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS_DIR / filename)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


rev_mod = _load("review_hub", "review_hub.py")
kn_mod = _load("knowledge_registry", "knowledge_registry.py")
prd_mod = _load("prd_check", "prd_check.py")
intent_mod = _load("intent_hub", "intent_hub.py")
atlas_mod = _load("serve_atlas", "serve-atlas.py")
ux_mod = _load("ux_cli", "ux.py")
yaml_util = _load("yaml_util", "_yaml_util.py")


def _create_v6_product_dir(root: Path) -> Path:
    pdir = root / "output" / "_products" / "demo-v6"
    (pdir / "screens").mkdir(parents=True, exist_ok=True)
    (pdir / "meta.json").write_text(
        json.dumps({
            "project_id": "demo-v6",
            "rev": 7,
            "title": "Demo V6 Product",
            "tagline": "Fast mental-model review",
            "visual_group": "demo-v6",
            "concept": {"personas": [{"id": "first_visitor", "name": "First-time visitor"}]},
        }),
        encoding="utf-8",
    )
    (pdir / "brief.md").write_text("# Demo V6 Product\n\nClean product vision.\n", encoding="utf-8")
    (pdir / "graph.json").write_text(
        json.dumps({
            "nodes": [
                {
                    "screen_id": "home",
                    "title": "Landing Home",
                    "route": "/",
                    "role": "anchor",
                    "ux_scene_id": "home",
                    "states": ["default", "empty"],
                    "implements_features": ["feat-hero"],
                }
            ],
            "edges": [],
            "feature_space": {"features": [{"feature_id": "feat-hero", "title": "Hero"}]},
            "architecture": {"entities": [], "journeys": [{"title": "First visit -> Quickstart"}]},
        }),
        encoding="utf-8",
    )
    (pdir / "stream.json").write_text(json.dumps({"feedbacks": [], "collab": {"decisions": []}}), encoding="utf-8")
    (pdir / "screens" / "home.md").write_text("# Home Spec\n\nShows value in 3s.\n", encoding="utf-8")
    return pdir


def _sample_ontology() -> dict:
    return {
        "version": 3,
        "schema": "ui-scene-graph/v2",
        "app_name": "Demo V6 Product",
        "app_url": "http://127.0.0.1:4173/",
        "surface_mode": "persuade",
        "scenes": [
            {
                "id": "home",
                "name": "首页",
                "kind": "primary_scene",
                "surface_mode": "persuade",
                "page_role": "landing_hero",
                "prd_screen_id": "home",
                "parent_id": None,
                "depth": 0,
                "status": "audited",
                "hosts_needs": [{"id": "grasp", "role": "primary", "summary": "3s grasp"}],
                "patterns": ["empty_and_edge_state"],
                "components": [
                    {
                        "id": "hero",
                        "name": "Hero",
                        "role": "content_hero",
                        "prominence": "primary",
                        "affordances": [
                            {"ux_id": "home.hero.cta", "label": "Start", "action_type": "navigate", "disclosure": "always_visible"}
                        ],
                    }
                ],
            },
            {
                "id": "home_empty",
                "name": "空态",
                "kind": "edge_state",
                "parent_id": "home",
                "prd_screen_id": "home",
                "depth": 1,
                "status": "audited",
            },
        ],
        "transitions": [],
    }


def _sample_v6_review(*, review_id: str, agent_id: str, tactic_id: str, has_probe: bool, sentiment: str = "friction") -> dict:
    ev: dict = {"frame_refs": ["F-01"], "screenshots": [".pm/experiments/shot.png"]}
    if has_probe:
        ev["probe_refs"] = ["probe:overflow_x"]
        ev["metrics"] = "overflowX=42px"
    return {
        "version": 6,
        "schema": "ui-review-record/v6",
        "review_id": review_id,
        "created_at": "2026-12-22",
        "author": {"agent_id": agent_id, "role": "conversion_critic"},
        "context": {
            "surface_mode": "persuade",
            "page_role": "landing_hero",
            "selection_mode": "user_directed",
            "journey_stage": "discover",
            "persona": {
                "persona_id": "first_visitor",
                "journey_stage": "discover",
                "proficiency": "first_time",
                "goal": "Understand product value in 3 seconds",
            },
            "dimensions": ["commercial_conversion", "information_architecture"],
        },
        "layer_verdicts": {
            "L1_mental_value": {"status": "warn", "summary": "Hero needs sharper proof"},
        },
        "annotations": [
            {
                "id": "A-01",
                "target": {"kind": "scene", "ref": "home"},
                "dimension": "commercial_conversion",
                "sentiment": sentiment,
                "tags": ["hero_clarity"],
                "note": "Annotation note",
            }
        ],
        "findings": [
            {
                "id": f"F-{agent_id}",
                "title": f"Finding from {agent_id}",
                "severity": "P1",
                "layer": "L1_mental_value",
                "dimension": "commercial_conversion",
                "tactic_id": tactic_id,
                "root_cause_layer": "Narrative",
                "target": {"scene_id": "home", "prd_screen_id": "home"},
                "evidence": ev,
                "prd_alignment": {"status": "prd_gap", "prd_screen_id": "home", "note": "Needs proof block"},
                "diagnosis": {"root_cause": "Value buried below fold"},
                "optimization": {"target_state": "Show proof above fold", "verification_criteria": "Visible at 1440x900"},
                "reverse_check": {"verdict": "keep", "rationale": "Verified"},
            }
        ],
        "prd_feedback": [
            {
                "prd_screen_id": "home",
                "issue_type": "conversion_gap",
                "summary": "Hero lacks concrete proof block",
                "suggested_prd_change": "Add live specimen above fold",
                "evidence_refs": ["F-01"],
            }
        ],
    }


class TestV6Platform(unittest.TestCase):
    def test_version_and_evidence_strength_weighting(self) -> None:
        self.assertTrue(PLATFORM_VERSION.startswith("6."))
        weak = compute_evidence_strength({"screenshots": ["a.png"]})
        strong = compute_evidence_strength({"probe_refs": ["p1"], "metrics": "cls=0.3", "frame_refs": ["F-01"]})
        self.assertEqual(weak.tier, "observational")
        self.assertEqual(strong.tier, "hard")
        self.assertGreater(strong.score, weak.score)

        r_weak = _sample_v6_review(review_id="r-weak", agent_id="agent_weak", tactic_id="hero_3s_value_hook", has_probe=False, sentiment="positive")
        r_strong = _sample_v6_review(review_id="r-strong", agent_id="agent_strong", tactic_id="hero_3s_value_hook", has_probe=True, sentiment="friction")
        agg = rev_mod.aggregate_reviews([{"file": "w.yaml", "doc": r_weak}, {"file": "s.yaml", "doc": r_strong}])
        self.assertEqual(agg["optimization_queue"][0]["agent_id"], "agent_strong")
        self.assertEqual(agg["optimization_queue"][0]["evidence_strength"]["tier"], "hard")
        self.assertEqual(len(agg["persona_slices"]), 1)
        self.assertEqual(agg["persona_slices"][0]["persona_id"], "first_visitor")
        self.assertEqual(len(agg["conflict_challenges"]), 1)

    def test_v6_product_bridge_and_changeset_export(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            v6_dir = _create_v6_product_dir(root)
            ont = _sample_ontology()
            found_path, spec = discover_product_spec(root, ont)
            self.assertEqual(found_path, v6_dir)
            assert spec is not None
            self.assertEqual(spec["format"], "product-project/v6")
            self.assertEqual(spec["rev"], 7)
            self.assertEqual(spec["screens"][0]["screen_id"], "home")

            chk = prd_mod.check_prd_alignment(ont, spec)
            self.assertEqual(chk["errors"], [])
            self.assertEqual(chk["summary"]["prd_format"], "product-project/v6")
            self.assertEqual(chk["summary"]["coverage_pct"], 100.0)

            r1 = _sample_v6_review(review_id="r1", agent_id="a1", tactic_id="hero_3s_value_hook", has_probe=True)
            agg = rev_mod.aggregate_reviews([{"file": "r1.yaml", "doc": r1}], ontology=ont, prd=spec)
            proposal = export_changeset_proposal(agg, project_id="demo-v6", expected_rev=7)
            self.assertEqual(proposal["schema"], "product-changeset/v6")
            self.assertEqual(proposal["expected_rev"], 7)
            self.assertGreaterEqual(len(proposal["ops"]), 2)

    def test_optimistic_concurrency_and_tactic_flywheel(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / ".pm" / "experiments").mkdir(parents=True)
            ont_path = root / ".pm" / "ux-scene-graph.yaml"
            ont_path.write_text(yaml_util.dump_yaml(_sample_ontology()) + "\n", encoding="utf-8")
            r1 = _sample_v6_review(review_id="r1", agent_id="a1", tactic_id="hero_3s_value_hook", has_probe=True)
            r2 = _sample_v6_review(review_id="r2", agent_id="a2", tactic_id="visual_rhythm_anti_slop", has_probe=False)
            (root / ".pm" / "experiments" / "r1-review.yaml").write_text(yaml_util.dump_yaml(r1) + "\n", encoding="utf-8")
            (root / ".pm" / "experiments" / "r2-review.yaml").write_text(yaml_util.dump_yaml(r2) + "\n", encoding="utf-8")

            # First decision succeeds at expected_rev=0 -> rev becomes 1
            d1 = rev_mod.record_human_decision(root, {"finding_id": "F-a1", "review_id": "r1", "action": "accept", "expected_rev": 0})
            self.assertEqual(d1["rev"], 1)
            # Stale expected_rev=0 raises RevisionConflictError
            with self.assertRaises(RevisionConflictError):
                rev_mod.record_human_decision(root, {"finding_id": "F-a2", "review_id": "r2", "action": "reject", "expected_rev": 0})
            # Matching expected_rev=1 succeeds -> rev becomes 2
            d2 = rev_mod.record_human_decision(root, {"finding_id": "F-a2", "review_id": "r2", "action": "reject", "expected_rev": 1})
            self.assertEqual(d2["rev"], 2)

            # Verify tactic flywheel metrics
            entries = rev_mod._load_review_paths([], str(root / ".pm" / "experiments"))
            agg = rev_mod.aggregate_reviews(entries)
            self.assertEqual(agg["decisions_rev"], 2)
            tm = agg["tactic_metrics"]
            self.assertEqual(tm["summary"]["healthy_count"], 1)
            self.assertEqual(tm["summary"]["noisy_count"], 1)
            self.assertEqual(ux_mod.main(["knowledge", "stats", "--dir", str(root / ".pm" / "experiments")]), 0)

            # HTTP 409 conflict & /api/changeset check
            handler_cls = atlas_mod.make_handler(project_dir=root)
            server = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
            port = server.server_address[1]
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            try:
                req = urllib.request.Request(
                    f"http://127.0.0.1:{port}/api/review/decision",
                    data=json.dumps({"finding_id": "F-a1", "review_id": "r1", "action": "note", "expected_rev": 0}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with self.assertRaises(urllib.error.HTTPError) as ctx_err:
                    urllib.request.urlopen(req, timeout=3)
                self.assertEqual(ctx_err.exception.code, 409)

                with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/changeset", timeout=3) as resp:
                    cs = json.loads(resp.read().decode("utf-8"))
                    self.assertEqual(cs["schema"], "product-changeset/v6")
            finally:
                server.shutdown()
                server.server_close()

    def test_intent_primitives_context_submit_verify(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _create_v6_product_dir(root)
            exp_dir = root / ".pm" / "experiments"
            exp_dir.mkdir(parents=True)
            (root / ".pm" / "ux-scene-graph.yaml").write_text(yaml_util.dump_yaml(_sample_ontology()) + "\n", encoding="utf-8")
            r_path = exp_dir / "r1-review.yaml"
            r_path.write_text(
                yaml_util.dump_yaml(_sample_v6_review(review_id="r1", agent_id="a1", tactic_id="hero_3s_value_hook", has_probe=True)) + "\n",
                encoding="utf-8",
            )

            ctx = intent_mod.build_context(root)
            self.assertEqual(ctx["schema"], "ux-context/v6")
            self.assertEqual(ctx["surface_mode"], "persuade")
            self.assertEqual(ctx["product_spec"]["format"], "product-project/v6")
            self.assertEqual(ctx["status"]["open_p0_p1_count"], 1)

            sub = intent_mod.submit_artifacts(root, review_files=[str(r_path)])
            self.assertTrue(sub["ok"])

            ver_pass = intent_mod.verify_project(root, fail_on_p0_p1=False)
            self.assertTrue(ver_pass["passed"])
            ver_strict = intent_mod.verify_project(root, fail_on_p0_p1=True)
            self.assertFalse(ver_strict["passed"])
            self.assertEqual(ux_mod.main(["context", "--project-dir", str(root)]), 0)
            self.assertEqual(ux_mod.main(["verify", "--project-dir", str(root)]), 0)


if __name__ == "__main__":
    unittest.main()
