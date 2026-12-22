# ADR-05: v6.0 统一领域模型、意图原语、3 空间决策工作台与经验飞轮

- **状态**：Accepted
- **日期**：2026-12-22
- **关联锚点**：A1, A2, A3, A4, A5

## 1. 背景与根因诊断

v5.0 跑通了多 Agent 评审原型，但全量审视暴露出 6 个系统性根因：
1. **贫血字典 + 过程式脚本**：13 个脚本互相 `importlib` 动态加载，核心枚举与校验规则散落在 5 个文件，易漂移。
2. **v4/v5 双轨债务**：旧 L1~L4 与新三层五维并存，`SKILL.md` 仍将工作台 `×10` 写成全局铁律。
3. **UX Atlas 违背自身 IA 原则**：7 个按技术产物拆分的平级 Tab 迫使人类在评审、实景、帧链、探针之间反复跳页。
4. **缺少上游 V6 设计图谱对接**：`prd_check` 仅支持旧版单文件 `prd.json`，未适配 `product-design-system` V6 目录聚合（`meta.json`/`graph.json`/`stream.json`/`screens/*.md`）与 ChangeSet 提案输出。
5. **心智模型与证据权重偏平**：缺少 `Persona × JourneyStage` 一等建模、缺少证据强度加权、人类裁决缺少 `expected_rev` 乐观并发保护。
6. **经验库缺少真实反馈飞轮**：无法基于人类 `accept`/`reject` 裁决自动计算策略信噪比（采纳率/误报率）。

## 2. 架构决策

### 2.1 统一领域模型层（`ui_ux_walkthrough/domain/`）
- `constants.py`：全平台唯一枚举真源（层级、维度、严重度、旅程阶段、证据强度权重、Schema 版本）。
- `models.py`：强类型 dataclass（`PersonaContext`、`EvidenceBundle`、`ReviewFinding`、`HumanDecision`、`TacticMetric`），内置确定性证据强度评分（`compute_evidence_strength`）。
- `product_bridge.py`：双模产品图谱适配器，统一加载 V6 目录聚合与旧版 `prd.json`/`prd.yaml`，并提供 `export_changeset_proposal()` 将 `prd_feedback` 与已采纳评审项转为上游 V6 `ChangeSet` 提案。

### 2.2 面向协作 Agent 的 3 大意图原语（`scripts/intent_hub.py`）
保留全部 13 个底层命令，新增 3 个高内聚意图主原语：
- `ux.py context`：单次调用返回聚焦项目上下文（本体摘要、模式与命中策略、PRD/V6 摘要、未决 P0/P1、覆盖缺口、`decisions_rev`、下一步建议）。
- `ux.py submit`：单次调用完成帧链/评审记录校验、多 Agent 聚合、可选图谱覆盖率回写与策略信噪比更新。
- `ux.py verify`：统一闭环门禁（`lint` + `prd-check` + `review validate/aggregate` + `review diff` + 探针硬缺陷汇总），返回确定性 `passed` 与阻塞清单。

### 2.3 乐观并发 + 经验飞轮
- `human-decisions-review.yaml` 维护单调递增 `rev`；`POST /api/review/decision` 支持 `expected_rev`，冲突返回 HTTP `409 Conflict`。
- `compute_tactic_metrics()` 关联 `findings[].tactic_id` 与人类 `accept`/`reject` 裁决及 `reverse_check`，产出每条策略的采纳率、误报率与健康状态（`healthy` / `noisy` / `uncalibrated`），通过 `ux.py knowledge stats` 与 Atlas 空间 3 暴露。

### 2.4 UX Atlas 3 空间人机决策工作台
将 7 个平级 Tab 重构为 3 个任务导向空间（完全兼容旧版 `#mode=...` 哈希直达）：
1. **空间 1 · 产品与旅程地图 (`explore`)**：整合产品地图 / 实景解剖 / 体验轨迹。
2. **空间 2 · 评审与决策中心 (`decide`)**：主从分栏决策台，选中评审项时右侧直接内嵌证据截图、场景实景、关联探针硬缺陷、证据强度评分、乐观并发裁决与 V6 ChangeSet 导出，零跳 Tab。
3. **空间 3 · 演进与经验库 (`evolve`)**：整合语义对照 / 机器探针 / 视觉基准 / 经验库信噪比与 PRD 覆盖体检。

## 3. 兼容性与迁移
- `ui-review-record/v5` 与 `ui-review-record/v6` 同时被校验器与聚合器接受；新增字段（`persona`、`journey_stage`、`rev`）均为向后兼容可选扩展。
- 既有 39 项单元测试必须 100% 通过，并新增 v6 契约、并发、飞轮与桥接测试。
