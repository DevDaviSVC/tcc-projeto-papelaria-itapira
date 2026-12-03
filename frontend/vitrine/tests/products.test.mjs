import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { MemoryRouter, useNavigate } from 'react-router-dom';

const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', { url: 'http://localhost/' });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, sessionStorage: dom.window.sessionStorage,
  HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
dom.window.scrollTo = () => {};
// jsdom has no native modal implementation; exercise confirmation events and visibility.
dom.window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
const { createRoot, hydrateRoot } = await import('react-dom/client');
const originalFetch = globalThis.fetch;
let server, App, root, rows, calls, role, override, tokenValid, nextId, navigate;
function HistoryProbe() {
  const routerNavigate = useNavigate();
  React.useEffect(() => { navigate = routerNavigate; }, [routerNavigate]);
  return null;
}
const image = () => new File(['test-image'], 'product.png', { type: 'image/png' });
const seed = (id = 1) => ({ id, name: `Caderno ${id}`, description: 'Capa dura', price: '12.30', category: 'Escolar', image: '/test-image.png' });
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const text = () => document.querySelector('#root').textContent;
const findButton = label => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === label);
const link = label => [...document.querySelectorAll('a')].find(anchor => anchor.textContent.includes(label));
async function settle() { await act(async () => { await new Promise(resolve => setTimeout(resolve, 15)); }); }
async function click(element) {
  assert.ok(element, 'Elemento existe');
  await act(async () => element.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })));
  await settle();
}
async function mount(path, authenticated = true, strict = false) {
  if (authenticated) sessionStorage.setItem('papelaria_admin_token', 'test-token');
  root = createRoot(document.querySelector('#root'));
  const app = React.createElement(MemoryRouter, { initialEntries: [path] }, React.createElement(App), React.createElement(HistoryProbe));
  await act(async () => root.render(strict ? React.createElement(React.StrictMode, null, app) : app));
  await settle();
}
async function fill(selector, value) {
  const input = document.querySelector(selector);
  assert.ok(input, selector);
  // Use the native setter so controlled login inputs receive React change events.
  const prototype = input instanceof dom.window.HTMLTextAreaElement ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value);
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
}
async function selectImage(file = image()) {
  const input = document.querySelector('#product-image');
  Object.defineProperty(input, 'files', { configurable: true, value: [file] });
  await act(async () => input.dispatchEvent(new dom.window.Event('change', { bubbles: true })));
}
async function submit() {
  await act(async () => document.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })));
  await settle();
}
async function fillProduct() {
  await fill('#product-name', 'Caderno novo');
  await fill('#product-description', 'Descrição do produto');
  await fill('#product-price', '29,90');
  await fill('#product-category', 'Escolar');
  await selectImage();
}

before(async () => {
  server = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), define: { 'import.meta.env.VITE_WHATSAPP_NUMBER': JSON.stringify('5511000000000') }, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: 'custom' });
  ({ default: App } = await server.ssrLoadModule('/src/App.jsx'));
});
beforeEach(() => {
  rows = []; calls = []; role = 'OWNER'; override = null; tokenValid = true; nextId = 1;
  sessionStorage.clear();
  globalThis.fetch = async (path, options = {}) => {
    const method = options.method || 'GET';
    calls.push({ path, ...options, method });
    if (override) { const response = await override(path, options); if (response) return response; }
    if (path === '/auth/login') {
      assert.deepEqual(JSON.parse(options.body), { username: 'test-user', password: 'test-password' });
      return json({ token: 'test-token' });
    }
    if (path === '/admin/me') return tokenValid ? json({ admin: { id: 1, username: 'test-user', role } }) : json({ error: 'Sessão expirada' }, 401);
    if (path.startsWith('/products?')) {
      const params = new URL(path, 'http://localhost').searchParams;
      const offset = Number(params.get('offset'));
      const limit = Number(params.get('limit'));
      return json({ products: rows.slice(offset, offset + limit), pagination: { offset, limit, hasMore: rows.length > offset + limit } });
    }
    if (method === 'GET' && path.startsWith('/products/')) {
      const product = rows.find(row => String(row.id) === path.split('/')[2]);
      return product ? json({ product }) : json({ error: 'Produto não encontrado.' }, 404);
    }
    if (path.startsWith('/admin/products')) {
      assert.equal(options.headers.Authorization, 'Bearer test-token');
      if (method === 'POST') {
        assert.ok(options.body instanceof FormData);
        assert.equal(options.headers['Content-Type'], undefined);
        const product = { ...Object.fromEntries(options.body), id: nextId++, image: '/uploaded.png' };
        rows.unshift(product);
        return json({ product }, 201);
      }
      const id = Number(path.split('/')[3]);
      const product = rows.find(row => row.id === id);
      if (!product) return json({ error: 'Produto não encontrado.' }, 404);
      if (method === 'PATCH') { Object.assign(product, JSON.parse(options.body)); return json({ product }); }
      if (method === 'PUT') {
        assert.deepEqual([...options.body.keys()], ['image']);
        assert.equal(options.headers['Content-Type'], undefined);
        product.image = '/replacement.png'; return json({ product });
      }
      if (method === 'DELETE') {
        assert.deepEqual(JSON.parse(options.body), { confirm: true });
        rows = rows.filter(row => row.id !== id); return json({ message: 'Produto excluído.' });
      }
    }
    throw new Error(`Unexpected request: ${method} ${path}`);
  };
});
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
  globalThis.fetch = originalFetch;
});
after(async () => { await server?.close(); dom.window.close(); });

for (const accountRole of ['OWNER', 'ADMIN']) test(`${accountRole}: login, cadastro, listagem, edição, imagem, cancelamento e exclusão`, async () => {
  role = accountRole;
  await mount('/login', false);
  await fill('#username', 'test-user'); await fill('#password', 'test-password'); await submit();
  assert.match(text(), /Olá, test-user/);
  assert.equal(Boolean(link('Cadastrar novo administrador')), role === 'OWNER');
  await click(link('Gerenciar produtos'));
  assert.match(text(), /Nenhum produto cadastrado/);
  await click(link('Novo produto'));
  await fillProduct(); await submit();
  assert.match(text(), /Produto cadastrado com sucesso/);
  assert.match(text(), /Caderno novo/);
  assert.match(text(), /29,90/);
  assert.equal(rows[0].price, '29.90');
  const createRequest = calls.find(call => call.path === '/admin/products' && call.method === 'POST');
  assert.ok(createRequest.body instanceof FormData);
  assert.equal(createRequest.body.get('image').name, 'product.png');
  assert.equal(createRequest.headers['Content-Type'], undefined);
  await click(link('Editar'));
  assert.equal(document.querySelector('#product-name').value, 'Caderno novo');
  assert.equal(document.querySelector('#product-price').value, '29,90');
  await fill('#product-name', 'Caderno editado');
  await fill('#product-price', '0');
  await selectImage(); await submit();
  assert.match(text(), /Produto atualizado com sucesso/);
  assert.match(text(), /Caderno editado/);
  assert.equal(rows[0].price, '0.00');
  assert.equal(rows[0].image, '/replacement.png');
  await click(findButton('Excluir'));
  assert.ok(document.querySelector('dialog[open]'));
  await click(findButton('Cancelar'));
  assert.equal(calls.filter(call => call.method === 'DELETE').length, 0);
  await click(findButton('Excluir')); await click(findButton('Confirmar exclusão'));
  assert.match(text(), /excluído com sucesso/);
  assert.match(text(), /Nenhum produto cadastrado/);
  assert.equal(rows.length, 0);
});

test('resposta não JSON no login exibe erro legível e não cria sessão', async () => {
  override = path => path === '/auth/login'
    ? new Response('<html>indisponível</html>', { status: 502, headers: { 'Content-Type': 'text/html' } })
    : null;
  await mount('/login', false);
  await fill('#username', 'test-user'); await fill('#password', 'test-password'); await submit();
  assert.match(text(), /Não foi possível entrar/);
  assert.doesNotMatch(text(), /Unexpected token|SyntaxError/);
  assert.equal(sessionStorage.getItem('papelaria_admin_token'), null);
});

test('formulário pré-visualiza, remove e valida a imagem antes do envio', async () => {
  await mount('/admin/catalog/new');
  const selected = image();
  await selectImage(selected);
  assert.equal(document.querySelector('.product-form-preview').alt, 'Prévia da imagem principal do produto');
  assert.match(document.querySelector('.product-form-preview').src, /^blob:/);
  assert.ok(findButton('Remover imagem selecionada'));
  await click(findButton('Remover imagem selecionada'));
  assert.equal(document.querySelector('.product-form-preview'), null);
  await fillProduct();
  await selectImage(new File(['bad'], 'image.svg', { type: 'image/svg+xml' }));
  assert.match(text(), /JPEG, PNG ou WebP/);
  await submit();
  assert.equal(calls.filter(call => call.path === '/admin/products' && call.method === 'POST').length, 0);
});

test('cadastro exige imagem e evita envio repetido, preservando dados em falha recuperável', async () => {
  await mount('/admin/catalog/new');
  await fill('#product-name', 'Produto preservado');
  await fill('#product-price', '29,90');
  await fill('#product-category', 'Escolar');
  await submit();
  assert.match(text(), /Selecione a imagem principal/);
  await selectImage();
  let rejectUpload;
  override = (path, options) => path === '/admin/products' && options.method === 'POST'
    ? new Promise(resolve => { rejectUpload = () => resolve(json({ error: 'Storage indisponível.' }, 502)); })
    : null;
  const form = document.querySelector('form');
  await act(async () => form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })));
  await act(async () => form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(calls.filter(call => call.path === '/admin/products' && call.method === 'POST').length, 1);
  assert.equal(document.querySelector('fieldset').disabled, true);
  rejectUpload();
  await settle();
  assert.match(text(), /Storage indisponível/);
  assert.equal(document.querySelector('#product-name').value, 'Produto preservado');
  assert.equal(document.querySelector('#product-price').value, '29,90');
});

test('anônimo e sessão inválida não acessam nenhuma tela de produtos', async () => {
  for (const route of ['/admin/catalog', '/admin/catalog/new', '/admin/catalog/1/edit']) {
    await mount(route, false);
    assert.ok(document.querySelector('#loginForm'));
    assert.equal(calls.some(call => call.path.startsWith('/products')), false);
    await act(async () => root.unmount()); root = null;
  }
  tokenValid = false;
  await mount('/admin/catalog');
  assert.ok(document.querySelector('#loginForm'));
  assert.equal(sessionStorage.getItem('papelaria_admin_token'), null);
});

test('ADMIN continua sem acesso ao cadastro de administradores', async () => {
  role = 'ADMIN';
  await mount('/admin/new');
  assert.match(text(), /Olá, test-user/);
  assert.equal(document.querySelector('#new-admin-username'), null);
});

test('papel desconhecido não acessa gerenciamento', async () => {
  role = 'CUSTOMER'; await mount('/admin/catalog');
  assert.ok(document.querySelector('#loginForm'));
  assert.equal(calls.some(call => call.path.startsWith('/products')), false);
});

test('carregamento da listagem é anunciado antes da resposta', async () => {
  let resolve;
  override = path => path.startsWith('/products?') ? new Promise(done => { resolve = done; }) : null;
  await mount('/admin/catalog');
  assert.match(text(), /Carregando produtos/);
  await act(async () => resolve(json({ products: [], pagination: { hasMore: false } })));
  assert.match(text(), /Nenhum produto cadastrado/);
});

test('cadastro pendente bloqueia envios duplicados', async () => {
  await mount('/admin/catalog/new'); await fillProduct();
  let resolve;
  override = (path, options) => options.method === 'POST' ? new Promise(done => { resolve = done; }) : null;
  await submit(); await submit();
  assert.ok(document.querySelector('fieldset').disabled);
  assert.equal(calls.filter(call => call.method === 'POST').length, 1);
  await act(async () => resolve(json({ product: seed() }, 201)));
  await settle();
  assert.match(text(), /Produto cadastrado com sucesso/);
});

test('preços inválidos, nome vazio e arquivos inválidos não são enviados', async () => {
  await mount('/admin/catalog/new'); await fillProduct();
  for (const price of ['-1', '1,234', '100000000', 'abc']) {
    await fill('#product-price', price); await submit();
    assert.match(text(), /Informe um preço/);
  }
  await fill('#product-price', '10,00'); await fill('#product-name', '   '); await submit();
  assert.match(text(), /Confira o nome/);
  await fill('#product-name', 'Caderno');
  await selectImage(new File(['x'], 'file.svg', { type: 'image/svg+xml' }));
  assert.match(text(), /JPEG, PNG ou WebP/);
  await selectImage(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' }));
  assert.match(text(), /no máximo 5 MiB/);
  await submit(); assert.match(text(), /Selecione a imagem principal/);
  assert.equal(calls.some(call => call.method === 'POST'), false);
});

test('edição mantém a imagem quando nenhum arquivo é escolhido', async () => {
  rows = [seed()]; await mount('/admin/catalog/1/edit');
  await fill('#product-description', ''); await submit();
  assert.equal(rows[0].description, '');
  assert.equal(rows[0].image, '/test-image.png');
  assert.equal(calls.some(call => call.method === 'PUT'), false);
});

test('falha parcial na imagem preserva o formulário e permite nova tentativa', async () => {
  rows = [seed()]; await mount('/admin/catalog/1/edit');
  override = (path, options) => options.method === 'PUT' ? json({ error: 'Storage indisponível.' }, 502) : null;
  await fill('#product-name', 'Nome salvo'); await selectImage(); await submit();
  assert.equal(rows[0].name, 'Nome salvo');
  assert.match(text(), /Os dados foram salvos/);
  assert.equal(document.querySelector('#product-name').value, 'Nome salvo');
  override = null; await submit();
  assert.match(text(), /Produto atualizado com sucesso/);
  assert.equal(rows.length, 1);
});

for (const status of [401, 403]) test(`escrita ${status} informa o problema e bloqueia reenvio`, async () => {
  await mount('/admin/catalog/new'); await fillProduct();
  override = (path, options) => options.method === 'POST' ? json({ error: 'Acesso negado' }, status) : null;
  await submit();
  assert.ok(document.querySelector('fieldset').disabled);
  assert.match(text(), status === 401 ? /Sua sessão expirou/ : /não tem permissão/);
  if (status === 401) assert.equal(sessionStorage.getItem('papelaria_admin_token'), null);
});

test('erro de conexão e validação da API mantêm os dados preenchidos', async () => {
  await mount('/admin/catalog/new'); await fillProduct();
  override = (path, options) => { if (options.method === 'POST') throw new TypeError('offline'); };
  await submit(); assert.match(text(), /Confira sua conexão/);
  assert.equal(document.querySelector('#product-name').value, 'Caderno novo');
  override = (path, options) => options.method === 'POST' ? json({ error: 'Imagem corrompida.' }, 415) : null;
  await submit(); assert.match(text(), /Imagem corrompida/);
});

test('paginação volta à página anterior após excluir o último item', async () => {
  rows = Array.from({ length: 21 }, (_, index) => seed(index + 1));
  await mount('/admin/catalog'); await click(findButton('Próxima'));
  assert.match(text(), /Página 2/);
  await click(findButton('Excluir')); await click(findButton('Confirmar exclusão'));
  assert.match(text(), /Página 1/);
  assert.equal(rows.length, 20);
});

for (const count of [0, 1, 5, 20, 21, 40, 41]) test(`admin: limites, itens distintos e retorno com ${count} produtos`, async () => {
  rows = Array.from({ length: count }, (_, index) => seed(index + 1));
  await mount('/admin/catalog');
  if (!count) {
    assert.match(text(), /Nenhum produto cadastrado/);
    assert.equal(findButton('Próxima'), undefined);
    return;
  }
  const seen = [];
  const pages = Math.ceil(count / 20);
  for (let page = 1; page <= pages; page++) {
    assert.match(text(), new RegExp(`Página ${page}`));
    assert.equal(findButton('Anterior').disabled, page === 1);
    assert.equal(findButton('Próxima').disabled, page === pages);
    const cells = [...document.querySelectorAll('tbody small')].map(cell => Number(cell.textContent.slice(1)));
    assert.equal(cells.length, Math.min(20, count - (page - 1) * 20));
    seen.push(...cells);
    if (page < pages) await click(findButton('Próxima'));
  }
  assert.deepEqual(seen, rows.map(row => row.id));
  for (let page = pages - 1; page >= 1; page--) {
    await click(findButton('Anterior'));
    assert.match(text(), new RegExp(`Página ${page}`));
    assert.equal(document.querySelector('tbody small').textContent, `#${(page - 1) * 20 + 1}`);
  }
});

test('admin: edição, cancelamento e histórico preservam a página da listagem', async () => {
  rows = Array.from({ length: 41 }, (_, index) => seed(index + 1));
  await mount('/admin/catalog');
  await click(findButton('Próxima'));
  assert.match(link('Editar').href, /\/21\/edit\?page=2$/);
  await click(link('Editar'));
  await fill('#product-name', 'Editado na página dois'); await submit();
  assert.match(text(), /Página 2/);
  assert.match(text(), /Editado na página dois/);
  await click(link('Novo produto')); await click(link('Voltar à listagem'));
  assert.match(text(), /Página 2/);
  await click(findButton('Próxima'));
  assert.match(text(), /Página 3/);
  await act(async () => navigate(-1)); await settle();
  assert.match(text(), /Página 2/);
  await act(async () => navigate(1)); await settle();
  assert.match(text(), /Página 3/);
});

test('admin: página direta inexistente recupera sem percorrer páginas vazias', async () => {
  rows = [seed()];
  await mount('/admin/catalog?page=100000');
  assert.match(text(), /Página 1/);
  assert.equal(calls.filter(call => call.path.startsWith('/products?')).length, 2);
});

for (const page of ['-1', '0', 'abc', '1.5', '999999999999999999']) test(`admin: página inválida ${page} usa a primeira página`, async () => {
  rows = [seed()]; await mount(`/admin/catalog?page=${page}`);
  assert.match(text(), /Página 1/);
  assert.equal(calls.find(call => call.path.startsWith('/products?')).path, '/products?limit=20&offset=0');
});

test('admin: login retoma a URL protegida e sua paginação', async () => {
  rows = Array.from({ length: 21 }, (_, index) => seed(index + 1));
  await mount('/admin/catalog?page=2', false);
  await fill('#username', 'test-user'); await fill('#password', 'test-password'); await submit();
  assert.match(text(), /Página 2/);
  assert.equal(document.querySelector('tbody small').textContent, '#21');
});

test('admin: retorno do editor inexistente conserva a página', async () => {
  rows = Array.from({ length: 21 }, (_, index) => seed(index + 1));
  await mount('/admin/catalog/999/edit?page=2');
  assert.match(text(), /Produto não encontrado/);
  await click(link('Voltar à listagem'));
  assert.match(text(), /Página 2/);
});

test('admin: resposta de paginação inválida pode ser recuperada', async () => {
  rows = [seed()];
  override = path => path.startsWith('/products?') ? json({ products: rows }) : null;
  await mount('/admin/catalog');
  assert.match(text(), /paginação inválida/);
  override = null; await click(findButton('Tentar novamente'));
  assert.match(text(), /Página 1/);
});

test('listagem mostra falha e permite tentar novamente; editor trata 404', async () => {
  override = path => path.startsWith('/products?') ? json({ error: 'Serviço indisponível.' }, 503) : null;
  await mount('/admin/catalog'); assert.match(text(), /Serviço indisponível/);
  override = null; await click(findButton('Tentar novamente'));
  assert.match(text(), /Nenhum produto cadastrado/);
  await act(async () => root.unmount()); root = null;
  await mount('/admin/catalog/999/edit');
  assert.match(text(), /Produto não encontrado/);
  assert.equal(document.querySelector('#product-name'), null);
});

test('avisos de limpeza são mostrados sem repetir a exclusão', async () => {
  rows = [seed()]; await mount('/admin/catalog');
  override = (path, options) => {
    if (options.method === 'DELETE') { rows = []; return json({ warnings: ['Limpeza da imagem pendente.'] }); }
  };
  await click(findButton('Excluir')); await click(findButton('Confirmar exclusão'));
  assert.match(text(), /Limpeza da imagem pendente/);
  assert.equal(calls.filter(call => call.method === 'DELETE').length, 1);
});

test('vitrine pública lê todas as páginas, sem JWT e sem duplicar consultas de metadados', async () => {
  rows = Array.from({ length: 101 }, (_, index) => seed(index + 1));
  await mount('/vitrine', false);
  assert.equal(document.querySelectorAll('.product-card').length, 101);
  const reads = calls.filter(call => call.path.startsWith('/products?'));
  assert.equal(reads.length, 2);
  assert.equal(reads[1].path, '/products?limit=100&offset=100');
  assert.equal(reads[0].headers.Authorization, undefined);
  assert.equal(reads[0].cache, 'no-store');
  assert.match(text(), /12,30/);
  assert.equal(document.querySelector('.product-card img').alt, 'Caderno 101');
  assert.equal(calls.some(call => call.path.includes('catalog.json')), false);
});

test('busca, categorias reais e ordenação não fazem novas requisições', async () => {
  rows = [{ ...seed(1), name: 'Lápis azul', category: 'Arte & Pintura', price: '9.00' },
    { ...seed(2), name: 'Caderno', category: null, price: '20.00' }];
  await mount('/vitrine', false);
  await fill('#productSearch', 'lapis'); await settle();
  assert.equal(document.querySelectorAll('.product-card').length, 1);
  assert.match(document.querySelector('.product-card').textContent, /Lápis azul/);
  await fill('#productSearch', ''); await settle();
  await click([...document.querySelectorAll('.category-button')].find(button => button.textContent.includes('Sem categoria')));
  assert.equal(document.querySelectorAll('.product-card').length, 1);
  assert.match(document.querySelector('.product-card').textContent, /Caderno/);
  await click([...document.querySelectorAll('.category-button')].find(button => button.textContent.includes('Todos')));
  const select = document.querySelector('#productSort');
  await act(async () => { select.value = 'price-low'; select.dispatchEvent(new dom.window.Event('change', { bubbles: true })); });
  assert.match(document.querySelector('.product-card').textContent, /Lápis azul/);
  assert.equal(calls.filter(call => call.path.startsWith('/products?')).length, 1);
});

test('busca e categoria alcançam produtos depois da primeira página da API', async () => {
  rows = Array.from({ length: 101 }, (_, index) => seed(index + 1));
  rows[100] = { ...seed(101), name: 'Lápis especial', category: 'Arte', price: '1.20' };
  await mount('/vitrine?q=lapis&cat=category%3AArte&sort=price-low', false);
  assert.equal(document.querySelectorAll('.product-card').length, 1);
  assert.match(document.querySelector('.product-card').textContent, /Lápis especial/);
  assert.equal(calls.filter(call => call.path.startsWith('/products?')).length, 2);
  await click(findButton('Atualizar produtos'));
  assert.equal(document.querySelectorAll('.product-card').length, 1);
});

for (const path of ['/vitrine?q=Caderno&sort=price-low', '/product/1', '/product/1/']) test(`HTML inicial hidrata sem divergências: ${path}`, async () => {
  rows = [seed()];
  const { renderCatalog } = await server.ssrLoadModule('/src/prerender.jsx');
  const snapshot = renderCatalog(path, path.startsWith('/vitrine') ? rows : null, path.startsWith('/product') ? rows[0] : null);
  document.querySelector('#root').innerHTML = snapshot.html;
  const heading = document.querySelector('h1');
  const errors = [];
  await act(async () => {
    root = hydrateRoot(document.querySelector('#root'), React.createElement(MemoryRouter, { initialEntries: [path] },
      React.createElement(App, { initialData: snapshot.initialData })), { onRecoverableError: error => errors.push(error.message) });
  });
  await settle();
  assert.deepEqual(errors, []);
  assert.equal(document.querySelector('h1'), heading);
  assert.match(text(), /Caderno 1/);
});

test('metadados e dados estruturados acompanham produto, vitrine e administração', async () => {
  rows = [seed()]; await mount('/product/1');
  let data = JSON.parse(document.getElementById('structured-data').textContent);
  assert.equal(data['@graph'][0]['@type'], 'Product');
  assert.equal(data['@graph'][0].name, 'Caderno 1');
  assert.equal(data['@graph'][1]['@type'], 'BreadcrumbList');
  assert.equal(data['@graph'][0].offers, undefined);
  assert.equal(document.querySelector('meta[name="twitter:title"]').content, document.title);
  await click(link('Voltar à vitrine'));
  data = JSON.parse(document.getElementById('structured-data').textContent);
  assert.equal(data['@type'], 'Store');
  await click(link('Área do admin'));
  assert.equal(document.getElementById('structured-data'), null);
  assert.match(document.querySelector('meta[name="robots"]').content, /noindex/);
});

test('consulta expirada oferece erro recuperável sem carregar indefinidamente', async () => {
  const timeout = AbortSignal.timeout;
  AbortSignal.timeout = () => AbortSignal.abort(new DOMException('Timeout', 'TimeoutError'));
  override = (path, options) => { if (path.startsWith('/products?')) throw options.signal.reason; };
  try {
    await mount('/admin/catalog');
    assert.match(text(), /demorou para responder/);
    assert.ok(findButton('Tentar novamente'));
  } finally { AbortSignal.timeout = timeout; }
});

test('navegação, detalhe numérico, WhatsApp codificado, título e categoria', async () => {
  rows = [{ ...seed(), name: 'Caderno & lápis #1', category: 'Arte & Pintura' }];
  await mount('/vitrine', false);
  await click(document.querySelector('.product-card a'));
  assert.equal(document.querySelector('h1').textContent, 'Caderno & lápis #1');
  assert.ok(calls.some(call => call.path === '/products/1'));
  assert.match(document.title, /Caderno & lápis #1/);
  const whatsapp = new URL(link('Conversar no WhatsApp').href);
  assert.equal(whatsapp.hostname, 'wa.me');
  assert.equal(whatsapp.pathname, '/5511000000000');
  assert.match(whatsapp.searchParams.get('text'), /Caderno & lápis #1/);
  assert.match(whatsapp.searchParams.get('text'), /12,30/);
  await click(document.querySelector('.product-details > .eyebrow'));
  assert.equal(document.querySelectorAll('.product-card').length, 1);
  assert.ok([...document.querySelectorAll('.category-button')].some(button => button.getAttribute('aria-pressed') === 'true' && button.textContent.includes('Arte & Pintura')));
});

test('produto carrega mesmo se a consulta de relacionados falhar', async () => {
  rows = [seed()];
  override = path => path.startsWith('/products?') ? json({ error: 'Falha temporária' }, 503) : null;
  await mount('/product/1', false);
  assert.equal(document.querySelector('h1').textContent, 'Caderno 1');
  assert.ok(link('Conversar no WhatsApp'));
});

test('atualização traz alterações, novas imagens e exclusões sem deploy', async () => {
  rows = [seed()]; await mount('/vitrine', false);
  rows[0] = { ...seed(), name: 'Nome atualizado', price: '8.50', image: '/new-image.png' };
  await click(findButton('Atualizar produtos'));
  assert.match(text(), /Nome atualizado/); assert.match(text(), /8,50/);
  assert.match(document.querySelector('.product-card img').src, /new-image.png$/);
  rows = []; await click(findButton('Atualizar produtos'));
  assert.equal(document.querySelectorAll('.product-card').length, 0);
  assert.match(text(), /Nenhum produto cadastrado/);
});

test('CRUD administrativo aparece nas próximas consultas da vitrine', async () => {
  await mount('/admin/catalog/new'); await fillProduct(); await submit();
  await click([...document.querySelectorAll('.site-nav a')].find(anchor => anchor.textContent === 'Produtos'));
  assert.match(document.querySelector('.product-card').textContent, /Caderno novo/);
  await click(link('Área do admin')); await click(link('Gerenciar produtos')); await click(link('Editar'));
  await fill('#product-name', 'Alterado pela administração'); await selectImage(); await submit();
  await click([...document.querySelectorAll('.site-nav a')].find(anchor => anchor.textContent === 'Produtos'));
  assert.match(document.querySelector('.product-card').textContent, /Alterado pela administração/);
  assert.match(document.querySelector('.product-card img').src, /replacement.png$/);
  await click(link('Área do admin')); await click(link('Gerenciar produtos'));
  await click(findButton('Excluir')); await click(findButton('Confirmar exclusão'));
  await click([...document.querySelectorAll('.site-nav a')].find(anchor => anchor.textContent === 'Produtos'));
  assert.match(text(), /Nenhum produto cadastrado/);
});

test('imagem quebrada usa fallback e nova URL pode ser carregada', async () => {
  rows = [seed()]; await mount('/vitrine', false);
  await act(async () => document.querySelector('.product-card img').dispatchEvent(new dom.window.Event('error')));
  assert.ok(document.querySelector('[aria-label="Imagem indisponível de Caderno 1"]'));
  rows[0].image = '/fixed.png'; await click(findButton('Atualizar produtos'));
  assert.match(document.querySelector('.product-card img').src, /fixed.png$/);
});

for (const malformed of [{}, { products: null }, { products: [{ id: 1, name: 'Preço inválido', price: 'abc' }], pagination: { hasMore: false, limit: 20, offset: 0 } }]) {
  test(`resposta inesperada na vitrine não deixa tela em branco: ${JSON.stringify(malformed)}`, async () => {
    override = path => path.startsWith('/products?') ? json(malformed) : null;
    await mount('/vitrine', false);
    assert.match(text(), /dados de produtos inválidos/);
    override = null; await click(findButton('Tentar novamente'));
    assert.match(text(), /Nenhum produto cadastrado/);
  });
}

test('erro de conexão público oferece nova tentativa', async () => {
  override = path => { if (path.startsWith('/products?')) throw new TypeError('offline'); };
  await mount('/vitrine', false); assert.match(text(), /Confira sua conexão/);
  override = null; rows = [seed()]; await click(findButton('Tentar novamente'));
  assert.equal(document.querySelectorAll('.product-card').length, 1);
});

test('produto inexistente e removido retorna estado 404 e noindex', async () => {
  rows = [seed()]; await mount('/product/1', false);
  rows = []; await click(findButton('Atualizar produto'));
  assert.match(text(), /Página não encontrada/);
  assert.equal(document.querySelector('meta[name="robots"]').content, 'noindex, nofollow');
});

test('falha de produto permite repetir; ID inválido não é consultado', async () => {
  rows = [seed()];
  override = path => path === '/products/1' ? json({ error: 'Produto temporariamente indisponível.' }, 503) : null;
  await mount('/product/1', false); assert.match(text(), /temporariamente indisponível/);
  override = null; await click(findButton('Tentar novamente'));
  assert.equal(document.querySelector('h1').textContent, 'Caderno 1');
  await act(async () => root.unmount()); root = null;
  await mount('/product/invalid', false);
  assert.match(text(), /Página não encontrada/);
  assert.equal(calls.some(call => call.path === '/products/invalid'), false);
});

test('sair da página cancela a consulta e ignora respostas atrasadas', async () => {
  let resolve, signal;
  rows = [seed()];
  override = (path, options) => {
    if (path === '/products/1') { signal = options.signal; return new Promise(done => { resolve = done; }); }
  };
  await mount('/product/1', false); assert.match(text(), /Carregando produtos/);
  await click([...document.querySelectorAll('.site-nav a')].find(anchor => anchor.textContent === 'Produtos'));
  assert.equal(signal.aborted, true);
  await act(async () => resolve(json({ product: seed() })));
  assert.equal(document.querySelector('h1').textContent, 'Um mundo de possibilidades');
});

test('StrictMode consulta o catálogo e o detalhe apenas uma vez por montagem', async () => {
  rows = [seed()];
  await mount('/product/1', false, true);
  assert.equal(document.querySelector('h1').textContent, 'Caderno 1');
  assert.equal(calls.filter(call => call.path.startsWith('/products?')).length, 1);
  assert.equal(calls.filter(call => call.path === '/products/1').length, 1);
});

test('vitrine anuncia carregamento e catálogo vazio sem produtos fictícios', async () => {
  let resolve;
  override = path => path.startsWith('/products?') ? new Promise(done => { resolve = done; }) : null;
  await mount('/vitrine', false);
  assert.match(document.querySelector('[role="status"]').textContent, /Carregando produtos/);
  await act(async () => resolve(json({ products: [], pagination: { limit: 100, offset: 0, hasMore: false } })));
  assert.match(text(), /Nenhum produto cadastrado/);
  assert.equal(document.querySelectorAll('.product-card').length, 0);
});

for (const malformed of [null, {}, { product: { ...seed(), id: 2 } }]) {
  test(`detalhe rejeita resposta inesperada e permite nova tentativa: ${JSON.stringify(malformed)}`, async () => {
    rows = [seed()];
    override = path => path === '/products/1' ? json(malformed) : null;
    await mount('/product/1', false);
    assert.match(document.querySelector('[role="alert"]').textContent, /dados de produtos inválidos/);
    assert.equal(link('Conversar no WhatsApp'), undefined);
    override = null; await click(findButton('Tentar novamente'));
    assert.equal(document.querySelector('h1').textContent, 'Caderno 1');
  });
}

for (const body of [null, { error: { detail: 'invalid envelope' } }]) {
  test(`erro HTTP com corpo inesperado exibe mensagem legível: ${JSON.stringify(body)}`, async () => {
    override = path => path.startsWith('/products?') ? json(body, 503) : null;
    await mount('/vitrine', false);
    assert.match(document.querySelector('[role="alert"]').textContent, /Não foi possível concluir a operação/);
    override = null; await click(findButton('Tentar novamente'));
    assert.match(text(), /Nenhum produto cadastrado/);
  });
}

test('HTML inesperado e paginação sem progresso não causam tela vazia ou loop', async () => {
  override = path => path.startsWith('/products?') ? new Response('<html>Erro do proxy</html>') : null;
  await mount('/vitrine', false);
  assert.match(text(), /dados de produtos inválidos/);
  override = path => path.startsWith('/products?')
    ? json({ products: [seed()], pagination: { limit: 100, offset: Number(new URL(path, 'http://localhost').searchParams.get('offset')), hasMore: true } }) : null;
  await click(findButton('Tentar novamente'));
  assert.match(text(), /dados de produtos inválidos/);
  assert.equal(calls.filter(call => call.path.startsWith('/products?')).length, 3);
});

test('produto sem imagem ou com URL insegura usa fallback acessível', async () => {
  rows = [{ ...seed(1), image: null }, { ...seed(2), image: 'javascript:alert(1)' }];
  await mount('/vitrine', false);
  assert.equal(document.querySelectorAll('.product-card img').length, 0);
  assert.equal(document.querySelectorAll('.product-card [role="img"]').length, 2);
});

test('sem variável de WhatsApp configurada, contato usa o número oficial', async () => {
  const unconfigured = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)),
    define: { 'import.meta.env.VITE_WHATSAPP_NUMBER': JSON.stringify('') },
    optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, ws: false }, appType: 'custom' });
  try {
    const { getContactLink } = await unconfigured.ssrLoadModule('/src/utils/format.js');
    const contact = new URL(getContactLink(seed()));
    assert.equal(contact.hostname, 'wa.me');
    assert.equal(contact.pathname, '/5519996632625');
  } finally { await unconfigured.close(); }
});
