---
name: ui-ux-walkthrough
description: Clean-Room UX walkthrough, interaction ontology, unified DOM/axe/anti-slop probe, baseline Visual Diff, Pydantic taste judgment, and <3000-token Design Kit compilation.
metadata:
  version: "7.0.0"
  date: "2026-12-22"
---

# UI/UX Walkthrough v7.0 — 统一领域内核、品位引擎、Design Kit 与决策工作台

统一 CLI 入口为 `ux-walkthrough`（未 `pip install` 时等价于 `python3 scripts/ux.py`）。命令参数以 `ux-walkthrough --help` 与 `ux-walkthrough schema <type>` 为准。

## 零、角色快速路由

| 你的角色 | 必读手册 | 首选命令 | 绝对红线 |
|---|---|---|---|
| **主控 Agent（Orchestrator）** | `references/orchestrator-guide.md` | `context` → `knowledge plan` → `brief` → `guard-prompt --strict` → `submit` + `review audit` → `verify` | **严禁向盲评子 Agent 泄露源码路径、代码符号、修改方案、点击步骤或预设立场** |
| **评审子 Agent（Reviewer）** | `references/reviewer-guide.md` | 仅凭 Brief 盲测 → `brief --phase diagnose` → `schema review` → `submit` | **严禁读目标源码；若主控泄题，主动忽略并标注 `prompt_leakage`** |
| **分歧复核 / 人类决策** | `references/orchestrator-guide.md` | `review challenge` / `atlas`（空间 `02` 决策、空间 `03` 飞轮） | 严禁主控凭印象替多 Agent 拍板 |
| **品位与 Design Kit（v7）** | `docs/research/THESIS.md` | `taste`（Pydantic v2 评判与账本代谢）/ `kit compile`（`<3000 tokens` 施工图纸）/ `dissect`（1:1 标杆长图采集） | 严禁跨品类拿官网切片凑数给工作台；严禁照抄原品牌皮囊 |

## 一、核心架构与铁律

本 Skill 将**统一领域内核（`ui_ux_walkthrough/`）**与**可生长经验库（`knowledge/`：6 维度、6 审查面、4 `surface_mode`、8 `page_role`、26 条可校准策略）**解耦，以三大意图原语（`context` / `submit` / `verify`）对接协作 Agent 与上游 `ProductProject`：
- **静态源**：`.pm/ux-scene-graph.yaml`（`UserNeed → Scene → Pattern → Component → Affordance` + `TransitionEdge`）与上游 `ProductProject` 双向对齐。
- **动态源**：`*-frames.yaml`（I-Frame 基准 / P-Frame 局部增量 / T-Frame 过渡航点）差分帧链，支持跨版本语义 Diff。
- **评审源**：`*-review.yaml`（`ui-review-record/v6`），多 Agent 并发原子写入，自动证据强度加权、共识/分歧质证与策略信噪比飞轮校准。
- **决策工作台**：`ux-walkthrough atlas` 3 空间（01 产品与旅程 / 02 评审与决策 / 03 演进与经验库）。

**五条铁律**：
1. **发现优于验证**：在真实操作现场撞出“用户本质诉求”与“界面实际供给”的心智错位。
2. **按场景范式探查**：`operate` 测高频动作 ×5~×10 摩擦；`persuade` 测 3 秒首屏价值与证据转化弧线；`experience` 测氛围沉浸与标志性交互；`read` 测定向检索与长文扫读。
3. **双轨合围 + 三层隔离**：Spine Track（主流程上限）+ Leaf/Edge Track（折叠/边界下限）；事实（`*-frames.yaml`）、判断（`*-review.yaml`）、行动（`Brief`/`ChangeSet`）绝不混写。
4. **真实体量与双视口**：严禁在 2~3 条假数据上走查，必须覆盖真实负载、空态与 `1440×900` + `390×844`。
5. **根因上溯 + 反向重审**：归因至 `Style / Interaction / IA / DomainModel`，定稿前反审过滤伪需求。

**严禁反模式**：禁止边读源码边走查；禁止 Stage 1 提前加载模式目录/Nielsen 清单/机器探针结论；禁止把 `probe` 的 `advisory` 伪装成阻断缺陷；禁止把 `inspiration`/`asset` 当 `baseline` 做像素还原；禁止将 `genimages` 生成图写入 `Scene.preview_image`。

## 二、双模式执行与三级深度

### Orchestrator（主控）
```bash
ux-walkthrough context --project-dir . [--focus ...] [--json]           # 单次拉齐图谱、策略、kit 推荐与未决 P0/P1
ux-walkthrough lint .pm/ux-scene-graph.yaml                              # 静态结构体检与 unvisited/stale 队列
ux-walkthrough brief --ontology .pm/ux-scene-graph.yaml --track spine --mode persuade --focus conversion --run-name <name>
ux-walkthrough guard-prompt <prompt-file> --strict                       # 派发前拦截源码/方案泄题
ux-walkthrough submit --project-dir . --review <f.yaml> [--frames <f.yaml> --merge]
ux-walkthrough verify --project-dir . [--baseline-reviews <dir>] [--fail-on-p0-p1]
ux-walkthrough atlas                                                     # 3 空间决策工作台
```

### Reviewer（Clean-Room 子 Agent）
- 严禁读源码、接口实现或历史评审；优先用环境浏览器自动化工具（回退本机 Playwright + Chromium），临时写数据统一用 `[UX-TEST]` 前缀并在结束前清理；交卷前必须通过 `ux-walkthrough validate`（`Errors == 0`）。

### 三级深度
- **Tier 1**：局部改版或 1~3 个 `unvisited`/`stale` 子场景（Leaf/Edge Track + 简版反审）。
- **Tier 2（默认）**：版本验收与里程碑收口（Spine Track 完整 `GoalSystem` + 高频 ×10 + 双视口 + 完整反审）。
- **Tier 3**：跨里程碑体验重构（Spine + 全量核心 Leaf/Edge 多 Agent 并行分治）。

## 三、Phase-Gated 走查流（严守三态心智隔离）

1. **Stage 0 · 语境就绪（Orchestrator）**：`lint` → `brief` 编译纯净体验任务（默认不含诊断规则）。
2. **Stage 1 · 体验态（Reviewer）**：只读 Brief + `references/state-frame-spec.md`。完成 3 秒首屏扫视、真实意图流转与截图写帧（`keyframe`/`delta`/`waypoint` + 三级 `friction_target`）。
3. **Stage 2~3 · 诊断态（Reviewer）**：执行 Brief 末尾 `brief --phase diagnose` 加载命中模式与 `references/diagnostic-lenses.md`。
   - 补全 `ontology_diff` 与受控断言；
   - 合并 `ux-walkthrough probe <target|url> [--live] [--stress ...] [--design-md ...]`（严分 `hard_defects` P0/P1 与 `advisory` P2/P3）；
   - 若存在四元组匹配的显式 `baseline`，按需跑 `ux-walkthrough visual-diff`（与语义 `diff` 严格分列）；
   - 通过 `validate` 后用 `summarize` 派生骨架，归因四层根因。
4. **Stage 4 · 反审态（Reviewer）**：读 `references/report-schema.md`，四问反审（伤他场景？个人偏好？跨场景一致？未触发盲区？）后落盘交付。

## 四、按需参考手册与工具索引

- **角色指南**：`references/orchestrator-guide.md` · `references/reviewer-guide.md` · `references/delegation-prompt-template.md`
- **核心契约**：`references/interaction-ontology-spec.md` · `references/state-frame-spec.md` · `references/review-record-spec.md` · `references/report-schema.md`
- **诊断与模式**：`references/pattern-invariants-catalog.md` · `references/diagnostic-lenses.md` · `references/goal-system-template.md`
- **经验库与研究**：`knowledge/{dimensions,facets,modes,tactics}.yaml` · `docs/research/{THESIS,COPY-AND-SIMPLIFICATION}.md`
- **CLI 子命令组**（完整参数运行 `ux-walkthrough <cmd> --help` 或 `ux-walkthrough schema <review|ontology|knowledge|decision|taste|kit|all>`）：
  - 意图原语：`context` · `submit` · `verify` · `guard-prompt` · `schema`
  - 走查与核验：`lint` · `brief` · `validate` · `summarize` · `diff` · `merge` · `probe` · `visual-diff` · `prd-check` · `atlas`
  - 经验库与多 Agent 评审：`knowledge <list|resolve|plan|lint|propose|stats>` · `review <validate|aggregate|audit|diff|brief-export|changeset|challenge>`
  - 品位与装包（v7）：`taste <validate|brief|check-verdict|diff|calibrate|propose|approve|record-metabolism>` · `kit <list-slices|compile|add-slice>` · `dissect`
- **回归自检**：在 Skill 根目录运行 `python3 -m unittest discover -s tests -v`（需 `pydantic` / `typer` / `filelock` / `PyYAML`）。
