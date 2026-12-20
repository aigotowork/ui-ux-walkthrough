<p align="center">
  <img src="assets/logo.svg" alt="ui-ux-walkthrough — See like a user. Prove with state frames. Fix at the root." width="760" />
</p>

<p align="center">
  <strong>See like a user. Prove with state frames. Fix at the root.</strong><br />
  <em>以用户之眼发现，以状态帧为证，从根因重构体验。</em>
</p>

<p align="center">
  <a href="https://ui-ux-walkthrough.aigotowork.work">Website</a> ·
  <a href="README.zh-CN.md">中文文档</a> ·
  <a href="ARCHITECTURE.md">Architecture</a> ·
  <a href="SKILL.md">Agent Skill</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="LICENSE">License</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-4.2.0-0ea5e9?style=flat-square" alt="Version 4.2.0" />
  <img src="https://img.shields.io/badge/python-3.10%2B-3b82f6?style=flat-square" alt="Python 3.10+" />
  <img src="https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-6366f1?style=flat-square" alt="PolyForm Noncommercial 1.0.0" />
</p>

---

`ui-ux-walkthrough` is an engineering-grade **UI/UX Walkthrough Methodology, CLI Toolchain, AI Agent Skill, and Interactive UX Atlas**.

Most UI reviews fail in one of two ways: vague prose feedback with dead screenshots, or brittle click-scripts that pass while real users get stuck. `ui-ux-walkthrough` replaces both with a **single-source-of-truth** workflow:

1. **Static Interaction Ontology (`.pm/ux-scene-graph.yaml`)** — Models `UserNeed -> Scene -> Pattern -> Component -> Affordance` and `TransitionEdge` so structural overload and dead-end flows are caught *before* release.
2. **Differential StateFrames (`*-frames.yaml`)** — Turns every walkthrough screenshot into structured **I-Frame / P-Frame / T-Frame** cognitive evidence with positive boolean assertions and 3-level friction attribution (`control` / `component` / `scene`).
3. **Phase-Gated Clean-Room Walkthroughs** — Isolates first-person user intuition (Stage 1) from rule-based diagnosis (Stage 2–3) and reverse sanity checks (Stage 4), preventing source-code contamination and false-positive nitpicks.
4. **Interactive UX Atlas (`ux.py atlas`)** — A zero-build web viewer that turns your ontology and traces into a live product map, hotspot studio, global issues list, and viewport-aware semantic diff dashboard.

## Core Workflow

```text
Design / Structure:  .pm/ux-scene-graph.yaml  (Static Ontology)
                        │
                        ├── ux.py lint        -> Structural warnings, overload & coverage
                        ├── ux.py brief       -> JIT Phase-Gated Clean-Room brief
                        ▼
Live Walkthrough:    Browser + dom-invariants.js + telemetry-snippet.js
                        │
                        └── .pm/experiments/<run>-frames.yaml  (I/P/T StateFrames)
                                 │
                                 ├── ux.py validate   -> Hard gate (Errors == 0) + attribution check
                                 ├── ux.py summarize  -> Derived Markdown report skeleton
                                 ├── ux.py diff       -> Viewport-aware semantic diff
                                 ├── ux.py merge      -> Backfill coverage, previews & broken edges
                                 └── ux.py atlas      -> Interactive UX Atlas web viewer
```

## Quick Start

### 1. Install as CLI Tool

```bash
git clone https://github.com/aigotowork/ui-ux-walkthrough.git
cd ui-ux-walkthrough
python3 -m pip install -e .
```

Or run directly without installation (requires Python 3.10+ and `PyYAML>=6,<7`):

```bash
python3 -m pip install 'PyYAML>=6,<7'
python3 scripts/ux.py --help
```

### 2. Try the Minimal Example

```bash
# Lint the interaction ontology
python3 scripts/ux.py lint examples/minimal/.pm/ux-scene-graph.yaml

# Validate a differential StateFrame trace
python3 scripts/ux.py validate examples/minimal/.pm/experiments/onboarding-frames.yaml \
  --ontology examples/minimal/.pm/ux-scene-graph.yaml

# Derive a Markdown report skeleton
python3 scripts/ux.py summarize examples/minimal/.pm/experiments/onboarding-frames.yaml \
  --ontology examples/minimal/.pm/ux-scene-graph.yaml

# Launch Interactive UX Atlas
python3 scripts/ux.py atlas --project-dir examples/minimal --port 8790
```

Open `http://127.0.0.1:8790` in your browser to explore the Product Map, Hotspot Studio, Journey Replay & Global Issues List, and Semantic Diff.

In another terminal, run `curl -fsS http://127.0.0.1:8790/api/atlas | python3 -m json.tool` and look for `onboarding-demo` under `traces`. This read-only endpoint is internal to the viewer. Use the CLI for automation. See the [demo capture guide](examples/minimal/README.md) to replay all three screenshots.

### 3. Install as an AI Agent Skill

This repository includes `SKILL.md` at the root and works out of the box with coding agents that support skills (OpenCode, Claude Code, etc.):

```bash
# Example: symlink into OpenCode skills directory
ln -s "$(pwd)" ~/.config/opencode/skills/ui-ux-walkthrough
```

## CLI Reference

| Command | Purpose |
|---|---|
| `ux.py lint <graph.yaml> [--json]` | Validate ontology structure, overload thresholds, `bbox`/`guide_flows`, and coverage |
| `ux.py brief --ontology <graph.yaml> [--track leaf\|spine] [--phase explore\|diagnose]` | Compile a minimal JIT Clean-Room delegation brief |
| `ux.py validate <frames.yaml> [--ontology <graph.yaml>] [--resolve <frame_id>]` | Enforce StateFrame schema, inheritance chain, controlled assertions, and `friction_target` |
| `ux.py summarize <frames.yaml> [--ontology <graph.yaml>]` | Auto-derive friction distribution, moments, attribution targets, and ontology drift |
| `ux.py diff <old-frames.yaml> <new-frames.yaml> [--json]` | Viewport-aware cross-version semantic diff with regression and untested-scope tracking |
| `ux.py merge --ontology <graph.yaml> --frames <f.yaml> [--write]` | Merge audited coverage, `preview_image`, and `broken_transitions` back into the ontology |
| `ux.py atlas [--project-dir .] [--host 127.0.0.1] [--port 8790]` | Serve the Interactive UX Atlas web application |

> When installed via `pip install -e .`, all subcommands are also available as `ux-walkthrough <command>`.

## Interactive UX Atlas

- **Mode 1 · Product Map**: Spatial scene graph with guide-flow overlays, trace overlays, compact frame range badges, auto-centering navigation, and drill-down friction inspector.
- **Mode 2 · Live Studio & Hotspots**: Real screenshots overlaid with component `bbox` hotspots, affordance chips, component-level friction badges, and one-click developer fix-context export.
- **Mode 3 · Journey Replay & Global Issues**: Frame-by-frame I/P/T trace playback plus a site-wide Issues List filterable by severity (`frustrated` / `mismatch` / `hesitation`), attribution scope (`control` / `component` / `scene`), and scene.
- **Mode 4 · Audit & Semantic Diff**: Coverage audit, structural warnings, and cross-version semantic diff highlighting resolved items, regressions, and untested high-risk scopes.

## Repository Layout

```text
ui-ux-walkthrough/
├── SKILL.md                  # AI Agent Skill entry point
├── ARCHITECTURE.md           # Architecture & contract design
├── assets/                   # SVG brand marks (logo.svg, logo-mark.svg)
├── references/               # Ontology, StateFrame, Pattern Invariants & Lens specs
├── scripts/                  # Unified CLI (ux.py), validators, compiler, probes & Atlas server
├── viewer/                   # Zero-build modular frontend for UX Atlas
├── ui_ux_walkthrough/        # Python package entry point for pip / console script
├── examples/minimal/         # Runnable example ontology + trace
└── tests/                    # Automated unittest regression suite
```

## Testing

```bash
python3 -m unittest discover -s tests -v
for f in viewer/*.js scripts/*.js; do node --check "$f"; done
```

## License

Licensed under the **[PolyForm Noncommercial License 1.0.0](LICENSE)**.

- **Free for noncommercial use**: Personal projects, research, education, open-source noncommercial work, and internal experimentation.
- **Commercial use requires a separate commercial license**: For-profit business operations, commercial product development, consulting, or SaaS offerings require authorization from `aigotowork`. Please open an issue on [GitHub](https://github.com/aigotowork/ui-ux-walkthrough/issues) to inquire about commercial licensing.
