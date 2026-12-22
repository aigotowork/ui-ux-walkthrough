"""Unified Typer CLI entry point for `ux-walkthrough` and `scripts/ux.py` (v7).

Provides native, strongly-typed Typer command groups for `taste`, `kit`,
`dissect`, and `schema` (Pydantic v2 live JSON Schemas), plus clean delegation
for existing v6 walkthrough/atlas/review/probe subcommands.
"""

from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
from pathlib import Path
from typing import Annotated, Literal, Optional

import typer

from . import __version__
from .kit.compiler import KitCompiler
from .storage import AtomicFileStore, locate_repo_asset
from .taste.engine import TasteEngine

app = typer.Typer(
    name="ux-walkthrough",
    help="UI/UX Walkthrough v7 — Interaction Ontology, Clean-Room Review, Taste Engine & Design Kit Compiler.",
    no_args_is_help=True,
    add_completion=False,
)
taste_app = typer.Typer(help="Product Taste & Judgment Engine (Pydantic v2 + Ledger Metabolism).", no_args_is_help=True)
kit_app = typer.Typer(help="Golden Slice Registry & <3000-token Implementation Design Kit Compiler.", no_args_is_help=True)
app.add_typer(taste_app, name="taste")
app.add_typer(kit_app, name="kit")


def _load_legacy_script(name: str, filename: str):
    scripts_dir = locate_repo_asset("scripts")
    path = scripts_dir / filename
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _run_legacy(name: str, filename: str, rest: list[str], *, subcmd: str | None = None, argv_mode: bool = False) -> None:
    mod = _load_legacy_script(name, filename)
    if subcmd is not None:
        code = mod.main(rest, subcmd=subcmd)
    elif argv_mode:
        old = sys.argv
        try:
            sys.argv = [filename, *rest]
            code = mod.main()
        finally:
            sys.argv = old
    else:
        code = mod.main(rest)
    raise typer.Exit(code=int(code or 0))


@app.callback(invoke_without_command=True)
def root_callback(
    version: Annotated[bool, typer.Option("--version", "-V", help="Show version and exit.")] = False,
) -> None:
    if version:
        typer.echo(f"ui-ux-walkthrough {__version__}")
        raise typer.Exit(0)


# ======================== NATIVE TYPER: TASTE ========================

@taste_app.command("validate")
def taste_validate(
    state_dir: Annotated[Optional[Path], typer.Option(help="Mutable state directory.")] = None,
) -> None:
    """Validate archetypes, presets, ledgers, proposals, and calibrations."""
    eng = TasteEngine(state_dir=state_dir)
    errors, counts = eng.validate()
    if errors:
        typer.echo(f"FAIL: {len(errors)} judgment system error(s)", err=True)
        for e in errors:
            typer.echo(f"  - {e}", err=True)
        raise typer.Exit(1)
    typer.echo(
        f"OK: judgment system v7 ({counts['archetypes']} archetypes, "
        f"{counts['presets']} expectation presets, "
        f"{counts['anti_patterns']} anti-patterns, "
        f"{counts['upgrade_patterns']} upgrade-patterns, "
        f"{counts['proposals_pending']} pending proposals, "
        f"{counts['calibrations']} calibrations)"
    )


@taste_app.command("stats")
def taste_stats(
    state_dir: Annotated[Optional[Path], typer.Option(help="Mutable state directory.")] = None,
) -> None:
    """Show knowledge coverage density per archetype."""
    eng = TasteEngine(state_dir=state_dir)
    typer.echo("Archetype Knowledge Density:")
    for a in eng.load_archetypes().archetypes:
        typer.echo(
            f"  - {a.id:22s} | {a.name:10s} | "
            f"AP={len(a.anti_pattern_ids):2d} UP={len(a.upgrade_pattern_ids):2d} "
            f"BM={len(a.benchmark_anchors)} | density={a.density_target}"
        )


@taste_app.command("compile-brief")
def taste_compile_brief(
    archetype: Annotated[list[str], typer.Option("--archetype", help="Archetype ID (repeatable).")] ,
    ratio: Annotated[Optional[list[float]], typer.Option("--ratio", help="Optional blend ratio per archetype.")] = None,
    expectation: Annotated[Optional[str], typer.Option(help="Expectation preset ID or JSON path.")] = None,
    mode: Annotated[Literal["audit", "teardown", "design"], typer.Option(help="Judgment mode.")] = "audit",
    target: Annotated[str, typer.Option(help="Target product name.")] = "<unspecified-target>",
    emit_skeleton: Annotated[Optional[Path], typer.Option(help="Write verdict JSON skeleton to path.")] = None,
    max_ap: Annotated[int, typer.Option(help="Top-K anti-patterns budget (0=unlimited).")] = 6,
    max_up: Annotated[int, typer.Option(help="Top-K upgrade-patterns budget (0=unlimited).")] = 6,
    as_json: Annotated[bool, typer.Option("--json", help="Emit JSON instead of Markdown.")] = False,
    state_dir: Annotated[Optional[Path], typer.Option(help="Mutable state directory.")] = None,
) -> None:
    """Compile a dynamic 3-layer judgment brief with Top-K metabolism budget."""
    eng = TasteEngine(state_dir=state_dir)
    brief = eng.compile_brief(
        archetype_ids=archetype,
        expectation_spec=expectation,
        mode=mode,
        target=target,
        ratios=ratio,
        max_ap=max_ap,
        max_up=max_up,
    )
    if emit_skeleton:
        AtomicFileStore.write_json(emit_skeleton, eng.build_verdict_skeleton(brief))
        typer.echo(f"SKELETON: wrote {emit_skeleton}", err=True)
    if as_json:
        typer.echo(json.dumps(brief, ensure_ascii=False, indent=2))
    else:
        typer.echo(eng.format_brief_markdown(brief), nl=False)


@taste_app.command("check-verdict")
def taste_check_verdict(
    file: Annotated[Path, typer.Argument(help="Path to verdict JSON.")],
    verify_files: Annotated[bool, typer.Option("--verify-files", help="Verify screenshot files exist.")] = False,
    state_dir: Annotated[Optional[Path], typer.Option(help="Mutable state directory.")] = None,
) -> None:
    """Validate a verdict JSON report against strict Pydantic v2 + anti-fluff gates."""
    eng = TasteEngine(state_dir=state_dir)
    ok, summary = eng.check_verdict(file, verify_files=verify_files)
    typer.echo(json.dumps(summary, ensure_ascii=False, indent=2))
    if not ok:
        raise typer.Exit(1)


@taste_app.command("diff")
def taste_diff(
    before: Annotated[Path, typer.Argument(help="Baseline verdict JSON.")],
    after: Annotated[Path, typer.Argument(help="Updated verdict JSON.")],
    state_dir: Annotated[Optional[Path], typer.Option(help="Mutable state directory.")] = None,
) -> None:
    """Compare two verdicts (before vs after) across all 8 taste dimensions."""
    eng = TasteEngine(state_dir=state_dir)
    typer.echo(json.dumps(eng.diff_verdicts(before, after), ensure_ascii=False, indent=2))


@taste_app.command("calibrate")
def taste_calibrate(
    list_all: Annotated[bool, typer.Option("--list", help="List recorded calibrations.")] = False,
    target: Annotated[str, typer.Option(help="Product target name.")] = "",
    dimension: Annotated[str, typer.Option(help="Dimension D1..D8.")] = "",
    direction: Annotated[Literal["overestimate", "underestimate", "misclassified"], typer.Option()] = "overestimate",
    archetypes: Annotated[str, typer.Option(help="Comma-separated archetype IDs or *.")] = "*",
    note: Annotated[str, typer.Option(help="Human disagreement note.")] = "",
    state_dir: Annotated[Optional[Path], typer.Option(help="Mutable state directory.")] = None,
) -> None:
    """Record or list human-vs-agent taste disagreement calibrations."""
    eng = TasteEngine(state_dir=state_dir)
    if list_all:
        cals = eng.load_calibrations()
        if not cals:
            typer.echo("No taste calibrations recorded yet.")
            return
        for c in cals:
            typer.echo(f"  [{c.id}] {c.dimension} ({c.direction}) @ {c.target}: {c.note}")
        return
    if not target or not dimension or not note:
        typer.echo("Error: calibrate requires --target, --dimension, and --note (or --list)", err=True)
        raise typer.Exit(2)
    archs = [x.strip() for x in archetypes.split(",") if x.strip()]
    rec = eng.add_calibration(target, dimension, direction, note, archetypes=archs)  # type: ignore[arg-type]
    typer.echo(f"CALIBRATED: {rec.id} ({rec.dimension} {rec.direction}) -> injected into future briefs")


@taste_app.command("metabolism")
def taste_metabolism(
    report: Annotated[bool, typer.Option("--report", help="Print metabolism health report.")] = False,
    entry_id: Annotated[str, typer.Option("--id", help="Ledger entry ID (AP-* or UP-*).")] = "",
    outcome: Annotated[Literal["hit", "accepted", "dismissed"], typer.Option()] = "hit",
    state_dir: Annotated[Optional[Path], typer.Option(help="Mutable state directory.")] = None,
) -> None:
    """Record or inspect ledger hit/accepted/dismissed metabolism signals."""
    eng = TasteEngine(state_dir=state_dir)
    if report:
        rows = []
        for kind, entries in (("AP", eng.load_anti_patterns()), ("UP", eng.load_upgrade_patterns())):
            for e in entries:
                m = e.metabolism
                if m.hit_count or m.accepted_count or m.dismissed_count:
                    rows.append((kind, e.id, m.hit_count, m.accepted_count, m.dismissed_count, e.title))
        if not rows:
            typer.echo("No metabolism signals recorded yet (all entries at baseline priority).")
            return
        typer.echo("Ledger Metabolism Signals:")
        for kind, eid, h, a, d, title in sorted(rows, key=lambda r: (-r[2], -r[3], r[1])):
            typer.echo(f"  [{kind}] {eid:28s} hit={h} acc={a} dis={d} | {title}")
        return
    if not entry_id:
        typer.echo("Error: metabolism requires --report or --id <AP-*/UP-*>", err=True)
        raise typer.Exit(2)
    typer.echo(json.dumps(eng.record_metabolism(entry_id, outcome), ensure_ascii=False))


@taste_app.command("ingest-proposals")
def taste_ingest_proposals(
    file: Annotated[Path, typer.Argument(help="Validated verdict JSON.")],
    state_dir: Annotated[Optional[Path], typer.Option(help="Mutable state directory.")] = None,
) -> None:
    """Idempotently import ledger_proposals from a validated verdict into proposals.jsonl."""
    eng = TasteEngine(state_dir=state_dir)
    typer.echo(json.dumps(eng.ingest_proposals(file), ensure_ascii=False))


@taste_app.command("curate")
def taste_curate(
    list_pending: Annotated[bool, typer.Option("--list", help="List pending proposals.")] = False,
    approve: Annotated[Optional[str], typer.Option(help="Approve proposal ID into custom ledger.")] = None,
    reject: Annotated[Optional[str], typer.Option(help="Reject proposal ID.")] = None,
    reason: Annotated[str, typer.Option(help="Optional rejection reason.")] = "",
    state_dir: Annotated[Optional[Path], typer.Option(help="Mutable state directory.")] = None,
) -> None:
    """Curate pending ledger proposals (approve into mutable overlay or reject)."""
    eng = TasteEngine(state_dir=state_dir)
    if list_pending:
        pending = [p for p in eng.load_proposals() if p.status == "proposed"]
        if not pending:
            typer.echo("No pending proposals.")
            return
        for p in pending:
            typer.echo(f"  [{p.kind}] {p.id} — {p.title} (archetypes={','.join(p.archetypes)})")
        return
    if approve:
        entry = eng.curate_proposal(approve, "approve")
        typer.echo(f"APPROVED: {entry['id']} promoted to custom ledger")
        return
    if reject:
        entry = eng.curate_proposal(reject, "reject", reason=reason)
        typer.echo(f"REJECTED: {entry['id']}")
        return
    typer.echo("Error: curate requires --list, --approve, or --reject", err=True)
    raise typer.Exit(2)


# ======================== NATIVE TYPER: KIT ========================

@kit_app.command("list-slices")
def kit_list_slices(
    as_json: Annotated[bool, typer.Option("--json", help="Emit JSON.")] = False,
    state_dir: Annotated[Optional[Path], typer.Option(help="Mutable state directory.")] = None,
) -> None:
    """List all registered Golden Slices (seed + mutable overlays)."""
    kc = KitCompiler(state_dir=state_dir)
    slices = kc.load_slices()
    if as_json:
        typer.echo(json.dumps({"schema_version": 2, "slices": [s.model_dump() for s in slices]}, ensure_ascii=False, indent=2))
        return
    for s in slices:
        typer.echo(f"{s.id:34s} [{s.lens:6s}] [{s.quality_status:5s}] {s.title} (uses={s.usage.use_count})")


@kit_app.command("compile")
def kit_compile(
    verdict: Annotated[Optional[Path], typer.Option("--verdict", help="Optional verdict JSON file for audit-transform.")] = None,
    archetype: Annotated[Optional[list[str]], typer.Option("--archetype", help="Target archetype ID (repeatable).")] = None,
    surface_mode: Annotated[Optional[str], typer.Option("--surface-mode", help="v6 surface_mode bridge (persuade|operate|experience|read).")] = None,
    page_role: Annotated[str, typer.Option("--page-role", help="Optional v6 page_role.")] = "",
    expectation: Annotated[Optional[str], typer.Option(help="Expectation preset ID.")] = None,
    slices: Annotated[Optional[list[str]], typer.Option("--slice", help="Explicit slice IDs.")] = None,
    max_slices: Annotated[int, typer.Option(help="Max slices to prescribe.")] = 3,
    target: Annotated[Optional[str], typer.Option(help="Target product name.")] = None,
    slot_bindings: Annotated[Optional[Path], typer.Option(help="JSON file mapping slot_id -> bound text.")] = None,
    record_usage: Annotated[bool, typer.Option("--record-usage", help="Increment cooldown usage.")] = False,
    fmt: Annotated[Literal["md", "json"], typer.Option("--format", help="Output format.")] = "md",
    out: Annotated[Optional[Path], typer.Option(help="Optional output file path.")] = None,
    state_dir: Annotated[Optional[Path], typer.Option(help="Mutable state directory.")] = None,
) -> None:
    """Compile a <3000-token executable Implementation Design Kit with strict category isolation."""
    kc = KitCompiler(state_dir=state_dir)
    bindings_map = AtomicFileStore.read_json(slot_bindings) if slot_bindings else None
    kit = kc.compile(
        verdict_path=verdict,
        archetypes=archetype,
        surface_mode=surface_mode,
        page_role=page_role,
        expectation_id=expectation,
        slice_ids=slices,
        max_slices=max_slices,
        target_name=target,
        slot_bindings_map=bindings_map,
        record_usage=record_usage,
    )
    out_text = json.dumps(kit.model_dump(), ensure_ascii=False, indent=2) + "\n" if fmt == "json" else kit.markdown
    if out:
        AtomicFileStore.write_text(out, out_text)
        typer.echo(
            f"Compiled {kit.kit_id} -> {out} (~{kit.estimated_tokens} tokens, "
            f"{len(kit.prescribed_slices)} slices, {len(kit.coverage_gaps)} gaps)"
        )
    else:
        typer.echo(out_text, nl=False)


# ======================== NATIVE TYPER: DISSECT & SCHEMA ========================

@app.command("dissect", context_settings={"allow_extra_args": True, "ignore_unknown_options": True})
def cmd_dissect(ctx: typer.Context) -> None:
    """1:1 full-page screenshot, bbox skeleton & real motion choreography capture (Node/Playwright)."""
    script = locate_repo_asset("dissector") / "capture.mjs"
    raise typer.Exit(subprocess.call(["node", str(script), *ctx.args]))


@app.command("schema", context_settings={"allow_extra_args": True, "ignore_unknown_options": True})
def cmd_schema(ctx: typer.Context) -> None:
    """Emit Draft 2020-12 JSON Schemas (review|ontology|knowledge|decision|taste|kit|all)."""
    args = list(ctx.args)
    if args and args[0] in ("taste", "kit"):
        payload = TasteEngine.json_schemas() if args[0] == "taste" else KitCompiler.json_schemas()
        typer.echo(json.dumps(payload, ensure_ascii=False, indent=2))
        raise typer.Exit(0)
    _run_legacy("schema_hub", "schema_hub.py", args)


# ======================== PASS-THROUGH V6 ORTHOGONAL COMMANDS ========================

_LEGACY_MAP: dict[str, tuple[str, str, str | None, bool]] = {
    "context": ("intent_hub", "intent_hub.py", "context", False),
    "submit": ("intent_hub", "intent_hub.py", "submit", False),
    "verify": ("intent_hub", "intent_hub.py", "verify", False),
    "lint": ("validate_ontology", "validate-ontology.py", None, False),
    "brief": ("compile_brief", "compile-brief.py", None, True),
    "validate": ("validate_frames", "validate-frames.py", None, False),
    "merge": ("merge_trace", "merge-trace.py", None, False),
    "probe": ("probe_hub", "probe_hub.py", None, False),
    "visual-diff": ("visual_diff", "visual_diff.py", None, False),
    "knowledge": ("knowledge_registry", "knowledge_registry.py", None, False),
    "review": ("review_hub", "review_hub.py", None, False),
    "guard-prompt": ("prompt_guard_cli", "prompt_guard_cli.py", None, False),
    "prd-check": ("prd_check", "prd_check.py", None, False),
    "atlas": ("serve_atlas", "serve-atlas.py", None, True),
}


def _register_passthrough(cmd_name: str, mod_name: str, filename: str, subcmd: str | None, argv_mode: bool) -> None:
    @app.command(
        cmd_name,
        context_settings={"allow_extra_args": True, "ignore_unknown_options": True},
        help=f"Run `{cmd_name}` (v6 orthogonal toolset).",
    )
    def _cmd(ctx: typer.Context) -> None:
        _run_legacy(mod_name, filename, list(ctx.args), subcmd=subcmd, argv_mode=argv_mode)


for _cmd_name, (_m, _f, _s, _a) in _LEGACY_MAP.items():
    _register_passthrough(_cmd_name, _m, _f, _s, _a)


@app.command("summarize", context_settings={"allow_extra_args": True, "ignore_unknown_options": True})
def cmd_summarize(ctx: typer.Context) -> None:
    """Auto-derive Markdown report skeleton from *-frames.yaml."""
    _run_legacy("validate_frames", "validate-frames.py", [*ctx.args, "--summarize"])


@app.command("diff", context_settings={"allow_extra_args": True, "ignore_unknown_options": True})
def cmd_diff(ctx: typer.Context) -> None:
    """Viewport-aware cross-version semantic diff between two traces."""
    _run_legacy("validate_frames", "validate-frames.py", ["--diff", *ctx.args])


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else list(argv)
    try:
        app(args=args, prog_name="ux-walkthrough", standalone_mode=True)
        return 0
    except SystemExit as exc:
        if exc.code is None:
            return 0
        return int(exc.code) if isinstance(exc.code, int) else 1
    except (OSError, ValueError, KeyError) as exc:
        typer.echo(f"Error: {exc}", err=True)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
