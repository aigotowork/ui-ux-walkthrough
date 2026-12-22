#!/usr/bin/env python3
"""Experience Library registry, linter, flywheel proposer & scenario-aware tactic resolver (v5).

Loads canonical review knowledge from knowledge/:
  - knowledge/dimensions.yaml  (5 orthogonal review dimensions)
  - knowledge/modes.yaml       (4 surface_mode packs + 8 canonical page_roles)
  - knowledge/tactics.yaml     (scenario-scoped review tactics & focus rubrics)

Supports User-Directed focus, Page-Role targeting, Agent-Selected mode matching,
schema linting (`lint`), and review-driven tactic proposal (`propose`).
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
SKILL_ROOT = SCRIPT_DIR.parent
KNOWLEDGE_DIR = SKILL_ROOT / "knowledge"
for _p in (str(SKILL_ROOT), str(SCRIPT_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from _yaml_util import load_doc  # noqa: E402
from ui_ux_walkthrough.domain import VALID_LAYERS, VALID_MODES, compute_tactic_metrics  # noqa: E402


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9_]+", "_", text.strip().lower()).strip("_")
    return re.sub(r"_+", "_", slug) or "proposed_tactic"


class KnowledgeRegistry:
    """Immutable in-memory index over knowledge/{dimensions,modes,tactics}.yaml."""

    def __init__(self, knowledge_dir: Path | None = None) -> None:
        self.knowledge_dir = (knowledge_dir or KNOWLEDGE_DIR).resolve()
        dim_doc = load_doc(self.knowledge_dir / "dimensions.yaml")
        mode_doc = load_doc(self.knowledge_dir / "modes.yaml")
        tactic_doc = load_doc(self.knowledge_dir / "tactics.yaml")
        facets_path = self.knowledge_dir / "facets.yaml"
        facet_doc = load_doc(facets_path) if facets_path.is_file() else {}

        self.dimensions_list: list[dict[str, Any]] = list(dim_doc.get("dimensions") or [])
        self.modes_list: list[dict[str, Any]] = list(mode_doc.get("modes") or [])
        self.page_roles_list: list[dict[str, Any]] = list(mode_doc.get("page_roles") or [])
        self.tactics_list: list[dict[str, Any]] = list(tactic_doc.get("tactics") or [])
        self.facets_list: list[dict[str, Any]] = list(facet_doc.get("facets") or [])

        self.dimensions: dict[str, dict[str, Any]] = {
            d["id"]: d for d in self.dimensions_list if isinstance(d, dict) and "id" in d
        }
        self.modes: dict[str, dict[str, Any]] = {
            m["id"]: m for m in self.modes_list if isinstance(m, dict) and "id" in m
        }
        self.page_roles: dict[str, dict[str, Any]] = {
            pr["id"]: pr for pr in self.page_roles_list if isinstance(pr, dict) and "id" in pr
        }
        self.tactics: dict[str, dict[str, Any]] = {
            t["id"]: t for t in self.tactics_list if isinstance(t, dict) and "id" in t
        }
        self.facets: dict[str, dict[str, Any]] = {
            fc["id"]: fc for fc in self.facets_list if isinstance(fc, dict) and "id" in fc
        }

    def valid_mode_ids(self) -> set[str]:
        return set(self.modes.keys()) or set(VALID_MODES)

    def valid_dimension_ids(self) -> set[str]:
        return set(self.dimensions.keys())

    def valid_page_role_ids(self) -> set[str]:
        return set(self.page_roles.keys())

    def valid_facet_ids(self) -> set[str]:
        return set(self.facets.keys())

    def resolve(
        self,
        surface_mode: str = "operate",
        *,
        facets: list[str] | None = None,
        dimensions: list[str] | None = None,
        focus: list[str] | None = None,
        page_role: str = "",
        has_prd: bool = False,
        tactic_metrics: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Resolve matched mode pack, facets, page_role, weighted dimensions, macro gates, and tactics.

        Selection priority:
          - If user passes explicit `facets`, `dimensions`, or `focus`, selection_mode='user_directed'.
          - Otherwise, selection_mode='agent_selected' using mode defaults.
          - When `page_role` is specified, tactics matching `applies_to_page_roles` are prioritized
            (most specific role-scoped tactics first).
        """
        mode_id = surface_mode if surface_mode in self.modes else "operate"
        mode = self.modes[mode_id]
        req_facets = [fc.strip() for fc in (facets or []) if fc and fc.strip()]
        req_dims = [d.strip() for d in (dimensions or []) if d and d.strip()]
        req_focus = [f.strip().lower() for f in (focus or []) if f and f.strip()]
        req_page_role = (page_role or "").strip()

        unknown_facets = [fc for fc in req_facets if fc not in self.facets]
        if unknown_facets:
            raise ValueError(
                f"Unknown facet(s): {', '.join(unknown_facets)}. Allowed: {', '.join(sorted(self.facets))}"
            )
        # Expand requested facets into their constituent dimensions
        facet_tactic_ids: list[str] = []
        for fid in req_facets:
            fobj = self.facets[fid]
            for fd in fobj.get("dimensions") or []:
                if fd in self.dimensions and fd not in req_dims:
                    req_dims.append(fd)
            for ft in fobj.get("tactic_ids") or []:
                if ft not in facet_tactic_ids:
                    facet_tactic_ids.append(ft)

        unknown_dims = [d for d in req_dims if d not in self.dimensions]
        if unknown_dims:
            raise ValueError(
                f"Unknown dimension(s): {', '.join(unknown_dims)}. Allowed: {', '.join(sorted(self.dimensions))}"
            )
        if req_page_role and req_page_role not in self.page_roles:
            raise ValueError(
                f"Unknown page_role: '{req_page_role}'. Allowed: {', '.join(sorted(self.page_roles))}"
            )
        page_role_meta = self.page_roles.get(req_page_role) if req_page_role else None

        selection_mode = "user_directed" if (req_facets or req_dims or req_focus) else "agent_selected"

        # Build weighted dimensions list
        mode_weights = {
            item["id"]: float(item.get("weight", 0.5))
            for item in (mode.get("default_dimensions") or [])
            if isinstance(item, dict) and item.get("id") in self.dimensions
        }
        if req_dims:
            selected_dim_ids = list(dict.fromkeys(req_dims))
            for did in selected_dim_ids:
                mode_weights[did] = 1.0
        else:
            selected_dim_ids = [
                item["id"]
                for item in (mode.get("default_dimensions") or [])
                if item.get("id") in self.dimensions
            ]
            if not selected_dim_ids:
                selected_dim_ids = list(self.dimensions.keys())

        # Select tactics
        selected_tactic_ids: list[str] = []
        seen: set[str] = set()

        def _add_tactic(tid: str) -> None:
            if tid in seen or tid not in self.tactics:
                return
            t = self.tactics[tid]
            if t.get("requires_prd") and not has_prd:
                return
            seen.add(tid)
            selected_tactic_ids.append(tid)

        # 0. Explicit facet tactics
        for tid in facet_tactic_ids:
            _add_tactic(tid)

        # 1. Focus tag matches (highest priority when user-directed)
        if req_focus:
            focus_matches = []
            for t in self.tactics_list:
                ftags = {str(x).lower() for x in (t.get("focus_tags") or [])}
                if ftags.intersection(req_focus) or str(t["id"]).lower() in req_focus:
                    role_hit = 0 if (req_page_role and req_page_role in (t.get("applies_to_page_roles") or [])) else 1
                    focus_matches.append((role_hit, t))
            focus_matches.sort(key=lambda pair: pair[0])
            for _, t in focus_matches:
                _add_tactic(t["id"])
                if t.get("dimension") and t["dimension"] not in selected_dim_ids:
                    selected_dim_ids.append(t["dimension"])

        # 2. Page-role matches (prioritized by specificity and mode compatibility)
        if req_page_role:
            role_matches: list[tuple[int, int, dict[str, Any]]] = []
            for t in self.tactics_list:
                roles = t.get("applies_to_page_roles") or []
                if req_page_role not in roles:
                    continue
                if req_dims and t.get("dimension") not in req_dims and not t.get("requires_prd"):
                    continue
                applies_modes = t.get("applies_to_modes") or []
                mode_rank = 0 if (not applies_modes or mode_id in applies_modes) else 1
                role_matches.append((mode_rank, len(roles), t))
            role_matches.sort(key=lambda item: (item[0], item[1]))
            for _, _, t in role_matches:
                _add_tactic(t["id"])
                if t.get("dimension") and t["dimension"] not in selected_dim_ids:
                    selected_dim_ids.append(t["dimension"])

        # 3. Explicit dimension matches applicable to mode (or universal)
        if req_dims:
            for t in self.tactics_list:
                if t.get("dimension") in req_dims:
                    applies = t.get("applies_to_modes") or []
                    if not applies or mode_id in applies or req_focus:
                        _add_tactic(t["id"])

        # 4. Mode default tactics (filtered by req_dims if explicitly specified without focus)
        for tid in mode.get("default_tactics") or []:
            t = self.tactics.get(tid)
            if not t:
                continue
            if req_dims and t.get("dimension") not in req_dims and not t.get("requires_prd"):
                continue
            _add_tactic(tid)

        # 5. Always include PRD tactics when PRD is supplied
        if has_prd:
            for t in self.tactics_list:
                if t.get("requires_prd"):
                    _add_tactic(t["id"])

        resolved_dims = [
            {
                **self.dimensions[did],
                "weight": mode_weights.get(did, 0.7),
            }
            for did in selected_dim_ids
            if did in self.dimensions
        ]
        resolved_dims.sort(key=lambda d: (-float(d.get("weight", 0)), d["id"]))

        metrics_by_id: dict[str, dict[str, Any]] = {}
        if isinstance(tactic_metrics, dict):
            for row in tactic_metrics.get("tactics") or []:
                if isinstance(row, dict) and row.get("tactic_id"):
                    metrics_by_id[str(row["tactic_id"])] = row

        resolved_tactics: list[dict[str, Any]] = []
        demoted_ids: list[str] = []
        for tid in selected_tactic_ids:
            if tid not in self.tactics:
                continue
            t_copy = dict(self.tactics[tid])
            m = metrics_by_id.get(tid)
            if m:
                health = str(m.get("health") or "uncalibrated")
                t_copy["calibration_status"] = health
                t_copy["acceptance_rate"] = m.get("acceptance_rate")
                t_copy["false_positive_rate"] = m.get("false_positive_rate")
                if health == "noisy":
                    demoted_ids.append(tid)
                    t_copy["calibration_note"] = (
                        f"历史误报率偏高 ({m.get('false_positive_rate')}%)，已自动降权；"
                        "仅在强实测证据支持时上报。"
                    )
            resolved_tactics.append(t_copy)

        if demoted_ids:
            # Stable partition: keep healthy/uncalibrated tactics ahead of noisy ones
            resolved_tactics.sort(key=lambda t: 1 if t.get("calibration_status") == "noisy" else 0)

        # Determine active facets (explicitly requested, or facets covering active dimensions)
        if req_facets:
            active_facets = [self.facets[fid] for fid in req_facets if fid in self.facets]
        else:
            active_dim_set = {d["id"] for d in resolved_dims}
            active_facets = [
                fc for fc in self.facets_list
                if any(d in active_dim_set for d in (fc.get("dimensions") or []))
            ]

        return {
            "surface_mode": mode_id,
            "mode": mode,
            "page_role": req_page_role,
            "page_role_meta": page_role_meta,
            "selection_mode": selection_mode,
            "focus": req_focus,
            "has_prd": has_prd,
            "demoted_tactics": demoted_ids,
            "facets": active_facets,
            "macro_gates": list(mode.get("macro_gates") or []),
            "explore_instruction": str(mode.get("explore_instruction") or ""),
            "dimensions": resolved_dims,
            "tactics": resolved_tactics,
        }

    def plan_dispatch(
        self,
        surface_mode: str = "operate",
        *,
        facets: list[str] | None = None,
        dimensions: list[str] | None = None,
        focus: list[str] | None = None,
        page_role: str = "",
        has_prd: bool = False,
        dispatch_mode: str = "auto",
        tactic_metrics: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Build a unified review dispatch plan supporting single-agent or multi-agent execution."""
        if dispatch_mode not in ("single", "multi", "auto"):
            raise ValueError(f"Invalid dispatch_mode {dispatch_mode!r}. Allowed: single, multi, auto.")
        base = self.resolve(
            surface_mode,
            facets=facets,
            dimensions=dimensions,
            focus=focus,
            page_role=page_role,
            has_prd=has_prd,
            tactic_metrics=tactic_metrics,
        )
        active_facets = base["facets"]
        # Auto chooses multi when >=2 facets are active and user requested multi-facet or default full review
        eff_mode = dispatch_mode
        if eff_mode == "auto":
            eff_mode = "multi" if len(active_facets) >= 2 else "single"

        assignments: list[dict[str, Any]] = []
        if eff_mode == "single" or not active_facets:
            assignments.append({
                "slot": 1,
                "role": "comprehensive_ux_reviewer",
                "facets": [fc["id"] for fc in active_facets],
                "dimensions": [d["id"] for d in base["dimensions"]],
                "tactic_ids": [t["id"] for t in base["tactics"]],
                "focus_summary": "单 Agent 多审查面综合评审（覆盖场景完整度、商业/信息/交互与视觉微工艺）",
                "output_review_pattern": "<run>-comprehensive_ux_reviewer-review.yaml",
            })
        else:
            for idx, fc in enumerate(active_facets, 1):
                sub = self.resolve(
                    surface_mode,
                    facets=[fc["id"]],
                    focus=focus,
                    page_role=page_role,
                    has_prd=has_prd,
                    tactic_metrics=tactic_metrics,
                )
                role_name = str(fc.get("default_role") or f"{fc['id']}_reviewer")
                assignments.append({
                    "slot": idx,
                    "role": role_name,
                    "facets": [fc["id"]],
                    "facet_title": fc.get("title", fc["id"]),
                    "pillar": fc.get("pillar", "skeleton"),
                    "dimensions": [d["id"] for d in sub["dimensions"]],
                    "tactic_ids": [t["id"] for t in sub["tactics"]],
                    "core_principles": list(fc.get("core_principles") or []),
                    "recommended_elevation_categories": list(fc.get("recommended_elevation_categories") or []),
                    "output_review_pattern": f"<run>-{role_name}-review.yaml",
                })

        return {
            "schema": "ux-dispatch-plan/v6",
            "surface_mode": base["surface_mode"],
            "page_role": base["page_role"] or None,
            "dispatch_mode": eff_mode,
            "selection_mode": base["selection_mode"],
            "shared_evidence_rule": "All agents share immutable SceneGraph/frames/probe evidence and write atomic *-review.yaml files.",
            "assignments": assignments,
        }

    def lint_knowledge(self) -> dict[str, Any]:
        """Validate schema hygiene across dimensions, modes, page_roles, and tactics."""
        errors: list[str] = []
        warnings: list[str] = []

        # 1. Dimensions
        seen_dims: set[str] = set()
        for idx, d in enumerate(self.dimensions_list, 1):
            label = f"dimensions[{idx}]"
            if not isinstance(d, dict):
                errors.append(f"{label}: must be a mapping.")
                continue
            did = str(d.get("id") or "").strip()
            if not did:
                errors.append(f"{label}: missing 'id'.")
                continue
            if did in seen_dims:
                errors.append(f"{label}: duplicate dimension id '{did}'.")
            seen_dims.add(did)
            if not str(d.get("title") or "").strip():
                errors.append(f"dimension '{did}': missing 'title'.")
            if d.get("primary_layer") not in VALID_LAYERS:
                errors.append(f"dimension '{did}': invalid primary_layer '{d.get('primary_layer')}'.")
            if not str(d.get("summary") or "").strip():
                errors.append(f"dimension '{did}': missing 'summary'.")

        # 2. Modes
        seen_modes: set[str] = set()
        for idx, m in enumerate(self.modes_list, 1):
            label = f"modes[{idx}]"
            if not isinstance(m, dict):
                errors.append(f"{label}: must be a mapping.")
                continue
            mid = str(m.get("id") or "").strip()
            if not mid:
                errors.append(f"{label}: missing 'id'.")
                continue
            if mid in seen_modes:
                errors.append(f"{label}: duplicate mode id '{mid}'.")
            seen_modes.add(mid)
            if not str(m.get("title") or "").strip():
                errors.append(f"mode '{mid}': missing 'title'.")
            if not str(m.get("explore_instruction") or "").strip():
                errors.append(f"mode '{mid}': missing 'explore_instruction'.")
            if not (isinstance(m.get("macro_gates"), list) and m["macro_gates"]):
                errors.append(f"mode '{mid}': macro_gates must be a non-empty list.")
            for dd in m.get("default_dimensions") or []:
                ddid = dd.get("id") if isinstance(dd, dict) else None
                if ddid not in seen_dims:
                    errors.append(f"mode '{mid}': default_dimensions references unknown dimension '{ddid}'.")
            for dt in m.get("default_tactics") or []:
                if dt not in self.tactics:
                    errors.append(f"mode '{mid}': default_tactics references unknown tactic '{dt}'.")

        # 3. Page Roles
        seen_roles: set[str] = set()
        for idx, pr in enumerate(self.page_roles_list, 1):
            label = f"page_roles[{idx}]"
            if not isinstance(pr, dict):
                errors.append(f"{label}: must be a mapping.")
                continue
            prid = str(pr.get("id") or "").strip()
            if not prid:
                errors.append(f"{label}: missing 'id'.")
                continue
            if prid in seen_roles:
                errors.append(f"{label}: duplicate page_role id '{prid}'.")
            seen_roles.add(prid)
            if not str(pr.get("title") or "").strip():
                errors.append(f"page_role '{prid}': missing 'title'.")
            tmodes = pr.get("typical_modes")
            if not isinstance(tmodes, list) or not tmodes:
                errors.append(f"page_role '{prid}': typical_modes must be a non-empty list.")
            else:
                for tm in tmodes:
                    if tm not in seen_modes:
                        errors.append(f"page_role '{prid}': typical_modes contains unknown mode '{tm}'.")
            fqs = pr.get("focus_questions")
            if not isinstance(fqs, list) or not fqs or any(not str(q).strip() for q in fqs):
                errors.append(f"page_role '{prid}': focus_questions must be a non-empty list of strings.")

        # 4. Tactics
        seen_tactics: set[str] = set()
        covered_roles: set[str] = set()
        for idx, t in enumerate(self.tactics_list, 1):
            label = f"tactics[{idx}]"
            if not isinstance(t, dict):
                errors.append(f"{label}: must be a mapping.")
                continue
            tid = str(t.get("id") or "").strip()
            if not tid:
                errors.append(f"{label}: missing 'id'.")
                continue
            if tid in seen_tactics:
                errors.append(f"{label}: duplicate tactic id '{tid}'.")
            seen_tactics.add(tid)
            if not str(t.get("title") or "").strip():
                errors.append(f"tactic '{tid}': missing 'title'.")
            if t.get("layer") not in VALID_LAYERS:
                errors.append(f"tactic '{tid}': invalid layer '{t.get('layer')}'. Allowed: {', '.join(VALID_LAYERS)}.")
            if t.get("dimension") not in seen_dims:
                errors.append(f"tactic '{tid}': unknown dimension '{t.get('dimension')}'.")

            amodes = t.get("applies_to_modes")
            if not isinstance(amodes, list) or not amodes:
                errors.append(f"tactic '{tid}': applies_to_modes must be a non-empty list.")
            else:
                for am in amodes:
                    if am not in seen_modes:
                        errors.append(f"tactic '{tid}': applies_to_modes contains unknown mode '{am}'.")

            aroles = t.get("applies_to_page_roles")
            if seen_roles:
                if not isinstance(aroles, list) or not aroles:
                    errors.append(f"tactic '{tid}': applies_to_page_roles must be a non-empty list.")
                else:
                    for ar in aroles:
                        if ar not in seen_roles:
                            errors.append(f"tactic '{tid}': applies_to_page_roles contains unknown page_role '{ar}'.")
                        else:
                            covered_roles.add(ar)

            if not str(t.get("prompt_guidance") or "").strip():
                errors.append(f"tactic '{tid}': missing non-empty 'prompt_guidance'.")
            rflags = t.get("red_flags")
            if not isinstance(rflags, list) or not rflags or any(not str(rf).strip() for rf in rflags):
                errors.append(f"tactic '{tid}': red_flags must be a non-empty list of strings.")
            elif len(rflags) < 2:
                warnings.append(f"tactic '{tid}': recommended to have at least 2 red_flags (has {len(rflags)}).")
            if not str(t.get("evidence_expected") or "").strip():
                warnings.append(f"tactic '{tid}': missing 'evidence_expected'.")

        # 5. Facets
        seen_facets: set[str] = set()
        for idx, fc in enumerate(self.facets_list, 1):
            label = f"facets[{idx}]"
            if not isinstance(fc, dict):
                errors.append(f"{label}: must be a mapping.")
                continue
            fcid = str(fc.get("id") or "").strip()
            if not fcid:
                errors.append(f"{label}: missing 'id'.")
                continue
            if fcid in seen_facets:
                errors.append(f"{label}: duplicate facet id '{fcid}'.")
            seen_facets.add(fcid)
            if not str(fc.get("title") or "").strip():
                errors.append(f"facet '{fcid}': missing 'title'.")
            fdims = fc.get("dimensions") or []
            if not isinstance(fdims, list) or not fdims:
                errors.append(f"facet '{fcid}': dimensions must be a non-empty list.")
            else:
                for fd in fdims:
                    if fd not in seen_dims:
                        errors.append(f"facet '{fcid}': references unknown dimension '{fd}'.")
            for ft in fc.get("tactic_ids") or []:
                if ft not in seen_tactics:
                    errors.append(f"facet '{fcid}': references unknown tactic '{ft}'.")

        for prid in sorted(seen_roles - covered_roles):
            warnings.append(f"page_role '{prid}': no tactics declare applies_to_page_roles containing '{prid}'.")

        return {
            "errors": errors,
            "warnings": warnings,
            "counts": {
                "dimensions": len(self.dimensions_list),
                "modes": len(self.modes_list),
                "page_roles": len(self.page_roles_list),
                "facets": len(self.facets_list),
                "tactics": len(self.tactics_list),
            },
        }

    def to_payload(self) -> dict[str, Any]:
        return {
            "layers": list(VALID_LAYERS),
            "dimensions": self.dimensions_list,
            "modes": self.modes_list,
            "page_roles": self.page_roles_list,
            "facets": self.facets_list,
            "tactics": self.tactics_list,
        }


def propose_tactics(
    review_entries: list[dict[str, Any]],
    *,
    min_count: int = 2,
) -> list[dict[str, Any]]:
    """Mine recurring friction tags and consensus findings across reviews/agents into tactic drafts."""
    reg = load_registry()
    tag_buckets: dict[str, dict[str, Any]] = {}
    finding_buckets: dict[tuple[str, str, str], dict[str, Any]] = {}

    for idx, entry in enumerate(review_entries or []):
        doc = entry.get("doc") if isinstance(entry, dict) and isinstance(entry.get("doc"), dict) else entry
        if not isinstance(doc, dict):
            continue
        review_id = str(doc.get("review_id") or f"review-{idx + 1}")
        author = doc.get("author") if isinstance(doc.get("author"), dict) else {}
        agent_id = str(author.get("agent_id") or author.get("role") or review_id)
        ctx = doc.get("context") if isinstance(doc.get("context"), dict) else {}
        smode = str(ctx.get("surface_mode") or "operate")
        if smode not in reg.valid_mode_ids():
            smode = "operate"
        ctx_page_role = str(ctx.get("page_role") or "").strip()

        # 1. Mine recurring friction/risk tags from annotations
        for ann in doc.get("annotations") or []:
            if not isinstance(ann, dict):
                continue
            if ann.get("sentiment") not in ("friction", "risk"):
                continue
            dim = str(ann.get("dimension") or "interaction_experience")
            if dim not in reg.dimensions:
                dim = "interaction_experience"
            note = str(ann.get("note") or "").strip()
            for raw_tag in ann.get("tags") or []:
                tag = str(raw_tag).strip().lower()
                if not tag:
                    continue
                bucket = tag_buckets.setdefault(
                    tag,
                    {
                        "tag": tag,
                        "reviews": set(),
                        "agents": set(),
                        "dimensions": Counter(),
                        "modes": Counter(),
                        "page_roles": Counter(),
                        "notes": [],
                        "occurrences": 0,
                    },
                )
                bucket["occurrences"] += 1
                bucket["reviews"].add(review_id)
                bucket["agents"].add(agent_id)
                bucket["dimensions"][dim] += 1
                bucket["modes"][smode] += 1
                if ctx_page_role and ctx_page_role in reg.page_roles:
                    bucket["page_roles"][ctx_page_role] += 1
                if note and note not in bucket["notes"]:
                    bucket["notes"].append(note)

        # 2. Mine recurring / consensus findings across reviews/agents
        for f in doc.get("findings") or []:
            if not isinstance(f, dict):
                continue
            rev_check = f.get("reverse_check") if isinstance(f.get("reverse_check"), dict) else {}
            if rev_check.get("verdict") == "reject":
                continue
            dim = str(f.get("dimension") or "interaction_experience")
            if dim not in reg.dimensions:
                dim = "interaction_experience"
            layer = str(f.get("layer") or reg.dimensions[dim].get("primary_layer") or "L2_structure_flow")
            if layer not in VALID_LAYERS:
                layer = "L2_structure_flow"
            title = str(f.get("title") or "").strip()
            tactic_id = str(f.get("tactic_id") or "").strip()
            norm_key = _slugify(title) if title else _slugify(tactic_id)
            if not norm_key:
                continue
            key = (dim, layer, norm_key)
            bucket = finding_buckets.setdefault(
                key,
                {
                    "dimension": dim,
                    "layer": layer,
                    "norm_key": norm_key,
                    "titles": [],
                    "tactic_ids": Counter(),
                    "reviews": set(),
                    "agents": set(),
                    "modes": Counter(),
                    "page_roles": Counter(),
                    "gaps": [],
                    "targets": [],
                    "occurrences": 0,
                },
            )
            bucket["occurrences"] += 1
            bucket["reviews"].add(review_id)
            bucket["agents"].add(agent_id)
            bucket["modes"][smode] += 1
            if ctx_page_role and ctx_page_role in reg.page_roles:
                bucket["page_roles"][ctx_page_role] += 1
            if title and title not in bucket["titles"]:
                bucket["titles"].append(title)
            if tactic_id:
                bucket["tactic_ids"][tactic_id] += 1
            diag = f.get("diagnosis") if isinstance(f.get("diagnosis"), dict) else {}
            gap = str(diag.get("gap") or diag.get("root_cause") or "").strip()
            if gap and gap not in bucket["gaps"]:
                bucket["gaps"].append(gap)
            opt = f.get("optimization") if isinstance(f.get("optimization"), dict) else {}
            tstate = str(opt.get("target_state") or "").strip()
            if tstate and tstate not in bucket["targets"]:
                bucket["targets"].append(tstate)

    proposals: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for b in finding_buckets.values():
        distinct_reviews = len(b["reviews"])
        distinct_agents = len(b["agents"])
        if max(distinct_reviews, distinct_agents, b["occurrences"]) < min_count:
            continue
        if distinct_reviews < min_count and distinct_agents < min_count:
            continue
        base_id = f"proposed_{b['norm_key'][:48]}"
        if base_id in seen_ids:
            continue
        seen_ids.add(base_id)
        dim = b["dimension"]
        modes = [m for m, _ in b["modes"].most_common()] or ["operate"]
        page_roles = [pr for pr, _ in b["page_roles"].most_common()]
        title = b["titles"][0] if b["titles"] else b["norm_key"].replace("_", " ")
        red_flags = list(b["gaps"][:3])
        while len(red_flags) < 2:
            red_flags.append(f"反复出现共识摩擦：{title}" if len(red_flags) == 0 else "缺少针对该高频问题的可验证优化闭环。")
        guidance = (
            f"针对跨评审反复出现的「{title}」进行专项核验："
            + (f"目标态应达到：{b['targets'][0]}。" if b["targets"] else "检查根因是否消除并保留实景证据。")
        )
        proposals.append(
            {
                "id": base_id,
                "title": title,
                "layer": b["layer"],
                "dimension": dim,
                "applies_to_modes": modes,
                "applies_to_page_roles": page_roles,
                "focus_tags": [b["norm_key"][:32], "flywheel-proposed"],
                "requires_prd": False,
                "prompt_guidance": guidance,
                "red_flags": red_flags,
                "evidence_expected": "复现状态帧截图 + 跨评审共识复核记录",
                "source_type": "recurring_finding",
                "occurrences": b["occurrences"],
                "review_ids": sorted(b["reviews"]),
                "agents": sorted(b["agents"]),
            }
        )

    for tag, b in tag_buckets.items():
        distinct_reviews = len(b["reviews"])
        distinct_agents = len(b["agents"])
        if distinct_reviews < min_count and distinct_agents < min_count:
            continue
        base_id = f"proposed_tag_{_slugify(tag)[:44]}"
        if base_id in seen_ids:
            continue
        seen_ids.add(base_id)
        dim = b["dimensions"].most_common(1)[0][0] if b["dimensions"] else "interaction_experience"
        layer = str(reg.dimensions[dim].get("primary_layer") or "L2_structure_flow")
        modes = [m for m, _ in b["modes"].most_common()] or ["operate"]
        page_roles = [pr for pr, _ in b["page_roles"].most_common()]
        red_flags = list(b["notes"][:3])
        while len(red_flags) < 2:
            red_flags.append(
                f"高频摩擦标签 `{tag}` 在多轮/多 Agent 评审中持续出现。"
                if len(red_flags) == 0
                else f"未在交互或信息层级层面根除 `{tag}` 对应的问题。"
            )
        proposals.append(
            {
                "id": base_id,
                "title": f"高频摩擦治理：{tag}",
                "layer": layer,
                "dimension": dim,
                "applies_to_modes": modes,
                "applies_to_page_roles": page_roles,
                "focus_tags": [tag, "flywheel-proposed"],
                "requires_prd": False,
                "prompt_guidance": f"针对跨评审高频出现的 `{tag}` 摩擦信号进行专项走查与根因定位，确认关键路径不再触发同类问题。",
                "red_flags": red_flags,
                "evidence_expected": f"触发 `{tag}` 场景的实景帧截图与修复前后对照",
                "source_type": "friction_tag",
                "occurrences": b["occurrences"],
                "review_ids": sorted(b["reviews"]),
                "agents": sorted(b["agents"]),
            }
        )

    proposals.sort(key=lambda item: (-int(item.get("occurrences", 0)), item["id"]))
    return proposals


_DEFAULT_REGISTRY: KnowledgeRegistry | None = None


def load_registry(knowledge_dir: Path | None = None) -> KnowledgeRegistry:
    global _DEFAULT_REGISTRY
    if knowledge_dir is not None:
        return KnowledgeRegistry(knowledge_dir)
    if _DEFAULT_REGISTRY is None:
        _DEFAULT_REGISTRY = KnowledgeRegistry()
    return _DEFAULT_REGISTRY


def load_tactic_metrics_from_dir(reg: KnowledgeRegistry, target_dir: Path) -> tuple[int, dict[str, Any]]:
    """Scan *-review.yaml files under target_dir and compute tactic calibration metrics."""
    if not target_dir.is_dir():
        return 0, compute_tactic_metrics([], [], reg.tactics)
    review_files = sorted(
        list(target_dir.rglob("*-review.yaml")) + list(target_dir.rglob("*-review.yml"))
    )
    all_findings: list[dict[str, Any]] = []
    all_decisions: list[dict[str, Any]] = []
    for rf in review_files:
        try:
            doc = load_doc(rf)
        except Exception:
            continue
        if not isinstance(doc, dict):
            continue
        rid = str(doc.get("review_id") or rf.stem)
        for f in doc.get("findings") or []:
            if isinstance(f, dict):
                all_findings.append({**f, "review_id": rid})
        for d in doc.get("decisions") or []:
            if isinstance(d, dict):
                all_decisions.append(d)
    return len(review_files), compute_tactic_metrics(all_findings, all_decisions, reg.tactics)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="ux.py knowledge", description="Inspect, lint, resolve, and evolve ui-ux-walkthrough v5 experience library.")
    sub = parser.add_subparsers(dest="cmd")

    p_list = sub.add_parser("list", help="List registered modes, page_roles, dimensions, and tactics")
    p_list.add_argument("--json", action="store_true")

    p_res = sub.add_parser("resolve", help="Resolve matched macro gates, facets, dimensions, and tactics for a scenario")
    p_res.add_argument("--mode", default="operate", help="surface_mode: operate|persuade|experience|read")
    p_res.add_argument("--facets", default="", help="Comma-separated review facet IDs (e.g. scenario_completeness,craft_media_motion)")
    p_res.add_argument("--page-role", default="", help="Optional canonical page_role (e.g. pricing_trust, data_table)")
    p_res.add_argument("--dimensions", default="", help="Comma-separated dimension IDs")
    p_res.add_argument("--focus", default="", help="Comma-separated focus tags (e.g. info-efficiency,conversion,anti-toy)")
    p_res.add_argument("--has-prd", action="store_true", help="Include PRD alignment & critique tactics")
    p_res.add_argument("--reviews-dir", default="", help="Optional directory of *-review.yaml for flywheel auto-demotion")
    p_res.add_argument("--json", action="store_true")

    p_plan = sub.add_parser("plan", help="Generate a single-agent or multi-agent review dispatch plan across facets")
    p_plan.add_argument("--mode", default="operate", help="surface_mode: operate|persuade|experience|read")
    p_plan.add_argument("--facets", default="", help="Comma-separated review facet IDs")
    p_plan.add_argument("--page-role", default="", help="Optional canonical page_role")
    p_plan.add_argument("--dimensions", default="", help="Comma-separated dimension IDs")
    p_plan.add_argument("--focus", default="", help="Comma-separated focus tags")
    p_plan.add_argument("--dispatch", choices=("single", "multi", "auto"), default="auto", help="Execution topology: single|multi|auto")
    p_plan.add_argument("--has-prd", action="store_true")
    p_plan.add_argument("--reviews-dir", default="")
    p_plan.add_argument("--json", action="store_true")

    p_lint = sub.add_parser("lint", help="Validate knowledge/{dimensions,modes,tactics}.yaml schema hygiene")
    p_lint.add_argument("--json", action="store_true")

    p_prop = sub.add_parser("propose", help="Mine *-review.yaml files for recurring friction and propose new tactics")
    p_prop.add_argument("--dir", required=True, help="Directory containing *-review.yaml files")
    p_prop.add_argument("--min-count", type=int, default=2, help="Minimum review/agent recurrence threshold (default: 2)")
    p_prop.add_argument("--json", action="store_true")

    p_stats = sub.add_parser("stats", help="Compute tactic signal-to-noise calibration from reviews and human decisions")
    p_stats.add_argument("--dir", required=True, help="Directory containing *-review.yaml files")
    p_stats.add_argument("--json", action="store_true")

    args = parser.parse_args(argv)
    reg = load_registry()

    if args.cmd == "lint":
        res = reg.lint_knowledge()
        if args.json:
            print(json.dumps(res, ensure_ascii=False, indent=2))
        else:
            c = res["counts"]
            print(
                f"Knowledge Lint: dimensions={c['dimensions']} modes={c['modes']} "
                f"page_roles={c['page_roles']} tactics={c['tactics']}"
            )
            if res["errors"]:
                print(f"Errors ({len(res['errors'])}):")
                for err in res["errors"]:
                    print(f"  [ERR] {err}")
            if res["warnings"]:
                print(f"Warnings ({len(res['warnings'])}):")
                for warn in res["warnings"]:
                    print(f"  [WARN] {warn}")
            if not res["errors"] and not res["warnings"]:
                print("OK: all knowledge files are valid.")
        return 1 if res["errors"] else 0

    if args.cmd == "propose":
        target_dir = Path(args.dir)
        if not target_dir.is_dir():
            print(f"Directory not found: {target_dir}", file=sys.stderr)
            return 2
        review_files = sorted(
            list(target_dir.rglob("*-review.yaml")) + list(target_dir.rglob("*-review.yml"))
        )
        entries: list[dict[str, Any]] = []
        for rf in review_files:
            try:
                doc = load_doc(rf)
            except Exception as exc:
                print(f"[WARN] Skipping unreadable {rf}: {exc}", file=sys.stderr)
                continue
            if isinstance(doc, dict):
                entries.append({"file": str(rf), "doc": doc})
        proposals = propose_tactics(entries, min_count=max(1, args.min_count))
        out = {
            "dir": str(target_dir),
            "reviews_scanned": len(entries),
            "proposals": proposals,
        }
        if args.json:
            print(json.dumps(out, ensure_ascii=False, indent=2))
        else:
            print(f"Scanned {len(entries)} review(s) in {target_dir} -> {len(proposals)} proposed tactic(s)")
            for p in proposals:
                print(
                    f"  - [{p['source_type']} x{p['occurrences']}] {p['id']} "
                    f"({p['layer']} | {p['dimension']}): {p['title']}"
                )
        return 0

    if args.cmd == "stats":
        target_dir = Path(args.dir)
        if not target_dir.is_dir():
            print(f"Directory not found: {target_dir}", file=sys.stderr)
            return 2
        review_files = sorted(
            list(target_dir.rglob("*-review.yaml")) + list(target_dir.rglob("*-review.yml"))
        )
        all_findings: list[dict[str, Any]] = []
        all_decisions: list[dict[str, Any]] = []
        for rf in review_files:
            try:
                doc = load_doc(rf)
            except Exception:
                continue
            if not isinstance(doc, dict):
                continue
            rid = str(doc.get("review_id") or rf.stem)
            for f in doc.get("findings") or []:
                if isinstance(f, dict):
                    all_findings.append({**f, "review_id": rid})
            for d in doc.get("decisions") or []:
                if isinstance(d, dict):
                    all_decisions.append(d)
        metrics = compute_tactic_metrics(all_findings, all_decisions, reg.tactics)
        out = {"dir": str(target_dir), "reviews_scanned": len(review_files), **metrics}
        if args.json:
            print(json.dumps(out, ensure_ascii=False, indent=2))
        else:
            s = metrics["summary"]
            print(
                f"[KNOWLEDGE-STATS] reviews={len(review_files)} tracked={s['tracked_tactics']} "
                f"healthy={s['healthy_count']} noisy={s['noisy_count']} uncalibrated={s['uncalibrated_count']}"
            )
            for row in metrics["tactics"]:
                acc = f"{row['acceptance_rate']}%" if row["acceptance_rate"] is not None else "n/a"
                fp = f"{row['false_positive_rate']}%" if row["false_positive_rate"] is not None else "n/a"
                print(
                    f"  - [{row['health']}] {row['tactic_id']}: findings={row['total_findings']} "
                    f"accept={acc} fp={fp} avg_ev={row['avg_evidence_score']}"
                )
        return 0

    if args.cmd == "plan":
        fcs = [x.strip() for x in args.facets.split(",") if x.strip()]
        dims = [x.strip() for x in args.dimensions.split(",") if x.strip()]
        focus = [x.strip() for x in args.focus.split(",") if x.strip()]
        t_metrics = None
        if args.reviews_dir:
            _, t_metrics = load_tactic_metrics_from_dir(reg, Path(args.reviews_dir))
        plan = reg.plan_dispatch(
            args.mode,
            facets=fcs,
            dimensions=dims,
            focus=focus,
            page_role=args.page_role,
            has_prd=args.has_prd,
            dispatch_mode=args.dispatch,
            tactic_metrics=t_metrics,
        )
        if args.json:
            print(json.dumps(plan, ensure_ascii=False, indent=2))
        else:
            print(
                f"[DISPATCH-PLAN] mode={plan['surface_mode']} | dispatch={plan['dispatch_mode']} "
                f"| agents={len(plan['assignments'])}"
            )
            for a in plan["assignments"]:
                print(
                    f"  #{a['slot']} role={a['role']} | facets={','.join(a['facets'])} "
                    f"| tactics={len(a['tactic_ids'])} -> {a['output_review_pattern']}"
                )
        return 0

    if args.cmd == "resolve":
        fcs = [x.strip() for x in args.facets.split(",") if x.strip()]
        dims = [x.strip() for x in args.dimensions.split(",") if x.strip()]
        focus = [x.strip() for x in args.focus.split(",") if x.strip()]
        t_metrics = None
        if args.reviews_dir:
            _, t_metrics = load_tactic_metrics_from_dir(reg, Path(args.reviews_dir))
        resolved = reg.resolve(
            args.mode,
            facets=fcs,
            dimensions=dims,
            focus=focus,
            page_role=args.page_role,
            has_prd=args.has_prd,
            tactic_metrics=t_metrics,
        )
        if args.json:
            print(json.dumps(resolved, ensure_ascii=False, indent=2))
        else:
            role_str = f" | PageRole: {resolved['page_role']}" if resolved["page_role"] else ""
            print(
                f"Mode: {resolved['surface_mode']} ({resolved['mode']['title']}){role_str} "
                f"| Selection: {resolved['selection_mode']}"
            )
            if resolved["page_role_meta"]:
                print(f"Page Role Focus ({resolved['page_role_meta']['title']}):")
                for q in resolved["page_role_meta"].get("focus_questions") or []:
                    print(f"  - {q}")
            print("Dimensions:", ", ".join(f"{d['id']}({d['weight']})" for d in resolved["dimensions"]))
            if resolved.get("demoted_tactics"):
                print("Flywheel Auto-Demoted:", ", ".join(resolved["demoted_tactics"]))
            print("Macro Gates:")
            for g in resolved["macro_gates"]:
                print(f"  - {g}")
            print("Tactics:")
            for t in resolved["tactics"]:
                cal = f" [{t['calibration_status']}]" if t.get("calibration_status") else ""
                print(f"  - [{t['layer']} | {t['dimension']}]{cal} {t['id']}: {t['title']}")
        return 0

    payload = reg.to_payload()
    if getattr(args, "json", False):
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        print(f"Modes ({len(reg.modes_list)}): " + ", ".join(m["id"] for m in reg.modes_list))
        print(f"Page Roles ({len(reg.page_roles_list)}): " + ", ".join(pr["id"] for pr in reg.page_roles_list))
        print(f"Facets ({len(reg.facets_list)}): " + ", ".join(fc["id"] for fc in reg.facets_list))
        print(f"Dimensions ({len(reg.dimensions_list)}): " + ", ".join(d["id"] for d in reg.dimensions_list))
        print(f"Tactics ({len(reg.tactics_list)}): " + ", ".join(t["id"] for t in reg.tactics_list))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
