import { Pool } from 'pg';
import dotenv from "dotenv";
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDatabaseOptions } from './databaseOptions.js';

const apiDirectory = fileURLToPath(new URL('../', import.meta.url));
dotenv.config({ path: path.join(apiDirectory, '.env'), quiet: true });

const pool = new Pool(getDatabaseOptions(process.env, apiDirectory));

pool.on('error', (error) => {
    console.error('Erro em uma conexão ociosa com o banco:', error.code || 'UNKNOWN');
});

export async function checkDatabaseConnection() {
    await pool.query('SELECT 1');
}

export default pool;
