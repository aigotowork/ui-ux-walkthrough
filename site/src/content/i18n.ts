import type {
  AtlasModeId,
  AtlasModeSpec,
  BiasPair,
  CleanroomStage,
  CliCommand,
  CompareScenario,
  Locale,
  QuickstartTab,
} from './types.ts';

export const REPO_URL = 'https://github.com/aigotowork/ui-ux-walkthrough';
export const RELEASE_VERSION = 'v4.2.0';

export const ATLAS_ROUTES: Record<AtlasModeId, string> = {
  map: '#mode=map&scene=item_detail.meta_panel',
  studio: '#mode=studio&scene=item_detail.meta_panel',
  journeys: '#mode=journeys&trace=onboarding-demo&frame=2',
  diff: '#mode=audit&lens=audit&old=onboarding-demo&new=onboarding-demo-fixed',
};

export const COPY: Record<Locale, Record<string, string>> = {
  en: {
    skip_nav: 'Skip to main content',
    nav_compare: 'Why Walkthrough',
    nav_evidence: 'Evidence & Fix',
    nav_cleanroom: 'Why Clean-Room',
    nav_atlas: 'Live Atlas',
    nav_start: 'Quick Start',
    nav_github: 'GitHub',
    menu_open: 'Toggle navigation menu',
    hero_kicker: 'FOR AI CODING AGENTS · CLAUDE CODE · OPENCODE · CURSOR',
    hero_line1: 'After AI ships the code,',
    hero_line2: 'let it use the product',
    hero_line3: 'like a real user.',
    hero_slogan: 'See like a user. Prove with state frames. Fix at the root.',
    hero_sub: 'Automated tests prove code did not throw. UI UX Walkthrough lets your AI coding agent explore the running product with fresh eyes, capture real evidence, pinpoint root causes, and verify the fix.',
    cta_start: 'Hand this to your AI',
    cta_compare: 'See what tests miss',
    hero_art_alt: 'Real Chrome capture of Field Notes F-03 metadata panel with meta_body friction hotspot highlighted',
    hero_after_alt: 'Real Chrome capture of Field Notes F-03 after fix with structured rows and pinned Copy CLI button',
    hero_stage_before: 'Before fix',
    hero_stage_after: 'After fix',
    hero_stage_tag_before: 'F-03 · MISMATCH',
    hero_stage_tag_after: 'F-03 · VERIFIED SMOOTH',
    hero_stage_verdict_before: 'Playwright 4/4 passed · Walkthrough caught raw JSON scroll trap in meta_body',
    hero_stage_verdict_after: 'Re-audit: 0 drifts, copy_cli restored, friction flipped mismatch → smooth',
    hero_caption_left: 'Real Field Notes Chrome 1440×900 capture · Not a mockup',
    signal_smooth: 'Verified smooth',
    signal_issue: 'UX friction caught',
    ledger_1_k: '01 · REAL USE',
    ledger_1_v: 'Walks like a first-time user',
    ledger_1_n: 'Finds broken UX that nobody wrote an assertion for.',
    ledger_2_k: '02 · HARD PROOF',
    ledger_2_v: 'Every issue has visual proof',
    ledger_2_n: 'Real screenshots and state deltas, never vague AI opinions.',
    ledger_3_k: '03 · ROOT CAUSE',
    ledger_3_v: 'Pinpoints exact components',
    ledger_3_n: 'Maps friction to scene, component, or control bounds.',
    ledger_4_k: '04 · CLOSED LOOP',
    ledger_4_v: 'Before & after verified',
    ledger_4_n: 'Re-audits the fix and proves friction dropped to zero.',

    compare_eyebrow: 'WHY PASSING TESTS STILL SHIP BROKEN UX',
    compare_title: 'Same product. Same task. Two completely different verdicts.',
    compare_desc: 'Automated tests verify what you remembered to assert. Walkthrough systematically uncovers what breaks when a real human tries to get work done.',
    compare_task_label: 'USER TASK',
    compare_trad_badge: 'TRADITIONAL E2E / UNIT TEST',
    compare_trad_status: '✓ ALL TESTS PASSED',
    compare_walk_badge: 'UI UX WALKTHROUGH',
    compare_walk_status: '✗ UX FRICTION CAUGHT',
    compare_cause_label: 'ROOT CAUSE PINPOINTED',
    compare_note: 'Tests and walkthroughs complement each other: keep tests for known regressions, use walkthroughs to discover unknown friction.',

    ev_eyebrow: 'FROM DISCOVERY TO VERIFIED FIX',
    ev_title: 'Not a vague AI critique. A repair brief with before-and-after proof.',
    ev_desc: 'Following the Field Notes demo above: real Chrome 1440×900 captures from the bundled example before and after fixing the metadata panel.',
    ev_expect_k: 'User expectation',
    ev_expect_v: 'Read item parameters cleanly and copy the CLI export command in one click.',
    ev_actual_k: 'What actually happened (Before)',
    ev_actual_v: 'Metadata dumped raw JSON inside a fixed-height nested scroll box with no copy button.',
    ev_cause_k: 'Attributed root cause',
    ev_cause_v: 'Component meta_body (item_detail.meta_panel) violated inline_disclosure.1 & .2 and omitted copy_cli.',
    ev_fix_k: 'Fix & re-audit verdict (After)',
    ev_fix_v: 'Replaced raw JSON dump with structured key-value rows + pinned Copy CLI bar. Re-audit: 0 errors, 0 drifts, friction mismatch → smooth.',
    ev_before_tag: 'BEFORE · F-03 · MISMATCH',
    ev_before_cap: 'Raw JSON in nested scroll box; hotspot highlights meta_body [0.64, 0.30, 0.32, 0.56].',
    ev_after_tag: 'AFTER · F-03 · VERIFIED SMOOTH',
    ev_after_cap: 'Readable key-value metadata with pinned one-click Copy CLI button.',
    ev_before_alt: 'Field Notes before fix: raw JSON inside scrollable metadata panel with highlighted meta_body hotspot',
    ev_after_alt: 'Field Notes after fix: structured metadata key-value summary with one-click Copy CLI button',
    ev_drawer_summary: 'Inspect the underlying StateFrame YAML & validation command',
    ev_drawer_note: 'Validated by python3 scripts/ux.py validate against examples/minimal/.pm/ux-scene-graph.yaml.',

    cr_eyebrow: 'WHY CLEAN-ROOM ISOLATION MATTERS',
    cr_title: 'Why can’t the AI that wrote the code audit its own UX?',
    cr_desc: 'Because it already knows where every hidden button lives. Separating blind exploration from source diagnosis removes author bias.',
    cr_col_ai: 'THE AI THAT WROTE THE CODE',
    cr_col_user: 'A FIRST-TIME USER',
    cr_loop_title: 'The four-stage Clean-Room loop',
    cr_art_alt: 'Optical prism separating blind first-person exploration from source-level diagnosis',

    atlas_eyebrow: 'INTERACTIVE UX ATLAS',
    atlas_title: 'See what you actually get, live right here.',
    atlas_desc: 'This is the real UX Atlas viewer loaded with the bundled Field Notes before-and-after walkthroughs. Click around with zero installation.',
    atlas_open_full: 'Open full-screen Atlas ↗',
    atlas_local_cta: 'Run on your own project →',
    atlas_iframe_title: 'Interactive UX Atlas live demonstration for Field Notes workspace',

    qs_eyebrow: 'START IN 10 SECONDS',
    qs_title: 'Hand UX walkthrough to your AI coding agent.',
    qs_desc: 'Copy the prompt below directly into Claude Code, OpenCode, or Cursor, or install the Skill and Python CLI manually.',
    cli_index_title: 'CLI Command Reference',
    cli_index_sub: 'Run from the repository root with Python 3.10+ and PyYAML 6.',

    lic_eyebrow: 'OPEN SOURCE & LICENSE',
    lic_title: 'Free for personal, academic, and open-source projects.',
    lic_desc: 'Licensed under PolyForm Noncommercial License 1.0.0. Free for noncommercial use; commercial use requires separate authorization.',
    lic_repo: 'GitHub Repository',
    lic_docs_zh: '中文文档 (README.zh-CN.md)',
    lic_license: 'Read LICENSE',
    lic_llms: 'Agent Index (llms-full.txt)',
    footer_tagline: 'Let AI use the product like a real user, prove UX issues with state frames, and verify every fix.',
    copy_btn: 'Copy',
    copied_btn: 'Copied',
  },
  zh: {
    skip_nav: '跳到正文',
    nav_compare: '方案对比',
    nav_evidence: '证据与修复',
    nav_cleanroom: '洁净室机制',
    nav_atlas: '在线体验 Atlas',
    nav_start: '快速接入',
    nav_github: 'GitHub',
    menu_open: '展开或收起导航菜单',
    hero_kicker: '面向 AI 编程助手 · CLAUDE CODE · OPENCODE · CURSOR',
    hero_line1: '让 AI 写完代码之后，',
    hero_line2: '再像真实用户一样',
    hero_line3: '把产品用一遍。',
    hero_slogan: '以用户之眼发现，以状态帧为证，从根因重构体验。',
    hero_sub: '功能测试全绿，不代表产品真的好用。UI UX Walkthrough 让 AI 编程助手以首次用户视角操作运行中的产品，留下现场证据、定位组件根因，并复验修复效果。',
    cta_start: '交给你的 AI 立刻走查',
    cta_compare: '看传统测试漏了什么',
    hero_art_alt: 'Field Notes F-03 修复前 Chrome 实拍：原始 JSON 滚动框与 meta_body 归因红框',
    hero_after_alt: 'Field Notes F-03 修复后 Chrome 实拍：结构化参数列表与底部固定一键复制 CLI 按钮',
    hero_stage_before: '修复前 · 捕获断点',
    hero_stage_after: '修复后 · 复验顺畅',
    hero_stage_tag_before: 'F-03 · 预期落差',
    hero_stage_tag_after: 'F-03 · 复验顺畅',
    hero_stage_verdict_before: 'Playwright 4/4 全绿 · 走查捕获 meta_body 原始 JSON 滚动陷阱',
    hero_stage_verdict_after: '复验：0 漂移，补齐一键 Copy CLI，摩擦由落差转为顺畅',
    hero_caption_left: 'Field Notes 真实 Chrome 1440×900 实拍 · 非概念示意图',
    signal_smooth: '复验顺畅',
    signal_issue: '捕获体验断点',
    ledger_1_k: '01 · 真实操作',
    ledger_1_v: '像首次用户一样体验',
    ledger_1_n: '专门发现“没人提前写断言”的真实体验断点。',
    ledger_2_k: '02 · 现场证据',
    ledger_2_v: '每个问题都有实拍证明',
    ledger_2_n: '真实截图与状态变化，不再靠 AI 主观评价。',
    ledger_3_k: '03 · 精准定位',
    ledger_3_v: '直接定位到组件根因',
    ledger_3_n: '把用户的困惑精准归因到页面、组件或控件。',
    ledger_4_k: '04 · 修复闭环',
    ledger_4_v: '修复前后效果可对照',
    ledger_4_n: '修复后再次走查，确认体验断点真正清零。',

    compare_eyebrow: '为什么测试全绿依然不好用',
    compare_title: '同一个产品，同一个任务，两种截然不同的结论。',
    compare_desc: '自动化测试验证的是你提前想到的代码逻辑；UI UX Walkthrough 系统性探索真实用户完成任务时会卡在哪里。',
    compare_task_label: '同一用户任务',
    compare_trad_badge: '传统自动化测试 (E2E / 单测)',
    compare_trad_status: '✓ 全部测试通过',
    compare_walk_badge: 'UI UX WALKTHROUGH 走查',
    compare_walk_status: '✗ 发现真实体验断点',
    compare_cause_label: '定位到的根因',
    compare_note: '两者互补：用自动化测试守住已知回归，用 UX 走查发现尚未写进断言的真实体验问题。',

    ev_eyebrow: '从发现问题到验证修复',
    ev_title: '不是一句空泛的 AI 吐槽，而是一份可直接驱动修复的证据单。',
    ev_desc: '承接上面的 Field Notes 示例：以下均为内置可重放示例的 Chrome 1440×900 真实截图与修复前后对照。',
    ev_expect_k: '用户预期',
    ev_expect_v: '清晰查看作品参数，并一键复制 CLI 导出命令。',
    ev_actual_k: '实际遭遇（修复前）',
    ev_actual_v: '展开后是一整块固定高度的原始 JSON 滚动框，既难读又没有复制按钮。',
    ev_cause_k: '归因根因',
    ev_cause_v: 'item_detail.meta_panel 中的 meta_body 组件违反可读性与防嵌套滚动规范，且缺失 copy_cli 交互。',
    ev_fix_k: '修复与复验结果（修复后）',
    ev_fix_v: '改为结构化键值摘要 + 底部固定一键复制栏。再次走查：0 错误、0 漂移，体验落差（mismatch）转为顺畅（smooth）。',
    ev_before_tag: '修复前 · F-03 · 预期落差',
    ev_before_cap: '固定高度嵌套滚动原始 JSON；红框为真实归因热区 meta_body [0.64, 0.30, 0.32, 0.56]。',
    ev_after_tag: '修复后 · F-03 · 复验顺畅',
    ev_after_cap: '结构化参数列表 + 底部固定「Copy CLI」一键复制按钮。',
    ev_before_alt: 'Field Notes 修复前实拍：原始 JSON 塞在滚动框里，并标出 meta_body 热区',
    ev_after_alt: 'Field Notes 修复后实拍：清晰的参数摘要与一键复制 CLI 按钮',
    ev_drawer_summary: '展开查看底层 StateFrame YAML 与真实校验命令',
    ev_drawer_note: '已通过 python3 scripts/ux.py validate 对齐 examples/minimal/.pm/ux-scene-graph.yaml 校验。',

    cr_eyebrow: '为什么需要洁净室隔离',
    cr_title: '为什么不能直接让写代码的 AI，检查自己做得好不好？',
    cr_desc: '因为写代码的 AI 早就知道每个隐藏入口在哪。把“盲测体验”和“源码诊断”物理隔离，才能消除作者盲区。',
    cr_col_ai: '写代码的 AI（知道实现）',
    cr_col_user: '第一次用产品的真实用户',
    cr_loop_title: '四阶段洁净室闭环',
    cr_art_alt: '光学棱镜，将第一人称纯净体验与源码级诊断物理分离',

    atlas_eyebrow: '真实 UX ATLAS 在线体验',
    atlas_title: '不用安装，现在就亲眼看看一次走查的完整成果。',
    atlas_desc: '下方直接嵌入了真实的 UX Atlas 视图，加载了 Field Notes 修复前后的双轮真实走查数据。点击地图、热区、轨迹与对照 Diff 即可体验。',
    atlas_open_full: '新标签全屏体验 Atlas ↗',
    atlas_local_cta: '在我的项目里运行 →',
    atlas_iframe_title: 'Field Notes 示例项目的真实 UX Atlas 在线交互视图',

    qs_eyebrow: '10 秒开始使用',
    qs_title: '把用户体验走查能力，直接交给你的 AI。',
    qs_desc: '复制下面这段指令发给 Claude Code、OpenCode 或 Cursor 即可开跑；也可以手动安装 Agent Skill 或 Python CLI。',
    cli_index_title: 'CLI 核心命令速查',
    cli_index_sub: '在仓库根目录执行，需 Python 3.10+ 与 PyYAML 6。',

    lic_eyebrow: '开源与许可边界',
    lic_title: '个人、学术与开源非商业项目免费使用。',
    lic_desc: '采用 PolyForm Noncommercial License 1.0.0 许可协议。非商业用途免费，商业使用需单独授权。',
    lic_repo: 'GitHub 仓库',
    lic_docs_zh: '中文文档 (README.zh-CN.md)',
    lic_license: '查看 LICENSE',
    lic_llms: 'Agent 索引 (llms-full.txt)',
    footer_tagline: '让 AI 像真实用户一样使用产品，以状态帧留证，从根因验证每一次体验修复。',
    copy_btn: '复制',
    copied_btn: '已复制',
  },
};

export const COMPARE_SCENARIOS: CompareScenario[] = [
  {
    id: 'metadata',
    label: { en: 'Inspect & Copy CLI', zh: '查看参数并复制命令' },
    task: {
      en: 'Open an artwork in Field Notes, expand Metadata, and copy the export CLI command.',
      zh: '在 Field Notes 中打开作品详情，展开元信息面板，并复制导出 CLI 命令。',
    },
    traditionalTitle: { en: 'Playwright / Unit Test Suite', zh: 'Playwright / 单元测试' },
    traditionalChecks: {
      en: [
        'click("#item_grid button") → detail view rendered',
        'click("#meta_toggle") → aria-expanded="true"',
        'expect("#meta_body").toBeVisible() → true',
        'expect("#meta_body").toContainText("field-notes export") → true',
      ],
      zh: [
        '点击作品卡片 → 详情页正常渲染',
        '点击 Metadata 按钮 → aria-expanded="true"',
        '断言 #meta_body 可见 → 通过',
        '断言文本包含 "field-notes export" → 通过',
      ],
    },
    traditionalVerdict: {
      en: '4 passed (0.6s). Ready to merge.',
      zh: '4 项断言全部通过（0.6s），判定可以合并上线。',
    },
    walkthroughTitle: { en: 'UI UX Walkthrough (Clean-Room)', zh: 'UI UX Walkthrough 洁净室走查' },
    walkthroughFindings: {
      en: [
        'User expands Metadata expecting readable fields + one-click Copy.',
        'Sees raw JSON dumped inside a fixed-height scrollable box.',
        'Has to scroll inside a nested container and manually highlight the command.',
        'Logs StateFrame F-03 (mismatch) with screenshot + component hotspot.',
      ],
      zh: [
        '用户展开元信息，预期看到清晰字段与一键复制。',
        '实际看到固定高度滚动框里的整段原始 JSON。',
        '必须在内层滚动框里翻找并手动拖选命令。',
        '记录状态帧 F-03（预期落差），附实拍截图与组件热区。',
      ],
    },
    walkthroughVerdict: {
      en: '1 UX Mismatch · 2 violated invariants · 1 missing affordance (copy_cli).',
      zh: '捕获 1 处体验落差 · 2 项违反体验规范 · 缺失 1 个核心操作（copy_cli）。',
    },
    rootCause: {
      en: 'Component meta_body renders raw JSON instead of a structured summary and omits item_detail.meta_panel.meta_body.copy_cli.',
      zh: 'meta_body 组件直接倾倒原始 JSON 且缺失 item_detail.meta_panel.meta_body.copy_cli 交互。',
    },
    takeaway: {
      en: 'Code works, but the user still has to fight a nested scroll box just to copy one line.',
      zh: '代码一点报错都没有，但真实用户为了复制一行命令却要在滚动框里折腾半天。',
    },
  },
  {
    id: 'overlap',
    label: { en: 'Toolbar Hit-Target Overlap', zh: '工具栏按钮热区遮挡' },
    task: {
      en: 'Tap the right side of the Details button on a compact viewer toolbar.',
      zh: '在紧凑的工具栏中点击「详情」按钮偏右的区域。',
    },
    traditionalTitle: { en: 'Automated Click Test', zh: '传统点击自动化测试' },
    traditionalChecks: {
      en: [
        'locator("[data-action=details]").click() → clicks exact geometric center',
        'expect(inspectorDrawer).toBeVisible() → true',
        'No console errors or uncaught exceptions',
      ],
      zh: [
        'locator("[data-action=details]").click() → 精准点击正中心',
        '断言详情面板打开 → 通过',
        '控制台无报错、无未捕获异常',
      ],
    },
    traditionalVerdict: {
      en: 'All toolbar click tests passed.',
      zh: '所有工具栏点击测试全部通过。',
    },
    walkthroughTitle: { en: 'UI UX Walkthrough (Touch & Edge Probe)', zh: 'UI UX Walkthrough 真实交互走查' },
    walkthroughFindings: {
      en: [
        'Sibling zoom-out button extends 8px over the right edge of Details.',
        'Tapping near the label edge silently zooms the canvas to 90% instead of opening Details.',
        'DOM geometry probe + StateFrame capture the exact overlapping rects.',
      ],
      zh: [
        '相邻缩小按钮的点击热区向左侧侵入「详情」按钮 8px。',
        '用户点击文字偏右处时，详情没打开，画布反而莫名缩到 90%。',
        '几何探针与状态帧直接标出两个控件的重叠边界。',
      ],
    },
    walkthroughVerdict: {
      en: '1 Frustrated Blocker · Cross-component layout collision across quick_actions & zoom_bar.',
      zh: '捕获 1 处挫败阻断 · quick_actions 与 zoom_bar 发生跨组件布局碰撞。',
    },
    rootCause: {
      en: 'Scene-level layout constraint missing between floating action pill and zoom cluster.',
      zh: '浮动操作栏与缩放控件组缺少布局间距约束。',
    },
    takeaway: {
      en: 'Center-pixel clicks in E2E hide hit-target collisions that humans hit every day.',
      zh: '自动化测试永远点在正中心像素，掩盖了真实用户每天都会误触的边缘重叠。',
    },
  },
  {
    id: 'feedback',
    label: { en: 'Silent Save & Double Submit', zh: '提交无反馈导致重复点击' },
    task: {
      en: 'Edit workspace settings and click Save Changes on a slow connection.',
      zh: '修改项目配置后，在弱网下点击「保存更改」。',
    },
    traditionalTitle: { en: 'API & Integration Test', zh: 'API 与集成测试' },
    traditionalChecks: {
      en: [
        'POST /api/settings returns HTTP 200 OK',
        'Database record updated with new payload',
        'No network errors thrown',
      ],
      zh: [
        'POST /api/settings 返回 HTTP 200 OK',
        '数据库字段正确更新为最新值',
        '无网络异常抛出',
      ],
    },
    traditionalVerdict: {
      en: 'Integration suite green.',
      zh: '集成测试全绿通过。',
    },
    walkthroughTitle: { en: 'UI UX Walkthrough (State Expectation)', zh: 'UI UX Walkthrough 状态预期走查' },
    walkthroughFindings: {
      en: [
        'Clicking Save produces zero loading indicator and keeps the button enabled.',
        'First-time user assumes the click failed and clicks twice more.',
        'Triggers race condition and leaves user unsure whether settings persisted.',
      ],
      zh: [
        '点击保存后按钮既无加载态也不禁用，界面毫无变化。',
        '首次用户以为没点上，连续又点了两次。',
        '引发并发写入，且完成后没有任何成功确认提示。',
      ],
    },
    walkthroughVerdict: {
      en: '1 Hesitation Friction · Missing pending & confirmed feedback state contract.',
      zh: '捕获 1 处犹豫摩擦 · 缺失请求中（pending）与确认（confirmed）状态契约。',
    },
    rootCause: {
      en: 'Submit control lacks an explicit async state machine (idle → pending → confirmed/error).',
      zh: '提交控件缺少明确的异步状态机（空闲 → 提交中 → 已保存/失败）。',
    },
    takeaway: {
      en: 'Returning 200 OK is not UX: if the user cannot tell it worked, it feels broken.',
      zh: '接口返回 200 不等于体验完成：用户看不出保存成功，就会觉得坏了。',
    },
  },
];

export const EVIDENCE_FRAME_YAML = `version: 1
schema: ui-journey-trace/v4
run_id: onboarding-demo
title: "Onboarding & Metadata Copy Walkthrough"
app_url: "http://127.0.0.1:8080/"
ontology_ref: ".pm/ux-scene-graph.yaml"
frames:
  - frame_id: F-02
    frame_type: keyframe
    scene_id: item_detail
    viewport: "1440x900"
    image_path: "screens/f02-detail.png"
    situated_cognition:
      essence_need: "Inspect item details and locate reproducible CLI command."
      expectation: "Detail page loads with clear metadata disclosure trigger."
      friction_delta: smooth
      next_intent: "Expand metadata panel."
  - frame_id: F-03
    frame_type: delta
    base_frame_id: F-02
    from_frame_id: F-02
    scene_id: item_detail.meta_panel
    viewport: "1440x900"
    focus_scope: "item_detail.meta_panel"
    image_path: "screens/f03-meta-panel.png"
    via_ux_id: item_detail.meta_toggle.expand
    friction_target:
      scope: component
      component_id: meta_body
    visual_delta:
      added:
        raw_json_box: "Raw JSON dumped inside fixed-height scrollable box without a one-click copy button."
    cognition_delta:
      expectation: "Readable key-value summary with a single click to copy the CLI command."
      friction_delta: mismatch
      next_intent: "Manually select text inside nested scroll area to copy CLI."
    ontology_diff:
      violated_invariants: ["inline_disclosure.1", "inline_disclosure.2"]
      missing_affordances: ["item_detail.meta_panel.meta_body.copy_cli"]
    assertions:
      inline_disclosure.1__human_readable: false
      inline_disclosure.2__no_nested_scroll: false`;

export const BIAS_PAIRS: BiasPair[] = [
  {
    codingAi: { en: '“I know settings are tucked inside the top-right overflow menu.”', zh: '“我知道设置入口藏在右上角折叠菜单里。”' },
    firstUser: { en: '“Where are the settings? I scanned the page twice.”', zh: '“设置在哪？我扫了两遍页面都没找到。”' },
  },
  {
    codingAi: { en: '“That little prism icon obviously means export.”', zh: '“那个小图标我画的时候就代表导出。”' },
    firstUser: { en: '“What does this icon do? There’s no label or tooltip.”', zh: '“这个图标是干嘛的？没文字也没提示。”' },
  },
  {
    codingAi: { en: '“The API returned 200, so the draft is already saved.”', zh: '“接口已经返回 200 了，草稿肯定保存好了。”' },
    firstUser: { en: '“Did it save? Nothing changed when I clicked.”', zh: '“刚才保存成功了吗？点了怎么一点反应都没有？”' },
  },
  {
    codingAi: { en: '“The Export button is disabled because no project is selected yet.”', zh: '“导出按钮灰着是因为得先选一个项目。”' },
    firstUser: { en: '“Why can’t I click this button? Is the app frozen?”', zh: '“这按钮怎么点不动？是不是卡死了？”' },
  },
];

export const CLEANROOM_STAGES: CleanroomStage[] = [
  {
    step: '01',
    title: { en: 'Blind First-Person Exploration', zh: '第一人称盲测体验' },
    tag: { en: 'NO SOURCE CODE', zh: '隔离源码' },
    desc: {
      en: 'An isolated subagent opens the running app with only a user goal (no source files, CSS, or internal specs) and records every hesitation or mismatch as a StateFrame.',
      zh: '独立子 Agent 只拿用户任务目标去操作运行中的应用（不读源码、不看实现），把每一次犹豫与预期落差记录为状态帧。',
    },
    guardrail: { en: 'Eliminates “I know how it works” author bias.', zh: '彻底消除“我自己写的代码当然知道怎么用”的作者盲区。' },
  },
  {
    step: '02',
    title: { en: 'Evidence-Backed Diagnosis', zh: '结合证据定位根因' },
    tag: { en: 'SCREENSHOT + ONTOLOGY', zh: '截图 + 交互图谱' },
    desc: {
      en: 'Each recorded friction frame is mapped to an exact control, component, or cross-component scene collision, paired with real browser screenshots and DOM bounds.',
      zh: '把每一帧体验断点精准映射到具体控件、组件或跨组件布局碰撞，附带真实浏览器截图与 DOM 坐标。',
    },
    guardrail: { en: 'Every finding must point to a verifiable frame and target.', zh: '每条问题都必须有截图、有坐标、有归因对象。' },
  },
  {
    step: '03',
    title: { en: 'Root-Cause Refactor', zh: '从根因重构而非打补丁' },
    tag: { en: 'STRUCTURAL FIX', zh: '结构修复' },
    desc: {
      en: 'The coding agent receives a structured repair brief instead of vague complaints, fixing the underlying layout, disclosure, or state contract cleanly.',
      zh: '编码 Agent 拿到结构化诊断单而非模糊吐槽，直接修复底层的布局约束、信息展示或状态契约。',
    },
    guardrail: { en: 'Fixes the entire class of UX friction, not just one pixel.', zh: '消灭一整类体验问题，而不是打局部补丁。' },
  },
  {
    step: '04',
    title: { en: 'Re-Audit & Semantic Diff', zh: '独立复验与跨轮对照' },
    tag: { en: 'PROVEN RESOLVED', zh: '实证清零' },
    desc: {
      en: 'Run a second clean-room pass and compare both traces in UX Atlas to verify that every broken assertion flipped from false to true with zero regressions.',
      zh: '修复后再跑一轮独立走查，在 UX Atlas 中做跨轮语义 Diff，确认所有断言由红转绿且无新回归。',
    },
    guardrail: { en: 'No fix is marked done without a post-fix trace.', zh: '没有修复后的复验轨迹，就不算真正修好。' },
  },
];

export const ATLAS_MODES: AtlasModeSpec[] = [
  {
    id: 'journeys',
    index: '01',
    hash: ATLAS_ROUTES.journeys,
    title: { en: 'StateFrame Replay', zh: '体验轨迹回放' },
    subtitle: { en: 'Replay F-01 → F-03 and inspect the exact metadata friction frame.', zh: '逐帧回放 F-01 → F-03，查看元数据面板断点证据。' },
  },
  {
    id: 'diff',
    index: '02',
    hash: ATLAS_ROUTES.diff,
    title: { en: 'Before / After Diff', zh: '修复前后对照' },
    subtitle: { en: 'Compare onboarding-demo vs onboarding-demo-fixed assertion flips.', zh: '对比修复前后两轮轨迹，确认体验落差清零。' },
  },
  {
    id: 'studio',
    index: '03',
    hash: ATLAS_ROUTES.studio,
    title: { en: 'Hotspot Anatomy', zh: '实景热区解剖' },
    subtitle: { en: 'Inspect normalized component bboxes directly on real captures.', zh: '在真实页面截图上直接定位组件热区与交互要素。' },
  },
  {
    id: 'map',
    index: '04',
    hash: ATLAS_ROUTES.map,
    title: { en: 'Product Flow Map', zh: '产品交互地图' },
    subtitle: { en: 'See every scene, transition, and coverage metric in one map.', zh: '全局俯瞰产品所有场景、跳转路径与覆盖率。' },
  },
];

const graph = 'examples/minimal/.pm/ux-scene-graph.yaml';
const framesBefore = 'examples/minimal/.pm/experiments/onboarding-frames.yaml';
const framesAfter = 'examples/minimal/.pm/experiments/onboarding-fixed-frames.yaml';

const commands = {
  lint: `lint ${graph}`,
  brief: `brief --ontology ${graph} --phase explore --scenes gallery_home --out-dir examples/minimal/.pm/experiments`,
  validate: `validate ${framesBefore} --ontology ${graph}`,
  summarize: `summarize ${framesBefore} --ontology ${graph}`,
  diff: `diff ${framesBefore} ${framesAfter}`,
  merge: `merge --ontology ${graph} --frames ${framesBefore}`,
  atlas: 'atlas --project-dir examples/minimal --port 8790',
};

const envSetup = `# From the ui-ux-walkthrough repository root · POSIX shell · Python 3.10+
git clone ${REPO_URL}.git
cd ui-ux-walkthrough
python3 -m venv .venv
. .venv/bin/activate`;

export const QUICKSTART_TABS: QuickstartTab[] = [
  {
    id: 'prompt',
    kind: 'prompt',
    label: { en: 'Send to your AI', zh: '发给你的 AI 助手' },
    caption: {
      en: 'Paste into Claude Code, OpenCode, or Cursor. Your agent will install the skill, walk through your running app like a first-time user, and open UX Atlas with visual proof.',
      zh: '直接复制粘贴给 Claude Code、OpenCode 或 Cursor。你的 AI 会自动安装 Skill、以首次用户视角走查当前运行的应用，并生成带截图的 UX Atlas 报告。',
    },
    code: {
      en: `Install ui-ux-walkthrough from ${REPO_URL} (Python 3.10+, PyYAML 6) and link it as an Agent Skill.

Then run a Clean-Room UX Walkthrough on my running app:
1. Explore the core user flow like a first-time user without relying on source-code shortcuts.
2. Record every hesitation, mismatch, or blocker as a StateFrame with real browser screenshots.
3. Validate the trace with \`python3 scripts/ux.py validate\`, pinpoint the root-cause components, fix them cleanly, and re-audit.
4. Launch UX Atlas (\`python3 scripts/ux.py atlas --port 8790\`) so I can inspect the before/after diff.`,
      zh: `请从 ${REPO_URL} 安装 ui-ux-walkthrough（需 Python 3.10+ 与 PyYAML 6）并接入为 Agent Skill。

然后对当前运行中的应用执行一次洁净室 UX 走查：
1. 以首次访问者的身份完成核心任务，不要依赖源码里的内部捷径。
2. 把遇到的每一次犹豫、预期落差或阻断记录为状态帧，并附真实浏览器截图。
3. 用 \`python3 scripts/ux.py validate\` 校验轨迹，定位组件根因并彻底修复，随后再做一次复验。
4. 启动 UX Atlas（\`python3 scripts/ux.py atlas --port 8790\`），让我查看修复前后的对照证据。`,
    },
  },
  {
    id: 'skill',
    kind: 'shell',
    label: { en: 'Install Agent Skill', zh: '接入 Agent Skill' },
    caption: {
      en: 'Link into OpenCode and Claude Code safely (preserves existing paths on conflict) and print a clean-room exploration brief to stdout (--out-dir sets where traces will be saved).',
      zh: '安全链接至 OpenCode 与 Claude Code（遇路径冲突会保留原文件并提示），并向 stdout 输出洁净室探索任务书（--out-dir 指定后续轨迹保存目录）。',
    },
    code: {
      en: `${envSetup}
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
      zh: `${envSetup}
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
  },
  {
    id: 'example',
    kind: 'shell',
    label: { en: 'Run Minimal Example', zh: '本地运行最小样例' },
    caption: {
      en: 'Validate the bundled Field Notes traces, compute the before/after semantic diff, and launch local UX Atlas on port 8790.',
      zh: '本地校验内置 Field Notes 轨迹、计算修复前后语义 Diff，并在 8790 端口启动 UX Atlas。',
    },
    code: {
      en: `${envSetup}
python3 -m pip install 'PyYAML>=6,<7'

python3 scripts/ux.py ${commands.lint}
python3 scripts/ux.py ${commands.validate}
python3 scripts/ux.py ${commands.diff}
# Open http://127.0.0.1:8790/ · Ctrl+C to stop
python3 scripts/ux.py ${commands.atlas}`,
      zh: `${envSetup}
python3 -m pip install 'PyYAML>=6,<7'

python3 scripts/ux.py ${commands.lint}
python3 scripts/ux.py ${commands.validate}
python3 scripts/ux.py ${commands.diff}
# 浏览器打开 http://127.0.0.1:8790/ · Ctrl+C 停止
python3 scripts/ux.py ${commands.atlas}`,
    },
  },
  {
    id: 'cli',
    kind: 'shell',
    label: { en: 'Install CLI', zh: '安装 Python CLI' },
    caption: {
      en: 'Install editable package from the repository root to expose the ux-walkthrough command.',
      zh: '在仓库根目录以可编辑模式安装，获得全局 ux-walkthrough 命令。',
    },
    code: {
      en: `${envSetup}
python3 -m pip install -e .

ux-walkthrough --help
ux-walkthrough ${commands.validate}`,
      zh: `${envSetup}
python3 -m pip install -e .

ux-walkthrough --help
ux-walkthrough ${commands.validate}`,
    },
  },
];

export const CLI_COMMANDS: CliCommand[] = [
  { cmd: `python3 scripts/ux.py ${commands.lint}`, tag: 'ONTOLOGY', desc: { en: 'Audit scene overload, bbox coverage, and broken transitions.', zh: '检查页面过载、热区覆盖率与断开的跳转。' } },
  { cmd: `python3 scripts/ux.py ${commands.brief}`, tag: 'CLEAN-ROOM', desc: { en: 'Print a clean-room exploration brief to stdout (--out-dir sets the target trace directory).', zh: '向 stdout 输出洁净室探索任务书（--out-dir 指定轨迹输出目录）。' } },
  { cmd: `python3 scripts/ux.py ${commands.validate}`, tag: 'VALIDATE', desc: { en: 'Verify StateFrame schema, drift, and friction attribution.', zh: '校验状态帧格式、漂移与根因归因。' } },
  { cmd: `python3 scripts/ux.py ${commands.summarize}`, tag: 'REPORT', desc: { en: 'Generate a compact friction summary with repair priorities.', zh: '输出按优先级排序的体验问题摘要。' } },
  { cmd: `python3 scripts/ux.py ${commands.diff}`, tag: 'DIFF', desc: { en: 'Compare two walkthrough rounds to prove fixes resolved.', zh: '对比修复前后两轮轨迹，验证断言由红转绿。' } },
  { cmd: `python3 scripts/ux.py ${commands.merge}`, tag: 'MERGE', desc: { en: 'Merge discovered affordances back into the scene graph.', zh: '将走查新发现的交互要素回填到交互图谱。' } },
  { cmd: `python3 scripts/ux.py ${commands.atlas}`, tag: 'ATLAS', desc: { en: 'Serve the local interactive UX Atlas viewer.', zh: '启动本地交互式 UX Atlas 视图服务。' } },
];
