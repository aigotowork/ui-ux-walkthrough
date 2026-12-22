"""Golden Slice Registry & Implementation Design Kit Compiler subsystem."""

from .compiler import KitCompiler
from .models import (
    VALID_LENSES,
    CoverageGap,
    DesignKit,
    GoldenSlice,
    LayoutSpec,
    SlicesCatalog,
    SlotBinding,
    TokenScale,
    TransferRecipe,
)

__all__ = [
    "VALID_LENSES",
    "CoverageGap",
    "DesignKit",
    "GoldenSlice",
    "KitCompiler",
    "LayoutSpec",
    "SlicesCatalog",
    "SlotBinding",
    "TokenScale",
    "TransferRecipe",
]
