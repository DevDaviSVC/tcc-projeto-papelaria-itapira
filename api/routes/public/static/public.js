import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDatabaseConnection } from '../../../config/database.js';
import productModel from '../../../models/productModel.js';
import { productId } from '../../../utils/productValidation.js';
import { productHtml, showcaseHtml, sitemapXml } from '../../../services/publicPages.js';

const router = express.Router();
const publicDirectory = fileURLToPath(new URL('../../../public/', import.meta.url));
const frontendDirectory = fileURLToPath(new URL('../../../../frontend/vitrine/dist/', import.meta.url));

router.get('/health', async (req, res) => {
  res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex');
  try {
    await checkDatabaseConnection();
    return res.json({ status: 'ok', database: 'connected' });
  } catch {
    return res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

router.get('/', (req, res) => res.sendFile(path.join(publicDirectory, 'index.html')));
router.use('/app-assets', express.static(path.join(frontendDirectory, 'app-assets')));

for (const [legacy, target] of [
  ['/vitrine.html', '/vitrine'], ['/admin.html', '/admin'], ['/login.html', '/login'],
]) {
  router.get(legacy, (req, res) => {
    const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
    res.redirect(301, target + query);
  });
}
router.get(['/product', '/product.html'], (req, res) => {
  const id = typeof req.query.id === 'string' ? req.query.id : '';
  res.redirect(301, id ? `/product/${encodeURIComponent(id)}` : '/vitrine');
});

function sendBuildFile(res, next, relativePath, status = 200) {
  res.status(status).sendFile(path.join(frontendDirectory, relativePath), (error) => {
    if (!error) return;
    if (error.code === 'ENOENT') {
      return res.status(503).type('text').send('Frontend não compilado. Execute npm run build em frontend/vitrine.');
    }
    next(error);
  });
}

router.get('/robots.txt', (req, res, next) => sendBuildFile(res, next, 'robots.txt'));
router.get('/sitemap.xml', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try { res.type('application/xml').send(await sitemapXml()); }
  catch (error) {
    console.error('SITEMAP_UNAVAILABLE', error.code || 'INTERNAL_ERROR');
    res.status(503).set('Retry-After', '60').type('text').send('Sitemap temporariamente indisponível.');
  }
});
router.get(['/login', '/admin', '/admin/new', '/admin/catalog', '/admin/catalog/new'], (req, res, next) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.set('Cache-Control', 'no-store');
  sendBuildFile(res, next, `pages${req.path.replace(/\/$/, '')}.html`);
});
router.get('/vitrine', async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  try { res.type('html').send(await showcaseHtml(req.originalUrl)); }
  catch (error) {
    console.error('CATALOG_PAGE_UNAVAILABLE', error.code || 'INTERNAL_ERROR');
    res.set('X-Robots-Tag', 'noindex').set('Retry-After', '60');
    sendBuildFile(res, next, 'pages/vitrine.html', 503);
  }
});
// Only the editor UI uses this shell; /admin/products remains the protected API.
router.get('/admin/catalog/:id/edit', (req, res, next) => {
  res.set('X-Robots-Tag', 'noindex, nofollow').set('Cache-Control', 'no-store');
  try { productId(req.params.id); } catch { return sendNotFound(req, res, next); }
  sendBuildFile(res, next, 'pages/admin/catalog.html');
});
router.get('/product/:id', async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  let id;
  try { id = productId(req.params.id); } catch { return sendNotFound(req, res, next); }
  try {
    const product = await productModel.findById(id);
    if (!product) return sendNotFound(req, res, next);
    res.type('html').send(await productHtml(product, req.originalUrl));
  } catch (error) {
    console.error('PRODUCT_PAGE_UNAVAILABLE', error.code || 'INTERNAL_ERROR');
    res.set('X-Robots-Tag', 'noindex').set('Retry-After', '60');
    sendBuildFile(res, next, 'pages/product.html', 503);
  }
});

export function sendNotFound(req, res, next) {
  res.set('X-Robots-Tag', 'noindex');
  sendBuildFile(res, next, 'pages/404.html', 404);
}

export default router;
