import './styles/main.css';
import {
  ATLAS_MODES,
  CLEANROOM_STAGES,
  COMPARE_SCENARIOS,
  COPY,
  QUICKSTART_TABS,
} from './content/i18n.ts';
import {
  atlasDemoUrl,
  initialState,
  renderApp,
  renderComparePanel,
} from './components/renderers.ts';
import { bindMotion } from './components/motion.ts';
import { copyText, prepareCopies } from './components/clipboard.ts';

const url = new URL(location.href);
const lang = url.searchParams.get('lang');
const state = initialState(
  lang === 'zh' || lang === 'en' ? lang : /^\/zh(?:\/|$)/.test(url.pathname) ? 'zh' : 'en',
);
const root = document.querySelector<HTMLElement>('#app')!;
const html = document.documentElement;
const query = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const all = (selector: string) => root.querySelectorAll<HTMLElement>(selector);

function restoreSelections(params: URLSearchParams) {
  const scenario = COMPARE_SCENARIOS.find(s => s.id === params.get('scenario'))?.id;
  if (scenario) state.scenario = scenario;
  const stage = Number(params.get('stage')) - 1;
  if (Number.isInteger(stage) && CLEANROOM_STAGES[stage]) state.cleanroomStep = stage;
  const atlas = ATLAS_MODES.find(m => m.id === params.get('atlas'))?.id;
  if (atlas) state.atlasMode = atlas;
  const qs = QUICKSTART_TABS.find(q => q.id === params.get('qs'))?.id;
  if (qs) state.quickstartTab = qs;
}

function syncDestinations(commit = false) {
  const current = new URL(location.href);
  const params = current.searchParams;
  params.set('scenario', state.scenario);
  params.set('stage', String(state.cleanroomStep + 1));
  params.set('atlas', state.atlasMode);
  params.set('qs', state.quickstartTab);
  if (commit && current.href !== location.href) history.replaceState(history.state, '', current);

  const launch = new URL(current);
  launch.searchParams.set('qs', 'example');
  launch.hash = 'quickstart';
  query<HTMLAnchorElement>('[data-ux-id="atlas.launch.local"]').href = launch.href;

  for (const link of root.querySelectorAll<HTMLAnchorElement>('[data-lang]')) {
    const dest = new URL(current);
    dest.pathname = link.dataset.lang === 'zh' ? '/zh/' : '/';
    dest.searchParams.set('lang', link.dataset.lang!);
    link.href = dest.href;
  }
}

restoreSelections(url.searchParams);
const translated = html.lang.split('-')[0] !== state.locale;
if (
  translated ||
  !root.firstElementChild ||
  ['scenario', 'stage', 'atlas', 'qs'].some(k => url.searchParams.has(k))
) {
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
if (url.hash === '#quickstart' && url.searchParams.get('qs') === 'example') {
  query('#quickstart').focus({ preventScroll: true });
} else if (lang === state.locale && url.searchParams.has('qs')) {
  window.addEventListener('pageshow', () => {
    if (document.activeElement === anchor || document.activeElement === document.body) {
      query('.lang-btn.active').focus({ preventScroll: true });
    }
  }, { once: true });
}

function closeOutside(event: Event) {
  if (
    state.mobileMenuOpen &&
    event.target instanceof Node &&
    !drawer.contains(event.target) &&
    !toggle.contains(event.target)
  ) {
    menu(false);
  }
}
document.addEventListener('pointerdown', closeOutside);
document.addEventListener('focusin', closeOutside);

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

  const scenario = COMPARE_SCENARIOS.find(s => s.id === tab.dataset.scenario);
  if (scenario) {
    state.scenario = scenario.id;
    const panel = query('#compare-panel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.innerHTML = renderComparePanel(state);
    syncDestinations(true);
    return;
  }

  const atlas = ATLAS_MODES.find(m => m.id === tab.dataset.mode);
  if (atlas) {
    state.atlasMode = atlas.id;
    const demoSrc = atlasDemoUrl(atlas.id, state.locale);
    const embedSrc = atlasDemoUrl(atlas.id, state.locale, true);
    const iframe = query<HTMLIFrameElement>('#atlas-iframe');
    if (iframe.getAttribute('src') !== embedSrc) iframe.src = embedSrc;
    query<HTMLAnchorElement>('#atlas-open-full').href = demoSrc;
    query('#atlas-subtitle').textContent = atlas.subtitle[state.locale];
    query('#atlas-stage').setAttribute('aria-labelledby', tab.id);
    syncDestinations(true);
    return;
  }

  const qs = QUICKSTART_TABS.find(q => q.id === tab.dataset.tab);
  if (qs) {
    state.quickstartTab = qs.id;
    for (const panel of all('.term-box')) {
      panel.hidden = panel.id !== tab.getAttribute('aria-controls');
      panel.classList.toggle('active', !panel.hidden);
    }
    syncDestinations(true);
  }
}

root.addEventListener('click', event => {
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-action], .mobile-menu-btn');
  if (!target) return;
  if (target.classList.contains('mobile-menu-btn')) return menu(!state.mobileMenuOpen);
  const action = target.dataset.action;
  if (action === 'close-menu') return menu(false);
  if (action === 'set-hero-view') {
    const mode = target.dataset.heroMode === 'after' ? 'after' : 'before';
    const t = COPY[state.locale];
    const specimen = query('.hero-specimen');
    specimen.dataset.heroView = mode;
    for (const btn of all('.hero-view-btn')) {
      const active = btn.dataset.heroMode === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    const img = query<HTMLImageElement>('#hero-specimen-img');
    img.src = mode === 'after' ? '/demo/screens/f03-meta-panel-fixed.png' : '/demo/screens/f03-meta-panel.png';
    img.alt = mode === 'after' ? t.hero_after_alt : t.hero_art_alt;
    query('#hero-specimen-hotspot').hidden = mode === 'after';
    const pill = query('#hero-specimen-pill');
    pill.textContent = mode === 'after' ? t.hero_stage_tag_after : t.hero_stage_tag_before;
    pill.classList.toggle('is-pass', mode === 'after');
    pill.classList.toggle('is-fail', mode !== 'after');
    const verdict = query('#hero-specimen-verdict');
    verdict.classList.toggle('is-pass', mode === 'after');
    verdict.classList.toggle('is-fail', mode !== 'after');
    verdict.querySelector('span:last-child')!.textContent = mode === 'after' ? t.hero_stage_verdict_after : t.hero_stage_verdict_before;
    return;
  }
  if (action === 'set-scenario' || action === 'set-atlas' || action === 'set-qs') return selectTab(target);
  if (action === 'set-stage') {
    showStage(Number(target.dataset.step));
    syncDestinations(true);
    return;
  }
  if (action === 'copy-text') return void copyText(target as HTMLButtonElement, state.locale);
});

root.addEventListener('keydown', event => {
  if (event.key === 'Escape' && state.mobileMenuOpen) {
    menu(false);
    toggle.focus();
    return;
  }
  const tab = (event.target as HTMLElement).closest<HTMLElement>('[role=tab]');
  if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const tabs = [...tab.parentElement!.querySelectorAll<HTMLElement>('[role=tab]')];
  const index = tabs.indexOf(tab);
  const next = event.key === 'Home' ? 0
    : event.key === 'End' ? tabs.length - 1
    : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  event.preventDefault();
  tabs[next].focus();
  selectTab(tabs[next]);
});

bindMotion(root);
