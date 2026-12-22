/**
 * Lightweight English localization layer for UX Atlas when `?lang=en` is active.
 */

const EXACT = new Map([
  ['1 产品地图', '1 Product Map'],
  ['产品地图', 'Product Map'],
  ['2 实景与导览', '2 Live Anatomy'],
  ['实景与导览', 'Live Anatomy'],
  ['3 体验轨迹', '3 Journeys'],
  ['体验轨迹', 'Journeys'],
  ['4 对照与体检', '4 Diff & Audit'],
  ['对照与体检', 'Diff & Audit'],
  ['体验导览', 'Guide'],
  ['架构审查', 'Audit'],
  ['快捷键与界面说明', 'Shortcuts & Legend'],
  ['核心任务路线', 'Core User Flows'],
  ['收起面板', 'Hide panel'],
  ['展开路线 ☰', 'Flows ☰'],
  ['视图归位', 'Reset'],
  ['摩擦热力', 'Friction'],
  ['进入实景解剖 ↗', 'Inspect Scene ↗'],
  ['实景 ↗', 'Inspect ↗'],
  ['在这里可以做什么', 'What users can do here'],
  ['页面流转关系', 'Navigation'],
  ['主界面', 'Primary'],
  ['详情与弹窗', 'Detail & Modal'],
  ['深层面板', 'Inline Disclosure'],
  ['可前往去路', 'Outgoing'],
  ['来源入口', 'Incoming'],
  ['不可逆断链', 'Irreversible'],
  ['双击任意卡片直达实景 · / 搜索场景或按钮', 'Double-click any card to inspect · / to search'],
  ['全部场景', 'All Scenes'],
  ['隐藏热区', 'Hide hotspots'],
  ['显示热区', 'Show hotspots'],
  ['放大全屏 ↗', 'Full screen ↗'],
  ['← 上一帧', '← Prev'],
  ['下一帧 →', 'Next →'],
  ['仅看本帧变化', 'Delta only'],
  ['完整继承还原', 'Resolved state'],
  ['在地图标出', 'Show on map'],
  ['全屏看图 ↗', 'Full screen ↗'],
  ['仅看问题帧', 'Issues only'],
  ['只看问题帧', 'Issues only'],
  ['语义对照 (Diff)', 'Semantic Diff'],
  ['架构体检', 'Ontology Audit'],
  ['交互全表', 'All Affordances'],
  ['立即对比', 'Compare'],
  ['对比中…', 'Comparing…'],
  ['所有变更', 'All changes'],
  ['体验改善', 'Improved'],
  ['体验退化', 'Regressed'],
  ['用户心智与视觉焦点', 'User Expectation & Visual Focus'],
  ['状态变化与差异', 'Visual & State Delta'],
  ['本体漂移与断言', 'Ontology Drift & Assertions'],
  ['问题归因与修复建议', 'Friction Attribution & Fix'],
  ['复制修复上下文', 'Copy fix context'],
  ['定位热区 ↗', 'Locate hotspot ↗'],
  ['定位热区', 'Locate hotspot'],
  ['取消筛选', 'Clear filter'],
  ['暂无体验轨迹记录', 'No walkthrough traces found'],
  ['没有匹配的帧', 'No matching frames'],
  ['本轨迹无阻滞或犹豫帧。', 'No friction frames in this trace.'],
  ['重新加载', 'Reload'],
  ['重试', 'Retry'],
  ['原图', '1:1'],
  ['上一张', 'Prev'],
  ['下一张 →', 'Next →'],
  ['全站体验问题清单', 'All UX Friction Issues'],
  ['按严重度与组件归因聚合历次走查阻滞', 'Aggregated by severity and component attribution'],
  ['演练 ↗', 'Walk ↗'],
  ['交互区块', 'Components'],
  ['架构体检与跨版本语义对照', 'Architecture Audit & Cross-Version Semantic Diff'],
  ['将孤立的走查帧链变成并排实景视觉对比，定位未复测盲区与架构坏味道', 'Compare walkthrough traces side by side to verify fixes and spot untested scopes'],
  ['跨版本语义 Diff', 'Semantic Diff'],
  ['旧版基线', 'Baseline'],
  ['新版复测', 'Post-Fix'],
  ['重新比对', 'Re-compare'],
  ['共同比对作用域', 'Compared Scopes'],
  ['体验改善项', 'Improved'],
  ['体验退化项', 'Regressed'],
  ['未复测旧作用域', 'Not Retested'],
  ['新版首测作用域', 'First Observed'],
  ['已消项', 'Resolved'],
  ['复制上下文', 'Copy context'],
  ['看改版前帧 ↗', 'Before frame ↗'],
  ['看改版后帧 ↗', 'After frame ↗'],
]);

const REPLACEMENTS = [
  [/^走查轨迹 \((\d+)\)$/, 'Walkthrough Traces ($1)'],
  [/^逐帧回放 \((\d+)\)$/, 'Frame Replay ($1)'],
  [/^问题清单 \((\d+)\)$/, 'Issues ($1)'],
  [/^任务路线与搜索 \((\d+)\)$/, 'Flows & Search ($1)'],
  [/^交互区块 \((\d+)\)$/, 'Components ($1)'],
  [/^(\d+) 个场景$/, '$1 scenes'],
  [/^(\d+) 条 ↗$/, '$1 issue(s) ↗'],
  [/^路线 (\d+) · (\d+) 步$/, 'Flow $1 · $2 steps'],
  [/^历史阻滞\s*(\d+)\s*帧[▾▼]?$/, '$1 friction frame(s)'],
  [/^阻滞\s*(\d+)$/, 'Friction $1'],
  [/^(\d+)\s*来路\s*·\s*(\d+)\s*去路$/, '$1 in · $2 out'],
  [/^↑\s*上层[:：]\s*(.+)$/, '↑ Parent: $1'],
  [/^进入方式[:：]\s*(.+)$/, 'Entry: $1'],
  [/^来自 (.+)$/, 'From $1'],
  [/^前往 (.+)$/, 'To $1'],
  [/^触发路径：(.+)$/, 'Trigger: $1'],
  [/^(\d+) 帧 · (\d+) 阻滞$/, '$1 frames · $2 issue(s)'],
  [/^仅看问题帧 \((\d+)\)$/, 'Issues only ($1)'],
  [/^只看问题帧 \((\d+)\)$/, 'Issues only ($1)'],
  [/^(.+) 生态$/, '$1 Cluster'],
  [/^对比范围：(\d+) 个场景视口$/, 'Compared scopes: $1'],
  [/^体验改善 (\d+)$/, 'Improved: $1'],
  [/^体验退化 (\d+)$/, 'Regressed: $1'],
  [/^总变更 (\d+)$/, 'Total changes: $1'],
  [/^已修复断言$/, 'Assertions fixed'],
  [/^修复前$/, 'Before'],
  [/^修复后$/, 'After'],
  [/^对比基线$/, 'Baseline'],
  [/^目标版本$/, 'Target'],
  [/^加载 (.+)…$/, 'Loading $1…'],
  [/^(.+) 截图加载失败$/, 'Failed to load $1'],
  [/^本体覆盖与结构体检 \((\d+)\)$/, 'Coverage & Audit ($1)'],
  [/^全部变更 \((\d+)\)$/, 'All ($1)'],
  [/^仅看退化 \((\d+)\)$/, 'Regressed ($1)'],
  [/^仅看改善 \((\d+)\)$/, 'Improved ($1)'],
  [/^其他 \((\d+)\)$/, 'Other ($1)'],
  [/^(\d+%)\s*·\s*(\d+)\s*告警$/, '$1 · $2 warnings'],
  [/^组件级[:：]\s*(.+)$/, 'Component: $1'],
  [/^控件级[:：]\s*(.+)$/, 'Control: $1'],
  [/^页面整体[:：]\s*(.+)$/, 'Scene: $1'],
  [/^体验摩擦[:：]\s*(.+)$/, 'Friction: $1'],
  [/^已修复违背[:：]\s*(.+)$/, 'Fixed invariant: $1'],
  [/^已补齐入口[:：]\s*(.+)$/, 'Added affordance: $1'],
  [/^摩擦由「(.+)」变为「(.+)」；(\d+) 项断言转为满足；修复 (\d+) 项不变量违背$/, 'Friction $1 → $2; $3 assertions passed; $4 invariants fixed'],
];

function translateString(raw) {
  if (!raw || !/[\u4e00-\u9fff]/.test(raw)) return raw;
  const trimmed = raw.trim();
  if (EXACT.has(trimmed)) return raw.replace(trimmed, EXACT.get(trimmed));
  for (const [re, rep] of REPLACEMENTS) {
    if (re.test(trimmed)) return raw.replace(trimmed, trimmed.replace(re, rep));
  }
  return raw;
}

const ZH_DEMO_EXACT = new Map([
  ['Onboarding & Metadata Copy Walkthrough', '入场与元信息复制走查（修复前）'],
  ['Onboarding & Metadata Copy Walkthrough (Post-Fix)', '入场与元信息复制走查（修复后）'],
  ['Gallery Home', '作品画廊首页'],
  ['Item Detail', '作品详情页'],
  ['Metadata Panel', '元信息展开面板'],
  ['Top Filter Bar', '顶部筛选栏'],
  ['Item Grid', '作品卡片网格'],
  ['Detail Header Actions', '详情页顶栏操作'],
  ['Metadata Disclosure Trigger', '元信息展开按钮'],
  ['Metadata Body', '元信息内容区 (meta_body)'],
  ['Quick Inspect & Copy Config', '快速查看参数并复制命令'],
  ['Open an item from the gallery, inspect its parameters, and copy the CLI command.', '从画廊打开作品，查看参数并一键复制 CLI 导出命令。'],
  ['Scan available items and pick one to inspect.', '快速浏览作品列表并点开一个作品详情。'],
  ['Grid loads cleanly with clear card titles and search shortcut.', '画廊网格清晰加载，标题易读且支持 / 快捷搜索。'],
  ['Open first item card.', '点击第一张作品卡片。'],
  ['Inspect item details and locate reproducible CLI command.', '查看作品详情并找到可复现的 CLI 导出命令。'],
  ['Detail page loads with clear metadata disclosure trigger.', '详情页正常加载，元信息展开入口清晰可见。'],
  ['Expand metadata panel.', '展开元信息面板。'],
  ['Readable key-value summary with a single click to copy the CLI command.', '预期看到清晰易读的键值参数摘要，以及一键复制 CLI 按钮。'],
  ['Manually select text inside nested scroll area to copy CLI.', '被迫在固定高度的内层滚动框中手动拖选复制命令。'],
  ['Raw JSON dumped inside fixed-height scrollable box without a one-click copy button.', '原始 JSON 直接倾倒在固定高度滚动框内，缺少一键复制按钮。'],
  ['Structured key-value rows rendered clearly with a pinned Copy CLI button.', '结构化键值参数清晰呈现，底部固定一键「Copy CLI」复制按钮。'],
  ['Click Copy CLI and verify clipboard feedback.', '点击一键复制 CLI 并确认复制成功反馈。'],
  ['Open item detail', '打开作品详情'],
  ['Expand metadata', '展开元信息'],
  ['Back to gallery', '返回画廊'],
  ['Search items', '搜索作品'],
  ['Copy CLI', '一键复制 CLI'],
]);

export function localizeDemoZh(root) {
  if (!root || typeof document === 'undefined') return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const raw = node.nodeValue;
    if (!raw || !/[A-Za-z]/.test(raw)) continue;
    const trimmed = raw.trim();
    if (ZH_DEMO_EXACT.has(trimmed)) {
      node.nodeValue = raw.replace(trimmed, ZH_DEMO_EXACT.get(trimmed));
    }
  }
}

export function localizeViewer(root) {
  if (!root || typeof document === 'undefined') return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const next = translateString(node.nodeValue);
    if (next !== node.nodeValue) node.nodeValue = next;
  }
  for (const el of root.querySelectorAll('[placeholder], [title], [aria-label]')) {
    for (const attr of ['placeholder', 'title', 'aria-label']) {
      const val = el.getAttribute(attr);
      if (!val || !/[\u4e00-\u9fff]/.test(val)) continue;
      if (attr === 'placeholder' && val.includes('搜场景')) {
        el.setAttribute(attr, 'Search scenes, buttons, or shortcuts…');
      } else {
        const next = translateString(val);
        if (next !== val) el.setAttribute(attr, next);
      }
    }
  }
}
