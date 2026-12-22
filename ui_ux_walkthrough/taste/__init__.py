"""Product Taste & Judgment subsystem (Pydantic v2 + filelock + metabolism)."""

from .engine import TasteEngine
from .models import (
    DIMENSIONS,
    AntiPatternEntry,
    Archetype,
    DimensionScore,
    ExpectationPreset,
    LedgerProposal,
    TasteCalibration,
    UpgradePatternEntry,
    VerdictReport,
    score_to_band,
)

__all__ = [
    "DIMENSIONS",
    "AntiPatternEntry",
    "Archetype",
    "DimensionScore",
    "ExpectationPreset",
    "LedgerProposal",
    "TasteCalibration",
    "TasteEngine",
    "UpgradePatternEntry",
    "VerdictReport",
    "score_to_band",
]
