import {
  h, mount, cx, cleanText,
  Badge, PillBtn, KpiCard, EmptyStage,
} from './ui.js';

const HEALTH_LABEL = {
  healthy: '高信噪比',
  noisy: '误报偏高',
  uncalibrated: '待校准',
};

const HEALTH_TONE = {
  healthy: 'ok',
  noisy: 'err',
  uncalibrated: 'warn',
};

export function renderFlywheel(store) {
  const root = document.querySelector('#flywheelLayout');
  if (!root) return;

  const agg = store.reviewsAggregate || {};
  const tm = agg.tactic_metrics || { summary: {}, tactics: [] };
  const ts = tm.summary || {};
  const tactics = tm.tactics || [];
  const personas = agg.persona_slices || [];
  const prdCheck = store.prdCheck || null;
  const prd = store.prd || null;
  const kn = store.knowledge || {};

  const header = h(
    'div', { className: 'flywheel-head' },
    h(
      'div', { className: 'kpi-strip' },
      KpiCard('经验库策略总数', (kn.tactics || []).length),
      KpiCard('已触发策略', ts.tracked_tactics || 0),
      KpiCard('高信噪比', ts.healthy_count || 0, 'var(--ok)'),
      KpiCard('误报偏高', ts.noisy_count || 0, (ts.noisy_count || 0) > 0 ? 'var(--err)' : undefined),
      KpiCard(
        'PRD 屏幕覆盖',
        prdCheck ? `${prdCheck.summary?.coverage_pct ?? 0}%` : '未绑定',
        prdCheck && (prdCheck.summary?.unmapped_screens || 0) === 0 ? 'var(--ok)' : 'var(--warn)'
      )
    ),
    h(
      'div', { className: 'reviews-actions' },
      PillBtn({
        label: '导出 V6 ChangeSet 提案',
        primary: true,
        onClick: () => store.copyChangesetProposal(),
      })
    )
  );

  // 1. Tactic Signal-to-Noise Calibration Table
  const tacticSection = h(
    'section', { className: 'flywheel-section' },
    h(
      'div', { className: 'flywheel-section-head' },
      h('h2', null, '经验库策略信噪比校准（基于人类裁决闭环）'),
      h('span', { className: 'mono-meta' }, 'ux.py knowledge stats --dir .pm/experiments')
    ),
    tactics.length
      ? h(
          'div', { className: 'reviews-matrix-wrap', tabIndex: 0, role: 'region', 'aria-label': '策略信噪比校准表' },
          h(
            'table', { className: 'reviews-matrix' },
            h(
              'thead', null,
              h(
                'tr', null,
                h('th', null, '策略 ID / 名称'),
                h('th', null, '健康态'),
                h('th', null, '触发数'),
                h('th', null, '采纳 / 驳回'),
                h('th', null, '采纳率'),
                h('th', null, '误报率'),
                h('th', null, '平均证据强度')
              )
            ),
            h(
              'tbody', null,
              ...tactics.map((row) => h(
                'tr', null,
                h(
                  'td', null,
                  h('strong', null, cleanText(row.title || row.tactic_id)),
                  h('div', { className: 'mono-meta' }, row.tactic_id)
                ),
                h('td', null, Badge(HEALTH_LABEL[row.health] || row.health, HEALTH_TONE[row.health] || '')),
                h('td', { className: 'mono-meta' }, String(row.total_findings || 0)),
                h('td', { className: 'mono-meta' }, `${row.human_accepted || 0} / ${row.human_rejected || 0}`),
                h('td', { className: 'mono-meta' }, row.acceptance_rate !== null && row.acceptance_rate !== undefined ? `${row.acceptance_rate}%` : '—'),
                h('td', { className: 'mono-meta' }, row.false_positive_rate !== null && row.false_positive_rate !== undefined ? `${row.false_positive_rate}%` : '—'),
                h('td', { className: 'mono-meta' }, `${row.avg_evidence_score ?? 0}/100`)
              ))
            )
          )
        )
      : EmptyStage('尚无策略校准数据', '在「02 评审与决策」中对评审项执行采纳/驳回后，此处自动计算每条策略的采纳率与误报率。')
  );

  // 2. Persona x JourneyStage Coverage
  const personaSection = h(
    'section', { className: 'flywheel-section' },
    h('h2', null, '用户角色 × 旅程阶段心智切片'),
    personas.length
      ? h(
          'div', { className: 'flywheel-grid' },
          ...personas.map((p) => h(
            'article', { className: 'review-card' },
            h(
              'div', { className: 'review-card-head' },
              Badge(p.persona_id, 'accent'),
              Badge(`阶段: ${p.journey_stage}`),
              p.p0_p1_count > 0 ? Badge(`P0/P1: ${p.p0_p1_count}`, 'err') : Badge('无阻断', 'ok')
            ),
            h('p', { className: 'review-meta-line' }, `共发现 ${p.findings_count} 项问题 · 参与评审者: ${(p.agents || []).join(', ')}`)
          ))
        )
      : h('p', { className: 'review-meta-line' }, '暂无 Persona 切片数据（在评审记录 context.persona 中声明角色与旅程阶段即可自动切片）。')
  );

  // 3. Upstream PRD / V6 ProductProject Alignment
  const prdSection = h(
    'section', { className: 'flywheel-section' },
    h(
      'div', { className: 'flywheel-section-head' },
      h('h2', null, '上游产品设计图谱（PRD / V6 ProductProject）双向体检'),
      prd ? Badge(`${prd.format || 'prd/legacy'} · rev ${prd.rev ?? 0}`, 'accent') : Badge('未绑定 PRD')
    ),
    prdCheck && (prdCheck.screens || []).length
      ? h(
          'div', { className: 'reviews-matrix-wrap', tabIndex: 0, role: 'region', 'aria-label': 'PRD 双向覆盖体检表' },
          h(
            'table', { className: 'reviews-matrix' },
            h(
              'thead', null,
              h(
                'tr', null,
                h('th', null, 'PRD Screen'),
                h('th', null, '路由'),
                h('th', null, '映射 Scene'),
                h('th', null, '边界态缺口'),
                h('th', null, 'PRD 反馈数')
              )
            ),
            h(
              'tbody', null,
              ...prdCheck.screens.map((sc) => h(
                'tr', null,
                h('td', null, h('strong', null, cleanText(sc.title || sc.screen_id)), h('div', { className: 'mono-meta' }, sc.screen_id)),
                h('td', { className: 'mono-meta' }, sc.route || '—'),
                h(
                  'td', null,
                  sc.mapped
                    ? h('div', { className: 'tag-cloud' }, ...sc.mapped_scene_ids.map((sid) => PillBtn({
                        label: sid,
                        onClick: () => store.selectScene(sid, { enterStudio: true }),
                      })))
                    : Badge('未映射', 'err')
                ),
                h(
                  'td', null,
                  (sc.missing_edge_states || []).length
                    ? Badge(`缺: ${sc.missing_edge_states.join(', ')}`, 'warn')
                    : Badge('完整', 'ok')
                ),
                h('td', { className: 'mono-meta' }, String((sc.prd_feedback || []).length))
              ))
            )
          )
        )
      : EmptyStage('未检测到绑定的 PRD 或 V6 ProductProject', '在 .pm/ux-scene-graph.yaml 中声明 prd_path 或 product_project_path 指向 V6 目录聚合即可开启双向覆盖体检。')
  );

  mount(root, h('div', { className: 'flywheel-shell' }, header, tacticSection, personaSection, prdSection));
}
