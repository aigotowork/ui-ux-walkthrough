import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { ATLAS_MODES, COMPARE_SCENARIOS, EVIDENCE_FRAME_YAML, QUICKSTART_TABS } from '../src/content/i18n.ts';

const base = process.env.SITE_URL ?? 'http://127.0.0.1:8807';
const lan = process.env.LAN_URL ?? 'http://192.168.10.10:8806';
const out = process.env.SITE_SHOTS;
if (out) await mkdir(out, { recursive: true });
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const browser = await chromium.launch({ channel: 'chrome' });
const viewport = width => ({ viewport: { width, height: width < 500 ? 844 : 900 }, hasTouch: width < 500 });

async function staticAccess() {
  await Promise.all(Object.entries({
    'robots.txt': /text\/plain/,
    'sitemap.xml': /xml/,
    'llms.txt': /text\/plain/,
    'llms-full.txt': /text\/plain/,
    'demo/atlas-data.json': /json/,
    'demo/screens/f03-meta-panel.png': /image\/png/,
    'demo/screens/f03-meta-panel-fixed.png': /image\/png/,
    'unknown-asset.dat': null,
  }).map(async ([name, type]) => {
    const response = await fetch(`${base}/${name}`);
    check(
      type ? response.ok && type.test(response.headers.get('content-type') || '') : response.status === 404,
      `${name}: ${response.status} ${response.headers.get('content-type')}`,
    );
  }));
  for (const path of ['/', '/zh/']) {
    const page = await browser.newPage({ javaScriptEnabled: false, ...viewport(1440) });
    try {
      await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' });
      check(await page.locator('h1').isVisible(), `${path} no-js h1`);
      check(await page.locator('#compare-panel').isVisible(), `${path} no-js compare`);
      check(await page.locator('.before-after-grid img').count() === 2, `${path} no-js screenshots`);
      check(await page.locator('.copy-btn:visible').count() === 0, `${path} no-js copy hidden`);
    } finally {
      await page.close();
    }
  }
}

async function copy(page, section, expected) {
  const panel = page.locator(`#${section}`);
  const button = panel.locator('.term-box .copy-btn:visible, .yaml-sheet .copy-btn:visible').first();
  await button.click();
  await panel.locator('.copy-btn.copied:visible').waitFor();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(clip, expected, `${section} clipboard mismatch`);
  return clip;
}

async function journey(width, locale) {
  const label = `${width}-${locale}`;
  const ok = (cond, msg) => check(cond, `${label}: ${msg}`);
  const context = await browser.newContext({
    ...viewport(width),
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', err => ok(false, `pageerror: ${err.message}`));
  page.on('response', res => { if (res.status() >= 400) ok(false, `${res.status()} ${res.url()}`); });

  const find = sel => page.locator(sel);
  const shot = async name => {
    if (out && [1440, 390].includes(width)) {
      await page.screenshot({ path: `${out}/${label}-${name}.jpg`, quality: 86 });
    }
  };
  const noOverflow = async id => {
    const bad = await page.evaluate(() => {
      const els = [document.documentElement, ...document.querySelectorAll('.compare-col, .term-pre, .section-title, .atlas-frame, .header-inner')];
      return els.filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => [el.className, el.scrollWidth - el.clientWidth]);
    });
    ok(!bad.length, `${id} overflow ${JSON.stringify(bad)}`);
  };
  const visit = async id => {
    await find('#' + id).evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
    await page.waitForTimeout(350);
    await noOverflow(id);
    await shot(id);
  };

  try {
    await page.goto(`${base}${locale === 'zh' ? '/zh/' : '/'}`, { waitUntil: 'networkidle' });
    await shot('hero');
    await noOverflow('hero');
    ok(await find('#hero-specimen-img').evaluate(el => el.complete && el.naturalWidth > 0), 'hero specimen decoded');
    await find('[data-hero-mode="after"]').click();
    ok((await find('#hero-specimen-img').getAttribute('src')).includes('f03-meta-panel-fixed.png'), 'hero toggle after');
    ok(await find('#hero-specimen-hotspot').isHidden(), 'hero hotspot hidden after fix');
    await find('[data-hero-mode="before"]').click();

    // 01 Comparison scenarios
    await visit('compare');
    for (const sc of COMPARE_SCENARIOS) {
      await find(`[data-scenario="${sc.id}"]`).click();
      assert.equal(await find(`#sc-${sc.id}`).getAttribute('aria-selected'), 'true');
    }
    await find('[data-scenario="metadata"]').click();

    // 02 Evidence before/after + YAML drawer
    await visit('evidence');
    ok(await page.evaluate(() => [...document.querySelectorAll('#evidence img')].every(i => i.complete && i.naturalWidth > 0)), 'evidence screenshots decoded');
    await find('.yaml-drawer summary').click();
    await copy(page, 'evidence', EVIDENCE_FRAME_YAML);

    // 03 Clean-room
    await visit('cleanroom');
    for (const row of await find('.stage-row').all()) {
      if (await row.getAttribute('aria-expanded') !== 'true') await row.click();
      ok(await row.getAttribute('aria-expanded') === 'true', 'stage expand');
    }

    // 04 Live Atlas iframe
    await visit('atlas');
    const atlasFrame = page.frameLocator('#atlas-iframe');
    await atlasFrame.locator('#appTitle', { hasText: 'Field Notes' }).waitFor({ state: 'attached' });
    ok(await atlasFrame.locator('.topbar').isHidden(), 'embed hides inner topbar (no double chrome)');
    await atlasFrame.locator('.shot-stage-wrap img').first().waitFor({ state: 'visible' });
    for (const mode of ATLAS_MODES) {
      await find(`[data-mode="${mode.id}"]`).click();
      const src = await find('#atlas-iframe').getAttribute('src');
      assert.ok(src.includes(mode.hash), `atlas iframe hash ${mode.id}`);
      assert.ok(src.includes(`lang=${locale}`), `atlas iframe lang ${locale}`);
      if (mode.id === 'diff') {
        await page.waitForTimeout(350);
        const diffText = await atlasFrame.locator('#paneAudit').innerText();
        ok(!diffText.includes('HTTP 404') && !diffText.includes('请求失败'), `atlas diff error: ${diffText.slice(0, 120)}`);
        if (locale === 'en') ok(!diffText.includes('语义对照请求失败'), 'en atlas diff');
      }
    }
    await page.waitForTimeout(250);
    await shot('atlas');

    // 05 Quick Start tabs + launch link
    await visit('quickstart');
    for (const tab of QUICKSTART_TABS) {
      await find(`[data-tab="${tab.id}"]`).click();
      await copy(page, 'quickstart', tab.code[locale]);
      await noOverflow(tab.id);
    }
    const launch = find('[data-ux-id="atlas.launch.local"]');
    const dest = new URL(await launch.getAttribute('href'));
    assert.equal(dest.searchParams.get('qs'), 'example');
    await launch.click();
    await page.waitForURL(u => u.hash === '#quickstart' && u.searchParams.get('qs') === 'example');
    await find('#term-example:visible').waitFor();

    // 06 License & footer
    await visit('license');
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await shot('footer');

    console.log(`${label} completed`);
  } finally {
    await context.close();
  }
}

async function fallback(width, locale, denied) {
  const page = await browser.newPage({ ...viewport(width), reducedMotion: 'reduce', ...(denied ? { permissions: [] } : {}) });
  page.setDefaultTimeout(8000);
  page.on('pageerror', err => check(false, err.message));
  try {
    await page.goto(`${denied ? base : lan}${locale === 'zh' ? '/zh/' : '/'}#quickstart`, { waitUntil: 'domcontentloaded' });
    const panel = page.locator('#quickstart .term-box.active');
    const button = panel.locator('.copy-btn:visible');
    await button.click();
    await panel.locator('.copy-btn[data-state="selected"]:visible').waitFor();
    assert.match(await button.innerText(), locale === 'zh' ? /已选中/ : /Selected/);
    const selected = await page.evaluate(() => window.getSelection().toString());
    assert.equal(selected, QUICKSTART_TABS[0].code[locale]);
    await page.evaluate(() => getSelection().removeAllRanges());
    await panel.locator('.copy-btn[data-state="selected"]:visible').waitFor({ state: 'hidden' });
  } finally {
    await page.close();
  }
}

try {
  await staticAccess();
  for (const width of [1440, 390, 320, 768]) for (const locale of ['en', 'zh']) {
    const scenarios = { granted: () => journey(width, locale) };
    if (width === 1440 || width === 390) {
      scenarios.denied = () => fallback(width, locale, true);
      scenarios.http = () => fallback(width, locale, false);
    }
    for (const [name, run] of Object.entries(scenarios)) {
      try { await run(); }
      catch (error) { failures.push(`${width}-${locale}-${name}: ${error.stack.slice(0, 700)}`); }
    }
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
