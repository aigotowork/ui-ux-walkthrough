/**
 * Browser lifecycle, Playwright resolution, cookie dismissal & contact-sheet stitching.
 */
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

export const HELP_TEXT = `Usage: ux-walkthrough dissect <url> --id <subject-id> --out <subject-dir> [options]

Options:
  --id <subject-id>     Kebab-case subject ID (required)
  --out <subject-dir>   Output subject directory (required)
  --max-height <px>     Max tall desktop screenshot height in px (default: 7200)
  --timeout <ms>        Navigation timeout in ms (default: 45000)
  --skip-motion         Skip writing facets/motion/* (keep existing motion files)
  -h, --help            Show this help message
`;

export function loadPlaywright() {
  if (process.env.PLAYWRIGHT_CORE_PATH) {
    const p = path.resolve(process.env.PLAYWRIGHT_CORE_PATH);
    return createRequire(p.endsWith('.json') ? p : import.meta.url)(p.endsWith('.json') ? 'playwright-core' : p);
  }
  const candidates = [
    path.join(__dirname, 'package.json'),
    path.resolve(ROOT, 'site/package.json'),
    path.join(ROOT, 'package.json'),
    path.resolve(process.cwd(), 'package.json'),
  ];
  for (const pkg of candidates) {
    if (existsSync(pkg)) {
      try {
        return createRequire(pkg)('playwright-core');
      } catch {
        // try next
      }
    }
  }
  return createRequire(import.meta.url)('playwright-core');
}

export function parseArgs(argv) {
  const out = {
    url: '',
    id: '',
    outDir: '',
    maxHeight: 7200,
    timeout: 45000,
    skipMotion: false,
  };
  const needVal = (flag, i) => {
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) {
      console.error(`Missing value for ${flag}\n\n${HELP_TEXT}`);
      process.exit(2);
    }
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      console.log(HELP_TEXT);
      process.exit(0);
    } else if (a === '--id') {
      out.id = needVal('--id', i++);
    } else if (a === '--out') {
      out.outDir = needVal('--out', i++);
    } else if (a === '--max-height') {
      out.maxHeight = Math.max(900, Math.min(16000, Number(needVal('--max-height', i++)) || 7200));
    } else if (a === '--timeout') {
      out.timeout = Math.max(5000, Number(needVal('--timeout', i++)) || 45000);
    } else if (a === '--skip-motion') {
      out.skipMotion = true;
    } else if (!a.startsWith('-') && !out.url) {
      out.url = a;
    } else {
      console.error(`Unknown argument: ${a}\n\n${HELP_TEXT}`);
      process.exit(2);
    }
  }
  if (!out.url || !out.id || !out.outDir) {
    console.error(`url, --id, and --out are required.\n\n${HELP_TEXT}`);
    process.exit(2);
  }
  if (!/^https?:\/\//i.test(out.url)) out.url = 'https://' + out.url;
  return out;
}

export async function launchBrowser(chromium) {
  try {
    return await chromium.launch({ channel: 'chrome', headless: true });
  } catch {
    return await chromium.launch({ headless: true });
  }
}

export async function dismissCookieBanners(page) {
  await page.evaluate(() => {
    const clickRx = /^(accept|accept all|allow all|agree|decline|reject|reject all|got it|ok|dismiss|close|i agree|continue|同意|接受|拒绝|知道了)$/i;
    const consentRx = /(cookie|consent|gdpr|privacy|tracking|preferences|we use cookies)/i;

    // 1. Click buttons inside cookie/consent dialogs or fixed bottom/top overlays
    for (const btn of Array.from(document.querySelectorAll('button, [role="button"], a'))) {
      const txt = (btn.innerText || btn.textContent || '').replace(/\s+/g, ' ').trim();
      const aria = (btn.getAttribute('aria-label') || '').trim();
      if (!clickRx.test(txt) && !clickRx.test(aria)) continue;
      const r = btn.getBoundingClientRect();
      if (r.width < 16 || r.height < 16) continue;
      const container = btn.closest('[role="dialog"], [role="alertdialog"], [id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i], aside, section, div');
      const containerText = (container?.textContent || '').slice(0, 400);
      const isOverlay = (() => {
        let cur = btn;
        while (cur && cur !== document.body) {
          const cs = getComputedStyle(cur);
          if (cs.position === 'fixed' || cs.position === 'sticky') return true;
          cur = cur.parentElement;
        }
        return false;
      })();
      if (consentRx.test(containerText) || (isOverlay && (r.y > window.innerHeight * 0.55 || r.y < 120))) {
        try { btn.click(); } catch {}
      }
    }

    // 2. Force-hide any remaining fixed/sticky cookie or consent overlays
    for (const el of Array.from(document.querySelectorAll('div, section, aside, form, [role="dialog"], [role="alertdialog"]'))) {
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 36 || r.height > 480) continue;
      // Never hide the primary top navigation header
      if (el.tagName === 'HEADER' || el.tagName === 'NAV' || (r.top <= 10 && r.height <= 96 && el.querySelectorAll('nav a').length >= 2)) {
        continue;
      }
      const idCls = `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''} ${el.getAttribute('aria-label') || ''}`;
      const txt = (el.textContent || '').slice(0, 400);
      if (consentRx.test(idCls) || consentRx.test(txt)) {
        el.style.setProperty('display', 'none', 'important');
        el.style.setProperty('visibility', 'hidden', 'important');
        el.style.setProperty('pointer-events', 'none', 'important');
      }
    }
  }).catch(() => {});
}

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function safeJsonForScript(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/-->/g, '--\\u003e');
}

export function slugifyId(str, fallback = 'node') {
  const s = String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return s && /^[a-z0-9]/.test(s) ? s : fallback;
}

export async function stitchContactSheet(browser, frameRecords, outPath) {
  if (!frameRecords.length) return;
  const cards = [];
  for (const fr of frameRecords) {
    const b64 = (await readFile(fr.path)).toString('base64');
    cards.push(`<figure><img src="data:image/jpeg;base64,${b64}"/><figcaption>${escapeHtml(fr.label)}</figcaption></figure>`);
  }
  const cols = frameRecords.length;
  const tileW = 360;
  const width = cols * (tileW + 16) + 24;
  const html = `<!doctype html><html><body style="margin:0;padding:12px;background:#141416;color:#eee;font:13px/1.4 ui-monospace,monospace;">
    <div style="display:flex;gap:16px;align-items:flex-start;">${cards.join('')}</div>
    <style>figure{margin:0;width:${tileW}px;background:#1f1f24;border:1px solid #333;border-radius:8px;overflow:hidden}
    img{display:block;width:100%;height:auto}figcaption{padding:8px 10px;color:#d6d6dc}</style></body></html>`;
  const ctx = await browser.newContext({ viewport: { width, height: 340 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.setContent(html, { waitUntil: 'load' });
  const box = await p.locator('body').boundingBox();
  await p.setViewportSize({ width, height: Math.max(260, Math.ceil((box?.height || 300) + 16)) });
  await p.screenshot({ path: outPath, type: 'jpeg', quality: 84, fullPage: true });
  await ctx.close();
}

