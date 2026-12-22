#!/usr/bin/env python3
"""V6 Intent-Level Agent Primitives for ui-ux-walkthrough: context / submit / verify.

Provides 3 high-cohesion primary entry points for collaborating agents:
  - ux.py context  : One-shot focused project context (ontology, mode/tactics, PRD/V6, open P0/P1, gaps, rev)
  - ux.py submit   : Validate + aggregate frames/reviews, optional ontology merge, return updated state
  - ux.py verify   : Unified closure gate (lint + prd-check + review validate/aggregate + diff + probes)
"""

from __future__ import annotations

import argparse
import importlib.util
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
from knowledge_registry import load_registry  # noqa: E402
from prd_check import check_prd_alignment  # noqa: E402
from review_hub import (  # noqa: E402
    _load_review_paths,
    aggregate_reviews,
    diff_reviews,
    validate_review,
)
from ui_ux_walkthrough.domain import discover_product_spec, evaluate_review_quality, load_product_spec  # noqa: E402
from ui_ux_walkthrough.kit import KitCompiler  # noqa: E402


def _load_script(name: str, filename: str):
    path = SCRIPT_DIR / filename
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _resolve_project_paths(project_dir: Path, ontology_arg: str = "", prd_arg: str = "", exp_arg: str = ""):
    pdir = project_dir.resolve()
    ont_path = Path(ontology_arg).resolve() if ontology_arg else (pdir / ".pm" / "ux-scene-graph.yaml")
    exp_dir = Path(exp_arg).resolve() if exp_arg else (pdir / ".pm" / "experiments")
    ont = load_doc(ont_path) if ont_path.is_file() else {}
    if prd_arg:
        prd_path = Path(prd_arg).resolve()
        prd = load_product_spec(prd_path) if (prd_path.exists()) else None
    else:
        prd_path, prd = discover_product_spec(pdir, ont)
    return pdir, ont_path, ont, prd_path, prd, exp_dir


def build_context(
    project_dir: Path,
    *,
    ontology_arg: str = "",
    prd_arg: str = "",
    exp_arg: str = "",
    scene_id: str = "",
    mode_override: str = "",
    page_role: str = "",
    facets: list[str] | None = None,
    focus: list[str] | None = None,
    dimensions: list[str] | None = None,
    dispatch_mode: str = "auto",
) -> dict[str, Any]:
    """Compile a compact, high-signal project context payload for an agent in one call."""
    pdir, ont_path, ont, prd_path, prd, exp_dir = _resolve_project_paths(
        project_dir, ontology_arg, prd_arg, exp_arg
    )
    ont_mod = _load_script("validate_ontology", "validate-ontology.py")
    ont_val = ont_mod.validate(ont) if ont else {"errors": [], "warnings_detail": [], "coverage": {}, "next_leaf_targets": []}

    scenes = [s for s in (ont.get("scenes") or []) if isinstance(s, dict)]
    selected_scenes = [s for s in scenes if s.get("id") == scene_id] if scene_id else scenes
    inferred_mode = mode_override or (
        str(selected_scenes[0].get("surface_mode"))
        if selected_scenes and selected_scenes[0].get("surface_mode")
        else str(ont.get("surface_mode") or "operate")
    )
    inferred_role = page_role or (
        str(selected_scenes[0].get("page_role"))
        if selected_scenes and selected_scenes[0].get("page_role")
        else ""
    )

    reg = load_registry()
    resolved_kn = reg.resolve(
        inferred_mode,
        facets=facets,
        dimensions=dimensions,
        focus=focus,
        page_role=inferred_role,
        has_prd=bool(prd),
    )
    dispatch_plan = reg.plan_dispatch(
        inferred_mode,
        facets=facets,
        dimensions=dimensions,
        focus=focus,
        page_role=inferred_role,
        has_prd=bool(prd),
        dispatch_mode=dispatch_mode,
    )

    review_entries = _load_review_paths([], str(exp_dir)) if exp_dir.is_dir() else []
    agg = aggregate_reviews(review_entries, ontology=ont or None, prd=prd)
    prd_report = check_prd_alignment(ont, prd, review_entries) if (ont and prd) else None

    probe_hard = 0
    probe_advisory = 0
    if exp_dir.is_dir():
        for pp in sorted(exp_dir.glob("*-probe.json")):
            try:
                pdata = json.loads(pp.read_text(encoding="utf-8"))
                s = pdata.get("summary") if isinstance(pdata, dict) else {}
                probe_hard += int((s or {}).get("hard_defects_count") or len(pdata.get("hard_defects") or []))
                probe_advisory += int((s or {}).get("advisory_count") or len(pdata.get("advisory") or []))
            except Exception:
                continue

    open_p0_p1 = [
        {
            "finding_id": it["finding_id"],
            "severity": it["severity"],
            "layer": it["layer"],
            "dimension": it["dimension"],
            "title": it["title"],
            "target": it["target"],
            "evidence_tier": (it.get("evidence_strength") or {}).get("tier"),
            "consensus": it.get("consensus", False),
        }
        for it in (agg.get("optimization_queue") or [])
        if it.get("severity") in ("P0", "P1")
    ][:10]

    next_actions: list[str] = []
    if not ont:
        next_actions.append("Create .pm/ux-scene-graph.yaml and run `ux.py lint`.")
    elif ont_val.get("errors"):
        next_actions.append(f"Fix {len(ont_val['errors'])} ontology error(s) before auditing.")
    if ont_val.get("next_leaf_targets"):
        leaf_ids = [
            str(item.get("id") or item) if isinstance(item, dict) else str(item)
            for item in ont_val["next_leaf_targets"][:3]
        ]
        next_actions.append(f"Audit unvisited/stale scenes: {', '.join(leaf_ids)}.")
    if agg["summary"]["unresolved_conflict_count"] > 0:
        next_actions.append(
            f"Resolve {agg['summary']['unresolved_conflict_count']} multi-agent conflict(s) in UX Atlas Space 2."
        )
    if open_p0_p1:
        next_actions.append(f"Address {len(open_p0_p1)} open P0/P1 finding(s) via `ux.py review brief-export`.")
    if prd_report and prd_report["summary"]["unmapped_screens"] > 0:
        next_actions.append(f"Map {prd_report['summary']['unmapped_screens']} unmapped PRD screen(s) to SceneGraph.")
    if not next_actions:
        next_actions.append("All checks clean. Run `ux.py verify` for final closure gate.")

    return {
        "schema": "ux-context/v6",
        "project_dir": str(pdir),
        "app_name": ont.get("app_name") or (prd.get("title") if isinstance(prd, dict) else pdir.name),
        "surface_mode": inferred_mode,
        "page_role": inferred_role or None,
        "decisions_rev": agg.get("decisions_rev", 0),
        "ontology": {
            "path": str(ont_path) if ont_path.is_file() else None,
            "scenes_count": len(scenes),
            "coverage": ont_val.get("coverage") or {},
            "errors_count": len(ont_val.get("errors") or []),
            "warnings_count": len(ont_val.get("warnings_detail") or []),
            "next_leaf_targets": (ont_val.get("next_leaf_targets") or [])[:5],
        },
        "product_spec": {
            "path": str(prd_path) if prd_path else None,
            "format": prd.get("format") if isinstance(prd, dict) else None,
            "rev": int(prd.get("rev") or 0) if isinstance(prd, dict) else None,
            "screens_count": len(prd.get("screens") or []) if isinstance(prd, dict) else 0,
            "coverage_pct": prd_report["summary"]["coverage_pct"] if prd_report else None,
        },
        "review_plan": {
            "selection_mode": resolved_kn["selection_mode"],
            "macro_gates": resolved_kn["macro_gates"],
            "facets": [{"id": fc["id"], "title": fc["title"], "pillar": fc.get("pillar")} for fc in (resolved_kn.get("facets") or [])],
            "dimensions": [{"id": d["id"], "weight": d["weight"]} for d in resolved_kn["dimensions"]],
            "tactics": [{"id": t["id"], "layer": t["layer"], "dimension": t["dimension"], "title": t["title"]} for t in resolved_kn["tactics"]],
            "dispatch_plan": dispatch_plan,
        },
        "status": {
            "reviews_count": agg["summary"]["reviews_count"],
            "active_findings": agg["summary"]["active_findings_count"],
            "open_p0_p1_count": len(open_p0_p1),
            "elevations_count": agg["summary"].get("elevations_count", 0),
            "maturity_overall": agg["summary"].get("maturity_overall"),
            "rework_reviews_count": agg["summary"].get("rework_reviews_count", 0),
            "consensus_count": agg["summary"]["consensus_count"],
            "unresolved_conflicts": agg["summary"]["unresolved_conflict_count"],
            "prd_feedback_count": agg["summary"]["prd_feedback_count"],
            "probe_hard_defects": probe_hard,
            "probe_advisory": probe_advisory,
        },
        "maturity": agg.get("maturity") or {},
        "open_p0_p1": open_p0_p1,
        "conflict_challenges": (agg.get("conflict_challenges") or [])[:5],
        "tactic_health": (agg.get("tactic_metrics") or {}).get("summary") or {},
        "design_kit_recommendation": KitCompiler().recommend_for_surface(inferred_mode, inferred_role),
        "next_actions": next_actions,
    }


def submit_artifacts(
    project_dir: Path,
    *,
    review_files: list[str] | None = None,
    frame_files: list[str] | None = None,
    ontology_arg: str = "",
    prd_arg: str = "",
    exp_arg: str = "",
    merge_ontology: bool = False,
) -> dict[str, Any]:
    """Validate submitted frames/reviews, aggregate multi-agent state, and optionally merge coverage."""
    pdir, ont_path, ont, _prd_path, prd, exp_dir = _resolve_project_paths(
        project_dir, ontology_arg, prd_arg, exp_arg
    )
    frm_mod = _load_script("validate_frames", "validate-frames.py")
    merge_mod = _load_script("merge_trace", "merge-trace.py")

    errors: list[str] = []
    frame_results: list[dict[str, Any]] = []
    review_results: list[dict[str, Any]] = []

    for rf in frame_files or []:
        fp = Path(rf)
        doc = load_doc(fp)
        val = frm_mod.validate_trace(doc, ont or None)
        frame_results.append({"file": str(fp), "errors": val["errors"], "warnings": val["warnings"]})
        for e in val["errors"]:
            errors.append(f"frame({fp.name}): {e}")

    for rvf in review_files or []:
        rp = Path(rvf)
        doc = load_doc(rp)
        val = validate_review(doc, ontology=ont or None, prd=prd)
        qa = evaluate_review_quality(doc)
        review_results.append({
            "file": str(rp),
            "errors": val["errors"],
            "warnings": val["warnings"],
            "quality": qa,
        })
        for e in val["errors"]:
            errors.append(f"review({rp.name}): {e}")

    merge_summary = None
    if merge_ontology and frame_files and ont_path.is_file() and not errors:
        rc = merge_mod.main(["--ontology", str(ont_path), "--frames", *frame_files, "--write"])
        merge_summary = {"merged": rc == 0, "exit_code": rc}

    all_review_entries = _load_review_paths(list(review_files or []), str(exp_dir) if exp_dir.is_dir() else "")
    agg = aggregate_reviews(all_review_entries, ontology=ont or None, prd=prd)

    rework_required = [r["file"] for r in review_results if not (r.get("quality") or {}).get("passed", True)]
    return {
        "schema": "ux-submit-result/v6",
        "ok": len(errors) == 0,
        "mode": "validate_and_aggregate",
        "persisted": bool(merge_summary and merge_summary.get("merged")),
        "rework_required": rework_required,
        "errors": errors,
        "frames_validated": frame_results,
        "reviews_validated": review_results,
        "merge": merge_summary,
        "aggregate_summary": agg["summary"],
        "tactic_health": (agg.get("tactic_metrics") or {}).get("summary") or {},
    }


def verify_project(
    project_dir: Path,
    *,
    ontology_arg: str = "",
    prd_arg: str = "",
    exp_arg: str = "",
    baseline_reviews: str = "",
    fail_on_p0_p1: bool = False,
) -> dict[str, Any]:
    """Run unified deterministic closure verification gate over ontology, PRD, reviews, diff, and probes."""
    pdir, ont_path, ont, prd_path, prd, exp_dir = _resolve_project_paths(
        project_dir, ontology_arg, prd_arg, exp_arg
    )
    ont_mod = _load_script("validate_ontology", "validate-ontology.py")
    blockers: list[str] = []
    warnings: list[str] = []

    ont_val = ont_mod.validate(ont) if ont else {"errors": [], "warnings_detail": [], "coverage": {}}
    for e in ont_val.get("errors") or []:
        blockers.append(f"ontology: {e}")

    prd_res = check_prd_alignment(ont, prd) if (ont and prd) else None
    if prd_res:
        for e in prd_res["errors"]:
            blockers.append(f"prd: {e}")
        for w in prd_res["warnings"]:
            warnings.append(f"prd: {w}")

    review_entries = _load_review_paths([], str(exp_dir)) if exp_dir.is_dir() else []
    invalid_reviews = 0
    for entry in review_entries:
        rv = validate_review(entry["doc"], ontology=ont or None, prd=prd)
        if rv["errors"]:
            invalid_reviews += 1
            for e in rv["errors"]:
                blockers.append(f"review({Path(entry['file']).name}): {e}")

    agg = aggregate_reviews(review_entries, ontology=ont or None, prd=prd)
    p0_p1 = [it for it in agg["optimization_queue"] if it.get("severity") in ("P0", "P1")]
    if fail_on_p0_p1 and p0_p1:
        blockers.append(f"reviews: {len(p0_p1)} open P0/P1 finding(s) remain in optimization queue.")
    elif p0_p1:
        warnings.append(f"reviews: {len(p0_p1)} open P0/P1 finding(s) remain (pass --fail-on-p0-p1 to block).")
    if agg["summary"]["unresolved_conflict_count"] > 0:
        warnings.append(
            f"reviews: {agg['summary']['unresolved_conflict_count']} unresolved multi-agent conflict(s)."
        )
    if agg["summary"].get("rework_reviews_count", 0) > 0:
        warnings.append(
            f"reviews: {agg['summary']['rework_reviews_count']} review(s) failed quality audit (grade=rework); run `ux.py review audit`."
        )
    if agg["summary"].get("maturity_overall") == "toy":
        warnings.append("maturity: overall product maturity is graded 'toy' (demo-grade); address encapsulation & elevations.")
    cov_pct = (ont_val.get("coverage") or {}).get("coverage_pct")
    if isinstance(cov_pct, (int, float)) and cov_pct < 100.0:
        warnings.append(f"ontology: scene coverage is {cov_pct}% (< 100%).")

    diff_res = None
    if baseline_reviews:
        old_entries = _load_review_paths([baseline_reviews], "")
        diff_res = diff_reviews(old_entries, review_entries)
        if diff_res["summary"]["regressed_count"] > 0:
            blockers.append(f"review-diff: {diff_res['summary']['regressed_count']} regressed finding(s).")
        if diff_res["summary"]["layer_regressions_count"] > 0:
            blockers.append(f"review-diff: {diff_res['summary']['layer_regressions_count']} layer regression(s).")

    probe_hard_total = 0
    if exp_dir.is_dir():
        for pp in sorted(exp_dir.glob("*-probe.json")):
            try:
                pdata = json.loads(pp.read_text(encoding="utf-8"))
                hd = pdata.get("hard_defects") or []
                probe_hard_total += len(hd)
            except Exception:
                continue
    if probe_hard_total > 0:
        warnings.append(f"probes: {probe_hard_total} machine probe hard defect(s) recorded.")

    return {
        "schema": "ux-verify-result/v6",
        "passed": len(blockers) == 0,
        "project_dir": str(pdir),
        "blockers": blockers,
        "warnings": warnings,
        "gates": {
            "ontology_errors": len(ont_val.get("errors") or []),
            "ontology_coverage_pct": (ont_val.get("coverage") or {}).get("coverage_pct"),
            "prd_errors": len(prd_res["errors"]) if prd_res else 0,
            "prd_coverage_pct": prd_res["summary"]["coverage_pct"] if prd_res else None,
            "invalid_reviews": invalid_reviews,
            "rework_reviews": agg["summary"].get("rework_reviews_count", 0),
            "maturity_overall": agg["summary"].get("maturity_overall"),
            "elevations_count": agg["summary"].get("elevations_count", 0),
            "open_p0_p1": len(p0_p1),
            "unresolved_conflicts": agg["summary"]["unresolved_conflict_count"],
            "probe_hard_defects": probe_hard_total,
            "diff_summary": diff_res["summary"] if diff_res else None,
            "tactic_health": (agg.get("tactic_metrics") or {}).get("summary") or {},
        },
    }


def main(argv: list[str] | None = None, *, subcmd: str | None = None) -> int:
    args_in = list(sys.argv[1:] if argv is None else argv)
    if subcmd:
        args_in = [subcmd, *args_in]

    parser = argparse.ArgumentParser(prog="ux.py", description="V6 intent-level agent primitives.")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_ctx = sub.add_parser("context", help="Fetch focused project context (ontology, tactics, PRD/V6, open P0/P1, rev)")
    p_ctx.add_argument("--project-dir", default=".", help="Project root directory")
    p_ctx.add_argument("--ontology", default="")
    p_ctx.add_argument("--prd", default="", help="V6 ProductProject directory or legacy prd.json/yaml")
    p_ctx.add_argument("--experiments-dir", default="")
    p_ctx.add_argument("--scene", default="", help="Optional target scene_id")
    p_ctx.add_argument("--mode", default="", help="Override surface_mode")
    p_ctx.add_argument("--page-role", default="")
    p_ctx.add_argument("--facets", default="", help="Comma-separated review facet IDs")
    p_ctx.add_argument("--focus", default="", help="Comma-separated focus tags")
    p_ctx.add_argument("--dimensions", default="", help="Comma-separated dimension IDs")
    p_ctx.add_argument("--dispatch", choices=("single", "multi", "auto"), default="auto", help="Dispatch topology")
    p_ctx.add_argument("--json", action="store_true")

    p_sub = sub.add_parser("submit", help="Validate & aggregate frames/reviews (with optional ontology merge)")
    p_sub.add_argument("--project-dir", default=".")
    p_sub.add_argument("--review", action="append", default=[], help="*-review.yaml path (repeatable)")
    p_sub.add_argument("--frames", action="append", default=[], help="*-frames.yaml path (repeatable)")
    p_sub.add_argument("--ontology", default="")
    p_sub.add_argument("--prd", default="")
    p_sub.add_argument("--experiments-dir", default="")
    p_sub.add_argument("--merge", action="store_true", help="Merge validated frames back into ontology")
    p_sub.add_argument("--json", action="store_true")

    p_ver = sub.add_parser("verify", help="Run unified closure gate across ontology, PRD, reviews, diff, and probes")
    p_ver.add_argument("--project-dir", default=".")
    p_ver.add_argument("--ontology", default="")
    p_ver.add_argument("--prd", default="")
    p_ver.add_argument("--experiments-dir", default="")
    p_ver.add_argument("--baseline-reviews", default="", help="Previous round review file/dir for regression diff")
    p_ver.add_argument("--fail-on-p0-p1", action="store_true", help="Fail gate if open P0/P1 findings remain")
    p_ver.add_argument("--json", action="store_true")

    args = parser.parse_args(args_in)

    if args.cmd == "context":
        res = build_context(
            Path(args.project_dir),
            ontology_arg=args.ontology,
            prd_arg=args.prd,
            exp_arg=args.experiments_dir,
            scene_id=args.scene,
            mode_override=args.mode,
            page_role=args.page_role,
            facets=[x.strip() for x in args.facets.split(",") if x.strip()],
            focus=[x.strip() for x in args.focus.split(",") if x.strip()],
            dimensions=[x.strip() for x in args.dimensions.split(",") if x.strip()],
            dispatch_mode=args.dispatch,
        )
        if args.json:
            print(json.dumps(res, ensure_ascii=False, indent=2))
        else:
            st = res["status"]
            print(
                f"[CONTEXT] {res['app_name']} | mode={res['surface_mode']} "
                f"| scenes={res['ontology']['scenes_count']} | reviews={st['reviews_count']} "
                f"| open_p0_p1={st['open_p0_p1_count']} | elevations={st.get('elevations_count', 0)} "
                f"| maturity={st.get('maturity_overall') or 'unassessed'} | conflicts={st['unresolved_conflicts']} "
                f"| rev={res['decisions_rev']}"
            )
            for act in res["next_actions"]:
                print(f"  NEXT: {act}")
        return 0

    if args.cmd == "submit":
        res = submit_artifacts(
            Path(args.project_dir),
            review_files=args.review,
            frame_files=args.frames,
            ontology_arg=args.ontology,
            prd_arg=args.prd,
            exp_arg=args.experiments_dir,
            merge_ontology=args.merge,
        )
        if args.json:
            print(json.dumps(res, ensure_ascii=False, indent=2))
        else:
            print(
                f"[SUBMIT] ok={res['ok']} frames={len(res['frames_validated'])} "
                f"reviews={len(res['reviews_validated'])} active_findings={res['aggregate_summary']['active_findings_count']}"
            )
            for e in res["errors"]:
                print(f"  ERROR: {e}")
        return 0 if res["ok"] else 1

    res = verify_project(
        Path(args.project_dir),
        ontology_arg=args.ontology,
        prd_arg=args.prd,
        exp_arg=args.experiments_dir,
        baseline_reviews=args.baseline_reviews,
        fail_on_p0_p1=args.fail_on_p0_p1,
    )
    if args.json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
    else:
        g = res["gates"]
        print(
            f"[VERIFY] passed={res['passed']} | ont_err={g['ontology_errors']} "
            f"| prd_err={g['prd_errors']} | open_p0_p1={g['open_p0_p1']} "
            f"| conflicts={g['unresolved_conflicts']} | probe_hard={g['probe_hard_defects']}"
        )
        for b in res["blockers"]:
            print(f"  BLOCKER: {b}")
        for w in res["warnings"]:
            print(f"  WARN:    {w}")
    return 0 if res["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
