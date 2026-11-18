import pool from '../config/database.js';

const columns = 'id, name, description, price, category, image, created_at, updated_at';
const findById = async id => (await pool.query(`SELECT ${columns} FROM public.products WHERE id = $1`, [id])).rows[0];
const list = async ({ limit, offset }) => (await pool.query(`SELECT ${columns} FROM public.products ORDER BY id DESC LIMIT $1 OFFSET $2`, [limit + 1, offset])).rows;
const create = async (data, image) => (await pool.query(
    `INSERT INTO public.products (name, description, price, category, image)
     VALUES ($1, $2, $3, $4, $5) RETURNING ${columns}`,
    [data.name, data.description ?? null, data.price, data.category, image],
)).rows[0];
async function update(id, data) {
    const keys = Object.keys(data);
    if (!keys.length || keys.some(key => !['name', 'description', 'price', 'category'].includes(key))) throw new Error('INVALID_PRODUCT_FIELDS');
    // Column names come exclusively from the allowlist; all values are parameters.
    const assignments = keys.map((key, index) => `${key} = $${index + 2}`).join(', ');
    return (await pool.query(`UPDATE public.products SET ${assignments}, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING ${columns}`, [id, ...keys.map(key => data[key])])).rows[0];
}
// Compare-and-swap prevents a concurrent replacement from losing track of its old image.
const replaceImage = async (id, previous, image) => (await pool.query(
    `UPDATE public.products SET image = $3, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND image IS NOT DISTINCT FROM $2 RETURNING ${columns}`, [id, previous, image],
)).rows[0];
const remove = async id => (await pool.query(`DELETE FROM public.products WHERE id = $1 RETURNING ${columns}`, [id])).rows[0];
const usesImage = async image => (await pool.query('SELECT 1 FROM public.products WHERE image = $1 LIMIT 1', [image])).rowCount > 0;

export default { list, findById, create, update, replaceImage, remove, usesImage };
