/**
 * Zero-dependency browser boundary stress & motion/CLS probe (M23 / ADR-014).
 *
 * Exposes `window.__runUxStressProbe(options)` returning:
 *   {
 *     scenarios_run: string[],
 *     cls_score: number,
 *     findings: Array<{ rule, severity, tier, category, message, snippet?, meta? }>,
 *     metrics: {
 *       long_text_overflows: number,
 *       reduced_motion_violations: number,
 *       large_list_overflows: number,
 *       empty_collapses: number,
 *       missing_focus_rings: number,
 *     }
 *   }
 *
 * Every DOM mutation is wrapped in `try { ... } finally { restore(); }` to
 * guarantee zero permanent mutation of the inspected page.
 */
(() => {
  const ALL_SCENARIOS = [
    "long-text",
    "empty",
    "large-list",
    "reduced-motion",
    "cls",
  ];

  // Mixed German compound + Chinese + unbreakable URL/token string (~230 chars,
  // wide enough to exceed 1440px when forced onto a single non-wrapping line).
  const LONG_TEXT_PAYLOAD =
    "Donaudampfschifffahrtsgesellschaftskapitän 超长多语言边界压力测试标题与交互按钮文案 " +
    "https://example.invalid/very-long-unbreakable-boundary-token-identifier-0123456789-" +
    "Kraftfahrzeug-Haftpflichtversicherung-超长无空格连续字符串测试-9876543210";

  function isVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    const cs = window.getComputedStyle(el);
    if (
      !cs ||
      cs.display === "none" ||
      cs.visibility === "hidden" ||
      cs.visibility === "collapse" ||
      parseFloat(cs.opacity) === 0
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function describeEl(el) {
    if (!el || el.nodeType !== 1) return "<unknown>";
    const tag = el.tagName.toLowerCase();
    const id = el.id ? `#${el.id}` : "";
    const cls =
      typeof el.className === "string" && el.className.trim()
        ? "." +
          el.className
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .join(".")
        : "";
    return `${tag}${id}${cls}`;
  }

  function parseMaxDurationMs(raw) {
    if (!raw || typeof raw !== "string") return 0;
    let maxMs = 0;
    for (const part of raw.split(",")) {
      const s = part.trim().toLowerCase();
      if (!s) continue;
      let ms = 0;
      if (s.endsWith("ms")) {
        ms = parseFloat(s.slice(0, -2));
      } else if (s.endsWith("s")) {
        ms = parseFloat(s.slice(0, -1)) * 1000;
      }
      if (Number.isFinite(ms) && ms > maxMs) {
        maxMs = ms;
      }
    }
    return maxMs;
  }

  function getDocHorizontalOverflow() {
    const docEl = document.documentElement;
    if (!docEl) return 0;
    return Math.max(0, Math.round(docEl.scrollWidth - window.innerWidth));
  }

  function findFirstTextNode(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.trim().length > 0) {
        return node;
      }
    }
    return null;
  }

  function findFirstListOrGridContainer() {
    const explicit = document.querySelectorAll(
      'ul, ol, tbody, [role="list"], [role="grid"]'
    );
    const candidates = [...explicit];
    const allContainers = document.querySelectorAll("div, section, main, nav");
    for (const el of allContainers) {
      if (!isVisible(el)) continue;
      const cs = window.getComputedStyle(el);
      if (
        cs.display === "grid" ||
        cs.display === "inline-grid" ||
        cs.display === "flex" ||
        cs.display === "inline-flex"
      ) {
        candidates.push(el);
      }
    }

    const seen = new Set();
    for (const container of candidates) {
      if (seen.has(container) || !isVisible(container)) continue;
      seen.add(container);
      const visibleChildren = Array.from(container.children).filter((child) =>
        isVisible(child)
      );
      if (visibleChildren.length < 2) continue;

      const tagCounts = new Map();
      for (const child of visibleChildren) {
        const t = child.tagName;
        tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }
      let hasSimilarPair = false;
      for (const count of tagCounts.values()) {
        if (count >= 2) {
          hasSimilarPair = true;
          break;
        }
      }
      if (!hasSimilarPair) continue;
      if (container.tagName === "BODY" || container.tagName === "HTML") continue;
      return container;
    }
    return null;
  }

  function runLongTextScenario(findings, metrics) {
    const selector =
      'button, a, h1, h2, h3, h4, nav a, th, [role="button"], [role="tab"]';
    const candidates = Array.from(document.querySelectorAll(selector))
      .filter((el) => isVisible(el))
      .slice(0, 24);

    const baselineOverflow = getDocHorizontalOverflow();
    let overflowReported = 0;
    let clipReported = 0;

    for (const el of candidates) {
      const textNode = findFirstTextNode(el);
      if (!textNode) continue;
      const origValue = textNode.nodeValue;
      try {
        textNode.nodeValue = LONG_TEXT_PAYLOAD;
        const afterOverflow = getDocHorizontalOverflow();
        const cs = window.getComputedStyle(el);

        if (afterOverflow > 2 && afterOverflow > baselineOverflow + 2) {
          metrics.long_text_overflows += 1;
          if (overflowReported < 8) {
            overflowReported += 1;
            findings.push({
              rule: "stress-long-text-overflow",
              severity: "P1",
              tier: "hard_defect",
              category: "stress-boundary",
              message: `Injecting long mixed-language text into ${describeEl(
                el
              )} caused document horizontal overflow (+${afterOverflow}px beyond ${
                window.innerWidth
              }px viewport).`,
              snippet: origValue.trim().slice(0, 80),
              meta: {
                scenario: "long-text",
                selector: describeEl(el),
                overflowPx: afterOverflow,
                baselineOverflowPx: baselineOverflow,
              },
            });
          }
        } else if (
          el.clientWidth > 0 &&
          el.scrollWidth > el.clientWidth + 4 &&
          cs.overflowX === "hidden" &&
          cs.textOverflow !== "ellipsis"
        ) {
          if (clipReported < 8) {
            clipReported += 1;
            findings.push({
              rule: "stress-long-text-clip",
              severity: "P2",
              tier: "advisory",
              category: "stress-boundary",
              message: `Injected long text clips silently inside ${describeEl(
                el
              )} (scrollWidth ${el.scrollWidth}px > clientWidth ${
                el.clientWidth
              }px) with overflow-x: hidden and no text-overflow: ellipsis.`,
              snippet: origValue.trim().slice(0, 80),
              meta: {
                scenario: "long-text",
                selector: describeEl(el),
                scrollWidth: el.scrollWidth,
                clientWidth: el.clientWidth,
              },
            });
          }
        }
      } finally {
        textNode.nodeValue = origValue;
      }
    }
  }

  function runEmptyScenario(findings, metrics) {
    const container = findFirstListOrGridContainer();
    if (!container) return;

    const savedNodes = Array.from(container.childNodes);
    try {
      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
      const rect = container.getBoundingClientRect();
      const beforeContent = window.getComputedStyle(container, "::before").content;
      const afterContent = window.getComputedStyle(container, "::after").content;
      const hasPseudoPlaceholder =
        (beforeContent && beforeContent !== "none" && beforeContent !== '""') ||
        (afterContent && afterContent !== "none" && afterContent !== '""');
      const hasTextPlaceholder = (container.textContent || "").trim().length > 0;

      if (rect.height < 24 && !hasPseudoPlaceholder && !hasTextPlaceholder) {
        metrics.empty_collapses += 1;
        findings.push({
          rule: "stress-empty-collapse",
          severity: "P2",
          tier: "advisory",
          category: "stress-boundary",
          message: `Emptying list/grid container ${describeEl(
            container
          )} collapsed its height to ${Math.round(
            rect.height
          )}px (< 24px) without an empty-state placeholder.`,
          meta: {
            scenario: "empty",
            selector: describeEl(container),
            collapsedHeightPx: Math.round(rect.height),
          },
        });
      }
    } finally {
      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
      for (const node of savedNodes) {
        container.appendChild(node);
      }
    }
  }

  function runLargeListScenario(findings, metrics) {
    const container = findFirstListOrGridContainer();
    if (!container) return;

    const baselineOverflow = getDocHorizontalOverflow();
    const existing = Array.from(container.children).filter((c) => isVisible(c));
    if (existing.length === 0) return;

    const targetTotal = 100;
    const toAdd = Math.max(0, targetTotal - existing.length);
    if (toAdd === 0) return;

    const appended = [];
    try {
      const frag = document.createDocumentFragment();
      for (let i = 0; i < toAdd; i += 1) {
        const clone = existing[i % existing.length].cloneNode(true);
        if (clone.id) {
          clone.removeAttribute("id");
        }
        clone.setAttribute("data-ux-stress-clone", "1");
        appended.push(clone);
        frag.appendChild(clone);
      }
      container.appendChild(frag);

      const afterOverflow = getDocHorizontalOverflow();
      if (afterOverflow > 2 && afterOverflow > baselineOverflow + 2) {
        metrics.large_list_overflows += 1;
        findings.push({
          rule: "stress-large-list-overflow",
          severity: "P1",
          tier: "hard_defect",
          category: "stress-boundary",
          message: `Expanding ${describeEl(
            container
          )} to ${targetTotal} items caused horizontal overflow (+${afterOverflow}px beyond ${
            window.innerWidth
          }px viewport).`,
          meta: {
            scenario: "large-list",
            selector: describeEl(container),
            itemCount: targetTotal,
            overflowPx: afterOverflow,
          },
        });
      }
    } finally {
      for (const node of appended) {
        if (node.parentNode === container) {
          container.removeChild(node);
        }
      }
    }
  }

  function runReducedMotionScenario(findings, metrics) {
    const skipTags = new Set([
      "HTML",
      "HEAD",
      "BODY",
      "SCRIPT",
      "STYLE",
      "META",
      "LINK",
      "TITLE",
      "NOSCRIPT",
    ]);
    const elements = document.querySelectorAll("*");
    let reported = 0;

    for (const el of elements) {
      if (skipTags.has(el.tagName)) continue;
      if (!isVisible(el)) continue;
      const cs = window.getComputedStyle(el);

      const animName = (cs.animationName || "").trim();
      const animPaused = (cs.animationPlayState || "").trim() === "paused";
      const animMs = parseMaxDurationMs(cs.animationDuration);
      const isInfinite = String(cs.animationIterationCount || "")
        .split(",")
        .some((v) => v.trim().toLowerCase() === "infinite");

      let matchedEl = false;
      if (animName && animName !== "none" && !animPaused) {
        if (isInfinite && animMs > 200) {
          metrics.reduced_motion_violations += 1;
          matchedEl = true;
          if (reported < 12) {
            reported += 1;
            findings.push({
              rule: "motion-ignores-reduced-motion",
              severity: "P1",
              tier: "hard_defect",
              category: "motion",
              message: `Element ${describeEl(
                el
              )} runs an infinite animation ('${animName}', ${Math.round(
                animMs
              )}ms) while prefers-reduced-motion: reduce is active.`,
              meta: {
                scenario: "reduced-motion",
                selector: describeEl(el),
                animationName: animName,
                durationMs: Math.round(animMs),
                infinite: true,
              },
            });
          }
        } else if (!isInfinite && animMs > 250) {
          metrics.reduced_motion_violations += 1;
          matchedEl = true;
          if (reported < 12) {
            reported += 1;
            findings.push({
              rule: "motion-ignores-reduced-motion",
              severity: "P2",
              tier: "advisory",
              category: "motion",
              message: `Element ${describeEl(
                el
              )} keeps finite animation '${animName}' (${Math.round(
                animMs
              )}ms > 250ms) under prefers-reduced-motion: reduce.`,
              meta: {
                scenario: "reduced-motion",
                selector: describeEl(el),
                animationName: animName,
                durationMs: Math.round(animMs),
                infinite: false,
              },
            });
          }
        }
      }

      if (!matchedEl) {
        const transProp = (cs.transitionProperty || "").trim();
        const transMs = parseMaxDurationMs(cs.transitionDuration);
        if (transProp && transProp !== "none" && transMs > 250) {
          metrics.reduced_motion_violations += 1;
          if (reported < 12) {
            reported += 1;
            findings.push({
              rule: "motion-ignores-reduced-motion",
              severity: "P2",
              tier: "advisory",
              category: "motion",
              message: `Element ${describeEl(
                el
              )} retains long transition (${Math.round(
                transMs
              )}ms > 250ms on '${transProp}') under prefers-reduced-motion: reduce.`,
              meta: {
                scenario: "reduced-motion",
                selector: describeEl(el),
                transitionProperty: transProp,
                durationMs: Math.round(transMs),
              },
            });
          }
        }
      }
    }
  }

  function readClsScore() {
    if (typeof window.__uxClsScore === "number" && Number.isFinite(window.__uxClsScore)) {
      return Number(window.__uxClsScore.toFixed(4));
    }
    let total = 0;
    try {
      const entries = performance.getEntriesByType("layout-shift") || [];
      for (const e of entries) {
        if (e && !e.hadRecentInput && typeof e.value === "number") {
          total += e.value;
        }
      }
    } catch {
      // ignore if unsupported
    }
    return Number(total.toFixed(4));
  }

  function runClsAndFocusScenario(findings, metrics) {
    const cls = readClsScore();
    if (cls > 0.25) {
      findings.push({
        rule: "motion-excessive-cls",
        severity: "P1",
        tier: "hard_defect",
        category: "motion",
        message: `Cumulative Layout Shift (CLS) is ${cls} (> 0.25 poor threshold).`,
        meta: {
          scenario: "cls",
          cls_score: cls,
        },
      });
    } else if (cls > 0.1) {
      findings.push({
        rule: "motion-excessive-cls",
        severity: "P2",
        tier: "advisory",
        category: "motion",
        message: `Cumulative Layout Shift (CLS) is ${cls} (between 0.10 and 0.25 needs improvement).`,
        meta: {
          scenario: "cls",
          cls_score: cls,
        },
      });
    }

    const focusSelector =
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusables = Array.from(document.querySelectorAll(focusSelector))
      .filter((el) => isVisible(el))
      .slice(0, 20);

    const prevActive = document.activeElement;
    let focusReported = 0;
    try {
      for (const el of focusables) {
        try {
          el.focus({ preventScroll: true });
        } catch {
          continue;
        }
        if (document.activeElement !== el) continue;
        const cs = window.getComputedStyle(el);
        const noOutline =
          cs.outlineStyle === "none" ||
          cs.outlineWidth === "0px" ||
          parseFloat(cs.outlineWidth) === 0;
        const noBoxShadow = !cs.boxShadow || cs.boxShadow === "none";
        if (noOutline && noBoxShadow) {
          metrics.missing_focus_rings += 1;
          if (focusReported < 8) {
            focusReported += 1;
            findings.push({
              rule: "motion-missing-focus-ring",
              severity: "P2",
              tier: "advisory",
              category: "motion",
              message: `Interactive element ${describeEl(
                el
              )} has no visible focus outline or box-shadow ring when focused.`,
              meta: {
                scenario: "cls",
                selector: describeEl(el),
              },
            });
          }
        }
      }
    } finally {
      if (document.activeElement && typeof document.activeElement.blur === "function") {
        try {
          document.activeElement.blur();
        } catch {
          // ignore
        }
      }
      if (prevActive && prevActive !== document.body && typeof prevActive.focus === "function") {
        try {
          prevActive.focus({ preventScroll: true });
        } catch {
          // ignore
        }
      }
    }
    return cls;
  }

  window.__runUxStressProbe = function runUxStressProbe(options = {}) {
    const rawScenarios = options && options.scenarios ? options.scenarios : ALL_SCENARIOS;
    const requested = Array.isArray(rawScenarios)
      ? rawScenarios
      : String(rawScenarios)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
    const scenarios = requested.length ? requested : ALL_SCENARIOS;

    const findings = [];
    const metrics = {
      long_text_overflows: 0,
      reduced_motion_violations: 0,
      large_list_overflows: 0,
      empty_collapses: 0,
      missing_focus_rings: 0,
    };
    const scenariosRun = [];
    let clsScore = readClsScore();

    for (const sc of scenarios) {
      if (sc === "long-text") {
        scenariosRun.push(sc);
        runLongTextScenario(findings, metrics);
      } else if (sc === "empty") {
        scenariosRun.push(sc);
        runEmptyScenario(findings, metrics);
      } else if (sc === "large-list") {
        scenariosRun.push(sc);
        runLargeListScenario(findings, metrics);
      } else if (sc === "reduced-motion") {
        scenariosRun.push(sc);
        runReducedMotionScenario(findings, metrics);
      } else if (sc === "cls") {
        scenariosRun.push(sc);
        clsScore = runClsAndFocusScenario(findings, metrics);
      }
    }

    return {
      scenarios_run: scenariosRun,
      cls_score: clsScore,
      findings,
      metrics,
    };
  };
})();
