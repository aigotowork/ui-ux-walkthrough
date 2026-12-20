import type {
  AtlasModeSpec,
  AttributionCase,
  AtlasModeId,
  CleanroomStage,
  CliCommand,
  Locale,
  QuickstartTab,
} from './types.ts';

export const routes = {
  map: '#mode=map', studio: '#mode=studio',
  issues: '#mode=journeys&tab=issues', diff: '#mode=audit&tab=diff',
} as const satisfies Record<AtlasModeId, string>;

export const COPY: Record<Locale, Record<string, string>> = {
  en: {
    nav_lens: 'X-Ray Lens',
    nav_pinboard: 'StateFrames',
    nav_cleanroom: 'Clean-Room',
    nav_atlas: 'UX Atlas',
    nav_start: 'Quick Start',
    nav_license: 'License',
    github: 'GitHub',
    kicker: 'v4.2 · CLI · Agent Skill · UX Atlas',
    hero_l1: 'See like a user.',
    hero_l2: 'Prove with state frames.',
    hero_l3: 'Fix at the root.',
    hero_sub:
      'A click test can pass while a toolbar covers the button. Record what changed, identify the controls involved, and verify the fix in UX Atlas.',
    cta_start: 'Quick start',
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
    lens_desc: 'Compare two reviews of the same simulated mobile screen. The test clicks the button. Can a person tap it?',
    lens_hint: 'Drag handle or click preset',
    lens_p_legacy: 'E2E',
    lens_p_split: '50 / 50',
    lens_p_xray: 'X-Ray',
    lens_xray_h: 'Pinpointed, machine-verifiable evidence',
    lens_xray_1: 'Exact <code>friction_target</code> binds the colliding components.',
    lens_xray_2: 'Positive boolean invariant flips to <code>false</code> at 390px.',
    lens_xray_3: 'One-click context exports straight to engineers or agents.',
    lens_legacy_h: 'Green tests, frustrated users',
    lens_legacy_1: 'DOM click succeeds on an 8px-occluded button — CI stays green.',
    lens_legacy_2: 'Dead PNG screenshots pile up with "feels cramped" comments.',
    lens_legacy_3: 'Engineers guess which component broke and patch symptoms.',
    lens_e2e: '✓ 42/42 E2E clicks passed',

    pin_eyebrow: '02 · TACTILE STATEFRAME PINBOARD',
    pin_title: 'Where does the problem start?',
    pin_desc: 'Choose a control, component or scene. Each demo shows an excerpt. Copy the full trace and validate it against site/examples/ux-scene-graph.yaml.',
    pin_chrome: 'Demo · 1440×900 / 390×844',
    pin_yaml_head: 'StateFrame excerpt (YAML)',
    pin_assertions: 'Positive Boolean Assertions',
    pin_fix_label: 'Root-Cause Fix',
    copy_btn: 'Copy',
    copied_btn: 'Copied',

    cr_eyebrow: '03 · PHASE-GATED CLEAN-ROOM',
    cr_title: 'Separate human observation from source code.',
    cr_desc: 'Four strict gates prevent code bias during exploration and eliminate nitpicky false positives.',

    atlas_eyebrow: '04 · INTERACTIVE UX ATLAS',
    atlas_title: 'One zero-build workbench. Four operational lenses.',
    atlas_desc: 'These are previews. Start the local Atlas with the minimal example first. Diff requires two traces covering the same scene, viewport and focus.',

    qs_eyebrow: '05 · QUICK START & CLI INDEX',
    qs_title: 'Run your first walkthrough.',
    qs_desc: 'Clone the repository and open its root in a POSIX shell. Each example sets up a Python 3.10+ virtual environment with pip and PyYAML.',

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
    footer_docs: 'Architecture · 中文',
    footer_skill: 'SKILL.md · 中文',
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
    kicker: 'v4.2 · CLI · Agent Skill · UX Atlas',
    hero_l1: '以用户之眼发现，',
    hero_l2: '以状态帧为证，',
    hero_l3: '从根因重构体验。',
    hero_sub:
      '点击测试通过，用户却可能点不到被工具栏挡住的按钮。用状态帧记录变化，定位相关控件，再用 UX Atlas 核验修复效果。',
    cta_start: '快速开始',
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
    lens_title: '拖动分镜，看看点击测试漏掉了什么。',
    lens_desc: '对比同一模拟移动界面的两种评审结果。脚本点到了按钮，用户也能点到吗？',
    lens_hint: '拖动滑块或点选预设',
    lens_p_legacy: '传统评审',
    lens_p_split: '50 / 50',
    lens_p_xray: '状态帧透视',
    lens_xray_h: '精确归因、机器可验证的体验证据',
    lens_xray_1: '显式 <code>friction_target</code> 锁定发生碰撞的两个组件。',
    lens_xray_2: '正向布尔断言在 390px 视口明确翻转为 <code>false</code>。',
    lens_xray_3: '一键导出修复上下文，直接交接给研发或 Coding Agent。',
    lens_legacy_h: '脚本全绿，真实用户却寸步难行',
    lens_legacy_1: '按钮被遮挡 8px 时 DOM 点击仍成功，CI 误报全绿。',
    lens_legacy_2: '死截图配一句“移动端有点挤”，无法定位也无法回归。',
    lens_legacy_3: '研发靠猜打补丁，修好一处又引发新退化。',
    lens_e2e: '✓ 42/42 E2E 点击全部通过',

    pin_eyebrow: '02 · 触感状态帧归因板',
    pin_title: '问题出在哪一层？',
    pin_desc: '选择归因层级查看演示摘录。复制完整帧链后，可用 site/examples/ux-scene-graph.yaml 校验。',
    pin_chrome: '模拟示例 · 1440×900 / 390×844',
    pin_yaml_head: '状态帧摘录 (YAML)',
    pin_assertions: '正向布尔断言',
    pin_fix_label: '根因修复建议',
    copy_btn: '复制',
    copied_btn: '已复制',

    cr_eyebrow: '03 · 分阶段洁净室门禁',
    cr_title: '将第一人称体验与源码诊断物理隔离。',
    cr_desc: '四道门禁既杜绝“看过代码后的合理化偏见”，也过滤掉吹毛求疵的伪需求。',

    atlas_eyebrow: '04 · 交互式 UX ATLAS',
    atlas_title: '零构建可视化工作台，四种任务视角联动。',
    atlas_desc: '以下为视图预览。请先运行最小示例启动本地 Atlas。语义 Diff 需要两份覆盖相同场景、视口与焦点的轨迹。',

    qs_eyebrow: '05 · 快速开始与 CLI 清单',
    qs_title: '运行第一次走查。',
    qs_desc: '克隆仓库后，在仓库根目录打开 POSIX 终端。每段示例均使用 Python 3.10+ 创建虚拟环境，通过 pip 安装 PyYAML。',

    lic_eyebrow: '06 · 非商业使用许可',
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

type DemoCase = Omit<AttributionCase, 'yaml' | 'excerpt' | 'targetPath'> & {
  frameId: string;
  change: string;
};

function trace({ frameId, change, ...item }: DemoCase): AttributionCase {
  const { scope, friction, assertions } = item;
  const canvas = scope === 'scene';
  const scene = canvas ? 'canvas_workspace' : 'run_detail';
  const viewport = canvas ? '390x844' : '1440x900';
  const focus = canvas ? 'canvas_workspace.node_actions' : 'run_detail.meta_disclosure';
  const target = {
    control: { path: `${focus}.copy_cli`, field: `ux_id: ${focus}.copy_cli` },
    component: { path: `${scene} :: meta_disclosure`, field: 'component_id: meta_disclosure' },
    scene: { path: `${scene} :: [node_actions × hud]`, field: 'related_components: [node_actions, hud]' },
  }[scope];
  const yaml = `# Synthetic demo. Replace illustrative image paths with your own captures.
version: 1
schema: ui-journey-trace/v4
run_id: demo-${scope}
title: ${JSON.stringify(item.title.en)}
app_url: https://example.invalid/
ontology_ref: site/examples/ux-scene-graph.yaml
frames:
  - frame_id: baseline
    frame_type: keyframe
    scene_id: ${scene}
    viewport: ${viewport}
    image_path: screens/${scope}-base.png
    runtime_state: ${canvas ? '{node_actions: hidden, hud: visible}' : '{meta_disclosure: collapsed}'}
    situated_cognition:
      mindset: Inspect a run
      essence_need: Reproduce a result
      expectation: ${canvas ? 'Find the selected node' : 'Locate run metadata'}
      friction_delta: smooth
      next_intent: ${canvas ? 'Select a node' : 'Expand metadata'}
  - frame_id: ${frameId}
    frame_type: delta
    base_frame_id: baseline
    from_frame_id: baseline
    scene_id: ${scene}
    viewport: ${viewport}
    image_path: screens/${scope}-delta.png
    focus_scope: ${focus}
    visual_delta:
      added: {${canvas ? 'node_actions' : 'meta_disclosure'}: ${JSON.stringify(change)}}
    cognition_delta:
      friction_delta: ${friction}
    friction_target:
      scope: ${scope}
      ${target.field}
    assertions:
${assertions.map(({ key, passed }) => `      ${key}: ${passed}`).join('\n')}`;
  const excerpt = yaml.slice(yaml.indexOf('    cognition_delta:'));
  return { ...item, targetPath: target.path, yaml, excerpt };
}

export const ATTRIBUTION_CASES: AttributionCase[] = [
  trace({
    scope: 'control',
    badge: { en: 'control · ux_id', zh: '控件级 · ux_id' },
    title: { en: 'Missing Copy Trigger on CLI Block', zh: 'CLI 代码块缺少行内复制按钮' },
    summary: {
      en: 'Users expand run metadata expecting 1-click CLI copy, but hit a raw static <pre> block.',
      zh: '用户展开元信息期望一键复制 CLI，却只看到纯文本静态代码块。',
    },
    friction: 'hesitation',
    frameId: 'F-02',
    change: 'Readable parameters and a static command without a copy control',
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
      en: 'Add a Copy button beside the command and bind it to the declared copy_cli control.',
      zh: '在命令旁添加复制按钮，绑定本体中声明的 copy_cli 控件。',
    },
  }),
  trace({
    scope: 'component',
    badge: { en: 'component · id', zh: '组件级 · component_id' },
    title: { en: 'Nested Scrollbar Inside Metadata Drawer', zh: '元信息面板出现内层原生滚动条裁切' },
    summary: {
      en: 'A fixed-height JSON box traps wheel scrolling and clips the bottom half-line of parameters.',
      zh: '定高小框内嵌套原生滚动条，截胡页面滚轮并裁切底部半行参数。',
    },
    friction: 'mismatch',
    frameId: 'F-04',
    change: 'Inner scrollbar and clipped final line',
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
  }),
  trace({
    scope: 'scene',
    badge: { en: 'scene · cross-component', zh: '页面整体 · 跨组件碰撞' },
    title: { en: 'Node Quick Bar Collides with Zoom HUD', zh: '快捷操作栏与右上角缩放栏重叠 8px' },
    summary: {
      en: 'At 390px mobile viewport, the floating zoom HUD overlaps node_actions detail button by 8px.',
      zh: '390px 移动端下，右上角悬浮缩放栏遮挡节点快捷栏详情按钮 8px，导致无法点击。',
    },
    friction: 'frustrated',
    frameId: '390-multi',
    change: 'Node actions overlap zoom controls by 8px',
    assertions: [
      {
        key: 'canvas_workspace.1__zero_overlap',
        passed: false,
        note: { en: '8px spatial collision at 390px', zh: '390px 下重叠 8px' },
      },
      {
        key: 'canvas_workspace.3__min_24px_clear',
        passed: false,
        note: { en: 'Detail trigger occluded', zh: '详情入口被遮挡' },
      },
    ],
    fixHint: {
      en: 'Establish a shared safe-inset layout contract so node_actions docks cleanly below the top HUD.',
      zh: '建立画布统一安全边距契约，让快捷栏在窄屏下自动避让顶栏缩放控件。',
    },
  }),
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

const graph = 'examples/minimal/.pm/ux-scene-graph.yaml';
const frames = 'examples/minimal/.pm/experiments/onboarding-frames.yaml';
const commands = {
  lint: `lint ${graph}`,
  brief: `brief --ontology ${graph} --phase explore --scenes gallery_home --out-dir examples/minimal/.pm/experiments`,
  validate: `validate ${frames} --ontology ${graph}`,
  summarize: `summarize ${frames} --ontology ${graph}`,
  diff: `diff ${frames} ${frames}`,
  merge: `merge --ontology ${graph} --frames ${frames}`,
  atlas: 'atlas --project-dir examples/minimal --port 8790',
};
const environment = `# From the ui-ux-walkthrough repository root · POSIX shell · Python 3.10+
python3 -m venv .venv
. .venv/bin/activate`;

export const QUICKSTART_TABS: QuickstartTab[] = [
  {
    id: 'example',
    label: { en: 'Minimal Example', zh: '运行最小样例' },
    caption: { en: 'Success: 0 errors, 0 warnings. The sample contains 3 drifts and 1 mismatch. Atlas on port 8790 displays saved traces.', zh: '校验通过：0 错误、0 警告。样例包含 3 处漂移和 1 个体验落差。用 8790 端口的 Atlas 查看已有轨迹。' },
    code: `${environment}
python3 -m pip install 'PyYAML>=6,<7'

python3 scripts/ux.py ${commands.lint}
python3 scripts/ux.py ${commands.validate}
# Open http://127.0.0.1:8790/ · Ctrl+C to stop
python3 scripts/ux.py ${commands.atlas}`,
  },
  {
    id: 'cli',
    label: { en: 'Install CLI', zh: '安装 CLI' },
    caption: { en: 'Install from the repository root. Keep the checkout for the editable CLI.', zh: '在仓库根目录安装可编辑包。请保留源码目录供 CLI 调用。' },
    code: `${environment}
python3 -m pip install -e .

ux-walkthrough --help
ux-walkthrough ${commands.validate}`,
  },
  {
    id: 'skill',
    label: { en: 'AI Agent Skill', zh: '接入 Agent Skill' },
    caption: { en: 'Link OpenCode and Claude Code. The brief targets a sample app on port 8080, not Atlas (8790). Use --url to specify your running app.', zh: '链接 OpenCode 和 Claude Code。任务书中的 8080 指示例被测应用，8790 是 Atlas。用 --url 指定实际运行的应用。' },
    code: `${environment}
python3 -m pip install 'PyYAML>=6,<7'

link_skill() {
  mkdir -p "$1" || return 1
  dest="$1/ui-ux-walkthrough"
  if [ -L "$dest" ] && [ "$dest" -ef "$PWD" ]; then
    return 0
  fi
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    echo "Conflict: $dest. Inspect and move it before retrying." >&2
    return 1
  fi
  ln -s "$PWD" "$dest"
}
# OpenCode
link_skill "$HOME/.config/opencode/skills" &&
# Claude Code
link_skill "$HOME/.claude/skills" &&
python3 scripts/ux.py ${commands.brief}`,
  },
];

export const CLI_COMMANDS: CliCommand[] = [
  { cmd: `python3 scripts/ux.py ${commands.lint}`, tag: 'ONTOLOGY', desc: { en: 'Audit scene overload, bbox coverage, and broken transitions.', zh: '检查页面过载、bbox 覆盖率与断开的跳转。' } },
  { cmd: `python3 scripts/ux.py ${commands.brief}`, tag: 'CLEAN-ROOM', desc: { en: 'Compile a clean-room exploration brief.', zh: '生成洁净室探索任务书。' } },
  { cmd: `python3 scripts/ux.py ${commands.validate}`, tag: 'CONTRACT', desc: { en: 'Verify frame inheritance, assertions, and friction_target.', zh: '校验帧链继承、正向断言命名与三级归因落点。' } },
  { cmd: `python3 scripts/ux.py ${commands.summarize}`, tag: 'REPORT', desc: { en: 'Generate a Markdown report from the trace.', zh: '从帧链生成 Markdown 报告。' } },
  { cmd: `python3 scripts/ux.py ${commands.diff}`, tag: 'REGRESSION', desc: { en: 'Self-check: expect no changes. Replace the second path with a new trace to check for regressions.', zh: '同一轨迹自检应无差异。将第二个路径换成新轨迹即可检查退化。' } },
  { cmd: `python3 scripts/ux.py ${commands.merge}`, tag: 'SYNC', desc: { en: 'Preview ontology updates. Add --write to save them.', zh: '预览本体更新，加 --write 才会写入。' } },
  { cmd: `python3 scripts/ux.py ${commands.atlas}`, tag: 'WORKBENCH', desc: { en: 'Serve the zero-build interactive UX Atlas web app.', zh: '启动零构建交互式 UX Atlas 可视化工作台。' } },
];
