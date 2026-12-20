#!/usr/bin/env python3
"""Unified CLI entry point for ui-ux-walkthrough v4.2.

Subcommands:
  lint       Validate .pm/ux-scene-graph.yaml structure & coverage
  brief      Compile a JIT Phase-Gated Clean-Room delegation prompt
  validate   Validate *-frames.yaml trace (or --resolve <frame_id>)
  summarize  Auto-derive Markdown report skeleton from *-frames.yaml
  diff       Viewport-aware cross-version semantic diff between two traces
  merge      Merge trace coverage, preview_image & broken edges back into ontology
  atlas      Start the Interactive UX Atlas web viewer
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

Commands:
  lint       <ux-scene-graph.yaml> [--json]
  brief      --ontology <graph.yaml> [--track leaf|spine] [--scenes a,b | --auto-next N] ...
  validate   <frames.yaml> [--ontology <graph.yaml>] [--resolve <frame_id>] [--json]
  summarize  <frames.yaml> [--ontology <graph.yaml>]
  diff       <old-frames.yaml> <new-frames.yaml> [--json]
  merge      --ontology <graph.yaml> [--frames <f.yaml> ...] [--mark-stale a,b] [--write]
  atlas      [--project-dir .] [--port 8790] [--host 0.0.0.0]
"""


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else list(argv)
    prog = Path(sys.argv[0]).name or "ux-walkthrough"
    usage = USAGE.format(prog=prog).strip()
    if not args or args[0] in ("-h", "--help", "help"):
        print(usage)
        return 0

    cmd, rest = args[0], args[1:]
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
