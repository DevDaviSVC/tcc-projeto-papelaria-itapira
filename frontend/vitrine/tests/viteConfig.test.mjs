import { test } from 'node:test';
import assert from 'node:assert/strict';
import viteConfig from '../vite.config.js';

const keys = ['RENDER', 'RENDER_EXTERNAL_URL', 'VITE_SITE_URL'];
const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));

test('build no Render usa a URL pública automática quando não há domínio próprio', () => {
  process.env.RENDER = 'true';
  process.env.RENDER_EXTERNAL_URL = 'https://papelaria.onrender.com';
  delete process.env.VITE_SITE_URL;
  try {
    const config = viteConfig({ mode: 'production' });
    assert.equal(config.define['import.meta.env.VITE_SITE_URL'], '"https://papelaria.onrender.com"');
  } finally { restore(); }
});

test('build no Render rejeita origem local ou inválida', () => {
  process.env.RENDER = 'true';
  process.env.RENDER_EXTERNAL_URL = 'https://papelaria.onrender.com';
  process.env.VITE_SITE_URL = 'http://localhost:3000';
  try {
    assert.throws(() => viteConfig({ mode: 'production' }), /origem HTTPS pública/);
  } finally { restore(); }
});

function restore() {
  for (const key of keys) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
}
