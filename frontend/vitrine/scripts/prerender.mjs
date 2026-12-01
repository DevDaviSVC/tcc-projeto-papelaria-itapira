import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { render, renderIcons, getMetadata, metadataHead, siteUrl } from '../dist-ssr/prerender.js';

const dist = new URL('../dist/', import.meta.url);
const publicDirectory = new URL('../../../api/public/', import.meta.url);
const template = await readFile(new URL('index.html', dist), 'utf8');
const origin = new URL(siteUrl);
if (!['http:', 'https:'].includes(origin.protocol) || origin.pathname !== '/' || origin.search || origin.hash || origin.username || origin.password) throw new Error('VITE_SITE_URL deve ser a origem HTTP(S) do site, sem caminho ou credenciais.');

function head(pathname) {
  return metadataHead(getMetadata(pathname, null));
}

const publicPaths = ['/vitrine', '/product'];
for (const pathname of [...publicPaths, '/login', '/admin', '/admin/new', '/admin/catalog', '/admin/catalog/new', '/404']) {
  const file = new URL(`pages${pathname}.html`, dist);
  await mkdir(new URL('.', file), { recursive: true });
  const html = template.replace(/<title>[\s\S]*?<\/title>/, () => `<!-- seo:start -->${head(pathname)}<!-- seo:end -->`)
    .replace('<div id="root"></div>', () => `<!-- app:start --><div id="root" data-rendered-path="${pathname}">${render(pathname === '/product' ? '/product/1' : pathname)}</div><!-- app:end --><noscript>Ative o JavaScript para usar os filtros e a administração. <a href="/vitrine">Consulte o catálogo de produtos</a>.</noscript>`);
  await writeFile(file, html);
}
await writeFile(new URL('site-config.json', dist), JSON.stringify({ siteUrl }));
// Allow crawlers to read admin/login noindex. This file never grants API access.
await writeFile(new URL('robots.txt', dist), `User-agent: *\nAllow: /\nDisallow: /auth/\nDisallow: /products\nDisallow: /health\nSitemap: ${siteUrl}/sitemap.xml\n`);
await writeFile(new URL('assets/icons.svg', publicDirectory), renderIcons());
let home = await readFile(new URL('index.html', publicDirectory), 'utf8');
home = home.replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/, () => `<!-- seo:start -->\n${head('/')}\n<!-- seo:end -->`);
home = home.replace(/<!-- highlights:start -->[\s\S]*?<!-- highlights:end -->/, '<!-- highlights:start --><p role="status">Carregando produtos…</p><noscript><a href="/vitrine">Veja os produtos e preços no catálogo.</a></noscript><!-- highlights:end -->');
await writeFile(new URL('index.html', publicDirectory), home);
console.log(`HTML gerado para ${publicPaths.length} páginas públicas, login, administração e 404. Origem: ${siteUrl}`);
