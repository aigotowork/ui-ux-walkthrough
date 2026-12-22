#!/usr/bin/env python3
"""Validator, inheritance resolver, report summarizer, and semantic differ for UI JourneyTrace (*-frames.yaml).

Implements I-Frame (keyframe) + P-Frame (delta) + T-Frame (waypoint) verification:
  1. Validates frame schema, unique frame_id, base_frame_id/from_frame_id links, focus_bbox, and cycle safety.
  2. Enforces delta discipline, unified pattern rule IDs (<pattern_id>.<rule_no>), and controlled assertions.
  3. Cross-checks scene_id & via_ux_id against SceneGraph (.pm/ux-scene-graph.yaml).
  4. Resolves any delta frame's full effective state via SceneGraph (+) Keyframe (+) Delta chain (--resolve).
  5. Auto-derives report skeleton (Friction, SituatedMoments, OntologyDrift, SceneGraphDelta) (--summarize).
  6. Computes viewport-aware, multi-frame-safe cross-version semantic diff (--diff old.yaml new.yaml).
"""

from __future__ import annotations

import copy
import json
import re
import sys
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from _yaml_util import dump_yaml, load_doc, parse_pattern_catalog  # noqa: E402

VALID_FRAME_TYPES = {"keyframe", "delta", "waypoint"}
VALID_FRICTION = {"smooth", "hesitation", "mismatch", "frustrated"}
VALID_FRICTION_SCOPES = {"control", "component", "scene"}
FRICTION_RANK = {"smooth": 0, "hesitation": 1, "mismatch": 2, "frustrated": 3}
CONTROLLED_ASSERTION_RE = re.compile(r"^[a-z][a-z0-9_]+\.\d+__[a-z0-9_]+$")
UNIFIED_RULE_RE = re.compile(r"^[a-z][a-z0-9_]+\.\d+$")


def normalize_rule_id(rule: str) -> str:
    return str(rule).replace("#", ".")


def _validate_bbox(bbox: Any, label: str, errors: list[str]) -> None:
    if bbox is None:
        return
    if not isinstance(bbox, list) or len(bbox) != 4:
        errors.append(f"{label}: focus_bbox must be a 4-element list [x, y, w, h].")
        return
    for v in bbox:
        if not isinstance(v, (int, float)) or isinstance(v, bool) or not (0.0 <= float(v) <= 1.0):
            errors.append(f"{label}: focus_bbox values must be numbers in [0, 1], got {bbox}.")
            return
    x, y, w, h = bbox
    if w <= 0 or h <= 0 or x + w > 1 or y + h > 1:
        errors.append(f"{label}: bbox must have positive area within the image.")


def extract_ontology_index(ont: dict[str, Any] | None) -> tuple[dict[str, dict[str, Any]], set[str]]:
    scenes_by_id: dict[str, dict[str, Any]] = {}
    ux_ids: set[str] = set()
    if not ont:
        return scenes_by_id, ux_ids
    for s in ont.get("scenes") or []:
        sid = s.get("id")
        if sid:
            scenes_by_id[sid] = s
        for c in s.get("components") or []:
            for a in c.get("affordances") or []:
                if a.get("ux_id"):
                    ux_ids.add(a["ux_id"])
    return scenes_by_id, ux_ids


def validate_trace(doc: dict[str, Any], ont: dict[str, Any] | None = None) -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []
    drift_items: list[dict[str, Any]] = []
    catalog = parse_pattern_catalog()
    rules = {f"{pid}.{i}" for pid, p in catalog.items() for i in range(1, len(p["invariants"]) + 1)}

    frames = doc.get("frames") or []
    if not isinstance(frames, list) or not frames:
        errors.append("Missing or empty 'frames' list.")
        return {"errors": errors, "warnings": warnings, "summary": {}, "drift": []}

    if any(not isinstance(frame, dict) for frame in frames):
        return {"errors": ["Each frame must be a mapping."], "warnings": [], "summary": {}, "drift": []}
    scenes_by_id, ux_ids = extract_ontology_index(ont)
    by_id: dict[str, dict[str, Any]] = {}
    counts = {"keyframe": 0, "delta": 0, "waypoint": 0}
    friction_counts = {k: 0 for k in VALID_FRICTION}
    touched_scenes: set[str] = set()

    for f in frames:
        fid = f.get("frame_id")
        if not fid or not isinstance(fid, str):
            errors.append(f"Frame missing string 'frame_id': {f}")
            continue
        if fid in by_id:
            errors.append(f"Duplicate frame_id: '{fid}'.")
        by_id[fid] = f

    viewports = {}
    for fid, f in by_id.items():
        if any(not isinstance(f.get(k, {}), dict) for k in ("assertions", "visual_delta", "runtime_state", "situated_cognition", "cognition_delta", "ontology_diff")):
            errors.append(f"Frame '{fid}': state, cognition, assertions and drift must be mappings.")
            continue
        if any(f.get(k) is not None and not isinstance(f[k], str) for k in ("scene_id", "frame_type", "base_frame_id", "from_frame_id", "via_ux_id", "viewport", "focus_scope", "image_path")):
            errors.append(f"Frame '{fid}': IDs, type, viewport, focus and path must be strings.")
            continue
        ftype = f.get("frame_type")
        sid = f.get("scene_id")
        if ftype not in VALID_FRAME_TYPES:
            errors.append(f"Frame '{fid}': invalid frame_type '{ftype}'.")
            continue
        counts[ftype] += 1
        if not sid:
            errors.append(f"Frame '{fid}': missing 'scene_id'.")
        else:
            touched_scenes.add(sid)
            if scenes_by_id and sid not in scenes_by_id:
                warnings.append(f"[NEW_SCENE] Frame '{fid}' references scene_id '{sid}' not yet in SceneGraph.")
                drift_items.append({"frame_id": fid, "scene_id": sid, "type": "new_scene_discovered", "detail": sid})

        from_id = f.get("from_frame_id")
        if from_id is not None and from_id not in viewports:
            errors.append(f"Frame '{fid}': from_frame_id '{from_id}' must point to an earlier frame.")
        base = f.get("base_frame_id")
        if ftype != "delta" and base is not None:
            errors.append(f"Frame '{fid}': only deltas may inherit.")
        if ftype == "delta" and base:
            if base not in viewports or by_id[base].get("frame_type") == "waypoint":
                errors.append(f"Frame '{fid}': base must be an earlier keyframe or delta.")
            else:
                parent = by_id[base].get("scene_id")
                scene = scenes_by_id.get(sid, {})
                local = (scene.get("kind") == "inline_disclosure" and scene.get("parent_id") == parent
                         if scene else str(sid).startswith(f"{parent}."))
                if sid != parent and not local:
                    errors.append(f"Frame '{fid}': unrelated base scene.")
                if f.get("viewport") and f["viewport"] != viewports[base]:
                    errors.append(f"Frame '{fid}': viewport change requires a keyframe.")
        viewports[fid] = f.get("viewport") or viewports.get(base)
        if "transition_reversible" in f and (not isinstance(f["transition_reversible"], bool)
                or not from_id or by_id.get(from_id, {}).get("scene_id") == sid or ftype == "waypoint" or not f.get("via_ux_id")):
            errors.append(f"Frame '{fid}': transition_reversible requires a boolean, cross-scene evidence and via_ux_id.")

        via_ux = f.get("via_ux_id")
        if via_ux and ux_ids and via_ux not in ux_ids:
            if str(via_ux).startswith("unregistered."):
                drift_items.append({"frame_id": fid, "scene_id": sid, "type": "unregistered_trigger", "ux_id": via_ux})
            else:
                warnings.append(f"[UX_ID] Frame '{fid}' via_ux_id '{via_ux}' not found in SceneGraph.")

        _validate_bbox(f.get("focus_bbox"), f"Frame '{fid}'", errors)

        ft = f.get("friction_target")
        if ft is not None:
            if not isinstance(ft, dict):
                errors.append(f"Frame '{fid}': friction_target must be a mapping.")
            else:
                fscope = ft.get("scope")
                if fscope not in VALID_FRICTION_SCOPES:
                    errors.append(f"Frame '{fid}': friction_target.scope must be one of {sorted(VALID_FRICTION_SCOPES)}, got '{fscope}'.")
                elif fscope == "control":
                    t_ux = ft.get("ux_id")
                    if not t_ux or not isinstance(t_ux, str):
                        errors.append(f"Frame '{fid}': friction_target with scope='control' requires string 'ux_id'.")
                    elif ux_ids and t_ux not in ux_ids and not t_ux.startswith("unregistered."):
                        warnings.append(f"[FRICTION_TARGET] Frame '{fid}' friction_target.ux_id '{t_ux}' not found in SceneGraph.")
                elif fscope == "component":
                    t_cid = ft.get("component_id")
                    if not t_cid or not isinstance(t_cid, str):
                        errors.append(f"Frame '{fid}': friction_target with scope='component' requires string 'component_id'.")
                    elif scenes_by_id and sid in scenes_by_id:
                        comp_ids = {c.get("id") for c in (scenes_by_id[sid].get("components") or [])}
                        if t_cid not in comp_ids:
                            warnings.append(f"[FRICTION_TARGET] Frame '{fid}' friction_target.component_id '{t_cid}' not found in scene '{sid}'.")
                elif fscope == "scene":
                    rel = ft.get("related_components")
                    if rel is not None and (not isinstance(rel, list) or any(not isinstance(x, str) for x in rel)):
                        errors.append(f"Frame '{fid}': friction_target.related_components must be a list of strings.")
                    elif rel and scenes_by_id and sid in scenes_by_id:
                        comp_ids = {c.get("id") for c in (scenes_by_id[sid].get("components") or [])}
                        for rcid in rel:
                            if rcid not in comp_ids:
                                warnings.append(f"[FRICTION_TARGET] Frame '{fid}' friction_target.related_components '{rcid}' not found in scene '{sid}'.")

        if ftype == "keyframe":
            if not f.get("image_path"):
                errors.append(f"Keyframe '{fid}': missing 'image_path'.")
            if not f.get("viewport"):
                errors.append(f"[VIEWPORT] Keyframe '{fid}' missing 'viewport'.")
            cog = f.get("situated_cognition") or {}
            fd = cog.get("friction_delta")
            if fd and fd not in VALID_FRICTION:
                errors.append(f"Keyframe '{fid}': invalid friction_delta '{fd}'.")
            elif fd:
                friction_counts[fd] += 1
                if fd != "smooth" and ft is None:
                    warnings.append(f"[MISSING_FRICTION_TARGET] Frame '{fid}' has friction_delta='{fd}' without explicit friction_target.")
        elif ftype == "delta":
            base_id = f.get("base_frame_id")
            if not base_id:
                errors.append(f"Delta frame '{fid}': missing required 'base_frame_id'.")
            elif base_id not in by_id:
                errors.append(f"Delta frame '{fid}': base_frame_id '{base_id}' not found.")
            if not f.get("image_path"):
                errors.append(f"Delta frame '{fid}': missing 'image_path'.")
            if not f.get("focus_scope"):
                errors.append(f"Delta frame '{fid}': missing required 'focus_scope'.")
            has_diff = any(f.get(k) for k in ("visual_delta", "cognition_delta", "ontology_diff", "assertions"))
            if not has_diff:
                errors.append(f"Delta frame '{fid}': must record at least one change (visual_delta/cognition_delta/ontology_diff/assertions).")
            if f.get("runtime_state"):
                warnings.append(f"[DELTA_BLOAT] Delta frame '{fid}' defines full 'runtime_state'; prefer 'visual_delta' to avoid repetition.")
            cd = f.get("cognition_delta") or {}
            fd = cd.get("friction_delta")
            if fd and fd not in VALID_FRICTION:
                errors.append(f"Delta frame '{fid}': invalid friction_delta '{fd}'.")
            elif fd:
                friction_counts[fd] += 1
                if fd != "smooth" and ft is None:
                    warnings.append(f"[MISSING_FRICTION_TARGET] Frame '{fid}' has friction_delta='{fd}' without explicit friction_target.")
        elif ftype == "waypoint":
            fd = f.get("friction_delta", "smooth")
            if fd not in VALID_FRICTION:
                errors.append(f"Waypoint '{fid}': invalid friction_delta '{fd}'.")
            else:
                friction_counts[fd] += 1

        for ak in (f.get("assertions") or {}).keys():
            if not isinstance(f["assertions"][ak], bool):
                errors.append(f"Frame '{fid}': assertion '{ak}' must be boolean.")
            if not CONTROLLED_ASSERTION_RE.match(str(ak)):
                warnings.append(
                    f"[ASSERTION_NAMING] Frame '{fid}' assertion '{ak}' does not follow '<pattern_id>.<rule_no>__<slug>' (lowercase pattern slug + integer + '__' + snake_case, e.g. 'gallery_queue.1__direct_entry'; reduces cross-version diff comparability)."
                )
            elif ak.split("__", 1)[0] not in rules:
                errors.append(f"Frame '{fid}': unknown assertion rule '{ak}'.")

        od = f.get("ontology_diff") or {}
        if any(not isinstance(items, list) or any(not isinstance(v, str) for v in items)
               for items in (od.get(k, []) for k in ("violated_invariants", "unregistered_elements", "missing_affordances"))):
            errors.append(f"Frame '{fid}': drift fields must be string lists.")
            continue
        for inv in od.get("violated_invariants") or []:
            inv_s = str(inv)
            if inv_s not in rules:
                errors.append(
                    f"[RULE_SYNTAX] Frame '{fid}' violated_invariant '{inv_s}' must reference a catalog rule (pattern_id.rule_no)."
                )
            drift_items.append({"frame_id": fid, "scene_id": sid, "type": "invariant_violation", "detail": normalize_rule_id(inv_s)})
        for ue in od.get("unregistered_elements") or []:
            drift_items.append({"frame_id": fid, "scene_id": sid, "type": "undocumented_control", "detail": ue})
        for ma in od.get("missing_affordances") or []:
            drift_items.append({"frame_id": fid, "scene_id": sid, "type": "missing_affordance", "detail": ma})

    summary = {
        "total_frames": len(frames),
        "by_type": counts,
        "friction_counts": friction_counts,
        "touched_scenes": sorted(touched_scenes),
        "drift_count": len(drift_items),
    }
    return {"errors": errors, "warnings": warnings, "summary": summary, "drift": drift_items}


def resolve_frame(doc: dict[str, Any], target_fid: str, ont: dict[str, Any] | None = None) -> dict[str, Any]:
    frames = doc.get("frames") or []
    by_id = {f["frame_id"]: f for f in frames if "frame_id" in f}
    if target_fid not in by_id:
        raise KeyError(f"Frame '{target_fid}' not found.")

    chain: list[dict[str, Any]] = []
    cur: str | None = target_fid
    seen: set[str] = set()
    while cur and cur in by_id:
        if cur in seen:
            raise RuntimeError(f"Cycle in base_frame_id chain at '{cur}'.")
        seen.add(cur)
        chain.append(by_id[cur])
        cur = by_id[cur].get("base_frame_id")
    chain.reverse()

    scenes_by_id, _ = extract_ontology_index(ont)
    target = chain[-1]
    scene_meta = scenes_by_id.get(target.get("scene_id", ""), {})

    effective: dict[str, Any] = {
        "frame_id": target_fid,
        "frame_type": target.get("frame_type"),
        "inheritance_chain": [f["frame_id"] for f in chain],
        "scene_id": target.get("scene_id"),
        "scene_patterns": scene_meta.get("patterns", []),
        "scene_hosts_needs": scene_meta.get("hosts_needs", []),
        "image_path": target.get("image_path"),
        "viewport": None,
        "focus_scope": target.get("focus_scope"),
        "friction_target": target.get("friction_target"),
        "runtime_state": {},
        "situated_cognition": {},
        "assertions": {},
        "violated_invariants": [],
        "unregistered_elements": [],
        "missing_affordances": [],
    }

    for f in chain:
        if f.get("viewport"):
            effective["viewport"] = f["viewport"]
        if f.get("runtime_state"):
            effective["runtime_state"].update(copy.deepcopy(f["runtime_state"]))
        vd = f.get("visual_delta") or {}
        if isinstance(vd.get("added"), dict):
            effective["runtime_state"].update(vd["added"])
        if isinstance(vd.get("changed"), dict):
            effective["runtime_state"].update(vd["changed"])
        for rem in vd.get("removed") or []:
            effective["runtime_state"].pop(rem, None)
        if f.get("situated_cognition"):
            effective["situated_cognition"].update(copy.deepcopy(f["situated_cognition"]))
        if f.get("cognition_delta"):
            effective["situated_cognition"].update(copy.deepcopy(f["cognition_delta"]))
        if f.get("assertions"):
            effective["assertions"].update(copy.deepcopy(f["assertions"]))
        od = f.get("ontology_diff") or {}
        for key in ("violated_invariants", "unregistered_elements", "missing_affordances"):
            if key in od:
                effective[key] = list(dict.fromkeys(od[key]))

    return effective


def semantic_diff(old_doc: dict[str, Any], new_doc: dict[str, Any]) -> dict[str, Any]:
    def index_by_scope(doc: dict[str, Any]) -> dict[str, dict[str, Any]]:
        idx: dict[str, dict[str, Any]] = {}
        occ: dict[str, int] = {}
        for f in doc.get("frames") or []:
            if f.get("frame_type") == "waypoint":
                continue
            resolved = resolve_frame(doc, f["frame_id"])
            vp = resolved.get("viewport") or "default"
            scope = resolved.get("focus_scope") or "baseline"
            base_key = f"{resolved.get('scene_id', '?')}::{vp}::{scope}"
            count = occ.get(base_key, 0) + 1
            occ[base_key] = count
            key = base_key if count == 1 else f"{base_key}#{count}"
            # Inheritance reconstructs the UI, but only this observation can attest a retest.
            idx[key] = f
        return idx

    old_idx = index_by_scope(old_doc)
    new_idx = index_by_scope(new_doc)
    changes: list[dict[str, Any]] = []

    common = old_idx.keys() & new_idx.keys()
    coverage = {
        "not_retested": {k: old_idx[k]["frame_id"] for k in sorted(old_idx.keys() - common)},
        "first_observed": {k: new_idx[k]["frame_id"] for k in sorted(new_idx.keys() - common)},
        "partial_checks": [],
    }
    for key in sorted(common):
        a, b = old_idx[key], new_idx[key]
        def observations(frame):
            cog = frame.get("cognition_delta") or frame.get("situated_cognition") or {}
            checks = {**frame.get("ontology_diff", {}), **frame.get("assertions", {})}
            if "friction_delta" in cog:
                checks["friction_delta"] = cog["friction_delta"]
            return checks

        left, right = observations(a), observations(b)
        shared = left.keys() & right.keys()
        link = {"scope": key, "old_frame": a["frame_id"], "new_frame": b["frame_id"]}
        if left.keys() != right.keys() or not shared:
            coverage["partial_checks"].append({**link, "not_retested": sorted(left.keys() - shared),
                                                "first_observed": sorted(right.keys() - shared),
                                                "shared_count": len(shared)})
        old_f, new_f = left.get("friction_delta"), right.get("friction_delta")

        def observed_sets(field):
            return (set(left[field]), set(right[field])) if field in shared else (set(), set())

        old_inv, new_inv = observed_sets("violated_invariants")
        old_unreg, new_unreg = observed_sets("unregistered_elements")
        old_miss, new_miss = observed_sets("missing_affordances")
        assertion_flips = {
            k: {"before": left[k], "after": right[k]}
            for k in sorted(shared & a.get("assertions", {}).keys() & b.get("assertions", {}).keys())
            if left[k] != right[k]
        }
        if (
            ("friction_delta" in shared and old_f != new_f)
            or old_inv != new_inv
            or old_unreg != new_unreg
            or old_miss != new_miss
            or assertion_flips
        ):
            directions = {flip["after"] for k, flip in assertion_flips.items() if CONTROLLED_ASSERTION_RE.fullmatch(k)}
            if old_f in FRICTION_RANK and new_f in FRICTION_RANK and old_f != new_f:
                directions.add(FRICTION_RANK[new_f] < FRICTION_RANK[old_f])
            if old_inv - new_inv or old_miss - new_miss:
                directions.add(True)
            if new_inv - old_inv or new_miss - old_miss:
                directions.add(False)
            trend = "mixed" if len(directions) == 2 else "improved" if True in directions else "regressed" if directions else "changed"
            changes.append({
                **link,
                "status": trend,
                "friction": {"before": old_f, "after": new_f},
                "resolved_invariants": sorted(old_inv - new_inv),
                "new_invariants": sorted(new_inv - old_inv),
                "resolved_missing_affordances": sorted(old_miss - new_miss),
                "new_missing_affordances": sorted(new_miss - old_miss),
                "resolved_unregistered_elements": sorted(old_unreg - new_unreg),
                "new_unregistered_elements": sorted(new_unreg - old_unreg),
                "assertion_flips": assertion_flips,
            })
    # A fix can change the destination scene. Surface unique leads without
    # treating a shared assertion name as proof that the tasks are equivalent.
    def checks_by_viewport(index):
        observations = {}
        for scope, frame in index.items():
            viewport = scope.split("::", 2)[1]
            for name, value in frame.get("assertions", {}).items():
                if CONTROLLED_ASSERTION_RE.fullmatch(name):
                    observations.setdefault((viewport, name), []).append(
                        {"scope": scope, "frame_id": frame["frame_id"], "value": value})
        return observations

    before, after = checks_by_viewport(old_idx), checks_by_viewport(new_idx)
    candidates = []
    for identity in sorted(before.keys() & after.keys()):
        if len(before[identity]) != 1 or len(after[identity]) != 1:
            continue
        source, target = before[identity][0], after[identity][0]
        if source["scope"] != target["scope"] and source["value"] != target["value"]:
            candidates.append({"assertion": identity[1], "before": source, "after": target})
    return {"compared_scopes": len(common), "coverage": coverage, "changes": changes,
            "review_candidates": candidates}


def scene_graph_delta(doc, ont):
    known, _ = extract_ontology_index(ont)
    frames = {f["frame_id"]: f for f in doc["frames"]}
    images = {}
    touched = set()
    edges = []
    for frame in frames.values():
        sid = frame["scene_id"]
        touched.add(sid)
        if frame["frame_type"] == "waypoint":
            continue
        images.setdefault(sid, frame["image_path"])
        if frame.get("transition_reversible") is False:
            via = frame["via_ux_id"]
            edges.append({"from": frames[frame["from_frame_id"]]["scene_id"], "to": sid,
                          "via_ux_id": via, "trigger": via, "reversible": False})
    nodes = []
    if ont is not None:
        for sid in sorted(touched - known.keys()):
            parent = sid.rpartition(".")[0]
            if parent not in known and parent not in touched:
                parent = None
            nodes.append({"id": sid, "parent_id": parent, "kind": "inline_disclosure" if parent else "modal_scene",
                          "status": "audited" if sid in images else "unvisited"})
    return {"audited_nodes": sorted(images), "newly_discovered_nodes": nodes,
            "broken_transitions": edges, "preview_images": {k: v for k, v in images.items() if not known.get(k, {}).get("preview_image")}}


def summarize_markdown(doc: dict[str, Any], ont: dict[str, Any] | None = None) -> str:
    """Auto-derive Markdown report sections from *-frames.yaml so Reviewer avoids double-entry."""
    val = validate_trace(doc, ont)
    s = val["summary"]
    fc = s.get("friction_counts", {})
    scenes_by_id, _ = extract_ontology_index(ont)

    lines: list[str] = [
        f"# 派生走查摘要（Auto-derived from `{doc.get('run_id', 'unknown')}`）",
        "",
        f"- **入口**：`{doc.get('app_url', '')}` ｜ **帧统计**：total={s.get('total_frames', 0)} (I={s['by_type']['keyframe']}, P={s['by_type']['delta']}, T={s['by_type']['waypoint']})",
        f"- **摩擦分布**：smooth={fc.get('smooth', 0)} | hesitation={fc.get('hesitation', 0)} | mismatch={fc.get('mismatch', 0)} | frustrated={fc.get('frustrated', 0)}",
        "",
        "## 3. 关键情境瞬间（自动提取自摩擦帧）",
    ]

    moment_count = 0
    for f in doc.get("frames") or []:
        if f.get("frame_type") == "waypoint":
            continue
        res = resolve_frame(doc, f["frame_id"], ont)
        cog = res.get("situated_cognition") or {}
        fd = cog.get("friction_delta", "smooth")
        if fd == "smooth" and not res.get("violated_invariants"):
            continue
        moment_count += 1
        ft_obj = res.get("friction_target")
        ft_text = "未显式声明（自动推断）"
        if isinstance(ft_obj, dict):
            fsc = ft_obj.get("scope", "scene")
            if fsc == "control":
                ft_text = f"control · `{ft_obj.get('ux_id', '')}`"
            elif fsc == "component":
                ft_text = f"component · `{ft_obj.get('component_id', '')}`"
            else:
                rel = ft_obj.get("related_components") or []
                ft_text = f"scene · 跨组件 `{', '.join(rel)}`" if rel else "scene · 页面整体"
        lines.extend([
            f"- **{f['frame_id']} · `{res['scene_id']}` ({res.get('viewport') or 'default'})**",
            f"  - **归因落点**：{ft_text}",
            f"  - **本质诉求**：{cog.get('essence_need', '—')}",
            f"  - **预期 / 下一意图**：{cog.get('expectation', '—')} ｜ `{cog.get('next_intent', '—')}`",
            f"  - **落差判定**：`{fd}`（证据：`{res.get('image_path') or '—'}`）",
        ])
    if moment_count == 0:
        lines.append("- （本轮无非 smooth 摩擦帧）")

    lines.extend([
        "",
        "## 5.2 本体漂移清单（自动汇总）",
        "| 帧 ID | 场景 ID | 漂移类型 | 详情 |",
        "|---|---|---|---|",
    ])
    if val["drift"]:
        for d in val["drift"]:
            lines.append(
                f"| `{d['frame_id']}` | `{d['scene_id']}` | `{d['type']}` | {d.get('detail') or d.get('ux_id') or ''} |"
            )
    else:
        lines.append("| — | — | — | 无漂移 |")

    delta_block = {"scene_graph_delta": scene_graph_delta(doc, ont)}
    lines.extend([
        "",
        "## 8. 场景图谱增量（自动派生；ux.py merge 读取原始帧链）",
        "```yaml",
        dump_yaml(delta_block),
        "```",
    ])
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else list(argv)
    if any(a in ("-h", "--help") for a in args):
        print(
            "Usage:\n"
            "  ux.py validate  <frames.yaml> [--ontology <ux-scene-graph.yaml>] [--resolve <frame_id>] [--json]\n"
            "  ux.py summarize <frames.yaml> [--ontology <ux-scene-graph.yaml>]\n"
            "  ux.py diff      <old-frames.yaml> <new-frames.yaml> [--json]"
        )
        return 0
    if not args or not any(not a.startswith("--") for a in args):
        print(
            "Usage:\n"
            "  ux.py validate  <frames.yaml> [--ontology <ux-scene-graph.yaml>] [--resolve <frame_id>] [--json]\n"
            "  ux.py summarize <frames.yaml> [--ontology <ux-scene-graph.yaml>]\n"
            "  ux.py diff      <old-frames.yaml> <new-frames.yaml> [--json]",
            file=sys.stderr,
        )
        return 2

    as_json = "--json" in args
    do_summarize = "--summarize" in args
    args = [a for a in args if a not in ("--json", "--summarize")]

    if args[0] == "--diff":
        if len(args) < 3:
            print("--diff requires <old-frames.yaml> <new-frames.yaml>", file=sys.stderr)
            return 2
        docs = [load_doc(Path(p)) for p in args[1:3]]
        for trace in docs:
            errors = validate_trace(trace)["errors"]
            if errors:
                raise ValueError("; ".join(errors))
        res = semantic_diff(*docs)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0

    frames_path = Path(args[0])
    ont_path: Path | None = None
    resolve_id: str | None = None
    i = 1
    while i < len(args):
        if args[i] == "--ontology" and i + 1 < len(args):
            ont_path = Path(args[i + 1])
            i += 2
        elif args[i] == "--resolve" and i + 1 < len(args):
            resolve_id = args[i + 1]
            i += 2
        else:
            i += 1

    doc = load_doc(frames_path)
    ont = load_doc(ont_path) if ont_path else None
    res = validate_trace(doc, ont)
    if res["errors"] and not as_json:
        print("\n".join(res["errors"]), file=sys.stderr)
        return 1

    if resolve_id:
        resolved = resolve_frame(doc, resolve_id, ont)
        print(json.dumps(resolved, ensure_ascii=False, indent=2))
        return 0

    if do_summarize:
        print(summarize_markdown(doc, ont))
        return 0

    if as_json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 1 if res["errors"] else 0

    s = res["summary"]
    print(f"JourneyTrace: {frames_path} (run_id={doc.get('run_id', '?')})")
    print(f"Errors: {len(res['errors'])} | Warnings: {len(res['warnings'])}")
    print(
        f"Frames: {s.get('total_frames', 0)} total "
        f"(keyframe={s['by_type']['keyframe']}, delta={s['by_type']['delta']}, waypoint={s['by_type']['waypoint']}) | "
        f"scenes={len(s.get('touched_scenes', []))} | drift={s.get('drift_count', 0)}"
    )
    fc = s.get("friction_counts", {})
    print(f"Friction: smooth={fc.get('smooth', 0)} hesitation={fc.get('hesitation', 0)} mismatch={fc.get('mismatch', 0)} frustrated={fc.get('frustrated', 0)}")
    if res["errors"]:
        print(f"\nErrors ({len(res['errors'])}):")
        for e in res["errors"]:
            print(f"  [ERR] {e}")
    if res["warnings"]:
        print(f"\nWarnings ({len(res['warnings'])}):")
        for w in res["warnings"]:
            print(f"  [WARN] {w}")
    if res["drift"]:
        print(f"\nOntology Drift Detected ({len(res['drift'])}):")
        for d in res["drift"]:
            print(f"  - [{d['type']}] {d['frame_id']} @ {d['scene_id']}: {d.get('detail') or d.get('ux_id') or ''}")
    return 1 if res["errors"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
