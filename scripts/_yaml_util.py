#!/usr/bin/env python3
"""Shared safe YAML loader/dumper and Pattern Catalog parser for ui-ux-walkthrough."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

try:
    import yaml  # type: ignore
except ImportError:
    yaml = None

SKILL_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CATALOG_PATH = SKILL_ROOT / "references" / "pattern-invariants-catalog.md"


def load_doc(path: Path) -> dict[str, Any]:
    raw = path.read_text(encoding="utf-8")
    if path.suffix == ".json":
        data = json.loads(raw)
    elif yaml is None:
        raise ValueError("YAML requires PyYAML: python3 -m pip install 'PyYAML>=6,<7'")
    else:
        try:
            data = yaml.safe_load(raw)
        except yaml.YAMLError as exc:
            raise ValueError(f"{path}: {exc}") from exc
    if not isinstance(data, dict):
        raise ValueError(f"{path}: expected a mapping")
    return data


def dump_yaml(obj: Any) -> str:
    if yaml is None:
        return json.dumps(obj, ensure_ascii=False, indent=2)
    return yaml.safe_dump(obj, allow_unicode=True, sort_keys=False, width=140).rstrip()


def parse_pattern_catalog(path: Path | None = None) -> dict[str, dict[str, Any]]:
    target = path or DEFAULT_CATALOG_PATH
    if not target.is_file():
        return {}
    text = target.read_text(encoding="utf-8")
    patterns: dict[str, dict[str, Any]] = {}
    cur: dict[str, Any] | None = None
    for line in text.splitlines():
        m = re.match(r"^##\s+(P\d+)\s*·\s*`([^`]+)`（([^）]+)）", line.strip())
        if m:
            code, pid, title = m.group(1), m.group(2), m.group(3)
            cur = {"code": code, "id": pid, "title": title, "use_case": "", "invariants": []}
            patterns[pid] = cur
            continue
        if cur is None:
            continue
        s = line.strip()
        if s.startswith("- **适用场景**："):
            cur["use_case"] = s.split("：", 1)[1].strip()
        elif re.match(r"^\d+\.\s+", s):
            cur["invariants"].append(re.sub(r"^\d+\.\s+", "", s))
    return patterns
