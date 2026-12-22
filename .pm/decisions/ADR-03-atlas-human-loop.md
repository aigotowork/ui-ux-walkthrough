# ADR-03: UX Atlas Human-in-the-Loop Decision Workbench

## Context
UX Atlas Tab 7 (`评审与优化`) is currently read-only. Humans cannot resolve multi-agent conflicts, accept/reject findings, or jump from a review card directly into the corresponding Scene anatomy (`Mode 2`) or Frame replay (`Mode 3`).

## Architecture & API Contract

### 1. Human Decision Writeback Endpoint (`POST /api/review/decision?project=<id>`)
- Request JSON:
  ```json
  {
    "target_key": "scene:landing_home",
    "finding_id": "F-agent-conv",
    "review_id": "rev-1",
    "action": "accept | reject | resolve_conflict | note",
    "severity_override": "P0 | P1 | P2 | P3 | null",
    "note": "Human rationale / final decision"
  }
  ```
- Storage: Atomically upserts into `<project_dir>/.pm/experiments/human-decisions-review.yaml` (a valid `schema: ui-review-record/v5` file with `author: { agent_id: "human-po", role: "human" }` and a first-class `decisions[]` list).
- Aggregation (`review_hub.py`): Consumes `decisions[]` from any review with `author.role == "human"`:
  - Marks matching findings in `optimization_queue` with `human_decision: { action, note, severity_override, decided_at }`.
  - If `action == "reject"`, moves finding out of active `optimization_queue` (or marks `dismissed: true`).
  - If `action == "resolve_conflict"`, marks the corresponding conflict item as `resolved: true` with the human rationale.
- Cache: Invalidates `_ATLAS_CACHE` immediately after atomic write and returns `{ status: "ok", decision, reviews_aggregate }`.

### 2. Cross-View Deep Linking (`viewer/view-reviews.js`)
- Every finding card with `target.scene_id` renders a button `查看实景` → `store.selectScene(scene_id, { enterStudio: true, compId })`.
- Every finding card with `evidence.trace_id` & `evidence.frame_refs[0]` renders a button `回放帧` → `store.jumpToDiffFrame(trace_id, frame_id, { returnMode: 'reviews', returnLabel: '返回评审与优化' })`.
- Conflict cards in `共享资源打标` sub-tab include inline human adjudication actions (`采纳/保留`, `驳回/忽略`, `记录裁决意见`).
- Responsive layout polish for both `1440x900` desktop and `390x844` mobile viewports (no horizontal overflow, touch targets >= 32px, clean matrix scrolling).
