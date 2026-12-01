import { readFile } from 'node:fs/promises';
import productModel from '../models/productModel.js';

const frontend = new URL('../../frontend/vitrine/dist/', import.meta.url);
export const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
async function siteUrl() {
  const config = JSON.parse(await readFile(new URL('site-config.json', frontend), 'utf8'));
  return config.siteUrl;
}
// Reuse the existing Vite server bundle only for public catalogue pages.
// Production still runs a single Express process, without a Vite server.
async function publicHtml(path, rows, product) {
  const [template, renderer] = await Promise.all([
    readFile(new URL(product ? 'pages/product.html' : 'pages/vitrine.html', frontend), 'utf8'),
    import('../../frontend/vitrine/dist-ssr/prerender.js'),
  ]);
  const { html, initialData, metadata } = renderer.renderCatalog(path, rows, product);
  return template
    .replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/, () => `<!-- seo:start -->${renderer.metadataHead(metadata)}<!-- seo:end -->`)
    .replace(/<!-- app:start -->[\s\S]*?<!-- app:end -->/, () => `<!-- app:start --><div id="root">${html}</div><script id="initial-catalog" type="application/json">${renderer.serializeJson(initialData)}</script><!-- app:end -->`);
}

export const productHtml = (product, path = `/product/${product.id}`) => publicHtml(path, null, product);

export async function showcaseHtml(path = '/vitrine') {
  const products = new Map();
  for (let offset = 0; ; offset += 100) {
    const rows = await productModel.list({ limit: 100, offset });
    const previousSize = products.size;
    rows.slice(0, 100).forEach(product => products.set(product.id, product));
    if (rows.length <= 100) break;
    if (products.size === previousSize) throw new Error('CATALOG_PAGINATION_STALLED');
  }
  return publicHtml(path, [...products.values()]);
}

export async function sitemapXml() {
  const origin = await siteUrl();
  const urls = new Set(['/', '/vitrine']);
  for (let offset = 0; ; offset += 100) {
    const rows = await productModel.list({ limit: 100, offset });
    const previousSize = urls.size;
    rows.slice(0, 100).forEach(product => urls.add(`/product/${product.id}`));
    if (rows.length <= 100) break;
    if (urls.size === previousSize) throw new Error('SITEMAP_PAGINATION_STALLED');
  }
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...urls].map(url => `<url><loc>${escapeHtml(origin + url)}</loc></url>`).join('')}</urlset>`;
}
