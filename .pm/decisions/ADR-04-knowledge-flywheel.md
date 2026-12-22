# ADR-04: Experience Library Expansion (`page_role`) & Knowledge Flywheel

## Context
Real products mix distinct module roles within a single `surface_mode`. A SaaS `operate` app has dense data tables, multi-step forms, settings consoles, and AI chat workspaces; a `persuade` site has a landing hero, interactive proof, and pricing/trust blocks.

## Design
1. Add `page_roles` registry inside `knowledge/modes.yaml` (or dedicated `knowledge/page_roles.yaml` — decision: add `page_roles` section in `knowledge/modes.yaml` to keep 3 clean files: `dimensions.yaml`, `modes.yaml`, `tactics.yaml`).
2. Canonical `page_role` values:
   - `landing_hero` (首屏价值钩子与主转化)
   - `pricing_trust` (定价方案、信任背书与异议消除)
   - `data_table` (高密度数据列表、筛选与分诊)
   - `multi_step_form` (多步表单、复杂配置与防错)
   - `agent_chat_workspace` (对话/Agent 协作与产物审阅面)
   - `canvas_editor` (无限画布/空间编排工作区)
   - `docs_article` (长文文档、API 参考与代码示例)
   - `settings_console` (系统设置、权限与危险操作区)
3. Expand `knowledge/tactics.yaml` from 12 to 20 high-signal tactics covering all `page_role`s and mobile ergonomics (`mobile_ergonomics_thumb_reach`).
4. Allow optional `page_role` on `Scene` in `.pm/ux-scene-graph.yaml` (validated by `validate-ontology.py`, consumed automatically by `compile-brief.py` and `knowledge_registry.py`).
5. Knowledge Flywheel (`ux.py knowledge propose`): scans `*-review.yaml` files for recurring friction tags or findings across runs/agents and proposes structured new tactic drafts + `ux.py knowledge lint` enforces schema hygiene.
