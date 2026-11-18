// Validação destrutiva somente em banco LOCAL vazio chamado admin_validation.
// Nunca usa DATABASE_URL nem carrega .env. Não imprime credenciais ou respostas de login.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { Client } from 'pg';
import bcrypt from 'bcrypt';
import { getDatabaseOptions } from '../config/databaseOptions.js';

const directory = fileURLToPath(new URL('../', import.meta.url));
let client, server, createdTable = false;
try {
    const connection = new URL(process.env.LOCAL_TEST_DATABASE_URL || '');
    if (!['127.0.0.1', 'localhost'].includes(connection.hostname) || connection.pathname !== '/admin_validation') {
        throw new Error('LOCAL_DATABASE_REQUIRED');
    }
    const env = {
        DATABASE_URL: connection.toString(),
        DB_SSL_CA_PATH: process.env.LOCAL_TEST_CA_PATH,
    };
    if (!env.DB_SSL_CA_PATH) throw new Error('LOCAL_TEST_CA_PATH_REQUIRED');
    client = new Client(getDatabaseOptions(env, directory));
    await client.connect();
    // CREATE sem IF NOT EXISTS impede sobrescrever uma execução ou banco existente.
    await client.query(`CREATE TABLE public.admins (
        id serial PRIMARY KEY, username varchar(50) NOT NULL UNIQUE,
        password_hash text NOT NULL, created_at timestamp DEFAULT CURRENT_TIMESTAMP
    )`);
    createdTable = true;
    const ownerPassword = randomBytes(24).toString('hex');
    const ownerHash = await bcrypt.hash(ownerPassword, 10);
    await client.query('INSERT INTO public.admins (username, password_hash) VALUES ($1, $2), ($3, $2)', ['existing-owner', ownerHash, 'existing-other']);
    const sql = await readFile(new URL('../sql/admin-roles.sql', import.meta.url), 'utf8');
    // Várias contas exigem escolha explícita; falha não deixa coluna parcialmente aplicada.
    await assert.rejects(client.query(sql));
    await client.query('ROLLBACK');
    assert.equal((await client.query("SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='admins' AND column_name='role'")).rowCount, 0);
    await client.query('DELETE FROM public.admins WHERE username = $1', ['existing-other']);
    const before = (await client.query('SELECT * FROM public.admins')).rows[0];
    await client.query(sql);
    await client.query(sql); // Reexecução não altera o proprietário nem suas credenciais.
    const after = (await client.query('SELECT * FROM public.admins')).rows[0];
    assert.deepEqual(after, { ...before, role: 'OWNER' });
    await assert.rejects(client.query("INSERT INTO public.admins (username, password_hash, role) VALUES ('other-owner', $1, 'OWNER')", [ownerHash]), { code: '23505' });
    await assert.rejects(client.query("INSERT INTO public.admins (username, password_hash, role) VALUES ('invalid-role', $1, 'INVALID')", [ownerHash]), { code: '23514' });
    await assert.rejects(client.query("INSERT INTO public.admins (username, password_hash, role) VALUES ('null-role', $1, NULL)", [ownerHash]), { code: '23502' });
    console.log('SQL: preservação da conta, rollback, reexecução, papéis válidos e OWNER único OK.');

    server = spawn(process.execPath, ['server.js'], {
        cwd: directory, windowsHide: true,
        env: { ...process.env, ...env, NODE_ENV: 'production', PORT: '0', JWT_SECRET: randomBytes(48).toString('hex'), JWT_EXPIRES_IN: '1h' },
        stdio: ['ignore', 'pipe', 'ignore'],
    });
    const port = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('SERVER_START_TIMEOUT')), 15000);
        server.once('error', () => { clearTimeout(timeout); reject(new Error('SERVER_START_FAILED')); });
        server.once('exit', () => { clearTimeout(timeout); reject(new Error('SERVER_EXITED')); });
        server.stdout.on('data', (chunk) => {
            const match = /porta (\d+)/.exec(chunk.toString());
            if (match) { clearTimeout(timeout); resolve(match[1]); }
        });
    });
    const origin = `http://127.0.0.1:${port}`;
    const request = (path, body, token) => fetch(origin + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000),
    });
    // This isolated database contains only admins; product routes have their own suite.
    for (const route of ['/', '/login', '/admin', '/vitrine', '/robots.txt']) {
        assert.equal((await request(route)).status, 200, route);
    }
    const health = await request('/health');
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok', database: 'connected' });
    assert.equal((await request('/admin/me')).status, 401);
    const originalLogin = await request('/auth/login', { username: before.username, password: ownerPassword });
    assert.equal(originalLogin.status, 200);
    const { token: ownerToken } = await originalLogin.json();
    assert.equal((await (await request('/admin/me', null, ownerToken)).json()).admin.role, 'OWNER');
    const password = randomBytes(24).toString('hex');
    const body = { username: 'new-admin', password, role: 'OWNER' };
    assert.equal((await request('/admin/admins', body)).status, 401);
    const created = await request('/admin/admins', body, ownerToken);
    assert.equal(created.status, 201);
    const createdBody = await created.json();
    assert.equal(createdBody.admin.role, 'ADMIN');
    assert.equal(createdBody.admin.password_hash, undefined);
    const stored = (await client.query('SELECT * FROM public.admins WHERE username = $1', [body.username])).rows[0];
    assert.equal(await bcrypt.compare(password, stored.password_hash), true);
    assert.notEqual(stored.password_hash, password);
    assert.equal((await request('/admin/admins', body, ownerToken)).status, 409);
    const newLogin = await request('/auth/login', { username: body.username, password });
    assert.equal(newLogin.status, 200);
    const { token: adminToken } = await newLogin.json();
    assert.equal((await request('/admin/admins', { ...body, username: 'forbidden' }, adminToken)).status, 403);
    await client.query("UPDATE public.admins SET role = 'ADMIN' WHERE id = $1", [before.id]);
    assert.equal((await request('/admin/admins', { ...body, username: 'stale-token' }, ownerToken)).status, 403);
    await client.query("UPDATE public.admins SET role = 'OWNER' WHERE id = $1", [before.id]);
    assert.equal((await request('/auth/login', { username: before.username, password: ownerPassword })).status, 200);
    assert.equal((await client.query('SELECT count(*)::int AS count FROM public.admins')).rows[0].count, 2);
    console.log('Produção local: Express, build React, health, login OWNER/ADMIN, cadastro, hash, duplicidade e 401/403 OK.');
} catch (error) {
    // Asserts podem conter tokens em expected/actual; nunca registrar o objeto inteiro.
    console.error('Validação de integração falhou:', error.code || 'VALIDATION_ERROR');
    process.exitCode = 1;
} finally {
    if (server?.pid && server.exitCode === null) {
        const exited = once(server, 'exit');
        server.kill();
        await exited;
    }
    if (createdTable) {
        await client.query('ROLLBACK');
        await client.query('DROP TABLE public.admins');
    }
    await client?.end();
}
