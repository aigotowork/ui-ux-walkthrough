import {
  ATLAS_MODES,
  ATTRIBUTION_CASES,
  CLEANROOM_STAGES,
  CLI_COMMANDS,
  COPY,
  QUICKSTART_TABS,
  routes,
} from '../content/i18n.ts';
import type { AtlasModeId, AttributionScope, Locale, QuickstartTabId } from '../content/types.ts';

export interface AppState {
  locale: Locale;
  lensSplit: number;
  cleanroomStep: number;
  attributionScope: AttributionScope | null;
  preview: AttributionScope | null;
  atlasMode: AtlasModeId;
  quickstartTab: QuickstartTabId;
  mobileMenuOpen: boolean;
}

export function initialState(locale: Locale): AppState {
  return { locale, lensSplit: 50, cleanroomStep: 0, attributionScope: null, preview: null,
    atlasMode: 'map', quickstartTab: 'example', mobileMenuOpen: false };
}

function copyButton(locale: Locale, text: string, command = false): string {
  return `<button ${command ? 'data-ux-id="start.commands.copy"' : ''} type="button" class="copy-btn" data-action="copy-text" data-copy="${escapeHtml(text)}" data-state="idle">${COPY[locale].copy_btn}</button>`;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function highlightYaml(yaml: string): string {
  return yaml
    .split('\n')
    .map((line) => {
      const m = line.match(/^(\s*)([a-zA-Z0-9_.-]+)(:)(.*)$/);
      if (!m) return escapeHtml(line);
      const [, indent, key, colon, rest] = m;
      let valHtml = escapeHtml(rest);
      if (rest.trim() === 'false') {
        valHtml = ` <span class="tok-bool-false">false</span>`;
      } else if (rest.trim() === 'true') {
        valHtml = ` <span class="tok-bool-true">true</span>`;
      } else if (rest) {
        valHtml = `<span class="tok-val">${valHtml}</span>`;
      }
      return `${indent}<span class="tok-key">${escapeHtml(key)}</span>${colon}${valHtml}`;
    })
    .join('\n');
}

function renderAtlasCanvas(mode: AtlasModeId, locale: Locale): string {
  const isZh = locale === 'zh';
  if (mode === 'map') {
    return `
      <div class="atlas-nodes">
        <div class="atlas-node">
          <div class="atlas-node-tag">DEPTH 0 · ROOT</div>
          <div class="atlas-node-title">${isZh ? '首页画廊与筛选' : 'Home Gallery'}</div>
          <div class="atlas-node-meta">12 ux_id · smooth</div>
        </div>
        <div class="atlas-node focus">
          <div class="atlas-node-tag">DEPTH 1 · ACTIVE TRACE</div>
          <div class="atlas-node-title">${isZh ? '无限画布工作台' : 'Canvas Workspace'}</div>
          <div class="atlas-node-meta">12${isZh ? '帧' : 'f'} · #14..46</div>
        </div>
        <div class="atlas-node">
          <div class="atlas-node-tag">DEPTH 2 · INSPECTOR</div>
          <div class="atlas-node-title">${isZh ? '资产详情与元信息' : 'Asset Inspector'}</div>
          <div class="atlas-node-meta">1 ${isZh ? '阻滞帧' : 'friction'}</div>
        </div>
      </div>
      <div style="margin-top:16px;padding:12px 14px;border:1px dashed var(--line-strong);border-radius:10px;font-family:var(--font-mono);font-size:11.5px;color:var(--ink-2);display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <span>${isZh ? '轨迹叠加：studio-canvas-frames.yaml' : 'Trace overlay: studio-canvas-frames.yaml'}</span>
        <span style="color:var(--cobalt)">${isZh ? '自动居中 · 零溢出胶囊' : 'Auto-centered · compact pills'}</span>
      </div>
    `;
  }
  if (mode === 'studio') {
    return `
      <div style="border:1px solid var(--line-strong);border-radius:12px;background:#FFF;padding:16px;">
        <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:11px;color:var(--ink-3);margin-bottom:12px;">
          <span>${isZh ? '示例' : 'Demo'} · 390×844</span>
          <span style="color:var(--coral)">2 ${isZh ? '热区挂载历史阻滞' : 'hotspots flagged'}</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div style="padding:12px;border-radius:10px;border:1.5px dashed var(--amber);background:var(--amber-soft);">
            <div style="font-family:var(--font-mono);font-size:11px;font-weight:700;color:var(--amber);">node_actions</div>
            <div style="font-size:12px;color:var(--ink-2);margin-top:4px;">${isZh ? '快捷操作栏 · 1 处跨组件阻滞' : 'Quick bar · 1 cross-component friction'}</div>
          </div>
          <div style="padding:12px;border-radius:10px;border:1.5px dashed var(--coral);background:var(--coral-soft);">
            <div style="font-family:var(--font-mono);font-size:11px;font-weight:700;color:var(--coral);">zoom_hud</div>
            <div style="font-size:12px;color:var(--ink-2);margin-top:4px;">${isZh ? '缩放控制栏 · 8px 空间重叠' : 'Zoom HUD · 8px spatial overlap'}</div>
          </div>
        </div>
      </div>
    `;
  }
  if (mode === 'issues') {
    return `
      <div style="border:1px solid var(--line);border-radius:12px;background:#FFF;overflow:hidden;">
        <div class="atlas-issue-row">
          <span><strong>390-multi</strong> · ${isZh ? '快捷栏与缩放栏重叠 8px' : 'Quick bar collides with Zoom HUD'}</span>
          <span class="diff-chip regressed">scene · frustrated</span>
        </div>
        <div class="atlas-issue-row">
          <span><strong>F-04</strong> · ${isZh ? '元信息面板内层滚动截胡' : 'Nested scrollbar clips metadata'}</span>
          <span class="diff-chip warn">component · mismatch</span>
        </div>
        <div class="atlas-issue-row">
          <span><strong>F-02</strong> · ${isZh ? 'CLI 代码块缺少复制入口' : 'CLI block missing copy control'}</span>
          <span class="diff-chip warn">control · hesitation</span>
        </div>
      </div>
    `;
  }
  return `
    <div style="border:1px solid var(--line);border-radius:12px;background:#FFF;overflow:hidden;">
      <div class="atlas-issue-row">
        <span><code>canvas_workspace::390x844::hud</code></span>
        <span class="diff-chip fixed">${isZh ? '已消项 · smooth' : 'Resolved · smooth'}</span>
      </div>
      <div class="atlas-issue-row">
        <span><code>run_detail::1440x900::meta</code></span>
        <span class="diff-chip fixed">${isZh ? '3 项断言转为 true' : '3 assertions -> true'}</span>
      </div>
      <div class="atlas-issue-row">
        <span><code>settings::390x844::export</code></span>
        <span class="diff-chip warn">${isZh ? '高危未复测' : 'High-risk untested'}</span>
      </div>
    </div>
  `;
}

export function renderInspector(state: AppState): string {
  const locale = state.locale;
  const t = COPY[locale];
  const item = ATTRIBUTION_CASES.find(c => c.scope === (state.preview ?? state.attributionScope));
  if (!item) return `<p class="specimen-summary">${locale === 'zh' ? '聚焦图钉预览证据，点选后锁定归因。' : 'Focus a pin to preview the evidence. Select it to keep it open.'}</p>`;
  return `
    <div class="specimen-title-row">
      <h3 class="specimen-title">${item.title[locale]}</h3>
      <span class="friction-tag ${item.friction}">${item.friction}</span>
    </div>
    <p class="specimen-summary">${item.summary[locale]}</p>
    <div class="yaml-sheet">
      <div class="yaml-sheet-head">
        <span>${t.pin_yaml_head}</span>
        ${copyButton(locale, item.yaml)}
      </div>
      <div class="copy-status" role="status"></div>
      <pre class="yaml-code"><code>${highlightYaml(item.excerpt)}</code></pre>
    </div>
    <div class="assertion-strip" role="group" aria-label="${t.pin_assertions}">
      ${item.assertions.map(a => `
        <div class="assertion-line">
          <code>${escapeHtml(a.key)}</code>
          <span class="diff-chip ${a.passed ? 'fixed' : 'regressed'}">${a.passed} · ${a.note[locale]}</span>
        </div>`).join('')}
    </div>
    <div class="fix-note"><strong>${t.pin_fix_label}:</strong> ${item.fixHint[locale]}</div>`;
}

export function renderAtlas(state: AppState): string {
  const mode = ATLAS_MODES.find(m => m.id === state.atlasMode)!;
  const zh = state.locale === 'zh';
  return `<div class="pin-chrome">
      <span class="pin-dots"><i></i><i></i><i></i></span>
      <span class="atlas-address">http://127.0.0.1:8790/<wbr>${routes[mode.id].split('&').map(part => escapeHtml(part)).join('<wbr>&amp;')}</span>
    </div>
    <div class="atlas-stage">
      <div class="atlas-canvas">${renderAtlasCanvas(mode.id, state.locale)}</div>
      <div class="atlas-aside">
        <div>
          <h3>${mode.title[state.locale]}</h3>
          <p>${mode.subtitle[state.locale]}</p>
          <ul class="atlas-bullets">${mode.highlights[state.locale].map(h => `<li>${h}</li>`).join('')}</ul>
        </div>
        <a data-ux-id="inspect.specimen.start" class="btn btn-ghost btn-sm" href="?qs=example#quickstart">${zh ? '本地启动 Atlas' : 'Start Atlas locally'} →</a>
      </div>
    </div>`;
}

export function renderApp(state: AppState): string {
  const t = COPY[state.locale];
  const isZh = state.locale === 'zh';

  const collision = ATTRIBUTION_CASES.find(item => item.scope === 'scene')!;
  return `
    <a href="#top" class="skip-link">${isZh ? '跳至正文' : 'Skip to content'}</a>
    <header class="site-header">
      <div class="container header-inner">
        <a href="#top" class="brand">
          <img src="/assets/logo-mark.svg" alt="" width="28" height="28" />
          <span>ui-ux-walkthrough</span>
          <span class="brand-ver">v4.2</span>
        </a>
        <nav class="nav-links" aria-label="${isZh ? '主导航' : 'Primary'}">
          <a href="#lens">${t.nav_lens}</a>
          <a href="#pinboard">${t.nav_pinboard}</a>
          <a href="#cleanroom">${t.nav_cleanroom}</a>
          <a href="#atlas">${t.nav_atlas}</a>
          <a href="#quickstart">${t.nav_start}</a>
          <a href="#license">${t.nav_license}</a>
        </nav>
        <div class="header-actions">
          <div class="lang-switch" role="group" aria-label="${isZh ? '语言' : 'Language'}">
            <a href="/" lang="en" hreflang="en" aria-current="${!isZh}" class="lang-btn ${!isZh ? 'active' : ''}" data-action="set-lang" data-lang="en">EN</a>
            <a href="/zh/" lang="zh" hreflang="zh" aria-current="${isZh}" class="lang-btn ${isZh ? 'active' : ''}" data-action="set-lang" data-lang="zh">中文</a>
          </div>
          <a class="btn btn-ghost btn-sm magnetic" href="https://github.com/aigotowork/ui-ux-walkthrough" target="_blank" rel="noreferrer"><span>${t.github} ↗</span></a>
          <button type="button" class="mobile-menu-btn" data-action="toggle-menu" aria-controls="mobile-nav" aria-expanded="${state.mobileMenuOpen}" aria-label="${isZh ? '菜单' : 'Menu'}">${state.mobileMenuOpen ? '✕' : '☰'}</button>
        </div>
      </div>
      <nav id="mobile-nav" class="mobile-drawer ${state.mobileMenuOpen ? 'open' : ''}" aria-label="${isZh ? '移动导航' : 'Mobile'}">
        <a href="#lens" data-action="close-menu">${t.nav_lens}</a>
        <a href="#pinboard" data-action="close-menu">${t.nav_pinboard}</a>
        <a href="#cleanroom" data-action="close-menu">${t.nav_cleanroom}</a>
        <a href="#atlas" data-action="close-menu">${t.nav_atlas}</a>
        <a href="#quickstart" data-action="close-menu">${t.nav_start}</a>
        <a href="#license" data-action="close-menu">${t.nav_license}</a>
        <a href="https://github.com/aigotowork/ui-ux-walkthrough" data-action="close-menu" target="_blank" rel="noreferrer">GitHub ↗</a>
      </nav>
    </header>

    <main id="top" tabindex="-1">
      <section class="hero">
        <div class="container">
          <div class="hero-grid">
            <div>
              <div class="hero-kicker">
                <span class="status-dot"></span>
                <span>${t.kicker}</span>
              </div>
              <h1 class="hero-title ${isZh ? 'is-zh' : ''}">
                <span class="line">${t.hero_l1}</span>
                <span class="line serif-accent">${t.hero_l2}</span>
                <span class="line">${t.hero_l3}</span>
              </h1>
              <p class="hero-sub">${t.hero_sub}</p>
              <div class="hero-cta-row">
                <a href="#quickstart" data-ux-id="home.intro.start" class="btn btn-primary magnetic"><span>${t.cta_start} →</span></a>
                <a href="#lens" data-ux-id="home.intro.inspect" class="btn btn-ghost magnetic"><span>${isZh ? '体验分镜' : 'Try the lens'} ↓</span></a>
              </div>
            </div>

            <div class="hero-stage" data-tilt-stage>
              <div class="hero-sculpture" data-tilt-target>
                <img src="/assets/hero-light-atelier.webp" alt="" width="1600" height="900" />
              </div>
              <div class="hero-caption-bar">
                <span>${t.hero_caption}</span>
                <span class="signal-legend">
                  <span class="signal-item"><i style="background:var(--cobalt)"></i>${t.sig_entry}</span>
                  <span class="signal-item"><i style="background:var(--amber)"></i>${t.sig_friction}</span>
                  <span class="signal-item"><i style="background:var(--emerald)"></i>${t.sig_fixed}</span>
                </span>
              </div>
            </div>
          </div>

          <div class="spec-ledger reveal">
            <div class="ledger-cell">
              <div class="ledger-key">${t.l1_k}</div>
              <div class="ledger-val">${t.l1_v}</div>
              <div class="ledger-note">${t.l1_n}</div>
            </div>
            <div class="ledger-cell">
              <div class="ledger-key">${t.l2_k}</div>
              <div class="ledger-val">${t.l2_v}</div>
              <div class="ledger-note">${t.l2_n}</div>
            </div>
            <div class="ledger-cell">
              <div class="ledger-key">${t.l3_k}</div>
              <div class="ledger-val">${t.l3_v}</div>
              <div class="ledger-note">${t.l3_n}</div>
            </div>
            <div class="ledger-cell">
              <div class="ledger-key">${t.l4_k}</div>
              <div class="ledger-val">${t.l4_v}</div>
              <div class="ledger-note">${t.l4_n}</div>
            </div>
          </div>
        </div>
      </section>

      <section id="lens" class="section" tabindex="-1">
        <div class="container">
          <div class="section-head reveal">
            <div>
              <div class="section-eyebrow">${t.lens_eyebrow}</div>
              <h2 class="section-title">${t.lens_title}</h2>
            </div>
            <p class="section-desc">${t.lens_desc}</p>
          </div>

          <div class="lens-shell reveal ${state.lensSplit < 50 ? 'legacy-only' : ''}">
            <div class="lens-toolbar">
              <span>${t.lens_hint}</span>
              <div class="lens-presets">
                ${[0, 50, 100].map((value, i) => `
                  <button type="button" class="lens-preset ${state.lensSplit === value ? 'active' : ''}" aria-pressed="${state.lensSplit === value}" data-action="set-lens" data-split="${value}">${[t.lens_p_legacy, t.lens_p_split, t.lens_p_xray][i]}</button>`).join('')}
              </div>
            </div>
            <div class="lens-stage" data-lens-stage style="--split:${state.lensSplit}%">
              <div class="lens-specimen-wrap">
                <div class="lens-sample">
                  <div class="mock-dialog-top"><span>${isZh ? '示例' : 'Demo'} · 390×844</span><span class="e2e-pill">${t.lens_e2e}</span></div>
                  <div class="collision-demo"><span class="mock-btn-clip">${isZh ? '详情' : 'Details'}</span><span class="mock-hud-pill">− 100% +</span><i aria-hidden="true"></i></div>
                  <div class="lens-result">
                    <div class="lens-pass"><p>${isZh ? '脚本点击了详情按钮，详情面板已打开。' : 'The script clicked Details and the panel opened.'}</p><code>details_visible: true</code></div>
                    <div class="lens-evidence"><p>${collision.summary[state.locale]}</p>
                    <code>${escapeHtml(collision.assertions[0].key)}: ${collision.assertions[0].passed}</code></div>
                  </div>
                </div>
                <div class="lens-diagnostic" aria-hidden="true"><span class="xray-reticle"></span></div>
              </div>
              <div class="lens-divider" data-lens-divider aria-hidden="true"><div class="lens-handle">↔</div></div>
              <input type="range" data-ux-id="inspect.specimen.compare" class="lens-range" min="0" max="100" value="${state.lensSplit}" aria-label="${isZh ? '状态帧透视比例' : 'StateFrame X-ray coverage'}" />
            </div>

            <div class="lens-conclusions">
            <div class="lens-prompt">${isZh ? '42 项测试全部通过。向右拖动滑块，检查用户实际能点到的区域。' : 'All 42 tests passed. Slide right to inspect the actual tap target.'}</div>
            <div class="lens-compare-footer">
              <div class="lens-compare-col">
                <h3 class="lens-note-title">${t.lens_xray_h}</h3>
                <ul class="lens-note-list">
                  <li><span>→</span><span>${t.lens_xray_1}</span></li>
                  <li><span>→</span><span>${t.lens_xray_2}</span></li>
                  <li><span>→</span><span>${t.lens_xray_3}</span></li>
                </ul>
              </div>
              <div class="lens-compare-col">
                <h3 class="lens-note-title">${t.lens_legacy_h}</h3>
                <ul class="lens-note-list">
                  <li><span>×</span><span>${t.lens_legacy_1}</span></li>
                  <li><span>×</span><span>${t.lens_legacy_2}</span></li>
                  <li><span>×</span><span>${t.lens_legacy_3}</span></li>
                </ul>
              </div>
            </div>
            </div>
          </div>
        </div>
      </section>

      <section id="pinboard" class="section" tabindex="-1">
        <div class="container">
          <div class="section-head reveal">
            <div>
              <div class="section-eyebrow">${t.pin_eyebrow}</div>
              <h2 class="section-title">${t.pin_title}</h2>
            </div>
            <p class="section-desc">${t.pin_desc}</p>
          </div>

          <div class="pinboard-grid reveal">
            <div class="pin-canvas">
              <div class="pin-chrome">
                <span class="pin-dots"><i></i><i></i><i></i></span>
                <span>${t.pin_chrome}</span>
              </div>
              <div class="pinboard-canvas" role="group" aria-label="${t.nav_pinboard}">
                ${ATTRIBUTION_CASES.map((c, index) => `
                  <button type="button" class="optical-pin is-${c.scope} ${c.scope === (state.preview ?? state.attributionScope) ? 'active' : ''}"
                    data-ux-id="inspect.specimen.pin" data-action="set-scope" data-scope="${c.scope}" aria-controls="inspector" aria-pressed="${c.scope === state.attributionScope}">
                    <span class="pin-index">0${index + 1}</span>
                    <span class="pin-title">${c.badge[state.locale]}</span>
                    <span class="pin-note">${c.title[state.locale]}</span>
                  </button>`).join('')}
              </div>
            </div>
            <div id="inspector" class="specimen-panel" aria-live="polite">${renderInspector(state)}</div>
          </div>
        </div>
      </section>

      <section id="cleanroom" class="section" tabindex="-1">
        <div class="container">
          <div class="section-head reveal">
            <div>
              <div class="section-eyebrow">${t.cr_eyebrow}</div>
              <h2 class="section-title">${t.cr_title}</h2>
            </div>
            <p class="section-desc">${t.cr_desc}</p>
          </div>

          <div class="cleanroom-grid reveal">
            <div class="cleanroom-art">
              <img src="/assets/cleanroom-light-prism.webp" alt="" width="1600" height="900" loading="lazy" />
            </div>
            <div class="stage-list">
              ${CLEANROOM_STAGES.map((st, idx) => `
                <button type="button" class="stage-row ${idx === state.cleanroomStep ? 'active' : ''}" data-ux-id="inspect.specimen.stage" data-action="set-stage" data-step="${idx}"
                  aria-expanded="${idx === state.cleanroomStep}" aria-controls="stage-${idx}" aria-labelledby="stage-label-${idx}">
                  <span class="stage-num">${st.step}</span>
                  <span>
                    <span class="stage-head" id="stage-label-${idx}">
                      <span class="stage-name">${st.title[state.locale]}</span>
                      <span class="stage-tag">${st.tag[state.locale]}</span>
                    </span>
                    <span class="stage-detail" id="stage-${idx}">
                      <span class="stage-body">${st.desc[state.locale]}</span>
                      <span class="stage-guard">${st.guardrail[state.locale]}</span>
                    </span>
                  </span>
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      </section>

      <section id="atlas" class="section" tabindex="-1">
        <div class="container">
          <div class="section-head reveal">
            <div>
              <div class="section-eyebrow">${t.atlas_eyebrow}</div>
              <h2 class="section-title">${t.atlas_title}</h2>
            </div>
            <p class="section-desc">${t.atlas_desc}</p>
          </div>

          <div class="atlas-bar reveal" role="tablist" aria-label="${t.nav_atlas}">
            ${ATLAS_MODES.map(m => `
              <button type="button" role="tab" id="atlas-${m.id}" aria-controls="atlas-panel"
                aria-selected="${m.id === state.atlasMode}" tabindex="${m.id === state.atlasMode ? 0 : -1}"
                class="atlas-tab ${m.id === state.atlasMode ? 'active' : ''}" data-ux-id="inspect.specimen.atlas" data-action="set-atlas" data-mode="${m.id}"
              ><span>${m.index}</span><span>${m.title[state.locale]}</span></button>`).join('')}
          </div>
          <div class="atlas-frame reveal" id="atlas-panel" role="tabpanel" tabindex="0" aria-labelledby="atlas-${state.atlasMode}">${renderAtlas(state)}</div>
        </div>
      </section>

      <section id="quickstart" class="section" tabindex="-1">
        <div class="container">
          <div class="section-head reveal">
            <div>
              <div class="section-eyebrow">${t.qs_eyebrow}</div>
              <h2 class="section-title">${t.qs_title}</h2>
            </div>
            <p class="section-desc">${t.qs_desc}</p>
          </div>

          <div class="qs-grid reveal">
            <div>
              <div class="qs-tabs" role="tablist" aria-label="${t.nav_start}">
                ${QUICKSTART_TABS.map(q => `
                  <button type="button" role="tab" id="qs-${q.id}" aria-controls="term-${q.id}"
                    aria-selected="${q.id === state.quickstartTab}" tabindex="${q.id === state.quickstartTab ? 0 : -1}"
                    class="qs-tab ${q.id === state.quickstartTab ? 'active' : ''}" data-ux-id="start.commands.select" data-action="set-qs" data-tab="${q.id}">${q.label[state.locale]}</button>`).join('')}
              </div>
              ${QUICKSTART_TABS.map(q => `
                <div class="term-box ${q.id === state.quickstartTab ? 'active' : ''}" role="tabpanel" id="term-${q.id}" aria-labelledby="qs-${q.id}">
                  <div class="term-head">
                    <span>${q.caption[state.locale]}</span>
                    ${copyButton(state.locale, q.code, true)}
                  </div>
                  <div class="copy-status" role="status"></div>
                  <pre class="term-pre"><code>${escapeHtml(q.code)}</code></pre>
                </div>`).join('')}
            </div>

            <div class="cli-table">
              ${CLI_COMMANDS.map((c) => `
                <div class="cli-row">
                  <code>${escapeHtml(c.cmd)}</code>
                  <span>${c.desc[state.locale]}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </section>

      <section id="license" class="section" tabindex="-1">
        <div class="container">
          <div class="section-head reveal">
            <div>
              <div class="section-eyebrow">${t.lic_eyebrow}</div>
              <h2 class="section-title">${t.lic_title}</h2>
            </div>
            <p class="section-desc">${t.lic_desc}</p>
          </div>
          <div class="license-split reveal">
            <div class="license-col">
              <h3><span style="color:var(--emerald)">●</span>${t.lic_free_h}</h3>
              <p>${t.lic_free_p}</p>
            </div>
            <div class="license-col">
              <h3><span style="color:var(--cobalt)">●</span>${t.lic_com_h}</h3>
              <p>${t.lic_com_p}</p>
              <div style="margin-top:16px;display:flex;flex-wrap:wrap;gap:10px;">
                <a class="btn btn-ghost btn-sm magnetic" href="https://github.com/aigotowork/ui-ux-walkthrough/blob/main/LICENSE" target="_blank" rel="noreferrer"><span>${t.lic_cta_license} ↗</span></a>
                <a class="btn btn-primary btn-sm magnetic" href="https://github.com/aigotowork/ui-ux-walkthrough/issues" target="_blank" rel="noreferrer"><span>${t.lic_cta_contact} →</span></a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <div class="container footer-inner">
        <div style="display:flex;align-items:center;gap:10px;">
          <img src="/assets/logo-mark.svg" alt="ui-ux-walkthrough" width="22" height="22" style="border-radius:5px;" />
          <span>${t.footer_tagline}</span>
        </div>
        <div class="footer-links">
          <a href="#license">PolyForm Noncommercial 1.0.0</a>
          <a href="https://github.com/aigotowork/ui-ux-walkthrough/blob/main/ARCHITECTURE.md" target="_blank" rel="noreferrer">${t.footer_docs}</a>
          <a href="https://github.com/aigotowork/ui-ux-walkthrough/blob/main/SKILL.md" target="_blank" rel="noreferrer">${t.footer_skill}</a>
          <a href="https://github.com/aigotowork/ui-ux-walkthrough/blob/main/CHANGELOG.md" target="_blank" rel="noreferrer">${t.footer_changelog}</a>
          <a href="https://github.com/aigotowork/ui-ux-walkthrough" target="_blank" rel="noreferrer">${t.footer_repo} ↗</a>
        </div>
      </div>
    </footer>
  `;
}
