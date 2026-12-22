# Orchestrator 主控 Agent 操作手册（防泄题派发与多 Agent 编排）

> 本手册面向**主控 Agent（Orchestrator）**。你的职责是：**拉齐上下文 → 构造零泄题盲评任务 → 并发派发多视角 Reviewer → 聚合分歧与证据 → 驱动闭环验收入库**。

---

## 一、场景与工具路由表（何时用哪个命令）

| 你当前想做什么 | 唯一推荐命令 | 备注 |
|---|---|---|
| 刚接手项目，快速摸清现状、策略、PRD 与未决 P0/P1 | `ux.py context --project-dir . [--focus ...] [--json]` | **第一步必跑**，替代零散读 5 个文件 |
| 准备派发单 Agent 综合评审或多 Agent 并发评审计划 | `ux.py knowledge plan --mode <mode> [--facets ...] --dispatch <single\|multi\|auto>` | 按 6 大审查面自动拆分子 Agent 或合并单 Agent 计划 |
| 准备派发 Clean-Room 子 Agent 做盲评 | `ux.py brief --ontology .pm/ux-scene-graph.yaml --track <spine\|leaf> --mode <mode> [--facets ...] --role <role> --run-name <run>` | 默认仅输出 **Phase 1 体验态**，天然隔离规则滤镜 |
| 手写了补充目标/自定义派发 Prompt，检查是否泄题 | `ux.py guard-prompt <prompt.md\|-> --strict` | **派发前硬门禁**，拦源码路径、实现方案与步骤剧本 |
| 子 Agent 交回帧链或评审记录，统一校验与聚合 | `ux.py submit --project-dir . --review <r.yaml> [--frames <f.yaml> --merge]` | 自动校验、质量评分、聚合共识/分歧并可选回写覆盖率 |
| 验收子 Agent 评审交付质量（防敷衍、防泄题、防缺证据） | `ux.py review audit <r.yaml> [--facets ...] [--dimensions ...] [--min-score 70]` | **派发后必跑门禁**，不达标自动输出中立 `rework_prompt` |
| 多 Agent 对同一目标出现分歧，需定向质证 | `ux.py review challenge --dir .pm/experiments [--out challenge.md]` | 自动生成无偏见二轮复核 Brief |
| 导出研发修复清单 / 上游 V6 ChangeSet 提案 | `ux.py review brief-export` / `ux.py review changeset` | 直接对接研发与 `product-design-system` V6 |
| 收口验收（含跨轮次闭环 Diff 与门禁） | `ux.py verify --project-dir . [--baseline-reviews <old>] [--fail-on-p0-p1]` | 确定性 `passed` + 告警/阻断列表 |
| 查看经验库哪些策略信噪比高、哪些误报偏高 | `ux.py knowledge stats --dir .pm/experiments` | 飞轮自动降权依据 |

---

## 二、防泄题红线（主控 Agent 最常犯的 5 个错误）

**只要主控在派发 Prompt 里泄露了“我刚改了什么代码 / 用了什么组件 / 期待什么结论”，子 Agent 的 Clean-Room 盲评就彻底失效了。**

| 错误做法（泄题 / 污染盲评） | 正确做法（纯粹用户场景与意图） | 机器拦截规则 |
|---|---|---|
| “去测一下 `viewer/view-reviews.js` 里刚加的右侧抽屉” | “作为产品负责人，在评审队列中挑出一条高优问题并核对它的截图与证据” | `source_path_leak` + `solution_prescriptiveness` |
| “检查 `.decision-split` 和 `POST /api/review/decision` 的 409 处理” | “当多个人同时裁决同一条问题时，评估系统反馈是否清晰且不会丢失操作” | `code_symbol_leak` |
| “我刚把首页改成了 3 栏布局，确认一下现在是不是更好看了” | “首次访问官网的陌生开发者，3 秒内能否看懂价值并决定上手” | `solution_prescriptiveness` + `leading_verdict_bias` |
| “第 1 步点顶部 Tab 2，第 2 步点第 1 张卡片，第 3 步点采纳” | “不预设步骤：尝试从首页找到待裁决的分歧项并做出最终判断” | `step_by_step_script` |
| “帮我确认这里确实没有信息过载问题” | “以信息效率为重点，评估首屏有效决策信息占比与扫描阻力” | `leading_verdict_bias` |

### 强制派发流程
1. 先跑 `ux.py context --project-dir .` 拿项目模式与未决缺口（**不要把 `context` 里的历史 P0/P1 结论直接贴给新盲评子 Agent**，除非你在跑定向复核/质证）。
2. 用 `ux.py brief` 生成基础盲评 Brief；如果追加了自定义 `GoalSystem` 或专项方向，用 `--goal-file` 传入或对最终 Prompt 跑一遍：
   ```bash
   python3 scripts/ux.py guard-prompt /tmp/delegation-prompt.md --strict
   ```
   返回 `clean=true` 才允许派发。

---

## 三、多 Agent 并发分工策略

不同视角 Agent **共享只读事实源**（同一套 URL、截图、帧链与探针），各自写入独立 `*-<role>-review.yaml`：

- **官网 / 营销页（`persuade`）**：建议并发 `conversion_critic`（商业转化与首屏 3 秒钩子）+ `ia_reviewer`（信息层级与叙事弧线）。
- **工具工作台（`operate`）**：建议并发 `ux_reviewer`（高频心流与键盘流）+ `safety_reviewer`（防误操作、边界态与权限/数据安全）。
- **有 PRD / V6 产品图谱时**：可加派 `prd_auditor`（不仅核对实现是否漏做，更站在用户视角反审 PRD 本身是否漏场景）。
- **出现高优分歧时**：严禁主控自己凭印象拍板。先跑 `ux.py review challenge --dir .pm/experiments` 生成中立质证 Brief，交由独立子 Agent 针对共享证据复核，或交付 UX Atlas 空间 `02` 由人类裁决。

---

## 四、子 Agent 交付质量验收与返工闭环（Post-Dispatch Quality Gate）

**派发出去不等于完成——子 Agent 评审质量直接归主控负责。** 每收回一份 `*-review.yaml`，主控必须执行两道确定性验收：

1. **契约与质量双检**：
   ```bash
   python3 scripts/ux.py submit --project-dir . --review .pm/experiments/<file>-review.yaml
   python3 scripts/ux.py review audit .pm/experiments/<file>-review.yaml --facets <assigned_facets> --min-score 70
   ```
2. **5 维 100 分验收标准**：
   - **隔离纯净度（20 分）**：评审正文绝不出现源码路径或代码符号（命中即 P0 强制 `rework`）；
   - **证据强度（25 分）**：P0/P1 缺陷必须具备实景帧/截图/探针/指标（evidence score ≥ 50）；
   - **诊断深度（20 分）**：每条缺陷须有根因分析、可测验收标准与反向重审理由；
   - **覆盖完整度（15 分）**：完整覆盖分派的 `dimensions` / `facets`、`layer_verdicts` 与 `context.persona`；
   - **成熟度与跃迁（20 分）**：明确给出 `maturity`（`toy`/`functional`/`commercial`）与高杠杆 `elevations[]`。
3. **不达标自动返工**：当 `grade == rework`（`score < 70` 或存在 P0 泄题）时，严禁直接合并入队；将 `ux.py review audit --json` 生成的中立 `rework_prompt` 发回子 Agent 修订，直至二次验收通过。
