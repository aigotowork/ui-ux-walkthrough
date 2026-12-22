# ADR-02: Zero-Guesswork Agent Contracts & Unified CLI Surface

## Context
Collaborating agents should never guess YAML field names, enum values, or cross-file linkage rules from prose alone.

## CLI Contracts (`scripts/ux.py`)

### 1. `ux.py schema <target> [--json]`
Emits strict JSON Schema (Draft 2020-12) for machine consumption:
- `review`: Full JSON Schema for `ui-review-record/v5` (`*-review.yaml`), dynamically populated with valid `surface_mode`, `dimension`, and `tactic_id` enums from `knowledge/`.
- `ontology`: Full JSON Schema for `.pm/ux-scene-graph.yaml` (including `surface_mode`, `page_role`, `prd_path`, `prd_screen_id`).
- `knowledge`: Schema for `knowledge/{dimensions,modes,tactics}.yaml`.
- `decision`: Schema for `POST /api/review/decision` payload.
- `all`: Combined bundle of all schemas.

### 2. `ux.py review diff <old_path> <new_path> [--json] [--out <file>]`
Compares two review directories (or files) representing Round N vs Round N+1:
- Computes stable finding fingerprints.
- Classifies every active finding into:
  - `resolved`: present in `old`, absent or `reverse_check.verdict == reject` in `new`.
  - `open`: present in both `old` and `new` with same or lower severity.
  - `regressed`: present in both with higher severity (e.g., `P2 -> P0`), OR previously resolved/pass layer verdict flipped to `fail`.
  - `new`: newly discovered in `new`.
- Returns structured JSON summary (`closure_rate`, counts per status, detailed items) and readable Markdown/CLI output.

### 3. `ux.py prd-check --ontology <graph.yaml> --prd <prd.json> [--reviews-dir <dir>] [--json]`
Bidirectional audit between `ProductPRD` and `SceneGraph` (+ optional `*-review.yaml`):
- Checks every PRD screen has a mapped `Scene` (via `prd_screen_id` or `ux_scene_id`).
- Checks every `Scene.prd_screen_id` exists in `ProductPRD.screens`.
- Checks declared PRD `states` (e.g. `empty`, `error`) have corresponding `edge_state` scenes or frame coverage.
- Aggregates `prd_alignment` (`violates_prd`, `prd_gap`, `prd_flaw`) and `prd_feedback[]` from reviews per PRD screen.
- Exits non-zero only on broken references (`errors`), emits structured `warnings` for coverage gaps.

### 4. `ux.py knowledge <list|resolve|lint|propose>`
- `resolve`: adds `--page-role <role>` alongside `--mode`, `--dimensions`, `--focus`, `--has-prd`.
- `lint`: validates all YAML files in `knowledge/` (unique IDs, valid layers/dimensions/modes/page_roles, non-empty guidance and red_flags).
- `propose --dir <reviews_dir> [--json]`: mines recurring findings/tags across reviews (frequency >= 2 or multi-agent consensus) and emits candidate `tactics.yaml` entries for human/lead review.
