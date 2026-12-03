import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

test('Vite serve rotas React conhecidas e mantém 404 para páginas, APIs e assets ausentes', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const server = await createServer({
    root,
    server: { host: '127.0.0.1', port: 0 },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    for (const route of ['/robots.txt', '/sitemap.xml', '/app-assets', '^/(?:$|\\?|index\\.html(?:\\?|$))']) {
      assert.ok(server.config.server.proxy[route], `proxy de desenvolvimento para ${route}`);
    }
    await server.listen();
    const address = server.httpServer.address();
    const origin = `http://127.0.0.1:${address.port}`;
    const known = await fetch(`${origin}/admin/catalog/1/edit`, { headers: { Accept: 'text/html' } });
    assert.equal(known.status, 200);
    assert.match(known.headers.get('content-type'), /text\/html/);
    const product = await fetch(`${origin}/product/1`, { headers: { Accept: 'text/html' } });
    assert.equal(product.status, 200);

    const invalidProduct = await fetch(`${origin}/product/id-inexistente`, { headers: { Accept: 'text/html' } });
    assert.equal(invalidProduct.status, 404);
    assert.match(await invalidProduct.text(), /id="root"/);

    const unknown = await fetch(`${origin}/external-page`, { headers: { Accept: 'text/html' } });
    assert.equal(unknown.status, 404);
    assert.match(unknown.headers.get('content-type'), /text\/html/);
    assert.match(unknown.headers.get('x-robots-tag'), /noindex/);
    assert.match(await unknown.text(), /id="root"/);

    const missingAsset = await fetch(`${origin}/images/missing.png`, { headers: { Accept: '*/*' } });
    assert.equal(missingAsset.status, 404);
    assert.doesNotMatch(missingAsset.headers.get('content-type'), /text\/html/);
    assert.doesNotMatch(await missingAsset.text(), /id="root"/);

    const unknownAdmin = await fetch(`${origin}/admin/not-a-page`, { headers: { Accept: 'text/html' } });
    assert.equal(unknownAdmin.status, 404);
    assert.match(unknownAdmin.headers.get('content-type'), /application\/json/);
  } finally {
    await server.close();
  }
});
