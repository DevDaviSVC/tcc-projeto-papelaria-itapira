import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const serverPath = fileURLToPath(new URL('../server.js', import.meta.url));
const apiDirectory = fileURLToPath(new URL('../', import.meta.url));

test('servidor encerra com diagnóstico claro e sem stack trace quando falta configuração do banco', () => {
    const result = spawnSync(process.execPath, [serverPath], {
        cwd: apiDirectory,
        encoding: 'utf8',
        timeout: 10000,
        windowsHide: true,
        env: {
            ...process.env,
            DATABASE_URL: '',
            DB_HOST: '',
            DB_PORT: '',
            DB_NAME: '',
            DB_USER: '',
            DB_PASSWORD: '',
            DB_SSL_CA_PATH: '',
            JWT_SECRET: 'startup-test-only-secret-123456789012345',
            JWT_EXPIRES_IN: '1h',
        },
    });

    assert.equal(result.error, undefined, result.error?.message);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Servidor não iniciado: Variável obrigatória ausente: DB_HOST/);
    assert.doesNotMatch(result.stderr, /node:internal|\bat file:|\bat .*server\.js:/);
});
