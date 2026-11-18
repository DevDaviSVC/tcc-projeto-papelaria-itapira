import express from "express";
import { createProduct, updateProduct, deleteProduct, replaceProductImage } from '../controllers/productController.js';
import { productUpload } from '../middlewares/productUpload.js';
import { productId } from '../utils/productValidation.js';

const router = express.Router();
router.param('id', (req, res, next, id) => { req.productId = productId(id); next(); });
router.post('/', productUpload, createProduct);
router.patch('/:id', updateProduct);
router.put('/:id/image', productUpload, replaceProductImage);
router.delete('/:id', deleteProduct);
export default router;
