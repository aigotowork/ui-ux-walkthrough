#!/usr/bin/env python3
"""Regression test suite for ui-ux-walkthrough v4.2 toolchain."""

from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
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


yaml_util = _load("yaml_util", "_yaml_util.py")
ont_mod = _load("validate_ontology", "validate-ontology.py")
frm_mod = _load("validate_frames", "validate-frames.py")
brief_mod = _load("compile_brief", "compile-brief.py")
merge_mod = _load("merge_trace", "merge-trace.py")


def _sample_ontology() -> dict:
    return {
        "version": 2,
        "app_name": "Demo App",
        "app_url": "http://127.0.0.1:8788/",
        "scenes": [
            {
                "id": "home",
                "name": "首页",
                "kind": "primary_scene",
                "parent_id": None,
                "depth": 0,
                "status": "audited",
                "preview_image": "screens/home.png",
                "hosts_needs": [
                    {"id": "n1", "role": "primary", "summary": "快速看图"},
                ],
                "patterns": ["card_grid"],
                "components": [
                    {
                        "id": "card",
                        "name": "资源卡",
                        "role": "content_hero",
                        "prominence": "primary",
                        "bbox": [0.1, 0.2, 0.5, 0.6],
                        "affordances": [
                            {
                                "ux_id": "home.card.open",
                                "label": "打开",
                                "action_type": "navigate",
                                "disclosure": "always_visible",
                                "leads_to": "detail",
                            }
                        ],
                    }
                ],
            },
            {
                "id": "detail",
                "name": "详情",
                "kind": "modal_scene",
                "parent_id": "home",
                "depth": 1,
                "status": "unvisited",
                "hosts_needs": [
                    {"id": "d1", "role": "primary", "summary": "看细节"},
                    {"id": "d2", "role": "primary", "summary": "改参数"},
                    {"id": "d3", "role": "secondary", "summary": "归档"},
                    {"id": "d4", "role": "debug", "summary": "看 JSON"},
                ],
                "patterns": ["modal_stack", "inline_disclosure"],
            },
        ],
        "transitions": [
            {"from": "home", "trigger": "点击卡片", "via_ux_id": "home.card.open", "to": "detail", "reversible": False}
        ],
        "guide_flows": [
            {"id": "f1", "title": "主流程", "goal": "从首页进详情", "steps": ["home", "detail"]}
        ],
    }


class TestOntologyAndFrames(unittest.TestCase):
    def test_pattern_catalog_dynamic_load(self):
        catalog = yaml_util.parse_pattern_catalog()
        self.assertGreaterEqual(len(catalog), 14)
        self.assertIn("inline_disclosure", catalog)
        self.assertIn("multi_assign_picker", catalog)

    def test_ontology_structured_warnings_and_bbox_guide_flows(self):
        ont = _sample_ontology()
        res = ont_mod.validate(ont)
        self.assertEqual(res["errors"], [])
        codes = {w["code"] for w in res["warnings_detail"]}
        self.assertIn("OVERLOAD", codes)
        self.assertIn("IRREVERSIBLE", codes)
        overload = next(w for w in res["warnings_detail"] if w["code"] == "OVERLOAD")
        self.assertEqual(overload["scene_id"], "detail")

        # Invalid bbox & unknown guide_flow step must produce errors
        bad = _sample_ontology()
        bad["scenes"][0]["components"][0]["bbox"] = [0.1, 1.5, 0.2, 0.2]
        bad["guide_flows"][0]["steps"].append("ghost_scene")
        bad_res = ont_mod.validate(bad)
        self.assertTrue(any("bbox" in e for e in bad_res["errors"]))
        self.assertTrue(any("ghost_scene" in e for e in bad_res["errors"]))

    def test_friction_target_validation(self):
        ont = _sample_ontology()
        base_frame = {
            "frame_id": "F-1",
            "frame_type": "keyframe",
            "scene_id": "home",
            "viewport": "1440x900",
            "image_path": "screens/home.png",
            "situated_cognition": {"friction_delta": "mismatch"},
        }
        ok_cases = [
            {"scope": "control", "ux_id": "home.card.open"},
            {"scope": "component", "component_id": "card"},
            {"scope": "scene", "related_components": ["card"]},
        ]
        for ft in ok_cases:
            res = frm_mod.validate_trace({"frames": [{**base_frame, "friction_target": ft}]}, ont)
            self.assertEqual(res["errors"], [], f"expected no errors for {ft}")
            self.assertEqual(res["warnings"], [], f"expected no warnings for {ft}")

        bad_scope = frm_mod.validate_trace({"frames": [{**base_frame, "friction_target": {"scope": "pixel"}}]}, ont)
        self.assertTrue(any("friction_target.scope" in e for e in bad_scope["errors"]))

        bad_ctrl = frm_mod.validate_trace({"frames": [{**base_frame, "friction_target": {"scope": "control"}}]}, ont)
        self.assertTrue(any("ux_id" in e for e in bad_ctrl["errors"]))

        warn_comp = frm_mod.validate_trace({"frames": [{**base_frame, "friction_target": {"scope": "component", "component_id": "ghost"}}]}, ont)
        self.assertEqual(warn_comp["errors"], [])
        self.assertTrue(any("FRICTION_TARGET" in w for w in warn_comp["warnings"]))

        warn_rel = frm_mod.validate_trace({"frames": [{**base_frame, "friction_target": {"scope": "scene", "related_components": ["ghost"]}}]}, ont)
        self.assertEqual(warn_rel["errors"], [])
        self.assertTrue(any("FRICTION_TARGET" in w for w in warn_rel["warnings"]))

        warn_missing = frm_mod.validate_trace({"frames": [base_frame]}, ont)
        self.assertEqual(warn_missing["errors"], [])
        self.assertTrue(any("MISSING_FRICTION_TARGET" in w for w in warn_missing["warnings"]))

        md = frm_mod.summarize_markdown({"run_id": "ft-test", "frames": [{**base_frame, "friction_target": {"scope": "component", "component_id": "card"}}]}, ont)
        self.assertIn("component · `card`", md)

        diag_brief = brief_mod.compile_brief(
            ont=ont, track="leaf", scenes=[ont["scenes"][0]], url="http://127.0.0.1:8788/",
            data_summary="test", out_dir=".pm/experiments", run_name="ft-brief",
            viewports="1440x900", ont_path=".pm/ux-scene-graph.yaml", phase="diagnose",
        )
        self.assertIn("friction_target", diag_brief)
        self.assertIn("`home` / `card`", diag_brief)

    def test_frames_inheritance_rule_syntax_and_summarize(self):
        ont = _sample_ontology()
        trace = {
            "version": 1,
            "run_id": "test-run",
            "app_url": "http://127.0.0.1:8788/",
            "frames": [
                {
                    "frame_id": "F-01",
                    "frame_type": "keyframe",
                    "scene_id": "detail",
                    "viewport": "1440x900",
                    "image_path": "screens/d1.png",
                    "runtime_state": {"meta": "collapsed"},
                    "situated_cognition": {"essence_need": "查参数", "friction_delta": "smooth"},
                    "assertions": {"inline_disclosure.1__human_readable": True},
                },
                {
                    "frame_id": "F-02",
                    "frame_type": "delta",
                    "base_frame_id": "F-01",
                    "from_frame_id": "F-01",
                    "scene_id": "detail",
                    "focus_scope": "detail.meta",
                    "focus_bbox": [0.0, 0.5, 1.0, 0.5],
                    "image_path": "screens/d2.png",
                    "visual_delta": {"changed": {"meta": "expanded"}},
                    "cognition_delta": {"friction_delta": "mismatch", "expectation": "人类可读"},
                    "friction_target": {"scope": "scene"},
                    "ontology_diff": {"violated_invariants": ["inline_disclosure.1"]},
                    "assertions": {"inline_disclosure.1__human_readable": False},
                },
            ],
        }
        val = frm_mod.validate_trace(trace, ont)
        self.assertEqual(val["errors"], [])
        self.assertEqual(val["warnings"], [])

        resolved = frm_mod.resolve_frame(trace, "F-02", ont)
        self.assertEqual(resolved["viewport"], "1440x900")
        self.assertEqual(resolved["runtime_state"]["meta"], "expanded")
        self.assertEqual(resolved["assertions"]["inline_disclosure.1__human_readable"], False)

        md = frm_mod.summarize_markdown(trace, ont)
        self.assertIn("F-02", md)
        self.assertIn("inline_disclosure.1", md)

    def test_semantic_diff_viewport_and_multiframe_isolation(self):
        old_doc = {
            "frames": [
                {"frame_id": "A1", "frame_type": "keyframe", "scene_id": "home", "viewport": "1440x900", "image_path": "1.png", "situated_cognition": {"friction_delta": "smooth"}, "assertions": {"card_grid.1__hero": True}},
                {"frame_id": "A2", "frame_type": "keyframe", "scene_id": "home", "viewport": "390x844", "image_path": "2.png", "situated_cognition": {"friction_delta": "mismatch"}, "assertions": {"empty_and_edge_state.2__no_overlap": False}},
                {"frame_id": "A3", "frame_type": "delta", "base_frame_id": "A1", "scene_id": "home", "focus_scope": "filter", "image_path": "3.png", "cognition_delta": {"friction_delta": "hesitation"}, "ontology_diff": {"missing_affordances": ["home.clear"]}},
            ]
        }
        new_doc = {
            "frames": [
                {"frame_id": "B1", "frame_type": "keyframe", "scene_id": "home", "viewport": "1440x900", "image_path": "1b.png", "situated_cognition": {"friction_delta": "smooth"}, "assertions": {"card_grid.1__hero": True}},
                {"frame_id": "B2", "frame_type": "keyframe", "scene_id": "home", "viewport": "390x844", "image_path": "2b.png", "situated_cognition": {"friction_delta": "smooth"}, "assertions": {"empty_and_edge_state.2__no_overlap": True}},
                {"frame_id": "B3", "frame_type": "delta", "base_frame_id": "B1", "scene_id": "home", "focus_scope": "filter", "image_path": "3b.png", "cognition_delta": {"friction_delta": "smooth"}, "ontology_diff": {"missing_affordances": []}},
            ]
        }
        for doc in (old_doc, new_doc):
            doc["frames"].append(dict(doc["frames"][-1], frame_id="repeat"))
        diff = frm_mod.semantic_diff(old_doc, new_doc)
        self.assertEqual(diff["compared_scopes"], 4)
        by_scope = {c["scope"]: c for c in diff["changes"]}
        self.assertIn("home::1440x900::filter#2", by_scope)
        self.assertEqual(by_scope["home::390x844::baseline"]["status"], "improved")
        self.assertEqual(by_scope["home::1440x900::filter"]["resolved_missing_affordances"], ["home.clear"])

    def test_partial_recheck_is_not_recovery(self):
        base = dict(frame_type="keyframe", scene_id="home", viewport="390x844")
        old = dict(base, frame_id="before", assertions={"card_grid.1__hero": False},
                   ontology_diff={"missing_affordances": ["home.copy"]})
        new = dict(base, frame_id="after", assertions={"card_grid.2__open": True})
        result = frm_mod.semantic_diff({"frames": [old, dict(base, frame_id="other", viewport="1440x900")]}, {"frames": [new]})
        self.assertEqual(result["compared_scopes"], 1)
        self.assertEqual(result["changes"], [])
        self.assertEqual(result["coverage"]["not_retested"], {"home::1440x900::baseline": "other"})
        self.assertEqual(result["coverage"]["partial_checks"][0]["shared_count"], 0)
        old["situated_cognition"] = {"friction_delta": "smooth"}
        new["situated_cognition"] = {"friction_delta": "mismatch"}
        new["assertions"]["card_grid.1__hero"] = True
        change, = frm_mod.semantic_diff({"frames": [old]}, {"frames": [new]})["changes"]
        self.assertEqual(change["status"], "mixed")
        self.assertEqual(change["resolved_missing_affordances"], [])
        self.assertEqual(list(change["assertion_flips"]), ["card_grid.1__hero"])

    def test_changed_destination_needs_human_confirmation(self):
        rule = "modal_stack.2__visible_pop"
        old = dict(frame_type="keyframe", frame_id="a", scene_id="viewer", viewport="390x844", assertions={rule: False})
        new = dict(old, frame_id="b", scene_id="compare", assertions={rule: True})
        def compare(*frames):
            return frm_mod.semantic_diff({"frames": [old]}, {"frames": list(frames)})
        result = compare(new)
        self.assertEqual(result["changes"], [])
        self.assertEqual(result["review_candidates"][0]["after"]["frame_id"], "b")
        self.assertFalse(compare(new, dict(new, frame_id="c"))["review_candidates"])
        self.assertFalse(compare(dict(new, viewport="1440x900"))["review_candidates"])

    def test_merge_trace_backfills_preview_and_broken_edges(self):
        ont = _sample_ontology()
        trace = {
            "run_id": "merge-run",
            "frames": [
                {"frame_id": "F1", "frame_type": "keyframe", "scene_id": "detail", "viewport": "1440x900", "image_path": "screens/detail.png", "situated_cognition": {"friction_delta": "smooth"}},
                {"frame_id": "F2", "frame_type": "keyframe", "scene_id": "home", "from_frame_id": "F1", "via_ux_id": "detail.esc", "viewport": "1440x900", "image_path": "screens/home2.png", "situated_cognition": {"friction_delta": "frustrated"}},
            ],
        }
        trace["frames"].append({"frame_id": "F3", "frame_type": "waypoint", "scene_id": "home.help"})
        initial, _ = merge_mod.merge_traces(ont, [trace], [], "2026-12-19")
        self.assertEqual(initial["transitions"], ont["transitions"])
        self.assertEqual(initial["scenes"][-1]["status"], "unvisited")
        trace["frames"][1]["transition_reversible"] = False
        delta = frm_mod.scene_graph_delta(trace, ont)
        self.assertNotIn("home.help", delta["audited_nodes"])
        self.assertEqual(len(delta["broken_transitions"]), 1)
        updated, log = merge_mod.merge_traces(ont, [trace], mark_stale=["home"], today="2026-12-19")
        by_id = {s["id"]: s for s in updated["scenes"]}
        self.assertEqual(by_id["detail"]["status"], "audited")
        self.assertEqual(by_id["detail"]["preview_image"], "screens/detail.png")
        self.assertEqual(by_id["home"]["status"], "stale")
        self.assertTrue(any(t["from"] == "detail" and t["to"] == "home" and t["reversible"] is False for t in updated["transitions"]))
        self.assertTrue(any("[EDGE]" in line for line in log))

    def test_compile_brief_slices_only_matched_patterns(self):
        ont = _sample_ontology()
        scenes = brief_mod.select_scenes(ont, ["detail"], 0)
        params = dict(
            ont=ont, track="leaf", scenes=scenes, url=ont["app_url"],
            data_summary="10 items", out_dir=".pm/experiments", run_name="leaf-1",
            viewports="1440x900", ont_path=".pm/ux-scene-graph.yaml",
        )
        exploration = brief_mod.compile_brief(**params)
        self.assertNotIn("modal_stack", exploration)
        self.assertNotIn("inline_disclosure.1", exploration)
        self.assertNotIn("home.card.open", exploration)
        self.assertIn("--phase diagnose", exploration)
        prompt = brief_mod.compile_brief(**params, phase="diagnose")
        self.assertIn("home.card.open", prompt)
        self.assertIn("modal_stack", prompt)
        self.assertIn("inline_disclosure", prompt)
        self.assertNotIn("floating_composer_bar", prompt)
        self.assertIn("ux.py validate", prompt)

    def test_cache_and_yaml_roundtrip(self):
        atlas = _load("atlas", "serve-atlas.py")
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            file = root / "graph.yaml"
            graph = _sample_ontology()
            graph["text"] = "中文: #1\n  quoted 'yes'"
            file.write_text(yaml_util.dump_yaml(graph))
            self.assertEqual(yaml_util.load_doc(file), graph)
            def payload():
                return atlas.build_atlas_payload(root, file, root)
            first = payload()
            self.assertIs(first, payload())
            trace = root / "new-frames.yaml"
            trace.write_text("frames: []")
            second = payload()
            self.assertIsNot(first, second)
            self.assertTrue(second["traces"][0]["validation"]["errors"])
            trace.unlink()
            self.assertFalse(payload()["traces"])

    def test_invalid_evidence_cannot_write(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            graph, trace = root / "graph.yaml", root / "test-frames.yaml"
            original = yaml_util.dump_yaml(_sample_ontology())
            graph.write_text(original)
            frame = dict(frame_type="keyframe", frame_id="I", scene_id="detail", viewport="390x844", image_path="absent.png")
            for change in ({"from_frame_id": "I"}, {"focus_bbox": [0.5, 0, 1, 1]}, {"assertions": {"card_grid.1__hero": "false"}}, {}):
                trace.write_text(yaml_util.dump_yaml({"frames": [{**frame, **change}]}))
                proc = subprocess.run([sys.executable, str(SCRIPTS_DIR / "ux.py"), "merge", "--ontology", str(graph), "--frames", str(trace), "--write"], capture_output=True)
                self.assertEqual(proc.returncode, 1)
                self.assertNotIn(b"Traceback", proc.stderr)
                self.assertEqual(graph.read_text(), original)

    def test_unified_cli_roundtrip(self):
        with tempfile.TemporaryDirectory() as td:
            ont_file = Path(td) / "ont.yaml"
            ont_file.write_text(yaml_util.dump_yaml(_sample_ontology()) + "\n", encoding="utf-8")
            proc = subprocess.run(
                [sys.executable, str(SCRIPTS_DIR / "ux.py"), "lint", str(ont_file), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            data = json.loads(proc.stdout)
            self.assertEqual(data["errors"], [])
            self.assertEqual(len(data["warnings_detail"]), 2)


if __name__ == "__main__":
    unittest.main()
