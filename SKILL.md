---
name: ui-ux-walkthrough
description: Unified UI Interaction Ontology, Differential StateFrame (I/P/T) & Dual-Track UX Walkthrough methodology. Enforces single-source-of-truth modeling (SceneGraph + StateFrame -> derived report), JIT brief compilation, Phase-Gated clean-room exploration, controlled semantic diffing, 4-lens diagnostics, root-cause layering, and reverse sanity checks.
metadata:
  version: "4.2.0"
  date: "2026-12-19"
---

# UI/UX Walkthrough v4.2 — 交互语义本体、状态帧与按需引导走查体系

## 一、顶层架构：两份源数据 + 一份派生报告

本 Skill 贯通**“设计前置约束 → 静态体检 → Clean-Room 双轨走查 → 跨版本语义 Diff → 图谱可视化”**，严格区分**源数据**与**派生视图**，消灭双份记账：

1. **静态源 · 交互语义本体（`.pm/ux-scene-graph.yaml`）**：产品地图（`UserNeed → Scene → Pattern → Component → Affordance` + `TransitionEdge`），设计前用 `ux.py lint` 拦截页面过载、按钮拥挤、深层套娃与不可逆边。
2. **动态源 · 视觉状态帧链（`*-frames.yaml`）**：走查过程的唯一事实源，采用 **I-Frame（基准帧）+ P-Frame（局部增量帧）+ T-Frame（1 行过渡航点）** 差分继承建模，断言采用受控命名 `<pattern_id>.<rule_no>__<slug>`，支持按 `scene_id::viewport::focus_scope` 跨版本语义 Diff。
3. **派生视图 · 走查报告（`*-report.md`）**：由 `ux.py summarize` 自动派生摩擦分布、`SituatedMoments`、`OntologyDrift` 与 `SceneGraphDelta`；Reviewer 把全部注意力集中在**根因归类、目标态设计与反向合理性重审**。

### 五条铁律
1. **发现优于验证**：在真实操作现场撞出“用户本质诉求”与“界面实际供给”的心智错位。
2. **动态摩擦优于静态截图**：高频消费动作必须经过连续重复（×5~×10）检验累计点击与弹窗打断成本。
3. **双轨合围 + 单一事实源**：**Spine Track（主流程心流，守上限）** + **Leaf/Edge Track（折叠态与边界深潜，守下限）**；走查中只向 `*-frames.yaml` 写一次，不手抄两份。
4. **真实体量前置**：严禁在 2~3 条示例数据上走查，必须覆盖真实负载、长文本、空态与双视口（`1440×900` + `390×844`）。
5. **根因上溯 + 反向重审**：不提表面补丁；定稿前必须经“多目标权衡 + 跨场景一致性”反审过滤伪需求。

### 严禁反模式
- 严禁一边读源码一边做用户走查（源码污染）。
- 严禁在 Stage 1 体验前一口气通读全部 14 个模式不变量（规则滤镜会破坏第一人称直觉）。
- 严禁输出空泛形容词；每条缺陷必须绑定 `frame_id` / `ux_id` / `pattern_id` 与具体目标态交互。

---

## 二、双模式协作与 JIT 引导机制

### Orchestrator 模式（主 Agent）
1. **静态体检**：运行 `scripts/ux.py lint .pm/ux-scene-graph.yaml`，查看结构告警与 `unvisited`/`stale` 队列。
2. **JIT 编译派发**：`scripts/ux.py brief` 默认只生成体验任务。记录第一印象与帧链后，再执行末尾 `--phase diagnose` 命令加载命中规则、校验与反审要求。按子树并行时每路使用独立 `--run-name`。
   ```bash
   python3 scripts/ux.py brief \
     --ontology .pm/ux-scene-graph.yaml --track leaf --auto-next 3 --run-name leaf-batch-1
   # 若已通过 pip install 安装，也可直接运行：ux-walkthrough brief ...
   ```
3. **闭环合并与可视化**：收到子 Agent 产出后，运行 `scripts/ux.py merge --ontology ... --frames ... --write` 回写图谱覆盖率，将通过反审的 `Finding` 同步至 `.pm/backlog.md`，必要时启动 `scripts/ux.py atlas` 在浏览器审阅图谱与语义 Diff。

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

### Stage 2~3 · 模式核验、四维诊断与根因归类（Reviewer · 诊断态）
- **本阶段按需加载**：Brief 内联的命中模式不变量 + `references/diagnostic-lenses.md`。
- **动作**：
  1. 补全 `*-frames.yaml` 中的 `ontology_diff` 与受控命名 `assertions`（`<pattern_id>.<rule_no>__<slug>`）。
  2. **硬门禁校验**：运行 `ux.py validate <frames.yaml> --ontology <graph.yaml>` 直至 `Errors == 0`。
  3. **自动派生骨架**：运行 `ux.py summarize <frames.yaml> --ontology <graph.yaml>`。
  4. 将问题归因到四层之一（`Style` / `Interaction` / `IA` / `DomainModel`），整理 `NoiseCut` 与 `SystemicPattern`。

### Stage 4 · 反向合理性重审与交付（Reviewer · 反审态）
- **本阶段按需加载**：`references/report-schema.md`。
- **四项反向拷问**：① 满足场景 A 是否伤害场景 B？② 是本质阻碍还是个人偏好？③ 与产品其他场景是否一致？④ 还有哪些未触发盲区？
- 过滤伪需求后，将最终报告落盘并回传精炼摘要。

---

## 四、模块与工程工具索引（按阶段按需读取）

### 规范文档（`references/`）
- `references/interaction-ontology-spec.md` — 静态四层本体模型（`Scene → Pattern → Component → Affordance`）与 `ux_id` 命名法。
- `references/state-frame-spec.md` — `StateFrame`（I/P/T 差分继承）、受控断言命名与 `JourneyTrace` 契约。
- `references/pattern-invariants-catalog.md` — 14 大通用交互模式（P01~P14）的设计规则与走查不变量。
- `references/diagnostic-lenses.md` — L1~L4 四维诊断镜头、一票否决红线与四层根因判定法。
- `references/goal-system-template.md` — 多目标场景画像（`GoalSystem`）构建指南。
- `references/delegation-prompt-template.md` — JIT 编译派发指南与手工回退模板。
- `references/report-schema.md` — 派生报告骨架与最终交付模板、backlog 映射契约。

### 工程工具链（统一入口 `scripts/ux.py`）
- 按委托指定 `brief --viewports 1440x900` 或双视口。体验稿为遥测配置本体已登记的单字母快捷键，输入框和编辑区不记录字母。`scrollBursts` 按滚动容器、180ms 空闲间隔分组，含自动滚动；`elapsedMs` 包含取证时间。热区检查只采样视口内可命中的目标，`mountedUxIds` 是挂载清单，不代表全部可操作。
- Python 3.10+；YAML 需要 `python3 -m pip install 'PyYAML>=6,<7'`。在项目根目录运行，截图相对项目根目录。先 `merge` 预览，再 `--write`；仅 I/P 帧计入审计，写入时检查截图文件，T 帧只登记路径。历史范例不能用作新版本复查证据。
- 每个关键状态保存 `window.__uxDomProbe.scan()` 结果。`window.__uxTelemetry.startTask(name)` 开始，`endTask().trace` 取交互轨迹。复核截图和任务上下文后才采纳建议；断言 `true` 为满足，`false` 为违背。探针不判断审美、优先级或意图。
- `scripts/ux.py <lint|brief|validate|summarize|diff|merge|atlas>` — **统一薄 CLI 入口**（覆盖全部工作流，原独立脚本保持兼容）。
- `scripts/dom-invariants.js` — **DOM 自动化不变量探针**（自动扫描视口溢出、顶栏重叠、`<24px` 热区、弹窗深度、嵌套滚轮、原生弹窗与 `data-ux-id`）。
- `scripts/telemetry-snippet.js` — 浏览器轻量交互摩擦探针（优先对齐 `data-ux-id`）。
- `ARCHITECTURE.md` — 体系架构设计与契约说明。
- 在 Skill 根目录运行 `python3 -m unittest discover -s tests -v`。
