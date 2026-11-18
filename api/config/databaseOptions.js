import { readFileSync } from 'node:fs';
import path from 'node:path';

// Função isolada para validar configuração sem abrir conexões ou registrar secrets.
export function getDatabaseOptions(env, apiDirectory) {
    let connection;
    if (env.DATABASE_URL?.trim()) {
        let url;
        try {
            url = new URL(env.DATABASE_URL);
            if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname ||
                !url.username || !url.password || url.pathname.length < 2 || url.hash) throw new Error();
        } catch {
            throw new Error('DATABASE_URL inválida. Use a URL PostgreSQL do Session pooler.');
        }
        // pg pode substituir o objeto ssl se houver parâmetros SSL na URL.
        // A CA configurada e rejectUnauthorized=true devem sempre prevalecer.
        for (const key of [...url.searchParams.keys()]) {
            if (!key.toLowerCase().startsWith('ssl')) continue;
            if (key !== 'sslmode' || !['require', 'verify-ca', 'verify-full'].includes(url.searchParams.get(key))) {
                throw new Error('Parâmetros SSL não suportados em DATABASE_URL. Use DB_SSL_CA_PATH.');
            }
            url.searchParams.delete(key);
        }
        connection = { connectionString: url.toString() };
    } else {
        for (const key of ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) {
            if (!env[key]?.trim()) throw new Error(`Variável obrigatória ausente: ${key}`);
        }
        const port = Number(env.DB_PORT);
        if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DB_PORT deve ser uma porta válida.');
        connection = { host: env.DB_HOST, port, database: env.DB_NAME, user: env.DB_USER, password: env.DB_PASSWORD };
    }
    let certificate;
    try {
        certificate = readFileSync(path.resolve(apiDirectory, env.DB_SSL_CA_PATH || '../prod-ca-2021.crt'), 'utf8');
    } catch {
        throw new Error('Certificado SSL não encontrado ou ilegível. Verifique DB_SSL_CA_PATH.');
    }
    return {
        ...connection,
        ssl: { ca: certificate, rejectUnauthorized: true },
        max: 5,
        connectionTimeoutMillis: 10000,
        idleTimeoutMillis: 30000,
        statement_timeout: 10000,
        query_timeout: 12000,
    };
}
