"""Object-Oriented Golden Slice Registry & Implementation Design Kit Compiler (v7).

- Pydantic v2 models as Single Source of Truth (validation + Draft 2020-12 JSON Schema).
- Read-Only Seed (`ui_ux_walkthrough/data/slices.json` + `primitives/`) merged with
  Mutable State overlays (`custom-slices.json`, `slice-usage.json`) in `state_dir`.
- Strict Archetype Isolation (never pads missing categories; emits `coverage_gaps`).
- Bridges v6 `surface_mode` / `page_role` directly into Taste archetypes.
"""

from __future__ import annotations

import math
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from ..domain.taste_bridge import default_expectation_for_surface, resolve_archetypes_for_surface
from ..storage import BUILTIN_DATA_DIR, AtomicFileStore, now_iso, slugify
from ..taste.engine import TasteEngine
from .models import (
    VALID_LENSES,
    CoverageGap,
    DesignKit,
    GoldenSlice,
    SlicesCatalog,
    SliceUsage,
    SlotBinding,
)

MAX_GUARDRAILS_PER_KIND = 6


def estimate_tokens(text: str) -> int:
    """Estimate tokens with optional tiktoken, falling back to CJK/ASCII heuristic."""
    if not text:
        return 0
    try:
        import tiktoken  # type: ignore

        enc = tiktoken.get_encoding("cl100k_base")
        return len(enc.encode(text))
    except Exception:
        cjk = sum(1 for ch in text if "\u4e00" <= ch <= "\u9fff")
        other = len(text) - cjk
        return max(1, int(math.ceil(cjk / 1.5 + other / 4.0)))


def _cooldown_penalty(usage: SliceUsage) -> float:
    """Time-decayed cooldown penalty (45-day half-life) to prevent aesthetic convergence."""
    if usage.use_count <= 0:
        return 0.0
    decay = 1.0
    if usage.last_used_at:
        try:
            dt = datetime.fromisoformat(usage.last_used_at.replace("Z", "+00:00"))
            days = max(0.0, (datetime.now(timezone.utc) - dt).total_seconds() / 86400.0)
            decay = 0.5 ** (days / 45.0)
        except ValueError:
            decay = 1.0
    return round(min(4.0, usage.use_count * 0.85 * decay), 3)


class KitCompiler:
    """Compiles <3000-token executable Implementation Design Kits from Golden Slices."""

    def __init__(
        self,
        seed_dir: Path | None = None,
        state_dir: Path | str | None = None,
        taste_engine: TasteEngine | None = None,
    ) -> None:
        self.seed_dir = (seed_dir or BUILTIN_DATA_DIR).resolve()
        self.store = AtomicFileStore(state_dir, lock_name=".kit.lock")
        self.taste = taste_engine or TasteEngine(seed_dir=self.seed_dir, state_dir=self.store.state_dir)

    @property
    def custom_slices_path(self) -> Path:
        return self.store.path("custom-slices.json")

    @property
    def usage_path(self) -> Path:
        return self.store.path("slice-usage.json")

    @staticmethod
    def json_schemas() -> dict[str, dict[str, Any]]:
        return {
            "slice": GoldenSlice.model_json_schema(),
            "slices_catalog": SlicesCatalog.model_json_schema(),
            "design_kit": DesignKit.model_json_schema(),
        }

    def load_slices(self) -> list[GoldenSlice]:
        seed_cat = SlicesCatalog.model_validate(AtomicFileStore.read_json(self.seed_dir / "slices.json", default={"schema_version": 2, "slices": []}))
        custom_raw = AtomicFileStore.read_json(self.custom_slices_path, default=[]) or []
        custom_slices = [GoldenSlice.model_validate(s) for s in custom_raw]
        usage_raw = AtomicFileStore.read_json(self.usage_path, default={}) or {}
        usage_map = {sid: SliceUsage.model_validate(u) for sid, u in usage_raw.items() if isinstance(u, dict)}

        by_id: dict[str, GoldenSlice] = {}
        for sl in (*seed_cat.slices, *custom_slices):
            if sl.id in usage_map:
                sl = sl.model_copy(update={"usage": usage_map[sl.id]})
            by_id[sl.id] = sl
        return list(by_id.values())

    def register_slice(self, slice_data: dict[str, Any]) -> GoldenSlice:
        sl = GoldenSlice.model_validate(slice_data)
        with self.store.lock():
            custom_list = AtomicFileStore.read_json(self.custom_slices_path, default=[]) or []
            idx = next((i for i, item in enumerate(custom_list) if item.get("id") == sl.id), None)
            if idx is not None:
                custom_list[idx] = sl.model_dump()
            else:
                custom_list.append(sl.model_dump())
            AtomicFileStore.write_json(self.custom_slices_path, custom_list)
        return sl

    def record_usage(self, slice_ids: list[str]) -> None:
        if not slice_ids:
            return
        now = now_iso()
        with self.store.lock():
            raw_map = AtomicFileStore.read_json(self.usage_path, default={}) or {}
            for sid in slice_ids:
                u = SliceUsage.model_validate(raw_map.get(sid) or {})
                u.use_count += 1
                u.last_used_at = now
                raw_map[sid] = u.model_dump()
            AtomicFileStore.write_json(self.usage_path, raw_map)

    def _read_primitive_snippet(self, primitive_ref: str | None) -> tuple[str, str] | None:
        if not primitive_ref:
            return None
        rel = primitive_ref.replace("patterns/primitives/", "primitives/")
        for base in (self.seed_dir, self.store.state_dir):
            cand = (base / rel).resolve()
            try:
                cand.relative_to(base.resolve())
            except ValueError:
                continue
            if cand.is_file():
                raw = cand.read_text(encoding="utf-8")
                raw = re.sub(r"^\s*/\*[\s\S]*?\*/\s*", "", raw, count=1)
                lines = [ln for ln in raw.splitlines() if ln.strip()]
                lang = cand.suffix.lstrip(".") or "text"
                return lang, "\n".join(lines[:40])
        return None

    @staticmethod
    def _score_slice_match(
        sl: GoldenSlice,
        archetypes: list[str],
        needed_patterns: set[str],
        preferred_lenses: set[str],
    ) -> float:
        score = 0.0
        score += len(set(sl.solves_patterns) & needed_patterns) * 5.0
        score += len(set(sl.surface_archetypes) & set(archetypes)) * 2.5
        if sl.lens in preferred_lenses:
            score += 1.5
        if sl.transfer_recipe.primitive_ref:
            score += 0.5
        score -= _cooldown_penalty(sl.usage)
        return round(score, 3)

    def recommend_for_surface(
        self,
        surface_mode: str,
        page_role: str = "",
        max_slices: int = 3,
    ) -> dict[str, Any]:
        """Compact recommendation summary for `ux.py context` (bridges v6 surface_mode -> Kit)."""
        archetypes = resolve_archetypes_for_surface(surface_mode, page_role)
        target_set = set(archetypes)
        eligible = [
            sl for sl in self.load_slices()
            if sl.quality_status == "clean" and bool(set(sl.surface_archetypes) & target_set)
        ]
        scored = sorted(
            ((self._score_slice_match(sl, archetypes, set(), set()), sl) for sl in eligible),
            key=lambda pair: (-pair[0], pair[1].id),
        )
        picked = [sl for _, sl in scored[:max_slices]]
        return {
            "inferred_archetypes": archetypes,
            "default_expectation": default_expectation_for_surface(surface_mode),
            "recommended_slices": [
                {
                    "id": sl.id,
                    "title": sl.title,
                    "lens": sl.lens,
                    "primitive_ref": sl.transfer_recipe.primitive_ref,
                }
                for sl in picked
            ],
            "coverage_gap": not bool(picked),
            "compile_cmd": (
                f"ux-walkthrough kit compile --archetype {archetypes[0]} "
                f"--expectation {default_expectation_for_surface(surface_mode)}"
            ),
        }

    def compile(
        self,
        *,
        verdict_path: Path | None = None,
        archetypes: list[str] | None = None,
        surface_mode: str | None = None,
        page_role: str = "",
        expectation_id: str | None = None,
        slice_ids: list[str] | None = None,
        max_slices: int = 3,
        target_name: str | None = None,
        slot_bindings_map: dict[str, str] | None = None,
        record_usage: bool = False,
    ) -> DesignKit:
        arch_cat = self.taste.load_archetypes()
        arch_map = {a.id: a for a in arch_cat.archetypes}
        dim_map = {d.id: d for d in arch_cat.dimensions}
        preset_map = {p.id: p for p in self.taste.load_presets().presets}
        ap_map = {e.id: e for e in self.taste.load_anti_patterns() if e.status != "deprecated"}
        up_map = {e.id: e for e in self.taste.load_upgrade_patterns() if e.status != "deprecated"}

        mode: Any = "greenfield"
        diagnosis_summary: list[dict[str, Any]] = []
        needed_patterns: set[str] = set()
        preferred_lenses: set[str] = set()
        baseline_score: float | None = None
        quality_bar = 85
        source_verdict_id: str | None = None

        if verdict_path is not None:
            if not verdict_path.exists():
                raise ValueError(f"Verdict file not found: {verdict_path}")
            source_verdict_id = verdict_path.stem
            verdict_raw = AtomicFileStore.read_json(verdict_path)
            _, vsum = self.taste.check_verdict(verdict_path, verify_files=False)
            mode = "audit-transform"
            baseline_score = float(vsum.get("weighted_score") or 0.0)
            quality_bar = int(vsum.get("quality_bar") or 85)
            if not archetypes:
                archetypes = list(verdict_raw.get("archetypes") or [])
            if not expectation_id:
                expectation_id = verdict_raw.get("expectation_id")
            if not target_name:
                target_name = verdict_raw.get("target") or source_verdict_id

            dim_scores = {d["id"]: d for d in (verdict_raw.get("dimension_scores") or []) if isinstance(d, dict)}
            dim_to_lens = {
                "D1": "visual", "D2": "copy", "D3": "layout", "D4": "motion",
                "D5": "layout", "D6": "visual", "D7": "polish", "D8": "flows",
            }
            for mf in verdict_raw.get("mediocrity_findings") or []:
                did = mf.get("dimension", "D3")
                dscore = int((dim_scores.get(did) or {}).get("score", 75))
                sev = "P0" if dscore < 60 else "P1" if dscore <= 74 else "P2"
                ref = mf.get("upgrade_ref") or ""
                if ref:
                    needed_patterns.add(ref)
                if did in dim_to_lens:
                    preferred_lenses.add(dim_to_lens[did])
                ref_obj = up_map.get(ref) or ap_map.get(ref)
                diagnosis_summary.append({
                    "severity": sev,
                    "dimension": did,
                    "dimension_name": dim_map[did].name if did in dim_map else did,
                    "score": dscore,
                    "symptom": mf.get("symptom", ""),
                    "upgrade_ref": ref,
                    "upgrade_title": ref_obj.title if ref_obj else ref,
                })
            diagnosis_summary.sort(key=lambda x: x["score"])

        if not archetypes and surface_mode:
            archetypes = resolve_archetypes_for_surface(surface_mode, page_role)
        resolved_archetypes = [a for a in (archetypes or ["product-launch-site"]) if a in arch_map]
        if not resolved_archetypes:
            resolved_archetypes = ["product-launch-site"]
        target_arch_set = set(resolved_archetypes)

        default_exp = default_expectation_for_surface(surface_mode) if surface_mode else "editorial-light-craft"
        resolved_exp_id = expectation_id if expectation_id in preset_map else default_exp
        expectation = preset_map[resolved_exp_id]
        final_target = target_name or " + ".join(arch_map[a].name for a in resolved_archetypes)

        all_slices = self.load_slices()
        coverage_gaps: list[CoverageGap] = []

        if slice_ids:
            by_id = {s.id: s for s in all_slices}
            selected_slices = [by_id[sid] for sid in slice_ids if sid in by_id]
        else:
            eligible = [
                s for s in all_slices
                if s.quality_status == "clean" and bool(set(s.surface_archetypes) & target_arch_set)
            ]
            scored = sorted(
                ((self._score_slice_match(s, resolved_archetypes, needed_patterns, preferred_lenses), s) for s in eligible),
                key=lambda pair: (-pair[0], pair[1].id),
            )
            selected_slices: list[GoldenSlice] = []
            used_lenses: set[str] = set()
            for _, sl in scored:
                if len(selected_slices) >= max_slices:
                    break
                if sl.lens not in used_lenses or len(scored) <= max_slices:
                    selected_slices.append(sl)
                    used_lenses.add(sl.lens)
            for _, sl in scored:
                if len(selected_slices) >= max_slices:
                    break
                if sl not in selected_slices:
                    selected_slices.append(sl)

            for aid in resolved_archetypes:
                if not any(aid in s.surface_archetypes for s in eligible):
                    bms = ", ".join(b.name for b in arch_map[aid].benchmark_anchors[:3])
                    coverage_gaps.append(
                        CoverageGap(
                            archetype=aid,
                            reason=f"切片池缺少 `{aid}` ({arch_map[aid].name}) 的干净标杆切片（严格品类隔离：拒绝用官网切片凑数）。",
                            action=f"先用 `ux-walkthrough dissect` 实采同类标杆（如 {bms}）并注册黄金切片后再编译。",
                        )
                    )

        if record_usage and selected_slices:
            self.record_usage([s.id for s in selected_slices])

        bindings_input = slot_bindings_map or {}
        slot_bindings: list[SlotBinding] = []
        for sl in selected_slices:
            lspec = sl.transfer_recipe.layout_spec
            if lspec:
                for slot in lspec.slots:
                    sid_key = f"{sl.id}.{slot.id}"
                    bound = (
                        bindings_input.get(sid_key)
                        or bindings_input.get(slot.id)
                        or f"[待绑定 {final_target} 对应内容：{slot.role}]"
                    )
                    slot_bindings.append(
                        SlotBinding(slice_id=sl.id, slot_id=slot.id, role=slot.role, bound_content=bound)
                    )

        up_ids: list[str] = []
        ap_ids: list[str] = []
        for ref in needed_patterns:
            if ref in up_map and ref not in up_ids:
                up_ids.append(ref)
            elif ref in ap_map and ref not in ap_ids:
                ap_ids.append(ref)
        for sl in selected_slices:
            for ref in sl.solves_patterns:
                if ref in up_map and ref not in up_ids:
                    up_ids.append(ref)
                elif ref in ap_map and ref not in ap_ids:
                    ap_ids.append(ref)
        for aid in resolved_archetypes:
            for ref in arch_map[aid].upgrade_pattern_ids:
                if ref in up_map and ref not in up_ids:
                    up_ids.append(ref)
            for ref in arch_map[aid].anti_pattern_ids:
                if ref in ap_map and ref not in ap_ids:
                    ap_ids.append(ref)

        selected_ups = [
            {
                "id": uid,
                "title": up_map[uid].title,
                "mediocre_default": up_map[uid].mediocre_default,
                "upgraded_expression": up_map[uid].upgraded_expression,
            }
            for uid in up_ids[:MAX_GUARDRAILS_PER_KIND]
        ]
        selected_aps = [
            {
                "id": aid,
                "title": ap_map[aid].title,
                "observable_signal": ap_map[aid].observable_signal,
                "fix_direction": ap_map[aid].fix_direction,
            }
            for aid in ap_ids[:MAX_GUARDRAILS_PER_KIND]
        ]

        relevant_cals = [
            c.model_dump()
            for c in self.taste.load_calibrations()
            if "*" in c.archetypes or bool(set(c.archetypes) & target_arch_set)
        ][-6:]

        verification_gate = [
            '1. 一次成型工程底线：所有可滚动 `<pre>`/`<code>` 加 `tabindex="0"`；内联 SVG favicon 消除 404；正文字号 >=12px 且对比度 >=4.5:1；禁用 `01 / 02 /` 章节编号眉标；<=620px 窄容器内代码 Diff 与影响清单纵向堆叠。',
            "2. 探针零硬伤：`ux-walkthrough probe <target_url>` hard_defects = 0，1440×900 & 390×844 均 0px 横向溢出、移动触控 ≥44px、0 JS 报错。",
            "3. 零泄题盲审：新派发隔离盲审 Agent（只给 URL、用户目标与通用方法论）产出裁决。",
            f"4. 量化达标线：运行 `ux-walkthrough taste check-verdict <verdict.json> --verify-files`，目标综合分 ≥ {quality_bar} 且平庸项清零。",
        ]

        markdown = self._render_markdown(
            final_target=final_target,
            mode=mode,
            resolved_archetypes=resolved_archetypes,
            arch_map=arch_map,
            expectation=expectation,
            baseline_score=baseline_score,
            quality_bar=quality_bar,
            coverage_gaps=coverage_gaps,
            diagnosis_summary=diagnosis_summary,
            selected_slices=selected_slices,
            slot_bindings=slot_bindings,
            selected_ups=selected_ups,
            selected_aps=selected_aps,
            relevant_cals=relevant_cals,
            verification_gate=verification_gate,
        )

        return DesignKit(
            kit_id=f"kit-{slugify(source_verdict_id or target_name or resolved_archetypes[0])}",
            compiled_at=now_iso(),
            mode=mode,
            target=final_target,
            source_verdict_id=source_verdict_id,
            baseline_score=baseline_score,
            target_score_bar=quality_bar,
            archetypes=resolved_archetypes,
            expectation=expectation.model_dump(),
            diagnosis_summary=diagnosis_summary,
            prescribed_slices=[s.model_dump() for s in selected_slices],
            coverage_gaps=coverage_gaps,
            slot_bindings=slot_bindings,
            guardrails={"upgrade_patterns": selected_ups, "anti_patterns": selected_aps},
            calibrations=relevant_cals,
            verification_gate=verification_gate,
            estimated_tokens=estimate_tokens(markdown),
            markdown=markdown,
        )

    def _render_markdown(self, **ctx: Any) -> str:
        arch_map = ctx["arch_map"]
        expectation = ctx["expectation"]
        arch_names = ", ".join(f"{arch_map[a].name} (`{a}`)" for a in ctx["resolved_archetypes"])
        lines: list[str] = [
            f"# Implementation Design Kit · {ctx['final_target']}",
            f"- **模式**: {'走查整改升维 (Audit Transform)' if ctx['mode'] == 'audit-transform' else '新页面构建 (Greenfield)'}",
            f"- **目标原型**: {arch_names}",
            f"- **审美与期望契约**: {expectation.name} (`{expectation.id}`) — {expectation.aesthetic_direction}",
        ]
        if ctx["baseline_score"] is not None:
            lines.append(f"- **当前基线**: `{ctx['baseline_score']} / 100` → **目标达标线**: `≥ {ctx['quality_bar']}`")
        lines.append("")

        sec = 1
        if ctx["coverage_gaps"]:
            lines.append(f"## {sec}. 品类覆盖缺口警告（严禁跨品类凑数）")
            for gap in ctx["coverage_gaps"]:
                lines.append(f"- **[GAP `{gap.archetype}`]** {gap.reason} 建议：{gap.action}")
            lines.append("")
            sec += 1

        if ctx["diagnosis_summary"]:
            lines.append(f"## {sec}. 必须消灭的短板（按严重度排序）")
            for item in ctx["diagnosis_summary"][:6]:
                ref_txt = f" → 升维 `{item['upgrade_ref']}` ({item['upgrade_title']})" if item["upgrade_ref"] else ""
                lines.append(f"- **[{item['severity']}] {item['dimension']} {item['dimension_name']} ({item['score']}分)**: {item['symptom']}{ref_txt}")
            lines.append("")
            sec += 1

        lines.append(f"## {sec}. 处方级黄金切片（可执行布局/Token/原语 · 严格去皮囊）")
        if not ctx["selected_slices"]:
            lines.append("- 当前无匹配目标原型的干净切片。请先补采对应品类标杆，或仅按下方期望契约与护栏实现。")
            lines.append("")
        else:
            for idx, sl in enumerate(ctx["selected_slices"], 1):
                rec = sl.transfer_recipe
                lines.append(f"### 切片 {idx} · {sl.title} (`{sl.id}` · 切面 `{sl.lens}` · 来源 `{sl.subject_name or sl.subject_id}`)")
                lines.append(f"- **为何采用**: {sl.why_golden}")
                if rec.layout_spec:
                    ls = rec.layout_spec
                    lines.append(f"- **布局骨架**: `max-width:{ls.max_width_px}px` | Desktop: `{ls.desktop_grid}` | Mobile: `{ls.mobile_stack}`")
                if rec.token_scale:
                    ts = rec.token_scale
                    lines.append(f"- **物理 Token 阶梯**: 字阶比 `{ts.heading_body_ratio}` | `{ts.type_scale_px}` | 间距 `{ts.spacing_step_px}` | 描边 `{ts.hairline_border}`")
                if rec.motion:
                    lines.append(f"- **动效物理参数**: {'; '.join(rec.motion[:2])}")
                sl_bindings = [b for b in ctx["slot_bindings"] if b.slice_id == sl.id]
                if sl_bindings:
                    lines.append("- **业务槽位绑定**:")
                    for b in sl_bindings:
                        lines.append(f"  - `{b.slot_id}`: {b.bound_content}")
                lines.append(f"- **DO NOT COPY 红线**: {'；'.join(sl.do_not_copy)}")
                prim = self._read_primitive_snippet(rec.primitive_ref)
                if prim:
                    lang, snippet = prim
                    lines.append(f"- **可移植代码原语 (`{rec.primitive_ref}`)**:")
                    lines.append(f"```{lang}")
                    lines.append(snippet)
                    lines.append("```")
                lines.append("")
        sec += 1

        lines.append(f"## {sec}. 用户期望红线（必须满足 / 严禁触碰）")
        for mh in expectation.must_have_signals[:4]:
            lines.append(f"- **[MUST-HAVE `{mh.id}`]** {mh.text}")
        for ht in expectation.hard_taboos[:4]:
            lines.append(f"- **[HARD-TABOO `{ht.id}`]** {ht.text}")
        lines.append("")
        sec += 1

        lines.append(f"## {sec}. 注入护栏（严格 Top-6 预算防稀释）")
        if ctx["selected_ups"]:
            lines.append("**表达升维（禁止退回平庸默认）**：")
            for u in ctx["selected_ups"]:
                lines.append(f"- `{u['id']}` **{u['title']}**: 弃用「{u['mediocre_default']}」→ 改为「{u['upgraded_expression']}」")
        if ctx["selected_aps"]:
            lines.append("**避坑反模式**：")
            for a in ctx["selected_aps"]:
                lines.append(f"- `{a['id']}` **{a['title']}**: {a['fix_direction']}")
        lines.append("")
        sec += 1

        if ctx["relevant_cals"]:
            lines.append(f"## {sec}. 人类审美校准偏好（最高优先级）")
            for c in ctx["relevant_cals"]:
                lines.append(f"- **[{c['dimension']} · {c['direction']}]** {c['note']}")
            lines.append("")
            sec += 1

        lines.append(f"## {sec}. 零泄题验收门禁")
        lines.extend(ctx["verification_gate"])
        return "\n".join(lines).strip() + "\n"
