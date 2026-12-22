# 路线图（Roadmap）— UI/UX Walkthrough Platform

## 当前定位
v6.2（M11）已完成 6 维 × 6 Facet × 26 策略、单/多 Agent 统一调度与 `maturity`/`elevations` 模型落盘（50/50 单测通过）。但自检发现新能力尚未完全透传至 `intent_hub`、`compile-brief` 与 `review-record-spec.md`，且尚未经过真实零先验 Agent（主控+子 Agent 双视角）与真浏览器 3×6 矩阵验收。

## 里程碑总览

| Milestone | 主题 | 关联锚点 | 状态 | 退出标准与证据 |
|---|---|---|---|---|
| **M1–M5** | v5.0 多 Agent 评审原型与初轮验证 | A1–A5 | **done** | 39/39 单测通过，初轮双视口与零先验 Agent 盲审清零 |
| **M6–M9** | v6.0 统一领域模型 + 3 空间工作台 + V6 桥接与飞轮 | A1–A5 | **done** | 43/43 单测绿、3 空间双视口 probe `hard_defects=0`、零先验 Agent 7/7 通过 |
| **M10** | v6.1 防泄题治理门禁 + 双角色引导 + 飞轮自动降权与质证 | A1, A2, A5 | **done** | `guard-prompt`、`orchestrator/reviewer-guide`、`review challenge`、47/47 单测绿 |
| **M11** | v6.2 多审查面（Facet）产品品质、媒体/动效/微组件与统一调度 | A1, A2, A3, A5 | **done** | 6 维×6 Facet×26 策略、`knowledge plan`、`maturity`+`elevations`、50/50 单测绿 |
| **M12** | **v6.2 全链路缝合 + 子 Agent 质量验收门禁 + 双视角真实验收** | A1, A2, A3, A5 | **done** | B-29~B-34 全清零；51/51 单测绿；真 Chrome 双视口 Atlas 3×6 探针 `hard_defect_count=0`；零先验外部 Agent 5/5 通过（`95/100 excellent` / `36/100 rework` 拦截） |
| **M13（当前）** | **真实业务项目全闭环实战（genimages + site 升级）** | A1–A5 | **next** | 1) 接入真实 `genimages`（`operate` + V6 ProductProject）跑通多 Facet 并发评审 → 人工裁决 → ChangeSet 导出 → 修复 → `review diff` 验闭；2) 用 v6.2 闭环清零 `site/` 遗留 P0/P1 并同步官网至 v6.2 |
| **M14** | **上游 V6 确定性直连与飞轮闭环深化（v6.3）** | A3, A4, A5 | **planned** | 1) `review changeset` 对接 `product-design-system` V6 `propose`（带 `expected_rev`）；2) Atlas 空间 03 接入跨轮次 `review diff` 演进时间线与成熟度趋势；3) 清理剩余 P2 `nested-cards` 与历史文档漂移 |
| **M15** | **工程基座化与多项目规模化（v6.4）** | A1–A5 | **planned** | 1) CI/PR 门禁（`ux.py verify --fail-on-p0-p1` + PR 摘要）；2) Atlas 多项目自动发现配置；3) 建立定期“零先验 Agent 路由回归 + 策略信噪比淘汰”常驻机制 |
