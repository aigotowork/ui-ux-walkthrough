#!/usr/bin/env python3
"""M23 tests: Boundary Stress Testing & Motion/CLS Probes (ADR-014)."""

from __future__ import annotations

import json
import subprocess
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT / "scripts"
UX_PY = SCRIPTS_DIR / "ux.py"

if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import live_probe  # noqa: E402
import probe_hub  # noqa: E402

FRAGILE_HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Fragile Stress Test Page</title>
  <style>
    body {
      margin: 0;
      padding: 24px;
      font-family: Georgia, serif;
      background: #ffffff;
      color: #111111;
    }
    .toolbar {
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .fragile-btn {
      white-space: nowrap;
      flex-shrink: 0;
      padding: 10px 18px;
      min-height: 36px;
      border: 1px solid #222;
      background: #f4f4f4;
      color: #111;
      font-size: 16px;
    }
    @keyframes spinForever {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    .spinner {
      width: 32px;
      height: 32px;
      margin-top: 24px;
      border: 4px solid #222;
      border-top-color: transparent;
      border-radius: 50%;
      animation: spinForever 2s linear infinite;
    }
  </style>
</head>
<body>
  <main>
    <h1>Fragile Boundary Demo</h1>
    <div class="toolbar">
      <button type="button" class="fragile-btn">Submit Action</button>
    </div>
    <div class="spinner" aria-label="Loading indicator" role="status"></div>
  </main>
</body>
</html>
"""

HEALTHY_HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Healthy Responsive Page</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: Georgia, serif;
      background: #ffffff;
      color: #111111;
      overflow-x: clip;
    }
    main {
      max-width: 960px;
      margin: 0 auto;
    }
    h1 {
      overflow-wrap: anywhere;
      max-width: 100%;
    }
    .healthy-btn {
      display: inline-block;
      max-width: 100%;
      min-height: 36px;
      padding: 8px 16px;
      border: 1px solid #222;
      background: #f5f5f5;
      color: #111;
      font-size: 16px;
      white-space: normal;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .healthy-btn:focus,
    .healthy-btn:focus-visible {
      outline: 2px solid #0b57d0;
      outline-offset: 2px;
    }
    .items {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 12px;
      list-style: none;
      padding: 12px;
      margin: 16px 0 0;
      min-height: 48px;
      border: 1px solid #ddd;
    }
    .items:empty::before {
      content: "No items available";
      color: #444;
    }
    .items li {
      min-width: 0;
      overflow-wrap: anywhere;
      padding: 8px;
      border: 1px solid #ccc;
    }
    @keyframes gentlePulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.7; }
    }
    .status-dot {
      width: 16px;
      height: 16px;
      margin-top: 16px;
      border-radius: 50%;
      background: #0b57d0;
      animation: gentlePulse 1.5s ease-in-out infinite;
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
      }
    }
  </style>
</head>
<body>
  <main>
    <h1>Healthy Responsive Demo</h1>
    <button type="button" class="healthy-btn">Primary Action</button>
    <ul class="items">
      <li>Item Alpha</li>
      <li>Item Beta</li>
    </ul>
    <div class="status-dot" aria-hidden="true"></div>
  </main>
</body>
</html>
"""


class _FixtureHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/fragile":
            body = FRAGILE_HTML.encode("utf-8")
        elif self.path == "/healthy":
            body = HEALTHY_HTML.encode("utf-8")
        else:
            self.send_response(404)
            self.end_headers()
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        return


class TestStressMotionUnit(unittest.TestCase):
    def test_parse_stress_scenarios(self) -> None:
        self.assertEqual(live_probe.parse_stress_scenarios(None), [])
        self.assertEqual(
            live_probe.parse_stress_scenarios("all"),
            ["long-text", "empty", "large-list", "reduced-motion", "cls"],
        )
        self.assertEqual(
            live_probe.parse_stress_scenarios("long-text,reduced-motion,long-text"),
            ["long-text", "reduced-motion"],
        )
        with self.assertRaises(ValueError):
            live_probe.parse_stress_scenarios("nonexistent-scenario")

    def test_ingest_stress_data_routing_and_summary(self) -> None:
        raw = [
            {
                "viewport": "1440x900",
                "scenarios_run": ["long-text", "reduced-motion", "cls"],
                "cls_score": 0.18,
                "metrics": {
                    "long_text_overflows": 2,
                    "reduced_motion_violations": 1,
                    "large_list_overflows": 0,
                    "empty_collapses": 1,
                },
                "findings": [
                    {
                        "rule": "stress-long-text-overflow",
                        "severity": "P1",
                        "tier": "hard_defect",
                        "category": "stress-boundary",
                        "message": "Overflowed button",
                    },
                    {
                        "rule": "motion-excessive-cls",
                        "severity": "P2",
                        "tier": "advisory",
                        "category": "motion",
                        "message": "CLS 0.18",
                    },
                ],
            }
        ]
        findings, summary = probe_hub.ingest_stress_data(raw)
        self.assertEqual(len(findings), 2)
        self.assertTrue(all(f["engine"] == "stress-motion" for f in findings))
        self.assertEqual(findings[0]["tier"], "hard_defect")
        self.assertEqual(findings[1]["tier"], "advisory")
        self.assertTrue(summary["enabled"])
        self.assertEqual(summary["cls_score"], 0.18)
        self.assertEqual(summary["long_text_overflows"], 2)
        self.assertEqual(summary["reduced_motion_violations"], 1)
        self.assertEqual(summary["empty_collapses"], 1)


class TestStressMotionLiveE2E(unittest.TestCase):
    server: HTTPServer
    thread: threading.Thread
    base_url: str

    @classmethod
    def setUpClass(cls) -> None:
        cls.server = HTTPServer(("127.0.0.1", 0), _FixtureHandler)
        port = cls.server.server_address[1]
        cls.base_url = f"http://127.0.0.1:{port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()

    def _run_ux_probe(self, path: str) -> tuple[int, dict]:
        cmd = [
            sys.executable,
            str(UX_PY),
            "probe",
            f"{self.base_url}{path}",
            "--live",
            "--stress",
            "--viewports",
            "1440x900",
            "--json",
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=60, check=False)
        self.assertTrue(
            proc.stdout.strip(),
            f"Expected JSON stdout, got stderr={proc.stderr!r}",
        )
        return proc.returncode, json.loads(proc.stdout)

    def test_fragile_page_detects_overflow_and_reduced_motion(self) -> None:
        if live_probe.discover_chrome_bin() is None or live_probe.discover_node_bin() is None:
            self.skipTest("Headless Chrome or Node.js not available in environment")

        code, report = self._run_ux_probe("/fragile")
        self.assertEqual(code, 2, f"Expected exit code 2 on fragile page, got {code}: {report}")
        self.assertEqual(report["mode"], "live")
        self.assertIn("stress-motion", report["engines_used"])
        self.assertTrue(report.get("stress_summary", {}).get("enabled"))

        hard_rules = {f["rule"] for f in report["hard_defects"]}
        self.assertIn("stress-long-text-overflow", hard_rules)
        self.assertIn("motion-ignores-reduced-motion", hard_rules)
        self.assertGreaterEqual(report["stress_summary"]["long_text_overflows"], 1)
        self.assertGreaterEqual(report["stress_summary"]["reduced_motion_violations"], 1)

    def test_healthy_page_passes_with_zero_hard_defects(self) -> None:
        if live_probe.discover_chrome_bin() is None or live_probe.discover_node_bin() is None:
            self.skipTest("Headless Chrome or Node.js not available in environment")

        code, report = self._run_ux_probe("/healthy")
        self.assertEqual(
            report["summary"]["hard_defect_count"],
            0,
            f"Expected 0 hard defects on healthy page, got: {report['hard_defects']}",
        )
        self.assertEqual(code, 0)
        self.assertEqual(report["mode"], "live")
        self.assertIn("stress-motion", report["engines_used"])
        self.assertTrue(report.get("stress_summary", {}).get("enabled"))
        self.assertEqual(report["stress_summary"]["long_text_overflows"], 0)
        self.assertEqual(report["stress_summary"]["reduced_motion_violations"], 0)


if __name__ == "__main__":
    unittest.main()
