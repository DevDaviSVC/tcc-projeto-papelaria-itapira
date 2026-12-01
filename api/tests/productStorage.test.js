import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import storage, { managedImagePath } from '../services/productStorage.js';
import { getStorageConfig } from '../config/storage.js';

const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };
afterEach(() => {
    globalThis.fetch = originalFetch;
    for (const key of ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_STORAGE_BUCKET']) {
        if (originalEnv[key] === undefined) delete process.env[key]; else process.env[key] = originalEnv[key];
    }
});
function config() { Object.assign(process.env, { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test_only', SUPABASE_STORAGE_BUCKET: 'products' }); }

test('configuração ausente ou insegura falha sem expor credenciais', () => {
    for (const env of [{}, { SUPABASE_URL: 'http://localhost', SUPABASE_SECRET_KEY: 'secret' }, { SUPABASE_URL: 'https://secret@host.example/', SUPABASE_SECRET_KEY: 'secret' }]) {
        assert.throws(() => getStorageConfig(env), error => error.status === 503 && !error.message.includes('secret'));
    }
});
test('bucket padrão corresponde ao bucket usado pelo catálogo', () => {
    assert.equal(getStorageConfig({ SUPABASE_URL: 'https://test.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test_only' }).bucket, 'products');
});
test('SDK envia imagem com chave somente no servidor e remove apenas caminho gerenciado', async () => {
    config(); const calls = [];
    globalThis.fetch = async (url, options) => {
        calls.push({ url: String(url), options });
        return new Response(JSON.stringify(options.method === 'DELETE' ? [] : { Key: 'uploaded' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const image = await storage.upload(Buffer.from('processed-image'));
    assert.match(image, /^https:\/\/test.supabase.co\/storage\/v1\/object\/public\/products\/products\/.+\.webp$/);
    assert.equal(calls[0].options.method, 'POST'); assert.equal(new Headers(calls[0].options.headers).get('apikey'), 'sb_secret_test_only');
    assert.equal(image.includes('secret'), false);
    await storage.remove(image); assert.equal(calls[1].options.method, 'DELETE');
    assert.deepEqual(JSON.parse(calls[1].options.body), { prefixes: [managedImagePath(image)] });
    await storage.remove('https://external.example/image.jpg');
    await storage.remove(image + '?token=other');
    await storage.remove(image.replace('/products/', '/products/../'));
    assert.equal(calls.length, 2);
});
test('erro do provedor e falha de rede viram 502 sanitizado', async () => {
    config();
    for (const mock of [async () => new Response(JSON.stringify({ message: 'sensitive provider detail' }), { status: 403, headers: { 'Content-Type': 'application/json' } }), async () => { throw new Error('private network details'); }]) {
        globalThis.fetch = mock;
        await assert.rejects(storage.upload(Buffer.from('image')), error => error.status === 502 && !error.message.includes('private'));
        await assert.rejects(storage.remove('https://test.supabase.co/storage/v1/object/public/products/products/00000000-0000-4000-8000-000000000000.webp'), error => error.status === 502);
    }
});
