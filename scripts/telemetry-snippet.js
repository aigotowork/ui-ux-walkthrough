/**
 * Lightweight in-page UX Walkthrough Telemetry Probe.
 * Inject via browser eval before Stage 1 exploration to quantify interaction friction.
 * Usage:
 *   window.__uxTelemetry.startTask('浏览 10 张海洋图鉴产出');
 *   window.__uxTelemetry.markMoment('点击图片进入 Run 详情而非直接看大图');
 *   window.__uxTelemetry.endTask();
 *   window.__uxTelemetry.summary();
 */
(() => {
  if (window.__uxTelemetry) return window.__uxTelemetry.summary();

  const state = {
    activeTask: null,
    tasks: [],
    lastUrl: location.href,
    visibleModals: new Set(),
  };

  function findUxId(el) {
    if (!el) return null;
    const node = el.nodeType === 1 ? el : el.parentElement;
    return node?.closest?.('[data-ux-id]')?.getAttribute('data-ux-id') || null;
  }

  function describeTarget(el) {
    if (!el || !el.tagName) return 'unknown';
    const uxId = findUxId(el);
    el = el.closest('button, a[href], input, select, textarea, summary, [role="button"], [role="tab"], [role="menuitem"], [role="checkbox"], [data-ux-id]') || el;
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

  function ensureTask() {
    if (!state.activeTask) api.startTask('default-session');
    return state.activeTask;
  }

  function pushTrace(type, detail, uxId) {
    const t = ensureTask();
    if (t.trace.length < 120) {
      const entry = { t: Date.now() - t.startedAt, type, detail };
      if (uxId) entry.uxId = uxId;
      t.trace.push(entry);
    }
  }

  document.addEventListener('click', (e) => {
    const t = ensureTask();
    t.clicks += 1;
    pushTrace('click', describeTarget(e.target), findUxId(e.target));
  }, true);

  document.addEventListener('dblclick', (e) => {
    const t = ensureTask();
    t.dblclicks += 1;
    pushTrace('dblclick', describeTarget(e.target), findUxId(e.target));
  }, true);

  document.addEventListener('keydown', (e) => {
    const editable = e.target?.isContentEditable || e.target?.closest?.('input, textarea, select, [role="textbox"], [role="searchbox"], [role="combobox"]');
    if (e.isComposing || e.metaKey || e.altKey || e.ctrlKey || (editable && e.key !== 'Escape')) return;
    const k = /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : e.key;
    if (api.shortcuts.has(k) || ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Escape', ' ', 'Enter'].includes(k)) {
      const t = ensureTask();
      t.navKeys += 1;
      t.keyCounts[k] = (t.keyCounts[k] || 0) + 1;
      pushTrace('key', k === ' ' ? 'Space' : k, findUxId(e.target));
    }
  }, true);

  // Group high-frequency events per scroll surface; a burst is not a physical gesture.
  document.addEventListener('scroll', (event) => {
    const task = state.activeTask;
    if (!task) return;
    const el = event.target === document ? document.scrollingElement : event.target;
    if (!el) return;
    const previous = task.lastScroll.get(el);
    const now = performance.now();
    if (previous === undefined || now - previous > 180) {
      task.scrollBursts++;
      pushTrace('scroll', el === document.scrollingElement ? 'document' : describeTarget(el), findUxId(el));
    }
    task.lastScroll.set(el, now);
  }, {capture:true, passive:true});

  const modalObserver = new MutationObserver(() => {
    if (location.href !== state.lastUrl) {
      const t = ensureTask();
      t.routeChanges += 1;
      pushTrace('route', `${state.lastUrl} -> ${location.href}`);
      state.lastUrl = location.href;
    }
    const candidates = document.querySelectorAll('[role="dialog"], .modal-backdrop, .lightbox, dialog[open]');
    const nowVisible = new Set();
    candidates.forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.display !== 'none' && cs.visibility !== 'hidden' && !el.classList.contains('hidden')) {
        nowVisible.add(el);
        if (!state.visibleModals.has(el)) {
          const t = ensureTask();
          t.modalOpens += 1;
          pushTrace('modal_open', describeTarget(el), findUxId(el));
        }
      }
    });
    state.visibleModals = nowVisible;
  });
  modalObserver.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'open'] });

  const api = {
    shortcuts: new Set([...document.querySelectorAll('[aria-keyshortcuts], kbd')]
      .flatMap(el => (el.getAttribute('aria-keyshortcuts') || el.textContent).trim().split(/\s+/))
      .filter(key => /^[a-z]$/i.test(key)).map(key => key.toUpperCase())),
    startTask(name) {
      if (state.activeTask) api.endTask();
      state.activeTask = {
        name: name || `task-${state.tasks.length + 1}`,
        startedAt: Date.now(),
        endedAt: null,
        clicks: 0,
        dblclicks: 0,
        navKeys: 0,
        scrollBursts: 0,
        lastScroll: new WeakMap(),
        keyCounts: {},
        modalOpens: 0,
        routeChanges: 0,
        moments: [],
        trace: [],
      };
      return state.activeTask.name;
    },
    markMoment(note) {
      const t = ensureTask();
      const m = { t: Date.now() - t.startedAt, note, clicksSoFar: t.clicks, modalOpensSoFar: t.modalOpens };
      t.moments.push(m);
      return m;
    },
    endTask() {
      if (!state.activeTask) return null;
      state.activeTask.endedAt = Date.now();
      state.activeTask.elapsedMs = state.activeTask.endedAt - state.activeTask.startedAt;
      const done = state.activeTask;
      delete done.lastScroll;
      state.tasks.push(done);
      state.activeTask = null;
      return done;
    },
    summary() {
      const all = state.activeTask
        ? [...state.tasks, { ...state.activeTask, elapsedMs: Date.now() - state.activeTask.startedAt }]
        : state.tasks;
      return all.map((t) => ({
        name: t.name,
        elapsedMs: t.elapsedMs,
        clicks: t.clicks,
        dblclicks: t.dblclicks,
        navKeys: t.navKeys,
        scrollBursts: t.scrollBursts,
        keyCounts: t.keyCounts,
        modalOpens: t.modalOpens,
        routeChanges: t.routeChanges,
        moments: t.moments,
      }));
    },
    reset() {
      state.activeTask = null;
      state.tasks = [];
    },
  };

  window.__uxTelemetry = api;
  return 'ux-telemetry-ready';
})();
