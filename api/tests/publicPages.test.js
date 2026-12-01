import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

Object.assign(process.env, {
  DATABASE_URL: '', DB_HOST: 'localhost', DB_PORT: '5432', DB_NAME: 'test',
  DB_USER: 'test', DB_PASSWORD: 'test', DB_SSL_CA_PATH: fileURLToPath(import.meta.url),
  JWT_SECRET: 'public-page-tests-only-012345678901234567890',
});
const { default: pool } = await import('../config/database.js');
pool.query = async () => { throw new Error('Real database disabled in public page tests'); };
const { default: products } = await import('../models/productModel.js');
const { default: app } = await import('../app.js');
let server, origin, rows, unavailable;
const seed = id => ({ id, name: `Produto de teste ${id}`, price: '19.90', description: 'Descrição de teste.', category: 'Escolar', image: null });
products.findById = async id => {
  if (unavailable) throw new Error('private database details');
  return rows.find(product => product.id === id);
};
products.list = async ({ limit, offset }) => {
  if (unavailable) throw new Error('private database details');
  return rows.slice(offset, offset + limit + 1);
};
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(() => { rows = [seed(1)]; unavailable = false; });
after(async () => { await new Promise(resolve => server.close(resolve)); await pool.end(); });

test('acesso direto, API e sitemap refletem edição e exclusão sem novo build', async () => {
  assert.equal((await fetch(origin + '/product/1')).status, 200);
  rows[0] = { ...rows[0], name: 'Nome atualizado', price: '27.90', image: 'https://example.com/new.webp' };
  const page = await fetch(origin + '/product/1');
  assert.equal(page.headers.get('cache-control'), 'no-store');
  const html = await page.text();
  assert.match(html, /<title>Nome atualizado \| Papelaria Itapira<\/title>/);
  assert.match(html, /property="og:image" content="https:\/\/example.com\/new.webp"/);
  const detail = await fetch(origin + '/products/1');
  assert.equal((await detail.json()).product.price, '27.90');
  rows = [];
  for (const path of ['/product/1', '/products/1']) assert.equal((await fetch(origin + path)).status, 404);
  assert.doesNotMatch(await (await fetch(origin + '/sitemap.xml')).text(), /\/product\/1</);
});

test('sitemap consulta todas as páginas e não inclui administração', async () => {
  rows = Array.from({ length: 205 }, (_, index) => seed(index + 1));
  const response = await fetch(origin + '/sitemap.xml');
  assert.equal(response.status, 200);
  const xml = await response.text();
  assert.equal([...xml.matchAll(/<loc>/g)].length, 207);
  assert.match(xml, /\/product\/205<\/loc>/);
  assert.doesNotMatch(xml, /\/admin|\/login/);
});

test('metadados escapam conteúdo dos produtos e mantêm canonical numérico', async () => {
  rows[0].name = '<script>alert("test")</script> & caderno';
  const html = await (await fetch(origin + '/product/1')).text();
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /rel="canonical" href="https?:\/\/[^"\s]+\/product\/1"/);
});

const visibleMarkup = html => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const structuredData = html => JSON.parse(html.match(/<script id="structured-data" type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);

test('Home estática, vitrine e produto têm conteúdo, títulos únicos e compartilhamento', async () => {
  const titles = new Set();
  for (const route of ['/', '/vitrine', '/product/1']) {
    const response = await fetch(origin + route);
    assert.equal(response.status, 200);
    const html = await response.text();
    const visible = visibleMarkup(html);
    assert.equal([...visible.matchAll(/<h1(?:\s|>)/g)].length, 1);
    titles.add(html.match(/<title>(.*?)<\/title>/)[1]);
    for (const name of ['description', 'twitter:card', 'twitter:title', 'twitter:image']) assert.match(html, new RegExp(`name="${name}" content="[^"]+"`));
    for (const name of ['og:title', 'og:description', 'og:image', 'og:image:alt']) assert.match(html, new RegExp(`property="${name}" content="[^"]+"`));
    assert.match(html, /rel="canonical" href="https?:\/\/[^"\s]+/);
    assert.match(html, /name="robots" content="index, follow"/);
    if (route !== '/') {
      assert.match(visible, /Produto de teste 1/);
      assert.match(visible, /19,90/);
      assert.doesNotMatch(visible, /Carregando produtos/);
      assert.match(html, /id="initial-catalog"/);
    } else {
      assert.doesNotMatch(html, /id="root"/);
      assert.equal(structuredData(html)['@type'], 'Store');
    }
  }
  assert.equal(titles.size, 3);
});

test('produto tem Product e breadcrumbs reais sem avaliações, ofertas ou estoque inventados', async () => {
  rows[0].image = 'https://example.com/product.webp';
  const html = await (await fetch(origin + '/product/1')).text();
  const graph = structuredData(html)['@graph'];
  const product = graph.find(item => item['@type'] === 'Product');
  assert.equal(product.name, rows[0].name);
  assert.equal(product.image, rows[0].image);
  assert.equal(product.description, rows[0].description);
  for (const field of ['offers', 'aggregateRating', 'review', 'availability']) assert.equal(product[field], undefined);
  const breadcrumb = graph.find(item => item['@type'] === 'BreadcrumbList');
  assert.deepEqual(breadcrumb.itemListElement.map(item => item.position), [1, 2, 3]);
  assert.match(html, /aria-label="Caminho da página"/);
  assert.match(html, /loading="eager"/);
  assert.match(html, /width="600" height="600"/);
});

test('HTML e JSON inicial escapam tentativas de encerrar scripts', async () => {
  rows[0].name = '</script><script>alert(1)</script>';
  rows[0].description = '</script><img src=x onerror=alert(1)>';
  const html = await (await fetch(origin + '/product/1')).text();
  assert.doesNotMatch(html, /<script>alert\(1\)/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.equal(structuredData(html)['@graph'][0].name, rows[0].name);
  const initial = JSON.parse(html.match(/<script id="initial-catalog" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(initial.product.name, rows[0].name);
  assert.match(visibleMarkup(html), /&lt;\/script&gt;/);
});

test('vitrine renderiza filtros e todas as páginas sem congelar dados no build', async () => {
  rows = Array.from({ length: 101 }, (_, index) => seed(index + 1));
  rows[100] = { ...seed(101), name: 'Lápis azul', category: 'Arte', price: '2.00' };
  const html = await (await fetch(origin + '/vitrine?q=lapis&cat=category%3AArte&sort=price-low')).text();
  const visible = visibleMarkup(html);
  assert.match(visible, /Lápis azul/);
  assert.doesNotMatch(visible, /Produto de teste 1</);
  assert.match(html, /rel="canonical" href="https?:\/\/[^"\s]+\/vitrine"/);
  rows[100].name = 'Lápis atualizado';
  assert.match(visibleMarkup(await (await fetch(origin + '/vitrine')).text()), /Lápis atualizado/);
  rows = [];
  assert.match(await (await fetch(origin + '/vitrine')).text(), /Nenhum produto cadastrado/);
});

test('robots permite ler noindex administrativo; endpoints internos não são indexáveis', async () => {
  const robots = await (await fetch(origin + '/robots.txt')).text();
  assert.doesNotMatch(robots, /Disallow: \/(?:admin|login)/);
  assert.match(robots, /Disallow: \/products/);
  assert.match(robots, /Sitemap: https?:\/\//);
  for (const path of ['/admin/catalog?page=2', '/admin/catalog/1/edit?page=2', '/admin/new', '/login', '/products', '/auth/unknown']) {
    const response = await fetch(origin + path);
    assert.match(response.headers.get('x-robots-tag'), /noindex/, path);
  }
  const invalidEditor = await fetch(origin + '/admin/catalog/not-an-id/edit');
  assert.equal(invalidEditor.status, 404);
});

test('falha de banco retorna 503 no HTML e sitemap, sem fingir produto inexistente', async () => {
  unavailable = true;
  for (const path of ['/vitrine', '/product/1', '/sitemap.xml']) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('retry-after'), '60');
    assert.doesNotMatch(await response.text(), /private database details/);
  }
});
