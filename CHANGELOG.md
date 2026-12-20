# Changelog

All notable changes to `ui-ux-walkthrough` are documented in this file.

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
