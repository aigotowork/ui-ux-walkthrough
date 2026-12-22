#!/usr/bin/env python3
"""Unified deterministic probe aggregator for ui-ux-walkthrough (Module M3).

Aggregates findings from:
  (a) Optional `impeccable` binary (`detect --json`) if available
  (b) Built-in zero-dependency Python static HTML/CSS/TSX anti-slop & quality scanner
      (10+ high-signal rules + optional DESIGN.md token-drift check)
  (c) Optional DOM invariants report (`dom-invariants.js` JSON output)
  (d) Optional axe-core report (`axe-core` JSON output)

Strictly separates findings into:
  - hard_defects (P0/P1): a11y, missing-alt, native-dialog-leak, skipped-heading,
    DOM occlusion/overflow/overlap/broken-image/modal-depth/nested-scroll/undersized-target
  - advisory (P2/P3): anti-slop & style suggestions, token drift

Exit code:
  0 if hard_defect_count == 0
  2 if hard_defect_count > 0
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import live_probe  # noqa: E402

SCHEMA_VERSION = "1.0"
MANAGED_IMPECCABLE_BIN = Path.home() / ".local" / "share" / "design-engines" / "impeccable" / "impeccable"
LEGACY_IMPECCABLE_BIN = Path(__file__).resolve().parent.parent.parent / ".sketches" / "impeccable" / "target" / "release" / "impeccable"
DEFAULT_IMPECCABLE_BIN = MANAGED_IMPECCABLE_BIN

SCAN_EXTENSIONS = {
    ".html", ".htm", ".css", ".scss", ".less",
    ".tsx", ".jsx", ".ts", ".js", ".vue", ".svelte",
}
SKIP_DIRS = {
    "node_modules", ".git", "dist", "build", "__pycache__",
    ".venv", "venv", "target", ".next", ".nuxt", ".cache",
}

# Rules that are strictly hard defects vs strictly advisory.
HARD_DEFECT_RULES = {
    "missing-alt",
    "native-dialog-leak",
    "skipped-heading",
    "dom-horizontal-overflow",
    "dom-header-overlap",
    "dom-undersized-target",
    "dom-modal-depth",
    "dom-nested-scroll",
    "dom-broken-image",
    "dom-occlusion",
    "stress-long-text-overflow",
    "stress-large-list-overflow",
}

ADVISORY_RULES = {
    "nested-cards",
    "side-tab",
    "overused-font",
    "gradient-text",
    "ai-color-palette",
    "inline-important-overuse",
    "tiny-text",
    "token-drift",
    "stress-long-text-clip",
    "stress-empty-collapse",
    "motion-missing-focus-ring",
}

# Regex patterns for static scanning.
OVERUSED_FONT_RE = re.compile(
    r"(?:font-family\s*:[^;\n}\r]*|family=[^\"'\s&>]*)\b(Inter|Roboto|Poppins|Montserrat|Open\s+Sans|Lato)\b",
    re.IGNORECASE,
)
GRADIENT_TEXT_RE = re.compile(
    r"(?:-webkit-)?background-clip\s*:\s*text|\bbg-clip-text\b",
    re.IGNORECASE,
)
SIDE_TAB_RE = re.compile(
    r"border-(?:left|right)\s*:\s*(?:[3-9]|\d{2,})px\s+solid|\bborder-[lr]-(?:4|8|\[(?:[3-9]|\d{2,})px\])\b",
    re.IGNORECASE,
)
AI_PALETTE_RE = re.compile(
    r"(?:#(?:6366f1|8b5cf6|a855f7|7c3aed|9333ea|4f46e5|06b6d4|22d3ee)\b"
    r"|\b(?:from|via|to)-(?:indigo|purple|violet|fuchsia)-(?:400|500|600|700)\b)",
    re.IGNORECASE,
)
TINY_TEXT_RE = re.compile(
    r"(?:font-size\s*:\s*(?:(?:[1-9]|1[01])(?:\.\d+)?px|0\.(?:[1-6]\d*)rem)\b"
    r"|\btext-\[(?:[1-9]|1[01])px\])",
    re.IGNORECASE,
)
IMPORTANT_RE = re.compile(r"!important\b", re.IGNORECASE)
NATIVE_DIALOG_RE = re.compile(
    r"(?<![\w.$])(?:window\.)?(alert|confirm|prompt)\s*\(",
)
IMG_TAG_RE = re.compile(r"<img\b([^>]*)>", re.IGNORECASE | re.DOTALL)
ALT_ATTR_RE = re.compile(r"\balt\s*=", re.IGNORECASE)
HEADING_TAG_RE = re.compile(r"<h([1-6])\b", re.IGNORECASE)
HEX_COLOR_RE = re.compile(r"#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b")
CARD_OPEN_RE = re.compile(
    r"<([a-zA-Z][\w-]*)\b[^>]*\b(?:class|className)\s*=\s*[\"'{][^\"'}]*\bcard\b[^\"'}]*[\"'}]",
    re.IGNORECASE,
)

NEUTRAL_HEX = {"#000000", "#ffffff"}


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


def _slugify_group(text: str, max_len: int = 48) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9\u4e00-\u9fff_-]+", "-", text.strip().lower()).strip("-")
    if not cleaned:
        return "run"
    return cleaned[:max_len].strip("-") or "run"


def _project_design_md_from_bundle(bundle: dict[str, Any], group: str) -> str:
    """Project a genimages group design bundle JSON into minimal DESIGN.md text."""
    ds = bundle.get("design_system") if isinstance(bundle.get("design_system"), dict) else bundle
    tokens = ds.get("tokens") if isinstance(ds.get("tokens"), dict) else {}
    colors = tokens.get("colors") if isinstance(tokens.get("colors"), dict) else {}
    fonts = tokens.get("fonts") if isinstance(tokens.get("fonts"), dict) else {}
    radii = tokens.get("radii") if isinstance(tokens.get("radii"), dict) else {}
    lines: list[str] = ["---"]
    if ds.get("world_id"):
        lines.append(f'world: "{ds["world_id"]}"')
    lines.append(f'group: "{ds.get("group") or group}"')
    if colors:
        lines.append("colors:")
        for k, v in colors.items():
            lines.append(f'  {k}: "{v}"')
    if fonts:
        lines.append("typography:")
        for k, v in fonts.items():
            lines.append(f'  {k}: "{v}"')
    if radii:
        lines.append("radii:")
        for k, v in radii.items():
            lines.append(f'  {k}: "{v}"')
    lines.append("---")
    lines.append("")
    lines.append(f"# Design System — {ds.get('world_name') or group}")
    if colors:
        lines.append("")
        lines.append("## Colors")
        for k, v in colors.items():
            lines.append(f"- `{k}`: `{v}`")
    return "\n".join(lines).rstrip() + "\n"


def resolve_group_design_md(group: str, workspace: Path) -> tuple[Path | None, Path | None]:
    """Resolve DESIGN.md for a genimages group from projected dir or bundle JSON.

    Returns (design_md_path, temp_file_to_cleanup).
    """
    name = group.strip()
    if not name:
        return None, None
    slug = _slugify_group(name, max_len=48)
    design_dir = workspace.expanduser().resolve() / "_design"
    projected = design_dir / "_projected" / slug / "DESIGN.md"
    if projected.is_file():
        return projected, None
    bundle_path = design_dir / f"{slug}.json"
    if bundle_path.is_file():
        data = json.loads(bundle_path.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            md_text = _project_design_md_from_bundle(data, name)
            fd, tmp_name = tempfile.mkstemp(prefix=f"ux-design-{slug}-", suffix=".md")
            try:
                with os.fdopen(fd, "w", encoding="utf-8") as f:
                    f.write(md_text)
            except Exception:
                if os.path.exists(tmp_name):
                    os.unlink(tmp_name)
                raise
            tmp_path = Path(tmp_name)
            return tmp_path, tmp_path
    return None, None


def _normalize_hex(raw: str) -> str:
    s = raw.strip().lower()
    if not s.startswith("#"):
        s = "#" + s
    if len(s) == 4:
        return f"#{s[1]*2}{s[2]*2}{s[3]*2}"
    return s


def _extract_design_tokens(design_md: Path) -> dict[str, set[str]]:
    """Extract declared hex colors from DESIGN.md for token-drift checks."""
    text = design_md.read_text(encoding="utf-8", errors="replace")
    colors = {_normalize_hex(m.group(0)) for m in HEX_COLOR_RE.finditer(text)}
    return {"colors": colors}


def _iter_target_files(target: Path) -> list[Path]:
    if target.is_file():
        return [target]
    files: list[Path] = []
    if target.is_dir():
        for p in sorted(target.rglob("*")):
            if not p.is_file():
                continue
            if any(part in SKIP_DIRS for part in p.parts):
                continue
            if p.suffix.lower() in SCAN_EXTENSIONS:
                files.append(p)
    return files


def _line_of_offset(text: str, offset: int) -> int:
    return text.count("\n", 0, offset) + 1


def _strip_js_comments(line: str) -> str:
    # Simple single-line comment strip for native-dialog detection.
    idx = line.find("//")
    if idx != -1 and "://" not in line[max(0, idx - 1):idx + 3]:
        return line[:idx]
    return line


class _NestedCardHTMLParser(HTMLParser):
    """Tracks HTML element nesting to detect card-inside-card reliably."""

    VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}

    def __init__(self) -> None:
        super().__init__()
        self.stack: list[tuple[str, bool]] = []
        self.hits: list[int] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        cls = attr_map.get("class", "") + " " + attr_map.get("classname", "")
        is_card = bool(re.search(r"\bcard\b", cls, re.IGNORECASE))
        if is_card and any(parent_is_card for _, parent_is_card in self.stack):
            line, _ = self.getpos()
            self.hits.append(line)
        if tag.lower() not in self.VOID_TAGS:
            self.stack.append((tag.lower(), is_card))

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        for idx in range(len(self.stack) - 1, -1, -1):
            if self.stack[idx][0] == t:
                del self.stack[idx:]
                break


def _detect_nested_cards(text: str, ext: str) -> list[int]:
    """Detect card containers nested inside another card container."""
    if ext in {".html", ".htm", ".vue", ".svelte"}:
        parser = _NestedCardHTMLParser()
        try:
            parser.feed(text)
            return parser.hits
        except Exception:
            pass
    # Fallback tag-depth scan for JSX/TSX.
    hits: list[int] = []
    card_stack: list[str] = []
    token_re = re.compile(r"<(/?)([a-zA-Z][\w-]*)([^>]*)>", re.DOTALL)
    for m in token_re.finditer(text):
        closing, tag, attrs = m.group(1), m.group(2), m.group(3)
        self_closing = attrs.rstrip().endswith("/")
        if closing:
            if card_stack and card_stack[-1] == tag:
                card_stack.pop()
            continue
        is_card = bool(re.search(r"\b(?:class|className)\s*=\s*[\"'{][^\"'}]*\bcard\b", attrs, re.IGNORECASE))
        if is_card and card_stack:
            hits.append(_line_of_offset(text, m.start()))
        if is_card and not self_closing:
            card_stack.append(tag)
    return hits


def _make_finding(
    *,
    rule: str,
    engine: str,
    severity: str,
    category: str,
    message: str,
    file: str | None = None,
    line: int | None = None,
    snippet: str | None = None,
    meta: dict[str, Any] | None = None,
    force_tier: str | None = None,
) -> dict[str, Any]:
    sev = severity.upper()
    if force_tier in {"hard_defect", "advisory"}:
        tier = force_tier
    elif rule in ADVISORY_RULES:
        tier = "advisory"
    elif rule in HARD_DEFECT_RULES or category == "a11y":
        tier = "hard_defect"
    else:
        tier = "hard_defect" if sev in {"P0", "P1"} else "advisory"

    # Enforce strict tier-severity invariant: never promote advisory/style to P0/P1.
    if tier == "advisory" and sev not in {"P2", "P3"}:
        sev = "P2"
    elif tier == "hard_defect" and sev not in {"P0", "P1"}:
        sev = "P1"

    item: dict[str, Any] = {
        "rule": rule,
        "engine": engine,
        "tier": tier,
        "severity": sev,
        "category": category,
        "message": message,
    }
    if file:
        item["file"] = file
    if line is not None:
        item["line"] = line
    if snippet:
        item["snippet"] = snippet[:160]
    if meta:
        item["meta"] = meta
    return item


def scan_static_target(target: Path, design_md: Path | None = None) -> list[dict[str, Any]]:
    """Run built-in zero-dependency static HTML/CSS/TSX anti-slop & quality scanner."""
    findings: list[dict[str, Any]] = []
    design_colors: set[str] = set()
    if design_md is not None and design_md.is_file():
        design_colors = _extract_design_tokens(design_md)["colors"]

    base_dir = target if target.is_dir() else target.parent
    for fpath in _iter_target_files(target):
        try:
            text = fpath.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        rel = str(fpath.relative_to(base_dir)) if fpath.is_relative_to(base_dir) else str(fpath)
        ext = fpath.suffix.lower()
        lines = text.splitlines()

        # 1. nested-cards (advisory, P2)
        if ext in {".html", ".htm", ".tsx", ".jsx", ".vue", ".svelte"}:
            for ln in _detect_nested_cards(text, ext):
                findings.append(_make_finding(
                    rule="nested-cards",
                    engine="builtin-static",
                    severity="P2",
                    category="anti-slop",
                    message="Card container nested inside another card container; flatten visual hierarchy.",
                    file=rel,
                    line=ln,
                ))

        # 2. side-tab (advisory, P2)
        for m in SIDE_TAB_RE.finditer(text):
            findings.append(_make_finding(
                rule="side-tab",
                engine="builtin-static",
                severity="P2",
                category="anti-slop",
                message="Decorative thick left/right accent border stripe (side-tab) detected.",
                file=rel,
                line=_line_of_offset(text, m.start()),
                snippet=m.group(0),
            ))

        # 3. overused-font (advisory, P2)
        seen_fonts: set[str] = set()
        for m in OVERUSED_FONT_RE.finditer(text):
            font = m.group(1)
            if font.lower() in seen_fonts:
                continue
            seen_fonts.add(font.lower())
            findings.append(_make_finding(
                rule="overused-font",
                engine="builtin-static",
                severity="P2",
                category="anti-slop",
                message=f"Overused default font '{font}' detected; consider a distinctive typeface aligned with the design system.",
                file=rel,
                line=_line_of_offset(text, m.start()),
                snippet=m.group(0).strip(),
            ))

        # 4. gradient-text (advisory, P2)
        for m in GRADIENT_TEXT_RE.finditer(text):
            findings.append(_make_finding(
                rule="gradient-text",
                engine="builtin-static",
                severity="P2",
                category="anti-slop",
                message="Gradient text clip detected; avoid decorative gradient headlines unless explicitly part of visual grammar.",
                file=rel,
                line=_line_of_offset(text, m.start()),
                snippet=m.group(0),
            ))

        # 5. ai-color-palette (advisory, P2)
        ai_palette_matches = list(AI_PALETTE_RE.finditer(text))
        if ai_palette_matches:
            first = ai_palette_matches[0]
            findings.append(_make_finding(
                rule="ai-color-palette",
                engine="builtin-static",
                severity="P2",
                category="anti-slop",
                message=f"Cliché purple/indigo/cyan AI palette token detected ({len(ai_palette_matches)} match(es)).",
                file=rel,
                line=_line_of_offset(text, first.start()),
                snippet=first.group(0),
                meta={"match_count": len(ai_palette_matches)},
            ))

        # 6. inline-important-overuse (advisory, P3)
        imp_matches = list(IMPORTANT_RE.finditer(text))
        if len(imp_matches) >= 3:
            findings.append(_make_finding(
                rule="inline-important-overuse",
                engine="builtin-static",
                severity="P3",
                category="style-quality",
                message=f"Excessive '!important' usage ({len(imp_matches)} occurrences) indicates specificity battles.",
                file=rel,
                line=_line_of_offset(text, imp_matches[0].start()),
                meta={"count": len(imp_matches)},
            ))

        # 7. tiny-text (advisory, P2)
        for m in TINY_TEXT_RE.finditer(text):
            findings.append(_make_finding(
                rule="tiny-text",
                engine="builtin-static",
                severity="P2",
                category="style-quality",
                message="Sub-12px font size detected; may harm readability.",
                file=rel,
                line=_line_of_offset(text, m.start()),
                snippet=m.group(0),
            ))

        # 8. missing-alt (hard_defect, P1)
        if ext in {".html", ".htm", ".tsx", ".jsx", ".vue", ".svelte"}:
            for m in IMG_TAG_RE.finditer(text):
                attrs = m.group(1)
                if not ALT_ATTR_RE.search(attrs):
                    findings.append(_make_finding(
                        rule="missing-alt",
                        engine="builtin-static",
                        severity="P1",
                        category="a11y",
                        message="<img> element is missing an alt attribute.",
                        file=rel,
                        line=_line_of_offset(text, m.start()),
                        snippet=m.group(0).strip(),
                    ))

        # 9. native-dialog-leak (hard_defect, P1)
        if ext in {".js", ".ts", ".tsx", ".jsx", ".html", ".htm", ".vue", ".svelte"}:
            for idx, raw_line in enumerate(lines, 1):
                cleaned = _strip_js_comments(raw_line)
                # Skip hook wrappers in probe scripts
                if "uxProbe" in cleaned or "origConfirm" in cleaned or "origAlert" in cleaned:
                    continue
                m = NATIVE_DIALOG_RE.search(cleaned)
                if m:
                    findings.append(_make_finding(
                        rule="native-dialog-leak",
                        engine="builtin-static",
                        severity="P1",
                        category="interaction-defect",
                        message=f"Browser native {m.group(1)}() dialog leak detected; use an in-app accessible dialog.",
                        file=rel,
                        line=idx,
                        snippet=cleaned.strip(),
                    ))

        # 10. skipped-heading (hard_defect, P1)
        if ext in {".html", ".htm", ".tsx", ".jsx", ".vue", ".svelte"}:
            prev_level: int | None = None
            for m in HEADING_TAG_RE.finditer(text):
                level = int(m.group(1))
                if prev_level is not None and level > prev_level + 1:
                    findings.append(_make_finding(
                        rule="skipped-heading",
                        engine="builtin-static",
                        severity="P1",
                        category="a11y",
                        message=f"Skipped heading level: <h{prev_level}> followed directly by <h{level}>.",
                        file=rel,
                        line=_line_of_offset(text, m.start()),
                        snippet=f"<h{prev_level}> -> <h{level}>",
                    ))
                prev_level = level

        # 11. token-drift (advisory, P2) when DESIGN.md declares colors
        if design_colors:
            drifted: dict[str, int] = {}
            for m in HEX_COLOR_RE.finditer(text):
                norm = _normalize_hex(m.group(0))
                if norm in design_colors or norm in NEUTRAL_HEX:
                    continue
                if norm not in drifted:
                    drifted[norm] = _line_of_offset(text, m.start())
            for hx, ln in sorted(drifted.items(), key=lambda kv: kv[1]):
                findings.append(_make_finding(
                    rule="token-drift",
                    engine="builtin-static",
                    severity="P2",
                    category="token-drift",
                    message=f"Hardcoded color '{hx}' is not declared in DESIGN.md palette.",
                    file=rel,
                    line=ln,
                    snippet=hx,
                ))

    return findings


def run_impeccable_detect(target: Path, design_md: Path | None = None) -> tuple[bool, list[dict[str, Any]]]:
    """Run optional `impeccable detect --json` binary if available."""
    bin_path = discover_impeccable_bin()
    if bin_path is None:
        return False, []
    # Note: `impeccable detect` reads local DESIGN.md automatically and does not accept `--design`.
    _ = design_md
    cmd = [str(bin_path), "detect", str(target), "--json"]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=30, check=False)
    except (OSError, subprocess.SubprocessError):
        return False, []
    raw_out = (proc.stdout or "").strip()
    if not raw_out:
        return False, []
    try:
        data = json.loads(raw_out)
    except json.JSONDecodeError:
        return False, []

    raw_items = data if isinstance(data, list) else (data.get("findings") or data.get("issues") or [])
    if not isinstance(raw_items, list):
        return True, []

    findings: list[dict[str, Any]] = []
    for entry in raw_items:
        if not isinstance(entry, dict):
            continue
        rule = str(entry.get("rule") or entry.get("id") or entry.get("code") or "impeccable-finding")
        cat = str(entry.get("category") or "anti-slop").lower()
        raw_sev = str(entry.get("severity") or "advisory").lower()
        is_hard = rule in HARD_DEFECT_RULES or cat in {"a11y", "accessibility", "broken-image", "overflow", "occlusion"}
        if is_hard:
            sev = "P0" if raw_sev in {"critical", "p0"} else "P1"
            force_tier = "hard_defect"
        else:
            # Never promote style/anti-slop findings to hard defects.
            sev = "P3" if raw_sev in {"low", "info", "p3"} else "P2"
            force_tier = "advisory"
        findings.append(_make_finding(
            rule=rule,
            engine="impeccable-detect",
            severity=sev,
            category=cat,
            message=str(entry.get("message") or entry.get("description") or rule),
            file=str(entry["file"]) if entry.get("file") else None,
            line=int(entry["line"]) if isinstance(entry.get("line"), int) else None,
            snippet=str(entry["snippet"]) if entry.get("snippet") else None,
            force_tier=force_tier,
        ))
    return True, findings


def ingest_dom_data(raw: Any, source_label: str = "dom-report") -> list[dict[str, Any]]:
    """Ingest parsed JSON data from dom-invariants.js (single scan or list of scans)."""
    if isinstance(raw, list):
        scans = [s for s in raw if isinstance(s, dict)]
    elif isinstance(raw, dict):
        if isinstance(raw.get("scans"), list):
            scans = [s for s in raw["scans"] if isinstance(s, dict)]
        else:
            scans = [raw]
    else:
        raise ValueError(f"{source_label}: expected DOM report object or list")

    findings: list[dict[str, Any]] = []
    for idx, scan in enumerate(scans):
        ctx = str(scan.get("frame_id") or scan.get("scene_id") or f"scan#{idx + 1}")
        vp = scan.get("viewport") if isinstance(scan.get("viewport"), dict) else {}
        vp_label = str(scan.get("viewport_label") or "").strip()
        if not vp_label and vp.get("width") and vp.get("height"):
            vp_label = f"{vp.get('width')}x{vp.get('height')}"

        def _tag(item: dict[str, Any]) -> dict[str, Any]:
            if vp_label:
                item["viewport"] = vp_label
                item.setdefault("meta", {})["viewport"] = vp_label
            return item

        overflow = vp.get("horizontalOverflowPx", 0)
        if isinstance(overflow, (int, float)) and overflow > 2:
            findings.append(_tag(_make_finding(
                rule="dom-horizontal-overflow",
                engine="dom-invariants",
                severity="P1",
                category="layout-defect",
                message=f"[{ctx}] Horizontal overflow of {overflow}px at viewport {vp.get('width', '?')}x{vp.get('height', '?')}.",
                meta={"context": ctx, "horizontalOverflowPx": overflow},
                force_tier="hard_defect",
            )))

        for ov in scan.get("headerOverlaps") or []:
            if not isinstance(ov, dict):
                continue
            ratio = float(ov.get("overlapRatio", 0) or 0)
            findings.append(_tag(_make_finding(
                rule="dom-header-overlap",
                engine="dom-invariants",
                severity="P0" if ratio >= 0.4 else "P1",
                category="layout-defect",
                message=f"[{ctx}] Header interactive elements overlap ({ratio:.2f}): {ov.get('a')} vs {ov.get('b')}.",
                meta={"context": ctx, **ov},
                force_tier="hard_defect",
            )))

        for ut in scan.get("undersizedTargets") or []:
            if not isinstance(ut, dict):
                continue
            findings.append(_tag(_make_finding(
                rule="dom-undersized-target",
                engine="dom-invariants",
                severity="P1",
                category="a11y",
                message=f"[{ctx}] Undersized interactive target ({ut.get('width')}x{ut.get('height')}px < 24px): {ut.get('target')}.",
                meta={"context": ctx, **ut},
                force_tier="hard_defect",
            )))

        for ct in scan.get("clippedTargets") or []:
            if not isinstance(ct, dict):
                continue
            findings.append(_tag(_make_finding(
                rule="dom-clipped-target",
                engine="dom-invariants",
                severity="P1",
                category="layout-defect",
                message=(
                    f"[{ctx}] Interactive target silently clipped by {ct.get('clippedBy', 'viewport')} "
                    f"(right+{ct.get('overflowRightPx', 0)}px, left+{ct.get('overflowLeftPx', 0)}px): {ct.get('target')}."
                ),
                meta={"context": ctx, **ct},
                force_tier="hard_defect",
            )))

        md = scan.get("modalDepth") if isinstance(scan.get("modalDepth"), dict) else {}
        if md.get("exceedsLimit"):
            findings.append(_tag(_make_finding(
                rule="dom-modal-depth",
                engine="dom-invariants",
                severity="P1",
                category="layout-defect",
                message=f"[{ctx}] Modal stack depth ({md.get('count')}) exceeds limit of 2.",
                meta={"context": ctx, "count": md.get("count"), "modals": md.get("modals")},
                force_tier="hard_defect",
            )))

        for ns in scan.get("nestedScrollInDialogs") or []:
            if not isinstance(ns, dict):
                continue
            findings.append(_tag(_make_finding(
                rule="dom-nested-scroll",
                engine="dom-invariants",
                severity="P1",
                category="layout-defect",
                message=f"[{ctx}] Nested scroll containers ({ns.get('scrollContainerCount')}) inside dialog {ns.get('dialog')}.",
                meta={"context": ctx, **ns},
                force_tier="hard_defect",
            )))

        native_calls = scan.get("nativeDialogCalls")
        if not native_calls and isinstance(scan.get("nativeDialogHooks"), dict):
            native_calls = scan["nativeDialogHooks"].get("nativeDialogCalls")
        for nc in native_calls or []:
            if not isinstance(nc, dict):
                continue
            findings.append(_tag(_make_finding(
                rule="native-dialog-leak",
                engine="dom-invariants",
                severity="P1",
                category="interaction-defect",
                message=f"[{ctx}] Runtime native {nc.get('type', 'dialog')}() invoked: {nc.get('message', '')}",
                meta={"context": ctx, **nc},
                force_tier="hard_defect",
            )))

        for img in (scan.get("brokenImages") or scan.get("broken_images") or []):
            findings.append(_tag(_make_finding(
                rule="dom-broken-image",
                engine="dom-invariants",
                severity="P0",
                category="broken-image",
                message=f"[{ctx}] Broken image detected: {img}",
                meta={"context": ctx, "image": img},
                force_tier="hard_defect",
            )))

        for occ in (scan.get("occlusions") or scan.get("occludedElements") or []):
            findings.append(_tag(_make_finding(
                rule="dom-occlusion",
                engine="dom-invariants",
                severity="P0",
                category="occlusion",
                message=f"[{ctx}] Occluded interactive element detected: {occ}",
                meta={"context": ctx, "occlusion": occ},
                force_tier="hard_defect",
            )))

    return findings


def ingest_dom_report(path: Path) -> list[dict[str, Any]]:
    """Ingest JSON output from dom-invariants.js (single scan or list of scans)."""
    raw = json.loads(path.read_text(encoding="utf-8"))
    return ingest_dom_data(raw, source_label=str(path))


def ingest_axe_data(raw: Any, *, viewport: str | None = None, source_label: str = "axe-report") -> list[dict[str, Any]]:
    """Ingest parsed JSON output from axe-core ({violations: [...]} or list of violations)."""
    if isinstance(raw, list):
        violations = [v for v in raw if isinstance(v, dict)]
    elif isinstance(raw, dict):
        violations = [v for v in (raw.get("violations") or []) if isinstance(v, dict)]
    else:
        raise ValueError(f"{source_label}: expected axe-core report object or violations list")

    findings: list[dict[str, Any]] = []
    for v in violations:
        impact = str(v.get("impact") or "serious").lower()
        sev = "P0" if impact == "critical" else "P1"
        rule_id = str(v.get("id") or "axe-violation")
        nodes = v.get("nodes") if isinstance(v.get("nodes"), list) else []
        msg = str(v.get("help") or v.get("description") or rule_id)
        if viewport:
            msg = f"[live@{viewport}] {msg}"
        meta: dict[str, Any] = {"impact": impact, "nodes_count": len(nodes)}
        if viewport:
            meta["viewport"] = viewport
        if v.get("helpUrl"):
            meta["helpUrl"] = v["helpUrl"]
        item = _make_finding(
            rule=rule_id,
            engine="axe-core",
            severity=sev,
            category="a11y",
            message=msg,
            meta=meta,
            force_tier="hard_defect",
        )
        if viewport:
            item["viewport"] = viewport
        findings.append(item)
    return findings


def ingest_axe_report(path: Path) -> list[dict[str, Any]]:
    """Ingest JSON output from axe-core ({violations: [...]} or list of violations)."""
    raw = json.loads(path.read_text(encoding="utf-8"))
    return ingest_axe_data(raw, source_label=str(path))


def ingest_stress_data(
    raw_reports: list[dict[str, Any]],
    *,
    source_label: str = "stress-probe",
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Normalize per-viewport stress_probe.js outputs into unified findings + stress_summary."""
    _ = source_label
    findings: list[dict[str, Any]] = []
    scenarios_run: list[str] = []
    max_cls = 0.0
    totals = {
        "long_text_overflows": 0,
        "reduced_motion_violations": 0,
        "large_list_overflows": 0,
        "empty_collapses": 0,
    }

    for rep in raw_reports:
        if not isinstance(rep, dict):
            continue
        vp_label = str(rep.get("viewport") or "").strip()
        for sc in rep.get("scenarios_run") or []:
            sc_str = str(sc).strip()
            if sc_str and sc_str not in scenarios_run:
                scenarios_run.append(sc_str)

        cls_val = rep.get("cls_score")
        if isinstance(cls_val, (int, float)) and float(cls_val) > max_cls:
            max_cls = float(cls_val)

        metrics = rep.get("metrics") if isinstance(rep.get("metrics"), dict) else {}
        for k in totals:
            val = metrics.get(k, 0)
            if isinstance(val, (int, float)):
                totals[k] += int(val)

        for raw_f in rep.get("findings") or []:
            if not isinstance(raw_f, dict):
                continue
            rule = str(raw_f.get("rule") or "stress-finding")
            sev = str(raw_f.get("severity") or "P2").upper()
            raw_tier = str(raw_f.get("tier") or "").lower()
            if raw_tier in {"hard_defect", "advisory"}:
                tier = raw_tier
            else:
                tier = "hard_defect" if sev in {"P0", "P1"} else "advisory"
            category = str(raw_f.get("category") or "stress-boundary")
            msg = str(raw_f.get("message") or rule)
            if vp_label and not msg.startswith("[live@"):
                msg = f"[live@{vp_label}] {msg}"
            meta = dict(raw_f.get("meta")) if isinstance(raw_f.get("meta"), dict) else {}
            if vp_label:
                meta.setdefault("viewport", vp_label)
            item = _make_finding(
                rule=rule,
                engine="stress-motion",
                severity=sev,
                category=category,
                message=msg,
                snippet=str(raw_f["snippet"]) if raw_f.get("snippet") else None,
                meta=meta or None,
                force_tier=tier,
            )
            if vp_label:
                item["viewport"] = vp_label
            findings.append(item)

    stress_summary = {
        "enabled": True,
        "scenarios_run": scenarios_run,
        "cls_score": round(max_cls, 4),
        "long_text_overflows": totals["long_text_overflows"],
        "reduced_motion_violations": totals["reduced_motion_violations"],
        "large_list_overflows": totals["large_list_overflows"],
        "empty_collapses": totals["empty_collapses"],
    }
    return findings, stress_summary


def run_probe(
    target: Path | str,
    *,
    design_md: Path | None = None,
    group: str | None = None,
    workspace: Path | None = None,
    dom_report: Path | None = None,
    axe_report: Path | None = None,
    disable_impeccable: bool = False,
    live: bool = False,
    viewports: list[str] | str | None = None,
    stress: list[str] | str | None = None,
) -> dict[str, Any]:
    """Run all applicable probes (static or live URL) and return the unified report dictionary."""
    target_str = str(target)
    is_live = live or live_probe.is_live_url(target_str)
    stress_list = live_probe.parse_stress_scenarios(stress)

    warnings: list[str] = []
    tmp_design_md: Path | None = None
    effective_design_md = design_md
    if effective_design_md is None and group:
        ws = workspace if workspace is not None else Path("./output")
        resolved_md, tmp_design_md = resolve_group_design_md(group, ws)
        if resolved_md is not None:
            effective_design_md = resolved_md
        else:
            warnings.append(
                f"No DESIGN.md or design bundle found for group '{group}' under {ws}/_design; skipping token-drift check."
            )

    engines_used: list[str] = []
    all_findings: list[dict[str, Any]] = []
    mode = "static"
    live_viewports: list[str] = []
    stress_summary: dict[str, Any] | None = None

    try:
        if is_live:
            if not live_probe.is_live_url(target_str):
                raise ValueError(f"Live probe requires an http:// or https:// URL, got: {target_str}")
            vp_list = live_probe.parse_viewports(viewports)
            live_viewports = vp_list
            capture = live_probe.run_live_probe(
                target_str,
                viewports=vp_list,
                stress_scenarios=stress_list or None,
            )
            warnings.extend(capture.get("warnings") or [])
            if capture.get("ok"):
                mode = "live"
                dom_scans = capture.get("dom_scans") or []
                if dom_scans:
                    engines_used.append("dom-invariants")
                    all_findings.extend(ingest_dom_data(dom_scans, source_label=target_str))
                axe_reports = capture.get("axe_reports") or []
                if axe_reports:
                    engines_used.append("axe-core")
                    for axe_rep in axe_reports:
                        vp = str(axe_rep.get("viewport") or "") or None
                        all_findings.extend(ingest_axe_data(axe_rep, viewport=vp, source_label=target_str))
                stress_reports = capture.get("stress_reports") or []
                if stress_reports:
                    engines_used.append("stress-motion")
                    stress_findings, stress_summary = ingest_stress_data(
                        stress_reports,
                        source_label=target_str,
                    )
                    all_findings.extend(stress_findings)
                rendered_html = str(capture.get("rendered_html") or "")
                if rendered_html:
                    with tempfile.TemporaryDirectory(prefix="ux-live-html-") as td:
                        html_path = Path(td) / "rendered.html"
                        html_path.write_text(rendered_html, encoding="utf-8")
                        if not disable_impeccable:
                            ran_imp, imp_findings = run_impeccable_detect(html_path, design_md=effective_design_md)
                            if ran_imp:
                                engines_used.append("impeccable-detect")
                                for f in imp_findings:
                                    if f.get("file"):
                                        f["file"] = target_str
                                all_findings.extend(imp_findings)
                        engines_used.append("builtin-static")
                        static_findings = scan_static_target(html_path, design_md=effective_design_md)
                        for f in static_findings:
                            if f.get("file"):
                                f["file"] = target_str
                        all_findings.extend(static_findings)
            else:
                mode = "live-fallback"
        else:
            if stress_list:
                warnings.append(
                    "--stress requires a live http(s):// URL (--live); skipping boundary stress & motion probe in static mode."
                )
            target_path = Path(target_str)
            if not target_path.exists():
                raise FileNotFoundError(f"Probe target does not exist: {target_path}")

            # (a) Optional impeccable binary
            if not disable_impeccable:
                ran_imp, imp_findings = run_impeccable_detect(target_path, design_md=effective_design_md)
                if ran_imp:
                    engines_used.append("impeccable-detect")
                    all_findings.extend(imp_findings)

            # (b) Built-in static scanner (always available, zero-dependency)
            engines_used.append("builtin-static")
            all_findings.extend(scan_static_target(target_path, design_md=effective_design_md))

        # (c) Optional manual DOM invariants report
        if dom_report is not None:
            if not dom_report.is_file():
                raise FileNotFoundError(f"DOM report not found: {dom_report}")
            if "dom-invariants" not in engines_used:
                engines_used.append("dom-invariants")
            all_findings.extend(ingest_dom_report(dom_report))

        # (d) Optional manual axe-core report
        if axe_report is not None:
            if not axe_report.is_file():
                raise FileNotFoundError(f"axe report not found: {axe_report}")
            if "axe-core" not in engines_used:
                engines_used.append("axe-core")
            all_findings.extend(ingest_axe_report(axe_report))
    finally:
        if tmp_design_md is not None and tmp_design_md.exists():
            try:
                tmp_design_md.unlink()
            except OSError:
                pass

    hard_defects = [f for f in all_findings if f["tier"] == "hard_defect"]
    advisory = [f for f in all_findings if f["tier"] == "advisory"]

    counts = {"P0": 0, "P1": 0, "P2": 0, "P3": 0}
    for f in all_findings:
        if f["severity"] in counts:
            counts[f["severity"]] += 1

    report: dict[str, Any] = {
        "schema_version": SCHEMA_VERSION,
        "mode": mode,
        "target": target_str,
        "engines_used": engines_used,
        "summary": {
            "hard_defect_count": len(hard_defects),
            "advisory_count": len(advisory),
            "p0": counts["P0"],
            "p1": counts["P1"],
            "p2": counts["P2"],
            "p3": counts["P3"],
        },
        "hard_defects": hard_defects,
        "advisory": advisory,
    }
    if live_viewports:
        report["viewports"] = live_viewports
    if stress_summary is not None:
        report["stress_summary"] = stress_summary
    if warnings:
        report["warnings"] = warnings
    return report


def _format_text(report: dict[str, Any]) -> str:
    s = report["summary"]
    lines = [
        f"Probe target: {report['target']} (mode={report.get('mode', 'static')})",
        f"Engines: {', '.join(report['engines_used']) or '(none)'}",
        f"Summary: hard_defects={s['hard_defect_count']} (P0={s['p0']}, P1={s['p1']}), "
        f"advisory={s['advisory_count']} (P2={s['p2']}, P3={s['p3']})",
    ]
    ss = report.get("stress_summary")
    if isinstance(ss, dict) and ss.get("enabled"):
        lines.append(
            f"Stress & Motion: scenarios={','.join(ss.get('scenarios_run') or [])}, "
            f"CLS={ss.get('cls_score', 0)}, "
            f"long_text_overflows={ss.get('long_text_overflows', 0)}, "
            f"reduced_motion_violations={ss.get('reduced_motion_violations', 0)}, "
            f"large_list_overflows={ss.get('large_list_overflows', 0)}, "
            f"empty_collapses={ss.get('empty_collapses', 0)}"
        )
    if report.get("warnings"):
        lines.append("\nWarnings:")
        for w in report["warnings"]:
            lines.append(f"  [WARN] {w}")
    if report["hard_defects"]:
        lines.append("\nHard Defects (P0/P1):")
        for f in report["hard_defects"]:
            loc = f"{f['file']}:{f['line']}" if f.get("file") and f.get("line") else (f.get("file") or f["engine"])
            vp_tag = f" @{f['viewport']}" if f.get("viewport") else ""
            lines.append(f"  [{f['severity']}] {f['rule']} ({loc}{vp_tag}): {f['message']}")
    if report["advisory"]:
        lines.append("\nAdvisory (P2/P3):")
        for f in report["advisory"]:
            loc = f"{f['file']}:{f['line']}" if f.get("file") and f.get("line") else (f.get("file") or f["engine"])
            vp_tag = f" @{f['viewport']}" if f.get("viewport") else ""
            lines.append(f"  [{f['severity']}] {f['rule']} ({loc}{vp_tag}): {f['message']}")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run unified deterministic UI/UX probe.")
    parser.add_argument("target", help="Target file, directory, or live http(s):// URL to scan")
    parser.add_argument("--live", action="store_true", help="Force live headless Chrome probe mode")
    parser.add_argument("--viewports", default="", help="Comma-separated WxH viewports for live probe (default: 1440x900,390x844)")
    parser.add_argument(
        "--stress",
        nargs="?",
        const="all",
        default=None,
        help="Run live boundary stress & motion/CLS probes (all or comma-separated: long-text,empty,large-list,reduced-motion,cls)",
    )
    parser.add_argument("--design-md", default="", help="Optional DESIGN.md path for token-drift checks")
    parser.add_argument("--group", default="", help="Optional genimages group name to auto-resolve DESIGN.md")
    parser.add_argument("--workspace", "--dir", dest="workspace", default="./output", help="genimages workspace directory for --group (default: ./output)")
    parser.add_argument("--dom-report", default="", help="Optional dom-invariants.js JSON report")
    parser.add_argument("--axe-report", default="", help="Optional axe-core JSON report")
    parser.add_argument("--out", default="", help="Optional output JSON file path")
    parser.add_argument("--json", action="store_true", help="Print JSON output to stdout")
    args = parser.parse_args(argv)

    report = run_probe(
        args.target,
        design_md=Path(args.design_md) if args.design_md else None,
        group=args.group or None,
        workspace=Path(args.workspace) if args.workspace else None,
        dom_report=Path(args.dom_report) if args.dom_report else None,
        axe_report=Path(args.axe_report) if args.axe_report else None,
        live=args.live,
        viewports=args.viewports or None,
        stress=args.stress,
    )
    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(_format_text(report))

    return 2 if report["summary"]["hard_defect_count"] > 0 else 0


if __name__ == "__main__":
    raise SystemExit(main())
