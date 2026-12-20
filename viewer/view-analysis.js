import {
  h, mount, cx, cleanText, imgUrl,
  FRICTION_LABEL, DIFF_STATUS_LABEL, WARN_LABEL, FRAME_TYPE_LABEL, STATUS_LABEL,
  Badge, PillBtn, KpiCard, EmptyStage, DetailsBox,
} from './ui.js';
import {
  parseDiffScope,
  formatAssertionKey,
  summarizeDiffChange,
  groupUntestedScopes,
  buildDevContext,
  resolveFrictionTarget,
  isProblemFriction,
  SCOPE_LABEL,
} from './domain.js';

/* ===== Mode 3: Journeys (I/P/T StateFrame Replay) ===== */

export function openFrameLightbox(store) {
  const f = store.currentFrame;
  if (!f?.image_path) return;
  const { visible, position } = store.replay;
  const findNeighbor = (dir) => {
    for (let i = position + dir; i >= 0 && i < visible.length; i += dir) {
      if (visible[i].fr.image_path) return visible[i].idx;
    }
    return -1;
  };
  const pIdx = findNeighbor(-1);
  const nIdx = findNeighbor(1);
  store.openLightbox({
    src: f.image_path,
    title: `${store.byId.get(f.scene_id)?.name || f.scene_id} (${f.frame_id})`,
    sub: f.visual_focus || '',
    focusBox: f.focus_bbox || null,
    isQueue: true,
    hasPrev: pIdx >= 0,
    hasNext: nIdx >= 0,
    onPrev: () => { if (pIdx >= 0) { store.selectFrame(pIdx); openFrameLightbox(store); } },
    onNext: () => { if (nIdx >= 0) { store.selectFrame(nIdx); openFrameLightbox(store); } },
  });
}

function replayImage(store, frame) {
  const status = h('span', { role: 'status' }, `加载 ${frame.frame_id}…`);
  const wrap = h('div', null, status);
  const size = /^(\d+)x(\d+)$/.exec(frame.viewport);
  function load() {
    const image = h('img', { alt: frame.frame_id, onClick: () => openFrameLightbox(store) });
    if (size) {
      image.style.aspectRatio = `${size[1]} / ${size[2]}`;
      image.style.width = `min(${size[1]}px, 100%, calc((100dvh - 300px) * ${size[1] / size[2]}))`;
      image.style.objectFit = 'contain';
    }
    wrap.replaceChildren(status, image);
    image.onload = () => status.remove();
    image.onerror = () => {
      if (!wrap.isConnected) return;
      wrap.replaceChildren(EmptyStage(`${frame.frame_id} 截图加载失败`, frame.image_path,
        PillBtn({ label: '重试', onClick: load })));
    };
    image.src = imgUrl(frame.image_path);
  }
  load();
  return wrap;
}

export function renderJourneys(store) {
  const rail = document.querySelector('#journeysRail');
  const main = document.querySelector('#journeysMain');
  const traces = store.visibleTraces;
  if (!traces.length) {
    mount(rail, h('div', { className: 'node-need' }, '暂无体验轨迹记录'));
    mount(main, h('div', { style: { margin: 'auto' } }, EmptyStage('未检测到 *-frames.yaml', '运行走查生成帧链后即可在此处逐帧回放用户心智与界面状态。')));
    return;
  }

  const trace = store.currentTrace;
  const traceMeta = store.traceMetaMap.get(trace.run_id);
  const f = store.currentFrame;

  const subTabBar = h(
    'div', { className: 'journeys-subtabs' },
    PillBtn({
      label: `逐帧回放 (${traces.length})`,
      active: store.journeysSubTab === 'replay',
      action: 'journeys-tab:replay',
      style: { flex: '1', justifyContent: 'center' },
      onClick: () => store.setJourneysSubTab('replay'),
    }),
    PillBtn({
      label: `问题清单 (${store.issues.length})`,
      active: store.journeysSubTab === 'issues',
      action: 'journeys-tab:issues',
      style: { flex: '1', justifyContent: 'center' },
      onClick: () => store.setJourneysSubTab('issues'),
    })
  );

  mount(
    rail,
    subTabBar,
    h(
      'div', { className: 'insp-card-title', style: { padding: '4px 2px' } },
      h('span', null, `走查轨迹 (${traces.length})`),
      store.lens === 'audit' && Badge('含全量', 'warn')
    ),
    traces.map((t, i) => {
      const m = store.traceMetaMap.get(t.run_id);
      const fc = m?.frictionCounts || {};
      const total = Math.max(1, m?.labeledTotal || 1);
      const hasErr = (t.validation?.errors || []).length > 0;
      return h(
        'button',
        {
          className: cx('trace-item', store.journeysSubTab === 'replay' && t === trace && 'active'),
          dataset: { action: `select-trace:${i}` },
          title: t.run_id,
          onClick: () => store.selectTrace(i),
        },
        h('div', { className: 'trace-title' }, m?.displayTitle || t.run_id),
        store.lens === 'audit' && m?.displayTitle !== t.run_id && h('div', { className: 'trace-id-sub' }, t.run_id),
        h(
          'div', { className: 'trace-meta' },
          h('span', null, `${m?.frameCount || 0} 帧`),
          hasErr
            ? Badge('校验报错', 'err')
            : m?.hasFrictionData
              ? h('span', null, `顺畅 ${fc.smooth || 0} · 阻滞 ${m.problemCount}`)
              : h('span', { style: { color: 'var(--text-muted)' } }, '未标摩擦')
        ),
        m?.hasFrictionData
          ? h(
              'div', { className: 'friction-bar', title: '摩擦分布：绿=顺畅 / 黄=犹豫 / 橙=落差 / 红=挫败' },
              h('div', { className: 'f-seg-smooth', style: { width: `${((fc.smooth || 0) / total) * 100}%` } }),
              h('div', { className: 'f-seg-hesitation', style: { width: `${((fc.hesitation || 0) / total) * 100}%` } }),
              h('div', { className: 'f-seg-mismatch', style: { width: `${((fc.mismatch || 0) / total) * 100}%` } }),
              h('div', { className: 'f-seg-frustrated', style: { width: `${((fc.frustrated || 0) / total) * 100}%` } })
            )
          : h('div', { className: 'friction-bar empty', title: '该轨迹未标注逐帧摩擦等级' })
      );
    })
  );

  if (store.journeysSubTab === 'issues') {
    renderIssuesView(main, store);
    return;
  }

  if (!f) {
    mount(main, EmptyStage('没有匹配的帧', '当前轨迹没有可显示的帧。', store.onlyProblemFrames &&
      PillBtn({ label: '取消筛选', onClick: () => store.toggleProblemFramesOnly() })));
    return;
  }
  const resolved = trace.resolved?.[f.frame_id] || null;
  const rawCog = f.cognition_delta || f.situated_cognition || {};
  const cog = (store.resolvedMode ? resolved?.situated_cognition : rawCog) || {};
  const friction = cog.friction_delta || f.friction_delta || 'smooth';
  const via = store.actionsByUxId.get(f.via_ux_id);
  const sceneObj = store.byId.get(f.scene_id);

  const { visible: shownFrames, position, problemTotal } = store.replay;

  const dock = h(
    'div', { className: 'filmstrip-dock' },
    h(
      'div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } },
      h(
        'div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
        store.returnTo && PillBtn({
          label: `← ${store.returnTo.label}`,
          primary: true,
          action: 'return-back',
          onClick: () => store.goBackReturn(),
        }),
        h('strong', { style: { fontSize: '14px' } }, traceMeta?.displayTitle || trace.run_id),
        Badge(`${position + 1} / ${shownFrames.length}`),
        Badge(FRICTION_LABEL[friction] || friction, friction === 'smooth' ? 'ok' : friction === 'hesitation' ? 'warn' : 'err')
      ),
      h(
        'div', { className: 'dock-actions-wrap' },
        h(
          'div', { className: 'dock-primary-actions' },
          PillBtn({ label: '← 上一帧', disabled: position === 0, onClick: () => store.stepFrame(-1) }),
          PillBtn({ label: '下一帧 →', disabled: position >= shownFrames.length - 1, onClick: () => store.stepFrame(1) }),
          problemTotal > 0 && PillBtn({
            label: `仅看阻滞 (${problemTotal})`,
            active: store.onlyProblemFrames,
            action: 'toggle-problem-frames',
            onClick: () => store.toggleProblemFramesOnly(),
          })
        ),
        h(
          'div', { className: 'dock-secondary-actions' },
          PillBtn({ label: '仅看本帧变化', active: !store.resolvedMode, action: 'frame-mode:delta', onClick: () => store.setResolvedMode(false) }),
          PillBtn({ label: '完整继承还原', active: store.resolvedMode, disabled: !resolved, action: 'frame-mode:resolved', onClick: () => store.setResolvedMode(true) }),
          PillBtn({ label: '在地图标出', action: 'overlay-trace', onClick: () => store.highlightTraceOnMap(trace.run_id) }),
          f.image_path && PillBtn({ label: '全屏看图 ↗', onClick: () => openFrameLightbox(store) })
        )
      )
    ),
    h(
      'div', { className: 'filmstrip-scroll', id: 'filmStripScroll' },
      shownFrames.length
        ? shownFrames.map(({ fr, idx, desc }) => h(
            'button',
            {
              className: cx('frame-chip', desc.isWaypoint && 'waypoint', fr === f && 'active'),
              dataset: { action: `select-frame:${idx}` },
              onClick: () => store.selectFrame(idx),
            },
            h(
              'div', { className: 'frame-chip-top' },
              h('span', { style: { fontFamily: 'var(--mono)' } }, `#${idx + 1}${desc.isWaypoint ? ' · 过渡' : ''}`),
              h('span', { className: cx('f-dot', desc.friction), title: FRICTION_LABEL[desc.friction] || desc.friction })
            ),
            h('div', { className: 'frame-chip-name' }, desc.sceneName),
            desc.sublabel && h('div', { className: 'frame-chip-sub' }, desc.sublabel)
          ))
        : h('div', { className: 'node-need', style: { padding: '6px' } }, '本轨迹无阻滞或犹豫帧。')
    )
  );

  const stageNode = f.image_path
    ? h(
        'div', { className: 'shot-frame-outer' },
        h(
          'div', { className: 'shot-stage-wrap' },
          replayImage(store, f),
          f.focus_bbox && h('div', {
            className: 'focus-rect',
            style: {
              left: `${f.focus_bbox[0] * 100}%`,
              top: `${f.focus_bbox[1] * 100}%`,
              width: `${f.focus_bbox[2] * 100}%`,
              height: `${f.focus_bbox[3] * 100}%`,
            },
          })
        ),
        via && Badge(`触发路径：${cleanText(via.label)}`, 'accent')
      )
    : EmptyStage(
        f.frame_type === 'waypoint' ? '过渡帧 (Waypoint)' : '本帧无截图',
        cleanText(f.visual_focus || '该帧记录了轻量路径跳转，未单独存盘截图。')
      );

  const rawFacts = f.ui_state_delta || f.ui_state || {};
  const runtimeFacts = (store.resolvedMode ? resolved?.ui_state : rawFacts) || {};
  const assertions = (store.resolvedMode ? resolved?.pattern_assertions : f.pattern_assertions) || {};
  const assertionKeys = Object.entries(assertions);

  const cogRows = [
    ['视觉落点：', f.visual_focus, '', false],
    ['此刻心智：', cog.mindset, 'secondary', store.resolvedMode && !rawCog.mindset],
    ['当时预期：', cog.expectation, 'secondary', store.resolvedMode && !rawCog.expectation],
    ['下一意图：', cog.next_intent, '', store.resolvedMode && !rawCog.next_intent],
  ].filter(([, val]) => Boolean(val));

  const frameTypeLabel = store.lens === 'audit'
    ? (f.frame_type || 'delta')
    : (FRAME_TYPE_LABEL[f.frame_type] || '局部变化');
  const attr = isProblemFriction(friction)
    ? resolveFrictionTarget(store.byId, store.actionsByUxId, f)
    : null;

  const infoNodes = [
    h(
      'div', { className: 'insp-hero' },
      h(
        'div', { className: 'insp-title-row' },
        h('span', { className: 'insp-title' }, cleanText(sceneObj?.name || f.scene_id)),
        h(
          'div', { style: { display: 'flex', gap: '6px', flexShrink: '0' } },
          (store.lens === 'audit' || attr) && PillBtn({
            label: '复制上下文',
            style: { padding: '4px 8px' },
            onClick: () => store.copyDevContext(buildDevContext({
              title: `${sceneObj?.name || f.scene_id} (${f.frame_id})`,
              sceneId: f.scene_id,
              targetLabel: attr ? `${SCOPE_LABEL[attr.scope] || attr.scope}（${attr.inferred ? '自动推断' : '精确归因'}）：${attr.targetLabel}` : '',
              traceId: trace.run_id,
              frameId: f.frame_id,
              uxIds: attr?.uxId ? [attr.uxId] : (f.via_ux_id ? [f.via_ux_id] : []),
              assertions: assertionKeys.filter(([, ok]) => !ok).map(([k]) => `${k}=false`),
              imagePath: f.image_path || '',
            })),
          }),
          sceneObj && PillBtn({
            label: attr?.componentId ? '定位热区 ↗' : '打开场景 ↗',
            onClick: () => store.selectScene(f.scene_id, { pushCrumb: true, enterStudio: true, compId: attr?.componentId || null }),
          })
        )
      ),
      h(
        'div', { className: 'insp-badges' },
        Badge(frameTypeLabel, 'accent'),
        (resolved?.viewport || f.viewport) && Badge(resolved?.viewport || f.viewport),
        attr && Badge(
          `${SCOPE_LABEL[attr.scope] || attr.scope}·${attr.inferred ? '推断' : '精确'}：${attr.targetLabel}`,
          attr.inferred ? 'warn' : 'violet'
        ),
        store.resolvedMode && resolved?.inheritance_chain && Badge(`继承链 ${resolved.inheritance_chain.length} 帧`, 'violet')
      )
    ),
    cogRows.length > 0 && h(
      'div', { className: 'insp-card' },
      h('div', { className: 'insp-card-title' }, h('span', null, '用户心智与视觉焦点')),
      cogRows.map(([label, val, dotRole, inherited]) => h(
        'div', { className: 'need-item' },
        h('span', { className: cx('need-dot', dotRole) }),
        h(
          'span', null,
          h('b', null, label),
          inherited && Badge('继承', 'violet', { style: { marginRight: '5px', padding: '0 5px', fontSize: '10px' } }),
          cleanText(val)
        )
      ))
    ),
    Object.keys(runtimeFacts).length > 0 && h(
      'div', { className: 'insp-card' },
      h('div', { className: 'insp-card-title' }, h('span', null, store.resolvedMode ? '完整还原态属性' : '本帧状态变化')),
      Object.entries(runtimeFacts).map(([k, v]) => {
        const isInherited = store.resolvedMode && !(k in rawFacts);
        return h(
          'div', { className: 'aff-row' },
          h(
            'span', { style: { color: 'var(--text-muted)', fontFamily: 'var(--mono)', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' } },
            k,
            isInherited && Badge('继承', 'violet', { style: { padding: '0 4px', fontSize: '9.5px' } })
          ),
          h('span', { style: { textAlign: 'right', color: 'var(--text)' } }, cleanText(typeof v === 'object' ? JSON.stringify(v) : v))
        );
      })
    ),
    store.lens === 'audit' && h(
      'div', { className: 'insp-card' },
      h('div', { className: 'insp-card-title' }, h('span', null, '模式断言与本体漂移')),
      assertionKeys.length
        ? h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } }, assertionKeys.map(([k, ok]) =>
            Badge(`${ok ? '✓' : '✕'} ${formatAssertionKey(store.domain, k)}`, ok ? 'ok' : 'err', { title: k })
          ))
        : h('div', { className: 'node-need' }, '本帧未声明受控断言'),
      (f.ontology_diff?.violated_invariants || []).map((inv) => Badge(`违背不变量：${inv}`, 'err')),
      (f.ontology_diff?.missing_affordances || []).map((m) => Badge(`缺失交互入口：${m}`, 'warn'))
    ),
  ];

  mount(
    main,
    dock,
    h(
      'div', { className: 'journey-content' },
      h('div', { className: 'journey-stage' }, stageNode),
      h('aside', { className: 'inspector-dock' }, infoNodes)
    )
  );

  document.querySelector('#filmStripScroll')?.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}

function renderIssuesView(main, store) {
  const all = store.issues || [];
  const frustratedCnt = all.filter((x) => x.friction === 'frustrated').length;
  const mismatchCnt = all.filter((x) => x.friction === 'mismatch').length;
  const hesitationCnt = all.filter((x) => x.friction === 'hesitation').length;
  const sceneIds = Array.from(new Set(all.map((x) => x.sceneId)));

  const filtered = all.filter((iss) => {
    if (store.issueFrictionFilter !== 'all' && iss.friction !== store.issueFrictionFilter) return false;
    if (store.issueScopeFilter !== 'all' && iss.scope !== store.issueScopeFilter) return false;
    if (store.issueSceneFilter !== 'all' && iss.sceneId !== store.issueSceneFilter) return false;
    return true;
  });

  const header = h(
    'div', { className: 'issues-header' },
    h(
      'div', null,
      h('strong', { style: { fontSize: '16px' } }, '全站体验问题聚合清单'),
      h('div', { className: 'node-need' }, '汇总所有有效走查中的挫败、落差与犹豫帧，按严重度与归因粒度定位到控件、组件或页面整体')
    ),
    h(
      'div', { className: 'kpi-grid', style: { marginTop: '10px' } },
      KpiCard('全部问题帧', all.length),
      KpiCard('挫败 (Frustrated)', frustratedCnt, frustratedCnt ? 'var(--err)' : 'var(--ok)'),
      KpiCard('落差 (Mismatch)', mismatchCnt, mismatchCnt ? 'var(--mismatch)' : 'var(--ok)'),
      KpiCard('犹豫 (Hesitation)', hesitationCnt, hesitationCnt ? 'var(--warn)' : 'var(--ok)'),
      KpiCard('涉及场景', sceneIds.length, 'var(--accent)')
    )
  );

  const filters = h(
    'div', { className: 'issues-filters' },
    h(
      'div', { className: 'issues-filter-group' },
      [
        ['all', `全部 (${all.length})`],
        ['frustrated', `挫败 (${frustratedCnt})`],
        ['mismatch', `落差 (${mismatchCnt})`],
        ['hesitation', `犹豫 (${hesitationCnt})`],
      ].map(([k, label]) => PillBtn({
        label,
        active: store.issueFrictionFilter === k,
        action: `issue-friction:${k}`,
        onClick: () => store.setIssueFilter('friction', k),
      }))
    ),
    h(
      'div', { className: 'issues-filter-group' },
      [
        ['all', '全部粒度'],
        ['control', '控件级'],
        ['component', '组件级'],
        ['scene', '页面整体'],
      ].map(([k, label]) => PillBtn({
        label,
        active: store.issueScopeFilter === k,
        action: `issue-scope:${k}`,
        onClick: () => store.setIssueFilter('scope', k),
      })),
      h(
        'select',
        {
          className: 'issues-scene-select',
          value: store.issueSceneFilter,
          onChange: (e) => store.setIssueFilter('scene', e.target.value),
        },
        h('option', { value: 'all', selected: store.issueSceneFilter === 'all' }, `全部场景 (${sceneIds.length})`),
        sceneIds.map((sid) => h(
          'option',
          { value: sid, selected: store.issueSceneFilter === sid },
          `${cleanText(store.byId.get(sid)?.name || sid)} (${(store.issuesByScene.get(sid) || []).length})`
        ))
      )
    )
  );

  const listNodes = filtered.length
    ? filtered.map((iss) => h(
        'div', { className: 'issue-card' },
        iss.imagePath && h(
          'button',
          {
            className: 'issue-thumb',
            title: '点击全屏查看截图',
            onClick: () => store.openLightbox({
              src: iss.imagePath,
              title: `${iss.sceneName} · ${iss.targetLabel} (${iss.frameId})`,
              sub: iss.expectation || iss.visualFocus || '',
              focusBox: iss.focusBbox || null,
            }),
          },
          h('img', { src: imgUrl(iss.imagePath), alt: iss.frameId, loading: 'lazy' })
        ),
        h(
          'div', { className: 'issue-body' },
          h(
            'div', { className: 'issue-head' },
            Badge(FRICTION_LABEL[iss.friction] || iss.friction, iss.friction === 'hesitation' ? 'warn' : 'err'),
            Badge(`${SCOPE_LABEL[iss.scope] || iss.scope}·${iss.inferred ? '自动推断' : '精确归因'}`, iss.inferred ? '' : 'violet'),
            h('strong', { className: 'issue-scene-name' }, iss.sceneName),
            h('span', { className: 'issue-target-sep' }, '›'),
            h('span', { className: 'issue-target-label' }, iss.targetLabel),
            iss.viewport && Badge(iss.viewport)
          ),
          h(
            'div', { className: 'issue-meta' },
            `来源轨迹：${iss.traceTitle} · 第 ${iss.frameIdx + 1} 帧 (${iss.frameId})`
          ),
          iss.expectation && h('div', { className: 'issue-desc' }, h('b', null, '用户预期：'), iss.expectation),
          iss.visualFocus && h('div', { className: 'issue-desc' }, h('b', null, '现场表现：'), iss.visualFocus),
          iss.nextIntent && h('div', { className: 'issue-desc' }, h('b', null, '后续意图：'), iss.nextIntent),
          iss.violatedInvariants.length > 0 && h(
            'div', { className: 'insp-badges' },
            iss.violatedInvariants.map((inv) => Badge(`违背不变量：${inv}`, 'err'))
          ),
          h(
            'div', { className: 'issue-actions' },
            PillBtn({
              label: '看原帧现场 ↗',
              primary: true,
              onClick: () => store.jumpToDiffFrame(iss.traceId, iss.frameId, {
                returnMode: 'journeys',
                returnSubTab: 'issues',
                returnLabel: '返回问题清单',
              }),
            }),
            PillBtn({
              label: (iss.componentId || iss.relatedComponentIds?.[0]) ? '定位组件热区' : '打开场景实景',
              onClick: () => store.selectScene(iss.sceneId, { enterStudio: true, compId: iss.componentId || iss.relatedComponentIds?.[0] || null }),
            }),
            PillBtn({
              label: '复制修复上下文',
              onClick: () => store.copyDevContext(buildDevContext({
                title: `${iss.sceneName} · ${iss.targetLabel}`,
                sceneId: iss.sceneId,
                targetLabel: `${SCOPE_LABEL[iss.scope] || iss.scope}（${iss.inferred ? '自动推断' : '精确归因'}）：${iss.targetLabel}`,
                traceId: iss.traceId,
                frameId: iss.frameId,
                uxIds: iss.uxId ? [iss.uxId] : [],
                imagePath: iss.imagePath,
              })),
            })
          )
        )
      ))
    : [EmptyStage('当前筛选条件下无匹配问题', '可放宽严重度、归因粒度或场景筛选查看全部记录。')];

  mount(
    main,
    h('div', { className: 'issues-view' }, header, filters, h('div', { className: 'issues-list' }, listNodes))
  );
}

/* ===== Mode 4: Audit & Visual Semantic Diff ===== */

export function renderAuditUxList(store) {
  const host = document.querySelector('#auditUxList');
  if (!host) return;
  const q = store.uxFilterQuery.trim().toLowerCase();
  const items = store.domain.allUxItems.filter((a) =>
    !q
    || (a.ux_id || '').toLowerCase().includes(q)
    || (a.label || '').toLowerCase().includes(q)
    || (a.scene_name || '').toLowerCase().includes(q)
  );
  mount(
    host,
    items.length
      ? items.map((a) => h(
          'div', { className: 'ux-row' },
          h(
            'div', { className: 'ux-row-main' },
            h('code', { className: 'ux-code' }, a.ux_id || '—'),
            h('span', { className: 'ux-label' }, cleanText(a.label)),
            h('span', { className: 'ux-scene' }, `${cleanText(a.scene_name)} · ${cleanText(a.component_name)}`)
          ),
          h(
            'div', { className: 'ux-row-actions' },
            a.ux_id && PillBtn({
              label: '复制 ID',
              style: { padding: '2px 7px', fontSize: '11px' },
              onClick: () => store.copyDevContext(a.ux_id, `已复制 ${a.ux_id}`),
            }),
            PillBtn({
              label: '定位 →',
              style: { padding: '2px 7px', fontSize: '11px' },
              onClick: () => store.selectScene(a.scene_id, { enterStudio: true, compId: a.component_id }),
            })
          )
        ))
      : h('div', { className: 'node-need' }, '无匹配的交互槽位。')
  );
}

export function renderAudit(store) {
  const container = document.querySelector('#auditLayout');
  const cov = store.val.coverage || {};
  const warns = store.val.warnings_detail || [];
  const targets = store.val.next_leaf_targets || [];

  const findFrameById = (runId, frameId) => {
    const tr = store.validTraces.find((t) => t.run_id === runId);
    return tr?.doc?.frames?.find((fr) => fr.frame_id === frameId) || null;
  };

  const subnav = h(
    'div', { className: 'audit-subnav' },
    h(
      'div', null,
      h('strong', { style: { fontSize: '17px' } }, '架构体检与跨版本语义对照'),
      h('div', { className: 'node-need' }, '将孤立的走查帧链变成并排实景视觉对比，定位未复测盲区与架构坏味道')
    ),
    h(
      'div', { style: { display: 'flex', gap: '6px' } },
      PillBtn({ label: '跨版本语义 Diff', active: store.auditSubTab === 'diff', action: 'audit-tab:diff', onClick: () => store.setAuditSubTab('diff') }),
      PillBtn({ label: `本体覆盖与结构体检 (${warns.length})`, active: store.auditSubTab === 'health', action: 'audit-tab:health', onClick: () => store.setAuditSubTab('health') })
    )
  );

  if (store.auditSubTab === 'health') {
    const coverageTable = h(
      'div', { className: 'audit-panel' },
      h(
        'div', { className: 'insp-card-title' },
        h('span', null, `场景覆盖与历史阻滞矩阵 (${store.sceneCoverageRows.length} 场景)`),
        h('span', { style: { color: 'var(--text-muted)', fontWeight: '500' } }, '点击任意行进入实景解剖')
      ),
      h(
        'div', { className: 'table-scroll' },
        h(
          'table', { className: 'coverage-table' },
          h(
            'thead', null,
            h(
              'tr', null,
              h('th', null, '场景名称'),
              h('th', null, '审计状态'),
              h('th', null, '交互槽位'),
              h('th', null, '关联轨迹'),
              h('th', null, '历史阻滞帧'),
              h('th', null, '最近审计')
            )
          ),
          h(
            'tbody', null,
            store.sceneCoverageRows.map((row) => h(
              'tr',
              { className: 'cov-row', onClick: () => store.selectScene(row.scene.id, { enterStudio: true }) },
              h('td', null, h('strong', null, cleanText(row.scene.name))),
              h('td', null, Badge(STATUS_LABEL[row.scene.status] || row.scene.status, row.scene.status === 'audited' ? 'ok' : 'warn')),
              h('td', { style: { fontFamily: 'var(--mono)' } }, String(row.uxCount)),
              h('td', { style: { fontFamily: 'var(--mono)' } }, `${row.traceCount} 条 (${row.frameCount} 帧)`),
              h('td', null, row.problemCount > 0 ? Badge(`${row.problemCount} 帧阻滞`, 'err') : Badge('0 阻滞', 'ok')),
              h('td', { style: { fontFamily: 'var(--mono)', color: 'var(--text-muted)' } }, row.scene.last_audited || '—')
            ))
          )
        )
      )
    );

    const uxIndexBox = DetailsBox(
      `登记交互槽位索引 (${store.domain.allUxItems.length} 个 ux_id)`,
      '',
      [
        h(
          'div', { className: 'search-box', style: { marginBottom: '10px', maxWidth: '360px' } },
          h('input', {
            type: 'search',
            id: 'uxFilterInput',
            placeholder: '筛选 ux_id、按钮名或场景…',
            value: store.uxFilterQuery,
            onInput: (e) => store.setUxFilterQuery(e.target.value),
          })
        ),
        h('div', { id: 'auditUxList', className: 'ux-grid' }),
      ]
    );

    mount(
      container,
      subnav,
      h(
        'div', { className: 'kpi-grid' },
        KpiCard('场景走查覆盖率', `${cov.coverage_pct ?? 0}%`, 'var(--ok)'),
        KpiCard('已审 / 总场景', `${cov.audited ?? 0} / ${cov.total_scenes ?? 0}`),
        KpiCard('静态结构告警', warns.length, warns.length ? 'var(--warn)' : 'var(--ok)'),
        KpiCard('登记交互槽位 (ux_id)', cov.total_ux_ids ?? 0)
      ),
      h(
        'div', { className: 'audit-cols' },
        h(
          'div', { className: 'audit-panel' },
          h('div', { className: 'insp-card-title' }, h('span', null, `静态结构与不可逆边告警 (${warns.length})`)),
          warns.length
            ? warns.map((w) => h(
                'button',
                { className: 'warn-row', onClick: () => store.selectScene(w.scene_id, { pushCrumb: true, enterStudio: true }) },
                h(
                  'div', null,
                  h(
                    'div', { style: { display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' } },
                    Badge(WARN_LABEL[w.code] || w.code, w.severity === 'error' ? 'err' : 'warn'),
                    h('strong', null, cleanText(store.byId.get(w.scene_id)?.name || w.scene_id || '全局'))
                  ),
                  h('div', { className: 'node-need' }, cleanText(w.message))
                ),
                Badge('定位 →', 'accent')
              ))
            : h('div', { className: 'node-need' }, '零结构告警，本体设计健康。')
        ),
        h(
          'div', { className: 'audit-panel' },
          h('div', { className: 'insp-card-title' }, h('span', null, `待深潜 / 待复查队列 (${targets.length})`)),
          targets.length
            ? targets.map((t) => {
                const sid = t.scene_id || (typeof t === 'string' ? t : '');
                return h(
                  'button',
                  { className: 'warn-row', onClick: () => store.selectScene(sid, { pushCrumb: true, enterStudio: true }) },
                  h('span', null, cleanText(store.byId.get(sid)?.name || sid || String(t))),
                  Badge('进入解剖 →', 'warn')
                );
              })
            : h('div', { className: 'node-need' }, '所有声明场景已完成最近轮次走查。')
        )
      ),
      coverageTable,
      uxIndexBox
    );
    renderAuditUxList(store);
    return;
  }

  // Diff Sub-tab
  const makeSelect = (id, selectedId, onChange) => h(
    'select',
    { id, onChange: (e) => onChange(e.target.value) },
    store.validTraces.map((t) => {
      const m = store.traceMetaMap.get(t.run_id);
      return h(
        'option',
        { value: t.run_id, selected: t.run_id === selectedId },
        `${m?.displayTitle || t.run_id} (${m?.frameCount || 0} 帧)`
      );
    })
  );

  const controls = h(
    'div', { className: 'diff-controls' },
    h('div', { className: 'diff-pair-group' }, Badge('旧版基线'), makeSelect('selDiffOld', store.diffOldId, (v) => store.setDiffPair(v, store.diffNewId))),
    h('span', { className: 'diff-vs-sep' }, 'VS'),
    h('div', { className: 'diff-pair-group' }, Badge('新版复测', 'accent'), makeSelect('selDiffNew', store.diffNewId, (v) => store.setDiffPair(store.diffOldId, v))),
    PillBtn({ label: '重新比对', primary: true, onClick: () => store.loadDiff() })
  );

  let bodyNodes = [];
  if (store.validTraces.length < 2) {
    bodyNodes = [EmptyStage('需要至少两条有效走查轨迹', '当前有效轨迹不足两条，无法开展跨版本语义对照。')];
  } else if (store.diffLoading) {
    bodyNodes = [h('div', { className: 'audit-panel' }, '正在计算语义 Diff 与覆盖缺口…')];
  } else if (store.diffError) {
    bodyNodes = [h('div', { className: 'audit-panel', style: { color: 'var(--err)' } }, `语义对照请求失败：${store.diffError}`)];
  } else if (store.diffResult) {
    const dr = store.diffResult;
    const changes = dr.changes || [];
    const dCov = dr.coverage || {};
    const improved = changes.filter((c) => c.status === 'improved').length;
    const regressed = changes.filter((c) => c.status === 'regressed').length;
    const notRetestedList = Object.entries(dCov.not_retested || {});
    const firstObsList = Object.entries(dCov.first_observed || {});
    const oldTraceObj = store.validTraces.find((t) => t.run_id === store.diffOldId) || null;
    const groupedUntested = groupUntestedScopes(store.domain, dCov.not_retested, oldTraceObj);

    const filteredChanges = changes.filter((c) => {
      if (store.diffFilter === 'all') return true;
      if (store.diffFilter === 'other') return c.status !== 'improved' && c.status !== 'regressed';
      return c.status === store.diffFilter;
    });

    const filterBar = changes.length > 0 ? h(
      'div', { className: 'diff-filter-bar' },
      [
        ['all', `全部变更 (${changes.length})`],
        ['regressed', `仅看退化 (${regressed})`],
        ['improved', `仅看改善 (${improved})`],
        ['other', `其他 (${changes.length - improved - regressed})`],
      ].map(([key, label]) => PillBtn({
        label,
        active: store.diffFilter === key,
        action: `diff-filter:${key}`,
        onClick: () => store.setDiffFilter(key),
      }))
    ) : null;

    const changeCards = filteredChanges.length
      ? filteredChanges.map((c) => {
          const oldF = findFrameById(store.diffOldId, c.old_frame);
          const newF = findFrameById(store.diffNewId, c.new_frame);
          const statusCls = c.status === 'improved' ? 'ok' : c.status === 'regressed' ? 'err' : 'warn';
          const statusTag = c.status === 'improved' ? '已消项' : c.status === 'regressed' ? '新退化' : (DIFF_STATUS_LABEL[c.status] || c.status);
          const sc = parseDiffScope(store.domain, c.scope);
          const summaryText = summarizeDiffChange(c);
          const attrSource = newF?.friction_target ? newF : (oldF?.friction_target ? oldF : (newF || oldF));
          const attr = attrSource ? resolveFrictionTarget(store.byId, store.actionsByUxId, attrSource) : null;
          return h(
            'div', { className: 'diff-change-card' },
            h(
              'div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' } },
              h(
                'div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                Badge(statusTag, statusCls),
                h('strong', { style: { fontSize: '14px' }, title: sc.raw }, sc.sceneName),
                attr && Badge(
                  attr.targetLabel === (SCOPE_LABEL[attr.scope] || attr.scope)
                    ? attr.targetLabel
                    : `${SCOPE_LABEL[attr.scope] || attr.scope}：${attr.targetLabel}`,
                  attr.inferred ? '' : 'violet'
                ),
                sc.viewport && Badge(sc.viewport),
                sc.focus && Badge(sc.focus, 'accent')
              ),
              h(
                'div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                (attr?.componentId || attr?.relatedComponentIds?.[0]) && PillBtn({
                  label: '定位热区',
                  style: { padding: '2px 8px' },
                  onClick: () => store.selectScene(sc.sceneId, { enterStudio: true, compId: attr.componentId || attr.relatedComponentIds[0] }),
                }),
                PillBtn({
                  label: '复制上下文',
                  style: { padding: '2px 8px' },
                  onClick: () => store.copyDevContext(buildDevContext({
                    title: `Diff: ${sc.sceneName}`,
                    sceneId: sc.sceneId,
                    targetLabel: attr ? `${SCOPE_LABEL[attr.scope] || attr.scope}（${attr.inferred ? '自动推断' : '精确归因'}）：${attr.targetLabel}` : '',
                    scope: sc.raw,
                    traceId: `${store.diffOldId} -> ${store.diffNewId}`,
                    frameId: `${c.old_frame} -> ${c.new_frame}`,
                    uxIds: attr?.uxId ? [attr.uxId] : [],
                    assertions: Object.entries(c.assertion_flips || {}).map(([k, fl]) => `${k}: ${fl.before}->${fl.after}`),
                    imagePath: newF?.image_path || oldF?.image_path || '',
                  })),
                }),
                oldF && PillBtn({
                  label: '看改版前帧 ↗',
                  style: { padding: '2px 8px' },
                  onClick: () => store.jumpToDiffFrame(store.diffOldId, c.old_frame, { fromAudit: true }),
                }),
                newF && PillBtn({
                  label: '看改版后帧 ↗',
                  primary: true,
                  style: { padding: '2px 8px' },
                  onClick: () => store.jumpToDiffFrame(store.diffNewId, c.new_frame, { fromAudit: true }),
                })
              )
            ),
            h('div', { className: 'diff-summary-line' }, summaryText),
            h(
              'div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } },
              c.friction?.before !== c.friction?.after && Badge(
                `体验摩擦：${FRICTION_LABEL[c.friction?.before] || c.friction?.before} → ${FRICTION_LABEL[c.friction?.after] || c.friction?.after}`,
                'accent'
              ),
              (c.resolved_invariants || []).map((inv) => Badge(`已修复违背：${inv}`, 'ok')),
              (c.new_invariants || []).map((inv) => Badge(`新增违背：${inv}`, 'err')),
              (c.resolved_missing_affordances || []).map((m) => Badge(`已补齐入口：${m}`, 'ok')),
              (c.new_missing_affordances || []).map((m) => Badge(`新增缺口：${m}`, 'err')),
              Object.entries(c.assertion_flips || {}).map(([ak, fl]) => Badge(
                `${formatAssertionKey(store.domain, ak)}: ${fl.before ? '满足' : '违背'} → ${fl.after ? '满足' : '违背'}`,
                fl.after ? 'ok' : 'err',
                { title: ak }
              ))
            ),
            (oldF?.image_path || newF?.image_path) && h(
              'div', { className: 'diff-shots' },
              ['改版前', '改版后'].map((tag, idx) => {
                const frameObj = idx === 0 ? oldF : newF;
                const fid = idx === 0 ? c.old_frame : c.new_frame;
                return h(
                  'div', { className: 'diff-shot-box' },
                  h(
                    'div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' } },
                    Badge(`${tag} (${fid})`, idx === 1 ? 'accent' : ''),
                    frameObj?.image_path && PillBtn({
                      label: '放大对比 ↗',
                      style: { padding: '2px 7px', fontSize: '11px' },
                      onClick: () => store.openLightbox({
                        src: frameObj.image_path,
                        title: `${sc.sceneName} · ${tag} (${fid})`,
                        sub: cleanText(frameObj.visual_focus || summaryText),
                      }),
                    })
                  ),
                  frameObj?.image_path
                    ? h('img', {
                        src: imgUrl(frameObj.image_path),
                        alt: tag,
                        onClick: () => store.openLightbox({
                          src: frameObj.image_path,
                          title: `${sc.sceneName} · ${tag} (${fid})`,
                          sub: cleanText(frameObj.visual_focus || summaryText),
                        }),
                      })
                    : h('div', { className: 'node-need' }, '无截图'),
                  frameObj?.visual_focus && h('div', { className: 'node-need' }, cleanText(frameObj.visual_focus))
                );
              })
            )
          );
        })
      : [h('div', { className: 'audit-panel' }, changes.length ? '当前筛选条件下无匹配变更项。' : `相同作用域下未检测到体验变更（共匹配 ${dr.compared_scopes || 0} 个同域作用域）。`)];

    const covBlocks = [];
    if (groupedUntested.length) {
      covBlocks.push(DetailsBox(
        `未复测旧作用域 (${notRetestedList.length} 项 · ${groupedUntested.length} 个场景)`,
        '',
        groupedUntested.map((grp) => h(
          'div', { className: 'untested-group' },
          h(
            'div', { className: 'untested-group-head' },
            h('strong', null, grp.sceneName),
            grp.highRiskCount > 0 && Badge(`高危 ${grp.highRiskCount} 项（旧版曾有阻滞）`, 'err'),
            Badge(`${grp.items.length} 项`)
          ),
          h(
            'div', { className: 'untested-chips' },
            grp.items.map((it) => Badge(
              `${it.focus || '默认'} · ${it.viewport || ''} (${it.frameId})`,
              it.highRisk ? 'err' : 'warn',
              {
                title: `点击跳转到旧版帧 ${it.frameId}（${it.rawScope}）`,
                onClick: () => store.jumpToDiffFrame(store.diffOldId, it.frameId, { fromAudit: true }),
              }
            ))
          )
        )),
        { display: 'flex', flexDirection: 'column', gap: '10px' }
      ));
    }
    if (firstObsList.length) {
      covBlocks.push(DetailsBox(
        `新版首测作用域 (${firstObsList.length})`,
        '',
        firstObsList.map(([scRaw, fid]) => {
          const sc = parseDiffScope(store.domain, scRaw);
          return Badge(`${sc.sceneName} · ${sc.focus || '默认'} (${fid})`, 'accent', {
            title: scRaw,
            onClick: () => store.jumpToDiffFrame(store.diffNewId, fid, { fromAudit: true }),
          });
        }),
        { display: 'flex', flexWrap: 'wrap', gap: '6px' }
      ));
    }

    bodyNodes = [
      h(
        'div', { className: 'kpi-grid' },
        KpiCard('共同比对作用域', dr.compared_scopes || 0),
        KpiCard('体验改善项', improved, 'var(--ok)'),
        KpiCard('体验退化项', regressed, 'var(--err)'),
        KpiCard('未复测旧作用域', notRetestedList.length, 'var(--warn)'),
        KpiCard('新版首测作用域', firstObsList.length, 'var(--accent)')
      ),
      filterBar,
      ...changeCards,
      covBlocks.length > 0 && h('div', { className: cx('audit-cols', covBlocks.length === 1 && 'single') }, covBlocks),
    ];
  }

  mount(container, subnav, controls, bodyNodes);
}
