#!/usr/bin/env python3
"""Unified CLI entry point for ui-ux-walkthrough v6.0.

Primary Intent Primitives (recommended for collaborating agents):
  context      One-shot focused project context (ontology, mode/tactics, PRD/V6, open P0/P1, rev)
  submit       Validate & aggregate frames/reviews, with optional ontology coverage merge
  verify       Unified closure gate across ontology, PRD/V6, reviews, diff, and probes

Underlying Orthogonal Toolset:
  lint         Validate .pm/ux-scene-graph.yaml structure & coverage
  brief        Compile a JIT Phase-Gated Clean-Room delegation prompt
  validate     Validate *-frames.yaml trace (or --resolve <frame_id>)
  summarize    Auto-derive Markdown report skeleton from *-frames.yaml
  diff         Viewport-aware cross-version semantic diff between two traces
  merge        Merge trace coverage, preview_image & broken edges back into ontology
  probe        Run unified deterministic UI/UX probe (static + DOM + axe + optional impeccable)
  visual-diff  Verify visual baseline fidelity against observed I/P frames
  knowledge    Inspect, resolve, lint, stats, or propose v6 experience library entries
  review       Validate, aggregate, diff, changeset, and export multi-agent *-review.yaml records
  schema       Emit Draft 2020-12 JSON Schema for v6 contracts (zero-guesswork agent access)
  prd-check    Verify bidirectional alignment between SceneGraph, V6 ProductProject/PRD, and reviews
  taste        Product Taste & Judgment Engine (validate/compile-brief/check-verdict/diff/calibrate/metabolism)
  kit          Golden Slice Registry & <3000-token Implementation Design Kit Compiler (list-slices/extract-slice/compile)
  dissect      1:1 full-page screenshot, bbox skeleton & real motion choreography capture (Node/Playwright)
  atlas        Start the 3-Space Interactive UX Atlas Decision Workbench
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent


def _load(name: str, filename: str):
    path = SCRIPT_DIR / filename
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


USAGE = """Usage: {prog} <command> [args...]

Primary Agent Intent Primitives (v6):
  context      [--project-dir .] [--scene <id>] [--mode ...] [--facets ...] [--dispatch single|multi|auto] [--focus ...] [--json]
  submit       [--project-dir .] [--review <f.yaml> ...] [--frames <f.yaml> ...] [--merge] [--json]
  verify       [--project-dir .] [--baseline-reviews <dir>] [--fail-on-p0-p1] [--json]

Orthogonal Toolset:
  lint         <ux-scene-graph.yaml> [--json]
  brief        --ontology <graph.yaml> [--track leaf|spine] [--scenes a,b | --auto-next N] ...
  validate     <frames.yaml> [--ontology <graph.yaml>] [--resolve <frame_id>] [--json]
  summarize    <frames.yaml> [--ontology <graph.yaml>]
  diff         <old-frames.yaml> <new-frames.yaml> [--json]
  merge        --ontology <graph.yaml> [--frames <f.yaml> ...] [--mark-stale a,b] [--write]
  probe        <target|url> [--live] [--stress [all|long-text,empty,large-list,reduced-motion,cls]] [--viewports 1440x900,390x844] [--design-md <path>] [--group <name> --workspace <dir>] [--dom-report <json>] [--axe-report <json>] [--out <json>] [--json]
  visual-diff  --contract <visual-contract.json> (--frames <frames.yaml> | --actual <shot.png> --scene <scene> --region <region> --viewport <WxH> [--variant default]) [--out <json>] [--json]
  knowledge    <list|resolve|plan|lint|propose|stats> [--dir <dir>] [--reviews-dir <dir>] [--mode ...] [--facets ...] [--dispatch single|multi|auto] [--page-role ...] [--dimensions ...] [--focus ...] [--has-prd] [--json]
  review       <validate|audit|aggregate|diff|brief-export|changeset|challenge> [args...]
  guard-prompt <prompt-file|-> [--strict] [--json]
  schema       <review|ontology|knowledge|decision|all>
  prd-check    --ontology <graph.yaml> --prd <v6-dir|prd.json> [--reviews-dir <dir>] [--json]
  taste        <validate|stats|compile-brief|check-verdict|diff|calibrate|metabolism|propose|curate|ingest-proposals> [args...]
  kit          <list-slices|extract-slice|compile> [args...]
  dissect      <url> --id <subject-id> --out <subject-dir> [--max-height 7200]
  atlas        [--project <id>=<dir> ... | --project-dir .] [--port 8790] [--host 0.0.0.0]
"""


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else list(argv)
    prog = Path(sys.argv[0]).name or "ux-walkthrough"
    usage = USAGE.format(prog=prog).strip()
    if not args or args[0] in ("-h", "--help", "help"):
        print(usage)
        return 0

    cmd, rest = args[0], args[1:]
    if cmd in ("context", "submit", "verify"):
        return _load("intent_hub", "intent_hub.py").main(rest, subcmd=cmd)
    if cmd == "lint":
        return _load("validate_ontology", "validate-ontology.py").main(rest)
    if cmd == "brief":
        mod = _load("compile_brief", "compile-brief.py")
        old_argv = sys.argv
        try:
            sys.argv = ["compile-brief.py", *rest]
            return mod.main()
        finally:
            sys.argv = old_argv
    if cmd == "validate":
        return _load("validate_frames", "validate-frames.py").main(rest)
    if cmd == "summarize":
        return _load("validate_frames", "validate-frames.py").main([*rest, "--summarize"])
    if cmd == "diff":
        return _load("validate_frames", "validate-frames.py").main(["--diff", *rest])
    if cmd == "merge":
        return _load("merge_trace", "merge-trace.py").main(rest)
    if cmd == "probe":
        return _load("probe_hub", "probe_hub.py").main(rest)
    if cmd == "visual-diff":
        return _load("visual_diff", "visual_diff.py").main(rest)
    if cmd == "knowledge":
        return _load("knowledge_registry", "knowledge_registry.py").main(rest)
    if cmd == "review":
        return _load("review_hub", "review_hub.py").main(rest)
    if cmd == "guard-prompt":
        return _load("prompt_guard_cli", "prompt_guard_cli.py").main(rest)
    if cmd == "schema":
        return _load("schema_hub", "schema_hub.py").main(rest)
    if cmd == "prd-check":
        return _load("prd_check", "prd_check.py").main(rest)
    if cmd == "taste":
        eng_path = SCRIPT_DIR.parent / "reference_kit" / "judgment" / "engine.py"
        spec = importlib.util.spec_from_file_location("reference_kit_engine", eng_path)
        if spec is None or spec.loader is None:
            raise RuntimeError(f"Cannot load {eng_path}")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        old_argv = sys.argv
        try:
            sys.argv = ["ux.py taste", *rest]
            return mod.main()
        finally:
            sys.argv = old_argv
    if cmd == "kit":
        kc_path = SCRIPT_DIR.parent / "reference_kit" / "scripts" / "kit_compiler.py"
        spec = importlib.util.spec_from_file_location("reference_kit_compiler", kc_path)
        if spec is None or spec.loader is None:
            raise RuntimeError(f"Cannot load {kc_path}")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        old_argv = sys.argv
        try:
            sys.argv = ["ux.py kit", *rest]
            return mod.main()
        finally:
            sys.argv = old_argv
    if cmd == "dissect":
        import subprocess
        script = SCRIPT_DIR.parent / "reference_kit" / "scripts" / "capture_dissection.mjs"
        return subprocess.call(["node", str(script), *rest])
    if cmd == "atlas":
        mod = _load("serve_atlas", "serve-atlas.py")
        old_argv = sys.argv
        try:
            sys.argv = ["serve-atlas.py", *rest]
            return mod.main()
        finally:
            sys.argv = old_argv

    print(f"Unknown command: {cmd}\n\n{usage}", file=sys.stderr)
    return 2


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, KeyError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        raise SystemExit(1)
