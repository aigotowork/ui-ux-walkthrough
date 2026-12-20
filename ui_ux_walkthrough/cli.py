"""CLI entry point for the packaged `ux-walkthrough` command."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path


def _locate_ux_script() -> Path:
    repo_root = Path(__file__).resolve().parent.parent
    candidate = repo_root / "scripts" / "ux.py"
    if candidate.exists():
        return candidate
    raise FileNotFoundError(f"Cannot locate scripts/ux.py under {repo_root}")


def main(argv: list[str] | None = None) -> int:
    ux_path = _locate_ux_script()
    spec = importlib.util.spec_from_file_location("ui_ux_walkthrough_ux", ux_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Failed to load CLI entry point: {ux_path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.main(sys.argv[1:] if argv is None else argv)


if __name__ == "__main__":
    raise SystemExit(main())
