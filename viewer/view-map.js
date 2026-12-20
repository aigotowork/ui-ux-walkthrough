import {
  h, svg, mount, cx, cleanText, imgUrl, isMobile,
  KIND_LABEL, STATUS_LABEL, WARN_LABEL, FRICTION_LABEL,
  Badge, PillBtn, DetailsBox,
} from './ui.js';
import { frameFriction, buildDevContext, formatFrameRange, SCOPE_LABEL } from './domain.js';

/* ===== Shared Component: Scene Inspector (Map & Studio) ===== */

export function renderInspector(container, store, { onCompHover } = {}) {
  const s = store.currentScene;
  if (!s) { mount(container); return; }

  const outEdges = store.edges.filter((e) => e.from === s.id);
  const inEdges = store.edges.filter((e) => e.to === s.id);
  const warns = store.warningsByScene.get(s.id) || [];
  const comps = s.components || [];
  const sceneIssues = store.issuesByScene.get(s.id) || [];
  const severeCount = sceneIssues.filter((x) => x.friction === 'mismatch' || x.friction === 'frustrated').length;

  const groupRoutes = (list, keyField) => {
    const map = new Map();
    for (const e of list) {
      const id = e[keyField];
      if (!map.has(id)) map.set(id, { id, triggers: [], reversible: true });
      const item = map.get(id);
      if (e.trigger && !item.triggers.includes(e.trigger)) item.triggers.push(e.trigger);
      if (!e.reversible) item.reversible = false;
    }
    return Array.from(map.values());
  };
  const outGroups = groupRoutes(outEdges, 'to');
  const inGroups = groupRoutes(inEdges, 'from');

  const parentScene = s.parent_id ? store.byId.get(s.parent_id) : null;
  const hero = h(
    'div', { className: 'insp-hero' },
    h(
      'div', { className: 'insp-title-row' },
      h('span', { className: 'insp-title' }, cleanText(s.name)),
      h(
        'div', { style: { display: 'flex', gap: '6px', flexShrink: '0' } },
        store.lens === 'audit' && PillBtn({
          label: '复制上下文',
          title: '复制场景/ux_id/告警用于研发定位',
          action: 'copy-scene-ctx',
          style: { padding: '4px 8px' },
          onClick: () => {
            const uxIds = comps.flatMap((c) => (c.affordances || []).map((a) => a.ux_id).filter(Boolean));
            store.copyDevContext(buildDevContext({
              title: s.name,
              sceneId: s.id,
              uxIds,
              warnings: warns.map((w) => `[${w.code}] ${w.message}`),
              imagePath: s.preview_image || '',
            }));
          },
        }),
        store.mode === 'map' && PillBtn({
          label: '实景 ↗',
          primary: true,
          action: 'go-studio',
          onClick: () => store.setMode('studio'),
        })
      )
    ),
    h(
      'div', { className: 'insp-badges' },
      Badge(KIND_LABEL[s.kind] || s.kind, 'accent'),
      parentScene && Badge(`↑ 上层：${cleanText(parentScene.name)}`, '', {
        onClick: () => store.selectScene(s.parent_id, { pushCrumb: true, enterStudio: store.mode === 'studio' }),
      }),
      sceneIssues.length > 0 && Badge(
        `历史阻滞 ${sceneIssues.length} 帧 ${store.showInspectorIssues ? '▴' : '▾'}`,
        severeCount > 0 ? 'err' : 'warn',
        {
          title: '点击按组件/整体展开历史阻滞记录',
          onClick: () => store.toggleInspectorIssues(),
        }
      ),
      store.lens === 'audit' && Badge(`Depth ${s.depth}`)
    ),
    s.entry_trigger && h('div', { className: 'node-need' }, `进入方式：${cleanText(s.entry_trigger)}`)
  );

  const copyIssueCtx = (iss) => {
    store.copyDevContext(buildDevContext({
      title: `${iss.sceneName} · ${iss.targetLabel}`,
      sceneId: iss.sceneId,
      targetLabel: `${SCOPE_LABEL[iss.scope] || iss.scope}（${iss.inferred ? '自动推断' : '精确归因'}）：${iss.targetLabel}`,
      traceId: iss.traceId,
      frameId: iss.frameId,
      uxIds: iss.uxId ? [iss.uxId] : [],
      imagePath: iss.imagePath,
    }));
  };

  const renderIssueMiniRow = (iss) => h(
    'div', { className: 'insp-issue-row' },
    h(
      'div', { className: 'insp-issue-head' },
      Badge(FRICTION_LABEL[iss.friction] || iss.friction, iss.friction === 'hesitation' ? 'warn' : 'err'),
      Badge(`${SCOPE_LABEL[iss.scope] || iss.scope}·${iss.inferred ? '推断' : '精确'}`, iss.inferred ? '' : 'violet'),
      h('span', { className: 'insp-issue-trace' }, `${iss.traceTitle} #${iss.frameIdx + 1}`)
    ),
    (iss.expectation || iss.visualFocus) && h(
      'div', { className: 'insp-issue-desc' },
      iss.expectation ? `预期：${iss.expectation}` : iss.visualFocus
    ),
    h(
      'div', { className: 'insp-issue-actions' },
      PillBtn({
        label: '看原帧 ↗',
        primary: true,
        style: { padding: '2px 7px', fontSize: '11px' },
        onClick: () => store.jumpToDiffFrame(iss.traceId, iss.frameId, {
          returnMode: store.mode,
          returnLabel: store.mode === 'map' ? '返回产品地图' : '返回实景解剖',
        }),
      }),
      (iss.componentId || iss.relatedComponentIds?.[0]) && store.mode === 'map' && PillBtn({
        label: '定位热区',
        style: { padding: '2px 7px', fontSize: '11px' },
        onClick: () => store.selectScene(s.id, { enterStudio: true, compId: iss.componentId || iss.relatedComponentIds[0] }),
      }),
      PillBtn({
        label: '复制上下文',
        style: { padding: '2px 7px', fontSize: '11px' },
        onClick: () => copyIssueCtx(iss),
      })
    )
  );

  let issuesDrillCard = null;
  if (store.showInspectorIssues && sceneIssues.length > 0) {
    const compGroups = new Map();
    const sceneOnly = [];
    for (const iss of sceneIssues) {
      if (iss.componentId) {
        const key = iss.componentId;
        if (!compGroups.has(key)) compGroups.set(key, { name: iss.componentName || key, compId: key, items: [] });
        compGroups.get(key).items.push(iss);
      } else {
        sceneOnly.push(iss);
      }
    }
    issuesDrillCard = h(
      'div', { className: 'insp-card insp-issues-card' },
      h(
        'div', { className: 'insp-card-title' },
        h('span', null, `历史阻滞归因明细 (${sceneIssues.length})`),
        PillBtn({ label: '收起', style: { padding: '1px 7px', fontSize: '11px' }, onClick: () => store.toggleInspectorIssues() })
      ),
      Array.from(compGroups.values()).map((grp) => h(
        'div', { className: 'insp-issue-group' },
        h(
          'div', { className: 'insp-issue-group-head' },
          h('strong', null, `组件：${grp.name}`),
          Badge(`${grp.items.length} 条`, 'err')
        ),
        grp.items.map(renderIssueMiniRow)
      )),
      sceneOnly.length > 0 && h(
        'div', { className: 'insp-issue-group' },
        h(
          'div', { className: 'insp-issue-group-head' },
          h('strong', null, '页面整体 / 跨组件'),
          Badge(`${sceneOnly.length} 条`, 'warn')
        ),
        sceneOnly.map(renderIssueMiniRow)
      )
    );
  }

  const needs = (s.hosts_needs || []).filter((n) => store.lens === 'audit' || n.role !== 'debug');
  const needsCard = h(
    'div', { className: 'insp-card' },
    h('div', { className: 'insp-card-title' }, h('span', null, '在这里可以做什么')),
    needs.length
      ? needs.map((n) => h(
          'div', { className: 'need-item' },
          h('span', { className: cx('need-dot', n.role) }),
          h('span', null, cleanText(n.summary))
        ))
      : h('div', { className: 'node-need' }, '暂无声明诉求')
  );

  const shownComps = store.selectedCompId ? comps.filter((c) => c.id === store.selectedCompId) : comps;
  const compsCard = comps.length ? h(
    'div', { className: 'insp-card' },
    h(
      'div', { className: 'insp-card-title' },
      h('span', null, store.selectedCompId ? '已选中交互区块' : `交互区块 (${comps.length})`),
      store.selectedCompId && PillBtn({
        label: '查看全部',
        style: { padding: '2px 8px' },
        onClick: () => store.clearComp(),
      })
    ),
    shownComps.map((c) => {
      const realIdx = comps.indexOf(c) + 1;
      const active = store.selectedCompId === c.id || store.hoveredCompId === c.id;
      const compIssues = store.issuesByComponent.get(`${s.id}::${c.id}`) || [];
      const compSevere = compIssues.some((x) => x.friction === 'mismatch' || x.friction === 'frustrated');
      return h(
        'div',
        {
          className: cx('comp-card', active && 'highlighted', compIssues.length > 0 && 'has-issue'),
          dataset: { compHover: c.id },
          onMouseEnter: () => onCompHover?.(c.id),
          onMouseLeave: () => onCompHover?.(null),
        },
        h(
          'div', { className: 'comp-head' },
          c.bbox && h('span', { className: 'comp-idx' }, String(realIdx)),
          h('span', { className: 'comp-name' }, cleanText(c.name)),
          compIssues.length > 0 && Badge(`阻滞 ${compIssues.length}`, compSevere ? 'err' : 'warn', {
            title: '点击查看该组件历史阻滞记录',
            onClick: () => store.toggleComp(c.id),
          }),
          store.selectedCompId === c.id && PillBtn({
            label: '复制上下文',
            style: { padding: '1px 7px', fontSize: '11px' },
            onClick: () => store.copyDevContext(buildDevContext({
              title: `${s.name} · ${c.name}`,
              sceneId: s.id,
              targetLabel: `组件级：${cleanText(c.name)}`,
              uxIds: (c.affordances || []).map((a) => a.ux_id).filter(Boolean),
              warnings: compIssues.map((x) => `[${x.friction}] ${x.traceId}/${x.frameId}: ${x.expectation || x.visualFocus}`),
              imagePath: s.preview_image || '',
            })),
          }),
          store.lens === 'audit' && Badge(c.role)
        ),
        (c.affordances || []).map((a) => {
          const targetName = a.leads_to && a.leads_to !== s.id ? store.byId.get(a.leads_to)?.name : null;
          const kbd = a.shortcut ? h('kbd', null, a.shortcut) : null;
          if (targetName) {
            return h(
              'button',
              {
                className: 'aff-row clickable stacked',
                onClick: () => store.selectScene(a.leads_to, { pushCrumb: true, enterStudio: true }),
              },
              h('span', { className: 'aff-label' }, cleanText(a.label)),
              h(
                'span', { className: 'aff-target' },
                kbd,
                h('span', { style: { color: 'var(--accent-text)' } }, `→ ${cleanText(targetName)}`)
              )
            );
          }
          return h(
            'div', { className: 'aff-row' },
            h('span', { className: 'aff-label' }, cleanText(a.label)),
            kbd
          );
        }),
        store.selectedCompId === c.id && compIssues.length > 0 && h(
          'div', { className: 'comp-issues-box' },
          h('div', { className: 'comp-issues-title' }, `该组件历史阻滞 (${compIssues.length})`),
          compIssues.map(renderIssueMiniRow)
        )
      );
    })
  ) : null;

  const renderInChip = (g) => h(
    'button',
    {
      className: 'route-chip stacked',
      onClick: () => store.selectScene(g.id, { pushCrumb: true, enterStudio: store.mode === 'studio' }),
    },
    h('span', { className: 'route-trigger' }, `来自 ${cleanText(store.byId.get(g.id)?.name)}`),
    h('span', { className: 'route-target', style: { color: 'var(--ok-text)' } }, `← ${cleanText(g.triggers[0])}`)
  );

  const routesCard = (outGroups.length || inGroups.length) ? h(
    'div', { className: 'insp-card' },
    h(
      'div', { className: 'insp-card-title' },
      h('span', null, '页面流转关系'),
      h('span', null, `${inGroups.length} 来路 · ${outGroups.length} 去路`)
    ),
    h(
      'div', { className: 'route-chip-list' },
      outGroups.map((g) => h(
        'button',
        {
          className: cx('route-chip stacked', !g.reversible && 'broken'),
          onClick: () => store.selectScene(g.id, { pushCrumb: true, enterStudio: store.mode === 'studio' }),
        },
        h('span', { className: 'route-trigger' }, `${cleanText(g.triggers[0])}${g.triggers.length > 1 ? ` (+${g.triggers.length - 1})` : ''}`),
        h('span', { className: 'route-target' }, `${g.reversible ? '→' : '⚠ 断链 →'} ${cleanText(store.byId.get(g.id)?.name)}`)
      ))
    ),
    inGroups.length > 0 && (
      outGroups.length + inGroups.length > 5
        ? DetailsBox(`来源入口 (${inGroups.length})`, '', inGroups.map(renderInChip), { display: 'flex', flexDirection: 'column', gap: '6px' })
        : h('div', { className: 'route-chip-list' }, inGroups.map(renderInChip))
    )
  ) : null;

  const auditCard = store.lens === 'audit' ? h(
    'div', { className: 'insp-card' },
    h(
      'div', { className: 'insp-card-title' },
      h('span', null, '架构审查与模式不变量'),
      Badge(STATUS_LABEL[s.status] || s.status, s.status === 'audited' ? 'ok' : 'warn')
    ),
    s.last_audited && h('div', { className: 'node-need' }, `最近审计：${cleanText(s.last_audited)}`),
    warns.map((w) => Badge(`[${WARN_LABEL[w.code] || w.code}] ${cleanText(w.message)}`, 'err', {
      style: { whiteSpace: 'normal', lineHeight: '1.45' },
    })),
    (s.patterns || []).map((pid) => {
      const p = store.patterns[pid];
      if (!p) return null;
      return DetailsBox(
        `${p.code} · ${cleanText(p.title)}`,
        `${(p.invariants || []).length} 条`,
        (p.invariants || []).map((inv) => h('div', { style: { marginBottom: '6px' } }, `• ${cleanText(inv)}`))
      );
    })
  ) : null;

  mount(
    container,
    hero,
    issuesDrillCard,
    store.selectedCompId ? compsCard : null,
    needsCard,
    !store.selectedCompId ? compsCard : null,
    routesCard,
    auditCard
  );
}

/* ===== Mode 1: Spatial Product Map ===== */

export function renderSearchDropdown(store) {
  const host = document.querySelector('#mapSearchResults');
  if (!host) return;
  const res = store.searchResults;
  if (!res.query) {
    mount(host);
    host.classList.add('hidden');
    return;
  }
  host.classList.remove('hidden');

  const jumpToItem = (sceneId, compId = null) => {
    store.selectScene(sceneId, { enterStudio: Boolean(compId), compId });
  };

  const groups = [];
  if (res.shortcuts.length) {
    groups.push(h(
      'div', { className: 'search-group' },
      h('div', { className: 'search-group-title' }, `快捷键匹配 (${res.shortcuts.length})`),
      res.shortcuts.slice(0, 6).map((a) => h(
        'button',
        { className: 'search-hit', onClick: () => jumpToItem(a.scene_id, a.component_id) },
        h('div', { className: 'search-hit-top' }, h('kbd', null, a.shortcut), h('span', null, cleanText(a.label))),
        h('div', { className: 'search-hit-sub' }, `${cleanText(a.scene_name)} · ${cleanText(a.component_name)}`)
      ))
    ));
  }
  if (res.affordances.length) {
    groups.push(h(
      'div', { className: 'search-group' },
      h('div', { className: 'search-group-title' }, `交互按钮 (${res.affordances.length})`),
      res.affordances.slice(0, 6).map((a) => h(
        'button',
        { className: 'search-hit', onClick: () => jumpToItem(a.scene_id, a.component_id) },
        h('div', { className: 'search-hit-top' }, h('span', null, cleanText(a.label)), a.shortcut && h('kbd', null, a.shortcut)),
        h('div', { className: 'search-hit-sub' }, `${cleanText(a.scene_name)} → 定位热区`)
      ))
    ));
  }
  if (res.scenes.length) {
    groups.push(h(
      'div', { className: 'search-group' },
      h('div', { className: 'search-group-title' }, `场景 (${res.scenes.length})`),
      res.scenes.slice(0, 6).map((s) => h(
        'button',
        { className: 'search-hit', onClick: () => store.selectScene(s.id, { scrollMap: true }) },
        h('div', { className: 'search-hit-top' }, h('span', null, cleanText(s.name))),
        h('div', { className: 'search-hit-sub' }, KIND_LABEL[s.kind] || s.kind)
      ))
    ));
  }
  if (res.flows.length) {
    groups.push(h(
      'div', { className: 'search-group' },
      h('div', { className: 'search-group-title' }, `任务路线 (${res.flows.length})`),
      res.flows.map(({ flow, index }) => h(
        'button',
        { className: 'search-hit', onClick: () => store.startFlow(index, true) },
        h('div', { className: 'search-hit-top' }, h('span', null, `▶ ${cleanText(flow.title)}`)),
        h('div', { className: 'search-hit-sub' }, `${flow.steps.length} 步演练`)
      ))
    ));
  }

  mount(
    host,
    h(
      'div', { className: 'search-summary' },
      h('span', null, res.totalHits ? `命中 ${res.totalHits} 项（${res.matchedSceneIds.size} 个场景）` : '未找到匹配项'),
      PillBtn({ label: '清空', style: { padding: '1px 6px', fontSize: '11px' }, onClick: () => store.setSearchQuery('') })
    ),
    groups.length ? groups : h('div', { className: 'node-need', style: { padding: '6px' } }, '可尝试搜按钮名（如「复制」）、快捷键（如「D」）或场景名。')
  );
}

export function renderMap(store) {
  const zooms = [0.75, 1, 1.25];
  const traceMeta = store.overlayTrace ? store.traceMetaMap.get(store.overlayTrace.run_id) : null;
  mount(
    document.querySelector('#mapControls'),
    PillBtn({
      label: store.mapRailCollapsed ? '展开路线 ☰' : '收起面板',
      title: '展开/收起导航面板',
      onClick: () => store.toggleMapRail(),
    }),
    ...zooms.map((z) => PillBtn({
      label: `${Math.round(z * 100)}%`,
      active: store.mapZoom === z,
      title: `缩放地图至 ${Math.round(z * 100)}%`,
      onClick: () => store.setMapZoom(z),
    })),
    PillBtn({
      label: '视图归位',
      title: '重置滚动与缩放 (F)',
      onClick: () => {
        if (store.mapZoom !== 1) store.setMapZoom(1);
        document.querySelector('#mapViewport')?.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      },
    }),
    PillBtn({
      label: store.heatmapActive ? '关闭摩擦热力' : '摩擦热力',
      active: store.heatmapActive,
      action: 'toggle-heatmap',
      title: '在地图上叠加历次有效走查的历史阻滞分布',
      onClick: () => store.toggleHeatmap(),
    }),
    store.overlayTrace && PillBtn({
      label: `清除轨迹：${cleanText(traceMeta?.displayTitle || store.overlayTrace.run_id)} ✕`,
      active: true,
      title: `清除轨迹：${cleanText(traceMeta?.displayTitle || store.overlayTrace.run_id)}`,
      style: { maxWidth: '210px', overflow: 'hidden', textOverflow: 'ellipsis', display: 'inline-block' },
      onClick: () => store.clearMapOverlay(),
    }),
    PillBtn({
      label: '进入实景解剖 ↗',
      primary: true,
      onClick: () => store.setMode('studio'),
    })
  );

  const side = document.querySelector('#mapSidebar');
  side.classList.toggle('collapsed', store.mapRailCollapsed);
  document.querySelector('#mapViewport').classList.toggle('rail-collapsed', store.mapRailCollapsed);

  const warns = store.val.warnings_detail || [];
  const collapseSymbol = isMobile() ? (store.mapRailCollapsed ? '▾' : '▴') : (store.mapRailCollapsed ? '»' : '«');
  mount(
    side,
    h(
      'div', { className: 'panel-head' },
      h('span', { className: 'panel-head-title' }, store.mapRailCollapsed ? `任务路线与搜索 (${store.flows.length})` : '核心任务路线'),
      h('button', {
        className: 'icon-btn',
        style: { width: '24px', height: '24px', fontSize: '12px' },
        title: '折叠/展开',
        onClick: () => store.toggleMapRail(),
      }, collapseSymbol)
    ),
    h(
      'div', { className: 'panel-body' },
      h(
        'div', { className: 'search-box' },
        h('input', {
          type: 'search',
          id: 'mapSearchInput',
          placeholder: '搜场景、按钮或快捷键…',
          value: store.searchQuery,
          onInput: (e) => store.setSearchQuery(e.target.value),
        }),
        h('kbd', { className: 'search-kbd' }, '/')
      ),
      h('div', { id: 'mapSearchResults', className: 'search-dropdown hidden' }),
      store.flows.length
        ? store.flows.map((fl, i) => h(
            'button',
            {
              className: cx('flow-card', store.activeFlowIdx === i && 'active'),
              dataset: { action: `flow-start:${i}` },
              onClick: () => store.startFlow(i, true),
            },
            h('div', { className: 'flow-card-top' }, h('span', null, `路线 0${i + 1} · ${fl.steps.length} 步`), h('span', null, '演练 ↗')),
            h('div', { className: 'flow-card-title' }, cleanText(fl.title)),
            h('div', { className: 'flow-card-goal' }, cleanText(fl.goal))
          ))
        : h('div', { className: 'node-need' }, '暂无导览路线'),
      store.issues.length > 0 && h(
        'button',
        {
          className: 'flow-card issues-shortcut-card',
          dataset: { action: 'open-issues-list' },
          onClick: () => { store.journeysSubTab = 'issues'; store.setMode('journeys'); },
        },
        h('div', { className: 'flow-card-top', style: { color: 'var(--err-text)' } }, h('span', null, '全站体验问题清单'), h('span', null, `${store.issues.length} 条 ↗`)),
        h('div', { className: 'flow-card-goal' }, '按严重度与组件归因聚合历次走查阻滞')
      ),
      store.lens === 'audit' && warns.length > 0 && h(
        'div', { className: 'panel-head-title', style: { marginTop: '6px' } },
        `结构风险聚焦 (${warns.length})`
      ),
      store.lens === 'audit' && warns.slice(0, 6).map((w) => h(
        'button',
        { className: 'flow-card', onClick: () => store.selectScene(w.scene_id, { scrollMap: true }) },
        h(
          'div', { className: 'flow-card-top', style: { color: 'var(--warn-text)' } },
          h('span', null, WARN_LABEL[w.code] || w.code),
          h('span', null, store.byId.get(w.scene_id)?.name || w.scene_id)
        ),
        h('div', { className: 'flow-card-goal' }, cleanText(w.message))
      ))
    )
  );
  renderSearchDropdown(store);
  renderMapCanvas(store);

  mount(
    document.querySelector('#mapLegend'),
    h(
      'div', { className: 'legend-group' },
      h('span', { className: 'legend-item' }, h('span', { className: 'legend-swatch', style: { background: 'var(--edge-out)' } }), '可前往去路'),
      h('span', { className: 'legend-item' }, h('span', { className: 'legend-swatch', style: { background: 'var(--edge-in)' } }), '来源入口'),
      h('span', { className: 'legend-item' }, h('span', { className: 'legend-swatch', style: { background: 'var(--edge-err)', height: '0', borderTop: '2px dashed var(--edge-err)' } }), '不可逆断链'),
      store.activeFlow && h('span', { className: 'legend-item' }, h('span', { className: 'legend-swatch', style: { background: 'var(--edge-flow)' } }), '当前导览路线'),
      store.overlayTrace && h('span', { className: 'legend-item' }, h('span', { className: 'legend-swatch', style: { background: 'var(--edge-trace)' } }), '叠加体验轨迹'),
      store.heatmapActive && h('span', { className: 'legend-item' }, h('span', { className: 'legend-swatch', style: { background: 'var(--err)' } }), '历史摩擦热点')
    ),
    h(
      'span', { className: 'legend-item', style: { color: 'var(--text-muted)' } },
      store.mapZoom > 1 ? '已放大 · 可横向滚动查看右侧层级 · 双击卡片直达实景' : '双击任意卡片直达实景 · / 搜索场景或按钮'
    )
  );

  renderInspector(document.querySelector('#mapInspector'), store);
}

export function renderMapCanvas(store) {
  const matchedIds = store.matchedSceneIds;
  const focusId = store.hoveredSceneId || store.selectedSceneId;
  const relatedIds = new Set();
  if (focusId) {
    relatedIds.add(focusId);
    for (const e of store.edges) {
      if (e.from === focusId) relatedIds.add(e.to);
      if (e.to === focusId) relatedIds.add(e.from);
    }
  }

  const flowStepMap = new Map();
  if (store.activeFlow) {
    store.activeFlow.steps.forEach((sid, idx) => {
      if (!flowStepMap.has(sid)) flowStepMap.set(sid, []);
      flowStepMap.get(sid).push(idx + 1);
    });
  }

  const traceHitMap = new Map();
  if (store.overlayTrace) {
    const rank = { smooth: 0, hesitation: 1, mismatch: 2, frustrated: 3 };
    (store.overlayTrace.doc?.frames || []).forEach((fr, idx) => {
      const sid = fr.scene_id;
      if (!sid) return;
      const fc = frameFriction(fr) || 'smooth';
      if (!traceHitMap.has(sid)) traceHitMap.set(sid, { frames: [], maxFriction: fc });
      const info = traceHitMap.get(sid);
      info.frames.push(idx + 1);
      if ((rank[fc] || 0) > (rank[info.maxFriction] || 0)) info.maxFriction = fc;
    });
  }

  const canvasEl = document.querySelector('#mapCanvas');
  if (canvasEl) canvasEl.style.transform = store.mapZoom === 1 ? '' : `scale(${store.mapZoom})`;

  const bindNodeEvents = (nid) => ({
    onDblClick: (e) => { e.stopPropagation(); store.selectScene(nid, { enterStudio: true }); },
    onMouseEnter: () => store.setHoveredScene(nid),
    onMouseLeave: () => { if (store.hoveredSceneId === nid) store.setHoveredScene(null); },
  });

  const renderNode = (s) => {
    const inlineChildren = store.scenes.filter((c) => c.parent_id === s.id && c.depth === s.depth && c.kind !== 'primary_scene');
    const steps = flowStepMap.get(s.id) || [];
    const traceHit = traceHitMap.get(s.id) || null;
    const heat = store.heatmapActive ? (store.globalFrictionByScene.get(s.id) || null) : null;
    const isSel = s.id === store.selectedSceneId;
    const isRel = Boolean(focusId && relatedIds.has(s.id) && !isSel);
    const childMatchesSearch = inlineChildren.some((c) => matchedIds.has(c.id));
    const childMatchesHeat = store.heatmapActive && inlineChildren.some((c) => (store.globalFrictionByScene.get(c.id)?.problemCount || 0) > 0);
    const isDim = Boolean(
      (store.searchQuery && !matchedIds.has(s.id) && !childMatchesSearch)
      || (store.activeFlow && !flowStepMap.has(s.id) && !inlineChildren.some((c) => flowStepMap.has(c.id)))
      || (store.overlayTrace && !traceHit && !inlineChildren.some((c) => traceHitMap.has(c.id)))
      || (store.heatmapActive && (!heat || heat.problemCount === 0) && !childMatchesHeat)
    );
    const warns = store.warningsByScene.get(s.id) || [];
    const hasWarn = store.lens === 'audit' && warns.length > 0;
    const primaryNeed = (s.hosts_needs || []).find((n) => n.role === 'primary') || (s.hosts_needs || [])[0];

    return h(
      'div',
      {
        className: cx(
          'scene-node',
          isSel && 'selected',
          isRel && 'related',
          isDim && 'dimmed',
          steps.length && 'flow-hit',
          traceHit && 'trace-hit',
          heat && heat.problemCount > 0 && 'heat-hit',
          hasWarn && 'has-issue'
        ),
        dataset: { nodeId: s.id },
        ...bindNodeEvents(s.id),
      },
      h(
        'button',
        {
          className: 'node-btn',
          dataset: { action: `map-node:${s.id}` },
          onClick: () => store.selectScene(s.id),
        },
        h(
          'div', { className: 'node-thumb' },
          s.preview_image
            ? h('img', { src: imgUrl(s.preview_image), alt: '', loading: 'lazy' })
            : h('div', { className: 'node-thumb-empty' }, '暂无截图'),
          steps.length > 0 && h('span', { className: 'node-step-badge' }, `第 ${steps.join('/')} 步`),
          !steps.length && traceHit && h(
            'span',
            { className: cx('node-trace-badge', traceHit.maxFriction !== 'smooth' && 'has-friction') },
            `#${traceHit.frames[0]}${traceHit.frames.length > 1 ? `..${traceHit.frames[traceHit.frames.length - 1]}` : ''}`
          ),
          heat && heat.problemCount > 0 && h('span', { className: 'node-heat-badge' }, `阻滞 ${heat.problemCount}`),
          h('span', { className: 'node-kind-tag' }, KIND_LABEL[s.kind] || s.kind)
        ),
        h(
          'div', { className: 'node-head' },
          h('span', { className: 'node-title' }, cleanText(s.name)),
          store.lens === 'audit' && Badge(STATUS_LABEL[s.status] || s.status, s.status === 'audited' ? 'ok' : s.status === 'stale' ? 'warn' : '')
        ),
        primaryNeed && h('div', { className: 'node-need' }, cleanText(primaryNeed.summary)),
        hasWarn && h('div', { className: 'node-meta-row' }, Badge(`${warns.length} 项架构告警`, 'err'))
      ),
      inlineChildren.length > 0 && h(
        'div', { className: 'node-children' },
        inlineChildren.map((c) => {
          const cSteps = flowStepMap.get(c.id) || [];
          const cTrace = traceHitMap.get(c.id) || null;
          const cHeat = store.heatmapActive ? (store.globalFrictionByScene.get(c.id) || null) : null;
          const cWarn = store.lens === 'audit' && (store.warningsByScene.get(c.id) || []).length > 0;
          const cHasFriction = cTrace && cTrace.maxFriction !== 'smooth';
          return h(
            'button',
            {
              className: cx(
                'child-pill',
                c.id === store.selectedSceneId && 'selected',
                cSteps.length && 'flow-hit',
                cTrace && 'trace-hit',
                cHasFriction && 'has-friction',
                cHeat && cHeat.problemCount > 0 && 'heat-hit'
              ),
              dataset: { nodeId: c.id, action: `map-node:${c.id}` },
              onClick: () => store.selectScene(c.id),
              ...bindNodeEvents(c.id),
            },
            h('span', { className: 'child-pill-name' }, `${cSteps.length ? `[${cSteps.join('/')}] ` : '↳ '}${cleanText(c.name)}`),
            h(
              'span', { className: 'child-pill-tags' },
              cTrace && h(
                'span',
                {
                  className: cx('child-trace-tag', cHasFriction && 'friction'),
                  title: `${FRICTION_LABEL[cTrace.maxFriction] || '顺畅'} · 命中帧：#${cTrace.frames.join(', #')}`,
                },
                `${formatFrameRange(cTrace.frames)}${cHasFriction ? ' · 阻滞' : ''}`
              ),
              cHeat && cHeat.problemCount > 0 && Badge(`阻滞 ${cHeat.problemCount}`, 'err'),
              cWarn
                ? Badge('!', 'err')
                : (!cTrace && (!cHeat || cHeat.problemCount === 0) && h('span', { className: 'child-kind-tag' }, KIND_LABEL[c.kind] === '边界态' ? '边界' : '展开'))
            )
          );
        })
      )
    );
  };

  const tierTitles = store.lens === 'audit'
    ? ['主工作区 (Depth 0)', '弹窗与详情 (Depth 1)', '二级嵌套 (Depth 2)']
    : ['主界面', '详情与弹窗', '深层面板'];
  mount(
    document.querySelector('#mapClusters'),
    store.clusters.map((cluster) => h(
      'div', { className: 'cluster-band' },
      h(
        'div', { className: 'cluster-head' },
        h('div', { className: 'cluster-title' }, h('span', { className: 'dot' }), cleanText(cluster.title)),
        Badge(`${cluster.scenes.length} 个场景`)
      ),
      h(
        'div', { className: 'cluster-tiers' },
        [0, 1, 2].map((depth) => {
          const topNodes = cluster.scenes.filter((s) =>
            s.depth === depth && (s.kind === 'primary_scene' || store.byId.get(s.parent_id)?.depth !== depth)
          );
          if (!topNodes.length && depth === 2) return null;
          return h(
            'div', { className: 'tier-col' },
            h('div', { className: 'tier-label' }, tierTitles[depth]),
            topNodes.length ? topNodes.map(renderNode) : h('div', { className: 'node-need', style: { opacity: '0.45' } }, '无')
          );
        })
      )
    ))
  );

  requestAnimationFrame(() => {
    drawMapEdges(store);
    if (store.needsMapScroll && store.selectedSceneId) {
      store.needsMapScroll = false;
      const targetEl = canvasEl?.querySelector(`[data-node-id="${CSS.escape(store.selectedSceneId)}"]`);
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    }
  });
}

export function drawMapEdges(store) {
  const svgEl = document.querySelector('#mapEdges');
  const canvas = document.querySelector('#mapCanvas');
  if (!svgEl || !canvas || isMobile()) return;

  const cRect = canvas.getBoundingClientRect();
  const zoom = store.mapZoom || 1;
  svgEl.setAttribute('width', String(canvas.scrollWidth));
  svgEl.setAttribute('height', String(canvas.scrollHeight));
  svgEl.setAttribute('viewBox', `0 0 ${canvas.scrollWidth} ${canvas.scrollHeight}`);

  const anchorFor = (sceneId) => {
    const el = canvas.querySelector(`[data-node-id="${CSS.escape(sceneId)}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      left: (r.left - cRect.left) / zoom,
      right: (r.right - cRect.left) / zoom,
      cx: ((r.left + r.right) / 2 - cRect.left) / zoom,
      cy: ((r.top + r.bottom) / 2 - cRect.top) / zoom,
    };
  };

  const focusId = store.hoveredSceneId || store.selectedSceneId;
  const flowPairs = new Set();
  if (store.activeFlow) {
    const st = store.activeFlow.steps;
    for (let i = 0; i < st.length - 1; i++) flowPairs.add(`${st[i]}->${st[i + 1]}`);
  }
  const tracePairs = new Set();
  if (store.overlayTrace) {
    const frs = store.overlayTrace.doc?.frames || [];
    for (let i = 0; i < frs.length - 1; i++) {
      if (frs[i].scene_id && frs[i + 1].scene_id && frs[i].scene_id !== frs[i + 1].scene_id) {
        tracePairs.add(`${frs[i].scene_id}->${frs[i + 1].scene_id}`);
      }
    }
  }

  const markerSpecs = [
    ['arr-dim', 'var(--edge-dim)'],
    ['arr-out', 'var(--edge-out)'],
    ['arr-in', 'var(--edge-in)'],
    ['arr-err', 'var(--edge-err)'],
    ['arr-flow', 'var(--edge-flow)'],
    ['arr-trace', 'var(--edge-trace)'],
  ];
  const defs = svg(
    'defs', null,
    markerSpecs.map(([id, fill]) => svg(
      'marker',
      { id, viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse' },
      svg('path', { d: 'M 0 1.5 L 8 5 L 0 8.5 z', style: { fill } })
    ))
  );

  const pairEdges = new Map();
  for (const e of store.edges) {
    const key = `${e.from}->${e.to}`;
    if (!pairEdges.has(key)) pairEdges.set(key, []);
    pairEdges.get(key).push(e);
  }

  const pathNodes = [];
  const labelNodes = [];
  for (const [pairKey, group] of pairEdges.entries()) {
    const e = group[0];
    const a = anchorFor(e.from);
    const b = anchorFor(e.to);
    if (!a || !b) continue;

    const isFlowEdge = flowPairs.has(pairKey);
    const isTraceEdge = tracePairs.has(pairKey);
    const isOut = focusId && e.from === focusId;
    const isIn = focusId && e.to === focusId;
    const hasBroken = group.some((x) => !x.reversible);

    let cls = 'edge-path';
    let marker = 'url(#arr-dim)';
    if (isFlowEdge) { cls += ' flow-line'; marker = 'url(#arr-flow)'; }
    else if (isTraceEdge) { cls += ' trace-line'; marker = 'url(#arr-trace)'; }
    else if (hasBroken && (isOut || isIn || !focusId)) { cls += ' broken'; marker = 'url(#arr-err)'; }
    else if (isOut) { cls += ' out'; marker = 'url(#arr-out)'; }
    else if (isIn) { cls += ' in'; marker = 'url(#arr-in)'; }
    else if (focusId || store.activeFlow || store.overlayTrace || store.heatmapActive) { cls += ' dim'; }

    let x1, y1, x2, y2, cx1, cy1, cx2, cy2;
    if (b.left > a.right + 16) {
      x1 = a.right; y1 = a.cy; x2 = b.left - 3; y2 = b.cy;
      const dx = Math.max(40, (x2 - x1) * 0.5);
      cx1 = x1 + dx; cy1 = y1; cx2 = x2 - dx; cy2 = y2;
    } else if (a.left > b.right + 16) {
      x1 = a.left; y1 = a.cy; x2 = b.right + 3; y2 = b.cy;
      const dx = Math.max(40, (x1 - x2) * 0.5);
      cx1 = x1 - dx; cy1 = y1; cx2 = x2 + dx; cy2 = y2;
    } else {
      x1 = a.right - 14; y1 = a.cy; x2 = b.right - 14; y2 = b.cy;
      cx1 = x1 + 42; cy1 = y1; cx2 = x2 + 42; cy2 = y2;
    }

    pathNodes.push(svg('path', {
      className: cls,
      d: `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`,
      'marker-end': marker,
    }));

    if (isFlowEdge) {
      const mx = 0.125 * x1 + 0.375 * cx1 + 0.375 * cx2 + 0.125 * x2;
      const my = 0.125 * y1 + 0.375 * cy1 + 0.375 * cy2 + 0.125 * y2;
      const short = e.trigger.length > 12 ? `${e.trigger.slice(0, 11)}…` : e.trigger;
      const w = Math.max(46, short.length * 10 + 14);
      labelNodes.push(svg(
        'g', { transform: `translate(${mx}, ${my})` },
        svg('rect', { className: 'edge-label-bg', x: -w / 2, y: -10, width: w, height: 20, rx: 5 }),
        svg('text', { className: 'edge-label-text', x: 0, y: 4, 'text-anchor': 'middle' }, cleanText(short))
      ));
    }
  }

  mount(svgEl, defs, pathNodes, labelNodes);
}
