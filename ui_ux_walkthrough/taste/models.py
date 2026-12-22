"""Pydantic v2 Domain Models for the Product Taste & Judgment System.

Single Source of Truth: drives runtime validation, static typing, AND
automatic Draft 2020-12 JSON Schema generation (zero hand-written dead schemas).
"""

from __future__ import annotations

import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

DimensionId = Literal["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"]
DIMENSIONS: tuple[DimensionId, ...] = ("D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8")

ScoreBand = Literal["broken", "mediocre", "crafted"]
VerdictMode = Literal["audit", "teardown", "design"]
VerdictStatus = Literal["BLOCKED", "NEEDS_UPGRADE", "CRAFTED_PASS", "BENCHMARK_ANALYZED"]
LedgerKind = Literal["anti-pattern", "upgrade-pattern"]
ImpactLevel = Literal["high", "medium", "low"]
LedgerStatus = Literal["proposed", "approved", "canonical", "deprecated", "rejected"]
CalibrationDirection = Literal["overestimate", "underestimate", "misclassified"]
MetabolismOutcome = Literal["hit", "accepted", "dismissed"]

ID_RE = re.compile(r"^(AP|UP)-[A-Z0-9-]+$")
CLAUSE_ID_RE = re.compile(r"^[A-Z0-9-]+$")
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def score_to_band(score: int) -> ScoreBand:
    if score < 60:
        return "broken"
    if score < 80:
        return "mediocre"
    return "crafted"


class DimensionDef(BaseModel):
    id: DimensionId
    layer: str = Field(min_length=1)
    name: str = Field(min_length=1)
    en_name: str = Field(min_length=1)


class BenchmarkAnchor(BaseModel):
    name: str = Field(min_length=1)
    why: str = Field(min_length=1)


class Archetype(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    name: str = Field(min_length=1)
    surface_family: str = Field(min_length=1)
    summary: str = Field(min_length=1)
    primary_user_job: str = Field(min_length=1)
    weights: dict[DimensionId, int]
    density_target: str = Field(min_length=1)
    signature_opportunities: list[str] = Field(default_factory=list)
    blind_spots: list[str] = Field(default_factory=list)
    anti_pattern_ids: list[str] = Field(default_factory=list)
    upgrade_pattern_ids: list[str] = Field(default_factory=list)
    benchmark_anchors: list[BenchmarkAnchor] = Field(min_length=1)

    @model_validator(mode="after")
    def _check_weights_sum(self) -> Archetype:
        missing = [d for d in DIMENSIONS if d not in self.weights]
        if missing:
            raise ValueError(f"archetype '{self.id}' missing weights: {missing}")
        total = sum(self.weights[d] for d in DIMENSIONS)
        if total != 100:
            raise ValueError(f"archetype '{self.id}' weights sum to {total}, expected 100")
        return self


class ArchetypesCatalog(BaseModel):
    schema_version: int = 1
    dimensions: list[DimensionDef]
    archetypes: list[Archetype]

    @model_validator(mode="after")
    def _check_dimensions_order(self) -> ArchetypesCatalog:
        ids = tuple(d.id for d in self.dimensions)
        if ids != DIMENSIONS:
            raise ValueError(f"dimensions must match {DIMENSIONS}, got {ids}")
        return self


class ExpectationClause(BaseModel):
    id: str = Field(pattern=r"^[A-Z0-9-]+$")
    text: str = Field(min_length=2)


class ExpectationPreset(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    name: str = Field(min_length=1)
    aesthetic_direction: str = Field(min_length=2)
    emotional_tone: list[str] = Field(default_factory=list)
    polarity: str = "light"
    motion_level: str = "crafted-micro"
    density_preference: str = "balanced"
    must_have_signals: list[ExpectationClause] = Field(min_length=2)
    hard_taboos: list[ExpectationClause] = Field(min_length=1)
    quality_bar: int = Field(default=85, ge=50, le=100)
    notes: str = ""

    @model_validator(mode="after")
    def _unique_clauses(self) -> ExpectationPreset:
        seen: set[str] = set()
        for c in (*self.must_have_signals, *self.hard_taboos):
            if c.id in seen:
                raise ValueError(f"preset '{self.id}' duplicate clause id: {c.id}")
            seen.add(c.id)
        return self


class PresetsCatalog(BaseModel):
    schema_version: int = 2
    presets: list[ExpectationPreset]


class MetabolismStats(BaseModel):
    hit_count: int = Field(default=0, ge=0)
    accepted_count: int = Field(default=0, ge=0)
    dismissed_count: int = Field(default=0, ge=0)
    last_hit_at: str | None = None


class AntiPatternEntry(BaseModel):
    id: str = Field(pattern=r"^AP-[A-Z0-9-]+$")
    title: str = Field(min_length=3)
    archetypes: list[str] = Field(min_length=1)
    dimensions: list[DimensionId] = Field(min_length=1)
    severity_or_impact: ImpactLevel = "medium"
    status: LedgerStatus = "approved"
    added_at: str = ""
    source: str = ""
    observable_signal: str = Field(min_length=2)
    root_cause: str = Field(min_length=2)
    fix_direction: str = Field(min_length=2)
    metabolism: MetabolismStats = Field(default_factory=MetabolismStats)


class UpgradePatternEntry(BaseModel):
    id: str = Field(pattern=r"^UP-[A-Z0-9-]+$")
    title: str = Field(min_length=3)
    archetypes: list[str] = Field(min_length=1)
    dimensions: list[DimensionId] = Field(min_length=1)
    severity_or_impact: ImpactLevel = "medium"
    status: LedgerStatus = "approved"
    added_at: str = ""
    source: str = ""
    mediocre_default: str = Field(min_length=2)
    upgraded_expression: str = Field(min_length=2)
    why_better: str = Field(min_length=2)
    avoid_when: str = ""
    metabolism: MetabolismStats = Field(default_factory=MetabolismStats)


class AntiPatternLedger(BaseModel):
    schema_version: int = 1
    kind: Literal["anti-pattern"] = "anti-pattern"
    entries: list[AntiPatternEntry]


class UpgradePatternLedger(BaseModel):
    schema_version: int = 1
    kind: Literal["upgrade-pattern"] = "upgrade-pattern"
    entries: list[UpgradePatternEntry]


class LedgerProposal(BaseModel):
    kind: LedgerKind
    id: str = Field(pattern=r"^(AP|UP)-[A-Z0-9-]+$")
    title: str = Field(min_length=3)
    archetypes: list[str] = Field(min_length=1)
    dimensions: list[DimensionId] = Field(min_length=1)
    severity_or_impact: ImpactLevel = "medium"
    source: str = Field(min_length=1)
    status: LedgerStatus = "proposed"
    added_at: str = ""
    proposed_at: str = ""
    curated_at: str | None = None
    reject_reason: str | None = None
    observable_signal: str | None = None
    root_cause: str | None = None
    fix_direction: str | None = None
    mediocre_default: str | None = None
    upgraded_expression: str | None = None
    why_better: str | None = None
    avoid_when: str | None = None

    @model_validator(mode="after")
    def _check_kind_fields(self) -> LedgerProposal:
        if self.kind == "anti-pattern":
            if not self.id.startswith("AP-"):
                raise ValueError(f"anti-pattern id must start with 'AP-', got {self.id!r}")
            for f in ("observable_signal", "root_cause", "fix_direction"):
                if not (getattr(self, f) or "").strip():
                    raise ValueError(f"anti-pattern missing '{f}'")
        else:
            if not self.id.startswith("UP-"):
                raise ValueError(f"upgrade-pattern id must start with 'UP-', got {self.id!r}")
            for f in ("mediocre_default", "upgraded_expression", "why_better"):
                if not (getattr(self, f) or "").strip():
                    raise ValueError(f"upgrade-pattern missing '{f}'")
        return self


class TasteCalibration(BaseModel):
    id: str = Field(min_length=1)
    recorded_at: str = ""
    target: str = Field(min_length=1)
    dimension: DimensionId
    direction: CalibrationDirection
    archetypes: list[str] = Field(default_factory=lambda: ["*"])
    note: str = Field(min_length=2)


class EvidenceArtifacts(BaseModel):
    url: str = Field(min_length=4)
    viewports: list[str] = Field(min_length=1)
    screenshots: list[str] = Field(min_length=1)
    interactive_checks: list[str] = Field(min_length=1)


class DimensionScore(BaseModel):
    id: DimensionId
    score: Annotated[int, Field(ge=0, le=100)]
    band: ScoreBand
    evidence: str = Field(min_length=12)
    gap_or_signature: str = Field(min_length=8)

    @model_validator(mode="after")
    def _check_band_and_todo(self) -> DimensionScore:
        expected = score_to_band(self.score)
        if self.band != expected:
            raise ValueError(f"{self.id}: score {self.score} maps to band '{expected}', got '{self.band}'")
        if "<TODO" in self.evidence or "<TODO" in self.gap_or_signature:
            raise ValueError(f"{self.id}: contains unresolved <TODO> placeholder")
        return self


class ExpectationCheck(BaseModel):
    clause_id: str = Field(min_length=1)
    clause: str = ""
    kind: Literal["must_have", "hard_taboo"]
    passed: bool
    evidence: str = Field(min_length=8)

    @field_validator("evidence")
    @classmethod
    def _no_todo(cls, v: str) -> str:
        if "<TODO" in v:
            raise ValueError("expectation check evidence contains <TODO>")
        return v


class MediocrityFinding(BaseModel):
    dimension: DimensionId
    symptom: str = Field(min_length=4)
    evidence: str = ""
    upgrade_ref: str = Field(pattern=r"^(AP|UP)-[A-Z0-9-]+$")


class UpgradeOpportunity(BaseModel):
    pattern_id: str = Field(pattern=r"^(AP|UP)-[A-Z0-9-]+$")
    target_area: str = ""
    expected_gain: str = ""
    priority: str = ""


class TeardownSynthesis(BaseModel):
    top_dimensions: list[DimensionId] = Field(min_length=1)
    core_techniques: list[str] = Field(min_length=1)
    intentional_tradeoffs: list[str] = Field(min_length=1)
    intentional_deviations: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def _no_todo(self) -> TeardownSynthesis:
        for field in ("core_techniques", "intentional_tradeoffs"):
            vals = getattr(self, field)
            if any("<TODO" in str(v) for v in vals):
                raise ValueError(f"teardown_synthesis.{field} contains <TODO>")
        return self


class VerdictReport(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schema_version: Literal[2] = 2
    target: str = Field(min_length=2)
    mode: VerdictMode
    archetypes: list[str] = Field(min_length=1)
    expectation_id: str | None = None
    benchmark_refs: list[str] = Field(min_length=1)
    evidence_artifacts: EvidenceArtifacts
    dimension_scores: list[DimensionScore] = Field(min_length=8, max_length=8)
    expectation_checks: list[ExpectationCheck] = Field(default_factory=list)
    teardown_synthesis: TeardownSynthesis | None = None
    mediocrity_findings: list[MediocrityFinding] = Field(default_factory=list)
    upgrade_opportunities: list[UpgradeOpportunity] = Field(default_factory=list)
    ledger_proposals: list[LedgerProposal] = Field(default_factory=list)
