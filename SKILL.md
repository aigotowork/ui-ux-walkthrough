---
name: ui-ux-walkthrough
description: Unified UI Interaction Ontology, Differential StateFrame (I/P/T), Dual-Track Clean-Room UX Walkthrough, unified machine probe (DOM + axe-core + Anti-Slop/Token-Drift), baseline Visual Diff, 4-lens + Nielsen heuristics diagnostics, root-cause layering, and reverse sanity checks.
metadata:
  version: "7.0.0"
  date: "2026-12-22"
---

# UI/UX Walkthrough v7.0 — 统一领域内核、Pydantic v2 品位引擎、Design Kit 编译器与 3 空间决策工作台

## 零、角色与工具快速路由（先看你属于哪种角色）

| 你的角色 | 必读手册 | 首选命令 | 绝对红线 |
|---|---|---|---|
| **主控 Agent（Orchestrator）** | `references/orchestrator-guide.md` | `ux.py context` → `ux.py knowledge plan` → `ux.py brief` → `ux.py guard-prompt --strict` → `ux.py submit` + `ux.py review audit` → `ux.py verify` | **严禁向盲评子 Agent 泄露源码路径、代码符号、刚做的修改方案、点击步骤或预设立场** |
| **评审子 Agent（Clean-Room Reviewer）** | `references/reviewer-guide.md` | 仅凭 Brief 盲测 → `ux.py brief --phase diagnose` → `ux.py schema review` → `ux.py submit` | **严禁读目标源码；若主控泄题，主动忽略并标注 `prompt_leakage`** |
| **分歧复核 / 人类决策** | `references/orchestrator-guide.md` | `ux.py review challenge`（无偏见质证）/ `ux.py atlas`（空间 `02` 决策、空间 `03` 飞轮） | 严禁主控凭印象替多 Agent 拍板 |
| **参考解剖与设计装包（v7）** | `ui_ux_walkthrough/taste/` & `kit/` | `ux-walkthrough taste`（Pydantic v2 品位评判与账本代谢）/ `ux-walkthrough kit`（黄金切片与 `<3000 tokens` Design Kit 编译）/ `ux-walkthrough dissect`（1:1 外部标杆长图与动效编排采集） | 严禁跨品类拿官网切片凑数给工作台；严禁在 Design Kit 中照抄原品牌皮囊 |

---

## 一、顶层架构：统一领域内核 + 可生长经验库 + 3 空间决策工作台

本 Skill 将**统一领域内核（`ui_ux_walkthrough/domain/`）**与**场景经验库（`knowledge/`）**彻底解耦，并通过 **3 大意图原语（`context` / `submit` / `verify`）** 对接外部协作 Agent 与上游 `product-design-system` V6 产品设计图谱：

1. **静态源 · 交互语义本体（`.pm/ux-scene-graph.yaml`）与 V6 设计图谱**：产品地图（`UserNeed → Scene → Pattern → Component → Affordance` + `TransitionEdge`），支持项目级/场景级 `surface_mode`（`operate` / `persuade` / `experience` / `read`）、`page_role` 与上游 V6 `ProductProject` 目录聚合（或 `prd.json`）双向对齐。
2. **动态源 · 共享视觉状态帧链（`*-frames.yaml`）**：走查过程的共享事实源，采用 **I-Frame（基准帧）+ P-Frame（局部增量帧）+ T-Frame（1 行过渡航点）** 差分继承建模，支持跨版本语义 Diff。
3. **多 Agent 结构化评审源（`*-review.yaml`，`schema: ui-review-record/v6`，兼容 `v5`）**：多个 Agent 携带 `Persona × JourneyStage` 视角针对同一套共享资源并发写入原子评审文件。聚合器自动执行**证据强度加权排序**、**多 Agent 共识与分歧质证**、**策略信噪比飞轮校准**，并可导出上游 V6 `ChangeSet` 提案与下游 `Optimization Brief`。
4. **可生长多审查面经验库（`knowledge/`）**：
   - `knowledge/dimensions.yaml`：六大正交审查维度（底线：`product_completeness` 场景封装与完整度、`safety_trust` 安全与工程体感；骨架：`commercial_conversion`、`information_architecture`、`interaction_experience`；灵魂：`aesthetic_metaphor` 视觉、媒体素材与微工艺）。
   - `knowledge/facets.yaml`：六大审查面（`scenario_completeness` / `commercial_value` / `ia_cognitive_efficiency` / `interaction_flow` / `craft_media_motion` / `safety_engineering`），封装“玩具级 vs 商业专业级”标尺，支持 `ux.py knowledge plan --dispatch <single|multi|auto>` 统一调度单 Agent 综合评审或多 Agent 并发评审。
   - `knowledge/modes.yaml`：四大 `surface_mode` 范式包 + 8 类 `page_role` 细粒度角色（含 Pass A 宏观结构门禁）。
   - `knowledge/tactics.yaml`：26 条按场景、审查面与 `--focus` 精准召回的策略（含去玩具感、领域封装、图片/插画/微视频素材、动效微交互、精致微组件与工程体感），通过 `ux.py knowledge stats` 与 `resolve --reviews-dir` 自动校准降权。
5. **3 空间交互式决策工作台（UX Atlas）**：收敛为 **01 产品与旅程 / 02 评审与决策（内联证据抽屉 + `expected_rev` 乐观并发裁决）/ 03 演进与经验库（语义对照 + 探针 + 视觉基准 + 飞轮指标）**。

### 五条铁律
1. **发现优于验证**：在真实操作现场撞出“用户本质诉求”与“界面实际供给”的心智错位。
2. **按场景范式选动态探查策略**：不拿单一工作台尺子量所有产品——`operate` 必做高频动作 ×5~×10 连续摩擦测试；`persuade` 必做零先验 3 秒首屏价值与证据转化弧线测试；`experience` 必做氛围沉浸与标志性交互测试；`read` 必做定向检索与长文扫读测试。
3. **双轨合围 + 单一事实源**：**Spine Track（主流程心流，守上限）** + **Leaf/Edge Track（折叠态与边界深潜，守下限）**；事实（`*-frames.yaml`）、判断（`*-review.yaml`）、行动（`Optimization Brief` / `ChangeSet`）三层边界绝不混写。
4. **真实体量前置**：严禁在 2~3 条示例数据上走查，必须覆盖真实负载、长文本、空态与双视口（`1440×900` + `390×844`）。
5. **根因上溯 + 反向重审**：不提表面补丁；定稿前必须经“多目标权衡 + 跨场景一致性”反审过滤伪需求。

### 严禁反模式
- 严禁一边读源码一边做用户走查（源码污染）。
- 严禁在 Stage 1 体验前读取全部 14 个模式不变量、Nielsen 启发式清单或 `ux.py probe` / `ux.py visual-diff` 机器结论（规则滤镜与机器先验会破坏第一人称直觉）。
- 严禁把 `probe` 的 `advisory` 审美建议伪装成功能阻断缺陷，或把 `inspiration`/`asset` 图片当作 `baseline` 执行视觉还原判定。
- 严禁将 `genimages` 生成图写入 `.pm/ux-scene-graph.yaml` 的 `Scene.preview_image`（后者仅承载真实运行态截图）。
- 严禁输出空泛形容词；每条缺陷必须绑定 `frame_id` / `ux_id` / `pattern_id` 与具体目标态交互。

---

## 二、双模式协作与 JIT 引导机制

### Orchestrator 模式（主 Agent）
0. **意图原语快车道（推荐默认）**：
   - `python3 scripts/ux.py context --project-dir . [--focus ...] [--json]` — 单次拉齐项目图谱、命中范式与策略、PRD/V6 覆盖、未决 P0/P1、分歧质证与 `decisions_rev`。
   - `python3 scripts/ux.py submit --project-dir . --review <f.yaml> [--frames <f.yaml> --merge]` — 一键校验、聚合与覆盖率回写。
   - `python3 scripts/ux.py verify --project-dir . [--baseline-reviews <dir>] [--fail-on-p0-p1]` — 统一闭环门禁判定。
1. **静态体检**：运行 `scripts/ux.py lint .pm/ux-scene-graph.yaml`，查看结构告警与 `unvisited`/`stale` 队列。
2. **JIT 编译派发**：`scripts/ux.py brief` 默认只生成体验任务。记录第一印象与帧链后，再执行末尾 `--phase diagnose` 命令加载命中规则、校验与反审要求。按子树并行时每路使用独立 `--run-name`。
   ```bash
   python3 scripts/ux.py brief \
     --ontology .pm/ux-scene-graph.yaml --track spine \
     --mode persuade --focus conversion --prd .pm/prd.json --role conversion_critic --run-name site-conv
   # 若已通过 pip install 安装，也可直接运行：ux-walkthrough brief ...
   ```
3. **多 Agent 聚合、闭环合并与可视化**：收到各子 Agent 产出后，运行 `ux.py review aggregate --dir .pm/experiments` 聚合共识/分歧与 PRD 反馈，用 `ux.py review brief-export` 或 `ux.py review changeset` 导出优化 Brief / V6 ChangeSet 提案，运行 `scripts/ux.py merge --ontology ... --frames ... --write` 回写图谱覆盖率，启动 `scripts/ux.py atlas` 在 **3 空间决策工作台**审阅（空间 `02` 评审与决策、空间 `03` 演进与经验库）。

### Reviewer 模式（独立 Clean-Room 子 Agent）
1. **严格隔离**：禁止读取项目代码、接口实现或历史设计/评审文档。
2. **浏览器与回退**：优先使用当前环境已接入的浏览器自动化工具（如 Playwright / Browser MCP）；若连接受限，回退本机 Playwright + Chromium/Chrome，显式测试 `1440×900` 与 `390×844`，按需注入 `scripts/telemetry-snippet.js`。
3. **带写操作护栏**：临时测试分组/精选集统一用 `[UX-TEST]` 前缀命名，结束前删除还原；捕获原生 `confirm`/`alert` 或英文校验气泡记为 `native_ui_leak`。
4. **Phase-Gated 执行 + 硬脚本门禁**：交卷前必须通过 `ux.py validate`（`Errors == 0`），并用 `ux.py summarize` 自动派生报告骨架。

### 三级走查深度（Audit Tiers）
| Tier | 适用场景 | 轨道与覆盖 |
|---|---|---|
| **Tier 1** | 新功能、局部改版、或 1~3 个 `unvisited`/`stale` 子场景深潜 | Leaf/Edge Track：全展开目标区折叠/表单/空态 + 命中模式核验 + 简版反审 |
| **Tier 2（默认）** | 版本验收、里程碑收口 | Spine Track：完整 `GoalSystem` + 高频 ×10 + 真实体量 + 双视口 + 表面测绘 + 完整反审 |
| **Tier 3** | 跨里程碑体验重构 | Spine + 全部核心 Leaf/Edge（多子 Agent 并行分治），直击 `Scene` 聚合过载与领域模型重构 |

---

## 三、分阶段按需执行 Workflow（Phase-Gated）

> **心智隔离铁律**：Stage 1 只读精简规则、锁定第一人称「体验态」；Stage 2~3 再加载模式与诊断镜头进入「诊断态」；Stage 4 切入「反审态」。

### Stage 0 · 本体与语境就绪（Orchestrator）
- 跑 `ux.py lint` 检查结构健康度；用 `ux.py brief` 编译本轮派发 Brief（Spine 附 `GoalSystem`，Leaf 附 1~3 个目标场景）。

### Stage 1 · 纯净情境探索与状态帧记录（Reviewer · 体验态）
- **本阶段只需读**：本 Brief + `references/state-frame-spec.md`（暂不读全部模式目录）。
- **动作**：
  1. 零先验首屏 3 秒扫视并截屏。
  2. 顺着真实意图自然流转（Spine 含 ≥1 组高频 ×5~×10；Leaf 展开全部折叠项/表单/边界态）。
  3. 每次用 `read` 审视关键截图时，直接写入 `*-frames.yaml`（`keyframe` 建基线，`delta` 只记 `focus_scope` 局部变化，顺畅跳转写 1 行 `waypoint`），`friction_delta != smooth` 时记录 `friction_target`（`control` / `component` / `scene` 三级归因），顺手登记未点开的 `inline_disclosure`/`edge_state`。

### Stage 2~3 · 模式核验、统一探针、启发式诊断与根因归类（Reviewer · 诊断态）
- **本阶段按需加载**：Brief 内联的命中模式不变量 + `references/diagnostic-lenses.md`（含 L1~L4、Nielsen 10 启发式与认知负荷检查，**绝不在 Stage 1 加载**）。
- **动作**：
  1. **补全帧链与断言**：补全 `*-frames.yaml` 中的 `ontology_diff` 与受控命名 `assertions`（`<pattern_id>.<rule_no>__<slug>`）。
  2. **合并统一机器探针（`ux.py probe`）**：在 Stage 1 盲测记录定型后，运行或读取 `ux.py probe <target|url> [--live] [--stress [all|long-text,empty,large-list,reduced-motion,cls]] [--design-md <projected>]`（聚合 DOM 不变量 + axe-core + Anti-Slop/Token 漂移 + 边界压力/CLS/减动效）。严格按 **`hard_defects`（P0/P1）** 与 **`advisory`（P2/P3）** 分层合入，结合截图与任务上下文核验，绝不把 `advisory` 升级为阻断缺陷。
  3. **视觉基准还原复核（`ux.py visual-diff`，按需）**：仅当 `visual-contract.json` 中存在显式 `role == "baseline"`、非空 `decision_ref`、非空 `criteria` 且真实观测帧 `(scene, region, viewport, variant)` 四元组精确匹配（`comparison_scope == comparable`）时执行；否则标记 `unassessed` 或 `out-of-scope`。**视觉还原 Diff 与跨版本交互语义 Diff（`ux.py diff`）严格分列，互不替代**。
  4. **启发式与认知负荷交叉诊断**：对照 `references/diagnostic-lenses.md` 的 L1~L4 镜头、Nielsen 10 条可用性启发式与认知负荷检查，识别遗漏的心智摩擦与信息过载。
  5. **硬门禁校验与骨架派生**：运行 `ux.py validate <frames.yaml> --ontology <graph.yaml>` 直至 `Errors == 0`，再运行 `ux.py summarize <frames.yaml> --ontology <graph.yaml>`。
  6. **四层根因归类**：将每条问题归因到四层之一（`Style` / `Interaction` / `IA` / `DomainModel`），整理 `NoiseCut` 与 `SystemicPattern`。

### Stage 4 · 反向合理性重审与交付（Reviewer · 反审态）
- **本阶段按需加载**：`references/report-schema.md`。
- **四项反向拷问**：① 满足场景 A 是否伤害场景 B？② 是本质阻碍还是个人偏好？③ 与产品其他场景是否一致？④ 还有哪些未触发盲区？
- 过滤伪需求后，将最终报告落盘并回传精炼摘要。

---

## 四、模块与工程工具索引（按阶段按需读取）

### 规范文档（`references/`）与经验库（`knowledge/`）
- `references/orchestrator-guide.md` — **主控 Agent 必读**：场景路由、防泄题红线、多 Agent 并发分工与分歧质证。
- `references/reviewer-guide.md` — **子 Agent 必读**：反污染/泄题熔断、按 `surface_mode` 选心智、三态隔离与交卷门禁。
- `knowledge/dimensions.yaml` / `knowledge/modes.yaml` / `knowledge/tactics.yaml` — 五大审查维度、四大 `surface_mode`、8 类 `page_role` 与 20 条可校准策略。
- `references/review-record-spec.md` — 多 Agent 无冲突结构化评审记录（`*-review.yaml`）、PRD 反馈与优化队列契约。
- `references/interaction-ontology-spec.md` — 静态四层本体模型（`Scene → Pattern → Component → Affordance`）与 `ux_id` 命名法。
- `references/state-frame-spec.md` — `StateFrame`（I/P/T 差分继承）、受控断言命名与 `JourneyTrace` 契约。
- `references/pattern-invariants-catalog.md` — 14 大通用交互模式（P01~P14）的设计规则与走查不变量。
- `references/diagnostic-lenses.md` — 诊断镜头、一票否决红线与根因判定法。
- `references/goal-system-template.md` — 多目标场景画像（`GoalSystem`）构建指南。
- `references/delegation-prompt-template.md` — JIT 编译派发指南、防泄题检查与手工回退模板。
- `references/report-schema.md` — 派生报告骨架与最终交付模板、backlog 映射契约。

### 工程工具链（统一入口 `scripts/ux.py`）
- 按委托指定 `brief --viewports 1440x900` 或双视口。体验稿为遥测配置本体已登记的单字母快捷键，输入框和编辑区不记录字母。`scrollBursts` 按滚动容器、180ms 空闲间隔分组，含自动滚动；`elapsedMs` 包含取证时间。热区检查只采样视口内可命中的目标，`mountedUxIds` 是挂载清单，不代表全部可操作。
- Python 3.10+；YAML 需要 `python3 -m pip install 'PyYAML>=6,<7'`。在项目根目录运行，截图相对项目根目录。先 `merge` 预览，再 `--write`；仅 I/P 帧计入审计，写入时检查截图文件，T 帧只登记路径。历史范例不能用作新版本复查证据。
- 每个关键状态保存 `window.__uxDomProbe.scan()` 结果。`window.__uxTelemetry.startTask(name)` 开始，`endTask().trace` 取交互轨迹。复核截图和任务上下文后才采纳建议；断言 `true` 为满足，`false` 为违背。探针不判断审美、优先级或意图。
- `scripts/ux.py <context|submit|verify|guard-prompt|lint|brief|validate|summarize|diff|merge|probe|visual-diff|knowledge|review|schema|prd-check|atlas>` — **统一薄 CLI 入口**：
  - `context / submit / verify` — **三大意图主原语**（单次聚焦上下文 / 校验聚合回写 / 统一闭环门禁）。
  - `guard-prompt <file|-> [--strict] [--json]` — **防泄题门禁**，在派发子 Agent 前拦截源码路径、代码符号、预设实现方案、步骤剧本与诱导结论。
  - `schema <review|ontology|knowledge|decision|all>` — 输出 Draft 2020-12 机器可读 JSON Schema，供协作 Agent 零猜测接入。
  - `prd-check --ontology <graph.yaml> --prd <v6-dir|prd.json> [--reviews-dir <dir>]` — 双向核验 `SceneGraph ↔ V6 ProductProject/PRD` 映射与状态覆盖。
  - `knowledge <list|resolve|lint|propose|stats> [--dir <dir>] [--reviews-dir <dir>] [--mode ...] [--page-role ...] [--dimensions ...] [--focus ...] [--has-prd]` — 浏览、按场景/历史裁决飞轮降权解析、校验、统计信噪比及提炼新策略。
  - `review <validate|aggregate|diff|brief-export|changeset|challenge>` — 校验多 Agent `*-review.yaml`、聚合共识/分歧与人类裁决、跨轮次追踪修复闭环、导出 Optimization Brief / V6 ChangeSet 提案 / 无偏见二轮质证 Brief。
  - `probe <target> [--live] [--stress ...] [--design-md <projected>] [--json]` — 统一探针中心（聚合 DOM 不变量、axe-core、Anti-Slop 与 Token 漂移），强制输出 `hard_defects`（P0/P1）与 `advisory`（P2/P3）两层报告。
  - `visual-diff --contract <visual-contract.json> ...` — 仅对满足 `comparison_scope == comparable` 的显式 `baseline` 绑定执行视觉还原复核，独立于跨版本交互语义 `diff`。
  - `atlas` — 3 空间交互式 UX Atlas（01 产品与旅程 / 02 评审与决策 / 03 演进与经验库）。
- `scripts/dom-invariants.js` — **DOM 自动化不变量探针**（自动扫描视口溢出、顶栏重叠、`<24px` 热区、弹窗深度、嵌套滚轮、原生弹窗与 `data-ux-id`）。
- `scripts/telemetry-snippet.js` — 浏览器轻量交互摩擦探针（优先对齐 `data-ux-id`）。
- `ARCHITECTURE.md` — 体系架构设计与契约说明。
- 在 Skill 根目录运行 `python3 -m unittest discover -s tests -v`。
