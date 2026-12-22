#!/usr/bin/env python3
"""Multi-agent Review Record validator, aggregator, and Optimization Brief exporter (v5).

Supports conflict-free multi-agent review collaboration:
  - Each reviewer (agent or human) writes its own atomic *-review.yaml (schema: ui-review-record/v5).
  - Shared resources (SceneGraph, ProductPRD, StateFrame traces, screenshots) are referenced immutably.
  - `validate` enforces strict domain contracts (layers, dimensions, tactics, targets, evidence, PRD links).
  - `aggregate` indexes all *-review.yaml files onto shared targets, surfacing multi-agent tag clouds,
    consensus findings, sentiment conflicts, 3-layer x 5-dimension health, PRD feedback, and an
    actionable Optimization Queue.
  - `brief-export` emits a structured Markdown or JSON Optimization Brief for downstream coding/design agents.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
SKILL_ROOT = SCRIPT_DIR.parent
for _p in (str(SKILL_ROOT), str(SCRIPT_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from _yaml_util import dump_yaml, load_doc  # noqa: E402
from knowledge_registry import load_registry  # noqa: E402
from ui_ux_walkthrough.domain import (  # noqa: E402
    EFFORT_RANK,
    IMPACT_RANK,
    MATURITY_RANK,
    REVIEW_SCHEMA_V5,
    REVIEW_SCHEMA_V6,
    SEVERITY_RANK,
    VALID_DECISION_ACTIONS,
    VALID_EFFORT_LEVELS,
    VALID_ELEVATION_CATEGORIES,
    VALID_IMPACT_LEVELS,
    VALID_JOURNEY_STAGES,
    VALID_LAYERS,
    VALID_MATURITY_LEVELS,
    VALID_PRD_ALIGNMENT,
    VALID_PRD_ISSUE_TYPES,
    VALID_PROFICIENCY_LEVELS,
    VALID_REVERSE_VERDICTS,
    VALID_REVIEW_SCHEMAS,
    VALID_ROOT_CAUSE_LAYERS,
    VALID_SELECTION_MODES,
    VALID_SENTIMENTS,
    VALID_SEVERITIES,
    VALID_TARGET_KINDS,
    VALID_VERDICT_STATUS,
    RevisionConflictError,
    build_conflict_challenge,
    compute_evidence_strength,
    compute_tactic_metrics,
    evaluate_review_quality,
    export_changeset_proposal,
    load_product_spec,
)


def _extract_ontology_refs(ont: dict[str, Any] | None) -> tuple[set[str], set[str]]:
    scenes: set[str] = set()
    ux_ids: set[str] = set()
    if not isinstance(ont, dict):
        return scenes, ux_ids
    for s in ont.get("scenes") or []:
        if isinstance(s, dict) and s.get("id"):
            scenes.add(str(s["id"]))
            for c in s.get("components") or []:
                if isinstance(c, dict):
                    for a in c.get("affordances") or []:
                        if isinstance(a, dict) and a.get("ux_id"):
                            ux_ids.add(str(a["ux_id"]))
    return scenes, ux_ids


def _extract_prd_screens(prd: dict[str, Any] | None) -> set[str]:
    screens: set[str] = set()
    if not isinstance(prd, dict):
        return screens
    for sc in prd.get("screens") or []:
        if isinstance(sc, dict) and sc.get("screen_id"):
            screens.add(str(sc["screen_id"]))
    return screens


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
        errors.append(f"{label}: bbox must have positive area within [0, 1].")


def validate_review(
    doc: dict[str, Any],
    *,
    ontology: dict[str, Any] | None = None,
    prd: dict[str, Any] | None = None,
) -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []
    reg = load_registry()
    valid_dims = reg.valid_dimension_ids()
    valid_modes = reg.valid_mode_ids()
    valid_tactics = set(reg.tactics.keys())
    ont_scenes, ont_ux_ids = _extract_ontology_refs(ontology)
    prd_screens = _extract_prd_screens(prd)

    if not isinstance(doc, dict):
        return {"errors": ["Review document must be a mapping."], "warnings": [], "summary": {}}

    if doc.get("schema") not in VALID_REVIEW_SCHEMAS:
        errors.append(f"schema must be one of {VALID_REVIEW_SCHEMAS}, got {doc.get('schema')!r}.")
    if not doc.get("review_id") or not isinstance(doc.get("review_id"), str):
        errors.append("Missing required string 'review_id'.")

    author = doc.get("author")
    if not isinstance(author, dict) or not author.get("agent_id") or not author.get("role"):
        errors.append("Missing required 'author' mapping with 'agent_id' and 'role'.")

    ctx = doc.get("context")
    if not isinstance(ctx, dict):
        errors.append("Missing required 'context' mapping.")
    else:
        smode = ctx.get("surface_mode")
        if smode not in valid_modes:
            errors.append(f"context.surface_mode must be one of {sorted(valid_modes)}, got {smode!r}.")
        sel = ctx.get("selection_mode", "agent_selected")
        if sel not in VALID_SELECTION_MODES:
            errors.append(f"context.selection_mode must be one of {VALID_SELECTION_MODES}, got {sel!r}.")
        jstage = ctx.get("journey_stage")
        if jstage is not None and jstage not in VALID_JOURNEY_STAGES:
            errors.append(f"context.journey_stage must be one of {VALID_JOURNEY_STAGES}, got {jstage!r}.")
        persona = ctx.get("persona")
        if persona is not None:
            if not isinstance(persona, dict) or not str(persona.get("persona_id") or persona.get("id") or "").strip():
                errors.append("context.persona must be a mapping with non-empty 'persona_id'.")
            else:
                p_stage = persona.get("journey_stage")
                if p_stage is not None and p_stage not in VALID_JOURNEY_STAGES:
                    errors.append(f"context.persona.journey_stage must be one of {VALID_JOURNEY_STAGES}, got {p_stage!r}.")
                p_prof = persona.get("proficiency")
                if p_prof is not None and p_prof not in VALID_PROFICIENCY_LEVELS:
                    errors.append(f"context.persona.proficiency must be one of {VALID_PROFICIENCY_LEVELS}, got {p_prof!r}.")
        dims = ctx.get("dimensions") or []
        if not isinstance(dims, list) or not dims:
            errors.append("context.dimensions must be a non-empty list.")
        else:
            for d in dims:
                if d not in valid_dims:
                    errors.append(f"context.dimensions contains unknown dimension {d!r}.")

    verdicts = doc.get("layer_verdicts")
    if verdicts is not None:
        if not isinstance(verdicts, dict):
            errors.append("layer_verdicts must be a mapping.")
        else:
            for layer, v in verdicts.items():
                if layer not in VALID_LAYERS:
                    errors.append(f"layer_verdicts contains unknown layer {layer!r}.")
                elif not isinstance(v, dict) or v.get("status") not in VALID_VERDICT_STATUS:
                    errors.append(f"layer_verdicts.{layer}.status must be one of {VALID_VERDICT_STATUS}.")

    annotations = doc.get("annotations") or []
    if not isinstance(annotations, list):
        errors.append("annotations must be a list.")
        annotations = []
    seen_ann: set[str] = set()
    for idx, ann in enumerate(annotations, 1):
        label = f"annotations[{idx}]"
        if not isinstance(ann, dict):
            errors.append(f"{label} must be a mapping.")
            continue
        aid = str(ann.get("id") or "")
        if not aid:
            errors.append(f"{label}: missing 'id'.")
        elif aid in seen_ann:
            errors.append(f"{label}: duplicate annotation id {aid!r}.")
        seen_ann.add(aid)
        tgt = ann.get("target")
        if not isinstance(tgt, dict) or tgt.get("kind") not in VALID_TARGET_KINDS or not tgt.get("ref"):
            errors.append(f"{label}: target must include valid kind ({VALID_TARGET_KINDS}) and non-empty ref.")
        else:
            _validate_bbox(tgt.get("bbox"), label, errors)
            if tgt["kind"] == "scene" and ont_scenes and tgt["ref"] not in ont_scenes:
                warnings.append(f"{label}: scene ref {tgt['ref']!r} not found in ontology.")
            if tgt["kind"] == "ux_id" and ont_ux_ids and tgt["ref"] not in ont_ux_ids:
                warnings.append(f"{label}: ux_id ref {tgt['ref']!r} not found in ontology.")
            if tgt["kind"] == "prd_screen" and prd_screens and tgt["ref"] not in prd_screens:
                warnings.append(f"{label}: prd_screen ref {tgt['ref']!r} not found in PRD.")
        if ann.get("dimension") not in valid_dims:
            errors.append(f"{label}: unknown dimension {ann.get('dimension')!r}.")
        if ann.get("sentiment") not in VALID_SENTIMENTS:
            errors.append(f"{label}: sentiment must be one of {VALID_SENTIMENTS}.")
        if not ann.get("note"):
            errors.append(f"{label}: missing non-empty 'note'.")

    findings = doc.get("findings") or []
    if not isinstance(findings, list):
        errors.append("findings must be a list.")
        findings = []
    seen_fids: set[str] = set()
    sev_counts = {s: 0 for s in VALID_SEVERITIES}
    for idx, f in enumerate(findings, 1):
        label = f"findings[{idx}]"
        if not isinstance(f, dict):
            errors.append(f"{label} must be a mapping.")
            continue
        fid = str(f.get("id") or "")
        if not fid:
            errors.append(f"{label}: missing 'id'.")
        elif fid in seen_fids:
            errors.append(f"{label}: duplicate finding id {fid!r}.")
        seen_fids.add(fid)
        if not f.get("title"):
            errors.append(f"{label}: missing 'title'.")
        sev = f.get("severity")
        if sev not in VALID_SEVERITIES:
            errors.append(f"{label}: severity must be one of {VALID_SEVERITIES}, got {sev!r}.")
        else:
            sev_counts[sev] += 1
        if f.get("layer") not in VALID_LAYERS:
            errors.append(f"{label}: layer must be one of {VALID_LAYERS}, got {f.get('layer')!r}.")
        if f.get("dimension") not in valid_dims:
            errors.append(f"{label}: unknown dimension {f.get('dimension')!r}.")
        if f.get("root_cause_layer") not in VALID_ROOT_CAUSE_LAYERS:
            errors.append(f"{label}: root_cause_layer must be one of {VALID_ROOT_CAUSE_LAYERS}.")
        tid = f.get("tactic_id")
        if tid and tid not in valid_tactics:
            warnings.append(f"{label}: tactic_id {tid!r} is not in knowledge/tactics.yaml.")

        tgt = f.get("target")
        if not isinstance(tgt, dict) or not any(tgt.get(k) for k in ("scene_id", "component_id", "ux_id", "prd_screen_id")):
            errors.append(f"{label}: target must bind at least one of scene_id, component_id, ux_id, or prd_screen_id.")
        else:
            if tgt.get("scene_id") and ont_scenes and tgt["scene_id"] not in ont_scenes:
                warnings.append(f"{label}: scene_id {tgt['scene_id']!r} not found in ontology.")
            if tgt.get("prd_screen_id") and prd_screens and tgt["prd_screen_id"] not in prd_screens:
                warnings.append(f"{label}: prd_screen_id {tgt['prd_screen_id']!r} not found in PRD.")

        ev = f.get("evidence")
        if not isinstance(ev, dict) or not (
            (ev.get("frame_refs") or [])
            or (ev.get("screenshots") or [])
            or (ev.get("probe_refs") or [])
            or ev.get("metrics")
        ):
            errors.append(f"{label}: evidence must include at least one of frame_refs, screenshots, probe_refs, or metrics.")

        pa = f.get("prd_alignment")
        if pa is not None:
            if not isinstance(pa, dict) or pa.get("status") not in VALID_PRD_ALIGNMENT:
                errors.append(f"{label}: prd_alignment.status must be one of {VALID_PRD_ALIGNMENT}.")
            elif pa.get("prd_screen_id") and prd_screens and pa["prd_screen_id"] not in prd_screens:
                warnings.append(f"{label}: prd_alignment.prd_screen_id {pa['prd_screen_id']!r} not found in PRD.")

        opt = f.get("optimization")
        if not isinstance(opt, dict) or not opt.get("target_state"):
            errors.append(f"{label}: optimization.target_state is required.")

        rc = f.get("reverse_check")
        if not isinstance(rc, dict) or rc.get("verdict") not in VALID_REVERSE_VERDICTS:
            errors.append(f"{label}: reverse_check.verdict must be one of {VALID_REVERSE_VERDICTS}.")

    maturity = doc.get("maturity")
    if maturity is not None:
        if not isinstance(maturity, dict):
            errors.append("maturity must be a mapping.")
        else:
            ov = maturity.get("overall")
            if ov not in VALID_MATURITY_LEVELS:
                errors.append(f"maturity.overall must be one of {VALID_MATURITY_LEVELS}, got {ov!r}.")
            by_sc = maturity.get("by_scene")
            if by_sc is not None:
                if not isinstance(by_sc, dict):
                    errors.append("maturity.by_scene must be a mapping of scene_id -> maturity level.")
                else:
                    for sc_id, lvl in by_sc.items():
                        if lvl not in VALID_MATURITY_LEVELS:
                            errors.append(f"maturity.by_scene.{sc_id} must be one of {VALID_MATURITY_LEVELS}, got {lvl!r}.")

    elevations = doc.get("elevations") or []
    if not isinstance(elevations, list):
        errors.append("elevations must be a list.")
        elevations = []
    seen_eids: set[str] = set()
    for idx, el in enumerate(elevations, 1):
        label = f"elevations[{idx}]"
        if not isinstance(el, dict):
            errors.append(f"{label} must be a mapping.")
            continue
        eid = str(el.get("id") or "")
        if not eid:
            errors.append(f"{label}: missing 'id'.")
        elif eid in seen_eids:
            errors.append(f"{label}: duplicate elevation id {eid!r}.")
        seen_eids.add(eid)
        if not el.get("title"):
            errors.append(f"{label}: missing 'title'.")
        if el.get("category") not in VALID_ELEVATION_CATEGORIES:
            errors.append(f"{label}: category must be one of {VALID_ELEVATION_CATEGORIES}, got {el.get('category')!r}.")
        if el.get("dimension") not in valid_dims:
            errors.append(f"{label}: unknown dimension {el.get('dimension')!r}.")
        if el.get("impact") is not None and el.get("impact") not in VALID_IMPACT_LEVELS:
            errors.append(f"{label}: impact must be one of {VALID_IMPACT_LEVELS}.")
        if el.get("effort") is not None and el.get("effort") not in VALID_EFFORT_LEVELS:
            errors.append(f"{label}: effort must be one of {VALID_EFFORT_LEVELS}.")
        etgt = el.get("target")
        if not isinstance(etgt, dict) or not any(etgt.get(k) for k in ("scene_id", "component_id", "ux_id", "prd_screen_id")):
            errors.append(f"{label}: target must bind at least one of scene_id, component_id, ux_id, or prd_screen_id.")
        for req_field in ("current_mediocrity", "proposed_upgrade", "expected_gain"):
            if not str(el.get(req_field) or "").strip():
                errors.append(f"{label}: missing non-empty '{req_field}'.")

    prd_feedback = doc.get("prd_feedback") or []
    if not isinstance(prd_feedback, list):
        errors.append("prd_feedback must be a list.")
        prd_feedback = []
    for idx, pf in enumerate(prd_feedback, 1):
        label = f"prd_feedback[{idx}]"
        if not isinstance(pf, dict):
            errors.append(f"{label} must be a mapping.")
            continue
        if pf.get("issue_type") not in VALID_PRD_ISSUE_TYPES:
            errors.append(f"{label}: issue_type must be one of {VALID_PRD_ISSUE_TYPES}.")
        if not pf.get("summary"):
            errors.append(f"{label}: missing 'summary'.")
        if pf.get("prd_screen_id") and prd_screens and pf["prd_screen_id"] not in prd_screens:
            warnings.append(f"{label}: prd_screen_id {pf['prd_screen_id']!r} not found in PRD.")

    decisions = doc.get("decisions") or []
    if not isinstance(decisions, list):
        errors.append("decisions must be a list.")
        decisions = []
    for idx, dec in enumerate(decisions, 1):
        label = f"decisions[{idx}]"
        if not isinstance(dec, dict):
            errors.append(f"{label} must be a mapping.")
            continue
        act = dec.get("action")
        if act not in VALID_DECISION_ACTIONS:
            errors.append(f"{label}: action must be one of {VALID_DECISION_ACTIONS}, got {act!r}.")
        if not dec.get("target_key") and not dec.get("finding_id"):
            errors.append(f"{label}: must specify at least one of 'target_key' or 'finding_id'.")
        sev_ov = dec.get("severity_override")
        if sev_ov is not None and sev_ov not in VALID_SEVERITIES:
            errors.append(f"{label}: severity_override must be one of {VALID_SEVERITIES} or null.")

    return {
        "errors": errors,
        "warnings": warnings,
        "summary": {
            "review_id": doc.get("review_id"),
            "author": author if isinstance(author, dict) else {},
            "surface_mode": ctx.get("surface_mode") if isinstance(ctx, dict) else None,
            "annotations_count": len(annotations),
            "findings_count": len(findings),
            "elevations_count": len(elevations),
            "maturity_overall": maturity.get("overall") if isinstance(maturity, dict) else None,
            "severity_counts": sev_counts,
            "prd_feedback_count": len(prd_feedback),
            "decisions_count": len(decisions),
        },
    }


def _target_key(kind: str, ref: str) -> str:
    return f"{kind}:{ref}"


def _norm_slug(text: str) -> str:
    return re.sub(r"[^a-z0-9\u4e00-\u9fff]+", "_", str(text or "").lower()).strip("_")[:64]


def finding_fingerprint(finding: dict[str, Any]) -> str:
    """Deterministic cross-round fingerprint for a finding."""
    tgt = finding.get("target") if isinstance(finding.get("target"), dict) else {}
    primary = str(tgt.get("scene_id") or tgt.get("prd_screen_id") or "global")
    secondary = str(tgt.get("ux_id") or tgt.get("component_id") or "*")
    dim = str(finding.get("dimension") or "unknown")
    disc = str(finding.get("tactic_id") or _norm_slug(str(finding.get("title") or "")))
    return f"{primary}::{secondary}::{dim}::{disc}"


def record_human_decision(project_dir: Path, payload: dict[str, Any]) -> dict[str, Any]:
    """Atomically upsert a human adjudication decision into <project_dir>/.pm/experiments/human-decisions-review.yaml."""
    if not isinstance(payload, dict):
        raise ValueError("Decision payload must be a JSON object.")
    action = str(payload.get("action") or "")
    if action not in VALID_DECISION_ACTIONS:
        raise ValueError(f"Invalid action {action!r}. Allowed: {', '.join(VALID_DECISION_ACTIONS)}.")
    target_key = str(payload.get("target_key") or "").strip()
    finding_id = str(payload.get("finding_id") or "").strip()
    review_id = str(payload.get("review_id") or "").strip()
    if not target_key and not finding_id:
        raise ValueError("Decision must specify 'target_key' or 'finding_id'.")
    sev_ov = payload.get("severity_override")
    if sev_ov is not None and sev_ov != "" and sev_ov not in VALID_SEVERITIES:
        raise ValueError(f"Invalid severity_override {sev_ov!r}. Allowed: {', '.join(VALID_SEVERITIES)}.")
    if sev_ov == "":
        sev_ov = None

    exp_dir = Path(project_dir) / ".pm" / "experiments"
    exp_dir.mkdir(parents=True, exist_ok=True)
    target_file = exp_dir / "human-decisions-review.yaml"
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    if target_file.is_file():
        doc = load_doc(target_file)
    else:
        doc = {
            "version": 6,
            "rev": 0,
            "schema": REVIEW_SCHEMA_V6,
            "review_id": "human-decisions",
            "created_at": now_iso,
            "author": {"agent_id": "human-po", "role": "human"},
            "context": {
                "surface_mode": "operate",
                "selection_mode": "user_directed",
                "dimensions": ["interaction_experience"],
            },
            "decisions": [],
        }

    current_rev = int(doc.get("rev") if doc.get("rev") is not None else len(doc.get("decisions") or []))
    expected_rev = payload.get("expected_rev")
    if expected_rev is not None:
        if isinstance(expected_rev, bool) or not isinstance(expected_rev, int):
            raise ValueError("expected_rev must be an integer.")
        if expected_rev != current_rev:
            raise RevisionConflictError(expected_rev=expected_rev, current_rev=current_rev)

    decisions = doc.get("decisions")
    if not isinstance(decisions, list):
        decisions = []
        doc["decisions"] = decisions

    new_rev = current_rev + 1
    doc["rev"] = new_rev
    doc["updated_at"] = now_iso

    entry = {
        "decision_id": str(payload.get("decision_id") or f"D-{len(decisions) + 1:03d}"),
        "action": action,
        "target_key": target_key,
        "finding_id": finding_id,
        "review_id": review_id,
        "severity_override": sev_ov,
        "note": str(payload.get("note") or "").strip(),
        "decided_at": now_iso,
        "rev": new_rev,
    }
    # Upsert if same (finding_id, review_id) or (resolve_conflict + target_key)
    replaced = False
    for idx, prev in enumerate(decisions):
        if not isinstance(prev, dict):
            continue
        if finding_id and prev.get("finding_id") == finding_id and (not review_id or prev.get("review_id") == review_id):
            entry["decision_id"] = str(prev.get("decision_id") or entry["decision_id"])
            decisions[idx] = entry
            replaced = True
            break
        if action == "resolve_conflict" and target_key and prev.get("action") == "resolve_conflict" and prev.get("target_key") == target_key:
            entry["decision_id"] = str(prev.get("decision_id") or entry["decision_id"])
            decisions[idx] = entry
            replaced = True
            break
    if not replaced:
        decisions.append(entry)

    yaml_text = dump_yaml(doc) + "\n"
    with NamedTemporaryFile("w", encoding="utf-8", dir=str(exp_dir), delete=False, suffix=".tmp") as tmp:
        tmp.write(yaml_text)
        tmp_path = Path(tmp.name)
    tmp_path.replace(target_file)
    return entry


def diff_reviews(
    old_entries: list[dict[str, Any]],
    new_entries: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compare Round N vs Round N+1 aggregated reviews to track finding closure & regressions."""
    old_agg = aggregate_reviews(old_entries)
    new_agg = aggregate_reviews(new_entries)

    def _index_queue(queue: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
        idx: dict[str, dict[str, Any]] = {}
        for item in queue:
            fp = item.get("fingerprint") or finding_fingerprint(item)
            prev = idx.get(fp)
            if prev is None or SEVERITY_RANK.get(str(item.get("severity")), 9) < SEVERITY_RANK.get(str(prev.get("severity")), 9):
                idx[fp] = item
        return idx

    old_map = _index_queue(old_agg["optimization_queue"])
    new_map = _index_queue(new_agg["optimization_queue"])

    resolved: list[dict[str, Any]] = []
    open_items: list[dict[str, Any]] = []
    regressed: list[dict[str, Any]] = []
    new_items: list[dict[str, Any]] = []

    for fp, old_item in sorted(old_map.items()):
        if fp not in new_map:
            resolved.append({"fingerprint": fp, "status": "resolved", "old": old_item})
        else:
            new_item = new_map[fp]
            old_rank = SEVERITY_RANK.get(str(old_item.get("severity")), 9)
            new_rank = SEVERITY_RANK.get(str(new_item.get("severity")), 9)
            if new_rank < old_rank:
                regressed.append({
                    "fingerprint": fp,
                    "status": "regressed",
                    "reason": f"severity escalated {old_item.get('severity')} -> {new_item.get('severity')}",
                    "old": old_item,
                    "new": new_item,
                })
            else:
                open_items.append({"fingerprint": fp, "status": "open", "old": old_item, "new": new_item})

    for fp, new_item in sorted(new_map.items()):
        if fp not in old_map:
            new_items.append({"fingerprint": fp, "status": "new", "new": new_item})

    # Detect layer verdict regressions (pass -> fail)
    layer_regressions: list[dict[str, Any]] = []
    for layer in VALID_LAYERS:
        old_statuses = {v.get("status") for v in old_agg["layer_verdicts"].get(layer, [])}
        new_statuses = {v.get("status") for v in new_agg["layer_verdicts"].get(layer, [])}
        if "pass" in old_statuses and "fail" not in old_statuses and "fail" in new_statuses:
            layer_regressions.append({"layer": layer, "from": "pass", "to": "fail"})

    old_total = len(old_map)
    closure_rate = round((len(resolved) / old_total) * 100.0, 1) if old_total else 100.0

    return {
        "summary": {
            "old_active": old_total,
            "new_active": len(new_map),
            "resolved_count": len(resolved),
            "open_count": len(open_items),
            "regressed_count": len(regressed),
            "new_count": len(new_items),
            "layer_regressions_count": len(layer_regressions),
            "closure_rate": closure_rate,
        },
        "resolved": resolved,
        "open": open_items,
        "regressed": regressed,
        "new": new_items,
        "layer_regressions": layer_regressions,
    }


def aggregate_reviews(
    review_entries: list[dict[str, Any]],
    *,
    ontology: dict[str, Any] | None = None,
    prd: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Aggregate multiple *-review.yaml documents into a unified multi-agent platform view.

    `review_entries` is a list of `{file, doc}` dicts (or raw review dicts).
    """
    reg = load_registry()
    reviews_meta: list[dict[str, Any]] = []
    by_target: dict[str, dict[str, Any]] = {}
    all_findings: list[dict[str, Any]] = []
    all_elevations: list[dict[str, Any]] = []
    all_annotations: list[dict[str, Any]] = []
    all_prd_feedback: list[dict[str, Any]] = []
    all_decisions: list[dict[str, Any]] = []
    maturity_entries: list[dict[str, Any]] = []
    maturity_by_scene: dict[str, list[str]] = {}
    toy_signals: list[str] = []
    decisions_rev = 0
    persona_slices: dict[str, dict[str, Any]] = {}
    matrix: dict[str, dict[str, dict[str, int]]] = {
        layer: {dim: {"total": 0, "P0": 0, "P1": 0, "P2": 0, "P3": 0} for dim in reg.dimensions}
        for layer in VALID_LAYERS
    }
    layer_verdicts_summary: dict[str, list[dict[str, Any]]] = {layer: [] for layer in VALID_LAYERS}

    def _ensure_target(kind: str, ref: str) -> dict[str, Any]:
        k = _target_key(kind, ref)
        if k not in by_target:
            by_target[k] = {
                "target_key": k,
                "kind": kind,
                "ref": ref,
                "reviewers": [],
                "tags": {},
                "sentiments": {s: 0 for s in VALID_SENTIMENTS},
                "annotations": [],
                "findings": [],
                "has_conflict": False,
                "consensus_dimensions": [],
            }
        return by_target[k]

    for entry in review_entries:
        if "doc" in entry and isinstance(entry["doc"], dict):
            file_ref = str(entry.get("file") or "")
            doc = entry["doc"]
        else:
            file_ref = ""
            doc = entry
        val = validate_review(doc, ontology=ontology, prd=prd)
        author = doc.get("author") if isinstance(doc.get("author"), dict) else {}
        agent_id = str(author.get("agent_id") or "unknown")
        role = str(author.get("role") or "reviewer")
        review_id = str(doc.get("review_id") or file_ref or "review")
        ctx = doc.get("context") if isinstance(doc.get("context"), dict) else {}
        persona_raw = ctx.get("persona") if isinstance(ctx.get("persona"), dict) else {}
        persona_id = str(persona_raw.get("persona_id") or persona_raw.get("id") or role)
        journey_stage = str(persona_raw.get("journey_stage") or ctx.get("journey_stage") or "core_loop")
        if role == "human" or review_id == "human-decisions":
            doc_rev = int(doc.get("rev") if doc.get("rev") is not None else len(doc.get("decisions") or []))
            decisions_rev = max(decisions_rev, doc_rev)

        quality = evaluate_review_quality(doc)
        reviews_meta.append({
            "review_id": review_id,
            "file": file_ref,
            "created_at": doc.get("created_at"),
            "author": author,
            "context": ctx,
            "layer_verdicts": doc.get("layer_verdicts") or {},
            "validation": val,
            "quality": {
                "score": quality["score"],
                "grade": quality["grade"],
                "passed": quality["passed"],
                "issues_count": len(quality["issues"]),
            },
        })

        for layer, v in (doc.get("layer_verdicts") or {}).items():
            if layer in layer_verdicts_summary and isinstance(v, dict):
                layer_verdicts_summary[layer].append({
                    "review_id": review_id,
                    "agent_id": agent_id,
                    "role": role,
                    "status": v.get("status", "unassessed"),
                    "summary": v.get("summary", ""),
                })

        for ann in doc.get("annotations") or []:
            if not isinstance(ann, dict):
                continue
            tgt = ann.get("target") or {}
            kind = str(tgt.get("kind") or "scene")
            ref = str(tgt.get("ref") or "unknown")
            rec = {
                **ann,
                "review_id": review_id,
                "agent_id": agent_id,
                "role": role,
            }
            all_annotations.append(rec)
            bucket = _ensure_target(kind, ref)
            if agent_id not in bucket["reviewers"]:
                bucket["reviewers"].append(agent_id)
            sent = str(ann.get("sentiment") or "question")
            if sent in bucket["sentiments"]:
                bucket["sentiments"][sent] += 1
            for tag in ann.get("tags") or []:
                tstr = str(tag)
                bucket["tags"][tstr] = bucket["tags"].get(tstr, 0) + 1
            bucket["annotations"].append(rec)

        for f in doc.get("findings") or []:
            if not isinstance(f, dict):
                continue
            rc_verdict = (f.get("reverse_check") or {}).get("verdict", "keep")
            ev_strength = compute_evidence_strength(f.get("evidence")).to_dict()
            rec = {
                **f,
                "review_id": review_id,
                "agent_id": agent_id,
                "role": role,
                "persona_id": persona_id,
                "journey_stage": journey_stage,
                "surface_mode": ctx.get("surface_mode"),
                "reverse_verdict": rc_verdict,
                "evidence_strength": ev_strength,
            }
            all_findings.append(rec)
            if rc_verdict != "reject":
                p_key = f"{persona_id}::{journey_stage}"
                ps = persona_slices.setdefault(p_key, {
                    "persona_id": persona_id,
                    "journey_stage": journey_stage,
                    "findings_count": 0,
                    "p0_p1_count": 0,
                    "agents": [],
                })
                ps["findings_count"] += 1
                if f.get("severity") in ("P0", "P1"):
                    ps["p0_p1_count"] += 1
                if agent_id not in ps["agents"]:
                    ps["agents"].append(agent_id)
            layer = f.get("layer")
            dim = f.get("dimension")
            sev = f.get("severity")
            if rc_verdict != "reject" and layer in matrix and dim in matrix[layer]:
                matrix[layer][dim]["total"] += 1
                if sev in matrix[layer][dim]:
                    matrix[layer][dim][sev] += 1

            tgt = f.get("target") or {}
            target_pairs: list[tuple[str, str]] = []
            if tgt.get("scene_id"):
                target_pairs.append(("scene", str(tgt["scene_id"])))
            if tgt.get("component_id") and tgt.get("scene_id"):
                target_pairs.append(("component", f"{tgt['scene_id']}.{tgt['component_id']}"))
            if tgt.get("ux_id"):
                target_pairs.append(("ux_id", str(tgt["ux_id"])))
            if tgt.get("prd_screen_id"):
                target_pairs.append(("prd_screen", str(tgt["prd_screen_id"])))
            for kind, ref in target_pairs:
                bucket = _ensure_target(kind, ref)
                if agent_id not in bucket["reviewers"]:
                    bucket["reviewers"].append(agent_id)
                bucket["findings"].append(rec)

        mat = doc.get("maturity")
        if isinstance(mat, dict) and mat.get("overall") in VALID_MATURITY_LEVELS:
            maturity_entries.append({
                "review_id": review_id,
                "agent_id": agent_id,
                "role": role,
                "overall": mat["overall"],
                "summary": str(mat.get("summary") or ""),
            })
            for sig in mat.get("toy_signals") or []:
                s_str = str(sig).strip()
                if s_str and s_str not in toy_signals:
                    toy_signals.append(s_str)
            if isinstance(mat.get("by_scene"), dict):
                for sc_id, lvl in mat["by_scene"].items():
                    if lvl in VALID_MATURITY_LEVELS:
                        maturity_by_scene.setdefault(str(sc_id), []).append(lvl)

        for el in doc.get("elevations") or []:
            if not isinstance(el, dict):
                continue
            all_elevations.append({
                **el,
                "elevation_id": str(el.get("id") or ""),
                "review_id": review_id,
                "agent_id": agent_id,
                "role": role,
                "impact": str(el.get("impact") or "high"),
                "effort": str(el.get("effort") or "medium"),
            })

        for pf in doc.get("prd_feedback") or []:
            if not isinstance(pf, dict):
                continue
            all_prd_feedback.append({
                **pf,
                "review_id": review_id,
                "agent_id": agent_id,
                "role": role,
            })

        for dec in doc.get("decisions") or []:
            if not isinstance(dec, dict):
                continue
            all_decisions.append({
                **dec,
                "source_review_id": review_id,
                "decided_by": agent_id,
                "decided_role": role,
            })

    # Compute per-target consensus & sentiment conflicts
    consensus_items: list[dict[str, Any]] = []
    conflict_items: list[dict[str, Any]] = []
    for bucket in by_target.values():
        pos = bucket["sentiments"]["positive"]
        neg = bucket["sentiments"]["friction"] + bucket["sentiments"]["risk"] + len(
            [f for f in bucket["findings"] if f.get("reverse_verdict") != "reject"]
        )
        if pos > 0 and neg > 0:
            bucket["has_conflict"] = True
            conflict_items.append({
                "target_key": bucket["target_key"],
                "kind": bucket["kind"],
                "ref": bucket["ref"],
                "reviewers": bucket["reviewers"],
                "positive_count": pos,
                "negative_count": neg,
            })

        dim_agents: dict[str, set[str]] = {}
        for f in bucket["findings"]:
            if f.get("reverse_verdict") == "reject":
                continue
            dim_agents.setdefault(str(f.get("dimension")), set()).add(str(f.get("agent_id")))
        for a in bucket["annotations"]:
            if a.get("sentiment") in ("friction", "risk"):
                dim_agents.setdefault(str(a.get("dimension")), set()).add(str(a.get("agent_id")))
        for dim, agents in sorted(dim_agents.items()):
            if len(agents) >= 2:
                bucket["consensus_dimensions"].append(dim)
                consensus_items.append({
                    "target_key": bucket["target_key"],
                    "kind": bucket["kind"],
                    "ref": bucket["ref"],
                    "dimension": dim,
                    "agents": sorted(agents),
                    "agent_count": len(agents),
                })

    # Index latest human decisions by finding_key and target_key
    decision_by_finding: dict[tuple[str, str], dict[str, Any]] = {}
    decision_by_finding_id: dict[str, dict[str, Any]] = {}
    conflict_resolution_by_target: dict[str, dict[str, Any]] = {}
    for dec in all_decisions:
        fid = str(dec.get("finding_id") or "")
        rid = str(dec.get("review_id") or "")
        tkey = str(dec.get("target_key") or "")
        act = str(dec.get("action") or "")
        if fid:
            if rid:
                decision_by_finding[(rid, fid)] = dec
            decision_by_finding_id[fid] = dec
        if tkey and act == "resolve_conflict":
            conflict_resolution_by_target[tkey] = dec

    conflict_challenges: list[dict[str, Any]] = []
    for cf in conflict_items:
        res_dec = conflict_resolution_by_target.get(cf["target_key"])
        if res_dec:
            cf["resolved"] = True
            cf["resolution_note"] = str(res_dec.get("note") or "")
            cf["decided_by"] = res_dec.get("decided_by", "human-po")
            cf["decided_at"] = res_dec.get("decided_at")
            if cf["target_key"] in by_target:
                by_target[cf["target_key"]]["conflict_resolved"] = True
                by_target[cf["target_key"]]["conflict_resolution_note"] = cf["resolution_note"]
        else:
            cf["resolved"] = False
            if cf["target_key"] in by_target:
                ch = build_conflict_challenge(cf, by_target[cf["target_key"]])
                cf["challenge"] = ch
                conflict_challenges.append(ch)

    # Build prioritized Optimization Queue (exclude rejected/dismissed findings, boost multi-agent consensus)
    consensus_keys = {(c["target_key"], c["dimension"]) for c in consensus_items}
    opt_queue: list[dict[str, Any]] = []
    dismissed_findings: list[dict[str, Any]] = []
    for f in all_findings:
        if f.get("reverse_verdict") == "reject":
            continue
        tgt = f.get("target") or {}
        scene_key = _target_key("scene", str(tgt["scene_id"])) if tgt.get("scene_id") else ""
        prd_key = _target_key("prd_screen", str(tgt["prd_screen_id"])) if tgt.get("prd_screen_id") else ""
        is_consensus = (scene_key, f.get("dimension")) in consensus_keys or (prd_key, f.get("dimension")) in consensus_keys
        fid = str(f.get("id") or "")
        rid = str(f.get("review_id") or "")
        hdec = decision_by_finding.get((rid, fid)) or decision_by_finding_id.get(fid)
        eff_sev = f.get("severity")
        dismissed = False
        if hdec:
            if hdec.get("action") == "reject":
                dismissed = True
            elif hdec.get("action") == "accept" and hdec.get("severity_override") in VALID_SEVERITIES:
                eff_sev = hdec["severity_override"]
        ev_strength = f.get("evidence_strength") or compute_evidence_strength(f.get("evidence")).to_dict()
        item = {
            "finding_id": fid,
            "review_id": rid,
            "agent_id": f.get("agent_id"),
            "role": f.get("role"),
            "persona_id": f.get("persona_id"),
            "journey_stage": f.get("journey_stage"),
            "title": f.get("title"),
            "severity": eff_sev,
            "original_severity": f.get("severity"),
            "layer": f.get("layer"),
            "dimension": f.get("dimension"),
            "tactic_id": f.get("tactic_id"),
            "root_cause_layer": f.get("root_cause_layer"),
            "consensus": is_consensus,
            "dismissed": dismissed,
            "human_decision": hdec,
            "evidence_strength": ev_strength,
            "fingerprint": finding_fingerprint(f),
            "target": tgt,
            "evidence": f.get("evidence") or {},
            "prd_alignment": f.get("prd_alignment") or {},
            "diagnosis": f.get("diagnosis") or {},
            "optimization": f.get("optimization") or {},
        }
        if dismissed:
            dismissed_findings.append(item)
        else:
            opt_queue.append(item)
    opt_queue.sort(key=lambda x: (
        SEVERITY_RANK.get(str(x.get("severity")), 9),
        0 if x.get("consensus") else 1,
        -int((x.get("evidence_strength") or {}).get("score", 0)),
        str(x.get("layer") or ""),
        str(x.get("finding_id") or ""),
    ))

    tactic_metrics = compute_tactic_metrics(all_findings, all_decisions, reg.tactics)

    all_elevations.sort(key=lambda e: (
        IMPACT_RANK.get(str(e.get("impact") or "medium"), 1),
        EFFORT_RANK.get(str(e.get("effort") or "medium"), 1),
        str(e.get("category") or ""),
        str(e.get("elevation_id") or ""),
    ))
    maturity_dist = {lvl: 0 for lvl in VALID_MATURITY_LEVELS}
    for me in maturity_entries:
        maturity_dist[me["overall"]] += 1
    overall_maturity = (
        min((me["overall"] for me in maturity_entries), key=lambda x: MATURITY_RANK.get(x, 9))
        if maturity_entries
        else None
    )
    scene_maturity_resolved = {
        sc_id: min(lvls, key=lambda x: MATURITY_RANK.get(x, 9))
        for sc_id, lvls in sorted(maturity_by_scene.items())
    }
    maturity_summary = {
        "overall": overall_maturity,
        "distribution": maturity_dist,
        "by_scene": scene_maturity_resolved,
        "toy_signals": toy_signals,
        "assessments": maturity_entries,
    }

    return {
        "reviews": reviews_meta,
        "decisions_rev": decisions_rev,
        "summary": {
            "reviews_count": len(reviews_meta),
            "unique_agents": sorted({str(r["author"].get("agent_id") or "unknown") for r in reviews_meta}),
            "annotations_count": len(all_annotations),
            "findings_count": len(all_findings),
            "active_findings_count": len(opt_queue),
            "dismissed_count": len(dismissed_findings),
            "elevations_count": len(all_elevations),
            "maturity_overall": overall_maturity,
            "prd_feedback_count": len(all_prd_feedback),
            "consensus_count": len(consensus_items),
            "conflict_count": len(conflict_items),
            "unresolved_conflict_count": sum(1 for c in conflict_items if not c.get("resolved")),
            "decisions_count": len(all_decisions),
            "decisions_rev": decisions_rev,
            "rework_reviews_count": sum(
                1 for r in reviews_meta if not (r.get("quality") or {}).get("passed", True)
            ),
            "hard_evidence_count": sum(
                1 for it in opt_queue if (it.get("evidence_strength") or {}).get("tier") == "hard"
            ),
        },
        "maturity": maturity_summary,
        "layer_verdicts": layer_verdicts_summary,
        "matrix": matrix,
        "persona_slices": sorted(persona_slices.values(), key=lambda x: (-x["p0_p1_count"], -x["findings_count"], x["persona_id"])),
        "tactic_metrics": tactic_metrics,
        "targets": list(by_target.values()),
        "consensus": consensus_items,
        "conflicts": conflict_items,
        "conflict_challenges": conflict_challenges,
        "findings": all_findings,
        "elevations": all_elevations,
        "dismissed_findings": dismissed_findings,
        "decisions": all_decisions,
        "annotations": all_annotations,
        "prd_feedback": all_prd_feedback,
        "optimization_queue": opt_queue,
    }


def render_optimization_brief_markdown(agg: dict[str, Any], *, max_items: int = 20) -> str:
    """Export aggregated multi-agent review into an actionable Optimization Brief for builder agents."""
    s = agg["summary"]
    lines = [
        "# UI/UX Optimization Brief (Multi-Agent Aggregated)",
        "",
        f"- **Reviews**: {s['reviews_count']} ({', '.join(s['unique_agents']) or 'none'})",
        f"- **Active Findings**: {s['active_findings_count']} (Consensus: {s['consensus_count']} | Conflicts: {s['conflict_count']})",
        f"- **PRD Feedback Items**: {s['prd_feedback_count']}",
        "",
        "## 1. Prioritized Optimization Queue",
        "",
    ]
    queue = agg.get("optimization_queue") or []
    if not queue:
        lines.append("- No active findings.")
    for idx, item in enumerate(queue[:max_items], 1):
        tag = " [MULTI-AGENT CONSENSUS]" if item.get("consensus") else ""
        tgt = item.get("target") or {}
        tgt_str = ", ".join(f"{k}={v}" for k, v in tgt.items() if v)
        ev = item.get("evidence") or {}
        ev_parts = []
        if ev.get("frame_refs"):
            ev_parts.append(f"frames={','.join(ev['frame_refs'])}")
        if ev.get("screenshots"):
            ev_parts.append(f"shots={','.join(ev['screenshots'])}")
        if ev.get("metrics"):
            ev_parts.append(f"metrics={ev['metrics']}")
        opt = item.get("optimization") or {}
        pa = item.get("prd_alignment") or {}
        lines.extend([
            f"### {idx}. [{item['severity']} | {item['layer']} | {item['dimension']} | {item['root_cause_layer']}]{tag} {item['title']}",
            f"- **Author**: `{item['agent_id']}` ({item['role']}) | **Target**: `{tgt_str or 'global'}`",
            f"- **Evidence**: {'; '.join(ev_parts) or 'none'}",
        ])
        if pa.get("status"):
            lines.append(f"- **PRD Alignment**: `{pa['status']}` {pa.get('note', '')}".strip())
        lines.extend([
            f"- **Target State**: {opt.get('target_state', '')}",
            f"- **Fix Scope**: {', '.join(opt.get('fix_scope') or []) or 'unspecified'}",
        ])
        if opt.get("verification_criteria"):
            lines.append(f"- **Verification**: {opt['verification_criteria']}")
        lines.append("")

    prd_fb = agg.get("prd_feedback") or []
    if prd_fb:
        lines.extend(["## 2. PRD Feedback (User-Perspective Critique)", ""])
        for pf in prd_fb:
            lines.append(
                f"- **[{pf.get('issue_type')}] `{pf.get('prd_screen_id') or 'global'}`** ({pf.get('agent_id')}): "
                f"{pf.get('summary')} -> Suggested PRD change: {pf.get('suggested_prd_change', '')}"
            )
        lines.append("")

    elevations = agg.get("elevations") or []
    if elevations:
        lines.extend(["## 3. High-Leverage Product Elevations (From Functional/Toy to Commercial-Grade)", ""])
        for idx, el in enumerate(elevations[:max_items], 1):
            tgt = el.get("target") or {}
            tgt_str = ", ".join(f"{k}={v}" for k, v in tgt.items() if v)
            lines.extend([
                f"### {idx}. [{el.get('category')} | impact:{el.get('impact')} | effort:{el.get('effort')}] {el.get('title')}",
                f"- **Author**: `{el.get('agent_id')}` | **Dimension**: `{el.get('dimension')}` | **Target**: `{tgt_str or 'global'}`",
                f"- **Current Mediocrity**: {el.get('current_mediocrity', '')}",
                f"- **Proposed Upgrade**: {el.get('proposed_upgrade', '')}",
                f"- **Expected Gain**: {el.get('expected_gain', '')}",
                "",
            ])

    conflicts = agg.get("conflicts") or []
    if conflicts:
        lines.extend(["## 4. Multi-Agent Tensions / Conflicts (Needs Human Decision)", ""])
        for cf in conflicts:
            lines.append(
                f"- `{cf['target_key']}`: {cf['positive_count']} positive vs {cf['negative_count']} friction/risk "
                f"(reviewers: {', '.join(cf['reviewers'])})"
            )
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def render_conflict_challenge_brief(agg: dict[str, Any], *, max_items: int = 5) -> str:
    """Compile a neutral, Clean-Room second-round challenge brief for unresolved conflicts."""
    challenges = agg.get("conflict_challenges") or []
    lines = [
        "# Clean-Room 二轮分歧质证任务（Neutral Conflict Challenge Brief）",
        "",
        "> **隔离铁律**：仅基于共享界面、截图与探针证据做独立复核；禁止查看目标应用源码或预设立场。",
        "",
    ]
    if not challenges:
        lines.append("当前无未决多 Agent 分歧项（unresolved_conflict_count = 0）。")
        return "\n".join(lines) + "\n"

    lines.append(f"共发现 **{len(challenges)}** 项未决视角分歧，请逐项以真实用户视角核验并给出独立裁决建议：")
    lines.append("")
    for idx, ch in enumerate(challenges[:max_items], 1):
        tkey = ch.get("target_key") or "unknown"
        reviewers = ", ".join(ch.get("reviewers") or [])
        lines.append(f"## {idx}. 争议目标：`{tkey}`")
        lines.append(f"- **参与评审方**：{reviewers or 'unknown'}")
        pos_claims = ch.get("positive_claims") or []
        neg_claims = ch.get("negative_claims") or []
        if pos_claims:
            lines.append("- **正向观点**：")
            for c in pos_claims[:3]:
                lines.append(f"  - {c}")
        if neg_claims:
            lines.append("- **摩擦/风险观点**：")
            for c in neg_claims[:3]:
                lines.append(f"  - {c}")
        if ch.get("challenge_prompt"):
            lines.append(f"- **质证问题**：{ch['challenge_prompt']}")
        lines.append(
            "- **复核产出要求**：在独立 `*-challenge-review.yaml` 中记录本目标的新证据（截图/帧/指标），"
            "说明在什么用户角色与旅程阶段下哪一方成立，或是否存在双赢折中方案。"
        )
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def _load_review_paths(paths: list[str], scan_dir: str) -> list[dict[str, Any]]:
    files: list[Path] = []
    seen: set[Path] = set()
    for raw in paths:
        p = Path(raw)
        if p.is_dir():
            for fp in sorted(p.glob("*-review.yaml")):
                rp = fp.resolve()
                if rp not in seen:
                    seen.add(rp)
                    files.append(fp)
        else:
            rp = p.resolve()
            if rp not in seen:
                seen.add(rp)
                files.append(p)
    if scan_dir:
        d = Path(scan_dir)
        if d.is_dir():
            for fp in sorted(d.glob("*-review.yaml")):
                rp = fp.resolve()
                if rp not in seen:
                    seen.add(rp)
                    files.append(fp)
    return [{"file": str(fp), "doc": load_doc(fp)} for fp in files]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="ux.py review", description="Validate, aggregate, diff, and export multi-agent *-review.yaml records.")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_val = sub.add_parser("validate", help="Validate one or more *-review.yaml files")
    p_val.add_argument("reviews", nargs="+", help="Path(s) to *-review.yaml")
    p_val.add_argument("--ontology", default="", help="Optional .pm/ux-scene-graph.yaml for cross-checking")
    p_val.add_argument("--prd", default="", help="Optional ProductPRD JSON/YAML for cross-checking")
    p_val.add_argument("--json", action="store_true")

    p_agg = sub.add_parser("aggregate", help="Aggregate multiple *-review.yaml files across agents")
    p_agg.add_argument("reviews", nargs="*", help="Path(s) or directory of *-review.yaml")
    p_agg.add_argument("--dir", default="", help="Directory to scan for *-review.yaml")
    p_agg.add_argument("--ontology", default="")
    p_agg.add_argument("--prd", default="")
    p_agg.add_argument("--out", default="", help="Optional output JSON path")
    p_agg.add_argument("--json", action="store_true")

    p_exp = sub.add_parser("brief-export", help="Export prioritized Optimization Brief for downstream agents")
    p_exp.add_argument("reviews", nargs="*", help="Path(s) or directory of *-review.yaml")
    p_exp.add_argument("--dir", default="")
    p_exp.add_argument("--ontology", default="")
    p_exp.add_argument("--prd", default="")
    p_exp.add_argument("--format", choices=("markdown", "json"), default="markdown")
    p_exp.add_argument("--out", default="")

    p_diff = sub.add_parser("diff", help="Compare two review files/directories across rounds (resolved/open/regressed/new)")
    p_diff.add_argument("old", help="Old round *-review.yaml file or directory")
    p_diff.add_argument("new", help="New round *-review.yaml file or directory")
    p_diff.add_argument("--out", default="", help="Optional output JSON path")
    p_diff.add_argument("--json", action="store_true")

    p_cs = sub.add_parser("changeset", help="Export V6 ProductProject ChangeSet proposal from PRD feedback & accepted findings")
    p_cs.add_argument("reviews", nargs="*", help="Path(s) or directory of *-review.yaml")
    p_cs.add_argument("--dir", default="")
    p_cs.add_argument("--ontology", default="")
    p_cs.add_argument("--prd", default="")
    p_cs.add_argument("--project-id", default="", help="Upstream ProductProject ID")
    p_cs.add_argument("--expected-rev", type=int, default=None, help="Optional upstream ProductProject expected_rev")
    p_cs.add_argument("--out", default="", help="Optional output JSON path")

    p_ch = sub.add_parser("challenge", help="Compile a neutral second-round Clean-Room challenge brief for unresolved conflicts")
    p_ch.add_argument("reviews", nargs="*", help="Path(s) or directory of *-review.yaml")
    p_ch.add_argument("--dir", default="")
    p_ch.add_argument("--ontology", default="")
    p_ch.add_argument("--prd", default="")
    p_ch.add_argument("--out", default="", help="Optional output Markdown/JSON path")
    p_ch.add_argument("--json", action="store_true")

    p_aud = sub.add_parser("audit", help="Post-dispatch quality audit gate for subagent *-review.yaml deliverables")
    p_aud.add_argument("reviews", nargs="*", help="Path(s) or directory of *-review.yaml")
    p_aud.add_argument("--dir", default="")
    p_aud.add_argument("--dimensions", default="", help="Comma-separated assigned dimension IDs to check coverage")
    p_aud.add_argument("--facets", default="", help="Comma-separated assigned facet IDs to check coverage")
    p_aud.add_argument("--min-score", type=int, default=70, help="Minimum passing quality score (default: 70)")
    p_aud.add_argument("--json", action="store_true")

    args = parser.parse_args(argv)
    ont = load_doc(Path(args.ontology)) if getattr(args, "ontology", "") else None
    prd = load_product_spec(Path(args.prd)) if getattr(args, "prd", "") else None

    if args.cmd == "validate":
        results = []
        has_err = False
        for raw in args.reviews:
            doc = load_doc(Path(raw))
            res = validate_review(doc, ontology=ont, prd=prd)
            results.append({"file": raw, **res})
            if res["errors"]:
                has_err = True
        if args.json:
            print(json.dumps(results if len(results) > 1 else results[0], ensure_ascii=False, indent=2))
        else:
            for r in results:
                print(f"[REVIEW] {r['file']}: {len(r['errors'])} errors, {len(r['warnings'])} warnings")
                for e in r["errors"]:
                    print(f"  ERROR: {e}")
                for w in r["warnings"]:
                    print(f"  WARN:  {w}")
        return 1 if has_err else 0

    if args.cmd == "audit":
        entries = _load_review_paths(args.reviews, args.dir)
        req_dims = [x.strip() for x in args.dimensions.split(",") if x.strip()]
        req_facets = [x.strip() for x in args.facets.split(",") if x.strip()]
        audits = [
            {
                "file": e["file"],
                **evaluate_review_quality(
                    e["doc"],
                    assigned_dimensions=req_dims or None,
                    assigned_facets=req_facets or None,
                    min_score=args.min_score,
                ),
            }
            for e in entries
        ]
        all_passed = all(a["passed"] for a in audits) if audits else True
        payload = {
            "schema": "ux-review-quality-audit/v6",
            "passed": all_passed,
            "min_score": args.min_score,
            "audits": audits,
        }
        if args.json:
            print(json.dumps(payload, ensure_ascii=False, indent=2))
        else:
            for a in audits:
                status = "PASS" if a["passed"] else "REWORK"
                print(
                    f"[REVIEW-AUDIT] {status} | {a['review_id']} ({a['role']}) "
                    f"| score={a['score']}/100 | grade={a['grade']} | issues={len(a['issues'])}"
                )
                for it in a["issues"]:
                    print(f"  [{it['severity']}] {it['code']}: {it['message']}")
                    print(f"       fix: {it['fix']}")
        return 0 if all_passed else 1

    if args.cmd == "diff":
        old_entries = _load_review_paths([args.old], "")
        new_entries = _load_review_paths([args.new], "")
        res = diff_reviews(old_entries, new_entries)
        text = json.dumps(res, ensure_ascii=False, indent=2)
        if args.out:
            Path(args.out).write_text(text + "\n", encoding="utf-8")
        if args.json:
            print(text)
        else:
            s = res["summary"]
            print(
                f"[REVIEW-DIFF] old={s['old_active']} new={s['new_active']} "
                f"resolved={s['resolved_count']} open={s['open_count']} "
                f"regressed={s['regressed_count']} added={s['new_count']} "
                f"closure_rate={s['closure_rate']}%"
            )
        return 0

    entries = _load_review_paths(args.reviews, args.dir)
    agg = aggregate_reviews(entries, ontology=ont, prd=prd)

    if args.cmd == "aggregate":
        text = json.dumps(agg, ensure_ascii=False, indent=2)
        if args.out:
            Path(args.out).write_text(text + "\n", encoding="utf-8")
        if args.json:
            try:
                print(text)
            except BrokenPipeError:
                return 0
        else:
            s = agg["summary"]
            suffix = f" -> {args.out}" if args.out else ""
            print(
                f"[REVIEW-AGG] reviews={s['reviews_count']} agents={len(s['unique_agents'])} "
                f"active_findings={s['active_findings_count']} dismissed={s.get('dismissed_count', 0)} "
                f"consensus={s['consensus_count']} conflicts={s['conflict_count']} "
                f"prd_feedback={s['prd_feedback_count']}{suffix}"
            )
            if not args.out:
                for idx, item in enumerate(agg["optimization_queue"][:5], 1):
                    ctag = " [CONSENSUS]" if item.get("consensus") else ""
                    print(f"  {idx}. [{item['severity']}|{item['layer']}|{item['dimension']}]{ctag} {item['title']}")
        return 0

    if args.cmd == "challenge":
        if args.json:
            text = json.dumps(
                {
                    "schema": "ux-conflict-challenge/v6",
                    "unresolved_conflict_count": agg["summary"]["unresolved_conflict_count"],
                    "challenges": agg.get("conflict_challenges") or [],
                },
                ensure_ascii=False,
                indent=2,
            ) + "\n"
        else:
            text = render_conflict_challenge_brief(agg)
        if args.out:
            Path(args.out).write_text(text, encoding="utf-8")
            print(f"Conflict challenge brief written to: {args.out}")
        else:
            print(text, end="")
        return 0

    if args.cmd == "changeset":
        pid = args.project_id or (str(prd.get("project_id") or prd.get("group") or "") if isinstance(prd, dict) else "")
        exp_rev = args.expected_rev if args.expected_rev is not None else (prd.get("rev") if isinstance(prd, dict) and prd.get("format") == "product-project/v6" else None)
        proposal = export_changeset_proposal(agg, project_id=pid, expected_rev=exp_rev)
        text = json.dumps(proposal, ensure_ascii=False, indent=2) + "\n"
        if args.out:
            Path(args.out).write_text(text, encoding="utf-8")
            print(f"ChangeSet proposal written to: {args.out} ({len(proposal['ops'])} ops)")
        else:
            print(text, end="")
        return 0

    output = (
        json.dumps(agg["optimization_queue"], ensure_ascii=False, indent=2) + "\n"
        if args.format == "json"
        else render_optimization_brief_markdown(agg)
    )
    if args.out:
        Path(args.out).write_text(output, encoding="utf-8")
        print(f"Optimization brief written to: {args.out}")
    else:
        print(output, end="")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
