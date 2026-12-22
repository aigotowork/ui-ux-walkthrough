#!/usr/bin/env python3
"""Golden Slice Registry & Implementation Design Kit Compiler (v2).

Enforces three hard methodological contracts:
1. Strict Archetype Isolation: never backfill a workbench/gallery Kit with
   marketing-site slices. Missing categories emit explicit `coverage_gaps`.
2. Clean-Only & Executable Engineering Payloads: every eligible slice must have
   `quality_status == 'clean'` and real `layout_spec` (CSS grid/stack/slots),
   `token_scale` (ratios/scales), and optional portable code `primitive_ref`.
3. Explicit Slot Binding: binds each slice's structural slots to the target
   product's real business content while enforcing DO-NOT-COPY redlines.
"""

from __future__ import annotations

import argparse
import fcntl
import json
import math
import os
import re
import sys
import tempfile
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

try:
    from PIL import Image  # type: ignore
except ImportError:  # pragma: no cover
    Image = None

SCRIPTS_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPTS_DIR.parent
JUDGMENT_DIR = ROOT_DIR / "judgment"
DATA_DIR = ROOT_DIR
SLICES_DIR = ROOT_DIR / "slices"
SLICES_PATH = SLICES_DIR / "slices.json"
CROPS_DIR = SLICES_DIR / "crops"
LOCK_PATH = SLICES_DIR / ".slices.lock"

if str(JUDGMENT_DIR) not in sys.path:
    sys.path.insert(0, str(JUDGMENT_DIR))

import engine  # noqa: E402

VALID_LENSES = frozenset({"layout", "visual", "motion", "flows", "copy", "polish"})
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
MAX_GUARDRAILS_PER_KIND = 6
MAX_PRIMITIVE_LINES = 60


def _now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _slugify(raw: str) -> str:
    text = re.sub(r"[^a-z0-9]+", "-", str(raw or "").lower()).strip("-")
    return text[:64] or "slice"


def _estimate_tokens(text: str) -> int:
    """Rough mixed CJK/ASCII token estimate (~1.5 chars/token for CJK, ~4 for ASCII)."""
    if not text:
        return 0
    cjk = sum(1 for ch in text if "\u4e00" <= ch <= "\u9fff")
    other = len(text) - cjk
    return max(1, int(math.ceil(cjk / 1.5 + other / 4.0)))


@contextmanager
def _slice_lock(lock_path: Path = LOCK_PATH) -> Iterator[None]:
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    with lock_path.open("a+", encoding="utf-8") as fh:
        fcntl.flock(fh.fileno(), fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(fh.fileno(), fcntl.LOCK_UN)


def _atomic_write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    fd, tmp_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(text)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp_name, path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def load_slices_doc(root_dir: Path = ROOT_DIR) -> dict[str, Any]:
    path = root_dir / "slices" / "slices.json"
    if not path.exists():
        return {"schema_version": 2, "slices": []}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("slices"), list):
            return data
    except (OSError, json.JSONDecodeError):
        pass
    return {"schema_version": 2, "slices": []}


def _read_primitive_snippet(primitive_ref: str | None, root_dir: Path) -> tuple[str, str] | None:
    """Load a compact portable code primitive (<=40 non-comment lines) safely from within root_dir."""
    if not primitive_ref:
        return None
    cand = (root_dir / primitive_ref).resolve()
    try:
        cand.relative_to(root_dir.resolve())
    except ValueError:
        return None
    if not cand.exists() or not cand.is_file():
        return None
    raw = cand.read_text(encoding="utf-8")
    # Strip leading block comment header to keep Design Kit token-dense
    raw = re.sub(r"^\s*/\*[\s\S]*?\*/\s*", "", raw, count=1)
    lines = [ln for ln in raw.splitlines() if ln.strip()]
    lang = cand.suffix.lstrip(".") or "text"
    snippet = "\n".join(lines[:40])
    return lang, snippet


def _crop_subject_band(
    subject_dir: Path,
    canvas_width: float,
    bbox: dict[str, Any],
    out_path: Path,
) -> bool:
    """Crop the exact 1:1 band bbox from subject's full-desktop.jpg using Pillow."""
    if Image is None:
        return False
    src = subject_dir / "media" / "full-desktop.jpg"
    if not src.exists():
        src = subject_dir / "media" / "hero-desktop.jpg"
    if not src.exists():
        return False
    try:
        with Image.open(src) as im:
            iw, ih = im.size
            scale = iw / float(canvas_width or iw)
            x1 = max(0, min(iw - 1, int(round(float(bbox.get("x", 0)) * scale))))
            y1 = max(0, min(ih - 1, int(round(float(bbox.get("y", 0)) * scale))))
            x2 = max(x1 + 1, min(iw, int(round((float(bbox.get("x", 0)) + float(bbox.get("width", iw))) * scale))))
            y2 = max(y1 + 1, min(ih, int(round((float(bbox.get("y", 0)) + float(bbox.get("height", 400))) * scale))))
            if y2 - y1 > 1600:
                y2 = y1 + 1600
            cropped = im.crop((x1, y1, x2, y2))
            if cropped.width > 960:
                ratio = 960 / float(cropped.width)
                cropped = cropped.resize((960, max(1, int(cropped.height * ratio))), Image.Resampling.LANCZOS)
            out_path.parent.mkdir(parents=True, exist_ok=True)
            cropped.convert("RGB").save(out_path, format="JPEG", quality=86, optimize=True)
            return True
    except Exception:
        return False


def _humanize_anim(raw: str) -> str:
    parts = str(raw or "").split("__")
    clean = parts[-1] if len(parts) >= 3 else str(raw or "")
    return re.sub(r"^waapi-animation$", "WAAPI transition", clean, flags=re.I)


def extract_golden_slice(
    *,
    subject_id: str,
    band_id: str,
    title: str,
    lens: str,
    surface_archetypes: list[str],
    why_golden: str,
    solves_patterns: list[str] | None = None,
    do_not_copy: list[str] | None = None,
    tradeoff: str = "",
    slice_id: str | None = None,
    quality_status: str = "clean",
    primitive_ref: str | None = None,
    layout_spec: dict[str, Any] | None = None,
    token_scale: dict[str, Any] | None = None,
    root_dir: Path = ROOT_DIR,
) -> dict[str, Any]:
    """Extract a 1:1 Golden Slice with executable layout/token specs."""
    if lens not in VALID_LENSES:
        raise ValueError(f"Invalid lens '{lens}'. Must be one of {sorted(VALID_LENSES)}")
    if quality_status not in {"clean", "dirty"}:
        raise ValueError("quality_status must be 'clean' or 'dirty'")
    if not title or len(title.strip()) < 2:
        raise ValueError("title must be at least 2 characters")
    if not why_golden or len(why_golden.strip()) < 6:
        raise ValueError("why_golden must be at least 6 characters")
    if not surface_archetypes:
        raise ValueError("At least one surface_archetype is required")

    sdir = root_dir / "subjects" / subject_id
    spath = sdir / "subject.json"
    if not spath.exists():
        raise ValueError(f"Subject '{subject_id}' not found at {spath}")

    subj = json.loads(spath.read_text(encoding="utf-8"))
    layout_path = sdir / str((subj.get("facets") or {}).get("layout") or "facets/layout.json")
    if not layout_path.exists():
        raise ValueError(f"Layout facet missing for subject '{subject_id}'")
    layout = json.loads(layout_path.read_text(encoding="utf-8"))

    bands = (layout.get("root") or {}).get("children") or []
    band = next((b for b in bands if b.get("id") == band_id), None)
    if band is None:
        raise ValueError(f"Band '{band_id}' not found in subject '{subject_id}'")

    bbox = band.get("bbox") or {"x": 0, "y": 0, "width": 1440, "height": 600}
    canvas_w = float((layout.get("canvas") or {}).get("width") or 1440)

    tokens_summary: dict[str, Any] = {}
    visual_rel = (subj.get("facets") or {}).get("visual")
    if visual_rel and (sdir / visual_rel).exists():
        vraw = json.loads((sdir / visual_rel).read_text(encoding="utf-8"))
        st = (vraw.get("style_and_tokens") or {}).get("summary") or {}
        tokens_summary = {
            "polarity": st.get("polarity"),
            "fonts": st.get("font_families") or [],
            "heading_px": st.get("heading_px"),
            "body_px": st.get("body_px"),
            "surfaces": (st.get("surface_colors") or [])[:4],
        }

    motion_tracks: list[str] = []
    motion_rel = (subj.get("facets") or {}).get("motion")
    if motion_rel and (sdir / motion_rel).exists():
        mraw = json.loads((sdir / motion_rel).read_text(encoding="utf-8"))
        for g in (mraw.get("choreography_groups") or [])[:4]:
            name = _humanize_anim(g.get("name", ""))
            stagger = f" · +{g.get('stagger_ms')}ms stagger" if g.get("stagger_ms") else ""
            motion_tracks.append(f"{name} ×{g.get('count', 1)} · {g.get('duration_ms', 0)}ms{stagger}")

    controls_list: list[str] = []
    for ch in (band.get("children") or [])[:8]:
        target = ((ch.get("interactions") or [{}])[0]).get("target") or ""
        if target == f"#{band_id}":
            continue
        label = ch.get("label") or ch.get("type") or "control"
        controls_list.append(f"{label} → {target}" if target else str(label))

    sid = _slugify(slice_id or f"{subject_id}-{band_id}")
    if not SLUG_RE.match(sid):
        sid = _slugify(f"{subject_id}-slice")

    crop_rel = f"crops/{sid}.jpg"
    crop_abs = root_dir / "data" / "slices" / crop_rel
    cropped_ok = _crop_subject_band(sdir, canvas_w, bbox, crop_abs)

    redlines = [
        str(x).strip()
        for x in (do_not_copy or subj.get("do_not_copy") or ["严禁照搬原品牌文案、Logo 与特定行业配色皮肤"])
        if str(x).strip()
    ]
    bw = int(round(float(bbox.get("width", 1200))))
    bh = int(round(float(bbox.get("height", 500))))
    h_px = tokens_summary.get("heading_px") or 36
    b_px = tokens_summary.get("body_px") or 15
    ratio = round(float(h_px) / max(1.0, float(b_px)), 1)

    resolved_layout_spec = layout_spec or {
        "max_width_px": min(1280, max(760, bw)),
        "desktop_grid": f"display: grid; max-width: {min(1280, max(760, bw))}px; margin: 0 auto; gap: 24px;",
        "mobile_stack": "@media (max-width: 768px) { grid-template-columns: 1fr; padding: 24px 16px; }",
        "gap_px": "24px",
        "section_padding_px": "56px 28px",
        "slots": [
            {"id": f"{band_id}_primary", "role": f"{band.get('type', 'Section')} 主内容槽位", "proportion": "100%"},
        ],
    }
    resolved_token_scale = token_scale or {
        "polarity": tokens_summary.get("polarity"),
        "heading_body_ratio": f"{ratio}:1 ({h_px}px / {b_px}px)",
        "type_scale_px": f"H {h_px}px / Body {b_px}px",
        "spacing_step_px": "8 / 16 / 24 / 48px",
        "radius_scale_px": "8 / 12px",
        "hairline_border": "1px solid var(--line)",
    }

    entry: dict[str, Any] = {
        "id": sid,
        "title": title.strip(),
        "subject_id": subject_id,
        "subject_name": subj.get("name") or subject_id,
        "band_id": band_id,
        "band_type": band.get("type") or "StackSection",
        "lens": lens,
        "surface_archetypes": list(dict.fromkeys(surface_archetypes)),
        "quality_status": quality_status,
        "solves_patterns": list(dict.fromkeys(solves_patterns or [])),
        "why_golden": why_golden.strip(),
        "tradeoff": tradeoff.strip(),
        "do_not_copy": redlines,
        "bbox": {
            "x": round(float(bbox.get("x", 0)), 1),
            "y": round(float(bbox.get("y", 0)), 1),
            "width": round(float(bbox.get("width", 1440)), 1),
            "height": round(float(bbox.get("height", 400)), 1),
        },
        "crop_image": crop_rel if cropped_ok else None,
        "transfer_recipe": {
            "geometry": f"max-width:{resolved_layout_spec['max_width_px']}px · {bw}×{bh}px ({band.get('type', 'Section')})",
            "layout_spec": resolved_layout_spec,
            "token_scale": resolved_token_scale,
            "tokens": tokens_summary,
            "motion": motion_tracks,
            "primitive_ref": primitive_ref,
            "controls": controls_list,
        },
        "created_at": _now_iso(),
        "usage": {"use_count": 0, "last_used_at": None},
    }

    slices_path = root_dir / "slices" / "slices.json"
    lock_path = root_dir / "slices" / ".slices.lock"
    with _slice_lock(lock_path):
        doc = load_slices_doc(root_dir)
        doc["schema_version"] = 2
        existing_idx = next((i for i, s in enumerate(doc["slices"]) if s.get("id") == sid), None)
        if existing_idx is not None:
            entry["usage"] = doc["slices"][existing_idx].get("usage") or entry["usage"]
            doc["slices"][existing_idx] = entry
        else:
            doc["slices"].append(entry)
        _atomic_write_json(slices_path, doc)

    return entry


def _cooldown_penalty(usage: dict[str, Any]) -> float:
    """Time-decayed cooldown penalty (45-day half-life) to prevent aesthetic convergence."""
    count = int(usage.get("use_count") or 0)
    if count <= 0:
        return 0.0
    last_used = usage.get("last_used_at")
    decay = 1.0
    if last_used:
        try:
            dt = datetime.fromisoformat(str(last_used).replace("Z", "+00:00"))
            days = max(0.0, (datetime.now(timezone.utc) - dt).total_seconds() / 86400.0)
            decay = 0.5 ** (days / 45.0)
        except ValueError:
            decay = 1.0
    return round(min(4.0, count * 0.85 * decay), 3)


def _score_slice_match(
    sl: dict[str, Any],
    archetypes: list[str],
    needed_patterns: set[str],
    preferred_lenses: set[str],
) -> float:
    score = 0.0
    slice_patterns = set(sl.get("solves_patterns") or [])
    score += len(slice_patterns & needed_patterns) * 5.0
    slice_archs = set(sl.get("surface_archetypes") or [])
    score += len(slice_archs & set(archetypes)) * 2.5
    if sl.get("lens") in preferred_lenses:
        score += 1.5
    if (sl.get("transfer_recipe") or {}).get("primitive_ref"):
        score += 0.5
    score -= _cooldown_penalty(sl.get("usage") or {})
    return round(score, 3)


def record_slice_usage(slice_ids: list[str], root_dir: Path = ROOT_DIR) -> None:
    if not slice_ids:
        return
    slices_path = root_dir / "slices" / "slices.json"
    lock_path = root_dir / "slices" / ".slices.lock"
    now = _now_iso()
    target_set = set(slice_ids)
    with _slice_lock(lock_path):
        doc = load_slices_doc(root_dir)
        changed = False
        for sl in doc["slices"]:
            if sl.get("id") in target_set:
                usage = sl.setdefault("usage", {"use_count": 0, "last_used_at": None})
                usage["use_count"] = int(usage.get("use_count") or 0) + 1
                usage["last_used_at"] = now
                changed = True
        if changed:
            _atomic_write_json(slices_path, doc)


def compile_design_kit(
    *,
    verdict_id: str | None = None,
    archetypes: list[str] | None = None,
    expectation_id: str | None = None,
    slice_ids: list[str] | None = None,
    max_slices: int = 3,
    target_name: str | None = None,
    slot_bindings_map: dict[str, str] | None = None,
    record_usage: bool = False,
    root_dir: Path = ROOT_DIR,
) -> dict[str, Any]:
    """Compile a compact (<3000 tokens) executable Implementation Design Kit.

    Strictly isolates slices by archetype and quality_status=='clean'.
    Never pads missing categories with mismatched slices; reports `coverage_gaps`.
    """
    judgment_dir = root_dir / "judgment"
    bundle = engine.load_bundle(judgment_dir)
    arch_map = {a["id"]: a for a in bundle["archetypes_doc"]["archetypes"]}
    preset_map = {p["id"]: p for p in bundle["presets_doc"]["presets"]}
    ap_map = {a["id"]: a for a in bundle["anti_doc"]["entries"]}
    up_map = {u["id"]: u for u in bundle["upgrade_doc"]["entries"]}
    dim_map = {d["id"]: d for d in bundle["archetypes_doc"]["dimensions"]}

    mode = "greenfield"
    verdict_raw: dict[str, Any] | None = None
    verdict_summary: dict[str, Any] | None = None
    diagnosis_summary: list[dict[str, Any]] = []
    needed_patterns: set[str] = set()
    preferred_lenses: set[str] = set()
    baseline_score: float | None = None
    quality_bar = 85

    if verdict_id:
        vpath = root_dir / "verdicts" / verdict_id / "verdict.json"
        if not vpath.exists():
            raise ValueError(f"Verdict '{verdict_id}' not found at {vpath}")
        verdict_raw = json.loads(vpath.read_text(encoding="utf-8"))
        _, verdict_summary = engine.check_verdict(vpath, base_dir=judgment_dir, verify_files=False)
        mode = "audit-transform"
        baseline_score = float(verdict_summary.get("weighted_score") or 0.0)
        quality_bar = int(verdict_summary.get("quality_bar") or 85)
        if not archetypes:
            archetypes = list(verdict_raw.get("archetypes") or [])
        if not expectation_id:
            expectation_id = verdict_raw.get("expectation_id")
        if not target_name:
            target_name = verdict_raw.get("target") or verdict_id

        dim_scores = {d["id"]: d for d in (verdict_raw.get("dimension_scores") or []) if isinstance(d, dict)}
        dim_to_lens = {
            "D1": "visual", "D2": "copy", "D3": "layout", "D4": "motion",
            "D5": "layout", "D6": "visual", "D7": "polish", "D8": "flows",
        }
        for mf in verdict_raw.get("mediocrity_findings") or []:
            did = mf.get("dimension", "D3")
            dscore = int((dim_scores.get(did) or {}).get("score", 75))
            sev = "P0" if dscore < 60 else "P1" if dscore <= 74 else "P2"
            ref = mf.get("upgrade_ref")
            if ref:
                needed_patterns.add(ref)
            if did in dim_to_lens:
                preferred_lenses.add(dim_to_lens[did])
            diagnosis_summary.append({
                "severity": sev,
                "dimension": did,
                "dimension_name": (dim_map.get(did) or {}).get("name", did),
                "score": dscore,
                "symptom": mf.get("symptom", ""),
                "upgrade_ref": ref or "",
                "upgrade_title": (up_map.get(ref) or ap_map.get(ref) or {}).get("title", ref or ""),
            })
        diagnosis_summary.sort(key=lambda x: x["score"])

    resolved_archetypes = [a for a in (archetypes or ["product-launch-site"]) if a in arch_map]
    if not resolved_archetypes:
        resolved_archetypes = ["product-launch-site"]
    target_arch_set = set(resolved_archetypes)

    resolved_exp_id = expectation_id if expectation_id in preset_map else "editorial-light-craft"
    expectation = preset_map[resolved_exp_id]
    final_target = target_name or " + ".join(arch_map[a]["name"] for a in resolved_archetypes)

    all_slices = load_slices_doc(root_dir).get("slices") or []
    coverage_gaps: list[dict[str, str]] = []

    if slice_ids:
        slice_by_id = {s["id"]: s for s in all_slices}
        selected_slices = [slice_by_id[sid] for sid in slice_ids if sid in slice_by_id]
    else:
        # HARD CONTRACT: only clean slices whose surface_archetypes intersect target archetypes
        eligible = [
            s for s in all_slices
            if s.get("quality_status", "clean") == "clean"
            and bool(set(s.get("surface_archetypes") or []) & target_arch_set)
        ]
        scored = [
            (_score_slice_match(s, resolved_archetypes, needed_patterns, preferred_lenses), s)
            for s in eligible
        ]
        scored.sort(key=lambda pair: (-pair[0], pair[1]["id"]))
        selected_slices = []
        used_lenses: set[str] = set()
        for sc, sl in scored:
            if len(selected_slices) >= max_slices:
                break
            if sl["lens"] not in used_lenses or len(scored) <= max_slices:
                selected_slices.append(sl)
                used_lenses.add(sl["lens"])
        for sc, sl in scored:
            if len(selected_slices) >= max_slices:
                break
            if sl not in selected_slices:
                selected_slices.append(sl)

        for aid in resolved_archetypes:
            matching = [s for s in eligible if aid in (s.get("surface_archetypes") or [])]
            if not matching:
                benchmarks = ", ".join((arch_map[aid].get("benchmarks") or [])[:3])
                coverage_gaps.append({
                    "archetype": aid,
                    "reason": f"切片池缺少 `{aid}` ({arch_map[aid]['name']}) 的干净标杆切片（严格品类隔离：拒绝用官网切片凑数）。",
                    "action": f"先用 capture_dissection.mjs 实采同类标杆（如 {benchmarks}）并提取黄金切片后再编译。",
                })

    if record_usage and selected_slices:
        record_slice_usage([s["id"] for s in selected_slices], root_dir=root_dir)

    # Build explicit slot bindings for every prescribed slice
    bindings_input = slot_bindings_map or {}
    slot_bindings: list[dict[str, str]] = []
    for sl in selected_slices:
        lspec = (sl.get("transfer_recipe") or {}).get("layout_spec") or {}
        for slot in lspec.get("slots") or []:
            sid_key = f"{sl['id']}.{slot['id']}"
            bound = bindings_input.get(sid_key) or bindings_input.get(slot["id"]) or f"[待绑定 {final_target} 对应内容：{slot['role']}]"
            slot_bindings.append({
                "slice_id": sl["id"],
                "slot_id": slot["id"],
                "role": slot["role"],
                "bound_content": bound,
            })

    up_ids: list[str] = []
    ap_ids: list[str] = []
    for ref in needed_patterns:
        if ref in up_map and ref not in up_ids:
            up_ids.append(ref)
        elif ref in ap_map and ref not in ap_ids:
            ap_ids.append(ref)
    for sl in selected_slices:
        for ref in sl.get("solves_patterns") or []:
            if ref in up_map and ref not in up_ids:
                up_ids.append(ref)
            elif ref in ap_map and ref not in ap_ids:
                ap_ids.append(ref)
    for aid in resolved_archetypes:
        for ref in arch_map[aid].get("default_upgrades") or []:
            if ref in up_map and ref not in up_ids:
                up_ids.append(ref)
        for ref in arch_map[aid].get("mandatory_anti_patterns") or []:
            if ref in ap_map and ref not in ap_ids:
                ap_ids.append(ref)

    selected_ups = [
        {
            "id": uid,
            "title": up_map[uid]["title"],
            "mediocre_default": up_map[uid]["mediocre_default"],
            "upgraded_expression": up_map[uid]["upgraded_expression"],
        }
        for uid in up_ids[:MAX_GUARDRAILS_PER_KIND]
    ]
    selected_aps = [
        {
            "id": aid,
            "title": ap_map[aid]["title"],
            "observable_signal": ap_map[aid]["observable_signal"],
            "fix_direction": ap_map[aid]["fix_direction"],
        }
        for aid in ap_ids[:MAX_GUARDRAILS_PER_KIND]
    ]

    arch_set = set(resolved_archetypes)
    relevant_cals = [
        c for c in (bundle.get("calibrations") or [])
        if "*" in (c.get("archetypes") or ["*"]) or bool(set(c.get("archetypes") or []) & arch_set)
    ][-6:]

    verification_gate = [
        "1. 一次成型工程底线（写代码时直接达标，避免首轮 P1）：所有可滚动 `<pre>`/`<code>` 容器必须加 `tabindex=\"0\"`；页面必须内联 `<link rel=\"icon\" href=\"data:image/svg+xml,...\">` 消除 404；正文字号 `>=12px` 且对比度 `>=4.5:1`；严禁使用 `01 / 02 /` 章节编号眉标；`<=620px` 窄容器内代码 Diff 与影响清单必须纵向堆叠（上代码下清单），严禁二次左右分栏截断行尾注释。",
        "2. 工程与探针零硬伤：`ux.py probe <target_url>` hard_defects = 0，双视口 1440×900 & 390×844 均 0px 横向溢出、移动触控 ≥44px、运行期 0 JS 报错。",
        "3. 零泄题双隔离盲审：新派发隔离盲审 Agent（只给 URL、用户目标与通用方法论，严禁透露本实现包内容）产出裁决。",
        f"4. 量化达标线：运行 `python3 judgment/engine.py check-verdict <new_verdict.json> --verify-files`，目标综合分 ≥ {quality_bar} 且平庸项清零"
        + (f"；并运行 `python3 judgment/engine.py diff data/verdicts/{verdict_id}/verdict.json <new_verdict.json>` 核验无回归。" if verdict_id else "。"),
    ]

    arch_names = ", ".join(f"{arch_map[a]['name']} (`{a}`)" for a in resolved_archetypes)
    md_lines: list[str] = [
        f"# Implementation Design Kit · {final_target}",
        f"- **模式**: {'走查整改升维 (Audit Transform)' if mode == 'audit-transform' else '新页面构建 (Greenfield)'}",
        f"- **目标原型**: {arch_names}",
        f"- **审美与期望契约**: {expectation['name']} (`{resolved_exp_id}`) — {expectation['aesthetic_direction']}",
    ]
    if baseline_score is not None:
        md_lines.append(f"- **当前基线**: `{baseline_score} / 100` → **目标达标线**: `≥ {quality_bar}`")
    md_lines.append("")

    sec_n = 1
    if coverage_gaps:
        md_lines.append(f"## {sec_n}. 品类覆盖缺口警告（严禁跨品类凑数）")
        for gap in coverage_gaps:
            md_lines.append(f"- **[GAP `{gap['archetype']}`]** {gap['reason']} 建议：{gap['action']}")
        md_lines.append("")
        sec_n += 1

    if diagnosis_summary:
        md_lines.append(f"## {sec_n}. 必须消灭的短板（按严重度排序）")
        for item in diagnosis_summary[:6]:
            ref_txt = f" → 升维 `{item['upgrade_ref']}` ({item['upgrade_title']})" if item["upgrade_ref"] else ""
            md_lines.append(f"- **[{item['severity']}] {item['dimension']} {item['dimension_name']} ({item['score']}分)**: {item['symptom']}{ref_txt}")
        md_lines.append("")
        sec_n += 1

    md_lines.append(f"## {sec_n}. 处方级黄金切片（可执行布局/Token/原语 · 严格去皮囊）")
    if not selected_slices:
        md_lines.append("- 当前无匹配目标原型的干净切片。请先补采对应品类标杆，或仅按下方期望契约与护栏实现。")
        md_lines.append("")
    else:
        for idx, sl in enumerate(selected_slices, 1):
            rec = sl.get("transfer_recipe") or {}
            lspec = rec.get("layout_spec") or {}
            tscale = rec.get("token_scale") or {}
            md_lines.append(f"### 切片 {idx} · {sl['title']} (`{sl['id']}` · 切面 `{sl['lens']}` · 来源 `{sl.get('subject_name', sl['subject_id'])}`)")
            md_lines.append(f"- **为何采用**: {sl['why_golden']}")
            if lspec:
                md_lines.append(f"- **布局骨架**: `max-width:{lspec.get('max_width_px')}px` | Desktop: `{lspec.get('desktop_grid')}` | Mobile: `{lspec.get('mobile_stack')}`")
            if tscale:
                md_lines.append(
                    f"- **物理 Token 阶梯**: 字阶比 `{tscale.get('heading_body_ratio', '-')}` | "
                    f"`{tscale.get('type_scale_px', '-')}` | 间距 `{tscale.get('spacing_step_px', '-')}` | "
                    f"描边 `{tscale.get('hairline_border', '-')}`"
                )
            if rec.get("motion"):
                md_lines.append(f"- **动效物理参数**: {'; '.join(rec['motion'][:2])}")
            sl_bindings = [b for b in slot_bindings if b["slice_id"] == sl["id"]]
            if sl_bindings:
                md_lines.append("- **业务槽位绑定**:")
                for b in sl_bindings:
                    md_lines.append(f"  - `{b['slot_id']}`: {b['bound_content']}")
            md_lines.append(f"- **DO NOT COPY 红线**: {'；'.join(sl.get('do_not_copy') or [])}")
            prim = _read_primitive_snippet(rec.get("primitive_ref"), root_dir)
            if prim:
                lang, snippet = prim
                md_lines.append(f"- **可移植代码原语 (`{rec['primitive_ref']}`)**:")
                md_lines.append(f"```{lang}")
                md_lines.append(snippet)
                md_lines.append("```")
            md_lines.append("")
    sec_n += 1

    md_lines.append(f"## {sec_n}. 用户期望红线（必须满足 / 严禁触碰）")
    for mh in (expectation.get("must_have_signals") or [])[:4]:
        md_lines.append(f"- **[MUST-HAVE `{mh['id']}`]** {mh['text']}")
    for ht in (expectation.get("hard_taboos") or [])[:4]:
        md_lines.append(f"- **[HARD-TABOO `{ht['id']}`]** {ht['text']}")
    md_lines.append("")
    sec_n += 1

    md_lines.append(f"## {sec_n}. 注入护栏（严格 Top-6 预算防稀释）")
    if selected_ups:
        md_lines.append("**表达升维（禁止退回平庸默认）**：")
        for u in selected_ups:
            md_lines.append(f"- `{u['id']}` **{u['title']}**: 弃用「{u['mediocre_default']}」→ 改为「{u['upgraded_expression']}」")
    if selected_aps:
        md_lines.append("**避坑反模式**：")
        for a in selected_aps:
            md_lines.append(f"- `{a['id']}` **{a['title']}**: {a['fix_direction']}")
    md_lines.append("")
    sec_n += 1

    if relevant_cals:
        md_lines.append(f"## {sec_n}. 人类审美校准偏好（最高优先级）")
        for c in relevant_cals:
            md_lines.append(f"- **[{c.get('dimension')} · {c.get('direction')}]** {c.get('note')}")
        md_lines.append("")
        sec_n += 1

    md_lines.append(f"## {sec_n}. 零泄题验收门禁")
    md_lines.extend(verification_gate)

    markdown = "\n".join(md_lines).strip() + "\n"
    est_tokens = _estimate_tokens(markdown)

    return {
        "schema_version": 2,
        "kit_id": f"kit-{_slugify(verdict_id or target_name or resolved_archetypes[0])}",
        "compiled_at": _now_iso(),
        "mode": mode,
        "target": final_target,
        "source_verdict_id": verdict_id,
        "baseline_score": baseline_score,
        "target_score_bar": quality_bar,
        "archetypes": resolved_archetypes,
        "expectation": {
            "id": resolved_exp_id,
            "name": expectation["name"],
            "aesthetic_direction": expectation["aesthetic_direction"],
            "must_have_signals": expectation.get("must_have_signals") or [],
            "hard_taboos": expectation.get("hard_taboos") or [],
        },
        "diagnosis_summary": diagnosis_summary,
        "prescribed_slices": selected_slices,
        "coverage_gaps": coverage_gaps,
        "slot_bindings": slot_bindings,
        "guardrails": {
            "upgrade_patterns": selected_ups,
            "anti_patterns": selected_aps,
        },
        "calibrations": relevant_cals,
        "verification_gate": verification_gate,
        "estimated_tokens": est_tokens,
        "markdown": markdown,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Golden Slice Registry & Design Kit Compiler (v2)")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_list = sub.add_parser("list-slices", help="List all Golden Slices")
    p_list.add_argument("--json", action="store_true")

    p_ext = sub.add_parser("extract-slice", help="Extract a 1:1 Golden Slice from a subject band")
    p_ext.add_argument("--subject", required=True)
    p_ext.add_argument("--band", required=True)
    p_ext.add_argument("--title", required=True)
    p_ext.add_argument("--lens", required=True, choices=sorted(VALID_LENSES))
    p_ext.add_argument("--archetype", action="append", required=True)
    p_ext.add_argument("--why", required=True)
    p_ext.add_argument("--solves", action="append", default=[])
    p_ext.add_argument("--do-not-copy", action="append", default=[])
    p_ext.add_argument("--tradeoff", default="")
    p_ext.add_argument("--primitive", default=None)
    p_ext.add_argument("--quality", choices=["clean", "dirty"], default="clean")
    p_ext.add_argument("--id", dest="slice_id", default=None)

    p_comp = sub.add_parser("compile", help="Compile a compact Implementation Design Kit")
    p_comp.add_argument("--verdict", default=None, help="Verdict slug under data/verdicts/")
    p_comp.add_argument("--archetype", action="append", default=None)
    p_comp.add_argument("--expectation", default=None)
    p_comp.add_argument("--slice", action="append", dest="slices", default=None)
    p_comp.add_argument("--max-slices", type=int, default=3)
    p_comp.add_argument("--target", default=None)
    p_comp.add_argument("--slot-bindings", type=Path, default=None, help="Optional JSON file mapping slot_id -> bound business text")
    p_comp.add_argument("--record-usage", action="store_true")
    p_comp.add_argument("--format", choices=["md", "json"], default="md")
    p_comp.add_argument("--out", type=Path, default=None)

    args = parser.parse_args()

    if args.cmd == "list-slices":
        doc = load_slices_doc()
        if args.json:
            print(json.dumps(doc, ensure_ascii=False, indent=2))
        else:
            for s in doc["slices"]:
                print(f"{s['id']:34s} [{s['lens']:6s}] [{s.get('quality_status','clean'):5s}] {s['title']} (uses={s['usage']['use_count']})")
        return 0

    if args.cmd == "extract-slice":
        entry = extract_golden_slice(
            subject_id=args.subject,
            band_id=args.band,
            title=args.title,
            lens=args.lens,
            surface_archetypes=args.archetype,
            why_golden=args.why,
            solves_patterns=args.solves,
            do_not_copy=args.do_not_copy or None,
            tradeoff=args.tradeoff,
            primitive_ref=args.primitive,
            quality_status=args.quality,
            slice_id=args.slice_id,
        )
        print(json.dumps(entry, ensure_ascii=False, indent=2))
        return 0

    if args.cmd == "compile":
        bindings_map = None
        if args.slot_bindings:
            bindings_map = json.loads(args.slot_bindings.read_text(encoding="utf-8"))
        kit = compile_design_kit(
            verdict_id=args.verdict,
            archetypes=args.archetype,
            expectation_id=args.expectation,
            slice_ids=args.slices,
            max_slices=args.max_slices,
            target_name=args.target,
            slot_bindings_map=bindings_map,
            record_usage=args.record_usage,
        )
        out_text = json.dumps(kit, ensure_ascii=False, indent=2) + "\n" if args.format == "json" else kit["markdown"]
        if args.out:
            args.out.parent.mkdir(parents=True, exist_ok=True)
            args.out.write_text(out_text, encoding="utf-8")
            print(f"Compiled {kit['kit_id']} -> {args.out} (~{kit['estimated_tokens']} tokens, {len(kit['prescribed_slices'])} slices, {len(kit['coverage_gaps'])} gaps)")
        else:
            print(out_text)
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
