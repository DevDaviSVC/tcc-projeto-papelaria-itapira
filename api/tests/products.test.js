import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import sharp from 'sharp';

Object.assign(process.env, {
    DATABASE_URL: '', DB_HOST: 'localhost', DB_PORT: '5432', DB_NAME: 'test', DB_USER: 'test', DB_PASSWORD: 'test',
    DB_SSL_CA_PATH: fileURLToPath(import.meta.url), JWT_SECRET: 'product-tests-only-012345678901234567890123456789', JWT_EXPIRES_IN: '1h',
});
const { default: pool } = await import('../config/database.js');
pool.query = async () => { throw new Error('Unexpected database access in product HTTP tests'); };
const { default: adminModel } = await import('../models/adminModel.js');
const { default: products } = await import('../models/productModel.js');
const { default: storage } = await import('../services/productStorage.js');
const { default: app } = await import('../app.js');
const { getAuthConfig } = await import('../config/auth.js');
const { default: HttpError } = await import('../utils/httpError.js');
let server, origin, rows, images, removed, uploads, createFailure, imageConflict, storageFailure, deleteFailure, currentRole;
const imageBuffer = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#8844ff' } }).png().toBuffer();
const input = { name: 'Caderno', description: 'Capa dura', price: '12.30', category: 'Escolar' };
const token = (role = 'OWNER', options = {}) => {
    const config = getAuthConfig();
    return jwt.sign({ id: role === 'ADMIN' ? 2 : 1, role }, config.secret, {
        algorithm: config.algorithm, issuer: config.issuer, audience: config.audience,
        subject: role === 'ADMIN' ? '2' : '1', expiresIn: '1h', ...options,
    });
};
const request = (path, { method = 'GET', body, auth } = {}) => fetch(origin + path, {
    method, headers: { ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
        ...(body !== undefined && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
});
function form(data = input, buffer = imageBuffer, mime = 'image/png') {
    const result = new FormData();
    for (const [key, value] of Object.entries(data)) result.append(key, value);
    if (buffer !== null) result.append('image', new Blob([buffer], { type: mime }), 'product.png');
    return result;
}
const create = (body = form(), auth = token()) => request('/admin/products', { method: 'POST', body, auth });

before(async () => {
    adminModel.findById = async id => currentRole === 'REMOVED' ? undefined : { id, username: 'test-admin', role: currentRole || (Number(id) === 2 ? 'ADMIN' : 'OWNER') };
    products.list = async ({ limit, offset }) => rows.slice().reverse().slice(offset, offset + limit + 1);
    products.findById = async id => rows.find(row => row.id === id);
    products.usesImage = async image => rows.some(row => row.image === image);
    products.create = async (data, image) => {
        if (createFailure) throw new Error('private SQL credentials');
        const row = { id: rows.length + 1, ...data, image, created_at: '2026-11-02T00:00:00.000Z', updated_at: '2026-11-02T00:00:00.000Z' };
        rows.push(row); return row;
    };
    products.update = async (id, data) => { const row = await products.findById(id); if (row) Object.assign(row, data); return row; };
    products.replaceImage = async (id, previous, image) => {
        if (imageConflict) return undefined;
        const row = await products.findById(id);
        if (!row || row.image !== previous) return undefined;
        return (rows[rows.indexOf(row)] = { ...row, image });
    };
    products.remove = async id => { const row = await products.findById(id); rows = rows.filter(row => row.id !== id); return row; };
    storage.upload = async buffer => {
        if (storageFailure) throw new HttpError(502, 'Não foi possível armazenar a imagem. Tente novamente.');
        assert.equal((await sharp(buffer).metadata()).format, 'webp');
        uploads++;
        const image = `https://example.supabase.co/product-${uploads}.webp`; images.add(image); return image;
    };
    storage.remove = async image => { if (deleteFailure) throw new Error('Storage unavailable'); removed.push(image); images.delete(image); };
    server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); origin = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(() => {
    rows = []; images = new Set(); removed = []; uploads = 0;
    createFailure = imageConflict = storageFailure = deleteFailure = false; currentRole = undefined;
});
after(async () => { await new Promise(resolve => server.close(resolve)); await pool.end(); });

for (const role of ['OWNER', 'ADMIN']) test(`${role}: cria, consulta, edita, troca imagem e exclui produto`, async () => {
    const auth = token(role);
    const created = await create(form(), auth);
    assert.equal(created.status, 201); assert.equal(created.headers.get('location'), '/products/1');
    const { product } = await created.json();
    assert.equal(product.price, '12.30'); assert.equal(product.name, input.name);
    const page = await request(`/product/${product.id}`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Caderno \| Papelaria Itapira/);
    assert.match(await (await request('/sitemap.xml')).text(), new RegExp(`/product/${product.id}<`));
    const list = await request('/products'); assert.equal(list.status, 200);
    assert.deepEqual((await list.json()).products, [product]);
    const single = await request('/products/1'); assert.equal(single.status, 200); assert.deepEqual(await single.json(), { product });
    const edited = await request('/admin/products/1', { method: 'PATCH', body: { name: 'Novo nome', price: '0', description: null }, auth });
    assert.equal(edited.status, 200); const updated = (await edited.json()).product;
    assert.equal(updated.price, '0.00'); assert.equal(updated.description, null); assert.equal(updated.image, product.image);
    assert.match(await (await request(`/product/${product.id}`)).text(), /Novo nome \| Papelaria Itapira/);
    const replaced = await request('/admin/products/1/image', { method: 'PUT', body: form({}), auth });
    assert.equal(replaced.status, 200); assert.notEqual((await replaced.json()).product.image, product.image);
    assert.deepEqual(removed, [product.image]); assert.equal(images.size, 1);
    const deleted = await request('/admin/products/1', { method: 'DELETE', body: { confirm: true }, auth });
    assert.equal(deleted.status, 200); assert.equal(images.size, 0);
    assert.equal((await request('/products/1')).status, 404);
    assert.equal((await request(`/product/${product.id}`)).status, 404);
    assert.doesNotMatch(await (await request('/sitemap.xml')).text(), new RegExp(`/product/${product.id}<`));
});

test('listagem vazia, paginação limitada e validação de parâmetros', async () => {
    assert.deepEqual(await (await request('/products')).json(), { products: [], pagination: { limit: 20, offset: 0, hasMore: false } });
    await create(); await create();
    const page = await (await request('/products?limit=1&offset=0')).json();
    assert.equal(page.products.length, 1); assert.equal(page.products[0].id, 2); assert.equal(page.pagination.hasMore, true);
    for (const query of ['limit=0', 'limit=101', 'offset=-1', 'offset=1.5', 'limit=1&limit=2', 'q=test', 'offset=2147483648']) assert.equal((await request(`/products?${query}`)).status, 400, query);
});

test('campos inválidos não chegam ao Storage; preço decimal não é arredondado silenciosamente', async () => {
    const invalid = [{ ...input, name: '' }, { ...input, name: 'x'.repeat(101) }, { ...input, price: '-1' },
        { ...input, price: '12.345' }, { ...input, price: '1e2' }, { ...input, price: '1,50' }, { ...input, price: '100000000' },
        { ...input, price: 'NaN' }, { ...input, category: '' }, { ...input, role: 'OWNER' }, { ...input, image: 'https://evil.example/file' },
        { name: 'Sem preço' }, { ...input, description: 'x'.repeat(5001) }];
    for (const data of invalid) assert.equal((await create(form(data))).status, 400, JSON.stringify(data).slice(0, 120));
    assert.equal(uploads, 0);
    assert.equal((await create(form({ ...input, price: '99999999.99' }))).status, 201);
});

test('requisições malformadas e campos não permitidos na edição', async () => {
    for (const body of [[], {}, null, { price: true }, { image: 'https://evil.example' }, { name: ' ' }, { id: 3 }]) {
        assert.equal((await request('/admin/products/1', { method: 'PATCH', auth: token(), body })).status, 400);
    }
    const malformed = await fetch(origin + '/admin/products/1', { method: 'PATCH', headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' }, body: '{' });
    assert.equal(malformed.status, 400);
    const invalidMultipart = await fetch(origin + '/admin/products', { method: 'POST', headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'multipart/form-data; boundary=broken' }, body: 'invalid' });
    assert.equal(invalidMultipart.status, 400);
    assert.equal((await create(input)).status, 415);
});

test('produto ausente e IDs inválidos', async () => {
    for (const id of ['0', '-1', 'abc', '1.5', '2147483648', '1%20OR%201=1']) assert.equal((await request(`/products/${id}`)).status, 400);
    assert.equal((await request('/products/999')).status, 404);
    assert.equal((await request('/admin/products/999', { method: 'PATCH', body: { name: 'Novo' }, auth: token() })).status, 404);
    assert.equal((await request('/admin/products/999/image', { method: 'PUT', body: form({}), auth: token() })).status, 404);
    assert.equal((await request('/admin/products/999', { method: 'DELETE', body: { confirm: true }, auth: token() })).status, 404);
    assert.equal(uploads, 0);
});

test('JWT ausente, adulterado, expirado, papel inválido e conta removida não escrevem', async () => {
    for (const auth of [undefined, 'invalid', token('OWNER', { expiresIn: -1 }), token('CUSTOMER')]) {
        for (const [path, method, body] of [['/admin/products', 'POST', form()], ['/admin/products/1', 'PATCH', input], ['/admin/products/1', 'DELETE', { confirm: true }], ['/admin/products/1/image', 'PUT', form({})]]) {
            assert.equal((await request(path, { method, body, auth })).status, 401);
        }
    }
    for (const role of ['CUSTOMER', 'REMOVED']) { currentRole = role; assert.equal((await create()).status, 401); }
    assert.equal(rows.length, 0); assert.equal(uploads, 0);
});

test('exclusão exige confirmação e não remove produto por acidente', async () => {
    await create();
    for (const body of [undefined, {}, { confirm: false }, { confirm: 'true' }, { confirm: true, extra: true }]) assert.equal((await request('/admin/products/1', { method: 'DELETE', body, auth: token() })).status, 400);
    assert.equal(rows.length, 1);
});

test('upload rejeita arquivo ausente, extra, muito grande, falso MIME e conteúdo corrompido', async () => {
    assert.equal((await create(form(input, null))).status, 400);
    assert.equal((await create(form(input, Buffer.from('<svg/>'), 'image/svg+xml'))).status, 415);
    assert.equal((await create(form(input, Buffer.from('not an image')))).status, 415);
    assert.equal((await create(form(input, imageBuffer, 'image/jpeg'))).status, 415);
    assert.equal((await create(form(input, Buffer.alloc(5 * 1024 * 1024 + 1)))).status, 413);
    const duplicate = form(); duplicate.append('image', new Blob([imageBuffer], { type: 'image/png' }), 'second.png');
    assert.equal((await create(duplicate)).status, 400);
    const massive = await sharp({ create: { width: 5001, height: 5000, channels: 3, background: 'white' } }).png().toBuffer();
    assert.equal((await create(form(input, massive))).status, 415);
    assert.equal(uploads, 0);
});

test('falha no upload não cria produto; falha SQL limpa imagem sem expor detalhes', async () => {
    storageFailure = true; assert.equal((await create()).status, 502); assert.equal(rows.length, 0);
    storageFailure = false; createFailure = true;
    const response = await create(); assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: 'Erro interno do servidor' });
    assert.equal(rows.length, 0); assert.equal(images.size, 0);
});

test('concorrência na troca retorna 409 e remove apenas o novo upload', async () => {
    await create(); const originalImage = rows[0].image; imageConflict = true;
    const response = await request('/admin/products/1/image', { method: 'PUT', body: form({}), auth: token() });
    assert.equal(response.status, 409); assert.equal(rows[0].image, originalImage);
    assert.equal(images.size, 1); assert.ok(images.has(originalImage));
});

test('falha na limpeza é explícita sem reportar falha de uma exclusão já concluída', async () => {
    await create(); deleteFailure = true;
    const response = await request('/admin/products/1', { method: 'DELETE', body: { confirm: true }, auth: token() });
    assert.equal(response.status, 200); assert.equal((await response.json()).warnings.length, 1); assert.equal(rows.length, 0);
});

test('falha de banco na leitura é sanitizada', async () => {
    const original = products.list;
    products.list = async () => { throw new Error('private SQL'); };
    try { const response = await request('/products'); assert.equal(response.status, 500); assert.deepEqual(await response.json(), { error: 'Erro interno do servidor' }); }
    finally { products.list = original; }
});
