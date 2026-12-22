"""Pydantic v2 Domain Models for Golden Slices & Implementation Design Kits.

Single Source of Truth for runtime validation and Draft 2020-12 JSON Schema export.
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

LensKind = Literal["layout", "visual", "motion", "flows", "copy", "polish"]
QualityStatus = Literal["clean", "dirty"]
KitMode = Literal["audit-transform", "greenfield"]

VALID_LENSES: frozenset[str] = frozenset({"layout", "visual", "motion", "flows", "copy", "polish"})


class BoundingBox(BaseModel):
    x: float = 0.0
    y: float = 0.0
    width: float = 1440.0
    height: float = 400.0


class LayoutSlot(BaseModel):
    id: str = Field(min_length=1)
    role: str = Field(min_length=1)
    proportion: str = "100%"


class LayoutSpec(BaseModel):
    max_width_px: int = Field(default=1240, ge=320)
    desktop_grid: str = Field(min_length=4)
    mobile_stack: str = Field(min_length=4)
    gap_px: str = "24px"
    section_padding_px: str = "56px 28px"
    slots: list[LayoutSlot] = Field(default_factory=list)


class TokenScale(BaseModel):
    polarity: str | None = "adaptive-from-expectation"
    heading_body_ratio: str = "2.4:1"
    type_scale_px: str = "H1 36px / Body 15px"
    spacing_step_px: str = "8 / 16 / 24 / 48px"
    radius_scale_px: str = "8 / 12px"
    hairline_border: str = "1px solid var(--line)"


class TransferRecipe(BaseModel):
    geometry: str = ""
    layout_spec: LayoutSpec | None = None
    token_scale: TokenScale | None = None
    tokens: dict[str, Any] = Field(default_factory=dict)
    motion: list[str] = Field(default_factory=list)
    primitive_ref: str | None = None
    controls: list[str] = Field(default_factory=list)


class SliceUsage(BaseModel):
    use_count: int = Field(default=0, ge=0)
    last_used_at: str | None = None


class GoldenSlice(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    title: str = Field(min_length=2)
    subject_id: str = Field(min_length=1)
    subject_name: str = ""
    band_id: str = Field(min_length=1)
    band_type: str = "StackSection"
    lens: LensKind
    surface_archetypes: list[str] = Field(min_length=1)
    quality_status: QualityStatus = "clean"
    solves_patterns: list[str] = Field(default_factory=list)
    why_golden: str = Field(min_length=6)
    tradeoff: str = ""
    do_not_copy: list[str] = Field(default_factory=list)
    bbox: BoundingBox = Field(default_factory=BoundingBox)
    crop_image: str | None = None
    transfer_recipe: TransferRecipe = Field(default_factory=TransferRecipe)
    created_at: str = ""
    usage: SliceUsage = Field(default_factory=SliceUsage)


class SlicesCatalog(BaseModel):
    schema_version: int = 2
    slices: list[GoldenSlice] = Field(default_factory=list)


class CoverageGap(BaseModel):
    archetype: str
    reason: str
    action: str


class SlotBinding(BaseModel):
    slice_id: str
    slot_id: str
    role: str
    bound_content: str


class DesignKit(BaseModel):
    schema_version: int = 2
    kit_id: str
    compiled_at: str
    mode: KitMode
    target: str
    source_verdict_id: str | None = None
    baseline_score: float | None = None
    target_score_bar: int = 85
    archetypes: list[str]
    expectation: dict[str, Any]
    diagnosis_summary: list[dict[str, Any]] = Field(default_factory=list)
    prescribed_slices: list[dict[str, Any]] = Field(default_factory=list)
    coverage_gaps: list[CoverageGap] = Field(default_factory=list)
    slot_bindings: list[SlotBinding] = Field(default_factory=list)
    guardrails: dict[str, list[dict[str, Any]]] = Field(default_factory=dict)
    calibrations: list[dict[str, Any]] = Field(default_factory=list)
    verification_gate: list[str] = Field(default_factory=list)
    estimated_tokens: int
    markdown: str
