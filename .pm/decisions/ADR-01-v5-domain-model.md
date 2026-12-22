# ADR-01: v5 Platform Domain Model & Object Boundaries

## Context
v5.0 established initial YAML files and a basic review aggregator, but lacked:
1. Fine-grained `page_role` targeting inside `knowledge/` (coarse `surface_mode` alone cannot distinguish a pricing section from a multi-step form or dense data table).
2. Cross-version finding lifecycle tracking (`ReviewDiff`).
3. First-class human adjudication records that seamlessly participate in multi-agent aggregation without overwriting agent files.
4. Bidirectional `SceneGraph <-> ProductPRD` alignment verification.

## Domain Model (Core Aggregates & Value Objects)

```text
ExperienceLibrary (knowledge/)
  ├── Dimension (5 orthogonal axes)
  ├── SurfaceMode (operate | persuade | experience | read)
  ├── PageRole (landing_hero | pricing_trust | data_table | multi_step_form | agent_chat_workspace | canvas_editor | docs_article | settings_console)
  └── Tactic (layer, dimension, applies_to_modes[], applies_to_page_roles[], focus_tags[], requires_prd, prompt_guidance, red_flags[], evidence_expected)

ProductWorkspace (<project_dir>/.pm/)
  ├── SceneGraph (ux-scene-graph.yaml)          # Static interaction ontology (supports surface_mode, page_role, prd_path, prd_screen_id)
  ├── ProductPRD (prd.json / prd.yaml)          # genimages-compatible PRD (screens, journeys, entities, key_blocks)
  ├── JourneyTrace[] (*-frames.yaml)            # Immutable observed facts (I/P/T StateFrames + screenshots)
  ├── ProbeReport[] (*-probe.json)              # Deterministic DOM/a11y/anti-slop facts
  ├── ReviewRecord[] (*-review.yaml)            # Conflict-free per-agent & human judgments (schema: ui-review-record/v5)
  └── HumanDecisions (human-decisions-review.yaml) # Atomic ReviewRecord written by human via UX Atlas (author.role='human')

Derived Analytical Views (Never Hand-Edited)
  ├── AggregatedReview  (3-Layer x 5-Dim matrix, per-target tag cloud, consensus, conflicts, prd_feedback, optimization_queue)
  ├── ReviewDiff        (cross-round finding lifecycle: resolved | open | regressed | new)
  ├── PrdAuditReport    (SceneGraph <-> ProductPRD coverage gaps, unmapped screens, PRD critique summary)
  └── OptimizationBrief (prioritized Markdown/JSON handoff for downstream builder agents)
```

## Key Invariants
1. **Single Authoritative Home per Fact**: Facts live in `*-frames.yaml` & `*-probe.json`; judgments live in `*-review.yaml`; human adjudications are themselves valid `ui-review-record/v5` documents (`author.role: human`, `author.agent_id: human-po`) with `decisions[]` or `findings[]` overrides, so aggregation stays 100% unified.
2. **Stable Finding Fingerprinting**: For cross-round `review diff`, each finding has a deterministic fingerprint `(scene_id|prd_screen_id, component_id|ux_id, dimension, tactic_id|normalized_title)` so fixes and regressions are tracked accurately even when finding IDs change between runs.
3. **Data-Driven Experience Library**: Adding a new `page_role` or `tactic` requires zero Python edits and is guarded by `ux.py knowledge lint`.
