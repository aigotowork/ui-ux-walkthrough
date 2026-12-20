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
      const trimmed = line.trim();
      if (trimmed.startsWith('#')) {
        return `<span class="yaml-comment">${escapeHtml(line)}</span>`;
      }
      const idx = line.indexOf(':');
      if (idx === -1) return escapeHtml(line);
      const key = escapeHtml(line.slice(0, idx));
      const restRaw = line.slice(idx + 1);
      const valTrim = restRaw.trim();
      let valHtml = `<span class="yaml-val">${escapeHtml(restRaw)}</span>`;
      if (valTrim === 'true') {
        valHtml = ` <span class="yaml-true">true</span>`;
      } else if (valTrim === 'false') {
        valHtml = ` <span class="yaml-false">false</span>`;
      }
      return `<span class="yaml-key">${key}</span>:${valHtml}`;
    })
    .join('\n');
}

function renderAtlasMockCanvas(mode: AtlasModeId, locale: Locale): string {
  const isZh = locale === 'zh';
  if (mode === 'map') {
    return `
      <div class="atlas-mock-grid">
        <div class="mock-node">
          <span class="mock-badge emerald">audited</span>
          <div class="mock-node-title">${isZh ? '画廊首页' : 'Gallery Home'}</div>
          <div class="mock-node-meta">gallery_home · 2 components</div>
          <span class="mock-badge cyan">${isZh ? '3帧·#1..3' : '3 frames · #1..3'}</span>
        </div>
        <div class="mock-node focus">
          <span class="mock-badge amber">${isZh ? '历史阻滞 1 帧' : '1 Friction Frame'}</span>
          <div class="mock-node-title">${isZh ? '无限画布工作台' : 'Canvas Workspace'}</div>
          <div class="mock-node-meta">canvas_workspace · 4 components</div>
          <span class="mock-badge cyan">${isZh ? '12帧·#14..46' : '12 frames · #14..46'}</span>
        </div>
        <div class="mock-node">
          <span class="mock-badge emerald">audited</span>
          <div class="mock-node-title">${isZh ? '元信息折叠面板' : 'Metadata Disclosure'}</div>
          <div class="mock-node-meta">item_detail.meta_panel</div>
          <span class="mock-badge cyan">${isZh ? '2帧·#8..9' : '2 frames · #8..9'}</span>
        </div>
      </div>`;
  }
  if (mode === 'studio') {
    return `
      <div class="atlas-mock-grid">
        <div class="mock-node focus">
          <span class="mock-badge rose">${isZh ? '跨组件冲突 · 390px' : 'Cross-Component · 390px'}</span>
          <div class="mock-node-title">node_actions</div>
          <div class="mock-node-meta">bbox: [0.54, 0.12, 0.34, 0.16]</div>
        </div>
        <div class="mock-node focus">
          <span class="mock-badge amber">${isZh ? '遮挡 8px' : '8px Overlap'}</span>
          <div class="mock-node-title">zoom_hud</div>
          <div class="mock-node-meta">bbox: [0.74, 0.10, 0.20, 0.16]</div>
        </div>
        <div class="mock-node">
          <span class="mock-badge emerald">${isZh ? '一键复制上下文' : 'Dev Fix Context'}</span>
          <div class="mock-node-title">${isZh ? '已就绪 · Markdown' : 'Ready · Markdown'}</div>
          <div class="mock-node-meta">scene_id + ux_id + assertions</div>
        </div>
      </div>`;
  }
  if (mode === 'issues') {
    return `
      <div class="atlas-mock-grid">
        <div class="mock-node focus">
          <span class="mock-badge rose">FRUSTRATED · scene</span>
          <div class="mock-node-title">390-multi</div>
          <div class="mock-node-meta">${isZh ? '精确归因 · [node_actions × hud]' : 'Exact · [node_actions × hud]'}</div>
        </div>
        <div class="mock-node">
          <span class="mock-badge amber">MISMATCH · control</span>
          <div class="mock-node-title">F-03</div>
          <div class="mock-node-meta">${isZh ? '精确归因 · copy_cli' : 'Exact · copy_cli'}</div>
        </div>
        <div class="mock-node">
          <span class="mock-badge cyan">HESITATION · component</span>
          <div class="mock-node-title">F-14</div>
          <div class="mock-node-meta">${isZh ? '精确归因 · bottom_composer' : 'Exact · bottom_composer'}</div>
        </div>
      </div>`;
  }
  return `
    <div class="atlas-mock-grid">
      <div class="mock-node">
        <span class="mock-badge emerald">${isZh ? '已消项 +4' : 'Resolved +4'}</span>
        <div class="mock-node-title">inline_disclosure.3</div>
        <div class="mock-node-meta">false → true (1440×900)</div>
      </div>
      <div class="mock-node focus">
        <span class="mock-badge rose">${isZh ? '新退化 0' : 'Regressions 0'}</span>
        <div class="mock-node-title">floating_hud.1</div>
        <div class="mock-node-meta">${isZh ? '390×844 独立视口核验' : 'Verified at 390×844'}</div>
      </div>
      <div class="mock-node">
        <span class="mock-badge amber">${isZh ? '待复测 2' : 'Untested 2'}</span>
        <div class="mock-node-title">${isZh ? '高危未复测区' : 'High-Risk Untested'}</div>
        <div class="mock-node-meta">${isZh ? '显式保留 · 绝不伪造恢复' : 'Explicit · Never faked'}</div>
      </div>
    </div>`;
}

export function renderApp(state: AppState): string {
  const t = COPY[state.locale];
  const activeCase =
    ATTRIBUTION_CASES.find((c) => c.scope === state.attributionScope) || ATTRIBUTION_CASES[0];
  const activeAtlas = ATLAS_MODES.find((m) => m.id === state.atlasMode) || ATLAS_MODES[0];
  const activeQs = QUICKSTART_TABS.find((q) => q.id === state.quickstartTab) || QUICKSTART_TABS[0];

  const freeItems = t.lic_free_items.split('|');
  const commItems = t.lic_comm_items.split('|');

  return `
    <header class="site-header">
      <div class="container header-inner">
        <a href="#top" class="brand">
          <img src="/assets/logo-mark.svg" alt="ui-ux-walkthrough" width="30" height="30" />
          <span>ui-ux-walkthrough</span>
          <span class="brand-version">v4.2</span>
        </a>
        <nav class="nav-links" aria-label="Primary">
          <a href="#methodology">${t.nav_methodology}</a>
          <a href="#attribution">${t.nav_attribution}</a>
          <a href="#atlas">${t.nav_atlas}</a>
          <a href="#quickstart">${t.nav_quickstart}</a>
          <a href="#license">${t.nav_license}</a>
        </nav>
        <div class="header-actions">
          <div class="lang-switch" role="group" aria-label="Language">
            <button class="lang-btn ${state.locale === 'en' ? 'active' : ''}" data-action="set-lang" data-lang="en">EN</button>
            <button class="lang-btn ${state.locale === 'zh' ? 'active' : ''}" data-action="set-lang" data-lang="zh">中文</button>
          </div>
          <a class="btn btn-secondary btn-sm" href="https://github.com/aigotowork/ui-ux-walkthrough" target="_blank" rel="noopener noreferrer">
            ${t.nav_github} ↗
          </a>
          <button class="mobile-menu-btn" data-action="toggle-menu" aria-label="Toggle menu" aria-expanded="${state.mobileMenuOpen}">
            ${state.mobileMenuOpen ? '✕' : '☰'}
          </button>
        </div>
      </div>
      <div class="mobile-drawer ${state.mobileMenuOpen ? 'open' : ''}">
        <a href="#methodology" data-action="close-menu">${t.nav_methodology}</a>
        <a href="#attribution" data-action="close-menu">${t.nav_attribution}</a>
        <a href="#atlas" data-action="close-menu">${t.nav_atlas}</a>
        <a href="#quickstart" data-action="close-menu">${t.nav_quickstart}</a>
        <a href="#license" data-action="close-menu">${t.nav_license}</a>
        <a href="https://github.com/aigotowork/ui-ux-walkthrough" target="_blank" rel="noopener noreferrer">${t.nav_github} ↗</a>
      </div>
    </header>

    <main id="top">
      <section class="hero">
        <div class="container">
          <div class="hero-grid">
            <div>
              <div class="eyebrow-pill">
                <span class="pulse-dot"></span>
                <span>${t.hero_badge}</span>
              </div>
              <h1 class="hero-title">
                <span>${t.hero_h1_a}</span>
                <span class="line-accent">${t.hero_h1_b}</span>
                <span>${t.hero_h1_c}</span>
              </h1>
              <p class="hero-sub">${t.hero_sub}</p>
              <div class="hero-cta-row">
                <a href="#quickstart" class="btn btn-primary">${t.hero_cta_primary}</a>
                <a href="https://github.com/aigotowork/ui-ux-walkthrough" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">
                  ${t.hero_cta_secondary} ↗
                </a>
              </div>
            </div>
            <div class="hero-visual-wrap">
              <div class="hero-visual-card">
                <img src="/assets/hero-optical-frames.webp" alt="Optical StateFrames Architecture" width="1600" height="900" fetchpriority="high" />
                <div class="hero-visual-overlay">
                  <span>Ontology → I-Frame → P-Frame</span>
                  <span class="trace-dots">
                    <span class="dot-pill"><i style="background:#38BDF8"></i>Entry</span>
                    <span class="dot-pill"><i style="background:#F59E0B"></i>Friction</span>
                    <span class="dot-pill"><i style="background:#34D399"></i>Resolved</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div class="metrics-strip">
            <div class="metric-card"><div class="metric-val">${t.metric_1_val}</div><div class="metric-lbl">${t.metric_1_lbl}</div></div>
            <div class="metric-card"><div class="metric-val">${t.metric_2_val}</div><div class="metric-lbl">${t.metric_2_lbl}</div></div>
            <div class="metric-card"><div class="metric-val">${t.metric_3_val}</div><div class="metric-lbl">${t.metric_3_lbl}</div></div>
            <div class="metric-card"><div class="metric-val">${t.metric_4_val}</div><div class="metric-lbl">${t.metric_4_lbl}</div></div>
          </div>
        </div>
      </section>

      <section class="section" id="methodology">
        <div class="container">
          <div class="section-head">
            <div class="section-eyebrow">${t.problem_eyebrow}</div>
            <h2 class="section-title">${t.problem_title}</h2>
            <p class="section-sub">${t.problem_sub}</p>
          </div>
          <div class="contrast-grid">
            <article class="contrast-card">
              <div class="card-tag">${t.prob_1_tag}</div>
              <h3>${t.prob_1_title}</h3>
              <p>${t.prob_1_body}</p>
            </article>
            <article class="contrast-card">
              <div class="card-tag">${t.prob_2_tag}</div>
              <h3>${t.prob_2_title}</h3>
              <p>${t.prob_2_body}</p>
            </article>
            <article class="contrast-card highlight">
              <div class="card-tag">${t.prob_3_tag}</div>
              <h3>${t.prob_3_title}</h3>
              <p>${t.prob_3_body}</p>
            </article>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="section-head">
            <div class="section-eyebrow">${t.cleanroom_eyebrow}</div>
            <h2 class="section-title">${t.cleanroom_title}</h2>
            <p class="section-sub">${t.cleanroom_sub}</p>
          </div>
          <div class="cleanroom-shell">
            <div class="visual-frame">
              <img src="/assets/cleanroom-bridge.webp" alt="Clean-Room Dual Chamber Protocol" width="1600" height="900" loading="lazy" />
              <div class="chamber-bar">
                <div class="chamber-chip">
                  <small>${t.cleanroom_left_lbl}</small>
                  <strong>${t.cleanroom_left_val}</strong>
                </div>
                <div class="chamber-chip">
                  <small>${t.cleanroom_right_lbl}</small>
                  <strong>${t.cleanroom_right_val}</strong>
                </div>
              </div>
            </div>
            <div class="stage-list">
              ${CLEANROOM_STAGES.map((st, idx) => {
                const active = idx === state.cleanroomStep;
                return `
                  <button class="stage-btn ${active ? 'active' : ''}" data-action="set-stage" data-step="${idx}">
                    <div class="stage-head">
                      <span class="stage-num">${st.step}</span>
                      <span class="stage-title">${st.title[state.locale]}</span>
                      <span class="stage-tag">${st.tag[state.locale]}</span>
                    </div>
                    <p class="stage-desc">${st.desc[state.locale]}</p>
                    ${active ? `<div class="stage-guardrail">${st.guardrail[state.locale]}</div>` : ''}
                  </button>`;
              }).join('')}
            </div>
          </div>
        </div>
      </section>

      <section class="section" id="attribution">
        <div class="container">
          <div class="section-head">
            <div class="section-eyebrow">${t.attr_eyebrow}</div>
            <h2 class="section-title">${t.attr_title}</h2>
            <p class="section-sub">${t.attr_sub}</p>
          </div>
          <div class="lab-shell">
            <div class="lab-tabs" role="tablist">
              ${ATTRIBUTION_CASES.map((c) => {
                const color = c.scope === 'control' ? '#38BDF8' : c.scope === 'component' ? '#6366F1' : '#C084FC';
                return `
                  <button
                    role="tab"
                    aria-selected="${c.scope === state.attributionScope}"
                    class="scope-tab ${c.scope === state.attributionScope ? 'active' : ''}"
                    data-action="set-scope"
                    data-scope="${c.scope}"
                  >
                    <span class="scope-dot" style="background:${color}"></span>
                    <span>${c.badge[state.locale]}</span>
                  </button>`;
              }).join('')}
            </div>
            <div class="lab-body">
              <div class="lab-left">
                <div class="reticle-stage">
                  <img src="/assets/attribution-prism.webp" alt="3-Level Attribution Prism" width="1600" height="900" loading="lazy" />
                  <div class="reticle-wireframe">
                    <div class="reticle-topbar">
                      <span>${t.attr_viewport_title}</span>
                      <span>${escapeHtml(activeCase.targetPath)}</span>
                    </div>
                  </div>
                  <div class="hotspot-box" style="left:${activeCase.hotspot.x}%;top:${activeCase.hotspot.y}%;width:${activeCase.hotspot.w}%;height:${activeCase.hotspot.h}%">
                    <span class="hotspot-label">${escapeHtml(activeCase.hotspot.label)}</span>
                  </div>
                  ${
                    activeCase.secondaryHotspot
                      ? `<div class="hotspot-box secondary" style="left:${activeCase.secondaryHotspot.x}%;top:${activeCase.secondaryHotspot.y}%;width:${activeCase.secondaryHotspot.w}%;height:${activeCase.secondaryHotspot.h}%">
                          <span class="hotspot-label">${escapeHtml(activeCase.secondaryHotspot.label)}</span>
                        </div>`
                      : ''
                  }
                </div>
                <div class="case-meta-head">
                  <h3>${activeCase.title[state.locale]}</h3>
                  <span class="friction-pill ${activeCase.friction}">${activeCase.friction}</span>
                </div>
                <p class="case-summary">${activeCase.summary[state.locale]}</p>
                <div class="fix-callout">
                  <strong>${t.attr_fix_label}</strong>
                  ${activeCase.fixHint[state.locale]}
                </div>
              </div>
              <div class="lab-right">
                <div class="code-card">
                  <div class="code-card-head">
                    <span>${t.attr_yaml_title}</span>
                    <button class="copy-btn" data-action="copy-text" data-copy="${escapeHtml(activeCase.yaml)}">${t.copy_btn}</button>
                  </div>
                  <pre class="code-pre"><code>${highlightYaml(activeCase.yaml)}</code></pre>
                </div>
                <div>
                  <div class="code-card-head" style="padding:0 0 10px;border:none;">
                    <span>${t.attr_assertions_title}</span>
                  </div>
                  <div class="assertions-list">
                    ${activeCase.assertions
                      .map(
                        (a) => `
                      <div class="assertion-row">
                        <div>
                          <div class="assertion-key">${escapeHtml(a.key)}</div>
                          <div class="assertion-note">${a.note[state.locale]}</div>
                        </div>
                        <span class="bool-pill ${a.passed ? 'pass' : 'fail'}">${a.passed ? 'true' : 'false'}</span>
                      </div>`
                      )
                      .join('')}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="section" id="atlas">
        <div class="container">
          <div class="section-head">
            <div class="section-eyebrow">${t.atlas_eyebrow}</div>
            <h2 class="section-title">${t.atlas_title}</h2>
            <p class="section-sub">${t.atlas_sub}</p>
          </div>
          <div class="atlas-grid">
            <div class="atlas-nav" role="tablist">
              ${ATLAS_MODES.map(
                (m) => `
                <button
                  role="tab"
                  aria-selected="${m.id === state.atlasMode}"
                  class="atlas-mode-btn ${m.id === state.atlasMode ? 'active' : ''}"
                  data-action="set-atlas"
                  data-mode="${m.id}"
                >
                  <div class="atlas-mode-top">
                    <span class="atlas-mode-idx">${m.index}</span>
                    <span class="atlas-mode-name">${m.title[state.locale]}</span>
                  </div>
                  <div class="atlas-mode-sub">${m.subtitle[state.locale]}</div>
                </button>`
              ).join('')}
            </div>
            <div class="atlas-stage">
              <div class="atlas-chrome">
                <div class="chrome-dots"><span></span><span></span><span></span></div>
                <span>http://127.0.0.1:8790/#mode=${activeAtlas.id}</span>
                <span>ux.py atlas</span>
              </div>
              <div class="atlas-canvas">
                ${renderAtlasMockCanvas(activeAtlas.id, state.locale)}
                <ul class="atlas-highlights">
                  ${activeAtlas.highlights[state.locale].map((h) => `<li>${h}</li>`).join('')}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="section" id="quickstart">
        <div class="container">
          <div class="section-head">
            <div class="section-eyebrow">${t.cli_eyebrow}</div>
            <h2 class="section-title">${t.cli_title}</h2>
            <p class="section-sub">${t.cli_sub}</p>
          </div>
          <div class="qs-panel">
            <div class="qs-tabs" role="tablist">
              ${QUICKSTART_TABS.map(
                (q) => `
                <button
                  role="tab"
                  aria-selected="${q.id === state.quickstartTab}"
                  class="qs-tab ${q.id === state.quickstartTab ? 'active' : ''}"
                  data-action="set-qs"
                  data-tab="${q.id}"
                >${q.label[state.locale]}</button>`
              ).join('')}
            </div>
            <div class="qs-body">
              <p class="qs-caption">${activeQs.caption[state.locale]}</p>
              <div class="code-card">
                <div class="code-card-head">
                  <span>bash</span>
                  <button class="copy-btn" data-action="copy-text" data-copy="${escapeHtml(activeQs.code)}">${t.copy_btn}</button>
                </div>
                <pre class="code-pre"><code>${escapeHtml(activeQs.code)}</code></pre>
              </div>
            </div>
          </div>

          <h3 style="margin:0 0 16px;font-size:19px;">${t.cli_ref_title}</h3>
          <div class="cli-grid">
            ${CLI_COMMANDS.map(
              (c) => `
              <div class="cli-card">
                <div class="cli-card-top">
                  <code class="cli-cmd">${c.cmd}</code>
                  <span class="cli-tag">${c.tag}</span>
                </div>
                <p>${c.desc[state.locale]}</p>
              </div>`
            ).join('')}
          </div>
        </div>
      </section>

      <section class="section" id="license">
        <div class="container">
          <div class="section-head">
            <div class="section-eyebrow">${t.license_eyebrow}</div>
            <h2 class="section-title">${t.license_title}</h2>
            <p class="section-sub">${t.license_sub}</p>
          </div>
          <div class="license-grid">
            <div class="license-card">
              <h3>${t.lic_free_title}</h3>
              <ul class="license-list">
                ${freeItems.map((i) => `<li>${i}</li>`).join('')}
              </ul>
            </div>
            <div class="license-card commercial">
              <h3>${t.lic_comm_title}</h3>
              <ul class="license-list">
                ${commItems.map((i) => `<li>${i}</li>`).join('')}
              </ul>
              <div class="license-cta-wrap">
                <a href="https://github.com/aigotowork/ui-ux-walkthrough/issues" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">
                  ${t.lic_cta} ↗
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <div class="container footer-inner">
        <div>
          <div class="brand">
            <img src="/assets/logo-mark.svg" alt="ui-ux-walkthrough" width="26" height="26" />
            <span>ui-ux-walkthrough</span>
          </div>
          <div class="footer-meta">${t.footer_tagline}</div>
          <div class="footer-meta">${t.footer_rights}</div>
        </div>
        <div class="footer-links">
          <a href="https://github.com/aigotowork/ui-ux-walkthrough" target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href="https://github.com/aigotowork/ui-ux-walkthrough/blob/main/ARCHITECTURE.md" target="_blank" rel="noopener noreferrer">Architecture</a>
          <a href="https://github.com/aigotowork/ui-ux-walkthrough/blob/main/SKILL.md" target="_blank" rel="noopener noreferrer">SKILL.md</a>
          <a href="https://github.com/aigotowork/ui-ux-walkthrough/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">LICENSE</a>
        </div>
      </div>
    </footer>
  `;
}
