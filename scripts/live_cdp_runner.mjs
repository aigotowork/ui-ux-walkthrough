#!/usr/bin/env node
/**
 * Zero-dependency CDP live probe runner using Node 24 built-in fetch + WebSocket.
 *
 * Connects to a running headless Chrome DevTools port, iterates over requested
 * viewports, runs dom-invariants.js and optional vendored axe.min.js, and captures
 * rendered DOM HTML as a single JSON payload on stdout.
 */

import fs from "node:fs";

function parseArgs(argv) {
  const out = {
    port: 0,
    url: "",
    viewports: ["1440x900", "390x844"],
    domScript: "",
    axeScript: "",
    stressScript: "",
    stressScenarios: [],
    settleMs: 350,
    timeoutMs: 25000,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--port" && next) {
      out.port = Number(next);
      i += 1;
    } else if (arg === "--url" && next) {
      out.url = next;
      i += 1;
    } else if (arg === "--viewports" && next) {
      out.viewports = next
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      i += 1;
    } else if (arg === "--dom-script" && next) {
      out.domScript = next;
      i += 1;
    } else if (arg === "--axe-script" && next) {
      out.axeScript = next;
      i += 1;
    } else if (arg === "--stress-script" && next) {
      out.stressScript = next;
      i += 1;
    } else if (arg === "--stress-scenarios" && next) {
      out.stressScenarios = next
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      i += 1;
    } else if (arg === "--settle-ms" && next) {
      out.settleMs = Math.max(0, Number(next) || 0);
      i += 1;
    } else if (arg === "--timeout-ms" && next) {
      out.timeoutMs = Math.max(1000, Number(next) || 25000);
      i += 1;
    }
  }
  return out;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchPageWsUrl(port) {
  const base = `http://127.0.0.1:${port}`;
  const listResp = await fetch(`${base}/json/list`);
  if (listResp.ok) {
    const targets = await listResp.json();
    const page = targets.find(
      (t) => t && t.type === "page" && typeof t.webSocketDebuggerUrl === "string"
    );
    if (page) return page.webSocketDebuggerUrl;
  }
  const newResp = await fetch(`${base}/json/new?about:blank`, { method: "PUT" });
  if (!newResp.ok) {
    throw new Error(`Failed to open CDP page target: HTTP ${newResp.status}`);
  }
  const created = await newResp.json();
  if (!created || !created.webSocketDebuggerUrl) {
    throw new Error("CDP target missing webSocketDebuggerUrl");
  }
  return created.webSocketDebuggerUrl;
}

class CDPClient {
  constructor(wsUrl, timeoutMs) {
    this.wsUrl = wsUrl;
    this.timeoutMs = timeoutMs;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.eventListeners = new Map();
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const timer = setTimeout(() => {
        reject(new Error("Timed out connecting to Chrome CDP WebSocket"));
      }, this.timeoutMs);

      ws.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      });
      ws.addEventListener("error", (ev) => {
        clearTimeout(timer);
        reject(new Error(`CDP WebSocket error: ${ev?.message || "unknown"}`));
      });
      ws.addEventListener("message", (ev) => {
        let msg;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (typeof msg.id === "number") {
          const entry = this.pending.get(msg.id);
          if (entry) {
            this.pending.delete(msg.id);
            clearTimeout(entry.timer);
            if (msg.error) {
              entry.reject(
                new Error(`CDP ${entry.method} error: ${msg.error.message || JSON.stringify(msg.error)}`)
              );
            } else {
              entry.resolve(msg.result || {});
            }
          }
        } else if (typeof msg.method === "string") {
          const listeners = this.eventListeners.get(msg.method);
          if (listeners) {
            for (const fn of Array.from(listeners)) {
              fn(msg.params || {});
            }
          }
        }
      });
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP ${method} timed out after ${this.timeoutMs}ms`));
      }, this.timeoutMs);
      this.pending.set(id, { method, resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  waitForEvent(method, timeoutMs) {
    return new Promise((resolve, reject) => {
      const set = this.eventListeners.get(method) || new Set();
      this.eventListeners.set(method, set);
      const timer = setTimeout(() => {
        set.delete(handler);
        reject(new Error(`Timed out waiting for CDP event ${method}`));
      }, timeoutMs);
      const handler = (params) => {
        clearTimeout(timer);
        set.delete(handler);
        resolve(params);
      };
      set.add(handler);
    });
  }

  close() {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
    }
  }
}

async function evalJson(cdp, expression, awaitPromise = false) {
  const res = await cdp.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise,
  });
  if (res.exceptionDetails) {
    const desc =
      res.exceptionDetails.exception?.description ||
      res.exceptionDetails.text ||
      "Runtime evaluation exception";
    throw new Error(desc);
  }
  return res.result ? res.result.value : undefined;
}

async function navigateAndWait(cdp, url, timeoutMs, settleMs) {
  // Reset to about:blank so every viewport starts with a clean JS/DOM state.
  const blankLoad = cdp.waitForEvent("Page.loadEventFired", Math.min(5000, timeoutMs)).catch(() => null);
  await cdp.send("Page.navigate", { url: "about:blank" });
  await blankLoad;

  const loadPromise = cdp.waitForEvent("Page.loadEventFired", timeoutMs);
  const nav = await cdp.send("Page.navigate", { url });
  if (nav.errorText) {
    throw new Error(`Navigation failed for ${url}: ${nav.errorText}`);
  }
  await loadPromise;
  if (settleMs > 0) {
    await sleep(settleMs);
  }
}

const ALL_STRESS_SCENARIOS = [
  "long-text",
  "empty",
  "large-list",
  "reduced-motion",
  "cls",
];

const CLS_OBSERVER_BOOTSTRAP = `
(() => {
  if (typeof window.__uxClsScore === "number") return;
  window.__uxClsScore = 0;
  try {
    if (typeof PerformanceObserver === "function") {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry && !entry.hadRecentInput && typeof entry.value === "number") {
            window.__uxClsScore += entry.value;
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    }
  } catch {
    // ignore if layout-shift observer is unavailable
  }
})();
`;

function mergeStressResults(parts) {
  const scenariosRun = [];
  const findings = [];
  let clsScore = 0;
  const metrics = {
    long_text_overflows: 0,
    reduced_motion_violations: 0,
    large_list_overflows: 0,
    empty_collapses: 0,
    missing_focus_rings: 0,
  };
  for (const part of parts) {
    if (!part || typeof part !== "object") continue;
    for (const sc of part.scenarios_run || []) {
      if (!scenariosRun.includes(sc)) scenariosRun.push(sc);
    }
    if (typeof part.cls_score === "number" && part.cls_score > clsScore) {
      clsScore = part.cls_score;
    }
    if (Array.isArray(part.findings)) {
      findings.push(...part.findings);
    }
    const m = part.metrics || {};
    metrics.long_text_overflows += Number(m.long_text_overflows || 0);
    metrics.reduced_motion_violations += Number(m.reduced_motion_violations || 0);
    metrics.large_list_overflows += Number(m.large_list_overflows || 0);
    metrics.empty_collapses += Number(m.empty_collapses || 0);
    metrics.missing_focus_rings += Number(m.missing_focus_rings || 0);
  }
  return {
    scenarios_run: scenariosRun,
    cls_score: Number(clsScore.toFixed(4)),
    findings,
    metrics,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.port || !args.url || !args.domScript) {
    throw new Error("Missing required arguments: --port, --url, --dom-script");
  }
  const domScriptText = fs.readFileSync(args.domScript, "utf8");
  const axeScriptText = args.axeScript ? fs.readFileSync(args.axeScript, "utf8") : "";
  const stressScriptText = args.stressScript ? fs.readFileSync(args.stressScript, "utf8") : "";
  const requestedStressScenarios =
    !args.stressScenarios.length || args.stressScenarios.includes("all")
      ? [...ALL_STRESS_SCENARIOS]
      : args.stressScenarios;

  const wsUrl = await fetchPageWsUrl(args.port);
  const cdp = new CDPClient(wsUrl, args.timeoutMs);
  await cdp.connect();
  try {
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    if (stressScriptText) {
      await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
        source: CLS_OBSERVER_BOOTSTRAP,
      });
    }

    const viewportResults = [];
    let renderedHtml = "";

    for (const vp of args.viewports) {
      const match = /^([1-9]\d{2,4})x([1-9]\d{2,4})$/.exec(vp);
      if (!match) {
        throw new Error(`Invalid viewport specification: ${vp}`);
      }
      const width = Number(match[1]);
      const height = Number(match[2]);

      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      });

      await navigateAndWait(cdp, args.url, args.timeoutMs, args.settleMs);

      const domScan = await evalJson(cdp, domScriptText, true);
      const pageMeta = await evalJson(
        cdp,
        `(() => ({
          title: document.title || "",
          final_url: window.location.href || "",
          brokenImages: Array.from(document.querySelectorAll("img")).filter((img) => {
            if (!img.complete) return false;
            return img.naturalWidth === 0;
          }).map((img) => img.getAttribute("src") || img.outerHTML.slice(0, 80))
        }))()`,
        false
      );

      if (domScan && typeof domScan === "object") {
        domScan.frame_id = `live@${vp}`;
        domScan.viewport_label = vp;
        if (pageMeta && Array.isArray(pageMeta.brokenImages) && pageMeta.brokenImages.length > 0) {
          domScan.brokenImages = pageMeta.brokenImages;
        }
      }

      if (!renderedHtml) {
        renderedHtml = String(
          (await evalJson(
            cdp,
            "document.documentElement ? document.documentElement.outerHTML : ''",
            false
          )) || ""
        );
      }

      let axeReport = null;
      let axeError = null;
      if (axeScriptText) {
        try {
          await cdp.send("Runtime.evaluate", {
            expression: axeScriptText,
            returnByValue: false,
          });
          axeReport = await evalJson(
            cdp,
            `(async () => {
              if (!window.axe || typeof window.axe.run !== "function") {
                throw new Error("window.axe.run unavailable after script injection");
              }
              const res = await window.axe.run();
              return {
                violations: Array.isArray(res.violations) ? res.violations : [],
                passes_count: Array.isArray(res.passes) ? res.passes.length : 0,
                incomplete_count: Array.isArray(res.incomplete) ? res.incomplete.length : 0,
              };
            })()`,
            true
          );
        } catch (err) {
          axeError = err instanceof Error ? err.message : String(err);
        }
      }

      let stressReport = null;
      let stressError = null;
      if (stressScriptText) {
        try {
          await cdp.send("Runtime.evaluate", {
            expression: CLS_OBSERVER_BOOTSTRAP,
            returnByValue: false,
          });
          await cdp.send("Runtime.evaluate", {
            expression: stressScriptText,
            returnByValue: false,
          });
          const parts = [];
          const normalScenarios = requestedStressScenarios.filter(
            (s) => s !== "reduced-motion"
          );
          if (normalScenarios.length > 0) {
            const normalRes = await evalJson(
              cdp,
              `window.__runUxStressProbe(${JSON.stringify({
                scenarios: normalScenarios,
              })})`,
              true
            );
            parts.push(normalRes);
          }
          if (requestedStressScenarios.includes("reduced-motion")) {
            try {
              await cdp.send("Emulation.setEmulatedMedia", {
                features: [{ name: "prefers-reduced-motion", value: "reduce" }],
              });
              await sleep(60);
              const rmRes = await evalJson(
                cdp,
                `window.__runUxStressProbe(${JSON.stringify({
                  scenarios: ["reduced-motion"],
                })})`,
                true
              );
              parts.push(rmRes);
            } finally {
              await cdp.send("Emulation.setEmulatedMedia", { features: [] });
            }
          }
          stressReport = mergeStressResults(parts);
        } catch (err) {
          stressError = err instanceof Error ? err.message : String(err);
        }
      }

      viewportResults.push({
        viewport: vp,
        width,
        height,
        title: pageMeta?.title || "",
        final_url: pageMeta?.final_url || args.url,
        dom_scan: domScan || {},
        axe_report: axeReport,
        axe_error: axeError,
        stress: stressReport,
        stress_error: stressError,
      });
    }

    process.stdout.write(
      JSON.stringify({
        url: args.url,
        viewports: viewportResults,
        rendered_html: renderedHtml,
      })
    );
  } finally {
    cdp.close();
  }
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
