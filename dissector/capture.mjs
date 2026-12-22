#!/usr/bin/env node
/**
 * Full-Page Dissection Capture Engine (v7 modular entry point).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  dismissCookieBanners,
  launchBrowser,
  loadPlaywright,
  parseArgs,
  slugifyId,
  stitchContactSheet,
} from './browser.mjs';
import {
  buildMotionCss,
  buildRealChoreographySandbox,
  groupChoreography,
} from './motion.mjs';

async function run() {
  const args = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(args.outDir);
  const mediaDir = path.join(outDir, 'media');
  const facetsDir = path.join(outDir, 'facets');
  const motionDir = path.join(facetsDir, 'motion');
  await mkdir(mediaDir, { recursive: true });
  await mkdir(motionDir, { recursive: true });

  const { chromium } = loadPlaywright();
  const browser = await launchBrowser(chromium);

  try {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();

    await page.goto(args.url, { waitUntil: 'domcontentloaded', timeout: args.timeout });
    // Brief pause to let initial entrance animations (hero-intro, tileIn) spin up while still running
    await page.waitForTimeout(350);

    const rawAnimations = [];
    const seenAnimKeys = new Set();
    const collectAnimations = async (stepLabel) => {
      const batch = await page.evaluate((step) => {
        const describeEl = (el) => {
          if (!el || el.nodeType !== 1) return 'document';
          const tag = el.tagName.toLowerCase();
          if (el.id) return `${tag}#${el.id}`;
          const cls = typeof el.className === 'string'
            ? el.className.trim().split(/\s+/).filter((c) => c && !c.includes(':') && !c.includes('[')).slice(0, 2)
            : [];
          return cls.length ? `${tag}.${cls.join('.')}` : tag;
        };
        const sanitizeKeyframes = (kfs) => {
          if (!Array.isArray(kfs)) return [];
          return kfs.slice(0, 10).map((kf) => {
            const clean = {};
            for (const [k, v] of Object.entries(kf)) {
              if (v === null || v === undefined) continue;
              if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') clean[k] = v;
            }
            return clean;
          });
        };
        let anims = [];
        try { anims = document.getAnimations({ subtree: true }); } catch {
          try { anims = document.getAnimations(); } catch {}
        }
        // Preserve up to 160 animations so sibling stagger delays (e.g. 96 tileIn) are captured accurately
        return anims.slice(0, 160).map((anim, idx) => {
          const effect = anim.effect;
          const targetEl = effect && 'target' in effect ? effect.target : null;
          const timing = effect && typeof effect.getTiming === 'function' ? effect.getTiming() : {};
          let kfs = [];
          try {
            if (effect && typeof effect.getKeyframes === 'function') kfs = sanitizeKeyframes(effect.getKeyframes());
          } catch {}
          const isCssAnim = typeof CSSAnimation !== 'undefined' && anim instanceof CSSAnimation;
          const isCssTrans = typeof CSSTransition !== 'undefined' && anim instanceof CSSTransition;
          const kind = isCssAnim ? 'CSSAnimation' : isCssTrans ? 'CSSTransition' : 'WAAPI';
          const animationName = isCssAnim ? anim.animationName : undefined;
          const transitionProperty = isCssTrans ? anim.transitionProperty : undefined;
          const name = animationName || transitionProperty || anim.id || 'waapi-animation';
          return {
            idx,
            kind,
            target: describeEl(targetEl),
            tag: targetEl && targetEl.tagName ? targetEl.tagName.toLowerCase() : 'document',
            name,
            animationName,
            transitionProperty,
            playState: anim.playState || 'unknown',
            duration: typeof timing.duration === 'number' ? Math.round(timing.duration) : String(timing.duration ?? 'auto'),
            easing: timing.easing || 'linear',
            delay: typeof timing.delay === 'number' ? Math.round(timing.delay) : 0,
            iterations: timing.iterations === Infinity ? 'infinite' : (timing.iterations ?? 1),
            fill: timing.fill || 'none',
            first_seen_step: step,
            keyframes: kfs,
          };
        });
      }, stepLabel);

      for (const item of batch) {
        // Keep distinct delays & distinct sibling instances for stagger detection
        const key = `${item.kind}|${item.name}|${item.delay}|${item.duration}|${item.target}|${item.idx}`;
        if (!seenAnimKeys.has(key)) {
          seenAnimKeys.add(key);
          const { idx: _idx, ...clean } = item;
          rawAnimations.push(clean);
        }
      }
    };

    await collectAnimations('initial-load');
    await page.waitForTimeout(1400);
    await dismissCookieBanners(page);
    await page.waitForTimeout(300);
    await collectAnimations('after-settle');

    // Scroll once through the page to trigger lazy-loaded sections & scroll-reveal animations
    const docHeightInitial = await page.evaluate(() => Math.max(
      document.body.scrollHeight,
      document.documentElement.scrollHeight,
      900
    ));
    const scanMaxY = Math.min(docHeightInitial, args.maxHeight);
    const motionFrames = [];
    const motionKeyframesMeta = [];
    const motionStepCount = 5;
    const motionSampleYs = new Set(
      Array.from({ length: motionStepCount }, (_, i) =>
        Math.round((Math.min(docHeightInitial - 900, 2800) * i) / (motionStepCount - 1))
      ).map((y) => Math.max(0, y))
    );

    for (let y = 0; y <= scanMaxY; y += 650) {
      await page.evaluate((pos) => window.scrollTo({ top: pos, behavior: 'instant' }), y);
      await page.waitForTimeout(320);
      await collectAnimations(`scroll-${y}`);
    }

    // Capture 5 motion scroll frames for contact sheet
    if (!args.skipMotion) {
      const ys = Array.from(motionSampleYs).sort((a, b) => a - b);
      while (ys.length < 3) ys.push(Math.min(scanMaxY, ys.length * 600));
      for (let i = 0; i < ys.length; i++) {
        const sy = ys[i];
        await page.evaluate((pos) => window.scrollTo({ top: pos, behavior: 'instant' }), sy);
        await page.waitForTimeout(350);
        await collectAnimations(`motion-step-${i}`);
        const fname = `motion-frame-${i}.jpg`;
        const fpath = path.join(mediaDir, fname);
        await page.screenshot({ path: fpath, type: 'jpeg', quality: 80 });
        const pct = ys.length > 1 ? Math.round((i / (ys.length - 1)) * 100) : 0;
        motionFrames.push({ path: fpath, label: `${pct}% · y=${sy}px` });
        motionKeyframesMeta.push({
          step: i,
          progress_pct: pct,
          file: `media/${fname}`,
          scrollY: sy,
        });
      }
    }

    // Return to top, wait for layout stability, dismiss any cookie banner again
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(500);
    await dismissCookieBanners(page);
    await page.waitForTimeout(250);

    // Measure final document height after lazy sections loaded
    const docMetrics = await page.evaluate(() => ({
      title: document.title || '',
      docHeight: Math.max(document.body.scrollHeight, document.documentElement.scrollHeight, 900),
      docWidth: document.documentElement.scrollWidth || 1440,
    }));
    const capturedHeight = Math.min(docMetrics.docHeight, args.maxHeight);

    // 1. Capture hero-desktop.jpg (1440x900)
    const heroImgPath = path.join(mediaDir, 'hero-desktop.jpg');
    await page.screenshot({ path: heroImgPath, type: 'jpeg', quality: 84 });

    // 2. Capture tall continuous full-desktop.jpg (1440 x capturedHeight)
    const fullImgPath = path.join(mediaDir, 'full-desktop.jpg');
    await page.screenshot({
      path: fullImgPath,
      type: 'jpeg',
      quality: 82,
      fullPage: true,
      clip: { x: 0, y: 0, width: 1440, height: capturedHeight },
    });

    // 3. Extract 1:1 pixel-aligned semantic bands & interactive controls from live DOM
    const domExtraction = await page.evaluate(({ maxH, pageUrl }) => {
      const normText = (s) => (s || '').replace(/\s+/g, ' ').trim();
      const isVisible = (el) => {
        if (!el || el.nodeType !== 1) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      const getPageBox = (el) => {
        const r = el.getBoundingClientRect();
        const x = Math.max(0, Math.round(r.left + window.scrollX));
        const y = Math.max(0, Math.round(r.top + window.scrollY));
        const width = Math.min(1440 - x, Math.round(r.width));
        const height = Math.round(r.height);
        return { x, y, width, height };
      };

      const candidates = [];
      const seen = new Set();
      const addCand = (el, hint = '') => {
        if (!el || seen.has(el) || !isVisible(el)) return;
        const box = getPageBox(el);
        const minH = hint === 'StickyBar' ? 36 : 60;
        if (box.y >= maxH || box.width < 300 || box.height < minH) return;
        // Skip full-page wrappers
        if (box.height > Math.max(maxH * 0.85, 2400) && el.children.length >= 3) return;
        seen.add(el);
        candidates.push({ el, box, hint });
      };

      // A. Top navigation bar (header, nav, or fixed top bar div)
      const topBarCandidates = [
        ...Array.from(document.querySelectorAll('header, nav')),
        ...Array.from(document.querySelectorAll('body > div, body > div > div, body > div > header')).filter((el) => {
          const cs = getComputedStyle(el);
          return cs.position === 'fixed' || cs.position === 'sticky';
        }),
      ];
      for (const el of topBarCandidates) {
        if (!isVisible(el)) continue;
        const b = getPageBox(el);
        if (b.y <= 140 && b.height >= 36 && b.height <= 140 && b.width >= 600) {
          addCand(el, 'StickyBar');
          break;
        }
      }

      // B. Recursive band collector for main / body wrapper trees (handles both <section> and Next.js <div> stacks)
      const collectBandsFromContainer = (container, depth = 0) => {
        if (!container || depth > 5) return;
        const kids = Array.from(container.children).filter((c) => {
          const tag = c.tagName;
          if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'LINK', 'META'].includes(tag)) return false;
          return isVisible(c);
        });
        if (kids.length === 0) return;

        // Unwrap single-child wrappers
        if (kids.length === 1 && !['SECTION', 'FOOTER', 'HEADER', 'ARTICLE'].includes(kids[0].tagName)) {
          collectBandsFromContainer(kids[0], depth + 1);
          return;
        }

        for (const kid of kids) {
          const tag = kid.tagName;
          const b = getPageBox(kid);
          if (b.y >= maxH) continue;
          if (tag === 'HEADER' && b.height <= 160) { addCand(kid, 'StickyBar'); continue; }
          if (tag === 'FOOTER') { addCand(kid, 'FooterBand'); continue; }
          if (tag === 'SECTION' || tag === 'ARTICLE') {
            if (b.height >= 60 && b.width >= 300) {
              // If a giant section wraps multiple sub-sections, descend
              const innerSections = Array.from(kid.children).filter((c) => c.tagName === 'SECTION' && isVisible(c));
              if (innerSections.length >= 2) {
                collectBandsFromContainer(kid, depth + 1);
              } else {
                addCand(kid, '');
              }
            }
            continue;
          }
          // For DIV / MAIN containers: if very tall and contains multiple vertical children, descend
          const visibleBlockKids = Array.from(kid.children).filter((c) => {
            if (!isVisible(c)) return false;
            const cb = getPageBox(c);
            return cb.width >= 300 && cb.height >= 60;
          });
          const verticalSpread = visibleBlockKids.length >= 2
            ? (getPageBox(visibleBlockKids[visibleBlockKids.length - 1]).y - getPageBox(visibleBlockKids[0]).y)
            : 0;
          if (tag === 'MAIN' || (b.height > 1500 && visibleBlockKids.length >= 2 && verticalSpread > 300)) {
            collectBandsFromContainer(kid, depth + 1);
          } else if (b.height >= 60 && b.width >= 300) {
            addCand(kid, '');
          }
        }
      };

      const mainEl = document.querySelector('main');
      if (mainEl && isVisible(mainEl) && getPageBox(mainEl).height >= 400) {
        collectBandsFromContainer(mainEl, 0);
      } else {
        collectBandsFromContainer(document.body, 0);
      }

      // Ensure <footer> is captured if within maxH
      const footerEl = document.querySelector('footer');
      if (footerEl && isVisible(footerEl)) addCand(footerEl, 'FooterBand');

      // Sort by y ascending and prune strongly overlapping duplicates
      candidates.sort((a, b) => a.box.y - b.box.y || b.box.width - a.box.width);
      const bands = [];
      for (const c of candidates) {
        const dup = bands.find((kept) => {
          if (kept.el.contains(c.el) || c.el.contains(kept.el)) {
            const overlapTop = Math.max(kept.box.y, c.box.y);
            const overlapBot = Math.min(kept.box.y + kept.box.height, c.box.y + c.box.height);
            const overlap = Math.max(0, overlapBot - overlapTop);
            const minH = Math.max(1, Math.min(kept.box.height, c.box.height));
            return overlap / minH > 0.72;
          }
          return false;
        });
        if (!dup) bands.push(c);
      }

      // Classify each band and extract up to 6 key interactive/structural child nodes with exact bbox
      const classifyBand = (el, box, hint, idx) => {
        if (hint === 'StickyBar') return 'StickyBar';
        if (hint === 'FooterBand' || el.tagName === 'FOOTER') return 'FooterBand';
        const idCls = `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''}`.toLowerCase();
        const heading = normText(el.querySelector('h1, h2, h3')?.innerText || '').toLowerCase();
        if (el.querySelector('table') || /compar|matrix|vs\b/.test(idCls) || /compar|vs\b|对比/.test(heading)) {
          return 'ComparisonMatrix';
        }
        // Check for multi-column grid (BentoGrid)
        const grids = [el, ...Array.from(el.querySelectorAll('div, ul')).slice(0, 20)];
        for (const g of grids) {
          const cs = getComputedStyle(g);
          if (cs.display === 'grid' || cs.display === 'inline-grid') {
            const cols = cs.gridTemplateColumns.split(' ').filter((t) => t && t !== 'none' && !t.startsWith('0px')).length;
            if (cols >= 3) return 'BentoGrid';
            if (cols === 2 && g.children.length >= 4) return 'BentoGrid';
          }
        }
        // Check for 2-column horizontal split (SplitStage)
        const directVisible = Array.from(el.children).filter((c) => isVisible(c));
        const splitTarget = directVisible.length === 1 ? Array.from(directVisible[0].children).filter((c) => isVisible(c)) : directVisible;
        if (splitTarget.length === 2) {
          const b0 = getPageBox(splitTarget[0]);
          const b1 = getPageBox(splitTarget[1]);
          if (b0.width >= 260 && b1.width >= 260 && Math.abs(b0.y - b1.y) < 160 && Math.abs(b0.x - b1.x) > 200) {
            return 'SplitStage';
          }
        }
        if (idx === 1 && box.y < 300 && el.querySelector('h1') && el.querySelector('video, canvas, img')) {
          return 'SplitStage';
        }
        return 'StackSection';
      };

      const extractedBands = bands.slice(0, 18).map((item, idx) => {
        const { el, box, hint } = item;
        const clampedH = Math.max(40, Math.min(box.height, maxH - box.y));
        const bandBox = { x: box.x, y: box.y, width: box.width, height: clampedH };
        const type = classifyBand(el, bandBox, hint, idx);
        const headingEl = el.querySelector('h1, h2, h3');
        const headingText = normText(headingEl?.innerText || headingEl?.textContent || '').slice(0, 80);
        const domId = el.id || '';
        const bandRole = type === 'StickyBar'
          ? 'global-navigation'
          : type === 'FooterBand'
            ? 'global-footer'
            : idx <= 1 && el.querySelector('h1')
              ? 'hero-opening'
              : type === 'ComparisonMatrix'
                ? 'proof-comparison'
                : type === 'BentoGrid'
                  ? 'feature-bento'
                  : 'content-section';

        const children = [];
        const usedBoxes = [];
        const overlapsUsed = (b) => usedBoxes.some((u) => {
          const ox = Math.max(0, Math.min(u.x + u.width, b.x + b.width) - Math.max(u.x, b.x));
          const oy = Math.max(0, Math.min(u.y + u.height, b.y + b.height) - Math.max(u.y, b.y));
          const area = Math.max(1, Math.min(u.width * u.height, b.width * b.height));
          return (ox * oy) / area > 0.6;
        });

        const pushChild = (node) => {
          if (children.length >= 6) return;
          if (!node.bbox || node.bbox.y >= maxH || node.bbox.width < 20 || node.bbox.height < 16) return;
          if (node.bbox.y > bandBox.y + bandBox.height + 16 || node.bbox.y + node.bbox.height < bandBox.y - 16) return;
          if (overlapsUsed(node.bbox)) return;
          usedBoxes.push(node.bbox);
          children.push(node);
        };

        // 1. Tablist
        const tablist = el.querySelector('[role="tablist"]');
        if (tablist && isVisible(tablist)) {
          const tb = getPageBox(tablist);
          const tabs = tablist.querySelectorAll('[role="tab"], button').length;
          pushChild({
            kind: 'TabBar',
            role: 'tab-switcher',
            label: `Tab Bar (${tabs || 2} tabs)`,
            bbox: { x: tb.x, y: tb.y, width: tb.width, height: Math.min(tb.height, maxH - tb.y) },
            props: { count: Math.max(2, tabs), orientation: 'horizontal' },
            raw_target: null,
          });
        }

        // 2. Code stage (<pre>)
        const preEl = el.querySelector('pre');
        if (preEl && isVisible(preEl)) {
          const pb = getPageBox(preEl);
          if (pb.width >= 200 && pb.height >= 60) {
            pushChild({
              kind: 'CodeStage',
              role: 'code-viewer',
              label: 'Code Stage',
              bbox: { x: pb.x, y: pb.y, width: pb.width, height: Math.min(pb.height, maxH - pb.y) },
            });
          }
        }

        // 3. Media showcase (video, canvas, iframe, or prominent img)
        const mediaEl = el.querySelector('video, canvas, iframe') ||
          Array.from(el.querySelectorAll('img')).find((img) => {
            if (!isVisible(img)) return false;
            const ib = getPageBox(img);
            return ib.width >= 260 && ib.height >= 150;
          });
        if (mediaEl && isVisible(mediaEl)) {
          const mb = getPageBox(mediaEl);
          if (mb.width >= 200 && mb.height >= 120) {
            pushChild({
              kind: 'MediaShowcase',
              role: `${mediaEl.tagName.toLowerCase()}-showcase`,
              label: `${mediaEl.tagName.toUpperCase()} Visual Anchor`,
              bbox: { x: mb.x, y: mb.y, width: mb.width, height: Math.min(mb.height, maxH - mb.y) },
            });
          }
        }

        // 4. Primary heading ContentBlock
        if (headingEl && isVisible(headingEl) && headingText) {
          const hb = getPageBox(headingEl);
          pushChild({
            kind: 'ContentBlock',
            role: headingEl.tagName === 'H1' ? 'hero-headline' : 'section-heading',
            label: headingText.slice(0, 64),
            bbox: { x: hb.x, y: hb.y, width: hb.width, height: Math.min(hb.height, maxH - hb.y) },
          });
        }

        // 5. Key interactive actions (a, button)
        const controls = Array.from(el.querySelectorAll('a, button')).filter((c) => {
          if (!isVisible(c)) return false;
          if (c.getAttribute('role') === 'tab') return false;
          const txt = normText(c.innerText || c.textContent || c.getAttribute('aria-label') || '');
          if (!txt || txt.length > 42) return false;
          const cb = getPageBox(c);
          return cb.width >= 28 && cb.height >= 20 && cb.y < maxH;
        });
        for (const ctrl of controls) {
          if (children.length >= 6) break;
          const cb = getPageBox(ctrl);
          const txt = normText(ctrl.innerText || ctrl.textContent || ctrl.getAttribute('aria-label') || '');
          const href = ctrl.tagName === 'A' ? (ctrl.getAttribute('href') || '') : '';
          const ariaControls = ctrl.getAttribute('aria-controls') || '';
          const isCopy = /copy|复制/i.test(txt) || /copy/i.test(ctrl.getAttribute('aria-label') || '');
          pushChild({
            kind: 'Action',
            role: type === 'StickyBar' ? 'nav-action' : 'interactive-action',
            label: txt,
            bbox: { x: cb.x, y: cb.y, width: cb.width, height: Math.min(cb.height, maxH - cb.y) },
            href,
            ariaControls,
            isCopy,
          });
        }

        return {
          domId,
          type,
          role: bandRole,
          heading: headingText,
          bbox: bandBox,
          children,
          approxWords: normText(el.innerText || '').split(' ').filter(Boolean).length,
        };
      });

      // Extract global typography & palette summary for metadata
      const bodyCs = getComputedStyle(document.body);
      const h1El = document.querySelector('h1');
      const h1Cs = h1El ? getComputedStyle(h1El) : null;
      const allLinks = Array.from(document.querySelectorAll('header a, nav a')).slice(0, 12).map((a) => ({
        text: normText(a.innerText || a.textContent),
        href: a.getAttribute('href') || '',
      })).filter((l) => l.text);

      const heroCtas = Array.from(document.querySelectorAll('a, button')).filter((el) => {
        if (!isVisible(el)) return false;
        const b = getPageBox(el);
        const txt = normText(el.innerText || el.textContent);
        return b.y >= 120 && b.y <= 900 && b.width >= 60 && b.height >= 28 && txt && txt.length <= 36;
      }).slice(0, 8).map((el) => ({
        tag: el.tagName.toLowerCase(),
        text: normText(el.innerText || el.textContent),
        href: el.getAttribute('href') || null,
        y: getPageBox(el).y,
      }));

      return {
        url: pageUrl,
        bands: extractedBands,
        nav_links: allLinks,
        hero_ctas: heroCtas,
        h1: h1El ? normText(h1El.innerText || h1El.textContent) : '',
        h1_style: h1Cs ? {
          font_family: h1Cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
          font_size: h1Cs.fontSize,
          font_weight: h1Cs.fontWeight,
          color: h1Cs.color,
        } : null,
        body_style: {
          bg: bodyCs.backgroundColor,
          color: bodyCs.color,
          font_family: bodyCs.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
          font_size: bodyCs.fontSize,
        },
      };
    }, { maxH: capturedHeight, pageUrl: args.url });

    // 4. Extract CSS @keyframes, motion rules, and reduced-motion rules
    const detectedAnimNames = Array.from(new Set(rawAnimations.map((a) => a.animationName).filter(Boolean)));
    const cssData = await page.evaluate((animNames) => {
      const keyframesOut = [];
      const keyframesSeen = new Set();
      const motionRulesOut = [];
      const motionRulesSeen = new Set();
      const reducedMotionOut = [];
      const reducedMotionSeen = new Set();
      const transitionsOut = [];

      const walkRules = (ruleList) => {
        if (!ruleList) return;
        for (const rule of Array.from(ruleList)) {
          if (rule.type === 7 || rule.constructor?.name === 'CSSKeyframesRule') {
            const name = rule.name || '';
            if (!keyframesSeen.has(name) && (animNames.includes(name) || keyframesOut.length < 32)) {
              keyframesSeen.add(name);
              keyframesOut.push(rule.cssText);
            }
            continue;
          }
          if (rule.type === 4 || rule.constructor?.name === 'CSSMediaRule') {
            const cond = rule.conditionText || rule.media?.mediaText || '';
            if (cond.includes('prefers-reduced-motion')) {
              const txt = rule.cssText;
              if (!reducedMotionSeen.has(txt)) {
                reducedMotionSeen.add(txt);
                reducedMotionOut.push(txt);
              }
              continue;
            }
            walkRules(rule.cssRules);
            continue;
          }
          if (rule.cssRules && rule.cssRules.length > 0 && rule.type !== 1) {
            walkRules(rule.cssRules);
            continue;
          }
          if (rule.type === 1 && rule.style) {
            const ct = rule.style.cssText || '';
            if (/\b(animation|transition|transform)\b/i.test(ct) && motionRulesOut.length < 60) {
              const txt = rule.cssText;
              if (!motionRulesSeen.has(txt)) {
                motionRulesSeen.add(txt);
                motionRulesOut.push(txt);
              }
            }
          }
        }
      };

      for (const sheet of Array.from(document.styleSheets)) {
        try { walkRules(sheet.cssRules); } catch {}
      }

      // Sample computed transitions on interactive controls
      const seenTr = new Set();
      for (const el of Array.from(document.querySelectorAll('a, button')).slice(0, 40)) {
        const cs = getComputedStyle(el);
        if (cs.transitionDuration && cs.transitionDuration !== '0s') {
          const durRaw = cs.transitionDuration.split(',')[0].trim();
          const easeMatch = cs.transitionTimingFunction.match(/cubic-bezier\([^)]+\)|steps\([^)]+\)|[a-z-]+/i);
          const ease = easeMatch ? easeMatch[0].trim() : 'cubic-bezier(0.22, 1, 0.36, 1)';
          const ms = durRaw.endsWith('ms') ? parseFloat(durRaw) : parseFloat(durRaw) * 1000;
          if (Number.isFinite(ms) && ms >= 80 && ms <= 800) {
            const key = `${Math.round(ms)}|${ease}`;
            if (!seenTr.has(key)) {
              seenTr.add(key);
              transitionsOut.push({ durationMs: Math.round(ms), easing: ease });
            }
          }
        }
      }

      return {
        keyframes: keyframesOut,
        motionRules: motionRulesOut,
        reducedMotionRules: reducedMotionOut,
        transitions: transitionsOut.slice(0, 6),
      };
    }, detectedAnimNames);

    await ctx.close();

    // Assemble valid PageBlueprint JSON with exact 1:1 bbox coordinates
    const usedIds = new Set(['page-root']);
    const allocId = (base) => {
      const clean = slugifyId(base, 'band');
      if (!usedIds.has(clean)) { usedIds.add(clean); return clean; }
      let n = 2;
      while (usedIds.has(`${clean}-${n}`)) n++;
      const next = `${clean}-${n}`;
      usedIds.add(next);
      return next;
    };

    // First pass: assign band IDs so internal #anchor links can resolve accurately
    const domIdToBandId = new Map();
    const bandShells = domExtraction.bands.map((b, idx) => {
      const preferred = b.domId
        ? b.domId
        : b.type === 'StickyBar'
          ? 'top-nav'
          : b.type === 'FooterBand'
            ? 'site-footer'
            : b.role === 'hero-opening'
              ? 'hero-stage'
              : (b.heading ? `band-${idx + 1}-${slugifyId(b.heading, 'section')}` : `band-${idx + 1}-${b.type.toLowerCase()}`);
      const id = allocId(preferred);
      if (b.domId) domIdToBandId.set(b.domId, id);
      return { ...b, id };
    });

    const navigationGraph = [];
    const navEdgeSeen = new Set();
    const addNavEdge = (from, to, intent, label) => {
      const k = `${from}|${to}|${intent}`;
      if (navEdgeSeen.has(k)) return;
      navEdgeSeen.add(k);
      navigationGraph.push({ from, to, intent, label });
    };

    const rootChildren = bandShells.map((band, bIdx) => {
      const bandLabel = band.heading
        ? band.heading
        : band.type === 'StickyBar'
          ? 'Sticky Top Navigation Bar'
          : band.type === 'FooterBand'
            ? 'Global Footer Band'
            : `Band ${bIdx + 1} (${band.type})`;

      const childNodes = [];
      let stageTargetId = null;

      // First create non-tab children so TabBar can link to a sibling stage if present
      const prepared = band.children.map((ch, cIdx) => {
        const cid = allocId(`${band.id}-${slugifyId(ch.label || ch.kind, `el-${cIdx + 1}`)}`);
        if (!stageTargetId && (ch.kind === 'CodeStage' || ch.kind === 'MediaShowcase')) {
          stageTargetId = cid;
        }
        return { ...ch, id: cid };
      });

      for (const ch of prepared) {
        const node = {
          id: ch.id,
          type: ch.kind,
          role: ch.role,
          label: ch.label,
          bbox: ch.bbox,
        };
        if (ch.props && Object.keys(ch.props).length > 0) {
          node.props = { ...ch.props };
        }
        if (ch.kind === 'TabBar') {
          const targetId = stageTargetId || band.id;
          node.props = { ...(node.props || {}), linkedTo: targetId };
          node.interactions = [{
            trigger: 'click',
            intent: 'switch_tab',
            target: `#${targetId}`,
            label: `Switch view in ${bandLabel.slice(0, 36)}`,
          }];
          addNavEdge(ch.id, `#${targetId}`, 'switch_tab', node.interactions[0].label);
        } else if (ch.kind === 'Action') {
          let intent = 'navigate';
          let target = ch.href || '/';
          if (ch.isCopy) {
            intent = 'copy';
            target = `#${ch.id}`;
          } else if (ch.href && ch.href.startsWith('#')) {
            const rawAnchor = ch.href.slice(1);
            const mapped = domIdToBandId.get(rawAnchor);
            if (mapped) {
              intent = 'scroll_to';
              target = `#${mapped}`;
            } else {
              intent = 'navigate';
              target = `/${ch.href}`;
            }
          } else if (!ch.href) {
            intent = 'scroll_to';
            target = `#${band.id}`;
          }
          node.interactions = [{
            trigger: 'click',
            intent,
            target,
            label: ch.label,
          }];
          addNavEdge(ch.id, target, intent, ch.label);
        }
        childNodes.push(node);
      }

      const bandNode = {
        id: band.id,
        type: band.type,
        role: band.role,
        label: bandLabel,
        bbox: band.bbox,
      };
      if (band.type === 'StickyBar') bandNode.props = { sticky: true };
      if (childNodes.length > 0) bandNode.children = childNodes;
      return bandNode;
    });

    const hostLabel = new URL(args.url).hostname.replace(/^www\./, '');
    const layoutBlueprint = {
      schema_version: 1,
      id: args.id,
      source_url: args.url,
      surface_archetype: 'product-launch-site',
      title: `${docMetrics.title || hostLabel} · 1:1 Dissection Blueprint`,
      layout_summary: `${rootChildren.length}-band 1:1 coordinate-bound layout (${1440}x${capturedHeight}px): ` +
        rootChildren.slice(0, 6).map((b) => `${b.type}(${b.label.slice(0, 24)})`).join(' -> ') +
        (rootChildren.length > 6 ? ` -> +${rootChildren.length - 6} bands` : ''),
      canvas: {
        width: 1440,
        height: capturedHeight,
        full_image: 'media/full-desktop.jpg',
        hero_image: 'media/hero-desktop.jpg',
      },
      navigation_graph: navigationGraph,
      root: {
        id: 'page-root',
        role: 'page',
        label: docMetrics.title || hostLabel,
        children: rootChildren,
      },
    };

    const layoutPath = path.join(facetsDir, 'layout.json');
    await writeFile(layoutPath, JSON.stringify(layoutBlueprint, null, 2) + '\n', 'utf8');

    // 5. Build Real Choreography Motion Sandbox + motion.css + spec.json
    let motionSummary = null;
    if (!args.skipMotion) {
      const choreographyGroups = groupChoreography(rawAnimations, cssData.keyframes);
      const motionCss = buildMotionCss({ sourceUrl: args.url, cssData });
      const sandboxHtml = buildRealChoreographySandbox({
        sourceUrl: args.url,
        hostLabel,
        choreographyGroups,
        cssData,
        transitions: cssData.transitions,
      });

      const contactSheetPath = path.join(mediaDir, 'motion-contact-sheet.jpg');
      await Promise.all([
        writeFile(path.join(motionDir, 'motion.css'), motionCss, 'utf8'),
        writeFile(path.join(motionDir, 'sandbox.html'), sandboxHtml, 'utf8'),
        stitchContactSheet(browser, motionFrames, contactSheetPath),
      ]);

      const motionSpec = {
        schema_version: 1,
        source_url: args.url,
        mode: 'choreography',
        captured_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
        contact_sheet: 'media/motion-contact-sheet.jpg',
        css_file: 'motion.css',
        sandbox_file: 'sandbox.html',
        reduced_motion_rules_detected: cssData.reducedMotionRules.length,
        css_stats: {
          keyframes_count: cssData.keyframes.length,
          motion_rules_count: cssData.motionRules.length,
          reduced_motion_blocks_count: cssData.reducedMotionRules.length,
        },
        choreography_groups: choreographyGroups.slice(0, 12),
        animations_detected: rawAnimations.slice(0, 80),
        style_diffs: [],
        keyframes: motionKeyframesMeta,
      };
      await writeFile(path.join(motionDir, 'spec.json'), JSON.stringify(motionSpec, null, 2) + '\n', 'utf8');
      motionSummary = {
        raw_animations: rawAnimations.length,
        choreography_groups: choreographyGroups.slice(0, 6).map((g) => ({
          name: g.name,
          role: g.role,
          count: g.count,
          duration_ms: g.duration_ms,
          stagger_ms: g.stagger_ms,
        })),
        keyframes_css: cssData.keyframes.length,
        reduced_motion_rules: cssData.reducedMotionRules.length,
      };
    }

    console.log(JSON.stringify({
      ok: true,
      id: args.id,
      url: args.url,
      title: docMetrics.title,
      doc_height: docMetrics.docHeight,
      captured_height: capturedHeight,
      bands_count: rootChildren.length,
      nav_edges_count: navigationGraph.length,
      h1: domExtraction.h1,
      h1_style: domExtraction.h1_style,
      body_style: domExtraction.body_style,
      nav_links: domExtraction.nav_links,
      hero_ctas: domExtraction.hero_ctas,
      motion: motionSummary,
    }, null, 2));
  } finally {
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((err) => {
    console.error(`capture_dissection failed: ${err.stack || err.message}`);
    process.exit(1);
  });
}
