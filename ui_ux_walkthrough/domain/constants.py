"""Unified domain constants — Single Source of Truth for ui-ux-walkthrough v6."""

from __future__ import annotations

PLATFORM_VERSION = "6.3.0"

REVIEW_SCHEMA_V5 = "ui-review-record/v5"
REVIEW_SCHEMA_V6 = "ui-review-record/v6"
VALID_REVIEW_SCHEMAS = (REVIEW_SCHEMA_V5, REVIEW_SCHEMA_V6)

VALID_LAYERS = (
    "L1_mental_value",
    "L2_structure_flow",
    "L3_interaction_craft",
)

VALID_MODES = ("operate", "persuade", "experience", "read")

VALID_SEVERITIES = ("P0", "P1", "P2", "P3")
SEVERITY_RANK = {"P0": 0, "P1": 1, "P2": 2, "P3": 3}

VALID_VERDICT_STATUS = ("pass", "warn", "fail", "unassessed")
VALID_SENTIMENTS = ("positive", "friction", "question", "risk")
VALID_TARGET_KINDS = ("scene", "component", "ux_id", "frame", "prd_screen")
VALID_ROOT_CAUSE_LAYERS = ("Narrative", "DomainModel", "IA", "Interaction", "Style", "Safety")
VALID_PRD_ALIGNMENT = ("matches", "violates_prd", "prd_gap", "prd_flaw", "not_applicable")
VALID_PRD_ISSUE_TYPES = (
    "missing_scenario",
    "mental_mismatch",
    "unrealistic_flow",
    "conversion_gap",
    "good_design",
)
VALID_REVERSE_VERDICTS = ("keep", "downgrade", "reject")
VALID_SELECTION_MODES = ("user_directed", "agent_selected")
VALID_DECISION_ACTIONS = ("accept", "reject", "resolve_conflict", "note")

VALID_JOURNEY_STAGES = (
    "discover",
    "evaluate",
    "onboard",
    "core_loop",
    "edge_recovery",
    "manage",
)

VALID_PROFICIENCY_LEVELS = ("first_time", "occasional", "power_user")

VALID_MATURITY_LEVELS = ("toy", "functional", "commercial")
MATURITY_RANK = {"toy": 0, "functional": 1, "commercial": 2}

VALID_ELEVATION_CATEGORIES = (
    "encapsulation",
    "media_asset",
    "motion_microinteraction",
    "micro_widget",
    "visual_craft",
    "workflow_shortcut",
)
VALID_IMPACT_LEVELS = ("high", "medium", "low")
VALID_EFFORT_LEVELS = ("low", "medium", "high")
IMPACT_RANK = {"high": 0, "medium": 1, "low": 2}
EFFORT_RANK = {"low": 0, "medium": 1, "high": 2}
VALID_DISPATCH_MODES = ("single", "multi", "auto")

EVIDENCE_WEIGHTS = {
    "probe_refs": 40,
    "metrics": 25,
    "frame_refs": 20,
    "screenshots": 15,
}

EVIDENCE_TIER_THRESHOLDS = (
    (65, "hard"),
    (35, "verified"),
    (1, "observational"),
    (0, "unverified"),
)
