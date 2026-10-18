import pool from "../config/database.js";

const findByUsername = async (username) => {
    const result = await pool.query(
        "SELECT id, username, password_hash FROM public.admins WHERE username = $1",
        [username]
    );

    return result.rows[0];
};

const findById = async (id) => {
    const result = await pool.query(
        "SELECT id, username FROM public.admins WHERE id = $1",
        [id]
    );
    return result.rows[0];
};

const existsByUsername = async (username) => {
    const result = await pool.query(
        "SELECT id FROM public.admins WHERE username = $1",
        [username]
    );
    return result.rows.length > 0;
};

const create = async (username, passwordHash) => {
    const result = await pool.query(
        `INSERT INTO public.admins (username, password_hash) VALUES ($1, $2)
         ON CONFLICT (username) DO NOTHING
         RETURNING id, username, created_at`,
        [username, passwordHash]
    );
    return result.rows[0];
};

export default { findByUsername, findById, existsByUsername, create };
