import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { QUICKSTART_TABS, routes, ATTRIBUTION_CASES } from '../src/content/i18n.ts';

const base = process.env.SITE_URL ?? 'http://127.0.0.1:8797';
const lan = process.env.LAN_URL ?? 'http://192.168.10.10:8796';
const out = process.env.SITE_SHOTS;
if (out) await mkdir(out, { recursive: true });
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const browser = await chromium.launch({ channel: 'chrome' });
const viewport = width => ({ viewport: { width, height: width < 500 ? 844 : 900 }, hasTouch: width < 500 });

async function staticAccess() {
  await Promise.all(Object.entries({
    'robots.txt': /text\/plain/, 'sitemap.xml': /xml/, 'llms.txt': /text\/plain/, 'llms-full.txt': /text\/plain/,
    'unknown-asset.dat': null,
  }).map(async ([name, type]) => {
    const response = await fetch(`${base}/${name}`);
    check(type ? response.ok && type.test(response.headers.get('content-type')) : response.status === 404,
      `${name}: ${response.status} ${response.headers.get('content-type')}`);
  }));
  for (const path of ['/', '/zh/']) {
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.goto(base + path, { waitUntil: 'domcontentloaded' });
    const body = await page.locator('body').innerText();
    assert.equal(await page.locator('.copy-btn:visible').count(), 0);
    assert.match(body, /PolyForm/);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), 'https://ui-ux-walkthrough.aigotowork.work' + path);
    assert.ok(JSON.parse(await page.locator('script[type="application/ld+json"]').textContent()).codeRepository.endsWith('/ui-ux-walkthrough'));
    for (const {id, code} of QUICKSTART_TABS) check(body.includes(code.trim()), `${path}: no-JS ${id} missing`);
    await page.close();
  }
}

async function verticalSwipe(page, slider) {
  await slider.evaluate(el => {
    const box = el.getBoundingClientRect();
    window.scrollBy({ top: box.top + box.height / 2 - 700, behavior: 'instant' });
  });
  assert.ok(await page.locator('.lens-stage').evaluate(el => el.contains(document.elementFromPoint(108, 700))), 'swipe starts on lens');
  const before = await page.evaluate(() => scrollY);
  const url = page.url();
  const session = await page.context().newCDPSession(page);
  const touch = (type, y) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: y === undefined ? [] : [{ x: 108, y }],
  });
  try {
    await touch('touchStart', 700);
    for (let y = 680; y >= 460; y -= 20) await touch('touchMove', y);
    await page.waitForTimeout(150); // Release without a fling into the next section.
    await touch('touchEnd');
    await page.waitForFunction(start => scrollY > start + 80, before);
    assert.equal(await slider.inputValue(), '50');
    assert.equal(page.url(), url);
  } finally { await session.detach(); }
}

async function copy(page, section, expected) {
  const button = page.locator(`#${section} .copy-btn:visible`);
  await button.click();
  await page.locator(`#${section} .copy-btn[data-state="confirmed"]:visible`).waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(copied, expected);
  return copied;
}

async function journey(width, locale) {
  const label = `${width}-${locale}`;
  const ok = (value, description) => check(value, `${label}: ${description}`);
  const page = await browser.newPage({ ...viewport(width),
    permissions: ['clipboard-read', 'clipboard-write'] });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => ok(false, error.message));
  page.on('response', res => { if (res.status() >= 400) ok(false, `${res.status()} ${res.url()}`); });
  const find = selector => page.locator(selector);
  const shot = async name => {
    if (out && [1440, 390].includes(width)) await page.screenshot({ path: `${out}/${label}-${name}.jpg`, quality: 86 });
  };
  const noOverflow = async id => {
    const bad = await page.evaluate(() => {
      const els = [document.documentElement, ...document.querySelectorAll('.optical-pin, .term-pre, .section-title, .atlas-frame, .header-inner, .lens-stage')];
      return els.filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => [el.className, el.scrollWidth - el.clientWidth]);
    });
    ok(!bad.length, `${id} overflow ${JSON.stringify(bad)}`);
  };
  const visit = async id => {
    await find('#' + id).evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
    await page.waitForFunction(id => {
      const el = document.querySelector(`#${id} .section-eyebrow`);
      return el?.checkVisibility({ opacityProperty: true });
    }, id);
    await page.waitForTimeout(700);
    const top = (await find(`#${id} .section-eyebrow`).boundingBox()).y;
    const header = await find('.site-header').boundingBox();
    ok(top >= header.y + header.height + 15, `${id}: clearance ${top - header.y - header.height}`);
    await noOverflow(id);
    await shot(id);
  };
  try {
    await page.goto(base + (locale === 'zh' ? '/zh/' : '/'), { waitUntil: 'domcontentloaded' });
    assert.ok(await page.evaluate(() => isSecureContext && !!navigator.clipboard?.writeText));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForSelector('.lens-range', { state: 'attached' });
    await shot('hero');
    await noOverflow('hero');
    if (await find('.mobile-menu-btn').isVisible()) {
      await find('.mobile-menu-btn').click();
      ok(await find('.mobile-drawer a[href*="github.com"]').isVisible(), 'drawer GitHub');
      for (const selector of ['.site-header', '.mobile-drawer']) {
        assert.equal(await find(selector).evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(250, 247, 242)');
      }
      await page.keyboard.press('Escape');
      ok(await find('.mobile-menu-btn').evaluate(el => el === document.activeElement && el.getAttribute('aria-expanded') === 'false'), 'menu focus');
    }
    await visit('lens');
    const slider = find('.lens-range');
    assert.equal(await slider.inputValue(), '50');
    if (width === 390) await verticalSwipe(page, slider);
    await find('[data-tap="center"]').click();
    assert.ok(await find('.lens-photo span').isVisible());
    await find('[data-tap="edge"]').click();
    assert.equal(await find('.tap-pair output').innerText(), '90%');
    await find('[data-tap="center"]').click();
    const details = await find('.tap-details').boundingBox();
    const minus = await find('.tap-minus').boundingBox();
    assert.equal(details.x + details.width - minus.x, 8);
    await page.mouse.click(details.x + details.width - 4, details.y + 24);
    assert.equal(await find('.tap-pair output').innerText(), '90%');
    assert.ok(await find('.tap-result.missed').isVisible());
    const sample = find('.lens-specimen-wrap');
    const before = await sample.boundingBox();
    for (const preset of await find('.lens-preset').all()) {
      await preset.click();
      const split = await preset.getAttribute('data-split');
      assert.equal(await slider.inputValue(), split);
      assert.equal(await find('.lens-evidence').isVisible(), split !== '0', `lens evidence at ${split}%`);
      const after = await sample.boundingBox();
      ok(before.height === after.height && before.width === after.width, 'sample shifted');
    }
    for (const [key, value] of [['Home', '0'], ['ArrowRight', '1'], ['End', '100'], ['ArrowLeft', '99']]) {
      await slider.press(key);
      assert.equal(await slider.inputValue(), value);
      assert.equal(await find('.lens-evidence').isVisible(), Number(value) >= 50);
    }
    await find('.lens-preset[data-split="50"]').click();
    const box = await slider.boundingBox();
    const y = box.y + box.height / 2;
    if (width < 500) {
      const session = await page.context().newCDPSession(page);
      try {
        for (let i = 0; i <= 8; i++) await session.send('Input.dispatchTouchEvent', {
          type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x: box.x + box.width * (.5 + i / 32), y }],
        });
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } finally { await session.detach(); }
    } else {
      await page.mouse.move(box.x + box.width / 2, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * .75, y, { steps: 8 });
      await page.mouse.up();
    }
    ok(Number(await slider.inputValue()) > 60, 'pointer drag');
    await visit('pinboard');
    const pins = find('.optical-pin');
    const rects = await pins.evaluateAll(els => els.map(el => el.getBoundingClientRect().toJSON()));
    assert.equal(rects.length, 3);
    for (const [i, a] of rects.entries()) for (const b of rects.slice(i + 1)) {
      ok(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom, 'pin collision');
    }
    for (const {scope, yaml} of ATTRIBUTION_CASES) {
      const pin = find(`.optical-pin[data-scope="${scope}"]`);
      await pin.focus();
      await pin.press('Enter');
      ok(await pin.getAttribute('aria-pressed') === 'true', `lock ${scope}`);
      await copy(page, 'pinboard', yaml);
    }
    await shot('inspector');
    await visit('cleanroom');
    for (const stage of await find('.stage-row').all()) {
      if (await stage.getAttribute('aria-expanded') !== 'true') await stage.click();
      ok(await stage.getAttribute('aria-expanded') === 'true', 'stage expansion');
    }
    await visit('atlas');
    for (const [mode, route] of Object.entries(routes)) {
      await find(`[data-mode="${mode}"]`).click();
      const address = `http://127.0.0.1:8790/${route}`;
      const display = find('#atlas .atlas-address');
      assert.equal(await display.textContent(), address);
      ok(await display.evaluate(el => {
        const frame = el.closest('.atlas-frame').getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        return [...range.getClientRects()].every(r => r.left >= frame.left - 1 && r.right <= frame.right + 1);
      }), `clipped ${address}`);
      await noOverflow(mode);
    }
    await visit('quickstart');
    for (const {id, code} of QUICKSTART_TABS) {
      await find(`[data-tab="${id}"]`).click();
      const copied = await copy(page, 'quickstart', code);
      if (out && label === '1440-en') await writeFile(`${out}/${id}.sh`, copied);
      await noOverflow(id);
      const launch = find('[data-ux-id="inspect.specimen.start"]');
      const dest = new URL(await launch.getAttribute('href'));
      assert.equal(dest.searchParams.get('qs'), 'example');
      await launch.click();
      await page.waitForURL(url => url.hash === '#quickstart' && url.searchParams.get('qs') === 'example');
      await find('#term-example:visible').waitFor();
      assert.match(await find('#quickstart .copy-btn:visible').getAttribute('data-copy'), /atlas --project-dir examples\/minimal --port 8790/);
    }
    await visit('license');
    await page.evaluate(() => window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}));
    await shot('footer');
    ok(await page.evaluate(() => [...document.images].every(i => i.naturalWidth > 0)), 'image load');
    console.log(`${label} completed`);
  } finally { await page.close(); }
}

async function restoreView(page, locale) {
  const target = locale === 'zh' ? 'en' : 'zh';
  const link = page.locator(`[data-lang="${target}"]`);
  const scope = ATTRIBUTION_CASES.at(-1).scope;
  const atlas = Object.keys(routes).at(-1);
  const stage = page.locator('.stage-row').last();
  const step = await stage.getAttribute('data-step');
  await page.locator('.lens-range').press('End');
  await page.locator('.lens-range').press('ArrowLeft');
  if (await stage.getAttribute('aria-expanded') !== 'true') await stage.click();
  await page.locator(`[data-mode="${atlas}"]`).click();
  await page.locator('[data-tab="skill"]').click();
  const committed = new URL(page.url());
  const params = { lens: '99', scope, stage: committed.searchParams.get('stage'), atlas, qs: 'skill', ref: 'walkthrough' };
  assert.ok(params.stage, 'missing committed stage');
  const verifyURL = url => {
    assert.equal(url.hash, '#quickstart');
    for (const [key, value] of Object.entries(params)) assert.equal(url.searchParams.get(key), value, key);
  };
  verifyURL(committed);
  verifyURL(new URL(await link.evaluate(el => el.href)));
  await link.click();
  const verifyView = async () => {
    await page.waitForFunction(lang => document.documentElement.lang.startsWith(lang), target);
    verifyURL(new URL(page.url()));
    assert.equal(await page.locator('.lens-range').inputValue(), '99');
    assert.equal(await page.locator('.optical-pin[aria-pressed="true"]').getAttribute('data-scope'), scope);
    assert.equal(await page.locator('.stage-row[aria-expanded="true"]').getAttribute('data-step'), step);
    assert.equal(await page.locator('[data-mode][aria-selected="true"]').getAttribute('data-mode'), atlas);
    assert.equal(await page.locator('[data-tab][aria-selected="true"]').getAttribute('data-tab'), 'skill');
    assert.ok((await page.locator('#quickstart').innerText()).includes('--scenes'));
  };
  await verifyView();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await verifyView();
}

async function fallback(width, locale, denied) {
  const page = await browser.newPage({ ...viewport(width), reducedMotion: 'reduce', ...(denied ? { permissions: [] } : {}) });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => check(false, error.message));
  const select = async (section, expected) => {
    const panel = page.locator(`#${section}`);
    const button = panel.locator('.copy-btn:visible');
    const action = denied ? (locale === 'zh' ? /复制/ : /copy/i) : (locale === 'zh' ? /选中全文/ : /select all/i);
    assert.match(await button.innerText(), action);
    await button.click();
    await panel.locator('.copy-btn[data-state="selected"]:visible').waitFor();
    const selected = await page.evaluate(() => {
      const el = document.activeElement;
      if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
        return el.value.slice(el.selectionStart, el.selectionEnd);
      }
      return window.getSelection().toString();
    });
    assert.equal(selected, expected, `${section}: incomplete selection`);
    assert.match(await panel.innerText(), locale === 'zh' ? /手动复制/ : /manually/i);
    await page.evaluate(() => getSelection().removeAllRanges());
    await panel.locator('.copy-btn[data-state="selected"]:visible').waitFor({state:'hidden'});
  };
  try {
    await page.route('**/*.webp', route => route.abort());
    await page.goto(`${denied ? base : lan}/?lang=${locale}&ref=walkthrough#quickstart`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(lang => document.documentElement.lang.startsWith(lang), locale);
    assert.equal(await page.evaluate(() => isSecureContext), denied);
    if (denied) {
      assert.ok(await page.evaluate(() => !!navigator.clipboard?.writeText));
      assert.equal(await page.evaluate(async () => (await navigator.permissions.query({ name: 'clipboard-write' })).state), 'denied');
    } else {
      assert.equal(new URL(page.url()).protocol, 'http:');
      assert.equal(await page.evaluate(() => !!navigator.clipboard), false);
    }
    for (const { scope, yaml } of ATTRIBUTION_CASES) {
      await page.locator(`.optical-pin[data-scope="${scope}"]`).click();
      await select('pinboard', yaml);
    }
    for (const { id, code } of QUICKSTART_TABS) {
      await page.locator(`[data-tab="${id}"]`).click();
      await select('quickstart', code);
    }
    assert.ok(await page.evaluate(() => !document.getAnimations().some(a => a.effect.getTiming().iterations === Infinity)), 'reduced motion');
    await restoreView(page, locale);
  } finally { await page.close(); }
}

try {
  // Clipboard and foreground focus are shared. Finish each page before opening the next.
  await staticAccess();
  for (const width of [1440, 390, 320, 768]) for (const locale of ['en', 'zh']) {
    const scenarios = { granted: () => journey(width, locale) };
    if (width === 1440 || width === 390) {
      scenarios.denied = () => fallback(width, locale, true);
      scenarios.http = () => fallback(width, locale, false);
    }
    for (const [name, run] of Object.entries(scenarios)) {
      try { await run(); }
      catch (error) { failures.push(`${width}-${locale}-${name}: ${error.stack.slice(0, 900)}`); }
    }
  }
  assert.deepEqual(failures, []);
} finally { await browser.close(); }
