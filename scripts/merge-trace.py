#!/usr/bin/env python3
"""Merge validated JourneyTrace (*-frames.yaml) results back into SceneGraph (.pm/ux-scene-graph.yaml).

Closes the Ontology <-> Walkthrough loop:
  - Marks touched known scenes as 'audited' with last_audited timestamp + run_id
  - Backfills missing `preview_image` from the first keyframe/delta image_path of a scene
  - Appends newly discovered scenes as 'unvisited' (or 'audited' if they had keyframe/delta evidence)
  - Appends newly observed broken/irreversible transitions (only when explicitly observed)
  - Reports unregistered_elements / missing_affordances in changelog so nothing is silently dropped
  - Supports --mark-stale <scene_ids> to flag scenes after code changes for targeted regression
  - Defaults to dry-run unless --write is explicitly passed
"""

from __future__ import annotations

import argparse
import copy
import importlib.util
import sys
from datetime import date
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))


def _load(name: str, filename: str):
    path = SCRIPT_DIR / filename
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

from _yaml_util import dump_yaml, load_doc  # noqa: E402


def merge_traces(
    ont: dict[str, Any],
    trace_docs: list[dict[str, Any]],
    mark_stale: list[str],
    today: str,
) -> tuple[dict[str, Any], list[str]]:
    validator = _load("validate_frames", "validate-frames.py")
    graph = _load("validate_ontology", "validate-ontology.py")
    errors = graph.validate(ont)["errors"]
    if errors:
        raise ValueError("; ".join(errors))
    updated = copy.deepcopy(ont)
    scenes: list[dict[str, Any]] = updated.setdefault("scenes", [])
    transitions: list[dict[str, Any]] = updated.setdefault("transitions", [])
    by_id: dict[str, dict[str, Any]] = {s["id"]: s for s in scenes if isinstance(s, dict) and "id" in s}
    existing_edges = {(t.get("from"), t.get("to"), t.get("via_ux_id")): t for t in transitions}
    changelog: list[str] = []

    for doc in trace_docs:
        run_id = str(doc.get("run_id") or "trace")
        frames = doc.get("frames") or []
        errors = validator.validate_trace(doc, updated)["errors"]
        if errors:
            raise ValueError("; ".join(errors))
        delta = validator.scene_graph_delta(doc, updated)
        for f in frames:
            sid = f["scene_id"]
            od = f.get("ontology_diff") or {}
            for ue in od.get("unregistered_elements") or []:
                changelog.append(f"[DRIFT:unregistered] {sid}: {ue}")
            for ma in od.get("missing_affordances") or []:
                changelog.append(f"[DRIFT:missing_aff]  {sid}: {ma}")

        for node in delta["newly_discovered_nodes"]:
            sid = node["id"]
            parent = node["parent_id"]
            scene = {**node, "name": sid, "depth": by_id[parent].get("depth", 0) if parent else 1}
            scenes.append(scene)
            by_id[sid] = scene
            changelog.append(f"[NEW]   {sid}: {node['status']}")
        for sid in delta["audited_nodes"]:
            by_id[sid].update(status="audited", last_audited=f"{today} ({run_id})")
            changelog.append(f"[AUDIT] {sid} ({run_id})")
        for sid, image in delta["preview_images"].items():
            by_id[sid]["preview_image"] = image
            changelog.append(f"[IMAGE] {sid}: {image}")
        for edge in delta["broken_transitions"]:
            key = edge["from"], edge["to"], edge["via_ux_id"]
            if key in existing_edges:
                existing_edges[key]["reversible"] = False
            else:
                transitions.append(edge)
                existing_edges[key] = edge
            changelog.append(f"[EDGE]  {key}: reversible=false ({run_id})")

    for sid in mark_stale:
        if sid in by_id:
            prev = by_id[sid].get("status")
            by_id[sid]["status"] = "stale"
            changelog.append(f"[STALE] {sid}: {prev} -> stale")
        else:
            changelog.append(f"[WARN]  --mark-stale scene '{sid}' not found in ontology")

    errors = graph.validate(updated)["errors"]
    if errors:
        raise ValueError("; ".join(errors))
    if updated != ont:
        updated["updated_at"] = today
    return updated, changelog


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Merge *-frames.yaml coverage back into ux-scene-graph.yaml.")
    parser.add_argument("--ontology", required=True, help="Path to .pm/ux-scene-graph.yaml")
    parser.add_argument("--frames", action="append", default=[], help="Path to *-frames.yaml (repeatable)")
    parser.add_argument("--mark-stale", default="", help="Comma-separated scene_ids to mark stale after code edits")
    parser.add_argument("--write", action="store_true", help="Write updated ontology back to disk (default: dry-run)")
    args = parser.parse_args(argv)

    ont_path = Path(args.ontology)
    ont = load_doc(ont_path)
    trace_docs = [load_doc(Path(p)) for p in args.frames]
    stale_ids = [s.strip() for s in args.mark_stale.split(",") if s.strip()]

    updated, changelog = merge_traces(ont, trace_docs, stale_ids, date.today().isoformat())
    if not changelog:
        print("No changes to apply.")
        return 0

    mode = "WRITE" if args.write else "DRY-RUN"
    print(f"[{mode}] {ont_path} ({len(changelog)} changes):")
    for line in changelog:
        print(f"  {line}")

    if args.write:
        root = ont_path.resolve().parent
        if root.name == ".pm":
            root = root.parent
        for doc in trace_docs:
            for frame in doc["frames"]:
                if frame["frame_type"] != "waypoint" and not (root / frame["image_path"]).is_file():
                    raise ValueError(f"Missing screenshot: {frame['image_path']}")
        with NamedTemporaryFile(dir=ont_path.parent, suffix=ont_path.suffix, delete=False) as tmp:
            staged = Path(tmp.name)
        try:
            import json
            text = json.dumps(updated, ensure_ascii=False, indent=2) if ont_path.suffix == ".json" else dump_yaml(updated)
            staged.write_text(text + "\n", encoding="utf-8")
            if load_doc(staged) != updated:
                raise ValueError("Ontology round trip failed")
            staged.chmod(ont_path.stat().st_mode)
            staged.replace(ont_path)
        finally:
            staged.unlink(missing_ok=True)
        print(f"Updated ontology written to {ont_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
