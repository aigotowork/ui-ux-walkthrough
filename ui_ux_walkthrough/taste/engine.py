"""Object-Oriented Product Taste & Judgment Engine (v7).

- Pydantic v2 models as Single Source of Truth (validation + Draft 2020-12 JSON Schema).
- Clean Read-Only Seed (`ui_ux_walkthrough/data/`) vs Mutable State (`state_dir`) separation.
- Cross-platform `filelock` + atomic writes (no Unix-only fcntl, no writes to site-packages).
- Ledger Metabolism (hit/accepted/dismissed tracking + Top-K anti-dilution injection budget).
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from ..storage import BUILTIN_DATA_DIR, AtomicFileStore, now_iso, today_iso
from .models import (
    DIMENSIONS,
    AntiPatternEntry,
    AntiPatternLedger,
    Archetype,
    ArchetypesCatalog,
    DimensionId,
    ExpectationPreset,
    LedgerProposal,
    MetabolismOutcome,
    MetabolismStats,
    PresetsCatalog,
    TasteCalibration,
    UpgradePatternEntry,
    UpgradePatternLedger,
    VerdictMode,
    VerdictReport,
)

QUOTED_RE = re.compile(r"[「『“\"'][^」』”\"']{1,80}[」』”\"']")

VAGUE_FLUFF_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "vague-zh-fluff",
        re.compile(
            r"(简洁现代|很有高级感|视觉高级|体验流畅|体验丝滑|排版舒适|略显单调|整体不错|还可以优化|视觉美观|大气优雅|设计精致)"
        ),
    ),
    (
        "vague-en-fluff",
        re.compile(
            r"\b(clean and modern|looks great|very intuitive|user-friendly|sleek design|nice aesthetic|overall good|polished feel)\b",
            re.I,
        ),
    ),
)


def _scan_fluff(text: str) -> list[tuple[str, str]]:
    cleaned = QUOTED_RE.sub(" ", text)
    hits: list[tuple[str, str]] = []
    for rule_name, rx in VAGUE_FLUFF_PATTERNS:
        m = rx.search(cleaned)
        if m:
            hits.append((rule_name, m.group(0)))
    return hits


class TasteEngine:
    """Stateful facade over immutable Taste seeds and mutable per-user/project overlays."""

    def __init__(
        self,
        seed_dir: Path | None = None,
        state_dir: Path | str | None = None,
    ) -> None:
        self.seed_dir = (seed_dir or BUILTIN_DATA_DIR).resolve()
        self.store = AtomicFileStore(state_dir, lock_name=".taste.lock")

    # ---- Paths (Mutable overlays live exclusively in self.store.state_dir) ----

    @property
    def proposals_path(self) -> Path:
        return self.store.path("proposals.jsonl")

    @property
    def calibrations_path(self) -> Path:
        return self.store.path("taste-calibrations.jsonl")

    @property
    def metabolism_path(self) -> Path:
        return self.store.path("metabolism.json")

    @property
    def custom_ap_path(self) -> Path:
        return self.store.path("custom-anti-patterns.json")

    @property
    def custom_up_path(self) -> Path:
        return self.store.path("custom-upgrade-patterns.json")

    # ---- Loaders (Seed + Mutable Overlay merge) ----

    def load_archetypes(self) -> ArchetypesCatalog:
        return ArchetypesCatalog.model_validate(
            AtomicFileStore.read_json(self.seed_dir / "archetypes.json")
        )

    def load_presets(self) -> PresetsCatalog:
        return PresetsCatalog.model_validate(
            AtomicFileStore.read_json(self.seed_dir / "presets.json")
        )

    def _load_metabolism_map(self) -> dict[str, MetabolismStats]:
        raw = AtomicFileStore.read_json(self.metabolism_path, default={}) or {}
        out: dict[str, MetabolismStats] = {}
        for eid, stats in raw.items():
            if isinstance(stats, dict):
                out[eid] = MetabolismStats.model_validate(stats)
        return out

    def load_anti_patterns(self) -> list[AntiPatternEntry]:
        seed = AntiPatternLedger.model_validate(
            AtomicFileStore.read_json(self.seed_dir / "anti-patterns.json")
        )
        custom_raw = AtomicFileStore.read_json(self.custom_ap_path, default=[]) or []
        custom = [AntiPatternEntry.model_validate(e) for e in custom_raw]
        met_map = self._load_metabolism_map()
        by_id: dict[str, AntiPatternEntry] = {}
        for entry in (*seed.entries, *custom):
            if entry.id in met_map:
                entry = entry.model_copy(update={"metabolism": met_map[entry.id]})
            by_id[entry.id] = entry
        return list(by_id.values())

    def load_upgrade_patterns(self) -> list[UpgradePatternEntry]:
        seed = UpgradePatternLedger.model_validate(
            AtomicFileStore.read_json(self.seed_dir / "upgrade-patterns.json")
        )
        custom_raw = AtomicFileStore.read_json(self.custom_up_path, default=[]) or []
        custom = [UpgradePatternEntry.model_validate(e) for e in custom_raw]
        met_map = self._load_metabolism_map()
        by_id: dict[str, UpgradePatternEntry] = {}
        for entry in (*seed.entries, *custom):
            if entry.id in met_map:
                entry = entry.model_copy(update={"metabolism": met_map[entry.id]})
            by_id[entry.id] = entry
        return list(by_id.values())

    def load_proposals(self) -> list[LedgerProposal]:
        return [LedgerProposal.model_validate(r) for r in AtomicFileStore.read_jsonl(self.proposals_path)]

    def load_calibrations(self) -> list[TasteCalibration]:
        return [TasteCalibration.model_validate(r) for r in AtomicFileStore.read_jsonl(self.calibrations_path)]

    # ---- Schema Export (Live from Pydantic v2 models) ----

    @staticmethod
    def json_schemas() -> dict[str, dict[str, Any]]:
        return {
            "archetypes": ArchetypesCatalog.model_json_schema(),
            "presets": PresetsCatalog.model_json_schema(),
            "anti_pattern_ledger": AntiPatternLedger.model_json_schema(),
            "upgrade_pattern_ledger": UpgradePatternLedger.model_json_schema(),
            "verdict": VerdictReport.model_json_schema(),
            "proposal": LedgerProposal.model_json_schema(),
            "calibration": TasteCalibration.model_json_schema(),
        }

    # ---- Validation ----

    def validate(self) -> tuple[list[str], dict[str, int]]:
        errors: list[str] = []
        try:
            arch_cat = self.load_archetypes()
            presets_cat = self.load_presets()
            ap_entries = self.load_anti_patterns()
            up_entries = self.load_upgrade_patterns()
            proposals = self.load_proposals()
            calibrations = self.load_calibrations()
        except (OSError, ValueError, ValidationError) as exc:
            return [f"schema validation failed: {exc}"], {}

        ap_ids = {e.id for e in ap_entries}
        up_ids = {e.id for e in up_entries}
        arch_ids: set[str] = set()
        for arch in arch_cat.archetypes:
            if arch.id in arch_ids:
                errors.append(f"duplicate archetype id: {arch.id}")
            arch_ids.add(arch.id)
            for aid in arch.anti_pattern_ids:
                if aid not in ap_ids:
                    errors.append(f"archetype '{arch.id}' references unknown anti-pattern '{aid}'")
            for uid in arch.upgrade_pattern_ids:
                if uid not in up_ids:
                    errors.append(f"archetype '{arch.id}' references unknown upgrade-pattern '{uid}'")

        for label, entries in (("anti-patterns", ap_entries), ("upgrade-patterns", up_entries)):
            for entry in entries:
                for aid in entry.archetypes:
                    if aid != "*" and aid not in arch_ids:
                        errors.append(f"{label} '{entry.id}' references unknown archetype '{aid}'")

        seen_presets: set[str] = set()
        for p in presets_cat.presets:
            if p.id in seen_presets:
                errors.append(f"duplicate expectation preset id: {p.id}")
            seen_presets.add(p.id)

        counts = {
            "archetypes": len(arch_ids),
            "presets": len(seen_presets),
            "anti_patterns": len(ap_ids),
            "upgrade_patterns": len(up_ids),
            "proposals_pending": sum(1 for p in proposals if p.status == "proposed"),
            "calibrations": len(calibrations),
        }
        return errors, counts

    # ---- Weight Blending & Signal Ranking ----

    @staticmethod
    def blend_weights(archetypes: list[Archetype], ratios: list[float] | None = None) -> dict[DimensionId, int]:
        if not archetypes:
            raise ValueError("at least one archetype is required")
        if ratios is None:
            ratios = [1.0] * len(archetypes)
        if len(ratios) != len(archetypes):
            raise ValueError("ratios length must match archetypes length")
        total_ratio = sum(ratios)
        if total_ratio <= 0:
            raise ValueError("ratios sum must be positive")
        norm = [r / total_ratio for r in ratios]
        raw = {d: sum(a.weights[d] * w for a, w in zip(archetypes, norm)) for d in DIMENSIONS}
        floored: dict[DimensionId, int] = {d: int(raw[d]) for d in DIMENSIONS}
        remainder = 100 - sum(floored.values())
        order = sorted(DIMENSIONS, key=lambda d: (raw[d] - floored[d], raw[d]), reverse=True)
        for d in order[:remainder]:
            floored[d] += 1
        return floored

    def resolve_expectation(self, spec: str | None) -> ExpectationPreset | None:
        if not spec:
            return None
        for p in self.load_presets().presets:
            if p.id == spec:
                return p
        candidate = Path(spec)
        if candidate.exists() and candidate.is_file():
            return ExpectationPreset.model_validate(AtomicFileStore.read_json(candidate))
        raise ValueError(f"unknown expectation preset or file: {spec}")

    @staticmethod
    def _entry_signal_score(entry: AntiPatternEntry | UpgradePatternEntry, is_direct: bool) -> tuple[float, int, str]:
        m = entry.metabolism
        precision = (m.accepted_count + 1.0) / (m.accepted_count + m.dismissed_count + 2.0)
        status_bonus = 2.0 if entry.status == "canonical" else 1.0
        impact_bonus = {"high": 1.5, "medium": 0.8, "low": 0.2}[entry.severity_or_impact]
        direct_bonus = 2.5 if is_direct else 0.0
        low_signal_penalty = -4.0 if (m.dismissed_count >= 3 and m.dismissed_count > m.accepted_count * 2) else 0.0
        score = (
            direct_bonus
            + status_bonus
            + impact_bonus
            + precision * 2.0
            + min(m.hit_count, 10) * 0.15
            + low_signal_penalty
        )
        return (-round(score, 4), 0 if is_direct else 1, entry.id)

    # ---- Compile Brief & Skeleton ----

    def compile_brief(
        self,
        archetype_ids: list[str],
        expectation_spec: str | None = None,
        mode: VerdictMode = "audit",
        target: str = "<unspecified-target>",
        ratios: list[float] | None = None,
        max_ap: int = 6,
        max_up: int = 6,
    ) -> dict[str, Any]:
        arch_cat = self.load_archetypes()
        arch_map = {a.id: a for a in arch_cat.archetypes}
        dim_map = {d.id: d for d in arch_cat.dimensions}
        ap_map = {e.id: e for e in self.load_anti_patterns() if e.status != "deprecated"}
        up_map = {e.id: e for e in self.load_upgrade_patterns() if e.status != "deprecated"}

        selected: list[Archetype] = []
        for aid in archetype_ids:
            if aid not in arch_map:
                raise ValueError(f"unknown archetype '{aid}'. Available: {sorted(arch_map)}")
            selected.append(arch_map[aid])

        blended = self.blend_weights(selected, ratios)
        expectation = self.resolve_expectation(expectation_spec)

        sel_set = set(archetype_ids)
        direct_ap: set[str] = set()
        direct_up: set[str] = set()
        ap_candidates: list[str] = []
        up_candidates: list[str] = []
        for arch in selected:
            for aid in arch.anti_pattern_ids:
                if aid in ap_map and aid not in ap_candidates:
                    direct_ap.add(aid)
                    ap_candidates.append(aid)
            for uid in arch.upgrade_pattern_ids:
                if uid in up_map and uid not in up_candidates:
                    direct_up.add(uid)
                    up_candidates.append(uid)
        for eid, entry in ap_map.items():
            if eid not in ap_candidates and (set(entry.archetypes) & sel_set):
                ap_candidates.append(eid)
        for eid, entry in up_map.items():
            if eid not in up_candidates and (set(entry.archetypes) & sel_set):
                up_candidates.append(eid)

        ap_candidates.sort(key=lambda eid: self._entry_signal_score(ap_map[eid], eid in direct_ap))
        up_candidates.sort(key=lambda eid: self._entry_signal_score(up_map[eid], eid in direct_up))
        ap_ids = ap_candidates[:max_ap] if max_ap > 0 else ap_candidates
        up_ids = up_candidates[:max_up] if max_up > 0 else up_candidates

        cross_upgrades = [
            {"id": e.id, "title": e.title, "archetypes": e.archetypes}
            for eid, e in up_map.items()
            if eid not in up_ids and e.severity_or_impact == "high"
        ][:6]

        benchmarks: list[dict[str, str]] = []
        seen_bm: set[str] = set()
        blind_spots: list[str] = []
        signatures: list[str] = []
        for arch in selected:
            for bm in arch.benchmark_anchors:
                if bm.name not in seen_bm:
                    seen_bm.add(bm.name)
                    benchmarks.append(bm.model_dump())
            for item in arch.blind_spots:
                if item not in blind_spots:
                    blind_spots.append(item)
            for item in arch.signature_opportunities:
                if item not in signatures:
                    signatures.append(item)

        matching_cals = [
            c.model_dump()
            for c in reversed(self.load_calibrations())
            if "*" in c.archetypes or bool(set(c.archetypes) & sel_set)
        ][:8]

        return {
            "schema_version": 2,
            "compiled_at": now_iso(),
            "mode": mode,
            "target": target,
            "archetypes": [
                {
                    "id": a.id,
                    "name": a.name,
                    "density_target": a.density_target,
                    "primary_user_job": a.primary_user_job,
                }
                for a in selected
            ],
            "weights": [
                {
                    "id": d,
                    "name": dim_map[d].name,
                    "en_name": dim_map[d].en_name,
                    "layer": dim_map[d].layer,
                    "weight": blended[d],
                }
                for d in DIMENSIONS
            ],
            "expectation": expectation.model_dump() if expectation else None,
            "taste_calibrations": matching_cals,
            "benchmark_anchors": benchmarks,
            "signature_opportunities": signatures,
            "blind_spots": blind_spots,
            "anti_patterns": [ap_map[i].model_dump() for i in ap_ids],
            "upgrade_patterns": [up_map[i].model_dump() for i in up_ids],
            "cross_archetype_upgrades": cross_upgrades,
            "metabolism_budget": {
                "ap_injected": len(ap_ids),
                "ap_pool": len(ap_candidates),
                "up_injected": len(up_ids),
                "up_pool": len(up_candidates),
            },
            "rules": {
                "bands": {"broken": "0-59", "mediocre": "60-79", "crafted": "80-95"},
                "mediocrity_is_defect": True,
                "evidence_first_zero_fluff": True,
                "teardown_expectation_is_lens_not_veto": mode == "teardown",
                "quality_bar": expectation.quality_bar if expectation else 80,
            },
        }

    @staticmethod
    def build_verdict_skeleton(brief: dict[str, Any]) -> dict[str, Any]:
        exp = brief.get("expectation")
        exp_checks: list[dict[str, Any]] = []
        if exp:
            for item in exp.get("must_have_signals") or []:
                exp_checks.append({
                    "clause_id": item["id"],
                    "clause": item["text"],
                    "kind": "must_have",
                    "passed": True,
                    "evidence": "<TODO: 填写具体物理/DOM/截图证据>",
                })
            for item in exp.get("hard_taboos") or []:
                exp_checks.append({
                    "clause_id": item["id"],
                    "clause": item["text"],
                    "kind": "hard_taboo",
                    "passed": True,
                    "evidence": "<TODO: 填写核验结果与截图证据；若违背请将 passed 改为 false>",
                })
        skeleton: dict[str, Any] = {
            "schema_version": 2,
            "target": brief["target"],
            "mode": brief["mode"],
            "archetypes": [a["id"] for a in brief["archetypes"]],
            "expectation_id": exp["id"] if exp else None,
            "benchmark_refs": [b["name"] for b in brief["benchmark_anchors"]],
            "evidence_artifacts": {
                "url": "<TODO: 实际访问的 URL>",
                "viewports": ["1440x900", "390x844"],
                "screenshots": ["<TODO: 至少 1 张真实截图文件路径>"],
                "interactive_checks": ["<TODO: 至少 1 项真实交互操作与结果记录>"],
            },
            "dimension_scores": [
                {
                    "id": d,
                    "score": 80,
                    "band": "crafted",
                    "evidence": "<TODO: 引用截图名、像素/占比、控件行为等客观事实，严禁空洞形容词>",
                    "gap_or_signature": "<TODO: 与商业标杆的差距或设计签名>",
                }
                for d in DIMENSIONS
            ],
            "expectation_checks": exp_checks,
            "mediocrity_findings": [],
            "upgrade_opportunities": [],
            "ledger_proposals": [],
        }
        if brief["mode"] == "teardown":
            skeleton["teardown_synthesis"] = {
                "top_dimensions": ["D2", "D6"],
                "core_techniques": ["<TODO: 提炼该标杆做到 85+ 的具体设计/交互手法>"],
                "intentional_tradeoffs": ["<TODO: 它为了上述效果主动牺牲了什么>"],
                "intentional_deviations": [],
            }
        return skeleton

    @staticmethod
    def format_brief_markdown(brief: dict[str, Any]) -> str:
        arch_titles = " + ".join(f"{a['name']} (`{a['id']}`)" for a in brief["archetypes"])
        lines = [
            f"# 评判任务书（{brief['mode'].upper()}）· {brief['target']}",
            "",
            f"- **场景原型组合**：{arch_titles}",
            f"- **目标达标线（Quality Bar）**：`{brief['rules']['quality_bar']}` 分（`0–59` 断裂 / `60–79` 平庸即缺陷 / `80–95` 卓越）",
        ]
        if brief["expectation"]:
            exp = brief["expectation"]
            role_note = "参照透镜（仅记录有意偏离，不触发 BLOCKED）" if brief["mode"] == "teardown" else "硬条款（命中 Hard Taboo 即 BLOCKED）"
            lines.append(
                f"- **用户期望契约**：{exp['name']}（极性 `{exp['polarity']}` · 动效 `{exp['motion_level']}` · 密度 `{exp['density_preference']}` · {role_note}）"
            )
        lines.append("")
        lines.append("## 一、动态加权八维标尺（总权重 = 100）")
        lines.append("| 维度 | 层级 | 权重 | 重点关注 |")
        lines.append("|---|---|---:|---|")
        for w in sorted(brief["weights"], key=lambda x: x["weight"], reverse=True):
            lines.append(f"| **{w['id']} {w['name']}** | {w['layer']} | **{w['weight']}%** | {w['en_name']} |")
        lines.append("")
        if brief["expectation"]:
            exp = brief["expectation"]
            lines.append("## 二、用户审美与期望契约（按 `clause_id` 逐条核验）")
            lines.append(f"- **美学方向**：{exp['aesthetic_direction']}")
            lines.append(f"- **情绪气质**：{', '.join(exp['emotional_tone'])}")
            lines.append("- **必须可见信号（Must-Have）**：")
            for s in exp["must_have_signals"]:
                lines.append(f"  - [ ] `{s['id']}` {s['text']}")
            lines.append("- **硬性禁忌（Hard Taboos）**：")
            for t in exp["hard_taboos"]:
                lines.append(f"  - [ ] `{t['id']}` {t['text']}")
            lines.append("")
        if brief.get("taste_calibrations"):
            lines.append("## 二·补、人机审美分歧校准（最高优先级偏好）")
            for cal in brief["taste_calibrations"]:
                lines.append(f"- **`{cal['dimension']}` ({cal['direction']}) · 源自 {cal['target']}**：{cal['note']}")
            lines.append("")
        lines.append("## 三、商业标杆锚点与高分机会")
        for bm in brief["benchmark_anchors"]:
            lines.append(f"- **标杆 · {bm['name']}**：{bm['why']}")
        for sig in brief["signature_opportunities"]:
            lines.append(f"  - {sig}")
        lines.append("")
        lines.append("## 四、本场景高频盲区与必查反模式（Top-K 预算）")
        for bs in brief["blind_spots"]:
            lines.append(f"- 盲区：{bs}")
        for ap in brief["anti_patterns"]:
            lines.append(f"- **`{ap['id']}` {ap['title']}**：{ap['observable_signal']}")
        lines.append("")
        lines.append("## 五、表达升维清单（Top-K 预算）")
        for up in brief["upgrade_patterns"]:
            lines.append(f"- **`{up['id']}` {up['title']}**：平庸默认 `{up['mediocre_default']}` → 升维 `{up['upgraded_expression']}`")
        lines.append("")
        return "\n".join(lines) + "\n"

    # ---- Verdict Gate ----

    def check_verdict(self, verdict_path: Path, verify_files: bool = False) -> tuple[bool, dict[str, Any]]:
        raw = AtomicFileStore.read_json(verdict_path)
        errors: list[str] = []
        warnings: list[str] = []
        try:
            verdict = VerdictReport.model_validate(raw)
        except ValidationError as exc:
            for err in exc.errors():
                loc = ".".join(str(x) for x in err["loc"])
                errors.append(f"{loc}: {err['msg']}")
            return False, {"valid": False, "status": "BLOCKED", "weighted_score": 0.0, "errors": errors, "warnings": warnings}

        arch_cat = self.load_archetypes()
        arch_map = {a.id: a for a in arch_cat.archetypes}
        known_refs = {e.id for e in self.load_anti_patterns()} | {e.id for e in self.load_upgrade_patterns()}
        proposed_ids = {p.id for p in verdict.ledger_proposals}
        valid_refs = known_refs | proposed_ids

        selected: list[Archetype] = []
        for aid in verdict.archetypes:
            if aid not in arch_map:
                errors.append(f"unknown archetype in verdict: {aid}")
            else:
                selected.append(arch_map[aid])

        if verify_files:
            for sp in verdict.evidence_artifacts.screenshots:
                p = Path(sp)
                if not p.is_absolute():
                    p = verdict_path.parent / p
                if not p.exists():
                    errors.append(f"evidence_artifacts screenshot not found on disk: {sp}")

        seen_dims: dict[DimensionId, int] = {}
        for ds in verdict.dimension_scores:
            if ds.id in seen_dims:
                errors.append(f"duplicate dimension score: {ds.id}")
            seen_dims[ds.id] = ds.score
            for field_name, txt in (("evidence", ds.evidence), ("gap_or_signature", ds.gap_or_signature)):
                for rule_name, hit in _scan_fluff(txt):
                    errors.append(f"{ds.id}.{field_name}: contains banned vague fluff [{rule_name}]: '{hit}'")

        missing_dims = [d for d in DIMENSIONS if d not in seen_dims]
        if missing_dims:
            errors.append(f"missing dimension scores: {missing_dims}")

        mediocre_dims = {d for d, s in seen_dims.items() if 60 <= s < 80}
        broken_dims = {d for d, s in seen_dims.items() if s < 60}

        reported_mediocre: set[DimensionId] = set()
        for idx, mf in enumerate(verdict.mediocrity_findings):
            reported_mediocre.add(mf.dimension)
            if mf.upgrade_ref not in valid_refs:
                errors.append(f"mediocrity_findings[{idx}]: unknown upgrade_ref '{mf.upgrade_ref}'")
            for fn, txt in (("symptom", mf.symptom), ("evidence", mf.evidence)):
                for rule_name, hit in _scan_fluff(txt):
                    errors.append(f"mediocrity_findings[{idx}].{fn}: banned vague fluff [{rule_name}]: '{hit}'")

        unexplained = sorted(mediocre_dims - reported_mediocre)
        if unexplained:
            errors.append(f"mediocrity-as-defect violation: dimensions {unexplained} scored 60-79 but missing from mediocrity_findings")

        for idx, uo in enumerate(verdict.upgrade_opportunities):
            if uo.pattern_id not in valid_refs:
                errors.append(f"upgrade_opportunities[{idx}]: unknown pattern_id '{uo.pattern_id}'")

        exp = None
        quality_bar = 80
        if verdict.expectation_id:
            try:
                exp = self.resolve_expectation(verdict.expectation_id)
                if exp:
                    quality_bar = exp.quality_bar
            except ValueError as exc:
                errors.append(str(exc))

        checked_by_id: dict[str, str] = {}
        for idx, c in enumerate(verdict.expectation_checks):
            if c.clause_id in checked_by_id:
                errors.append(f"expectation_checks[{idx}]: duplicate clause_id '{c.clause_id}'")
            checked_by_id[c.clause_id] = c.kind

        if exp:
            for mh in exp.must_have_signals:
                if mh.id not in checked_by_id:
                    errors.append(f"expectation_checks missing must_have clause_id '{mh.id}'")
                elif checked_by_id[mh.id] != "must_have":
                    errors.append(f"expectation_checks '{mh.id}' must have kind='must_have'")
            for ht in exp.hard_taboos:
                if ht.id not in checked_by_id:
                    errors.append(f"expectation_checks missing hard_taboo clause_id '{ht.id}'")
                elif checked_by_id[ht.id] != "hard_taboo":
                    errors.append(f"expectation_checks '{ht.id}' must have kind='hard_taboo'")

        if verdict.mode == "teardown" and verdict.teardown_synthesis is None:
            errors.append("mode='teardown' requires teardown_synthesis")

        taboo_failures = [c.clause_id for c in verdict.expectation_checks if c.kind == "hard_taboo" and not c.passed]
        must_have_failures = [c.clause_id for c in verdict.expectation_checks if c.kind == "must_have" and not c.passed]

        weighted_score = 0.0
        if selected and not missing_dims:
            weights = self.blend_weights(selected)
            weighted_score = round(sum(seen_dims[d] * weights[d] for d in DIMENSIONS) / 100.0, 2)

        if verdict.mode == "teardown":
            status = "BENCHMARK_ANALYZED"
        elif broken_dims or taboo_failures:
            status = "BLOCKED"
        elif weighted_score < quality_bar or mediocre_dims or must_have_failures:
            status = "NEEDS_UPGRADE"
        else:
            status = "CRAFTED_PASS"

        return len(errors) == 0, {
            "valid": len(errors) == 0,
            "mode": verdict.mode,
            "status": status,
            "weighted_score": weighted_score,
            "quality_bar": quality_bar,
            "broken_dimensions": sorted(broken_dims),
            "mediocre_dimensions": sorted(mediocre_dims),
            "hard_taboo_failures": taboo_failures,
            "must_have_failures": must_have_failures,
            "proposals_count": len(verdict.ledger_proposals),
            "errors": errors,
            "warnings": warnings,
        }

    # ---- Mutable State Operations (All persisted safely in self.store.state_dir) ----

    def add_proposal(self, proposal_raw: dict[str, Any], allow_duplicate: bool = False) -> tuple[LedgerProposal, bool]:
        normalized = {**proposal_raw, "id": str(proposal_raw.get("id", "")).strip().upper()}
        prop = LedgerProposal.model_validate({
            **normalized,
            "status": "proposed",
            "added_at": today_iso(),
            "proposed_at": now_iso(),
        })
        with self.store.lock():
            items = AtomicFileStore.read_jsonl(self.proposals_path)
            for existing in items:
                if existing.get("id") == prop.id:
                    if allow_duplicate:
                        return LedgerProposal.model_validate(existing), False
                    raise ValueError(f"proposal '{prop.id}' already exists (status={existing.get('status')})")
            items.append(prop.model_dump())
            AtomicFileStore.write_jsonl(self.proposals_path, items)
            return prop, True

    def ingest_proposals(self, verdict_path: Path) -> dict[str, list[str]]:
        ok, summary = self.check_verdict(verdict_path)
        if not ok:
            raise ValueError(f"verdict failed validation: {summary['errors']}")
        verdict = VerdictReport.model_validate(AtomicFileStore.read_json(verdict_path))
        added: list[str] = []
        skipped: list[str] = []
        for prop in verdict.ledger_proposals:
            rec, created = self.add_proposal(prop.model_dump(), allow_duplicate=True)
            (added if created else skipped).append(rec.id)
        return {"added": added, "skipped": skipped}

    def curate_proposal(self, pid: str, action: str, reason: str = "") -> dict[str, Any]:
        pid = pid.strip().upper()
        with self.store.lock():
            items = AtomicFileStore.read_jsonl(self.proposals_path)
            target = next((p for p in items if p.get("id") == pid), None)
            if not target:
                raise ValueError(f"proposal '{pid}' not found")
            if target.get("status") != "proposed":
                raise ValueError(f"proposal '{pid}' already curated (status={target.get('status')})")

            if action == "reject":
                target["status"] = "rejected"
                target["curated_at"] = now_iso()
                target["reject_reason"] = reason
                AtomicFileStore.write_jsonl(self.proposals_path, items)
                return target
            if action != "approve":
                raise ValueError(f"unknown action: {action}")

            kind = target["kind"]
            if kind == "anti-pattern":
                entry_obj = AntiPatternEntry.model_validate({
                    "id": pid,
                    "title": target["title"],
                    "archetypes": target["archetypes"],
                    "dimensions": target["dimensions"],
                    "severity_or_impact": target.get("severity_or_impact", "medium"),
                    "status": "approved",
                    "added_at": target.get("added_at") or today_iso(),
                    "source": target.get("source", "curated-proposal"),
                    "observable_signal": target["observable_signal"],
                    "root_cause": target["root_cause"],
                    "fix_direction": target["fix_direction"],
                })
                custom_path = self.custom_ap_path
            else:
                entry_obj = UpgradePatternEntry.model_validate({
                    "id": pid,
                    "title": target["title"],
                    "archetypes": target["archetypes"],
                    "dimensions": target["dimensions"],
                    "severity_or_impact": target.get("severity_or_impact", "medium"),
                    "status": "approved",
                    "added_at": target.get("added_at") or today_iso(),
                    "source": target.get("source", "curated-proposal"),
                    "mediocre_default": target["mediocre_default"],
                    "upgraded_expression": target["upgraded_expression"],
                    "why_better": target["why_better"],
                    "avoid_when": target.get("avoid_when") or "",
                })
                custom_path = self.custom_up_path

            custom_list = AtomicFileStore.read_json(custom_path, default=[]) or []
            if any(e.get("id") == pid for e in custom_list):
                raise ValueError(f"custom ledger already contains '{pid}'")
            custom_list.append(entry_obj.model_dump())
            AtomicFileStore.write_json(custom_path, custom_list)

            target["status"] = "approved"
            target["curated_at"] = now_iso()
            AtomicFileStore.write_jsonl(self.proposals_path, items)
            return entry_obj.model_dump()

    def add_calibration(
        self,
        target: str,
        dimension: DimensionId,
        direction: str,
        note: str,
        archetypes: list[str] | None = None,
    ) -> TasteCalibration:
        with self.store.lock():
            items = AtomicFileStore.read_jsonl(self.calibrations_path)
            cal = TasteCalibration.model_validate({
                "id": f"CAL-{len(items) + 1:04d}",
                "recorded_at": now_iso(),
                "target": target.strip(),
                "dimension": dimension,
                "direction": direction,
                "archetypes": archetypes or ["*"],
                "note": note.strip(),
            })
            items.append(cal.model_dump())
            AtomicFileStore.write_jsonl(self.calibrations_path, items)
            return cal

    def record_metabolism(self, entry_id: str, outcome: MetabolismOutcome) -> dict[str, Any]:
        eid = entry_id.strip().upper()
        known_ids = {e.id for e in self.load_anti_patterns()} | {e.id for e in self.load_upgrade_patterns()}
        if eid not in known_ids:
            raise ValueError(f"ledger entry '{eid}' not found")
        with self.store.lock():
            raw_map = AtomicFileStore.read_json(self.metabolism_path, default={}) or {}
            meta = MetabolismStats.model_validate(raw_map.get(eid) or {})
            if outcome == "hit":
                meta.hit_count += 1
                meta.last_hit_at = now_iso()
            elif outcome == "accepted":
                meta.accepted_count += 1
                meta.hit_count = max(meta.hit_count, meta.accepted_count)
                meta.last_hit_at = now_iso()
            elif outcome == "dismissed":
                meta.dismissed_count += 1
            raw_map[eid] = meta.model_dump()
            AtomicFileStore.write_json(self.metabolism_path, raw_map)
            return {"id": eid, "metabolism": meta.model_dump()}

    def diff_verdicts(self, before_path: Path, after_path: Path) -> dict[str, Any]:
        ok1, s1 = self.check_verdict(before_path)
        ok2, s2 = self.check_verdict(after_path)
        v1 = VerdictReport.model_validate(AtomicFileStore.read_json(before_path))
        v2 = VerdictReport.model_validate(AtomicFileStore.read_json(after_path))
        d1 = {x.id: x.score for x in v1.dimension_scores}
        d2 = {x.id: x.score for x in v2.dimension_scores}
        deltas = []
        regressions = []
        improvements = []
        for dim in DIMENSIONS:
            b, a = d1.get(dim, 0), d2.get(dim, 0)
            delta = a - b
            row = {"id": dim, "before": b, "after": a, "delta": delta}
            deltas.append(row)
            if delta < 0:
                regressions.append(row)
            elif delta > 0:
                improvements.append(row)
        m1 = set(s1.get("mediocre_dimensions") or [])
        m2 = set(s2.get("mediocre_dimensions") or [])
        return {
            "before_target": v1.target,
            "after_target": v2.target,
            "both_valid": ok1 and ok2,
            "score_before": s1["weighted_score"],
            "score_after": s2["weighted_score"],
            "score_delta": round(s2["weighted_score"] - s1["weighted_score"], 2),
            "status_transition": f"{s1['status']} -> {s2['status']}",
            "dimension_deltas": deltas,
            "resolved_mediocre": sorted(m1 - m2),
            "new_mediocre": sorted(m2 - m1),
            "regressions": regressions,
            "improvements": improvements,
        }
