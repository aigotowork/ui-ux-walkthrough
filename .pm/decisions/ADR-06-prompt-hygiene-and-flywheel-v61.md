# ADR-06: v6.1 防泄题治理门禁、双角色引导体系与经验飞轮闭环

- **状态**：Accepted
- **日期**：2026-12-22
- **关联锚点**：A1, A2, A5

## 1. 背景与根因诊断

真实多 Agent 使用过程中暴露出三个系统性缺口：
1. **主控 Agent 泄题污染盲评（Clean-Room Breach）**：主控 Agent 在派发评审任务时，常把源码路径、组件/函数名、刚完成的改动方案或“验证 X 是否修好”直接写入 Prompt，导致子 Agent 从一开始就带着实现先验和答案做评审，盲评失效。
2. **引导体系缺少角色分流与工具路由**：`SKILL.md` 将主控编排、子 Agent 执行与旧版 v4 细则混排，主控与子 Agent 无法按角色快速定位自己该读什么、该用哪个原语、严禁做什么。
3. **飞轮与分歧闭环停在只读层**：`knowledge stats` 算出了 `noisy` 策略，但 `knowledge resolve` 召回时未自动降权；多 Agent 出现分歧时仅有静态 `challenge` 摘要，缺少一键生成无偏见二轮质证 Brief 的工程入口。

## 2. 架构决策

### 2.1 确定性防泄题引擎（`ui_ux_walkthrough/domain/prompt_guard.py` + `ux.py guard-prompt`）
将“禁止泄题”从口头规范升级为可机检门禁，检测 5 类污染模式：
- `source_path_leak`（P0）：泄露源码文件路径（`src/`、`components/`、`.tsx/.ts/.py/.css` 等）。
- `code_symbol_leak`（P1）：泄露代码符号、框架 Hook、CSS 选择器或 API 路径实现细节。
- `solution_prescriptiveness`（P0）：泄露“刚重构/刚修复了 X，请确认方案是否生效”等预设实现方案。
- `step_by_step_script`（P1）：将探索写死为“步骤 1 点击 A → 步骤 2 点击 B”的 E2E 脚本。
- `leading_verdict_bias`（P1）：带预设立场的诱导词（“确认这里没问题/确实很丑”）。

CLI 提供 `ux.py guard-prompt <file|-> [--strict] [--json]`，并在 `ux.py brief --goal-file <file>` 时自动校验并阻断严重泄题。

### 2.2 双角色独立引导 + 路由型 `SKILL.md`
- `SKILL.md` 收口为轻量路由器（场景→角色→原语决策矩阵），主控与子 Agent 各走独立路径。
- `references/orchestrator-guide.md`：主控 Agent 专用手册（场景路由、无泄题派发正反例、多 Agent 并发分工、分歧质证与闭环验收）。
- `references/reviewer-guide.md`：Clean-Room 子 Agent 专用手册（4 种 `surface_mode` 盲测模式、Phase 1/2/3 隔离纪律、**收到泄题 Prompt 时的脱敏与告警协议**）。

### 2.3 经验飞轮自动校准 + 分歧定向质证
- `KnowledgeRegistry.resolve(..., tactic_metrics=...)` 与 `ux.py knowledge resolve --reviews-dir <dir>` 自动读取历史裁决统计，将 `noisy` 策略自动降权并附带校准提示（`calibration_note`）。
- `ux.py review challenge --dir <dir> [--out <md>]` 基于未决分歧自动编译无偏见二轮质证 Brief（仅提供共享证据与双方主张，不泄露实现方案）。
