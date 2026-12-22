import {
  h, mount, cx, cleanText, imgUrl,
  Badge, PillBtn, KpiCard, EmptyStage,
} from './ui.js';

const LAYER_LABEL = {
  L1_mental_value: 'L1 心智与价值',
  L2_structure_flow: 'L2 结构与流程',
  L3_interaction_craft: 'L3 交互、风格与安全',
};

const DIM_LABEL = {
  product_completeness: '场景封装与完整度',
  commercial_conversion: '商业与转化',
  information_architecture: '信息层级与密度',
  interaction_experience: '交互体验与心流',
  aesthetic_metaphor: '视觉、媒体与微工艺',
  safety_trust: '安全与工程体感',
};

const MATURITY_LABEL = {
  toy: '玩具/Demo 级',
  functional: '可用级',
  commercial: '商业专业级',
};

const MATURITY_TONE = {
  toy: 'err',
  functional: 'warn',
  commercial: 'ok',
};

const ELEVATION_CAT_LABEL = {
  encapsulation: '场景封装',
  media_asset: '媒体素材',
  motion_microinteraction: '动效微交互',
  micro_widget: '微组件/小挂件',
  visual_craft: '视觉工艺',
  workflow_shortcut: '心流捷径',
};

const PRD_ALIGN_LABEL = {
  matches: '符合 PRD',
  violates_prd: '违背 PRD',
  prd_gap: 'PRD 漏场景',
  prd_flaw: 'PRD 设计缺陷',
  not_applicable: '不适用',
};

const DECISION_LABEL = {
  accept: '已采纳',
  reject: '已驳回',
  resolve_conflict: '分歧已裁决',
  note: '已批注',
};

const EVIDENCE_TIER_LABEL = {
  hard: '强证据',
  verified: '已核验',
  observational: '观察证据',
  unverified: '待补充',
};

const EVIDENCE_TIER_TONE = {
  hard: 'ok',
  verified: 'accent',
  observational: 'warn',
  unverified: 'err',
};

let openNoteKey = null;
const draftNotes = new Map();

function sevTone(sev) {
  if (sev === 'P0' || sev === 'P1') return 'err';
  if (sev === 'P2') return 'warn';
  return '';
}

function decisionTone(action) {
  if (action === 'accept' || action === 'resolve_conflict') return 'ok';
  if (action === 'reject') return 'err';
  return 'accent';
}

function findingTargetKey(it) {
  const tgt = it.target || {};
  if (tgt.scene_id && tgt.component_id) return `component:${tgt.scene_id}.${tgt.component_id}`;
  if (tgt.scene_id) return `scene:${tgt.scene_id}`;
  if (tgt.ux_id) return `ux_id:${tgt.ux_id}`;
  if (tgt.prd_screen_id) return `prd_screen:${tgt.prd_screen_id}`;
  return 'global';
}

function findingNoteKey(it) {
  return `finding:${it.review_id || ''}::${it.finding_id || ''}`;
}

function buildOptimizationBrief(items) {
  const lines = ['# UI/UX Optimization Brief (from UX Atlas)', ''];
  items.forEach((it, idx) => {
    const tgt = Object.entries(it.target || {}).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(', ');
    lines.push(`## ${idx + 1}. [${it.severity} | ${it.layer} | ${it.dimension} | ${it.root_cause_layer}] ${it.title}`);
    lines.push(`- Author: \`${it.agent_id}\` (${it.role}) | Target: \`${tgt || 'global'}\`${it.consensus ? ' | MULTI-AGENT CONSENSUS' : ''}`);
    if (it.human_decision?.action) {
      lines.push(`- Human Decision: \`${it.human_decision.action}\` ${it.human_decision.note || ''}`.trim());
    }
    if (it.prd_alignment?.status) lines.push(`- PRD Alignment: \`${it.prd_alignment.status}\` ${it.prd_alignment.note || ''}`.trim());
    if (it.diagnosis?.root_cause) lines.push(`- Root Cause: ${it.diagnosis.root_cause}`);
    if (it.optimization?.target_state) lines.push(`- Target State: ${it.optimization.target_state}`);
    if (it.optimization?.verification_criteria) lines.push(`- Verification: ${it.optimization.verification_criteria}`);
    lines.push('');
  });
  return lines.join('\n');
}

function renderInlineNoteForm({ key, placeholder, initialNote, onSave, onCancel }) {
  const currentVal = draftNotes.has(key) ? draftNotes.get(key) : (initialNote || '');
  let inputEl = null;
  const submit = async (e) => {
    e.preventDefault();
    const text = (inputEl ? inputEl.value : currentVal).trim();
    const res = await onSave(text);
    if (res) {
      draftNotes.delete(key);
      openNoteKey = null;
    }
  };

  return h(
    'form',
    { className: 'review-decision-form', onSubmit: submit },
    h('input', {
      type: 'text',
      className: 'review-note-input',
      value: currentVal,
      placeholder,
      'aria-label': placeholder,
      ref: (el) => { inputEl = el; },
      onInput: (e) => { draftNotes.set(key, e.target.value); },
    }),
    PillBtn({
      label: '保存',
      primary: true,
      onClick: submit,
    }),
    PillBtn({
      label: '取消',
      onClick: (e) => {
        e.preventDefault();
        openNoteKey = null;
        onCancel();
      },
    })
  );
}

function renderFindingCard(store, it, { isDismissed = false, selected = false } = {}) {
  const tKey = findingTargetKey(it);
  const noteKey = findingNoteKey(it);
  const hd = it.human_decision || null;
  const isNoteOpen = openNoteKey === noteKey;
  const evStr = it.evidence_strength || null;
  const canViewScene = Boolean(it.target?.scene_id && store.byId.has(it.target.scene_id));
  const canReplayFrame = Boolean(it.evidence?.trace_id && it.evidence?.frame_refs?.length);

  return h(
    'article',
    {
      className: cx('review-card', isDismissed && 'dismissed', selected && 'selected'),
      onClick: (e) => {
        if (e.target && e.target.closest('button, input, form, a, select')) return;
        store.selectFinding(noteKey);
      },
    },
    h(
      'div', { className: 'review-card-head' },
      Badge(it.severity || 'P2', sevTone(it.severity)),
      Badge(LAYER_LABEL[it.layer] || it.layer),
      Badge(DIM_LABEL[it.dimension] || it.dimension),
      Badge(it.root_cause_layer || 'IA'),
      evStr ? Badge(`${EVIDENCE_TIER_LABEL[evStr.tier] || evStr.tier} ${evStr.score}`, EVIDENCE_TIER_TONE[evStr.tier] || '') : null,
      it.persona_id && it.journey_stage ? Badge(`${it.persona_id} · ${it.journey_stage}`) : null,
      it.consensus ? Badge('多 Agent 共识', 'accent') : null,
      it.prd_alignment?.status && it.prd_alignment.status !== 'not_applicable'
        ? Badge(
            PRD_ALIGN_LABEL[it.prd_alignment.status] || it.prd_alignment.status,
            it.prd_alignment.status === 'matches' ? 'ok' : 'warn'
          )
        : null,
      hd?.action
        ? Badge(DECISION_LABEL[hd.action] || hd.action, decisionTone(hd.action))
        : (isDismissed ? Badge('已驳回', 'err') : null),
      h('span', { className: 'review-author' }, `${it.agent_id} · ${it.role}`)
    ),
    h('h3', { className: 'review-title' }, cleanText(it.title)),
    it.diagnosis?.root_cause
      ? h('p', { className: 'review-meta-line' }, h('strong', null, '根因：'), cleanText(it.diagnosis.root_cause))
      : null,
    it.optimization?.target_state
      ? h('p', { className: 'review-meta-line' }, h('strong', null, '目标态：'), cleanText(it.optimization.target_state))
      : null,
    hd?.note
      ? h('p', { className: 'review-human-note' }, h('strong', null, '人工裁决：'), cleanText(hd.note))
      : null,
    (it.evidence?.screenshots || []).length
      ? h(
          'div', { className: 'review-shots' },
          ...(it.evidence.screenshots || []).map((shot, sIdx) => h(
            'button',
            {
              className: 'review-shot-thumb',
              title: `查看证据截图：${shot}`,
              onClick: () => store.openLightbox({
                src: shot,
                title: `${it.finding_id} · ${cleanText(it.title)}`,
                sub: `${it.agent_id} · ${shot}`,
              }),
            },
            h('img', { src: imgUrl(shot), alt: `证据截图 ${sIdx + 1}`, loading: 'lazy' }),
            h('span', null, shot.split('/').pop())
          ))
        )
      : null,
    h(
      'div', { className: 'review-decision-bar' },
      PillBtn({
        label: '采纳',
        active: hd?.action === 'accept',
        className: 'decision-btn-accept',
        onClick: () => store.submitReviewDecision({
          finding_id: it.finding_id,
          review_id: it.review_id,
          target_key: tKey,
          action: 'accept',
          note: '采纳并进入优化队列',
        }),
      }),
      PillBtn({
        label: '驳回',
        active: hd?.action === 'reject' || isDismissed,
        className: 'decision-btn-reject',
        onClick: () => store.submitReviewDecision({
          finding_id: it.finding_id,
          review_id: it.review_id,
          target_key: tKey,
          action: 'reject',
          note: '人工复核后驳回',
        }),
      }),
      PillBtn({
        label: isNoteOpen ? '收起说明' : '裁决说明',
        active: isNoteOpen,
        onClick: () => {
          openNoteKey = isNoteOpen ? null : noteKey;
          renderReviews(store);
        },
      })
    ),
    isNoteOpen
      ? renderInlineNoteForm({
          key: noteKey,
          placeholder: '填写裁决说明（如采纳理由、排期或驳回依据）',
          initialNote: hd?.note || '',
          onSave: (note) => store.submitReviewDecision({
            finding_id: it.finding_id,
            review_id: it.review_id,
            target_key: tKey,
            action: hd?.action || 'note',
            note: note || '已人工复核',
          }),
          onCancel: () => renderReviews(store),
        })
      : null,
    h(
      'div', { className: 'review-card-foot' },
      h(
        'span',
        { className: 'mono-meta' },
        Object.entries(it.target || {}).filter(([, v]) => v).map(([k, v]) => `${k}:${v}`).join(' · ')
      ),
      h(
        'div', { className: 'review-links' },
        canViewScene
          ? PillBtn({
              label: '查看实景',
              onClick: () => store.selectScene(it.target.scene_id, {
                enterStudio: true,
                compId: it.target.component_id || null,
              }),
            })
          : null,
        canReplayFrame
          ? PillBtn({
              label: '回放帧',
              onClick: () => store.jumpToDiffFrame(it.evidence.trace_id, it.evidence.frame_refs[0], {
                returnMode: 'reviews',
                returnLabel: '返回评审与优化',
              }),
            })
          : null,
        PillBtn({
          label: '复制此项 Brief',
          onClick: () => store.copyDevContext(buildOptimizationBrief([it]), `已复制 ${it.finding_id} 优化 Brief`),
        })
      )
    )
  );
}

function renderInlineEvidenceDock(store, selectedItem) {
  if (!selectedItem) {
    return h(
      'section', { className: 'decision-evidence-dock', 'aria-label': '内联证据检视面板' },
      EmptyStage('选择左侧评审项查看内联证据', '无需切换 Tab，右侧将直接汇总该问题的实景截图、帧链上下文、探针硬缺陷与优化验证标准。')
    );
  }

  const sceneId = selectedItem.target?.scene_id || null;
  const scene = sceneId ? store.byId.get(sceneId) : null;
  const ev = selectedItem.evidence || {};
  const evStr = selectedItem.evidence_strength || { score: 0, tier: 'unverified', signals: [] };
  const shots = [...(ev.screenshots || [])];
  if (!shots.length && scene?.preview_image) shots.push(scene.preview_image);

  // Find linked frame object from loaded traces
  let linkedFrame = null;
  const traceId = ev.trace_id || '';
  const firstFrameRef = (ev.frame_refs || [])[0] || '';
  if (traceId && firstFrameRef) {
    const tr = (store.allTraces || []).find((t) => t.run_id === traceId);
    linkedFrame = (tr?.doc?.frames || []).find((f) => f.frame_id === firstFrameRef) || null;
    if (linkedFrame?.image_path && !shots.includes(linkedFrame.image_path)) {
      shots.unshift(linkedFrame.image_path);
    }
  }

  // Find related machine probe hard defects
  const relatedProbeDefects = [];
  for (const p of store.probes || []) {
    for (const hd of p?.report?.hard_defects || []) {
      if (!sceneId || (hd.scene_id && hd.scene_id === sceneId) || (ev.probe_refs || []).some((ref) => String(ref).includes(hd.code || hd.id || ''))) {
        relatedProbeDefects.push(hd);
      }
    }
  }

  return h(
    'section', { className: 'decision-evidence-dock', 'aria-label': '内联证据检视面板' },
    h(
      'div', { className: 'evidence-dock-head' },
      h('div', { className: 'evidence-dock-title' }, `${selectedItem.finding_id} · 内联证据`),
      Badge(`${EVIDENCE_TIER_LABEL[evStr.tier] || evStr.tier} ${evStr.score}/100`, EVIDENCE_TIER_TONE[evStr.tier] || '')
    ),
    h('h3', { className: 'evidence-dock-heading' }, cleanText(selectedItem.title)),
    h(
      'div', { className: 'tag-cloud' },
      Badge(selectedItem.severity || 'P2', sevTone(selectedItem.severity)),
      Badge(selectedItem.root_cause_layer || 'IA'),
      ...(evStr.signals || []).map((sig) => Badge(`信号:${sig}`, 'accent'))
    ),
    shots.length
      ? h(
          'div', { className: 'evidence-preview-box' },
          h(
            'button',
            {
              className: 'evidence-hero-shot',
              title: '点击全屏查看证据截图',
              onClick: () => store.openLightbox({
                src: shots[0],
                title: `${selectedItem.finding_id} · ${cleanText(selectedItem.title)}`,
                sub: `${selectedItem.agent_id} · ${shots[0]}`,
              }),
            },
            h('img', { src: imgUrl(shots[0]), alt: '主证据截图' })
          ),
          shots.length > 1
            ? h(
                'div', { className: 'review-shots' },
                ...shots.slice(1).map((shot, idx) => h(
                  'button',
                  {
                    className: 'review-shot-thumb',
                    onClick: () => store.openLightbox({ src: shot, title: `${selectedItem.finding_id} · 证据 ${idx + 2}`, sub: shot }),
                  },
                  h('img', { src: imgUrl(shot), alt: `证据 ${idx + 2}`, loading: 'lazy' }),
                  h('span', null, shot.split('/').pop())
                ))
              )
            : null
        )
      : h('p', { className: 'review-meta-line' }, '该问题未附带截图路径。'),
    selectedItem.diagnosis?.user_mindset || selectedItem.diagnosis?.gap
      ? h(
          'div', { className: 'evidence-block' },
          h('strong', null, '用户心智与落差'),
          selectedItem.diagnosis?.user_mindset ? h('p', { className: 'review-meta-line' }, cleanText(selectedItem.diagnosis.user_mindset)) : null,
          selectedItem.diagnosis?.gap ? h('p', { className: 'review-meta-line' }, cleanText(selectedItem.diagnosis.gap)) : null
        )
      : null,
    linkedFrame
      ? h(
          'div', { className: 'evidence-block' },
          h('strong', null, `关联状态帧 (${linkedFrame.frame_id})`),
          h('p', { className: 'review-meta-line' }, cleanText(linkedFrame.visual_focus || linkedFrame.cognition_delta?.expectation || '已绑定帧链上下文'))
        )
      : null,
    ev.metrics
      ? h('div', { className: 'evidence-block' }, h('strong', null, '量化指标'), h('p', { className: 'review-meta-line mono-meta' }, cleanText(ev.metrics)))
      : null,
    relatedProbeDefects.length
      ? h(
          'div', { className: 'evidence-block' },
          h('strong', null, `关联机器探针硬缺陷 (${relatedProbeDefects.length})`),
          ...relatedProbeDefects.slice(0, 3).map((hd) => h(
            'p', { className: 'review-meta-line' },
            Badge(hd.severity || 'P1', 'err'), ' ', cleanText(hd.message || hd.title || hd.code || '硬缺陷')
          ))
        )
      : null,
    selectedItem.optimization?.verification_criteria
      ? h(
          'div', { className: 'evidence-block' },
          h('strong', null, '验收标准'),
          h('p', { className: 'review-meta-line' }, cleanText(selectedItem.optimization.verification_criteria))
        )
      : null
  );
}

export function renderReviews(store) {
  const root = document.querySelector('#reviewsLayout');
  if (!root) return;
  const agg = store.reviewsAggregate || {};
  const summary = agg.summary || {};
  const reviews = agg.reviews || [];

  if (!reviews.length) {
    mount(
      root,
      h(
        'div', { className: 'empty-workbench' },
        EmptyStage(
          '尚未检测到多 Agent 评审记录 (*-review.yaml)',
          '多个 Agent 可针对同一套场景/帧链/PRD 并发写入独立的 *-review.yaml（schema: ui-review-record/v5），Atlas 将自动聚合三层心智矩阵、共识与冲突、PRD 反馈及优化队列。',
          h(
            'div', { className: 'cli-guide-box' },
            h('code', { className: 'cli-code' }, 'ux.py brief --ontology .pm/ux-scene-graph.yaml --mode persuade --role conversion_critic'),
            h('code', { className: 'cli-code' }, 'ux.py review validate .pm/experiments/*-review.yaml --ontology .pm/ux-scene-graph.yaml')
          )
        )
      )
    );
    return;
  }

  const agents = summary.unique_agents || [];
  const personas = agg.persona_slices || [];
  const matchesFilters = (item) => {
    if (store.reviewLayerFilter !== 'all' && item.layer !== store.reviewLayerFilter) return false;
    if (store.reviewDimFilter !== 'all' && item.dimension !== store.reviewDimFilter) return false;
    if (store.reviewAgentFilter !== 'all' && item.agent_id !== store.reviewAgentFilter) return false;
    if (store.reviewPersonaFilter !== 'all' && `${item.persona_id || ''}::${item.journey_stage || ''}` !== store.reviewPersonaFilter) return false;
    return true;
  };
  const queue = (agg.optimization_queue || []).filter(matchesFilters);
  const allDismissed = agg.dismissed_findings || [];
  const dismissedQueue = store.showDismissedReviews ? allDismissed.filter(matchesFilters) : [];

  const header = h(
    'div', { className: 'reviews-head' },
    h(
      'div', { className: 'kpi-strip' },
      KpiCard(`评审份数 (${agents.length} 评审者)`, summary.reviews_count || 0),
      KpiCard('待优化项', summary.active_findings_count || 0, summary.active_findings_count > 0 ? 'var(--warn)' : 'var(--ok)'),
      KpiCard('强证据项', summary.hard_evidence_count || 0, 'var(--ok)'),
      KpiCard('多 Agent 共识', summary.consensus_count || 0, summary.consensus_count > 0 ? 'var(--accent)' : undefined),
      KpiCard('视角分歧', summary.conflict_count || 0, summary.conflict_count > 0 ? 'var(--err)' : undefined),
      KpiCard('跃迁提案', summary.elevations_count || 0, summary.elevations_count > 0 ? 'var(--accent)' : undefined),
      KpiCard('PRD 反馈', summary.prd_feedback_count || 0)
    ),
    h(
      'div', { className: 'reviews-actions' },
      summary.maturity_overall
        ? Badge(`成熟度: ${MATURITY_LABEL[summary.maturity_overall] || summary.maturity_overall}`, MATURITY_TONE[summary.maturity_overall] || '')
        : null,
      Badge(`rev ${agg.decisions_rev ?? 0}`),
      PillBtn({
        label: '导出 V6 ChangeSet',
        onClick: () => store.copyChangesetProposal(),
      }),
      PillBtn({
        label: '复制优化 Brief',
        primary: true,
        onClick: () => store.copyDevContext(buildOptimizationBrief(queue), `已复制 ${queue.length} 条优化 Brief`),
      })
    )
  );

  // 3-Layer x 5-Dimension Matrix
  const matrix = agg.matrix || {};
  const dimIds = Object.keys(DIM_LABEL);
  const matrixTable = h(
    'div', { className: 'reviews-matrix-wrap', tabIndex: 0, role: 'region', 'aria-label': '三层五维评审矩阵' },
    h(
      'table', { className: 'reviews-matrix' },
      h(
        'thead', null,
        h('tr', null,
          h('th', null, '心智层级 \\ 维度'),
          ...dimIds.map((d) => h('th', null, DIM_LABEL[d]))
        )
      ),
      h(
        'tbody', null,
        ...Object.keys(LAYER_LABEL).map((layer) => h(
          'tr', null,
          h('td', { className: 'matrix-layer-cell' }, LAYER_LABEL[layer]),
          ...dimIds.map((dim) => {
            const cell = matrix?.[layer]?.[dim] || { total: 0, P0: 0, P1: 0, P2: 0, P3: 0 };
            const active = store.reviewLayerFilter === layer && store.reviewDimFilter === dim;
            const tone = cell.P0 > 0 ? 'err' : (cell.P1 > 0 || cell.total > 0 ? 'warn' : 'muted');
            const sevParts = [];
            if (cell.P0) sevParts.push(`P0:${cell.P0}`);
            if (cell.P1) sevParts.push(`P1:${cell.P1}`);
            if (!sevParts.length && cell.P2) sevParts.push(`P2:${cell.P2}`);
            if (!sevParts.length && cell.P3) sevParts.push(`P3:${cell.P3}`);
            const cellText = cell.total > 0
              ? (sevParts.length ? `${cell.total} (${sevParts.join(' ')})` : String(cell.total))
              : '—';
            return h(
              'td',
              {
                className: cx('matrix-cell', tone, active && 'active'),
                onClick: () => {
                  if (active) {
                    store.setReviewFilter('layer', 'all');
                    store.setReviewFilter('dim', 'all');
                  } else {
                    store.reviewLayerFilter = layer;
                    store.reviewDimFilter = dim;
                    store.emit('all');
                  }
                },
              },
              cellText
            );
          })
        ))
      )
    )
  );

  const subTabs = h(
    'div', { className: 'reviews-toolbar' },
    h(
      'div', { className: 'pill-group' },
      PillBtn({
        label: `优化队列 (${queue.length})`,
        active: store.reviewSubTab === 'queue',
        onClick: () => store.setReviewSubTab('queue'),
      }),
      PillBtn({
        label: `跃迁提案 (${(agg.elevations || []).length})`,
        active: store.reviewSubTab === 'elevations',
        onClick: () => store.setReviewSubTab('elevations'),
      }),
      PillBtn({
        label: `共享资源打标 (${(agg.targets || []).length})`,
        active: store.reviewSubTab === 'targets',
        onClick: () => store.setReviewSubTab('targets'),
      }),
      PillBtn({
        label: `PRD 反馈 (${(agg.prd_feedback || []).length})`,
        active: store.reviewSubTab === 'prd',
        onClick: () => store.setReviewSubTab('prd'),
      })
    ),
    h(
      'div', { className: 'reviews-filters' },
      allDismissed.length > 0
        ? PillBtn({
            label: `显示已驳回 (${allDismissed.length})`,
            active: store.showDismissedReviews,
            onClick: () => store.toggleShowDismissedReviews(),
          })
        : null,
      h(
        'select',
        {
          className: 'compact-select',
          'aria-label': '按评审 Agent 筛选',
          value: store.reviewAgentFilter,
          onChange: (e) => store.setReviewFilter('agent', e.target.value),
        },
        h('option', { value: 'all' }, '全部 Agent'),
        ...agents.map((a) => h('option', { value: a, selected: store.reviewAgentFilter === a }, a))
      ),
      personas.length > 1
        ? h(
            'select',
            {
              className: 'compact-select',
              'aria-label': '按用户角色与旅程阶段筛选',
              value: store.reviewPersonaFilter,
              onChange: (e) => store.setReviewFilter('persona', e.target.value),
            },
            h('option', { value: 'all' }, '全部 Persona × 阶段'),
            ...personas.map((p) => {
              const key = `${p.persona_id}::${p.journey_stage}`;
              return h('option', { value: key, selected: store.reviewPersonaFilter === key }, `${p.persona_id} · ${p.journey_stage} (${p.findings_count})`);
            })
          )
        : null,
      (store.reviewLayerFilter !== 'all' || store.reviewDimFilter !== 'all' || store.reviewAgentFilter !== 'all' || store.reviewPersonaFilter !== 'all')
        ? PillBtn({
            label: '重置筛选',
            onClick: () => {
              store.reviewLayerFilter = 'all';
              store.reviewDimFilter = 'all';
              store.reviewAgentFilter = 'all';
              store.reviewPersonaFilter = 'all';
              store.emit('all');
            },
          })
        : null
    )
  );

  let bodyNode = null;
  if (store.reviewSubTab === 'queue') {
    const allVisible = [...queue, ...dismissedQueue];
    const selectedItem = allVisible.find((it) => findingNoteKey(it) === store.selectedFindingKey) || allVisible[0] || null;
    const activeKey = selectedItem ? findingNoteKey(selectedItem) : null;
    const cards = [
      ...queue.map((it) => renderFindingCard(store, it, { isDismissed: false, selected: findingNoteKey(it) === activeKey })),
      ...dismissedQueue.map((it) => renderFindingCard(store, it, { isDismissed: true, selected: findingNoteKey(it) === activeKey })),
    ];
    bodyNode = h(
      'div', { className: 'decision-split' },
      h(
        'div', { className: 'reviews-list' },
        ...(cards.length
          ? cards
          : [EmptyStage('当前筛选下无待优化项', '尝试重置层级、维度、Persona 或 Agent 筛选条件。')])
      ),
      renderInlineEvidenceDock(store, selectedItem)
    );
  } else if (store.reviewSubTab === 'elevations') {
    const elevations = (agg.elevations || []).filter((el) => {
      if (store.reviewDimFilter !== 'all' && el.dimension !== store.reviewDimFilter) return false;
      if (store.reviewAgentFilter !== 'all' && el.agent_id !== store.reviewAgentFilter) return false;
      return true;
    });
    const mat = agg.maturity || {};
    const maturityBanner = mat.overall
      ? h(
          'article', { className: 'review-card' },
          h(
            'div', { className: 'review-card-head' },
            Badge(`当前产品成熟度：${MATURITY_LABEL[mat.overall] || mat.overall}`, MATURITY_TONE[mat.overall] || ''),
            ...Object.entries(mat.by_scene || {}).map(([sid, lvl]) => Badge(`${sid}:${MATURITY_LABEL[lvl] || lvl}`, MATURITY_TONE[lvl] || ''))
          ),
          (mat.toy_signals || []).length
            ? h('p', { className: 'review-meta-line' }, h('strong', null, '玩具感信号：'), cleanText(mat.toy_signals.join('；')))
            : null
        )
      : null;
    bodyNode = h(
      'div', { className: 'reviews-list' },
      maturityBanner,
      ...(elevations.length
        ? elevations.map((el) => h(
            'article', { className: 'review-card' },
            h(
              'div', { className: 'review-card-head' },
              Badge(ELEVATION_CAT_LABEL[el.category] || el.category, 'accent'),
              Badge(DIM_LABEL[el.dimension] || el.dimension),
              Badge(`收益:${el.impact || 'high'}`, el.impact === 'high' ? 'ok' : ''),
              Badge(`成本:${el.effort || 'medium'}`),
              h('span', { className: 'review-author' }, `${el.agent_id} · ${el.role}`)
            ),
            h('h3', { className: 'review-title' }, cleanText(el.title)),
            h('p', { className: 'review-meta-line' }, h('strong', null, '平庸现状：'), cleanText(el.current_mediocrity)),
            h('p', { className: 'review-meta-line' }, h('strong', null, '跃迁方案：'), cleanText(el.proposed_upgrade)),
            h('p', { className: 'review-meta-line' }, h('strong', null, '预期收益：'), cleanText(el.expected_gain))
          ))
        : [EmptyStage('暂无高杠杆跃迁提案', '在 *-review.yaml 中填写 maturity 与 elevations[]（场景封装/媒体素材/动效微交互/小挂件），即可在此驱动产品从可用级迈向商业专业级。')])
    );
  } else if (store.reviewSubTab === 'targets') {
    const targets = agg.targets || [];
    bodyNode = h(
      'div', { className: 'reviews-list' },
      ...targets.map((t) => {
        const conflictKey = `conflict:${t.target_key}`;
        const isConflictFormOpen = openNoteKey === conflictKey;
        const resolvedDecision = t.human_decision || t.conflict_resolution || null;
        const isResolved = Boolean(t.conflict_resolved || resolvedDecision?.action === 'resolve_conflict');

        return h(
          'article', { className: 'review-card' },
          h(
            'div', { className: 'review-card-head' },
            Badge(t.kind),
            h('strong', { className: 'mono-meta' }, t.ref),
            t.has_conflict
              ? (isResolved ? Badge('分歧已裁决', 'ok') : Badge('视角分歧', 'err'))
              : null,
            ...(t.consensus_dimensions || []).map((d) => Badge(`共识:${DIM_LABEL[d] || d}`, 'accent')),
            h('span', { className: 'review-author' }, `评审者: ${(t.reviewers || []).join(', ')}`)
          ),
          h(
            'div', { className: 'tag-cloud' },
            ...Object.entries(t.tags || {}).map(([tag, cnt]) => Badge(`#${tag} ×${cnt}`))
          ),
          ...(t.annotations || []).map((a) => h(
            'p', { className: 'review-meta-line' },
            Badge(a.sentiment, a.sentiment === 'positive' ? 'ok' : (a.sentiment === 'risk' ? 'err' : 'warn')),
            ' ', h('strong', null, `${a.agent_id}: `), cleanText(a.note)
          )),
          resolvedDecision?.note
            ? h('p', { className: 'review-human-note' }, h('strong', null, '分歧裁决：'), cleanText(resolvedDecision.note))
            : null,
          t.has_conflict
            ? h(
                'div', { className: 'review-decision-bar' },
                PillBtn({
                  label: isConflictFormOpen ? '收起裁决表单' : (isResolved ? '更新分歧裁决' : '标记分歧已裁决'),
                  active: isResolved || isConflictFormOpen,
                  onClick: () => {
                    openNoteKey = isConflictFormOpen ? null : conflictKey;
                    renderReviews(store);
                  },
                })
              )
            : null,
          t.has_conflict && isConflictFormOpen
            ? renderInlineNoteForm({
                key: conflictKey,
                placeholder: '输入分歧裁决结论（例如：保留探索卡片，但将主 CTA 提前）',
                initialNote: resolvedDecision?.note || '',
                onSave: (note) => store.submitReviewDecision({
                  target_key: t.target_key,
                  action: 'resolve_conflict',
                  note: note || '已人工复核并标记分歧裁决',
                }),
                onCancel: () => renderReviews(store),
              })
            : null
        );
      })
    );
  } else {
    const prdFb = agg.prd_feedback || [];
    const prdScreens = store.prd?.screens || [];
    const coveredScreens = new Set(prdFb.map((pf) => pf.prd_screen_id).filter(Boolean));
    const prdSummaryStrip = prdScreens.length
      ? h(
          'div', { className: 'prd-summary-strip' },
          Badge(`PRD 屏幕总数：${prdScreens.length}`, 'accent'),
          Badge(`PRD 反馈条数：${prdFb.length}`, prdFb.length > 0 ? 'warn' : 'ok'),
          Badge(`已覆盖反馈屏幕：${coveredScreens.size} / ${prdScreens.length}`)
        )
      : null;

    bodyNode = h(
      'div', { className: 'reviews-list' },
      prdSummaryStrip,
      ...(prdFb.length
        ? prdFb.map((pf) => h(
            'article', { className: 'review-card' },
            h(
              'div', { className: 'review-card-head' },
              Badge(pf.issue_type || 'prd_feedback', pf.issue_type === 'good_design' ? 'ok' : 'warn'),
              pf.prd_screen_id ? Badge(`PRD:${pf.prd_screen_id}`) : null,
              h('span', { className: 'review-author' }, `${pf.agent_id} · ${pf.role}`)
            ),
            h('p', { className: 'review-meta-line' }, cleanText(pf.summary)),
            pf.suggested_prd_change
              ? h('p', { className: 'review-meta-line' }, h('strong', null, '建议修订 PRD：'), cleanText(pf.suggested_prd_change))
              : null
          ))
        : [EmptyStage('暂无 PRD 反馈记录', '在 *-review.yaml 中填写 prd_feedback[] 即可在此集中查看。')])
    );
  }

  mount(
    root,
    h(
      'div', { className: 'reviews-shell' },
      h('h2', { className: 'sr-only' }, '多 Agent 评审与决策中心'),
      header, matrixTable, subTabs, bodyNode
    )
  );
}
