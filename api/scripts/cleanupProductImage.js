// Explicit maintenance for a failed cleanup recorded in server logs.
// Does not enumerate/delete the bucket. Dry-run unless --delete is supplied.
import { getStorageConfig } from '../config/storage.js';
import storage, { managedImagePath } from '../services/productStorage.js';
import pool from '../config/database.js';
import products from '../models/productModel.js';

try {
    const [image, action] = process.argv.slice(2);
    if (!image || (action && action !== '--delete') || process.argv.length > 4 || !managedImagePath(image, getStorageConfig())) throw new Error('INVALID_MANAGED_IMAGE_URL');
    if (await products.usesImage(image)) throw new Error('IMAGE_STILL_REFERENCED');
    if (action === '--delete') {
        await storage.remove(image);
        console.log('Imagem sem referência removida.');
    } else console.log('Imagem gerenciada sem referência. Para confirmar a exclusão, repita com --delete.');
} catch (error) {
    console.error('Limpeza não realizada:', error.message?.match(/^[A-Z_]+$/)?.[0] || 'CLEANUP_ERROR');
    process.exitCode = 1;
} finally { await pool.end(); }
