# ADR-07: v6.2 多维度多审查面（Facet）产品品质与微工艺评审体系

- **状态**：Accepted
- **日期**：2026-12-22
- **关联锚点**：A1, A2, A3, A5

## 1. 背景与根因

前序版本（v6.0/v6.1）解决了场景范式解耦、多 Agent 无冲突聚合与防泄题门禁，但在真实产品评审中仍暴露三类系统性不足：
1. **“玩具感”漏检**：只审查界面已存在的元素是否报错，未审查“场景封装是否完整、是否具备商业级辅助能力与边界自愈”。仅跑通 Happy Path 的 Demo 可能全绿通过。
2. **审美停留在防守层（Anti-Slop）**：缺少对“媒体素材（实景/插画/小视频）、动效与微交互、精致组件与小挂件”等高杠杆质感要素的结构化审查。
3. **单/多 Agent 调度与产出表达割裂**：缺少把“多审查面”封装为统一能力的抽象层——既支持派发多个专业子 Agent 并行审查，也支持单个 Agent 全面多面审查，且最终汇入同一套结构化数据模型（缺陷 `findings` + 成熟度 `maturity` + 跃迁提案 `elevations`）。

## 2. 整体架构设计

### 2.1 六大正交审查维度（底线 → 骨架 → 灵魂）
- **底线层**：`product_completeness`（场景封装与产品完整度，新增）、`safety_trust`（安全、防错与工程体感）
- **骨架层**：`commercial_conversion`（商业逻辑与转化）、`information_architecture`（信息层级与密度）、`interaction_experience`（交互体验与心流）
- **灵魂层**：`aesthetic_metaphor`（视觉气质、媒体素材与微工艺，升级）

### 2.2 一等能力封装：Review Facet（`knowledge/facets.yaml`）
每个 Facet 封装一个完整审查领域（核心原则、玩具级 vs 商业级标尺、关联维度与策略、默认角色与推荐跃迁类型）：
1. `scenario_completeness`（场景封装与产品完整度）
2. `commercial_value`（商业价值与转化逻辑）
3. `ia_cognitive_efficiency`（信息架构与认知效率）
4. `interaction_flow`（交互心流与操作流畅度）
5. `craft_media_motion`（视觉气质、媒体素材、动效与微组件工艺）
6. `safety_engineering`（安全护栏、防错与工程体感）

### 2.3 统一调度原语（Single-Agent Comprehensive vs Multi-Agent Parallel）
`KnowledgeRegistry.plan_dispatch(surface_mode, facets=..., dispatch_mode='auto|single|multi')` 与 `ux.py knowledge plan`：
- `single`：生成 1 份融合多 Facet 的综合评审计划，单 Agent 一次完整覆盖；
- `multi`：按 Facet 自动拆分为 N 路专业视角（各自独立 `role` / `run_name` / `tactics`），共享只读证据并发执行。
- 无论单 Agent 还是多 Agent，最终均落盘 `ui-review-record/v6`，进入同一套聚合引擎。

### 2.4 双轨产出模型：缺陷修复（`findings`）+ 成熟度定级（`maturity`）+ 跃迁提案（`elevations`）
- `maturity`：`toy`（玩具/Demo 级）| `functional`（可用级）| `commercial`（商业专业级），支持全局与按场景定级，记录具体 `toy_signals`。
- `elevations[]`：面向产品迭代的高杠杆升级方案，分 6 类：`encapsulation` / `media_asset` / `motion_microinteraction` / `micro_widget` / `visual_craft` / `workflow_shortcut`，记录 `current_mediocrity` → `proposed_upgrade` → `expected_gain` 与 `impact`/`effort`。
- UX Atlas 空间 `02` 升级为 3×6 矩阵、成熟度徽章与独立的“跃迁提案”视图；`brief-export` 同步输出双轨可执行 Brief。
