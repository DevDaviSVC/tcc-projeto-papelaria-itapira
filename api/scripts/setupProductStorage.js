import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { getStorageClient, getStorageConfig } from '../config/storage.js';
import { maxImageBytes } from '../middlewares/productUpload.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
try {
    const config = getStorageConfig();
    const client = getStorageClient(config);
    const { data: buckets, error } = await client.storage.listBuckets();
    if (error) throw new Error('STORAGE_LIST_FAILED');
    const existing = buckets.find(bucket => bucket.id === config.bucket);
    if (!existing) {
        const { error } = await client.storage.createBucket(config.bucket, {
            public: true, fileSizeLimit: maxImageBytes, allowedMimeTypes: ['image/webp'],
        });
        if (error) throw new Error('STORAGE_CREATE_FAILED');
    }
    const { data: bucket, error: verificationError } = await client.storage.getBucket(config.bucket);
    if (verificationError || !bucket.public || Number(bucket.file_size_limit) !== maxImageBytes ||
        bucket.allowed_mime_types?.length !== 1 || bucket.allowed_mime_types[0] !== 'image/webp') {
        throw new Error('BUCKET_CONFIGURATION_MISMATCH');
    }
    console.log('Bucket de produtos verificado: leitura pública, apenas WebP, limite de 5 MiB.');
    console.log('Não crie políticas públicas de escrita em storage.objects: uploads passam pelo JWT da API Express.');
} catch (error) {
    console.error('Configuração do Storage falhou:', error.status === 503 ? 'STORAGE_NOT_CONFIGURED' : error.message?.match(/^[A-Z_]+$/)?.[0] || 'STORAGE_ERROR');
    process.exitCode = 1;
}
