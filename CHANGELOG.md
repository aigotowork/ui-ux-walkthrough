# Changelog

All notable changes to `ui-ux-walkthrough` are documented in this file.

## [7.0.0] - 2026-12-22

### Changed & Refactored (Breaking Architectural Cleanup)
- **Unified Python Package (`ui_ux_walkthrough/{storage,taste,kit,cli}`)**: Replaced procedural `reference_kit/` scripts and 8 disconnected hand-written JSON schemas with object-oriented `TasteEngine`, `KitCompiler`, and `AtomicFileStore` backed by **Pydantic v2** (single-source-of-truth validation + live Draft 2020-12 JSON Schema export via `ux-walkthrough schema taste|kit|all`), **Typer** CLI, and cross-platform **filelock**.
- **Read-Only Seed vs Mutable State Separation**: Immutable seed catalogs and primitives live in `ui_ux_walkthrough/data/` (packaged cleanly via `pyproject.toml` `package-data`), while runtime overlays (`proposals.jsonl`, `taste-calibrations.jsonl`, `metabolism.json`, `slice-usage.json`, `custom-slices.json`) persist safely in `UX_WALKTHROUGH_STATE_DIR` / `.pm/walkthrough-state/` / `~/.local/share/ui-ux-walkthrough/` — never mutating `site-packages`.
- **Experience Library ↔ Taste Bridge (`ui_ux_walkthrough/domain/taste_bridge.py`)**: Unified v6 `surface_mode`/`page_role` and 6 dimensions with Taste `D1–D8` and 10 archetypes; `ux-walkthrough context` now embeds `design_kit_recommendation` directly, and `ux-walkthrough kit compile` accepts `--surface-mode`.
- **Modular Node Dissector (`dissector/`)**: Split the 1,796-line `capture_dissection.mjs` monolith into `dissector/{package.json, browser.mjs, motion.mjs, capture.mjs}` with explicit `playwright-core` dependency declaration.
- **Zero Legacy Duplication**: Removed the legacy `reference_kit/` directory completely and reduced `scripts/ux.py` to a 14-line shim delegating to `ui_ux_walkthrough.cli:main`.

## [6.3.0] - 2026-12-22

### Added
- **Reference Kit Submodule (`reference_kit/`) & First-Class CLI Subcommands (`ux.py taste|kit|dissect`)**: Integrated the double-blind A/B validated taste judgment, golden slice registry, and `<3000 tokens` Implementation Design Kit compiler directly into `ui-ux-walkthrough` with zero machine-specific paths.
- **Ledger Metabolism & Top-6 Injection Budget (`ux.py taste metabolism|compile-brief`)**: Tracks rule `hit_count`, `accepted_count`, and `dismissed_count` across anti-patterns (19) and upgrade-patterns (22), auto-demoting noisy rules and enforcing a Top-6 injection budget to prevent context dilution.
- **Category-Isolated Golden Slices & Executable Primitives (`ux.py kit`)**: Ships 9 clean cross-category golden slices (launch sites + operational workbenches/dashboards) backed by portable CSS/TS primitives (including `diagnostic-metric-sparkline.css`, `health-distribution-strip.css`, `master-detail-workbench.css`, and `keyboard-list-nav.ts` v2), rejecting cross-category padding with explicit `coverage_gaps`.
- **1:1 Dissection & Motion Choreography Capture (`ux.py dissect`)**: Captures full-page screenshots, exact element `bbox` wireframe blueprints, and real animation/keyframe choreography specs.
- **Regression Suite (`tests/test_reference_kit.py`)**: End-to-end verification covering taste validation, Top-6 budget, category isolation, zero absolute path leakage, and Design Kit compilation.

## [6.2.0] - 2026-12-22

### Added
- **Multi-Facet Product Quality & Craft System (`ADR-07`)**: Expanded Experience Library to **6 dimensions × 6 review facets × 26 tactics** (`knowledge/{dimensions,facets,modes,tactics}.yaml`), covering anti-toy scenario encapsulation, media asset fidelity, motion/micro-interaction craft, micro-widgets, and engineering resilience.
- **Unified Single/Multi-Agent Dispatch (`ux.py knowledge plan`)**: Supports `--dispatch single|multi|auto` and `ux.py brief --facets` so teams can run either one comprehensive agent or parallel specialist agents sharing immutable evidence.
- **Commercial Maturity & Elevation Proposals**: Extended `ui-review-record/v6` with `maturity` (`toy` | `functional` | `commercial`) and `elevations[]` across Schema, validation, aggregation, dual-track Optimization Brief export, and UX Atlas Space `02` (3×6 matrix + Elevations view).
- **Pre-Dispatch Anti-Leakage & Post-Dispatch Quality Gates (`ADR-06`, M12)**: Added `ux.py guard-prompt` (blocks source path/symbol/solution/step leaks before dispatch), `ux.py review audit` (5-dimension 100-pt deliverable quality gate with auto `rework_prompt`), role-routed `SKILL.md`, `references/orchestrator-guide.md`, and `references/reviewer-guide.md`.
- **Unified Domain Kernel, 3 Intent Primitives & 3-Space UX Atlas (`v6.0`, `ADR-05`)**: Added `ui_ux_walkthrough/domain/`, `ux.py context|submit|verify`, `ProductProject V6` bridge + `ux.py review changeset`, `Persona × JourneyStage`, evidence weighting, `expected_rev` optimistic concurrency (HTTP 409), conflict challenge briefs (`ux.py review challenge`), and flywheel calibration (`ux.py knowledge stats`).

## [4.2.0] - 2026-12-20

### Added
- **Standalone repository & packaging**: `pyproject.toml` (`ux-walkthrough` CLI entry point), PolyForm Noncommercial License 1.0.0, GitHub Actions CI, brand SVG marks (`assets/logo.svg`, `assets/logo-mark.svg`), and runnable `examples/minimal/` project.
- **3-level friction attribution (`friction_target`)**: Explicit `control` (`ux_id`), `component` (`component_id`), and `scene` (`related_components`) attribution in `StateFrame`, validated by `validate-frames.py` with `[MISSING_FRICTION_TARGET]` warnings and deterministic legacy inference in UX Atlas.
- **UX Atlas v7 workflow upgrade**:
  - Global Issues List with severity, attribution scope, and scene filters plus round-trip frame navigation.
  - Component-level friction badges on Mode 2 hotspots, quick chips, and inspector cards with one-click developer fix-context export.
  - Compact frame range pills, auto-centering map viewport scrolling, and full-brightness default map view.
  - Diff view resolution tags and direct hotspot drill-down.
- **Unified CLI (`scripts/ux.py`)**: Single entry point covering `lint`, `brief`, `validate`, `summarize`, `diff`, `merge`, and `atlas`.
- **DOM & Telemetry Probes**: `scripts/dom-invariants.js` and `scripts/telemetry-snippet.js` aligned with `data-ux-id`.
