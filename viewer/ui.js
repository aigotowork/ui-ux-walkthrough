/**
 * Declarative DOM & SVG primitives + domain display dictionaries.
 * Zero innerHTML string assembly; every component builds real DOM nodes.
 */

const _params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
export const IS_EN = _params?.get('lang') === 'en';
export const IS_EMBED = _params?.get('embed') === '1';

export const KIND_LABEL = IS_EN ? {
  primary_scene: 'Primary',
  modal_scene: 'Modal',
  inline_disclosure: 'Inline',
  edge_state: 'Edge State',
} : {
  primary_scene: '主工作区',
  modal_scene: '独立弹窗',
  inline_disclosure: '同层展开',
  edge_state: '边界态',
};

export const STATUS_LABEL = IS_EN ? {
  audited: 'Audited',
  unvisited: 'Unvisited',
  stale: 'Stale',
} : {
  audited: '已走查',
  unvisited: '未走查',
  stale: '待复查',
};

export const WARN_LABEL = IS_EN ? {
  CLUTTER: 'High Density',
  OVERLOAD: 'Scene Overload',
  IRREVERSIBLE: 'Irreversible',
  NESTING: 'Deep Nesting',
  NAMING: 'Naming',
  UNKNOWN_PATTERN: 'Unknown Pattern',
} : {
  CLUTTER: '操作密度过高',
  OVERLOAD: '页面诉求过载',
  IRREVERSIBLE: '不可逆流转',
  NESTING: '弹窗嵌套过深',
  NAMING: '命名规范提醒',
  UNKNOWN_PATTERN: '未收录模式',
};

export const FRICTION_LABEL = IS_EN ? {
  smooth: 'Smooth',
  hesitation: 'Hesitation',
  mismatch: 'Mismatch',
  frustrated: 'Frustrated',
} : {
  smooth: '顺畅',
  hesitation: '犹豫',
  mismatch: '预期落差',
  frustrated: '挫败阻断',
};

export const DIFF_STATUS_LABEL = IS_EN ? {
  improved: 'Improved',
  regressed: 'Regressed',
  mixed: 'Mixed',
  changed: 'Changed',
} : {
  improved: '体验改善',
  regressed: '体验退化',
  mixed: '喜忧参半',
  changed: '状态变更',
};

export const FRAME_TYPE_LABEL = IS_EN ? {
  keyframe: 'Keyframe',
  delta: 'Delta',
  waypoint: 'Waypoint',
} : {
  keyframe: '关键帧',
  delta: '局部变化',
  waypoint: '过渡帧',
};

let _activeProjectId = '';
export function setActiveProject(id) {
  _activeProjectId = id ? String(id) : '';
}
export function getActiveProject() {
  return _activeProjectId;
}

export const cleanText = (v) => String(v ?? '').replace(/`|\*\*|\(等价类\)/g, '');
const _imgBase = _params?.get('imgBase') || '';
export const imgUrl = (p) => {
  if (!p) return '';
  const raw = String(p);
  if (_imgBase) {
    return `${_imgBase.replace(/\/$/, '')}/${raw.replace(/^\/+/, '')}`;
  }
  const projectParam = _activeProjectId ? `project=${encodeURIComponent(_activeProjectId)}` : '';
  if (!raw.startsWith('/') && !/^[a-zA-Z]+:/.test(raw)) {
    const encodedPath = raw.split('/').map(encodeURIComponent).join('/');
    return projectParam ? `/files/${encodedPath}?${projectParam}` : `/files/${encodedPath}`;
  }
  return `/api/image?path=${encodeURIComponent(raw)}${projectParam ? `&${projectParam}` : ''}`;
};
export const isMobile = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches;

export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback below
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

function appendChild(parent, child) {
  if (child === null || child === undefined || child === false || child === true) return;
  if (Array.isArray(child)) {
    for (const item of child) appendChild(parent, item);
    return;
  }
  if (child instanceof Node) {
    parent.appendChild(child);
  } else {
    parent.appendChild(document.createTextNode(String(child)));
  }
}

function applyProps(el, props, isSvg) {
  if (!props) return;
  for (const [key, val] of Object.entries(props)) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'className' || key === 'class') {
      if (isSvg) el.setAttribute('class', val);
      else el.className = val;
    } else if (key === 'style' && typeof val === 'object') {
      Object.assign(el.style, val);
    } else if (key === 'dataset' && typeof val === 'object') {
      for (const [dk, dv] of Object.entries(val)) {
        if (dv !== undefined && dv !== null) el.dataset[dk] = String(dv);
      }
    } else if (key.startsWith('on') && typeof val === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (key === 'ref' && typeof val === 'function') {
      val(el);
    } else if (!isSvg && (key === 'value' || key === 'checked' || key === 'disabled' || key === 'selected')) {
      el[key] = val;
    } else if (val === true) {
      el.setAttribute(key, '');
    } else {
      el.setAttribute(key, String(val));
    }
  }
}

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  applyProps(el, props, false);
  for (const child of children) appendChild(el, child);
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export function svg(tag, props, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  applyProps(el, props, true);
  for (const child of children) appendChild(el, child);
  return el;
}

export function frag(...children) {
  const f = document.createDocumentFragment();
  for (const child of children) appendChild(f, child);
  return f;
}

export function mount(container, ...children) {
  if (!container) return;
  const f = document.createDocumentFragment();
  for (const child of children) appendChild(f, child);
  container.replaceChildren(f);
}

/* ===== Shared UI Primitives ===== */

export function Badge(text, tone = '', extraProps = {}) {
  const tag = extraProps.onClick ? 'button' : 'span';
  return h(tag, { ...extraProps, className: cx('badge', tone, extraProps.className) }, text);
}

export function PillBtn({ label, active, primary, disabled, title, action, onClick, style, className, children }) {
  return h(
    'button',
    {
      className: cx('pill-btn', active && 'active', primary && 'primary', className),
      disabled,
      title,
      style,
      dataset: action ? { action } : undefined,
      onClick,
    },
    children ?? label
  );
}

export function KpiCard(label, value, color) {
  return h(
    'div',
    { className: 'kpi-card' },
    h('span', { className: 'kpi-label' }, label),
    h('span', { className: 'kpi-val', style: color ? { color } : undefined }, String(value))
  );
}

export function EmptyStage(title, desc, actionNode = null) {
  return h(
    'div',
    { className: 'empty-stage' },
    h('h4', null, title),
    desc && h('p', null, desc),
    actionNode
  );
}

export function DetailsBox(summaryLeft, summaryRight, bodyNodes, bodyStyle = null) {
  return h(
    'details',
    { className: 'clean-details' },
    h('summary', null, h('span', null, summaryLeft), h('span', null, summaryRight)),
    h('div', { className: 'details-body', style: bodyStyle }, bodyNodes)
  );
}
