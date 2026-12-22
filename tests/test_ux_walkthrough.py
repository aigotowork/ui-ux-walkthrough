#!/usr/bin/env python3
"""Regression test suite for ui-ux-walkthrough v4.2 toolchain."""

from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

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
probe_mod = _load("probe_hub", "probe_hub.py")
vdiff_mod = _load("visual_diff", "visual_diff.py")
live_mod = _load("live_probe", "live_probe.py")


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


def _write_minimal_png(path: Path, width: int, height: int, rgb: tuple[int, int, int]) -> None:
    """Write a valid uncompressed PNG using stdlib only."""
    import struct
    import zlib

    def chunk(tag: bytes, payload: bytes) -> bytes:
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", zlib.crc32(tag + payload) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    row = b"\x00" + bytes(rgb) * width
    idat = zlib.compress(row * height)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b""))


class TestModuleM3ProbeAndVisualDiff(unittest.TestCase):
    def test_probe_hub_builtin_rules_and_tier_isolation(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            # File with advisory-only slop -> exit code 0, hard_defect_count == 0
            slop_only = root / "slop.html"
            slop_only.write_text(
                "<html><head><style>"
                "body { font-family: 'Inter', sans-serif; color: #6366f1; font-size: 10px; }"
                ".badge { border-left: 4px solid #8b5cf6; background-clip: text; }"
                ".a { color: #123456 !important; margin: 1px !important; padding: 1px !important; }"
                "</style></head><body>"
                "<div class='card'><div class='card'>Nested</div></div>"
                "</body></html>",
                encoding="utf-8",
            )
            design_md = root / "DESIGN.md"
            design_md.write_text("---\ncolors:\n  ink: \"#111827\"\n---\n# Design\n", encoding="utf-8")

            rep = probe_mod.run_probe(slop_only, design_md=design_md, disable_impeccable=True)
            self.assertEqual(rep["schema_version"], "1.0")
            self.assertIn("builtin-static", rep["engines_used"])
            self.assertEqual(rep["summary"]["hard_defect_count"], 0)
            self.assertEqual(rep["hard_defects"], [])
            adv_rules = {f["rule"] for f in rep["advisory"]}
            for expected in (
                "nested-cards",
                "side-tab",
                "overused-font",
                "gradient-text",
                "ai-color-palette",
                "inline-important-overuse",
                "tiny-text",
                "token-drift",
            ):
                self.assertIn(expected, adv_rules, f"Missing advisory rule {expected}")
            for f in rep["advisory"]:
                self.assertIn(f["severity"], {"P2", "P3"})

            # File with hard defects -> hard_defect_count > 0
            hard_file = root / "hard.html"
            hard_file.write_text(
                "<html><body><h1>Title</h1><h3>Skipped</h3><img src='x.png'>"
                "<script>window.alert('boom');</script></body></html>",
                encoding="utf-8",
            )
            rep_hard = probe_mod.run_probe(hard_file, disable_impeccable=True)
            hard_rules = {f["rule"] for f in rep_hard["hard_defects"]}
            self.assertIn("missing-alt", hard_rules)
            self.assertIn("native-dialog-leak", hard_rules)
            self.assertIn("skipped-heading", hard_rules)
            self.assertEqual(rep_hard["summary"]["hard_defect_count"], len(rep_hard["hard_defects"]))
            for f in rep_hard["hard_defects"]:
                self.assertIn(f["severity"], {"P0", "P1"})

    def test_probe_hub_ingests_dom_and_axe_reports(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            clean = root / "clean.html"
            clean.write_text("<html><body><h1>Clean</h1><img src='a.png' alt='ok'></body></html>", encoding="utf-8")

            dom_json = root / "dom.json"
            dom_json.write_text(json.dumps({
                "viewport": {"width": 390, "height": 844, "horizontalOverflowPx": 24},
                "headerOverlaps": [{"a": "btn1", "b": "btn2", "overlapRatio": 0.5}],
                "undersizedTargets": [{"target": "button.icon", "width": 18, "height": 18}],
                "modalDepth": {"count": 3, "exceedsLimit": True, "modals": ["m1", "m2", "m3"]},
                "nestedScrollInDialogs": [{"dialog": "m1", "scrollContainerCount": 2}],
                "nativeDialogCalls": [{"type": "confirm", "message": "Delete?"}],
            }), encoding="utf-8")

            axe_json = root / "axe.json"
            axe_json.write_text(json.dumps({
                "violations": [
                    {"id": "color-contrast", "impact": "critical", "help": "Low contrast", "nodes": [{}]},
                    {"id": "label", "impact": "serious", "help": "Missing label", "nodes": [{}, {}]},
                ]
            }), encoding="utf-8")

            rep = probe_mod.run_probe(
                clean,
                dom_report=dom_json,
                axe_report=axe_json,
                disable_impeccable=True,
            )
            self.assertIn("dom-invariants", rep["engines_used"])
            self.assertIn("axe-core", rep["engines_used"])
            rules = {f["rule"] for f in rep["hard_defects"]}
            self.assertIn("dom-horizontal-overflow", rules)
            self.assertIn("dom-header-overlap", rules)
            self.assertIn("dom-undersized-target", rules)
            self.assertIn("dom-modal-depth", rules)
            self.assertIn("dom-nested-scroll", rules)
            self.assertIn("native-dialog-leak", rules)
            self.assertIn("color-contrast", rules)
            self.assertIn("label", rules)
            self.assertGreaterEqual(rep["summary"]["p0"], 2)
            self.assertGreaterEqual(rep["summary"]["p1"], 6)

    def test_visual_diff_eligibility_and_comparison(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            base_img = root / "baseline.png"
            obs_img = root / "observed.png"
            _write_minimal_png(base_img, 16, 12, (20, 40, 60))
            _write_minimal_png(obs_img, 16, 12, (30, 50, 70))

            contract = {
                "schema_version": "1.0",
                "group": "demo",
                "bindings": [
                    {
                        "binding_id": "b-insp",
                        "role": "inspiration",
                        "source": {"path": str(base_img)},
                    },
                    {
                        "binding_id": "b-asset",
                        "role": "asset",
                        "source": {"path": str(base_img)},
                    },
                    {
                        "binding_id": "b-incomplete",
                        "role": "baseline",
                        "source": {"path": str(base_img)},
                        "scope": {"scene": "home", "region": "full_page", "viewport": "1440x900", "variant": "default"},
                        "decision_ref": "",
                        "criteria": ["hero_crop"],
                    },
                    {
                        "binding_id": "b-vp-mismatch",
                        "role": "baseline",
                        "source": {"path": str(base_img)},
                        "scope": {"scene": "home", "region": "full_page", "viewport": "390x844", "variant": "default"},
                        "decision_ref": "ADR-004",
                        "criteria": ["hero_crop"],
                    },
                    {
                        "binding_id": "b-region-mismatch",
                        "role": "baseline",
                        "source": {"path": str(base_img)},
                        "scope": {"scene": "home", "region": "hero_banner", "viewport": "1440x900", "variant": "default"},
                        "decision_ref": "ADR-004",
                        "criteria": ["hero_crop"],
                    },
                    {
                        "binding_id": "b-waypoint-only",
                        "role": "baseline",
                        "source": {"path": str(base_img)},
                        "scope": {"scene": "transit", "region": "full_page", "viewport": "1440x900", "variant": "default"},
                        "decision_ref": "ADR-004",
                        "criteria": ["layout"],
                    },
                    {
                        "binding_id": "b-valid",
                        "role": "baseline",
                        "source": {"path": str(base_img)},
                        "scope": {"scene": "home", "region": "full_page", "viewport": "1440x900", "variant": "default"},
                        "decision_ref": "ADR-004",
                        "criteria": ["hero_crop", "palette_fidelity"],
                    },
                    {
                        "binding_id": "b-valid-delta",
                        "role": "baseline",
                        "source": {"path": str(base_img)},
                        "scope": {"scene": "home", "region": "filter_panel", "viewport": "1440x900", "variant": "default"},
                        "decision_ref": "ADR-004",
                        "criteria": ["filter_spacing"],
                    },
                ],
            }
            frames = {
                "run_id": "run-1",
                "frames": [
                    {
                        "frame_id": "F1",
                        "frame_type": "keyframe",
                        "scene_id": "home",
                        "viewport": "1440x900",
                        "image_path": str(obs_img),
                    },
                    {
                        "frame_id": "F2",
                        "frame_type": "delta",
                        "base_frame_id": "F1",
                        "scene_id": "home",
                        "focus_scope": "filter_panel",
                        "image_path": str(obs_img),
                    },
                    {
                        "frame_id": "T1",
                        "frame_type": "waypoint",
                        "scene_id": "transit",
                        "viewport": "1440x900",
                        "image_path": str(obs_img),
                    },
                ],
            }

            res = vdiff_mod.evaluate_visual_diff(contract, frames, disable_impeccable=True)
            by_id = {r["binding_id"]: r for r in res["results"]}
            self.assertEqual(by_id["b-insp"]["eligibility"], "unassessed")
            self.assertEqual(by_id["b-asset"]["eligibility"], "unassessed")
            self.assertEqual(by_id["b-incomplete"]["eligibility"], "unassessed")
            self.assertEqual(by_id["b-vp-mismatch"]["eligibility"], "out_of_scope")
            self.assertEqual(by_id["b-region-mismatch"]["eligibility"], "out_of_scope")
            self.assertEqual(by_id["b-waypoint-only"]["eligibility"], "out_of_scope")
            self.assertEqual(by_id["b-valid"]["eligibility"], "comparable")
            self.assertEqual(by_id["b-valid"]["frame_id"], "F1")
            self.assertEqual(by_id["b-valid-delta"]["eligibility"], "comparable")
            self.assertEqual(by_id["b-valid-delta"]["frame_id"], "F2")

            comp = by_id["b-valid"]["comparison"]
            self.assertEqual(comp["status"], "compared")
            self.assertTrue(comp["size_match"])
            self.assertEqual(comp["aspect_ratio_delta"], 0.0)
            self.assertEqual(comp["baseline_size"], [16, 12])
            self.assertEqual(len(by_id["b-valid"]["criteria"]), 2)

            # Also verify native impeccable comp-diff returns structured regions/scores when binary is present
            if vdiff_mod.discover_impeccable_bin() is not None:
                contract_with_regions = json.loads(json.dumps(contract))
                for b in contract_with_regions["bindings"]:
                    if b["binding_id"] == "b-valid":
                        b["regions"] = [
                            {"id": "hero_title", "kind": "text", "bbox": [0.05, 0.1, 0.45, 0.35]},
                            {"id": "hero_plate", "kind": "plate", "bbox": [0.55, 0.1, 0.4, 0.75]},
                        ]
                res_native = vdiff_mod.evaluate_visual_diff(contract_with_regions, frames, disable_impeccable=False)
                native_by_id = {r["binding_id"]: r for r in res_native["results"]}
                ncomp = native_by_id["b-valid"]["comparison"]
                self.assertEqual(ncomp["engine"], "impeccable-comp-diff")
                self.assertTrue(ncomp["region_spec_used"])
                self.assertIn("scores", ncomp)
                reg_ids = {reg["id"] for reg in ncomp["regions"]}
                self.assertEqual(reg_ids, {"hero_title", "hero_plate"})
                self.assertTrue(ncomp["size_match"])

    def test_ux_cli_dispatch_probe_and_visual_diff(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            # 1. ux.py probe clean file -> exit 0
            clean = root / "ok.html"
            clean.write_text("<html><body><h1>Hello</h1></body></html>", encoding="utf-8")
            out_probe = root / "run1-probe.json"
            proc_ok = subprocess.run(
                [sys.executable, str(SCRIPTS_DIR / "ux.py"), "probe", str(clean), "--out", str(out_probe), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(proc_ok.returncode, 0, proc_ok.stderr)
            data_ok = json.loads(proc_ok.stdout)
            self.assertEqual(data_ok["summary"]["hard_defect_count"], 0)
            self.assertTrue(out_probe.is_file())

            # 2. ux.py probe hard defect -> exit 2
            bad = root / "bad.html"
            bad.write_text("<html><body><img src='x.png'></body></html>", encoding="utf-8")
            proc_bad = subprocess.run(
                [sys.executable, str(SCRIPTS_DIR / "ux.py"), "probe", str(bad), "--json"],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(proc_bad.returncode, 2, proc_bad.stderr)
            data_bad = json.loads(proc_bad.stdout)
            self.assertGreater(data_bad["summary"]["hard_defect_count"], 0)

            # 3. ux.py visual-diff
            base_img = root / "b.png"
            obs_img = root / "o.png"
            _write_minimal_png(base_img, 8, 8, (10, 10, 10))
            _write_minimal_png(obs_img, 8, 8, (10, 10, 10))
            contract_file = root / "visual-contract.json"
            contract_file.write_text(json.dumps({
                "schema_version": "1.0",
                "group": "g1",
                "bindings": [{
                    "binding_id": "b1",
                    "role": "baseline",
                    "source": {"path": str(base_img)},
                    "scope": {"scene": "home", "region": "full_page", "viewport": "1440x900", "variant": "default"},
                    "decision_ref": "ADR-004",
                    "criteria": ["layout"],
                }],
            }), encoding="utf-8")
            frames_file = root / "run1-frames.yaml"
            frames_file.write_text(yaml_util.dump_yaml({
                "run_id": "run1",
                "frames": [{
                    "frame_id": "F1",
                    "frame_type": "keyframe",
                    "scene_id": "home",
                    "viewport": "1440x900",
                    "image_path": str(obs_img),
                }],
            }), encoding="utf-8")
            out_vdiff = root / "run1-visual-diff.json"
            proc_vd = subprocess.run(
                [
                    sys.executable, str(SCRIPTS_DIR / "ux.py"), "visual-diff",
                    "--contract", str(contract_file),
                    "--frames", str(frames_file),
                    "--out", str(out_vdiff),
                    "--json",
                ],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(proc_vd.returncode, 0, proc_vd.stderr)
            vd_data = json.loads(proc_vd.stdout)
            self.assertEqual(vd_data["summary"]["comparable"], 1)
            self.assertTrue(out_vdiff.is_file())

    def test_compile_brief_phase1_phase2_probe_isolation(self):
        ont = _sample_ontology()
        scenes = brief_mod.select_scenes(ont, ["detail"], 0)
        params = dict(
            ont=ont, track="leaf", scenes=scenes, url=ont["app_url"],
            data_summary="10 items", out_dir=".pm/experiments", run_name="iso-1",
            viewports="1440x900", ont_path=".pm/ux-scene-graph.yaml",
        )
        p1 = brief_mod.compile_brief(**params, phase="explore")
        self.assertNotIn("ux.py probe", p1)
        self.assertNotIn("ux.py visual-diff", p1)
        self.assertNotIn("visual-contract.json", p1)

        p2 = brief_mod.compile_brief(**params, phase="diagnose")
        self.assertIn("ux.py probe", p2)
        self.assertIn("ux.py visual-diff", p2)
        self.assertIn("visual-contract.json", p2)
        self.assertIn("hard defects", p2)
        self.assertIn("advisory slop", p2)
        self.assertIn("baseline fidelity", p2)

    def test_atlas_exposes_probes_visual_diffs_and_allowlists_baseline_images(self):
        atlas = _load("atlas_m3", "serve-atlas.py")
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            ont_file = root / "graph.yaml"
            ont_file.write_text(yaml_util.dump_yaml(_sample_ontology()), encoding="utf-8")
            base_img = root / "baseline.png"
            _write_minimal_png(base_img, 8, 8, (1, 2, 3))

            (root / "r1-probe.json").write_text(json.dumps({
                "schema_version": "1.0",
                "summary": {"hard_defect_count": 0, "advisory_count": 1},
                "hard_defects": [],
                "advisory": [{"rule": "side-tab"}],
            }), encoding="utf-8")
            (root / "r1-visual-diff.json").write_text(json.dumps({
                "schema_version": "1.0",
                "run_id": "r1",
                "summary": {"total_bindings": 1, "comparable": 1, "unassessed": 0, "out_of_scope": 0},
                "results": [{"binding_id": "b1", "eligibility": "comparable", "baseline_image": "baseline.png"}],
            }), encoding="utf-8")

            payload = atlas.build_atlas_payload(root, ont_file, root)
            self.assertEqual(len(payload["probes"]), 1)
            self.assertEqual(payload["probes"][0]["run_id"], "r1")
            self.assertEqual(len(payload["visual_diffs"]), 1)
            self.assertEqual(payload["visual_diffs"][0]["run_id"], "r1")
            self.assertIn(base_img.resolve(), payload["_allowed_images"])


class TestMilestoneM6LiveProbesAndManagedEngines(unittest.TestCase):
    def test_managed_impeccable_discovery_priority(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            fake_home = root / "home"
            managed = fake_home / ".local" / "share" / "design-engines" / "impeccable" / "impeccable"
            managed.parent.mkdir(parents=True, exist_ok=True)
            managed.write_text("#!/bin/sh\n", encoding="utf-8")

            env_primary = root / "env-primary"
            env_primary.write_text("#!/bin/sh\n", encoding="utf-8")
            env_secondary = root / "env-secondary"
            env_secondary.write_text("#!/bin/sh\n", encoding="utf-8")
            path_bin = root / "path-bin"
            path_bin.write_text("#!/bin/sh\n", encoding="utf-8")
            legacy_bin = root / "legacy-bin"
            legacy_bin.write_text("#!/bin/sh\n", encoding="utf-8")

            for mod in (probe_mod, vdiff_mod):
                with mock.patch.object(Path, "home", return_value=fake_home), \
                     mock.patch.object(mod, "LEGACY_IMPECCABLE_BIN", legacy_bin), \
                     mock.patch.object(mod.shutil, "which", return_value=str(path_bin)):
                    # 1. DESIGN_ENGINE_IMPECCABLE_BIN wins over everything
                    with mock.patch.dict(os.environ, {
                        "DESIGN_ENGINE_IMPECCABLE_BIN": str(env_primary),
                        "GENIMAGES_IMPECCABLE_BIN": str(env_secondary),
                    }, clear=False):
                        self.assertEqual(mod.discover_impeccable_bin(), env_primary)

                    # 2. GENIMAGES_IMPECCABLE_BIN wins when primary unset
                    with mock.patch.dict(os.environ, {
                        "DESIGN_ENGINE_IMPECCABLE_BIN": "",
                        "GENIMAGES_IMPECCABLE_BIN": str(env_secondary),
                    }, clear=False):
                        self.assertEqual(mod.discover_impeccable_bin(), env_secondary)

                    # 3. Managed path wins over PATH and legacy
                    with mock.patch.dict(os.environ, {
                        "DESIGN_ENGINE_IMPECCABLE_BIN": "",
                        "GENIMAGES_IMPECCABLE_BIN": "",
                    }, clear=False):
                        self.assertEqual(mod.discover_impeccable_bin(), managed)

                    # 4. PATH wins when managed missing
                    managed.unlink()
                    try:
                        with mock.patch.dict(os.environ, {
                            "DESIGN_ENGINE_IMPECCABLE_BIN": "",
                            "GENIMAGES_IMPECCABLE_BIN": "",
                        }, clear=False):
                            self.assertEqual(mod.discover_impeccable_bin(), path_bin)
                    finally:
                        managed.write_text("#!/bin/sh\n", encoding="utf-8")

                # 5. Legacy fallback when managed and PATH missing
                managed.unlink()
                try:
                    with mock.patch.object(Path, "home", return_value=fake_home), \
                         mock.patch.object(mod, "LEGACY_IMPECCABLE_BIN", legacy_bin), \
                         mock.patch.object(mod.shutil, "which", return_value=None), \
                         mock.patch.dict(os.environ, {
                             "DESIGN_ENGINE_IMPECCABLE_BIN": "",
                             "GENIMAGES_IMPECCABLE_BIN": "",
                         }, clear=False):
                        self.assertEqual(mod.discover_impeccable_bin(), legacy_bin)
                finally:
                    managed.write_text("#!/bin/sh\n", encoding="utf-8")

    def test_probe_hub_group_auto_projection(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            ws = root / "output"
            design_dir = ws / "_design"
            design_dir.mkdir(parents=True, exist_ok=True)

            # Case 1: Only bundle JSON exists -> auto-projects DESIGN.md for token-drift
            bundle = {
                "group": "Studio Alpha",
                "design_system": {
                    "group": "Studio Alpha",
                    "world_id": "warm-editorial",
                    "world_name": "Warm Editorial",
                    "tokens": {
                        "colors": {"bg": "#faf7f2", "ink": "#1f2937"},
                        "fonts": {"display": "Newsreader"},
                    },
                },
            }
            (design_dir / "studio-alpha.json").write_text(json.dumps(bundle), encoding="utf-8")

            sample = root / "page.html"
            sample.write_text(
                "<html><head><style>body { background: #faf7f2; color: #1f2937; border-color: #ff00aa; }</style></head>"
                "<body><h1>Hi</h1></body></html>",
                encoding="utf-8",
            )
            rep = probe_mod.run_probe(sample, group="Studio Alpha", workspace=ws, disable_impeccable=True)
            drift = [f for f in rep["advisory"] if f["rule"] == "token-drift"]
            self.assertEqual(len(drift), 1)
            self.assertEqual(drift[0]["snippet"], "#ff00aa")

            # Case 2: Projected DESIGN.md exists and takes precedence over bundle JSON
            proj_dir = design_dir / "_projected" / "studio-alpha"
            proj_dir.mkdir(parents=True, exist_ok=True)
            (proj_dir / "DESIGN.md").write_text(
                "---\ncolors:\n  bg: \"#faf7f2\"\n  ink: \"#1f2937\"\n  accent: \"#ff00aa\"\n---\n",
                encoding="utf-8",
            )
            rep2 = probe_mod.run_probe(sample, group="Studio Alpha", workspace=ws, disable_impeccable=True)
            drift2 = [f for f in rep2["advisory"] if f["rule"] == "token-drift"]
            self.assertEqual(drift2, [])

    def test_live_probe_missing_chrome_fallback(self):
        with mock.patch.object(probe_mod.live_probe, "discover_chrome_bin", return_value=None):
            rep = probe_mod.run_probe("http://127.0.0.1:9", live=True, disable_impeccable=True)
            self.assertEqual(rep["mode"], "live-fallback")
            self.assertEqual(rep["summary"]["hard_defect_count"], 0)
            self.assertTrue(rep.get("warnings"))
            self.assertIn("Chrome", rep["warnings"][0])

    def test_live_probe_real_http_server_with_headless_chrome(self):
        if live_mod.discover_chrome_bin() is None or live_mod.discover_node_bin() is None:
            self.skipTest("Headless Chrome or Node.js not available in this environment")

        html_body = (
            "<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'>"
            "<meta name='viewport' content='width=device-width, initial-scale=1'>"
            "<title>Live Probe Test</title>"
            "<style>"
            "body { margin: 0; font-family: 'Inter', sans-serif; background: #ffffff; color: #111111; }"
            ".wide { width: 900px; height: 24px; background: #eeeeee; }"
            ".tiny-btn { width: 16px; height: 16px; padding: 0; border: 1px solid #333; display: inline-block; }"
            ".low-contrast { color: #cccccc; background: #ffffff; }"
            "</style></head><body>"
            "<main>"
            "<h1>Live Probe Fixture</h1>"
            "<div class='wide'>Overflowing block at 390px viewport</div>"
            "<div style='width:200px;overflow-x:hidden;white-space:nowrap'><span style='display:inline-block;width:190px'>spacer</span><button style='width:80px;height:28px'>ClippedAction</button></div>"
            "<button class='tiny-btn' aria-label='tiny'>x</button>"
            "<p class='low-contrast'>Low contrast sample text</p>"
            "<img src='/missing-asset.png'>"
            "</main></body></html>"
        ).encode("utf-8")

        class _Handler(BaseHTTPRequestHandler):
            def do_GET(self):  # noqa: N802
                if self.path == "/" or self.path.startswith("/index"):
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.send_header("Content-Length", str(len(html_body)))
                    self.end_headers()
                    self.wfile.write(html_body)
                else:
                    self.send_response(404)
                    self.end_headers()

            def log_message(self, format, *args):  # noqa: A002
                return

        server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
        port = server.server_address[1]
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with tempfile.TemporaryDirectory() as td:
                out_json = Path(td) / "live-probe.json"
                url = f"http://127.0.0.1:{port}/"
                proc = subprocess.run(
                    [
                        sys.executable, str(SCRIPTS_DIR / "ux.py"), "probe", url,
                        "--live", "--viewports", "1440x900,390x844",
                        "--out", str(out_json), "--json",
                    ],
                    capture_output=True,
                    text=True,
                    timeout=60,
                    check=False,
                )
                self.assertEqual(proc.returncode, 2, f"Expected exit 2, got {proc.returncode}; stderr={proc.stderr}")
                self.assertTrue(out_json.is_file())
                data = json.loads(proc.stdout)
                self.assertEqual(data["schema_version"], "1.0")
                self.assertEqual(data["mode"], "live")
                self.assertEqual(data["viewports"], ["1440x900", "390x844"])
                self.assertIn("dom-invariants", data["engines_used"])
                self.assertIn("builtin-static", data["engines_used"])
                if probe_mod.discover_impeccable_bin() is not None:
                    self.assertIn("impeccable-detect", data["engines_used"])
                if live_mod.discover_axe_script() is not None:
                    self.assertIn("axe-core", data["engines_used"])
                    axe_findings = [f for f in data["hard_defects"] if f["engine"] == "axe-core"]
                    self.assertTrue(axe_findings, "Expected axe-core violations on fixture page")
                    self.assertTrue(all(f.get("viewport") in {"1440x900", "390x844"} for f in axe_findings))

                overflow_findings = [
                    f for f in data["hard_defects"]
                    if f["rule"] == "dom-horizontal-overflow" and f.get("viewport") == "390x844"
                ]
                self.assertTrue(overflow_findings, "Expected horizontal overflow finding at 390x844")
                undersized = [f for f in data["hard_defects"] if f["rule"] == "dom-undersized-target"]
                self.assertTrue(undersized, "Expected undersized target finding")
                clipped = [f for f in data["hard_defects"] if f["rule"] == "dom-clipped-target"]
                self.assertTrue(clipped, "Expected silently clipped target finding under overflow-x:hidden")
                adv_rules = {f["rule"] for f in data["advisory"]}
                self.assertIn("overused-font", adv_rules)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=3)


class TestMilestoneM18PrecisionDiffAndMultiProjectAtlas(unittest.TestCase):
    def test_visual_diff_actual_single_image_and_dpr_normalization(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            comp_img = root / "comp-4k.png"
            actual_img = root / "actual-1440.png"
            # Create 3840x2160 comp and 1440x810 actual (both 16:9) via Pillow if available
            if vdiff_mod.Image is None:
                self.skipTest("Pillow required for DPR normalization test")
            vdiff_mod.Image.new("RGB", (3840, 2160), (24, 22, 20)).save(comp_img, format="PNG")
            vdiff_mod.Image.new("RGB", (1440, 810), (24, 22, 20)).save(actual_img, format="PNG")

            contract_file = root / "visual-contract.json"
            contract_file.write_text(json.dumps({
                "schema_version": "1.0",
                "group": "Songkeep-Test",
                "bindings": [{
                    "binding_id": "home-baseline",
                    "role": "baseline",
                    "source": {"path": str(comp_img)},
                    "scope": {
                        "scene": "home_showcase",
                        "region": "full_stage",
                        "viewport": "1440x810",
                        "variant": "default",
                    },
                    "decision_ref": "ADR-TEST-001",
                    "criteria": ["warm_palette"],
                }],
            }), encoding="utf-8")
            out_file = root / "home-visual-diff.json"

            proc = subprocess.run(
                [
                    sys.executable, str(SCRIPTS_DIR / "ux.py"), "visual-diff",
                    "--contract", str(contract_file),
                    "--actual", str(actual_img),
                    "--scene", "home_showcase",
                    "--region", "full_stage",
                    "--viewport", "1440x810",
                    "--variant", "default",
                    "--out", str(out_file),
                    "--json",
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            self.assertTrue(out_file.is_file())
            report = json.loads(proc.stdout)
            self.assertEqual(report["summary"]["comparable"], 1)
            entry = report["results"][0]
            self.assertEqual(entry["eligibility"], "comparable")
            comp = entry["comparison"]
            self.assertEqual(comp["status"], "compared")
            self.assertTrue(comp["dpr_normalized"])
            self.assertTrue(comp["size_match"])
            self.assertEqual(comp["original_comp_size"], [3840, 2160])
            self.assertEqual(comp["original_actual_size"], [1440, 810])
            self.assertEqual(comp["normalized_size"], [1440, 810])

    def test_multi_project_atlas_endpoints_and_pm_root_scan(self):
        from urllib.request import urlopen
        from urllib.error import HTTPError

        atlas = _load("atlas_m18", "serve-atlas.py")
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            p1 = root / "studio"
            p2 = root / "songkeep"
            (p1 / ".pm" / "experiments").mkdir(parents=True)
            (p2 / ".pm").mkdir(parents=True)

            ont1 = _sample_ontology()
            ont1["app_name"] = "GenImages Studio"
            (p1 / ".pm" / "ux-scene-graph.yaml").write_text(yaml_util.dump_yaml(ont1), encoding="utf-8")

            ont2 = _sample_ontology()
            ont2["app_name"] = "Songkeep"
            (p2 / ".pm" / "ux-scene-graph.yaml").write_text(yaml_util.dump_yaml(ont2), encoding="utf-8")
            shot2 = p2 / ".pm" / "home-1440x810.png"
            _write_minimal_png(shot2, 16, 9, (12, 14, 18))
            (p2 / ".pm" / "home-live-probe.json").write_text(json.dumps({
                "schema_version": "1.0",
                "summary": {"hard_defect_count": 0, "advisory_count": 0},
                "hard_defects": [],
                "advisory": [],
            }), encoding="utf-8")
            (p2 / ".pm" / "home-visual-diff.json").write_text(json.dumps({
                "schema_version": "1.0",
                "run_id": "home-1440x810",
                "summary": {"total_bindings": 1, "comparable": 1, "unassessed": 0, "out_of_scope": 0},
                "results": [{
                    "binding_id": "b1",
                    "eligibility": "comparable",
                    "observed_image": ".pm/home-1440x810.png",
                }],
            }), encoding="utf-8")

            specs = atlas.parse_project_specs([f"studio={p1}", f"songkeep={p2}"])
            server = ThreadingHTTPServer(("127.0.0.1", 0), atlas.make_handler(projects=specs))
            port = server.server_address[1]
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with urlopen(f"http://127.0.0.1:{port}/api/projects") as resp:
                    proj_data = json.loads(resp.read().decode("utf-8"))
                self.assertEqual(proj_data["active_default"], "studio")
                self.assertEqual([p["id"] for p in proj_data["projects"]], ["studio", "songkeep"])
                self.assertEqual(proj_data["projects"][1]["name"], "Songkeep")

                with urlopen(f"http://127.0.0.1:{port}/api/atlas?project=songkeep") as resp:
                    atlas_sk = json.loads(resp.read().decode("utf-8"))
                self.assertEqual(atlas_sk["project_id"], "songkeep")
                self.assertEqual(atlas_sk["ontology"]["app_name"], "Songkeep")
                self.assertEqual(len(atlas_sk["probes"]), 1)
                self.assertEqual(atlas_sk["probes"][0]["run_id"], "home-live")
                self.assertEqual(len(atlas_sk["visual_diffs"]), 1)
                self.assertEqual(atlas_sk["visual_diffs"][0]["run_id"], "home-1440x810")

                with urlopen(f"http://127.0.0.1:{port}/files/.pm/home-1440x810.png?project=songkeep") as resp:
                    self.assertEqual(resp.status, 200)
                    self.assertTrue(resp.read().startswith(b"\x89PNG"))

                with self.assertRaises(HTTPError) as ctx:
                    urlopen(f"http://127.0.0.1:{port}/api/atlas?project=nonexistent")
                self.assertEqual(ctx.exception.code, 404)
            finally:
                server.shutdown()
                server.server_close()
                thread.join(timeout=3)


if __name__ == "__main__":
    unittest.main()
