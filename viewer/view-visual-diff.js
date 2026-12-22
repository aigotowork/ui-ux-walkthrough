import {
  h, mount, cx, cleanText, imgUrl,
  Badge, PillBtn, KpiCard, EmptyStage,
} from './ui.js';

const VDIFF_CLI_CMD = 'ux.py visual-diff --contract visual-contract.json --frames <frames>.yaml --out .pm/experiments/<run>-visual-diff.json';

const ELIGIBILITY_META = {
  comparable: { label: '可比对 (Comparable)', short: '可比对', tone: 'ok' },
  unassessed: { label: '未评估 (Unassessed)', short: '未评估', tone: 'warn' },
  out_of_scope: { label: '超出范围 (Out of Scope)', short: '超出范围', tone: '' },
};

const CRITERIA_STATUS_LABEL = {
  pending_review: { label: '待人工核验', tone: 'warn' },
  pass: { label: '通过', tone: 'ok' },
  passed: { label: '通过', tone: 'ok' },
  fail: { label: '未通过', tone: 'err' },
  failed: { label: '未通过', tone: 'err' },
};

function formatScope(scope) {
  if (!scope || typeof scope !== 'object') return '未声明作用域';
  const parts = [scope.scene, scope.region, scope.viewport, scope.variant].filter(Boolean);
  return parts.join(' · ');
}

function formatSize(dim) {
  if (!Array.isArray(dim) || dim.length < 2) return '—';
  return `${dim[0]}×${dim[1]}`;
}

function formatPercent(val) {
  if (typeof val !== 'number' || Number.isNaN(val)) return '—';
  return `${(val * 100).toFixed(2)}%`;
}

function pickActiveItem(results, selectedId) {
  if (!results.length) return null;
  if (selectedId) {
    const exact = results.find((r) => r.binding_id === selectedId);
    if (exact) return exact;
  }
  return results.find((r) => r.eligibility === 'comparable') || results[0];
}

function buildExtraMetrics(comp) {
  if (!comp || typeof comp !== 'object') return [];
  const known = new Set([
    'engine', 'status', 'baseline_size', 'observed_size', 'size_match',
    'aspect_ratio_delta', 'mean_pixel_delta', 'normalized_pixel_delta',
    'baseline_bytes', 'observed_bytes', 'missing',
  ]);
  const extras = [];
  for (const [k, v] of Object.entries(comp)) {
    if (known.has(k)) continue;
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') {
      extras.push([k, typeof v === 'number' ? String(Number(v.toFixed(4))) : String(v)]);
    }
  }
  return extras;
}

function renderSplitSlider(store, item) {
  let pos = Math.max(0, Math.min(100, Number(store.visualSliderPos ?? 50)));
  let stageEl = null;
  let rangeEl = null;
  let readoutEl = null;
  let dragging = false;

  const applyPos = (nextPos) => {
    pos = Math.max(0, Math.min(100, Math.round(nextPos)));
    store.visualSliderPos = pos;
    if (stageEl) stageEl.style.setProperty('--split-pos', `${pos}%`);
    if (rangeEl && Number(rangeEl.value) !== pos) rangeEl.value = String(pos);
    if (readoutEl) readoutEl.textContent = `基准 ${pos}% / 实景 ${100 - pos}%`;
  };

  const updateFromClientX = (clientX) => {
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    applyPos(pct);
  };

  const baseSrc = imgUrl(item.baseline_image);
  const obsSrc = imgUrl(item.observed_image);

  return h(
    'div', { className: 'vdiff-slider-wrap' },
    h(
      'div',
      {
        className: 'vdiff-slider-stage',
        style: { '--split-pos': `${pos}%` },
        ref: (el) => { stageEl = el; },
        onPointerdown: (e) => {
          dragging = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          updateFromClientX(e.clientX);
        },
        onPointermove: (e) => {
          if (!dragging) return;
          updateFromClientX(e.clientX);
        },
        onPointerup: () => { dragging = false; },
        onPointercancel: () => { dragging = false; },
      },
      h('img', {
        className: 'vdiff-img-observed',
        src: obsSrc,
        alt: `实景截图：${item.label || item.binding_id}`,
        draggable: 'false',
      }),
      h(
        'div', { className: 'vdiff-slider-overlay' },
        h('img', {
          className: 'vdiff-img-baseline',
          src: baseSrc,
          alt: `基准设计稿：${item.label || item.binding_id}`,
          draggable: 'false',
        })
      ),
      h(
        'div', { className: 'vdiff-slider-divider', 'aria-hidden': 'true' },
        h('span', { className: 'vdiff-slider-handle' }, '⇆')
      ),
      h('span', { className: 'vdiff-corner-tag left' }, '基准 Baseline'),
      h('span', { className: 'vdiff-corner-tag right' }, '实景 Observed')
    ),
    h(
      'div', { className: 'vdiff-slider-controls' },
      h('label', { className: 'vdiff-slider-label', for: 'vdiffSplitRange' }, '滑块位置'),
      h('input', {
        id: 'vdiffSplitRange',
        className: 'vdiff-range-input',
        type: 'range',
        min: '0',
        max: '100',
        step: '1',
        value: String(pos),
        'aria-label': '基准图与实景图分割滑块位置（支持方向键微调）',
        ref: (el) => { rangeEl = el; },
        onInput: (e) => applyPos(Number(e.target.value)),
      }),
      h('span', {
        className: 'vdiff-slider-readout',
        ref: (el) => { readoutEl = el; },
      }, `基准 ${pos}% / 实景 ${100 - pos}%`),
      h(
        'div', { className: 'vdiff-slider-presets' },
        [0, 50, 100].map((v) => PillBtn({
          label: `${v}%`,
          onClick: () => applyPos(v),
        }))
      )
    )
  );
}

function renderSideBySide(store, item, comp) {
  const titleBase = `${item.label || item.binding_id} · 基准 Baseline`;
  const titleObs = `${item.label || item.binding_id} · 实景 Observed (${item.frame_id || ''})`;
  return h(
    'div', { className: 'vdiff-sbs' },
    h(
      'div', { className: 'vdiff-shot-card' },
      h(
        'div', { className: 'vdiff-shot-head' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, Badge('基准 Baseline', 'violet'), comp?.baseline_size && Badge(formatSize(comp.baseline_size))),
        item.baseline_image && PillBtn({
          label: '放大 ↗',
          onClick: () => store.openLightbox({ src: item.baseline_image, title: titleBase, sub: item.baseline_image }),
        })
      ),
      item.baseline_image
        ? h('img', {
            src: imgUrl(item.baseline_image),
            alt: titleBase,
            onClick: () => store.openLightbox({ src: item.baseline_image, title: titleBase, sub: item.baseline_image }),
          })
        : h('div', { className: 'vdiff-missing-box' }, '基准图路径缺失'),
      h('div', { className: 'vdiff-path-sub' }, item.baseline_image || '—')
    ),
    h(
      'div', { className: 'vdiff-shot-card' },
      h(
        'div', { className: 'vdiff-shot-head' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, Badge(`实景 Observed${item.frame_id ? ` · ${item.frame_id}` : ''}`, 'accent'), comp?.observed_size && Badge(formatSize(comp.observed_size))),
        item.observed_image && PillBtn({
          label: '放大 ↗',
          onClick: () => store.openLightbox({ src: item.observed_image, title: titleObs, sub: item.observed_image }),
        })
      ),
      item.observed_image
        ? h('img', {
            src: imgUrl(item.observed_image),
            alt: titleObs,
            onClick: () => store.openLightbox({ src: item.observed_image, title: titleObs, sub: item.observed_image }),
          })
        : h('div', { className: 'vdiff-missing-box' }, '实景截图路径缺失'),
      h('div', { className: 'vdiff-path-sub' }, item.observed_image || '—')
    )
  );
}

export function renderVisualDiff(store) {
  const root = document.querySelector('#visualDiffLayout');
  if (!root) return;
  const diffs = store.visualDiffs || [];

  if (!diffs.length) {
    mount(
      root,
      h(
        'div', { className: 'empty-workbench' },
        EmptyStage(
          '尚未检测到视觉基准对照报告 (*-visual-diff.json)',
          'Visual Diff 仅对 visual-contract.json 中显式声明为 role="baseline"、且与 I/P 帧在 (scene, region, viewport, variant) 精确匹配的绑定执行像素与验收项对照（inspiration/asset 或 T-frame 不会误判为偏差）。运行下方命令后点击右上角 ↻ 刷新。',
          h(
            'div', { className: 'cli-guide-box' },
            h('code', { className: 'cli-code' }, VDIFF_CLI_CMD),
            PillBtn({
              label: '复制命令',
              primary: true,
              action: 'copy-vdiff-cli',
              onClick: () => store.copyDevContext(VDIFF_CLI_CMD, '已复制 Visual Diff CLI 命令'),
            })
          )
        )
      )
    );
    return;
  }

  const current = store.currentVisualDiff;
  const report = current?.report || {};
  const results = Array.isArray(report.results) ? report.results : [];
  const summary = report.summary || {};
  const groups = {
    comparable: results.filter((r) => r.eligibility === 'comparable'),
    unassessed: results.filter((r) => r.eligibility === 'unassessed'),
    out_of_scope: results.filter((r) => r.eligibility === 'out_of_scope'),
  };
  const active = pickActiveItem(results, store.visualBindingId);

  const rail = h(
    'aside', { className: 'vdiff-rail', 'aria-label': '视觉契约绑定列表' },
    h(
      'div', { className: 'vdiff-rail-head' },
      h('div', { className: 'insp-card-title' }, h('span', null, `视觉基准报告 (${diffs.length})`), report.group && Badge(report.group, 'violet')),
      diffs.length > 1
        ? h(
            'select',
            {
              className: 'vdiff-run-select',
              'aria-label': '选择视觉对照报告',
              value: String(store.visualDiffIdx),
              onChange: (e) => store.selectVisualDiff(Number(e.target.value)),
            },
            diffs.map((d, idx) => {
              const hasDup = diffs.filter((x) => x.run_id === d.run_id).length > 1;
              const suffix = hasDup && d.file ? ` · ${String(d.file).replace(/^.*\//, '').replace(/\.json$/i, '')}` : '';
              return h(
                'option',
                { value: String(idx), selected: idx === store.visualDiffIdx },
                `${d.run_id}${suffix} (${d.report?.summary?.comparable ?? 0} 可比对)`
              );
            })
          )
        : h('div', { className: 'trace-id-sub' }, current.run_id),
      h(
        'div', { className: 'vdiff-rail-summary' },
        Badge(`可比对 ${summary.comparable ?? groups.comparable.length}`, 'ok'),
        Badge(`未评估 ${summary.unassessed ?? groups.unassessed.length}`, 'warn'),
        Badge(`超范围 ${summary.out_of_scope ?? groups.out_of_scope.length}`)
      )
    ),
    ['comparable', 'unassessed', 'out_of_scope'].map((bucket) => {
      const list = groups[bucket];
      const meta = ELIGIBILITY_META[bucket];
      return h(
        'div', { className: 'vdiff-group' },
        h(
          'div', { className: 'vdiff-group-title' },
          h('span', null, meta.label),
          Badge(String(list.length), meta.tone)
        ),
        list.length
          ? list.map((item) => {
              const comp = item.comparison;
              const isSel = active && item.binding_id === active.binding_id;
              return h(
                'button',
                {
                  className: cx('vdiff-binding-item', isSel && 'active'),
                  dataset: { action: `select-vdiff-binding:${item.binding_id}` },
                  onClick: () => store.selectVisualBinding(item.binding_id),
                },
                h(
                  'div', { className: 'vdiff-binding-top' },
                  h('span', { className: 'vdiff-binding-name' }, cleanText(item.label || item.binding_id || '未命名绑定')),
                  Badge(`role=${item.role || 'unknown'}`, item.role === 'baseline' ? 'violet' : '')
                ),
                item.scope && h('div', { className: 'vdiff-binding-scope' }, formatScope(item.scope)),
                bucket === 'comparable' && comp?.status === 'compared'
                  ? h(
                      'div', { className: 'vdiff-binding-delta' },
                      Badge(comp.size_match ? '尺寸一致' : '尺寸偏差', comp.size_match ? 'ok' : 'warn'),
                      comp.mean_pixel_delta !== null && comp.mean_pixel_delta !== undefined
                        && h('span', null, `Δpx ${comp.mean_pixel_delta}`)
                    )
                  : h('div', { className: 'vdiff-binding-reason' }, cleanText(item.reason || '未提供原因'))
              );
            })
          : h('div', { className: 'node-need', style: { padding: '4px 6px' } }, '无此类绑定')
      );
    })
  );

  let mainContent;
  if (current.error) {
    mainContent = [EmptyStage('视觉基准报告解析失败', current.error)];
  } else if (!active) {
    mainContent = [EmptyStage('当前报告中无绑定项', 'visual-contract.json 中没有可展示的 bindings 记录。')];
  } else {
    const elig = ELIGIBILITY_META[active.eligibility] || { short: active.eligibility, tone: '' };
    const comp = active.comparison || null;
    const criteria = Array.isArray(active.criteria) ? active.criteria : [];
    const canCompareImages = active.eligibility === 'comparable' && comp?.status !== 'missing_image' && active.baseline_image && active.observed_image;

    const detailHeader = h(
      'div', { className: 'vdiff-detail-head' },
      h(
        'div', { className: 'vdiff-detail-title-row' },
        h(
          'div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
          h('strong', { style: { fontSize: '16px' } }, cleanText(active.label || active.binding_id)),
          Badge(elig.short, elig.tone),
          Badge(`role=${active.role || 'unknown'}`, active.role === 'baseline' ? 'violet' : ''),
          active.decision_ref && Badge(active.decision_ref, 'accent'),
          active.frame_id && Badge(`帧 ${active.frame_id}`)
        ),
        h(
          'div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
          active.frame_id && store.validTraces.some((t) => t.run_id === report.run_id) && PillBtn({
            label: '查看实景帧 ↗',
            onClick: () => store.jumpToDiffFrame(report.run_id, active.frame_id, {
              returnMode: 'visual-diff',
              returnLabel: '返回视觉基准',
            }),
          }),
          active.eligibility === 'comparable' && canCompareImages && h(
            'div', { className: 'vdiff-mode-toggle', role: 'group', 'aria-label': '对比显示模式' },
            PillBtn({
              label: '并排对照',
              active: store.visualCompareMode === 'side-by-side',
              action: 'vdiff-mode:side-by-side',
              onClick: () => store.setVisualCompareMode('side-by-side'),
            }),
            PillBtn({
              label: '滑块对比',
              active: store.visualCompareMode === 'slider',
              action: 'vdiff-mode:slider',
              onClick: () => store.setVisualCompareMode('slider'),
            })
          )
        )
      ),
      h(
        'div', { className: 'vdiff-scope-row' },
        h('code', { className: 'ux-code' }, active.binding_id || '—'),
        active.scope && h('span', { className: 'node-need' }, `作用域：${formatScope(active.scope)}`),
        comp?.engine && Badge(`引擎：${comp.engine}`)
      )
    );

    const bodyBlocks = [detailHeader];

    if (active.eligibility !== 'comparable') {
      bodyBlocks.push(
        h(
          'div', { className: 'vdiff-reason-panel' },
          h('div', { className: 'insp-card-title' }, h('span', null, active.eligibility === 'unassessed' ? '为何未纳入视觉对照 (Unassessed)' : '为何超出当前比对范围 (Out of Scope)')),
          h('p', { className: 'vdiff-reason-text' }, cleanText(active.reason || '未满足视觉基准比对契约条件。')),
          h('div', { className: 'node-need' }, '契约规则：仅当 role="baseline"、具备非空 decision_ref 与 criteria，且在 I-frame / P-frame 中存在完全一致的 (scene, region, viewport, variant) 时才会进入像素与验收项比对。')
        )
      );
      if (active.baseline_image) {
        bodyBlocks.push(
          h(
            'div', { className: 'audit-panel' },
            h('div', { className: 'insp-card-title' }, h('span', null, '声明的视觉素材')),
            h('div', { className: 'vdiff-single-preview' },
              h('img', {
                src: imgUrl(active.baseline_image),
                alt: active.label || active.binding_id,
                onClick: () => store.openLightbox({ src: active.baseline_image, title: active.label || active.binding_id, sub: active.baseline_image }),
              })
            ),
            h('div', { className: 'vdiff-path-sub' }, active.baseline_image)
          )
        );
      }
    } else {
      // Comparable item
      if (comp?.status === 'missing_image') {
        bodyBlocks.push(
          h(
            'div', { className: 'vdiff-reason-panel is-warn' },
            h('div', { className: 'insp-card-title' }, h('span', null, '图片文件缺失，无法渲染图像对照')),
            h('p', { className: 'vdiff-reason-text' }, `缺失项：${(comp.missing || []).join('，') || '未知路径'}`)
          )
        );
      } else if (canCompareImages) {
        bodyBlocks.push(
          h(
            'div', { className: 'audit-panel' },
            store.visualCompareMode === 'slider'
              ? renderSplitSlider(store, active)
              : renderSideBySide(store, active, comp)
          )
        );
      }

      if (comp && comp.status !== 'missing_image') {
        const extras = buildExtraMetrics(comp);
        const scores = comp.scores && typeof comp.scores === 'object' ? comp.scores : null;
        const metricCards = scores
          ? [
              KpiCard('综合还原度 (Overall)', `${Math.round((Number(comp.overall ?? scores.overall ?? 0)) * 100)}%`, (comp.verdict === 'match' ? 'var(--ok)' : 'var(--warn)')),
              KpiCard('判定 (Verdict)', String(comp.verdict || '—'), comp.verdict === 'match' ? 'var(--ok)' : 'var(--warn)'),
              KpiCard('结构 / 色板', `${Math.round(Number(scores.structure ?? 0) * 100)}% / ${Math.round(Number(scores.paletteMatch ?? scores.color ?? 0) * 100)}%`, 'var(--accent)'),
              KpiCard('基准 / 实景尺寸', `${comp.compSize || formatSize(comp.baseline_size)} / ${comp.buildSize || formatSize(comp.observed_size)}`, comp.size_match ? 'var(--ok)' : 'var(--warn)'),
            ]
          : [
              KpiCard('基准尺寸 / 实景尺寸', `${formatSize(comp.baseline_size)} / ${formatSize(comp.observed_size)}`, comp.size_match ? 'var(--ok)' : 'var(--warn)'),
              KpiCard('纵横比偏差', comp.aspect_ratio_delta !== null && comp.aspect_ratio_delta !== undefined ? String(comp.aspect_ratio_delta) : '—', (comp.aspect_ratio_delta || 0) > 0.05 ? 'var(--warn)' : 'var(--ok)'),
              KpiCard('平均像素偏差 (Mean Δpx)', comp.mean_pixel_delta !== null && comp.mean_pixel_delta !== undefined ? String(comp.mean_pixel_delta) : '未计算', 'var(--accent)'),
              KpiCard('归一化偏差率', formatPercent(comp.normalized_pixel_delta), 'var(--text)'),
              ...extras.map(([k, v]) => KpiCard(k, v, 'var(--violet)')),
            ];
        bodyBlocks.push(h('div', { className: 'kpi-grid' }, metricCards));

        const regions = Array.isArray(comp.regions) ? comp.regions : [];
        if (regions.length) {
          bodyBlocks.push(
            h(
              'div', { className: 'audit-panel' },
              h(
                'div', { className: 'insp-card-title' },
                h('span', null, `区域级还原核验 Regions (${regions.length})`),
                comp.region_spec_used ? Badge('VisualContract 区域契约', 'violet') : Badge('自动分带', '')
              ),
              h(
                'div', { className: 'vdiff-criteria-list' },
                regions.map((reg) => {
                  const rs = reg.score || {};
                  const off = reg.offset || {};
                  const verdictTone = reg.verdict === 'match' ? 'ok' : 'warn';
                  return h(
                    'div', { className: 'vdiff-criterion-row', style: { cursor: 'default', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' } },
                    h(
                      'div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
                      h('code', { className: 'ux-code' }, String(reg.id || 'region')),
                      Badge(String(reg.kind || 'band')),
                      Badge(String(reg.verdict || '—'), verdictTone)
                    ),
                    h(
                      'div', { className: 'node-need', style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } },
                      h('span', null, `综合 ${Math.round(Number(rs.overall ?? 0) * 100)}%`),
                      h('span', null, `结构 ${Math.round(Number(rs.structure ?? 0) * 100)}%`),
                      h('span', null, `色彩 ${Math.round(Number(rs.color ?? 0) * 100)}%`),
                      h('span', null, `偏移 dx=${off.dx ?? 0}, dy=${off.dy ?? 0}`)
                    )
                  );
                })
              )
            )
          );
        }
      }
    }

    // Criteria checklist
    bodyBlocks.push(
      h(
        'div', { className: 'audit-panel' },
        h(
          'div', { className: 'insp-card-title' },
          h('span', null, `验收项清单 Criteria (${criteria.length})`),
          h('span', { style: { color: 'var(--text-muted)', fontWeight: '500' } }, '可勾选用于本轮走查人工核验')
        ),
        criteria.length
          ? h(
              'div', { className: 'vdiff-criteria-list' },
              criteria.map((c, idx) => {
                const text = typeof c === 'string' ? c : (c.criterion || String(c));
                const status = typeof c === 'object' ? (c.status || 'pending_review') : 'pending_review';
                const stMeta = CRITERIA_STATUS_LABEL[status] || { label: status, tone: '' };
                const checkKey = `${current.run_id}::${active.binding_id}::${idx}`;
                const checked = Boolean(store.visualCriteriaChecks[checkKey]);
                return h(
                  'label', { className: cx('vdiff-criterion-row', checked && 'checked') },
                  h('input', {
                    type: 'checkbox',
                    checked,
                    onChange: (e) => store.toggleVisualCriterionCheck(checkKey, e.target.checked),
                  }),
                  h('span', { className: 'vdiff-criterion-text' }, cleanText(text)),
                  Badge(checked ? '已核验' : stMeta.label, checked ? 'ok' : stMeta.tone)
                );
              })
            )
          : h('div', { className: 'node-need' }, '该绑定未声明 criteria 验收条目。')
      )
    );

    mainContent = bodyBlocks;
  }

  const main = h('div', { className: 'vdiff-main' }, mainContent);
  mount(root, rail, main);
}
