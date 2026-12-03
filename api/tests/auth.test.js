import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

// O pool é substituído abaixo: nenhum teste unitário conecta ao banco real.
Object.assign(process.env, {
    DATABASE_URL: "",
    DB_HOST: "localhost", DB_PORT: "5432", DB_NAME: "test", DB_USER: "test", DB_PASSWORD: "test",
    DB_SSL_CA_PATH: fileURLToPath(import.meta.url),
    JWT_SECRET: "test-secret-only-012345678901234567890123456789",
    JWT_EXPIRES_IN: "1h",
});
const { default: pool } = await import("../config/database.js");
const { default: app } = await import("../app.js");
const { getAuthConfig } = await import("../config/auth.js");
const { default: adminModel } = await import("../models/adminModel.js");
const admin = { id: 1, username: "admin", role: "OWNER", password_hash: await bcrypt.hash("test-password", 10) };
const createdAdmins = [];
let server, baseUrl, databaseFailure = false, adminExists = true;
const queries = [];
const originalQuery = pool.query;
pool.query = async (sql, parameters) => {
    queries.push({ sql, parameters });
    if (databaseFailure) throw new Error("sensitive database detail");
    if (sql === 'SELECT 1') return { rows: [{ '?column?': 1 }] };
    if (sql.includes('FROM public.products')) return { rows: [{ id: 1, name: 'Caderno de teste', description: 'Produto usado apenas em testes.', price: '12.30', category: 'Escolar', image: null }] };
    const admins = [...(adminExists ? [admin] : []), ...createdAdmins];
    if (sql.startsWith("INSERT INTO public.admins")) {
        if (admins.some((entry) => entry.username === parameters[0])) return { rows: [] };
        const created = { id: createdAdmins.length + 2, username: parameters[0], role: 'ADMIN', password_hash: parameters[1], created_at: new Date().toISOString() };
        createdAdmins.push(created);
        return { rows: [{ id: created.id, username: created.username, role: created.role, created_at: created.created_at }] };
    }
    if (sql.includes("WHERE username = $1")) {
        const found = admins.find((entry) => entry.username === parameters[0]);
        return { rows: found ? [sql.includes("password_hash") ? found : { id: found.id }] : [] };
    }
    const found = admins.find((entry) => String(parameters[0]) === String(entry.id));
    return { rows: found ? [{ id: found.id, username: found.username, role: found.role }] : [] };
};
before(async () => {
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
    await new Promise((resolve) => server.close(resolve));
    pool.query = originalQuery;
    await pool.end();
});
const login = (body) => fetch(`${baseUrl}/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});
const me = (token) => fetch(`${baseUrl}/admin/me`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
});

test("Express entrega landing, assets e rotas React sem interceptar a API", async () => {
    const home = await fetch(baseUrl);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /heroSlideshow/);
    assert.equal(home.headers.get('x-powered-by'), null);
    assert.equal(home.headers.get('access-control-allow-origin'), null);
    for (const asset of ['/css/site.css', '/js/home.js', '/js/home-products.js']) {
        assert.equal((await fetch(baseUrl + asset)).status, 200);
    }
    for (const route of ['/admin', '/admin/new', '/admin/catalog', '/admin/catalog/new', '/admin/catalog/1/edit', '/login', '/vitrine', '/product/1']) {
        const response = await fetch(baseUrl + route);
        assert.equal(response.status, 200, `${route}: execute o build do frontend antes dos testes`);
        assert.match(await response.text(), /id="root"/);
    }
    for (const [legacy, target] of [['/admin.html', '/admin'], ['/login.html', '/login'], ['/vitrine.html?cat=arte', '/vitrine?cat=arte'], ['/product.html?id=example', '/product/example'], ['/product?id=example', '/product/example'], ['/index.html', '/']]) {
        const response = await fetch(baseUrl + legacy, { redirect: 'manual' });
        assert.equal(response.status, 301);
        assert.equal(response.headers.get('location'), target);
    }
    assert.equal((await fetch(`${baseUrl}/app-assets/nonexistent.js`)).status, 404);
    assert.equal((await me()).status, 401);
    assert.equal((await fetch(`${baseUrl}/admin/products`)).status, 401);
    const unknownPage = await fetch(`${baseUrl}/unknown?source=external`, { headers: { Accept: 'text/html' } });
    assert.equal(unknownPage.status, 404);
    assert.match(unknownPage.headers.get('content-type'), /text\/html/);
    assert.match(await unknownPage.text(), /Página não encontrada/);
    assert.match(unknownPage.headers.get('x-robots-tag'), /noindex/);

    for (const route of ['/auth/unknown', '/app-assets/missing.js', '/assets/missing']) {
        const response = await fetch(baseUrl + route, { headers: { Accept: 'text/html' } });
        assert.equal(response.status, 404, route);
        assert.match(response.headers.get('content-type'), /application\/json/, route);
        assert.doesNotMatch(await response.text(), /id="root"/, route);
    }
    const unknownApiWithoutHtmlPreference = await fetch(`${baseUrl}/unknown`);
    assert.equal(unknownApiWithoutHtmlPreference.status, 404);
    assert.match(unknownApiWithoutHtmlPreference.headers.get('content-type'), /application\/json/);
    assert.deepEqual(await unknownApiWithoutHtmlPreference.json(), { error: 'Recurso não encontrado' });
    for (const route of ['/auth/login/extra', '/products/1/extra', '/health/extra']) {
        const response = await fetch(baseUrl + route, { headers: { Accept: 'text/html' } });
        assert.equal(response.status, 404, route);
        assert.deepEqual(await response.json(), { error: 'Recurso não encontrado' });
    }
    const unknownAdminPage = await fetch(`${baseUrl}/admin/unknown`, { headers: { Accept: 'text/html' } });
    assert.equal(unknownAdminPage.status, 404);
    assert.match(unknownAdminPage.headers.get('content-type'), /application\/json/);
    assert.deepEqual(await unknownAdminPage.json(), { error: 'Recurso não encontrado' });
    const unknownAdminApi = await fetch(`${baseUrl}/admin/unknown`, {
        headers: { Accept: 'text/html', Authorization: `Bearer ${sign()}` },
    });
    assert.equal(unknownAdminApi.status, 404);
    assert.deepEqual(await unknownAdminApi.json(), { error: 'Recurso não encontrado' });
    const reactNotFound = await fetch(`${baseUrl}/vitrine/unknown`, { headers: { Accept: 'text/html' } });
    assert.equal(reactNotFound.status, 404);
    assert.match(await reactNotFound.text(), /id="root"/);
});

test('páginas públicas entregam estrutura e metadados; produtos reais são carregados pela API', async () => {
    const titles = new Set();
    for (const route of ['/', '/vitrine', '/product/1']) {
        const response = await fetch(baseUrl + route);
        const html = await response.text();
        const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
        assert.doesNotMatch(markup, /Caderno Sonho Neon|catalog-data/);
        if (route === '/product/1') assert.match(markup, /Caderno de teste/);
        else assert.match(markup, /<h1[\s>]/);
        assert.match(markup, /name="description"/);
        assert.match(markup, /property="og:title"/);
        assert.match(markup, /rel="canonical"/);
        titles.add(markup.match(/<title>(.*?)<\/title>/)[1]);
    }
    assert.equal(titles.size, 3);
    for (const route of ['/admin', '/admin/new', '/admin/catalog', '/admin/catalog/new', '/admin/catalog/1/edit', '/login']) {
        const response = await fetch(baseUrl + route);
        assert.match(response.headers.get('x-robots-tag'), /noindex/);
        assert.match(await response.text(), /name="robots" content="noindex, nofollow"/);
    }
    for (const route of ['/product/unknown', '/vitrine/unknown', '/unknown', '/parts.html', '/product2.html']) {
        const response = await fetch(baseUrl + route);
        assert.equal(response.status, 404, route);
        assert.match(response.headers.get('x-robots-tag'), /noindex/);
    }
    const sitemap = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemap.status, 200);
    const xml = await sitemap.text();
    assert.match(xml, /\/product\/1<\/loc>/);
    assert.doesNotMatch(xml, /\/admin|\/login/);
    const robots = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robots.status, 200);
    assert.match(await robots.text(), /Sitemap: https?:\/\//);
    const product = await fetch(`${baseUrl}/product/1`);
    const html = await product.text();
    for (const match of html.matchAll(/(?:src|href)="(\/app-assets\/[^"#]+)"/g)) {
        assert.equal((await fetch(baseUrl + match[1])).status, 200, match[1]);
    }
    assert.equal((await fetch(`${baseUrl}/assets/icons.svg`)).status, 200);
});
function sign(payload = {}, options = {}, secret = process.env.JWT_SECRET) {
    const config = getAuthConfig();
    return jwt.sign({ id: 1, username: "admin", role: "OWNER", ...payload }, secret, {
        subject: "1", expiresIn: "1h", algorithm: "HS256",
        issuer: config.issuer, audience: config.audience, ...options,
    });
}

test("login gera JWT e libera /admin/me sem expor o hash", async () => {
    const response = await login({ username: " admin ", password: "test-password" });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();
    const payload = jwt.verify(body.token, process.env.JWT_SECRET);
    assert.equal(payload.exp - payload.iat, 3600);
    assert.equal(payload.role, "OWNER");
    assert.equal(payload.password_hash, undefined);
    const profile = await me(body.token);
    assert.equal(profile.status, 200);
    assert.deepEqual(await profile.json(), { admin: { id: 1, username: "admin", role: "OWNER" } });
});

for (const body of [undefined, {}, null, [], { username: 1, password: "x" },
    { username: "admin", password: {} }, { username: " ", password: "x" },
    { username: "admin", password: "" }, { username: "x".repeat(256), password: "x" },
    { username: "admin", password: "á".repeat(37) }]) {
    test(`entrada inválida retorna 400: ${JSON.stringify(body)}`, async () => {
        const count = queries.length;
        assert.equal((await login(body)).status, 400);
        assert.equal(queries.length, count);
    });
}

test("JSON malformado retorna 400", async () => {
    const response = await fetch(`${baseUrl}/auth/login`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{",
    });
    assert.equal(response.status, 400);
});

test("usuário inexistente e senha incorreta recebem a mesma resposta", async () => {
    for (const body of [{ username: "unknown", password: "x" }, { username: "admin", password: "wrong" }]) {
        const response = await login(body);
        assert.equal(response.status, 401);
        assert.deepEqual(await response.json(), { error: "Credenciais inválidas" });
    }
});

test("model usa parâmetros SQL e não expõe hash na consulta por ID", async () => {
    const input = "' OR 1=1 --";
    assert.equal(await adminModel.findByUsername(input), undefined);
    assert.equal(queries.at(-1).sql.includes(input), false);
    assert.deepEqual(queries.at(-1).parameters, [input]);
    await adminModel.findById(1);
    assert.equal(queries.at(-1).sql.includes("password_hash"), false);
});

test("JWT ausente, adulterado, expirado ou com claims incorretos é rejeitado", async () => {
    const config = getAuthConfig();
    const tokens = [undefined, "invalid", sign({}, {}, "another-secret"),
        sign({}, { expiresIn: -1 }), sign({}, { algorithm: "HS384" }),
        sign({}, { audience: "other" }), sign({}, { issuer: "other" }),
        sign({ role: "customer" }), sign({}, { subject: "2" }),
        jwt.sign({ id: 1, role: "admin", sub: "1" }, config.secret, { issuer: config.issuer, audience: config.audience })];
    for (const token of tokens) assert.equal((await me(token)).status, 401);
    assert.equal((await fetch(`${baseUrl}/admin/products`)).status, 401);
});

test("administrador removido não pode reutilizar JWT", async () => {
    adminExists = false;
    try { assert.equal((await me(sign())).status, 401); }
    finally { adminExists = true; }
});

test("falha de banco retorna 500 sem expor detalhes", async () => {
    databaseFailure = true;
    try {
        for (const response of [await login({ username: "admin", password: "test-password" }), await me(sign())]) {
            assert.equal(response.status, 500);
            assert.deepEqual(await response.json(), { error: "Erro interno do servidor" });
        }
    } finally { databaseFailure = false; }
});

const register = (body, token) => fetch(`${baseUrl}/admin/admins`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
});

test("OWNER cria ADMIN com bcrypt; ambas as contas entram; ADMIN recebe 403 ao cadastrar", async () => {
    const existingLogin = await login({ username: admin.username, password: "test-password" });
    assert.equal(existingLogin.status, 200);
    const { token } = await existingLogin.json();
    const password = "nova-senha-segura";
    const response = await register({ username: "  Maria.teste-2_  ", password, role: "OWNER" }, token);
    assert.equal(response.status, 201);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();
    const stored = createdAdmins.find((entry) => entry.username === "Maria.teste-2_");
    assert.deepEqual(body, { admin: { id: stored.id, username: stored.username, role: 'ADMIN', created_at: stored.created_at } });
    assert.notEqual(stored.password_hash, password);
    assert.equal(await bcrypt.compare(password, stored.password_hash), true);
    const insert = queries.findLast((query) => query.sql.startsWith("INSERT"));
    assert.deepEqual(insert.parameters, [stored.username, stored.password_hash]);
    assert.match(insert.sql, /VALUES \(\$1, \$2, 'ADMIN'\)/);
    assert.match(insert.sql, /ON CONFLICT \(username\) DO NOTHING/);
    assert.doesNotMatch(insert.sql.split("RETURNING")[1], /password_hash/);
    assert.equal(insert.sql.includes(password), false);
    const newLogin = await login({ username: stored.username, password });
    assert.equal(newLogin.status, 200);
    const newBody = await newLogin.json();
    const payload = jwt.verify(newBody.token, process.env.JWT_SECRET);
    assert.equal(payload.id, stored.id);
    assert.equal(payload.role, "ADMIN");
    assert.equal(payload.password_hash, undefined);
    assert.equal(payload.password, undefined);
    assert.deepEqual(await (await me(newBody.token)).json(), { admin: { id: stored.id, username: stored.username, role: 'ADMIN' } });
    const count = createdAdmins.length;
    assert.equal((await register({ username: "third-admin", password, role: 'OWNER' }, newBody.token)).status, 403);
    assert.equal(createdAdmins.length, count);
    assert.equal((await login({ username: stored.username, password: "incorrect" })).status, 401);
    assert.equal((await login({ username: admin.username, password: "test-password" })).status, 200);
    assert.equal((await me(token)).status, 200);
});

test("papel atual do banco prevalece sobre JWT OWNER antigo ou legado", async () => {
    const ownerToken = sign();
    const legacyToken = sign({ role: 'admin' });
    const count = createdAdmins.length;
    admin.role = 'ADMIN';
    try {
        for (const token of [ownerToken, legacyToken]) {
            assert.equal((await me(token)).status, 200);
            const start = queries.length;
            const response = await register({ username: 'forbidden', password: 'test-password' }, token);
            assert.equal(response.status, 403);
            assert.deepEqual(await response.json(), { error: 'Acesso negado. Somente o proprietário pode cadastrar administradores.' });
            assert.equal(queries.length - start, 1);
        }
        assert.equal(createdAdmins.length, count);
    } finally { admin.role = 'OWNER'; }
    assert.equal((await me(legacyToken)).status, 200);
});

test("papel desconhecido no banco não autentica mesmo com JWT válido", async () => {
    admin.role = 'INVALID';
    try {
        assert.equal((await me(sign())).status, 401);
        assert.equal((await login({ username: admin.username, password: 'test-password' })).status, 401);
    } finally { admin.role = 'OWNER'; }
});

test("health verifica o banco, desabilita cache e retorna 503 sem detalhes quando indisponível", async () => {
    const healthy = await fetch(baseUrl + '/health');
    assert.equal(healthy.status, 200);
    assert.equal(healthy.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await healthy.json(), { status: 'ok', database: 'connected' });
    databaseFailure = true;
    try {
        const failed = await fetch(baseUrl + '/health');
        assert.equal(failed.status, 503);
        assert.deepEqual(await failed.json(), { status: 'error', database: 'unavailable' });
    } finally { databaseFailure = false; }
});

test("cadastro rejeita JWT ausente, inválido, expirado e administrador removido sem inserir dados", async () => {
    const body = { username: "unauthorized", password: "test-password" };
    const count = createdAdmins.length;
    for (const token of [undefined, "invalid", sign({}, { expiresIn: -1 }), sign({ role: "customer" })]) {
        assert.equal((await register(body, token)).status, 401);
    }
    adminExists = false;
    try { assert.equal((await register(body, sign())).status, 401); }
    finally { adminExists = true; }
    assert.equal(createdAdmins.length, count);
});

test("nenhuma rota pública permite cadastro", async () => {
    for (const route of ["/register", "/auth/register", "/auth/admins"]) {
        const response = await fetch(baseUrl + route, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: "public-admin", password: "test-password" }),
        });
        assert.equal(response.status, 404);
    }
});

test("cadastro valida campos, formato, limite real de username e limites da senha", async () => {
    const invalid = [undefined, null, [], {}, { username: 123 },
        ...["", "  ", "ab", "a".repeat(51), "two words", "josé", ".admin", "a@b", "' OR 1=1 --"].map(username => ({ username, password: "test-password" })),
        ...[undefined, 123, {}, "", "1234567", "        ", "x".repeat(73), "á".repeat(37), "😀".repeat(7)].map(password => ({ username: "valid-user", password }))];
    for (const body of invalid) {
        const start = queries.length;
        const response = await register(body, sign());
        assert.equal(response.status, 400, JSON.stringify(body));
        // JSON null é rejeitado pelo parser antes do middleware; os demais passam só pela autenticação.
        assert.equal(queries.length - start, body === null ? 0 : 1);
    }
    for (const [username, password] of [["a".repeat(50), "á".repeat(36)], ["min", "12345678"]]) {
        assert.equal((await register({ username, password }, sign())).status, 201);
        assert.equal((await login({ username, password })).status, 200);
    }
});

test("username duplicado retorna 409 sem alterar a senha existente", async () => {
    const hash = admin.password_hash;
    const count = createdAdmins.length;
    const response = await register({ username: " admin ", password: "different-password" }, sign());
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: "Já existe um administrador com esse usuário." });
    assert.equal(createdAdmins.length, count);
    assert.equal(admin.password_hash, hash);
});

test("cadastros concorrentes do mesmo username retornam 201 e 409", async () => {
    const body = { username: "concurrent-admin", password: "test-password" };
    const responses = await Promise.all([register(body, sign()), register(body, sign())]);
    assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
    assert.equal(createdAdmins.filter(entry => entry.username === body.username).length, 1);
});

test("conflito detectado somente no INSERT também retorna 409", async () => {
    const originalExists = adminModel.existsByUsername;
    adminModel.existsByUsername = async () => false;
    try {
        assert.equal((await register({ username: "admin", password: "test-password" }, sign())).status, 409);
    } finally { adminModel.existsByUsername = originalExists; }
});

test("falha inesperada na inserção retorna 500 sem dados internos", async () => {
    const originalCreate = adminModel.create;
    adminModel.create = async () => { throw new Error("sensitive insert detail"); };
    try {
        const response = await register({ username: "failed-admin", password: "test-password" }, sign());
        assert.equal(response.status, 500);
        assert.deepEqual(await response.json(), { error: "Erro interno do servidor" });
    } finally { adminModel.create = originalCreate; }
});

test("model parametriza a verificação de existência", async () => {
    const input = "' OR 1=1 --";
    assert.equal(await adminModel.existsByUsername(input), false);
    assert.equal(queries.at(-1).sql.includes(input), false);
    assert.deepEqual(queries.at(-1).parameters, [input]);
});

test("configuração JWT exige segredo forte e expiração positiva, aceitando variável antiga", () => {
    const secret = process.env.JWT_SECRET;
    const expires = process.env.JWT_EXPIRES_IN;
    const legacy = process.env.JWT_EXPIRES;
    try {
        process.env.JWT_SECRET = "short";
        assert.throws(getAuthConfig, /JWT_SECRET/);
        process.env.JWT_SECRET = secret;
        for (const duration of ["invalid", "0", "-1h", ""]) {
            process.env.JWT_EXPIRES_IN = duration;
            assert.throws(getAuthConfig, /JWT_EXPIRES_IN/);
        }
        process.env.JWT_EXPIRES_IN = "3600";
        assert.equal(getAuthConfig().expiresIn, 3600);
        delete process.env.JWT_EXPIRES_IN;
        process.env.JWT_EXPIRES = "2h";
        assert.equal(getAuthConfig().expiresIn, "2h");
        delete process.env.JWT_EXPIRES;
        assert.equal(getAuthConfig().expiresIn, "1h");
    } finally {
        process.env.JWT_SECRET = secret;
        process.env.JWT_EXPIRES_IN = expires;
        if (legacy === undefined) delete process.env.JWT_EXPIRES;
        else process.env.JWT_EXPIRES = legacy;
    }
});
