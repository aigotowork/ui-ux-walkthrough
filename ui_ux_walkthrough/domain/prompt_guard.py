"""Deterministic Clean-Room Prompt Hygiene Guard — prevents orchestrator leakage."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class PromptViolation:
    rule: str
    severity: str  # P0 | P1 | P2
    message: str
    match: str
    line: int
    suggestion: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "rule": self.rule,
            "severity": self.severity,
            "message": self.message,
            "match": self.match,
            "line": self.line,
            "suggestion": self.suggestion,
        }


@dataclass(frozen=True)
class PromptHygieneReport:
    clean: bool
    score: int
    violations: list[PromptViolation] = field(default_factory=list)
    summary: dict[str, int] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema": "ux-prompt-hygiene/v6",
            "clean": self.clean,
            "score": self.score,
            "summary": self.summary,
            "violations": [v.to_dict() for v in self.violations],
        }


# Allowed operational paths that belong to the walkthrough harness itself, not target app source.
_ALLOWED_HARNESS_TOKENS = (
    ".pm/",
    "ux-scene-graph.yaml",
    "-frames.yaml",
    "-review.yaml",
    "-report.md",
    "-probe.json",
    "-visual-diff.json",
    "scripts/ux.py",
    "scripts/dom-invariants.js",
    "scripts/telemetry-snippet.js",
    "references/",
    "knowledge/",
    "prd.json",
    "prd.yaml",
    "visual-contract.json",
)

_RULES: list[tuple[str, str, re.Pattern[str], str, str]] = [
    (
        "source_path_leak",
        "P0",
        re.compile(
            r"(?<![a-zA-Z0-9_])(?:(?:src|app|pages|components|views|viewer|frontend|backend|server|client|lib|pkg|internal)/[\w./-]+|[\w.-]+\.(?:tsx|jsx|ts|vue|svelte|py|go|rs|java|kt|css|scss|less))(?![a-zA-Z0-9_])"
        ),
        "Prompt leaks target application source file path; breaks Clean-Room blind review.",
        "Remove file paths and describe only the user-visible area or URL.",
    ),
    (
        "code_symbol_leak",
        "P1",
        re.compile(
            r"(?:\b(?:useState|useEffect|useMemo|useCallback|Redux|Zustand|Pinia|Tailwind|flex-col|grid-cols-\d+|z-index|onClick|handleSubmit|querySelector|innerHTML|GET\s+/api/|POST\s+/api/|PUT\s+/api/|DELETE\s+/api/)\b|\.[a-z][a-z0-9_-]*-[a-z0-9_-]+\b)"
        ),
        "Prompt leaks implementation symbols, CSS classes, or API internals.",
        "Describe user-perceived behavior or intent instead of code/CSS/API internals.",
    ),
    (
        "solution_prescriptiveness",
        "P0",
        re.compile(
            r"(?:(?:刚刚|刚才|已经|本次|这轮|我刚|我们刚|刚|新)?(?:重构|修复|修改|改成|新增|实现|加上|优化|调整)[了的].{0,24}(?:组件|按钮|弹窗|抽屉|面板|样式|布局|逻辑|方案|功能|接口)|(?:帮我|请)?(?:验证|确认|检查).{0,16}(?:改得|修得|实现得|方案|改动|修复).{0,12}(?:对不对|好不好|是否生效|有没有问题)|verify\s+(?:my|our|the)\s+(?:fix|refactor|implementation|new\s+component)|i\s+just\s+(?:changed|fixed|refactored|implemented|added))",
            re.IGNORECASE,
        ),
        "Prompt reveals the implemented solution or asks to validate a specific fix (spoils blind discovery).",
        "State only the user persona, scenario tension, and goal; let the reviewer discover whether the UI satisfies it.",
    ),
    (
        "step_by_step_script",
        "P1",
        re.compile(
            r"(?:(?:第\s*[1-9一二三四五]\s*步|步骤\s*[1-9]|Step\s*[1-9])\s*[:：、.]?\s*(?:点击|点开|打开|输入|选择|切换|滚动|click|tap|open|type|select))",
            re.IGNORECASE,
        ),
        "Prompt prescribes click-by-click E2E steps instead of user intent.",
        "Replace step scripts with broad non-prescriptive user goals and constraints.",
    ),
    (
        "leading_verdict_bias",
        "P1",
        re.compile(
            r"(?:(?:帮我|请)?(?:确认|证明|看看).{0,12}(?:确实|是不是)(?:很丑|不好看|太乱|有问题|没问题|很好用)|confirm\s+that\s+(?:it|this)\s+(?:looks\s+good|is\s+broken|works\s+well|has\s+no\s+issues))",
            re.IGNORECASE,
        ),
        "Prompt embeds a leading conclusion that biases the reviewer's judgment.",
        "Use neutral framing: describe the target user's expectation and quality bar without pre-judging the outcome.",
    ),
]


def _is_allowed_harness_match(line_text: str, matched: str) -> bool:
    lower_m = matched.lower()
    lower_line = line_text.lower()
    if any(tok in lower_m for tok in _ALLOWED_HARNESS_TOKENS):
        return True
    if any(tok in lower_line for tok in ("ux.py ", "ux-walkthrough ", "dom-invariants.js", "telemetry-snippet.js")):
        return True
    # Ignore domain names / URLs like example.com or .io
    if lower_m.startswith("http://") or lower_m.startswith("https://"):
        return True
    return False


def lint_delegation_prompt(text: str) -> PromptHygieneReport:
    """Audit an orchestrator delegation prompt for Clean-Room leakage and bias."""
    violations: list[PromptViolation] = []
    seen: set[tuple[str, int, str]] = set()

    for idx, line in enumerate(text.splitlines(), 1):
        stripped = line.strip()
        if not stripped:
            continue
        for rule, sev, pattern, message, suggestion in _RULES:
            for m in pattern.finditer(line):
                matched = m.group(0).strip()
                if rule in ("source_path_leak", "code_symbol_leak") and _is_allowed_harness_match(line, matched):
                    continue
                key = (rule, idx, matched)
                if key in seen:
                    continue
                seen.add(key)
                violations.append(
                    PromptViolation(
                        rule=rule,
                        severity=sev,
                        message=message,
                        match=matched,
                        line=idx,
                        suggestion=suggestion,
                    )
                )

    p0 = sum(1 for v in violations if v.severity == "P0")
    p1 = sum(1 for v in violations if v.severity == "P1")
    p2 = sum(1 for v in violations if v.severity == "P2")
    score = max(0, 100 - p0 * 35 - p1 * 15 - p2 * 5)
    clean = (p0 == 0 and p1 == 0)
    return PromptHygieneReport(
        clean=clean,
        score=score,
        violations=violations,
        summary={"total": len(violations), "p0": p0, "p1": p1, "p2": p2},
    )
