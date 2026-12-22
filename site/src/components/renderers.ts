import {
  ATLAS_MODES,
  BIAS_PAIRS,
  CLEANROOM_STAGES,
  CLI_COMMANDS,
  COMPARE_SCENARIOS,
  COPY,
  EVIDENCE_FRAME_YAML,
  QUICKSTART_TABS,
  RELEASE_VERSION,
  REPO_URL,
} from '../content/i18n.ts';
import type { AtlasModeId, CompareScenarioId, Locale, QuickstartTabId } from '../content/types.ts';

export interface AppState {
  locale: Locale;
  scenario: CompareScenarioId;
  cleanroomStep: number;
  atlasMode: AtlasModeId;
  quickstartTab: QuickstartTabId;
  mobileMenuOpen: boolean;
}

export function initialState(locale: Locale = 'en'): AppState {
  return {
    locale,
    scenario: 'metadata',
    cleanroomStep: 0,
    atlasMode: 'journeys',
    quickstartTab: 'prompt',
    mobileMenuOpen: false,
  };
}

export function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function atlasDemoUrl(mode: AtlasModeId, locale: Locale = 'en', embed = false): string {
  const spec = ATLAS_MODES.find(m => m.id === mode) ?? ATLAS_MODES[0];
  return `/demo/index.html?data=./atlas-data.json&imgBase=./&lang=${locale}${embed ? '&embed=1' : ''}${spec.hash}`;
}

export function renderComparePanel(state: AppState): string {
  const t = COPY[state.locale];
  const sc = COMPARE_SCENARIOS.find(s => s.id === state.scenario) ?? COMPARE_SCENARIOS[0];
  const l = state.locale;
  return `
    <div class="compare-task-bar">
      <span class="mono-tag">${escapeHtml(t.compare_task_label)}</span>
      <p>${escapeHtml(sc.task[l])}</p>
    </div>
    <div class="compare-columns">
      <div class="compare-col is-trad">
        <div class="compare-col-head">
          <span class="compare-col-label">${escapeHtml(t.compare_trad_badge)}</span>
          <span class="verdict-pill is-pass">${escapeHtml(t.compare_trad_status)}</span>
        </div>
        <h3>${escapeHtml(sc.traditionalTitle[l])}</h3>
        <ul class="compare-list">
          ${sc.traditionalChecks[l].map(line => `<li><span class="check-mark is-pass" aria-hidden="true">✓</span><span>${escapeHtml(line)}</span></li>`).join('')}
        </ul>
        <div class="compare-verdict is-pass">${escapeHtml(sc.traditionalVerdict[l])}</div>
      </div>
      <div class="compare-col is-walk">
        <div class="compare-col-head">
          <span class="compare-col-label">${escapeHtml(t.compare_walk_badge)}</span>
          <span class="verdict-pill is-fail">${escapeHtml(t.compare_walk_status)}</span>
        </div>
        <h3>${escapeHtml(sc.walkthroughTitle[l])}</h3>
        <ul class="compare-list">
          ${sc.walkthroughFindings[l].map(line => `<li><span class="check-mark is-fail" aria-hidden="true">!</span><span>${escapeHtml(line)}</span></li>`).join('')}
        </ul>
        <div class="compare-verdict is-fail">${escapeHtml(sc.walkthroughVerdict[l])}</div>
        <div class="compare-cause">
          <span class="mono-tag">${escapeHtml(t.compare_cause_label)}</span>
          <p>${escapeHtml(sc.rootCause[l])}</p>
        </div>
      </div>
    </div>
    <p class="compare-takeaway"><strong>${escapeHtml(sc.takeaway[l])}</strong> ${escapeHtml(t.compare_note)}</p>
  `;
}

export function renderApp(state: AppState): string {
  const l = state.locale;
  const t = COPY[l];
  const zh = l === 'zh';
  const activeAtlas = ATLAS_MODES.find(m => m.id === state.atlasMode) ?? ATLAS_MODES[0];
  const demoSrc = atlasDemoUrl(activeAtlas.id, l);
  const embedSrc = atlasDemoUrl(activeAtlas.id, l, true);

  return `
    <a class="skip-link" href="#main-content">${escapeHtml(t.skip_nav)}</a>
    <header class="site-header">
      <div class="container header-inner">
        <a href="${zh ? '/zh/' : '/'}" class="brand">
          <img src="/assets/logo-mark.svg" alt="" aria-hidden="true" width="28" height="28" />
          <span>ui-ux-walkthrough</span>
          <span class="brand-ver">${RELEASE_VERSION}</span>
        </a>
        <nav class="nav-links" aria-label="Primary">
          <a href="#compare">${escapeHtml(t.nav_compare)}</a>
          <a href="#evidence">${escapeHtml(t.nav_evidence)}</a>
          <a href="#cleanroom">${escapeHtml(t.nav_cleanroom)}</a>
          <a href="#atlas">${escapeHtml(t.nav_atlas)}</a>
          <a href="#quickstart">${escapeHtml(t.nav_start)}</a>
        </nav>
        <div class="header-actions">
          <div class="lang-switch" role="group" aria-label="Language">
            <a href="/?lang=en" class="lang-btn ${l === 'en' ? 'active' : ''}" data-lang="en" ${l === 'en' ? 'aria-current="page"' : ''}>EN</a>
            <a href="/zh/?lang=zh" class="lang-btn ${l === 'zh' ? 'active' : ''}" data-lang="zh" ${l === 'zh' ? 'aria-current="page"' : ''}>中文</a>
          </div>
          <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">${escapeHtml(t.nav_github)} ↗</a>
          <button type="button" class="mobile-menu-btn" aria-expanded="false" aria-controls="mobile-drawer" aria-label="${escapeHtml(t.menu_open)}">☰</button>
        </div>
      </div>
      <nav id="mobile-drawer" class="mobile-drawer" aria-label="Mobile navigation" hidden>
        <a href="#compare" data-action="close-menu">${escapeHtml(t.nav_compare)}</a>
        <a href="#evidence" data-action="close-menu">${escapeHtml(t.nav_evidence)}</a>
        <a href="#cleanroom" data-action="close-menu">${escapeHtml(t.nav_cleanroom)}</a>
        <a href="#atlas" data-action="close-menu">${escapeHtml(t.nav_atlas)}</a>
        <a href="#quickstart" data-action="close-menu">${escapeHtml(t.nav_start)}</a>
        <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer" data-action="close-menu">${escapeHtml(t.nav_github)} ↗</a>
      </nav>
    </header>

    <main id="main-content" tabindex="-1">
      <!-- 00 · HERO -->
      <section class="hero">
        <div class="container">
          <div class="hero-grid">
            <div>
              <div class="hero-kicker"><span class="status-dot" aria-hidden="true"></span><span>${escapeHtml(t.hero_kicker)}</span></div>
              <h1 class="hero-title ${zh ? 'is-zh' : ''}">
                <span class="line">${escapeHtml(t.hero_line1)}</span>
                <span class="line serif-accent">${escapeHtml(t.hero_line2)}</span>
                <span class="line">${escapeHtml(t.hero_line3)}</span>
              </h1>
              <p class="hero-slogan">${escapeHtml(t.hero_slogan)}</p>
              <p class="hero-sub">${escapeHtml(t.hero_sub)}</p>
              <div class="hero-cta-row">
                <a href="#quickstart" data-ux-id="home.intro.start" class="btn btn-primary magnetic"><span>${escapeHtml(t.cta_start)} →</span></a>
                <a href="#compare" data-ux-id="home.intro.compare" class="btn btn-ghost">${escapeHtml(t.cta_compare)}</a>
              </div>
            </div>
            <div class="hero-stage" data-tilt-stage>
              <div class="hero-specimen" data-tilt-target data-hero-view="before">
                <div class="hero-specimen-bar">
                  <div class="hero-view-switch" role="group" aria-label="${zh ? '切换修复前后实拍' : 'Toggle before and after capture'}">
                    <button type="button" class="hero-view-btn active" data-action="set-hero-view" data-hero-mode="before" aria-pressed="true">${escapeHtml(t.hero_stage_before)}</button>
                    <button type="button" class="hero-view-btn" data-action="set-hero-view" data-hero-mode="after" aria-pressed="false">${escapeHtml(t.hero_stage_after)}</button>
                  </div>
                  <span class="verdict-pill is-fail" id="hero-specimen-pill">${escapeHtml(t.hero_stage_tag_before)}</span>
                </div>
                <div class="hero-specimen-frame">
                  <img id="hero-specimen-img" src="/demo/screens/f03-meta-panel.png" alt="${escapeHtml(t.hero_art_alt)}" width="1440" height="900" fetchpriority="high" />
                  <span class="shot-hotspot" id="hero-specimen-hotspot" style="left:64%;top:30%;width:32%;height:56%" aria-hidden="true">
                    <span class="shot-hotspot-tag">meta_body</span>
                  </span>
                </div>
                <div class="hero-specimen-verdict is-fail" id="hero-specimen-verdict">
                  <span class="signal-dot" aria-hidden="true"></span>
                  <span>${escapeHtml(t.hero_stage_verdict_before)}</span>
                </div>
              </div>
              <div class="hero-caption-bar">
                <span>${escapeHtml(t.hero_caption_left)}</span>
                <span class="signal-legend">
                  <span class="signal-item"><i style="background:var(--emerald)"></i>${escapeHtml(t.signal_smooth)}</span>
                  <span class="signal-item"><i style="background:var(--coral)"></i>${escapeHtml(t.signal_issue)}</span>
                </span>
              </div>
            </div>
          </div>
          <div class="spec-ledger">
            <div class="ledger-cell"><div class="ledger-key">${escapeHtml(t.ledger_1_k)}</div><div class="ledger-val">${escapeHtml(t.ledger_1_v)}</div><div class="ledger-note">${escapeHtml(t.ledger_1_n)}</div></div>
            <div class="ledger-cell"><div class="ledger-key">${escapeHtml(t.ledger_2_k)}</div><div class="ledger-val">${escapeHtml(t.ledger_2_v)}</div><div class="ledger-note">${escapeHtml(t.ledger_2_n)}</div></div>
            <div class="ledger-cell"><div class="ledger-key">${escapeHtml(t.ledger_3_k)}</div><div class="ledger-val">${escapeHtml(t.ledger_3_v)}</div><div class="ledger-note">${escapeHtml(t.ledger_3_n)}</div></div>
            <div class="ledger-cell"><div class="ledger-key">${escapeHtml(t.ledger_4_k)}</div><div class="ledger-val">${escapeHtml(t.ledger_4_v)}</div><div class="ledger-note">${escapeHtml(t.ledger_4_n)}</div></div>
          </div>
        </div>
      </section>

      <!-- 01 · COMPARISON -->
      <section id="compare" class="section" tabindex="-1">
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-eyebrow">${escapeHtml(t.compare_eyebrow)}</div>
              <h2 class="section-title">${escapeHtml(t.compare_title)}</h2>
            </div>
            <p class="section-desc">${escapeHtml(t.compare_desc)}</p>
          </div>
          <div class="compare-tabs" role="tablist" aria-label="${escapeHtml(t.nav_compare)}">
            ${COMPARE_SCENARIOS.map(sc => `
              <button type="button" role="tab" id="sc-${sc.id}" aria-controls="compare-panel"
                aria-selected="${sc.id === state.scenario}" tabindex="${sc.id === state.scenario ? 0 : -1}"
                class="pill-tab ${sc.id === state.scenario ? 'active' : ''}"
                data-ux-id="compare.scenario.select" data-action="set-scenario" data-scenario="${sc.id}">
                ${escapeHtml(sc.label[l])}
              </button>`).join('')}
          </div>
          <div id="compare-panel" class="compare-panel reveal" role="tabpanel" aria-labelledby="sc-${state.scenario}">
            ${renderComparePanel(state)}
          </div>
        </div>
      </section>

      <!-- 02 · EVIDENCE & BEFORE/AFTER FIX -->
      <section id="evidence" class="section section-evidence" tabindex="-1">
        <div class="container">
          <div class="evidence-intro">
            <div class="section-head is-stacked">
              <h2 class="section-title">${escapeHtml(t.ev_title)}</h2>
              <p class="section-desc">${escapeHtml(t.ev_desc)}</p>
            </div>
            <div class="evidence-brief reveal">
              <div class="brief-row"><span class="brief-k">${escapeHtml(t.ev_expect_k)}</span><span class="brief-v">${escapeHtml(t.ev_expect_v)}</span></div>
              <div class="brief-row"><span class="brief-k is-fail">${escapeHtml(t.ev_actual_k)}</span><span class="brief-v">${escapeHtml(t.ev_actual_v)}</span></div>
              <div class="brief-row"><span class="brief-k is-accent">${escapeHtml(t.ev_cause_k)}</span><span class="brief-v">${escapeHtml(t.ev_cause_v)}</span></div>
              <div class="brief-row"><span class="brief-k is-pass">${escapeHtml(t.ev_fix_k)}</span><span class="brief-v">${escapeHtml(t.ev_fix_v)}</span></div>
            </div>
          </div>
          <div class="before-after-grid reveal">
            <figure class="shot-figure is-before">
              <div class="shot-head">
                <span class="verdict-pill is-fail">${escapeHtml(t.ev_before_tag)}</span>
                <span class="shot-meta">examples/minimal/screens/f03-meta-panel.png</span>
              </div>
              <div class="shot-frame">
                <img src="/demo/screens/f03-meta-panel.png" alt="${escapeHtml(t.ev_before_alt)}" width="1440" height="900" loading="lazy" />
                <span class="shot-hotspot" style="left:64%;top:30%;width:32%;height:56%" aria-hidden="true">
                  <span class="shot-hotspot-tag">meta_body</span>
                </span>
              </div>
              <figcaption>${escapeHtml(t.ev_before_cap)}</figcaption>
            </figure>
            <figure class="shot-figure is-after">
              <div class="shot-head">
                <span class="verdict-pill is-pass">${escapeHtml(t.ev_after_tag)}</span>
                <span class="shot-meta">examples/minimal/screens/f03-meta-panel-fixed.png</span>
              </div>
              <div class="shot-frame">
                <img src="/demo/screens/f03-meta-panel-fixed.png" alt="${escapeHtml(t.ev_after_alt)}" width="1440" height="900" loading="lazy" />
              </div>
              <figcaption>${escapeHtml(t.ev_after_cap)}</figcaption>
            </figure>
          </div>
          <details class="yaml-drawer">
            <summary>${escapeHtml(t.ev_drawer_summary)}</summary>
            <div class="yaml-sheet">
              <div class="yaml-sheet-head">
                <span class="yaml-note">${escapeHtml(t.ev_drawer_note)}</span>
                <div class="copy-wrap">
                  <span class="copy-status" role="status" aria-live="polite"></span>
                  <button type="button" class="copy-btn" data-ux-id="evidence.yaml.copy" data-action="copy-text" data-copy="${escapeHtml(EVIDENCE_FRAME_YAML)}" hidden>${escapeHtml(t.copy_btn)}</button>
                </div>
              </div>
              <pre><code>${escapeHtml(EVIDENCE_FRAME_YAML)}</code></pre>
            </div>
          </details>
        </div>
      </section>

      <!-- 03 · CLEAN-ROOM ISOLATION -->
      <section id="cleanroom" class="section section-tinted" tabindex="-1">
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-eyebrow">${escapeHtml(t.cr_eyebrow)}</div>
              <h2 class="section-title">${escapeHtml(t.cr_title)}</h2>
            </div>
            <p class="section-desc">${escapeHtml(t.cr_desc)}</p>
          </div>
          <div class="bias-table reveal">
            <div class="bias-head">
              <span>${escapeHtml(t.cr_col_ai)}</span>
              <span>${escapeHtml(t.cr_col_user)}</span>
            </div>
            ${BIAS_PAIRS.map(pair => `
              <div class="bias-row">
                <div class="bias-ai">${escapeHtml(pair.codingAi[l])}</div>
                <div class="bias-user">${escapeHtml(pair.firstUser[l])}</div>
              </div>`).join('')}
          </div>
          <div class="cleanroom-grid">
            <div>
              <h3 class="sub-heading">${escapeHtml(t.cr_loop_title)}</h3>
              <div class="stage-list">
                ${CLEANROOM_STAGES.map((st, idx) => `
                  <button type="button" class="stage-row ${idx === state.cleanroomStep ? 'active' : ''}"
                    data-ux-id="cleanroom.stage.select" data-action="set-stage" data-step="${idx}"
                    aria-expanded="${idx === state.cleanroomStep}" aria-disabled="${idx === state.cleanroomStep}">
                    <div class="stage-top">
                      <span class="stage-step">${st.step}</span>
                      <span class="stage-title">${escapeHtml(st.title[l])}</span>
                      <span class="mono-tag">${escapeHtml(st.tag[l])}</span>
                    </div>
                    <p class="stage-guard">${escapeHtml(st.guardrail[l])}</p>
                    <div class="stage-detail" ${idx === state.cleanroomStep ? '' : 'hidden'}>
                      <p class="stage-body">${escapeHtml(st.desc[l])}</p>
                    </div>
                  </button>`).join('')}
              </div>
            </div>
            <div class="cleanroom-art">
              <img src="/assets/cleanroom-light-prism.webp" alt="${escapeHtml(t.cr_art_alt)}" width="1280" height="720" loading="lazy" />
            </div>
          </div>
        </div>
      </section>

      <!-- 04 · LIVE UX ATLAS -->
      <section id="atlas" class="section section-atlas" tabindex="-1">
        <div class="container">
          <div class="section-head is-compact">
            <h2 class="section-title">${escapeHtml(t.atlas_title)}</h2>
            <p class="section-desc">${escapeHtml(t.atlas_desc)}</p>
          </div>
          <div class="atlas-toolbar">
            <div class="atlas-tabs" role="tablist" aria-label="${escapeHtml(t.nav_atlas)}">
              ${ATLAS_MODES.map(m => `
                <button type="button" role="tab" id="atlas-${m.id}" aria-controls="atlas-stage"
                  aria-selected="${m.id === state.atlasMode}" tabindex="${m.id === state.atlasMode ? 0 : -1}"
                  class="pill-tab ${m.id === state.atlasMode ? 'active' : ''}"
                  data-ux-id="atlas.mode.select" data-action="set-atlas" data-mode="${m.id}">
                  <span class="tab-num">${m.index}</span> ${escapeHtml(m.title[l])}
                </button>`).join('')}
            </div>
            <div class="atlas-links">
              <a id="atlas-open-full" href="${escapeHtml(demoSrc)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">${escapeHtml(t.atlas_open_full)}</a>
              <a data-ux-id="atlas.launch.local" href="?qs=example#quickstart" class="btn btn-primary btn-sm">${escapeHtml(t.atlas_local_cta)}</a>
            </div>
          </div>
          <p id="atlas-subtitle" class="atlas-subtitle">${escapeHtml(activeAtlas.subtitle[l])}</p>
          <div id="atlas-stage" class="atlas-frame reveal" role="tabpanel" aria-labelledby="atlas-${state.atlasMode}">
            <iframe id="atlas-iframe" src="${escapeHtml(embedSrc)}" title="${escapeHtml(t.atlas_iframe_title)}" loading="lazy"></iframe>
          </div>
        </div>
      </section>

      <!-- 05 · QUICK START -->
      <section id="quickstart" class="section" tabindex="-1">
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-eyebrow">${escapeHtml(t.qs_eyebrow)}</div>
              <h2 class="section-title">${escapeHtml(t.qs_title)}</h2>
            </div>
            <p class="section-desc">${escapeHtml(t.qs_desc)}</p>
          </div>
          <div class="qs-tabs" role="tablist" aria-label="${escapeHtml(t.nav_start)}">
            ${QUICKSTART_TABS.map(q => `
              <button type="button" role="tab" id="qs-${q.id}" aria-controls="term-${q.id}"
                aria-selected="${q.id === state.quickstartTab}" tabindex="${q.id === state.quickstartTab ? 0 : -1}"
                class="pill-tab ${q.id === state.quickstartTab ? 'active' : ''}"
                data-ux-id="start.commands.select" data-action="set-qs" data-tab="${q.id}">
                ${escapeHtml(q.label[l])}
              </button>`).join('')}
          </div>
          <div class="qs-panels">
            ${QUICKSTART_TABS.map(q => `
              <div class="term-box ${q.id === state.quickstartTab ? 'active' : ''}" role="tabpanel" id="term-${q.id}" aria-labelledby="qs-${q.id}" ${q.id === state.quickstartTab ? '' : 'hidden'}>
                <div class="term-head">
                  <p class="term-caption">${escapeHtml(q.caption[l])}</p>
                  <div class="copy-wrap">
                    <span class="copy-status" role="status" aria-live="polite"></span>
                    <button type="button" class="copy-btn" data-ux-id="start.commands.copy" data-action="copy-text" data-copy="${escapeHtml(q.code[l])}" hidden>${escapeHtml(t.copy_btn)}</button>
                  </div>
                </div>
                <pre class="term-pre ${q.kind === 'prompt' ? 'is-prompt' : ''}"><code>${escapeHtml(q.code[l])}</code></pre>
              </div>`).join('')}
          </div>

          <details class="cli-index">
            <summary class="cli-index-head">
              <span class="cli-index-title">${escapeHtml(t.cli_index_title)} (${CLI_COMMANDS.length})</span>
              <span class="cli-index-sub">${escapeHtml(t.cli_index_sub)}</span>
            </summary>
            <div class="cli-list">
              ${CLI_COMMANDS.map(item => `
                <div class="cli-row">
                  <span class="mono-tag">${item.tag}</span>
                  <code class="cli-cmd">${escapeHtml(item.cmd)}</code>
                  <span class="cli-desc">${escapeHtml(item.desc[l])}</span>
                  <div class="copy-wrap cli-copy-wrap">
                    <span class="copy-status" role="status" aria-live="polite"></span>
                    <button type="button" class="copy-btn cli-copy-btn" data-ux-id="start.cli.copy" data-action="copy-text" data-copy="${escapeHtml(item.cmd)}" hidden>${escapeHtml(t.copy_btn)}</button>
                  </div>
                </div>`).join('')}
            </div>
          </details>
        </div>
      </section>

      <!-- 06 · LICENSE -->
      <section id="license" class="section section-tinted license-section" tabindex="-1">
        <div class="container">
          <div class="section-head is-compact">
            <h2 class="section-title">${escapeHtml(t.lic_title)}</h2>
            <p class="section-desc">${escapeHtml(t.lic_desc)}</p>
          </div>
          <div class="license-links">
            <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">${escapeHtml(t.lic_repo)} ↗</a>
            <a href="${REPO_URL}/blob/main/README.zh-CN.md" target="_blank" rel="noopener noreferrer" class="btn btn-ghost">${escapeHtml(t.lic_docs_zh)}</a>
            <a href="${REPO_URL}/blob/main/LICENSE" target="_blank" rel="noopener noreferrer" class="btn btn-ghost">${escapeHtml(t.lic_license)}</a>
            <a href="/llms-full.txt" class="btn btn-ghost">${escapeHtml(t.lic_llms)}</a>
          </div>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <div class="container footer-inner">
        <div class="footer-brand">
          <strong>ui-ux-walkthrough</strong> <span>${RELEASE_VERSION}</span>
          <p>${escapeHtml(t.footer_tagline)}</p>
        </div>
        <div class="footer-links">
          <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href="/llms.txt">llms.txt</a>
          <a href="/llms-full.txt">llms-full.txt</a>
          <a href="${REPO_URL}/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">PolyForm Noncommercial 1.0.0</a>
        </div>
      </div>
    </footer>
  `;
}
