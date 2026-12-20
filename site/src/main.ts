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
  cleanroomStep: 0,
  attributionScope: 'control',
  atlasMode: 'map',
  quickstartTab: 'example',
  mobileMenuOpen: false,
};

const root = document.getElementById('app');

function syncDocumentMeta(): void {
  document.documentElement.lang = state.locale === 'zh' ? 'zh-CN' : 'en';
  document.title =
    state.locale === 'zh'
      ? 'ui-ux-walkthrough — 以用户之眼发现，以状态帧为证，从根因重构体验。'
      : 'ui-ux-walkthrough — See like a user. Prove with state frames. Fix at the root.';
}

function render(): void {
  if (!root) return;
  syncDocumentMeta();
  root.innerHTML = renderApp(state);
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
if (window.location.hash) {
  const anchor = document.querySelector(window.location.hash);
  anchor?.scrollIntoView();
}
