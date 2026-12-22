# 任务清单（Tasks — v6.0）

| id | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
|---|---|---|---|---|---|---|
| **T-601** | 建立 `ui_ux_walkthrough/domain/` 统一领域模型与枚举真源 | A2, A4 | **done** | `constants.py` / `models.py` / `product_bridge.py` 落地，所有脚本复用单一真源 | `ui_ux_walkthrough/domain/*` | 已完成 |
| **T-602** | V6 `ProductProject` 目录聚合适配 + ChangeSet 导出 | A4 | **done** | `prd-check` / `atlas` / `review changeset` 同时支持 V6 目录聚合与旧版 `prd.json` | `test_v6_product_bridge_and_changeset_export` | 已完成 |
| **T-603** | `Persona×JourneyStage` + 证据强度加权 + 分歧质证提示 + `expected_rev` 409 并发 | A1, A3 | **done** | Schema/校验/聚合/REST API 全链路生效并通过回归单测 | `test_optimistic_concurrency_and_tactic_flywheel` | 已完成 |
| **T-604** | 经验飞轮：`compute_tactic_metrics` + `ux.py knowledge stats` | A5 | **done** | 基于人类裁决自动统计策略采纳率、误报率与健康状态 | `ux.py knowledge stats` + `view-flywheel.js` | 已完成 |
| **T-605** | 3 大意图级 Agent 原语：`ux.py context / submit / verify` | A2 | **done** | 单次调用输出聚焦上下文、统一提交与闭环门禁判定 | `test_intent_primitives_context_submit_verify` | 已完成 |
| **T-606** | UX Atlas 3 空间决策工作台（探索 / 决策+内联证据抽屉 / 演进+飞轮） | A3 | **done** | 3 空间导航 + 兼容旧哈希 + 零跳页核对证据 + 409 提示 + 双视口零硬缺陷 | live probe `hard_defects=0` | 已完成 |
| **T-607** | v4/v5 双轨收口、文档与版本统一至 6.0.0、全量自动化测试 | A1–A5 | **done** | `pyproject.toml`/`__init__.py`/`SKILL.md`/`ARCHITECTURE.md`/`README*` 对齐 6.0.0，43/43 单测绿 | `unittest` 43/43 OK | 已完成 |
| **T-608** | 真实浏览器双视口审查 + 全新零先验 Agent 实战盲审与闭环修复 | A1–A5 | **done** | 真 Chrome live probe 0 硬缺陷 + 独立 Agent 7/7 通过且 P1/P2 全清零 | B-23 / B-24 全闭环 | 已完成 |
| **T-701** | 确定性防泄题引擎 `prompt_guard.py` + `ux.py guard-prompt` + `brief --goal-file` 阻断 | A1, A2 | **done** | 5 类泄题规则全拦截、允许 harness 合法路径、单测与 CLI 实测通过 | `test_v61_governance_and_flywheel.py` | 已完成 |
| **T-702** | 双角色引导体系：`SKILL.md` 路由表 + `orchestrator-guide.md` + `reviewer-guide.md` | A2 | **done** | 主控与子 Agent 职责/命令/红线/泄题熔断协议清晰分离 | `SKILL.md` / `references/*-guide.md` | 已完成 |
| **T-703** | 经验飞轮自动降权（`knowledge resolve --reviews-dir`）+ 分歧质证（`review challenge`） | A1, A5 | **done** | 高误报策略自动降权附校准提示；生成的中立质证 Brief 自身通过 `guard-prompt` | `test_v61_governance_and_flywheel.py` | 已完成 |
| **T-801** | v6.2 多审查面体系：6 维 × 6 Facet × 26 策略 + 单/多 Agent 调度（`knowledge plan`）+ `maturity`/`elevations` 全链路与 Atlas 空间 02 升级 | A1, A2, A3, A5 | **done** | `knowledge lint` 0 错误、50/50 单测绿、`node --check` 绿、单/多 Agent 计划与双轨 Brief 实测通过 | `test_v62_multi_facet_platform.py` | 已完成 |
| **T-802** | M12 缝合 + 子 Agent 交付质量验收门禁（`ux.py review audit`）+ 双视角真实验收（真 Chrome 3×6 探针 + 零先验外部 Agent 5 步盲测） | A1, A2, A3, A5 | **done** | 51/51 单测绿、Atlas 双视口 `hard_defect_count=0`、零先验外部 Agent `95/100 excellent` 与 `36/100 rework` 拦截通过 | `test_v62_multi_facet_platform.py` + live probe + blind test | 已完成 |
