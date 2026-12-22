/**
 * Motion CSS extraction, choreography grouping & live replay sandbox builder.
 */
import { escapeHtml, safeJsonForScript, slugifyId } from './browser.mjs';

export function buildMotionCss({ sourceUrl, cssData }) {
  const lines = [
    `/* Extracted real choreography & keyframes from ${sourceUrl} */`,
    `/* Keyframes: ${cssData.keyframes.length} | Motion/Sticky Rules: ${cssData.motionRules.length} | Reduced-Motion Blocks: ${cssData.reducedMotionRules.length} */`,
    '',
  ];
  if (cssData.keyframes.length > 0) {
    lines.push('/* === @keyframes === */');
    for (const kf of cssData.keyframes) {
      lines.push(kf);
      lines.push('');
    }
  }
  if (cssData.motionRules.length > 0) {
    lines.push('/* === Matched Motion, Transform & Sticky Rules === */');
    for (const rule of cssData.motionRules) {
      lines.push(rule);
      lines.push('');
    }
  }
  lines.push('/* === prefers-reduced-motion === */');
  if (cssData.reducedMotionRules.length > 0) {
    for (const rm of cssData.reducedMotionRules) {
      lines.push(rm);
      lines.push('');
    }
  } else {
    lines.push('@media (prefers-reduced-motion: reduce) {');
    lines.push('  *, *::before, *::after {');
    lines.push('    animation-duration: 0.01ms !important;');
    lines.push('    animation-iteration-count: 1 !important;');
    lines.push('    transition-duration: 0.01ms !important;');
    lines.push('    scroll-behavior: auto !important;');
    lines.push('  }');
    lines.push('}');
    lines.push('');
  }
  return lines.join('\n');
}

export function groupChoreography(rawAnimations, cssKeyframes) {
  // Build lookup of CSS @keyframes text by name
  const kfTextByName = new Map();
  for (const css of cssKeyframes || []) {
    const m = /@keyframes\s+([a-zA-Z0-9_-]+)/.exec(css);
    if (m && !kfTextByName.has(m[1])) kfTextByName.set(m[1], css);
  }

  const groups = new Map();
  for (const anim of rawAnimations || []) {
    // Skip meaningless scrollbar-color transitions
    if (anim.kind === 'CSSTransition' && anim.transitionProperty === 'scrollbar-color') continue;
    const key = anim.animationName
      ? `kf:${anim.animationName}`
      : `${anim.kind}:${anim.name}:${anim.duration}`;
    if (!groups.has(key)) {
      groups.set(key, {
        id: slugifyId(anim.animationName || anim.name || 'anim', 'anim'),
        name: anim.animationName || anim.name || 'waapi-animation',
        kind: anim.kind,
        duration_ms: typeof anim.duration === 'number' ? anim.duration : 600,
        easing: anim.easing || 'ease-out',
        iterations: anim.iterations ?? 1,
        fill: anim.fill || 'both',
        count: 0,
        delays_ms: [],
        sample_targets: [],
        keyframes: anim.keyframes || [],
        css_keyframes: anim.animationName ? (kfTextByName.get(anim.animationName) || null) : null,
      });
    }
    const g = groups.get(key);
    g.count += 1;
    const d = typeof anim.delay === 'number' ? Math.round(anim.delay) : 0;
    g.delays_ms.push(d);
    if (g.sample_targets.length < 4 && anim.target && !g.sample_targets.includes(anim.target)) {
      g.sample_targets.push(anim.target);
    }
    if ((!g.keyframes || g.keyframes.length === 0) && anim.keyframes && anim.keyframes.length > 0) {
      g.keyframes = anim.keyframes;
    }
  }

  // Also include prominent CSS @keyframes even if they finished before capture
  const skipNames = new Set(['scroll-shadow-line', 'scroll-shadow-line-y', 'fade-out']);
  for (const [name, css] of kfTextByName.entries()) {
    if (skipNames.has(name)) continue;
    if (!groups.has(`kf:${name}`)) {
      groups.set(`kf:${name}`, {
        id: slugifyId(name, 'kf'),
        name,
        kind: 'CSSKeyframes',
        duration_ms: /pulse|blink|spin|disco|shimmer|shine|plop|marquee|scroll/i.test(name) ? 1800 : 700,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        iterations: /pulse|blink|spin|disco|shimmer|shine|plop|marquee|scroll/i.test(name) ? 'infinite' : 1,
        fill: 'both',
        count: 1,
        delays_ms: [0],
        sample_targets: ['stylesheet @keyframes'],
        keyframes: [],
        css_keyframes: css,
      });
    }
  }

  const list = Array.from(groups.values()).map((g) => {
    const sortedUnique = Array.from(new Set(g.delays_ms)).sort((a, b) => a - b);
    let staggerMs = 0;
    if (sortedUnique.length >= 2) {
      const diffs = [];
      for (let i = 1; i < sortedUnique.length; i++) {
        const diff = sortedUnique[i] - sortedUnique[i - 1];
        if (diff > 0) diffs.push(diff);
      }
      if (diffs.length) {
        diffs.sort((a, b) => a - b);
        staggerMs = diffs[Math.floor(diffs.length / 2)];
      }
    }
    const isStaggered = g.count >= 3 && sortedUnique.length >= 2;
    const isLoop = g.iterations === 'infinite';
    const role = isStaggered
      ? 'staggered-choreography'
      : isLoop
        ? 'ambient-loop'
        : 'entrance-reveal';
    return {
      id: g.id,
      name: g.name,
      kind: g.kind,
      role,
      count: g.count,
      duration_ms: Math.min(Math.max(Number(g.duration_ms) || 500, 120), 12000),
      raw_duration_ms: g.duration_ms,
      easing: g.easing,
      iterations: g.iterations,
      fill: g.fill,
      stagger_ms: staggerMs,
      unique_delays_ms: sortedUnique.slice(0, 24),
      sample_targets: g.sample_targets,
      keyframes: g.keyframes.slice(0, 8),
      css_keyframes: g.css_keyframes,
    };
  });

  // Rank: staggered choreography first, then real live CSSAnimation/WAAPI entrances, then ambient loops, then stylesheet-only
  const score = (g) => {
    let s = 0;
    if (g.role === 'staggered-choreography') s += 100;
    if (g.kind === 'CSSAnimation' || g.kind === 'WAAPI') s += 40;
    if (g.role === 'entrance-reveal') s += 20;
    if (g.count > 1) s += Math.min(30, g.count * 2);
    if (g.css_keyframes || g.keyframes.length >= 2) s += 15;
    if (g.raw_duration_ms > 20000) s -= 25;
    return s;
  };
  list.sort((a, b) => score(b) - score(a));
  return list;
}

export function buildRealChoreographySandbox({ sourceUrl, hostLabel, choreographyGroups, cssData, transitions }) {
  const topGroups = choreographyGroups.slice(0, 8);
  const primaryStagger = topGroups.find((g) => g.role === 'staggered-choreography') || null;
  const entranceTracks = topGroups.filter((g) => g.role !== 'ambient-loop').slice(0, 5);
  const loopTracks = topGroups.filter((g) => g.role === 'ambient-loop').slice(0, 4);

  // Build CSS @keyframes block from real extracted keyframes
  const embeddedCssBlocks = [];
  const seenNames = new Set();
  for (const g of topGroups) {
    if (g.css_keyframes && !seenNames.has(g.name)) {
      seenNames.add(g.name);
      embeddedCssBlocks.push(g.css_keyframes);
    }
  }
  for (const rawKf of (cssData.keyframes || []).slice(0, 14)) {
    const m = /@keyframes\s+([a-zA-Z0-9_-]+)/.exec(rawKf);
    if (m && !seenNames.has(m[1])) {
      seenNames.add(m[1]);
      embeddedCssBlocks.push(rawKf);
    }
  }

  const primaryTransition = transitions[0] || { durationMs: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };
  const payload = {
    sourceUrl,
    hostLabel,
    primaryStagger,
    entranceTracks,
    loopTracks,
    allTracks: topGroups,
    primaryTransition,
    reducedMotionRulesCount: (cssData.reducedMotionRules || []).length,
  };

  return `<!doctype html>
<html lang="en" data-reduced-motion="false">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Real Choreography Sandbox · ${escapeHtml(hostLabel)}</title>
  <style>
    :root {
      --bg: #fafafa;
      --surface: #ffffff;
      --surface-2: #f4f4f5;
      --border: #e4e4e7;
      --border-strong: #d4d4d8;
      --ink: #18181b;
      --muted: #71717a;
      --accent: #18181b;
      --accent-blue: #2563eb;
      --accent-soft: #eff6ff;
      --speed: 1;
      --tr-dur: ${primaryTransition.durationMs}ms;
      --tr-ease: ${primaryTransition.easing};
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 13px;
      line-height: 1.45;
      -webkit-font-smoothing: antialiased;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      padding: 10px 14px;
      background: rgba(255, 255, 255, 0.94);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--border);
    }
    .btn {
      appearance: none;
      border: 1px solid var(--border-strong);
      background: var(--surface);
      color: var(--ink);
      border-radius: 6px;
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      transition: background 140ms ease, border-color 140ms ease, transform 120ms ease;
    }
    .btn:hover { background: var(--surface-2); }
    .btn:active { transform: scale(0.97); }
    .btn.is-primary {
      background: var(--ink);
      border-color: var(--ink);
      color: #ffffff;
    }
    .btn.is-active {
      background: var(--accent-soft);
      border-color: var(--accent-blue);
      color: var(--accent-blue);
    }
    .btn.is-warn {
      background: #fef3c7;
      border-color: #f59e0b;
      color: #92400e;
    }
    .seg {
      display: inline-flex;
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 7px;
      padding: 2px;
      gap: 2px;
    }
    .seg .btn { border: none; background: transparent; padding: 4px 8px; color: var(--muted); }
    .seg .btn.is-active { background: var(--surface); color: var(--ink); box-shadow: 0 1px 2px rgba(0,0,0,0.06); }
    .scrub-wrap {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex: 1 1 200px;
      min-width: 170px;
    }
    .scrub-label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--muted);
      white-space: nowrap;
    }
    input[type="range"] { flex: 1; accent-color: var(--ink); cursor: pointer; }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      color: var(--muted);
    }
    .stage {
      max-width: 1080px;
      margin: 0 auto;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .panel-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .panel-title { font-size: 12px; font-weight: 600; color: var(--ink); }
    .pill {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--surface-2);
      border: 1px solid var(--border);
      color: var(--muted);
    }

    /* Staggered Choreography Stage */
    .stagger-stage {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
      gap: 10px;
      padding: 16px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #111216;
      min-height: 164px;
      align-content: center;
    }
    .stagger-tile {
      height: 68px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: linear-gradient(155deg, rgba(255,255,255,0.12), rgba(255,255,255,0.03));
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 8px;
      color: #f4f4f5;
      will-change: transform, opacity;
    }
    .stagger-tile .idx {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10px;
      color: rgba(255,255,255,0.65);
    }
    .stagger-tile .delay-tag {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10px;
      color: #93c5fd;
    }

    /* Multi-Track Choreography Timeline */
    .tracks-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .track-row {
      display: grid;
      grid-template-columns: 185px 1fr 110px;
      align-items: center;
      gap: 12px;
      padding: 9px 10px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface);
      cursor: pointer;
      transition: border-color 140ms ease, background 140ms ease;
    }
    .track-row:hover { border-color: var(--border-strong); background: var(--surface-2); }
    @media (max-width: 640px) {
      .track-row { grid-template-columns: 1fr; }
    }
    .track-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .track-name {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      font-weight: 600;
      color: var(--ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .track-sub { font-size: 11px; color: var(--muted); }
    .track-lane {
      position: relative;
      height: 36px;
      border-radius: 6px;
      background: #14161b;
      border: 1px solid rgba(255,255,255,0.08);
      overflow: hidden;
      display: flex;
      align-items: center;
      padding: 0 12px;
      gap: 8px;
    }
    .track-specimen {
      height: 20px;
      min-width: 56px;
      padding: 0 10px;
      border-radius: 5px;
      background: linear-gradient(135deg, #e4e4e7, #a1a1aa);
      color: #09090b;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      will-change: transform, opacity;
    }
    .track-timing {
      text-align: right;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      color: var(--muted);
    }

    /* Tactile Transition Probe */
    .probe-row {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
    }
    .probe-card {
      flex: 1 1 160px;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface-2);
      cursor: pointer;
      user-select: none;
      transition: transform calc(var(--tr-dur) / var(--speed)) var(--tr-ease),
                  border-color calc(var(--tr-dur) / var(--speed)) var(--tr-ease),
                  background-color calc(var(--tr-dur) / var(--speed)) var(--tr-ease);
    }
    .probe-card:hover {
      transform: translateY(-2px);
      border-color: var(--ink);
      background: var(--surface);
    }
    .probe-card:active { transform: translateY(0) scale(0.98); }

    html[data-reduced-motion="true"] *,
    html[data-reduced-motion="true"] *::before,
    html[data-reduced-motion="true"] *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }

    /* Extracted @keyframes from ${escapeHtml(hostLabel)} */
${embeddedCssBlocks.join('\n\n')}
  </style>
</head>
<body>
  <div class="toolbar" role="toolbar" aria-label="Choreography Playback Controls">
    <button type="button" class="btn is-primary" id="btn-replay">Replay All</button>
    <button type="button" class="btn" id="btn-pause">Pause</button>
    <div class="seg" role="group" aria-label="Playback Speed">
      <button type="button" class="btn" data-speed="0.5">0.5x</button>
      <button type="button" class="btn is-active" data-speed="1">1x</button>
      <button type="button" class="btn" data-speed="2">2x</button>
    </div>
    <label class="scrub-wrap">
      <span class="scrub-label">Timeline</span>
      <input type="range" id="scrub" min="0" max="100" value="0" step="1" />
      <span class="mono" id="scrub-val">0% · 0ms</span>
    </label>
    <button type="button" class="btn" id="btn-reduced" aria-pressed="false">Reduced Motion: Off</button>
  </div>

  <main class="stage">
    <section class="panel" id="stagger-panel" style="display:none;">
      <div class="panel-head">
        <span class="panel-title" id="stagger-title">Staggered Entrance Choreography</span>
        <span class="pill" id="stagger-pill"></span>
      </div>
      <div class="stagger-stage" id="stagger-stage"></div>
      <div class="mono" id="stagger-meta"></div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <span class="panel-title">Extracted Live Animations &amp; Keyframes (${escapeHtml(hostLabel)})</span>
        <span class="pill" id="tracks-pill"></span>
      </div>
      <div class="tracks-list" id="tracks-list"></div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <span class="panel-title">Interactive Transition Probe</span>
        <span class="pill">${primaryTransition.durationMs}ms · ${escapeHtml(primaryTransition.easing)}</span>
      </div>
      <div class="probe-row">
        <div class="probe-card" tabindex="0"><strong>Hover Lift</strong><div class="mono">Extracted curve &amp; timing</div></div>
        <div class="probe-card" tabindex="0"><strong>Press Detent</strong><div class="mono">Click &amp; hold to feel response</div></div>
      </div>
    </section>
  </main>

  <script>
    (function () {
      const SPEC = ${safeJsonForScript(payload)};
      const root = document.documentElement;
      const btnReplay = document.getElementById('btn-replay');
      const btnPause = document.getElementById('btn-pause');
      const btnReduced = document.getElementById('btn-reduced');
      const speedBtns = Array.from(document.querySelectorAll('[data-speed]'));
      const scrub = document.getElementById('scrub');
      const scrubVal = document.getElementById('scrub-val');
      const staggerPanel = document.getElementById('stagger-panel');
      const staggerTitle = document.getElementById('stagger-title');
      const staggerPill = document.getElementById('stagger-pill');
      const staggerStage = document.getElementById('stagger-stage');
      const staggerMeta = document.getElementById('stagger-meta');
      const tracksList = document.getElementById('tracks-list');
      const tracksPill = document.getElementById('tracks-pill');

      let speed = 1;
      let reduced = false;
      let paused = false;
      let activeAnims = [];
      let totalTimelineMs = 1600;
      let rafId = null;

      function cleanKeyframes(kfs) {
        if (!Array.isArray(kfs) || kfs.length < 2) return null;
        const mapped = kfs.map((kf) => {
          const out = {};
          for (const [k, v] of Object.entries(kf)) {
            if (['offset', 'computedOffset', 'easing', 'composite'].includes(k)) {
              if (k === 'offset' && typeof v === 'number') out.offset = v;
              continue;
            }
            if (typeof v === 'string' || typeof v === 'number') out[k] = v;
          }
          return out;
        }).filter((o) => Object.keys(o).some((k) => k !== 'offset'));
        return mapped.length >= 2 ? mapped : null;
      }

      function animateSpecimen(el, track, delayMs) {
        const dur = Math.max(120, Math.min(track.duration_ms || 600, 6000));
        const iter = track.iterations === 'infinite' ? Infinity : (Number(track.iterations) || 1);
        const ease = (track.easing && !String(track.easing).startsWith('linear(')) ? track.easing : 'cubic-bezier(0.22, 1, 0.36, 1)';
        const waapiKfs = cleanKeyframes(track.keyframes);

        if (waapiKfs && typeof el.animate === 'function') {
          const anim = el.animate(waapiKfs, {
            duration: dur,
            delay: delayMs,
            easing: ease,
            iterations: iter,
            fill: 'both',
          });
          anim.playbackRate = speed;
          if (paused) anim.pause();
          activeAnims.push(anim);
          return dur + delayMs;
        }

        // Fallback to real extracted CSS @keyframes animation
        el.style.animation = 'none';
        void el.offsetWidth;
        const iterStr = iter === Infinity ? 'infinite' : String(iter);
        el.style.animation = track.name + ' ' + dur + 'ms ' + ease + ' ' + delayMs + 'ms ' + iterStr + ' both';
        const elAnims = el.getAnimations ? el.getAnimations() : [];
        for (const a of elAnims) {
          a.playbackRate = speed;
          if (paused) a.pause();
          activeAnims.push(a);
        }
        return dur + delayMs;
      }

      function buildStage() {
        activeAnims.forEach((a) => { try { a.cancel(); } catch {} });
        activeAnims = [];
        let maxEnd = 1200;

        // 1. Primary Staggered Choreography Stage (e.g. tileIn / hero-intro)
        if (SPEC.primaryStagger) {
          const g = SPEC.primaryStagger;
          staggerPanel.style.display = 'flex';
          staggerTitle.textContent = 'Staggered Choreography · ' + g.name;
          staggerPill.textContent = g.count + ' elements · +' + g.stagger_ms + 'ms stagger · ' + g.duration_ms + 'ms';
          staggerMeta.textContent = 'easing: ' + g.easing + ' | delays: ' + g.unique_delays_ms.slice(0, 8).map((d) => d + 'ms').join(', ') + (g.unique_delays_ms.length > 8 ? ' ...' : '');
          staggerStage.innerHTML = '';
          const delays = g.unique_delays_ms.length >= 2
            ? g.unique_delays_ms.slice(0, 12)
            : Array.from({ length: 8 }, (_, i) => i * (g.stagger_ms || 60));
          delays.forEach((d, idx) => {
            const tile = document.createElement('div');
            tile.className = 'stagger-tile';
            tile.innerHTML = '<span class="idx">#' + String(idx + 1).padStart(2, '0') + '</span><span class="delay-tag">+' + d + 'ms</span>';
            staggerStage.appendChild(tile);
            const end = animateSpecimen(tile, g, d);
            if (end > maxEnd && g.iterations !== 'infinite') maxEnd = end;
          });
        } else {
          staggerPanel.style.display = 'none';
        }

        // 2. All Extracted Live Tracks
        tracksList.innerHTML = '';
        const tracks = SPEC.allTracks || [];
        tracksPill.textContent = tracks.length + ' extracted tracks';
        if (!tracks.length) {
          const empty = document.createElement('div');
          empty.className = 'mono';
          empty.textContent = 'Transition-only surface (no @keyframes or WAAPI tracks active).';
          tracksList.appendChild(empty);
        } else {
          tracks.forEach((track) => {
            const row = document.createElement('div');
            row.className = 'track-row';
            row.title = 'Click to replay ' + track.name;

            const meta = document.createElement('div');
            meta.className = 'track-meta';
            const nm = document.createElement('div');
            nm.className = 'track-name';
            nm.textContent = track.name;
            const sub = document.createElement('div');
            sub.className = 'track-sub';
            sub.textContent = track.role + ' · ' + track.count + 'x · ' + track.kind;
            meta.appendChild(nm);
            meta.appendChild(sub);

            const lane = document.createElement('div');
            lane.className = 'track-lane';
            const specimenCount = track.role === 'staggered-choreography' ? Math.min(5, Math.max(3, track.unique_delays_ms.length)) : 1;
            const rowSpecimens = [];
            for (let i = 0; i < specimenCount; i++) {
              const sp = document.createElement('div');
              sp.className = 'track-specimen';
              sp.textContent = specimenCount > 1 ? ('+' + (track.unique_delays_ms[i] ?? i * (track.stagger_ms || 50)) + 'ms') : track.name.slice(0, 14);
              lane.appendChild(sp);
              rowSpecimens.push({ el: sp, delay: track.unique_delays_ms[i] ?? (i * (track.stagger_ms || 50)) });
            }

            const timing = document.createElement('div');
            timing.className = 'track-timing';
            timing.textContent = track.duration_ms + 'ms' + (track.iterations === 'infinite' ? ' · loop' : '');

            row.appendChild(meta);
            row.appendChild(lane);
            row.appendChild(timing);
            tracksList.appendChild(row);

            rowSpecimens.forEach(({ el, delay }) => {
              const end = animateSpecimen(el, track, delay);
              if (end > maxEnd && track.iterations !== 'infinite') maxEnd = end;
            });

            row.addEventListener('click', () => {
              rowSpecimens.forEach(({ el, delay }) => animateSpecimen(el, track, delay));
            });
          });
        }

        totalTimelineMs = Math.max(800, Math.min(maxEnd, 6000));
        startScrubTracker();
      }

      function startScrubTracker() {
        if (rafId) cancelAnimationFrame(rafId);
        const tick = () => {
          if (!paused && activeAnims.length > 0) {
            const sample = activeAnims.find((a) => typeof a.currentTime === 'number');
            if (sample && typeof sample.currentTime === 'number') {
              const ms = Math.min(totalTimelineMs, Math.max(0, Math.round(sample.currentTime)));
              const pct = Math.round((ms / totalTimelineMs) * 100);
              scrub.value = String(pct);
              scrubVal.textContent = pct + '% · ' + ms + 'ms';
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      }

      scrub.addEventListener('input', () => {
        const pct = Number(scrub.value);
        const ms = Math.round((pct / 100) * totalTimelineMs);
        scrubVal.textContent = pct + '% · ' + ms + 'ms';
        paused = true;
        btnPause.textContent = 'Play';
        activeAnims.forEach((a) => {
          try { a.pause(); a.currentTime = ms; } catch {}
        });
      });

      btnReplay.addEventListener('click', () => {
        paused = false;
        btnPause.textContent = 'Pause';
        buildStage();
      });

      btnPause.addEventListener('click', () => {
        paused = !paused;
        btnPause.textContent = paused ? 'Play' : 'Pause';
        activeAnims.forEach((a) => {
          try { paused ? a.pause() : a.play(); } catch {}
        });
      });

      speedBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          speed = Number(btn.getAttribute('data-speed')) || 1;
          root.style.setProperty('--speed', String(speed));
          speedBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
          activeAnims.forEach((a) => { try { a.playbackRate = speed; } catch {} });
        });
      });

      btnReduced.addEventListener('click', () => {
        reduced = !reduced;
        root.setAttribute('data-reduced-motion', String(reduced));
        btnReduced.setAttribute('aria-pressed', String(reduced));
        btnReduced.classList.toggle('is-warn', reduced);
        btnReduced.textContent = reduced ? 'Reduced Motion: On' : 'Reduced Motion: Off';
        if (reduced) {
          activeAnims.forEach((a) => { try { a.finish(); } catch {} });
        } else {
          buildStage();
        }
      });

      buildStage();
    })();
  </script>
</body>
</html>
`;
}

