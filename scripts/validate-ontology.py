#!/usr/bin/env python3
"""Static structural linter & coverage reporter for UI Interaction Ontology (.pm/ux-scene-graph.yaml).

Validates:
  1. Schema integrity, ux_id semantic naming (<scene_id>.<component_id>.<action>), bbox & guide_flows
  2. Aggregation overload (>3 distinct needs on a primary/modal scene)
  3. Modal nesting depth (>2 red flag)
  4. Pattern ID references against Pattern Invariants Catalog (dynamically parsed)
  5. Irreversible transitions (reversible: false)
  6. Emits structured `warnings_detail` alongside human-readable `warnings`
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from _yaml_util import load_doc, parse_pattern_catalog  # noqa: E402
from knowledge_registry import KnowledgeRegistry  # noqa: E402

VALID_SCENE_KINDS = {"primary_scene", "modal_scene", "inline_disclosure", "edge_state"}
VALID_SURFACE_MODES = {"operate", "persuade", "experience", "read"}
VALID_STATUSES = {"unvisited", "audited", "stale"}
VALID_NEED_ROLES = {"primary", "secondary", "debug"}
VALID_COMP_ROLES = {"content_hero", "navigation", "toolbar", "inspector", "composer", "feedback"}
VALID_PROMINENCE = {"primary", "secondary", "tertiary"}
VALID_ACTION_TYPES = {"navigate", "disclose", "mutate", "filter_view", "copy_export"}
VALID_DISCLOSURES = {
    "always_visible",
    "hover_reveal",
    "popover_menu",
    "inline_disclosure",
    "shortcut_only",
}
UX_ID_RE = re.compile(r"^[a-z0-9_]+(\.[a-z0-9_]+){2,}$")


def known_patterns() -> set[str]:
    parsed = set(parse_pattern_catalog().keys())
    if parsed:
        return parsed
    return {
        "gallery_queue", "card_grid", "inline_disclosure", "modal_stack",
        "async_param_bar", "filter_sidebar", "canvas_workspace", "comparison_split",
        "batch_action_bar", "empty_and_edge_state", "floating_composer_bar",
        "media_timeline_studio", "entity_form_modal", "multi_assign_picker",
    }


def _validate_bbox(bbox: Any, label: str, errors: list[str]) -> None:
    if bbox is None:
        return
    if not isinstance(bbox, list) or len(bbox) != 4:
        errors.append(f"{label}: bbox must be a 4-element list [x, y, w, h].")
        return
    for v in bbox:
        if not isinstance(v, (int, float)) or isinstance(v, bool) or not (0.0 <= float(v) <= 1.0):
            errors.append(f"{label}: bbox values must be numbers in [0, 1], got {bbox}.")
            return
    x, y, w, h = bbox
    if w <= 0 or h <= 0 or x + w > 1 or y + h > 1:
        errors.append(f"{label}: bbox must have positive area within the image.")


def validate(doc: dict[str, Any]) -> dict[str, Any]:
    errors: list[str] = []
    warnings_detail: list[dict[str, Any]] = []
    patterns_set = known_patterns()
    valid_page_roles = KnowledgeRegistry().valid_page_role_ids()

    def add_warn(
        code: str,
        message: str,
        *,
        severity: str = "warn",
        scene_id: str | None = None,
        component_id: str | None = None,
        ux_id: str | None = None,
    ) -> None:
        warnings_detail.append({
            "code": code,
            "severity": severity,
            "scene_id": scene_id,
            "component_id": component_id,
            "ux_id": ux_id,
            "message": message,
        })

    scenes = doc.get("scenes") or []
    transitions = doc.get("transitions") or []
    guide_flows = doc.get("guide_flows") or []
    top_mode = doc.get("surface_mode")
    if top_mode is not None and top_mode not in VALID_SURFACE_MODES:
        errors.append(f"Invalid top-level surface_mode '{top_mode}'. Allowed: {', '.join(sorted(VALID_SURFACE_MODES))}.")
    if doc.get("prd_path") is not None and not isinstance(doc.get("prd_path"), str):
        errors.append("Top-level 'prd_path' must be a string path.")
    if not isinstance(scenes, list) or not scenes:
        errors.append("Missing or empty 'scenes' list.")
        return {
            "errors": errors,
            "warnings": [],
            "warnings_detail": [],
            "coverage": {},
            "next_leaf_targets": [],
        }

    scene_ids: set[str] = set()
    for s in scenes:
        sid = s.get("id")
        if not sid or not isinstance(sid, str):
            errors.append(f"Scene missing string 'id': {s}")
            continue
        if sid in scene_ids:
            errors.append(f"Duplicate scene id: '{sid}'")
        scene_ids.add(sid)

    seen_ux_ids: set[str] = set()
    by_kind: dict[str, dict[str, int]] = {}
    next_leaf_targets: list[dict[str, str]] = []
    irreversible_edges: list[str] = []

    for s in scenes:
        sid = s.get("id", "<unknown>")
        kind = s.get("kind")
        status = s.get("status")
        depth = s.get("depth", 0)
        parent_id = s.get("parent_id")

        if kind not in VALID_SCENE_KINDS:
            errors.append(f"Scene '{sid}': invalid kind '{kind}'. Allowed: {', '.join(sorted(VALID_SCENE_KINDS))}.")
        if status not in VALID_STATUSES:
            errors.append(f"Scene '{sid}': invalid status '{status}'.")
        if parent_id is not None and parent_id not in scene_ids:
            errors.append(f"Scene '{sid}': parent_id '{parent_id}' not found.")
        if isinstance(depth, int) and depth > 2:
            add_warn(
                "DEPTH",
                f"Scene '{sid}' has depth={depth} (>2 violates modal_stack invariant).",
                severity="error",
                scene_id=sid,
            )
        if s.get("preview_image") is not None and not isinstance(s.get("preview_image"), str):
            errors.append(f"Scene '{sid}': preview_image must be a string path.")
        smode = s.get("surface_mode")
        if smode is not None and smode not in VALID_SURFACE_MODES:
            errors.append(f"Scene '{sid}': invalid surface_mode '{smode}'. Allowed: {', '.join(sorted(VALID_SURFACE_MODES))}.")
        prole = s.get("page_role")
        if prole is not None:
            if not isinstance(prole, str) or prole not in valid_page_roles:
                errors.append(
                    f"Scene '{sid}': invalid page_role '{prole}'. Allowed: {', '.join(sorted(valid_page_roles))}."
                )
        if s.get("prd_screen_id") is not None and not isinstance(s.get("prd_screen_id"), str):
            errors.append(f"Scene '{sid}': prd_screen_id must be a string.")

        k_bucket = by_kind.setdefault(str(kind), {"audited": 0, "unvisited": 0, "stale": 0})
        if status in k_bucket:
            k_bucket[status] += 1
        if status in ("unvisited", "stale"):
            next_leaf_targets.append({
                "id": sid,
                "kind": str(kind),
                "status": str(status),
                "name": str(s.get("name", sid)),
                "entry_trigger": str(s.get("entry_trigger", "")),
            })

        needs = s.get("hosts_needs") or []
        if not needs and kind in ("primary_scene", "modal_scene"):
            add_warn("NEEDS", f"Scene '{sid}' declares no 'hosts_needs'.", scene_id=sid)
        if len(needs) > 3:
            add_warn(
                "OVERLOAD",
                f"Scene '{sid}' hosts {len(needs)} user needs (>3); review whether it should split aggregation.",
                scene_id=sid,
            )
        for n in needs:
            role = n.get("role") if isinstance(n, dict) else None
            if role and role not in VALID_NEED_ROLES:
                errors.append(f"Scene '{sid}': invalid need role '{role}'.")

        for p in s.get("patterns") or []:
            if p not in patterns_set:
                add_warn("PATTERN", f"Scene '{sid}' references unknown pattern '{p}' (use lowercase pattern slug, e.g. {', '.join(sorted(patterns_set)[:5])}...).", scene_id=sid)

        comp_ids: set[str] = set()
        for comp in s.get("components") or []:
            cid = comp.get("id")
            if not cid:
                errors.append(f"Scene '{sid}': component missing 'id'.")
                continue
            if cid in comp_ids:
                errors.append(f"Scene '{sid}': duplicate component id '{cid}'.")
            comp_ids.add(cid)
            if comp.get("role") not in VALID_COMP_ROLES:
                errors.append(f"Scene '{sid}.{cid}': invalid component role '{comp.get('role')}'. Allowed: {', '.join(sorted(VALID_COMP_ROLES))}.")
            if comp.get("prominence") not in VALID_PROMINENCE:
                errors.append(f"Scene '{sid}.{cid}': invalid prominence '{comp.get('prominence')}'.")
            _validate_bbox(comp.get("bbox"), f"Scene '{sid}.{cid}'", errors)

            always_visible_actions = 0
            for aff in comp.get("affordances") or []:
                ux_id = aff.get("ux_id", "")
                if not UX_ID_RE.match(ux_id):
                    errors.append(
                        f"Scene '{sid}.{cid}': invalid ux_id '{ux_id}' (expected <scene>.<component>.<action>)."
                    )
                elif not ux_id.startswith(f"{sid}.{cid}."):
                    add_warn(
                        "NAMING",
                        f"ux_id '{ux_id}' does not start with '{sid}.{cid}.'.",
                        scene_id=sid,
                        component_id=cid,
                        ux_id=ux_id,
                    )
                if ux_id in seen_ux_ids:
                    errors.append(f"Duplicate ux_id: '{ux_id}'.")
                seen_ux_ids.add(ux_id)

                if aff.get("action_type") not in VALID_ACTION_TYPES:
                    errors.append(f"Affordance '{ux_id}': invalid action_type '{aff.get('action_type')}'. Allowed: {', '.join(sorted(VALID_ACTION_TYPES))}.")
                disc = aff.get("disclosure")
                if disc not in VALID_DISCLOSURES:
                    errors.append(f"Affordance '{ux_id}': invalid disclosure '{disc}'. Allowed: {', '.join(sorted(VALID_DISCLOSURES))}.")
                if disc == "always_visible":
                    always_visible_actions += 1
                leads_to = aff.get("leads_to")
                if leads_to and leads_to not in scene_ids:
                    errors.append(f"Affordance '{ux_id}': leads_to '{leads_to}' not found in scenes.")

            if comp.get("role") == "content_hero" and always_visible_actions > 3:
                add_warn(
                    "CLUTTER",
                    f"'{sid}.{cid}' has {always_visible_actions} always_visible affordances on a content_hero (>3 risks crowding).",
                    scene_id=sid,
                    component_id=cid,
                )

    for tr in transitions:
        frm, to = tr.get("from"), tr.get("to")
        if frm not in scene_ids:
            errors.append(f"Transition 'from' scene '{frm}' not found.")
        if to not in scene_ids:
            errors.append(f"Transition 'to' scene '{to}' not found.")
        if tr.get("reversible") is False:
            edge_desc = f"{frm} --[{tr.get('trigger', '?')}]--> {to}"
            irreversible_edges.append(edge_desc)
            add_warn(
                "IRREVERSIBLE",
                f"Transition {edge_desc} loses user context on back/Esc.",
                severity="error",
                scene_id=frm if frm in scene_ids else None,
                ux_id=tr.get("via_ux_id"),
            )

    seen_flow_ids: set[str] = set()
    for fl in guide_flows:
        if not isinstance(fl, dict):
            errors.append(f"Invalid guide_flow entry (must be mapping): {fl}")
            continue
        fid = fl.get("id")
        if not fid or not isinstance(fid, str):
            errors.append(f"guide_flow missing string 'id': {fl}")
            continue
        if fid in seen_flow_ids:
            errors.append(f"Duplicate guide_flow id: '{fid}'.")
        seen_flow_ids.add(fid)
        if not fl.get("title"):
            errors.append(f"guide_flow '{fid}' missing 'title'.")
        if not isinstance(fl.get("goal"), str) or not fl["goal"].strip():
            errors.append(f"guide_flow '{fid}' missing goal.")
        steps = fl.get("steps") or []
        instructions = fl.get("instructions")
        examples = fl.get('examples')
        if examples is not None:
            if not isinstance(examples, list) or not isinstance(steps, list) or len(examples) != len(steps):
                errors.append(f"guide_flow '{fid}' requires one example per step.")
            else:
                for i, example in enumerate(examples):
                    label = f"guide_flow '{fid}' example {i + 1}"
                    images = example.get('images') if isinstance(example, dict) else None
                    if not isinstance(images, list) or not images or not all(isinstance(p, str) and p.strip() for p in images):
                        errors.append(f'{label}: expected nonempty image paths.')
                        continue
                    _validate_bbox(example.get('target'), label, errors)
                    for key in ('advance_key', 'back_key'):
                        if key in example and (not isinstance(example[key], str) or not example[key].strip()):
                            errors.append(f'{label}: invalid {key}.')
        if instructions is not None and (not isinstance(instructions, list) or not isinstance(steps, list)
                or len(instructions) != len(steps)
                or any(not isinstance(text, str) or not text.strip() for text in instructions)):
            errors.append(f"guide_flow '{fid}' requires one non-empty instruction per step.")
        if not isinstance(steps, list) or not steps:
            errors.append(f"guide_flow '{fid}' must declare non-empty 'steps'.")
        else:
            for step_sid in steps:
                if step_sid not in scene_ids:
                    errors.append(f"guide_flow '{fid}': step scene '{step_sid}' not found in scenes.")

    warnings = [f"[{w['code']}] {w['message']}" for w in warnings_detail]
    total = len(scenes)
    audited = sum(b["audited"] for b in by_kind.values())
    coverage = {
        "total_scenes": total,
        "audited": audited,
        "unvisited": sum(b["unvisited"] for b in by_kind.values()),
        "stale": sum(b["stale"] for b in by_kind.values()),
        "coverage_pct": round((audited / total) * 100, 1) if total else 0.0,
        "by_kind": by_kind,
        "total_ux_ids": len(seen_ux_ids),
        "irreversible_edges": irreversible_edges,
    }
    return {
        "errors": errors,
        "warnings": warnings,
        "warnings_detail": warnings_detail,
        "coverage": coverage,
        "next_leaf_targets": next_leaf_targets,
    }


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if any(a in ("-h", "--help") for a in args):
        print(
            "Usage: ux.py lint <path/to/ux-scene-graph.yaml> [--json]\n"
            f"  scene.kind:     {', '.join(sorted(VALID_SCENE_KINDS))}\n"
            f"  component.role: {', '.join(sorted(VALID_COMP_ROLES))}\n"
            f"  action_type:    {', '.join(sorted(VALID_ACTION_TYPES))}\n"
            f"  disclosure:     {', '.join(sorted(VALID_DISCLOSURES))}"
        )
        return 0
    if not args:
        print("Usage: ux.py lint <path/to/ux-scene-graph.yaml> [--json]", file=sys.stderr)
        return 2
    path = Path(args[0])
    as_json = "--json" in args[1:]
    if not path.is_file():
        print(f"File not found: {path}", file=sys.stderr)
        return 2
    doc = load_doc(path)
    res = validate(doc)
    if as_json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 1 if res["errors"] else 0

    cov = res["coverage"]
    print(f"Ontology: {path} (version={doc.get('version', '?')})")
    print(
        f"Coverage: {cov['audited']}/{cov['total_scenes']} audited ({cov['coverage_pct']}%) | "
        f"unvisited={cov['unvisited']} stale={cov['stale']} | ux_ids={cov['total_ux_ids']}"
    )
    for k, b in cov["by_kind"].items():
        print(f"  - {k}: audited={b['audited']} unvisited={b['unvisited']} stale={b['stale']}")
    if res["errors"]:
        print(f"\nErrors ({len(res['errors'])}):")
        for e in res["errors"]:
            print(f"  [ERR] {e}")
    if res["warnings"]:
        print(f"\nStructural UX Warnings ({len(res['warnings'])}):")
        for w in res["warnings"]:
            print(f"  [WARN] {w}")
    if res["next_leaf_targets"]:
        print(f"\nRecommended Next Leaf/Edge Track Targets ({len(res['next_leaf_targets'])}):")
        for t in res["next_leaf_targets"]:
            trig = f" ({t['entry_trigger']})" if t["entry_trigger"] else ""
            print(f"  - [{t['status']}] {t['id']} <{t['kind']}>: {t['name']}{trig}")
    return 1 if res["errors"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
