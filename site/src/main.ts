import './styles/main.css';
import { COPY } from './content/i18n.ts';
import type { AtlasModeId, AttributionScope, Locale, QuickstartTabId } from './content/types.ts';
import { renderApp, type AppState } from './components/renderers.ts';

function detectInitialLocale(): Locale {
  const params = new URLSearchParams(window.location.search);
  const q = params.get('lang');
  if (q === 'zh' || q === 'en') return q;
  const saved = window.localStorage.getItem('uxw-lang');
  if (saved === 'zh' || saved === 'en') return saved;
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

const state: AppState = {
  locale: detectInitialLocale(),
  lensSplit: 52,
  cleanroomStep: 0,
  attributionScope: 'scene',
  atlasMode: 'map',
  quickstartTab: 'example',
  mobileMenuOpen: false,
};

const root = document.getElementById('app');
let revealObserver: IntersectionObserver | null = null;

function syncDocumentMeta(): void {
  document.documentElement.lang = state.locale === 'zh' ? 'zh-CN' : 'en';
  document.title =
    state.locale === 'zh'
      ? 'ui-ux-walkthrough — 以用户之眼发现，以状态帧为证，从根因重构体验。'
      : 'ui-ux-walkthrough — See like a user. Prove with state frames. Fix at the root.';
}

function observeReveals(): void {
  revealObserver?.disconnect();
  const els = document.querySelectorAll<HTMLElement>('.reveal');
  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  revealObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver?.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
  );
  els.forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.95) {
      el.classList.add('is-visible');
    } else {
      revealObserver?.observe(el);
    }
  });
}

function bindHeroTilt(): void {
  const stage = document.querySelector<HTMLElement>('[data-tilt-stage]');
  const target = document.querySelector<HTMLElement>('[data-tilt-target]');
  if (!stage || !target) return;
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    target.style.setProperty('--rx', `${(-ny * 6).toFixed(2)}deg`);
    target.style.setProperty('--ry', `${(nx * 7).toFixed(2)}deg`);
  });
  stage.addEventListener('pointerleave', () => {
    target.style.setProperty('--rx', '0deg');
    target.style.setProperty('--ry', '0deg');
  });
}

function bindLensDrag(): void {
  const stage = document.querySelector<HTMLElement>('[data-lens-stage]');
  if (!stage) return;
  let dragging = false;
  const update = (clientX: number): void => {
    const r = stage.getBoundingClientRect();
    const pct = Math.max(8, Math.min(92, ((clientX - r.left) / r.width) * 100));
    state.lensSplit = Math.round(pct);
    stage.style.setProperty('--split', `${state.lensSplit}%`);
  };
  stage.addEventListener('pointerdown', (e) => {
    dragging = true;
    stage.setPointerCapture(e.pointerId);
    update(e.clientX);
  });
  stage.addEventListener('pointermove', (e) => {
    if (dragging) update(e.clientX);
  });
  const stop = (): void => { dragging = false; };
  stage.addEventListener('pointerup', stop);
  stage.addEventListener('pointercancel', stop);
}

function bindMagnetic(): void {
  document.querySelectorAll<HTMLElement>('.magnetic').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * 0.14;
      const dy = (e.clientY - (r.top + r.height / 2)) * 0.14;
      el.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    });
    el.addEventListener('pointerleave', () => {
      el.style.transform = '';
    });
  });
}

function render(): void {
  if (!root) return;
  syncDocumentMeta();
  root.innerHTML = renderApp(state);
  observeReveals();
  bindHeroTilt();
  bindLensDrag();
  bindMagnetic();
}

async function copyToClipboard(text: string, btn: HTMLButtonElement): Promise<void> {
  const t = COPY[state.locale];
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  btn.classList.add('copied');
  btn.textContent = `${t.copied_btn} ✓`;
  window.setTimeout(() => {
    if (btn.isConnected) {
      btn.classList.remove('copied');
      btn.textContent = t.copy_btn;
    }
  }, 1800);
}

// Ambient pointer spotlight & scroll progress
window.addEventListener(
  'pointermove',
  (e) => {
    document.documentElement.style.setProperty('--mx', `${e.clientX}px`);
    document.documentElement.style.setProperty('--my', `${e.clientY}px`);
    document.documentElement.style.setProperty('--cursor-on', '1');
  },
  { passive: true }
);

const syncScrollProgress = (): void => {
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const pct = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
  document.documentElement.style.setProperty('--scroll-pct', `${pct.toFixed(2)}%`);
};
window.addEventListener('scroll', syncScrollProgress, { passive: true });

root?.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
  if (!target) return;
  const action = target.dataset.action;

  if (action === 'set-lang') {
    const lang = target.dataset.lang as Locale | undefined;
    if (lang === 'en' || lang === 'zh') {
      state.locale = lang;
      window.localStorage.setItem('uxw-lang', lang);
      render();
    }
    return;
  }

  if (action === 'toggle-menu') {
    state.mobileMenuOpen = !state.mobileMenuOpen;
    render();
    return;
  }

  if (action === 'close-menu') {
    if (state.mobileMenuOpen) {
      state.mobileMenuOpen = false;
      render();
    }
    return;
  }

  if (action === 'set-lens') {
    const split = Number(target.dataset.split);
    if (!Number.isNaN(split)) {
      state.lensSplit = split;
      render();
    }
    return;
  }

  if (action === 'set-stage') {
    const step = Number(target.dataset.step);
    if (!Number.isNaN(step)) {
      state.cleanroomStep = step;
      render();
    }
    return;
  }

  if (action === 'set-scope') {
    const scope = target.dataset.scope as AttributionScope | undefined;
    if (scope === 'control' || scope === 'component' || scope === 'scene') {
      state.attributionScope = scope;
      render();
    }
    return;
  }

  if (action === 'set-atlas') {
    const mode = target.dataset.mode as AtlasModeId | undefined;
    if (mode === 'map' || mode === 'studio' || mode === 'issues' || mode === 'diff') {
      state.atlasMode = mode;
      render();
    }
    return;
  }

  if (action === 'set-qs') {
    const tab = target.dataset.tab as QuickstartTabId | undefined;
    if (tab === 'cli' || tab === 'example' || tab === 'skill') {
      state.quickstartTab = tab;
      render();
    }
    return;
  }

  if (action === 'copy-text' && target instanceof HTMLButtonElement) {
    const text = target.dataset.copy || '';
    void copyToClipboard(text, target);
  }
});

render();
syncScrollProgress();
if (window.location.hash) {
  const anchor = document.querySelector(window.location.hash);
  anchor?.scrollIntoView();
}
