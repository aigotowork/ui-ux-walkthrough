# Multi-Agent Review Record 契约规范（`*-review.yaml` · v6.2）

本规范定义单 Agent 综合评审、多 Agent 并发评审与人类裁决针对**同一套共享产品资源**（`SceneGraph`、`ProductProject V6 / ProductPRD`、`StateFrame` 帧链、截图与探针报告）落盘的结构化契约。

> **机器单一事实源**：写任何评审文件前，先执行 `python3 scripts/ux.py schema review` 获取最新 Draft 2020-12 JSON Schema（动态包含全部有效枚举）。

---

## 一、核心协作原则（Conflict-Free Multi-Agent）

1. **共享资源只读引用**：评审过程中绝不覆盖 `.pm/ux-scene-graph.yaml`、上游产品图谱或共享 `*-frames.yaml`。
2. **一角色一文件**：每个评审 Agent（或人类）写入独立原子文件：
   `.pm/experiments/<run_name>-<role>-review.yaml`（`schema: ui-review-record/v6`）。
3. **平台确定性聚合与质量验收**：
   - `ux.py review validate`：强校验 Schema 与本体/PRD 引用；
   - `ux.py review audit`：5 维 100 分制验收子 Agent 交付质量（隔离纯净度 / 证据强度 / 诊断深度 / 覆盖度 / 成熟度与跃迁提案），不达标自动生成 `rework_prompt`；
   - `ux.py review aggregate` & UX Atlas 空间 `02`：聚合 **3×6 矩阵**、证据强度加权队列、多 Agent 共识与分歧、产品成熟度（`toy` / `functional` / `commercial`）、高杠杆跃迁提案（`elevations[]`）与 `prd_feedback`。

---

## 二、三层心智 × 六大维度 × 六大审查面（Facets）

| 心智层级 (`layer`) | 核心审视问题 |
|---|---|
| `L1_mental_value` | 用户旅程状态、核心诉求与“嗨点”、场景封装完整度（去玩具感）、商业转化与 PRD 合理性 |
| `L2_structure_flow` | 整页/全流程宏观结构、叙事弧线、信息层级与密度、领域封装、跨场景连续性与可逆性 |
| `L3_interaction_craft` | 高频交互成本、视觉气质/媒体素材/动效微交互、精致微组件/小挂件、安全防错与工程体感 |

六大正交审查维度（`knowledge/dimensions.yaml`）：
- 底线层：`product_completeness`（场景封装与产品完整度）、`safety_trust`（安全、防错与工程体感）
- 骨架层：`commercial_conversion`（商业逻辑与转化）、`information_architecture`（信息层级与密度）、`interaction_experience`（交互体验与心流）
- 灵魂层：`aesthetic_metaphor`（视觉气质、媒体素材与微工艺）

六大审查面（`knowledge/facets.yaml`）：`scenario_completeness` / `commercial_value` / `ia_cognitive_efficiency` / `interaction_flow` / `craft_media_motion` / `safety_engineering`。

---

## 三、完整 Schema 范例（`ui-review-record/v6`）

```yaml
version: 6
schema: ui-review-record/v6
review_id: landing-craft-20261222
created_at: "2026-12-22"

author:
  agent_id: agent-craft-01
  role: craft_visual_reviewer

context:
  surface_mode: persuade         # operate | persuade | experience | read
  page_role: landing_hero        # 可选，见 knowledge/modes.yaml page_roles
  selection_mode: user_directed  # user_directed | agent_selected
  journey_stage: discover        # discover | evaluate | onboard | core_loop | edge_recovery | manage
  persona:
    persona_id: first_time_tech_lead
    journey_stage: discover
    proficiency: first_time      # first_time | occasional | power_user
    goal: "3 秒判断产品是否达到商业工程级，而非玩具 Demo"
  facets: [scenario_completeness, craft_media_motion]
  dimensions: [product_completeness, aesthetic_metaphor]
  focus: [anti-toy, media, motion]
  scenes: [landing_home]
  trace_ids: [site-spine-20261222]
  prd_path: .pm/prd.json

maturity:
  overall: functional            # toy | functional | commercial
  summary: "主路径清晰，但缺少真实交互微视频与可体验样本，视觉记忆点偏弱。"
  toy_signals:
    - "核心能力仅用静态文字卡片描述，缺少实景演示"
  by_scene:
    landing_home: functional

layer_verdicts:
  L1_mental_value: { status: warn, summary: "核心痛点说清了，但商业级可信证据不足。" }
  L2_structure_flow: { status: pass, summary: "叙事弧线与信息主次清晰。" }
  L3_interaction_craft: { status: warn, summary: "媒体素材与微交互手感仍有明显提升空间。" }

annotations:
  - id: A-01
    target:
      kind: scene                # scene | component | ux_id | frame | prd_screen
      ref: landing_home
      bbox: [0.05, 0.08, 0.9, 0.34]
    dimension: aesthetic_metaphor
    sentiment: friction          # positive | friction | question | risk
    tags: [weak_media_assets, monotone_rhythm]
    note: "首屏右侧仅放静态文本列表，缺少能一眼看懂价值的实景图或短演示视频。"

findings:
  - id: F-01
    title: "首屏核心能力宣称缺少真实实景或动态演示证据"
    severity: P1                 # P0 | P1 | P2 | P3
    layer: L1_mental_value       # L1_mental_value | L2_structure_flow | L3_interaction_craft
    dimension: aesthetic_metaphor
    root_cause_layer: Narrative  # Narrative | DomainModel | IA | Interaction | Style | Safety
    tactic_id: media_asset_richness_fidelity
    target:
      scene_id: landing_home
      component_id: hero
      prd_screen_id: landing-home
    evidence:
      trace_id: site-spine-20261222
      frame_refs: [F-01]
      screenshots: [.pm/experiments/site-screens/01-hero.png]
      metrics: "首屏有效视觉实证面积 0%，纯文本占比 82%"
    prd_alignment:
      status: prd_gap            # matches | violates_prd | prd_gap | prd_flaw | not_applicable
      prd_screen_id: landing-home
      note: "PRD 未定义首屏可交互预览或微视频素材要求。"
    diagnosis:
      user_mindset: "首次访问，快速判断这是成熟平台还是玩具脚本"
      gap: "只看到抽象文字宣称，看不到真实多 Agent 评审与证据抽屉效果"
      root_cause: "首屏设计停留在功能清单思维，未以高保真媒体资产建立第一眼信任"
    optimization:
      target_state: "首屏嵌入真实 UX Atlas 决策台高清实景图或 8 秒循环微视频"
      fix_scope: [prd, media, layout]
      verification_criteria: "首屏折叠线之上可见高清实景证据，3 秒理解率达标"
    reverse_check:
      verdict: keep              # keep | downgrade | reject
      rationale: "直接提升陌生访客信任与转化，不增加首屏文字噪音"

elevations:
  - id: E-01
    title: "在首屏嵌入 8 秒静音循环实景微视频与可切换视口预览微件"
    category: media_asset        # encapsulation | media_asset | motion_microinteraction | micro_widget | visual_craft | workflow_shortcut
    dimension: aesthetic_metaphor
    impact: high                 # high | medium | low
    effort: medium               # low | medium | high
    target:
      scene_id: landing_home
      component_id: hero
    current_mediocrity: "当前首屏以纯文字和静态框体表达平台能力，质感停留在可用级。"
    proposed_upgrade: "展示真实 3 空间工作台切换与内联证据抽屉的 8 秒高清微视频，并配 1-click 桌面/移动切换小挂件。"
    expected_gain: "将首屏第一眼质感从 functional 跃升至 commercial，显著降低理解与试用门槛。"

prd_feedback:
  - prd_screen_id: landing-home
    issue_type: conversion_gap   # missing_scenario | mental_mismatch | unrealistic_flow | conversion_gap | good_design
    summary: "PRD 缺少首屏实景媒体证据块定义。"
    evidence_refs: [F-01]
    suggested_prd_change: "在 landing-home 中新增 interactive-proof-media 区块并指定素材规范。"
```

---

## 四、常用 CLI 命令

```bash
# 0. 获取机器可读 JSON Schema（零猜测接入）
python3 scripts/ux.py schema review

# 1. 查看、校验、规划单/多 Agent 调度或查看策略信噪比
python3 scripts/ux.py knowledge list
python3 scripts/ux.py knowledge lint
python3 scripts/ux.py knowledge plan --mode persuade --dispatch multi
python3 scripts/ux.py knowledge stats --dir .pm/experiments

# 2. 校验与验收子 Agent 评审交付质量（5 维 100 分门禁）
python3 scripts/ux.py review validate .pm/experiments/*-review.yaml --ontology .pm/ux-scene-graph.yaml
python3 scripts/ux.py review audit .pm/experiments/*-review.yaml --min-score 70

# 3. 聚合多 Agent 评审、跨轮次追踪、导出双轨 Brief 与 V6 ChangeSet
python3 scripts/ux.py review aggregate --dir .pm/experiments --json
python3 scripts/ux.py review diff round1/ round2/
python3 scripts/ux.py review brief-export --dir .pm/experiments --out .pm/experiments/optimization-brief.md
python3 scripts/ux.py review changeset --dir .pm/experiments --out .pm/experiments/changeset.json
```
