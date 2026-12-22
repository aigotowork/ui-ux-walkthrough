# UI/UX Walkthrough v6.2 — 终态架构设计（统一领域内核 + 多审查面经验库 + 防泄题治理 + 3 空间工作台）

> **v6.2** 在 v6.0 统一领域内核与 3 空间决策工作台基础上，完成了防泄题治理（v6.1 · `ADR-06`）与多审查面产品品质/微工艺体系（v6.2 · `ADR-07`）：6 维 × 6 Facet × 26 策略、单/多 Agent 统一调度（`ux.py knowledge plan`）、派发前防泄题拦截（`ux.py guard-prompt`）、派发后 5 维质量验收（`ux.py review audit`）、商业成熟度定级（`maturity`）与高杠杆跃迁提案（`elevations[]`）。

## v6.2 终态数据流（单一真源 + 意图原语 + 双重治理 + 经验飞轮）

```text
设计/建模态:  .pm/ux-scene-graph.yaml + V6 ProductProject 目录聚合 (或 prd.json)
                 │
                 ├── ux.py context           ──▶ 单次聚焦上下文（图谱/策略/PRD/未决 P0-P1/rev）
                 ├── ux.py lint / prd-check  ──▶ 结构过载拦截 + SceneGraph <-> V6 ProductProject 覆盖体检
                 ├── ux.py schema <target>   ──▶ Draft 2020-12 JSON Schema（Agent 零猜测接入）
                 ├── ux.py brief             ──▶ 按 surface_mode + page_role + --focus 动态编译 Pass A/B
                 ▼
走查/取证态:  浏览器 + dom-invariants.js + telemetry-snippet.js + ux.py probe
                 │
                 ├── .pm/experiments/<run>-frames.yaml        (共享观察事实源：I/P/T StateFrames)
                 ├── .pm/experiments/<run>-<role>-review.yaml (多 Agent 并发评审：schema v5/v6 + Persona)
                 └── .pm/experiments/human-decisions-review.yaml (expected_rev 乐观并发人类裁决)
                          │
                          ├── ux.py submit / verify               ──▶ 统一校验、聚合、回写与闭环门禁
                          ├── ux.py review changeset/brief-export ──▶ 导出 V6 ChangeSet 提案 / 优化 Brief
                          ├── ux.py knowledge stats / propose     ──▶ 基于人类裁决的策略信噪比飞轮
                          └── ux.py atlas                         ──▶ 3 空间人机决策工作台（探索/决策/演进）
```

---

# 附：v4.2 历史演进记录（问题梳理与基础架构）

本文档系统梳理 `ui-ux-walkthrough` 工具链从 v1 演进至 v4.1 后遗留的模型、契约、代码与工程问题，并定义 v4.2 收口终态的统一架构与接口契约。

---

## 一、现状问题梳理（四层根因诊断）

| 维度 | 发现的问题 | 根因 | 影响 |
|---|---|---|---|
| **模型层** | `atlas.js` 已消费 `guide_flows`、`preview_image`、`comp.bbox`、`frame.focus_bbox`，但本体与帧链规范未定义也未校验 | 消费者领先于契约演进 | 隐性字段容易拼错、无静态检查 |
| **模型层** | `merge-trace.py` 仅回写 `status` 与新 `scene`，未回写 `preview_image` 与 `broken_transitions` | 闭环只完成一半 | 帧链发现的基准图与断链仍需人工二次搬运 |
| **模型层** | P01~P14 中大量客观 DOM 事实（元素重叠、热区 `<24px`、嵌套滚动、原生 `confirm`）全靠 LLM 肉眼审图 | 缺少轻量 DOM 自动化探针 | 走查慢、易遗漏细节且浪费视觉推理预算 |
| **契约层** | `validate-ontology.py` 仅返回纯文本 `warnings`，`atlas.js` 被迫用 `w.includes()` 硬猜告警归属场景 | 校验结果未结构化 | 场景 ID 前缀相近时误匹配，扩展脆弱 |
| **契约层** | 模式规则编号语法分裂（`inline_disclosure#1` vs `inline_disclosure.1`） | 文档与脚本迭代不同步 | 跨工具匹配与聚合困难 |
| **契约层** | `atlas.js` 把断言 `v === true` 渲染为 `bad`，与 v4.1 正向受控断言（`true`=满足）语义相反 | 断言语义切换后视图未同步 | 正确通过的断言显示为红色告警 |
| **契约层** | `semantic_diff` 同 `scene_id::viewport::focus_scope` 多帧会静默覆盖，且未对比 drift 增减 | 索引粒度未处理同域多帧 | 单次走查内的操作前后对比帧丢失 |
| **代码层** | `serve-atlas.py` 处理每张 `/api/image` 都重跑全量 `build_atlas_payload()` | 缺少按 `mtime` 缓存 | 打开含 25 张图的页面触发 25 次全量 YAML 解析与 resolve |
| **代码层** | `telemetry-snippet.js` 未优先读取 `data-ux-id` | 遥测探针与本体断联 | 点击轨迹停留在 CSS 选择器层，无法对齐 `ux_id` |
| **工程层** | 6 个脚本 + 前端视图共 ~2600 行代码零自动化测试；CLI 分散为 5 个独立脚本 | 增量演进未补齐门禁与统一入口 | 改动易回归，人类与 Agent 调用心智负担高 |

---

## 二、v4.2 终态架构设计

### 1. 统一数据流（两份源数据 + 一份派生报告 + 一个可视化 Atlas）

```text
设计/演进态: .pm/ux-scene-graph.yaml (静态源: Scene -> Pattern -> Component -> Affordance + GuideFlow)
                  │
                  ├── ux.py lint        ──▶ 结构化校验 (errors / warnings_detail / coverage)
                  ├── ux.py brief       ──▶ 体验稿 → --phase diagnose 按场景裁剪模式
                  ▼
走查执行态:  浏览器 + telemetry-snippet.js (data-ux-id) + dom-invariants.js (自动DOM红线)
                  │
                  └── 产出 .pm/experiments/<run>-frames.yaml (动态源: I/P/T 帧链 + 正向受控断言)
                           │
                           ├── ux.py validate  ──▶ 硬门禁 (Errors == 0) + 规则编号/bbox校验
                           ├── ux.py summarize ──▶ 自动派生报告骨架 (Moments + Drift + Delta)
                           ├── ux.py diff      ──▶ 视口感知语义 Diff (含 drift 与多帧区分)
                           ├── ux.py merge     ──▶ 回写 status / preview_image / broken_transitions
                           └── ux.py atlas     ──▶ mtime 缓存加速的交互式 UX Atlas
```

### 2. 关键契约升级

1. **结构化诊断对象（`WarningItem`）**：
   `validate-ontology.py` 新增 `warnings_detail` 列表，每项固定为：
   ```json
   {"code": "OVERLOAD", "severity": "warn", "scene_id": "run_detail", "component_id": null, "ux_id": null, "message": "..."}
   ```
   同时保留 `warnings: list[str]` 供 CLI 人类可读输出；`atlas.js` 优先消费 `warnings_detail` 精确绑定场景与组件。
2. **本体与帧链视觉扩展字段正式入库**：
   - `Scene.preview_image`：可选字符串路径，指向该场景基准实景图。
   - `Component.bbox` / `Frame.focus_bbox`：可选 4 元归一化浮点数组 `[x, y, w, h]`（范围 `0.0 ~ 1.0`），用于 Atlas 语义热区叠加。
   - `Ontology.guide_flows`：可选数组 `[{ id, title, goal, steps: [scene_id, ...] }]`，驱动 Atlas 导览路径高亮。
3. **统一模式规则编号与正向断言语义**：
   - 规则引用统一采用 `<pattern_id>.<rule_no>`（如 `inline_disclosure.1`），废除 `#` 分隔符。
   - 受控断言 `<pattern_id>.<rule_no>__<slug>` 严格采用**正向布尔语义**：`true` = 满足不变量（绿），`false` = 违背不变量（红）。
4. **DOM 自动化不变量探针（`scripts/dom-invariants.js`）**：
   - 将 6 类纯客观 DOM 检查从 LLM 肉眼审图中剥离：`horizontal_overflow`、`header_overlap`、`undersized_targets(<24px)`、`modal_depth(>2)`、`nested_scroll_in_dialog`、`native_dialog_hook` + `data_ux_ids` 盘点。
5. **统一薄 CLI 入口（`scripts/ux.py`）**：
   - 提供单入口子命令：`lint`、`brief`、`validate`、`summarize`、`diff`、`merge`、`atlas`，保留原独立脚本兼容直接调用。
6. **自动化回归门禁（`tests/test_ux_walkthrough.py`）**：
   - 使用标准库 `unittest`，YAML 用 PyYAML。覆盖 YAML 往返、结构化告警、bbox/guide_flows、继承、重复帧与视口隔离、分阶段派发、合并拒写和缓存失效。

## 三、落地决策与证据边界

**局部复测决策**：Studio GIF 初查 60 帧、复测 12 帧。原算法把范围并集当作可比数量，且从继承态推断本轮重测。改为范围交集、帧内共同观测与覆盖缺口分开输出。保留两侧帧 ID，便于回溯截图；详见 `references/state-frame-spec.md` 第五节。

| 根因 | 决策与取舍 |
|---|---|
| 方法：把诊断规则内嵌进体验稿，阅读顺序无法隔离先验 | `brief` 默认只发探索稿，完成原始记录后执行 `--phase diagnose`，冻结所选场景、输出路径与 run 名。导览步骤只供产品教学。 |
| 模型：将挫败情绪等同于不可逆 | 只采信跨场景实测 `transition_reversible: false`；以来源、目标、触发槽位识别边。未试返程不下结论。 |
| 契约：报告与合并各自计算覆盖 | 共享 `scene_graph_delta`。I/P 计入覆盖，T 只表示途经；新发现的场景类型和父子关系为候选，回写前核实。`merge` 校验输入与结果，写入前检查截图、序列化往返并同目录原子替换。存在文件不等于内容已复核。 |
| 路线：手写 YAML 子集可能静默误读 | 采用 [PyYAML SafeLoader](https://pyyaml.org/wiki/PyYAMLDocumentation)，JSON 仍走标准库。相比 ruamel.yaml 的注释保留能力，选用现有运行环境已提供的 PyYAML；回写保留值和键序，不保留 YAML 注释与原排版。 |
| 诊断：探针看不到任务意图 | 24 CSS px 只作复核信号，参见 [WCAG 2.2 Target Size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) 的间距与例外。按帧保存原始测量，Reviewer 复核后写正向断言。 |
