import { createClient } from '@supabase/supabase-js';
import HttpError from '../utils/httpError.js';

export function getStorageConfig(env = process.env) {
    try {
        const url = new URL(env.SUPABASE_URL);
        const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
        const bucket = env.SUPABASE_STORAGE_BUCKET || 'product-images';
        if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
            !key?.trim() || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(bucket)) throw new Error();
        return { url: url.origin, key, bucket };
    } catch {
        throw new HttpError(503, 'Armazenamento de imagens não configurado.');
    }
}

export function getStorageClient(config = getStorageConfig()) {
    return createClient(config.url, config.key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(15000) }) },
    });
}
