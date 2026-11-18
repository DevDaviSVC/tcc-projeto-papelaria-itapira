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

test('falha de banco retorna 503 no HTML e sitemap, sem fingir produto inexistente', async () => {
  unavailable = true;
  for (const path of ['/product/1', '/sitemap.xml']) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('retry-after'), '60');
    assert.doesNotMatch(await response.text(), /private database details/);
  }
});
