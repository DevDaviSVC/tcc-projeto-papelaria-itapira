import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { getDatabaseOptions } from '../config/databaseOptions.js';

const directory = fileURLToPath(new URL('../', import.meta.url));
const env = { DB_HOST: 'localhost', DB_PORT: '5432', DB_NAME: 'test', DB_USER: 'test', DB_PASSWORD: 'placeholder', DB_SSL_CA_PATH: fileURLToPath(import.meta.url) };

test('DATABASE_URL tem precedência e não exige variáveis DB individuais', () => {
    const url = 'postgresql://test:placeholder@localhost:5432/test';
    const options = getDatabaseOptions({ DATABASE_URL: url, DB_SSL_CA_PATH: env.DB_SSL_CA_PATH }, directory);
    assert.equal(options.connectionString, url);
    assert.equal(options.host, undefined);
    assert.equal(options.ssl.rejectUnauthorized, true);
    assert.equal(options.max, 5);
    assert.equal(options.connectionTimeoutMillis, 10000);
    const precedence = getDatabaseOptions({ ...env, DATABASE_URL: url, DB_PORT: 'invalid' }, directory);
    assert.equal(precedence.connectionString, url);
});

test('SSL da URL não substitui a CA nem desliga a validação', () => {
    for (const mode of ['require', 'verify-full', 'verify-ca']) {
        const options = getDatabaseOptions({ ...env, DATABASE_URL: `postgresql://test:placeholder@localhost/test?sslmode=${mode}` }, directory);
        assert.equal(new URL(options.connectionString).searchParams.has('sslmode'), false);
        assert.equal(options.ssl.rejectUnauthorized, true);
        assert.ok(options.ssl.ca);
    }
    for (const parameter of ['sslmode=disable', 'sslmode=no-verify', 'ssl=false', 'sslrootcert=other']) {
        assert.throws(() => getDatabaseOptions({ ...env, DATABASE_URL: `postgresql://test:placeholder@localhost/test?${parameter}` }, directory), /Parâmetros SSL/);
    }
});

test('configuração antiga continua funcionando; erros de configuração não expõem valores', () => {
    const options = getDatabaseOptions(env, directory);
    assert.equal(options.host, 'localhost');
    assert.equal(options.port, 5432);
    for (const value of ['private-value', 'https://test:private-value@localhost/test', 'postgresql://localhost/test']) {
        assert.throws(() => getDatabaseOptions({ ...env, DATABASE_URL: value }, directory), error => {
            assert.match(error.message, /DATABASE_URL inválida/);
            assert.equal(error.message.includes(value), false);
            return true;
        });
    }
    assert.throws(() => getDatabaseOptions({ ...env, DB_PASSWORD: '' }, directory), /DB_PASSWORD/);
    assert.throws(() => getDatabaseOptions({ ...env, DB_PORT: 'invalid' }, directory), /DB_PORT/);
    assert.throws(() => getDatabaseOptions({ ...env, DB_SSL_CA_PATH: 'missing-file' }, directory), /Certificado SSL/);
});
