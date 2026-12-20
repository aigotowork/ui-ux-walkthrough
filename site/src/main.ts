import './styles/main.css';
import { ATLAS_MODES, ATTRIBUTION_CASES, CLEANROOM_STAGES, COPY, QUICKSTART_TABS } from './content/i18n.ts';
import { initialState, renderApp, renderAtlas, renderInspector } from './components/renderers.ts';
import { bindMotion } from './components/motion.ts';
import { copyText, prepareCopies } from './components/clipboard.ts';

const url = new URL(location.href);
const lang = url.searchParams.get('lang');
const state = initialState(lang === 'zh' || lang === 'en' ? lang : /^\/zh(?:\/|$)/.test(url.pathname) ? 'zh' : 'en');
const root = document.querySelector<HTMLElement>('#app')!;
const html = document.documentElement;
const query = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const all = (selector: string) => root.querySelectorAll<HTMLElement>(selector);

function restoreSelections(params: URLSearchParams) {
  const lens = params.get('lens');
  if (lens && /^\d{1,3}$/.test(lens) && Number(lens) <= 100) state.lensSplit = Number(lens);
  const stage = Number(params.get('stage')) - 1;
  if (Number.isInteger(stage) && CLEANROOM_STAGES[stage]) state.cleanroomStep = stage;
  state.attributionScope = ATTRIBUTION_CASES.find(c => c.scope === params.get('scope'))?.scope ?? null;
  state.atlasMode = ATLAS_MODES.find(m => m.id === params.get('atlas'))?.id ?? state.atlasMode;
  state.quickstartTab = QUICKSTART_TABS.find(q => q.id === params.get('qs'))?.id ?? state.quickstartTab;
}

function syncDestinations(commit = false) {
  const current = new URL(location.href);
  const params = current.searchParams;
  params.set('lens', String(state.lensSplit));
  params.set('stage', String(state.cleanroomStep + 1));
  params.set('atlas', state.atlasMode);
  params.set('qs', state.quickstartTab);
  if (state.attributionScope) params.set('scope', state.attributionScope);
  else params.delete('scope');
  if (commit && current.href !== location.href) history.replaceState(history.state, '', current);
  const launch = new URL(current);
  launch.searchParams.set('qs', 'example');
  launch.hash = 'quickstart';
  query<HTMLAnchorElement>('[data-ux-id="inspect.specimen.start"]').href = launch.href;
  for (const link of root.querySelectorAll<HTMLAnchorElement>('[data-lang]')) {
    const dest = new URL(current);
    dest.pathname = link.dataset.lang === 'zh' ? '/zh/' : '/';
    dest.searchParams.set('lang', link.dataset.lang!);
    link.href = dest.href;
  }
}

restoreSelections(url.searchParams);
const translated = html.lang.split('-')[0] !== state.locale;
if (translated || !root.firstElementChild || ['lens', 'scope', 'stage', 'atlas', 'qs'].some(k => url.searchParams.has(k))) {
  root.innerHTML = renderApp(state);
}
if (translated) {
  html.lang = state.locale === 'zh' ? 'zh-CN' : 'en';
  const t = COPY[state.locale];
  document.title = `ui-ux-walkthrough — ${t.footer_tagline}`;
  document.querySelector('meta[name="description"]')?.setAttribute('content', t.hero_sub);
}
prepareCopies(root, state.locale);
html.classList.add('js');
const header = query('.site-header');
const drawer = query('.mobile-drawer');
const toggle = query('.mobile-menu-btn');
function menu(open: boolean) {
  state.mobileMenuOpen = open;
  drawer.classList.toggle('open', open);
  drawer.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
  toggle.textContent = open ? '✕' : '☰';
}
function measureHeader() {
  if (!toggle.getClientRects().length && state.mobileMenuOpen) menu(false);
  html.style.setProperty('--header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
}
menu(false);
measureHeader();
new ResizeObserver(measureHeader).observe(header);
window.addEventListener('resize', measureHeader);
window.addEventListener('hashchange', () => syncDestinations());
syncDestinations();
const anchor = document.getElementById(url.hash.slice(1));
if (anchor?.matches('main, section')) anchor.scrollIntoView({ behavior: 'instant' });
if (url.hash === '#quickstart' && state.quickstartTab === 'example') {
  query('#quickstart').focus({ preventScroll: true });
} else if (lang === state.locale && url.searchParams.has('qs')) {
  // Native fragment navigation focuses the section after DOMContentLoaded.
  window.addEventListener('pageshow', () => {
    if (document.activeElement === anchor || document.activeElement === document.body) {
      query('.lang-btn.active').focus({ preventScroll: true });
    }
  }, { once: true });
}

function closeOutside(event: Event) {
  if (state.mobileMenuOpen && event.target instanceof Node && !drawer.contains(event.target) && !toggle.contains(event.target)) menu(false);
}
document.addEventListener('pointerdown', closeOutside);
document.addEventListener('focusin', closeOutside);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && state.mobileMenuOpen) {
    menu(false);
    toggle.focus();
  }
});

const range = query<HTMLInputElement>('.lens-range');
const lens = query('[data-lens-stage]');
function split(value: number) {
  range.valueAsNumber = value;
  query('.lens-shell').classList.toggle('legacy-only', value < 50);
  query('.lens-shell').classList.toggle('all-targets', value === 100);
  range.setAttribute('aria-valuetext', `${value}%`);
  query('.lens-shell').style.setProperty('--split', `${value}%`);
  for (const preset of all('.lens-preset')) {
    const active = Number(preset.dataset.split) === value;
    preset.classList.toggle('active', active);
    preset.setAttribute('aria-pressed', String(active));
  }
}
split(state.lensSplit);
range.addEventListener('input', () => split(range.valueAsNumber));
range.addEventListener('change', () => {
  state.lensSplit = range.valueAsNumber;
  syncDestinations(true);
});

// Touch starts on the stage, not the range track: a vertical pan must never seek.
let gesture: { id: number; x: number; y: number; direction: 'pending' | 'pan' | 'seek' } | undefined;
function position(x: number) {
  const rect = lens.getBoundingClientRect();
  return Math.round(Math.max(0, Math.min(1, (x - rect.left) / rect.width)) * 100);
}
lens.addEventListener('pointerdown', e => {
  if (e.target === range || !e.isPrimary || e.button !== 0) return;
  gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, direction: 'pending' };
  lens.setPointerCapture(e.pointerId);
});
lens.addEventListener('pointermove', e => {
  if (gesture?.id !== e.pointerId) return;
  const dx = Math.abs(e.clientX - gesture.x), dy = Math.abs(e.clientY - gesture.y);
  if (gesture.direction === 'pending' && Math.max(dx, dy) >= 8) gesture.direction = dx > dy ? 'seek' : 'pan';
  if (gesture.direction === 'seek') split(position(e.clientX));
});
lens.addEventListener('pointerup', e => {
  if (gesture?.id !== e.pointerId) return;
  if (gesture.direction !== 'pan') {
    state.lensSplit = position(e.clientX);
    split(state.lensSplit);
    syncDestinations(true);
  }
  gesture = undefined;
});
lens.addEventListener('lostpointercapture', e => {
  if (gesture?.id !== e.pointerId) return;
  gesture = undefined;
  split(state.lensSplit);
});

// Resolve the demonstration against the rendered controls, including the overlap.
const pair = query('.tap-pair');
const details = query<HTMLButtonElement>('.tap-details');
const minus = query<HTMLButtonElement>('.tap-minus');
const photo = query('.lens-photo');
const result = query('.tap-result');
const labels = COPY[state.locale];
let zoom = 100;
function showTap(button: HTMLButtonElement, x: number, replay: boolean) {
  const opened = button === details && (replay || details.getAttribute('aria-expanded') !== 'true');
  details.setAttribute('aria-expanded', String(opened));
  query('.lens-photo span').hidden = !opened;
  if (replay) zoom = 100;
  if (button !== details) zoom = Math.min(150, Math.max(50, zoom + (button === minus ? -10 : 10)));
  pair.querySelector('output')!.textContent = `${zoom}%`;
  photo.style.setProperty('--zoom', String(zoom / 100));
  const dot = query('.tap-dot');
  dot.hidden = false;
  const bounds = button.getBoundingClientRect();
  dot.style.left = `calc(${button === details ? 'var(--detail)' : button === minus ? 'var(--detail) - var(--overlap)' : '100%'} + ${x - (button === minus ? bounds.left : bounds.right)}px)`;
  const missed = button === minus && x < details.getBoundingClientRect().right;
  result.classList.toggle('missed', missed);
  result.textContent = missed ? labels.lens_missed : button !== details ? `${labels.lens_zoom} · ${zoom}%`
    : opened ? labels.lens_opened : (state.locale === 'zh' ? '已收起图片信息。' : 'Image details closed.');
}
for (const button of pair.querySelectorAll('button')) {
  button.addEventListener('click', event => {
    const rect = button.getBoundingClientRect();
    showTap(button, event.detail ? event.clientX : rect.left + rect.width / 2, false);
  });
}
for (const option of all('[data-tap]')) {
  option.addEventListener('click', () => {
    const rect = details.getBoundingClientRect();
    const x = option.dataset.tap === 'center' ? rect.left + rect.width / 2 : rect.right - 4;
    const hit = [...pair.querySelectorAll('button')].reverse().find(button => {
      const bounds = button.getBoundingClientRect();
      return x >= bounds.left && x < bounds.right;
    });
    if (hit) showTap(hit, x, true);
  });
}

function inspect(pin?: HTMLElement, lock = false) {
  const before = state.preview ?? state.attributionScope;
  const scope = ATTRIBUTION_CASES.find(c => c.scope === pin?.dataset.scope)?.scope ?? null;
  if (lock) state.attributionScope = scope;
  state.preview = lock ? null : scope;
  const current = state.preview ?? state.attributionScope;
  for (const button of all('.optical-pin')) {
    button.classList.toggle('active', button.dataset.scope === current);
    button.setAttribute('aria-pressed', String(button.dataset.scope === state.attributionScope));
  }
  if (before !== current) {
    const inspector = query('#inspector');
    inspector.innerHTML = renderInspector(state);
    prepareCopies(inspector, state.locale);
  }
}
const board = query('.pinboard-grid');
board.addEventListener('focusin', event => {
  if (event.target instanceof HTMLElement && event.target.matches('.optical-pin')) inspect(event.target);
});
board.addEventListener('focusout', event => {
  if (!(event.relatedTarget instanceof Node && board.contains(event.relatedTarget))) inspect();
});

function showStage(step: number) {
  state.cleanroomStep = step;
  for (const row of all('.stage-row')) {
    const active = Number(row.dataset.step) === step;
    row.classList.toggle('active', active);
    row.setAttribute('aria-expanded', String(active));
    row.setAttribute('aria-disabled', String(active));
    row.querySelector<HTMLElement>('.stage-detail')!.hidden = !active;
  }
}
showStage(state.cleanroomStep);

function selectTab(tab: HTMLElement) {
  for (const item of tab.parentElement!.querySelectorAll<HTMLElement>('[role=tab]')) {
    const selected = item === tab;
    item.classList.toggle('active', selected);
    item.tabIndex = selected ? 0 : -1;
    item.setAttribute('aria-selected', String(selected));
  }
  const mode = ATLAS_MODES.find(m => m.id === tab.dataset.mode);
  if (mode) {
    state.atlasMode = mode.id;
    const panel = query('#atlas-panel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.innerHTML = renderAtlas(state);
  } else {
    state.quickstartTab = QUICKSTART_TABS.find(q => q.id === tab.dataset.tab)!.id;
    for (const panel of all('.term-box')) {
      panel.hidden = panel.id !== tab.getAttribute('aria-controls');
      panel.classList.toggle('active', !panel.hidden);
    }
  }
}
selectTab(query('.qs-tab.active'));
root.addEventListener('keydown', event => {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement)) return;
  const group = target.closest('[role=tablist], .pinboard-canvas, .stage-list, .lens-presets');
  if (!group || event.altKey || event.metaKey || event.ctrlKey) return;
  const buttons = [...group.querySelectorAll('button')];
  const i = buttons.indexOf(target);
  const positions: Record<string, number> = { Home: 0, End: buttons.length - 1, ArrowLeft: i - 1, ArrowRight: i + 1, ArrowDown: i + 1, ArrowUp: i - 1 };
  if (!Object.hasOwn(positions, event.key)) return;
  event.preventDefault();
  const next = buttons[(positions[event.key] + buttons.length) % buttons.length];
  next.focus();
  if (!next.matches('.optical-pin')) next.click();
});

root.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return;
  const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
  if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    menu(false);
    document.getElementById(link.hash.slice(1))?.focus({ preventScroll: true });
  }
  const target = event.target.closest<HTMLElement>('[data-action]');
  if (!target) return;
  switch (target.dataset.action) {
    case 'toggle-menu': menu(!state.mobileMenuOpen); break;
    case 'close-menu': menu(false); break;
    case 'set-lens': state.lensSplit = Number(target.dataset.split); split(state.lensSplit); break;
    case 'set-stage': showStage(Number(target.dataset.step)); break;
    case 'set-scope': inspect(target, true); break;
    case 'set-atlas': case 'set-qs': selectTab(target); break;
    case 'copy-text':
      if (target instanceof HTMLButtonElement) void copyText(target, state.locale);
      break;
    default: return;
  }
  syncDestinations(true);
});
bindMotion(root);
