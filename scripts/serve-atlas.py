#!/usr/bin/env python3
"""Data-driven Interactive UX Atlas server for ui-ux-walkthrough v4.0.

Serves a live visual explorer over:
  - .pm/ux-scene-graph.yaml (Interaction Ontology)
  - .pm/experiments/*-frames.yaml (I/P/T StateFrame JourneyTraces)
  - references/pattern-invariants-catalog.md (P01..P14 Invariants)
  - Referenced screenshots (PNG/JPG/WebP)

Zero third-party dependencies. Listens on 0.0.0.0 for LAN access.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import mimetypes
import sys
import threading
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable
from urllib.parse import parse_qs, urlparse

SCRIPT_DIR = Path(__file__).resolve().parent
SKILL_ROOT = SCRIPT_DIR.parent
VIEWER_DIR = SKILL_ROOT / "viewer"
CATALOG_PATH = SKILL_ROOT / "references" / "pattern-invariants-catalog.md"
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from _yaml_util import parse_pattern_catalog  # noqa: E402


def _load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load module {path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


ont_mod = _load_module("validate_ontology", SKILL_ROOT / "scripts" / "validate-ontology.py")
frm_mod = _load_module("validate_frames", SKILL_ROOT / "scripts" / "validate-frames.py")


def _stat_sig(path: Path) -> tuple[bool, int, int]:
    try:
        st = path.stat()
        return (True, st.st_mtime_ns, st.st_size)
    except OSError:
        return (False, 0, 0)


class AtlasCache:
    """Thread-safe in-memory cache keyed by (project_dir, ontology_path, frames_dir) and file mtime_ns."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._entries: dict[tuple[str, str, str], tuple[Any, dict[str, Any]]] = {}
        self.hits = 0
        self.misses = 0

    @staticmethod
    def compute_signature(
        ontology_path: Path,
        frames_dir: Path,
        catalog_path: Path = CATALOG_PATH,
    ) -> tuple[Any, ...]:
        frame_sigs: list[tuple[str, int, int]] = []
        if frames_dir.is_dir():
            for fp in sorted(frames_dir.glob("*-frames.yaml")):
                try:
                    st = fp.stat()
                    frame_sigs.append((fp.name, st.st_mtime_ns, st.st_size))
                except OSError:
                    continue
        return (
            _stat_sig(ontology_path),
            _stat_sig(catalog_path),
            tuple(frame_sigs),
        )

    def get_or_build(
        self,
        project_dir: Path,
        ontology_path: Path,
        frames_dir: Path,
        builder: Callable[[Path, Path, Path], dict[str, Any]],
    ) -> dict[str, Any]:
        key = (
            str(project_dir.resolve()),
            str(ontology_path.resolve()),
            str(frames_dir.resolve()),
        )
        with self._lock:
            sig = self.compute_signature(ontology_path, frames_dir)
            cached = self._entries.get(key)
            if cached is not None and cached[0] == sig:
                self.hits += 1
                return cached[1]
            payload = builder(project_dir, ontology_path, frames_dir)
            self._entries[key] = (sig, payload)
            self.misses += 1
        return payload

    def invalidate(self) -> None:
        with self._lock:
            self._entries.clear()


_ATLAS_CACHE = AtlasCache()


def _compute_atlas_payload(project_dir: Path, ontology_path: Path, frames_dir: Path) -> dict[str, Any]:
    ontology: dict[str, Any] = {}
    ont_val: dict[str, Any] = {
        "errors": [],
        "warnings": [],
        "warnings_detail": [],
        "coverage": {},
        "next_leaf_targets": [],
    }
    if ontology_path.is_file():
        ontology = ont_mod.load_doc(ontology_path)
        ont_val = ont_mod.validate(ontology)

    traces: list[dict[str, Any]] = []
    if frames_dir.is_dir():
        for fp in sorted(frames_dir.glob("*-frames.yaml")):
            try:
                doc = frm_mod.load_doc(fp)
                val = frm_mod.validate_trace(doc, ontology or None)
                resolved: dict[str, Any] = {}
                if not val["errors"]:
                    for f in doc["frames"]:
                        fid = f["frame_id"]
                        resolved[fid] = frm_mod.resolve_frame(doc, fid, ontology or None)
                traces.append({
                    "file": str(fp.relative_to(project_dir)) if fp.is_relative_to(project_dir) else str(fp),
                    "run_id": doc.get("run_id") or fp.stem,
                    "doc": doc,
                    "validation": val,
                    "resolved": resolved,
                })
            except Exception as exc:
                traces.append({
                    "file": str(fp),
                    "run_id": fp.stem,
                    "error": str(exc),
                    "doc": {"frames": []},
                    "validation": {"errors": [str(exc)], "warnings": [], "summary": {}, "drift": []},
                    "resolved": {},
                })

    # Index referenced image paths so /api/image only serves explicitly allowed files
    allowed_images: set[Path] = set()
    for flow in ontology.get('guide_flows') or []:
        for example in flow.get('examples') or []:
            for path in example.get('images') or []:
                if isinstance(path, str):
                    allowed_images.add((project_dir / path).resolve())
    for s in ontology.get("scenes") or []:
        pi = s.get("preview_image")
        if pi:
            p = Path(pi) if Path(pi).is_absolute() else (project_dir / pi)
            allowed_images.add(p.resolve())
    for tr in traces:
        for f in (tr.get("doc") or {}).get("frames") or []:
            ip = f.get("image_path") if isinstance(f, dict) else None
            if isinstance(ip, str) and ip:
                p = Path(ip) if Path(ip).is_absolute() else (project_dir / ip)
                allowed_images.add(p.resolve())

    return {
        "project_dir": str(project_dir),
        "ontology_path": str(ontology_path),
        "ontology": ontology,
        "ontology_validation": ont_val,
        "patterns": parse_pattern_catalog(CATALOG_PATH),
        "traces": traces,
        "_allowed_images": allowed_images,
    }


def build_atlas_payload(project_dir: Path, ontology_path: Path, frames_dir: Path) -> dict[str, Any]:
    return _ATLAS_CACHE.get_or_build(project_dir, ontology_path, frames_dir, _compute_atlas_payload)


def make_handler(project_dir: Path, ontology_path: Path, frames_dir: Path):
    class AtlasHandler(BaseHTTPRequestHandler):
        def log_message(self, fmt: str, *args: Any) -> None:
            pass

        def _send_json(self, obj: Any, status: int = 200) -> None:
            body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _send_file(self, path: Path) -> None:
            if not path.is_file():
                self.send_error(HTTPStatus.NOT_FOUND, f"Not found: {path.name}")
                return
            ctype, _ = mimetypes.guess_type(str(path))
            data = path.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", ctype or "application/octet-stream")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            path = parsed.path
            qs = parse_qs(parsed.query)

            if path == "/api/health":
                self._send_json({"status": "ok", "project_dir": str(project_dir)})
                return

            if path == "/api/atlas":
                payload = build_atlas_payload(project_dir, ontology_path, frames_dir)
                public_payload = {k: v for k, v in payload.items() if k != "_allowed_images"}
                self._send_json(public_payload)
                return

            if path == "/api/diff":
                old_id = (qs.get("old") or [""])[0]
                new_id = (qs.get("new") or [""])[0]
                payload = build_atlas_payload(project_dir, ontology_path, frames_dir)
                by_id = {t["run_id"]: t["doc"] for t in payload["traces"] if not t["validation"]["errors"]}
                if old_id not in by_id or new_id not in by_id:
                    self._send_json({"error": "Trace run_id not found"}, status=404)
                    return
                self._send_json(frm_mod.semantic_diff(by_id[old_id], by_id[new_id]))
                return

            if path == "/api/image":
                raw_p = (qs.get("path") or [""])[0]
                if not raw_p:
                    self.send_error(HTTPStatus.BAD_REQUEST, "Missing path")
                    return
                target = (Path(raw_p) if Path(raw_p).is_absolute() else (project_dir / raw_p)).resolve()
                payload = build_atlas_payload(project_dir, ontology_path, frames_dir)
                allowed = payload["_allowed_images"]
                if target not in allowed or target.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"}:
                    self.send_error(HTTPStatus.FORBIDDEN, "Image path not allowed")
                    return
                self._send_file(target)
                return

            if path == "/favicon.ico" or path == "/logo-mark.svg":
                logo_file = SKILL_ROOT / "assets" / "logo-mark.svg"
                if logo_file.exists():
                    self._send_file(logo_file)
                    return
                svg = (
                    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
                    b'<rect width="32" height="32" rx="8" fill="#0f172a"/>'
                    b'<circle cx="16" cy="16" r="7" fill="#38bdf8"/>'
                    b'</svg>'
                )
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "image/svg+xml")
                self.send_header("Cache-Control", "public, max-age=86400")
                self.send_header("Content-Length", str(len(svg)))
                self.end_headers()
                self.wfile.write(svg)
                return

            if path in ("/", "/index.html"):
                self._send_file(VIEWER_DIR / "index.html")
                return
            if path.startswith("/static/"):
                rel = path[len("/static/"):]
                target = (VIEWER_DIR / rel).resolve()
                if not target.is_relative_to(VIEWER_DIR.resolve()):
                    self.send_error(HTTPStatus.FORBIDDEN)
                    return
                self._send_file(target)
                return

            self.send_error(HTTPStatus.NOT_FOUND)

    return AtlasHandler


def main() -> int:
    parser = argparse.ArgumentParser(description="Serve Interactive UX Atlas (ui-ux-walkthrough)")
    parser.add_argument("--project-dir", default=".", help="Project root directory")
    parser.add_argument("--ontology", default="", help="Path to ux-scene-graph.yaml")
    parser.add_argument("--frames-dir", default="", help="Directory containing *-frames.yaml")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host (use 0.0.0.0 for LAN access)")
    parser.add_argument("--port", type=int, default=8790)
    parser.add_argument("--lan-ip", default="", help="Optional LAN IP to print in startup banner")
    args = parser.parse_args()

    project_dir = Path(args.project_dir).resolve()
    ontology_path = Path(args.ontology).resolve() if args.ontology else (project_dir / ".pm" / "ux-scene-graph.yaml")
    frames_dir = Path(args.frames_dir).resolve() if args.frames_dir else (project_dir / ".pm" / "experiments")

    server = ThreadingHTTPServer((args.host, args.port), make_handler(project_dir, ontology_path, frames_dir))
    print(f"UX Atlas started")
    print(f"  Project:  {project_dir}")
    print(f"  Ontology: {ontology_path}")
    host, port = server.server_address[:2]
    if host == '0.0.0.0':
        if args.lan_ip:
            print(f"  LAN:      http://{args.lan_ip}:{port}")
        host = '127.0.0.1'
    print(f"  URL:      http://{host}:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
