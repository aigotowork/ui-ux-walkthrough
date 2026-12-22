#!/usr/bin/env python3
"""Visual baseline fidelity verifier for ui-ux-walkthrough (Module M3).

Implements the exact VisualContract comparison_eligibility contract:
  - ONLY `role == "baseline"` bindings with non-empty `decision_ref`,
    non-empty `criteria`, and exact `(scene, region, viewport, variant)` match
    against an I-frame (`keyframe`) or P-frame (`delta`) — NEVER a T-frame
    (`waypoint`) — are `comparable`.
  - `inspiration` / `asset` bindings or incomplete baselines are `unassessed`.
  - Valid baselines with no matching I/P frame scope are `out_of_scope`.

Never modifies `ux-scene-graph.yaml` or writes generated images into `preview_image`.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from _yaml_util import load_doc  # noqa: E402

SCHEMA_VERSION = "1.0"
VIEWPORT_RE = re.compile(r"^[1-9]\d{2,4}x[1-9]\d{2,4}$")
MANAGED_IMPECCABLE_BIN = Path.home() / ".local" / "share" / "design-engines" / "impeccable" / "impeccable"
LEGACY_IMPECCABLE_BIN = Path(__file__).resolve().parent.parent.parent / ".sketches" / "impeccable" / "target" / "release" / "impeccable"
DEFAULT_IMPECCABLE_BIN = MANAGED_IMPECCABLE_BIN

try:
    from PIL import Image, ImageChops, ImageStat  # type: ignore
except ImportError:
    Image = None  # type: ignore
    ImageChops = None  # type: ignore
    ImageStat = None  # type: ignore


def discover_impeccable_bin() -> Path | None:
    """Locate optional impeccable binary using managed-first priority order."""
    for env_key in ("DESIGN_ENGINE_IMPECCABLE_BIN", "GENIMAGES_IMPECCABLE_BIN"):
        raw = os.environ.get(env_key, "").strip()
        if raw:
            p = Path(raw).expanduser()
            if p.is_file():
                return p
    managed = Path.home() / ".local" / "share" / "design-engines" / "impeccable" / "impeccable"
    if managed.is_file():
        return managed
    found = shutil.which("impeccable")
    if found:
        return Path(found)
    if LEGACY_IMPECCABLE_BIN.is_file():
        return LEGACY_IMPECCABLE_BIN
    return None


def _normalize_scope(raw: Any) -> dict[str, str] | None:
    if not isinstance(raw, dict):
        return None
    scene = str(raw.get("scene", "")).strip()
    region = str(raw.get("region", "")).strip()
    viewport = str(raw.get("viewport", "")).strip()
    variant = str(raw.get("variant", "default")).strip() or "default"
    if not scene or not region or not VIEWPORT_RE.match(viewport):
        return None
    return {
        "scene": scene,
        "region": region,
        "viewport": viewport,
        "variant": variant,
    }


def _extract_binding_path(binding: dict[str, Any]) -> str:
    src = binding.get("source") if isinstance(binding.get("source"), dict) else {}
    return str(src.get("path") or binding.get("path") or "").strip()


def _resolve_existing_path(raw_path: str, search_roots: list[Path]) -> Path | None:
    if not raw_path:
        return None
    p = Path(raw_path)
    if p.is_absolute():
        return p if p.is_file() else None
    for root in search_roots:
        candidate = (root / p).resolve()
        if candidate.is_file():
            return candidate
    return None


def _resolve_frame_viewports(frames: list[dict[str, Any]]) -> dict[str, str]:
    """Resolve effective viewport for keyframes and delta frames via base_frame_id."""
    by_id = {f["frame_id"]: f for f in frames if isinstance(f, dict) and isinstance(f.get("frame_id"), str)}
    resolved: dict[str, str] = {}
    for fid, frame in by_id.items():
        cur: dict[str, Any] | None = frame
        seen: set[str] = set()
        vp = ""
        while cur is not None:
            if cur.get("viewport"):
                vp = str(cur["viewport"]).strip()
                break
            base_id = cur.get("base_frame_id")
            if not isinstance(base_id, str) or base_id in seen or base_id not in by_id:
                break
            seen.add(base_id)
            cur = by_id[base_id]
        if vp:
            resolved[fid] = vp
    return resolved


def _observed_frame_scope(frame: dict[str, Any], viewport: str) -> dict[str, str] | None:
    scene = str(frame.get("scene_id", "")).strip()
    region = str(frame.get("region") or frame.get("focus_scope") or "full_page").strip()
    variant = str(frame.get("variant") or "default").strip() or "default"
    if not scene or not region or not VIEWPORT_RE.match(viewport):
        return None
    return {
        "scene": scene,
        "region": region,
        "viewport": viewport,
        "variant": variant,
    }


def _read_image_dimensions_stdlib(path: Path) -> tuple[int, int] | None:
    """Pure-Python header parser for PNG, GIF, JPEG, and WebP dimensions."""
    try:
        data = path.read_bytes()
    except OSError:
        return None
    # PNG
    if len(data) >= 24 and data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR":
        w, h = struct.unpack(">II", data[16:24])
        return int(w), int(h)
    # GIF
    if len(data) >= 10 and data[:6] in (b"GIF87a", b"GIF89a"):
        w, h = struct.unpack("<HH", data[6:10])
        return int(w), int(h)
    # WebP
    if len(data) >= 30 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        chunk = data[12:16]
        if chunk == b"VP8X" and len(data) >= 30:
            w = 1 + int.from_bytes(data[24:27], "little")
            h = 1 + int.from_bytes(data[27:30], "little")
            return w, h
        if chunk == b"VP8 " and len(data) >= 30:
            w, h = struct.unpack("<HH", data[26:30])
            return w & 0x3FFF, h & 0x3FFF
        if chunk == b"VP8L" and len(data) >= 25:
            bits = struct.unpack("<I", data[21:25])[0]
            return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    # JPEG
    if len(data) >= 4 and data[:2] == b"\xff\xd8":
        idx = 2
        while idx + 9 < len(data):
            if data[idx] != 0xFF:
                break
            marker = data[idx + 1]
            idx += 2
            if marker in (0xD8, 0xD9, 0x01) or (0xD0 <= marker <= 0xD7):
                continue
            if idx + 2 > len(data):
                break
            seg_len = struct.unpack(">H", data[idx:idx + 2])[0]
            if marker in (0xC0, 0xC1, 0xC2, 0xC3) and idx + 7 < len(data):
                h, w = struct.unpack(">HH", data[idx + 3:idx + 7])
                return int(w), int(h)
            idx += seg_len
    return None


def _get_image_dimensions(path: Path) -> tuple[int, int] | None:
    if Image is not None:
        try:
            with Image.open(path) as img:
                return int(img.size[0]), int(img.size[1])
        except OSError:
            pass
    return _read_image_dimensions_stdlib(path)


def _normalize_dpr_pair(
    baseline_path: Path,
    observed_path: Path,
    tmp_dir: Path,
) -> tuple[Path, Path, dict[str, Any]]:
    """Downscale the larger image when aspect ratios match within 2% (same-AR DPR normalization)."""
    comp_dim = _get_image_dimensions(baseline_path)
    actual_dim = _get_image_dimensions(observed_path)
    if not comp_dim or not actual_dim:
        return baseline_path, observed_path, {}
    cw, ch = comp_dim
    aw, ah = actual_dim
    if cw <= 0 or ch <= 0 or aw <= 0 or ah <= 0 or (cw == aw and ch == ah):
        return baseline_path, observed_path, {}
    comp_ar = cw / ch
    actual_ar = aw / ah
    if abs(comp_ar - actual_ar) / comp_ar > 0.02:
        return baseline_path, observed_path, {}
    if Image is None:
        return baseline_path, observed_path, {}

    resampling = getattr(Image, "Resampling", Image).LANCZOS
    if (cw * ch) >= (aw * ah):
        tw, th = aw, ah
        norm_comp = tmp_dir / "comp-normalized.png"
        with Image.open(baseline_path) as img:
            img.resize((tw, th), resampling).save(norm_comp, format="PNG")
        eff_base, eff_obs = norm_comp, observed_path
    else:
        tw, th = cw, ch
        norm_actual = tmp_dir / "actual-normalized.png"
        with Image.open(observed_path) as img:
            img.resize((tw, th), resampling).save(norm_actual, format="PNG")
        eff_base, eff_obs = baseline_path, norm_actual

    return eff_base, eff_obs, {
        "dpr_normalized": True,
        "original_comp_size": [cw, ch],
        "original_actual_size": [aw, ah],
        "normalized_size": [tw, th],
    }


def _run_impeccable_comp_diff(
    baseline_path: Path,
    observed_path: Path,
    regions: list[dict[str, Any]] | None = None,
) -> dict[str, Any] | None:
    bin_path = discover_impeccable_bin()
    if bin_path is None:
        return None

    with tempfile.TemporaryDirectory(prefix="ux-vdiff-") as tmp:
        tmp_dir = Path(tmp)
        spec_path: Path | None = None
        if regions:
            spec_regions: list[dict[str, Any]] = []
            for r in regions:
                if not isinstance(r, dict):
                    continue
                rid = str(r.get("id") or "").strip()
                kind = str(r.get("kind") or "plate").strip().lower()
                bbox = r.get("bbox")
                if rid and isinstance(bbox, (list, tuple)) and len(bbox) == 4:
                    bx, by, bw, bh = float(bbox[0]), float(bbox[1]), float(bbox[2]), float(bbox[3])
                    reg_entry: dict[str, Any] = {
                        "id": rid,
                        "kind": kind,
                        "box": {"x": bx, "y": by, "w": bw, "h": bh},
                        "note": str(r.get("note") or "").strip() or f"{rid} ({kind} region)",
                    }
                    if kind in {"text", "control", "chrome"} and (bw * bh) >= 0.20:
                        reg_entry["container"] = True
                    spec_regions.append(reg_entry)
            if spec_regions:
                reg_file = tmp_dir / "regions.json"
                reg_file.write_text(json.dumps({"regions": spec_regions}), encoding="utf-8")
                try:
                    spec_proc = subprocess.run(
                        [str(bin_path), "comp-spec", "--comp", str(baseline_path), "--regions", str(reg_file)],
                        cwd=str(tmp_dir),
                        capture_output=True,
                        text=True,
                        timeout=25,
                        check=False,
                    )
                    candidate_spec = tmp_dir / ".impeccable" / "build" / "spec.json"
                    if spec_proc.returncode == 0 and candidate_spec.is_file():
                        spec_path = candidate_spec
                except (OSError, subprocess.SubprocessError):
                    spec_path = None

        cmd = [
            str(bin_path),
            "comp-diff",
            "--comp",
            str(baseline_path),
            "--build",
            str(observed_path),
            "--json",
        ]
        if spec_path is not None:
            cmd.extend(["--spec", str(spec_path)])
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=30, check=False)
        except (OSError, subprocess.SubprocessError):
            return None
        raw = (proc.stdout or "").strip()
        if proc.returncode != 0 or not raw:
            return None
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError:
            return None
        if not isinstance(parsed, dict):
            return None
        comp_sz = str(parsed.get("compSize") or "")
        build_sz = str(parsed.get("buildSize") or "")
        size_match = bool(comp_sz and comp_sz == build_sz)
        scores = parsed.get("scores") if isinstance(parsed.get("scores"), dict) else {}
        return {
            "engine": "impeccable-comp-diff",
            "status": "compared",
            "verdict": parsed.get("verdict"),
            "overall": parsed.get("overall"),
            "size_match": size_match,
            "compSize": comp_sz,
            "buildSize": build_sz,
            "region_spec_used": spec_path is not None,
            "scores": scores,
            "palette": parsed.get("palette"),
            "regions": parsed.get("regions") or [],
        }


def _compare_images_fallback(baseline_path: Path, observed_path: Path) -> dict[str, Any]:
    base_bytes = baseline_path.stat().st_size
    obs_bytes = observed_path.stat().st_size

    if Image is not None and ImageChops is not None and ImageStat is not None:
        with Image.open(baseline_path) as b_img, Image.open(observed_path) as o_img:
            bw, bh = b_img.size
            ow, oh = o_img.size
            size_match = (bw == ow and bh == oh)
            b_ar = bw / bh if bh else 0.0
            o_ar = ow / oh if oh else 0.0
            ar_delta = round(abs(b_ar - o_ar), 4)

            b_rgb = b_img.convert("RGB")
            o_rgb = o_img.convert("RGB")
            if o_rgb.size != b_rgb.size:
                o_rgb = o_rgb.resize(b_rgb.size)
            diff = ImageChops.difference(b_rgb, o_rgb)
            stat = ImageStat.Stat(diff)
            mean_delta = round(sum(stat.mean) / len(stat.mean), 3)
            return {
                "engine": "pillow-fallback",
                "status": "compared",
                "baseline_size": [bw, bh],
                "observed_size": [ow, oh],
                "size_match": size_match,
                "aspect_ratio_delta": ar_delta,
                "mean_pixel_delta": mean_delta,
                "normalized_pixel_delta": round(mean_delta / 255.0, 4),
                "baseline_bytes": base_bytes,
                "observed_bytes": obs_bytes,
            }

    b_dim = _read_image_dimensions_stdlib(baseline_path)
    o_dim = _read_image_dimensions_stdlib(observed_path)
    size_match = bool(b_dim and o_dim and b_dim == o_dim)
    ar_delta: float | None = None
    if b_dim and o_dim and b_dim[1] and o_dim[1]:
        ar_delta = round(abs((b_dim[0] / b_dim[1]) - (o_dim[0] / o_dim[1])), 4)
    return {
        "engine": "metadata-fallback",
        "status": "compared",
        "baseline_size": list(b_dim) if b_dim else None,
        "observed_size": list(o_dim) if o_dim else None,
        "size_match": size_match,
        "aspect_ratio_delta": ar_delta,
        "mean_pixel_delta": None,
        "normalized_pixel_delta": None,
        "baseline_bytes": base_bytes,
        "observed_bytes": obs_bytes,
    }


def evaluate_visual_diff(
    contract_doc: dict[str, Any],
    frames_doc: dict[str, Any],
    *,
    contract_path: Path | None = None,
    frames_path: Path | None = None,
    disable_impeccable: bool = False,
) -> dict[str, Any]:
    """Evaluate every VisualBinding in contract_doc against I/P frames in frames_doc."""
    frames = [f for f in (frames_doc.get("frames") or []) if isinstance(f, dict)]
    viewports = _resolve_frame_viewports(frames)

    # Index ONLY I-frames (keyframe) and P-frames (delta); explicitly exclude T-frames (waypoint).
    ip_frames_by_scope: dict[tuple[str, str, str, str], dict[str, Any]] = {}
    ip_scenes: set[str] = set()
    waypoint_scenes: set[str] = set()

    for f in frames:
        fid = str(f.get("frame_id") or "")
        ftype = str(f.get("frame_type") or "")
        sid = str(f.get("scene_id") or "").strip()
        if ftype == "waypoint":
            if sid:
                waypoint_scenes.add(sid)
            continue
        if ftype not in {"keyframe", "delta"}:
            continue
        if sid:
            ip_scenes.add(sid)
        vp = viewports.get(fid, "")
        sc = _observed_frame_scope(f, vp)
        if sc is not None:
            key = (sc["scene"], sc["region"], sc["viewport"], sc["variant"])
            # Keep the latest matching I/P frame for that exact scope
            ip_frames_by_scope[key] = f

    search_roots: list[Path] = []
    for p in (frames_path, contract_path):
        if p is not None:
            parent = p.resolve().parent
            if parent not in search_roots:
                search_roots.append(parent)
            if parent.parent not in search_roots:
                search_roots.append(parent.parent)
    cwd = Path.cwd().resolve()
    if cwd not in search_roots:
        search_roots.append(cwd)

    bindings = [b for b in (contract_doc.get("bindings") or []) if isinstance(b, dict)]
    engines_used: list[str] = []
    results: list[dict[str, Any]] = []
    summary = {"total_bindings": len(bindings), "comparable": 0, "unassessed": 0, "out_of_scope": 0}

    for binding in bindings:
        bid = str(binding.get("binding_id") or "").strip()
        role = str(binding.get("role") or "").strip().lower()
        label = str(binding.get("label") or "").strip()
        decision_ref = str(binding.get("decision_ref") or "").strip()
        raw_criteria = binding.get("criteria")
        criteria = [str(c).strip() for c in raw_criteria if str(c).strip()] if isinstance(raw_criteria, list) else []
        scope = _normalize_scope(binding.get("scope"))
        raw_base_img = _extract_binding_path(binding)

        entry: dict[str, Any] = {
            "binding_id": bid,
            "role": role,
            "label": label,
            "decision_ref": decision_ref,
            "scope": scope,
            "eligibility": "unassessed",
            "reason": "",
            "frame_id": None,
            "baseline_image": raw_base_img,
            "observed_image": "",
            "criteria": [{"criterion": c, "status": "pending_review"} for c in criteria],
            "comparison": None,
        }

        if role != "baseline":
            entry["eligibility"] = "unassessed"
            entry["reason"] = f"role is '{role or 'unknown'}'; only explicit 'baseline' bindings are eligible for visual fidelity diff."
            summary["unassessed"] += 1
            results.append(entry)
            continue

        if scope is None or not decision_ref or not criteria:
            missing_fields = []
            if scope is None:
                missing_fields.append("scope")
            if not decision_ref:
                missing_fields.append("decision_ref")
            if not criteria:
                missing_fields.append("criteria")
            entry["eligibility"] = "unassessed"
            entry["reason"] = f"baseline binding missing required field(s): {', '.join(missing_fields)}."
            summary["unassessed"] += 1
            results.append(entry)
            continue

        key = (scope["scene"], scope["region"], scope["viewport"], scope["variant"])
        matched_frame = ip_frames_by_scope.get(key)
        if matched_frame is None:
            entry["eligibility"] = "out_of_scope"
            if scope["scene"] in ip_scenes:
                entry["reason"] = (
                    f"No I/P frame matches exact scope ({scope['scene']}::{scope['region']}::"
                    f"{scope['viewport']}::{scope['variant']}); scene was observed under a different viewport/region/variant."
                )
            elif scope["scene"] in waypoint_scenes:
                entry["reason"] = (
                    f"Scene '{scope['scene']}' only appeared as a waypoint (T-frame), which is never eligible for visual diff."
                )
            else:
                entry["reason"] = f"No I/P frame observed for scene '{scope['scene']}' in trace."
            summary["out_of_scope"] += 1
            results.append(entry)
            continue

        # Comparable pair!
        entry["eligibility"] = "comparable"
        entry["reason"] = "Exact (scene, region, viewport, variant) match against I/P frame."
        entry["frame_id"] = matched_frame.get("frame_id")
        obs_img_raw = str(matched_frame.get("image_path") or "").strip()
        entry["observed_image"] = obs_img_raw
        summary["comparable"] += 1

        base_file = _resolve_existing_path(raw_base_img, search_roots)
        obs_file = _resolve_existing_path(obs_img_raw, search_roots)

        if base_file is None or obs_file is None:
            missing: list[str] = []
            if base_file is None:
                missing.append(f"baseline:{raw_base_img or '(empty)'}")
            if obs_file is None:
                missing.append(f"observed:{obs_img_raw or '(empty)'}")
            entry["comparison"] = {"status": "missing_image", "missing": missing}
        else:
            with tempfile.TemporaryDirectory(prefix="ux-vdiff-dpr-") as dpr_tmp:
                eff_base, eff_obs, norm_meta = _normalize_dpr_pair(base_file, obs_file, Path(dpr_tmp))
                comp: dict[str, Any] | None = None
                raw_regions = binding.get("regions") if isinstance(binding.get("regions"), list) else None
                if not disable_impeccable:
                    comp = _run_impeccable_comp_diff(eff_base, eff_obs, regions=raw_regions)
                if comp is None:
                    comp = _compare_images_fallback(eff_base, eff_obs)
                if norm_meta:
                    comp.update(norm_meta)
            eng = str(comp.get("engine") or "fallback")
            if eng not in engines_used:
                engines_used.append(eng)
            entry["comparison"] = comp

        results.append(entry)

    return {
        "schema_version": SCHEMA_VERSION,
        "group": str(contract_doc.get("group") or ""),
        "contract_path": str(contract_path) if contract_path else "",
        "frames_path": str(frames_path) if frames_path else "",
        "run_id": str(frames_doc.get("run_id") or (frames_path.stem if frames_path else "")),
        "engines_used": engines_used,
        "summary": summary,
        "results": results,
    }


def _format_text(report: dict[str, Any]) -> str:
    s = report["summary"]
    lines = [
        f"Visual Diff (group={report['group'] or 'unknown'}, run_id={report['run_id'] or 'unknown'})",
        f"Summary: total={s['total_bindings']}, comparable={s['comparable']}, "
        f"unassessed={s['unassessed']}, out_of_scope={s['out_of_scope']}",
    ]
    for r in report["results"]:
        comp = r.get("comparison") or {}
        extra = ""
        if r["eligibility"] == "comparable" and comp.get("status") == "compared":
            extra = f" | size_match={comp.get('size_match')} ar_delta={comp.get('aspect_ratio_delta')}"
            if comp.get("mean_pixel_delta") is not None:
                extra += f" mean_px_delta={comp['mean_pixel_delta']}"
        lines.append(f"  [{r['eligibility']}] {r['binding_id']} ({r['role']}): {r['reason']}{extra}")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify visual baseline fidelity against observed I/P frames or a single screenshot.")
    parser.add_argument("--contract", required=True, help="Path to visual-contract.json")
    parser.add_argument("--frames", default="", help="Path to *-frames.yaml")
    parser.add_argument("--actual", default="", help="Path to a single observed screenshot PNG (alternative to --frames)")
    parser.add_argument("--scene", default="", help="Scene ID when using --actual")
    parser.add_argument("--region", default="full_page", help="Region ID when using --actual (default: full_page)")
    parser.add_argument("--viewport", default="", help="Viewport WxH when using --actual (e.g. 1440x810)")
    parser.add_argument("--variant", default="default", help="Variant name when using --actual (default: default)")
    parser.add_argument("--out", default="", help="Optional output JSON file path")
    parser.add_argument("--json", action="store_true", help="Print JSON output to stdout")
    args = parser.parse_args(argv)

    if args.frames and args.actual:
        parser.error("Specify either --frames or --actual, not both.")
    if not args.frames and not args.actual:
        parser.error("Either --frames or --actual is required.")

    contract_path = Path(args.contract)
    contract_doc = json.loads(contract_path.read_text(encoding="utf-8"))

    if args.actual:
        scene = args.scene.strip()
        viewport = args.viewport.strip()
        if not scene or not viewport:
            parser.error("--actual requires --scene and --viewport.")
        actual_path = Path(args.actual).resolve()
        frames_path = None
        frames_doc = {
            "run_id": actual_path.stem,
            "frames": [
                {
                    "frame_id": "ACTUAL-1",
                    "frame_type": "keyframe",
                    "scene_id": scene,
                    "region": (args.region or "full_page").strip(),
                    "viewport": viewport,
                    "variant": (args.variant or "default").strip() or "default",
                    "image_path": str(actual_path),
                }
            ],
        }
    else:
        frames_path = Path(args.frames)
        frames_doc = load_doc(frames_path)

    report = evaluate_visual_diff(
        contract_doc,
        frames_doc,
        contract_path=contract_path,
        frames_path=frames_path,
    )
    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(_format_text(report))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
