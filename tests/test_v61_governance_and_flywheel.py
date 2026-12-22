"""Regression tests for v6.1 Prompt Hygiene Guard, Flywheel Auto-Demotion, and Conflict Challenge."""

from __future__ import annotations

import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = REPO_ROOT / "scripts"
for _p in (str(REPO_ROOT), str(SCRIPTS_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from ui_ux_walkthrough.domain import PLATFORM_VERSION, lint_delegation_prompt  # noqa: E402


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS_DIR / filename)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class TestV61GovernanceAndFlywheel(unittest.TestCase):
    def test_prompt_guard_detects_all_leak_classes_and_allows_clean_brief(self) -> None:
        self.assertTrue(PLATFORM_VERSION.startswith("6."))
        leaky = "\n".join([
            "请审查 viewer/view-reviews.js 里刚重构的右侧抽屉组件。",
            "检查 .decision-split 样式和 POST /api/review/decision 逻辑。",
            "第 1 步：点击顶部 Tab 2，第 2 步：输入备注并确认确实很好用。",
        ])
        rep = lint_delegation_prompt(leaky)
        self.assertFalse(rep.clean)
        rules = {v.rule for v in rep.violations}
        self.assertIn("source_path_leak", rules)
        self.assertIn("code_symbol_leak", rules)
        self.assertIn("solution_prescriptiveness", rules)
        self.assertIn("step_by_step_script", rules)
        self.assertIn("leading_verdict_bias", rules)

        clean_prompt = "\n".join([
            "请以首次访问官网的陌生开发者视角体验 http://192.168.10.10:8790/。",
            "核心诉求：3 秒内看懂产品价值，找到可运行的快速上手命令。",
            "完成后按 references/reviewer-guide.md 写入 .pm/experiments/r1-review.yaml 并运行 scripts/ux.py submit。",
        ])
        clean_rep = lint_delegation_prompt(clean_prompt)
        self.assertTrue(clean_rep.clean, clean_rep.to_dict())
        self.assertEqual(clean_rep.score, 100)

    def test_prompt_guard_cli_and_compile_brief_goal_block(self) -> None:
        guard_cli = _load("prompt_guard_cli", "prompt_guard_cli.py")
        ux_cli = _load("ux", "ux.py")
        with tempfile.TemporaryDirectory() as td:
            tmp = Path(td)
            bad_goal = tmp / "bad-goal.md"
            bad_goal.write_text("我刚修复了 src/App.tsx 的弹窗布局，请验证修得对不对。", encoding="utf-8")
            rc_bad = guard_cli.main([str(bad_goal), "--strict"])
            self.assertEqual(rc_bad, 1)

            good_goal = tmp / "good-goal.md"
            good_goal.write_text("首次访问者需在 3 秒内理解产品解决什么痛点并判断可信度。", encoding="utf-8")
            rc_good = guard_cli.main([str(good_goal), "--strict"])
            self.assertEqual(rc_good, 0)

            # ux.py brief --goal-file blocks leaky goal
            rc_brief_bad = ux_cli.main([
                "brief", "--ontology", str(REPO_ROOT / "site/.pm/ux-scene-graph.yaml"),
                "--track", "spine", "--goal-file", str(bad_goal),
            ])
            self.assertEqual(rc_brief_bad, 1)

            out_brief = tmp / "compiled.md"
            rc_brief_good = ux_cli.main([
                "brief", "--ontology", str(REPO_ROOT / "site/.pm/ux-scene-graph.yaml"),
                "--track", "spine", "--goal-file", str(good_goal), "--write", str(out_brief),
            ])
            self.assertEqual(rc_brief_good, 0)
            body = out_brief.read_text(encoding="utf-8")
            self.assertIn("references/reviewer-guide.md", body)
            self.assertIn("补充用户情境与目标张力", body)

    def test_flywheel_auto_demotes_noisy_tactics_in_resolve(self) -> None:
        kr = _load("knowledge_registry", "knowledge_registry.py")
        reg = kr.load_registry()
        fake_metrics = {
            "tactics": [
                {"tactic_id": "hero_3s_value_hook", "health": "noisy", "acceptance_rate": 20.0, "false_positive_rate": 80.0},
                {"tactic_id": "conversion_cta_friction", "health": "healthy", "acceptance_rate": 90.0, "false_positive_rate": 10.0},
            ]
        }
        res = reg.resolve("persuade", focus=["conversion"], tactic_metrics=fake_metrics)
        self.assertIn("hero_3s_value_hook", res["demoted_tactics"])
        tactic_ids = [t["id"] for t in res["tactics"]]
        self.assertEqual(tactic_ids[-1], "hero_3s_value_hook")
        last = res["tactics"][-1]
        self.assertEqual(last["calibration_status"], "noisy")
        self.assertIn("80.0%", last["calibration_note"])

    def test_review_challenge_cli_emits_neutral_brief(self) -> None:
        rev = _load("review_hub", "review_hub.py")
        with tempfile.TemporaryDirectory() as td:
            out_md = Path(td) / "challenge.md"
            rc = rev.main([
                "challenge", "--dir", str(REPO_ROOT / "site/.pm/experiments"),
                "--out", str(out_md),
            ])
            self.assertEqual(rc, 0)
            text = out_md.read_text(encoding="utf-8")
            self.assertIn("Clean-Room 二轮分歧质证任务", text)
            self.assertIn("scene:home", text)
            # The generated challenge brief itself must pass prompt hygiene guard
            self.assertTrue(lint_delegation_prompt(text).clean)


if __name__ == "__main__":
    unittest.main()
