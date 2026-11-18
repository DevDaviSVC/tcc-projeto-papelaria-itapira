import { randomUUID } from 'node:crypto';
import { getStorageClient, getStorageConfig } from '../config/storage.js';
import HttpError from '../utils/httpError.js';

// Only server-generated paths in this application's bucket can be removed.
export function managedImagePath(image, config = getStorageConfig()) {
    if (!image) return null;
    const prefix = `${config.url}/storage/v1/object/public/${config.bucket}/`;
    if (!image.startsWith(prefix)) return null;
    const path = image.slice(prefix.length);
    return /^products\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/.test(path) ? path : null;
}

async function upload(buffer) {
    const config = getStorageConfig();
    const path = `products/${randomUUID()}.webp`;
    const image = `${config.url}/storage/v1/object/public/${config.bucket}/${path}`;
    try {
        const { error } = await getStorageClient(config).storage.from(config.bucket).upload(path, buffer, {
            contentType: 'image/webp', upsert: false, cacheControl: '3600',
        });
        if (error) throw error;
        return image;
    } catch {
        // A timeout can happen after the provider persisted the object.
        console.error('PRODUCT_IMAGE_UPLOAD_FAILED', path);
        throw new HttpError(502, 'Não foi possível armazenar a imagem. Tente novamente.');
    }
}

async function remove(image) {
    if (!image) return;
    const config = getStorageConfig();
    const path = managedImagePath(image, config);
    if (!path) return; // Preserve legacy/external images; never fetch or delete arbitrary URLs.
    try {
        const { error } = await getStorageClient(config).storage.from(config.bucket).remove([path]);
        if (error) throw error;
    } catch {
        console.error('PRODUCT_IMAGE_DELETE_FAILED', path);
        throw new HttpError(502, 'Não foi possível excluir a imagem do armazenamento.');
    }
}

export default { upload, remove };
