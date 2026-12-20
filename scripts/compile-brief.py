#!/usr/bin/env python3
"""Just-in-Time Clean-Room Delegation Brief Compiler for ui-ux-walkthrough v4.2.

Eliminates instruction bloat by:
  1. Reading .pm/ux-scene-graph.yaml + references/pattern-invariants-catalog.md
  2. Selecting only the target scenes (or auto-picking top N unvisited/stale scenes)
  3. Extracting matched pattern invariants after exploration
  4. Emitting a Phase-Gated Clean-Room prompt that protects Stage 1 pure user intuition
     and replaces soft reminders with hard script validation gates.
"""

from __future__ import annotations

import argparse
import shlex
import sys
from datetime import date
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
SKILL_ROOT = SCRIPT_DIR.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from _yaml_util import load_doc, parse_pattern_catalog  # noqa: E402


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
) -> str:
    catalog = parse_pattern_catalog()
    matched_patterns: list[str] = []
    for s in scenes:
        for p in s.get("patterns") or []:
            if p not in matched_patterns:
                matched_patterns.append(p)

    frames_yaml = f"{out_dir}/{run_name}-frames.yaml"
    report_md = f"{out_dir}/{run_name}-report.md"
    screens_dir = f"{out_dir}/{run_name}-screens"

    scene_lines: list[str] = []
    for s in scenes:
        scene_lines.append(f"- `{s['id']}`（{s.get('name', s['id'])}）")

    track_label = "Tier 2 Spine Track（主流程探索 + 测绘）" if track == "spine" else "Tier 1 Leaf/Edge Track（细分深潜）"
    extra_step = (
        "完成主要目标链路的自然流转，并至少对 1 组高频消费动作执行 ×5~×10 连续重复体验。"
        if track == "spine"
        else "展开目标区域内的每一个折叠面板、次级 Tab、表单校验与边界态并逐帧截屏。"
    )

    followup = shlex.join(["python3", str(SCRIPT_DIR / "ux.py"), "brief", "--phase", "diagnose",
                           "--ontology", ont_path, "--scenes", ",".join(s["id"] for s in scenes),
                           "--track", track, "--out-dir", out_dir, "--run-name", run_name])
    if phase == "explore":
        # Supply declared shortcuts to the probe without including their labels in the brief.
        letters = sorted({ord(key.upper()) for s in ont.get('scenes', []) for c in s.get('components', [])
                          for a in c.get('affordances', []) if isinstance(key := a.get('shortcut'), str)
                          and key.isascii() and len(key) == 1 and key.isalpha()})
        return f"""请对目标 Web 应用执行一次 **{track_label}** Clean-Room 用户视角 UI/UX 走查。

## 1. 隔离与操作护栏
- **Clean-Room 隔离**：仅通过浏览器访问与操作界面，**禁止查看任何项目源码、接口实现或历史评审文档**。
- **浏览器**：使用浏览器自动化工具（Playwright / Browser MCP）测试视口 `{viewports}`。按需注入 `{SCRIPT_DIR}/dom-invariants.js` 与 `{SCRIPT_DIR}/telemetry-snippet.js`。每个关键状态保存截图与对应的 `window.__uxDomProbe.scan()` 输出，诊断阶段再解读。
- 注入遥测后执行 `for (const code of {letters}) window.__uxTelemetry.shortcuts.add(String.fromCharCode(code)); window.__uxTelemetry.startTask('walkthrough')`；结束时保存 `window.__uxTelemetry.endTask()`。`scrollBursts` 是滚动事件簇，含自动滚动，不能直接换算用户手势次数。
- **写操作与数据保护**：不永久删除既有真实数据；如需新建临时分组/精选集，统一加 `[UX-TEST]` 前缀并在结束前清理还原；若出现浏览器原生 `confirm`/`alert` 或英文校验气泡，记录为 `native_ui_leak`。

## 2. 目标入口与聚焦范围
- **URL**：`{url}`
- **数据体量**：{data_summary}
- **聚焦场景节点（不预设点击步骤，按用户第一直觉探索）**：
{chr(10).join(scene_lines)}

## 3. 分阶段按需执行（Phase-Gated，保护第一人称直觉）

### Phase 1 · 纯净体验态（先体验，暂不背诊断清单）
1. 从真实任务构建多阶段情境：写明触发事件、阶段目标、并行诉求、冲突取舍、隐性约束与完成信号。保留用户改变主意的空间，不写点击脚本。再探索：{extra_step}
2. 每次用 `read` 审视关键截图，按 `{SKILL_ROOT}/references/state-frame-spec.md` 直接写入 **`{frames_yaml}`**（作为唯一过程事实源）：
   - 首进场景/切大视口 → `keyframe`；
   - 同场景局部变化（折叠/筛选/报错/hover）→ `delta`（指定 `base_frame_id` 与 `focus_scope`，**绝不重复抄基线**）；
   - 顺畅中间跳转 → 1 行 `waypoint`。
3. 截图目录：`{screens_dir}/`。完成探索并记录原始感受后，才运行下列命令获取诊断清单：
```bash
{followup}
```
"""

    frames_arg, graph_arg = shlex.quote(frames_yaml), shlex.quote(ont_path)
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
    return f"""本轮证据：`{frames_yaml}`。保持 Clean-Room 隔离。
### Phase 2 · 诊断与归因态（体验结束后再对照不变量）
按触发动作而非目标页，对照下列场景及父场景槽位补齐 `via_ux_id`。不能确定的保留 `unregistered.<name>`，它是待映射线索，不等于本体缺失。不要改动原始截图与感受。
{chr(10).join(slots) or '本次范围暂无已登记触发槽。'}

对所有 `friction_delta != smooth` 的非顺畅帧，必须补齐三级归因 `friction_target`（`scope: control` 填 `ux_id`，`scope: component` 填 `component_id`，`scope: scene` 可选 `related_components` 标出跨组件冲突）。本范围已登记组件：
{chr(10).join(comp_lines) or '本次范围无子组件（请使用 scope: scene）。'}

逐帧对照截图、实际操作与探针 `suggestedAssertions`，仅登记适用规则，键名 `<pattern_id>.<rule_no>__<slug>`，true 表示满足，false 表示违背。
本批聚焦场景仅命中以下 **{len(matched_patterns)} 个模式不变量**（无需通读其余无关模式）：
{render_pattern_slice(matched_patterns, catalog)}
- 如需完整四层根因与 L1~L4 判定，再按需查阅 `{SKILL_ROOT}/references/diagnostic-lenses.md`。

### Phase 3 · 硬门禁校验、自动派生与反向重审
1. **硬门禁**：运行帧链校验，确保 `Errors == 0`：
   ```bash
   python3 {SCRIPT_DIR}/ux.py validate {frames_arg} --ontology {graph_arg}
   ```
2. **自动派生报告骨架**（首次生成，若已有手写诊断则仅更新派生段；`preview_images` 仅列待补的场景基准图）：
   ```bash
   python3 {SCRIPT_DIR}/ux.py summarize {frames_arg} --ontology {graph_arg} > {shlex.quote(report_md + '.derived')}
   ```
3. 基于派生骨架补齐 **Findings（根因层级 + 目标态）**、**NoiseCut**、**SystemicPatterns** 与 **Stage 4 反向合理性重审（过滤个人偏好与破坏其他场景的伪需求）**，写入 `{report_md}`，核对后删除临时 `.derived`。

## 4. 产出与回传
- 截图目录：`{screens_dir}/`
- 过程源数据（I/P/T 帧链）：`{frames_yaml}`
- 最终报告：`{report_md}`
- 回复精炼摘要：报告/帧链路径、校验通过情况、Top P0/P1 缺陷（含 `ux_id` 与根因层级）、以及反向重审剔除/降级项。
"""


def main() -> int:
    parser = argparse.ArgumentParser(description="Compile a focused JIT Clean-Room delegation brief.")
    parser.add_argument("--ontology", required=True, help="Path to .pm/ux-scene-graph.yaml")
    parser.add_argument("--track", choices=("spine", "leaf"), default="leaf")
    parser.add_argument("--phase", choices=("explore", "diagnose"), default="explore")
    parser.add_argument("--scenes", default="", help="Comma-separated scene_ids")
    parser.add_argument("--auto-next", type=int, default=0, help="Auto-pick top N stale/unvisited scenes")
    parser.add_argument("--url", default="", help="Override app_url from ontology")
    parser.add_argument("--data-summary", default="", help="Override data_snapshot from ontology")
    parser.add_argument("--out-dir", default=".pm/experiments")
    parser.add_argument("--run-name", default="")
    parser.add_argument("--viewports", default="1440x900, 390x844")
    parser.add_argument("--write", default="", help="Optional file path to save the compiled prompt")
    args = parser.parse_args()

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
    )
    if args.write:
        Path(args.write).write_text(brief, encoding="utf-8")
        print(f"Compiled brief saved to: {args.write} (scenes={[s['id'] for s in selected]})")
    else:
        print(brief)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
