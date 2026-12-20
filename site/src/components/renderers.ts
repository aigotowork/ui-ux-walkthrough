import {
  ATLAS_MODES,
  ATTRIBUTION_CASES,
  CLEANROOM_STAGES,
  CLI_COMMANDS,
  COPY,
  QUICKSTART_TABS,
} from '../content/i18n.ts';
import type { AtlasModeId, AttributionScope, Locale, QuickstartTabId } from '../content/types.ts';

export interface AppState {
  locale: Locale;
  lensSplit: number;
  cleanroomStep: number;
  attributionScope: AttributionScope;
  atlasMode: AtlasModeId;
  quickstartTab: QuickstartTabId;
  mobileMenuOpen: boolean;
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
          <span>canvas_workspace · 390×844</span>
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

export function renderApp(state: AppState): string {
  const t = COPY[state.locale];
  const isZh = state.locale === 'zh';
  const activeCase = ATTRIBUTION_CASES.find((c) => c.scope === state.attributionScope) || ATTRIBUTION_CASES[0];
  const activeAtlas = ATLAS_MODES.find((m) => m.id === state.atlasMode) || ATLAS_MODES[0];
  const activeQs = QUICKSTART_TABS.find((q) => q.id === state.quickstartTab) || QUICKSTART_TABS[0];

  return `
    <header class="site-header">
      <div class="container header-inner">
        <a href="#top" class="brand">
          <img src="/assets/logo-mark.svg" alt="ui-ux-walkthrough" width="28" height="28" />
          <span>ui-ux-walkthrough</span>
          <span class="brand-ver">v4.2</span>
        </a>
        <nav class="nav-links" aria-label="Primary">
          <a href="#lens">${t.nav_lens}</a>
          <a href="#pinboard">${t.nav_pinboard}</a>
          <a href="#cleanroom">${t.nav_cleanroom}</a>
          <a href="#atlas">${t.nav_atlas}</a>
          <a href="#quickstart">${t.nav_start}</a>
          <a href="#license">${t.nav_license}</a>
        </nav>
        <div class="header-actions">
          <div class="lang-switch" role="group" aria-label="Language">
            <button type="button" class="lang-btn ${state.locale === 'en' ? 'active' : ''}" data-action="set-lang" data-lang="en">EN</button>
            <button type="button" class="lang-btn ${state.locale === 'zh' ? 'active' : ''}" data-action="set-lang" data-lang="zh">中文</button>
          </div>
          <a class="btn btn-ghost btn-sm magnetic" href="https://github.com/aigotowork/ui-ux-walkthrough" target="_blank" rel="noreferrer">${t.github} ↗</a>
          <button type="button" class="mobile-menu-btn" data-action="toggle-menu" aria-label="Menu">${state.mobileMenuOpen ? '✕' : '☰'}</button>
        </div>
      </div>
      <div class="mobile-drawer ${state.mobileMenuOpen ? 'open' : ''}">
        <a href="#lens" data-action="close-menu">${t.nav_lens}</a>
        <a href="#pinboard" data-action="close-menu">${t.nav_pinboard}</a>
        <a href="#cleanroom" data-action="close-menu">${t.nav_cleanroom}</a>
        <a href="#atlas" data-action="close-menu">${t.nav_atlas}</a>
        <a href="#quickstart" data-action="close-menu">${t.nav_start}</a>
        <a href="#license" data-action="close-menu">${t.nav_license}</a>
      </div>
    </header>

    <main id="top">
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
                <a href="#quickstart" class="btn btn-primary magnetic">${t.cta_start} →</a>
                <a href="https://github.com/aigotowork/ui-ux-walkthrough" target="_blank" rel="noreferrer" class="btn btn-ghost magnetic">${t.cta_github} ↗</a>
              </div>
            </div>

            <div class="hero-stage" data-tilt-stage>
              <div class="hero-sculpture" data-tilt-target>
                <img src="/assets/hero-light-atelier.webp" alt="Three frosted optical glass state frames aligned by a precision lens" width="1600" height="900" />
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

      <section id="lens" class="section">
        <div class="container">
          <div class="section-head reveal">
            <div>
              <div class="section-eyebrow">${t.lens_eyebrow}</div>
              <h2 class="section-title">${t.lens_title}</h2>
            </div>
            <p class="section-desc">${t.lens_desc}</p>
          </div>

          <div class="lens-shell reveal">
            <div class="lens-toolbar">
              <span>${t.lens_hint}</span>
              <div class="lens-presets">
                <button type="button" class="lens-preset ${state.lensSplit <= 15 ? 'active' : ''}" data-action="set-lens" data-split="12">${t.lens_p_legacy}</button>
                <button type="button" class="lens-preset ${state.lensSplit > 15 && state.lensSplit < 85 ? 'active' : ''}" data-action="set-lens" data-split="52">${t.lens_p_split}</button>
                <button type="button" class="lens-preset ${state.lensSplit >= 85 ? 'active' : ''}" data-action="set-lens" data-split="88">${t.lens_p_xray}</button>
              </div>
            </div>

            <div class="lens-stage" data-lens-stage style="--split:${state.lensSplit}%">
              <div class="lens-layer lens-layer-xray">
                <div class="lens-specimen-wrap">
                  <span class="lens-badge xray">${t.lens_xray_badge}</span>
                  <div class="mock-dialog">
                    <div class="mock-dialog-top">
                      <span>canvas_workspace · 390×844</span>
                      <span class="mock-hud-pill">100% − +</span>
                    </div>
                    <div class="mock-code-well">
                      friction_target: { scope: scene, related: [node_actions, hud] }<br/>
                      floating_hud.1__zero_overlap: <strong style="color:var(--coral)">false</strong>
                    </div>
                    <div class="mock-footer-row">
                      <span class="xray-reticle">8px overlap · frustrated</span>
                      <span class="mock-btn-clip">${isZh ? '详情' : 'Details'}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div class="lens-layer lens-layer-legacy">
                <div class="lens-specimen-wrap">
                  <span class="lens-badge legacy">${t.lens_legacy_badge}</span>
                  <div class="mock-dialog">
                    <div class="mock-dialog-top">
                      <span>canvas_workspace · 390×844</span>
                      <span class="mock-hud-pill">100% − +</span>
                    </div>
                    <div class="mock-code-well">
                      screenshot_final_v3_copy.png<br/>
                      playwright click('[data-id="detail"]') -> 200 OK
                    </div>
                    <div class="mock-footer-row">
                      <span class="sticky-note">${t.lens_sticky}</span>
                      <span class="e2e-pill">${t.lens_e2e}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div class="lens-divider" data-lens-divider>
                <div class="lens-handle" aria-hidden="true">↔</div>
              </div>
            </div>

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
      </section>

      <section id="pinboard" class="section">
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
              <div class="pin-workspace">
                <div class="mini-node mini-node-main ${activeCase.scope === 'component' ? 'is-active' : ''}">
                  <div class="mini-node-title">
                    <span>meta_disclosure</span>
                    <span class="mini-tag">component</span>
                  </div>
                  <div class="mini-line"></div>
                  <div class="mini-line short"></div>
                </div>

                <div class="mini-node mini-node-hud ${activeCase.scope === 'scene' ? 'is-active' : ''}">
                  <div class="mini-node-title">
                    <span>zoom_hud</span>
                    <span class="mini-tag">8px</span>
                  </div>
                  <div class="mini-line short"></div>
                </div>

                <div class="mini-node mini-node-drawer ${activeCase.scope === 'control' ? 'is-active' : ''}">
                  <div class="mini-node-title">
                    <span>CLI Command Block</span>
                    <span class="mini-tag">pre</span>
                  </div>
                  <div class="mini-line"></div>
                  <div class="mini-line short"></div>
                </div>

                ${ATTRIBUTION_CASES.map((c) => `
                  <button
                    type="button"
                    class="optical-pin is-${c.scope} ${c.scope === activeCase.scope ? 'active' : ''}"
                    style="left:${c.hotspot.x}%;top:${c.hotspot.y}%;transform:translate(-50%,-50%)"
                    data-action="set-scope"
                    data-scope="${c.scope}"
                  >
                    <span class="pin-ring"></span>
                    <span>${escapeHtml(c.hotspot.label)}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="specimen-panel">
              <div class="specimen-tabs" role="tablist">
                ${ATTRIBUTION_CASES.map((c) => `
                  <button
                    type="button"
                    role="tab"
                    aria-selected="${c.scope === activeCase.scope}"
                    class="specimen-tab ${c.scope === activeCase.scope ? 'active' : ''}"
                    data-action="set-scope"
                    data-scope="${c.scope}"
                  >${c.badge[state.locale]}</button>
                `).join('')}
              </div>

              <div class="specimen-title-row">
                <h3 class="specimen-title">${activeCase.title[state.locale]}</h3>
                <span class="friction-tag ${activeCase.friction}">${activeCase.friction}</span>
              </div>
              <p class="specimen-summary">${activeCase.summary[state.locale]}</p>

              <div class="yaml-sheet">
                <div class="yaml-sheet-head">
                  <span>${t.pin_yaml_head}</span>
                  <button type="button" class="copy-btn" data-action="copy-text" data-copy="${escapeHtml(activeCase.yaml)}">${t.copy_btn}</button>
                </div>
                <pre class="yaml-code"><code>${highlightYaml(activeCase.yaml)}</code></pre>
              </div>

              <div class="assertion-strip">
                ${activeCase.assertions.map((a) => `
                  <div class="assertion-line">
                    <code>${escapeHtml(a.key)}</code>
                    <span class="diff-chip ${a.passed ? 'fixed' : 'regressed'}">${a.passed ? 'true' : 'false'} · ${a.note[state.locale]}</span>
                  </div>
                `).join('')}
              </div>

              <div class="fix-note">
                <strong>${t.pin_fix_label}:</strong> ${activeCase.fixHint[state.locale]}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="cleanroom" class="section">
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
              <img src="/assets/cleanroom-light-prism.webp" alt="Optical inspection loupe separated from calibration prism by a frosted glass partition" width="1600" height="900" loading="lazy" />
            </div>
            <div class="stage-list">
              ${CLEANROOM_STAGES.map((st, idx) => `
                <button type="button" class="stage-row ${idx === state.cleanroomStep ? 'active' : ''}" data-action="set-stage" data-step="${idx}">
                  <span class="stage-num">${st.step}</span>
                  <div>
                    <div class="stage-head">
                      <span class="stage-name">${st.title[state.locale]}</span>
                      <span class="stage-tag">${st.tag[state.locale]}</span>
                    </div>
                    ${idx === state.cleanroomStep ? `
                      <div class="stage-body">${st.desc[state.locale]}</div>
                      <div class="stage-guard">${st.guardrail[state.locale]}</div>
                    ` : ''}
                  </div>
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      </section>

      <section id="atlas" class="section">
        <div class="container">
          <div class="section-head reveal">
            <div>
              <div class="section-eyebrow">${t.atlas_eyebrow}</div>
              <h2 class="section-title">${t.atlas_title}</h2>
            </div>
            <p class="section-desc">${t.atlas_desc}</p>
          </div>

          <div class="atlas-bar reveal" role="tablist">
            ${ATLAS_MODES.map((m) => `
              <button
                type="button"
                role="tab"
                aria-selected="${m.id === activeAtlas.id}"
                class="atlas-tab ${m.id === activeAtlas.id ? 'active' : ''}"
                data-action="set-atlas"
                data-mode="${m.id}"
              ><span>${m.index}</span><span>${m.title[state.locale]}</span></button>
            `).join('')}
          </div>

          <div class="atlas-frame reveal">
            <div class="pin-chrome">
              <span class="pin-dots"><i></i><i></i><i></i></span>
              <span>http://127.0.0.1:8790/#mode=${activeAtlas.id}</span>
            </div>
            <div class="atlas-stage">
              <div class="atlas-canvas">
                ${renderAtlasCanvas(activeAtlas.id, state.locale)}
              </div>
              <div class="atlas-aside">
                <div>
                  <h3>${activeAtlas.title[state.locale]}</h3>
                  <p>${activeAtlas.subtitle[state.locale]}</p>
                  <ul class="atlas-bullets">
                    ${activeAtlas.highlights[state.locale].map((h) => `<li>${h}</li>`).join('')}
                  </ul>
                </div>
                <div style="font-family:var(--font-mono);font-size:11.5px;color:var(--cobalt);">ux.py atlas --port 8790</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="quickstart" class="section">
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
              <div class="qs-tabs">
                ${QUICKSTART_TABS.map((q) => `
                  <button type="button" class="qs-tab ${q.id === activeQs.id ? 'active' : ''}" data-action="set-qs" data-tab="${q.id}">${q.label[state.locale]}</button>
                `).join('')}
              </div>
              <div class="term-box">
                <div class="term-head">
                  <span>${activeQs.caption[state.locale]}</span>
                  <button type="button" class="copy-btn" data-action="copy-text" data-copy="${escapeHtml(activeQs.code)}">${t.copy_btn}</button>
                </div>
                <pre class="term-pre"><code>${escapeHtml(activeQs.code)}</code></pre>
              </div>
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

      <section id="license" class="section">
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
                <a class="btn btn-ghost btn-sm magnetic" href="https://github.com/aigotowork/ui-ux-walkthrough/blob/main/LICENSE" target="_blank" rel="noreferrer">${t.lic_cta_license} ↗</a>
                <a class="btn btn-primary btn-sm magnetic" href="https://github.com/aigotowork/ui-ux-walkthrough/issues" target="_blank" rel="noreferrer">${t.lic_cta_contact} →</a>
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
          <a href="https://github.com/aigotowork/ui-ux-walkthrough/blob/main/ARCHITECTURE.md" target="_blank" rel="noreferrer">${t.footer_docs}</a>
          <a href="https://github.com/aigotowork/ui-ux-walkthrough/blob/main/SKILL.md" target="_blank" rel="noreferrer">${t.footer_skill}</a>
          <a href="https://github.com/aigotowork/ui-ux-walkthrough/blob/main/CHANGELOG.md" target="_blank" rel="noreferrer">${t.footer_changelog}</a>
          <a href="https://github.com/aigotowork/ui-ux-walkthrough" target="_blank" rel="noreferrer">${t.footer_repo} ↗</a>
        </div>
      </div>
    </footer>
  `;
}
