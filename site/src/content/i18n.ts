import type {
  AtlasModeSpec,
  AttributionCase,
  CleanroomStage,
  CliCommand,
  Locale,
  QuickstartTab,
} from './types.ts';

export const COPY: Record<Locale, Record<string, string>> = {
  en: {
    nav_methodology: 'Methodology',
    nav_attribution: 'StateFrames',
    nav_atlas: 'UX Atlas',
    nav_quickstart: 'Quick Start',
    nav_license: 'License',
    nav_github: 'GitHub',
    hero_badge: 'v4.2.0 · Methodology + CLI + Agent Skill + Atlas',
    hero_h1_a: 'See like a user.',
    hero_h1_b: 'Prove with state frames.',
    hero_h1_c: 'Fix at the root.',
    hero_sub:
      'An engineering-grade UI/UX walkthrough system that turns live product exploration into a verifiable Interaction Ontology, differential I/P/T StateFrames, and an interactive UX Atlas.',
    hero_cta_primary: 'Get Started',
    hero_cta_secondary: 'Explore GitHub',
    metric_1_val: 'I / P / T',
    metric_1_lbl: 'Differential StateFrames',
    metric_2_val: '3-Level',
    metric_2_lbl: 'Control · Component · Scene Attribution',
    metric_3_val: '4-Stage',
    metric_3_lbl: 'Clean-Room Phase Gate',
    metric_4_val: 'Zero-Build',
    metric_4_lbl: 'Interactive UX Atlas',
    problem_eyebrow: 'THE GAP IN UI QUALITY',
    problem_title: 'Why traditional UI reviews fail engineering teams',
    problem_sub:
      'Teams get trapped between two broken extremes. ui-ux-walkthrough replaces both with a single verifiable source of truth.',
    prob_1_tag: 'EXTREME 01',
    prob_1_title: 'Vague Prose & Dead Screenshots',
    prob_1_body:
      'Subjective comments scattered across chat threads and static PNGs. No component IDs, no reproducible viewport context, and no way to diff fixes across releases.',
    prob_2_tag: 'EXTREME 02',
    prob_2_title: 'Brittle E2E Click-Scripts',
    prob_2_body:
      'CSS-selector scripts stay green while real users hesitate, miss buried affordances, or hit overlapping floating toolbars at 390px mobile viewports.',
    prob_3_tag: 'SINGLE SOURCE OF TRUTH',
    prob_3_title: 'Ontology + Differential StateFrames',
    prob_3_body:
      'Model scenes, patterns, and affordances once. Capture live runs as inherited I/P/T frames with positive boolean assertions and exact 3-level friction attribution.',
    cleanroom_eyebrow: 'PHASE-GATED CLEAN-ROOM PROTOCOL',
    cleanroom_title: 'Isolate human intuition from rule-based diagnosis',
    cleanroom_sub:
      'Reading source code or checklists too early contaminates perception. The clean-room bridge enforces strict separation between first-person exploration and structural diagnosis.',
    cleanroom_left_lbl: 'CHAMBER A · FIRST-PERSON EYE',
    cleanroom_left_val: 'Pure Task Intuition',
    cleanroom_right_lbl: 'CHAMBER B · STRUCTURAL PRISM',
    cleanroom_right_val: 'Pattern Invariants & Root Cause',
    attr_eyebrow: 'INTERACTIVE CONTRACT LAB',
    attr_title: 'Pinpoint every friction to control, component, or scene',
    attr_sub:
      'Every non-smooth StateFrame binds an explicit friction_target validated by ux.py validate — eliminating guesswork when handing bugs to engineers or coding agents.',
    attr_viewport_title: 'Live Viewport Reticle · 1440×900',
    attr_yaml_title: 'StateFrame Contract (YAML)',
    attr_assertions_title: 'Positive Boolean Assertions',
    attr_fix_label: 'Root-Cause Fix Guidance',
    copy_btn: 'Copy',
    copied_btn: 'Copied',
    atlas_eyebrow: 'INTERACTIVE UX ATLAS',
    atlas_title: 'One zero-build workbench for PMs, designers, and engineers',
    atlas_sub:
      'Launch ux.py atlas against any project directory to explore your ontology and traces across four synchronized modes — zero frontend build step required.',
    cli_eyebrow: 'CLI TOOLCHAIN & AGENT SKILL',
    cli_title: 'Start in 60 seconds — human CLI or AI Agent Skill',
    cli_sub:
      'Ships with a unified Python CLI (ux.py / ux-walkthrough), runnable minimal example, DOM invariant probes, and root SKILL.md for OpenCode and Claude Code.',
    cli_ref_title: '7 Subcommands, One Unified Pipeline',
    license_eyebrow: 'OPEN SOURCE · SUSTAINABLE LICENSE',
    license_title: 'PolyForm Noncommercial License 1.0.0',
    license_sub:
      'Free and open for personal, research, educational, and noncommercial projects. Commercial teams can obtain a straightforward commercial license.',
    lic_free_title: 'Free for Noncommercial Use',
    lic_free_items:
      'Personal projects & portfolio engineering|Academic research, teaching & labs|Noncommercial open-source tooling|Internal personal evaluation & learning',
    lic_comm_title: 'Commercial Licensing',
    lic_comm_items:
      'For-profit product development & teams|Commercial consulting & agency audits|Paid SaaS or hosted commercial services|Dedicated authorization from aigotowork',
    lic_cta: 'Request Commercial License on GitHub',
    footer_tagline: 'See like a user. Prove with state frames. Fix at the root.',
    footer_rights: 'Built by aigotowork · Licensed under PolyForm Noncommercial 1.0.0',
  },
  zh: {
    nav_methodology: '方法论',
    nav_attribution: '状态帧归因',
    nav_atlas: 'UX Atlas',
    nav_quickstart: '快速开始',
    nav_license: '许可协议',
    nav_github: 'GitHub',
    hero_badge: 'v4.2.0 · 方法论 + CLI 工具链 + Agent Skill + 交互工作台',
    hero_h1_a: '以用户之眼发现，',
    hero_h1_b: '以状态帧为证，',
    hero_h1_c: '从根因重构体验。',
    hero_sub:
      '一套工程化的 UI/UX 走查方法论与工具链。将实机探索沉淀为静态交互本体、差分 I/P/T 视觉状态帧与交互式 UX Atlas，让人类与 AI Agent 协同定位并根治体验问题。',
    hero_cta_primary: '快速开始',
    hero_cta_secondary: '查看 GitHub',
    metric_1_val: 'I / P / T',
    metric_1_lbl: '差分视觉状态帧',
    metric_2_val: '三级归因',
    metric_2_lbl: '控件 · 组件 · 页面整体',
    metric_3_val: '四阶段门禁',
    metric_3_lbl: 'Clean-Room 纯净走查',
    metric_4_val: '零构建启动',
    metric_4_lbl: '交互式 UX Atlas 工作台',
    problem_eyebrow: '为什么需要工程化走查',
    problem_title: '打破传统 UI 评审的两个失效极端',
    problem_sub:
      '传统体验保障要么流于主观口水战，要么止步于脆弱脚本。ui-ux-walkthrough 用单一事实源贯通设计、走查、修复与回归。',
    prob_1_tag: '极端 01',
    prob_1_title: '主观观后感与“死截图”',
    prob_1_body:
      '体验反馈散落在群聊和静态 PNG 里，缺少组件坐标、视口上下文与结构化断言，研发无法精确定位，改版后也无法量化对比。',
    prob_2_tag: '极端 02',
    prob_2_title: '脆弱的 E2E 点击脚本',
    prob_2_body:
      '基于 CSS 选择器的脚本一路全绿，但真实用户依然在入口处犹豫、找不到关键操作，或在 390px 窄屏遭遇悬浮栏遮挡。',
    prob_3_tag: '单一事实源 (SSOT)',
    prob_3_title: '交互本体 + 差分状态帧',
    prob_3_body:
      '一次建模场景、模式与交互契约；每次走查沉淀为可继承的 I/P/T 状态帧，配备正向布尔断言与精确三级摩擦归因。',
    cleanroom_eyebrow: '分阶段 Clean-Room 隔离协议',
    cleanroom_title: '把第一人称直觉与规则诊断彻底隔离',
    cleanroom_sub:
      '过早阅读源码或检查清单会污染观察视角。Clean-Room 隔离桥确保先保留真实用户体感，再引入模式不变量与反向合理性重审。',
    cleanroom_left_lbl: '隔离舱 A · 第一人称视角',
    cleanroom_left_val: '零先验真实任务体感',
    cleanroom_right_lbl: '隔离舱 B · 结构化棱镜',
    cleanroom_right_val: '模式不变量与根因分层',
    attr_eyebrow: '交互式契约实验室',
    attr_title: '将每一次阻滞精确落位到控件、组件或页面整体',
    attr_sub:
      '每个非 smooth 状态帧均可绑定经 ux.py validate 校验的 friction_target，让研发与编码 Agent 一眼看清根因落点与修复边界。',
    attr_viewport_title: '实时视口归因瞄准镜 · 1440×900',
    attr_yaml_title: '状态帧契约 (YAML)',
    attr_assertions_title: '正向布尔断言（True = 满足）',
    attr_fix_label: '根因修复建议',
    copy_btn: '复制',
    copied_btn: '已复制',
    atlas_eyebrow: '交互式 UX ATLAS 工作台',
    atlas_title: '面向 PM、设计师、研发与 Agent 的零构建工作台',
    atlas_sub:
      '在任意项目目录运行 ux.py atlas，立即将本体与帧链渲染为四大联动视图——无需前端打包，开箱即用。',
    cli_eyebrow: 'CLI 工具链与 AI AGENT SKILL',
    cli_title: '60 秒接入——人类 CLI 与 Agent Skill 双形态',
    cli_sub:
      '内置统一 Python CLI（ux.py / ux-walkthrough）、零错误最小样例、DOM 自动化探针，以及根目录 SKILL.md（即插即用接入 OpenCode / Claude Code）。',
    cli_ref_title: '7 个子命令，一条闭环流水线',
    license_eyebrow: '开源且可持续的许可边界',
    license_title: 'PolyForm Noncommercial License 1.0.0',
    license_sub:
      '非商业用途完全免费开放；商业团队与营利性产品可通过简洁授权渠道获得商业使用许可。',
    lic_free_title: '非商业用途免费',
    lic_free_items:
      '个人项目、开源实验与作品集工程|高校科研、教学课程与实验室研究|非营利开源工具链与社区协作|个人学习与内部非商业评估',
    lic_comm_title: '商业用途单独授权',
    lic_comm_items:
      '营利性企业产品研发与团队集成|商业设计咨询与外包审计交付|收费 SaaS 或托管商业服务|通过 aigotowork 获取正式商业授权',
    lic_cta: '前往 GitHub 联系商业授权',
    footer_tagline: '以用户之眼发现，以状态帧为证，从根因重构体验。',
    footer_rights: '由 aigotowork 构建 · 采用 PolyForm Noncommercial 1.0.0 许可协议',
  },
};

export const CLEANROOM_STAGES: CleanroomStage[] = [
  {
    step: '01',
    tag: { en: 'Clean-Room Explore', zh: '纯净探索' },
    title: { en: 'First-Person Task Walkthrough', zh: '第一人称无先验实机走查' },
    desc: {
      en: 'Navigate the live app purely from user intent without reading source code or design checklists. Record raw hesitation, expectation gaps, and I/P/T screenshots.',
      zh: '不读源码、不看内部清单，仅凭真实用户任务目标操作实机界面，忠实记录每一次停顿、预期落差与 I/P/T 状态帧。',
    },
    guardrail: {
      en: 'Gate: ux.py brief --phase explore strips rule checklists to prevent confirmation bias.',
      zh: '门禁：ux.py brief --phase explore 自动剥离规则清单，杜绝先入为主。',
    },
  },
  {
    step: '02',
    tag: { en: 'Pattern Diagnosis', zh: '模式诊断' },
    title: { en: 'Matched Pattern Invariants & DOM Probes', zh: '命中模式不变量与 DOM 探针核验' },
    desc: {
      en: 'Inject dom-invariants.js and compile --phase diagnose to evaluate only the interaction patterns active on visited scenes (e.g. inline_disclosure, card_grid).',
      zh: '注入 dom-invariants.js 并执行 --phase diagnose，仅针对已访问场景挂载的交互模式核验不变量与正向布尔断言。',
    },
    guardrail: {
      en: 'Gate: Positive boolean syntax <pattern>.<rule>__<slug> enforced by ux.py validate.',
      zh: '门禁：ux.py validate 强制校验正向布尔语法 <pattern>.<rule>__<slug>。',
    },
  },
  {
    step: '03',
    tag: { en: 'Root-Cause Layering', zh: '根因分层' },
    title: { en: '3-Level Friction Attribution', zh: '三级摩擦归因定位根因层' },
    desc: {
      en: 'Attribute every non-smooth frame to a specific control (ux_id), component (component_id), or cross-component scene collision instead of patching surface symptoms.',
      zh: '将每一处阻滞精确归属至具体控件、局部组件或跨组件页面冲突，在模型与契约层修复根因，而非打表层补丁。',
    },
    guardrail: {
      en: 'Gate: Missing friction_target triggers [MISSING_FRICTION_TARGET] warning.',
      zh: '门禁：缺失归因自动触发 [MISSING_FRICTION_TARGET] 告警。',
    },
  },
  {
    step: '04',
    tag: { en: 'Reverse Sanity Check', zh: '反向重审' },
    title: { en: 'Semantic Diff & Regression Verification', zh: '反向合理性重审与视口感知 Diff' },
    desc: {
      en: 'Re-audit after fixes using ux.py diff. Separate truly resolved assertions from regressions and untested high-risk scopes before merging coverage back to the ontology.',
      zh: '修复后通过 ux.py diff 做视口感知语义对比，清晰区分「已消项」「新退化」与「高危未复测区」，验证通过后安全回写本体。',
    },
    guardrail: {
      en: 'Gate: Partial rechecks never fake full recovery; untested scopes remain explicit.',
      zh: '门禁：局部复测绝不伪造全量恢复，未复测范围显式保留。',
    },
  },
];

export const ATTRIBUTION_CASES: AttributionCase[] = [
  {
    scope: 'control',
    badge: { en: 'scope: control', zh: '控件级 · control' },
    title: { en: 'Single Affordance Missing Copy Feedback', zh: '单个控件缺少一键复制反馈' },
    summary: {
      en: 'User opens the metadata panel expecting a one-click copy button next to the CLI command, but finds only a static <pre> block.',
      zh: '用户展开元信息面板后预期一键复制 CLI 命令，却只看到纯文本代码块，找不到对应操作按钮。',
    },
    friction: 'mismatch',
    targetPath: 'item_detail.meta_panel.meta_body.copy_cli',
    hotspot: { x: 64, y: 58, w: 28, h: 14, label: 'ux_id: copy_cli' },
    yaml: `frame_id: F-03
frame_type: delta
scene_id: item_detail.meta_panel
friction_delta: mismatch
friction_target:
  scope: control
  ux_id: item_detail.meta_panel.meta_body.copy_cli
  component_id: meta_body
assertions:
  inline_disclosure.1__human_readable: true
  inline_disclosure.3__one_click_copy: false`,
    assertions: [
      {
        key: 'inline_disclosure.1__human_readable',
        passed: true,
        note: { en: 'Key parameters summarized cleanly', zh: '关键参数摘要清晰可读' },
      },
      {
        key: 'inline_disclosure.3__one_click_copy',
        passed: false,
        note: { en: 'No inline copy button next to CLI block', zh: 'CLI 代码块旁缺少行内复制按钮' },
      },
    ],
    fixHint: {
      en: 'Add an explicit copy affordance bound to data-ux-id="item_detail.meta_panel.meta_body.copy_cli" with 2s copied feedback.',
      zh: '在 meta_body 内补充绑定 data-ux-id="item_detail.meta_panel.meta_body.copy_cli" 的行内复制按钮与 2 秒确认反馈。',
    },
  },
  {
    scope: 'component',
    badge: { en: 'scope: component', zh: '组件级 · component' },
    title: { en: 'Composer Parameter Bar Overload', zh: '底部创作参数栏信息过载' },
    summary: {
      en: 'Four modality controls and advanced toggles crowd into a single horizontal strip, causing hesitation before first generation.',
      zh: '四种模态参数与高级开关挤在同一条横向栏中，新用户首次发起生成前产生明显犹豫。',
    },
    friction: 'hesitation',
    targetPath: 'canvas_workspace :: bottom_composer',
    hotspot: { x: 14, y: 72, w: 72, h: 20, label: 'component: bottom_composer' },
    yaml: `frame_id: F-14
frame_type: delta
scene_id: canvas_workspace
friction_delta: hesitation
friction_target:
  scope: component
  component_id: bottom_composer
assertions:
  progressive_disclosure.1__primary_first: false
  action_bar.2__max_visible_controls: false`,
    assertions: [
      {
        key: 'progressive_disclosure.1__primary_first',
        passed: false,
        note: { en: 'Secondary toggles compete with primary prompt', zh: '次级参数与主输入框视觉权重冲突' },
      },
      {
        key: 'action_bar.2__max_visible_controls',
        passed: false,
        note: { en: '9 visible controls exceed 6-control threshold', zh: '常驻控件 9 个，超出单栏认知阈值' },
      },
    ],
    fixHint: {
      en: 'Collapse secondary modality flags into a compact popover while keeping prompt + primary submit unobstructed.',
      zh: '将低频高级参数收拢进二级浮层，保持主输入区与核心生成按钮零干扰。',
    },
  },
  {
    scope: 'scene',
    badge: { en: 'scope: scene', zh: '页面整体 / 跨组件 · scene' },
    title: { en: 'Floating Quick Bar Collides with Zoom HUD', zh: '低倍节点快捷栏与右上缩放栏碰撞' },
    summary: {
      en: 'At 390px viewport, the detail button on node_actions is overlapped by 8px from the top-right zoom hud — a cross-component spatial conflict.',
      zh: '在 390px 移动端视口下，节点快捷栏的详情按钮被右上角缩放 HUD 遮挡 8px，属于典型的跨组件空间冲突。',
    },
    friction: 'frustrated',
    targetPath: 'canvas_workspace :: [node_actions × hud]',
    hotspot: { x: 54, y: 12, w: 34, h: 16, label: 'node_actions' },
    secondaryHotspot: { x: 74, y: 10, w: 20, h: 16, label: 'zoom_hud (8px overlap)' },
    yaml: `frame_id: 390-multi
frame_type: delta
scene_id: canvas_workspace
viewport: 390x844
friction_delta: frustrated
friction_target:
  scope: scene
  related_components: [node_actions, hud]
assertions:
  floating_hud.1__zero_overlap: false
  touch_target.1__min_24px_clear: false`,
    assertions: [
      {
        key: 'floating_hud.1__zero_overlap',
        passed: false,
        note: { en: '8px overlap detected between node_actions & hud', zh: '检测到 node_actions 与 hud 存在 8px 重叠' },
      },
      {
        key: 'touch_target.1__min_24px_clear',
        passed: false,
        note: { en: 'Occluded detail trigger untappable on mobile', zh: '移动端详情入口被遮挡无法可靠点击' },
      },
    ],
    fixHint: {
      en: 'Establish a shared safe-inset layout contract so node_actions docks above the bottom rail when viewport < 640px.',
      zh: '在布局契约中建立共享安全区：视口 < 640px 时将节点快捷栏自动吸附至底栏上方，彻底消除跨组件碰撞。',
    },
  },
];

export const ATLAS_MODES: AtlasModeSpec[] = [
  {
    id: 'map',
    index: '01',
    title: { en: 'Product Map', zh: '产品活地图' },
    subtitle: {
      en: 'Spatial scene graph with guide-flow overlays, compact frame badges, auto-centering navigation, and drill-down friction inspector.',
      zh: '空间化场景拓扑图，支持导览路径、轨迹叠加、紧凑帧号范围徽章、自动居中定位与右栏阻滞下钻。',
    },
    highlights: {
      en: [
        'Full-brightness default canvas; dimming only during search or overlay',
        'Compact frame range badges (e.g. 12 frames · #14..46) with zero overflow',
        'Click any scene friction pill to drill down by component or whole scene',
      ],
      zh: [
        '默认全亮全景图谱，仅在搜索、导览或热力叠加时柔和聚焦',
        '紧凑帧号范围展示（如 12帧·#14..46），彻底告别胶囊溢出',
        '点击右栏「历史阻滞」直接按组件或页面整体分组下钻',
      ],
    },
  },
  {
    id: 'studio',
    index: '02',
    title: { en: 'Live Studio & Hotspots', zh: '实景热区工作台' },
    subtitle: {
      en: 'Real walkthrough screenshots overlaid with normalized component bbox hotspots, affordance chips, and one-click developer context export.',
      zh: '真实走查截图叠加归一化组件热区与交互契约胶囊，直接挂载组件级历史阻滞角标与一键复制修复上下文。',
    },
    highlights: {
      en: [
        'Normalized [x, y, w, h] component bounding boxes on live screenshots',
        'Component-level & cross-component friction badges right on hotspots',
        'One-click Markdown fix-context copy for engineers and AI agents',
      ],
      zh: [
        '实景截图精准叠加归一化组件 bbox 热区与控件清单',
        '单组件与跨组件冲突角标同步挂载至热区与右侧卡片',
        '一键复制含 scene_id、ux_id、断言与截图路径的修复上下文',
      ],
    },
  },
  {
    id: 'issues',
    index: '03',
    title: { en: 'Journey Replay & Global Issues', zh: '轨迹回放与全站问题清单' },
    subtitle: {
      en: 'Step through I/P/T state frames with inheritance resolution, or triage all site-wide friction in one filterable issues list.',
      zh: '逐帧回放 I/P/T 状态继承链，并在全站聚合问题清单中按严重度、归因粒度与场景快速筛选分诊。',
    },
    highlights: {
      en: [
        'Aggregates frustrated, mismatch, and hesitation across all traces',
        'Filter by severity, attribution scope (control / component / scene), and scene',
        'Jump directly to the original evidence frame and return in one click',
      ],
      zh: [
        '跨全量轨迹聚合所有挫败、冲突与犹豫帧，告别逐条翻找',
        '支持按严重度、归因粒度（控件 / 组件 / 页面）与场景多维过滤',
        '一键直达原证据帧或实景热区，看完即原路返回清单',
      ],
    },
  },
  {
    id: 'diff',
    index: '04',
    title: { en: 'Audit & Semantic Diff', zh: '合规审计与语义 Diff' },
    subtitle: {
      en: 'Viewport-aware cross-version comparison separating resolved fixes, new regressions, and untested high-risk scopes.',
      zh: '视口感知的跨版本语义对比，精准分离已消项、新退化与高危未复测区，配合结构化本体覆盖率审计。',
    },
    highlights: {
      en: [
        'Matches scopes strictly by scene_id::viewport::focus_scope',
        'Explicitly flags resolved invariants, regressions, and untested risk areas',
        'Links every diff card back to its component hotspot and before/after frames',
      ],
      zh: [
        '按 scene_id::viewport::focus_scope 严格对齐，绝不跨视口误判',
        '明确标注已消项断言、新增退化与高危未复测范围',
        '每张 Diff 卡片均关联组件归因，直达改版前后截图对照',
      ],
    },
  },
];

export const QUICKSTART_TABS: QuickstartTab[] = [
  {
    id: 'cli',
    label: { en: 'Install CLI', zh: '安装 CLI' },
    caption: {
      en: 'Requires Python 3.10+ and PyYAML. Installs the global ux-walkthrough console entry point.',
      zh: '依赖 Python 3.10+ 与 PyYAML，安装后可全局调用 ux-walkthrough 或直接运行 scripts/ux.py。',
    },
    code: `git clone https://github.com/aigotowork/ui-ux-walkthrough.git
cd ui-ux-walkthrough
python3 -m pip install -e .

# Verify installation
ux-walkthrough --help`,
  },
  {
    id: 'example',
    label: { en: 'Try Minimal Example', zh: '运行内置最小样例' },
    caption: {
      en: 'Zero-error sample ontology & StateFrame trace included in examples/minimal/.',
      zh: '仓库内置零错误最小样例（examples/minimal/），四条命令即可走通完整闭环并打开 Atlas。',
    },
    code: `# 1. Lint static interaction ontology
python3 scripts/ux.py lint examples/minimal/.pm/ux-scene-graph.yaml

# 2. Validate StateFrame trace & 3-level attribution
python3 scripts/ux.py validate examples/minimal/.pm/experiments/onboarding-frames.yaml \
  --ontology examples/minimal/.pm/ux-scene-graph.yaml

# 3. Derive structured Markdown report skeleton
python3 scripts/ux.py summarize examples/minimal/.pm/experiments/onboarding-frames.yaml \
  --ontology examples/minimal/.pm/ux-scene-graph.yaml

# 4. Launch Interactive UX Atlas at http://127.0.0.1:8790
python3 scripts/ux.py atlas --project-dir examples/minimal --port 8790`,
  },
  {
    id: 'skill',
    label: { en: 'AI Agent Skill', zh: '接入 AI Agent Skill' },
    caption: {
      en: 'Repository root ships SKILL.md ready for OpenCode, Claude Code, and compatible agent harnesses.',
      zh: '仓库根目录自带 SKILL.md，通过软链接即可实时接入 OpenCode / Claude Code 等编码 Agent。',
    },
    code: `# Clone once as your single source of truth
git clone https://github.com/aigotowork/ui-ux-walkthrough.git ~/works/ui-ux-walkthrough

# Link into OpenCode skills directory
ln -s ~/works/ui-ux-walkthrough ~/.config/opencode/skills/ui-ux-walkthrough

# Compile a Clean-Room exploration brief for your subagent
ux-walkthrough brief --ontology .pm/ux-scene-graph.yaml --phase explore`,
  },
];

export const CLI_COMMANDS: CliCommand[] = [
  {
    cmd: 'ux.py lint',
    tag: 'ONTOLOGY',
    desc: {
      en: 'Validate SceneGraph schema, cognitive overload thresholds, bbox coordinates, guide_flows, and coverage.',
      zh: '校验静态本体结构、页面过载阈值、bbox 热区坐标、导览路径与覆盖率。',
    },
  },
  {
    cmd: 'ux.py brief',
    tag: 'CLEAN-ROOM',
    desc: {
      en: 'Compile minimal JIT Phase-Gated briefs (--phase explore vs. --phase diagnose) with matched pattern rules only.',
      zh: '编译分阶段 Clean-Room 任务书（explore / diagnose），按需裁剪命中模式规则。',
    },
  },
  {
    cmd: 'ux.py validate',
    tag: 'HARD GATE',
    desc: {
      en: 'Enforce Errors == 0 on I/P/T inheritance chains, positive boolean assertions, and 3-level friction_target.',
      zh: '对 I/P/T 继承链、正向布尔断言与三级 friction_target 执行零错误硬门禁。',
    },
  },
  {
    cmd: 'ux.py summarize',
    tag: 'REPORT',
    desc: {
      en: 'Derive friction distribution, attribution targets, ontology drift, and Markdown report skeletons directly from frames.',
      zh: '从状态帧链自动派生摩擦分布、归因落点、本体漂移与 Markdown 报告骨架。',
    },
  },
  {
    cmd: 'ux.py diff',
    tag: 'REGRESSION',
    desc: {
      en: 'Viewport-aware cross-version semantic diff tracking resolved assertions, regressions, and untested scopes.',
      zh: '视口感知跨版本语义对比，精准识别已消项、新退化与高危未复测范围。',
    },
  },
  {
    cmd: 'ux.py merge',
    tag: 'FEEDBACK LOOP',
    desc: {
      en: 'Safely backfill audited scene statuses, preview_image paths, and broken transitions into the ontology.',
      zh: '将实测审计状态、基准预览图与断链边经校验后原子回写至本体文件。',
    },
  },
  {
    cmd: 'ux.py atlas',
    tag: 'WORKBENCH',
    desc: {
      en: 'Serve the zero-build Interactive UX Atlas with mtime caching for instant map, hotspot, issue, and diff exploration.',
      zh: '启动带 mtime 缓存的零构建交互式 UX Atlas，畅览地图、热区、问题清单与 Diff。',
    },
  },
];
