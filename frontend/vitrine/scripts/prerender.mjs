import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { render, renderIcons, getMetadata, siteUrl } from '../dist-ssr/prerender.js';

const dist = new URL('../dist/', import.meta.url);
const publicDirectory = new URL('../../../api/public/', import.meta.url);
const template = await readFile(new URL('index.html', dist), 'utf8');
const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
const origin = new URL(siteUrl);
if (!['http:', 'https:'].includes(origin.protocol) || origin.pathname !== '/') throw new Error('VITE_SITE_URL deve ser a origem HTTP(S) do site, sem caminho.');

function head(pathname) {
  const meta = getMetadata(pathname, null);
  return `<title>${escape(meta.title)}</title>
    <meta name="description" content="${escape(meta.description)}">
    <meta name="robots" content="${meta.noindex ? 'noindex, nofollow' : 'index, follow'}">
    <link rel="canonical" href="${escape(meta.url)}">
    <meta property="og:title" content="${escape(meta.title)}">
    <meta property="og:description" content="${escape(meta.description)}">
    <meta property="og:url" content="${escape(meta.url)}">
    <meta property="og:image" content="${escape(meta.image)}">
    <meta property="og:type" content="website">
    <meta property="og:locale" content="pt_BR">
    ${meta.structuredData ? `<script id="structured-data" type="application/ld+json">${json(meta.structuredData)}</script>` : ''}`;
}

const publicPaths = ['/vitrine', '/product'];
for (const pathname of [...publicPaths, '/login', '/admin', '/admin/new', '/admin/catalog', '/admin/catalog/new', '/404']) {
  const file = new URL(`pages${pathname}.html`, dist);
  await mkdir(new URL('.', file), { recursive: true });
  const html = template.replace(/<title>[\s\S]*?<\/title>/, () => `<!-- seo:start -->${head(pathname)}<!-- seo:end -->`)
    .replace('<div id="root"></div>', () => `<div id="root">${render(pathname === '/product' ? '/product/1' : pathname)}</div><noscript>Ative o JavaScript para consultar os produtos e falar com a loja.</noscript>`);
  await writeFile(file, html);
}
await writeFile(new URL('site-config.json', dist), JSON.stringify({ siteUrl }));
await writeFile(new URL('robots.txt', dist), `User-agent: *\nAllow: /\nDisallow: /auth/\nDisallow: /admin/\nSitemap: ${siteUrl}/sitemap.xml\n`);
await writeFile(new URL('assets/icons.svg', publicDirectory), renderIcons());
let home = await readFile(new URL('index.html', publicDirectory), 'utf8');
home = home.replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/, () => `<!-- seo:start -->\n${head('/')}\n<!-- seo:end -->`);
home = home.replace(/<!-- highlights:start -->[\s\S]*?<!-- highlights:end -->/, '<!-- highlights:start --><p role="status">Carregando produtos…</p><!-- highlights:end -->');
await writeFile(new URL('index.html', publicDirectory), home);
console.log(`HTML gerado para ${publicPaths.length} páginas públicas, login, administração e 404. Origem: ${siteUrl}`);
