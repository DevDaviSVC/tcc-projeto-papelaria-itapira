import { readFile } from 'node:fs/promises';
import productModel from '../models/productModel.js';

const frontend = new URL('../../frontend/vitrine/dist/', import.meta.url);
export const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
async function siteUrl() {
  const config = JSON.parse(await readFile(new URL('site-config.json', frontend), 'utf8'));
  return config.siteUrl;
}
export async function productHtml(product) {
  const [template, origin] = await Promise.all([readFile(new URL('pages/product.html', frontend), 'utf8'), siteUrl()]);
  const title = `${product.name} | Papelaria Itapira`;
  const description = (product.description || `Conheça ${product.name} na Papelaria Itapira. Consulte a disponibilidade com a loja.`).replace(/\s+/g, ' ').slice(0, 160);
  const url = `${origin}/product/${product.id}`;
  let image = `${origin}/assets/images/papelaria-itapira-fachada.jpg`;
  try { if (product.image) { const candidate = new URL(product.image, origin); if (['http:', 'https:'].includes(candidate.protocol)) image = candidate.href; } } catch { /* Use the store image. */ }
  const head = `<title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <meta name="robots" content="index, follow">
    <link rel="canonical" href="${escapeHtml(url)}">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${escapeHtml(url)}">
    <meta property="og:image" content="${escapeHtml(image)}">
    <meta property="og:type" content="website">
    <meta property="og:locale" content="pt_BR">`;
  return template.replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/, () => `<!-- seo:start -->${head}<!-- seo:end -->`);
}

export async function sitemapXml() {
  const origin = await siteUrl();
  const urls = new Set(['/', '/vitrine']);
  for (let offset = 0; ; offset += 100) {
    const rows = await productModel.list({ limit: 100, offset });
    rows.slice(0, 100).forEach(product => urls.add(`/product/${product.id}`));
    if (rows.length <= 100) break;
  }
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...urls].map(url => `<url><loc>${escapeHtml(origin + url)}</loc></url>`).join('')}</urlset>`;
}
