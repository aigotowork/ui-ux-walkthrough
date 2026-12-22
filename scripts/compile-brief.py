#!/usr/bin/env python3
"""Just-in-Time Clean-Room Delegation Brief Compiler for ui-ux-walkthrough v6.0.

Eliminates instruction bloat by:
  1. Reading .pm/ux-scene-graph.yaml + references/pattern-invariants-catalog.md
  2. Selecting only the target scenes (or auto-picking top N unvisited/stale scenes)
  3. Extracting matched pattern invariants after exploration
  4. Emitting a Phase-Gated Clean-Room prompt that protects Stage 1 pure user intuition
     and replaces soft reminders with hard script validation gates.
"""

from __future__ import annotations

import argparse
import inspect
import shlex
import sys
from datetime import date
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
SKILL_ROOT = SCRIPT_DIR.parent
for _p in (str(SKILL_ROOT), str(SCRIPT_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from _yaml_util import load_doc, parse_pattern_catalog  # noqa: E402
from knowledge_registry import load_registry, load_tactic_metrics_from_dir  # noqa: E402
from ui_ux_walkthrough.domain import lint_delegation_prompt, load_product_spec  # noqa: E402


def select_scenes(ont: dict[str, Any], scene_ids: list[str], auto_next: int) -> list[dict[str, Any]]:
    scenes = ont.get("scenes") or []
    by_id = {s["id"]: s for s in scenes if "id" in s}
    if scene_ids:
        missing = [sid for sid in scene_ids if sid not in by_id]
        if missing:
            raise SystemExit(f"Scene IDs not found in ontology: {', '.join(missing)}")
        return [by_id[sid] for sid in scene_ids]
    if auto_next > 0:
        priority = {"stale": 0, "unvisited": 1, "audited": 2}
        kind_pri = {"primary_scene": 0, "inline_disclosure": 1, "modal_scene": 2, "edge_state": 3}
        candidates = [s for s in scenes if s.get("status") in ("stale", "unvisited")]
        candidates.sort(key=lambda s: (priority.get(s.get("status", ""), 9), kind_pri.get(s.get("kind", ""), 9), s.get("id", "")))
        return candidates[:auto_next]
    return [s for s in scenes if s.get("kind") == "primary_scene"]


def render_pattern_slice(pattern_ids: list[str], catalog: dict[str, dict[str, Any]]) -> str:
    if not pattern_ids:
        return "- （本批目标未声明特定模式，Stage 2 直接对照 `references/diagnostic-lenses.md` 执行 L1~L4 诊断）"
    lines: list[str] = []
    for pid in pattern_ids:
        p = catalog.get(pid)
        if not p:
            lines.append(f"- `{pid}`（未在目录登记）")
            continue
        lines.append(f"- **{p['code']} · `{pid}`（{p['title']}）**：")
        for idx, inv in enumerate(p.get("invariants") or [], 1):
            lines.append(f"  - `{pid}.{idx}` {inv}")
    return "\n".join(lines)


def _infer_surface_mode(ont: dict[str, Any], scenes: list[dict[str, Any]], explicit_mode: str = "") -> str:
    if explicit_mode:
        return explicit_mode
    scene_modes = [str(s["surface_mode"]) for s in scenes if s.get("surface_mode")]
    if scene_modes:
        return scene_modes[0]
    if ont.get("surface_mode"):
        return str(ont["surface_mode"])
    return "operate"


def _render_prd_slice(prd: dict[str, Any] | None, scenes: list[dict[str, Any]]) -> str:
    if not isinstance(prd, dict):
        return ""
    screens = prd.get("screens") or []
    if not screens:
        return ""
    scene_ids = {s.get("id") for s in scenes}
    prd_ids = {s.get("prd_screen_id") for s in scenes if s.get("prd_screen_id")}
    matched = [
        sc for sc in screens
        if isinstance(sc, dict) and (sc.get("screen_id") in prd_ids or sc.get("ux_scene_id") in scene_ids)
    ]
    if not matched:
        matched = [sc for sc in screens if isinstance(sc, dict)][:3]
    lines = [f"- **PRD 组**：`{prd.get('group', 'default')}`（{prd.get('summary', '')}）"]
    journeys = prd.get("journeys") or []
    if journeys:
        lines.append(f"- **核心旅程**：{' / '.join(str(j) for j in journeys[:4])}")
    for sc in matched:
        blocks = ", ".join(str(b) for b in (sc.get("key_blocks") or [])) or "未列"
        states = ", ".join(str(st) for st in (sc.get("states") or [])) or "default"
        lines.append(
            f"- **PRD Screen `{sc.get('screen_id')}`**（{sc.get('title', '')} · route=`{sc.get('route', '')}` · "
            f"scene=`{sc.get('ux_scene_id', '-')}`）：关键区块=[{blocks}]；声明状态=[{states}]"
        )
    return "\n".join(lines)


def _render_tactics_slice(tactics: list[dict[str, Any]]) -> str:
    if not tactics:
        return "- （无额外专项策略，按四维诊断镜头执行）"
    lines: list[str] = []
    for t in tactics:
        lines.append(f"- **`{t['id']}`** [{t['layer']} | {t['dimension']}] {t['title']}：{t['prompt_guidance']}")
        for rf in (t.get("red_flags") or [])[:2]:
            lines.append(f"  - 红线：{rf}")
    return "\n".join(lines)


def compile_brief(
    ont: dict[str, Any],
    track: str,
    scenes: list[dict[str, Any]],
    url: str,
    data_summary: str,
    out_dir: str,
    run_name: str,
    viewports: str,
    ont_path: str,
    phase: str = "explore",
    *,
    surface_mode: str = "",
    page_role: str = "",
    facets: list[str] | None = None,
    dimensions: list[str] | None = None,
    focus: list[str] | None = None,
    prd_path: str = "",
    role: str = "ux_reviewer",
    goal_text: str = "",
    reviews_dir: str = "",
) -> str:
    catalog = parse_pattern_catalog()
    matched_patterns: list[str] = []
    for s in scenes:
        for p in s.get("patterns") or []:
            if p not in matched_patterns:
                matched_patterns.append(p)

    resolved_mode = _infer_surface_mode(ont, scenes, surface_mode)
    resolved_page_role = page_role or next((str(s["page_role"]) for s in scenes if s.get("page_role")), "")
    effective_prd_path = prd_path or str(ont.get("product_project_path") or ont.get("prd_path") or "")
    prd_doc: dict[str, Any] | None = None
    if effective_prd_path and Path(effective_prd_path).exists():
        prd_doc = load_product_spec(Path(effective_prd_path))
    has_prd = bool(effective_prd_path)

    reg = load_registry()
    t_metrics = None
    metrics_dir = Path(reviews_dir) if reviews_dir else Path(out_dir)
    if metrics_dir.is_dir():
        _, t_metrics = load_tactic_metrics_from_dir(reg, metrics_dir)
    resolve_kwargs: dict[str, Any] = {
        "facets": facets,
        "dimensions": dimensions,
        "focus": focus,
        "has_prd": has_prd,
        "tactic_metrics": t_metrics,
    }
    if "page_role" in inspect.signature(reg.resolve).parameters and resolved_page_role:
        resolve_kwargs["page_role"] = resolved_page_role
    knowledge = reg.resolve(resolved_mode, **resolve_kwargs)

    frames_yaml = f"{out_dir}/{run_name}-frames.yaml"
    review_yaml = f"{out_dir}/{run_name}-{role}-review.yaml"
    report_md = f"{out_dir}/{run_name}-report.md"
    screens_dir = f"{out_dir}/{run_name}-screens"

    scene_lines: list[str] = []
    for s in scenes:
        prd_tag = f" · prd=`{s['prd_screen_id']}`" if s.get("prd_screen_id") else ""
        scene_lines.append(f"- `{s['id']}`（{s.get('name', s['id'])}{prd_tag}）")

    track_label = "Tier 2 Spine Track（主流程探索 + 测绘）" if track == "spine" else "Tier 1 Leaf/Edge Track（细分深潜）"
    extra_step = (
        knowledge["explore_instruction"]
        if track == "spine"
        else "展开目标区域内的每一个折叠面板、次级 Tab、表单校验与边界态并逐帧截屏。"
    )

    followup_cmd = [
        "python3", str(SCRIPT_DIR / "ux.py"), "brief", "--phase", "diagnose",
        "--ontology", ont_path, "--scenes", ",".join(s["id"] for s in scenes),
        "--track", track, "--mode", resolved_mode, "--role", role,
        "--out-dir", out_dir, "--run-name", run_name,
    ]
    if resolved_page_role:
        followup_cmd.extend(["--page-role", resolved_page_role])
    if facets:
        followup_cmd.extend(["--facets", ",".join(facets)])
    if dimensions:
        followup_cmd.extend(["--dimensions", ",".join(dimensions)])
    if focus:
        followup_cmd.extend(["--focus", ",".join(focus)])
    if effective_prd_path:
        followup_cmd.extend(["--prd", effective_prd_path])
    followup = shlex.join(followup_cmd)

    if phase == "explore":
        # Supply declared shortcuts to the probe without including their labels in the brief.
        letters = sorted({ord(key.upper()) for s in ont.get('scenes', []) for c in s.get('components', [])
                          for a in c.get('affordances', []) if isinstance(key := a.get('shortcut'), str)
                          and key.isascii() and len(key) == 1 and key.isalpha()})
        goal_block = (
            f"\n## 2.5 补充用户情境与目标张力（已通过防泄题门禁）\n{goal_text.strip()}\n"
            if goal_text.strip()
            else ""
        )
        return f"""请以 `{role}` 视角对目标 Web 应用执行一次 **{track_label}** Clean-Room 用户视角 UI/UX 走查。

## 1. 隔离与操作护栏
- **Reviewer 操作手册**：开工前先读 `{SKILL_ROOT}/references/reviewer-guide.md`。
- **Clean-Room 隔离**：仅通过浏览器访问与操作界面，**禁止查看任何项目源码、接口实现或历史评审文档**。若发现任务描述意外泄露实现细节，主动忽略并还原为中立用户意图。
- **场景形态**：`surface_mode={resolved_mode}`（{knowledge['mode']['title']}）｜模式选择：`{knowledge['selection_mode']}`。
- **浏览器**：使用浏览器自动化工具（Playwright / Browser MCP）测试视口 `{viewports}`。按需注入 `{SCRIPT_DIR}/dom-invariants.js` 与 `{SCRIPT_DIR}/telemetry-snippet.js`。每个关键状态保存截图与对应的 `window.__uxDomProbe.scan()` 输出，诊断阶段再解读。
- 注入遥测后执行 `for (const code of {letters}) window.__uxTelemetry.shortcuts.add(String.fromCharCode(code)); window.__uxTelemetry.startTask('walkthrough')`；结束时保存 `window.__uxTelemetry.endTask()`。`scrollBursts` 是滚动事件簇，含自动滚动，不能直接换算用户手势次数。
- **写操作与数据保护**：不永久删除既有真实数据；如需新建临时分组/精选集，统一加 `[UX-TEST]` 前缀并在结束前清理还原；若出现浏览器原生 `confirm`/`alert` 或英文校验气泡，记录为 `native_ui_leak`。

## 2. 目标入口与聚焦范围
- **URL**：`{url}`
- **数据体量**：{data_summary}
- **聚焦场景节点（不预设点击步骤，按用户第一直觉探索）**：
{chr(10).join(scene_lines)}
{goal_block}
## 3. 分阶段按需执行（Phase-Gated，保护第一人称直觉）

### Phase 1 · 纯净体验态（先体验，暂不背诊断清单）
1. 从真实任务构建多阶段情境：写明触发事件、阶段目标、并行诉求、冲突取舍、隐性约束与完成信号。保留用户改变主意的空间，不写点击脚本。再探索：{extra_step}
2. 每次用 `read` 审视关键截图，按 `{SKILL_ROOT}/references/state-frame-spec.md` 直接写入 **`{frames_yaml}`**（作为共享过程事实源）：
   - 首进场景/切大视口 → `keyframe`；
   - 同场景局部变化（折叠/筛选/报错/hover）→ `delta`（指定 `base_frame_id` 与 `focus_scope`，**绝不重复抄基线**）；
   - 顺畅中间跳转 → 1 行 `waypoint`。
3. 截图目录：`{screens_dir}/`。完成探索并记录原始感受后，才运行下列命令获取诊断清单：
```bash
{followup}
```
"""

    frames_arg, graph_arg = shlex.quote(frames_yaml), shlex.quote(ont_path)
    review_arg = shlex.quote(review_yaml)
    by_id = {s['id']: s for s in ont.get('scenes', [])}
    sources = dict.fromkeys(s['id'] for s in scenes)
    for sid in list(sources):
        parent = by_id[sid].get('parent_id')
        while parent in by_id and parent not in sources:
            sources[parent] = None
            parent = by_id[parent].get('parent_id')
    slots = [f"- `{a['ux_id']}` · {a.get('label', '')} {a.get('shortcut', '')}" for sid in sources
             for c in by_id[sid].get('components', []) for a in c.get('affordances', [])]
    comp_lines = [f"- `{sid}` / `{c['id']}` · {c.get('name', '')}" for sid in sources
                  for c in by_id[sid].get('components', []) if c.get('id')]
    probe_json = shlex.quote(f"{out_dir}/{run_name}-probe.json")
    vdiff_json = shlex.quote(f"{out_dir}/{run_name}-visual-diff.json")
    macro_lines = "\n".join(f"- {g}" for g in knowledge["macro_gates"])
    dim_summary = ", ".join(f"`{d['id']}`({d['weight']})" for d in knowledge["dimensions"])
    facet_blocks: list[str] = []
    for fc in knowledge.get("facets") or []:
        bar = fc.get("commercial_vs_toy_bar") if isinstance(fc.get("commercial_vs_toy_bar"), dict) else {}
        principles = "；".join(str(p) for p in (fc.get("core_principles") or [])[:2])
        recs = ", ".join(str(r) for r in (fc.get("recommended_elevation_categories") or []))
        lines_fc = [f"- **`{fc['id']}` ({fc.get('title', '')})**：{principles}"]
        if bar:
            lines_fc.append(
                f"  - 成熟度标尺：`toy`={bar.get('toy', '')} ｜ `functional`={bar.get('functional', '')} ｜ `commercial`={bar.get('commercial', '')}"
            )
        if recs:
            lines_fc.append(f"  - 推荐跃迁方向：`{recs}`")
        facet_blocks.append("\n".join(lines_fc))
    facet_section = (
        "\n#### 激活审查面（Facets）与“去玩具感”成熟度标尺\n"
        + "\n".join(facet_blocks)
        + "\n"
        if facet_blocks
        else ""
    )
    prd_block = _render_prd_slice(prd_doc, scenes)
    prd_section = (
        f"\n#### PRD 对照与用户视角反审（`{effective_prd_path}`）\n{prd_block}\n"
        "- 不仅核对实现是否满足 PRD（`matches` / `violates_prd`），更要站在用户心智反审 PRD 本身是否漏掉关键场景或转化断链（`prd_gap` / `prd_flaw`），写入 `prd_feedback[]`。\n"
        if prd_block
        else ""
    )
    prd_validate_flag = f" --prd {shlex.quote(effective_prd_path)}" if effective_prd_path else ""
    return f"""本轮证据：`{frames_yaml}` ｜评审角色：`{role}` ｜场景形态：`{resolved_mode}`（{knowledge['selection_mode']}）。保持 Clean-Room 隔离。

### Phase 2 · 诊断与归因态（先过 Pass A 宏观门禁，再核 Pass B 策略与模式）

#### Pass A · 三层心智宏观结构门禁（先判整体是否成立，不急于抠局部样式）
- **激活审查维度**：{dim_summary}
{macro_lines}
{facet_section}
#### Pass B · 命中场景策略与模式不变量
按触发动作而非目标页，对照下列场景及父场景槽位补齐 `via_ux_id`。不能确定的保留 `unregistered.<name>`，它是待映射线索，不等于本体缺失。不要改动原始截图与感受。
{chr(10).join(slots) or '本次范围暂无已登记触发槽。'}

对所有 `friction_delta != smooth` 的非顺畅帧，必须补齐三级归因 `friction_target`（`scope: control` 填 `ux_id`，`scope: component` 填 `component_id`，`scope: scene` 可选 `related_components` 标出跨组件冲突）。本范围已登记组件：
{chr(10).join(comp_lines) or '本次范围无子组件（请使用 scope: scene）。'}

本轮按 `surface_mode={resolved_mode}` 命中以下 **{len(knowledge['tactics'])} 条经验库策略**：
{_render_tactics_slice(knowledge['tactics'])}
{prd_section}
逐帧对照截图、实际操作与探针 `suggestedAssertions`，仅登记适用规则，键名 `<pattern_id>.<rule_no>__<slug>`，true 表示满足，false 表示违背。
本批聚焦场景仅命中以下 **{len(matched_patterns)} 个模式不变量**（无需通读其余无关模式）：
{render_pattern_slice(matched_patterns, catalog)}
- 如需完整四层根因与 L1~L4 判定，再按需查阅 `{SKILL_ROOT}/references/diagnostic-lenses.md`。

#### 机器探针与视觉基准复核（体验结束后执行）
- 运行统一探针（聚合静态反模式、DOM 不变量与 axe-core）：
  ```bash
  python3 {SCRIPT_DIR}/ux.py probe <target_dir_or_file> [--design-md <DESIGN.md>] [--dom-report <dom.json>] [--axe-report <axe.json>] --out {probe_json}
  ```
- 若项目存在 `visual-contract.json`，运行视觉基准还原复核（仅比对 `role=baseline` 且 `(scene, region, viewport, variant)` 完全一致的 I/P 帧）：
  ```bash
  python3 {SCRIPT_DIR}/ux.py visual-diff --contract <visual-contract.json> --frames {frames_arg} --out {vdiff_json}
  ```
- **四层证据严格分栏**：复盘时必须将 **用户真实摩擦（user friction）**、**硬缺陷（hard defects · P0/P1）**、**审美建议（advisory slop · P2/P3）**、**视觉基准还原度（baseline fidelity）** 分开呈现，绝不把风格偏好升级为硬缺陷。

### Phase 3 · 硬门禁校验、多 Agent 结构化评审落盘与反向重审
1. **帧链硬门禁**：运行帧链校验，确保 `Errors == 0`：
   ```bash
   python3 {SCRIPT_DIR}/ux.py validate {frames_arg} --ontology {graph_arg}
   ```
2. **写入独立结构化评审记录（多 Agent 无冲突协作）**：先运行 `python3 {SCRIPT_DIR}/ux.py schema review` 对齐 `ui-review-record/v6` 契约，将三层裁定（`layer_verdicts`）、**产品成熟度定级（`maturity`: `toy|functional|commercial` + `toy_signals`）**、共享资源打标（`annotations`）、结构化缺陷（`findings`）、**高杠杆产品跃迁提案（`elevations[]`：场景封装/媒体素材/动效微交互/精致小挂件）**及 `prd_feedback` 写入 `{review_yaml}`，并过双重门禁：
   ```bash
   python3 {SCRIPT_DIR}/ux.py review validate {review_arg} --ontology {graph_arg}{prd_validate_flag}
   python3 {SCRIPT_DIR}/ux.py review audit {review_arg}
   ```
3. **自动派生报告骨架**（可选，用于人工阅读归档）：
   ```bash
   python3 {SCRIPT_DIR}/ux.py summarize {frames_arg} --ontology {graph_arg} > {shlex.quote(report_md + '.derived')}
   ```
   基于派生骨架与反向合理性重审整理 `{report_md}` 后删除临时 `.derived`。

## 4. 产出与回传
- 截图目录：`{screens_dir}/`
- 共享过程源数据（I/P/T 帧链）：`{frames_yaml}`
- 本 Agent 独立结构化评审记录：`{review_yaml}`
- 最终报告（可选）：`{report_md}`
- 回复精炼摘要：评审记录/帧链路径、校验通过情况、三层核心结论、Top P0/P1 缺陷（含 `root_cause_layer` 与优化目标态）、PRD 反馈与反向重审剔除项。
"""


def main() -> int:
    parser = argparse.ArgumentParser(prog="ux.py brief", description="Compile a focused JIT Clean-Room delegation brief.")
    parser.add_argument("--ontology", required=True, help="Path to .pm/ux-scene-graph.yaml")
    parser.add_argument("--track", choices=("spine", "leaf"), default="leaf")
    parser.add_argument("--phase", choices=("explore", "diagnose"), default="explore")
    parser.add_argument("--mode", default="", help="Override surface_mode: operate|persuade|experience|read")
    parser.add_argument("--facets", default="", help="Comma-separated review facet IDs (e.g. scenario_completeness,craft_media_motion)")
    parser.add_argument("--page-role", default="", help="Optional page_role for fine-grained tactic selection")
    parser.add_argument("--dimensions", default="", help="Comma-separated review dimension IDs (user-directed focus)")
    parser.add_argument("--focus", default="", help="Comma-separated focus tags (e.g. info-efficiency,conversion)")
    parser.add_argument("--prd", default="", help="Optional path to genimages ProductPRD JSON/YAML")
    parser.add_argument("--role", default="ux_reviewer", help="Reviewer role ID for multi-agent attribution")
    parser.add_argument("--scenes", default="", help="Comma-separated scene_ids")
    parser.add_argument("--auto-next", type=int, default=0, help="Auto-pick top N stale/unvisited scenes")
    parser.add_argument("--url", default="", help="Override app_url from ontology")
    parser.add_argument("--data-summary", default="", help="Override data_snapshot from ontology")
    parser.add_argument("--out-dir", default=".pm/experiments")
    parser.add_argument("--run-name", default="")
    parser.add_argument("--viewports", default="1440x900, 390x844")
    parser.add_argument("--goal-file", default="", help="Optional custom GoalSystem/focus file (auto-checked by prompt guard)")
    parser.add_argument("--allow-leaky-goal", action="store_true", help="Bypass prompt hygiene block for --goal-file")
    parser.add_argument("--reviews-dir", default="", help="Optional reviews dir for flywheel tactic calibration")
    parser.add_argument("--write", default="", help="Optional file path to save the compiled prompt")
    args = parser.parse_args()

    goal_text = ""
    if args.goal_file:
        gp = Path(args.goal_file)
        if not gp.is_file():
            print(f"Goal file not found: {gp}", file=sys.stderr)
            return 2
        goal_text = gp.read_text(encoding="utf-8")
        hygiene = lint_delegation_prompt(goal_text)
        if not hygiene.clean and not args.allow_leaky_goal:
            print(
                f"[PROMPT-GUARD] Blocked leaky --goal-file (score={hygiene.score}/100):",
                file=sys.stderr,
            )
            for v in hygiene.violations:
                print(f"  [{v.severity}] L{v.line} {v.rule}: {v.message} ({v.match!r})", file=sys.stderr)
            return 1

    ont_path = Path(args.ontology)
    ont = load_doc(ont_path)
    scene_ids = [s.strip() for s in args.scenes.split(",") if s.strip()]
    selected = select_scenes(ont, scene_ids, args.auto_next)
    if not selected:
        print("No target scenes selected (all scenes audited or empty ontology).", file=sys.stderr)
        return 1

    url = args.url or str(ont.get("app_url") or "http://127.0.0.1:8080/")
    data_summary = args.data_summary or str(ont.get("data_snapshot") or "真实体量数据")
    run_name = args.run_name or f"{args.track}-{date.today().strftime('%Y%m%d')}"

    fcs = [fc.strip() for fc in args.facets.split(",") if fc.strip()]
    dims = [d.strip() for d in args.dimensions.split(",") if d.strip()]
    focus = [f.strip() for f in args.focus.split(",") if f.strip()]
    brief = compile_brief(
        ont=ont,
        track=args.track,
        scenes=selected,
        url=url,
        data_summary=data_summary,
        out_dir=args.out_dir.rstrip("/"),
        run_name=run_name,
        viewports=args.viewports,
        ont_path=str(ont_path),
        phase=args.phase,
        surface_mode=args.mode,
        page_role=args.page_role,
        facets=fcs,
        dimensions=dims,
        focus=focus,
        prd_path=args.prd,
        role=args.role,
        goal_text=goal_text,
        reviews_dir=args.reviews_dir,
    )
    if args.write:
        Path(args.write).write_text(brief, encoding="utf-8")
        print(f"Compiled brief saved to: {args.write} (scenes={[s['id'] for s in selected]})")
    else:
        print(brief)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
