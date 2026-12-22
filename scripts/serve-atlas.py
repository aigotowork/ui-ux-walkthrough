#!/usr/bin/env python3
"""Data-driven 3-Space Interactive UX Atlas Decision Workbench server for ui-ux-walkthrough v6.0.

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
from urllib.parse import parse_qs, unquote, urlparse

SCRIPT_DIR = Path(__file__).resolve().parent
SKILL_ROOT = SCRIPT_DIR.parent
VIEWER_DIR = SKILL_ROOT / "viewer"
CATALOG_PATH = SKILL_ROOT / "references" / "pattern-invariants-catalog.md"
for _p in (str(SKILL_ROOT), str(SCRIPT_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from _yaml_util import parse_pattern_catalog  # noqa: E402
from prd_check import check_prd_alignment  # noqa: E402
from ui_ux_walkthrough.domain import (  # noqa: E402
    RevisionConflictError,
    discover_product_spec,
    export_changeset_proposal,
)


def _load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load module {path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


ont_mod = _load_module("validate_ontology", SKILL_ROOT / "scripts" / "validate-ontology.py")
frm_mod = _load_module("validate_frames", SKILL_ROOT / "scripts" / "validate-frames.py")
rev_mod = _load_module("review_hub", SKILL_ROOT / "scripts" / "review_hub.py")
kn_mod = _load_module("knowledge_registry", SKILL_ROOT / "scripts" / "knowledge_registry.py")


def _stat_sig(path: Path) -> tuple[bool, int, int]:
    try:
        st = path.stat()
        return (True, st.st_mtime_ns, st.st_size)
    except OSError:
        return (False, 0, 0)


def _artifact_scan_dirs(project_dir: Path, frames_dir: Path) -> list[Path]:
    """Return deduplicated directories to scan for *-probe.json and *-visual-diff.json."""
    dirs: list[Path] = []
    seen: set[Path] = set()
    for cand in (frames_dir, project_dir / ".pm"):
        if cand.is_dir():
            resolved = cand.resolve()
            if resolved not in seen:
                seen.add(resolved)
                dirs.append(cand)
    return dirs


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
        project_dir: Path | None = None,
    ) -> tuple[Any, ...]:
        frame_sigs: list[tuple[str, int, int]] = []
        seen_files: set[Path] = set()
        if frames_dir.is_dir():
            for fp in sorted(frames_dir.glob("*-frames.yaml")):
                try:
                    st = fp.stat()
                    seen_files.add(fp.resolve())
                    frame_sigs.append((str(fp.resolve()), st.st_mtime_ns, st.st_size))
                except OSError:
                    continue
        scan_dirs = _artifact_scan_dirs(project_dir, frames_dir) if project_dir is not None else ([frames_dir] if frames_dir.is_dir() else [])
        for d in scan_dirs:
            for pattern in ("*-probe.json", "*-visual-diff.json", "*-review.yaml", "prd.json", "prd.yaml"):
                for fp in sorted(d.glob(pattern)):
                    rfp = fp.resolve()
                    if rfp in seen_files:
                        continue
                    seen_files.add(rfp)
                    try:
                        st = fp.stat()
                        frame_sigs.append((str(rfp), st.st_mtime_ns, st.st_size))
                    except OSError:
                        continue
        knowledge_sigs: list[tuple[str, int, int]] = []
        kdir = SKILL_ROOT / "knowledge"
        if kdir.is_dir():
            for kp in sorted(kdir.glob("*.yaml")):
                try:
                    st = kp.stat()
                    knowledge_sigs.append((str(kp.resolve()), st.st_mtime_ns, st.st_size))
                except OSError:
                    continue
        return (
            _stat_sig(ontology_path),
            _stat_sig(catalog_path),
            tuple(knowledge_sigs),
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
            sig = self.compute_signature(ontology_path, frames_dir, project_dir=project_dir)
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

    probes: list[dict[str, Any]] = []
    visual_diffs: list[dict[str, Any]] = []
    review_entries: list[dict[str, Any]] = []
    seen_probe_paths: set[Path] = set()
    seen_vdiff_paths: set[Path] = set()
    seen_review_paths: set[Path] = set()
    for scan_dir in _artifact_scan_dirs(project_dir, frames_dir):
        for pp in sorted(scan_dir.glob("*-probe.json")):
            rpp = pp.resolve()
            if rpp in seen_probe_paths:
                continue
            seen_probe_paths.add(rpp)
            rel_file = str(pp.relative_to(project_dir)) if pp.is_relative_to(project_dir) else str(pp)
            run_id = pp.name[:-len("-probe.json")]
            try:
                data = json.loads(pp.read_text(encoding="utf-8"))
                probes.append({"file": rel_file, "run_id": run_id, "report": data})
            except Exception as exc:
                probes.append({"file": rel_file, "run_id": run_id, "error": str(exc), "report": {}})

        for vp in sorted(scan_dir.glob("*-visual-diff.json")):
            rvp = vp.resolve()
            if rvp in seen_vdiff_paths:
                continue
            seen_vdiff_paths.add(rvp)
            rel_file = str(vp.relative_to(project_dir)) if vp.is_relative_to(project_dir) else str(vp)
            run_id = vp.name[:-len("-visual-diff.json")]
            try:
                data = json.loads(vp.read_text(encoding="utf-8"))
                visual_diffs.append({
                    "file": rel_file,
                    "run_id": str(data.get("run_id") or run_id) if isinstance(data, dict) else run_id,
                    "report": data,
                })
            except Exception as exc:
                visual_diffs.append({"file": rel_file, "run_id": run_id, "error": str(exc), "report": {}})

        for rp in sorted(scan_dir.glob("*-review.yaml")):
            rrp = rp.resolve()
            if rrp in seen_review_paths:
                continue
            seen_review_paths.add(rrp)
            rel_file = str(rp.relative_to(project_dir)) if rp.is_relative_to(project_dir) else str(rp)
            try:
                rdoc = ont_mod.load_doc(rp)
                review_entries.append({"file": rel_file, "doc": rdoc})
            except Exception:
                continue

    _prd_path, prd_doc = discover_product_spec(project_dir, ontology if isinstance(ontology, dict) else None)
    reviews_aggregate = rev_mod.aggregate_reviews(review_entries, ontology=ontology or None, prd=prd_doc)
    prd_check_report = check_prd_alignment(ontology, prd_doc, review_entries) if (ontology and prd_doc) else None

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
    for vd in visual_diffs:
        rep = vd.get("report") if isinstance(vd.get("report"), dict) else {}
        for item in rep.get("results") or []:
            if not isinstance(item, dict):
                continue
            for key in ("baseline_image", "observed_image"):
                ip = item.get(key)
                if isinstance(ip, str) and ip:
                    p = Path(ip) if Path(ip).is_absolute() else (project_dir / ip)
                    allowed_images.add(p.resolve())
    for f in reviews_aggregate.get("findings") or []:
        ev = f.get("evidence") if isinstance(f, dict) else {}
        for ip in (ev or {}).get("screenshots") or []:
            if isinstance(ip, str) and ip:
                p = Path(ip) if Path(ip).is_absolute() else (project_dir / ip)
                allowed_images.add(p.resolve())

    return {
        "project_dir": str(project_dir),
        "ontology_path": str(ontology_path),
        "ontology": ontology,
        "ontology_validation": ont_val,
        "patterns": parse_pattern_catalog(CATALOG_PATH),
        "knowledge": kn_mod.KnowledgeRegistry().to_payload(),
        "prd": prd_doc,
        "prd_check": prd_check_report,
        "reviews_aggregate": reviews_aggregate,
        "traces": traces,
        "probes": probes,
        "visual_diffs": visual_diffs,
        "_allowed_images": allowed_images,
    }


def build_atlas_payload(project_dir: Path, ontology_path: Path, frames_dir: Path) -> dict[str, Any]:
    return _ATLAS_CACHE.get_or_build(project_dir, ontology_path, frames_dir, _compute_atlas_payload)


ALLOWED_FILE_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".svg", ".json", ".yaml", ".yml", ".md"}


def _build_project_entry(
    pid: str,
    project_dir: Path,
    ontology_path: Path | None = None,
    frames_dir: Path | None = None,
) -> dict[str, Any]:
    pdir = project_dir.resolve()
    ont = ontology_path.resolve() if ontology_path is not None else (pdir / ".pm" / "ux-scene-graph.yaml")
    fdir = frames_dir.resolve() if frames_dir is not None else (pdir / ".pm" / "experiments")
    name = pid
    if ont.is_file():
        try:
            doc = ont_mod.load_doc(ont)
            if isinstance(doc, dict) and doc.get("app_name"):
                name = str(doc["app_name"])
        except Exception:
            pass
    return {
        "id": pid,
        "name": name,
        "dir": pdir,
        "ontology_path": ont,
        "frames_dir": fdir,
    }


def parse_project_specs(specs: list[str]) -> list[dict[str, Any]]:
    entries: list[dict[str, Any]] = []
    seen: set[str] = set()
    for raw in specs:
        if "=" not in raw:
            raise ValueError(f"Invalid --project spec {raw!r}; expected <id>=<dir>")
        pid, pdir = raw.split("=", 1)
        pid = pid.strip()
        pdir_str = pdir.strip()
        if not pid or not pdir_str:
            raise ValueError(f"Invalid --project spec {raw!r}; expected <id>=<dir>")
        if pid in seen:
            raise ValueError(f"Duplicate project id: {pid}")
        seen.add(pid)
        entries.append(_build_project_entry(pid, Path(pdir_str)))
    return entries


def make_handler(
    project_dir: Path | None = None,
    ontology_path: Path | None = None,
    frames_dir: Path | None = None,
    *,
    projects: list[dict[str, Any]] | None = None,
):
    if projects:
        project_list = [
            p if isinstance(p.get("dir"), Path) else _build_project_entry(
                str(p["id"]),
                Path(p["dir"]),
                Path(p["ontology_path"]) if p.get("ontology_path") else None,
                Path(p["frames_dir"]) if p.get("frames_dir") else None,
            )
            for p in projects
        ]
    else:
        pdir = (project_dir or Path(".")).resolve()
        project_list = [_build_project_entry("default", pdir, ontology_path, frames_dir)]

    project_map = {p["id"]: p for p in project_list}
    active_default = project_list[0]["id"]

    class AtlasHandler(BaseHTTPRequestHandler):
        def log_message(self, fmt: str, *args: Any) -> None:
            pass

        def _resolve_project(self, qs: dict[str, list[str]]) -> tuple[dict[str, Any] | None, str | None]:
            pid = (qs.get("project") or [""])[0].strip()
            if not pid:
                return project_map[active_default], None
            proj = project_map.get(pid)
            if proj is None:
                return None, pid
            return proj, None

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
                default_proj = project_map[active_default]
                self._send_json({
                    "status": "ok",
                    "project_dir": str(default_proj["dir"]),
                    "active_default": active_default,
                    "project_count": len(project_list),
                })
                return

            if path == "/api/projects":
                self._send_json({
                    "projects": [
                        {"id": p["id"], "name": p["name"], "dir": str(p["dir"])}
                        for p in project_list
                    ],
                    "active_default": active_default,
                })
                return

            if path == "/api/atlas":
                proj, bad_id = self._resolve_project(qs)
                if proj is None:
                    self._send_json({"error": f"Unknown project: {bad_id}"}, status=404)
                    return
                payload = build_atlas_payload(proj["dir"], proj["ontology_path"], proj["frames_dir"])
                public_payload = {k: v for k, v in payload.items() if k != "_allowed_images"}
                public_payload["project_id"] = proj["id"]
                self._send_json(public_payload)
                return

            if path == "/api/changeset":
                proj, bad_id = self._resolve_project(qs)
                if proj is None:
                    self._send_json({"error": f"Unknown project: {bad_id}"}, status=404)
                    return
                payload = build_atlas_payload(proj["dir"], proj["ontology_path"], proj["frames_dir"])
                prd_d = payload.get("prd") if isinstance(payload.get("prd"), dict) else {}
                pid = str(prd_d.get("project_id") or prd_d.get("group") or proj["id"])
                exp_rev = prd_d.get("rev") if prd_d.get("format") == "product-project/v6" else None
                proposal = export_changeset_proposal(
                    payload["reviews_aggregate"],
                    project_id=pid,
                    expected_rev=exp_rev,
                )
                self._send_json(proposal)
                return

            if path == "/api/diff":
                proj, bad_id = self._resolve_project(qs)
                if proj is None:
                    self._send_json({"error": f"Unknown project: {bad_id}"}, status=404)
                    return
                old_id = (qs.get("old") or [""])[0]
                new_id = (qs.get("new") or [""])[0]
                payload = build_atlas_payload(proj["dir"], proj["ontology_path"], proj["frames_dir"])
                by_id = {t["run_id"]: t["doc"] for t in payload["traces"] if not t["validation"]["errors"]}
                if old_id not in by_id or new_id not in by_id:
                    self._send_json({"error": "Trace run_id not found"}, status=404)
                    return
                self._send_json(frm_mod.semantic_diff(by_id[old_id], by_id[new_id]))
                return

            if path == "/api/image":
                proj, bad_id = self._resolve_project(qs)
                if proj is None:
                    self._send_json({"error": f"Unknown project: {bad_id}"}, status=404)
                    return
                raw_p = (qs.get("path") or [""])[0]
                if not raw_p:
                    self.send_error(HTTPStatus.BAD_REQUEST, "Missing path")
                    return
                target = (Path(raw_p) if Path(raw_p).is_absolute() else (proj["dir"] / raw_p)).resolve()
                payload = build_atlas_payload(proj["dir"], proj["ontology_path"], proj["frames_dir"])
                allowed = payload["_allowed_images"]
                if target not in allowed or target.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"}:
                    self.send_error(HTTPStatus.FORBIDDEN, "Image path not allowed")
                    return
                self._send_file(target)
                return

            if path.startswith("/files/"):
                proj, bad_id = self._resolve_project(qs)
                if proj is None:
                    self._send_json({"error": f"Unknown project: {bad_id}"}, status=404)
                    return
                rel = unquote(path[len("/files/"):])
                if not rel:
                    self.send_error(HTTPStatus.BAD_REQUEST, "Missing file path")
                    return
                payload = build_atlas_payload(proj["dir"], proj["ontology_path"], proj["frames_dir"])
                allowed = payload["_allowed_images"]
                proj_root = proj["dir"].resolve()
                if rel.startswith("/"):
                    target = Path(rel).resolve()
                    is_ok = target in allowed
                else:
                    target = (proj_root / rel).resolve()
                    is_ok = (target in allowed) or (
                        target.is_relative_to(proj_root) and target.suffix.lower() in ALLOWED_FILE_SUFFIXES
                    )
                if not is_ok:
                    self.send_error(HTTPStatus.FORBIDDEN, "File path not allowed")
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

        def do_POST(self) -> None:
            parsed = urlparse(self.path)
            path = parsed.path
            qs = parse_qs(parsed.query)

            if path != "/api/review/decision":
                self.send_error(HTTPStatus.NOT_FOUND)
                return

            raw_len = self.headers.get("Content-Length", "0")
            try:
                content_len = int(raw_len)
            except (TypeError, ValueError):
                self._send_json({"error": "Invalid Content-Length"}, status=400)
                return
            if content_len <= 0:
                self._send_json({"error": "Empty request body"}, status=400)
                return
            if content_len > 1024 * 1024:
                self._send_json({"error": "Request body exceeds 1MB limit"}, status=413)
                return

            raw_body = self.rfile.read(content_len)
            try:
                body = json.loads(raw_body.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError) as exc:
                self._send_json({"error": f"Invalid JSON: {exc}"}, status=400)
                return
            if not isinstance(body, dict):
                self._send_json({"error": "JSON body must be an object"}, status=400)
                return

            proj, bad_id = self._resolve_project(qs)
            if proj is None:
                self._send_json({"error": f"Unknown project: {bad_id}"}, status=404)
                return

            record_fn = getattr(rev_mod, "record_human_decision", None)
            if not callable(record_fn):
                self._send_json({"error": "Human decision writeback is not available"}, status=501)
                return

            try:
                decision = record_fn(proj["dir"], body)
            except RevisionConflictError as exc:
                self._send_json(
                    {
                        "error": "revision_conflict",
                        "message": str(exc),
                        "expected_rev": exc.expected_rev,
                        "current_rev": exc.current_rev,
                    },
                    status=409,
                )
                return
            except ValueError as exc:
                self._send_json({"error": str(exc)}, status=400)
                return

            _ATLAS_CACHE.invalidate()
            payload = build_atlas_payload(proj["dir"], proj["ontology_path"], proj["frames_dir"])
            self._send_json(
                {
                    "status": "ok",
                    "decision": decision,
                    "reviews_aggregate": payload["reviews_aggregate"],
                },
                status=200,
            )

    return AtlasHandler


def main() -> int:
    parser = argparse.ArgumentParser(description="Serve Interactive UX Atlas (ui-ux-walkthrough)")
    parser.add_argument("--project", action="append", default=[], help="Register a project as <id>=<dir> (repeatable)")
    parser.add_argument("--project-dir", default=".", help="Project root directory (single-project mode)")
    parser.add_argument("--ontology", default="", help="Path to ux-scene-graph.yaml")
    parser.add_argument("--frames-dir", default="", help="Directory containing *-frames.yaml")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host (use 0.0.0.0 for LAN access)")
    parser.add_argument("--port", type=int, default=8790)
    parser.add_argument("--lan-ip", default="", help="Optional LAN IP to print in startup banner")
    args = parser.parse_args()

    if args.project:
        projects = parse_project_specs(args.project)
        handler = make_handler(projects=projects)
    else:
        project_dir = Path(args.project_dir).resolve()
        ontology_path = Path(args.ontology).resolve() if args.ontology else (project_dir / ".pm" / "ux-scene-graph.yaml")
        frames_dir = Path(args.frames_dir).resolve() if args.frames_dir else (project_dir / ".pm" / "experiments")
        projects = [_build_project_entry("default", project_dir, ontology_path, frames_dir)]
        handler = make_handler(project_dir, ontology_path, frames_dir)

    server = ThreadingHTTPServer((args.host, args.port), handler)
    print("UX Atlas started")
    for p in projects:
        print(f"  Project [{p['id']}]: {p['dir']} (ontology={p['ontology_path']})")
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
