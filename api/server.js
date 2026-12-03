import { getAuthConfig } from "./config/auth.js";

let pool;

try {
    getAuthConfig();
    const database = await import("./config/database.js");
    pool = database.default;
    const { checkDatabaseConnection } = database;
    const { default: app } = await import("./app.js");

    const port = Number(process.env.PORT || 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("PORT deve ser um número inteiro entre 1 e 65535.");
    }

    await checkDatabaseConnection();
    const server = app.listen(port, '0.0.0.0', () => {
        console.log(`Banco conectado. Servidor ligado na porta ${server.address().port}!`);
    });
    server.on('error', async (error) => {
        console.error('Não foi possível iniciar o servidor:', error.code || 'UNKNOWN');
        try { await pool.end(); }
        catch (closeError) { console.error('Falha ao encerrar conexões do banco:', closeError.code || 'UNKNOWN'); }
        process.exitCode = 1;
    });
    let shuttingDown = false;
    const shutdown = () => {
        if (shuttingDown) return;
        shuttingDown = true;
        const timeout = setTimeout(() => process.exit(1), 15000);
        timeout.unref();
        server.close(async () => {
            try {
                await pool.end();
                clearTimeout(timeout);
            } catch (error) {
                console.error('Falha ao encerrar conexões do banco:', error.code || 'UNKNOWN');
                process.exitCode = 1;
            }
        });
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
} catch (error) {
    const safeConfigurationMessages = [
        /^JWT_SECRET deve conter pelo menos 32 caracteres e não pode ser o valor de exemplo\.$/,
        /^JWT_EXPIRES_IN deve ser uma duração positiva, como 1h, ou segundos inteiros\.$/,
        /^DATABASE_URL inválida\. Use a URL PostgreSQL do Session pooler\.$/,
        /^Parâmetros SSL não suportados em DATABASE_URL\. Use DB_SSL_CA_PATH\.$/,
        /^Variável obrigatória ausente: (?:DB_HOST|DB_PORT|DB_NAME|DB_USER|DB_PASSWORD)$/,
        /^DB_PORT deve ser uma porta válida\.$/,
        /^Certificado SSL não encontrado ou ilegível\. Verifique DB_SSL_CA_PATH\.$/,
        /^PORT deve ser um número inteiro entre 1 e 65535\.$/,
    ];
    const safeMessage = safeConfigurationMessages.some(pattern => pattern.test(error.message))
        ? error.message : error.code || 'CONFIGURATION_OR_DATABASE_ERROR';
    console.error('Servidor não iniciado:', safeMessage);
    try { await pool?.end(); }
    catch (closeError) { console.error('Falha ao encerrar conexões do banco:', closeError.code || 'UNKNOWN'); }
    process.exitCode = 1;
}
