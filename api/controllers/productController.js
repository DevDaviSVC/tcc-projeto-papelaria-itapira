import productModel from '../models/productModel.js';
import productStorage from '../services/productStorage.js';
import { normalizeImage } from '../middlewares/productUpload.js';
import { productData, pagination } from '../utils/productValidation.js';
import HttpError from '../utils/httpError.js';

const notFound = () => new HttpError(404, 'Produto não encontrado.');
async function cleanup(image) {
    if (!image) return [];
    try {
        // Also protects against uncertain SQL outcomes/timeouts and shared legacy URLs.
        if (!await productModel.usesImage(image)) await productStorage.remove(image);
        return [];
    } catch {
        let location = 'legacy-image';
        try { const url = new URL(image); location = url.origin + url.pathname; } catch { /* Invalid legacy URL. */ }
        console.error('PRODUCT_IMAGE_CLEANUP_PENDING', location);
        return ['A operação foi concluída, mas a limpeza da imagem antiga está pendente.'];
    }
}

export async function listProducts(req, res) {
    const page = pagination(req.query);
    const rows = await productModel.list(page);
    return res.json({ products: rows.slice(0, page.limit), pagination: { ...page, hasMore: rows.length > page.limit } });
}
export async function getProduct(req, res) {
    const product = await productModel.findById(req.productId);
    if (!product) throw notFound();
    return res.json({ product });
}
export async function createProduct(req, res) {
    const data = productData(req.body);
    const image = await productStorage.upload(await normalizeImage(req.file));
    let product;
    try { product = await productModel.create(data, image); }
    catch (error) { await cleanup(image); throw error; }
    return res.status(201).location(`/products/${product.id}`).json({ product });
}
export async function updateProduct(req, res) {
    if (!req.is('application/json')) throw new HttpError(415, 'Envie application/json para editar o produto.');
    const data = productData(req.body, true);
    const product = await productModel.update(req.productId, data);
    if (!product) throw notFound();
    return res.json({ product });
}
export async function replaceProductImage(req, res) {
    if (Object.keys(req.body ?? {}).length) throw new HttpError(400, 'Envie somente o campo de arquivo image.');
    const previous = await productModel.findById(req.productId);
    if (!previous) throw notFound();
    const image = await productStorage.upload(await normalizeImage(req.file));
    let product;
    try {
        product = await productModel.replaceImage(req.productId, previous.image, image);
        if (!product) throw new HttpError(409, 'O produto foi alterado ou excluído durante o envio. Atualize os dados e tente novamente.');
    } catch (error) { await cleanup(image); throw error; }
    const warnings = await cleanup(previous.image);
    return res.json({ product, ...(warnings.length ? { warnings } : {}) });
}
export async function deleteProduct(req, res) {
    if (!req.is('application/json') || req.body?.confirm !== true || Object.keys(req.body).length !== 1) {
        throw new HttpError(400, 'Confirme a exclusão enviando {"confirm":true}.');
    }
    const product = await productModel.remove(req.productId);
    if (!product) throw notFound();
    const warnings = await cleanup(product.image);
    return res.json({ message: 'Produto excluído com sucesso.', ...(warnings.length ? { warnings } : {}) });
}
