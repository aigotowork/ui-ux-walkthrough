#!/usr/bin/env python3
"""Bidirectional alignment checker between SceneGraph (.pm/ux-scene-graph.yaml), ProductPRD, and v5 reviews."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
SKILL_ROOT = SCRIPT_DIR.parent
for _p in (str(SKILL_ROOT), str(SCRIPT_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from _yaml_util import load_doc  # noqa: E402
from ui_ux_walkthrough.domain import load_product_spec  # noqa: E402

NON_DEFAULT_EDGE_STATES = {"empty", "error", "loading"}


def check_prd_alignment(
    ontology: dict[str, Any],
    prd: dict[str, Any],
    review_entries: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []

    scenes = [s for s in (ontology.get("scenes") or []) if isinstance(s, dict)]
    scene_by_id = {str(s["id"]): s for s in scenes if s.get("id")}
    prd_screens = [sc for sc in (prd.get("screens") or []) if isinstance(sc, dict)]
    prd_by_id = {str(sc["screen_id"]): sc for sc in prd_screens if sc.get("screen_id")}

    # 1. Check dangling Scene.prd_screen_id references
    scenes_by_prd_id: dict[str, list[dict[str, Any]]] = {}
    for s in scenes:
        psid = s.get("prd_screen_id")
        if psid:
            psid_s = str(psid)
            if psid_s not in prd_by_id:
                errors.append(f"Scene '{s.get('id')}' references unknown prd_screen_id '{psid_s}' not in PRD.")
            else:
                scenes_by_prd_id.setdefault(psid_s, []).append(s)

    # 2. Index review alignment & prd_feedback per screen_id
    alignment_by_screen: dict[str, dict[str, int]] = {}
    feedback_by_screen: dict[str, list[dict[str, Any]]] = {}
    total_feedback = 0
    for entry in review_entries or []:
        doc = entry.get("doc") if isinstance(entry, dict) and "doc" in entry else entry
        if not isinstance(doc, dict):
            continue
        author = (doc.get("author") or {}).get("agent_id", "unknown")
        for f in doc.get("findings") or []:
            if not isinstance(f, dict):
                continue
            pa = f.get("prd_alignment") if isinstance(f.get("prd_alignment"), dict) else {}
            status = str(pa.get("status") or "")
            psid = str(pa.get("prd_screen_id") or (f.get("target") or {}).get("prd_screen_id") or "")
            if psid and status:
                bucket = alignment_by_screen.setdefault(psid, {})
                bucket[status] = bucket.get(status, 0) + 1
        for fb in doc.get("prd_feedback") or []:
            if not isinstance(fb, dict):
                continue
            psid = str(fb.get("prd_screen_id") or "")
            if psid:
                feedback_by_screen.setdefault(psid, []).append({
                    "agent_id": author,
                    "kind": fb.get("kind", ""),
                    "issue": fb.get("issue", ""),
                    "suggested_prd_change": fb.get("suggested_prd_change", ""),
                })
                total_feedback += 1

    # 3. Evaluate each PRD screen for mapping + edge-state coverage
    edge_scenes = [s for s in scenes if s.get("kind") == "edge_state"]
    screen_rows: list[dict[str, Any]] = []
    mapped_count = 0

    for sc in prd_screens:
        psid = str(sc.get("screen_id") or "")
        linked_scenes = list(scenes_by_prd_id.get(psid, []))
        ux_sid = sc.get("ux_scene_id")
        if isinstance(ux_sid, str) and ux_sid:
            if ux_sid in scene_by_id:
                if all(s.get("id") != ux_sid for s in linked_scenes):
                    linked_scenes.append(scene_by_id[ux_sid])
            else:
                errors.append(f"PRD screen '{psid}' references unknown ux_scene_id '{ux_sid}' not in ontology.")

        mapped_ids = [str(s["id"]) for s in linked_scenes if s.get("id")]
        if mapped_ids:
            mapped_count += 1
        else:
            warnings.append(f"PRD screen '{psid}' ({sc.get('title', '')}) has no mapped Scene in ux-scene-graph.yaml.")

        declared_states = [str(st) for st in (sc.get("states") or [])]
        needed_edge_states = [st for st in declared_states if st in NON_DEFAULT_EDGE_STATES]
        missing_edge_states: list[str] = []
        if needed_edge_states:
            has_edge_child = any(
                (es.get("parent_id") in mapped_ids) or (es.get("prd_screen_id") == psid)
                for es in edge_scenes
            )
            if not has_edge_child:
                missing_edge_states = needed_edge_states
                warnings.append(
                    f"PRD screen '{psid}' declares states {needed_edge_states} but no edge_state Scene covers them."
                )

        screen_rows.append({
            "screen_id": psid,
            "title": sc.get("title", ""),
            "route": sc.get("route", ""),
            "mapped_scene_ids": mapped_ids,
            "mapped": bool(mapped_ids),
            "declared_states": declared_states,
            "missing_edge_states": missing_edge_states,
            "prd_alignment_counts": alignment_by_screen.get(psid, {}),
            "prd_feedback": feedback_by_screen.get(psid, []),
        })

    total_screens = len(prd_screens)
    unmapped = total_screens - mapped_count
    coverage_pct = round((mapped_count / total_screens) * 100.0, 1) if total_screens else 100.0

    return {
        "errors": errors,
        "warnings": warnings,
        "summary": {
            "prd_format": prd.get("format", "prd/legacy"),
            "prd_rev": int(prd.get("rev") or 0),
            "prd_screens": total_screens,
            "mapped_screens": mapped_count,
            "unmapped_screens": unmapped,
            "coverage_pct": coverage_pct,
            "prd_feedback_count": total_feedback,
        },
        "screens": screen_rows,
    }


def _load_reviews_from_dir(reviews_dir: str) -> list[dict[str, Any]]:
    if not reviews_dir:
        return []
    d = Path(reviews_dir)
    if not d.is_dir():
        return []
    out: list[dict[str, Any]] = []
    for fp in sorted(d.glob("*-review.yaml")):
        try:
            out.append({"file": str(fp), "doc": load_doc(fp)})
        except Exception:
            continue
    return out


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="ux.py prd-check", description="Verify bidirectional alignment between SceneGraph and ProductPRD.")
    parser.add_argument("--ontology", required=True, help="Path to .pm/ux-scene-graph.yaml")
    parser.add_argument("--prd", required=True, help="Path to V6 ProductProject dir or legacy ProductPRD JSON/YAML")
    parser.add_argument("--reviews-dir", default="", help="Optional directory containing *-review.yaml files")
    parser.add_argument("--json", action="store_true", help="Emit JSON output")
    args = parser.parse_args(argv)

    ont = load_doc(Path(args.ontology))
    prd = load_product_spec(Path(args.prd))
    reviews = _load_reviews_from_dir(args.reviews_dir)
    res = check_prd_alignment(ont, prd, reviews)

    if args.json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
    else:
        s = res["summary"]
        print(
            f"[PRD-CHECK] screens={s['prd_screens']} mapped={s['mapped_screens']} "
            f"coverage={s['coverage_pct']}% feedback={s['prd_feedback_count']} "
            f"errors={len(res['errors'])} warnings={len(res['warnings'])}"
        )
        for e in res["errors"]:
            print(f"  ERROR: {e}")
        for w in res["warnings"]:
            print(f"  WARN:  {w}")
    return 1 if res["errors"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
