import multer from 'multer';
import sharp from 'sharp';
import HttpError from '../utils/httpError.js';

export const maxImageBytes = 5 * 1024 * 1024;
const formats = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };
const parser = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxImageBytes, files: 1, fields: 4, parts: 5, fieldSize: 20000, fieldNameSize: 100 },
    fileFilter(req, file, callback) {
        callback(formats[file.mimetype] ? null : new HttpError(415, 'Envie uma imagem JPEG, PNG ou WebP.'), Boolean(formats[file.mimetype]));
    },
}).single('image');

export function productUpload(req, res, next) {
    if (!req.is('multipart/form-data')) return next(new HttpError(415, 'Envie multipart/form-data com uma imagem no campo image.'));
    parser(req, res, error => {
        if (!error) return next();
        if (error instanceof HttpError) return next(error);
        const tooLarge = ['LIMIT_FILE_SIZE', 'LIMIT_FIELD_VALUE', 'LIMIT_PART_COUNT'].includes(error.code);
        return next(new HttpError(tooLarge ? 413 : 400, tooLarge ? 'Upload excede o limite permitido (imagem: 5 MiB).' : 'Upload inválido. Envie apenas uma imagem no campo image.'));
    });
}

export async function normalizeImage(file) {
    if (!file?.buffer?.length) throw new HttpError(400, 'Informe a imagem principal do produto.');
    try {
        const image = sharp(file.buffer, { limitInputPixels: 25000000, failOn: 'warning' });
        const metadata = await image.metadata();
        if (metadata.format !== formats[file.mimetype] || (metadata.pages ?? 1) !== 1) throw new Error();
        // Decode fully, remove metadata and re-encode: MIME/extension alone are not trusted.
        const buffer = await image.rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
        if (buffer.length > maxImageBytes) throw new HttpError(413, 'Imagem processada excede 5 MiB.');
        return buffer;
    } catch (error) {
        if (error instanceof HttpError) throw error;
        throw new HttpError(415, 'Imagem inválida, corrompida, animada ou acima de 25 megapixels. Use JPEG, PNG ou WebP.');
    }
}
