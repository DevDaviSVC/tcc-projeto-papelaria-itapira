import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, StaticRouter } from 'react-router-dom';

test('painel oferece link apenas para OWNER e formulário fica na página exclusiva', async () => {
  const server = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { default: Admin } = await server.ssrLoadModule('/src/pages/Admin.jsx');
    const { default: NewAdmin } = await server.ssrLoadModule('/src/pages/NewAdmin.jsx');
    const { getMetadata } = await server.ssrLoadModule('/src/utils/metadata.js');
    for (const role of ['OWNER', 'ADMIN', undefined]) {
      const markup = renderToStaticMarkup(React.createElement(StaticRouter, { location: '/admin' }, React.createElement(Admin, { admin: { username: 'test-user', role } })));
      assert.equal(markup.includes('href="/admin/new"'), role === 'OWNER');
      assert.equal(markup.includes('id="new-admin-username"'), false);
      assert.equal(markup.includes('id="new-admin-password"'), false);
      const page = renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: ['/admin/new'] }, React.createElement(NewAdmin, { admin: { username: 'test-user', role } })));
      assert.equal(page.includes('id="new-admin-username"'), role === 'OWNER');
      assert.equal(page.includes('id="new-admin-password"'), role === 'OWNER');
      assert.equal(page.includes('Voltar ao dashboard'), role === 'OWNER');
      assert.equal(page.includes('name="role"'), false);
    }
    assert.equal(getMetadata('/admin/new', { products: [] }).noindex, true);
  } finally { await server.close(); }
});

test('página 404 explica o erro e oferece retorno à home e à vitrine', async () => {
  const server = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { default: NotFound } = await server.ssrLoadModule('/src/pages/NotFound.jsx');
    const markup = renderToStaticMarkup(React.createElement(StaticRouter, { location: '/missing-route' }, React.createElement(NotFound)));
    assert.match(markup, /Página não encontrada/);
    assert.match(markup, /href="\/"[^>]*>Voltar ao início/);
    assert.match(markup, /href="\/vitrine"[^>]*>Ver os produtos/);
  } finally { await server.close(); }
});
