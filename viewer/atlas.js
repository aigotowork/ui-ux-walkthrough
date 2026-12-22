import { h, mount, imgUrl, setActiveProject, IS_EN, IS_EMBED } from './ui.js';
import { localizeViewer, localizeDemoZh } from './i18n.js';
import { AtlasStore } from './store.js';
import { renderMap, renderMapCanvas, renderSearchDropdown, drawMapEdges } from './view-map.js';
import { renderGuideBanner, renderStudio, renderStudioTree } from './view-studio.js';
import { renderJourneys, renderAudit, renderAuditUxList } from './view-analysis.js';
import { renderProbes } from './view-probes.js';
import { renderVisualDiff } from './view-visual-diff.js';
import { renderReviews } from './view-reviews.js';
import { renderFlywheel } from './view-flywheel.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const SPACE_SUBVIEWS = {
  explore: [
    { mode: 'map', label: '产品地图', key: '1' },
    { mode: 'studio', label: '实景与导览', key: '2' },
    { mode: 'journeys', label: '体验轨迹', key: '3' },
  ],
  decide: [],
  evolve: [
    { mode: 'audit', label: '对照与体检', key: '4' },
    { mode: 'probes', label: '机器探针', key: '5', badgeId: 'probes' },
    { mode: 'visual-diff', label: '视觉基准', key: '6', badgeId: 'visual-diff' },
    { mode: 'flywheel', label: '经验库与 PRD', key: '8' },
  ],
};

const SHORTCUTS = [
  ['1 / 2 / 3', '空间 01「产品与旅程」：地图 / 实景 / 体验轨迹'],
  ['7', '空间 02「评审与决策」：多 Agent 评审、内联证据与人工裁决'],
  ['4 / 5 / 6 / 8', '空间 03「演进与经验库」：语义对照 / 机器探针 / 视觉基准 / 经验飞轮'],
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

  const switcher = $('#projectSwitcher');
  if (switcher) {
    if (st.projects.length > 1) {
      switcher.classList.remove('hidden');
      const sig = st.projects.map((p) => `${p.id}:${p.name}`).join('|');
      if (switcher.dataset.sig !== sig) {
        mount(
          switcher,
          st.projects.map((p) => h(
            'option',
            { value: p.id, selected: p.id === st.activeProjectId },
            p.name && p.name !== p.id ? `${p.name} (${p.id})` : p.id
          ))
        );
        switcher.dataset.sig = sig;
      }
      if (st.activeProjectId && switcher.value !== st.activeProjectId) {
        switcher.value = st.activeProjectId;
      }
    } else {
      switcher.classList.add('hidden');
    }
  }

  const cov = st.val.coverage || {};
  const warnCount = (st.val.warnings_detail || []).length;
  $('#coverageText').textContent = `${cov.coverage_pct ?? 0}% · ${warnCount} 告警`;
  $('#coveragePill').classList.toggle('has-warn', warnCount > 0);

  for (const tab of $$('.space-tab')) {
    const active = tab.dataset.space === st.space;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  }
  for (const btn of $$('.lens-btn')) {
    const active = btn.dataset.lens === st.lens;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }

  const subnav = $('#spaceSubnav');
  if (subnav) {
    const items = SPACE_SUBVIEWS[st.space] || [];
    if (!items.length) {
      subnav.classList.add('hidden');
      mount(subnav);
    } else {
      subnav.classList.remove('hidden');
      mount(
        subnav,
        h(
          'div',
          { className: 'space-subnav-list', role: 'tablist', 'aria-label': '空间子视图切换' },
          ...items.map((it) => {
            const active = st.mode === it.mode;
            let badgeNode = null;
            if (it.badgeId === 'probes' && st.probes.length > 0) {
              const hd = st.totalProbeHardDefects;
              const adv = st.totalProbeAdvisory;
              badgeNode = h('span', { className: `tab-badge ${hd > 0 ? 'err' : (adv > 0 ? 'warn' : 'ok')}` }, hd > 0 ? String(hd) : String(adv));
            } else if (it.badgeId === 'visual-diff' && st.visualDiffs.length > 0) {
              badgeNode = h('span', { className: 'tab-badge accent' }, String(st.totalVisualComparable));
            }
            return h(
              'button',
              {
                className: `subnav-tab${active ? ' active' : ''}`,
                role: 'tab',
                'aria-selected': String(active),
                'data-mode': it.mode,
                onClick: () => st.setMode(it.mode),
              },
              h('span', null, it.label),
              badgeNode
            );
          })
        )
      );
    }
  }

  $('#paneMap').classList.toggle('hidden', st.mode !== 'map');
  $('#paneStudio').classList.toggle('hidden', st.mode !== 'studio');
  $('#paneJourneys').classList.toggle('hidden', st.mode !== 'journeys');
  $('#paneAudit').classList.toggle('hidden', st.mode !== 'audit');
  $('#paneProbes').classList.toggle('hidden', st.mode !== 'probes');
  $('#paneVisualDiff').classList.toggle('hidden', st.mode !== 'visual-diff');
  $('#paneReviews')?.classList.toggle('hidden', st.mode !== 'reviews');
  $('#paneFlywheel')?.classList.toggle('hidden', st.mode !== 'flywheel');

  const evolveBadge = $('#badgeEvolve');
  if (evolveBadge) {
    const hd = st.totalProbeHardDefects;
    const noisy = st.reviewsAggregate?.tactic_metrics?.summary?.noisy_count || 0;
    const totalAlert = hd + noisy;
    if (totalAlert > 0) {
      evolveBadge.textContent = String(totalAlert);
      evolveBadge.className = 'tab-badge err';
      evolveBadge.title = `${hd} 探针硬缺陷 · ${noisy} 条策略误报偏高`;
    } else if (st.probes.length > 0 || st.visualDiffs.length > 0) {
      evolveBadge.textContent = '✓';
      evolveBadge.className = 'tab-badge ok';
      evolveBadge.title = '探针与经验库健康';
    } else {
      evolveBadge.className = 'tab-badge hidden';
      evolveBadge.textContent = '';
    }
  }
  const revBadge = $('#badgeReviews');
  if (revBadge) {
    const rs = st.reviewsAggregate?.summary || {};
    const activeFindings = rs.active_findings_count || 0;
    if ((rs.reviews_count || 0) > 0) {
      revBadge.textContent = String(activeFindings);
      revBadge.className = `tab-badge ${activeFindings > 0 ? 'warn' : 'ok'}`;
      revBadge.title = `${rs.reviews_count} 份评审 · ${activeFindings} 项待优化 · ${rs.prd_feedback_count || 0} 条 PRD 反馈`;
    } else {
      revBadge.className = 'tab-badge hidden';
      revBadge.textContent = '';
    }
  }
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
  else if (st.mode === 'probes') renderProbes(st);
  else if (st.mode === 'visual-diff') renderVisualDiff(st);
  else if (st.mode === 'reviews') renderReviews(st);
  else if (st.mode === 'flywheel') renderFlywheel(st);
  if (IS_EN) localizeViewer(document.body);
  else if (IS_EMBED) localizeDemoZh(document.body);
}

if (IS_EMBED) document.documentElement.classList.add('is-embed');
if (IS_EN) {
  document.documentElement.lang = 'en';
  localizeViewer(document.body);
} else if (IS_EMBED) {
  localizeDemoZh(document.body);
}

/* ===== Bootstrap & Static Shell Bindings ===== */

const STATIC_DATA_URL = new URLSearchParams(location.search).get('data') || '';
let activeProjects = [];
let activeProjectId = null;

async function fetchProjects() {
  if (STATIC_DATA_URL) return { projects: [], active_default: null };
  try {
    const resp = await fetch('/api/projects', { cache: 'no-store' });
    if (!resp.ok) return { projects: [], active_default: null };
    const data = await resp.json();
    return {
      projects: Array.isArray(data?.projects) ? data.projects : [],
      active_default: data?.active_default || null,
    };
  } catch {
    return { projects: [], active_default: null };
  }
}

async function boot({ projectId = null, resetSelection = false } = {}) {
  $('#btnReload').disabled = true;
  try {
    if (!STATIC_DATA_URL) {
      if (!activeProjects.length) {
        const meta = await fetchProjects();
        activeProjects = meta.projects;
        const hashParams = new URLSearchParams((location.hash || '').replace(/^#/, ''));
        const hashProj = hashParams.get('project');
        const hashValid = hashProj && activeProjects.some((p) => p.id === hashProj);
        activeProjectId = projectId || (hashValid ? hashProj : (meta.active_default || activeProjects[0]?.id || null));
      } else if (projectId) {
        activeProjectId = projectId;
      }
    }

    setActiveProject(activeProjectId);
    const atlasUrl = STATIC_DATA_URL || (
      activeProjectId
        ? `/api/atlas?project=${encodeURIComponent(activeProjectId)}`
        : '/api/atlas'
    );
    const resp = await fetch(atlasUrl, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    if (!store) {
      store = new AtlasStore(data, { projects: activeProjects, activeProjectId });
      store._onConflictReload = () => boot();
      store.applyHash(location.hash);
      store.subscribe((scope) => renderScope(store, scope));
    } else {
      store.setProjects(activeProjects, activeProjectId);
      store.loadPayload(data, { resetSelection });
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

$('#projectSwitcher')?.addEventListener('change', (e) => {
  const nextId = e.target.value;
  if (nextId && nextId !== activeProjectId) {
    boot({ projectId: nextId, resetSelection: true });
  }
});

$$('.space-tab').forEach((tab) => tab.addEventListener('click', () => store?.setSpace(tab.dataset.space)));
$$('.lens-btn').forEach((btn) => btn.addEventListener('click', () => store?.setLens(btn.dataset.lens)));
$('#coveragePill').addEventListener('click', () => store?.setMode('audit'));
$('#btnReload').addEventListener('click', () => boot());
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

  const modeKeys = { '1': 'map', '2': 'studio', '3': 'journeys', '4': 'audit', '5': 'probes', '6': 'visual-diff', '7': 'reviews', '8': 'flywheel' };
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
