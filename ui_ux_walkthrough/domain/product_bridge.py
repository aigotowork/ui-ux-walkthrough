"""Dual-mode ProductProject / ProductPRD bridge for upstream product-design-system V6."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import yaml


def _read_json(path: Path) -> dict[str, Any]:
    data = json.loads(path.read_text(encoding="utf-8"))
    return data if isinstance(data, dict) else {}


def _read_doc(path: Path) -> dict[str, Any]:
    text = path.read_text(encoding="utf-8")
    if path.suffix.lower() == ".json":
        data = json.loads(text)
    else:
        data = yaml.safe_load(text)
    return data if isinstance(data, dict) else {}


def is_v6_product_dir(path: Path) -> bool:
    """Detect a product-design-system V6 Git-native directory aggregate."""
    return path.is_dir() and ((path / "meta.json").is_file() or (path / "graph.json").is_file())


def load_product_spec(path: Path) -> dict[str, Any]:
    """Load either a V6 ProductProject directory aggregate or a legacy flat prd.json/prd.yaml.

    Returns a normalized dict preserving legacy `screens`/`journeys`/`group`/`summary` fields
    while attaching V6 metadata (`format`, `rev`, `project_id`, `features`, `entities`, `source_path`).
    """
    resolved = path.resolve()
    if is_v6_product_dir(resolved):
        meta = _read_json(resolved / "meta.json") if (resolved / "meta.json").is_file() else {}
        graph = _read_json(resolved / "graph.json") if (resolved / "graph.json").is_file() else {}
        stream = _read_json(resolved / "stream.json") if (resolved / "stream.json").is_file() else {}
        brief_path = resolved / "brief.md"
        brief_md = brief_path.read_text(encoding="utf-8").strip() if brief_path.is_file() else ""

        nodes = graph.get("nodes") or (graph.get("flow") or {}).get("nodes") or []
        edges = graph.get("edges") or (graph.get("flow") or {}).get("edges") or []
        arch = graph.get("architecture") if isinstance(graph.get("architecture"), dict) else {}
        fspace = graph.get("feature_space") if isinstance(graph.get("feature_space"), dict) else {}

        edges_by_from: dict[str, list[str]] = {}
        for e in edges:
            if isinstance(e, dict) and e.get("from_screen") and e.get("to_screen"):
                edges_by_from.setdefault(str(e["from_screen"]), []).append(str(e["to_screen"]))

        screens: list[dict[str, Any]] = []
        screens_dir = resolved / "screens"
        for node in nodes:
            if not isinstance(node, dict):
                continue
            sid = str(node.get("screen_id") or node.get("id") or "").strip()
            if not sid:
                continue
            spec_md = str(node.get("spec_md") or "")
            if not spec_md and screens_dir.is_dir():
                md_file = screens_dir / f"{sid}.md"
                if md_file.is_file():
                    spec_md = md_file.read_text(encoding="utf-8").strip()
            states = node.get("states") or ["default"]
            if not isinstance(states, list) or not states:
                states = ["default"]
            screens.append({
                "screen_id": sid,
                "title": str(node.get("title") or sid),
                "route": str(node.get("route") or ""),
                "role": str(node.get("role") or "companion"),
                "ux_scene_id": node.get("ux_scene_id") or sid,
                "states": [str(s) for s in states],
                "key_blocks": list(node.get("key_blocks") or node.get("implements_features") or []),
                "implements_features": list(node.get("implements_features") or []),
                "touches_entities": list(node.get("touches_entities") or []),
                "transitions_to": list(node.get("transitions_to") or edges_by_from.get(sid, [])),
                "summary": str(node.get("summary") or (spec_md.splitlines()[0].lstrip("# ") if spec_md else "")),
                "spec_md": spec_md,
            })

        journeys_raw = arch.get("journeys") or []
        journeys: list[str] = []
        for j in journeys_raw:
            if isinstance(j, str):
                journeys.append(j)
            elif isinstance(j, dict):
                journeys.append(str(j.get("title") or j.get("name") or j.get("journey_id") or ""))

        concept = meta.get("concept") if isinstance(meta.get("concept"), dict) else {}
        summary = str(
            meta.get("tagline")
            or concept.get("value_proposition")
            or (brief_md.splitlines()[0].lstrip("# ") if brief_md else "")
        )
        return {
            "format": "product-project/v6",
            "source_path": str(resolved),
            "project_id": str(meta.get("project_id") or meta.get("id") or resolved.name),
            "rev": int(meta.get("rev") or 0),
            "group": str(meta.get("visual_group") or meta.get("project_id") or resolved.name),
            "version": str(meta.get("version") or "6.0"),
            "title": str(meta.get("title") or resolved.name),
            "summary": summary,
            "brief_md": brief_md,
            "personas": list(concept.get("personas") or []),
            "journeys": [j for j in journeys if j],
            "entities": list(arch.get("entities") or []),
            "features": list(fspace.get("features") or []),
            "screens": screens,
            "feedbacks": list(stream.get("feedbacks") or []),
            "decisions": list((stream.get("collab") or {}).get("decisions") or []),
        }

    doc = _read_doc(resolved)
    doc.setdefault("format", "prd/legacy")
    doc.setdefault("source_path", str(resolved))
    doc.setdefault("rev", int(doc.get("rev") or 0))
    return doc


def discover_product_spec(project_dir: Path, ontology: dict[str, Any] | None = None) -> tuple[Path | None, dict[str, Any] | None]:
    """Auto-discover V6 ProductProject directory or legacy prd.json/prd.yaml for a project."""
    candidates: list[Path] = []
    if isinstance(ontology, dict):
        for key in ("product_project_path", "prd_path"):
            raw = ontology.get(key)
            if isinstance(raw, str) and raw.strip():
                p = Path(raw.strip())
                candidates.append(p if p.is_absolute() else (project_dir / p))

    # Check V6 directory aggregates under output/_products/* or .pm/product/
    candidates.append(project_dir / ".pm" / "product")
    v6_root = project_dir / "output" / "_products"
    if v6_root.is_dir():
        for child in sorted(v6_root.iterdir()):
            if is_v6_product_dir(child):
                candidates.append(child)

    candidates.extend([project_dir / ".pm" / "prd.json", project_dir / ".pm" / "prd.yaml"])

    for cand in candidates:
        if is_v6_product_dir(cand) or cand.is_file():
            try:
                return cand, load_product_spec(cand)
            except Exception:
                continue
    return None, None


def _slug(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", str(text or "").lower()).strip("-")
    return s[:36] or "item"


def export_changeset_proposal(
    aggregate: dict[str, Any],
    *,
    project_id: str = "",
    expected_rev: int | None = None,
    include_unadjudicated_p0_p1: bool = True,
) -> dict[str, Any]:
    """Convert aggregated PRD feedback and actionable findings into an upstream V6 ChangeSet proposal.

    Matches the `product-design-system` V6 `genimages product propose --file <ops.json>` contract.
    """
    ops: list[dict[str, Any]] = []
    rationale_lines: list[str] = []

    for idx, pf in enumerate(aggregate.get("prd_feedback") or [], 1):
        if not isinstance(pf, dict):
            continue
        psid = str(pf.get("prd_screen_id") or "")
        issue_type = str(pf.get("issue_type") or "mental_mismatch")
        summary = str(pf.get("summary") or "").strip()
        suggested = str(pf.get("suggested_prd_change") or "").strip()
        if not summary:
            continue
        fb_id = f"ux-prd-{idx:02d}-{_slug(psid or issue_type)}"
        title_snippet = summary[:77].rstrip() + "..." if len(summary) > 80 else summary
        ops.append({
            "op": "upsert_feedback",
            "data": {
                "feedback_id": fb_id,
                "source": "ux_walkthrough",
                "severity": "p1" if issue_type in ("missing_scenario", "unrealistic_flow", "conversion_gap") else "p2",
                "status": "new",
                "target_ref": f"screen:{psid}" if psid else "concept",
                "title": f"[{issue_type}] {title_snippet}",
                "body_md": f"{summary}\n\nSuggested PRD change: {suggested}" if suggested else summary,
                "evidence_refs": list(pf.get("evidence_refs") or []),
            },
        })
        rationale_lines.append(f"- PRD `{psid or 'global'}` ({issue_type}): {summary}")

    for idx, item in enumerate(aggregate.get("optimization_queue") or [], 1):
        if not isinstance(item, dict):
            continue
        hdec = item.get("human_decision") or {}
        accepted = hdec.get("action") == "accept"
        high_sev = item.get("severity") in ("P0", "P1")
        if not accepted and not (include_unadjudicated_p0_p1 and high_sev):
            continue
        tgt = item.get("target") or {}
        psid = str(tgt.get("prd_screen_id") or (item.get("prd_alignment") or {}).get("prd_screen_id") or "")
        sid = str(tgt.get("scene_id") or "")
        target_ref = f"screen:{psid}" if psid else (f"scene:{sid}" if sid else "concept")
        fid = str(item.get("finding_id") or f"F-{idx:02d}")
        sev = str(item.get("severity") or "P2").lower()
        ev = item.get("evidence") or {}
        ev_refs = list(ev.get("frame_refs") or []) + list(ev.get("screenshots") or []) + list(ev.get("probe_refs") or [])
        body_parts = []
        if (item.get("diagnosis") or {}).get("root_cause"):
            body_parts.append(f"Root cause: {item['diagnosis']['root_cause']}")
        if (item.get("optimization") or {}).get("target_state"):
            body_parts.append(f"Target state: {item['optimization']['target_state']}")
        if hdec.get("note"):
            body_parts.append(f"Human decision: {hdec['note']}")
        ops.append({
            "op": "upsert_feedback",
            "data": {
                "feedback_id": f"ux-finding-{_slug(fid)}",
                "source": "ux_walkthrough",
                "severity": sev,
                "status": "planned" if accepted else "new",
                "target_ref": target_ref,
                "title": f"[{item.get('severity', 'P2')}] {item.get('title', '')}",
                "body_md": "\n\n".join(body_parts) or str(item.get("title") or ""),
                "evidence_refs": ev_refs,
            },
        })
        rationale_lines.append(f"- Finding `{fid}` [{item.get('severity')}]: {item.get('title')}")

    proposal: dict[str, Any] = {
        "schema": "product-changeset/v6",
        "source": "ui-ux-walkthrough/v6",
        "project_id": project_id or "default",
        "title": f"UX Walkthrough Feedback & Optimization Proposal ({len(ops)} ops)",
        "rationale_md": "\n".join(rationale_lines) or "Generated from UI/UX Walkthrough multi-agent review.",
        "ops": ops,
    }
    if expected_rev is not None:
        proposal["expected_rev"] = expected_rev
    return proposal
