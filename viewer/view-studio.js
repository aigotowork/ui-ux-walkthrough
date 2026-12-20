import { h, mount, cx, cleanText, imgUrl, Badge, PillBtn, EmptyStage } from './ui.js';
import { renderInspector } from './view-map.js';

/* ===== Shared Component: Guided Flow Banner ===== */

export function renderGuideBanner(store) {
  const el = document.querySelector('#guideBanner');
  const fl = store.activeFlow;
  if (!fl || store.mode === 'audit' || store.mode === 'journeys') {
    el.classList.add('hidden');
    return;
  }
  el.classList.remove('hidden');
  const detached = store.isFlowDetached;
  const isLast = store.flowStepIdx >= fl.steps.length - 1;
  const nextFlowIdx = store.activeFlowIdx !== null && store.flows[store.activeFlowIdx + 1] ? store.activeFlowIdx + 1 : null;
  el.classList.toggle('detached', detached);
  const stepSceneName = store.byId.get(fl.steps[store.flowStepIdx])?.name || fl.steps[store.flowStepIdx];
  const instr = detached
    ? `当前正在自由浏览「${cleanText(store.currentScene?.name)}」，已暂离导览第 ${store.flowStepIdx + 1} 步（${cleanText(stepSceneName)}）。`
    : (fl.instructions?.[store.flowStepIdx] || fl.goal || store.currentScene?.entry_trigger);

  mount(
    el,
    h(
      'div', { className: 'guide-banner-main' },
      h('span', { className: 'guide-badge' }, detached ? `已偏离 · 第 ${store.flowStepIdx + 1}/${fl.steps.length} 步` : `任务导览 · ${store.flowStepIdx + 1}/${fl.steps.length}`),
      h('div', { className: 'guide-text' }, h('strong', null, cleanText(fl.title)), cleanText(instr))
    ),
    h(
      'div', { className: 'guide-steps' },
      detached && PillBtn({
        label: `回到第 ${store.flowStepIdx + 1} 步`,
        primary: true,
        action: 'flow-resume',
        onClick: () => store.seekFlowStep(store.flowStepIdx),
      }),
      fl.steps.map((sid, i) => h(
        'button',
        {
          className: cx('step-dot', i === store.flowStepIdx ? 'active' : i < store.flowStepIdx ? 'done' : ''),
          title: store.byId.get(sid)?.name || sid,
          onClick: () => store.seekFlowStep(i),
        },
        String(i + 1)
      )),
      PillBtn({ label: '← 上一步', disabled: store.flowStepIdx === 0, onClick: () => store.seekFlowStep(store.flowStepIdx - 1) }),
      !isLast
        ? PillBtn({ label: '下一步 →', primary: !detached, onClick: () => store.seekFlowStep(store.flowStepIdx + 1) })
        : (nextFlowIdx !== null
            ? PillBtn({ label: '下一条路线 →', primary: !detached, onClick: () => store.startFlow(nextFlowIdx, true) })
            : PillBtn({ label: '完成演练 ✓', primary: !detached, onClick: () => { store.endFlow(); store.setMode('map'); } })),
      store.mode === 'map' && PillBtn({ label: '进入实景演练 ↗', onClick: () => store.setMode('studio') }),
      PillBtn({ label: '结束', action: 'flow-end', onClick: () => store.endFlow() })
    )
  );
}

/* ===== Mode 2: Studio & Hotspots ===== */

function syncCompHighlight(store, cid) {
  store.hoveredCompId = cid;
  document.querySelectorAll('[data-comp-hover]').forEach((el) => {
    const match = el.dataset.compHover === cid || el.dataset.compHover === store.selectedCompId;
    el.classList.toggle('active', match);
    el.classList.toggle('highlighted', match);
  });
}

export function openStudioLightbox(store, { actual = false } = {}) {
  const ex = store.currentExample;
  const s = store.currentScene;
  const src = ex ? (ex.images[store.slideIdx] || ex.images[0]) : s?.preview_image;
  if (!src) return;
  const fl = store.activeFlow;
  const stepInstr = fl?.instructions?.[store.flowStepIdx] || '';
  store.openLightbox({
    src,
    title: s?.name || '',
    sub: actual
      ? (stepInstr ? `1:1 定位：${cleanText(stepInstr)}` : '1:1 像素精准定位高亮按钮位置')
      : (ex?.images.length > 1 ? `演练队列 ${store.slideIdx + 1}/${ex.images.length}` : '点击图像切换 1:1 原始像素'),
    focusBox: ex?.target || null,
    focusLabel: ex?.target && stepInstr ? cleanText(stepInstr) : '',
    actual,
    isQueue: Boolean(!actual && ex && ex.images.length > 1),
    hasPrev: Boolean(ex && store.slideIdx > 0),
    hasNext: Boolean(ex && store.slideIdx < ex.images.length - 1),
    onPrev: () => { if (store.stepSlide(-1)) openStudioLightbox(store); },
    onNext: () => { if (store.stepSlide(1)) openStudioLightbox(store); },
  });
}

export function renderStudioTree(store) {
  const s = store.currentScene;
  const host = document.querySelector('#studioTreeList');
  if (!s || !host) return;
  const q = store.studioSearchQuery.trim().toLowerCase();
  const roots = store.scenes.filter((x) => !x.parent_id || !store.byId.has(x.parent_id));
  const childrenOf = (pid) => store.scenes.filter((x) => x.parent_id === pid);

  const matches = (node) => {
    if (!q) return true;
    if (node.name.toLowerCase().includes(q) || node.id.toLowerCase().includes(q)) return true;
    return (node.components || []).some((c) =>
      (c.name || '').toLowerCase().includes(q)
      || (c.affordances || []).some((a) => (a.label || '').toLowerCase().includes(q))
    );
  };

  const buildTree = (node, depth = 0) => {
    const childNodes = childrenOf(node.id).flatMap((c) => buildTree(c, depth + 1));
    if (!matches(node) && !childNodes.length) return [];
    const warns = (store.warningsByScene.get(node.id) || []).length;
    const dotColor = store.lens === 'audit'
      ? (warns ? 'var(--err)' : node.status === 'audited' ? 'var(--ok)' : 'var(--warn)')
      : 'var(--accent)';
    const active = node.id === s.id;
    return [
      h(
        'button',
        {
          className: cx('scene-tree-item', depth > 0 && 'child', active && 'active'),
          dataset: { action: `studio-scene:${node.id}` },
          onClick: () => store.selectScene(node.id, { pushCrumb: false, enterStudio: true }),
        },
        h('span', null, `${depth > 0 ? '↳ ' : ''}${cleanText(node.name)}`),
        h('span', { className: 'dot', style: { background: dotColor, opacity: active ? '1' : '0.55' } })
      ),
      ...childNodes,
    ];
  };

  const items = roots.flatMap((r) => buildTree(r, 0));
  mount(host, items.length ? items : h('div', { className: 'node-need', style: { padding: '6px' } }, '无匹配场景'));
}

export function renderStudio(store) {
  const s = store.currentScene;
  if (!s) return;

  const layout = document.querySelector('.studio-layout');
  layout.classList.toggle('rail-hidden', store.studioRailHidden);

  mount(
    document.querySelector('#studioRail'),
    h(
      'div', { className: 'insp-card-title' },
      h('span', null, `场景目录 (${store.scenes.length})`),
      PillBtn({ label: '收起', style: { padding: '2px 6px' }, onClick: () => store.toggleStudioRail() })
    ),
    h(
      'div', { className: 'search-box' },
      h('input', {
        type: 'search',
        id: 'studioSearchInput',
        placeholder: '筛选场景或按钮…',
        value: store.studioSearchQuery,
        onInput: (e) => store.setStudioSearchQuery(e.target.value),
      })
    ),
    h('div', { id: 'studioTreeList', className: 'studio-tree-scroll' }),
    store.flows.length > 0 && h(
      'div', { className: 'studio-flows-dock' },
      h('div', { className: 'insp-card-title', style: { marginBottom: '4px' } }, '任务路线演练'),
      store.flows.map((fl, i) => h(
        'button',
        {
          className: cx('scene-tree-item', store.activeFlowIdx === i && 'active'),
          dataset: { action: `flow-start:${i}` },
          onClick: () => store.startFlow(i, true),
        },
        h('span', null, `▶ ${cleanText(fl.title)}`)
      ))
    )
  );
  renderStudioTree(store);

  const ex = store.currentExample;
  const previewPath = ex ? (ex.images[store.slideIdx] || ex.images[0]) : s.preview_image;
  const comps = s.components || [];
  const hasBbox = comps.some((c) => Array.isArray(c.bbox));
  const isLastFlow = Boolean(ex && store.flowStepIdx >= (store.activeFlow?.steps.length || 1) - 1);

  const stageBar = h(
    'div', { className: 'stage-bar' },
    h(
      'div', { style: { display: 'flex', alignItems: 'center', gap: '8px', minWidth: '0' } },
      store.studioRailHidden && PillBtn({ label: '目录 ☰', onClick: () => store.toggleStudioRail() }),
      PillBtn({ label: '← 地图', title: '返回产品地图', onClick: () => store.setMode('map') }),
      h(
        'div', { className: 'breadcrumbs' },
        store.breadcrumbs.flatMap((bid, idx) => {
          const bScene = store.byId.get(bid);
          const isLast = idx === store.breadcrumbs.length - 1;
          return [
            idx > 0 && h('span', { className: 'crumb-sep' }, '›'),
            h('button', {
              className: cx('crumb-btn', isLast && 'current'),
              disabled: isLast,
              onClick: () => store.selectScene(bid),
            }, cleanText(bScene?.name || bid)),
          ];
        })
      )
    ),
    h(
      'div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
      ex && ex.images.length > 1 && [
        PillBtn({ label: '← 上一张', disabled: store.slideIdx === 0, onClick: () => store.stepSlide(-1) }),
        Badge(`${store.slideIdx + 1} / ${ex.images.length}`, 'accent'),
        PillBtn({ label: '下一张 →', disabled: store.slideIdx >= ex.images.length - 1, onClick: () => store.stepSlide(1) }),
      ],
      !ex && previewPath && hasBbox && PillBtn({
        label: store.showHotspots ? '隐藏热区' : '显示热区',
        active: store.showHotspots,
        onClick: () => store.toggleHotspots(),
      }),
      previewPath && !(isLastFlow && ex?.target) && PillBtn({ label: '放大全屏 ↗', onClick: () => openStudioLightbox(store) })
    )
  );

  let canvasBody;
  if (previewPath) {
    let overlays = null;
    if (ex?.target) {
      const [x, y, w, hVal] = ex.target;
      overlays = h('button', {
        className: 'target-spotlight',
        style: { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${hVal * 100}%` },
        title: isLastFlow ? '点击放大并居中定位此控件' : '点击演示下一步',
        onClick: () => (isLastFlow ? openStudioLightbox(store, { actual: true }) : store.seekFlowStep(store.flowStepIdx + 1)),
      });
    } else if (store.showHotspots) {
      // Detect close top-left corners so numeric hotspot tags never overlap on narrow screens
      const placedCorners = [];
      overlays = comps.map((c, idx) => {
        if (!c.bbox) return null;
        const [x, y, w, hVal] = c.bbox;
        const active = store.selectedCompId === c.id || store.hoveredCompId === c.id;
        const compIssues = store.issuesByComponent.get(`${s.id}::${c.id}`) || [];
        const nearCorner = placedCorners.some((pt) => Math.abs(pt.x - x) < 0.06 && Math.abs(pt.y - y) < 0.06);
        placedCorners.push({ x, y });
        return h(
          'button',
          {
            className: cx('hotspot-box', active && 'active', compIssues.length > 0 && 'has-issue'),
            dataset: { compHover: c.id },
            style: { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${hVal * 100}%` },
            title: compIssues.length ? `${cleanText(c.name)}（历史阻滞 ${compIssues.length} 条）` : cleanText(c.name),
            onClick: () => store.toggleComp(c.id),
            onMouseEnter: () => syncCompHighlight(store, c.id),
            onMouseLeave: () => syncCompHighlight(store, null),
          },
          h('span', { className: cx('hotspot-tag', nearCorner && 'corner-tr') }, String(idx + 1)),
          compIssues.length > 0 && h('span', { className: 'hotspot-issue-badge', title: `历史阻滞 ${compIssues.length} 条` }, `!${compIssues.length}`)
        );
      });
    }

    const quickBar = ex
      ? [
          Badge('实拍演练', 'warn'),
          h(
            'span', { style: { fontSize: '12px', color: 'var(--text-sec)' } },
            isLastFlow
              ? (ex.target
                  ? '已到末步：高亮框为实际产品按钮位置（真实复制/提交请在目标产品操作）'
                  : '已到末步：可浏览当前页面交互区块，或在目标产品中继续实际操作')
              : ex.images.length > 1
                ? '可使用键盘 ← / → 连续翻看实拍队列，或点击高亮区域推进'
                : '点击画面中的琥珀色高亮区域推进一步'
          ),
          isLastFlow && ex.target && PillBtn({
            label: '1:1 定位按钮位置',
            primary: true,
            onClick: () => openStudioLightbox(store, { actual: true }),
          }),
        ]
      : comps.map((c, idx) => {
          const compIssues = store.issuesByComponent.get(`${s.id}::${c.id}`) || [];
          return h(
            'button',
            {
              className: cx('pill-btn', store.selectedCompId === c.id && 'active'),
              dataset: { compHover: c.id },
              title: c.bbox ? '点击在右侧与画面中定位此区块' : '该区块未标注画面坐标，点击在右侧查看交互明细',
              onClick: () => store.toggleComp(c.id),
              onMouseEnter: () => syncCompHighlight(store, c.id),
              onMouseLeave: () => syncCompHighlight(store, null),
            },
            c.bbox ? h('strong', null, String(idx + 1)) : h('span', { className: 'no-box-dot', title: '仅右侧明细' }, '•'),
            cleanText(c.name),
            compIssues.length > 0 && h('span', { className: 'pill-issue-badge', title: `历史阻滞 ${compIssues.length} 条` }, String(compIssues.length))
          );
        });

    canvasBody = h(
      'div', { className: 'shot-frame-outer' },
      h(
        'div', { className: 'shot-stage-wrap' },
        h('img', {
          src: imgUrl(previewPath),
          alt: cleanText(s.name),
          onClick: () => openStudioLightbox(store),
        }),
        overlays
      ),
      store.lens === 'audit' && s.status === 'stale' && !ex && Badge('提示：该场景图谱标记为待复查，截图供历史参考', 'warn'),
      h('div', { className: 'studio-quick-bar' }, quickBar)
    );
  } else {
    const parent = s.parent_id ? store.byId.get(s.parent_id) : null;
    canvasBody = EmptyStage(
      `「${cleanText(s.name)}」暂无基准截图`,
      cleanText(s.entry_trigger || '该节点属于边界态或尚未采集桌面基准图，右侧仍可查看完整交互设计契约与用户诉求。'),
      parent && PillBtn({
        label: `回到父场景：${cleanText(parent.name)}`,
        primary: true,
        onClick: () => store.selectScene(s.parent_id, { enterStudio: true }),
      })
    );
  }

  mount(document.querySelector('#studioMain'), stageBar, h('div', { className: 'studio-canvas' }, canvasBody));
  renderInspector(document.querySelector('#studioInspector'), store, {
    onCompHover: (cid) => syncCompHighlight(store, cid),
  });
}
