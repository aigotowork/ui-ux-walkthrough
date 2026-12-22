"""Unified Bridge between Experience Library (6 dimensions / 4 modes) and Taste System (D1-D8 / 10 archetypes).

Eliminates the split-brain divide so `ux context`, `ux review`, `ux taste`, and `ux kit`
operate on a single coherent domain mapping.
"""

from __future__ import annotations

from typing import Final

# Canonical mapping: Experience Library surface_mode -> primary Taste archetypes
MODE_TO_ARCHETYPES: Final[dict[str, tuple[str, ...]]] = {
    "persuade": ("product-launch-site", "profile-portfolio"),
    "operate": ("operational-workbench", "analytics-dashboard", "ai-copilot-workspace"),
    "experience": ("creation-studio", "catalog-gallery"),
    "read": ("docs-editorial",),
}

# Canonical mapping: Experience Library page_role -> exact Taste archetype
PAGE_ROLE_TO_ARCHETYPE: Final[dict[str, str]] = {
    "landing_hero": "product-launch-site",
    "pricing_trust": "product-launch-site",
    "data_table": "operational-workbench",
    "multi_step_form": "form-onboarding",
    "agent_chat_workspace": "ai-copilot-workspace",
    "canvas_editor": "creation-studio",
    "docs_article": "docs-editorial",
    "settings_console": "operational-workbench",
}

# Bidirectional bridge: 6 Experience Library dimensions <-> D1..D8 Taste dimensions
DIMENSION_TO_TASTE_DIMS: Final[dict[str, tuple[str, ...]]] = {
    "commercial_conversion": ("D1", "D2", "D8"),
    "aesthetic_metaphor": ("D2", "D5", "D6"),
    "information_architecture": ("D3", "D5"),
    "interaction_experience": ("D4", "D8"),
    "product_completeness": ("D7", "D8"),
    "safety_trust": ("D7", "D3"),
}

TASTE_DIM_TO_EXPERIENCE_DIM: Final[dict[str, str]] = {
    "D1": "commercial_conversion",
    "D2": "aesthetic_metaphor",
    "D3": "information_architecture",
    "D4": "interaction_experience",
    "D5": "information_architecture",
    "D6": "aesthetic_metaphor",
    "D7": "product_completeness",
    "D8": "interaction_experience",
}

# Default expectation preset per surface_mode
MODE_TO_DEFAULT_EXPECTATION: Final[dict[str, str]] = {
    "persuade": "editorial-light-craft",
    "operate": "calm-high-density-pro",
    "experience": "expressive-playful-studio",
    "read": "editorial-light-craft",
}


def resolve_archetypes_for_surface(surface_mode: str, page_role: str = "") -> list[str]:
    """Infer Taste archetypes from v6 surface_mode and optional page_role."""
    if page_role and page_role in PAGE_ROLE_TO_ARCHETYPE:
        primary = PAGE_ROLE_TO_ARCHETYPE[page_role]
        return [primary]
    mapped = MODE_TO_ARCHETYPES.get(surface_mode)
    if mapped:
        return [mapped[0]]
    return ["operational-workbench"]


def default_expectation_for_surface(surface_mode: str) -> str:
    return MODE_TO_DEFAULT_EXPECTATION.get(surface_mode, "editorial-light-craft")
