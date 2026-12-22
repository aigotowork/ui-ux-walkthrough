/**
 * Zero-dependency browser DOM Invariants Probe for ui-ux-walkthrough v4.2.
 * Inject via browser eval to audit objective DOM invariants without visual guesswork.
 * Usage:
 *   window.__uxDomProbe.scan();
 */
(() => {
  if (window.__uxDomProbe) return window.__uxDomProbe.scan();

  const nativeDialogCalls = [];
  let nativeHooksInstalled = false;

  function installNativeDialogHooks() {
    if (nativeHooksInstalled) return;
    nativeHooksInstalled = true;
    if (typeof window.confirm === 'function') {
      const origConfirm = window.confirm;
      window.confirm = function uxProbeConfirm(message) {
        nativeDialogCalls.push({ type: 'confirm', message: String(message ?? ''), t: Date.now() });
        return origConfirm.apply(window, arguments);
      };
    }
    if (typeof window.alert === 'function') {
      const origAlert = window.alert;
      window.alert = function uxProbeAlert(message) {
        nativeDialogCalls.push({ type: 'alert', message: String(message ?? ''), t: Date.now() });
        return origAlert.apply(window, arguments);
      };
    }
  }

  function findUxId(el) {
    if (!el || el.nodeType !== 1) return null;
    return el.closest?.('[data-ux-id]')?.getAttribute('data-ux-id') || null;
  }

  function describeEl(el) {
    if (!el || !el.tagName) return 'unknown';
    const uxId = findUxId(el);
    const tag = el.tagName.toLowerCase();
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
      : '';
    const txt = (el.innerText || el.getAttribute?.('aria-label') || el.getAttribute?.('title') || '')
      .trim().replace(/\s+/g, ' ').slice(0, 24);
    const base = `${tag}${id}${cls}${txt ? `("${txt}")` : ''}`;
    return uxId ? `[${uxId}] ${base}` : base;
  }

  function isVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest('[hidden], [aria-hidden="true"], [inert]')) return false;
    if (el.checkVisibility && !el.checkVisibility({opacityProperty:true, visibilityProperty:true})) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  }

  function isExposed(el, r) {
    const left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
    const top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
    return [0.5, 0.2, 0.8].some(f => {
      const hit = document.elementFromPoint(left + (right-left)*f, top + (bottom-top)*f);
      return hit && el.contains(hit);
    });
  }

  function measureViewport() {
    const width = window.innerWidth || document.documentElement?.clientWidth || 0;
    const height = window.innerHeight || document.documentElement?.clientHeight || 0;
    const scrollW = Math.max(
      document.documentElement?.scrollWidth || 0,
      document.body?.scrollWidth || 0
    );
    return {
      width,
      height,
      horizontalOverflowPx: Math.max(0, Math.round(scrollW - width)),
    };
  }

  // An inset action may occupy reserved padding, but never the editable text area.
  function inReservedPadding(field, action) {
    if (!field.el.matches('input:not([type]), input:is([type="text"], [type="search"], [type="url"], [type="email"], [type="tel"], [type="password"])') ||
        !action.el.matches('button, [role="button"]')) return false;
    const {left, right, top, bottom, width} = field.r;
    const r = action.r;
    if (r.left < left || r.right > right || r.top < top || r.bottom > bottom) return false;
    const style = getComputedStyle(field.el);
    const scale = width / field.el.offsetWidth;
    const start = left + scale * (parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft));
    const end = right - scale * (parseFloat(style.borderRightWidth) + parseFloat(style.paddingRight));
    return end > start && (r.right <= start || r.left >= end);
  }

  function detectHeaderOverlaps() {
    const containers = Array.from(
      document.querySelectorAll('header, nav, [role="banner"], [role="navigation"], .topbar, .navbar, .app-header')
    ).filter(isVisible);

    const interactiveSel = 'button, a[href], input:not([type="hidden"]), select, [role="button"], [role="tab"], [tabindex]:not([tabindex="-1"])';
    const seenPairs = new Set();
    const overlaps = [];
    const idMap = new WeakMap();
    let seq = 1;
    const keyOf = (el) => {
      if (!idMap.has(el)) idMap.set(el, seq++);
      return idMap.get(el);
    };

    for (const container of containers) {
      const items = Array.from(container.querySelectorAll(interactiveSel)).filter(isVisible);
      const rects = items.map((el) => ({ el, r: el.getBoundingClientRect() }));
      for (let i = 0; i < rects.length; i += 1) {
        for (let j = i + 1; j < rects.length; j += 1) {
          const a = rects[i];
          const b = rects[j];
          if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
          const ka = keyOf(a.el);
          const kb = keyOf(b.el);
          const pairKey = ka < kb ? `${ka}:${kb}` : `${kb}:${ka}`;
          if (seenPairs.has(pairKey)) continue;
          seenPairs.add(pairKey);

          const interW = Math.max(0, Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left));
          const interH = Math.max(0, Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top));
          const interArea = interW * interH;
          if (interArea <= 0) continue;
          if (inReservedPadding(a, b) || inReservedPadding(b, a)) continue;
          const minArea = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
          if (minArea <= 0) continue;
          const ratio = interArea / minArea;
          if (ratio > 0.15) {
            overlaps.push({
              a: describeEl(a.el),
              b: describeEl(b.el),
              overlapRatio: Number(ratio.toFixed(3)),
            });
            if (overlaps.length >= 20) return overlaps;
          }
        }
      }
    }
    return overlaps;
  }

  function detectUndersizedTargets() {
    const sel = 'button, a[href], [role="button"], input[type="button"], input[type="submit"], input[type="reset"]';
    const els = Array.from(document.querySelectorAll(sel));
    const results = [];
    for (const el of els) {
      if (!isVisible(el)) continue;
      const cs = getComputedStyle(el);
      // Exclude pure inline text links (e.g. prose links inside paragraphs)
      if (el.tagName === 'A' && cs.display === 'inline' && el.getAttribute('role') !== 'button') {
        continue;
      }
      const r = el.getBoundingClientRect();
      if ((r.width < 24 || r.height < 24) && isExposed(el, r)) {
        results.push({
          target: describeEl(el),
          uxId: findUxId(el),
          width: Math.round(r.width),
          height: Math.round(r.height),
        });
        if (results.length >= 20) break;
      }
    }
    return results;
  }

  function detectClippedTargets(viewportWidth) {
    const sel = 'button, a[href], [role="button"], [role="tab"], input:not([type="hidden"]), select';
    const els = Array.from(document.querySelectorAll(sel));
    const clipped = [];
    for (const el of els) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      // Check viewport edge clipping (catches overflow-x: hidden silent truncation)
      if (r.right > viewportWidth + 2 || r.left < -2) {
        clipped.push({
          target: describeEl(el),
          uxId: findUxId(el),
          overflowRightPx: Math.max(0, Math.round(r.right - viewportWidth)),
          overflowLeftPx: Math.max(0, Math.round(-r.left)),
          clippedBy: 'viewport',
        });
        if (clipped.length >= 20) break;
        continue;
      }
      // Check ancestor overflow-x: hidden/clip silent truncation
      let anc = el.parentElement;
      while (anc && anc !== document.body && anc !== document.documentElement) {
        const acs = getComputedStyle(anc);
        if (acs.overflowX === 'hidden' || acs.overflowX === 'clip') {
          const ar = anc.getBoundingClientRect();
          if (ar.width > 0 && (r.right > ar.right + 4 || r.left < ar.left - 4)) {
            clipped.push({
              target: describeEl(el),
              uxId: findUxId(el),
              overflowRightPx: Math.max(0, Math.round(r.right - ar.right)),
              overflowLeftPx: Math.max(0, Math.round(ar.left - r.left)),
              clippedBy: describeEl(anc),
            });
            break;
          }
        }
        anc = anc.parentElement;
      }
      if (clipped.length >= 20) break;
    }
    return clipped;
  }

  function getVisibleModals() {
    const raw = Array.from(
      document.querySelectorAll('[role="dialog"], [aria-modal="true"], dialog[open], .modal:not(.hidden), .modal-backdrop:not(.hidden), .lightbox:not(.hidden)')
    ).filter((el) => isVisible(el) && !el.classList.contains('hidden'));
    // Deduplicate wrapper + inner dialog pairs by keeping leaf dialog containers
    return raw.filter((el) => !raw.some((other) => other !== el && el.contains(other)));
  }

  function isScrollableContainer(el) {
    if (!isVisible(el)) return false;
    const cs = getComputedStyle(el);
    const ovY = cs.overflowY;
    if (ovY !== 'auto' && ovY !== 'scroll' && ovY !== 'overlay') return false;
    return el.scrollHeight > el.clientHeight + 8;
  }

  function detectNestedScrollInDialogs(modals) {
    const findings = [];
    for (const modal of modals) {
      const candidates = [modal, ...Array.from(modal.querySelectorAll('*'))];
      const scrollables = candidates.filter(isScrollableContainer);
      if (scrollables.length >= 2) {
        findings.push({
          dialog: describeEl(modal),
          scrollContainerCount: scrollables.length,
          containers: scrollables.slice(0, 6).map(describeEl),
        });
      }
    }
    return findings;
  }

  function collectMountedUxIds() {
    const seen = new Set();
    document.querySelectorAll('[data-ux-id]').forEach((el) => {
      const v = el.getAttribute('data-ux-id');
      if (v) seen.add(v);
    });
    return Array.from(seen);
  }

  installNativeDialogHooks();

  const api = {
    scan() {
      const viewport = measureViewport();
      const headerOverlaps = detectHeaderOverlaps();
      const undersizedTargets = detectUndersizedTargets();
      const clippedTargets = detectClippedTargets(viewport.width);
      const modals = getVisibleModals();
      const modalDepth = {
        count: modals.length,
        exceedsLimit: modals.length > 2,
        modals: modals.map(describeEl),
      };
      const nestedScrollInDialogs = detectNestedScrollInDialogs(modals);
      const mountedUxIds = collectMountedUxIds();
      const callsCopy = nativeDialogCalls.map((c) => ({ ...c }));

      return {
        viewport,
        headerOverlaps,
        undersizedTargets,
        clippedTargets,
        modalDepth,
        nestedScrollInDialogs,
        nativeDialogHooks: {
          installed: nativeHooksInstalled,
          nativeDialogCalls: callsCopy,
        },
        nativeDialogCalls: callsCopy,
        mountedUxIds,
        suggestedAssertions: {
          'empty_and_edge_state.2__no_overlap': headerOverlaps.length === 0 && viewport.horizontalOverflowPx <= 2 && clippedTargets.length === 0,
          'modal_stack.1__depth_le_2': !modalDepth.exceedsLimit,
          'inline_disclosure.2__no_nested_scroll': nestedScrollInDialogs.length === 0,
          'entity_form_modal.2__no_native_dialog': callsCopy.length === 0,
        },
      };
    },
    resetNativeDialogCalls() {
      nativeDialogCalls.length = 0;
    },
  };

  window.__uxDomProbe = api;
  return api.scan();
})();
