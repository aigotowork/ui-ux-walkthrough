#!/usr/bin/env python3
"""Live headless Chrome browser probe for ui-ux-walkthrough (Task T-19).

Launches local headless Chrome/Chromium with `--headless=new --remote-debugging-port=0`,
connects via the zero-dependency Node 24 CDP helper (`live_cdp_runner.mjs`), executes
`dom-invariants.js` and optional vendored `vendor/axe.min.js` across configured viewports,
and captures rendered DOM HTML for static & anti-slop scanning.
"""

from __future__ import annotations

import json
import os
import re
import select
import shutil
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
DOM_INVARIANTS_JS = SCRIPT_DIR / "dom-invariants.js"
STRESS_PROBE_JS = SCRIPT_DIR / "stress_probe.js"
AXE_VENDOR_JS = SCRIPT_DIR / "vendor" / "axe.min.js"
CDP_RUNNER_MJS = SCRIPT_DIR / "live_cdp_runner.mjs"

DEFAULT_VIEWPORTS = ("1440x900", "390x844")
STRESS_SCENARIOS = ("long-text", "empty", "large-list", "reduced-motion", "cls")
VIEWPORT_RE = re.compile(r"^[1-9]\d{2,4}x[1-9]\d{2,4}$")
DEVTOOLS_WS_RE = re.compile(r"DevTools listening on ws://127\.0\.0\.1:(\d+)/")


def is_live_url(target: str | Path) -> bool:
    raw = str(target).strip().lower()
    return raw.startswith("http://") or raw.startswith("https://")


def parse_viewports(raw: str | list[str] | tuple[str, ...] | None = None) -> list[str]:
    if raw is None or raw == "":
        return list(DEFAULT_VIEWPORTS)
    if isinstance(raw, str):
        items = [part.strip() for part in raw.split(",") if part.strip()]
    else:
        items = [str(part).strip() for part in raw if str(part).strip()]
    if not items:
        return list(DEFAULT_VIEWPORTS)
    for vp in items:
        if not VIEWPORT_RE.match(vp):
            raise ValueError(f"Invalid viewport '{vp}'; expected WxH such as 1440x900")
    return items


def discover_chrome_bin() -> Path | None:
    """Locate a local Chrome or Chromium binary for headless live probing."""
    env_bin = os.environ.get("CHROME_BIN", "").strip()
    if env_bin:
        p = Path(env_bin).expanduser()
        if p.is_file():
            return p
    for fixed in ("/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"):
        p = Path(fixed)
        if p.is_file():
            return p
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser"):
        found = shutil.which(name)
        if found:
            return Path(found)
    return None


def discover_node_bin() -> Path | None:
    found = shutil.which("node")
    return Path(found) if found else None


def parse_stress_scenarios(raw: str | list[str] | tuple[str, ...] | None = None) -> list[str]:
    if raw is None or raw == "":
        return []
    if isinstance(raw, str):
        parts = [p.strip().lower() for p in raw.split(",") if p.strip()]
    else:
        parts = [str(p).strip().lower() for p in raw if str(p).strip()]
    if not parts:
        return []
    if "all" in parts:
        return list(STRESS_SCENARIOS)
    valid = set(STRESS_SCENARIOS)
    result: list[str] = []
    for item in parts:
        if item not in valid:
            raise ValueError(
                f"Invalid stress scenario '{item}'; expected one of: all, {', '.join(STRESS_SCENARIOS)}"
            )
        if item not in result:
            result.append(item)
    return result


def discover_axe_script() -> Path | None:
    return AXE_VENDOR_JS if AXE_VENDOR_JS.is_file() else None


def discover_stress_script() -> Path | None:
    return STRESS_PROBE_JS if STRESS_PROBE_JS.is_file() else None


def _wait_for_devtools_port(proc: subprocess.Popen[str], timeout_sec: float = 12.0) -> tuple[int | None, str]:
    """Read Chrome stderr until DevTools listening port is reported or timeout expires."""
    if proc.stderr is None:
        return None, ""
    fd = proc.stderr.fileno()
    deadline = time.monotonic() + timeout_sec
    buf = ""
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            rest = proc.stderr.read() or ""
            buf += rest
            m = DEVTOOLS_WS_RE.search(buf)
            return (int(m.group(1)), buf) if m else (None, buf)
        remaining = max(0.05, min(0.25, deadline - time.monotonic()))
        ready, _, _ = select.select([fd], [], [], remaining)
        if ready:
            chunk = os.read(fd, 4096).decode("utf-8", errors="replace")
            if not chunk:
                continue
            buf += chunk
            m = DEVTOOLS_WS_RE.search(buf)
            if m:
                return int(m.group(1)), buf
    return None, buf


def _terminate_process(proc: subprocess.Popen[Any] | None) -> None:
    if proc is None:
        return
    try:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=3)
    except OSError:
        pass
    finally:
        for stream in (proc.stdin, proc.stdout, proc.stderr):
            if stream is not None:
                try:
                    stream.close()
                except OSError:
                    pass


def run_live_capture(
    url: str,
    *,
    viewports: list[str] | str | None = None,
    stress_scenarios: list[str] | str | None = None,
    settle_ms: int = 350,
    timeout_sec: int = 30,
) -> dict[str, Any]:
    """Open `url` in headless Chrome and collect DOM invariants, axe-core, optional stress/motion, and rendered HTML."""
    vp_list = parse_viewports(viewports)
    stress_list = parse_stress_scenarios(stress_scenarios)
    axe_script = discover_axe_script()
    stress_script = discover_stress_script() if stress_list else None
    warnings: list[str] = []

    chrome_bin = discover_chrome_bin()
    if chrome_bin is None:
        warnings.append(
            "No headless Chrome/Chromium binary found (checked CHROME_BIN, /usr/bin/google-chrome, "
            "chromium, chromium-browser). Falling back to manual mode: run dom-invariants.js / axe-core "
            "in a browser and pass --dom-report / --axe-report."
        )
        return {
            "ok": False,
            "fallback": True,
            "url": url,
            "viewports": vp_list,
            "chrome_bin": None,
            "axe_available": axe_script is not None,
            "warnings": warnings,
            "dom_scans": [],
            "axe_reports": [],
            "stress_reports": [],
            "rendered_html": "",
        }

    node_bin = discover_node_bin()
    if node_bin is None or not CDP_RUNNER_MJS.is_file():
        warnings.append(
            "Node.js runtime or live_cdp_runner.mjs is unavailable for CDP live probing. "
            "Falling back to manual mode (--dom-report / --axe-report)."
        )
        return {
            "ok": False,
            "fallback": True,
            "url": url,
            "viewports": vp_list,
            "chrome_bin": str(chrome_bin),
            "axe_available": axe_script is not None,
            "warnings": warnings,
            "dom_scans": [],
            "axe_reports": [],
            "stress_reports": [],
            "rendered_html": "",
        }

    if axe_script is None:
        warnings.append(
            "Vendored scripts/vendor/axe.min.js not found; skipping live axe-core audit."
        )
    if stress_list and stress_script is None:
        warnings.append(
            "scripts/stress_probe.js not found; skipping boundary stress & motion probe."
        )

    chrome_proc: subprocess.Popen[str] | None = None
    user_data_dir = tempfile.mkdtemp(prefix="ux-live-chrome-")
    try:
        chrome_cmd = [
            str(chrome_bin),
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            "--disable-dev-shm-usage",
            "--disable-extensions",
            "--disable-background-networking",
            "--no-first-run",
            "--no-default-browser-check",
            "--remote-debugging-port=0",
            f"--user-data-dir={user_data_dir}",
            "about:blank",
        ]
        chrome_proc = subprocess.Popen(
            chrome_cmd,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            text=True,
        )
        port, stderr_log = _wait_for_devtools_port(chrome_proc, timeout_sec=min(12.0, float(timeout_sec)))
        if port is None:
            warnings.append(
                f"Headless Chrome did not expose a DevTools port cleanly: {stderr_log.strip()[:240]}"
            )
            return {
                "ok": False,
                "fallback": True,
                "url": url,
                "viewports": vp_list,
                "chrome_bin": str(chrome_bin),
                "axe_available": axe_script is not None,
                "warnings": warnings,
                "dom_scans": [],
                "axe_reports": [],
                "stress_reports": [],
                "rendered_html": "",
            }

        runner_cmd = [
            str(node_bin),
            str(CDP_RUNNER_MJS),
            "--port", str(port),
            "--url", url,
            "--viewports", ",".join(vp_list),
            "--dom-script", str(DOM_INVARIANTS_JS),
            "--settle-ms", str(settle_ms),
            "--timeout-ms", str(timeout_sec * 1000),
        ]
        if axe_script is not None:
            runner_cmd.extend(["--axe-script", str(axe_script)])
        if stress_list and stress_script is not None:
            runner_cmd.extend(["--stress-script", str(stress_script)])
            runner_cmd.extend(["--stress-scenarios", ",".join(stress_list)])

        proc = subprocess.run(
            runner_cmd,
            capture_output=True,
            text=True,
            timeout=max(timeout_sec + 10, 40),
            check=False,
        )
        if proc.returncode != 0 or not (proc.stdout or "").strip():
            err_msg = (proc.stderr or proc.stdout or "unknown CDP runner failure").strip()[:300]
            warnings.append(f"Live CDP probe failed: {err_msg}")
            return {
                "ok": False,
                "fallback": True,
                "url": url,
                "viewports": vp_list,
                "chrome_bin": str(chrome_bin),
                "axe_available": axe_script is not None,
                "warnings": warnings,
                "dom_scans": [],
                "axe_reports": [],
                "stress_reports": [],
                "rendered_html": "",
            }

        payload = json.loads(proc.stdout)
        dom_scans: list[dict[str, Any]] = []
        axe_reports: list[dict[str, Any]] = []
        stress_reports: list[dict[str, Any]] = []
        for vp_entry in payload.get("viewports") or []:
            if not isinstance(vp_entry, dict):
                continue
            vp_label = str(vp_entry.get("viewport") or "")
            dom_scan = vp_entry.get("dom_scan")
            if isinstance(dom_scan, dict):
                dom_scan.setdefault("frame_id", f"live@{vp_label}")
                dom_scan["viewport_label"] = vp_label
                dom_scans.append(dom_scan)
            axe_err = vp_entry.get("axe_error")
            if axe_err:
                warnings.append(f"[{vp_label}] axe-core execution warning: {axe_err}")
            axe_rep = vp_entry.get("axe_report")
            if isinstance(axe_rep, dict):
                axe_reports.append({"viewport": vp_label, **axe_rep})
            stress_err = vp_entry.get("stress_error")
            if stress_err:
                warnings.append(f"[{vp_label}] stress-motion execution warning: {stress_err}")
            stress_rep = vp_entry.get("stress")
            if isinstance(stress_rep, dict):
                stress_reports.append({"viewport": vp_label, **stress_rep})

        return {
            "ok": True,
            "fallback": False,
            "url": url,
            "viewports": vp_list,
            "chrome_bin": str(chrome_bin),
            "axe_available": axe_script is not None,
            "warnings": warnings,
            "dom_scans": dom_scans,
            "axe_reports": axe_reports,
            "stress_reports": stress_reports,
            "rendered_html": str(payload.get("rendered_html") or ""),
        }
    finally:
        _terminate_process(chrome_proc)
        shutil.rmtree(user_data_dir, ignore_errors=True)


run_live_probe = run_live_capture
