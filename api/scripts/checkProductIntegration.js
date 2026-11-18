// Opt-in only: refuses any database other than localhost/product_validation.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import sharp from 'sharp';

let pool, server, createdProducts = false, createdAdmins = false;
try {
    const url = new URL(process.env.LOCAL_TEST_DATABASE_URL || '');
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.pathname !== '/product_validation' || !process.env.LOCAL_TEST_CA_PATH) throw new Error('LOCAL_PRODUCT_DATABASE_REQUIRED');
    Object.assign(process.env, { DATABASE_URL: url.toString(), DB_SSL_CA_PATH: process.env.LOCAL_TEST_CA_PATH,
        JWT_SECRET: randomBytes(48).toString('hex'), JWT_EXPIRES_IN: '1h' });
    pool = (await import('../config/database.js')).default;
    await pool.query(`CREATE TABLE public.products (
        id serial PRIMARY KEY, name varchar(100) NOT NULL, description text, price numeric(10,2) NOT NULL,
        image text, created_at timestamp DEFAULT CURRENT_TIMESTAMP, updated_at timestamp DEFAULT CURRENT_TIMESTAMP
    )`);
    createdProducts = true;
    await pool.query("INSERT INTO public.products(name, description, price, image) VALUES ('Legacy', 'Preservar', 12.34, 'https://example.com/legacy.jpg')");
    const before = (await pool.query('SELECT * FROM public.products')).rows;
    const migration = await readFile(new URL('../../supabase/migrations/20261102234339_product_catalog_backend.sql', import.meta.url), 'utf8');
    await pool.query(migration);
    await pool.query(migration);
    assert.deepEqual((await pool.query('SELECT * FROM public.products')).rows, before.map(row => ({ ...row, category: null })));
    await assert.rejects(pool.query("INSERT INTO public.products(name, price) VALUES ('Invalid', -1)"), { code: '23514' });
    assert.equal((await pool.query("SELECT has_table_privilege('anon', 'public.products', 'SELECT') AS allowed")).rows[0].allowed, false);
    console.log('Migration: registros preservados, reexecução, precisão decimal, CHECK e acesso público direto bloqueado OK.');
    await pool.query('CREATE TABLE public.admins (id serial PRIMARY KEY, username text UNIQUE NOT NULL, password_hash text NOT NULL, role text NOT NULL, created_at timestamp DEFAULT CURRENT_TIMESTAMP)');
    createdAdmins = true;
    const password = randomBytes(24).toString('hex');
    const hash = await bcrypt.hash(password, 10);
    await pool.query("INSERT INTO public.admins(username, password_hash, role) VALUES ('owner', $1, 'OWNER'), ('admin', $1, 'ADMIN')", [hash]);
    const images = new Set(); let imageNumber = 0;
    const storage = (await import('../services/productStorage.js')).default;
    storage.upload = async buffer => { assert.equal((await sharp(buffer).metadata()).format, 'webp'); const url = `https://example.com/test-${++imageNumber}.webp`; images.add(url); return url; };
    storage.remove = async image => { images.delete(image); };
    const app = (await import('../app.js')).default;
    server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const request = (path, method = 'GET', body, token) => fetch(origin + path, {
        method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
        body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    });
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'blue' } }).png().toBuffer();
    const form = (fields = {}) => { const body = new FormData(); for (const [key, value] of Object.entries(fields)) body.append(key, value); body.append('image', new Blob([png], { type: 'image/png' }), 'image.png'); return body; };
    for (const username of ['owner', 'admin']) {
        const login = await request('/auth/login', 'POST', { username, password }); assert.equal(login.status, 200);
        const { token } = await login.json();
        const created = await request('/admin/products', 'POST', form({ name: "Caderno '); DROP TABLE products; --", price: '19.99', category: 'Escolar', description: 'Teste' }), token);
        assert.equal(created.status, 201);
        const { product } = await created.json(); assert.equal(product.price, '19.99');
        assert.equal((await request(`/products/${product.id}`)).status, 200);
        const updated = await request(`/admin/products/${product.id}`, 'PATCH', { name: 'Atualizado', price: '20.10' }, token);
        assert.equal(updated.status, 200); assert.equal((await updated.json()).product.price, '20.10');
        assert.equal((await request(`/admin/products/${product.id}/image`, 'PUT', form(), token)).status, 200);
        assert.equal(images.size, 1);
        const model = (await import('../models/productModel.js')).default;
        const current = await model.findById(product.id);
        const simultaneous = await Promise.all([model.replaceImage(product.id, current.image, current.image + '-a'), model.replaceImage(product.id, current.image, current.image + '-b')]);
        assert.equal(simultaneous.filter(Boolean).length, 1);
        // Restore the test URL before exercising cleanup; isolated fixture only.
        await pool.query('UPDATE public.products SET image=$1 WHERE id=$2', [current.image, product.id]);
        assert.equal((await request(`/admin/products/${product.id}`, 'DELETE', { confirm: true }, token)).status, 200);
        assert.equal(images.size, 0); assert.equal((await request(`/products/${product.id}`)).status, 404);
    }
    const list = await (await request('/products')).json(); assert.equal(list.products.length, 1);
    assert.equal((await request('/health')).status, 200);
    console.log('Express + PostgreSQL/TLS: login OWNER/ADMIN, CRUD, SQL parametrizado, troca concorrente e limpeza de imagens simuladas OK.');
} catch (error) {
    console.error('Integração de produtos falhou:', error.code || error.message || 'VALIDATION_ERROR');
    process.exitCode = 1;
} finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (pool) {
        if (createdProducts || createdAdmins) await pool.query('ROLLBACK');
        if (createdProducts) await pool.query('DROP TABLE public.products');
        if (createdAdmins) await pool.query('DROP TABLE public.admins');
        await pool.end();
    }
}
