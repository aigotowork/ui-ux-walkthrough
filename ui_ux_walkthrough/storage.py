"""Cross-platform locked storage & Read-Only Seed / Mutable State separation.

Separates immutable packaged seed data (`ui_ux_walkthrough/data/`) from
mutable runtime state (calibrations, proposals, metabolism, slice usage,
custom slices) so non-editable wheel installs and concurrent multi-project
invocations never mutate `site-packages`.
"""

from __future__ import annotations

import json
import os
import re
import tempfile
from contextlib import contextmanager
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from filelock import FileLock

PACKAGE_ROOT = Path(__file__).resolve().parent
BUILTIN_DATA_DIR = PACKAGE_ROOT / "data"
STATE_ENV_VAR = "UX_WALKTHROUGH_STATE_DIR"


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def today_iso() -> str:
    return date.today().isoformat()


def slugify(raw: str, fallback: str = "item", max_len: int = 64) -> str:
    text = re.sub(r"[^a-z0-9]+", "-", str(raw or "").lower()).strip("-")
    return (text[:max_len].strip("-") or fallback)


def resolve_state_dir(explicit: Path | str | None = None, project_dir: Path | None = None) -> Path:
    """Resolve mutable state directory without ever writing into site-packages."""
    if explicit is not None:
        return Path(explicit).expanduser().resolve()
    env_val = os.environ.get(STATE_ENV_VAR, "").strip()
    if env_val:
        return Path(env_val).expanduser().resolve()
    if project_dir is not None:
        return (Path(project_dir).resolve() / ".pm" / "walkthrough-state").resolve()
    xdg = os.environ.get("XDG_DATA_HOME", "").strip()
    base = Path(xdg).expanduser() if xdg else (Path.home() / ".local" / "share")
    return (base / "ui-ux-walkthrough").resolve()


def locate_repo_asset(rel: str) -> Path:
    """Locate bundled repository assets (scripts, knowledge, viewer, dissector) in both repo and wheel."""
    # 1. Bundled inside package (wheel install)
    pkg_candidate = PACKAGE_ROOT / rel
    if pkg_candidate.exists():
        return pkg_candidate
    # 2. Adjacent to package (editable / source checkout)
    repo_candidate = PACKAGE_ROOT.parent / rel
    if repo_candidate.exists():
        return repo_candidate
    raise FileNotFoundError(f"Cannot locate bundled asset '{rel}' under {PACKAGE_ROOT} or {PACKAGE_ROOT.parent}")


class AtomicFileStore:
    """Cross-platform locked, atomic JSON/JSONL file store backed by filelock."""

    def __init__(self, state_dir: Path | str | None = None, lock_name: str = ".store.lock") -> None:
        self.state_dir = resolve_state_dir(state_dir)
        self.lock_path = self.state_dir / lock_name

    @contextmanager
    def lock(self, timeout: float = 30.0) -> Iterator[None]:
        self.state_dir.mkdir(parents=True, exist_ok=True)
        with FileLock(str(self.lock_path), timeout=timeout):
            yield

    def path(self, *parts: str) -> Path:
        return self.state_dir.joinpath(*parts)

    @staticmethod
    def write_text(path: Path, text: str) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=str(path.parent))
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                fh.write(text)
                fh.flush()
                os.fsync(fh.fileno())
            os.replace(tmp_name, path)
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise

    @classmethod
    def write_json(cls, path: Path, payload: Any) -> None:
        cls.write_text(path, json.dumps(payload, ensure_ascii=False, indent=2) + "\n")

    @staticmethod
    def read_json(path: Path, default: Any = None) -> Any:
        if not path.exists():
            return default
        return json.loads(path.read_text(encoding="utf-8"))

    @staticmethod
    def read_jsonl(path: Path) -> list[dict[str, Any]]:
        if not path.exists():
            return []
        items: list[dict[str, Any]] = []
        for lineno, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            line = raw.strip()
            if not line:
                continue
            try:
                items.append(json.loads(line))
            except json.JSONDecodeError as exc:
                raise ValueError(f"{path.name}:{lineno}: invalid JSON: {exc}") from exc
        return items

    @classmethod
    def write_jsonl(cls, path: Path, items: list[dict[str, Any]]) -> None:
        text = "".join(json.dumps(item, ensure_ascii=False) + "\n" for item in items)
        cls.write_text(path, text)
