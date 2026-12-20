import { h, mount, imgUrl, IS_EN, IS_EMBED } from './ui.js';
import { localizeViewer } from './i18n.js';
import { AtlasStore } from './store.js';
import { renderMap, renderMapCanvas, renderSearchDropdown, drawMapEdges } from './view-map.js';
import { renderGuideBanner, renderStudio, renderStudioTree } from './view-studio.js';
import { renderJourneys, renderAudit, renderAuditUxList } from './view-analysis.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const SHORTCUTS = [
  ['1', '切换到「产品地图」查看全局交互流转与集群生态'],
  ['2', '切换到「实景与导览」查看页面截图、热区与操作演练'],
  ['3', '切换到「体验轨迹」逐帧回放 I/P/T 状态与用户心智'],
  ['4', '进入「对照与体检」（自动切到架构审查视角）'],
  ['[ / ]', '在「体验导览」与「架构审查」双视角间切换'],
  ['← / →', '导览切图 / 轨迹切帧 / 地图按顺序浏览场景'],
  ['Enter', '地图模式下进入当前选中场景的实景解剖'],
  ['/', '在产品地图中快速聚焦场景搜索框'],
  ['Esc', '逐层退出：全屏看图 → 帮助弹窗 → 选中热区 → 导览 → 地图'],
];

let store = null;

/* ===== Shell Chrome Renderers ===== */

function renderChrome(st) {
  document.body.dataset.lens = st.lens;
  document.body.dataset.mode = st.mode;

  $('#appTitle').textContent = st.graph.app_name || 'UX Atlas';
  $('#appSnapshot').textContent = st.graph.data_snapshot || `${st.scenes.length} 场景`;

  const cov = st.val.coverage || {};
  const warnCount = (st.val.warnings_detail || []).length;
  $('#coverageText').textContent = `${cov.coverage_pct ?? 0}% · ${warnCount} 告警`;
  $('#coveragePill').classList.toggle('has-warn', warnCount > 0);

  for (const tab of $$('.mode-tab')) {
    const active = tab.dataset.mode === st.mode;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  }
  for (const btn of $$('.lens-btn')) {
    const active = btn.dataset.lens === st.lens;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }

  $('#paneMap').classList.toggle('hidden', st.mode !== 'map');
  $('#paneStudio').classList.toggle('hidden', st.mode !== 'studio');
  $('#paneJourneys').classList.toggle('hidden', st.mode !== 'journeys');
  $('#paneAudit').classList.toggle('hidden', st.mode !== 'audit');
}

function renderLightbox(st) {
  const lb = st.lightbox;
  const root = $('#lightbox');
  if (!lb) {
    root.classList.add('hidden');
    $('.app-shell').inert = false;
    return;
  }
  root.classList.remove('hidden');
  $('.app-shell').inert = true;
  $('#lightboxCaption').textContent = lb.title || '';
  $('#lightboxSub').textContent = lb.sub || '';

  const stage = $('#lightboxStage');
  const img = $('#lightboxImg');
  stage.classList.toggle('actual', Boolean(lb.actual));
  const nextSrc = imgUrl(lb.src);
  if (img.getAttribute('src') !== nextSrc) img.src = nextSrc;

  const fBox = $('#lightboxFocus');
  if (lb.focusBox) {
    const [x, y, w, hVal] = lb.focusBox;
    fBox.classList.remove('hidden');
    Object.assign(fBox.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${hVal * 100}%` });
    mount(fBox, lb.focusLabel ? h('span', { className: 'lightbox-focus-label' }, lb.focusLabel) : null);
  } else {
    fBox.classList.add('hidden');
    mount(fBox);
  }

  $('#lbPrev').classList.toggle('hidden', !lb.isQueue);
  $('#lbNext').classList.toggle('hidden', !lb.isQueue);
  $('#lbPrev').disabled = !lb.hasPrev;
  $('#lbNext').disabled = !lb.hasNext;
  $('#lbActual').classList.toggle('active', Boolean(lb.actual));
  $('#lbClose').focus();

  if (lb.actual && lb.focusBox) {
    img.decode().then(() => {
      if (!st.lightbox) return;
      const [x, y, w, hVal] = lb.focusBox;
      stage.scrollTo((x + w / 2) * img.width - stage.clientWidth / 2, (y + hVal / 2) * img.height - stage.clientHeight / 2);
    }).catch(() => {});
  }
}

function renderHelp(st) {
  const modal = $('#helpModal');
  modal.classList.toggle('hidden', !st.helpOpen);
  if (st.helpOpen) {
    mount(
      $('#helpBody'),
      h('div', { className: 'shortcut-grid' }, SHORTCUTS.flatMap(([k, desc]) => [h('kbd', null, k), h('span', null, desc)]))
    );
  }
}

function renderToast(st) {
  const el = $('#toast');
  el.textContent = st.toastMsg;
  el.classList.toggle('hidden', !st.toastMsg);
}

function syncUrlHash(st) {
  const next = st.toHash();
  if (location.hash !== next) {
    history.replaceState(null, '', next || location.pathname + location.search);
  }
}

function renderScope(st, scope) {
  if (scope === 'toast') return renderToast(st);
  if (scope === 'lightbox') return renderLightbox(st);
  if (scope === 'help') return renderHelp(st);
  if (scope === 'map-edges') return st.mode === 'map' && drawMapEdges(st);
  if (scope === 'map-canvas') return st.mode === 'map' && renderMapCanvas(st);
  if (scope === 'map-search') {
    if (st.mode === 'map') {
      renderSearchDropdown(st);
      renderMapCanvas(st);
    }
    return;
  }
  if (scope === 'studio-rail') return st.mode === 'studio' && renderStudioTree(st);
  if (scope === 'audit-ux') return st.mode === 'audit' && renderAuditUxList(st);

  renderChrome(st);
  renderGuideBanner(st);
  renderLightbox(st);
  renderHelp(st);
  renderToast(st);
  syncUrlHash(st);

  if (st.mode === 'map') renderMap(st);
  else if (st.mode === 'studio') renderStudio(st);
  else if (st.mode === 'journeys') renderJourneys(st);
  else if (st.mode === 'audit') renderAudit(st);
  if (IS_EN) localizeViewer(document.body);
}

if (IS_EMBED) document.documentElement.classList.add('is-embed');
if (IS_EN) {
  document.documentElement.lang = 'en';
  localizeViewer(document.body);
}

/* ===== Bootstrap & Static Shell Bindings ===== */

const STATIC_DATA_URL = new URLSearchParams(location.search).get('data') || '';

async function boot() {
  $('#btnReload').disabled = true;
  try {
    const resp = await fetch(STATIC_DATA_URL || '/api/atlas', { cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    if (!store) {
      store = new AtlasStore(data);
      store.applyHash(location.hash);
      store.subscribe((scope) => renderScope(store, scope));
    } else {
      store.loadPayload(data);
    }
    renderScope(store, 'all');
  } catch (err) {
    mount(
      $('#mapClusters'),
      h(
        'div', { className: 'empty-stage', style: { margin: 'auto' } },
        h('h4', null, '图谱加载失败'),
        h('p', null, err.message),
        h('button', { className: 'pill-btn primary', onClick: () => location.reload() }, '重试')
      )
    );
  } finally {
    $('#btnReload').disabled = false;
  }
}

$$('.mode-tab').forEach((tab) => tab.addEventListener('click', () => store?.setMode(tab.dataset.mode)));
$$('.lens-btn').forEach((btn) => btn.addEventListener('click', () => store?.setLens(btn.dataset.lens)));
$('#coveragePill').addEventListener('click', () => store?.setMode('audit'));
$('#btnReload').addEventListener('click', boot);
$('#btnHelp').addEventListener('click', () => store?.setHelpOpen(true));
$('#btnCloseHelp').addEventListener('click', () => store?.setHelpOpen(false));
$('#helpModal').addEventListener('click', (e) => { if (e.target === $('#helpModal')) store?.setHelpOpen(false); });

$('#lbClose').addEventListener('click', () => store?.closeLightbox());
$('#lbPrev').addEventListener('click', () => store?.lightbox?.onPrev?.());
$('#lbNext').addEventListener('click', () => store?.lightbox?.onNext?.());
$('#lbActual').addEventListener('click', () => store?.toggleLightboxActual());
$('#lightboxImg').addEventListener('click', () => store?.toggleLightboxActual());

window.addEventListener('resize', () => { if (store?.mode === 'map') drawMapEdges(store); });
window.addEventListener('hashchange', () => {
  if (!store) return;
  store.applyHash(location.hash);
  renderScope(store, 'all');
});

document.addEventListener('keydown', (e) => {
  if (!store || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
    if (e.key === 'Escape') e.target.blur();
    return;
  }

  if (e.key === 'Escape') {
    e.preventDefault();
    if (store.lightbox) return store.closeLightbox();
    if (store.helpOpen) return store.setHelpOpen(false);
    if (store.selectedCompId) return store.clearComp();
    if (store.activeFlowIdx !== null) return store.endFlow();
    if (store.mode !== 'map') return store.setMode('map');
    return;
  }

  if (store.lightbox) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); store.lightbox.onPrev?.(); }
    if (e.key === 'ArrowRight') { e.preventDefault(); store.lightbox.onNext?.(); }
    return;
  }

  const modeKeys = { '1': 'map', '2': 'studio', '3': 'journeys', '4': 'audit' };
  if (modeKeys[e.key]) { e.preventDefault(); return store.setMode(modeKeys[e.key]); }
  if (e.key === '?') { e.preventDefault(); return store.setHelpOpen(!store.helpOpen); }
  if (e.key === '[') { e.preventDefault(); return store.setLens('guide'); }
  if (e.key === ']') { e.preventDefault(); return store.setLens('audit'); }
  if (e.key.toLowerCase() === 'r') { e.preventDefault(); return boot(); }

  if (store.mode === 'map') {
    if (e.key === '/') {
      e.preventDefault();
      if (store.mapRailCollapsed) store.toggleMapRail();
      $('#mapSearchInput')?.focus();
      return;
    }
    if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      $('#mapViewport')?.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      return;
    }
    if (e.key === 'Enter') { e.preventDefault(); return store.setMode('studio'); }
    if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const delta = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
      const idx = store.scenes.findIndex((s) => s.id === store.selectedSceneId);
      const next = store.scenes[idx + delta];
      if (next) store.selectScene(next.id);
    }
    return;
  }

  if (store.mode === 'studio') {
    const ex = store.currentExample;
    if (ex) {
      const lower = e.key.toLowerCase();
      if (ex.advance_key && lower === ex.advance_key.toLowerCase()) { e.preventDefault(); return store.seekFlowStep(store.flowStepIdx + 1); }
      if (ex.back_key && lower === ex.back_key.toLowerCase()) { e.preventDefault(); return store.seekFlowStep(store.flowStepIdx - 1); }
      if (ex.images.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        store.stepSlide(e.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
    }
    if (store.activeFlowIdx !== null && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      store.seekFlowStep(store.flowStepIdx + (e.key === 'ArrowLeft' ? -1 : 1));
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const idx = store.scenes.findIndex((s) => s.id === store.selectedSceneId);
      const next = store.scenes[idx + (e.key === 'ArrowRight' ? 1 : -1)];
      if (next) store.selectScene(next.id);
    }
    return;
  }

  if (store.mode === 'journeys' && store.journeysSubTab === 'replay') {
    if (e.key === 'ArrowRight') { e.preventDefault(); store.stepFrame(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); store.stepFrame(-1); }
  }
});

boot();
