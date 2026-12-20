# Reviewer 子 Agent 派发指南（JIT 编译优先 + 手工回退）

为避免“规范膨胀（开工前硬啃 600+ 行文档导致注意力稀释与体验态污染）”，Orchestrator 派发 Clean-Room Reviewer 时，**首选 `scripts/ux.py brief` 自动编译最小上下文 Brief**。

---

## 一、首选：JIT 编译派发（推荐 95% 场景）

诊断稿提供目标场景及父级的触发槽表。以动作和来源为准绑定 `via_ux_id`；名称相似但作用域不同的操作不能合并。`unregistered.*` 表示待映射，需主审查证后才可判定漏登。

脚本读取 `.pm/ux-scene-graph.yaml`，自动筛选目标场景。只派发默认体验稿。Reviewer 完成首轮探索、记录感受后运行稿末的 `--phase diagnose` 命令；相同场景与 run 名会带入诊断稿，按需加载模式和校验命令。

```bash
# 1. 自动挑选优先级最高的 3 个 stale/unvisited 节点，生成 Leaf/Edge 深潜 Prompt
python3 scripts/ux.py brief \
  --ontology .pm/ux-scene-graph.yaml \
  --track leaf --auto-next 3 \
  --run-name leaf-batch-20261219

# 2. 指定具体场景节点生成聚焦 Prompt
python3 scripts/ux.py brief \
  --ontology .pm/ux-scene-graph.yaml \
  --track leaf --scenes pack_modal,run_detail.gif_studio \
  --run-name leaf-pack-gif

# 3. 生成全链路 Spine Track Prompt（产出后可再补充自定义 GoalSystem 细节）
python3 scripts/ux.py brief \
  --ontology .pm/ux-scene-graph.yaml \
  --track spine --run-name spine-20261219
```

---

## 二、派发前检查（Pre-Flight）

1. **服务与真实体量就绪**：确认目标 URL 可访问，数据量达标（≥50 产物或多分组满载态）。
2. **信息边界绝对隔离**：只传 URL、数据概况、`GoalSystem` / 目标场景与输出路径；**绝不传**源码路径、组件名或历史缺陷。
3. **单路粒度克制**：单个 Leaf/Edge 子 Agent 负责 `1~3` 个相邻节点；超过 3 个应拆成多路并行子 Agent。
4. **中性客观措辞**：避免对抗性词汇，明确声明保留既有真实数据。

---

## 三、手工回退模板（仅在尚无 `.pm/ux-scene-graph.yaml` 时使用）

```markdown
请对目标 Web 应用执行一次 {{TIER}}（Tier 1 Leaf / Tier 2 Spine）Clean-Room 用户视角 UI/UX 走查。

## 1. 隔离与操作护栏
- 仅通过浏览器访问与操作页面，禁止读取项目源代码或历史设计/评审文档。
- 优先使用当前环境已接入的浏览器自动化工具（Playwright / Browser MCP）；若连接受限，回退本机 Playwright + Chromium/Chrome，覆盖视口 `{{VIEWPORTS}}`（默认 `1440x900, 390x844`）。
- 保留既有真实数据；临时创建的测试分组/精选集统一加 `[UX-TEST]` 前缀并在结束前清理还原；原生 `confirm`/`alert` 或英文校验气泡记为 `native_ui_leak`。

## 2. 目标入口与场景
- 地址：`{{TARGET_URL}}`
- 数据体量：{{DATA_SUMMARY}}
- 宽泛目标 / 聚焦场景（不预设步骤）：{{GOAL_OR_SCENES}}

## 3. 分阶段按需执行（Phase-Gated）
- **Phase 1（体验态）**：先加载 `ui-ux-walkthrough` 并只读 `references/state-frame-spec.md`。按用户第一直觉探索（Spine 含 ≥1 组 ×5~×10 高频重复），每次用 `read` 审视截图直接记录 `{{FRAMES_YAML_PATH}}`（I/P/T 差分帧，断言键名用 `<pattern_id>.<rule_no>__<slug>`）。
- **Phase 2（诊断态）**：体验完后再查阅 `references/pattern-invariants-catalog.md` 与 `references/diagnostic-lenses.md`，补齐帧中的 `ontology_diff` 与 `assertions`。
- **Phase 3（门禁与反审）**：
  1. 运行 `python3 scripts/ux.py validate {{FRAMES_YAML_PATH}}` 确保 `Errors == 0`；
  2. 运行 `python3 scripts/ux.py summarize {{FRAMES_YAML_PATH}}` 自动派生报告骨架；
  3. 补齐 Findings（根因层级 + 目标态）、NoiseCut、SystemicPatterns 与反向合理性重审，写入 `{{REPORT_PATH}}`。

## 4. 产出与回传
- 截图：`{{SCREENSHOTS_DIR}}/` ｜ 帧链：`{{FRAMES_YAML_PATH}}` ｜ 报告：`{{REPORT_PATH}}`
- 回复精炼摘要：路径、校验结果、Top P0/P1 缺陷及根因层级、反审剔除/降级项。
```
