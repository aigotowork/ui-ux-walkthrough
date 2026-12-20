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
    nav_lens: 'X-Ray Lens',
    nav_pinboard: 'StateFrames',
    nav_cleanroom: 'Clean-Room',
    nav_atlas: 'UX Atlas',
    nav_start: 'Quick Start',
    nav_license: 'License',
    github: 'GitHub',
    kicker: 'v4.2 · Methodology + CLI + Agent Skill + Atlas',
    hero_l1: 'See like a user.',
    hero_l2: 'Prove with state frames.',
    hero_l3: 'Fix at the root.',
    hero_sub:
      'Replace subjective screenshots and brittle click-scripts with a Static Interaction Ontology, Differential I/P/T StateFrames, and an Interactive UX Atlas.',
    cta_start: 'Start in 60s',
    cta_github: 'View on GitHub',
    hero_caption: 'Ontology -> I-Frame -> P-Frame -> Root Fix',
    sig_entry: 'Entry',
    sig_friction: 'Friction',
    sig_fixed: 'Resolved',

    l1_k: 'STATE FRAMES',
    l1_v: 'I / P / T',
    l1_n: 'Keyframe, delta, waypoint',
    l2_k: 'ATTRIBUTION',
    l2_v: '3-Level',
    l2_n: 'Control, component, scene',
    l3_k: 'ISOLATION',
    l3_v: '4-Stage',
    l3_n: 'Clean-room phase gate',
    l4_k: 'WORKBENCH',
    l4_v: 'Zero-Build',
    l4_n: 'Interactive UX Atlas',

    lens_eyebrow: '01 · INTERACTIVE X-RAY LENS',
    lens_title: 'Drag the lens. See what green E2E tests miss.',
    lens_desc: 'Slide across the live UI specimen to contrast vague review notes against verifiable StateFrame evidence.',
    lens_hint: 'Drag handle or click preset',
    lens_p_legacy: 'Traditional',
    lens_p_split: '50 / 50 Split',
    lens_p_xray: 'Walkthrough X-Ray',
    lens_xray_badge: 'ui-ux-walkthrough · StateFrame X-Ray',
    lens_legacy_badge: 'Traditional Review + E2E Script',
    lens_xray_h: 'Pinpointed, machine-verifiable evidence',
    lens_xray_1: 'Exact <code>friction_target</code> binds the colliding components.',
    lens_xray_2: 'Positive boolean invariant flips to <code>false</code> at 390px.',
    lens_xray_3: 'One-click context exports straight to engineers or agents.',
    lens_legacy_h: 'Green tests, frustrated users',
    lens_legacy_1: 'DOM click succeeds on an 8px-occluded button — CI stays green.',
    lens_legacy_2: 'Dead PNG screenshots pile up with "feels cramped" comments.',
    lens_legacy_3: 'Engineers guess which component broke and patch symptoms.',
    lens_sticky: '"Looks slightly off on mobile?"',
    lens_e2e: '✓ 42/42 E2E clicks passed',

    pin_eyebrow: '02 · TACTILE STATEFRAME PINBOARD',
    pin_title: 'Click a live pin. Inspect 3-level attribution.',
    pin_desc: 'Every non-smooth frame binds an explicit friction_target validated by ux.py validate — zero guesswork.',
    pin_chrome: 'canvas_workspace · 1440×900 & 390×844',
    pin_yaml_head: 'StateFrame Contract (YAML)',
    pin_assertions: 'Positive Boolean Assertions',
    pin_fix_label: 'Root-Cause Fix',
    copy_btn: 'Copy',
    copied_btn: 'Copied',

    cr_eyebrow: '03 · PHASE-GATED CLEAN-ROOM',
    cr_title: 'Separate human observation from source code.',
    cr_desc: 'Four strict gates prevent code bias during exploration and eliminate nitpicky false positives.',

    atlas_eyebrow: '04 · INTERACTIVE UX ATLAS',
    atlas_title: 'One zero-build workbench. Four operational lenses.',
    atlas_desc: 'Run ux.py atlas to inspect living product topology, annotated hotspots, global issues, and semantic diffs.',

    qs_eyebrow: '05 · QUICK START & CLI INDEX',
    qs_title: 'Run the minimal example in 60 seconds.',
    qs_desc: 'Works standalone via Python CLI or drops into OpenCode and Claude Code as a native Agent Skill.',

    lic_eyebrow: '06 · OPEN FOR NONCOMMERCIAL USE',
    lic_title: 'PolyForm Noncommercial License 1.0.0',
    lic_desc: 'Free for learning, research, and noncommercial projects. Commercial licensing available directly from aigotowork.',
    lic_free_h: 'Free for Noncommercial',
    lic_free_p: 'Personal study, academic research, educational workshops, and noncommercial open-source projects can use, modify, and share freely.',
    lic_com_h: 'Commercial Authorization',
    lic_com_p: 'For-profit teams, commercial product engineering, consulting, or SaaS usage require a commercial license via GitHub Issues.',
    lic_cta_license: 'Read LICENSE',
    lic_cta_contact: 'Request Commercial License',

    footer_tagline: 'See like a user. Prove with state frames. Fix at the root.',
    footer_docs: 'Architecture',
    footer_skill: 'SKILL.md',
    footer_changelog: 'Changelog',
    footer_repo: 'Repository',
  },
  zh: {
    nav_lens: '透视对比',
    nav_pinboard: '状态帧归因',
    nav_cleanroom: '洁净室门禁',
    nav_atlas: 'UX Atlas',
    nav_start: '快速开始',
    nav_license: '许可协议',
    github: 'GitHub',
    kicker: 'v4.2 · 方法论 · CLI · Agent Skill · Atlas',
    hero_l1: '以用户之眼发现，',
    hero_l2: '以状态帧为证，',
    hero_l3: '从根因重构体验。',
    hero_sub:
      '告别主观观后感、死截图与脆弱的点击脚本。用静态交互本体、差分 I/P/T 状态帧与交互式 UX Atlas，让每次体验评审都可验证、可归因、可复测。',
    cta_start: '60 秒快速体验',
    cta_github: '查看 GitHub',
    hero_caption: '静态本体 -> 基准帧 -> 增量帧 -> 根因修复',
    sig_entry: '入口',
    sig_friction: '阻滞',
    sig_fixed: '已解决',

    l1_k: '差分状态帧',
    l1_v: 'I / P / T',
    l1_n: '基准帧 · 增量帧 · 航点',
    l2_k: '归因粒度',
    l2_v: '三级定位',
    l2_n: '控件 · 组件 · 页面整体',
    l3_k: '洁净室隔离',
    l3_v: '四阶段门禁',
    l3_n: '杜绝源码先入为主',
    l4_k: '可视化工作台',
    l4_v: '零构建 Atlas',
    l4_n: '地图 · 热区 · 问题 · Diff',

    lens_eyebrow: '01 · 交互式透视镜',
    lens_title: '拖动光学分镜，看清 E2E 全绿却卡死用户的真相。',
    lens_desc: '左右滑动对比「传统主观评审」与「ui-ux-walkthrough 状态帧透视」的差距。',
    lens_hint: '拖动滑块或点选预设',
    lens_p_legacy: '传统评审',
    lens_p_split: '50 / 50 对比',
    lens_p_xray: '状态帧透视',
    lens_xray_badge: 'ui-ux-walkthrough · 状态帧透视',
    lens_legacy_badge: '传统评审 + E2E 脚本',
    lens_xray_h: '精确归因、机器可验证的体验证据',
    lens_xray_1: '显式 <code>friction_target</code> 锁定发生碰撞的两个组件。',
    lens_xray_2: '正向布尔断言在 390px 视口明确翻转为 <code>false</code>。',
    lens_xray_3: '一键导出修复上下文，直接交接给研发或 Coding Agent。',
    lens_legacy_h: '脚本全绿，真实用户却寸步难行',
    lens_legacy_1: '按钮被遮挡 8px 时 DOM 点击仍成功，CI 误报全绿。',
    lens_legacy_2: '死截图配一句“移动端有点挤”，无法定位也无法回归。',
    lens_legacy_3: '研发靠猜打补丁，修好一处又引发新退化。',
    lens_sticky: '“移动端这里看着有点挤？”',
    lens_e2e: '✓ 42/42 E2E 点击全部通过',

    pin_eyebrow: '02 · 触感状态帧归因板',
    pin_title: '点选画布上的光学图钉，体验三级阻滞归因。',
    pin_desc: '每一帧非顺畅体验都绑定经 ux.py validate 校验的 friction_target，告别模糊甩锅。',
    pin_chrome: 'canvas_workspace · 1440×900 & 390×844',
    pin_yaml_head: 'StateFrame 契约 (YAML)',
    pin_assertions: '正向布尔断言',
    pin_fix_label: '根因修复建议',
    copy_btn: '复制',
    copied_btn: '已复制',

    cr_eyebrow: '03 · 分阶段洁净室门禁',
    cr_title: '将第一人称体验与源码诊断物理隔离。',
    cr_desc: '四道门禁既杜绝“看过代码后的合理化偏见”，也过滤掉吹毛求疵的伪需求。',

    atlas_eyebrow: '04 · 交互式 UX ATLAS',
    atlas_title: '零构建可视化工作台，四种任务视角联动。',
    atlas_desc: '一行 ux.py atlas 启动，全景打通产品活地图、实景热区、全站问题清单与语义 Diff。',

    qs_eyebrow: '05 · 快速开始与 CLI 清单',
    qs_title: '60 秒跑通内置最小样例。',
    qs_desc: '既可作为独立 Python CLI 运行，也可直接软链接接入 OpenCode / Claude Code。',

    lic_eyebrow: '06 · 非商业开源许可',
    lic_title: 'PolyForm Noncommercial License 1.0.0',
    lic_desc: '非商业用途完全免费；商业产品与营利性组织使用请向 aigotowork 申请授权。',
    lic_free_h: '非商业用途免费',
    lic_free_p: '个人学习、科研实验、教育公益及非商业开源项目可自由使用、修改与分发。',
    lic_com_h: '商业授权说明',
    lic_com_p: '营利性组织、商业产品研发、咨询服务或 SaaS 运营中使用，请通过 GitHub Issues 联系获取授权。',
    lic_cta_license: '查看 LICENSE',
    lic_cta_contact: '申请商业授权',

    footer_tagline: '以用户之眼发现，以状态帧为证，从根因重构体验。',
    footer_docs: '架构设计',
    footer_skill: 'SKILL.md',
    footer_changelog: '更新日志',
    footer_repo: '开源仓库',
  },
};

export const ATTRIBUTION_CASES: AttributionCase[] = [
  {
    scope: 'control',
    badge: { en: 'control · ux_id', zh: '控件级 · ux_id' },
    title: { en: 'Missing Copy Trigger on CLI Block', zh: 'CLI 代码块缺少行内复制按钮' },
    summary: {
      en: 'Users expand run metadata expecting 1-click CLI copy, but hit a raw static <pre> block.',
      zh: '用户展开元信息期望一键复制 CLI，却只看到纯文本静态代码块。',
    },
    friction: 'hesitation',
    targetPath: 'run_detail.meta_disclosure.copy_cli',
    hotspot: { x: 48, y: 89, w: 0, h: 0, label: 'copy_cli' },
    yaml: `frame_id: F-02
frame_type: delta
scene_id: run_detail
friction_delta: hesitation
friction_target:
  scope: control
  ux_id: run_detail.meta_disclosure.copy_cli
assertions:
  inline_disclosure.3__one_click_copy: false`,
    assertions: [
      {
        key: 'inline_disclosure.3__one_click_copy',
        passed: false,
        note: { en: 'No inline copy control found', zh: '未检测到行内复制控件' },
      },
      {
        key: 'inline_disclosure.1__human_readable',
        passed: true,
        note: { en: 'Summary fields readable', zh: '摘要字段可读' },
      },
    ],
    fixHint: {
      en: 'Add a compact copy affordance inside meta_disclosure header and register ux_id in SceneGraph.',
      zh: '在 meta_disclosure 顶栏补充紧凑复制按钮，并在 SceneGraph 注册对应 ux_id。',
    },
  },
  {
    scope: 'component',
    badge: { en: 'component · id', zh: '组件级 · component_id' },
    title: { en: 'Nested Scrollbar Inside Metadata Drawer', zh: '元信息面板出现内层原生滚动条裁切' },
    summary: {
      en: 'A fixed-height JSON box traps wheel scrolling and clips the bottom half-line of parameters.',
      zh: '定高小框内嵌套原生滚动条，截胡页面滚轮并裁切底部半行参数。',
    },
    friction: 'mismatch',
    targetPath: 'run_detail :: meta_disclosure',
    hotspot: { x: 38, y: 40, w: 0, h: 0, label: 'meta_disclosure' },
    yaml: `frame_id: F-04
frame_type: delta
scene_id: run_detail
friction_delta: mismatch
friction_target:
  scope: component
  component_id: meta_disclosure
assertions:
  inline_disclosure.2__no_nested_scroll: false
  inline_disclosure.2__no_text_clipping: false`,
    assertions: [
      {
        key: 'inline_disclosure.2__no_nested_scroll',
        passed: false,
        note: { en: 'Inner scroll trap detected', zh: '检测到内层滚动截胡' },
      },
      {
        key: 'inline_disclosure.2__no_text_clipping',
        passed: false,
        note: { en: 'Last line clipped vertically', zh: '末行文字纵向裁切' },
      },
    ],
    fixHint: {
      en: 'Replace fixed-height raw JSON box with a structured key-value summary table and auto height.',
      zh: '取消定高原始 JSON 框，改为结构化键值摘要表并自适应高度展开。',
    },
  },
  {
    scope: 'scene',
    badge: { en: 'scene · cross-component', zh: '页面整体 · 跨组件碰撞' },
    title: { en: 'Node Quick Bar Collides with Zoom HUD', zh: '快捷操作栏与右上角缩放栏重叠 8px' },
    summary: {
      en: 'At 390px mobile viewport, the floating zoom HUD overlaps node_actions detail button by 8px.',
      zh: '390px 移动端下，右上角悬浮缩放栏遮挡节点快捷栏详情按钮 8px，导致无法点击。',
    },
    friction: 'frustrated',
    targetPath: 'canvas_workspace :: [node_actions × hud]',
    hotspot: { x: 76, y: 40, w: 0, h: 0, label: 'node_actions × hud' },
    yaml: `frame_id: 390-multi
frame_type: delta
scene_id: canvas_workspace
viewport: 390x844
friction_delta: frustrated
friction_target:
  scope: scene
  related_components: [node_actions, hud]
assertions:
  floating_hud.1__zero_overlap: false`,
    assertions: [
      {
        key: 'floating_hud.1__zero_overlap',
        passed: false,
        note: { en: '8px spatial collision at 390px', zh: '390px 下重叠 8px' },
      },
      {
        key: 'touch_target.1__min_24px_clear',
        passed: false,
        note: { en: 'Detail trigger occluded', zh: '详情入口被遮挡' },
      },
    ],
    fixHint: {
      en: 'Establish a shared safe-inset layout contract so node_actions docks cleanly below the top HUD.',
      zh: '建立画布统一安全边距契约，让快捷栏在窄屏下自动避让顶栏缩放控件。',
    },
  },
];

export const CLEANROOM_STAGES: CleanroomStage[] = [
  {
    step: '01',
    title: { en: 'Clean-Room First-Person Exploration', zh: '第一人称洁净室纯净体验' },
    tag: { en: 'NO SOURCE CODE', zh: '严禁读源码' },
    desc: {
      en: 'Reviewer enters the live product purely as a target user. Records real expectations, hesitations, and screenshots into StateFrames.',
      zh: '评审者以真实目标用户身份操作在线产品，只记录真实预期、停顿、错位与截图，不被实现细节带偏。',
    },
    guardrail: { en: 'Gate: ux.py brief --phase explore strips internal code & history', zh: '门禁：ux.py brief --phase explore 自动剥离源码与历史缺陷' },
  },
  {
    step: '02',
    title: { en: 'JIT Pattern Diagnosis & Attribution', zh: '命中模式诊断与三级归因' },
    tag: { en: 'FRICTION TARGET', zh: '精确归因' },
    desc: {
      en: 'Only after exploration finishes does the reviewer load matched UI patterns and bind each friction to control, component, or scene.',
      zh: '体验结束后才按需加载命中的 UI 交互模式，将每处阻滞精确绑定到控件、组件或跨组件页面冲突。',
    },
    guardrail: { en: 'Gate: ux.py validate enforces friction_target & positive assertions', zh: '门禁：ux.py validate 强制校验归因落点与正向布尔断言' },
  },
  {
    step: '03',
    title: { en: 'Root-Cause Layering', zh: '根因分层与架构修正' },
    tag: { en: 'NO BAND-AIDS', zh: '拒绝打补丁' },
    desc: {
      en: 'Every issue is traced to its owning layer — Domain Model, Contract, Architecture, or Visual Craft — preventing recurring symptom patches.',
      zh: '每条缺陷必须定位到领域模型、契约、布局架构或视觉层，消灭“治标不治本”的样式补丁。',
    },
    guardrail: { en: 'Gate: ux.py summarize derives structured report directly from frames', zh: '门禁：ux.py summarize 从帧链直接派生结构化报告' },
  },
  {
    step: '04',
    title: { en: 'Reverse Sanity Check & Semantic Diff', zh: '反向合理性重审与跨轮 Diff' },
    tag: { en: 'ZERO NITPICKS', zh: '拒绝伪需求' },
    desc: {
      en: 'Challenge every finding against user value, then run viewport-aware semantic diff after fixes to verify true recovery.',
      zh: '反向质询每条建议是否值得改；修复后通过视口感知语义 Diff 核验已消项、新退化与高危未复测区。',
    },
    guardrail: { en: 'Gate: ux.py diff blocks false recovery on partial rechecks', zh: '门禁：ux.py diff 拦截局部抽测导致的虚假“已修复”' },
  },
];

export const ATLAS_MODES: AtlasModeSpec[] = [
  {
    id: 'map',
    index: '01',
    title: { en: 'Product Map', zh: '产品活地图' },
    subtitle: { en: 'Living topology & route overlays', zh: '全域拓扑与轨迹叠加' },
    highlights: {
      en: [
        'Full-brightness ecosystem layout with clickable scene cards & transition arrows',
        'Overlay any walkthrough trace with compact frame pills and auto-center scroll',
        'Inspector drill-down groups historical friction by component or scene',
      ],
      zh: [
        '默认全亮生态拓扑，场景卡片与跳转路径一目了然',
        '叠加任意走查轨迹，帧号胶囊自动压缩且平滑居中定位',
        '右栏按组件/页面整体直接下钻历史阻滞并一键跳帧',
      ],
    },
  },
  {
    id: 'studio',
    index: '02',
    title: { en: 'Live Studio', zh: '实景热区工作台' },
    subtitle: { en: 'Annotated screenshots & component contracts', zh: '实拍截图与组件契约' },
    highlights: {
      en: [
        'Hover or click live bbox hotspots directly on real product captures',
        'Component-level friction badges surface historical pitfalls before editing',
        'One-click copy exports structured developer & agent fix context',
      ],
      zh: [
        '在真实产品截图上直接悬浮与点选 bbox 热区',
        '热区与组件卡片自动挂载历史阻滞角标，改前先看踩坑史',
        '一键复制包含 ux_id、断言与截图的研发/Agent 修复上下文',
      ],
    },
  },
  {
    id: 'issues',
    index: '03',
    title: { en: 'Global Issues', zh: '全站问题清单' },
    subtitle: { en: 'Unified friction inbox across all traces', zh: '跨轨迹统一体验问题池' },
    highlights: {
      en: [
        'Aggregates frustrated, mismatch, and hesitation frames across every run',
        'Filter by severity, attribution scope (control/component/scene), and scene',
        'Jump straight to the exact evidence frame and return in one click',
      ],
      zh: [
        '自动汇总全站所有轨迹中的受挫、错位与犹豫帧',
        '支持按严重度、归因粒度与所属场景秒级筛选',
        '点击直达原帧证据，顶部一键返回问题清单',
      ],
    },
  },
  {
    id: 'diff',
    index: '04',
    title: { en: 'Semantic Diff', zh: '跨轮语义 Diff' },
    subtitle: { en: 'Viewport-aware regression verification', zh: '视口感知回归验收' },
    highlights: {
      en: [
        'Matches scopes across runs by scene, viewport, and focus_scope',
        'Highlights Resolved Fixes, New Regressions, and High-Risk Untested areas',
        'Links every diff card directly back to its attributed component hotspot',
      ],
      zh: [
        '按场景、视口与聚焦范围自动对齐前后两轮走查证据',
        '清晰标出「已消项」「新退化」与「高危未复测区」',
        '每张 Diff 卡片直接关联归因组件，一键跳回实景热区',
      ],
    },
  },
];

export const QUICKSTART_TABS: QuickstartTab[] = [
  {
    id: 'example',
    label: { en: 'Minimal Example', zh: '运行最小样例' },
    caption: { en: 'Zero-error demo included in examples/minimal/', zh: '仓库内置零报错示例，60 秒跑通全流程' },
    code: `git clone https://github.com/aigotowork/ui-ux-walkthrough.git
cd ui-ux-walkthrough
python3 -m pip install 'PyYAML>=6,<7'

# 1. Lint static ontology
python3 scripts/ux.py lint \\
  examples/minimal/.pm/ux-scene-graph.yaml

# 2. Validate state frames & 3-level attribution
python3 scripts/ux.py validate \\
  examples/minimal/.pm/experiments/onboarding-frames.yaml \\
  --ontology examples/minimal/.pm/ux-scene-graph.yaml

# 3. Launch Interactive UX Atlas
python3 scripts/ux.py atlas \\
  --project-dir examples/minimal --port 8790`,
  },
  {
    id: 'cli',
    label: { en: 'Install CLI', zh: '安装全局 CLI' },
    caption: { en: 'Editable Python 3.10+ package exposing ux-walkthrough', zh: '安装后可在任意项目直接调用 ux-walkthrough' },
    code: `git clone https://github.com/aigotowork/ui-ux-walkthrough.git
cd ui-ux-walkthrough
python3 -m pip install -e .

ux-walkthrough --help
ux-walkthrough atlas --project-dir . --port 8790`,
  },
  {
    id: 'skill',
    label: { en: 'AI Agent Skill', zh: '接入 Agent Skill' },
    caption: { en: 'Drop-in SKILL.md for OpenCode, Claude Code & compatible agents', zh: '仓库根目录自带 SKILL.md，软链接即可生效' },
    code: `# OpenCode / compatible skill runner
ln -s "$(pwd)" ~/.config/opencode/skills/ui-ux-walkthrough

# Compile a clean-room exploration brief for your subagent
ux-walkthrough brief \\
  --ontology .pm/ux-scene-graph.yaml \\
  --phase explore --focus-scene canvas_workspace`,
  },
];

export const CLI_COMMANDS: CliCommand[] = [
  { cmd: 'ux.py lint', tag: 'ONTOLOGY', desc: { en: 'Audit scene overload, bbox coverage, and broken transitions.', zh: '静态体检页面过载、bbox 覆盖率与死胡同跳转。' } },
  { cmd: 'ux.py brief', tag: 'CLEAN-ROOM', desc: { en: 'Compile JIT phase-gated exploration or diagnosis briefs.', zh: '编译分阶段 Clean-Room 探索或诊断任务书。' } },
  { cmd: 'ux.py validate', tag: 'CONTRACT', desc: { en: 'Verify frame inheritance, assertions, and friction_target.', zh: '校验帧链继承、正向断言命名与三级归因落点。' } },
  { cmd: 'ux.py summarize', tag: 'REPORT', desc: { en: 'Derive Markdown friction summary & attribution breakdown.', zh: '从帧链自动派生摩擦分布、归因落点与报告骨架。' } },
  { cmd: 'ux.py diff', tag: 'REGRESSION', desc: { en: 'Viewport-aware semantic diff for fixes and regressions.', zh: '视口感知跨版本语义 Diff，识别消项与退化。' } },
  { cmd: 'ux.py merge', tag: 'SYNC', desc: { en: 'Safely backfill coverage, previews, and broken edges.', zh: '安全回写覆盖率、基准预览图与断链到本体。' } },
  { cmd: 'ux.py atlas', tag: 'WORKBENCH', desc: { en: 'Serve the zero-build interactive UX Atlas web app.', zh: '启动零构建交互式 UX Atlas 可视化工作台。' } },
];
