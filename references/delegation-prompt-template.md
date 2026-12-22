# Reviewer 子 Agent 派发模板与防泄题检查（v6.1）

> 完整主控编排与防泄题红线请先读 `references/orchestrator-guide.md`；子 Agent 执行协议见 `references/reviewer-guide.md`。

## 一、首选：JIT 编译 + 防泄题门禁（推荐 95% 场景）

```bash
# 1. 拉齐现状（不把历史缺陷结论喂给新盲评子 Agent）
python3 scripts/ux.py context --project-dir .

# 2. 编译 Phase 1 体验态 Brief（自动按 surface_mode / page_role / --focus 隔离规则）
python3 scripts/ux.py brief \
  --ontology .pm/ux-scene-graph.yaml \
  --track spine \
  --mode persuade \
  --focus conversion \
  --role conversion_critic \
  --run-name site-conv-r1 \
  --write /tmp/opencode/brief-conv.md

# 3. 派发前必过防泄题门禁（拦源码路径、代码符号、预设方案、步骤剧本、诱导结论）
python3 scripts/ux.py guard-prompt /tmp/opencode/brief-conv.md --strict
```

## 二、手工回退模板（仅在尚无 `.pm/ux-scene-graph.yaml` 时使用）

```markdown
请以 `{{ROLE}}` 视角对目标产品执行一次 Clean-Room 用户心智走查（`surface_mode={{SURFACE_MODE}}`）。

## 1. 隔离护栏
- 先阅读 `references/reviewer-guide.md`。
- 仅通过真实浏览器操作产品，禁止读取项目源码或历史评审结论。
- 视口：`1440x900, 390x844`。保留既有真实数据。

## 2. 场景与宽泛意图（严禁写点击步骤或实现方案）
- 入口 URL：`{{TARGET_URL}}`
- 数据体量：{{DATA_SUMMARY}}
- 目标用户与旅程阶段：{{PERSONA_AND_STAGE}}
- 本质诉求与张力：{{ESSENCE_NEED_AND_TENSIONS}}

## 3. 交付门禁
- 产出：`{{FRAMES_YAML_PATH}}`、`{{REVIEW_YAML_PATH}}`（`schema: ui-review-record/v6`，按 `ux.py schema review` 编写）。
- 交卷前运行：`python3 scripts/ux.py submit --project-dir . --review {{REVIEW_YAML_PATH}} --frames {{FRAMES_YAML_PATH}}`
```

写完后务必执行 `python3 scripts/ux.py guard-prompt <file> --strict` 确认 `clean=true` 再派发。
