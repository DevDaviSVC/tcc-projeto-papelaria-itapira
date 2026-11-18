try {
    const { default: pool, checkDatabaseConnection } = await import('../config/database.js');
    try {
        await checkDatabaseConnection();
        console.log('SELECT 1: OK; certificado SSL validado.');
        const result = await pool.query('SELECT id, role FROM public.admins LIMIT 1');
        console.log('Leitura de public.admins: OK; registro disponível:', result.rowCount > 0);
        const owners = await pool.query("SELECT count(*)::int AS count FROM public.admins WHERE role = 'OWNER'");
        if (owners.rows[0].count !== 1) {
            const error = new Error('OWNER_CONFIGURATION_ERROR');
            error.code = 'OWNER_CONFIGURATION_ERROR';
            throw error;
        }
        console.log('OWNER único: OK.');
    } finally {
        await pool.end();
    }
} catch (error) {
    console.error('Falha na configuração ou conexão com o banco:', error.code || 'CONFIGURATION_ERROR');
    if (error.code === 'XX000') console.error('Confira o projeto ativo e os dados atuais em Connect > Session pooler.');
    if (error.code === '42703') console.error('Confira a aplicação de api/sql/admin-roles.sql antes de iniciar esta versão.');
    process.exitCode = 1;
}
