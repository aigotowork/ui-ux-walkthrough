import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { initialState, renderApp, escapeHtml } from './src/components/renderers.ts';
import { CLI_COMMANDS, COPY, QUICKSTART_TABS, REPO_URL } from './src/content/i18n.ts';
import type { Locale } from './src/content/types.ts';

const origin = 'https://ui-ux-walkthrough.aigotowork.work';
const license = `${REPO_URL}/blob/main/LICENSE`;
const pages = { en: `${origin}/`, zh: `${origin}/zh/` };

function page(template: string, locale: Locale) {
  const t = COPY[locale];
  const lang = locale === 'zh' ? 'zh-CN' : 'en';
  const title = escapeHtml(`ui-ux-walkthrough — ${t.footer_tagline}`);
  const description = escapeHtml(t.hero_sub);
  const schema = {
    '@context': 'https://schema.org',
    '@type': ['SoftwareApplication', 'SoftwareSourceCode'],
    name: 'ui-ux-walkthrough',
    url: pages[locale],
    inLanguage: lang,
    description: t.hero_sub,
    applicationCategory: 'DeveloperApplication',
    codeRepository: REPO_URL,
    license,
    programmingLanguage: 'Python',
  };
  const meta = `<title>${title}</title>
    <meta name="description" content="${description}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:url" content="${pages[locale]}">
    <link rel="canonical" href="${pages[locale]}">
    <link rel="alternate" hreflang="en" href="${pages.en}">
    <link rel="alternate" hreflang="zh-CN" href="${pages.zh}">
    <link rel="alternate" hreflang="x-default" href="${pages.en}">
    <script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>`;
  return template
    .replace('<html lang="en">', `<html lang="${lang}">`)
    .replace('<!-- page-meta -->', () => meta)
    .replace('<div id="app"></div>', () => `<div id="app">${renderApp(initialState(locale))}</div>`);
}

function discovery() {
  const overview = `# ui-ux-walkthrough

> ${COPY.en.hero_sub}

- [Source and setup](${REPO_URL}) · Python 3.10+ and PyYAML 6
- [Agent Skill](${REPO_URL}/blob/main/SKILL.md)
- [Live UX Atlas Demo](${origin}/demo/index.html?data=./atlas-data.json&imgBase=./#mode=journeys&trace=onboarding-demo&frame=2)
- [PolyForm Noncommercial License 1.0.0](${license}) · ${COPY.en.lic_desc}
- [English](${pages.en}) · [中文](${pages.zh})
- [Commands & Prompt](${origin}/llms-full.txt)
`;
  return {
    'robots.txt': `User-agent: *
Allow: /
Sitemap: ${origin}/sitemap.xml
`,
    'sitemap.xml': `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Object.values(pages).map(url => `<url><loc>${url}</loc></url>`).join('')}</urlset>`,
    'llms.txt': overview,
    'llms-full.txt': overview + QUICKSTART_TABS.map(tab => {
      const fence = tab.kind === 'shell' ? 'sh' : 'text';
      return `
## ${tab.label.en}

${tab.caption.en}

\`\`\`${fence}
${tab.code.en}
\`\`\`
`;
    }).join('') + `
## CLI Command Reference

` + CLI_COMMANDS.map(c => `- \`${c.cmd}\` — ${c.desc.en}`).join('\n') + '\n',
  };
}

function staticPages(): Plugin {
  return {
    name: 'walkthrough-pages',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0];
        if (path === '/zh/' || path === '/zh') request.url = '/index.html';
        const file = Object.entries(discovery()).find(([name]) => `/${name}` === path);
        if (!file) return next();
        response.setHeader('Content-Type', file[0].endsWith('.xml') ? 'application/xml' : 'text/plain; charset=utf-8');
        response.end(file[1]);
      });
    },
    transformIndexHtml(html, ctx) {
      if (ctx.server) return page(html, ctx.originalUrl?.startsWith('/zh') ? 'zh' : 'en');
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const index = bundle['index.html'];
        if (index?.type !== 'asset') throw new Error('Missing Vite entry document');
        const template = String(index.source);
        index.source = page(template, 'en');
        const fonts = [
          '@fontsource/instrument-serif',
          '@fontsource-variable/jetbrains-mono',
          '@fontsource-variable/plus-jakarta-sans',
          '@fontsource-variable/noto-sans-sc',
        ];
        this.emitFile({
          type: 'asset',
          fileName: 'font-licenses.txt',
          source: fonts.map(pkg => `${pkg}\n${readFileSync(`node_modules/${pkg}/LICENSE`, 'utf8')}`).join('\n\n'),
        });
        for (const [fileName, source] of Object.entries({ 'zh/index.html': page(template, 'zh'), ...discovery() })) {
          this.emitFile({ type: 'asset', fileName, source });
        }
      },
    },
  };
}

export default defineConfig({
  base: '/',
  appType: 'mpa',
  plugins: [staticPages()],
  server: { hmr: false },
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2022',
  },
});
