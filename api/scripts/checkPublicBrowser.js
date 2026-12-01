// Optional production-build smoke test. All persistence is in memory, never Supabase.
// Uses an installed Chrome/Edge and its DevTools protocol; no browser dependency.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';

Object.assign(process.env, {
  NODE_ENV: 'production', DATABASE_URL: '', DB_HOST: 'localhost', DB_PORT: '5432',
  DB_NAME: 'test', DB_USER: 'test', DB_PASSWORD: 'test', DB_SSL_CA_PATH: fileURLToPath(import.meta.url),
  JWT_SECRET: 'browser-test-only-012345678901234567890123456789',
});
const { default: pool } = await import('../config/database.js');
pool.query = async sql => {
  if (sql === 'SELECT 1') return { rows: [{ ok: 1 }] };
  throw new Error('Real database access disabled in browser test');
};
const { default: products } = await import('../models/productModel.js');
const { default: admins } = await import('../models/adminModel.js');
const { default: storage } = await import('../services/productStorage.js');
let rows = Array.from({ length: 41 }, (_, index) => ({ id: 41 - index, name: `Produto teste ${41 - index}`,
  description: 'Descrição de teste', price: '12.30', category: 'Escolar', image: '/assets/images/papelaria-itapira-fachada.jpg' }));
products.list = async ({ limit, offset }) => rows.slice(offset, offset + limit + 1);
products.findById = async id => rows.find(row => row.id === Number(id));
products.update = async (id, data) => { const row = await products.findById(id); if (row) Object.assign(row, data); return row; };
products.remove = async id => { const row = await products.findById(id); rows = rows.filter(item => item !== row); return row; };
products.usesImage = async () => true;
storage.remove = async () => {};
const passwordHash = await bcrypt.hash('test-password', 4);
const accounts = [{ id: 1, username: 'owner', role: 'OWNER' }, { id: 2, username: 'admin', role: 'ADMIN' }];
admins.findById = async id => accounts.find(account => account.id === Number(id));
admins.findByUsername = async username => {
  const account = accounts.find(item => item.username === username);
  return account ? { ...account, password_hash: passwordHash } : undefined;
};
const { default: app } = await import('../app.js');
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
const candidates = [process.env.BROWSER_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
let browser, socket, profile;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  let executable;
  for (const candidate of candidates) { try { await access(candidate); executable = candidate; break; } catch { /* Try next installed browser. */ } }
  if (!executable) throw new Error('Set BROWSER_PATH to an installed Chrome/Edge executable.');
  profile = await mkdtemp(path.join(tmpdir(), 'papelaria-browser-'));
  browser = spawn(executable, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  const endpoint = await new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error('Browser startup timed out')), 15000);
    browser.once('error', error => { clearTimeout(timer); reject(error); });
    browser.stderr.on('data', chunk => {
      output += chunk;
      const match = output.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
  });
  socket = new WebSocket(endpoint);
  await once(socket, 'open');
  let sequence = 0;
  const pending = new Map();
  const errors = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map(arg => arg.value || arg.description).join(' '));
    if (!message.id) return;
    const callback = pending.get(message.id);
    if (!callback) return;
    pending.delete(message.id); clearTimeout(callback.timer);
    if (message.error) callback.reject(new Error(message.error.message)); else callback.resolve(message.result);
  });
  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`DevTools timeout: ${method}`)); }, 15000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const command = (method, params) => send(method, params, sessionId);
  await command('Page.enable'); await command('Runtime.enable');
  async function evaluate(expression) {
    const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  async function waitFor(expression) {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await evaluate(`Boolean(${expression})`)) return;
      await pause(100);
    }
    throw new Error(`Browser condition timed out: ${expression}`);
  }
  async function visit(route, ready, expectedPath = route.split('?')[0]) {
    await command('Page.navigate', { url: origin + route });
    await waitFor(`location.pathname === ${JSON.stringify(expectedPath)} && (${ready})`);
    await pause(150);
  }
  async function click(text) {
    const target = `[...document.querySelectorAll('a, button')].find(element => element.textContent.trim() === ${JSON.stringify(text)} && !element.disabled)`;
    await waitFor(target);
    await evaluate(`${target}.click()`);
  }
  const artifacts = fileURLToPath(new URL('../../.deploy-check/browser/', import.meta.url));
  await mkdir(artifacts, { recursive: true });
  for (const width of [320, 390, 768, 1440]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 });
    for (const route of ['/', '/vitrine', '/product/1']) {
      await visit(route, `document.querySelector('h1') && document.readyState === 'complete'`);
      assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, `${route} at ${width}px`);
      if (route !== '/') assert.equal(await evaluate('document.querySelectorAll("h1").length'), 1);
      if (width === 390 || width === 1440) {
        const screenshot = await command('Page.captureScreenshot', { format: 'png' });
        await writeFile(path.join(artifacts, `${route === '/' ? 'home' : route.replaceAll('/', '-')}-${width}.png`), Buffer.from(screenshot.data, 'base64'));
      }
    }
  }
  await visit('/product/999', `document.body.textContent.includes('Página não encontrada')`);
  await visit('/vitrine/unknown', `document.body.textContent.includes('Página não encontrada')`);
  await visit('/admin/catalog?page=2', `document.querySelector('#loginForm')`, '/login');
  async function logIn(username) {
    await evaluate(`for (const [id, value] of [['username', ${JSON.stringify(username)}], ['password', 'test-password']]) {
      const input = document.getElementById(id);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }`);
    await evaluate(`document.querySelector('#loginForm').requestSubmit()`);
  }
  await logIn('owner'); await waitFor(`document.body.textContent.includes('Página 2')`);
  await click('Editar'); await waitFor(`document.querySelector('#product-name')`);
  await evaluate(`document.querySelector('#product-name').value = 'Produto editado no navegador'; document.querySelector('form').requestSubmit()`);
  await waitFor(`document.body.textContent.includes('Página 2') && document.body.textContent.includes('Produto editado no navegador')`);
  await click('Próxima'); await waitFor(`document.body.textContent.includes('Página 3')`);
  assert.equal(await evaluate(`getComputedStyle([...document.querySelectorAll('button')].find(button => button.textContent === 'Próxima')).cursor`), 'not-allowed');
  await click('Excluir'); await waitFor(`document.querySelector('dialog[open]')`);
  await click('Confirmar exclusão'); await waitFor(`document.body.textContent.includes('Página 2') && !document.querySelector('dialog[open]')`);
  assert.equal(rows.length, 40);
  await click('Voltar ao dashboard'); await click('Cadastrar novo administrador');
  await waitFor(`document.querySelector('#new-admin-username')`);
  await click('Voltar ao dashboard'); await click('Sair da conta');
  await waitFor(`document.querySelector('#loginForm')`); await logIn('admin');
  await waitFor(`document.body.textContent.includes('Olá, admin!')`);
  await visit('/admin/new', `document.querySelector('h1')`, '/admin');
  await waitFor(`location.pathname === '/admin' && document.body.textContent.includes('Olá, admin!')`);
  assert.equal(await evaluate(`document.querySelector('#new-admin-username') === null`), true);
  assert.deepEqual(errors, [], 'No browser JS/hydration errors');
  assert.equal((await fetch(origin + '/health')).status, 200);
  console.log('Browser passed: production Express, 4 widths, public navigation, login return, OWNER/ADMIN, edit/delete/pagination.');
  console.log('Screenshots: .deploy-check/browser');
  await send('Browser.close');
} finally {
  socket?.close();
  if (browser && browser.exitCode === null) {
    const exited = once(browser, 'exit');
    browser.kill(); await exited;
  }
  await new Promise(resolve => server.close(resolve)); await pool.end();
  // Delete only the unique profile created by this test, after the browser exits.
  if (profile && path.dirname(path.resolve(profile)) === path.resolve(tmpdir()) && path.basename(profile).startsWith('papelaria-browser-')) {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
