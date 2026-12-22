import {
  h, mount, cx, cleanText,
  Badge, PillBtn, KpiCard, EmptyStage,
} from './ui.js';

const PROBE_CLI_CMD = 'ux.py probe <target> --out .pm/experiments/<run>-probe.json';

const ENGINE_ORDER = [
  'dom-invariants',
  'axe-core',
  'stress-motion',
  'impeccable-detect',
  'builtin-static',
];

const ENGINE_LABEL = {
  'dom-invariants': 'DOM 不变量',
  'axe-core': 'axe-core 无障碍',
  'stress-motion': '边界压力与动效',
  'impeccable-detect': 'impeccable 检测',
  'builtin-static': '内置静态扫描',
};

const RULE_FIX_HINTS = {
  'missing-alt': '为 <img> 补充语义化 alt 文本；纯装饰性图片请显式设置 alt="" 与 aria-hidden="true"。',
  'native-dialog-leak': '移除浏览器原生 alert / confirm / prompt 弹窗，替换为应用内可访问的自定义 Modal/Dialog 组件。',
  'skipped-heading': '保持标题层级连续（h1 → h2 → h3），不要跳级使用，字号差异请通过 CSS 类控制。',
  'dom-horizontal-overflow': '检查超出视口宽度的定宽元素或未设 min-width: 0 的 Flex/Grid 子项，消除横向滚动条。',
  'dom-header-overlap': '调整顶栏布局（flex-wrap、紧凑内边距或响应式折叠），避免交互控件互相遮挡重叠。',
  'dom-undersized-target': '将可点击热区扩大至至少 24×24px（移动端建议 44×44px），可通过 padding 或 min-width/height 保障。',
  'dom-modal-depth': '收敛弹窗嵌套层级（最多 2 层），将次级操作改为抽屉、内联展开或步骤流。',
  'dom-nested-scroll': '合并弹窗内部多重滚动区域，保持单一主内容滚动容器与固定底栏。',
  'dom-broken-image': '核对图片资源路径与后端静态路由白名单，并为加载失败态提供占位回退。',
  'dom-occlusion': '检查 z-index、sticky/fixed 遮罩层或裁切容器，确保交互控件可被正常点击。',
  'stress-long-text-overflow': '为按钮、标题与导航项增加 min-width: 0、max-width: 100%、overflow-wrap: anywhere 或合理的省略策略，防止超长文案撑爆视口。',
  'stress-long-text-clip': '单行隐藏溢出的容器请补齐 text-overflow: ellipsis 与 title/tooltip，或允许自动换行，避免文字无提示硬裁切。',
  'stress-empty-collapse': '为列表与网格容器设计显式空态占位组件（含引导说明或最小高度），避免数据为空时区域塌陷。',
  'stress-large-list-overflow': '检查大数据量列表/网格的列宽与 Flex/Grid 约束（minmax(0, 1fr)、flex-wrap），避免百项扩展时触发横向溢出。',
  'motion-ignores-reduced-motion': '在 @media (prefers-reduced-motion: reduce) 中关闭无限循环动画并将过渡时长收敛至 ≤ 200ms。',
  'motion-excessive-cls': '为图片、卡片与异步加载区块预留明确宽高（aspect-ratio / min-height）并使用骨架屏，将 CLS 压至 0.1 以下。',
  'motion-missing-focus-ring': '为交互控件提供清晰可见的 :focus-visible outline 或 box-shadow 焦点环，切勿直接 outline: none 而不补替代指示。',
  'nested-cards': '拍平卡片嵌套层级，改用间距、分割线或浅色底区区分信息层次。',
  'side-tab': '移除装饰性粗侧边色条，改用语义徽章或微弱底色高亮状态。',
  'overused-font': '在设计系统 Token 中指定更具辨识度的字体族，避免默认通用无衬线堆叠。',
  'gradient-text': '去掉标题渐变文字裁切，保持高对比度纯色文字以提升可读性。',
  'ai-color-palette': '替换为项目 DESIGN.md 定义的品牌语义色板，避免高饱和紫/靛/青默认组合。',
  'inline-important-overuse': '梳理 CSS 选择器权重与层级结构，减少 !important 强制覆盖。',
  'tiny-text': '将过小字号提升至至少 12px，确保正文与辅助标注清晰可读。',
  'token-drift': '将硬编码色值替换为 tokens.css / DESIGN.md 中声明的语义变量。',
};

function getFixHint(item) {
  if (item.fix_hint) return item.fix_hint;
  if (item.hint) return item.hint;
  if (item.recommendation) return item.recommendation;
  if (RULE_FIX_HINTS[item.rule]) return RULE_FIX_HINTS[item.rule];
  if (item.engine === 'axe-core') {
    return '按 WCAG 规则修复对应 DOM 节点的语义属性、标签关联或颜色对比度。';
  }
  if (item.tier === 'hard_defect') {
    return '优先定位并修复该阻断性缺陷，修复后重新运行 ux.py probe 回归验证。';
  }
  return '结合项目视觉规范与设计 Token 评估是否需要调整。';
}

function extractLocation(item) {
  if (item.file) {
    return item.line ? `${item.file}:${item.line}` : item.file;
  }
  const meta = item.meta || {};
  if (meta.selector) return String(meta.selector);
  if (meta.target) return String(meta.target);
  if (meta.dialog) return String(meta.dialog);
  if (meta.a && meta.b) return `${meta.a} ∩ ${meta.b}`;
  if (meta.image) return String(meta.image);
  if (meta.occlusion) return String(meta.occlusion);
  if (meta.context) return String(meta.context);
  return item.engine || '—';
}

function normalizeFindings(report) {
  const hard = Array.isArray(report?.hard_defects) ? report.hard_defects : [];
  const adv = Array.isArray(report?.advisory) ? report.advisory : [];
  const merged = [
    ...hard.map((f) => ({ ...f, tier: f.tier || 'hard_defect' })),
    ...adv.map((f) => ({ ...f, tier: f.tier || 'advisory' })),
  ];
  const rank = { P0: 0, P1: 1, P2: 2, P3: 3 };
  merged.sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9));
  return merged;
}

function severityTone(sev, tier) {
  if (sev === 'P0' || sev === 'P1' || tier === 'hard_defect') return 'err';
  if (sev === 'P2') return 'warn';
  return '';
}

function buildProbeContext(runId, item) {
  const loc = extractLocation(item);
  const lines = [
    `## UX Atlas 探针发现：${item.rule}`,
    `- run_id: \`${runId}\``,
    `- tier: ${item.tier === 'hard_defect' ? 'Hard Defect (P0/P1)' : 'Advisory (P2/P3)'}`,
    `- severity: ${item.severity || '—'}`,
    `- engine: \`${item.engine || 'unknown'}\``,
    `- location: \`${loc}\``,
    `- message: ${item.message || ''}`,
    `- fix_hint: ${getFixHint(item)}`,
  ];
  if (item.snippet) lines.push(`- snippet: \`${item.snippet}\``);
  return lines.join('\n');
}

export function renderProbes(store) {
  const root = document.querySelector('#probesLayout');
  if (!root) return;
  const probes = store.probes || [];

  if (!probes.length) {
    mount(
      root,
      h(
        'div', { className: 'empty-workbench' },
        EmptyStage(
          '尚未检测到机器探针报告 (*-probe.json)',
          '机器探针用于在走查前捕获客观硬缺陷（DOM 溢出/遮挡/小热区、axe-core WCAG 无障碍）与审美建议（Anti-Slop / Token 漂移）。运行下方命令生成报告后点击右上角 ↻ 刷新即可查看。',
          h(
            'div', { className: 'cli-guide-box' },
            h('code', { className: 'cli-code' }, PROBE_CLI_CMD),
            PillBtn({
              label: '复制命令',
              primary: true,
              action: 'copy-probe-cli',
              onClick: () => store.copyDevContext(PROBE_CLI_CMD, '已复制探针 CLI 命令'),
            })
          )
        )
      )
    );
    return;
  }

  const current = store.currentProbe;
  const report = current?.report || {};
  const summary = report.summary || {};
  const allFindings = normalizeFindings(report);
  const hardCount = summary.hard_defect_count ?? allFindings.filter((f) => f.tier === 'hard_defect').length;
  const advCount = summary.advisory_count ?? allFindings.filter((f) => f.tier === 'advisory').length;
  const p0 = summary.p0 ?? allFindings.filter((f) => f.severity === 'P0').length;
  const p1 = summary.p1 ?? allFindings.filter((f) => f.severity === 'P1').length;
  const p2 = summary.p2 ?? allFindings.filter((f) => f.severity === 'P2').length;
  const p3 = summary.p3 ?? allFindings.filter((f) => f.severity === 'P3').length;
  const enginesUsed = Array.isArray(report.engines_used) ? report.engines_used : [];

  // Build ordered engine filter list: standard 4 + any extra engines seen in report
  const engineSet = new Set(ENGINE_ORDER);
  for (const e of enginesUsed) engineSet.add(e);
  for (const f of allFindings) if (f.engine) engineSet.add(f.engine);
  const engineList = Array.from(engineSet);

  const filtered = allFindings.filter((f) => {
    if (store.probeTierFilter !== 'all' && f.tier !== store.probeTierFilter) return false;
    if (store.probeEngineFilter !== 'all' && f.engine !== store.probeEngineFilter) return false;
    return true;
  });

  const rail = h(
    'aside', { className: 'probes-rail', 'aria-label': '探针运行记录' },
    h(
      'div', { className: 'insp-card-title', style: { padding: '4px 2px' } },
      h('span', null, `探针报告 (${probes.length})`),
      Badge('v1.0')
    ),
    probes.map((p, idx) => {
      const rep = p.report || {};
      const s = rep.summary || {};
      const hc = s.hard_defect_count ?? (rep.hard_defects?.length || 0);
      const ac = s.advisory_count ?? (rep.advisory?.length || 0);
      const engs = rep.engines_used || [];
      return h(
        'button',
        {
          className: cx('trace-item', p === current && 'active'),
          dataset: { action: `select-probe:${idx}` },
          title: p.file || p.run_id,
          onClick: () => store.selectProbe(idx),
        },
        h('div', { className: 'trace-title' }, p.run_id),
        p.error
          ? Badge('解析失败', 'err')
          : h(
              'div', { className: 'trace-meta' },
              Badge(hc > 0 ? `${hc} 硬缺陷` : '0 硬缺陷', hc > 0 ? 'err' : 'ok'),
              h('span', null, `${ac} 建议 · ${engs.length} 引擎`)
            )
      );
    })
  );

  const header = h(
    'div', { className: 'probe-header' },
    h(
      'div', { className: 'probe-header-top' },
      h(
        'div', null,
        h('strong', { style: { fontSize: '16px' } }, `机器探针 · ${current.run_id}`),
        h('div', { className: 'node-need', style: { fontFamily: 'var(--mono)' } }, report.target || current.file || '')
      ),
      h(
        'div', { className: 'probe-engines-row' },
        enginesUsed.length
          ? enginesUsed.map((eng) => Badge(ENGINE_LABEL[eng] ? `${eng} (${ENGINE_LABEL[eng]})` : eng, 'accent'))
          : Badge('未记录引擎')
      )
    ),
    h(
      'div', { className: 'kpi-grid', style: { marginTop: '12px' } },
      KpiCard('硬缺陷 Hard Defects (P0/P1)', `${hardCount}`, hardCount > 0 ? 'var(--err)' : 'var(--ok)'),
      KpiCard('P0 阻断 / P1 严重', `${p0} / ${p1}`, (p0 + p1) > 0 ? 'var(--err)' : 'var(--ok)'),
      KpiCard('审美与规范建议 (P2/P3)', `${advCount}`, advCount > 0 ? 'var(--warn)' : 'var(--ok)'),
      KpiCard('P2 建议 / P3 提示', `${p2} / ${p3}`, 'var(--text-sec)'),
      KpiCard('已运行引擎', `${enginesUsed.length}`, 'var(--accent)')
    )
  );

  const filterBar = h(
    'div', { className: 'probe-filters' },
    h(
      'div', { className: 'issues-filter-group' },
      h('span', { className: 'filter-group-label' }, '分级'),
      [
        ['all', `全部 (${allFindings.length})`],
        ['hard_defect', `硬缺陷 P0/P1 (${hardCount})`],
        ['advisory', `建议 P2/P3 (${advCount})`],
      ].map(([key, label]) => PillBtn({
        label,
        active: store.probeTierFilter === key,
        action: `probe-tier:${key}`,
        onClick: () => store.setProbeTierFilter(key),
      }))
    ),
    h(
      'div', { className: 'issues-filter-group' },
      h('span', { className: 'filter-group-label' }, '引擎'),
      PillBtn({
        label: '全部引擎',
        active: store.probeEngineFilter === 'all',
        action: 'probe-engine:all',
        onClick: () => store.setProbeEngineFilter('all'),
      }),
      engineList.map((eng) => {
        const count = allFindings.filter((f) => f.engine === eng).length;
        const used = enginesUsed.includes(eng);
        return PillBtn({
          label: `${eng} (${count})`,
          active: store.probeEngineFilter === eng,
          disabled: !used && count === 0,
          title: used ? `${ENGINE_LABEL[eng] || eng}：${count} 条发现` : '本次运行未启用该引擎',
          action: `probe-engine:${eng}`,
          onClick: () => store.setProbeEngineFilter(eng),
        });
      })
    )
  );

  let listContent;
  if (current.error) {
    listContent = [EmptyStage('探针报告 JSON 解析失败', current.error)];
  } else if (!filtered.length) {
    listContent = [
      EmptyStage(
        allFindings.length ? '当前筛选条件下无匹配发现' : '零缺陷通过',
        allFindings.length
          ? '可切换分级或引擎筛选器查看其它探针条目。'
          : '本次探针扫描未发现任何硬缺陷或建议项。'
      ),
    ];
  } else {
    listContent = filtered.map((item) => {
      const isHard = item.tier === 'hard_defect';
      const loc = extractLocation(item);
      const hint = getFixHint(item);
      const helpUrl = item.meta?.helpUrl;
      const nodesCount = item.meta?.nodes_count;
      return h(
        'article', { className: cx('probe-row', isHard ? 'is-hard' : 'is-advisory') },
        h(
          'div', { className: 'probe-row-head' },
          h(
            'div', { className: 'probe-row-tags' },
            Badge(item.severity || (isHard ? 'P1' : 'P2'), severityTone(item.severity, item.tier)),
            Badge(isHard ? '硬缺陷' : '建议', isHard ? 'err' : 'warn'),
            h('code', { className: 'probe-rule-id' }, item.rule || 'unknown-rule'),
            Badge(item.engine || 'unknown', 'accent'),
            item.category && Badge(item.category),
            typeof nodesCount === 'number' && nodesCount > 0 && Badge(`${nodesCount} 节点`)
          ),
          h(
            'div', { className: 'probe-row-actions' },
            helpUrl && h(
              'a',
              { className: 'pill-btn', href: helpUrl, target: '_blank', rel: 'noopener noreferrer' },
              'WCAG 说明 ↗'
            ),
            PillBtn({
              label: '复制上下文',
              onClick: () => store.copyDevContext(buildProbeContext(current.run_id, item), '已复制探针条目上下文'),
            })
          )
        ),
        h('div', { className: 'probe-row-loc' }, h('span', { className: 'probe-loc-label' }, '位置'), h('code', null, loc)),
        h('div', { className: 'probe-row-msg' }, cleanText(item.message || '')),
        item.snippet && h('pre', { className: 'probe-snippet' }, h('code', null, item.snippet)),
        h(
          'div', { className: 'probe-fix-hint' },
          h('span', { className: 'probe-hint-label' }, '修复建议'),
          h('span', null, hint)
        )
      );
    });
  }

  const stressSummary = report.stress_summary?.enabled ? report.stress_summary : null;
  const stressBar = stressSummary
    ? (() => {
        const clsVal = Number(stressSummary.cls_score ?? 0);
        const clsTone = clsVal > 0.25 ? 'err' : clsVal > 0.1 ? 'warn' : 'ok';
        const ltOv = Number(stressSummary.long_text_overflows ?? 0);
        const rmViol = Number(stressSummary.reduced_motion_violations ?? 0);
        const llOv = Number(stressSummary.large_list_overflows ?? 0);
        const empCol = Number(stressSummary.empty_collapses ?? 0);
        const scList = Array.isArray(stressSummary.scenarios_run) ? stressSummary.scenarios_run : [];
        return h(
          'div',
          {
            className: 'probe-stress-bar',
            style: {
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 14px',
              borderRadius: '10px',
              border: '1px solid var(--border)',
              background: 'var(--bg-elevated, var(--surface, transparent))',
            },
          },
          h('strong', { style: { fontSize: '13px', marginRight: '4px' } }, '边界压力与动效概览'),
          Badge(`CLS ${clsVal.toFixed(3)}`, clsTone),
          Badge(ltOv > 0 ? `超长文本溢出 ${ltOv}` : '超长文本 通过', ltOv > 0 ? 'err' : 'ok'),
          Badge(rmViol > 0 ? `减弱动效违规 ${rmViol}` : '减弱动效 通过', rmViol > 0 ? 'err' : 'ok'),
          Badge(llOv > 0 ? `百项列表溢出 ${llOv}` : '百项列表 通过', llOv > 0 ? 'err' : 'ok'),
          Badge(empCol > 0 ? `空态塌陷 ${empCol}` : '空态容器 通过', empCol > 0 ? 'warn' : 'ok'),
          scList.length
            ? h(
                'span',
                { style: { marginLeft: 'auto', fontSize: '12px', color: 'var(--text-sec)', fontFamily: 'var(--mono)' } },
                `场景: ${scList.join(', ')}`
              )
            : null
        );
      })()
    : null;

  const main = h(
    'div', { className: 'probes-main' },
    header,
    stressBar,
    filterBar,
    h('div', { className: 'probe-list' }, listContent)
  );

  mount(root, rail, main);
}
