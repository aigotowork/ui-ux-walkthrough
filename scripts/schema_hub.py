#!/usr/bin/env python3
"""Machine-readable Draft 2020-12 JSON Schema generator for ui-ux-walkthrough v5.

Provides zero-guesswork contracts for collaborating agents via:
  ux.py schema <review|ontology|knowledge|decision|all> [--json]
"""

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

from knowledge_registry import load_registry  # noqa: E402
from ui_ux_walkthrough.domain import (  # noqa: E402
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
)

SCHEMA_DRAFT = "https://json-schema.org/draft/2020-12/schema"
VALID_TARGETS = ("review", "ontology", "knowledge", "decision", "taste", "kit", "all")


def _registry_enums() -> dict[str, list[str]]:
    reg = load_registry()
    modes = sorted(reg.valid_mode_ids())
    dimensions = sorted(reg.valid_dimension_ids())
    tactics = sorted(reg.tactics.keys())
    page_roles_fn = getattr(reg, "valid_page_role_ids", None)
    page_roles = sorted(page_roles_fn()) if callable(page_roles_fn) else []
    facets_fn = getattr(reg, "valid_facet_ids", None)
    facets = sorted(facets_fn()) if callable(facets_fn) else []
    return {
        "modes": modes,
        "dimensions": dimensions,
        "tactics": tactics,
        "page_roles": page_roles,
        "facets": facets,
        "layers": sorted(VALID_LAYERS),
    }


def _build_decision_schema() -> dict[str, Any]:
    return {
        "$schema": SCHEMA_DRAFT,
        "$id": "ui-review-decision/v6",
        "title": "UX Atlas Human Adjudication Decision Payload",
        "type": "object",
        "required": ["action"],
        "properties": {
            "decision_id": {"type": "string"},
            "target_key": {"type": "string", "description": "Shared target key e.g. scene:home or prd_screen:site-home"},
            "finding_id": {"type": "string"},
            "review_id": {"type": "string"},
            "action": {"type": "string", "enum": list(VALID_DECISION_ACTIONS)},
            "severity_override": {"type": ["string", "null"], "enum": [*VALID_SEVERITIES, None]},
            "expected_rev": {"type": "integer", "minimum": 0, "description": "Optimistic concurrency token"},
            "rev": {"type": "integer", "minimum": 0},
            "note": {"type": "string"},
            "decided_at": {"type": "string"},
        },
    }


def _build_review_schema(enums: dict[str, list[str]]) -> dict[str, Any]:
    return {
        "$schema": SCHEMA_DRAFT,
        "$id": "ui-review-record/v6",
        "title": "UI/UX Walkthrough Multi-Agent Review Record (v5/v6)",
        "type": "object",
        "required": ["schema", "review_id", "author", "context"],
        "properties": {
            "version": {"type": "integer", "default": 6},
            "rev": {"type": "integer", "minimum": 0},
            "schema": {"type": "string", "enum": list(VALID_REVIEW_SCHEMAS)},
            "review_id": {"type": "string", "minLength": 1},
            "created_at": {"type": "string"},
            "author": {
                "type": "object",
                "required": ["agent_id", "role"],
                "properties": {
                    "agent_id": {"type": "string", "minLength": 1},
                    "role": {"type": "string", "minLength": 1},
                    "model": {"type": "string"},
                },
            },
            "context": {
                "type": "object",
                "required": ["surface_mode", "dimensions"],
                "properties": {
                    "surface_mode": {"type": "string", "enum": enums["modes"]},
                    "page_role": {"type": "string", "enum": enums["page_roles"]} if enums["page_roles"] else {"type": "string"},
                    "selection_mode": {"type": "string", "enum": list(VALID_SELECTION_MODES)},
                    "journey_stage": {"type": "string", "enum": list(VALID_JOURNEY_STAGES), "description": "Fallback journey stage if context.persona.journey_stage is omitted."},
                    "persona": {
                        "type": "object",
                        "required": ["persona_id"],
                        "properties": {
                            "persona_id": {"type": "string", "minLength": 1},
                            "journey_stage": {"type": "string", "enum": list(VALID_JOURNEY_STAGES), "description": "Primary journey stage for this persona (takes precedence over context.journey_stage)."},
                            "proficiency": {"type": "string", "enum": list(VALID_PROFICIENCY_LEVELS)},
                            "goal": {"type": "string"},
                        },
                    },
                    "dimensions": {"type": "array", "items": {"type": "string", "enum": enums["dimensions"]}, "minItems": 1},
                    "facets": {"type": "array", "items": {"type": "string", "enum": enums["facets"]}} if enums.get("facets") else {"type": "array", "items": {"type": "string"}},
                    "focus": {"type": "array", "items": {"type": "string"}},
                    "scenes": {"type": "array", "items": {"type": "string"}},
                    "prd_path": {"type": "string"},
                    "trace_ids": {"type": "array", "items": {"type": "string"}},
                },
            },
            "layer_verdicts": {
                "type": "object",
                "properties": {
                    layer: {
                        "type": "object",
                        "required": ["status"],
                        "properties": {
                            "status": {"type": "string", "enum": ["pass", "warn", "fail", "unassessed"]},
                            "summary": {"type": "string"},
                        },
                    }
                    for layer in enums["layers"]
                },
            },
            "annotations": {
                "type": "array",
                "items": {
                    "type": "object",
                    "required": ["id", "target", "dimension", "sentiment", "note"],
                    "properties": {
                        "id": {"type": "string", "minLength": 1},
                        "target": {
                            "type": "object",
                            "required": ["kind", "ref"],
                            "properties": {
                                "kind": {"type": "string", "enum": ["scene", "component", "ux_id", "frame", "prd_screen"]},
                                "ref": {"type": "string", "minLength": 1},
                                "bbox": {"type": "array", "items": {"type": "number", "minimum": 0, "maximum": 1}, "minItems": 4, "maxItems": 4},
                            },
                        },
                        "dimension": {"type": "string", "enum": enums["dimensions"]},
                        "sentiment": {"type": "string", "enum": ["positive", "friction", "question", "risk"]},
                        "tags": {"type": "array", "items": {"type": "string"}},
                        "note": {"type": "string", "minLength": 1},
                    },
                },
            },
            "findings": {
                "type": "array",
                "items": {
                    "type": "object",
                    "required": [
                        "id", "title", "severity", "layer", "dimension",
                        "root_cause_layer", "target", "evidence", "optimization", "reverse_check",
                    ],
                    "properties": {
                        "id": {"type": "string", "minLength": 1},
                        "title": {"type": "string", "minLength": 1},
                        "severity": {"type": "string", "enum": ["P0", "P1", "P2", "P3"]},
                        "layer": {"type": "string", "enum": enums["layers"]},
                        "dimension": {"type": "string", "enum": enums["dimensions"]},
                        "tactic_id": {"type": "string", "enum": enums["tactics"]},
                        "root_cause_layer": {"type": "string", "enum": ["Narrative", "DomainModel", "IA", "Interaction", "Style", "Safety"]},
                        "diagnosis": {
                            "type": "object",
                            "properties": {
                                "user_mindset": {"type": "string"},
                                "gap": {"type": "string"},
                                "root_cause": {"type": "string"},
                                "user_expectation": {"type": "string"},
                                "observed_behavior": {"type": "string"},
                                "impact": {"type": "string"},
                            },
                        },
                        "target": {
                            "type": "object",
                            "description": "Must bind at least one of scene_id, component_id, ux_id, or prd_screen_id.",
                            "properties": {
                                "scene_id": {"type": "string", "minLength": 1},
                                "component_id": {"type": "string", "minLength": 1},
                                "ux_id": {"type": "string", "minLength": 1},
                                "prd_screen_id": {"type": "string", "minLength": 1},
                            },
                            "anyOf": [
                                {"required": ["scene_id"]},
                                {"required": ["component_id"]},
                                {"required": ["ux_id"]},
                                {"required": ["prd_screen_id"]},
                            ],
                        },
                        "evidence": {
                            "type": "object",
                            "description": "Must include at least one non-empty frame_refs, screenshots, probe_refs, or metrics (trace_id alone is insufficient).",
                            "properties": {
                                "trace_id": {"type": "string"},
                                "frame_refs": {"type": "array", "items": {"type": "string"}, "minItems": 1},
                                "screenshots": {"type": "array", "items": {"type": "string"}, "minItems": 1},
                                "probe_refs": {"type": "array", "items": {"type": "string"}, "minItems": 1},
                                "metrics": {"type": "string", "minLength": 1},
                            },
                            "anyOf": [
                                {"required": ["frame_refs"]},
                                {"required": ["screenshots"]},
                                {"required": ["probe_refs"]},
                                {"required": ["metrics"]},
                            ],
                        },
                        "prd_alignment": {
                            "type": "object",
                            "required": ["status"],
                            "properties": {
                                "status": {"type": "string", "enum": ["matches", "violates_prd", "prd_gap", "prd_flaw", "not_applicable"]},
                                "prd_screen_id": {"type": "string"},
                                "note": {"type": "string"},
                            },
                        },
                        "optimization": {
                            "type": "object",
                            "required": ["target_state"],
                            "properties": {
                                "target_state": {"type": "string", "minLength": 1},
                                "fix_scope": {"type": "array", "items": {"type": "string"}},
                                "verification_criteria": {"type": "string"},
                            },
                        },
                        "reverse_check": {
                            "type": "object",
                            "required": ["verdict"],
                            "properties": {
                                "verdict": {"type": "string", "enum": ["keep", "downgrade", "reject"]},
                                "rationale": {"type": "string"},
                            },
                        },
                    },
                },
            },
            "maturity": {
                "type": "object",
                "description": "Commercial-grade maturity assessment distinguishing toy/demo prototypes from production-grade products.",
                "required": ["overall"],
                "properties": {
                    "overall": {"type": "string", "enum": list(VALID_MATURITY_LEVELS)},
                    "summary": {"type": "string"},
                    "toy_signals": {"type": "array", "items": {"type": "string"}},
                    "by_scene": {
                        "type": "object",
                        "additionalProperties": {"type": "string", "enum": list(VALID_MATURITY_LEVELS)},
                    },
                },
            },
            "elevations": {
                "type": "array",
                "description": "High-leverage product upgrade proposals (encapsulation, media assets, motion, micro-widgets, visual craft) beyond defect fixes.",
                "items": {
                    "type": "object",
                    "required": ["id", "title", "category", "dimension", "target", "current_mediocrity", "proposed_upgrade", "expected_gain"],
                    "properties": {
                        "id": {"type": "string", "minLength": 1},
                        "title": {"type": "string", "minLength": 1},
                        "category": {"type": "string", "enum": list(VALID_ELEVATION_CATEGORIES)},
                        "dimension": {"type": "string", "enum": enums["dimensions"]},
                        "impact": {"type": "string", "enum": list(VALID_IMPACT_LEVELS), "default": "high"},
                        "effort": {"type": "string", "enum": list(VALID_EFFORT_LEVELS), "default": "medium"},
                        "target": {
                            "type": "object",
                            "properties": {
                                "scene_id": {"type": "string", "minLength": 1},
                                "component_id": {"type": "string", "minLength": 1},
                                "ux_id": {"type": "string", "minLength": 1},
                                "prd_screen_id": {"type": "string", "minLength": 1},
                            },
                            "anyOf": [
                                {"required": ["scene_id"]},
                                {"required": ["component_id"]},
                                {"required": ["ux_id"]},
                                {"required": ["prd_screen_id"]},
                            ],
                        },
                        "current_mediocrity": {"type": "string", "minLength": 1},
                        "proposed_upgrade": {"type": "string", "minLength": 1},
                        "expected_gain": {"type": "string", "minLength": 1},
                        "reference_examples": {"type": "array", "items": {"type": "string"}},
                    },
                },
            },
            "prd_feedback": {
                "type": "array",
                "items": {
                    "type": "object",
                    "required": ["issue_type", "summary"],
                    "properties": {
                        "prd_screen_id": {"type": "string"},
                        "issue_type": {"type": "string", "enum": ["missing_scenario", "mental_mismatch", "unrealistic_flow", "conversion_gap", "good_design"]},
                        "summary": {"type": "string", "minLength": 1},
                        "suggested_prd_change": {"type": "string"},
                        "evidence_refs": {"type": "array", "items": {"type": "string"}},
                    },
                },
            },
            "decisions": {
                "type": "array",
                "description": "Human adjudication entries (typically stored in human-decisions-review.yaml with author.role='human').",
                "items": _build_decision_schema(),
            },
        },
    }


def _build_ontology_schema(enums: dict[str, list[str]]) -> dict[str, Any]:
    scene_props: dict[str, Any] = {
        "id": {"type": "string", "minLength": 1},
        "name": {"type": "string", "minLength": 1},
        "kind": {"type": "string", "enum": ["primary_scene", "modal_scene", "inline_disclosure", "edge_state"]},
        "surface_mode": {"type": "string", "enum": enums["modes"]},
        "prd_screen_id": {"type": "string"},
        "depth": {"type": "integer", "minimum": 0},
        "parent_id": {"type": ["string", "null"]},
        "status": {"type": "string", "enum": ["unvisited", "audited", "stale"]},
        "preview_image": {"type": "string"},
        "patterns": {"type": "array", "items": {"type": "string"}},
        "hosts_needs": {"type": "array", "items": {"type": "object"}},
        "components": {"type": "array", "items": {"type": "object"}},
    }
    if enums["page_roles"]:
        scene_props["page_role"] = {"type": "string", "enum": enums["page_roles"]}
    else:
        scene_props["page_role"] = {"type": "string"}
    return {
        "$schema": SCHEMA_DRAFT,
        "$id": "ui-scene-graph/v2",
        "title": "UI/UX Walkthrough Interaction Ontology (.pm/ux-scene-graph.yaml)",
        "type": "object",
        "required": ["version", "schema", "app_name", "scenes"],
        "properties": {
            "version": {"type": "integer", "minimum": 2},
            "schema": {"type": "string", "const": "ui-scene-graph/v2"},
            "app_name": {"type": "string", "minLength": 1},
            "app_url": {"type": "string"},
            "surface_mode": {"type": "string", "enum": enums["modes"]},
            "prd_path": {"type": "string"},
            "data_snapshot": {"type": "string"},
            "guide_flows": {"type": "array", "items": {"type": "object"}},
            "scenes": {"type": "array", "items": {"type": "object", "required": ["id", "name", "kind"], "properties": scene_props}},
            "transitions": {"type": "array", "items": {"type": "object"}},
        },
    }


def _build_knowledge_schema(enums: dict[str, list[str]]) -> dict[str, Any]:
    tactic_props: dict[str, Any] = {
        "id": {"type": "string", "minLength": 1},
        "title": {"type": "string", "minLength": 1},
        "layer": {"type": "string", "enum": enums["layers"]},
        "dimension": {"type": "string", "enum": enums["dimensions"]},
        "applies_to_modes": {"type": "array", "items": {"type": "string", "enum": enums["modes"]}, "minItems": 1},
        "applies_to_page_roles": {
            "type": "array",
            "items": {"type": "string", "enum": enums["page_roles"]} if enums["page_roles"] else {"type": "string"},
        },
        "focus_tags": {"type": "array", "items": {"type": "string"}},
        "requires_prd": {"type": "boolean"},
        "prompt_guidance": {"type": "string", "minLength": 1},
        "red_flags": {"type": "array", "items": {"type": "string"}, "minItems": 1},
        "evidence_expected": {"type": "string"},
    }
    return {
        "$schema": SCHEMA_DRAFT,
        "$id": "ux-knowledge/v5",
        "title": "UI/UX Walkthrough Experience Library Schema (knowledge/)",
        "type": "object",
        "properties": {
            "dimensions": {"type": "array", "items": {"type": "object", "required": ["id", "title", "primary_layer"]}},
            "modes": {"type": "array", "items": {"type": "object", "required": ["id", "title", "macro_gates"]}},
            "page_roles": {"type": "array", "items": {"type": "object", "required": ["id", "title", "typical_modes"]}},
            "tactics": {"type": "array", "items": {"type": "object", "required": ["id", "title", "layer", "dimension", "applies_to_modes", "prompt_guidance", "red_flags"], "properties": tactic_props}},
        },
    }


def build_schema(target: str) -> dict[str, Any]:
    if target not in VALID_TARGETS:
        raise ValueError(f"Unknown schema target '{target}'. Allowed: {', '.join(VALID_TARGETS)}")
    enums = _registry_enums()
    if target == "review":
        return _build_review_schema(enums)
    if target == "ontology":
        return _build_ontology_schema(enums)
    if target == "knowledge":
        return _build_knowledge_schema(enums)
    if target == "decision":
        return _build_decision_schema()
    if target == "taste":
        from ui_ux_walkthrough.taste import TasteEngine
        return TasteEngine.json_schemas()
    if target == "kit":
        from ui_ux_walkthrough.kit import KitCompiler
        return KitCompiler.json_schemas()
    from ui_ux_walkthrough.kit import KitCompiler
    from ui_ux_walkthrough.taste import TasteEngine
    return {
        "$schema": SCHEMA_DRAFT,
        "$id": "ui-ux-walkthrough/v7/all",
        "title": "UI/UX Walkthrough v7 Combined Schemas",
        "schemas": {
            "review": _build_review_schema(enums),
            "ontology": _build_ontology_schema(enums),
            "knowledge": _build_knowledge_schema(enums),
            "decision": _build_decision_schema(),
            "taste": TasteEngine.json_schemas(),
            "kit": KitCompiler.json_schemas(),
        },
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="ux.py schema", description="Emit Draft 2020-12 JSON Schema for ui-ux-walkthrough v5 contracts.")
    parser.add_argument("target", choices=VALID_TARGETS, help="Schema target")
    parser.add_argument("--json", action="store_true", help="Emit JSON (default output is always JSON)")
    args = parser.parse_args(argv)
    print(json.dumps(build_schema(args.target), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
