#!/usr/bin/env python3
"""Export examples/minimal + viewer/ into site/public/demo/ for static read-only UX Atlas."""

from __future__ import annotations

import importlib.util
import json
import shutil
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
SITE_DIR = REPO_ROOT / "site"
DEMO_OUT = SITE_DIR / "public" / "demo"
MINIMAL_DIR = REPO_ROOT / "examples" / "minimal"
VIEWER_DIR = REPO_ROOT / "viewer"

VIEWER_FILES = [
    "tokens.css",
    "styles.css",
    "i18n.js",
    "ui.js",
    "domain.js",
    "store.js",
    "view-map.js",
    "view-studio.js",
    "view-analysis.js",
    "view-probes.js",
    "view-visual-diff.js",
    "view-reviews.js",
    "view-flywheel.js",
    "atlas.js",
]


def _load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def main() -> int:
    serve_mod = _load_module("serve_atlas", REPO_ROOT / "scripts" / "serve-atlas.py")
    frm_mod = _load_module("validate_frames", REPO_ROOT / "scripts" / "validate-frames.py")

    ontology_path = MINIMAL_DIR / ".pm" / "ux-scene-graph.yaml"
    frames_dir = MINIMAL_DIR / ".pm" / "experiments"
    payload = serve_mod.build_atlas_payload(MINIMAL_DIR, ontology_path, frames_dir)
    public_payload = {k: v for k, v in payload.items() if k != "_allowed_images"}
    public_payload["project_dir"] = "examples/minimal"
    public_payload["ontology_path"] = "examples/minimal/.pm/ux-scene-graph.yaml"

    by_id = {
        t["run_id"]: t["doc"]
        for t in public_payload["traces"]
        if not t.get("validation", {}).get("errors")
    }
    static_diffs = {}
    for old_id, old_doc in by_id.items():
        for new_id, new_doc in by_id.items():
            if old_id != new_id:
                static_diffs[f"{old_id}__{new_id}"] = frm_mod.semantic_diff(old_doc, new_doc)
    public_payload["static_diffs"] = static_diffs

    if DEMO_OUT.exists():
        shutil.rmtree(DEMO_OUT)
    DEMO_OUT.mkdir(parents=True, exist_ok=True)

    (DEMO_OUT / "atlas-data.json").write_text(
        json.dumps(public_payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    for fname in VIEWER_FILES:
        shutil.copy2(VIEWER_DIR / fname, DEMO_OUT / fname)

    html = (VIEWER_DIR / "index.html").read_text(encoding="utf-8")
    html = (
        html.replace('href="/static/', 'href="./')
        .replace('src="/static/', 'src="./')
        .replace('href="/favicon.ico"', 'href="/favicon.svg"')
        .replace('src="/logo-mark.svg"', 'src="/assets/logo-mark.svg"')
    )
    (DEMO_OUT / "index.html").write_text(html, encoding="utf-8")

    screens_out = DEMO_OUT / "screens"
    screens_out.mkdir(parents=True, exist_ok=True)
    for png in sorted((MINIMAL_DIR / "screens").glob("*.png")):
        shutil.copy2(png, screens_out / png.name)

    print(
        f"Exported static Atlas demo -> {DEMO_OUT.relative_to(REPO_ROOT)} "
        f"({len(public_payload['traces'])} traces, {len(static_diffs)} diffs, "
        f"{len(list(screens_out.glob('*.png')))} screens)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
